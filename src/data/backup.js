// Respaldos: exportar, analizar y restaurar.
// - Formato 3 (Orisma): { app: 'orisma', version: 3, esquema, fecha, datos: { clientes, inventario, ventas, gastos,
//   movimientos, pedidos, config } } con las imágenes incluidas. La versión original también puede leerlo
//   (solo usa "datos"), así que un respaldo de Orisma sirve para volver a la app anterior si hiciera falta.
// - Formato 2 (versión original, RB-01) se sigue aceptando.
// - Restaurar: validación estricta (D4-11), respaldo automático previo (D4-14) y una sola transacción.
//   La configuración se MEZCLA con la actual, como en la versión original (RB-03); cambiarlo es la decisión 9.

import { completarAjustes, COLECCIONES_OPCIONALES } from '../core/config.js';
import { coleccionCompleta, obtenerAjustes } from '../core/state.js';
import { sesionActual } from '../core/sesion.js';
import { COLECCIONES, VERSION_ESQUEMA, revisarDatos, revisarRegistro } from './schema.js';
import { leerTodo, reemplazarTodo } from './database.js';
import { inflarImagenes, dataUrlDeArchivo } from './files.js';
import { huellaTexto, cifrarTexto, descifrarTexto } from './cifrado.js';

/** Datos actuales con las imágenes incluidas, en el formato 3. */
export async function exportar(ahora = () => new Date(), { negocioId = null } = {}) {
  const { archivos, negocios, usuarios } = await leerTodo();
  const imagenes = new Map();
  for (const a of archivos) imagenes.set(a.id, await dataUrlDeArchivo(a));
  const resolver = (id) => imagenes.get(id) || '';
  // Varios negocios (Etapa 7, D-71): con `negocioId`, el respaldo lleva solo ese negocio (sus registros, el negocio y
  // sus usuarios). Sin él (copias de seguridad internas), todo. Con un solo negocio es lo mismo.
  const delNegocio = (r) => !negocioId || !r.negocioId || r.negocioId === negocioId;
  const datos = {};
  for (const c of COLECCIONES) datos[c] = coleccionCompleta(c).filter(delNegocio).map((r) => inflarImagenes(c, r, resolver));
  datos.config = inflarImagenes('ajustes', obtenerAjustes(), resolver);
  // Modelo v2: el negocio y sus usuarios viajan en el respaldo (la app original los ignora).
  datos.negocios = negocioId ? negocios.filter((n) => n.id === negocioId) : negocios;
  datos.usuarios = usuarios.filter(delNegocio);
  const f = ahora();
  const fecha = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
  return { app: 'orisma', version: 3, esquema: VERSION_ESQUEMA, fecha, datos };
}

/** Nombre del archivo de respaldo. */
export function nombreArchivo(respaldo) {
  return `orisma-respaldo-${respaldo.fecha}.json`;
}

/**
 * Analiza un archivo de respaldo (texto) sin aplicar nada.
 * @returns {{ ok: boolean, formato: string, datos?: { colecciones, ajustes }, conteos?: Object, errores: string[], advertencias: string[] }}
 */
export function analizar(texto) {
  let obj;
  try { obj = JSON.parse(texto); } catch (_) { return { ok: false, formato: 'desconocido', errores: ['El archivo no es un respaldo (no es JSON válido).'], advertencias: [] }; }
  const d = obj && obj.datos;
  // Mismo requisito mínimo que la versión original (RB-02).
  if (!d || !Array.isArray(d.clientes) || !Array.isArray(d.inventario) || !Array.isArray(d.ventas) || !Array.isArray(d.gastos)) {
    return { ok: false, formato: 'desconocido', errores: ['Ese archivo no es un respaldo válido de Orisma ni de Cuentas.'], advertencias: [] };
  }
  const formato = obj.app === 'orisma' ? `Orisma (formato ${obj.version || '?'})` : `Cuentas (formato ${obj.version || 2})`;
  if (obj.app === 'orisma' && Number(obj.esquema) > VERSION_ESQUEMA) {
    return { ok: false, formato, errores: ['El respaldo es de una versión más nueva de Orisma. Actualiza la app antes de restaurarlo.'], advertencias: [] };
  }
  const colecciones = {
    clientes: d.clientes, inventario: d.inventario, ventas: d.ventas, gastos: d.gastos,
    pedidos: Array.isArray(d.pedidos) ? d.pedidos : [], movimientos: Array.isArray(d.movimientos) ? d.movimientos : [],
    // Etapa 6 y catálogo: opcionales (los respaldos anteriores no las traen).
    ...Object.fromEntries(COLECCIONES_OPCIONALES.map((c) => [c, Array.isArray(d[c]) ? d[c] : []])),
  };
  const ajustes = d.config && typeof d.config === 'object' && !Array.isArray(d.config) ? d.config : null;
  const { errores, advertencias, conteos } = revisarDatos({ colecciones, ajustes }, 'estricto');
  // Modelo v2 (esquema 2): negocios y usuarios, opcionales. Los respaldos anteriores no los traen.
  const negocios = Array.isArray(d.negocios) && d.negocios.length ? d.negocios : null;
  const usuarios = negocios && Array.isArray(d.usuarios) ? d.usuarios : null;
  for (const [c, lista] of [['negocios', negocios], ['usuarios', usuarios]]) {
    (lista || []).forEach((r, i) => errores.push(...revisarRegistro(c, r, `${c}[${i}]`)));
  }
  return { ok: errores.length === 0, formato, fecha: obj.fecha || '', datos: { colecciones, ajustes, negocios, usuarios }, conteos, errores, advertencias };
}

/**
 * Restaura un respaldo ya analizado. Antes guarda un respaldo automático de lo actual.
 * La configuración se mezcla con la actual y se completa con los valores por defecto (igual que L3855–3856).
 */
export async function restaurar(analisis) {
  if (!analisis || !analisis.ok) throw new Error('El respaldo no pasó la validación');
  const respaldoActual = await exportar();
  const previo = JSON.stringify(respaldoActual);
  // Se mezcla con los ajustes actuales CON sus imágenes (las referencias "archivo:" dejan de existir al reemplazar todo).
  const ajustes = completarAjustes({ ...respaldoActual.datos.config, ...(analisis.datos.ajustes || {}) });
  const m = mezclaConOtrosNegocios(analisis.datos, respaldoActual.datos, sesionActual().negocioId);
  return reemplazarTodo({ colecciones: m.colecciones, ajustes, negocios: m.negocios, usuarios: m.usuarios, respaldoPrevio: previo, motivo: 'antes de restaurar' });
}

/**
 * Varios negocios (Etapa 7, D-71): restaurar reemplaza el negocio activo (y el del respaldo, si es otro) y conserva
 * los demás negocios del dispositivo con sus registros y usuarios. Con un solo negocio, el resultado es el respaldo
 * tal cual (como siempre). El negocio del respaldo va primero: queda como el activo.
 */
export function mezclaConOtrosNegocios(respaldo, actual, activoId) {
  const delRespaldo = respaldo.negocios && respaldo.negocios[0] ? respaldo.negocios[0].id : activoId;
  const reemplazados = new Set([activoId, delRespaldo].filter(Boolean));
  const deOtro = (r) => r && r.negocioId && !reemplazados.has(r.negocioId);
  const colecciones = Object.fromEntries(COLECCIONES.map((c) => [c, [...(respaldo.colecciones[c] || []), ...(actual[c] || []).filter(deOtro)]]));
  if (!respaldo.negocios) return { colecciones, negocios: null, usuarios: null };
  return {
    colecciones,
    negocios: [...respaldo.negocios, ...(actual.negocios || []).filter((n) => !reemplazados.has(n.id))],
    usuarios: [...(respaldo.usuarios || []), ...(actual.usuarios || []).filter(deOtro)],
  };
}

// ---------------- Formato 4 (modernización, Etapa 3; docs/06 §3) ----------------
// { app: 'orisma', version: 4, esquema, fecha, huella: SHA-256(JSON de "datos"), datos }            (sin cifrar)
// { app: 'orisma', version: 4, esquema, fecha, huella, cifrado: { alg, kdf, iteraciones, sal, iv }, datosCifrados }
// La app original sigue pudiendo leer un respaldo SIN cifrar (solo usa "datos"); uno cifrado solo lo abre Orisma.

/** Texto del archivo de respaldo, con huella y, si se da una frase, cifrado. */
export async function empaquetar(respaldo, frase = '') {
  const datos = JSON.stringify(respaldo.datos);
  const cabecera = { app: 'orisma', version: 4, esquema: respaldo.esquema, fecha: respaldo.fecha, huella: await huellaTexto(datos) };
  if (!frase) return JSON.stringify({ ...cabecera, datos: respaldo.datos });
  const { cifrado, datosCifrados } = await cifrarTexto(datos, frase);
  return JSON.stringify({ ...cabecera, cifrado, datosCifrados });
}

/**
 * Prepara el texto de un archivo para analizar(): descifra si hace falta y comprueba la huella.
 * @returns {Promise<{ ok: true, texto: string, cifrado: boolean } | { ok: false, necesitaFrase?: true, errores: string[] }>}
 */
export async function desempaquetar(texto, frase = '') {
  let obj;
  try { obj = JSON.parse(texto); } catch (_) { return { ok: false, errores: ['El archivo no es un respaldo (no es JSON válido).'] }; }
  if (!obj || typeof obj !== 'object') return { ok: false, errores: ['El archivo no es un respaldo.'] };
  let datosTexto = null;
  if (obj.cifrado) {
    if (!frase) return { ok: false, necesitaFrase: true, errores: ['Este respaldo está protegido con una frase.'] };
    try { datosTexto = await descifrarTexto(obj.cifrado, obj.datosCifrados, frase); } catch (e) { return { ok: false, errores: [e.message] }; }
    try { obj.datos = JSON.parse(datosTexto); } catch (_) { return { ok: false, errores: ['El contenido del respaldo está dañado.'] }; }
    delete obj.cifrado; delete obj.datosCifrados;
  }
  if (obj.huella) {
    const calculada = await huellaTexto(datosTexto !== null ? datosTexto : JSON.stringify(obj.datos));
    if (calculada !== obj.huella) return { ok: false, errores: ['El respaldo está dañado o fue modificado: su huella de verificación no coincide.'] };
  }
  return { ok: true, texto: JSON.stringify(obj), cifrado: datosTexto !== null };
}

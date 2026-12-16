// Operaciones de respaldo: descargar, restaurar, instantáneas automáticas y recuperación (Etapa 3, docs/06).

import { exportar, nombreArchivo, analizar, restaurar, empaquetar, desempaquetar } from '../data/backup.js';
import { listarRespaldos, espacio, leerTodo, leerMeta, guardarMeta, guardarCambios } from '../data/database.js';
import { guardarInstantanea, listarInstantaneas, leerInstantanea, asegurarDiaria } from '../data/instantaneas.js';
import { coleccion, coleccionCompleta, esDelNegocioActivo } from '../core/state.js';
import { sesionActual } from '../core/sesion.js';
import { COLECCIONES } from '../core/config.js';
import { ErrorDeNegocio } from '../core/errors.js';
import { exigirPermiso } from './comun.js';

/** Días desde una fecha ISO hasta ahora (enteros), o null si no hay fecha. */
export function diasDesde(iso, ahora = new Date()) {
  if (!iso) return null;
  return Math.floor((ahora - new Date(iso)) / 86400000);
}

/** Prepara el respaldo de todos los datos. Con `frase`, el archivo queda cifrado. Devuelve { texto, nombre }. */
export async function prepararRespaldo({ frase = '' } = {}) {
  exigirPermiso('respaldos');
  // Varios negocios (Etapa 7): el respaldo que se descarga es del negocio activo.
  const r = await exportar(undefined, { negocioId: sesionActual().negocioId });
  return { texto: await empaquetar(r, frase), nombre: nombreArchivo(r).replace(/\.json$/, frase ? '-protegido.json' : '.json') };
}

/** Anota que el dueño descargó (o compartió) un respaldo en archivo: alimenta el recordatorio. */
export async function registrarRespaldoEnArchivo({ cifrado = false } = {}) {
  await guardarMeta('ultimoRespaldoArchivo', { fecha: new Date().toISOString(), cifrado });
}

/**
 * Analiza el texto de un archivo de respaldo sin cambiar nada: descifra (si trae frase), comprueba la huella y
 * valida el contenido. Devuelve el análisis de siempre o { ok: false, necesitaFrase, errores }.
 */
export async function analizarRespaldo(texto, frase = '') {
  const paquete = await desempaquetar(texto, frase);
  if (!paquete.ok) return { ok: false, formato: '', necesitaFrase: !!paquete.necesitaFrase, errores: paquete.errores, advertencias: [] };
  return { ...analizar(paquete.texto), cifrado: paquete.cifrado };
}

/** Restaura un respaldo analizado. Antes guarda lo actual en la base independiente (y en la copia interna, como siempre). */
export async function restaurarRespaldo(analisis) {
  exigirPermiso('respaldos');
  await guardarInstantanea('antes de restaurar', JSON.stringify(await exportar()));
  return restaurar(analisis);
}

/** Instantánea diaria (al abrir la app, en segundo plano). No falla nunca hacia afuera: devuelve el resultado. */
export async function instantaneaDiaria() {
  return asegurarDiaria(async () => JSON.stringify(await exportar()));
}

/** Resumen del almacenamiento y de la protección de los datos. */
export async function resumenDatos() {
  const conteos = Object.fromEntries(COLECCIONES.map((c) => [c, coleccion(c).length]));
  const [esp, respaldos, todo, instantaneas] = await Promise.all([espacio(), listarRespaldos(), leerTodo(), listarInstantaneas().catch(() => [])]);
  let persistente = !!todo.meta.persistente;
  try { if (navigator.storage && navigator.storage.persisted) persistente = await navigator.storage.persisted(); } catch (_) { /* se deja lo anotado */ }
  const ultimo = todo.meta.ultimoRespaldoArchivo || null;
  return {
    conteos, espacio: esp, respaldos, migracion: todo.meta.migracionLegado || null, persistente, limpieza: todo.meta.limpiezaImagenes || null,
    instantaneas: instantaneas.sort((a, b) => (a.fecha < b.fecha ? 1 : -1)),
    ultimoArchivo: ultimo, diasSinArchivo: ultimo ? diasDesde(ultimo.fecha) : null,
  };
}

/** Estado del recordatorio de respaldo: 'ok' | 'aviso' (7 días o más) | 'urgente' (14 o más, o nunca con datos). */
export async function estadoRecordatorio() {
  const ultimo = await leerMeta('ultimoRespaldoArchivo');
  const hayDatos = COLECCIONES.some((c) => coleccion(c).length > 0);
  if (!hayDatos) return { nivel: 'ok', dias: null };
  const dias = ultimo ? diasDesde(ultimo.fecha) : null;
  if (dias === null || dias >= 14) return { nivel: 'urgente', dias };
  if (dias >= 7) return { nivel: 'aviso', dias };
  return { nivel: 'ok', dias };
}

/** Análisis de una instantánea (para restaurar todo o recuperar registros sueltos). */
export async function analizarInstantanea(id) {
  const i = await leerInstantanea(id);
  return { ...analizar(i.contenido), instantanea: { id: i.id, fecha: i.fecha, motivo: i.motivo } };
}

/**
 * Registros de una copia que hoy no están (borrados) o están eliminados, por colección: lo que se puede recuperar
 * sin tocar nada más.
 */
export function registrosRecuperables(analisis) {
  const r = {};
  for (const c of COLECCIONES) {
    const actuales = new Map(coleccionCompleta(c).map((x) => [x.id, x]));
    // Varios negocios (Etapa 7): solo registros del negocio activo (una copia de otro negocio no se mezcla aquí).
    r[c] = (analisis.datos.colecciones[c] || []).filter((x) => esDelNegocioActivo(x) && (!actuales.has(x.id) || actuales.get(x.id).estadoRegistro === 'eliminado'));
  }
  return r;
}

/** Recupera registros sueltos de una copia (por colección e ids). Los demás datos no cambian. */
export async function recuperarRegistros(analisis, seleccion) {
  exigirPermiso('respaldos');
  const recuperables = registrosRecuperables(analisis);
  const colecciones = {};
  let total = 0;
  for (const [c, ids] of Object.entries(seleccion)) {
    if (!COLECCIONES.includes(c) || !ids.length) continue;
    const elegidos = recuperables[c].filter((x) => ids.includes(x.id));
    if (!elegidos.length) continue;
    const porId = new Map(elegidos.map((x) => [x.id, { ...x, estadoRegistro: 'activo', eliminacion: undefined }]));
    const lista = coleccionCompleta(c).map((x) => porId.get(x.id) || x);
    for (const [id, x] of porId) if (!lista.some((y) => y.id === id)) lista.push(x);
    colecciones[c] = lista;
    total += elegidos.length;
  }
  if (!total) throw new ErrorDeNegocio('No hay registros para recuperar con esa selección.');
  await guardarCambios({ colecciones, motivo: 'recuperado desde una copia', completas: true });
  return total;
}

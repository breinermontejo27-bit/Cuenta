// Acceso centralizado a IndexedDB: abrir, leer todo, transacciones y guardar cambios.
// Reglas (Etapa 2, A4 y A5):
//  - Todo lo que se escribe en una operación va en UNA transacción: o se guarda completo o no se guarda nada.
//  - La copia en memoria (core/state) solo se actualiza después de que la transacción se confirma.
//  - Ningún error se silencia: se convierte en ErrorDeAlmacenamiento y sube a quien llamó.
// Estado propio de este módulo: la conexión abierta y la posición de cada registro (orden de las listas).

import { NOMBRE_BD, completarAjustes } from '../core/config.js';
import { ErrorDeAlmacenamiento } from '../core/errors.js';
import { coleccionCompleta, reemplazarColecciones, reemplazarAjustes, registrarArchivo, obtenerAjustes } from '../core/state.js';
import { COLECCIONES, VERSION_ESQUEMA, revisarRegistro, revisarDatos } from './schema.js';
import { VERSION_BD, actualizarEstructura } from './migrations.js';
import { extraerImagenes, registroDeArchivo, urlDeArchivo, referenciasDeImagen } from './files.js';
import { sesionActual, establecerSesion } from '../core/sesion.js';
import { nuevoUuid, sellar, sellarAntiguo } from './envoltorio.js';
import { entradasDe, encadenar, verificarCadena } from './auditoria.js';

let db = null;
const posiciones = Object.fromEntries(COLECCIONES.map((c) => [c, new Map()]));
export const MAX_RESPALDOS_AUTOMATICOS = 5;

const aError = (e, contexto) => (e instanceof ErrorDeAlmacenamiento ? e
  : new ErrorDeAlmacenamiento(`${contexto}: ${(e && (e.name + ' ' + e.message)) || e}`, e));

/** Abre (y si hace falta crea o actualiza) la base. */
export function abrir(nombre = NOMBRE_BD) {
  if (db) return Promise.resolve(db);
  if (!globalThis.indexedDB) return Promise.reject(new ErrorDeAlmacenamiento('Este navegador no permite guardar datos (IndexedDB no disponible).'));
  return new Promise((ok, ko) => {
    const pet = indexedDB.open(nombre, VERSION_BD);
    pet.onupgradeneeded = (e) => actualizarEstructura(pet.result, e.oldVersion, pet.transaction);
    pet.onblocked = () => ko(new ErrorDeAlmacenamiento('Orisma está abierta en otra pestaña con una versión anterior. Ciérrala y vuelve a intentar.'));
    pet.onerror = () => ko(aError(pet.error, 'No se pudo abrir la base de datos'));
    pet.onsuccess = () => {
      db = pet.result;
      db.onversionchange = () => { db.close(); db = null; };
      ok(db);
    };
  });
}

/** Cierra la conexión (para pruebas y para borrar la base). */
export function cerrar() {
  if (db) { db.close(); db = null; }
  for (const c of COLECCIONES) posiciones[c].clear();
}

/**
 * Ejecuta una transacción. `fn(almacen)` debe hacer las peticiones de forma síncrona (sin await dentro):
 * todo cálculo asíncrono va antes. Si fn lanza un error, la transacción se deshace completa.
 * @returns {Promise<*>} lo que devuelva fn, cuando la transacción se confirma
 */
export async function transaccion(almacenes, modo, fn) {
  const base = await abrir();
  return new Promise((ok, ko) => {
    let resultado, fallo = null;
    let tx;
    try { tx = base.transaction(almacenes, modo); } catch (e) { ko(aError(e, 'No se pudo iniciar la transacción')); return; }
    tx.oncomplete = () => ok(resultado);
    tx.onabort = () => ko(fallo || aError(tx.error, 'La operación no se guardó'));
    tx.onerror = (e) => { e.preventDefault(); if (!fallo) fallo = aError(e.target.error, 'Error al guardar'); try { tx.abort(); } catch (_) { /* ya abortada */ } };
    try {
      const almacen = (nombre) => tx.objectStore(nombre);
      resultado = fn(almacen);
      if (resultado && typeof resultado.then === 'function') throw new Error('transaccion(): fn no puede ser asíncrona');
    } catch (e) {
      fallo = e;
      try { tx.abort(); } catch (_) { /* ya abortada */ }
    }
  });
}

const pedir = (peticion) => new Promise((ok, ko) => { peticion.onsuccess = () => ok(peticion.result); peticion.onerror = () => ko(peticion.error); });

/** Lee todo lo guardado: colecciones (en su orden), ajustes, datos internos y archivos. */
export async function leerTodo() {
  const base = await abrir();
  const tx = base.transaction([...COLECCIONES, 'ajustes', 'meta', 'archivos', 'negocios', 'usuarios'], 'readonly');
  const filas = await Promise.all(COLECCIONES.map((c) => pedir(tx.objectStore(c).index('n').getAll())));
  const [ajustes, meta, archivos, negocios, usuarios] = await Promise.all([
    pedir(tx.objectStore('ajustes').get('ajustes')),
    pedir(tx.objectStore('meta').getAll()),
    pedir(tx.objectStore('archivos').getAll()),
    pedir(tx.objectStore('negocios').getAll()),
    pedir(tx.objectStore('usuarios').getAll()),
  ]);
  return {
    filas: Object.fromEntries(COLECCIONES.map((c, i) => [c, filas[i]])),
    ajustes: ajustes ? ajustes.r : null,
    meta: Object.fromEntries(meta.map((m) => [m.k, m.v])),
    archivos,
    negocios,
    usuarios,
  };
}

/** ¿La base no tiene ningún registro del negocio ni ajustes? */
export async function estaVacia() {
  const { filas, ajustes } = await leerTodo();
  return !ajustes && COLECCIONES.every((c) => filas[c].length === 0);
}

/** Carga todo lo guardado en la memoria de la app (core/state) y prepara las imágenes para mostrarse. */
export async function cargarEnMemoria() {
  const { filas, ajustes, meta, archivos, negocios, usuarios } = await leerTodo();
  for (const a of archivos) registrarArchivo(a.id, urlDeArchivo(a));
  // Sesión (modelo v2): se mantiene el negocio activo si sigue existiendo; si no (primera carga o después de
  // restaurar un respaldo de otro negocio), el primero guardado con su dueño.
  if (negocios.length) {
    const s = sesionActual();
    const negocio = negocios.find((n) => n.id === s.negocioId) || negocios[0];
    const usuario = usuarios.find((u) => u.negocioId === negocio.id && u.id === s.usuarioId)
      || usuarios.find((u) => u.negocioId === negocio.id && u.rol === 'dueño') || usuarios.find((u) => u.negocioId === negocio.id);
    establecerSesion({ negocioId: negocio.id, usuarioId: usuario ? usuario.id : null, rol: usuario ? usuario.rol : null });
  }
  const cambios = {};
  for (const c of COLECCIONES) {
    posiciones[c] = new Map(filas[c].map((f) => [f.k, f.n]));
    cambios[c] = filas[c].map((f) => f.r);
  }
  reemplazarColecciones(cambios);
  reemplazarAjustes(ajustes || undefined);
  return { meta, conteos: Object.fromEntries(COLECCIONES.map((c) => [c, cambios[c].length])) };
}

/**
 * Calcula qué filas escribir y cuáles borrar para pasar de la lista actual (en memoria) a la nueva,
 * conservando la posición de los registros que no cambian de orden.
 */
export function planDeCambios(vieja, posVieja, nueva) {
  const ids = new Set();
  for (const r of nueva) {
    if (!r || typeof r.id !== 'string' || !r.id) throw new Error('Registro sin identificador');
    if (ids.has(r.id)) throw new Error(`Identificador repetido: ${r.id}`);
    ids.add(r.id);
  }
  const anteriores = new Map(vieja.map((r) => [r.id, r]));
  // ¿Se puede conservar la numeración? Solo si los registros que siguen mantienen su orden y los nuevos van al final.
  let estable = true, ultimo = -Infinity, hayNuevo = false;
  for (const r of nueva) {
    if (posVieja.has(r.id)) {
      const n = posVieja.get(r.id);
      if (hayNuevo || n <= ultimo) { estable = false; break; }
      ultimo = n;
    } else hayNuevo = true;
  }
  const poner = [];
  const posNueva = new Map();
  if (estable) {
    let max = Math.max(-1, ...posVieja.values());
    for (const r of nueva) {
      const n = posVieja.has(r.id) ? posVieja.get(r.id) : ++max;
      posNueva.set(r.id, n);
      if (anteriores.get(r.id) !== r) poner.push({ k: r.id, n, r });
    }
  } else {
    nueva.forEach((r, n) => { posNueva.set(r.id, n); if (anteriores.get(r.id) !== r || posVieja.get(r.id) !== n) poner.push({ k: r.id, n, r }); });
  }
  const quitar = [...posVieja.keys()].filter((id) => !ids.has(id));
  return { poner, quitar, posNueva };
}

/**
 * Borrado lógico (Etapa 3): las operaciones trabajan con coleccion() (sin eliminados) y entregan esa lista cambiada.
 * Aquí se vuelven a poner los eliminados en su lugar (después del registro que los precedía), para que nunca se
 * borren de la base y el orden no cambie (así solo se escriben las filas que de verdad cambiaron).
 * Varios negocios (Etapa 7): igual con los registros de otros negocios, que coleccion() no entrega.
 */
export function conEliminados(completa, nueva, negocioId = null) {
  const oculto = (r) => r.estadoRegistro === 'eliminado' || (negocioId && r.negocioId && r.negocioId !== negocioId);
  if (!completa.some(oculto)) return nueva;
  const enNueva = new Set(nueva.map((r) => r.id));
  const tras = new Map(); // id del registro anterior (o '') → eliminados que iban después
  let anterior = '';
  for (const r of completa) {
    if (oculto(r) && !enNueva.has(r.id)) {
      const k = enNueva.has(anterior) || anterior === '' ? anterior : '§fin';
      if (!tras.has(k)) tras.set(k, []);
      tras.get(k).push(r);
    } else anterior = r.id;
  }
  const r = [...(tras.get('') || [])];
  for (const x of nueva) { r.push(x); if (tras.has(x.id)) r.push(...tras.get(x.id)); }
  return [...r, ...(tras.get('§fin') || [])];
}

/**
 * Guarda cambios de una operación en una sola transacción y, si se confirma, actualiza la memoria.
 * @param {{ colecciones?: Object<string, Array>, ajustes?: Object, motivo?: string, completas?: boolean, sinSellar?: boolean }} cambios
 *   listas nuevas (como en la versión original). Si `completas`, ya incluyen los eliminados (no se reinsertan).
 *   `motivo` queda en la auditoría.
 */
// `sinSellar` (Etapa 7, sincronización): los registros llegan ya sellados por el dispositivo donde se hicieron; se
// guardan tal cual (se validan y quedan en la auditoría) para no cambiar su versión ni reenviarlos en eco.
export async function guardarCambios({ colecciones = {}, ajustes = undefined, motivo = '', completas = false, sinSellar = false }) {
  const planes = {};
  const archivos = new Map();
  const listas = {};
  // Modelo v2: cada registro que cambia se sella con el negocio y el usuario de la sesión (data/envoltorio.js).
  const sesion = { ...sesionActual(), ahora: new Date().toISOString() };
  const cambiosAuditoria = [];
  for (let [c, nueva] of Object.entries(colecciones)) { // eslint-disable-line prefer-const
    if (!COLECCIONES.includes(c)) throw new Error(`Colección desconocida: ${c}`);
    const actuales = coleccionCompleta(c);
    nueva = completas ? nueva : conEliminados(actuales, nueva, sesion.negocioId);
    const plan = planDeCambios(actuales, posiciones[c], nueva);
    const anteriores = new Map(actuales.map((r) => [r.id, r]));
    const reemplazos = new Map();
    for (const fila of plan.poner) {
      const antes = anteriores.get(fila.k) || null;
      if (antes === fila.r) continue; // solo cambió de posición: se reescribe tal cual (sin sellar ni auditar)
      if (!sinSellar) fila.r = sellar(fila.r, antes, sesion);
      const problemas = revisarRegistro(c, fila.r);
      if (problemas.length) throw new Error(`Registro no válido: ${problemas.join('; ')}`);
      const { registro, archivos: arch } = await extraerImagenes(c, fila.r);
      for (const [id, d] of arch) archivos.set(id, d);
      reemplazos.set(fila.k, registro);
      fila.r = registro;
      cambiosAuditoria.push({ coleccion: c, antes, despues: registro });
    }
    for (const id of plan.quitar) cambiosAuditoria.push({ coleccion: c, antes: anteriores.get(id) || null, despues: null });
    planes[c] = plan;
    listas[c] = nueva.map((r) => reemplazos.get(r.id) || r);
  }
  let ajustesGuardar = null;
  if (ajustes !== undefined && ajustes && !ajustes.negocioId && sesion.negocioId) ajustes = { ...ajustes, negocioId: sesion.negocioId };
  if (ajustes !== undefined) {
    const problemas = revisarRegistro('ajustes', ajustes);
    if (problemas.length) throw new Error(`Ajustes no válidos: ${problemas.join('; ')}`);
    const { registro, archivos: arch } = await extraerImagenes('ajustes', ajustes);
    for (const [id, d] of arch) archivos.set(id, d);
    ajustesGuardar = registro;
    cambiosAuditoria.push({ coleccion: 'ajustes', antes: { id: 'ajustes', ...completarAjustes(obtenerAjustes()) }, despues: { id: 'ajustes', ...completarAjustes(registro) } });
  }
  // Auditoría (Etapa 3): las entradas se encadenan antes de abrir la transacción (las huellas son asíncronas) y se
  // escriben dentro de ella: o se guarda el cambio con su historial, o nada.
  const ultima = await leerMeta('auditoriaUltima', '');
  const { entradas, ultima: nuevaUltima } = await encadenar(entradasDe(cambiosAuditoria, { negocioId: sesion.negocioId, usuarioId: sesion.usuarioId, fecha: sesion.ahora, motivo }), ultima);
  const filasArchivo = [...archivos].map(([id, d]) => registroDeArchivo(id, d));
  const almacenes = [...Object.keys(planes), ...(ajustesGuardar ? ['ajustes'] : []), ...(filasArchivo.length ? ['archivos'] : []), ...(entradas.length ? ['auditoria', 'meta'] : [])];
  if (!almacenes.length) return;
  await transaccion(almacenes, 'readwrite', (almacen) => {
    for (const e of entradas) almacen('auditoria').add(e);
    if (entradas.length) almacen('meta').put({ k: 'auditoriaUltima', v: nuevaUltima });
    for (const a of filasArchivo) almacen('archivos').put(a);
    for (const [c, plan] of Object.entries(planes)) {
      for (const fila of plan.poner) almacen(c).put(fila);
      for (const id of plan.quitar) almacen(c).delete(id);
    }
    if (ajustesGuardar) almacen('ajustes').put({ k: 'ajustes', r: ajustesGuardar });
  });
  // Confirmado: actualizar la memoria.
  for (const a of filasArchivo) registrarArchivo(a.id, urlDeArchivo(a));
  for (const [c, plan] of Object.entries(planes)) posiciones[c] = plan.posNueva;
  if (Object.keys(listas).length) reemplazarColecciones(listas);
  if (ajustesGuardar) reemplazarAjustes(ajustesGuardar);
}

/**
 * Reemplaza TODOS los datos (restaurar respaldo o importar). Una sola transacción.
 * Antes de borrar, guarda un respaldo automático con `respaldoPrevio` (texto) si se indica.
 */
export async function reemplazarTodo({ colecciones, ajustes, respaldoPrevio = null, motivo = '', meta = {}, negocios = null, usuarios = null }) {
  // Etapa 6: los datos de la app anterior y los respaldos de antes no traen las colecciones nuevas; quedan vacías.
  colecciones = Object.fromEntries(COLECCIONES.map((c) => [c, colecciones[c] || []]));
  const { errores } = revisarDatos({ colecciones, ajustes });
  if (errores.length) throw new ErrorDeAlmacenamiento('Datos con errores: ' + errores.slice(0, 5).join('; '));
  // Modelo v2: lo que llega sin negocio (respaldos antiguos, la app anterior) se sella con el negocio que queda activo:
  // el del respaldo si trae negocios, si no el de la sesión. Si todavía no hay negocio (base sin migrar), la
  // migración a v2 lo sellará al terminar de cargar.
  const negocioId = (negocios && negocios[0] && negocios[0].id) || sesionActual().negocioId;
  const ahora = new Date().toISOString();
  if (negocioId) {
    colecciones = Object.fromEntries(COLECCIONES.map((c) => [c, (colecciones[c] || []).map((r) => sellarAntiguo(r, negocioId, ahora))]));
    if (ajustes && !ajustes.negocioId) ajustes = { ...ajustes, negocioId };
  }
  const archivos = new Map();
  const filas = {};
  for (const c of COLECCIONES) {
    filas[c] = [];
    for (const [n, r] of colecciones[c].entries()) {
      const { registro, archivos: arch } = await extraerImagenes(c, r);
      for (const [id, d] of arch) archivos.set(id, d);
      filas[c].push({ k: r.id, n, r: registro });
    }
  }
  let ajustesGuardar = null;
  if (ajustes) {
    const { registro, archivos: arch } = await extraerImagenes('ajustes', ajustes);
    for (const [id, d] of arch) archivos.set(id, d);
    ajustesGuardar = registro;
  }
  const filasArchivo = [...archivos].map(([id, d]) => registroDeArchivo(id, d));
  const s = sesionActual();
  const { entradas, ultima } = await encadenar([{ negocioId: negocioId || null, fecha: ahora, usuarioId: s.usuarioId, accion: 'reemplazar todo', coleccion: '*', registroId: motivo || 'reemplazar', antes: null, despues: { conteos: Object.fromEntries(COLECCIONES.map((c) => [c, colecciones[c].length])) }, motivo: motivo || '' }], await leerMeta('auditoriaUltima', ''));
  await transaccion([...COLECCIONES, 'ajustes', 'archivos', 'respaldos', 'meta', 'negocios', 'usuarios', 'auditoria'], 'readwrite', (almacen) => {
    for (const e of entradas) almacen('auditoria').add(e);
    almacen('meta').put({ k: 'auditoriaUltima', v: ultima });
    if (respaldoPrevio) agregarRespaldo(almacen, motivo, respaldoPrevio);
    if (negocios) { almacen('negocios').clear(); for (const n of negocios) almacen('negocios').put(n); }
    if (usuarios) { almacen('usuarios').clear(); for (const u of usuarios) almacen('usuarios').put(u); }
    for (const c of COLECCIONES) { almacen(c).clear(); for (const f of filas[c]) almacen(c).put(f); }
    almacen('ajustes').clear();
    if (ajustesGuardar) almacen('ajustes').put({ k: 'ajustes', r: ajustesGuardar });
    almacen('archivos').clear();
    for (const a of filasArchivo) almacen('archivos').put(a);
    almacen('meta').put({ k: 'esquema', v: VERSION_ESQUEMA });
    for (const [k, v] of Object.entries(meta)) almacen('meta').put({ k, v });
  });
  return cargarEnMemoria();
}

/** Agrega un respaldo automático dentro de una transacción abierta (almacén "respaldos"). */
export function agregarRespaldo(almacen, motivo, contenido) {
  almacen('respaldos').add({ fecha: new Date().toISOString(), motivo, contenido });
  // Conservar los últimos MAX_RESPALDOS_AUTOMATICOS (el respaldo original de la migración nunca se borra).
  const cursor = almacen('respaldos').openCursor(null, 'prev');
  let vistos = 0;
  cursor.onsuccess = () => {
    const c = cursor.result;
    if (!c) return;
    if (c.value.motivo !== 'legado') { vistos++; if (vistos > MAX_RESPALDOS_AUTOMATICOS) c.delete(); }
    c.continue();
  };
}

/** Lista de respaldos automáticos (sin su contenido). */
export async function listarRespaldos() {
  const base = await abrir();
  const todos = await pedir(base.transaction('respaldos').objectStore('respaldos').getAll());
  return todos.map(({ id, fecha, motivo, contenido }) => ({ id, fecha, motivo, tamano: contenido.length }));
}

/** Contenido de un respaldo automático. */
export async function leerRespaldo(id) {
  const base = await abrir();
  const r = await pedir(base.transaction('respaldos').objectStore('respaldos').get(id));
  return r ? r.contenido : null;
}

/** Pide al navegador que no borre los datos por falta de espacio. Devuelve si quedó persistente. */
export async function pedirPersistencia() {
  try { return !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch (_) { return false; }
}

/** Espacio usado y disponible (si el navegador lo informa). */
export async function espacio() {
  try { const e = await navigator.storage.estimate(); return { usado: e.usage || 0, cuota: e.quota || 0 }; } catch (_) { return null; }
}

/** RG-01 · Identificador nuevo: marca de tiempo en base 36 + 5 caracteres al azar (mismo formato que uid, L493). */
// Etapa 7: identificador universal (UUID), como dice el modelo (docs/04 §1). El de antes (hora + 5 caracteres al
// azar) podía repetirse entre dos dispositivos que crean registros a la vez y se sincronizan. Los registros que ya
// existen conservan su identificador.
export function nuevoId() {
  return nuevoUuid();
}

/** Lee un dato interno del almacén "meta" (o `porDefecto` si no existe). */
export async function leerMeta(clave, porDefecto = null) {
  const base = await abrir();
  const r = await pedir(base.transaction('meta').objectStore('meta').get(clave));
  return r ? r.v : porDefecto;
}

/** Guarda (o borra, con `valor` undefined) un dato interno del almacén "meta". */
export function guardarMeta(clave, valor) {
  return transaccion(['meta'], 'readwrite', (a) => {
    if (valor === undefined) a('meta').delete(clave);
    else a('meta').put({ k: clave, v: valor });
  });
}

/**
 * Borra las imágenes que ya ningún registro usa (al cambiar o quitar una foto, al eliminar un producto o anular
 * una venta). Lee y borra dentro de UNA transacción sobre todos los almacenes: ninguna operación puede guardar una
 * foto nueva mientras tanto, así que nunca se borra una imagen en uso. Los respaldos automáticos llevan sus
 * imágenes dentro y no dependen de este almacén.
 * @returns {Promise<{ borradas: number, bytes: number }>}
 */
export async function limpiarArchivosSinUso() {
  const base = await abrir();
  return new Promise((ok, ko) => {
    const tx = base.transaction([...COLECCIONES, 'ajustes', 'archivos'], 'readwrite');
    const usados = new Set();
    let porLeer = COLECCIONES.length + 1, borradas = 0, bytes = 0;
    const leido = () => {
      if (--porLeer) return;
      const cursor = tx.objectStore('archivos').openCursor();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c) return;
        if (!usados.has(c.key)) {
          borradas++;
          bytes += c.value.datos ? c.value.datos.size : String(c.value.texto || '').length;
          c.delete();
        }
        c.continue();
      };
    };
    for (const col of COLECCIONES) {
      const q = tx.objectStore(col).getAll();
      q.onsuccess = () => { for (const fila of q.result) for (const id of referenciasDeImagen(col, fila.r)) usados.add(id); leido(); };
    }
    const qa = tx.objectStore('ajustes').getAll();
    qa.onsuccess = () => { for (const fila of qa.result) for (const id of referenciasDeImagen('ajustes', fila.r)) usados.add(id); leido(); };
    tx.oncomplete = () => ok({ borradas, bytes });
    tx.onabort = tx.onerror = () => ko(aError(tx.error, 'No se pudieron limpiar las imágenes'));
  });
}

/**
 * Migración a v2 (data/migracion-v2.js): escribe en UNA transacción los registros sellados (conservando su posición),
 * los ajustes, el negocio y el usuario iniciales y la marca de versión de datos. No toca las imágenes.
 * `fallar` (solo pruebas) lanza un error dentro de la transacción para comprobar que no queda nada a medias.
 */
export async function escribirMigracion({ filas, ajustes, negocios, usuarios, meta, fallar = false, auditoria = null }) {
  const { entradas, ultima } = auditoria ? await encadenar([auditoria], await leerMeta('auditoriaUltima', '')) : { entradas: [], ultima: '' };
  await transaccion([...COLECCIONES, 'ajustes', 'negocios', 'usuarios', 'meta', 'auditoria'], 'readwrite', (almacen) => {
    for (const e of entradas) almacen('auditoria').add(e);
    if (entradas.length) almacen('meta').put({ k: 'auditoriaUltima', v: ultima });
    for (const c of COLECCIONES) for (const f of filas[c] || []) almacen(c).put(f);
    if (ajustes) almacen('ajustes').put({ k: 'ajustes', r: ajustes });
    for (const n of negocios || []) almacen('negocios').put(n);
    for (const u of usuarios || []) almacen('usuarios').put(u);
    if (fallar) throw new Error('Fallo simulado de la migración (prueba)');
    for (const [k, v] of Object.entries(meta || {})) almacen('meta').put({ k, v });
  });
}

/** Posiciones actuales de una colección (id → n), para reescribir sin cambiar el orden. */
export function posicionesDe(c) {
  return new Map(posiciones[c]);
}

/** Entradas de la auditoría (las más recientes primero). `filtro(e)` opcional; `limite` por defecto 200. */
export async function listarAuditoria({ filtro = null, limite = 200 } = {}) {
  const base = await abrir();
  const todas = await pedir(base.transaction('auditoria').objectStore('auditoria').getAll());
  const r = [];
  for (let i = todas.length - 1; i >= 0 && r.length < limite; i--) if (!filtro || filtro(todas[i])) r.push(todas[i]);
  return r;
}

/** Verifica la cadena completa de la auditoría. */
export async function verificarAuditoria() {
  const base = await abrir();
  return verificarCadena(await pedir(base.transaction('auditoria').objectStore('auditoria').getAll()));
}

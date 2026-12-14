// Auditoría (docs/05 §4): cada escritura agrega, EN LA MISMA TRANSACCIÓN, una entrada por registro que cambió:
//   { negocioId, fecha, usuarioId, accion, coleccion, registroId, antes, despues, motivo, huellaAnterior, huella }
// "antes"/"despues" guardan solo los campos que cambiaron (en "crear", el registro completo). Las entradas forman una
// cadena: huella = SHA-256(huellaAnterior + contenido). No hay forma (en la app) de editarlas ni borrarlas; si alguien
// las altera por fuera (herramientas del navegador), la verificación lo detecta.

import { huellaTexto } from './cifrado.js';

// Campos que cambian en cada guardado y no aportan al historial.
const IGNORAR = new Set(['modificadoEn', 'modificadoPor', 'version']);

/** Qué pasó con un registro: crear | modificar | eliminar | recuperar | anular | borrar. */
export function accionDe(antes, despues) {
  if (!antes) return 'crear';
  if (!despues) return 'borrar';
  const ea = antes.estadoRegistro || 'activo', ed = despues.estadoRegistro || 'activo';
  if (ed === 'eliminado' && ea !== 'eliminado') return 'eliminar';
  if (ea === 'eliminado' && ed !== 'eliminado') return 'recuperar';
  if (ed === 'anulado' && ea !== 'anulado') return 'anular';
  return 'modificar';
}

/** Campos distintos entre dos versiones de un registro: { antes, despues } (solo esos campos), o null si no hay. */
export function diferencias(antes, despues) {
  const a = {}, d = {};
  let hay = false;
  for (const k of new Set([...Object.keys(antes || {}), ...Object.keys(despues || {})])) {
    if (IGNORAR.has(k)) continue;
    const va = antes ? antes[k] : undefined, vd = despues ? despues[k] : undefined;
    if (JSON.stringify(va) !== JSON.stringify(vd)) { a[k] = va === undefined ? null : va; d[k] = vd === undefined ? null : vd; hay = true; }
  }
  return hay ? { antes: a, despues: d } : null;
}

/**
 * Entradas (sin huella) para un conjunto de cambios: [{ coleccion, antes, despues }] con los registros completos
 * (antes null = nuevo; despues null = borrado). Omite los cambios que solo movieron la posición.
 */
export function entradasDe(cambios, { negocioId, usuarioId, fecha, motivo = '' }) {
  const r = [];
  for (const { coleccion, antes, despues } of cambios) {
    const accion = accionDe(antes, despues);
    let antesE = null, despuesE = null;
    if (accion === 'crear') despuesE = despues;
    else if (accion === 'borrar') antesE = antes;
    else { const dif = diferencias(antes, despues); if (!dif) continue; antesE = dif.antes; despuesE = dif.despues; }
    const reg = despues || antes || {};
    r.push({ negocioId: reg.negocioId || negocioId || null, fecha, usuarioId, accion, coleccion, registroId: reg.id || coleccion, antes: antesE, despues: despuesE, motivo: motivo || '' });
  }
  return r;
}

/** Contenido que firma la huella (todo menos id y huella). */
const contenido = (e) => JSON.stringify({ negocioId: e.negocioId, fecha: e.fecha, usuarioId: e.usuarioId, accion: e.accion, coleccion: e.coleccion, registroId: e.registroId, antes: e.antes, despues: e.despues, motivo: e.motivo, huellaAnterior: e.huellaAnterior });

/** Encadena las entradas a partir de la última huella. Devuelve las entradas con huella y la nueva última. */
export async function encadenar(entradas, ultima) {
  let previa = ultima || '';
  const r = [];
  for (const e of entradas) {
    const x = { ...e, huellaAnterior: previa };
    x.huella = await huellaTexto(previa + contenido(x));
    previa = x.huella;
    r.push(x);
  }
  return { entradas: r, ultima: previa };
}

/** Verifica una cadena (entradas en orden de id). Devuelve { ok, total, rotaEn (id) , motivo }. */
export async function verificarCadena(entradas) {
  let previa = '';
  for (const e of entradas) {
    if (e.huellaAnterior !== previa) return { ok: false, total: entradas.length, rotaEn: e.id, motivo: 'falta o se cambió una entrada anterior' };
    if (await huellaTexto(previa + contenido(e)) !== e.huella) return { ok: false, total: entradas.length, rotaEn: e.id, motivo: 'el contenido de la entrada fue modificado' };
    previa = e.huella;
  }
  return { ok: true, total: entradas.length, rotaEn: null, motivo: '' };
}

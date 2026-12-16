// Sincronización (Etapa 7, D-30: preparada sin proveedor; docs/08 §3). Reglas puras, iguales en el dispositivo y en
// el servidor, para que todos lleguen al mismo resultado sin importar el orden en que se sincronicen:
// - Qué enviar: los registros del negocio que cambiaron después del último envío (el envoltorio ya guarda
//   `modificadoEn` y `version` en cada cambio; no hace falta otra bandeja ni migrar la base).
// - Cómo fusionar dos versiones del mismo registro:
//   · gana la más reciente (modificadoEn; a igual momento, la versión mayor; luego el texto, para que sea determinista);
//   · un registro anulado o eliminado no vuelve a quedar activo por un cambio de otro dispositivo;
//   · ventas y pedidos: además se juntan los abonos y las devoluciones de los dos lados (dinero que entró en cada
//     dispositivo no se pierde);
//   · si los dos cambiaron el mismo registro (contenidos distintos), queda un conflicto para revisar, con las dos
//     versiones. Ojo: el stock y el costo de un producto cambiados en dos dispositivos sin sincronizar entre medio
//     quedan con el valor del cambio más reciente; el conflicto los muestra para corregirlos (docs/08 §3).

import { compararTexto } from './text.js';

/** Listas internas con id que se juntan al fusionar (dinero y devoluciones). */
const LISTAS_QUE_SE_SUMAN = Object.freeze({ ventas: ['abonos', 'devoluciones'], pedidos: ['abonos'] });
const CERRADOS = new Set(['anulado', 'eliminado']);
const CAMPOS_ENVOLTORIO = ['negocioId', 'creadoEn', 'creadoPor', 'modificadoEn', 'modificadoPor', 'version', 'estadoRegistro'];

/** Cambios pendientes de enviar: por colección, los registros del negocio modificados después de `desde` (ISO). */
export function cambiosDesde(colecciones, desde, negocioId) {
  const r = {};
  for (const [c, lista] of Object.entries(colecciones)) {
    const cambiados = (lista || []).filter((x) => x && x.negocioId === negocioId && (!desde || String(x.modificadoEn || '') > desde));
    if (cambiados.length) r[c] = cambiados;
  }
  return r;
}

/** Momento del último cambio entre `cambios` (para avanzar el punto de envío). */
export function ultimoMomento(cambios, previo = '') {
  let m = previo || '';
  for (const lista of Object.values(cambios)) for (const x of lista) if (String(x.modificadoEn || '') > m) m = String(x.modificadoEn);
  return m;
}

/** -1, 0 o 1: cuál de las dos versiones es la más reciente. */
export function compararVersiones(a, b) {
  return compararTexto(String(a.modificadoEn || ''), String(b.modificadoEn || ''))
    || (Number(a.version) || 0) - (Number(b.version) || 0)
    || compararTexto(JSON.stringify(a), JSON.stringify(b));
}

const contenido = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !CAMPOS_ENVOLTORIO.includes(k)).sort(([a], [b]) => (a < b ? -1 : 1))));

function unirPorId(a = [], b = []) {
  const ids = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => x && !ids.has(x.id))];
}

/**
 * Fusiona la versión local y la remota de un registro de la colección `c`.
 * @returns {{ registro: Object, cambio: boolean, conflicto: null | { coleccion, id, ganador, perdedor } }}
 *   `cambio`: el resultado es distinto de la versión local (hay que guardarlo).
 */
export function fusionar(c, local, remoto) {
  if (!local) return { registro: remoto, cambio: true, conflicto: null };
  if (!remoto || remoto.id !== local.id) return { registro: local, cambio: false, conflicto: null };
  const orden = compararVersiones(local, remoto);
  if (orden === 0) return { registro: local, cambio: false, conflicto: null };
  const [ganador, perdedor] = orden > 0 ? [local, remoto] : [remoto, local];
  let registro = ganador;
  for (const campo of LISTAS_QUE_SE_SUMAN[c] || []) {
    if (Array.isArray(ganador[campo]) || Array.isArray(perdedor[campo])) {
      const unida = unirPorId(ganador[campo] || [], perdedor[campo] || []);
      if (unida.length !== (ganador[campo] || []).length) registro = { ...registro, [campo]: unida };
    }
  }
  if (CERRADOS.has(perdedor.estadoRegistro) && !CERRADOS.has(registro.estadoRegistro)) {
    registro = { ...registro, estadoRegistro: perdedor.estadoRegistro, ...(perdedor.anulacion ? { anulacion: perdedor.anulacion } : {}), ...(perdedor.eliminacion ? { eliminacion: perdedor.eliminacion } : {}) };
  }
  // Conflicto: los dos lados tenían contenidos distintos y ninguno venía del otro (misma versión de partida o el
  // perdedor tiene cambios que el ganador no vio). Se detecta cuando el perdedor no es una versión anterior sin más.
  const conflicto = Number(perdedor.version) >= Number(ganador.version) && contenido(perdedor) !== contenido(ganador)
    ? { coleccion: c, id: local.id, ganador, perdedor } : null;
  return { registro, cambio: registro !== local, conflicto };
}

/**
 * Aplica cambios remotos a las listas locales. Devuelve, por colección, la lista nueva (solo las que cambiaron) y
 * los conflictos encontrados.
 * @param {Object<string, Array>} locales  listas completas actuales
 * @param {Object<string, Array>} remotos  registros recibidos, por colección
 */
export function aplicarRemotos(locales, remotos) {
  const colecciones = {};
  const conflictos = [];
  for (const [c, lista] of Object.entries(remotos)) {
    if (!(c in locales)) continue;
    const porId = new Map(locales[c].map((r, i) => [r.id, i]));
    let nueva = null;
    for (const remoto of lista) {
      if (!remoto || typeof remoto.id !== 'string') continue;
      const i = porId.get(remoto.id);
      const actual = nueva || locales[c];
      const r = fusionar(c, i === undefined ? null : actual[i], remoto);
      if (r.conflicto) conflictos.push(r.conflicto);
      if (!r.cambio) continue;
      if (!nueva) nueva = [...locales[c]];
      if (i === undefined) { porId.set(remoto.id, nueva.length); nueva.push(r.registro); } else nueva[i] = r.registro;
    }
    if (nueva) colecciones[c] = nueva;
  }
  return { colecciones, conflictos };
}

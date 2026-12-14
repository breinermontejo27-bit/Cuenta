// Envoltorio de los registros (modelo de datos v2, docs/04_MODELO_DE_DATOS.md §1). Todo registro de negocio lleva:
//   negocioId      negocio al que pertenece (aislamiento multiempresa)
//   creadoEn       fecha y hora de creación (ISO 8601)        creadoPor      usuario que lo creó
//   modificadoEn   fecha y hora del último cambio              modificadoPor  usuario del último cambio
//   version        sube en cada cambio (auditoría y, más adelante, conflictos al sincronizar)
//   estadoRegistro 'activo' | 'anulado' | 'eliminado' (borrado lógico, Etapa 3)
// Se llama "estadoRegistro" y no "estado" porque los pedidos ya usan "estado" (pendiente, entregado, cancelado).
// Los campos se agregan AL FINAL del registro: los campos de siempre no cambian de valor ni de orden.

export const CAMPOS_ENVOLTORIO = Object.freeze(['negocioId', 'creadoEn', 'creadoPor', 'modificadoEn', 'modificadoPor', 'version', 'estadoRegistro']);

/** Copia del registro sin los campos del envoltorio (para comparar contenidos). */
export function sinEnvoltorio(r) {
  if (!r || typeof r !== 'object') return r;
  const copia = { ...r };
  for (const c of CAMPOS_ENVOLTORIO) delete copia[c];
  return copia;
}

/**
 * Sella un registro que se guarda: conserva lo que ya tenía del envoltorio (negocio, creación, estado) y actualiza
 * la modificación y la versión. `anterior` es la versión guardada del mismo registro (o null si es nuevo).
 */
export function sellar(registro, anterior, { negocioId, usuarioId, ahora }) {
  const base = anterior || {};
  return {
    ...registro,
    negocioId: registro.negocioId || base.negocioId || negocioId || undefined,
    creadoEn: registro.creadoEn || base.creadoEn || ahora,
    creadoPor: registro.creadoPor || base.creadoPor || usuarioId,
    modificadoEn: ahora,
    modificadoPor: usuarioId,
    version: Math.max(Number(base.version) || 0, Number(registro.version) || 0) + 1,
    estadoRegistro: registro.estadoRegistro || base.estadoRegistro || 'activo',
  };
}

/** Fecha y hora aproximada de creación de un registro antiguo, a partir de lo que guarda (o `porDefecto`). */
export function fechaCreacionAntigua(r, porDefecto) {
  if (Number(r.creadoTs) > 0) return new Date(Number(r.creadoTs)).toISOString();
  if (Number(r.ts) > 0) return new Date(Number(r.ts)).toISOString();
  if (typeof r.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.fecha)) return `${r.fecha}T12:00:00.000Z`;
  return porDefecto;
}

/**
 * Sella un registro que viene de la versión 1 (migración, restaurar un respaldo antiguo o traer la app anterior).
 * Si ya tiene negocio, no se toca. Queda con version 1, creado por "sistema".
 */
export function sellarAntiguo(r, negocioId, ahora) {
  if (r.negocioId) return r;
  const creadoEn = fechaCreacionAntigua(r, ahora);
  return { ...r, negocioId, creadoEn, creadoPor: 'sistema', modificadoEn: creadoEn, modificadoPor: 'sistema', version: 1, estadoRegistro: 'activo' };
}

/** Identificador nuevo, único entre dispositivos (UUID). */
export function nuevoUuid() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
  // Respaldo para navegadores sin randomUUID (contexto no seguro): 122 bits al azar con el formato de UUID v4.
  const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

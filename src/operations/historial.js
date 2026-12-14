// Historial de cambios (Etapa 3, docs/05 §4): leer la auditoría y verificar que nadie la alteró.

import { listarAuditoria, verificarAuditoria } from '../data/database.js';
import { sesionActual } from '../core/sesion.js';
import { coleccionCompleta } from '../core/state.js';
import { exigirPermiso } from './comun.js';

/** Últimas entradas del negocio actual (la más reciente primero); opcionalmente de una colección o un registro. */
export async function historialDeCambios({ coleccion = null, registroId = null, limite = 200 } = {}) {
  exigirPermiso('verHistorial');
  const { negocioId } = sesionActual();
  const entradas = await listarAuditoria({
    limite,
    filtro: (e) => (!negocioId || !e.negocioId || e.negocioId === negocioId)
      && (!coleccion || e.coleccion === coleccion) && (!registroId || e.registroId === registroId),
  });
  // Un cambio guarda solo los campos que cambiaron; para mostrar de qué registro se trata se usa el registro actual
  // (incluye los eliminados), o el que quedó en la entrada si ya no existe.
  const actuales = new Map();
  const actual = (c, id) => {
    if (!actuales.has(c)) { let l = []; try { l = coleccionCompleta(c); } catch (_) { /* colección sin lista (ajustes, '*') */ } actuales.set(c, new Map(l.map((r) => [r.id, r]))); }
    return actuales.get(c).get(id) || null;
  };
  return entradas.map((e) => ({ ...e, registro: actual(e.coleccion, e.registroId) || e.despues || e.antes || null }));
}

/** Verifica la cadena completa: { ok, total, rota? } */
export async function verificarHistorial() {
  exigirPermiso('verHistorial');
  return verificarAuditoria();
}

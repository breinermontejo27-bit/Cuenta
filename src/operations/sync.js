// Sincronización (Etapa 7, D-30: preparada sin proveedor; docs/08 §3). Un paso de sincronización del negocio activo
// con un transporte { enviar, recibir }: hoy solo el servidor simulado de las pruebas; cuando el dueño elija la nube,
// el transporte HTTP de services/sync/http.js. La app no sincroniza sola: nada sale del dispositivo.

import { coleccionCompleta } from '../core/state.js';
import { sesionActual } from '../core/sesion.js';
import { COLECCIONES } from '../core/config.js';
import { ErrorDeNegocio } from '../core/errors.js';
import { guardarCambios, leerMeta, guardarMeta } from '../data/database.js';
import { nuevoUuid } from '../data/envoltorio.js';
import { cambiosDesde, ultimoMomento, aplicarRemotos } from '../business/sync-rules.js';
import { exigirPermiso } from './comun.js';

const MAX_CONFLICTOS = 200;

/** Identificador de este dispositivo (se crea una vez y se guarda en la base). */
export async function idDispositivo() {
  let id = await leerMeta('dispositivoId');
  if (!id) { id = nuevoUuid(); await guardarMeta('dispositivoId', id); }
  return id;
}

/** Estado de la sincronización del negocio activo: { enviadoHasta, cursor, ultima, conflictos }. */
export async function estadoSincronizacion() {
  const { negocioId } = sesionActual();
  const punto = await leerMeta(`sync:${negocioId}`, { enviadoHasta: '', cursor: '', ultima: null });
  const conflictos = await leerMeta(`syncConflictos:${negocioId}`, []);
  return { ...punto, conflictos };
}

/**
 * Envía lo que cambió desde el último envío, recibe lo nuevo del servidor y lo fusiona (sin volver a sellar).
 * @returns {{ enviados: number, recibidos: number, aplicados: number, conflictos: number }}
 */
export async function sincronizar(transporte) {
  exigirPermiso('respaldos');
  const { negocioId } = sesionActual();
  if (!negocioId) throw new ErrorDeNegocio('Todavía no hay un negocio para sincronizar.');
  const dispositivoId = await idDispositivo();
  const punto = await leerMeta(`sync:${negocioId}`, { enviadoHasta: '', cursor: '', ultima: null });
  const todas = Object.fromEntries(COLECCIONES.map((c) => [c, coleccionCompleta(c)]));
  const pendientes = cambiosDesde(todas, punto.enviadoHasta, negocioId);
  const enviados = Object.values(pendientes).reduce((s, l) => s + l.length, 0);
  if (enviados) await transporte.enviar({ negocioId, dispositivoId, cambios: pendientes });
  const respuesta = await transporte.recibir({ negocioId, dispositivoId, desde: punto.cursor });
  // Solo se aceptan registros de este negocio y de colecciones conocidas (el servidor es la autoridad, pero el
  // dispositivo no mezcla datos ajenos aunque lleguen por error).
  const remotos = {};
  let recibidos = 0;
  for (const [c, lista] of Object.entries((respuesta && respuesta.cambios) || {})) {
    if (!COLECCIONES.includes(c) || !Array.isArray(lista)) continue;
    remotos[c] = lista.filter((r) => r && r.negocioId === negocioId);
    recibidos += remotos[c].length;
  }
  const { colecciones, conflictos } = aplicarRemotos(todas, remotos);
  const aplicados = Object.keys(colecciones).length;
  if (aplicados) await guardarCambios({ colecciones, completas: true, sinSellar: true, motivo: 'sincronización' });
  if (conflictos.length) {
    const previos = await leerMeta(`syncConflictos:${negocioId}`, []);
    const nuevos = conflictos.map((x) => ({ fecha: new Date().toISOString(), coleccion: x.coleccion, id: x.id, ganador: x.ganador, perdedor: x.perdedor }));
    await guardarMeta(`syncConflictos:${negocioId}`, [...previos, ...nuevos].slice(-MAX_CONFLICTOS));
  }
  await guardarMeta(`sync:${negocioId}`, {
    enviadoHasta: ultimoMomento(pendientes, punto.enviadoHasta),
    cursor: respuesta && respuesta.cursor !== undefined ? respuesta.cursor : punto.cursor,
    ultima: new Date().toISOString(),
  });
  return { enviados, recibidos, aplicados, conflictos: conflictos.length };
}

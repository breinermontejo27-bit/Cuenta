// Operaciones del taller (Etapa 6, bloque 4): transformaciones de metal y órdenes de trabajo. Cada caso de uso
// comprueba el permiso de inventario, aplica la regla pura y guarda todo en una sola transacción (con auditoría).

import { coleccion } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import {
  transformar as reglaTransformar, crearOrden as reglaCrear, entregarMaterial as reglaEntregar,
  devolverMaterial as reglaDevolver, cancelarOrden as reglaCancelar, terminarOrden as reglaTerminar,
} from '../business/fabrication-rules.js';
import { contexto } from './contexto.js';
import { exigir, buscar, reemplazar, exigirPermiso } from './comun.js';

/** Fundición o aleación: consume los lotes de origen y crea los resultantes con el costo trasladado. */
export async function registrarTransformacion(formulario) {
  exigirPermiso('inventario');
  const r = exigir(reglaTransformar(formulario, contexto(), {
    lotes: coleccion('lotes'), movimientos: coleccion('movimientosMaterial'), materiales: coleccion('materiales'), transformaciones: coleccion('transformaciones'),
  }));
  await guardarCambios({ colecciones: {
    transformaciones: [...coleccion('transformaciones'), r.transformacion],
    lotes: r.lotes,
    movimientosMaterial: [...coleccion('movimientosMaterial'), ...r.movimientos],
  }, motivo: 'transformación de metal' });
  return r.transformacion;
}

/** Orden de trabajo nueva. */
export async function crearOrden(formulario) {
  exigirPermiso('inventario');
  const lista = coleccion('ordenesTrabajo');
  const { orden } = exigir(reglaCrear(formulario, contexto(), lista));
  await guardarCambios({ colecciones: { ordenesTrabajo: [...lista, orden] } });
  return orden;
}

/** Entrega material de un lote al taller para la orden. */
export async function entregarMaterial(ordenId, formulario) {
  exigirPermiso('inventario');
  const movs = coleccion('movimientosMaterial');
  const lote = coleccion('lotes').find((l) => l.id === formulario.loteId) || null;
  const r = exigir(reglaEntregar(buscar('ordenesTrabajo', ordenId), lote, formulario, movs, contexto()));
  await guardarCambios({ colecciones: {
    ordenesTrabajo: reemplazar(coleccion('ordenesTrabajo'), r.orden),
    lotes: reemplazar(coleccion('lotes'), r.lote),
    movimientosMaterial: [...movs, r.movimiento],
  }, motivo: 'material al taller' });
  return r.orden;
}

/** Devuelve al lote material que sobró de una entrega. */
export async function devolverMaterial(ordenId, consumoId, formulario) {
  exigirPermiso('inventario');
  const orden = buscar('ordenesTrabajo', ordenId);
  const c = (orden.consumos || []).find((x) => x.id === consumoId);
  const lote = c ? coleccion('lotes').find((l) => l.id === c.loteId) || null : null;
  const movs = coleccion('movimientosMaterial');
  const r = exigir(reglaDevolver(orden, consumoId, formulario, lote, movs, contexto()));
  await guardarCambios({ colecciones: {
    ordenesTrabajo: reemplazar(coleccion('ordenesTrabajo'), r.orden),
    lotes: reemplazar(coleccion('lotes'), r.lote),
    movimientosMaterial: [...movs, r.movimiento],
  }, motivo: 'material devuelto del taller' });
  return r.orden;
}

/** Cancela la orden: el material vuelve a sus lotes. */
export async function cancelarOrden(ordenId, motivo) {
  exigirPermiso('inventario');
  const movs = coleccion('movimientosMaterial');
  const r = exigir(reglaCancelar(buscar('ordenesTrabajo', ordenId), motivo, coleccion('lotes'), movs, contexto()));
  await guardarCambios({ colecciones: {
    ordenesTrabajo: reemplazar(coleccion('ordenesTrabajo'), r.orden),
    lotes: r.lotes,
    movimientosMaterial: [...movs, ...r.movimientos],
  }, motivo: String(motivo || '').trim() });
  return r.orden;
}

/** Termina la orden: la pieza entra al inventario y, si se pagó la mano de obra, sale de la caja. */
export async function terminarOrden(ordenId, formulario) {
  exigirPermiso('inventario');
  const inv = coleccion('inventario');
  const r = exigir(reglaTerminar(buscar('ordenesTrabajo', ordenId), formulario, contexto(), inv));
  const cambios = {
    ordenesTrabajo: reemplazar(coleccion('ordenesTrabajo'), r.orden),
    inventario: r.esNuevo ? [...inv, r.producto] : reemplazar(inv, r.producto),
    movimientos: [...coleccion('movimientos'), r.movimiento],
  };
  if (r.gasto) cambios.gastos = [...coleccion('gastos'), r.gasto];
  await guardarCambios({ colecciones: cambios, motivo: 'orden de trabajo terminada' });
  return r.orden;
}

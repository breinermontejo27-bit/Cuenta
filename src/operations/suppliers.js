// Operaciones de proveedores y compras (Etapa 6, bloque 3). Cada caso de uso comprueba el permiso de inventario,
// aplica la regla pura y guarda todo en una sola transacción (con auditoría).

import { coleccion } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import {
  guardarProveedor as reglaProveedor, registrarCompra as reglaCompra, pagarCompra as reglaPagar, recibirCompra as reglaRecibir,
} from '../business/suppliers-rules.js';
import { contexto } from './contexto.js';
import { exigir, buscar, reemplazar, exigirPermiso, marcarEliminado } from './comun.js';

/** Un error de una línea se muestra junto al campo de esa línea (ids "ln<i>_<campo>"). */
function exigirLinea(r) {
  if (!r.ok && r.indice !== undefined) return exigir({ ok: false, campo: `ln${r.indice}_${r.campo}`, mensaje: r.mensaje || r.campo });
  return exigir(r);
}

/** Alta o edición de un proveedor. */
export async function guardarProveedor(id, formulario) {
  exigirPermiso('inventario');
  const anterior = id ? buscar('proveedores', id) : null;
  const lista = coleccion('proveedores');
  const { proveedor } = exigir(reglaProveedor(anterior, formulario, contexto(), lista));
  await guardarCambios({ colecciones: { proveedores: anterior ? reemplazar(lista, proveedor) : [...lista, proveedor] } });
  return proveedor;
}

/** Borrado lógico de un proveedor (queda en «Elementos eliminados»); sus compras se conservan. */
export async function eliminarProveedor(id, motivo = '') {
  exigirPermiso('inventario');
  const p = buscar('proveedores', id);
  await guardarCambios({ colecciones: { proveedores: reemplazar(coleccion('proveedores'), marcarEliminado(p, motivo)) }, motivo });
}

/**
 * Compra a proveedor: la compra, el pago inicial (si hubo) y, si ya llegó todo, la recepción. Juntos.
 * @param {{ proveedorId, fecha, notas, lineas, pago: { monto, metodo }, recibidaYa: boolean }} formulario
 */
export async function registrarCompra(formulario) {
  exigirPermiso('inventario');
  const ctx = contexto();
  const r = exigirLinea(reglaCompra(formulario, ctx, {
    proveedores: coleccion('proveedores'), compras: coleccion('compras'), inventario: coleccion('inventario'), materiales: coleccion('materiales'),
  }));
  let compra = r.compra;
  const cambios = {};
  if (r.gasto) cambios.gastos = [...coleccion('gastos'), r.gasto];
  if (formulario.recibidaYa) {
    const rec = exigirLinea(reglaRecibir(compra, null, { inventario: coleccion('inventario'), materiales: coleccion('materiales'), lotes: coleccion('lotes') }, ctx, compra.fecha));
    compra = rec.compra;
    Object.assign(cambios, aplicarRecepcion(rec));
  }
  cambios.compras = [...coleccion('compras'), compra];
  await guardarCambios({ colecciones: cambios, motivo: 'compra a proveedor' });
  return compra;
}

function aplicarRecepcion(rec) {
  const c = { inventario: rec.inventario };
  if (rec.movimientos.length) c.movimientos = [...coleccion('movimientos'), ...rec.movimientos];
  if (rec.lotes.length) {
    c.lotes = [...coleccion('lotes'), ...rec.lotes];
    c.movimientosMaterial = [...coleccion('movimientosMaterial'), ...rec.movimientosMaterial];
  }
  return c;
}

/** Recepción total o parcial. `cantidades`: { lineaId: unidades | true }. */
export async function recibirCompra(compraId, cantidades, fecha) {
  exigirPermiso('inventario');
  const compra = buscar('compras', compraId);
  const rec = exigirLinea(reglaRecibir(compra, cantidades, { inventario: coleccion('inventario'), materiales: coleccion('materiales'), lotes: coleccion('lotes') }, contexto(), fecha));
  await guardarCambios({ colecciones: { compras: reemplazar(coleccion('compras'), rec.compra), ...aplicarRecepcion(rec) }, motivo: 'recepción de compra' });
  return rec.compra;
}

/** Pago total o parcial a una compra (sale de la caja por el medio elegido). */
export async function pagarCompra(compraId, formulario) {
  exigirPermiso('inventario');
  const compra = buscar('compras', compraId);
  const proveedor = coleccion('proveedores').find((p) => p.id === compra.proveedorId) || null;
  const gastos = coleccion('gastos');
  const { gasto } = exigir(reglaPagar(compra, proveedor, gastos, formulario, contexto()));
  await guardarCambios({ colecciones: { gastos: [...gastos, gasto] }, motivo: 'pago a proveedor' });
  return gasto;
}

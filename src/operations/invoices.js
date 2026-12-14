// Operaciones de facturas: asignar folio y editar datos.

import { coleccion, obtenerAjustes } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import { asignarFolio, editarFactura as reglaEditar } from '../business/invoicing.js';
import { exigir, buscar, reemplazar, exigirPermiso } from './comun.js';
import { ErrorDeNegocio } from '../core/errors.js';
import { esAnulada } from '../business/sales-rules.js';

function noAnulada(venta) {
  if (esAnulada(venta)) throw new ErrorDeNegocio('Esta venta está anulada: no se puede facturar ni cambiar.');
  return venta;
}

/** Asigna el siguiente folio si la venta no lo tiene (RF-01). Venta y contador en la misma transacción. */
export async function generarFactura(ventaId) {
  exigirPermiso('vender');
  const venta = buscar('ventas', ventaId);
  if (!venta.folio) noAnulada(venta);
  const r = asignarFolio(venta, obtenerAjustes());
  if (r.asignado) await guardarCambios({ colecciones: { ventas: reemplazar(coleccion('ventas'), r.venta) }, ajustes: r.ajustes });
  return r.venta;
}

export async function editarFactura(ventaId, formulario) {
  exigirPermiso('vender');
  const { venta } = exigir(reglaEditar(noAnulada(buscar('ventas', ventaId)), formulario));
  await guardarCambios({ colecciones: { ventas: reemplazar(coleccion('ventas'), venta) } });
  return venta;
}

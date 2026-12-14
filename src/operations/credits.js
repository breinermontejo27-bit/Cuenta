// Operaciones de créditos: abono a una venta fiada y liquidación de la deuda de un cliente.

import { coleccion } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import { abonarVenta as reglaAbonar, liquidarDeuda as reglaLiquidar, corregirAbono as reglaCorregir, eliminarAbono as reglaEliminar } from '../business/payments.js';
import { ErrorDeValidacion, ErrorDeNegocio } from '../core/errors.js';
import { contexto } from './contexto.js';
import { exigir, buscar, reemplazar, exigirPermiso } from './comun.js';

export async function abonarVenta(ventaId, formulario) {
  exigirPermiso('vender');
  const r = reglaAbonar(buscar('ventas', ventaId), formulario, contexto());
  exigir(r.ok ? r : { ok: false, campo: 'monto' });
  await guardarCambios({ colecciones: { ventas: reemplazar(coleccion('ventas'), r.venta) } });
  return r.venta;
}

export async function liquidarDeuda(clienteId, metodo) {
  exigirPermiso('vender');
  await guardarCambios({ colecciones: { ventas: reglaLiquidar(coleccion('ventas'), clienteId, metodo, contexto()) } });
}

/**
 * Corrige un abono registrado (monto, fecha, nota, medio). `formatoDinero` arma el mensaje cuando el monto pasa
 * de lo que falta por pagar.
 */
export async function corregirAbono(ventaId, abonoId, formulario, formatoDinero = String) {
  exigirPermiso('corregirAbonos');
  const r = reglaCorregir(buscar('ventas', ventaId), abonoId, formulario, contexto());
  if (!r.ok) {
    if (r.error === 'monto') throw new ErrorDeValidacion('El monto debe ser mayor que 0.', 'monto');
    if (r.error === 'mayor-que-saldo') throw new ErrorDeValidacion(`El abono no puede ser mayor que lo que falta por pagar (${formatoDinero(r.maximo)}).`, 'monto');
    throw new ErrorDeNegocio('Ese abono ya no existe o la venta no es a crédito.');
  }
  await guardarCambios({ colecciones: { ventas: reemplazar(coleccion('ventas'), r.venta) } });
  return r.venta;
}

/** Elimina un abono registrado por error. */
export async function eliminarAbono(ventaId, abonoId) {
  exigirPermiso('corregirAbonos');
  const r = reglaEliminar(buscar('ventas', ventaId), abonoId);
  if (!r.ok) throw new ErrorDeNegocio('Ese abono ya no existe o la venta no es a crédito.');
  await guardarCambios({ colecciones: { ventas: reemplazar(coleccion('ventas'), r.venta) } });
  return r.venta;
}

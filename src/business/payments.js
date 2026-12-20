// Abonos, saldos y créditos de ventas (Etapa 1, Documento 2 §5: RC-01 … RC-06).

import { num, sumar } from './numbers.js';
import { compararTexto } from './text.js';
import { esPagoEnMetal } from './medios.js';

/** RC-01 · Total abonado a una venta (abonadoVenta, L555). */
export function abonadoVenta(venta) {
  return sumar(venta.abonos, (a) => num(a.monto));
}

/** RC-02 · Saldo de una venta: solo las fiadas tienen saldo (saldoVenta, L556). */
export function saldoVenta(venta) {
  // Una venta anulada (Etapa 3) ya no se debe.
  if (venta.estadoRegistro === 'anulado') return 0;
  // Una devolución (Etapa 4) baja primero la deuda: lo que bajó queda en devoluciones[].aDeuda.
  const devuelto = (venta.devoluciones || []).reduce((s, d) => s + num(d.aDeuda), 0);
  return venta.fiado ? Math.max(0, num(venta.total) - abonadoVenta(venta) - devuelto) : 0;
}

/** RC-03 · Deuda de un cliente (clienteSaldo, L557). */
export function deudaCliente(ventas, clienteId) {
  return ventas.filter((v) => v.clienteId === clienteId).reduce((s, v) => s + saldoVenta(v), 0);
}

/** Deuda de cada cliente (Map clienteId → deuda), en una sola pasada. Mismo resultado que deudaCliente. */
export function deudasPorCliente(ventas) {
  const r = new Map();
  for (const v of ventas) r.set(v.clienteId, (r.get(v.clienteId) || 0) + saldoVenta(v));
  return r;
}

/** D-85: venta de material a un proveedor (no es de ningún cliente). */
export const esVentaAProveedor = (v) => !!(v && v.proveedorId);

/**
 * RC-03 · Total por cobrar a los clientes (totalPorCobrarAll, L3673). Desde D-85 no incluye lo que deben los
 * proveedores por material que se les vendió (eso es porCobrarProveedores).
 */
export function totalPorCobrar(ventas) {
  return ventas.reduce((s, v) => s + (esVentaAProveedor(v) ? 0 : saldoVenta(v)), 0);
}

/** D-85 · Lo que deben los proveedores por material vendido (todos, o uno si se da su id). */
export function porCobrarProveedores(ventas, proveedorId = null) {
  return ventas.reduce((s, v) => s + (esVentaAProveedor(v) && (!proveedorId || v.proveedorId === proveedorId) ? saldoVenta(v) : 0), 0);
}

/** Clientes con deuda, de mayor a menor (openCreditosAjustes, L3676). Solo clientes que existen. */
export function deudores(clientes, ventas) {
  return clientes.map((c) => ({ cliente: c, deuda: deudaCliente(ventas, c.id) }))
    .filter((x) => x.deuda > 0)
    .sort((a, b) => b.deuda - a.deuda);
}

/** Ventas con saldo de un cliente, de la más antigua a la más nueva (openCreditoCliente, L3716). */
export function ventasConSaldo(ventas, clienteId) {
  return ventas.filter((v) => v.clienteId === clienteId && saldoVenta(v) > 0).sort((a, b) => compararTexto(a.fecha, b.fecha));
}

/** Ventas fiadas de un cliente, de la más nueva a la más antigua (formulario de cliente, L1929). */
export function ventasFiadasCliente(ventas, clienteId) {
  return ventas.filter((v) => v.clienteId === clienteId && v.fiado && v.estadoRegistro !== 'anulado').sort((a, b) => compararTexto(b.fecha, a.fecha));
}

/**
 * RC-04 · Abono a una venta a crédito (openAbonoForm, L602–616).
 * El monto se limita en silencio al saldo; un monto ≤ 0 no se acepta.
 * @returns {{ ok: false } | { ok: true, venta: Object }}
 */
export function abonarVenta(venta, { monto, fecha, nota, metodo }, { hoy, nuevoId }) {
  const montoFinal = Math.min(num(monto), saldoVenta(venta));
  if (montoFinal <= 0) return { ok: false };
  return {
    ok: true,
    venta: { ...venta, abonos: [...(venta.abonos || []), { id: nuevoId(), fecha: fecha || hoy, monto: montoFinal, nota: String(nota || '').trim(), metodo }] },
  };
}

/**
 * RC-05 · Liquidar la deuda de un cliente: un abono por el saldo de cada venta fiada (L3772–3779).
 * @returns {Array} lista de ventas nueva
 */
export function liquidarDeuda(ventas, clienteId, metodo, { hoy, nuevoId }) {
  return ventas.map((x) => {
    if (x.clienteId !== clienteId || !x.fiado) return x;
    const saldo = saldoVenta(x);
    if (saldo <= 0) return x;
    return { ...x, abonos: [...(x.abonos || []), { id: nuevoId(), fecha: hoy, monto: saldo, nota: 'Liquidación', metodo }] };
  });
}

// ---------------- Corregir o eliminar un abono (créditos, dic-2026) ----------------

/** Solo se corrigen abonos de ventas a crédito (las de contado no tienen saldo que corregir). */
export function puedeCorregirAbonos(venta) {
  return !!venta && venta.fiado === true && venta.estadoRegistro !== 'anulado';
}

/**
 * Corrige un abono ya registrado: monto, fecha, nota y medio. El nuevo monto debe ser mayor que 0 y no puede
 * pasar de lo que falta por pagar contando el monto anterior del mismo abono (máximo = saldo + monto anterior).
 * Queda marcado con la fecha de la corrección (`corregido`). No cambia nada más de la venta.
 * Un abono en oro o plata no se corrige (error 'metal').
 * @returns {{ ok: true, venta: Object } | { ok: false, error: 'no-credito'|'no-existe'|'metal'|'monto'|'mayor-que-saldo', maximo?: number }}
 */
export function corregirAbono(venta, abonoId, { monto, fecha, nota, metodo }, { hoy }) {
  if (!puedeCorregirAbonos(venta)) return { ok: false, error: 'no-credito' };
  const anterior = (venta.abonos || []).find((a) => a.id === abonoId);
  if (!anterior) return { ok: false, error: 'no-existe' };
  if (esPagoEnMetal(anterior)) return { ok: false, error: 'metal' }; // bloque 2b: su metal ya es un lote
  const nuevo = num(monto);
  if (!(nuevo > 0)) return { ok: false, error: 'monto' };
  const maximo = saldoVenta(venta) + num(anterior.monto);
  if (nuevo > maximo + 1e-9) return { ok: false, error: 'mayor-que-saldo', maximo };
  const corregido = { ...anterior, monto: nuevo, fecha: fecha || anterior.fecha, nota: String(nota || '').trim(), metodo: metodo || anterior.metodo, corregido: hoy };
  return { ok: true, venta: { ...venta, abonos: venta.abonos.map((a) => (a.id === abonoId ? corregido : a)) } };
}

/** Elimina un abono registrado por error: el saldo de la venta vuelve a subir en ese monto. */
export function eliminarAbono(venta, abonoId) {
  if (!puedeCorregirAbonos(venta)) return { ok: false, error: 'no-credito' };
  const abono = (venta.abonos || []).find((a) => a.id === abonoId);
  if (!abono) return { ok: false, error: 'no-existe' };
  if (esPagoEnMetal(abono)) return { ok: false, error: 'metal' };
  return { ok: true, venta: { ...venta, abonos: venta.abonos.filter((a) => a.id !== abonoId) } };
}

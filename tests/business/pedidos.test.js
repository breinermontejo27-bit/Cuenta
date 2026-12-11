// Pedidos, encargos y apartados (dic-2026, autorizado por el dueño): saldo con descuento, devolución al cancelar que
// no resta ganancia, y la ganancia se registra una sola vez, al entregar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalPendiente, saldoDetallePendiente, abonarPendiente, abonarApartado, saldoApartado, entregarPendiente, cancelarPendiente } from '../../src/business/orders-rules.js';
import { gananciaDe, resumenCaja, rangoMes, flujo, resumenReportes } from '../../src/business/accounting.js';
import { comprobanteDeAbono } from '../../src/business/invoicing.js';

let n = 0;
const ctx = { hoy: '2026-12-11', ahora: 1, nuevoId: () => 'x' + (++n) };
const inv = [{ id: 'p1', nombre: 'Anillo', precio: 100000, costo: 40000, stock: 5 }];
const pedido = (extra = {}) => ({ id: 'q1', tipo: 'pedido', estado: 'pendiente', clienteId: 'c1', clienteNombre: 'Laura', items: [{ productoId: 'p1', nombre: 'Anillo', precio: 100000, cantidad: 1 }], anticipo: 0, abonos: [], ...extra });

test('total real: (suma − descuento) × (1 + impuesto), igual al de la venta al entregar', () => {
  assert.equal(totalPendiente(pedido()), 100000);
  assert.equal(totalPendiente(pedido({ descuentoPct: 10 })), 90000);
  assert.equal(totalPendiente(pedido({ descuentoPct: 10 }), 19), 107100);
  const r = entregarPendiente(pedido({ descuentoPct: 10 }), { pagaAhora: true, metodo: 'efectivo' }, { inventario: inv, clientes: [{ id: 'c1' }], impuestoPct: 19, ...ctx });
  assert.equal(r.venta.total, totalPendiente(pedido({ descuentoPct: 10 }), 19));
});

test('el caso del dueño: con 10 % de descuento ya no se puede abonar más que el total real', () => {
  const p = pedido({ descuentoPct: 10 });
  assert.equal(saldoDetallePendiente(p), 90000);
  const malo = abonarPendiente(p, { monto: '100000', fecha: '2026-12-11', metodo: 'efectivo' }, ctx);
  assert.deepEqual([malo.ok, malo.error, malo.saldo], [false, 'mayor-que-saldo', 90000]);
  const bien = abonarPendiente(p, { monto: '90000', fecha: '2026-12-11', metodo: 'efectivo' }, ctx);
  assert.equal(bien.ok, true);
  assert.equal(saldoDetallePendiente(bien.pendiente), 0);
  const r = entregarPendiente(bien.pendiente, { pagaAhora: true, metodo: 'efectivo' }, { inventario: inv, clientes: [{ id: 'c1' }], impuestoPct: 0, ...ctx });
  assert.equal(r.venta.total, 90000);
  assert.deepEqual(r.venta.abonos.map((a) => a.monto), [90000], 'no se cobra un saldo extra al entregar');
  assert.equal(resumenCaja({ ventas: [r.venta], pedidos: [], gastos: [] }, rangoMes('2026-12'), ctx.hoy).ingresos, 90000);
});

test('con impuesto: el saldo del pedido lo incluye (antes se cobraba al entregar sin haberlo mostrado)', () => {
  const p = pedido({ anticipo: 50000, abonos: [{ id: 'a', fecha: '2026-12-01', monto: 50000, metodo: 'efectivo' }] });
  assert.equal(saldoDetallePendiente(p, 19), 69000);
  assert.equal(abonarPendiente(p, { monto: '69000', fecha: '2026-12-11', metodo: 'efectivo' }, { ...ctx, impuestoPct: 19 }).ok, true);
  assert.equal(abonarPendiente(p, { monto: '69001', fecha: '2026-12-11', metodo: 'efectivo' }, { ...ctx, impuestoPct: 19 }).ok, false);
});

test('apartados: también aplican el descuento si lo tienen; sin descuento no cambian', () => {
  const a = pedido({ tipo: 'apartado', descuentoPct: 20 });
  assert.equal(saldoApartado(a, 0), 80000);
  assert.equal(abonarApartado(a, { monto: '80001', fecha: '2026-12-11', metodo: 'efectivo' }, { impuestoPct: 0, nuevoId: ctx.nuevoId }).ok, false);
  assert.equal(saldoApartado(pedido({ tipo: 'apartado' }), 19), 119000);
});

test('flujo y comprobante usan el total real', () => {
  const p = pedido({ descuentoPct: 10, anticipo: 30000, abonos: [{ id: 'a', fecha: '2026-12-01', monto: 30000, metodo: 'efectivo' }] });
  assert.equal(flujo({ ventas: [], pedidos: [p], gastos: [] }, ctx.hoy).porPedidos, 60000);
  const c = comprobanteDeAbono(p, { id: 'c1' }, 5, ctx.hoy);
  assert.deepEqual([c.sumaItems, c.descuentoPct, c.descuentoMonto, c.total, c.impuesto], [100000, 10, 10000, 90000, 0]);
});

test('cancelar: la devolución sale de la caja pero NO resta ganancia (tipo devolucion)', () => {
  const p = pedido({ anticipo: 25000, abonos: [{ id: 'a', fecha: '2026-12-05', monto: 15000, metodo: 'efectivo' }, { id: 'b', fecha: '2026-12-06', monto: 10000, metodo: 'tarjeta' }] });
  const r = cancelarPendiente(p, ctx);
  assert.deepEqual(r.devoluciones.map((g) => [g.tipo, g.metodo, g.monto, g.fecha, g.categoria]), [['devolucion', 'efectivo', 15000, '2026-12-11', 'Devolución'], ['devolucion', 'tarjeta', 10000, '2026-12-11', 'Devolución']]);
  const datos = { ventas: [], pedidos: [r.pendiente], gastos: r.devoluciones };
  const caja = resumenCaja(datos, rangoMes('2026-12'), ctx.hoy);
  assert.deepEqual([caja.ingresos, caja.gastosTot, caja.devoluciones, caja.otros, caja.neto], [25000, 25000, 25000, 0, 0]);
  const g = gananciaDe([], r.devoluciones);
  assert.deepEqual([g.devoluciones, g.otros, g.ganancia], [25000, 0, 0]);
  assert.equal(resumenReportes({ ventas: [], gastos: r.devoluciones, inventario: [] }, 'mes', {}, ctx.hoy).periodo.ganancia, 0);
});

test('las devoluciones antiguas (tipo general) siguen como estaban: no se reinterpretan datos históricos', () => {
  const vieja = { id: 'g', tipo: 'general', metodo: 'efectivo', descripcion: 'Devolución por pedido cancelado · Ana', monto: 20000, fecha: '2026-11-02', categoria: 'Devolución' };
  assert.equal(gananciaDe([], [vieja]).ganancia, -20000);
});

test('la ganancia se registra una sola vez, al entregar, con la fecha de entrega', () => {
  let p = pedido({ anticipo: 30000, fechaAnticipo: '2026-11-20', abonos: [{ id: 'a', fecha: '2026-11-20', monto: 30000, metodo: 'efectivo' }] });
  const antes = resumenReportes({ ventas: [], gastos: [], inventario: inv }, 'todo', {}, ctx.hoy).periodo;
  assert.equal(antes.ganancia, 0, 'un pedido pendiente no da ganancia');
  const r = entregarPendiente(p, { pagaAhora: true, metodo: 'efectivo' }, { inventario: inv, clientes: [{ id: 'c1' }], impuestoPct: 0, ...ctx });
  const ventas = [r.venta];
  assert.equal(r.venta.fecha, '2026-12-11');
  assert.equal(resumenReportes({ ventas, gastos: [], inventario: inv }, 'mes', {}, ctx.hoy).periodo.ganancia, 60000);
  assert.equal(resumenReportes({ ventas, gastos: [], inventario: inv }, 'anterior', {}, ctx.hoy).periodo.ganancia, 0);
  const caja = resumenCaja({ ventas, pedidos: [r.pendiente], gastos: [] }, () => true, ctx.hoy);
  assert.equal(caja.ingresos, 100000, 'el anticipo no se cuenta dos veces en caja');
});

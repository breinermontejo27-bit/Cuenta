// Créditos (dic-2026): corregir y eliminar un abono registrado por error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abonarVenta, corregirAbono, eliminarAbono, puedeCorregirAbonos, saldoVenta, abonadoVenta } from '../../src/business/payments.js';
import { resumenCaja, rangoDia } from '../../src/business/accounting.js';
import { revisarRegistro } from '../../src/data/schema.js';

let n = 0;
const ctx = { hoy: '2026-12-08', nuevoId: () => 'a' + (++n) };
const venta = { id: 'v1', clienteId: 'c1', clienteNombre: 'Laura', fecha: '2026-12-01', total: 90000, costoTotal: 40000, fiado: true, abonos: [], items: [{ nombre: 'Collar', precio: 90000, cantidad: 1 }] };

test('el caso del dueño: un abono completo registrado por error se corrige a parcial y el saldo vuelve', () => {
  const pagada = abonarVenta(venta, { monto: '90000', fecha: '2026-12-05', nota: '', metodo: 'efectivo' }, ctx).venta;
  assert.equal(saldoVenta(pagada), 0);
  const id = pagada.abonos[0].id;
  const r = corregirAbono(pagada, id, { monto: '30000', fecha: '2026-12-05', nota: 'Era parcial', metodo: 'efectivo' }, ctx);
  assert.equal(r.ok, true);
  assert.equal(saldoVenta(r.venta), 60000);
  assert.deepEqual(r.venta.abonos[0], { id, fecha: '2026-12-05', monto: 30000, nota: 'Era parcial', metodo: 'efectivo', corregido: '2026-12-08' });
  assert.deepEqual(revisarRegistro('ventas', r.venta), []);
  // la caja del día del abono se recalcula con el monto correcto
  assert.equal(resumenCaja({ ventas: [pagada], pedidos: [], gastos: [] }, rangoDia('2026-12-05'), ctx.hoy).efectivo, 90000);
  assert.equal(resumenCaja({ ventas: [r.venta], pedidos: [], gastos: [] }, rangoDia('2026-12-05'), ctx.hoy).efectivo, 30000);
});

test('corregir: fecha, nota y medio; lo demás de la venta no cambia', () => {
  const v = abonarVenta(venta, { monto: '20000', fecha: '2026-12-02', nota: '', metodo: 'efectivo' }, ctx).venta;
  const id = v.abonos[0].id;
  const r = corregirAbono(v, id, { monto: '20000', fecha: '2026-12-03', nota: 'Nequi', metodo: 'tarjeta' }, ctx);
  assert.deepEqual([r.venta.abonos[0].fecha, r.venta.abonos[0].nota, r.venta.abonos[0].metodo], ['2026-12-03', 'Nequi', 'tarjeta']);
  assert.deepEqual({ ...r.venta, abonos: v.abonos }, v);
  assert.equal(resumenCaja({ ventas: [r.venta], pedidos: [], gastos: [] }, rangoDia('2026-12-03'), ctx.hoy).tarjeta, 20000);
});

test('corregir: no acepta 0, negativos ni más de lo que falta por pagar (contando el monto anterior)', () => {
  let v = abonarVenta(venta, { monto: '50000', fecha: '', nota: '', metodo: 'efectivo' }, ctx).venta;
  v = abonarVenta(v, { monto: '10000', fecha: '', nota: '', metodo: 'efectivo' }, ctx).venta; // saldo 30.000
  const id = v.abonos[1].id;
  assert.deepEqual(corregirAbono(v, id, { monto: '0' }, ctx), { ok: false, error: 'monto' });
  assert.deepEqual(corregirAbono(v, id, { monto: '-5' }, ctx), { ok: false, error: 'monto' });
  assert.deepEqual(corregirAbono(v, id, { monto: '40001' }, ctx), { ok: false, error: 'mayor-que-saldo', maximo: 40000 });
  const r = corregirAbono(v, id, { monto: '40000' }, ctx);
  assert.equal(r.ok, true);
  assert.equal(saldoVenta(r.venta), 0);
  assert.equal(abonadoVenta(r.venta), 90000);
});

test('eliminar un abono: el saldo sube en ese monto y los demás abonos quedan iguales', () => {
  let v = abonarVenta(venta, { monto: '30000', fecha: '2026-12-02', nota: '', metodo: 'efectivo' }, ctx).venta;
  v = abonarVenta(v, { monto: '60000', fecha: '2026-12-05', nota: '', metodo: 'efectivo' }, ctx).venta;
  const r = eliminarAbono(v, v.abonos[1].id);
  assert.equal(saldoVenta(r.venta), 60000);
  assert.deepEqual(r.venta.abonos, [v.abonos[0]]);
});

test('solo ventas a crédito; un abono que no existe se rechaza', () => {
  const contado = { ...venta, fiado: false, abonos: [{ id: 'x', fecha: '2026-12-01', monto: 90000, metodo: 'efectivo' }] };
  assert.equal(puedeCorregirAbonos(contado), false);
  assert.deepEqual(corregirAbono(contado, 'x', { monto: '1' }, ctx), { ok: false, error: 'no-credito' });
  assert.deepEqual(eliminarAbono(contado, 'x'), { ok: false, error: 'no-credito' });
  assert.deepEqual(corregirAbono(venta, 'nada', { monto: '1' }, ctx), { ok: false, error: 'no-existe' });
  assert.deepEqual(eliminarAbono(venta, 'nada'), { ok: false, error: 'no-existe' });
});

test('registrar abono con el monto vacío ya no se acepta (antes venía lleno con el saldo)', () => {
  assert.deepEqual(abonarVenta(venta, { monto: '', fecha: '', nota: '', metodo: 'efectivo' }, ctx), { ok: false });
});

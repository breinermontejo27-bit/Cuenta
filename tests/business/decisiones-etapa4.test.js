// Decisiones del dueño aplicadas en Etapa 4: D4-03 (el asistente guarda el descuento del pendiente) y
// D4-07 (cada abono conserva el número de su comprobante).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendienteDesdeAsistente, descuentoComoPorcentaje, totalPendiente, entregarPendiente } from '../../src/business/orders-rules.js';
import { numeroDeComprobante, comprobanteDeAbono } from '../../src/business/invoicing.js';
import { totalesVenta } from '../../src/business/sales-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = () => ({ hoy: '2026-12-20', ahora: 1, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const cliente = { id: 'c1', nombre: 'Ana' };
const carrito = [{ productoId: 'p1', nombre: 'Anillo', precioUnit: 50000, costo: 20000, cantidad: 2 }, { productoId: 'p2', nombre: 'Dije', precioUnit: 30000, costo: 9000, cantidad: 1 }];
const datos = (descuento) => ({ tipo: 'pedido', cliente, carrito, fecha: '2026-12-30', anticipo: '10000', fechaAnticipo: '', metodo: 'efectivo', notas: '', descuento });

test('D4-03 · descuento en % del asistente: queda en el pendiente y el total coincide con el del asistente', () => {
  const p = pendienteDesdeAsistente(datos({ tipo: 'pct', valor: 15 }), ctx());
  assert.equal(p.descuentoPct, 15);
  assert.equal(totalPendiente(p, 19), Math.round(totalesVenta(carrito.map((c) => ({ ...c })), { tipo: 'pct', valor: 15 }, 19).total * 100) / 100);
});

test('D4-03 · descuento escrito como total a cobrar: se guarda el porcentaje exacto y el total es el mismo', () => {
  const p = pendienteDesdeAsistente(datos({ tipo: 'monto', valor: 13000 }), ctx());
  assert.equal(p.descuentoPct, 10); // 13.000 de 130.000
  assert.equal(totalPendiente(p, 0), 117000);
  const raro = pendienteDesdeAsistente(datos({ tipo: 'monto', valor: 10000 }), ctx());
  assert.equal(totalPendiente(raro, 0), 120000);
});

test('D4-03 · sin descuento el pendiente queda igual que antes (sin la clave) y es válido', () => {
  for (const d of [undefined, null, { tipo: 'monto', valor: 0 }, { tipo: 'pct', valor: '' }]) {
    const p = pendienteDesdeAsistente(datos(d), ctx());
    assert.ok(!('descuentoPct' in p), JSON.stringify(d));
  }
  assert.equal(descuentoComoPorcentaje({ tipo: 'pct', valor: 140 }, 1000), 100);
  assert.equal(descuentoComoPorcentaje({ tipo: 'monto', valor: 5 }, 0), 0);
  assert.deepEqual(revisarRegistro('pedidos', pendienteDesdeAsistente(datos({ tipo: 'pct', valor: 5 }), ctx())), []);
});

test('D4-03 · al entregar, la venta cobra el total con el descuento guardado', () => {
  const p = pendienteDesdeAsistente(datos({ tipo: 'pct', valor: 20 }), ctx());
  const inventario = [{ id: 'p1', nombre: 'Anillo', stock: 5, costo: 20000, precio: 50000 }, { id: 'p2', nombre: 'Dije', stock: 5, costo: 9000, precio: 30000 }];
  const r = entregarPendiente(p, { pagaAhora: true, metodo: 'efectivo' }, { inventario, clientes: [cliente], impuestoPct: 0, ...ctx() });
  assert.ok(r.ok);
  assert.equal(r.venta.total, 104000);
});

test('D4-07 · el primer comprobante toma un número y lo guarda en el último abono; al reabrirlo se reutiliza', () => {
  const p = { id: 'x', tipo: 'apartado', clienteId: 'c1', clienteNombre: 'Ana', items: [{ nombre: 'Anillo', precio: 100, cantidad: 1 }], abonos: [{ id: 'a1', fecha: '2026-12-01', monto: 30, metodo: 'efectivo' }] };
  const r1 = numeroDeComprobante(p, { siguienteComprobante: 7 });
  assert.deepEqual([r1.numero, r1.nuevo, r1.ajustes.siguienteComprobante, r1.pendiente.abonos[0].comprobante], [7, true, 8, 7]);
  const r2 = numeroDeComprobante(r1.pendiente, r1.ajustes);
  assert.deepEqual([r2.numero, r2.nuevo, r2.ajustes.siguienteComprobante], [7, false, 8]);
  // Un abono nuevo recibe su propio número; el anterior conserva el suyo.
  const conOtro = { ...r2.pendiente, abonos: [...r2.pendiente.abonos, { id: 'a2', fecha: '2026-12-05', monto: 20, metodo: 'tarjeta' }] };
  const r3 = numeroDeComprobante(conOtro, r2.ajustes);
  assert.deepEqual([r3.numero, r3.nuevo, r3.pendiente.abonos.map((a) => a.comprobante)], [8, true, [7, 8]]);
  assert.equal(comprobanteDeAbono(r3.pendiente, cliente, r3.numero, '2026-12-05').folio, 8);
  assert.deepEqual(revisarRegistro('pedidos', r3.pendiente), []);
});

test('D4-07 · pendiente sin abonos: el número queda en el pendiente; sin contador empieza en 1', () => {
  const p = { id: 'y', tipo: 'pedido', clienteNombre: 'Ana', items: [], abonos: [] };
  const r = numeroDeComprobante(p, {});
  assert.deepEqual([r.numero, r.pendiente.comprobante, r.ajustes.siguienteComprobante], [1, 1, 2]);
  assert.equal(numeroDeComprobante(r.pendiente, r.ajustes).nuevo, false);
});

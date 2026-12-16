// Etapa 8 · validación de entradas decidida por el dueño: gastos mayores que 0, anticipos entre 0 y el total,
// precios de venta no negativos (0 sigue permitido) y cantidades y descuentos válidos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gastoGeneral, editarGasto } from '../../src/business/expenses-rules.js';
import { revisarAnticipo, totalPendiente } from '../../src/business/orders-rules.js';
import { revisarCarrito } from '../../src/business/sales-rules.js';
import { MENSAJES } from '../../src/business/validation.js';

const ctx = { hoy: '2026-12-16', nuevoId: () => 'g1' };
const f = (monto) => ({ descripcion: 'Bolsas', monto, fecha: '', categoria: '', metodo: 'efectivo' });

test('gasto: el monto debe ser mayor que 0 (al crear y al corregir)', () => {
  for (const m of ['-5000', '0', '', 'abc', 'Infinity', null]) {
    assert.deepEqual(gastoGeneral(f(m), ctx), { ok: false, campo: 'monto' }, `crear ${m}`);
    assert.deepEqual(editarGasto({ id: 'g0', monto: 10 }, f(m), ctx), { ok: false, campo: 'monto' }, `editar ${m}`);
  }
  assert.equal(gastoGeneral(f('4000'), ctx).gasto.monto, 4000);
  assert.equal(gastoGeneral(f('0.5'), ctx).gasto.monto, 0.5);
  assert.equal(editarGasto({ id: 'g0', monto: 10 }, f('12'), ctx).gasto.monto, 12);
  // La descripción se sigue revisando primero (mismo orden que antes).
  assert.deepEqual(gastoGeneral({ ...f('-1'), descripcion: ' ' }, ctx), { ok: false, campo: 'descripcion' });
  assert.ok(MENSAJES.monto);
});

test('anticipo: de 0 al total del pendiente', () => {
  const total = totalPendiente({ items: [{ precio: 90000, cantidad: 1 }], descuentoPct: 10 }, 0); // 81.000
  assert.equal(total, 81000);
  assert.deepEqual(revisarAnticipo('', total), { ok: true });
  assert.deepEqual(revisarAnticipo('0', total), { ok: true });
  assert.deepEqual(revisarAnticipo('81000', total), { ok: true });
  assert.deepEqual(revisarAnticipo('-500', total), { ok: false, campo: 'anticipo', mensaje: 'anticipoNegativo' });
  assert.deepEqual(revisarAnticipo('81001', total), { ok: false, campo: 'anticipo', mensaje: 'anticipoMayor' });
  assert.ok(MENSAJES.anticipoNegativo && MENSAJES.anticipoMayor);
});

test('carrito: cantidades > 0, precios ≥ 0 (0 permitido) y descuento válido', () => {
  const it = (cantidad, precioUnit) => ({ cantidad, precioUnit });
  assert.deepEqual(revisarCarrito([it(1, 90000), it(2, 0)]), { ok: true });
  assert.deepEqual(revisarCarrito([it(0, 1)]), { ok: false, error: 'cantidad' });
  assert.deepEqual(revisarCarrito([it(-2, 1)]), { ok: false, error: 'cantidad' });
  assert.deepEqual(revisarCarrito([it(1, -100)]), { ok: false, error: 'precioNegativo' });
  assert.deepEqual(revisarCarrito([it(1, NaN)]), { ok: false, error: 'precioNegativo' });
  assert.deepEqual(revisarCarrito([it(1, 1)], { tipo: 'pct', valor: 200 }), { ok: false, error: 'descuentoInvalido' });
  assert.deepEqual(revisarCarrito([it(1, 1)], { tipo: 'monto', valor: -5 }), { ok: false, error: 'descuentoInvalido' });
  assert.deepEqual(revisarCarrito([it(1, 1)], { tipo: 'pct', valor: 100 }), { ok: true });
  for (const k of ['cantidad', 'precioNegativo', 'descuentoInvalido']) assert.ok(MENSAJES[k], k);
});

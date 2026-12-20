// D-85 · Venta de material: gramos de un lote × precio por gramo, como una venta (el dinero entra a la caja) y los
// gramos salen del lote; si la venta se anula o se devuelve, los gramos vuelven al lote.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  itemDeVentaMaterial, salidaPorVenta, devolverMaterialVendido, precioGramoSugerido, disponibleDe,
} from '../../src/business/materials-rules.js';
import { construirVenta } from '../../src/business/sales-rules.js';
import { MENSAJES } from '../../src/business/validation.js';

let n = 0;
const ctx = { hoy: '2026-12-20', ahora: 1, nuevoId: () => 'id' + (++n) };
const material = { id: 'm1', nombre: 'Oro 18k', precios: [{ fecha: '2026-12-01', precio: 320000 }] };
const lote = { id: 'l1', materialId: 'm1', codigo: 'ORO-0001', pesoNeto: 10, costo: 2000000, leyDeclarada: 750, leyVerificada: '' };
const movs = [{ id: 'e', loteId: 'l1', tipo: 'entrada', peso: 10 }];

test('precio por gramo sugerido = referencia × ley / 1000', () => {
  assert.equal(precioGramoSugerido(material, lote, '2026-12-20'), 240000);
  assert.equal(precioGramoSugerido({ ...material, precios: [] }, lote, '2026-12-20'), 0);
});

test('ítem de la venta: gramos × precio, costo proporcional y vínculo al lote', () => {
  const r = itemDeVentaMaterial(lote, material, { peso: '4', precioGramo: '250000' }, movs);
  assert.equal(r.ok, true);
  assert.equal(r.item.productoId, null);
  assert.equal(r.item.precioUnit, 1000000);
  assert.equal(r.item.cantidad, 1);
  assert.equal(r.item.costo, 800000);
  assert.equal(r.item.nombre, 'Oro 18k · 4 g (ORO-0001)');
  assert.deepEqual(r.item.lote, { loteId: 'l1', materialId: 'm1', codigo: 'ORO-0001', peso: 4, ley: 750, precioGramo: 250000 });
});

test('ítem de la venta: gramos y precio válidos, sin pasar de lo que hay', () => {
  for (const p of ['0', '-1', '', 'x']) assert.deepEqual(itemDeVentaMaterial(lote, material, { peso: p, precioGramo: 1 }, movs), { ok: false, campo: 'pesoVenta' });
  assert.deepEqual(itemDeVentaMaterial(lote, material, { peso: '10.001', precioGramo: 1 }, movs), { ok: false, campo: 'pesoVenta', mensaje: 'pesoDisponible' });
  assert.equal(itemDeVentaMaterial(lote, material, { peso: '10', precioGramo: 1 }, movs).ok, true);
  for (const p of ['0', '-5', '']) assert.deepEqual(itemDeVentaMaterial(lote, material, { peso: 1, precioGramo: p }, movs), { ok: false, campo: 'precioGramo' });
  assert.ok(MENSAJES.pesoVenta && MENSAJES.precioGramo && MENSAJES.pesoDisponible);
});

test('la venta guarda el ítem con su lote y el efectivo entra completo', () => {
  const { item } = itemDeVentaMaterial(lote, material, { peso: 4, precioGramo: 250000 }, movs);
  const cliente = { id: '', nombre: 'Fundidora Andes' }; // se le vende a un proveedor, sin cliente
  const v = construirVenta({ cliente, carrito: [item], descuento: { tipo: 'monto', valor: 0 }, impuestoPct: 0, notas: '', medio: 'efectivo', montos: {} }, ctx);
  assert.equal(v.total, 1000000);
  assert.equal(v.gananciaEstimada, 200000);
  assert.equal(v.fiado, false);
  assert.deepEqual(v.abonos.map((a) => [a.metodo, a.monto]), [['efectivo', 1000000]]);
  assert.equal(v.items[0].lote.loteId, 'l1');
});

test('salida del lote y devolución de los gramos', () => {
  const { item } = itemDeVentaMaterial(lote, material, { peso: 4, precioGramo: 250000 }, movs);
  const s = salidaPorVenta(item, 'v1', ctx, 'Ana');
  assert.equal(s.tipo, 'salida');
  assert.equal(s.peso, 4);
  assert.deepEqual(s.destino, { tipo: 'venta', id: 'v1' });
  assert.equal(disponibleDe('l1', [...movs, s]), 6);
  const d = devolverMaterialVendido([{ item, cantidad: 1 }, { item: { productoId: 'p', cantidad: 1 }, cantidad: 1 }], 'v1', [{ ...lote, estado: 'agotado' }], ctx, 'Venta anulada');
  assert.equal(d.movimientos.length, 1);
  assert.equal(d.movimientos[0].tipo, 'entrada');
  assert.equal(d.movimientos[0].peso, 4);
  assert.equal(d.lotes[0].estado, 'disponible');
  assert.equal(disponibleDe('l1', [...movs, s, ...d.movimientos]), 10);
  // Un lote que ya no existe no rompe nada.
  assert.deepEqual(devolverMaterialVendido([{ item, cantidad: 1 }], 'v1', [], ctx, 'x').movimientos, []);
});

test('lo que deben los proveedores va aparte de los créditos de clientes', async () => {
  const { totalPorCobrar, porCobrarProveedores } = await import('../../src/business/payments.js');
  const ventas = [
    { id: 'a', clienteId: 'c1', total: 100, fiado: true, abonos: [{ monto: 30, metodo: 'efectivo' }] },
    { id: 'b', clienteId: '', proveedorId: 'p1', total: 500, fiado: true, abonos: [{ monto: 200, metodo: 'efectivo' }] },
    { id: 'c', clienteId: '', proveedorId: 'p2', total: 80, fiado: true, abonos: [] },
    { id: 'd', clienteId: '', proveedorId: 'p1', total: 50, fiado: false, abonos: [{ monto: 50, metodo: 'tarjeta' }] },
  ];
  assert.equal(totalPorCobrar(ventas), 70);
  assert.equal(porCobrarProveedores(ventas), 380);
  assert.equal(porCobrarProveedores(ventas, 'p1'), 300);
  assert.equal(porCobrarProveedores(ventas, 'p2'), 80);
});

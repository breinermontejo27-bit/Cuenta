// Historial comercial del cliente (Etapa 4, RF-N13): resumen y movimientos a partir de los registros existentes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historialCliente } from '../../src/business/clients-rules.js';
import { devolverVenta } from '../../src/business/returns-rules.js';
import { anularVenta } from '../../src/business/sales-rules.js';

const ctx = (hoy = '2026-12-20') => ({ hoy, ahora: 1, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const linea = (id, nombre, precio, cantidad, costo) => ({ productoId: id, nombre, precio, cantidad, costo });
const inventario = [{ id: 'p1', nombre: 'Anillo', stock: 5 }, { id: 'p2', nombre: 'Dije', stock: 5 }];
const base = () => [
  { id: 'v1', creadoTs: 1, clienteId: 'c1', fecha: '2026-12-01', items: [linea('p1', 'Anillo', 100000, 1, 40000)], total: 100000, costoTotal: 40000, fiado: true, abonos: [{ id: 'a1', fecha: '2026-12-01', monto: 30000, metodo: 'efectivo' }, { id: 'a2', fecha: '2026-12-10', monto: 20000, metodo: 'tarjeta', nota: 'Nequi' }] },
  { id: 'v2', creadoTs: 2, folio: 4, clienteId: 'c1', fecha: '2026-12-05', items: [linea('p2', 'Dije', 30000, 2, 10000)], total: 60000, costoTotal: 20000, fiado: false, abonos: [{ id: 'a3', fecha: '2026-12-05', monto: 60000, metodo: 'efectivo' }] },
  { id: 'v3', creadoTs: 3, clienteId: 'c1', fecha: '2026-12-06', items: [linea('p2', 'Dije', 30000, 1, 10000)], total: 30000, costoTotal: 10000, fiado: false, abonos: [] },
  { id: 'vx', creadoTs: 4, clienteId: 'c2', fecha: '2026-12-07', items: [], total: 999, fiado: false, abonos: [] },
];
const pedidos = [
  { id: 'pd1', creadoTs: 5, clienteId: 'c1', tipo: 'pedido', estado: 'pendiente', fechaEntrega: '2026-12-30', fechaAnticipo: '2026-12-12', anticipo: 10000, descuentoPct: 10, items: [{ nombre: 'Cadena', precio: 50000, cantidad: 1 }], abonos: [{ id: 'b1', fecha: '2026-12-12', monto: 10000, metodo: 'efectivo' }] },
  { id: 'pd2', creadoTs: 6, clienteId: 'c1', tipo: 'apartado', estado: 'entregado', items: [], abonos: [] },
];

test('resumen: compras, total comprado, pagado, deuda, última compra y pendientes; solo del cliente', () => {
  const { resumen } = historialCliente('c1', { ventas: base(), pedidos }, { hoy: '2026-12-20' });
  assert.deepEqual(resumen, { compras: 3, comprado: 190000, pagado: 140000, deuda: 50000, devuelto: 0, anuladas: 0, ultimaCompra: '2026-12-06', pendientesActivos: 1, pendientesEntregados: 1 });
});

test('movimientos del más reciente al más antiguo, con abonos a crédito, pendiente con su total real y su anticipo', () => {
  const { movimientos: m } = historialCliente('c1', { ventas: base(), pedidos }, { hoy: '2026-12-20', impuestoPct: 0 });
  // El mismo día, lo posterior va primero (el abono después de su venta; el anticipo después de crear el pendiente).
  assert.deepEqual(m.map((x) => [x.tipo, x.fecha]), [
    ['abono-pendiente', '2026-12-12'], ['pendiente', '2026-12-12'], ['abono', '2026-12-10'],
    ['venta', '2026-12-06'], ['venta', '2026-12-05'], ['abono', '2026-12-01'], ['venta', '2026-12-01'],
    ['pendiente', ''], // sin ninguna fecha conocida: al final
  ]);
  const conMarca = historialCliente('c1', { ventas: [], pedidos: [{ ...pedidos[1], creadoTs: new Date(2026, 10, 3, 15).getTime() }] }, { hoy: '2026-12-20' });
  assert.equal(conMarca.movimientos[0].fecha, '2026-11-03');
  const pd = m.find((x) => x.pendienteId === 'pd1' && x.tipo === 'pendiente');
  assert.equal(pd.monto, 45000);
  assert.equal(pd.titulo, 'Pedido en curso');
  assert.equal(m.find((x) => x.tipo === 'abono' && x.fecha === '2026-12-10').metodo, 'tarjeta');
  assert.equal(m.find((x) => x.ventaId === 'v2').folio, 4);
  assert.ok(!m.some((x) => x.ventaId === 'vx'));
});

test('devoluciones y anulaciones: restan de lo comprado y lo pagado y aparecen como movimientos', () => {
  const ventas = base();
  const d = devolverVenta(ventas[1], { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'Talla' }, { inventario, saldo: 0 }, ctx(), {});
  const a = anularVenta(ventas[2], { ventas, inventario }, ctx(), { motivo: 'Error' });
  const lista = [ventas[0], d.venta, a.venta];
  const { resumen, movimientos } = historialCliente('c1', { ventas: lista, pedidos: [] }, { hoy: '2026-12-20' });
  assert.deepEqual([resumen.compras, resumen.comprado, resumen.pagado, resumen.devuelto, resumen.anuladas], [2, 130000, 80000, 30000, 1]);
  const dev = movimientos.find((x) => x.tipo === 'devolucion');
  assert.deepEqual([dev.fecha, dev.monto, dev.detalle], ['2026-12-20', -30000, '1 × Dije · Talla']);
  const an = movimientos.find((x) => x.tipo === 'anulacion');
  assert.deepEqual([an.fecha, an.monto, an.detalle], ['2026-12-20', -30000, 'Error']);
});

test('cliente sin movimientos', () => {
  const r = historialCliente('nadie', { ventas: base(), pedidos }, { hoy: '2026-12-20' });
  assert.equal(r.movimientos.length, 0);
  assert.equal(r.resumen.compras, 0);
  assert.equal(r.resumen.ultimaCompra, '');
});

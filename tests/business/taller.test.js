// Taller (Etapa 6, bloque 4): transformaciones con merma y costo trasladado por fino (D-63), órdenes de trabajo con
// material entregado y devuelto, mano de obra pagada o no, pieza al inventario (D-68), e inventario valorizado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  transformar, repartirCosto, crearOrden, entregarMaterial, devolverMaterial, cancelarOrden, terminarOrden,
  costoOrden, inventarioValorizado,
} from '../../src/business/fabrication-rules.js';
import { disponibleDe, situacionLote } from '../../src/business/materials-rules.js';
import { historialInventario } from '../../src/business/inventory-rules.js';
import { resumenCaja, rangoDia, gananciaDe } from '../../src/business/accounting.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = (hoy = '2026-12-15') => ({ hoy, ahora: 9, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const ORO18 = { id: 'm1', nombre: 'Oro 18k', precios: [{ fecha: '2026-12-01', precio: 300000 }] };
const ORO24 = { id: 'm2', nombre: 'Oro 24k', precios: [] };
const L1 = { id: 'l1', materialId: 'm1', codigo: 'ORO-0001', pesoNeto: 10, leyDeclarada: 750, leyVerificada: '', costo: 2000000, estado: 'disponible' };
const L2 = { id: 'l2', materialId: 'm1', codigo: 'ORO-0002', pesoNeto: 5, leyDeclarada: 750, leyVerificada: '', costo: 1200000, estado: 'disponible' };
const MOVS = [{ id: 'e1', loteId: 'l1', tipo: 'entrada', peso: 10 }, { id: 'e2', loteId: 'l2', tipo: 'entrada', peso: 5 }];
const datos = { lotes: [L1, L2], movimientos: MOVS, materiales: [ORO18, ORO24], transformaciones: [] };

test('reparto de costo: proporcional y exacto al centavo', () => {
  assert.deepEqual(repartirCosto(100, [1, 1, 1]), [33.33, 33.33, 33.34]);
  assert.deepEqual(repartirCosto(1000, [3, 1]), [750, 250]);
  assert.deepEqual(repartirCosto(10, [0, 0]), [5, 5]);
});

test('transformación: validaciones con el campo de cada línea', () => {
  const t = (f) => transformar({ origen: [{ loteId: 'l1', peso: 4 }], resultado: [{ materialId: 'm1', pesoNeto: 3.8, leyDeclarada: 750 }], ...f }, ctx(), datos);
  assert.equal(t({ origen: [] }).campo, 'origenTransformacion');
  assert.deepEqual([t({ origen: [{ loteId: 'x', peso: 1 }] }).campo, t({ origen: [{ loteId: 'x', peso: 1 }] }).mensaje], ['to0_lote', 'loteOrigen']);
  assert.deepEqual([t({ origen: [{ loteId: 'l1', peso: 0 }] }).campo], ['to0_peso']);
  // El mismo lote dos veces no puede pasar de lo que tiene.
  const doble = t({ origen: [{ loteId: 'l1', peso: 6 }, { loteId: 'l1', peso: 5 }] });
  assert.deepEqual([doble.campo, doble.mensaje], ['to1_peso', 'pesoDisponible']);
  assert.equal(t({ resultado: [] }).campo, 'resultadoTransformacion');
  assert.equal(t({ resultado: [{ materialId: 'zz', pesoNeto: 1, leyDeclarada: 750 }] }).campo, 'tr0_material');
  assert.equal(t({ resultado: [{ materialId: 'm1', pesoNeto: 1 }] }).campo, 'tr0_ley');
  const mas = t({ resultado: [{ materialId: 'm1', pesoNeto: 4.5, leyDeclarada: 750 }] });
  assert.deepEqual([mas.campo, mas.mensaje], ['tr0_pesoNeto', 'pesoResultado']);
});

test('transformación: merma, costo completo trasladado por fino a los lotes nuevos y lotes de origen al día', () => {
  // 4 g de l1 (costo 800.000) + 5 g de l2 (1.200.000) → 6 g de 18k y 2 g de 24k (quilates 24 → ley 1000).
  const r = transformar({ tipo: 'fundicion', origen: [{ loteId: 'l1', peso: 4 }, { loteId: 'l2', peso: 5 }], resultado: [{ materialId: 'm1', pesoNeto: 6, leyDeclarada: 750 }, { materialId: 'm2', pesoNeto: 2, quilates: 24, descripcion: 'Lingote' }] }, ctx(), datos);
  assert.equal(r.ok, true);
  const t = r.transformacion;
  assert.deepEqual([t.numero, t.merma, t.costoTotal], [1, 1, 2000000]);
  // Fino: 6 × 0,75 = 4,5 y 2 × 1 = 2 → 4,5/6,5 y 2/6,5 del costo.
  assert.deepEqual(r.lotesNuevos.map((l) => [l.codigo, l.pesoNeto, l.leyDeclarada, l.costo, l.origen.tipo]), [['ORO-0003', 6, 750, 1384615.38, 'transformacion'], ['ORO-0004', 2, 1000, 615384.62, 'transformacion']]);
  assert.equal(r.lotesNuevos.reduce((s, l) => s + l.costo, 0), 2000000);
  const todos = [...MOVS, ...r.movimientos];
  assert.deepEqual([disponibleDe('l1', todos), disponibleDe('l2', todos)], [6, 0]);
  assert.deepEqual(r.lotes.filter((l) => !l.origen).map((l) => [l.id, l.estado]), [['l1', 'disponible'], ['l2', 'agotado']]);
  assert.deepEqual(r.movimientos.filter((m) => m.tipo === 'consumo').map((m) => [m.loteId, m.peso, m.destino.tipo]), [['l1', 4, 'transformacion'], ['l2', 5, 'transformacion']]);
  // El costo no se pierde: lo que queda en l1 + lotes nuevos = costo de antes.
  const costoL1 = situacionLote(L1, todos, ORO18, '2026-12-15').costo;
  assert.equal(costoL1 + 2000000, 3200000);
  assert.deepEqual(revisarRegistro('transformaciones', t), []);
  assert.deepEqual(revisarRegistro('lotes', r.lotesNuevos[0]), []);
});

test('orden de trabajo: entregar material, devolver lo que sobró y costo al día', () => {
  assert.equal(crearOrden({ descripcion: ' ' }, ctx(), []).campo, 'descripcionOrden');
  const { orden } = crearOrden({ descripcion: 'Anillo de compromiso', fecha: '2026-12-12' }, ctx(), [{ numero: 4 }]);
  assert.deepEqual([orden.numero, orden.estado, orden.costo], [5, 'abierta', 0]);
  assert.equal(entregarMaterial(orden, L1, { peso: 11 }, MOVS, ctx()).mensaje, 'pesoDisponible');
  const e = entregarMaterial(orden, L1, { peso: 3 }, MOVS, ctx());
  assert.deepEqual([e.orden.consumos.length, e.orden.consumos[0].costo, e.orden.costo, e.movimiento.tipo, e.movimiento.destino.id], [1, 600000, 600000, 'consumo', orden.id]);
  const movs = [...MOVS, e.movimiento];
  assert.equal(disponibleDe('l1', movs), 7);
  assert.equal(devolverMaterial(e.orden, e.orden.consumos[0].id, { peso: 4 }, L1, movs, ctx()).mensaje, 'devueltoMayor');
  const d = devolverMaterial(e.orden, e.orden.consumos[0].id, { peso: 0.5 }, L1, movs, ctx());
  assert.deepEqual([d.orden.consumos[0].peso, d.orden.consumos[0].costo, d.orden.costo, d.movimiento.tipo, d.movimiento.peso], [2.5, 500000, 500000, 'ajuste', 0.5]);
  assert.equal(disponibleDe('l1', [...movs, d.movimiento]), 7.5);
  assert.deepEqual(revisarRegistro('ordenesTrabajo', d.orden), []);
});

test('cancelar una orden: todo el material vuelve a sus lotes', () => {
  const k = ctx();
  const { orden } = crearOrden({ descripcion: 'Cadena' }, ctx(), []);
  const e1 = entregarMaterial(orden, L1, { peso: 2 }, MOVS, k);
  const e2 = entregarMaterial(e1.orden, L2, { peso: 5 }, [...MOVS, e1.movimiento], k);
  const movs = [...MOVS, e1.movimiento, e2.movimiento];
  assert.equal(cancelarOrden(e2.orden, '', [L1, e2.lote], movs, k).campo, 'motivoCancelacion');
  const c = cancelarOrden(e2.orden, 'El cliente desistió', [L1, e2.lote], movs, k);
  assert.equal(c.ok, true);
  const todos = [...movs, ...c.movimientos];
  assert.deepEqual([disponibleDe('l1', todos), disponibleDe('l2', todos)], [10, 5]);
  assert.deepEqual([c.orden.estado, c.orden.consumos.length, c.orden.costo, c.orden.cancelacion.motivo], ['cancelada', 0, 0, 'El cliente desistió']);
  assert.deepEqual(c.lotes.map((l) => l.estado), ['disponible', 'disponible']);
  assert.equal(entregarMaterial(c.orden, L1, { peso: 1 }, todos, k).campo, 'ordenCerrada');
});

test('terminar: la pieza entra al inventario con costo = material + mano de obra; la mano de obra pagada sale de la caja', () => {
  const { orden } = crearOrden({ descripcion: 'Anillo' }, ctx(), []);
  const e = entregarMaterial(orden, L1, { peso: 3 }, MOVS, ctx());
  const inv = [{ id: 'p1', nombre: 'Anillo liso', costo: 700000, precio: 1500000, stock: 1 }];
  assert.equal(terminarOrden(e.orden, { manoObra: -1 }, ctx(), inv).campo, 'manoObra');
  assert.equal(terminarOrden(orden, { manoObra: 0, nombreNuevo: 'X' }, ctx(), inv).mensaje, 'ordenSinCosto');
  assert.equal(terminarOrden(e.orden, { manoObra: 100000 }, ctx(), inv).campo, 'nombreNuevo');
  // Producto nuevo, mano de obra pagada por transferencia.
  const n = terminarOrden(e.orden, { manoObra: 150000, pagada: true, metodo: 'transferencia', nombreNuevo: 'Anillo solitario', precio: 1500000, pesoFinal: 2.8 }, ctx(), inv);
  assert.deepEqual([n.esNuevo, n.producto.nombre, n.producto.costo, n.producto.stock, n.producto.precio, n.producto.margen], [true, 'Anillo solitario', 750000, 1, 1500000, 100]);
  assert.deepEqual([n.orden.estado, n.orden.costo, n.orden.manoObraPagada, n.orden.merma, n.orden.productoId], ['terminada', 750000, true, 0.2, n.producto.id]);
  assert.deepEqual([n.gasto.tipo, n.gasto.metodo, n.gasto.monto, n.gasto.ordenId, n.gasto.categoria], ['compra', 'transferencia', 150000, orden.id, 'Mano de obra']);
  assert.equal(n.movimiento.tipo, 'alta');
  const C = resumenCaja({ ventas: [], pedidos: [], gastos: [n.gasto] }, rangoDia('2026-12-15'), '2026-12-15');
  assert.deepEqual([C.compras, C.otros, C.transferenciaCaja], [150000, 0, -150000]);
  assert.equal(gananciaDe([], [n.gasto]).ganancia, 0);
  assert.deepEqual(revisarRegistro('ordenesTrabajo', n.orden), []);
  assert.deepEqual(revisarRegistro('gastos', n.gasto), []);
  // Producto existente, mano de obra hecha en casa (sin pago): costo promedio y movimiento de fabricación.
  const x = terminarOrden(e.orden, { manoObra: 100000, productoId: 'p1' }, ctx(), inv);
  assert.deepEqual([x.esNuevo, x.producto.stock, x.producto.costo, x.gasto, x.movimiento.tipo, x.movimiento.cantidad], [false, 2, 700000, null, 'fabricacion', 1]);
  const h = historialInventario([], [], [x.movimiento], [x.producto]);
  assert.deepEqual(h.map((ev) => [ev.tipo, ev.cantidad]), [['fabricacion', 1]]);
  assert.deepEqual(revisarRegistro('movimientos', x.movimiento), []);
  assert.equal(costoOrden(x.orden), 700000);
});

test('inventario valorizado: productos, metales a costo y a referencia, y material en órdenes abiertas', () => {
  const { orden } = crearOrden({ descripcion: 'Anillo' }, ctx(), []);
  const e = entregarMaterial(orden, L1, { peso: 2 }, MOVS, ctx());
  const v = inventarioValorizado({
    inventario: [{ id: 'p1', costo: 50000, stock: 3 }, { id: 'p2', costo: 10000, stock: '' }],
    materiales: [ORO18], lotes: [L1, L2], movimientos: [...MOVS, e.movimiento], ordenes: [e.orden, { estado: 'terminada', consumos: [{ costo: 999 }] }],
  }, '2026-12-15');
  // l1: 8 g (costo 1.600.000; fino 6 × 300.000), l2: 5 g (1.200.000; fino 3,75 × 300.000).
  assert.deepEqual(v, { productos: 150000, metalesCosto: 2800000, metalesReferencia: 2925000, lotesSinPrecio: 0, enProceso: 400000, ordenesAbiertas: 1, total: 3350000 });
});

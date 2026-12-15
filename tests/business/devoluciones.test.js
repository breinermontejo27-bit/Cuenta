// Devoluciones de venta (Etapa 4, RF-N10): total o parcial, deuda primero, dinero por el medio por el que entró,
// ganancia restada el día de la devolución y caja de días pasados intacta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { devolverVenta, pendientesDeDevolver, totalmenteDevuelta, valorarDevolucion } from '../../src/business/returns-rules.js';
import { anularVenta, ventasContables } from '../../src/business/sales-rules.js';
import { saldoVenta, abonarVenta } from '../../src/business/payments.js';
import { resumenCaja, rangoDia, resumenReportes, estadoDeResultados, masVendidos } from '../../src/business/accounting.js';
import { comprasDeProducto } from '../../src/business/inventory-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = (hoy = '2026-12-20') => ({ hoy, ahora: 1, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const INV = [{ id: 'p1', nombre: 'Anillo', stock: 1, costo: 300 }, { id: 'p2', nombre: 'Aretes', stock: 0, costo: 50 }, { id: 'h', nombre: 'Hilo', stock: 10, costo: 1 }];
// Contado con descuento del 10 %: 2 anillos (1000 c/u) + 1 aretes (200). Suma 2200, total 1980.
const CONTADO = {
  id: 'v1', clienteId: 'c1', clienteNombre: 'Ana', fecha: '2026-11-10', fiado: false, metodoPago: 'efectivo', folio: 3,
  items: [{ productoId: 'p1', nombre: 'Anillo', precio: 1000, cantidad: 2, costo: 300 }, { productoId: 'p2', nombre: 'Aretes', precio: 200, cantidad: 1, costo: 50 }],
  sumaItems: 2200, descuentoMonto: 220, subtotal: 1980, impuesto: 0, total: 1980, costoTotal: 650, gananciaEstimada: 1330,
  abonos: [{ id: 'a1', fecha: '2026-11-10', monto: 1980, metodo: 'efectivo' }],
};
const devolver = (v, lineas, saldo = saldoVenta(v), hoy) => devolverVenta(v, { lineas, motivo: 'no le quedó' }, { inventario: INV, saldo }, ctx(hoy), { por: 'u1' });

test('devolución parcial de contado: vale lo cobrado (con descuento), vuelve el stock y el efectivo sale hoy', () => {
  const r = devolver(CONTADO, [{ indice: 0, cantidad: 1 }]);
  assert.equal(r.ok, true);
  assert.equal(r.devolucion.valor, 900); // 1000 de 2200 × 1980
  assert.equal(r.devolucion.costo, 300);
  assert.equal(r.devolucion.aDeuda, 0);
  assert.deepEqual(r.devolucion.reembolso, { efectivo: 900, tarjeta: 0 });
  assert.deepEqual(r.gastos.map((g) => [g.tipo, g.metodo, g.monto, g.fecha, g.ventaId]), [['devolucion', 'efectivo', 900, '2026-12-20', 'v1']]);
  assert.equal(r.inventario.find((p) => p.id === 'p1').stock, 2);
  assert.deepEqual(r.movimientos.map((m) => [m.tipo, m.productoId, m.cantidad]), [['devolucion', 'p1', 1]]);
  assert.deepEqual(pendientesDeDevolver(r.venta), [1, 1]);
  assert.equal(totalmenteDevuelta(r.venta), false);
  assert.deepEqual(revisarRegistro('ventas', r.venta, 'v'), []);
});

test('pagada con efectivo y tarjeta: se devuelve en la misma proporción en que entró', () => {
  const v = { ...CONTADO, abonos: [{ id: 'a1', fecha: '2026-11-10', monto: 1480, metodo: 'efectivo' }, { id: 'a2', fecha: '2026-11-10', monto: 500, metodo: 'tarjeta' }] };
  const r = devolver(v, [{ indice: 1, cantidad: 1 }]); // vale 180
  assert.equal(r.devolucion.valor, 180);
  assert.equal(r.devolucion.reembolso.efectivo + r.devolucion.reembolso.tarjeta, 180);
  assert.equal(r.devolucion.reembolso.tarjeta, Math.round(180 * 500 / 1980 * 100) / 100);
});

test('a crédito: primero baja la deuda; solo lo que pasa de la deuda se devuelve en dinero', () => {
  const v = { ...CONTADO, fiado: true, metodoPago: 'credito', abonos: [{ id: 'a1', fecha: '2026-11-10', monto: 1500, metodo: 'tarjeta' }] };
  assert.equal(saldoVenta(v), 480);
  const r = devolver(v, [{ indice: 0, cantidad: 1 }]); // vale 900
  assert.equal(r.devolucion.aDeuda, 480);
  assert.deepEqual(r.devolucion.reembolso, { efectivo: 0, tarjeta: 420 });
  assert.equal(saldoVenta(r.venta), 0);
  // Si la devolución es menor que la deuda, no sale dinero: solo baja lo que se debe.
  const v2 = { ...v, abonos: [] };
  const r2 = devolver(v2, [{ indice: 1, cantidad: 1 }]); // vale 180, debe 1980
  assert.equal(r2.devolucion.aDeuda, 180);
  assert.deepEqual(r2.gastos, []);
  assert.equal(saldoVenta(r2.venta), 1800);
  assert.equal(abonarVenta(r2.venta, { monto: 5000 }, ctx()).venta.abonos.at(-1).monto, 1800);
});

test('validaciones: sin unidades, de más, fraccionarias, sin motivo o sobre una venta anulada', () => {
  assert.equal(devolver(CONTADO, []).error, 'nada');
  assert.equal(devolver(CONTADO, [{ indice: 0, cantidad: 3 }]).error, 'cantidad');
  assert.equal(devolver(CONTADO, [{ indice: 0, cantidad: 0.5 }]).error, 'cantidad');
  assert.equal(devolver(CONTADO, [{ indice: 9, cantidad: 1 }]).error, 'cantidad');
  assert.equal(devolverVenta(CONTADO, { lineas: [{ indice: 0, cantidad: 1 }], motivo: ' ' }, { inventario: INV, saldo: 0 }, ctx()).error, 'motivo');
  assert.equal(devolver({ ...CONTADO, estadoRegistro: 'anulado' }, [{ indice: 0, cantidad: 1 }]).error, 'anulada');
});

test('varias devoluciones: la última cierra exacto (sin centavos sueltos) y ya no se puede devolver más; tampoco anular', () => {
  const v = { ...CONTADO, total: 1000, subtotal: 1000, sumaItems: 3, costoTotal: 10, items: [{ productoId: 'p1', nombre: 'x', precio: 1, cantidad: 3 }], abonos: [{ id: 'a', fecha: '2026-11-10', monto: 1000, metodo: 'efectivo' }] };
  const a = devolver(v, [{ indice: 0, cantidad: 1 }]);
  const b = devolver(a.venta, [{ indice: 0, cantidad: 1 }]);
  const c = devolver(b.venta, [{ indice: 0, cantidad: 1 }]);
  assert.equal(a.devolucion.valor + b.devolucion.valor + c.devolucion.valor, 1000);
  assert.equal(Math.round((a.devolucion.costo + b.devolucion.costo + c.devolucion.costo) * 100) / 100, 10); // sin costo por ítem: proporcional
  assert.equal(totalmenteDevuelta(c.venta), true);
  assert.equal(devolver(c.venta, [{ indice: 0, cantidad: 1 }]).error, 'cantidad');
  assert.equal(anularVenta(a.venta, { ventas: [a.venta], inventario: INV }, ctx(), { motivo: 'x' }).error, 'devoluciones');
});

test('prenda a medida: vuelven también sus materiales', () => {
  const v = { ...CONTADO, items: [{ productoId: null, nombre: 'Manilla', precio: 500, cantidad: 2, materiales: [{ productoId: 'h', nombre: 'Hilo', cantidad: 3 }] }], sumaItems: 1000, total: 1000, costoTotal: 6 };
  const r = devolver(v, [{ indice: 0, cantidad: 1 }]);
  assert.equal(r.inventario.find((p) => p.id === 'h').stock, 13);
});

test('reportes: la venta sigue en su mes; la devolución resta ventas y ganancia en el mes de la devolución', () => {
  const r = devolver(CONTADO, [{ indice: 0, cantidad: 1 }]);
  const datos = { ventas: [r.venta], gastos: r.gastos, inventario: INV };
  const nov = resumenReportes(datos, 'anterior', { stockMinimo: 1 }, '2026-12-20');
  const dic = resumenReportes(datos, 'mes', { stockMinimo: 1 }, '2026-12-20');
  assert.equal(nov.periodo.ventasTot, 1980);
  assert.equal(nov.periodo.ganancia, 1330);
  assert.equal(dic.periodo.ventasTot, -900);
  assert.equal(dic.periodo.ganancia, -600); // 900 − 300 de costo; el reembolso (tipo devolución) no es gasto operativo
  assert.equal(dic.historico.ganancia, 730);
  assert.deepEqual(masVendidos([r.venta]), [['Anillo', 1], ['Aretes', 1]]);
  const er = estadoDeResultados(datos, '2026-12', { stockMinimo: 1 }, '2026-12-20');
  assert.equal(er.numeroVentas, 0); // una devolución no es una venta menos
  assert.equal(ventasContables(ventasContables([r.venta])).length, 2);
  assert.equal(comprasDeProducto({ id: 'p1' }, [], [r.venta]).vendidas, 1);
});

test('caja: el día de la venta no cambia; el dinero devuelto sale el día de la devolución', () => {
  const r = devolver(CONTADO, [{ indice: 0, cantidad: 2 }]);
  const antes = resumenCaja({ ventas: [CONTADO], pedidos: [], gastos: [] }, rangoDia('2026-11-10'), '2026-12-20');
  const despues = resumenCaja({ ventas: [r.venta], pedidos: [], gastos: r.gastos }, rangoDia('2026-11-10'), '2026-12-20');
  assert.deepEqual(despues, antes);
  const hoy = resumenCaja({ ventas: [r.venta], pedidos: [], gastos: r.gastos }, rangoDia('2026-12-20'), '2026-12-20');
  assert.equal(hoy.ingresos, 0);
  assert.equal(hoy.devoluciones, 1800);
  assert.equal(hoy.efectivoCaja, -1800);
  assert.equal(hoy.ventasTot, -1800);
});

test('valorar sin devolver: cifras para la vista previa', () => {
  assert.deepEqual(valorarDevolucion(CONTADO, [{ indice: 1, cantidad: 1 }]), { valor: 180, costo: 50, impuesto: 0 });
});

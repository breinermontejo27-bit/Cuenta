// Transferencia como medio de pago (Etapa 6, bloque 2; D-61): contado, crédito, mixto (combinado), caja con línea
// propia (solo el efectivo es dinero del cajón), flujo, devolución y anulación por el medio por el que entró, y
// cancelación de pendientes. Sin transferencias, todo es idéntico a antes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medioDeDinero, sumarPorMedio, repartirPorMedio, sinCeros, totalPorMedio } from '../../src/business/medios.js';
import { pagosVenta, saldoACredito, pagadoPorMedio, anularVenta } from '../../src/business/sales-rules.js';
import { resumenCaja, rangoDia, flujo, movimientosDelDia } from '../../src/business/accounting.js';
import { repartirDevolucion, devolverVenta } from '../../src/business/returns-rules.js';
import { cancelarPendiente } from '../../src/business/orders-rules.js';
import { historialCliente } from '../../src/business/clients-rules.js';
import { redondearDinero } from '../../src/business/numbers.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = (hoy = '2026-12-15') => ({ hoy, ahora: 1, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });

test('medio de dinero: lo desconocido es efectivo (criterio de siempre)', () => {
  assert.equal(medioDeDinero('transferencia'), 'transferencia');
  assert.equal(medioDeDinero('tarjeta'), 'tarjeta');
  for (const m of ['efectivo', undefined, '', 'credito', 'otro']) assert.equal(medioDeDinero(m), 'efectivo');
  assert.deepEqual(sumarPorMedio([{ metodo: 'transferencia', monto: 10 }, { metodo: 'tarjeta', monto: '5' }, { monto: 2 }]), { efectivo: 2, tarjeta: 5, transferencia: 10 });
  assert.deepEqual(sinCeros({ efectivo: 0, tarjeta: 0, transferencia: 0 }), { efectivo: 0, tarjeta: 0 });
  assert.deepEqual(sinCeros({ efectivo: 1, tarjeta: 0, transferencia: 3 }), { efectivo: 1, tarjeta: 0, transferencia: 3 });
});

test('reparto: igual que la fórmula anterior con efectivo y tarjeta; exacto con los tres', () => {
  // Fórmula de la Etapa 4 (dos medios), copiada literal.
  const antes = (monto, d) => {
    const total = d.efectivo + d.tarjeta;
    const reembolsar = redondearDinero(Math.min(monto, total));
    const tarjeta = total > 0 ? redondearDinero(Math.min(d.tarjeta, reembolsar * d.tarjeta / total)) : 0;
    return { efectivo: redondearDinero(reembolsar - tarjeta), tarjeta };
  };
  let semilla = 7;
  const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
  for (let i = 0; i < 2000; i++) {
    const d = { efectivo: redondearDinero(azar() * 500000), tarjeta: redondearDinero(azar() < 0.3 ? 0 : azar() * 500000), transferencia: 0 };
    const monto = redondearDinero(Math.min(azar() * 900000, d.efectivo + d.tarjeta));
    assert.deepEqual(sinCeros(repartirPorMedio(monto, d)), antes(monto, d), JSON.stringify([monto, d]));
  }
  for (let i = 0; i < 2000; i++) {
    const d = { efectivo: redondearDinero(azar() * 300000), tarjeta: redondearDinero(azar() * 300000), transferencia: redondearDinero(azar() * 300000) };
    const monto = redondearDinero(azar() * totalPorMedio(d));
    const r = repartirPorMedio(monto, d);
    assert.equal(redondearDinero(totalPorMedio(r)), monto, 'suma exacta');
    for (const m of ['tarjeta', 'transferencia']) assert.ok(r[m] <= d[m] + 1e-9, 'no pasa de lo disponible');
  }
});

test('venta: transferencia de contado, mixto con tres partes y saldo a crédito', () => {
  assert.deepEqual(pagosVenta('transferencia', 100, {}, ctx()), { fiado: false, pagos: [{ id: 'n1', fecha: '2026-12-15', monto: 100, metodo: 'transferencia', nota: '' }] });
  const m = pagosVenta('mixto', 100, { efectivo: 30, tarjeta: 20, transferencia: 40 }, ctx());
  assert.deepEqual(m.pagos.map((a) => [a.metodo, a.monto]), [['efectivo', 30], ['tarjeta', 20], ['transferencia', 40]]);
  assert.equal(m.fiado, true);
  assert.equal(saldoACredito('mixto', 100, { efectivo: 30, tarjeta: 20, transferencia: 40 }), 10);
  // La transferencia no puede pasar de lo que falta.
  const tope = pagosVenta('mixto', 100, { efectivo: 30, tarjeta: 20, transferencia: 90 }, ctx());
  assert.deepEqual(tope.pagos.map((a) => a.monto), [30, 20, 50]);
  assert.equal(tope.fiado, false);
  assert.equal(saldoACredito('mixto', 100, { efectivo: 30, tarjeta: 20, transferencia: 90 }), 0);
  // Sin transferencia, igual que antes.
  assert.deepEqual(pagosVenta('mixto', 100, { efectivo: 60, tarjeta: 40 }, ctx()).pagos.map((a) => a.metodo), ['efectivo', 'tarjeta']);
  const cred = pagosVenta('credito', 100, { abonoInicial: 25, medioAbono: 'transferencia' }, ctx());
  assert.deepEqual([cred.fiado, cred.pagos[0].metodo, cred.pagos[0].monto], [true, 'transferencia', 25]);
});

const VENTA = {
  id: 'v1', clienteId: 'c1', clienteNombre: 'Ana', fecha: '2026-12-10', fiado: false, metodoPago: 'mixto', total: 1000, costoTotal: 400, folio: 3,
  items: [{ productoId: 'p1', nombre: 'Anillo', precio: 500, cantidad: 2, costo: 200 }],
  abonos: [{ id: 'a1', fecha: '2026-12-10', monto: 500, metodo: 'efectivo' }, { id: 'a2', fecha: '2026-12-10', monto: 200, metodo: 'tarjeta' }, { id: 'a3', fecha: '2026-12-10', monto: 300, metodo: 'transferencia' }],
};

test('caja: la transferencia tiene su línea; el cajón solo cuenta efectivo; gastos por transferencia', () => {
  const gastos = [{ id: 'g1', fecha: '2026-12-10', monto: 50, metodo: 'transferencia', tipo: 'general' }, { id: 'g2', fecha: '2026-12-10', monto: 20, metodo: 'efectivo', tipo: 'general' }];
  const pedidos = [{ id: 'p', estado: 'pendiente', abonos: [{ fecha: '2026-12-10', monto: 70, metodo: 'transferencia' }] }];
  const C = resumenCaja({ ventas: [VENTA], pedidos, gastos }, rangoDia('2026-12-10'), '2026-12-15');
  assert.deepEqual([C.efectivo, C.tarjeta, C.transferencia, C.ingresos], [500, 200, 370, 1070]);
  assert.deepEqual([C.efectivoCaja, C.tarjetaCaja, C.transferenciaCaja, C.neto], [480, 200, 320, 1000]);
  const F = flujo({ ventas: [VENTA], pedidos, gastos }, '2026-12-15');
  assert.deepEqual([F.disponible, F.efectivo, F.tarjeta, F.transferencia, F.filas[0].transferencia], [1000, 480, 200, 320, 320]);
  const movs = movimientosDelDia({ ventas: [VENTA], pedidos, gastos }, '2026-12-10', '2026-12-15');
  assert.ok(movs.some((m) => m.metodo === 'transferencia' && m.monto === 300));
});

test('devolución parcial: primero la deuda y luego por medio, en proporción; total exacto', () => {
  assert.deepEqual(pagadoPorMedio(VENTA), { efectivo: 500, tarjeta: 200, transferencia: 300 });
  const r = repartirDevolucion(VENTA, 500, 0);
  assert.deepEqual(r, { aDeuda: 0, reembolso: { efectivo: 250, tarjeta: 100, transferencia: 150 } });
  const d = devolverVenta(VENTA, { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'No le quedó' }, { inventario: [], saldo: 0 }, ctx());
  assert.ok(d.ok);
  assert.deepEqual(d.gastos.map((g) => [g.metodo, g.monto]), [['efectivo', 250], ['tarjeta', 100], ['transferencia', 150]]);
  assert.deepEqual(revisarRegistro('ventas', d.venta), []);
  // La segunda devolución usa lo que queda por medio.
  const d2 = devolverVenta(d.venta, { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'Otra' }, { inventario: [], saldo: 0 }, ctx());
  assert.deepEqual(d2.devolucion.reembolso, { efectivo: 250, tarjeta: 100, transferencia: 150 });
  // Sin transferencia, el reembolso guardado conserva la forma de antes.
  const sinTr = { ...VENTA, abonos: [{ id: 'a', fecha: '2026-12-10', monto: 1000, metodo: 'efectivo' }] };
  assert.deepEqual(repartirDevolucion(sinTr, 500, 0).reembolso, { efectivo: 500, tarjeta: 0 });
  // Historial del cliente: lo pagado menos lo reembolsado, con transferencias.
  assert.equal(historialCliente('c1', { ventas: [d.venta] }, { hoy: '2026-12-15' }).resumen.pagado, 500);
});

test('anular y cancelar: se devuelve por cada medio, también transferencia', () => {
  const a = anularVenta(VENTA, { ventas: [VENTA], inventario: [] }, ctx(), { motivo: 'error' });
  assert.deepEqual(a.devoluciones.map((g) => [g.metodo, g.monto]), [['efectivo', 500], ['tarjeta', 200], ['transferencia', 300]]);
  const p = { id: 'p1', tipo: 'pedido', clienteNombre: 'Ana', estado: 'pendiente', anticipo: 0, items: [], abonos: [{ fecha: '2026-12-01', monto: 80, metodo: 'transferencia' }, { fecha: '2026-12-02', monto: 20, metodo: 'efectivo' }] };
  const c = cancelarPendiente(p, ctx());
  assert.deepEqual(c.porMedio, { efectivo: 20, tarjeta: 0, transferencia: 80 });
  assert.equal(c.total, 100);
  assert.deepEqual(c.devoluciones.map((g) => [g.metodo, g.monto]), [['efectivo', 20], ['transferencia', 80]]);
});

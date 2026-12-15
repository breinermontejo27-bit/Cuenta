// Pago con oro o plata (Etapa 6, bloque 2b). Decisiones del dueño: se acepta en el pago mixto de una venta y en abonos a
// créditos; el metal entra como un lote (origen «pago de cliente», costo = valor acordado); no es dinero (la caja no lo
// suma); en devoluciones y anulaciones esa parte se devuelve en efectivo; el abono en metal no se corrige ni se borra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { valorDeMetal, pagoConMetal, disponibleDe } from '../../src/business/materials-rules.js';
import { pagosVenta, saldoACredito, pagadoPorMedio, anularVenta } from '../../src/business/sales-rules.js';
import { resumenCaja, rangoDia, movimientosDelDia } from '../../src/business/accounting.js';
import { corregirAbono, eliminarAbono, saldoVenta } from '../../src/business/payments.js';
import { devolverVenta } from '../../src/business/returns-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = (hoy = '2026-12-15') => ({ hoy, ahora: 1, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const ORO = { id: 'm1', nombre: 'Oro 18k', precios: [{ fecha: '2026-12-01', precio: 300000 }, { fecha: '2026-12-10', precio: 320000 }] };
const SIN_PRECIO = { id: 'm2', nombre: 'Plata 925', precios: [] };

test('valor del metal: fino × precio de referencia vigente en la fecha', () => {
  assert.deepEqual(valorDeMetal(ORO, { peso: 4, ley: 750 }, '2026-12-15'), { fino: 3, precioPorGramoFino: 320000, valorCalculado: 960000 });
  assert.deepEqual(valorDeMetal(ORO, { peso: 4, ley: 750 }, '2026-12-05'), { fino: 3, precioPorGramoFino: 300000, valorCalculado: 900000 });
  assert.deepEqual(valorDeMetal(SIN_PRECIO, { peso: 10, ley: 925 }, '2026-12-15'), { fino: 9.25, precioPorGramoFino: 0, valorCalculado: 0 });
});

test('pago con metal: validaciones, con el error en su campo', () => {
  const p = (mat, f, maximo = 1e9) => pagoConMetal(mat, f, ctx(), [], { maximo });
  assert.equal(p(null, { pesoNeto: 1, quilates: 18 }).campo, 'material');
  assert.equal(p(ORO, { pesoNeto: 0, quilates: 18 }).campo, 'pesoNeto');
  assert.equal(p(ORO, { pesoNeto: 2, pesoBruto: 1, quilates: 18 }).campo, 'pesoBruto');
  assert.equal(p(ORO, { pesoNeto: 2 }).campo, 'ley');
  assert.equal(p(ORO, { pesoNeto: 2, leyDeclarada: 1200 }).campo, 'ley');
  // Sin precio de referencia y sin valor escrito: hay que escribir el valor acordado.
  assert.equal(p(SIN_PRECIO, { pesoNeto: 10, leyDeclarada: 925 }).campo, 'valorMetal');
  assert.equal(p(SIN_PRECIO, { pesoNeto: 10, leyDeclarada: 925, valor: '0' }).campo, 'valorMetal');
  // No puede pasar de lo que falta por pagar.
  const mayor = p(ORO, { pesoNeto: 4, quilates: 18 }, 500000);
  assert.deepEqual([mayor.ok, mayor.campo, mayor.mensaje], [false, 'valorMetal', 'valorMetalMayor']);
  assert.equal(p(ORO, { pesoNeto: 4, quilates: 18, valor: 500000 }, 500000).ok, true);
});

test('pago con metal: lote «pago de cliente» con costo = valor acordado, su entrada y el abono con los datos', () => {
  const lotes = [{ codigo: 'ORO-0007' }];
  const r = pagoConMetal(ORO, { pesoNeto: 4, pesoBruto: 4.2, quilates: 18, valor: '', descripcion: 'Anillo roto' }, ctx(), lotes, { maximo: 2000000, origenId: 'v1', cliente: 'Ana', nota: 'Mixto' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.lote, {
    id: 'n1', materialId: 'm1', codigo: 'ORO-0008', fecha: '2026-12-15', origen: { tipo: 'pagoCliente', id: 'v1' },
    descripcion: 'Anillo roto', vendedor: 'Ana', pesoBruto: 4.2, pesoNeto: 4, leyDeclarada: 750, leyVerificada: '', costo: 960000,
    estado: 'disponible', notas: '',
  });
  assert.deepEqual(r.movimiento, { id: 'n2', loteId: 'n1', materialId: 'm1', fecha: '2026-12-15', ts: 1, tipo: 'entrada', peso: 4, motivo: 'Pago de cliente', destino: { tipo: '', id: null } });
  assert.deepEqual(r.abono, {
    id: 'n3', fecha: '2026-12-15', monto: 960000, metodo: 'metal', nota: 'Mixto',
    metal: { materialId: 'm1', loteId: 'n1', peso: 4, ley: 750, fino: 3, precioPorGramoFino: 320000, valorCalculado: 960000 },
  });
  assert.equal(disponibleDe('n1', [r.movimiento]), 4);
  assert.deepEqual(revisarRegistro('lotes', r.lote), []);
  // El valor acordado escrito manda sobre el calculado (y queda el calculado como referencia).
  const r2 = pagoConMetal(ORO, { pesoNeto: 4, leyDeclarada: 750, valor: '900000' }, ctx(), [], { maximo: 1e9 });
  assert.deepEqual([r2.lote.costo, r2.abono.monto, r2.abono.metal.valorCalculado], [900000, 900000, 960000]);
});

test('venta mixta: el metal se cuenta primero y el dinero sobre el resto', () => {
  const montos = { efectivo: 800, tarjeta: 0, transferencia: 0, metal: { valor: 300 } };
  const pg = pagosVenta('mixto', 1000, montos, ctx());
  assert.deepEqual(pg.pagos.map((a) => [a.metodo, a.monto]), [['metal', 300], ['efectivo', 700]]);
  assert.equal(pg.fiado, false);
  assert.equal(saldoACredito('mixto', 1000, montos), 0);
  const parcial = { efectivo: 100, tarjeta: 50, transferencia: 0, metal: { valor: 300 } };
  assert.equal(pagosVenta('mixto', 1000, parcial, ctx()).fiado, true);
  assert.equal(saldoACredito('mixto', 1000, parcial), 550);
  // Sin metal, idéntico a antes.
  const sin = { efectivo: 600, tarjeta: 500, transferencia: 0 };
  assert.deepEqual(pagosVenta('mixto', 1000, sin, ctx()).pagos.map((a) => [a.metodo, a.monto]), [['efectivo', 600], ['tarjeta', 400]]);
  // El metal no pasa del total.
  assert.deepEqual(pagosVenta('mixto', 1000, { metal: { valor: 5000 } }, ctx()).pagos.map((a) => [a.metodo, a.monto]), [['metal', 1000]]);
});

const ABONO_METAL = { id: 'a1', fecha: '2026-12-15', monto: 300, metodo: 'metal', nota: '', metal: { materialId: 'm1', loteId: 'l1', peso: 1, ley: 750, fino: 0.75, precioPorGramoFino: 400, valorCalculado: 300 } };
const VENTA = {
  id: 'v1', clienteNombre: 'Ana', fecha: '2026-12-15', total: 1000, fiado: true, metodoPago: 'mixto', items: [{ productoId: null, nombre: 'Anillo', cantidad: 1, precioUnit: 1000 }],
  abonos: [ABONO_METAL, { id: 'a2', fecha: '2026-12-15', monto: 200, metodo: 'efectivo', nota: '' }],
};

test('caja: el metal no es dinero; se informa aparte y en los movimientos se marca', () => {
  const C = resumenCaja({ ventas: [VENTA], pedidos: [], gastos: [] }, rangoDia('2026-12-15'), '2026-12-15');
  assert.deepEqual([C.efectivo, C.tarjeta, C.transferencia, C.ingresos, C.metal, C.abonosCred, C.efectivoCaja], [200, 0, 0, 200, 300, 200, 200]);
  const movs = movimientosDelDia({ ventas: [VENTA], pedidos: [], gastos: [] }, '2026-12-15', '2026-12-15');
  assert.deepEqual(movs.map((m) => [m.metodo, m.monto, !!m.enMetal]), [['metal', 300, true], ['efectivo', 200, false]]);
  // El metal sí baja la deuda.
  assert.equal(saldoVenta(VENTA), 500);
  assert.deepEqual(revisarRegistro('ventas', VENTA), []);
});

test('anulación y devolución: la parte pagada con metal se devuelve en efectivo (decisión del dueño)', () => {
  assert.deepEqual(pagadoPorMedio(VENTA), { efectivo: 500, tarjeta: 0, transferencia: 0 });
  const a = anularVenta(VENTA, { ventas: [VENTA], inventario: [] }, ctx(), { motivo: 'error' });
  assert.deepEqual(a.devoluciones.map((g) => [g.metodo, g.monto]), [['efectivo', 500]]);
  const contado = { ...VENTA, fiado: false, total: 500 };
  const d = devolverVenta(contado, { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'No le gustó' }, { inventario: [], saldo: 0 }, ctx());
  assert.deepEqual(d.gastos.map((g) => [g.metodo, g.monto]), [['efectivo', 500]]);
});

test('un abono en metal no se corrige ni se borra; los demás sí', () => {
  assert.deepEqual(corregirAbono(VENTA, 'a1', { monto: 100 }, ctx()), { ok: false, error: 'metal' });
  assert.deepEqual(eliminarAbono(VENTA, 'a1'), { ok: false, error: 'metal' });
  assert.equal(corregirAbono(VENTA, 'a2', { monto: 100 }, ctx()).ok, true);
  assert.equal(eliminarAbono(VENTA, 'a2').ok, true);
});

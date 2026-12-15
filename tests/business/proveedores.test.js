// Proveedores, compras con líneas, recepción y cuentas por pagar (Etapa 6, bloque 3). Decisiones del dueño: las
// existencias suben al recibir (total o parcial); una compra lleva productos y material. D-66: los pagos son gastos
// de tipo 'compra' con compraId.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  guardarProveedor, registrarCompra, pagarCompra, recibirCompra, saldoCompra, revisarEdicionPago, estadoRecepcion, cuentasPorPagar,
  deudaConProveedor, valorLinea,
} from '../../src/business/suppliers-rules.js';
import { historialInventario, comprasDeProducto } from '../../src/business/inventory-rules.js';
import { resumenCaja, rangoDia, gananciaDe } from '../../src/business/accounting.js';
import { disponibleDe } from '../../src/business/materials-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = (hoy = '2026-12-15') => ({ hoy, ahora: 5, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const PROV = { id: 'pr1', nombre: 'Joyas del Sur' };
const INV = [{ id: 'p1', nombre: 'Aretes', costo: 10000, precio: 30000, stock: 4 }, { id: 'p2', nombre: 'Cadena', costo: 0, precio: 50000, stock: '' }];
const ORO = { id: 'm1', nombre: 'Oro 18k', precios: [] };
const base = { proveedores: [PROV], compras: [], inventario: INV, materiales: [ORO] };
const FORM = {
  proveedorId: 'pr1', fecha: '2026-12-10', notas: ' Factura 55 ',
  lineas: [
    { tipo: 'producto', productoId: 'p1', cantidad: 6, costoUnitario: 12500 },
    { tipo: 'material', materialId: 'm1', pesoNeto: 10, leyDeclarada: 750, costo: 2500000, descripcion: 'Granalla' },
  ],
  pago: { monto: 1000000, metodo: 'transferencia' },
};

test('proveedor: nombre obligatorio y sin repetir; datos limpios', () => {
  assert.equal(guardarProveedor(null, { nombre: ' ' }, ctx()).campo, 'nombre');
  assert.equal(guardarProveedor(null, { nombre: 'joyas del sur' }, ctx(), [PROV]).campo, 'proveedorRepetido');
  assert.equal(guardarProveedor(PROV, { nombre: 'JOYAS DEL SUR' }, ctx(), [PROV]).ok, true);
  const r = guardarProveedor(null, { nombre: ' Metales SA ', telefono: ' 300 ', documento: '900-1' }, ctx(), [PROV]);
  assert.deepEqual(r.proveedor, { id: 'n1', nombre: 'Metales SA', documento: '900-1', telefono: '300', email: '', direccion: '', notas: '' });
  assert.deepEqual(revisarRegistro('proveedores', r.proveedor), []);
});

test('compra: validaciones con la línea donde está el error', () => {
  const c = (f) => registrarCompra({ ...FORM, ...f }, ctx(), base);
  assert.equal(c({ proveedorId: 'x' }).campo, 'proveedor');
  assert.equal(c({ lineas: [] }).campo, 'lineasCompra');
  assert.deepEqual([c({ lineas: [FORM.lineas[0], { tipo: 'producto', productoId: 'zz', cantidad: 1 }] }).campo, c({ lineas: [FORM.lineas[0], { tipo: 'producto', productoId: 'zz', cantidad: 1 }] }).indice], ['productoCompra', 1]);
  assert.equal(c({ lineas: [{ ...FORM.lineas[0], cantidad: 1.5 }] }).campo, 'cantidad');
  assert.equal(c({ lineas: [{ ...FORM.lineas[0], costoUnitario: -1 }] }).campo, 'costo');
  assert.equal(c({ lineas: [{ ...FORM.lineas[1], pesoNeto: 0 }] }).campo, 'pesoNeto');
  assert.equal(c({ lineas: [{ ...FORM.lineas[1], leyDeclarada: '' }] }).campo, 'ley');
  const mayor = c({ pago: { monto: 99999999, metodo: 'efectivo' } });
  assert.deepEqual([mayor.campo, mayor.mensaje], ['montoPago', 'pagoMayorQueSaldo']);
});

test('compra: total de las líneas, número, pago inicial como gasto de compra; nada entra al inventario todavía', () => {
  const r = registrarCompra(FORM, ctx(), { ...base, compras: [{ numero: 7 }] });
  assert.equal(r.ok, true);
  assert.equal(r.compra.total, 75000 + 2500000);
  assert.equal(r.compra.numero, 8);
  assert.equal(r.compra.notas, 'Factura 55');
  assert.deepEqual(r.compra.lineas.map(valorLinea), [75000, 2500000]);
  assert.deepEqual(r.gasto, { id: r.gasto.id, tipo: 'compra', metodo: 'transferencia', categoria: 'Proveedor', compraId: r.compra.id, proveedorId: 'pr1', descripcion: 'Pago a Joyas del Sur · compra Nº 8', monto: 1000000, fecha: '2026-12-10' });
  assert.deepEqual(saldoCompra(r.compra, [r.gasto]), { pagado: 1000000, saldo: 1575000, estado: 'parcial' });
  assert.equal(estadoRecepcion(r.compra), 'pendiente');
  assert.deepEqual(revisarRegistro('compras', r.compra), []);
  assert.deepEqual(revisarRegistro('gastos', r.gasto), []);
  // A crédito: sin gasto.
  assert.equal(registrarCompra({ ...FORM, pago: { monto: 0 } }, ctx(), base).gasto, null);
});

test('recepción parcial y luego el resto: stock y costo promedio; el material crea su lote con el costo de la línea', () => {
  const { compra } = registrarCompra(FORM, ctx(), base);
  const [lp, lm] = compra.lineas;
  const r1 = recibirCompra(compra, { [lp.id]: 2 }, { inventario: INV, materiales: [ORO], lotes: [] }, ctx(), '2026-12-11');
  assert.equal(r1.ok, true);
  const p1 = r1.inventario.find((p) => p.id === 'p1');
  assert.deepEqual([p1.stock, p1.costo], [6, (4 * 10000 + 2 * 12500) / 6]);
  assert.equal(estadoRecepcion(r1.compra), 'parcial');
  assert.equal(r1.lotes.length, 0);
  assert.deepEqual(r1.movimientos.map((m) => [m.tipo, m.cantidad, m.stockAnterior, m.stockNuevo, m.costoUnitario, m.compraId, m.fecha]), [['recepcion', 2, 4, 6, 12500, compra.id, '2026-12-11']]);
  // No pueden llegar más de las que faltan.
  const demas = recibirCompra(r1.compra, { [lp.id]: 5 }, { inventario: r1.inventario, materiales: [ORO], lotes: [] }, ctx());
  assert.deepEqual([demas.campo, demas.mensaje, demas.indice], ['cantidadRecibida', 'recibidoMayor', 0]);
  assert.equal(recibirCompra(r1.compra, {}, { inventario: r1.inventario, materiales: [ORO], lotes: [] }, ctx()).campo, 'nadaPorRecibir');
  // El resto (sin cantidades = todo lo pendiente).
  const r2 = recibirCompra(r1.compra, null, { inventario: r1.inventario, materiales: [ORO], lotes: [{ codigo: 'ORO-0003' }] }, ctx());
  assert.equal(estadoRecepcion(r2.compra), 'recibida');
  assert.equal(r2.inventario.find((p) => p.id === 'p1').stock, 10);
  const lote = r2.lotes[0];
  assert.deepEqual([lote.codigo, lote.costo, lote.pesoNeto, lote.leyDeclarada, lote.vendedor, lote.origen.tipo, lote.origen.id], ['ORO-0004', 2500000, 10, 750, 'Joyas del Sur', 'compraProveedor', compra.id]);
  assert.equal(r2.compra.lineas[1].loteId, lote.id);
  assert.equal(disponibleDe(lote.id, r2.movimientosMaterial), 10);
  assert.equal(lm.loteId, null);
  // Ya no hay nada por recibir.
  assert.equal(recibirCompra(r2.compra, null, { inventario: r2.inventario, materiales: [ORO], lotes: r2.lotes }, ctx()).campo, 'nadaPorRecibir');
  // Producto sin control de stock: empieza a contarlo (como las compras de siempre).
  const sinStock = registrarCompra({ ...FORM, pago: null, lineas: [{ tipo: 'producto', productoId: 'p2', cantidad: 3, costoUnitario: 20000 }] }, ctx(), base).compra;
  const r3 = recibirCompra(sinStock, null, { inventario: INV, materiales: [], lotes: [] }, ctx());
  assert.deepEqual([r3.inventario[1].stock, r3.inventario[1].costo], [3, 20000]);
});

test('pagos y cuentas por pagar: hasta el saldo; por proveedor; la caja y la ganancia como compra de inventario', () => {
  const { compra, gasto } = registrarCompra(FORM, ctx(), base);
  const gastos = [gasto];
  assert.equal(pagarCompra(compra, PROV, gastos, { monto: 0 }, ctx()).campo, 'montoPago');
  assert.equal(pagarCompra(compra, PROV, gastos, { monto: 1575000.01 }, ctx()).mensaje, 'pagoMayorQueSaldo');
  const p = pagarCompra(compra, PROV, gastos, { monto: 575000, metodo: 'efectivo' }, ctx());
  gastos.push(p.gasto);
  const otra = { id: 'c2', numero: 2, proveedorId: 'pr2', proveedorNombre: 'Metales SA', total: 300000, lineas: [] };
  const pagada = { id: 'c3', numero: 3, proveedorId: 'pr2', proveedorNombre: 'Metales SA', total: 100000, lineas: [] };
  gastos.push({ id: 'g9', tipo: 'compra', compraId: 'c3', monto: 100000, fecha: '2026-12-15' });
  const cxp = cuentasPorPagar([compra, otra, pagada], gastos);
  assert.deepEqual(cxp.proveedores.map((x) => [x.nombre, x.saldo, x.compras.length]), [['Joyas del Sur', 1000000, 1], ['Metales SA', 300000, 1]]);
  assert.equal(cxp.total, 1300000);
  assert.equal(deudaConProveedor('pr1', [compra, otra], gastos), 1000000);
  // Caja: los pagos salen por su medio como compras de inventario; la ganancia no los resta.
  const C = resumenCaja({ ventas: [], pedidos: [], gastos: [gasto, p.gasto] }, rangoDia('2026-12-15'), '2026-12-15');
  assert.deepEqual([C.compras, C.otros, C.efectivoCaja, C.transferenciaCaja], [575000, 0, -575000, 0]);
  assert.equal(gananciaDe([], [gasto, p.gasto]).ganancia, 0);
});

test('historial de inventario y del producto: lo recibido cuenta como compra; los pagos no son unidades', () => {
  const { compra, gasto } = registrarCompra(FORM, ctx(), base);
  const rec = recibirCompra(compra, null, { inventario: INV, materiales: [ORO], lotes: [] }, ctx());
  const h = historialInventario([], [gasto], rec.movimientos, rec.inventario);
  assert.deepEqual(h.map((e) => [e.tipo, e.cantidad]), [['recepcion', 6]]);
  const cp = comprasDeProducto(rec.inventario[0], [gasto], [], rec.movimientos);
  assert.deepEqual([cp.unidades, cp.invertido], [6, 75000]);
  assert.deepEqual(revisarRegistro('movimientos', rec.movimientos[0]), []);
});

test('D-66: corregir un pago en Gastos no puede pasar de lo que falta por pagar (contando los demás pagos)', () => {
  const compra = { id: 'cp1', total: 100000 };
  const gastos = [{ id: 'g1', compraId: 'cp1', monto: 30000, fecha: '2026-12-01' }, { id: 'g2', compraId: 'cp1', monto: 50000, fecha: '2026-12-02' }, { id: 'g3', compraId: 'otra', monto: 999999 }];
  assert.deepEqual(revisarEdicionPago(gastos[0], 50000, compra, gastos), { ok: true, maximo: 50000 });
  assert.deepEqual(revisarEdicionPago(gastos[0], 50000.01, compra, gastos), { ok: false, campo: 'monto', mensaje: 'pagoMayorQueSaldo', maximo: 50000 });
  assert.equal(revisarEdicionPago(gastos[1], 20000, compra, gastos).ok, true); // bajar un pago siempre se puede
});

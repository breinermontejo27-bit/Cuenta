// Materiales y lotes (Etapa 6, bloque 1): ley, fino, precio de referencia con fecha, compra de material (lote +
// entrada + gasto de compra), movimientos con motivo sin dejar el lote en negativo y valoración.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  leyDeQuilates, leyDe, finoDe, redondearPeso, guardarMaterial, registrarPrecio, precioVigente, codigoLote,
  compraDeMaterial, movimientoDeLote, disponibleDe, situacionLote, resumenMateriales, verificarLey,
} from '../../src/business/materials-rules.js';
import { resumenCaja, rangoDia, gananciaDe } from '../../src/business/accounting.js';
import { historialInventario } from '../../src/business/inventory-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';
import { MENSAJES } from '../../src/business/validation.js';

const ctx = (hoy = '2026-12-15') => ({ hoy, ahora: 100, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const ORO = { id: 'm1', nombre: 'Oro 18k', unidad: 'g', activo: true, precios: [{ fecha: '2026-12-01', precio: 300000 }, { fecha: '2026-12-10', precio: 310000 }] };

test('ley desde quilates, ley que vale y fino', () => {
  assert.equal(leyDeQuilates(18), 750);
  assert.equal(leyDeQuilates(24), 1000);
  assert.equal(leyDeQuilates(14), 583.3);
  assert.equal(leyDeQuilates(0), 0);
  assert.equal(leyDeQuilates(25), 0);
  assert.equal(leyDe({ leyDeclarada: 750, leyVerificada: '' }), 750);
  assert.equal(leyDe({ leyDeclarada: 750, leyVerificada: 740 }), 740, 'la verificada manda');
  assert.equal(leyDe({ leyDeclarada: '', leyVerificada: '' }), 0);
  assert.equal(finoDe(10, 750), 7.5);
  assert.equal(finoDe(3.333, 583.3), 1.944);
  assert.equal(redondearPeso(0.1 + 0.2), 0.3);
});

test('material: nombre obligatorio y sin repetir; precio con fecha e historial', () => {
  assert.deepEqual(guardarMaterial(null, { nombre: ' ' }, ctx()), { ok: false, campo: 'nombre' });
  assert.deepEqual(guardarMaterial(null, { nombre: 'oro 18K' }, ctx(), [ORO]), { ok: false, campo: 'materialRepetido' });
  const r = guardarMaterial(null, { nombre: 'Plata 925' }, ctx(), [ORO]);
  assert.ok(r.ok);
  assert.deepEqual(r.material, { id: 'n1', precios: [], activo: true, nombre: 'Plata 925', unidad: 'g', notas: '' });
  assert.ok(guardarMaterial(ORO, { nombre: 'Oro 18k' }, ctx(), [ORO]).ok, 'editar el mismo no es repetido');

  assert.deepEqual(registrarPrecio(ORO, { precio: 0 }, ctx()), { ok: false, campo: 'precioReferencia' });
  const p = registrarPrecio(ORO, { fecha: '2026-12-05', precio: 305000.004 }, ctx()).material;
  assert.deepEqual(p.precios.map((x) => x.fecha), ['2026-12-01', '2026-12-05', '2026-12-10'], 'ordenado por fecha');
  assert.equal(p.precios[1].precio, 305000);
  const mismoDia = registrarPrecio(p, { fecha: '2026-12-05', precio: 306000 }, ctx()).material;
  assert.equal(mismoDia.precios.length, 3, 'el mismo día se reemplaza');
  assert.equal(registrarPrecio(ORO, { precio: 320000 }, ctx('2026-12-15')).material.precios.at(-1).fecha, '2026-12-15', 'sin fecha = hoy');

  assert.equal(precioVigente(ORO, '2026-12-09').precio, 300000);
  assert.equal(precioVigente(ORO, '2026-12-10').precio, 310000);
  assert.equal(precioVigente(ORO, '2026-11-30'), null, 'antes del primer precio no hay');
  assert.equal(precioVigente({ precios: [] }, '2026-12-10'), null);
});

test('código de lote: prefijo del material y número siguiente', () => {
  assert.equal(codigoLote(ORO, []), 'ORO-0001');
  assert.equal(codigoLote(ORO, [{ codigo: 'ORO-0001' }, { codigo: 'ORO-0007' }, { codigo: 'PLA-0099' }]), 'ORO-0008');
  assert.equal(codigoLote({ nombre: 'Árbol' }, []), 'ARB-0001');
  assert.equal(codigoLote({ nombre: '925' }, []), 'LOT-0001');
});

test('compra de material: lote, entrada y gasto de compra (inventario, no gasto operativo)', () => {
  const c = ctx();
  assert.deepEqual(compraDeMaterial(null, { pesoNeto: 1 }, c), { ok: false, campo: 'material' });
  assert.deepEqual(compraDeMaterial(ORO, { pesoNeto: 0, quilates: 18 }, c), { ok: false, campo: 'pesoNeto' });
  assert.deepEqual(compraDeMaterial(ORO, { pesoNeto: 10 }, c), { ok: false, campo: 'ley' });
  assert.deepEqual(compraDeMaterial(ORO, { pesoNeto: 10, leyDeclarada: 1200 }, c), { ok: false, campo: 'ley' });
  assert.deepEqual(compraDeMaterial(ORO, { pesoNeto: 10, pesoBruto: 9, quilates: 18 }, c), { ok: false, campo: 'pesoBruto' });
  assert.deepEqual(compraDeMaterial(ORO, { pesoNeto: 10, quilates: 18, costo: -1 }, c), { ok: false, campo: 'costo' });

  const r = compraDeMaterial(ORO, { pesoNeto: 10.5, pesoBruto: 11, quilates: 18, leyVerificada: 740, costo: 2000000, metodo: 'tarjeta', vendedor: 'Don Luis', descripcion: 'Chatarra' }, ctx(), [{ codigo: 'ORO-0003' }]);
  assert.ok(r.ok);
  assert.deepEqual(r.lote, {
    id: 'n1', materialId: 'm1', codigo: 'ORO-0004', fecha: '2026-12-15', origen: { tipo: 'compra', id: 'n3' }, descripcion: 'Chatarra',
    vendedor: 'Don Luis', pesoBruto: 11, pesoNeto: 10.5, leyDeclarada: 750, leyVerificada: 740, costo: 2000000, estado: 'disponible', notas: '',
  });
  assert.deepEqual(r.movimiento, { id: 'n2', loteId: 'n1', materialId: 'm1', fecha: '2026-12-15', ts: 100, tipo: 'entrada', peso: 10.5, motivo: 'Compra de material', destino: { tipo: '', id: null } });
  assert.deepEqual(r.gasto, { id: 'n3', tipo: 'compra', metodo: 'tarjeta', categoria: 'Material', loteId: 'n1', descripcion: 'Compra de material: Oro 18k 10.5 g (ORO-0004)', monto: 2000000, fecha: '2026-12-15' });
  // Sin costo (material recibido sin pagar): no hay gasto.
  const sin = compraDeMaterial(ORO, { pesoNeto: 2, leyDeclarada: 750 }, ctx());
  assert.equal(sin.gasto, null);
  assert.equal(sin.lote.pesoBruto, 2, 'sin bruto = neto');

  // Los registros pasan la revisión del esquema.
  for (const [col, reg] of [['lotes', r.lote], ['movimientosMaterial', r.movimiento], ['gastos', r.gasto]]) assert.deepEqual(revisarRegistro(col, reg), [], col);

  // En la caja sale por su medio; en la ganancia no cuenta como gasto operativo (es inventario).
  const caja = resumenCaja({ ventas: [], pedidos: [], gastos: [r.gasto] }, rangoDia('2026-12-15'), '2026-12-15');
  assert.equal(caja.compras, 2000000);
  assert.equal(caja.tarjetaCaja, -2000000);
  assert.equal(caja.efectivoCaja, 0);
  // El historial de productos no la muestra (tiene su propio historial en Materiales).
  assert.equal(historialInventario([], [r.gasto], [], []).length, 0);
});

test('movimientos: motivo obligatorio, sin quedar en negativo, estado agotado', () => {
  const c = ctx();
  const { lote, movimiento } = compraDeMaterial(ORO, { pesoNeto: 10, leyDeclarada: 750, costo: 1000 }, c);
  let movs = [movimiento];
  assert.equal(disponibleDe(lote.id, movs), 10);
  assert.deepEqual(movimientoDeLote(lote, { tipo: 'robo', peso: 1, motivo: 'x' }, movs, c), { ok: false, campo: 'tipoMovimiento' });
  assert.deepEqual(movimientoDeLote(lote, { tipo: 'salida', peso: 1, motivo: ' ' }, movs, c), { ok: false, campo: 'motivoMaterial' });
  assert.deepEqual(movimientoDeLote(lote, { tipo: 'salida', peso: -1, motivo: 'x' }, movs, c), { ok: false, campo: 'pesoMovimiento' });
  assert.deepEqual(movimientoDeLote(lote, { tipo: 'salida', peso: 10.001, motivo: 'x' }, movs, c), { ok: false, campo: 'pesoDisponible' });
  assert.deepEqual(movimientoDeLote(lote, { tipo: 'ajuste', peso: -10.5, motivo: 'x' }, movs, c), { ok: false, campo: 'pesoDisponible' });

  const s = movimientoDeLote(lote, { tipo: 'salida', peso: 3.2, motivo: 'Al taller' }, movs, c);
  assert.ok(s.ok);
  assert.equal(s.disponible, 6.8);
  movs = [...movs, s.movimiento];
  const m = movimientoDeLote(lote, { tipo: 'merma', peso: 0.1, motivo: 'Limado' }, movs, c);
  movs = [...movs, m.movimiento];
  const a = movimientoDeLote(lote, { tipo: 'ajuste', peso: 0.3, motivo: 'Repesado' }, movs, c);
  movs = [...movs, a.movimiento];
  assert.equal(disponibleDe(lote.id, movs), 7);
  const fin = movimientoDeLote(lote, { tipo: 'salida', peso: 7, motivo: 'Todo' }, movs, c);
  assert.equal(fin.lote.estado, 'agotado');
  assert.equal(fin.disponible, 0);
  for (const x of [s, m, a, fin]) assert.deepEqual(revisarRegistro('movimientosMaterial', x.movimiento), []);
});

test('verificar ley y valoración (costo y referencia)', () => {
  assert.deepEqual(verificarLey({ id: 'l' }, 1001), { ok: false, campo: 'ley' });
  assert.equal(verificarLey({ id: 'l', leyVerificada: 740 }, '').lote.leyVerificada, '');
  const c = ctx();
  const a = compraDeMaterial(ORO, { pesoNeto: 10, leyDeclarada: 750, costo: 1000 }, c);
  const b = compraDeMaterial(ORO, { pesoNeto: 4, leyDeclarada: 750, leyVerificada: 700, costo: 600 }, c, [a.lote]);
  const sal = movimientoDeLote(a.lote, { tipo: 'salida', peso: 5, motivo: 'Taller' }, [a.movimiento], c);
  const movs = [a.movimiento, b.movimiento, sal.movimiento];
  const sa = situacionLote(a.lote, movs, ORO, '2026-12-15');
  assert.deepEqual(sa, { disponible: 5, ley: 750, fino: 3.75, costo: 500, valorReferencia: 1162500, estado: 'disponible' });
  assert.equal(situacionLote(a.lote, movs, ORO, '2026-11-01').valorReferencia, null, 'sin precio en esa fecha');

  const PLATA = { id: 'm2', nombre: 'Plata 925', precios: [] };
  const res = resumenMateriales([PLATA, ORO], [a.lote, b.lote], movs, '2026-12-15');
  assert.deepEqual(res.map((x) => x.material.nombre), ['Oro 18k', 'Plata 925']);
  assert.deepEqual({ ...res[0], material: undefined, precio: undefined }, { material: undefined, precio: undefined, lotes: 2, peso: 9, fino: 6.55, costo: 1100, valorReferencia: 2030500 });
  assert.deepEqual({ ...res[1], material: undefined }, { material: undefined, lotes: 0, peso: 0, fino: 0, costo: 0, valorReferencia: null, precio: null });
});

test('compra de material no baja la ganancia; los mensajes existen', () => {
  const r = compraDeMaterial(ORO, { pesoNeto: 1, leyDeclarada: 750, costo: 500 }, ctx());
  assert.equal(gananciaDe([], [r.gasto]).ganancia, 0);
  for (const k of ['material', 'materialRepetido', 'precioReferencia', 'pesoNeto', 'pesoBruto', 'ley', 'costo', 'tipoMovimiento', 'motivoMaterial', 'pesoMovimiento', 'pesoDisponible']) assert.ok(MENSAJES[k], k);
});

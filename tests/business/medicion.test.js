// Etapa 7 (D-70): medición de peso — lectura de lo que envía una gramera, estabilidad y medición guardada en el lote.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarLectura, lecturaEstable, registroDeMedicion, medicionDelPeso } from '../../src/business/medicion-rules.js';
import { compraDeMaterial } from '../../src/business/materials-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

test('interpreta las líneas típicas de una gramera, en gramos y con su estabilidad', () => {
  assert.deepEqual(interpretarLectura('ST,GS,+  12.345 g'), { valor: 12.345, unidad: 'g', estable: true });
  assert.deepEqual(interpretarLectura('US,GS,+  12.34g'), { valor: 12.34, unidad: 'g', estable: false });
  assert.deepEqual(interpretarLectura('  7,2 '), { valor: 7.2, unidad: 'g', estable: null });
  assert.equal(interpretarLectura('2.5 ct').valor, 0.5);
  assert.equal(interpretarLectura('0.0123 kg').valor, 12.3);
  assert.equal(interpretarLectura('1 ozt').valor, 31.103);
  assert.equal(interpretarLectura('-0.004 g').valor, -0.004);
  assert.equal(interpretarLectura('OL'), null);
  assert.equal(interpretarLectura(''), null);
});

test('estable: marcada por la gramera, o n lecturas iguales; nunca en cero, negativa o «inestable»', () => {
  const l = (valor, estable = null) => ({ valor, estable });
  assert.equal(lecturaEstable([l(5, false), l(12.3, true)]), 12.3);
  assert.equal(lecturaEstable([l(12.3, true), l(12.31, false)]), null);
  assert.equal(lecturaEstable([l(12.3), l(12.301), l(12.302)]), 12.302);
  assert.equal(lecturaEstable([l(12.3), l(12.4), l(12.4)]), null);
  assert.equal(lecturaEstable([l(12.4), l(12.4)]), null); // faltan lecturas
  assert.equal(lecturaEstable([l(0, true)]), null);
  assert.equal(lecturaEstable([l(-1), l(-1), l(-1)]), null);
  assert.equal(lecturaEstable([]), null);
});

test('el lote guarda la medición solo si el peso neto es el medido (si se cambió a mano, queda escrito)', () => {
  const ctx = { hoy: '2026-12-16', ahora: 1, nuevoId: (() => { let n = 0; return () => 'id' + (++n); })() };
  const ORO = { id: 'm1', nombre: 'Oro 18k', precios: [] };
  const medicion = registroDeMedicion(10.25, { dispositivo: 'Simulador', fecha: '2026-12-16' });
  assert.deepEqual(medicion, { origen: 'dispositivo', dispositivo: 'Simulador', valor: 10.25, fecha: '2026-12-16' });
  assert.deepEqual(medicionDelPeso(medicion, '10.250'), medicion); // el texto del campo vale igual
  assert.equal(medicionDelPeso(medicion, 10.26), null);
  assert.equal(medicionDelPeso({ origen: 'manual', valor: 10.25 }, 10.25), null);
  const base = { pesoNeto: 10.25, leyDeclarada: 750, costo: 100, metodo: 'efectivo' };
  const medido = compraDeMaterial(ORO, { ...base, medicion }, ctx, []);
  assert.deepEqual(medido.lote.medicion, medicion);
  assert.deepEqual(revisarRegistro('lotes', medido.lote), []);
  const cambiado = compraDeMaterial(ORO, { ...base, pesoNeto: 10.3, medicion }, ctx, []);
  assert.equal('medicion' in cambiado.lote, false);
  const escrito = compraDeMaterial(ORO, base, ctx, []);
  assert.equal('medicion' in escrito.lote, false); // sin gramera el lote queda igual que antes
});

// Auditoría de inventario, paso 1 (dic-2026): al editar un producto se conservan los campos que el formulario no
// maneja. Los campos del formulario siguen mandando, también cuando se vacían a propósito.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardarProducto, compraDesdeProducto, descontarStock } from '../../src/business/inventory-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

let n = 0;
const ctx = { hoy: '2026-12-02', ahora: 7, nuevoId: () => 'id' + (++n) };
const JOYA = {
  id: 'p1', nombre: 'Anillo solitario', categoria: 'Anillos', descripcion: 'Oro amarillo', costo: 300000, margen: 50,
  precio: 450000, stock: 3, foto: '', stockMinimo: 1, sinAlerta: false,
  peso: 3.2, quilataje: '18k', ley: '750', talla: '7', dimensiones: { alto: 2, ancho: 1.5 }, material: 'Oro',
};
const EXTRA = ['peso', 'quilataje', 'ley', 'talla', 'dimensiones', 'material'];
// Lo que envía el formulario de producto (product-form.js): todo como texto.
const formDe = (p, cambios = {}) => ({
  nombre: p.nombre, categoria: p.categoria, descripcion: p.descripcion, costo: String(p.costo), margen: String(p.margen),
  precio: String(p.precio), stock: p.stock === '' ? '' : String(p.stock), foto: p.foto, stockMinimo: p.stockMinimo === '' ? '' : String(p.stockMinimo),
  sinAlerta: p.sinAlerta, motivo: '', ...cambios,
});

test('editar sin cambios: se conservan peso, quilataje y los demás campos adicionales', () => {
  const r = guardarProducto(JOYA, formDe(JOYA), ctx);
  assert.equal(r.ok, true);
  assert.deepEqual(r.producto, JOYA);
  assert.equal(r.movimiento, null, 'sin cambio de unidades no hay movimiento');
});

test('cambiar el nombre o el precio: cambia solo eso y lo demás queda intacto', () => {
  const r = guardarProducto(JOYA, formDe(JOYA, { nombre: 'Anillo solitario 18k', precio: '480000' }), ctx);
  assert.equal(r.producto.nombre, 'Anillo solitario 18k');
  assert.equal(r.producto.precio, 480000);
  assert.deepEqual({ ...r.producto, nombre: JOYA.nombre, precio: JOYA.precio }, JOYA);
  for (const k of EXTRA) assert.deepEqual(r.producto[k], JOYA[k], k);
});

test('vaciar a propósito los campos del formulario: quedan vacíos (no vuelve el valor anterior)', () => {
  const conFoto = { ...JOYA, foto: 'archivo:img-0123456789abcdef' };
  const r = guardarProducto(conFoto, formDe(conFoto, { foto: '', categoria: '', descripcion: '', stockMinimo: '', costo: '', margen: '', precio: '' }), ctx);
  assert.equal(r.producto.foto, '');
  assert.equal(r.producto.categoria, '');
  assert.equal(r.producto.descripcion, '');
  assert.equal(r.producto.stockMinimo, '');
  assert.equal(r.producto.costo, 0);
  assert.equal(r.producto.margen, 0);
  assert.equal(r.producto.precio, 0);
  for (const k of EXTRA) assert.deepEqual(r.producto[k], JOYA[k], k);
});

test('pasar a servicio (unidades vacías) y quitar el aviso: se respeta; el ajuste de stock se registra como antes', () => {
  const r = guardarProducto(JOYA, formDe(JOYA, { stock: '', sinAlerta: true, motivo: 'Ahora es servicio' }), ctx);
  assert.equal(r.producto.stock, '');
  assert.equal(r.producto.sinAlerta, true);
  assert.deepEqual(r.movimiento, { id: r.movimiento.id, tipo: 'ajuste', ts: 7, productoId: 'p1', productoNombre: JOYA.nombre, stockAnterior: 3, stockNuevo: 0, motivo: 'Ahora es servicio', fecha: '2026-12-02' });
  assert.equal(r.producto.peso, 3.2);
});

test('cambiar las unidades: mismo movimiento de ajuste de siempre y campos adicionales intactos', () => {
  const r = guardarProducto(JOYA, formDe(JOYA, { stock: '5', motivo: 'Conteo físico' }), ctx);
  assert.equal(r.producto.stock, 5);
  assert.equal(r.movimiento.tipo, 'ajuste');
  assert.equal(r.movimiento.stockAnterior, 3);
  assert.equal(r.movimiento.stockNuevo, 5);
  assert.equal(r.producto.quilataje, '18k');
});

test('el id no se puede cambiar desde el formulario', () => {
  const r = guardarProducto(JOYA, { ...formDe(JOYA), id: 'otro' }, ctx);
  assert.equal(r.producto.id, 'p1');
});

test('un campo que se agregue en el futuro también se conserva, aunque el formulario no lo conozca', () => {
  const futuro = { ...JOYA, campoFuturo: { cualquier: ['dato', 1] }, codigo: 'AN-001' };
  const r = guardarProducto(futuro, formDe(futuro, { precio: '500000' }), ctx);
  assert.deepEqual(r.producto.campoFuturo, { cualquier: ['dato', 1] });
  assert.equal(r.producto.codigo, 'AN-001');
});

test('producto nuevo: exactamente los mismos campos y valores que antes, con su movimiento de alta', () => {
  const r = guardarProducto(null, { nombre: ' Cadena ', categoria: 'Cadenas', descripcion: '', costo: '80000', margen: '40', precio: '112000', stock: '0', foto: '', stockMinimo: '', sinAlerta: false }, ctx);
  assert.deepEqual(Object.keys(r.producto), ['id', 'nombre', 'categoria', 'descripcion', 'costo', 'margen', 'precio', 'stock', 'foto', 'stockMinimo', 'sinAlerta']);
  assert.deepEqual({ ...r.producto, id: '·' }, { id: '·', nombre: 'Cadena', categoria: 'Cadenas', descripcion: '', costo: 80000, margen: 40, precio: 112000, stock: 0, foto: '', stockMinimo: '', sinAlerta: false });
  assert.deepEqual({ ...r.movimiento, id: '·' }, { id: '·', tipo: 'alta', ts: 7, productoId: r.producto.id, productoNombre: 'Cadena', stockNuevo: 0, fecha: '2026-12-02' });
});

test('producto nuevo sin nombre: sigue rechazándose', () => {
  assert.deepEqual(guardarProducto(null, { nombre: '  ' }, ctx), { ok: false, campo: 'nombre' });
  assert.deepEqual(guardarProducto(JOYA, formDe(JOYA, { nombre: '' }), ctx), { ok: false, campo: 'nombre' });
});

test('producto de la versión original (solo campos conocidos): editar da el mismo registro que antes de la corrección', () => {
  const viejo = { id: 'p9', nombre: 'Manilla', categoria: '', descripcion: '', costo: 15000, margen: 0, precio: 35000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false };
  const r = guardarProducto(viejo, formDe(viejo, { precio: '36000' }), ctx);
  assert.deepEqual(Object.keys(r.producto), Object.keys(viejo));
  assert.deepEqual(r.producto, { ...viejo, precio: 36000 });
});

test('compras y ventas siguen conservando los campos adicionales (ya lo hacían)', () => {
  const c = compraDesdeProducto(JOYA, { cantidad: '2', costoUnitario: '330000', fecha: '', precioNuevo: '', margenNuevo: '50' }, ctx);
  assert.equal(c.producto.stock, 5);
  for (const k of EXTRA) assert.deepEqual(c.producto[k], JOYA[k], k);
  const [d] = descontarStock([JOYA], { p1: 1 });
  assert.equal(d.stock, 2);
  for (const k of EXTRA) assert.deepEqual(d[k], JOYA[k], k);
});

test('la validación de datos y respaldos acepta productos con campos adicionales', () => {
  const r = guardarProducto(JOYA, formDe(JOYA), ctx);
  assert.deepEqual(revisarRegistro('inventario', r.producto), []);
});

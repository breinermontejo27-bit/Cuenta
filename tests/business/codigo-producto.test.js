// Código o referencia del producto y búsqueda por código (Etapa 4, RF-N11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardarProducto, buscarProductos, productoPorCodigo, limpiarCodigo } from '../../src/business/inventory-rules.js';
import { revisarRegistro } from '../../src/data/schema.js';

const ctx = () => ({ hoy: '2026-12-20', ahora: 1, nuevoId: (() => { let n = 0; return () => 'n' + (++n); })() });
const form = (x = {}) => ({ nombre: 'Anillo', categoria: '', descripcion: '', costo: '100', margen: '', precio: '200', stock: '3', foto: '', stockMinimo: '', sinAlerta: false, ...x });
const inv = [
  { id: 'p1', nombre: 'Anillo solitario', codigo: 'AN-01', precio: 1, stock: 1 },
  { id: 'p2', nombre: 'Cadena', codigo: 'CA-10', precio: 1, stock: 1 },
  { id: 'p3', nombre: 'Dije AN-01 mini', precio: 1, stock: 1 },
  { id: 'p4', nombre: 'Aretes', precio: 1, stock: 1 },
];

test('se guarda el código limpio; sin código el producto queda igual que antes (sin la clave)', () => {
  const r = guardarProducto(null, form({ codigo: '  AN  77 ' }), ctx(), inv);
  assert.equal(r.producto.codigo, 'AN 77');
  assert.deepEqual(revisarRegistro('inventario', r.producto), []);
  for (const codigo of [undefined, '', '   ']) assert.ok(!('codigo' in guardarProducto(null, form({ codigo }), ctx(), inv).producto));
});

test('el código no se repite (sin distinguir mayúsculas), salvo en el mismo producto', () => {
  assert.deepEqual(guardarProducto(null, form({ codigo: 'an-01' }), ctx(), inv), { ok: false, campo: 'codigo', error: 'codigoRepetido' });
  assert.ok(guardarProducto(inv[0], form({ codigo: 'AN-01' }), ctx(), inv).ok);
  assert.equal(productoPorCodigo(inv, ' ca-10 ').id, 'p2');
  assert.equal(productoPorCodigo(inv, 'CA-10', 'p2'), null);
  assert.equal(productoPorCodigo(inv, ''), null);
});

test('editar: vaciar el código lo quita; si el formulario no lo envía, se conserva', () => {
  assert.ok(!('codigo' in guardarProducto(inv[0], form({ codigo: '' }), ctx(), inv).producto));
  assert.equal(guardarProducto(inv[0], form(), ctx(), inv).producto.codigo, 'AN-01');
  assert.equal(guardarProducto(inv[0], form({ codigo: 'AN-02' }), ctx(), inv).producto.codigo, 'AN-02');
});

test('búsqueda por nombre o código; el código exacto va primero', () => {
  assert.deepEqual(buscarProductos(inv, 'an-01').map((p) => p.id), ['p1', 'p3']);
  assert.deepEqual(buscarProductos(inv, 'ca-1').map((p) => p.id), ['p2']);
  assert.deepEqual(buscarProductos(inv, 'aretes').map((p) => p.id), ['p4']);
  assert.deepEqual(buscarProductos(inv, ' ').map((p) => p.id), ['p1', 'p2', 'p3', 'p4']);
  const conDijeExacto = [inv[2], { id: 'p5', nombre: 'Otro', codigo: 'dije' }];
  assert.deepEqual(buscarProductos(conDijeExacto, 'DIJE').map((p) => p.id), ['p5', 'p3']);
  assert.equal(limpiarCodigo(null), '');
});

// Auditoría de inventario, paso 2 (dic-2026): datos de joyería opcionales y solo descriptivos en el producto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardarProducto, CAMPOS_JOYERIA, compraDesdeProducto, resumenStock, gananciaUnitaria } from '../../src/business/inventory-rules.js';
import { revisarRegistro, revisarDatos } from '../../src/data/schema.js';
import { MENSAJES } from '../../src/business/validation.js';
import { construirVenta } from '../../src/business/sales-rules.js';

let n = 0;
const ctx = { hoy: '2026-12-02', ahora: 7, nuevoId: () => 'id' + (++n) };
const VACIOS = Object.fromEntries(CAMPOS_JOYERIA.map(([c]) => [c, '']));
const BASE = { nombre: 'Anillo', categoria: 'Anillos', descripcion: '', costo: '300000', margen: '50', precio: '450000', stock: '2', foto: '', stockMinimo: '', sinAlerta: false };

test('los 8 campos de joyería son los acordados', () => {
  assert.deepEqual(CAMPOS_JOYERIA.map(([c]) => c), ['tipoPieza', 'material', 'quilataje', 'ley', 'peso', 'talla', 'longitud', 'dimensiones']);
});

test('producto nuevo con datos de joyería: textos recortados, peso y longitud como número (acepta coma decimal)', () => {
  const r = guardarProducto(null, { ...BASE, tipoPieza: ' Anillo ', material: 'Oro amarillo', quilataje: '18k', ley: '750', peso: '3,25', talla: '7', longitud: '1.5', dimensiones: '2 × 1,5 cm' }, ctx);
  assert.equal(r.ok, true);
  const { tipoPieza, material, quilataje, ley, peso, talla, longitud, dimensiones } = r.producto;
  assert.deepEqual({ tipoPieza, material, quilataje, ley, peso, talla, longitud, dimensiones }, { tipoPieza: 'Anillo', material: 'Oro amarillo', quilataje: '18k', ley: '750', peso: 3.25, talla: '7', longitud: 1.5, dimensiones: '2 × 1,5 cm' });
  assert.deepEqual(revisarRegistro('inventario', r.producto), []);
});

test('producto nuevo sin datos de joyería: el registro es exactamente el de siempre (no agrega campos vacíos)', () => {
  const r = guardarProducto(null, { ...BASE, ...VACIOS }, ctx);
  assert.deepEqual(Object.keys(r.producto), ['id', 'nombre', 'categoria', 'descripcion', 'costo', 'margen', 'precio', 'stock', 'foto', 'stockMinimo', 'sinAlerta']);
});

test('peso o longitud en 0, negativos o que no son número: no se guarda y se indica el campo', () => {
  for (const malo of ['0', '-2', 'abc', '3,2,1']) {
    assert.deepEqual(guardarProducto(null, { ...BASE, peso: malo }, ctx), { ok: false, campo: 'peso' }, 'peso ' + malo);
    assert.deepEqual(guardarProducto(null, { ...BASE, longitud: malo }, ctx), { ok: false, campo: 'longitud' }, 'longitud ' + malo);
  }
  assert.ok(MENSAJES.peso && MENSAJES.longitud);
});

test('editar: vaciar un dato de joyería lo quita; los demás datos y campos quedan intactos', () => {
  const ant = { id: 'p1', nombre: 'Anillo', categoria: 'Anillos', descripcion: '', costo: 300000, margen: 50, precio: 450000, stock: 2, foto: '', stockMinimo: '', sinAlerta: false, material: 'Oro', quilataje: '18k', peso: 3.2, talla: '7', codigoInterno: 'X1' };
  const r = guardarProducto(ant, { ...BASE, ...VACIOS, material: 'Oro', quilataje: '18k', peso: '3,2', talla: '' }, ctx);
  assert.equal('talla' in r.producto, false);
  assert.equal(r.producto.peso, 3.2);
  assert.equal(r.producto.quilataje, '18k');
  assert.equal(r.producto.codigoInterno, 'X1', 'un campo que no es de joyería ni del formulario se sigue conservando (paso 1)');
  assert.equal(r.movimiento, null);
});

test('editar: cambiar un dato de joyería no toca precio, costo, unidades ni crea movimientos', () => {
  const ant = { id: 'p1', nombre: 'Anillo', categoria: 'Anillos', descripcion: '', costo: 300000, margen: 50, precio: 450000, stock: 2, foto: '', stockMinimo: '', sinAlerta: false, peso: 3.2 };
  const r = guardarProducto(ant, { ...BASE, ...VACIOS, peso: '3,4' }, ctx);
  assert.equal(r.producto.peso, 3.4);
  assert.deepEqual([r.producto.precio, r.producto.costo, r.producto.stock], [450000, 300000, 2]);
  assert.equal(r.movimiento, null);
});

test('si quien llama no envía los datos de joyería, se conservan como estén (paso 1)', () => {
  const ant = { id: 'p1', nombre: 'Anillo', costo: 1, precio: 2, stock: 1, peso: 3.2, ley: '750' };
  const r = guardarProducto(ant, { ...BASE }, ctx);
  assert.equal(r.producto.peso, 3.2);
  assert.equal(r.producto.ley, '750');
});

test('los datos de joyería no cambian precio, costo, ganancia, stock, compras ni ventas', () => {
  const con = { id: 'p1', nombre: 'Anillo', costo: 300000, precio: 450000, stock: 2, peso: 3.2, quilataje: '18k' };
  const sin = { id: 'p1', nombre: 'Anillo', costo: 300000, precio: 450000, stock: 2 };
  assert.deepEqual(gananciaUnitaria(con), gananciaUnitaria(sin));
  const c1 = compraDesdeProducto(con, { cantidad: '1', costoUnitario: '330000' }, ctx), c2 = compraDesdeProducto(sin, { cantidad: '1', costoUnitario: '330000' }, ctx);
  assert.deepEqual([c1.producto.stock, c1.producto.costo, c1.gasto.monto], [c2.producto.stock, c2.producto.costo, c2.gasto.monto]);
  const r1 = resumenStock([con], [], { stockMinimo: 3 }), r2 = resumenStock([sin], [], { stockMinimo: 3 });
  assert.deepEqual([r1.unidades, r1.valorCosto, r1.valorVenta], [r2.unidades, r2.valorCosto, r2.valorVenta]);
  const carrito = [{ productoId: 'p1', nombre: 'Anillo', precioCatalogo: 450000, precioUnit: 450000, costo: 300000, cantidad: 1 }];
  const v = construirVenta({ cliente: { id: 'c1', nombre: 'Laura' }, carrito, descuento: { tipo: 'monto', valor: 0 }, impuestoPct: 0, notas: '', medio: 'efectivo', montos: {} }, ctx);
  assert.equal(v.total, 450000);
  assert.equal(v.costoTotal, 300000);
});

test('validación de respaldos: acepta productos con datos de joyería válidos y rechaza tipos incorrectos', () => {
  const ok = { id: 'p1', nombre: 'Anillo', peso: 3.2, longitud: 45, quilataje: '18k', dimensiones: '2 × 1,5 cm' };
  assert.deepEqual(revisarRegistro('inventario', ok), []);
  assert.ok(revisarRegistro('inventario', { id: 'p1', nombre: 'Anillo', peso: 'mucho' }).length > 0);
  assert.ok(revisarRegistro('inventario', { id: 'p1', nombre: 'Anillo', quilataje: 18 }).length > 0);
  // Los respaldos actuales (sin datos de joyería) siguen siendo válidos en modo estricto.
  const datos = { colecciones: { clientes: [], inventario: [{ id: 'p1', nombre: 'Manilla', costo: 1, precio: 2, stock: 3 }], ventas: [], gastos: [], movimientos: [], pedidos: [] }, ajustes: null };
  assert.deepEqual(revisarDatos(datos, 'estricto').errores, []);
});

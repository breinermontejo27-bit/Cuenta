// Ficha técnica de joyería (dic-2026): características técnicas del producto, copia en la venta y ficha.
// Reemplaza las pruebas de los "datos de joyería" del paso 2 (no instalado), cuyo modelo cambió.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  guardarProducto, CAMPOS_JOYERIA, TIPOS_JOYA, campoPertinente, fichaDeProducto, lineasFichaJoya, valorJoya, nombreTipoJoya,
  compraDesdeProducto, resumenStock, gananciaUnitaria,
} from '../../src/business/inventory-rules.js';
import { construirVenta } from '../../src/business/sales-rules.js';
import { entregarPendiente } from '../../src/business/orders-rules.js';
import { piezasConFicha, numeroFicha, lineasGarantia, CAMPOS_GARANTIA } from '../../src/business/invoicing.js';
import { revisarRegistro, revisarDatos, CAMPOS_IMAGEN } from '../../src/data/schema.js';
import { referenciasDeImagen } from '../../src/data/files.js';
import { MENSAJES } from '../../src/business/validation.js';

let n = 0;
const ctx = { hoy: '2026-12-02', ahora: 7, nuevoId: () => 'id' + (++n) };
const BASE = { nombre: 'Pieza', categoria: '', descripcion: '', costo: '300000', margen: '50', precio: '450000', stock: '2', foto: '', stockMinimo: '', sinAlerta: false };
const VACIOS = Object.fromEntries(CAMPOS_JOYERIA.map(([c]) => [c, '']));
const CLAVES_GENERAL = ['id', 'nombre', 'categoria', 'descripcion', 'costo', 'margen', 'precio', 'stock', 'foto', 'stockMinimo', 'sinAlerta'];

test('campos, tipos de joya y mensajes acordados', () => {
  assert.deepEqual(CAMPOS_JOYERIA.map(([c]) => c), ['tipoJoya', 'tipoJoyaOtro', 'material', 'colorMetal', 'quilatajeDeclarado', 'quilatajeVerificado', 'leyDeclarada', 'leyVerificada', 'peso', 'longitud', 'talla', 'anchoMm', 'altoMm', 'diametroMm', 'tejido', 'broche', 'piedras', 'observacionesTecnicas']);
  assert.deepEqual(TIPOS_JOYA.map(([v]) => v), ['cadena', 'anillo', 'pulsera', 'aretes', 'dije', 'esclava', 'tobillera', 'balines', 'otro']);
  for (const c of ['peso', 'longitud', 'anchoMm', 'altoMm', 'diametroMm', 'tipoJoya']) assert.ok(MENSAJES[c], c);
});

test('1 · producto general: mismo registro de siempre (sin esJoya ni campos técnicos), aunque el formulario envíe esJoya: false', () => {
  const r = guardarProducto(null, { ...BASE, esJoya: false }, ctx);
  assert.deepEqual(Object.keys(r.producto), CLAVES_GENERAL);
  const e = guardarProducto(r.producto, { ...BASE, esJoya: false, precio: '460000' }, ctx);
  assert.deepEqual(Object.keys(e.producto), CLAVES_GENERAL);
});

test('2 y 5 · cadena con sus características: textos recortados, números con coma, longitud y medidas', () => {
  const r = guardarProducto(null, { ...BASE, ...VACIOS, esJoya: true, tipoJoya: 'cadena', material: ' Oro ', colorMetal: 'Amarillo', quilatajeDeclarado: '18k', leyDeclarada: '750', peso: '6,8', longitud: '45', anchoMm: '3', tejido: 'Lazo', broche: 'Langosta' }, ctx);
  assert.equal(r.ok, true);
  const x = r.producto;
  assert.equal(x.esJoya, true);
  assert.deepEqual([x.tipoJoya, x.material, x.peso, x.longitud, x.anchoMm, x.tejido, x.broche], ['cadena', 'Oro', 6.8, 45, 3, 'Lazo', 'Langosta']);
  assert.equal('quilatajeVerificado' in x, false, 'no se asume verificado');
  assert.equal('leyVerificada' in x, false, 'no se asume verificada');
  assert.deepEqual(revisarRegistro('inventario', x), []);
});

test('4 · anillo: talla y ancho pertinentes; longitud y broche no se muestran', () => {
  assert.equal(campoPertinente('talla', 'anillo'), true);
  assert.equal(campoPertinente('anchoMm', 'anillo'), true);
  assert.equal(campoPertinente('longitud', 'anillo'), false);
  assert.equal(campoPertinente('broche', 'anillo'), false);
  assert.equal(campoPertinente('talla', 'cadena'), false);
  assert.equal(campoPertinente('longitud', 'cadena'), true);
  assert.equal(campoPertinente('material', 'anillo'), true, 'los comunes siempre');
  assert.equal(campoPertinente('tipoJoyaOtro', 'otro'), true);
  assert.equal(campoPertinente('tipoJoyaOtro', 'anillo'), false);
  for (const c of ['longitud', 'talla', 'anchoMm', 'altoMm', 'diametroMm', 'broche']) assert.equal(campoPertinente(c, ''), true, 'sin tipo: todos');
  const r = guardarProducto(null, { ...BASE, ...VACIOS, esJoya: true, tipoJoya: 'anillo', material: 'Oro', colorMetal: 'Blanco', talla: '7', anchoMm: '2,5', piedras: 'Circón 2 mm' }, ctx);
  assert.deepEqual([r.producto.talla, r.producto.anchoMm, r.producto.piedras], ['7', 2.5, 'Circón 2 mm']);
  assert.deepEqual(lineasFichaJoya(r.producto).map(([e]) => e), ['Tipo de joya', 'Material o metal', 'Color del metal', 'Talla del anillo', 'Ancho', 'Piedras o detalles adicionales']);
});

test('valores inválidos: medidas en 0 o no numéricas y tipo fuera de la lista', () => {
  for (const c of ['peso', 'longitud', 'anchoMm', 'altoMm', 'diametroMm']) {
    for (const malo of ['0', '-1', 'abc']) assert.deepEqual(guardarProducto(null, { ...BASE, esJoya: true, [c]: malo }, ctx), { ok: false, campo: c }, `${c}=${malo}`);
  }
  assert.deepEqual(guardarProducto(null, { ...BASE, esJoya: true, tipoJoya: 'corona' }, ctx), { ok: false, campo: 'tipoJoya' });
});

test('3 · editar una joya sin perder campos técnicos; vaciar uno lo quita; desmarcar "Es una joya" no borra nada', () => {
  const joya = guardarProducto(null, { ...BASE, ...VACIOS, esJoya: true, tipoJoya: 'cadena', material: 'Oro', quilatajeDeclarado: '18k', quilatajeVerificado: '18k', peso: '6,8', longitud: '45', observacionesTecnicas: 'Broche con seguro' }, ctx).producto;
  const form = { ...BASE, ...VACIOS, esJoya: true, tipoJoya: 'cadena', material: 'Oro', quilatajeDeclarado: '18k', quilatajeVerificado: '18k', peso: '6,8', longitud: '45', observacionesTecnicas: 'Broche con seguro' };
  const e1 = guardarProducto(joya, { ...form, precio: '470000' }, ctx).producto;
  assert.deepEqual({ ...e1, precio: joya.precio }, joya);
  const e2 = guardarProducto(joya, { ...form, quilatajeVerificado: '' }, ctx).producto;
  assert.equal('quilatajeVerificado' in e2, false);
  assert.equal(e2.quilatajeDeclarado, '18k');
  const e3 = guardarProducto(joya, { ...BASE, esJoya: false }, ctx).producto;
  assert.equal(e3.esJoya, false);
  for (const c of ['tipoJoya', 'material', 'quilatajeDeclarado', 'quilatajeVerificado', 'peso', 'longitud', 'observacionesTecnicas']) assert.deepEqual(e3[c], joya[c], c);
  assert.equal(fichaDeProducto(e3), null, 'un producto desmarcado no lleva ficha al venderse');
  const e4 = guardarProducto(e3, { ...form }, ctx).producto;
  assert.equal(e4.esJoya, true);
});

test('las características no cambian precio, costo, ganancia, stock ni compras', () => {
  const con = { id: 'p1', nombre: 'Anillo', costo: 300000, precio: 450000, stock: 2, esJoya: true, tipoJoya: 'anillo', peso: 3.2, talla: '7' };
  const sin = { id: 'p1', nombre: 'Anillo', costo: 300000, precio: 450000, stock: 2 };
  assert.deepEqual(gananciaUnitaria(con), gananciaUnitaria(sin));
  const c1 = compraDesdeProducto(con, { cantidad: '1', costoUnitario: '330000' }, ctx), c2 = compraDesdeProducto(sin, { cantidad: '1', costoUnitario: '330000' }, ctx);
  assert.deepEqual([c1.producto.stock, c1.producto.costo, c1.gasto.monto], [c2.producto.stock, c2.producto.costo, c2.gasto.monto]);
  assert.deepEqual(c1.producto.talla, '7');
  const r1 = resumenStock([con], [], { stockMinimo: 3 }), r2 = resumenStock([sin], [], { stockMinimo: 3 });
  assert.deepEqual([r1.unidades, r1.valorCosto, r1.valorVenta], [r2.unidades, r2.valorCosto, r2.valorVenta]);
});

test('fichaDeProducto: copia solo lo escrito (y la foto); nada para productos generales', () => {
  assert.equal(fichaDeProducto({ id: 'p', nombre: 'Llavero' }), null);
  assert.equal(fichaDeProducto(null), null);
  const f = fichaDeProducto({ id: 'p', nombre: 'Anillo', precio: 1, costo: 1, stock: 1, foto: 'archivo:img-0123456789abcdef', esJoya: true, tipoJoya: 'anillo', tipoJoyaOtro: 'quedó de antes', talla: '7', peso: 3.2, material: '' });
  assert.deepEqual(f, { tipoJoya: 'anillo', peso: 3.2, talla: '7', foto: 'archivo:img-0123456789abcdef' });
  assert.deepEqual(revisarRegistro('ventas', { id: 'v1', clienteNombre: 'L', fecha: '2026-12-02', items: [{ productoId: 'p', nombre: 'Anillo', precio: 1, cantidad: 1, joya: f }] }), []);
});

test('6 · la venta guarda la copia de la joya en el ítem; los productos generales quedan como siempre', () => {
  const ficha = { tipoJoya: 'cadena', peso: 6.8, longitud: 45 };
  const carrito = [
    { productoId: 'p1', nombre: 'Cadena', precioCatalogo: 840000, precioUnit: 840000, costo: 600000, cantidad: 1, joya: ficha },
    { productoId: 'p2', nombre: 'Llavero', precioCatalogo: 12000, precioUnit: 12000, costo: 5000, cantidad: 1 },
  ];
  const v = construirVenta({ cliente: { id: 'c1', nombre: 'Laura' }, carrito, descuento: { tipo: 'monto', valor: 0 }, impuestoPct: 0, notas: '', medio: 'efectivo', montos: {} }, ctx);
  assert.deepEqual(v.items[0].joya, ficha);
  assert.equal('joya' in v.items[1], false);
  // Etapa 4: cada ítem guarda además su costo unitario (para devoluciones parciales exactas).
  assert.deepEqual(Object.keys(v.items[1]), ['productoId', 'nombre', 'precio', 'cantidad', 'caracteristicas', 'foto', 'materiales', 'costo']);
  assert.equal(v.items[1].costo, 5000);
  assert.equal(v.total, 852000);
  assert.equal(v.costoTotal, 605000);
});

test('6 · al entregar un pedido, las joyas guardan su copia tomada del inventario en ese momento', () => {
  const inventario = [{ id: 'p1', nombre: 'Anillo', precio: 450000, costo: 300000, stock: 3, esJoya: true, tipoJoya: 'anillo', talla: '7' }, { id: 'p2', nombre: 'Llavero', precio: 12000, costo: 5000, stock: 3 }];
  const p = { id: 'q1', tipo: 'pedido', estado: 'pendiente', clienteId: 'c1', clienteNombre: 'Laura', items: [{ productoId: 'p1', nombre: 'Anillo', precio: 450000, cantidad: 1 }, { productoId: 'p2', nombre: 'Llavero', precio: 12000, cantidad: 1 }], anticipo: 0 };
  const r = entregarPendiente(p, { pagaAhora: true, metodo: 'efectivo' }, { inventario, clientes: [{ id: 'c1' }], impuestoPct: 0, ...ctx });
  assert.deepEqual(r.venta.items[0].joya, { tipoJoya: 'anillo', talla: '7' });
  assert.equal('joya' in r.venta.items[1], false);
});

test('7 · la copia de la venta no cambia si después se edita el producto', () => {
  const prod = guardarProducto(null, { ...BASE, ...VACIOS, esJoya: true, tipoJoya: 'anillo', talla: '7', peso: '3,2' }, ctx).producto;
  const copia = fichaDeProducto(prod);
  const editado = guardarProducto(prod, { ...BASE, ...VACIOS, esJoya: true, tipoJoya: 'anillo', talla: '8', peso: '3,5' }, ctx).producto;
  assert.deepEqual([editado.talla, editado.peso], ['8', 3.5]);
  assert.deepEqual([copia.talla, copia.peso], ['7', 3.2]);
});

test('ficha: piezas de una venta, número único y estable, garantía solo con lo escrito', () => {
  const v = { id: 'mabc12345xyz', folio: null, items: [{ nombre: 'Llavero' }, { nombre: 'Anillo', joya: { tipoJoya: 'anillo' } }, { nombre: 'Cadena', joya: { tipoJoya: 'cadena' } }] };
  assert.deepEqual(piezasConFicha(v).map((x) => x.indice), [1, 2]);
  assert.equal(numeroFicha(v, 1), 'FT-345XYZ-2');
  assert.equal(numeroFicha({ ...v, folio: 24 }, 2), 'FT-0024-3');
  assert.equal(numeroFicha(v, 1), numeroFicha(v, 1));
  assert.deepEqual(piezasConFicha({ items: [{ nombre: 'Venta antigua' }] }), [], 'las ventas antiguas no tienen ficha (no se inventan datos)');
  assert.deepEqual(CAMPOS_GARANTIA.map(([c]) => c), ['garantiaPlazo', 'garantiaCobertura', 'garantiaExclusiones', 'garantiaCuidados', 'garantiaProcedimiento']);
  assert.deepEqual(lineasGarantia({ garantiaPlazo: ' 6 meses ', garantiaCobertura: '' }), [['Plazo de garantía', '6 meses']]);
  assert.deepEqual(lineasGarantia({}), []);
});

test('textos de la ficha: tipo, unidades y "Otro"', () => {
  assert.equal(valorJoya('peso', 3.25), '3,25 g');
  assert.equal(valorJoya('anchoMm', 2.5), '2,5 mm');
  assert.equal(valorJoya('longitud', 45), '45 cm');
  assert.equal(nombreTipoJoya({ tipoJoya: 'esclava' }), 'Esclava');
  assert.equal(nombreTipoJoya({ tipoJoya: 'otro', tipoJoyaOtro: 'Piercing' }), 'Piercing');
  assert.equal(nombreTipoJoya({ tipoJoya: 'otro' }), 'Otro');
});

test('respaldos e imágenes: la foto copiada en la venta se protege y viaja en el respaldo; tipos validados', () => {
  assert.deepEqual(CAMPOS_IMAGEN.ventas, [['items', '*', 'foto'], ['items', '*', 'joya', 'foto']]);
  const v = { id: 'v1', clienteNombre: 'L', fecha: '2026-12-02', items: [{ nombre: 'A', foto: '', joya: { tipoJoya: 'anillo', foto: 'archivo:img-0123456789abcdef' } }] };
  assert.deepEqual(referenciasDeImagen('ventas', v), ['img-0123456789abcdef']);
  assert.ok(revisarRegistro('ventas', { ...v, items: [{ nombre: 'A', joya: { peso: 'mucho' } }] }).length > 0);
  assert.ok(revisarRegistro('inventario', { id: 'p1', nombre: 'A', esJoya: 'sí' }).length > 0);
  // Los respaldos actuales (sin nada de joyería) siguen siendo válidos en modo estricto.
  const datos = { colecciones: { clientes: [], inventario: [{ id: 'p1', nombre: 'Manilla', costo: 1, precio: 2, stock: 3 }], ventas: [{ id: 'v1', clienteNombre: 'L', fecha: '2026-12-01', items: [{ nombre: 'Manilla', precio: 2, cantidad: 1 }] }], gastos: [], movimientos: [], pedidos: [] }, ajustes: { garantiaPlazo: '6 meses' } };
  assert.deepEqual(revisarDatos(datos, 'estricto').errores, []);
});

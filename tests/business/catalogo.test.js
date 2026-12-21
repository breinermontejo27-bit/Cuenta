// Catálogo de exhibición (2.2.0): reglas puras (C2), esquema, imágenes, respaldos y migración (C1), y la corrección
// de los materiales eliminados en la prenda a medida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  guardarModelo, cambiarEstadoModelo, guardarCategoria, cambiarEstadoCategoria, moverCategoria, categoriasOrdenadas,
  crearSugeridas, sugeridasQueFaltan, limpiarEtiquetas, modeloDesdeProducto, categoriaParaProducto, productosParaCatalogo,
  vistaModelo, vistasCatalogo, buscarModelos, filtrarModelos, opcionesDeFiltro, CATEGORIAS_SUGERIDAS, MAX_FOTOS,
  LADO_FOTO_CATALOGO,
} from '../../src/business/catalog-rules.js';
import { validarMateriales } from '../../src/business/inventory-rules.js';
import { revisarRegistro, revisarDatos, CAMPOS_IMAGEN, VERSION_ESQUEMA } from '../../src/data/schema.js';
import { extraerImagenes, inflarImagenes } from '../../src/data/files.js';
import { analizar } from '../../src/data/backup.js';
import { PASOS, VERSION_BD } from '../../src/data/migrations.js';
import { COLECCIONES, COLECCIONES_CATALOGO } from '../../src/core/config.js';

const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ctx = () => ({ hoy: '2026-12-21', ahora: 5, nuevoId: (() => { let n = 0; return () => 'id' + (++n); })() });

const INV = () => [
  { id: 'p1', nombre: 'Cadena cartier 50 cm', codigo: 'CA-50', categoria: 'Cadenas', precio: 450000, costo: 300000, stock: 0, esJoya: true, tipoJoya: 'cadena', material: 'Oro', colorMetal: 'Amarillo', quilatajeDeclarado: '18k', longitud: 50, foto: JPG },
  { id: 'b1', nombre: 'Balín #4', precio: 5000, costo: 2000, stock: 100 },
  { id: 'h1', nombre: 'Hilo encerado', precio: 1000, costo: 300, stock: '' },
  { id: 'br', nombre: 'Broche langosta', precio: 8000, costo: 3000, stock: 10 },
  { id: 'x1', nombre: 'Llavero', precio: 9000, costo: 1000, stock: 3, categoria: 'Accesorios' },
];
const CATS = () => [
  { id: 'c1', nombre: 'Pulseras', orden: 0, activo: true },
  { id: 'c2', nombre: 'Cadenas', orden: 1, activo: true },
  { id: 'c3', nombre: 'Viejas', orden: 2, activo: false },
];
const FABRICADO = () => ({
  tipo: 'fabricado', nombre: 'Pulsera tejida', categoriaId: 'c1', etiquetas: 'tejida, Unisex, tejida', descripcion: ' Hecha a mano ',
  fotos: [JPG, PNG], precio: '95000',
  composicion: [{ productoId: 'b1', cantidad: '12', nota: 'balines dorados' }, { productoId: 'h1', cantidad: '4' }, { productoId: 'br', cantidad: '1' }],
  ficha: { tipoJoya: 'pulsera', material: 'Hilo y oro', peso: '3,5', longitud: '' },
});
const datos = (extra = {}) => ({ inventario: INV(), categorias: CATS(), modelos: [], ...extra });

// ---------------- Modelos ----------------

test('modelo fabricado: composición, precio propio, etiquetas sin repetir, fotos en orden y ficha informativa', () => {
  const r = guardarModelo(null, FABRICADO(), ctx(), datos());
  assert.ok(r.ok, r.mensaje);
  const m = r.modelo;
  assert.equal(m.tipo, 'fabricado');
  assert.equal(m.precio, 95000);
  assert.deepEqual(m.composicion, [{ productoId: 'b1', cantidad: 12, nota: 'balines dorados' }, { productoId: 'h1', cantidad: 4, nota: '' }, { productoId: 'br', cantidad: 1, nota: '' }]);
  assert.deepEqual(m.etiquetas, ['tejida', 'Unisex']);
  assert.equal(m.descripcion, 'Hecha a mano');
  assert.deepEqual(m.fotos, [{ foto: JPG }, { foto: PNG }], 'la primera es la portada');
  assert.deepEqual(m.ficha, { tipoJoya: 'pulsera', material: 'Hilo y oro', peso: 3.5 });
  assert.equal(m.activo, true);
  assert.equal(m.productoId, undefined);
  assert.deepEqual(revisarRegistro('modelos', m), []);
});

test('modelo fabricado: el precio NO se calcula ni cambia con el costo o el precio de los componentes', () => {
  const m = guardarModelo(null, FABRICADO(), ctx(), datos()).modelo;
  const inv = INV();
  const antes = vistaModelo(m, { inventario: inv, categorias: CATS() });
  assert.equal(antes.precio, 95000);
  assert.equal(antes.costoReferencia, 12 * 2000 + 4 * 300 + 3000);
  assert.equal(antes.precioReferencia, 12 * 5000 + 4 * 1000 + 8000);
  const caro = inv.map((p) => (p.id === 'b1' ? { ...p, costo: 9000, precio: 20000 } : p));
  const despues = vistaModelo(m, { inventario: caro, categorias: CATS() });
  assert.equal(despues.precio, 95000, 'el precio del modelo sigue igual');
  assert.equal(despues.costoReferencia, 12 * 9000 + 4 * 300 + 3000, 'la referencia sí se actualiza');
});

test('modelo fabricado: validaciones (componentes existentes, sin repetir, cantidades, precio, ficha)', () => {
  const d = datos();
  const prueba = (cambio) => guardarModelo(null, { ...FABRICADO(), ...cambio }, ctx(), d);
  assert.equal(prueba({ nombre: '  ' }).campo, 'm_nombre');
  assert.equal(prueba({ composicion: [] }).campo, 'm_composicion');
  assert.equal(prueba({ composicion: [{ productoId: 'no', cantidad: 1 }] }).campo, 'mc0_producto');
  assert.match(prueba({ composicion: [{ productoId: 'no', cantidad: 1 }] }).mensaje, /ya no está en el inventario/);
  assert.equal(prueba({ composicion: [{ productoId: 'b1', cantidad: 1 }, { productoId: 'b1', cantidad: 2 }] }).campo, 'mc1_producto');
  assert.equal(prueba({ composicion: [{ productoId: 'b1', cantidad: '0' }] }).campo, 'mc0_cantidad');
  assert.equal(prueba({ composicion: [{ productoId: 'b1', cantidad: 'x' }] }).campo, 'mc0_cantidad');
  assert.equal(prueba({ precio: '' }).campo, 'm_precio');
  assert.equal(prueba({ precio: '-1' }).campo, 'm_precio');
  assert.equal(prueba({ ficha: { peso: '-2' } }).campo, 'fm_peso');
  assert.equal(prueba({ ficha: { tipoJoya: 'nave' } }).campo, 'fm_tipoJoya');
  assert.equal(prueba({ categoriaId: 'c3' }).campo, 'm_categoria', 'no se elige una categoría archivada');
  assert.equal(prueba({ categoriaId: 'zz' }).campo, 'm_categoria');
  assert.equal(prueba({ fotos: Array(MAX_FOTOS + 1).fill(0).map((_, i) => JPG + i) }).campo, 'm_fotos');
  assert.equal(prueba({ tipo: 'otro' }).campo, 'tipoModelo');
  // Una línea totalmente vacía del formulario se ignora; precio 0 se acepta (decisión del administrador).
  assert.ok(prueba({ composicion: [{ productoId: 'b1', cantidad: '2' }, { productoId: '', cantidad: '', nota: '' }], precio: '0' }).ok);
});

test('modelo pieza: vinculado a un producto, sin precio propio; el precio se lee del producto de hoy', () => {
  const r = guardarModelo(null, { tipo: 'pieza', productoId: 'p1', nombre: 'Cadena Cartier dorada', precio: '1', composicion: [{ productoId: 'b1', cantidad: 2 }] }, ctx(), datos());
  assert.ok(r.ok, r.mensaje);
  const m = r.modelo;
  assert.equal(m.productoId, 'p1');
  assert.equal(m.precio, undefined, 'la pieza no guarda precio');
  assert.equal(m.composicion, undefined);
  assert.deepEqual(revisarRegistro('modelos', m), []);
  const inv = INV();
  assert.equal(vistaModelo(m, { inventario: inv, categorias: CATS() }).precio, 450000);
  const subio = inv.map((p) => (p.id === 'p1' ? { ...p, precio: 480000 } : p));
  assert.equal(vistaModelo(m, { inventario: subio, categorias: CATS() }).precio, 480000, 'se actualiza con el producto');
});

test('modelo pieza: el producto debe existir y no puede tener dos modelos (incluso archivado)', () => {
  const d = datos();
  assert.equal(guardarModelo(null, { tipo: 'pieza', nombre: 'X' }, ctx(), d).campo, 'm_producto');
  assert.match(guardarModelo(null, { tipo: 'pieza', nombre: 'X', productoId: 'borrado' }, ctx(), d).mensaje, /ya no está en el inventario/);
  const primero = guardarModelo(null, { tipo: 'pieza', nombre: 'A', productoId: 'p1' }, ctx(), d).modelo;
  const archivado = cambiarEstadoModelo(primero, false);
  const otro = guardarModelo(null, { tipo: 'pieza', nombre: 'B', productoId: 'p1' }, ctx(), { ...d, modelos: [archivado] });
  assert.equal(otro.campo, 'm_producto');
  assert.match(otro.mensaje, /«A» \(archivado\)/);
  // El mismo modelo sí se puede volver a guardar con su producto.
  assert.ok(guardarModelo(primero, { nombre: 'A2', productoId: 'p1' }, ctx(), { ...d, modelos: [primero] }).ok);
});

test('editar: conserva id, tipo, envoltorio y estado; no cambia de tipo; código único', () => {
  const d = datos();
  const m = { ...guardarModelo(null, FABRICADO(), ctx(), d).modelo, negocioId: 'n1', version: 3, creadoEn: 'ayer', activo: false };
  const r = guardarModelo(m, { ...FABRICADO(), tipo: 'pieza', nombre: 'Pulsera tejida II', precio: 99000 }, ctx(), { ...d, modelos: [m] });
  assert.ok(r.ok);
  assert.equal(r.modelo.id, m.id);
  assert.equal(r.modelo.tipo, 'fabricado', 'el tipo no cambia al editar');
  assert.equal(r.modelo.negocioId, 'n1');
  assert.equal(r.modelo.version, 3);
  assert.equal(r.modelo.activo, false, 'editar no recupera ni archiva');
  assert.equal(r.modelo.precio, 99000);
  const conCodigo = { ...m, codigo: 'PT-1' };
  assert.equal(guardarModelo(null, { ...FABRICADO(), codigo: 'pt-1' }, ctx(), { ...d, modelos: [conCodigo] }).campo, 'm_codigo');
  // Una categoría que se archivó después se conserva al editar otra cosa.
  const enArchivada = { ...m, categoriaId: 'c3' };
  assert.ok(guardarModelo(enArchivada, { ...FABRICADO(), categoriaId: 'c3' }, ctx(), { ...d, modelos: [enArchivada] }).ok);
});

test('archivar y recuperar: solo cambia el estado', () => {
  const m = guardarModelo(null, FABRICADO(), ctx(), datos()).modelo;
  const a = cambiarEstadoModelo(m, false);
  assert.deepEqual({ ...a, activo: true }, m);
  assert.equal(a.activo, false);
  assert.equal(cambiarEstadoModelo(a, true).activo, true);
});

test('las reglas del catálogo no modifican los datos recibidos (inventario incluido)', () => {
  const d = datos();
  const copia = JSON.stringify(d);
  const m = guardarModelo(null, FABRICADO(), ctx(), d).modelo;
  guardarModelo(null, { tipo: 'pieza', nombre: 'P', productoId: 'p1' }, ctx(), d);
  vistasCatalogo([m], d);
  modeloDesdeProducto(d.inventario[0], d.categorias);
  assert.equal(JSON.stringify(d), copia);
});

// ---------------- Desde un producto ----------------

test('desde un producto: precarga nombre, foto, descripción y categoría (por categoría o tipo de joya); sin ficha copiada', () => {
  const inv = INV();
  const f = modeloDesdeProducto(inv[0], CATS());
  assert.deepEqual(f, { tipo: 'pieza', productoId: 'p1', nombre: 'Cadena cartier 50 cm', codigo: '', descripcion: '', categoriaId: 'c2', etiquetas: [], fotos: [JPG] });
  // Por tipo de joya (pulsera → Pulseras) aunque la categoría de inventario no coincida.
  assert.equal(categoriaParaProducto({ categoria: 'Oro', esJoya: true, tipoJoya: 'pulsera' }, CATS()), 'c1');
  assert.equal(categoriaParaProducto({ categoria: 'Accesorios' }, CATS()), '');
  assert.equal(categoriaParaProducto({ categoria: 'Viejas' }, CATS()), '', 'no propone una categoría archivada');
  // Cualquier producto sirve (no solo joyas); las joyas aparecen primero.
  assert.deepEqual(productosParaCatalogo(inv).map((p) => p.id), ['p1', 'b1', 'br', 'h1', 'x1']);
  const sinJoya = guardarModelo(null, modeloDesdeProducto(inv[4], CATS()), ctx(), datos());
  assert.ok(sinJoya.ok);
});

test('vista de una pieza: ficha y existencias del producto (solo informativas); sin existencias se sigue mostrando', () => {
  const m = guardarModelo(null, { tipo: 'pieza', nombre: 'Cadena', productoId: 'p1', categoriaId: 'c2' }, ctx(), datos()).modelo;
  const v = vistaModelo(m, { inventario: INV(), categorias: CATS() });
  assert.equal(v.existencias, 0);
  assert.equal(v.material, 'Oro');
  assert.equal(v.tipoJoya, 'cadena');
  assert.ok(v.lineasFicha.some(([e, x]) => e === 'Longitud' && x === '50 cm'));
  assert.deepEqual(v.avisos, []);
  assert.equal(filtrarModelos([v]).length, 1, 'un modelo sin existencias aparece en el catálogo');
  const servicio = guardarModelo(null, { tipo: 'pieza', nombre: 'Hilo', productoId: 'h1' }, ctx(), datos()).modelo;
  assert.equal(vistaModelo(servicio, { inventario: INV(), categorias: CATS() }).existencias, null, 'sin control de stock');
});

// ---------------- Referencias rotas ----------------

test('referencias rotas: producto o componentes eliminados quedan como aviso claro (no se ignoran)', () => {
  const d = datos();
  const pieza = guardarModelo(null, { tipo: 'pieza', nombre: 'Cadena', productoId: 'p1' }, ctx(), d).modelo;
  const fab = guardarModelo(null, FABRICADO(), ctx(), d).modelo;
  const sinCadenaNiBalin = INV().filter((p) => p.id !== 'p1' && p.id !== 'b1');
  const vp = vistaModelo(pieza, { inventario: sinCadenaNiBalin, categorias: CATS() });
  assert.equal(vp.precio, null);
  assert.equal(vp.avisos.length, 1);
  assert.match(vp.avisos[0], /ya no está en el inventario/);
  const vf = vistaModelo(fab, { inventario: sinCadenaNiBalin, categorias: CATS() });
  assert.equal(vf.precio, 95000, 'el precio propio se sigue mostrando');
  assert.equal(vf.costoReferencia, null, 'sin todos los componentes no hay referencia');
  assert.equal(vf.composicion.find((l) => l.productoId === 'b1').existe, false);
  assert.match(vf.avisos[0], /Un componente ya no está/);
  // Al editar, un producto eliminado no se acepta.
  assert.equal(guardarModelo(pieza, { nombre: 'Cadena', productoId: 'p1' }, ctx(), { ...d, inventario: sinCadenaNiBalin }).campo, 'm_producto');
  assert.equal(guardarModelo(fab, FABRICADO(), ctx(), { ...d, inventario: sinCadenaNiBalin }).campo, 'mc0_producto');
  // Producto sin precio
  const sinPrecio = INV().map((p) => (p.id === 'p1' ? { ...p, precio: '' } : p));
  assert.match(vistaModelo(pieza, { inventario: sinPrecio, categorias: CATS() }).avisos[0], /no tiene precio/);
  // Categoría que ya no existe
  assert.ok(vistaModelo({ ...fab, categoriaId: 'zz' }, { inventario: INV(), categorias: CATS() }).avisos.some((a) => /categoría/.test(a)));
});

// ---------------- Búsqueda y filtros ----------------

test('búsqueda general (sin mayúsculas ni tildes, varias palabras) y filtros por categoría, material, tipo y estado', () => {
  const d = datos();
  const pieza = guardarModelo(null, { tipo: 'pieza', nombre: 'Cadena Cartier', productoId: 'p1', categoriaId: 'c2', etiquetas: 'clásica' }, ctx(), d).modelo;
  const fab = { ...guardarModelo(null, FABRICADO(), ctx(), d).modelo, id: 'f1', codigo: 'PT-01' };
  const arch = cambiarEstadoModelo({ ...guardarModelo(null, { ...FABRICADO(), nombre: 'Esclava vieja', ficha: { tipoJoya: 'esclava', material: 'Plata' } }, ctx(), d).modelo, id: 'f2' }, false);
  const vistas = vistasCatalogo([fab, arch, pieza], d);
  assert.deepEqual(vistas.map((v) => v.id), ['f2', 'f1', pieza.id], 'orden de las categorías (Pulseras, Cadenas) y, dentro, por nombre');
  const ids = (l) => l.map((v) => v.id);
  assert.deepEqual(ids(buscarModelos(vistas, 'CLASICA')), [pieza.id], 'etiqueta sin tilde');
  assert.deepEqual(ids(buscarModelos(vistas, '18k')), [pieza.id], 'quilataje del producto');
  assert.deepEqual(ids(buscarModelos(vistas, 'ca-50')), [pieza.id], 'código del producto');
  assert.deepEqual(ids(buscarModelos(vistas, 'pt-01')), ['f1'], 'código del modelo');
  assert.deepEqual(ids(buscarModelos(vistas, 'balin')), ['f2', 'f1'], 'componente');
  assert.deepEqual(ids(buscarModelos(vistas, 'pulsera tejida')), ['f2', 'f1'], 'todas las palabras (categoría y etiqueta cuentan)');
  assert.deepEqual(ids(buscarModelos(vistas, 'esclava plata')), ['f2']);
  assert.deepEqual(ids(buscarModelos(vistas, 'hecha mano')), ['f2', 'f1'], 'descripción');
  assert.equal(buscarModelos(vistas, '').length, 3);
  assert.deepEqual(ids(filtrarModelos(vistas)), ['f1', pieza.id], 'por defecto, solo los activos');
  assert.deepEqual(ids(filtrarModelos(vistas, { estado: 'archivados' })), ['f2']);
  assert.deepEqual(ids(filtrarModelos(vistas, { categoriaId: 'c2' })), [pieza.id]);
  assert.deepEqual(ids(filtrarModelos(vistas, { material: 'oro' })), [pieza.id]);
  assert.deepEqual(ids(filtrarModelos(vistas, { tipoJoya: 'pulsera' })), ['f1']);
  const op = opcionesDeFiltro(vistas);
  assert.deepEqual(op.materiales, ['Hilo y oro', 'Oro', 'Plata']);
  assert.deepEqual(op.tipos.map(([v]) => v), ['cadena', 'pulsera', 'esclava']);
});

test('etiquetas: texto con comas o lista, sin vacías ni repetidas, sin #', () => {
  assert.deepEqual(limpiarEtiquetas(' #Oro, oro ,  , Regalo   ideal, ÓRO'), ['Oro', 'Regalo ideal']);
  assert.deepEqual(limpiarEtiquetas(['a', 'A', 'b']), ['a', 'b']);
  assert.deepEqual(limpiarEtiquetas(undefined), []);
});

// ---------------- Categorías ----------------

test('categorías: crear, nombre único (también contra archivadas), editar, archivar, recuperar', () => {
  const cats = CATS();
  const r = guardarCategoria(null, { nombre: ' Tobilleras ' }, ctx(), cats);
  assert.ok(r.ok);
  assert.deepEqual(r.categoria, { id: 'id1', nombre: 'Tobilleras', orden: 3, activo: true });
  assert.deepEqual(revisarRegistro('categoriasCatalogo', r.categoria), []);
  assert.equal(guardarCategoria(null, { nombre: 'pulseras' }, ctx(), cats).mensaje, 'Ya hay una categoría con ese nombre.');
  assert.match(guardarCategoria(null, { nombre: 'VIEJAS' }, ctx(), cats).mensaje, /archivada/);
  assert.equal(guardarCategoria(null, { nombre: '' }, ctx(), cats).campo, 'nombreCategoria');
  const ed = guardarCategoria(cats[0], { nombre: 'Pulseras finas' }, ctx(), cats);
  assert.deepEqual(ed.categoria, { ...cats[0], nombre: 'Pulseras finas' });
  assert.ok(guardarCategoria(cats[0], { nombre: 'PULSERAS' }, ctx(), cats).ok, 'la misma categoría puede cambiar mayúsculas');
  assert.equal(cambiarEstadoCategoria(cats[0], false).activo, false);
  assert.equal(cambiarEstadoCategoria(cats[2], true).activo, true);
  assert.deepEqual(categoriasOrdenadas(cats).map((c) => c.id), ['c1', 'c2']);
  assert.deepEqual(categoriasOrdenadas(cats, { incluirArchivadas: true }).map((c) => c.id), ['c1', 'c2', 'c3']);
});

test('categorías: ordenar (subir / bajar) renumera solo lo necesario; en los extremos no hace nada', () => {
  const cats = [...CATS(), { id: 'c4', nombre: 'Aretes', orden: 3, activo: true }];
  assert.deepEqual(moverCategoria(cats, 'c1', -1), []);
  assert.deepEqual(moverCategoria(cats, 'c4', +1), []);
  const cambio = moverCategoria(cats, 'c4', -1);
  const nuevo = cats.map((c) => cambio.find((x) => x.id === c.id) || c);
  assert.deepEqual(categoriasOrdenadas(nuevo, { incluirArchivadas: true }).map((c) => c.id), ['c1', 'c4', 'c2', 'c3']);
  assert.ok(!cambio.some((c) => c.id === 'c1'), 'las que no cambian de lugar no se reescriben');
});

test('categorías sugeridas: solo las que faltan, al final', () => {
  assert.deepEqual([...CATEGORIAS_SUGERIDAS], ['Pulseras', 'Cadenas', 'Anillos', 'Aretes', 'Dijes', 'Conjuntos']);
  assert.deepEqual(sugeridasQueFaltan(CATS()), ['Anillos', 'Aretes', 'Dijes', 'Conjuntos']);
  const nuevas = crearSugeridas(CATS(), ctx());
  assert.deepEqual(nuevas.map((c) => [c.nombre, c.orden]), [['Anillos', 3], ['Aretes', 4], ['Dijes', 5], ['Conjuntos', 6]]);
  assert.deepEqual(crearSugeridas([...CATS(), ...nuevas], ctx()), []);
});

// ---------------- Datos (C1) ----------------

test('esquema: colecciones nuevas, versión de esquema 4 y paso 5 de la base que solo crea almacenes', () => {
  assert.deepEqual([...COLECCIONES_CATALOGO], ['modelos', 'categoriasCatalogo']);
  assert.deepEqual(COLECCIONES.slice(-2), ['modelos', 'categoriasCatalogo']);
  assert.equal(VERSION_ESQUEMA, 4);
  assert.equal(VERSION_BD, 5);
  const paso = PASOS.find((p) => p.version === 5);
  const creados = [];
  const indices = [];
  const db = { objectStoreNames: { contains: (n) => n === 'categoriasCatalogo' }, createObjectStore: (n, o) => { creados.push([n, o]); return { createIndex: (i) => indices.push(`${n}.${i}`) }; } };
  paso.aplicar(db);
  assert.deepEqual(creados, [['modelos', { keyPath: 'k' }]], 'si ya existe, no lo vuelve a crear');
  assert.deepEqual(indices, ['modelos.n', 'modelos.negocio']);
  // El paso 5 no usa la transacción: no puede leer ni cambiar registros existentes.
  assert.equal(paso.aplicar.length, 1);
});

test('esquema: rechaza formas inválidas de modelo y categoría', () => {
  assert.ok(revisarRegistro('modelos', { id: 'm1', nombre: 'X' }).some((e) => e.includes('"tipo"')));
  assert.ok(revisarRegistro('modelos', { id: 'm1', tipo: 'pieza', nombre: 'X', fotos: ['x'] }).length > 0);
  assert.ok(revisarRegistro('modelos', { id: 'm1', tipo: 'pieza', nombre: 'X', fotos: [{ foto: 'javascript:1' }] }).some((e) => e.includes('foto')));
  assert.ok(revisarRegistro('categoriasCatalogo', { id: 'c1', nombre: 'A', orden: 'x' }).length > 0);
});

test('imágenes del modelo: van al almacén de archivos (sin duplicar) y vuelven idénticas', async () => {
  assert.deepEqual(CAMPOS_IMAGEN.modelos, [['fotos', '*', 'foto']]);
  const m = { id: 'm1', tipo: 'fabricado', nombre: 'X', fotos: [{ foto: JPG }, { foto: PNG }, { foto: JPG }] };
  const { registro, archivos } = await extraerImagenes('modelos', m);
  assert.equal(archivos.size, 2);
  assert.match(registro.fotos[0].foto, /^archivo:img-/);
  assert.equal(registro.fotos[0].foto, registro.fotos[2].foto);
  assert.deepEqual(inflarImagenes('modelos', registro, (id) => archivos.get(id)), m);
  assert.equal(LADO_FOTO_CATALOGO, 1000);
});

test('respaldos: uno antiguo (sin catálogo) sigue valiendo; uno nuevo trae modelos y categorías; uno de una versión futura no', () => {
  const base = { clientes: [], inventario: [{ id: 'p1', nombre: 'Cadena', precio: 1, costo: 1, stock: 1 }], ventas: [], gastos: [] };
  const viejo = analizar(JSON.stringify({ app: 'orisma', version: 4, esquema: 3, datos: base }));
  assert.ok(viejo.ok, viejo.errores.join(';'));
  assert.deepEqual(viejo.datos.colecciones.modelos, []);
  assert.deepEqual(viejo.datos.colecciones.categoriasCatalogo, []);
  assert.equal(viejo.conteos.modelos, 0);
  const modelo = { id: 'm1', tipo: 'pieza', nombre: 'Cadena', productoId: 'p1', fotos: [{ foto: JPG }], etiquetas: ['oro'], activo: true };
  const nuevo = analizar(JSON.stringify({ app: 'orisma', version: 4, esquema: 4, datos: { ...base, modelos: [modelo], categoriasCatalogo: [{ id: 'c1', nombre: 'Cadenas', orden: 0, activo: true }] } }));
  assert.ok(nuevo.ok, nuevo.errores.join(';'));
  assert.deepEqual(nuevo.datos.colecciones.modelos, [modelo]);
  assert.equal(nuevo.conteos.categoriasCatalogo, 1);
  assert.equal(analizar(JSON.stringify({ app: 'orisma', version: 4, esquema: 5, datos: base })).ok, false);
  const malo = analizar(JSON.stringify({ app: 'orisma', version: 4, esquema: 4, datos: { ...base, modelos: [{ ...modelo, fotos: [{ foto: 'x" onerror="1' }] }] } }));
  assert.equal(malo.ok, false, 'una foto manipulada en un respaldo se rechaza');
  // Datos propios sin las colecciones del catálogo: listas vacías, sin errores.
  assert.deepEqual(revisarDatos({ colecciones: { ...base, movimientos: [], pedidos: [] }, ajustes: null }).errores, []);
});

// ---------------- Corrección de la prenda a medida ----------------

test('prenda a medida: un material eliminado ya no se trata como disponible sin límite', () => {
  const inv = INV().filter((p) => p.id !== 'b1');
  const items = [{ productoId: null, nombre: 'Pulsera', cantidad: 3, materiales: [{ productoId: 'b1', nombre: 'Balín #4', cantidad: 12 }, { productoId: 'br', nombre: 'Broche', cantidad: 1 }] }];
  assert.equal(validarMateriales(items, [], inv), 'El material Balín #4 ya no está en el inventario (se eliminó). Quítalo de la prenda o recupéralo en Ajustes › Elementos eliminados.');
  // Sin cambios en el comportamiento normal.
  assert.equal(validarMateriales(items, [], INV()), '');
  assert.equal(validarMateriales([{ ...items[0], cantidad: 9 }], [], INV()), 'No hay suficiente Balín #4. Disponibles: 100, necesitas: 108.');
  assert.equal(validarMateriales([{ productoId: 'h1', cantidad: 50 }], [], INV()), '', 'sin control de stock sigue sin límite');
  assert.equal(validarMateriales([{ productoId: 'borrado', cantidad: 1 }], [], INV()), '', 'un producto suelto (no material) no cambia de comportamiento');
});

// ---------------- Alcance ----------------

test('el catálogo no escribe en otras colecciones ni toca el flujo comercial', () => {
  const ops = readFileSync(new URL('../../src/operations/catalog.js', import.meta.url), 'utf8');
  const escritas = [...ops.matchAll(/colecciones:\s*\{([^}]*)\}/g)].map((m) => m[1]).join(' ') + ' ' + [...ops.matchAll(/cambios\.(\w+)\s*=/g)].map((m) => m[1]).join(' ');
  const nombres = new Set([...escritas.matchAll(/\b(modelos|categoriasCatalogo|inventario|ventas|pedidos|movimientos|gastos|lotes|materiales)\b/g)].map((m) => m[1]));
  assert.deepEqual([...nombres].sort(), ['categoriasCatalogo', 'modelos']);
  for (const archivo of ['operations/sales.js', 'operations/orders.js', 'business/sales-rules.js', 'business/orders-rules.js']) {
    assert.ok(!/modeloId|catalog/.test(readFileSync(new URL(`../../src/${archivo}`, import.meta.url), 'utf8')), `${archivo} no cambia por el catálogo`);
  }
});

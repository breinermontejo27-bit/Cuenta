// Modelo de datos v2 (modernización, Etapa 2): envoltorio, sesión, repositorios, sumas de control y redondeo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPOS_ENVOLTORIO, sellar, sellarAntiguo, sinEnvoltorio, fechaCreacionAntigua, nuevoUuid } from '../../src/data/envoltorio.js';
import { establecerSesion, sesionActual, cerrarSesion } from '../../src/core/sesion.js';
import { reemplazarColecciones } from '../../src/core/state.js';
import { repositorio } from '../../src/data/repositorios.js';
import { revisarRegistro, VERSION_ESQUEMA } from '../../src/data/schema.js';
import { redondearDinero } from '../../src/business/numbers.js';
import { generarDatos } from '../business/generador.js';

const S = { negocioId: 'neg-1', usuarioId: 'usr-1', ahora: '2026-12-14T15:00:00.000Z' };

test('el envoltorio tiene los 7 campos acordados (estadoRegistro, no "estado", que ya usan los pedidos)', () => {
  assert.deepEqual([...CAMPOS_ENVOLTORIO], ['negocioId', 'creadoEn', 'creadoPor', 'modificadoEn', 'modificadoPor', 'version', 'estadoRegistro']);
  // 3 desde la Etapa 6 (materiales, proveedores y fabricación); 4 desde el catálogo de exhibición (2.2.0).
  assert.equal(VERSION_ESQUEMA, 4);
});

test('sellar un registro nuevo: negocio y usuario de la sesión, versión 1, activo; los campos de siempre no cambian ni de orden', () => {
  const r = { id: 'c1', nombre: 'Ana', telefono: '', email: '', direccion: '' };
  const s = sellar(r, null, S);
  assert.deepEqual(Object.keys(s).slice(0, 5), Object.keys(r));
  assert.deepEqual(sinEnvoltorio(s), r);
  assert.deepEqual([s.negocioId, s.creadoEn, s.creadoPor, s.modificadoEn, s.modificadoPor, s.version, s.estadoRegistro], ['neg-1', S.ahora, 'usr-1', S.ahora, 'usr-1', 1, 'activo']);
});

test('sellar un cambio: conserva creación, negocio y estado; sube la versión y actualiza la modificación', () => {
  const v1 = sellar({ id: 'c1', nombre: 'Ana' }, null, S);
  const v2 = sellar({ ...sinEnvoltorio(v1), nombre: 'Ana María' }, v1, { negocioId: 'otro', usuarioId: 'usr-2', ahora: '2026-12-15T10:00:00.000Z' });
  assert.deepEqual([v2.negocioId, v2.creadoEn, v2.creadoPor, v2.modificadoEn, v2.modificadoPor, v2.version, v2.estadoRegistro], ['neg-1', S.ahora, 'usr-1', '2026-12-15T10:00:00.000Z', 'usr-2', 2, 'activo']);
  const v3 = sellar({ ...v2, nombre: 'Ana M.' }, v2, S);
  assert.equal(v3.version, 3);
});

test('sellarAntiguo: registros de la v1 con su fecha de creación aproximada; los que ya tienen negocio no se tocan', () => {
  const ahora = '2026-12-14T15:00:00.000Z';
  const venta = sellarAntiguo({ id: 'v1', fecha: '2026-11-02', creadoTs: Date.UTC(2026, 10, 2, 9, 30) }, 'neg-1', ahora);
  assert.deepEqual([venta.negocioId, venta.creadoEn, venta.creadoPor, venta.version, venta.estadoRegistro], ['neg-1', '2026-11-02T09:30:00.000Z', 'sistema', 1, 'activo']);
  assert.equal(fechaCreacionAntigua({ ts: Date.UTC(2026, 0, 1) }, ahora), '2026-01-01T00:00:00.000Z');
  assert.equal(fechaCreacionAntigua({ fecha: '2026-05-04' }, ahora), '2026-05-04T12:00:00.000Z');
  assert.equal(fechaCreacionAntigua({ nombre: 'sin fecha' }, ahora), ahora);
  const ya = { id: 'x', negocioId: 'neg-9', version: 4 };
  assert.equal(sellarAntiguo(ya, 'neg-1', ahora), ya);
});

test('identificadores UUID únicos', () => {
  const ids = new Set(Array.from({ length: 2000 }, () => nuevoUuid()));
  assert.equal(ids.size, 2000);
  for (const id of [...ids].slice(0, 20)) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('la validación acepta el envoltorio y rechaza tipos incorrectos; negocios y usuarios tienen su forma', () => {
  const ok = sellar({ id: 'c1', nombre: 'Ana' }, null, S);
  assert.deepEqual(revisarRegistro('clientes', ok), []);
  assert.ok(revisarRegistro('clientes', { ...ok, version: 'dos' }).length > 0);
  assert.ok(revisarRegistro('ventas', { id: 'v', clienteNombre: 'A', fecha: '2026-12-01', items: [], negocioId: 7 }).length > 0);
  assert.deepEqual(revisarRegistro('negocios', { id: 'n', nombre: 'Joyería', creadoEn: S.ahora, estado: 'activo', plan: 'privado' }), []);
  assert.deepEqual(revisarRegistro('usuarios', { id: 'u', negocioId: 'n', nombre: 'Dueño', rol: 'dueño', estado: 'activo', creadoEn: S.ahora, credencial: null }), []);
  assert.ok(revisarRegistro('usuarios', { id: 'u', nombre: 'Sin negocio', rol: 'dueño' }).length > 0);
});

test('sesión: sin sesión el usuario es "sistema"; se fija y se cierra', () => {
  cerrarSesion();
  assert.deepEqual(sesionActual(), { negocioId: null, usuarioId: 'sistema' });
  establecerSesion({ negocioId: 'neg-1', usuarioId: 'usr-1' });
  assert.deepEqual(sesionActual(), { negocioId: 'neg-1', usuarioId: 'usr-1' });
  cerrarSesion();
});

test('repositorios: solo el negocio de la sesión, sin eliminados (salvo que se pidan); sin sesión, nada', () => {
  reemplazarColecciones({ clientes: [
    { id: 'a', nombre: 'A', negocioId: 'neg-1', estadoRegistro: 'activo' },
    { id: 'b', nombre: 'B', negocioId: 'neg-2', estadoRegistro: 'activo' },
    { id: 'c', nombre: 'C', negocioId: 'neg-1', estadoRegistro: 'eliminado' },
    { id: 'd', nombre: 'D' },
  ] });
  cerrarSesion();
  assert.deepEqual(repositorio('clientes').todos(), []);
  establecerSesion({ negocioId: 'neg-1', usuarioId: 'u' });
  const repo = repositorio('clientes');
  assert.deepEqual(repo.todos().map((x) => x.id), ['a']);
  assert.deepEqual(repo.todos({ incluirEliminados: true }).map((x) => x.id), ['a', 'c']);
  assert.equal(repo.porId('b'), null, 'otro negocio');
  assert.equal(repo.porId('a').nombre, 'A');
  assert.deepEqual(repo.donde((x) => x.nombre === 'B'), []);
  assert.equal(repo.cantidad(), 1);
  establecerSesion({ negocioId: 'neg-2', usuarioId: 'u' });
  assert.deepEqual(repositorio('clientes').todos().map((x) => x.id), ['b']);
  assert.throws(() => repositorio('inexistente'), /desconocida/); // 'lotes' existe desde la Etapa 6
  cerrarSesion();
});

test('aislamiento con datos al azar: ningún registro de otro negocio aparece por el repositorio', () => {
  for (const semilla of [1, 2, 3]) {
    const d = generarDatos(semilla, { hoy: '2026-12-14' });
    const marcar = (lista, n) => lista.map((r, i) => ({ ...r, negocioId: i % 3 === 0 ? 'neg-B' : n }));
    reemplazarColecciones({ clientes: marcar(d.clientes, 'neg-A'), ventas: marcar(d.ventas, 'neg-A'), inventario: marcar(d.inventario, 'neg-A') });
    establecerSesion({ negocioId: 'neg-A', usuarioId: 'u' });
    for (const c of ['clientes', 'ventas', 'inventario']) assert.ok(repositorio(c).todos().every((r) => r.negocioId === 'neg-A'), c);
  }
  cerrarSesion();
});

test('redondearDinero: centavos, sin residuos de coma flotante, mitad hacia arriba y negativos', () => {
  assert.equal(redondearDinero(0.1 + 0.2), 0.3);
  assert.equal(redondearDinero(423830.39999999997), 423830.4);
  assert.equal(redondearDinero(1.005), 1.01);
  assert.equal(redondearDinero(2.675), 2.68);
  assert.equal(redondearDinero(-1.005), -1.01);
  assert.equal(redondearDinero('15000.555'), 15000.56);
  assert.equal(redondearDinero('abc'), 0);
  assert.equal(redondearDinero(90000), 90000);
});

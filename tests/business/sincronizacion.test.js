// Etapa 7 (D-30): reglas de sincronización, convergencia de dos dispositivos con el servidor simulado y el
// transporte HTTP del contrato v1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cambiosDesde, ultimoMomento, fusionar, aplicarRemotos, compararVersiones } from '../../src/business/sync-rules.js';
import { crearTransporteHttp, CONTRATO } from '../../src/services/sync/http.js';
import { crearServidor } from '../support/servidor-simulado.mjs';

const N = 'neg-1';
const reg = (id, t, v, extra = {}) => ({ id, nombre: id, negocioId: N, creadoEn: '2026-12-01T00:00:00.000Z', modificadoEn: t, version: v, estadoRegistro: 'activo', ...extra });

test('pendientes: solo lo del negocio que cambió después del último envío; el punto avanza al más reciente', () => {
  const cols = { clientes: [reg('a', '2026-12-10T10:00:00.000Z', 1), reg('b', '2026-12-10T12:00:00.000Z', 2), { ...reg('c', '2026-12-11T00:00:00.000Z', 1), negocioId: 'otro' }], ventas: [] };
  const p = cambiosDesde(cols, '2026-12-10T11:00:00.000Z', N);
  assert.deepEqual(Object.keys(p), ['clientes']);
  assert.deepEqual(p.clientes.map((x) => x.id), ['b']);
  assert.equal(ultimoMomento(p, '2026-12-10T11:00:00.000Z'), '2026-12-10T12:00:00.000Z');
  assert.equal(Object.keys(cambiosDesde(cols, '', N)).length, 1);
  assert.equal(cambiosDesde(cols, '', N).clientes.length, 2);
});

test('fusionar: gana lo más reciente; cambios seguidos no son conflicto; cambios a la vez sí', () => {
  const v3 = reg('x', '2026-12-10T10:00:00.000Z', 3, { telefono: '1' });
  const v4 = reg('x', '2026-12-10T11:00:00.000Z', 4, { telefono: '2' });
  assert.equal(fusionar('clientes', null, v4).registro, v4);
  let f = fusionar('clientes', v3, v4);
  assert.equal(f.registro, v4); assert.equal(f.cambio, true); assert.equal(f.conflicto, null);
  f = fusionar('clientes', v4, v3);
  assert.equal(f.registro, v4); assert.equal(f.cambio, false); assert.equal(f.conflicto, null);
  assert.equal(fusionar('clientes', v4, { ...v4 }).cambio, false);
  const otro4 = reg('x', '2026-12-10T12:00:00.000Z', 4, { telefono: '3' }); // el otro dispositivo, desde la v3
  f = fusionar('clientes', v4, otro4);
  assert.equal(f.registro, otro4);
  assert.equal(f.conflicto.perdedor, v4);
  assert.ok(compararVersiones(otro4, v4) > 0);
});

test('ventas: se juntan abonos y devoluciones de los dos lados; anulado o eliminado no revive', () => {
  const base = { items: [], total: 100 };
  const a = reg('v1', '2026-12-10T10:00:00.000Z', 3, { ...base, abonos: [{ id: 'ab1', monto: 10 }, { id: 'ab2', monto: 20 }], devoluciones: [] });
  const b = reg('v1', '2026-12-10T11:00:00.000Z', 3, { ...base, abonos: [{ id: 'ab1', monto: 10 }, { id: 'ab3', monto: 30 }], devoluciones: [{ id: 'd1', valor: 5 }] });
  const f = fusionar('ventas', a, b);
  assert.deepEqual(f.registro.abonos.map((x) => x.id), ['ab1', 'ab3', 'ab2']);
  assert.deepEqual(f.registro.devoluciones.map((x) => x.id), ['d1']);
  assert.ok(f.conflicto);
  const anulada = { ...a, estadoRegistro: 'anulado', anulacion: { fecha: '2026-12-10', motivo: 'x' } };
  const g = fusionar('ventas', anulada, b);
  assert.equal(g.registro.estadoRegistro, 'anulado');
  assert.equal(g.registro.anulacion.motivo, 'x');
  const borrado = { ...reg('c1', '2026-12-10T09:00:00.000Z', 2), estadoRegistro: 'eliminado', eliminacion: { fecha: 'f', por: 'u', motivo: '' } };
  assert.equal(fusionar('clientes', borrado, reg('c1', '2026-12-10T10:00:00.000Z', 2)).registro.estadoRegistro, 'eliminado');
});

test('aplicarRemotos: agrega, reemplaza o deja igual, sin tocar las colecciones sin cambios', () => {
  const locales = { clientes: [reg('a', '2026-12-10T10:00:00.000Z', 1)], ventas: [] };
  const r = aplicarRemotos(locales, { clientes: [reg('a', '2026-12-10T09:00:00.000Z', 1), reg('b', '2026-12-10T10:00:00.000Z', 1)], desconocida: [reg('z', 't', 1)] });
  assert.deepEqual(r.colecciones.clientes.map((x) => x.id), ['a', 'b']);
  assert.equal(r.colecciones.clientes[0], locales.clientes[0]);
  assert.equal('ventas' in r.colecciones, false);
  assert.equal(aplicarRemotos(locales, { clientes: [locales.clientes[0]] }).colecciones.clientes, undefined);
});

test('dos dispositivos con el servidor simulado terminan con los mismos datos, sin importar el orden', () => {
  const srv = crearServidor();
  const disp = (id) => ({ id, datos: { clientes: [], ventas: [] }, enviado: '', cursor: '' });
  const sync = (d) => {
    const p = cambiosDesde(d.datos, d.enviado, N);
    srv.enviar({ negocioId: N, dispositivoId: d.id, cambios: p });
    d.enviado = ultimoMomento(p, d.enviado);
    const r = srv.recibir({ negocioId: N, dispositivoId: d.id, desde: d.cursor });
    const a = aplicarRemotos(d.datos, r.cambios);
    d.datos = { ...d.datos, ...a.colecciones };
    d.cursor = r.cursor;
    return a.conflictos.length;
  };
  const A = disp('A'), B = disp('B');
  A.datos.clientes = [reg('c1', '2026-12-10T10:00:00.000Z', 1, { telefono: 'A' })];
  B.datos.ventas = [reg('v1', '2026-12-10T10:05:00.000Z', 1, { abonos: [] })];
  sync(A); sync(B); sync(A);
  // Los dos editan a la vez: A el cliente, B la misma venta con un abono y A otro abono en la misma venta.
  A.datos.clientes = [reg('c1', '2026-12-10T11:00:00.000Z', 2, { telefono: 'A2' })];
  B.datos.clientes = [reg('c1', '2026-12-10T11:30:00.000Z', 2, { telefono: 'B2' })];
  A.datos.ventas = [reg('v1', '2026-12-10T11:10:00.000Z', 2, { abonos: [{ id: 'abA', monto: 1 }] })];
  B.datos.ventas = [reg('v1', '2026-12-10T11:20:00.000Z', 2, { abonos: [{ id: 'abB', monto: 2 }] })];
  sync(B); const conflictosA = sync(A); sync(B); sync(A);
  assert.ok(conflictosA >= 1);
  assert.deepEqual(A.datos, B.datos);
  assert.equal(A.datos.clientes[0].telefono, 'B2');
  assert.deepEqual(A.datos.ventas[0].abonos.map((x) => x.id).sort(), ['abA', 'abB']);
  // El servidor no acepta registros de otro negocio.
  srv.enviar({ negocioId: N, dispositivoId: 'A', cambios: { clientes: [{ ...reg('intruso', 't', 1), negocioId: 'otro' }] } });
  assert.equal(srv.contenido(N).some((x) => x.id === 'intruso'), false);
});

test('transporte HTTP: rutas del contrato v1, token en la cabecera y error si el servidor falla', async () => {
  const pedidos = [];
  const fetchFn = async (url, o) => { pedidos.push({ url, ...o }); return { ok: !url.includes('falla'), status: 500, json: async () => ({ cambios: {}, cursor: '7' }) }; };
  const t = crearTransporteHttp({ base: 'https://api.ejemplo.test/', token: () => 'tok', fetchFn });
  await t.enviar({ negocioId: 'n 1', dispositivoId: 'd', cambios: { clientes: [] } });
  const r = await t.recibir({ negocioId: 'n 1', dispositivoId: 'd', desde: '3' });
  assert.equal(pedidos[0].url, 'https://api.ejemplo.test/v1/negocios/n%201/sync');
  assert.equal(pedidos[0].method, 'POST');
  assert.equal(pedidos[0].headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(pedidos[0].body), { dispositivoId: 'd', cambios: { clientes: [] } });
  assert.equal(pedidos[1].url, 'https://api.ejemplo.test/v1/negocios/n%201/sync?desde=3&dispositivo=d');
  assert.equal(r.cursor, '7');
  assert.equal(CONTRATO.respaldos('n'), '/v1/negocios/n/respaldos');
  const malo = crearTransporteHttp({ base: 'https://falla.test', fetchFn });
  await assert.rejects(() => malo.recibir({ negocioId: 'n', desde: '' }), /500/);
});

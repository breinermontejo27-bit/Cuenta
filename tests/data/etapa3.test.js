// Etapa 3 (modernización): respaldo cifrado con huella, retención de copias, cadena de auditoría, permisos,
// borrado lógico y anulación de ventas con historial.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { huellaTexto, cifrarTexto, descifrarTexto } from '../../src/data/cifrado.js';
import { empaquetar, desempaquetar, analizar } from '../../src/data/backup.js';
import { idsParaBorrar } from '../../src/data/instantaneas.js';
import { accionDe, diferencias, entradasDe, encadenar, verificarCadena } from '../../src/data/auditoria.js';
import { puede, ROLES, PERMISOS } from '../../src/business/permisos.js';
import { anularVenta, ventasContables, pagadoPorMedio, esAnulada } from '../../src/business/sales-rules.js';
import { saldoVenta, totalPorCobrar, abonarVenta, puedeCorregirAbonos, ventasFiadasCliente } from '../../src/business/payments.js';
import { resumenCaja, rangoDia, resumenReportes, masVendidos, estadoDeResultados } from '../../src/business/accounting.js';
import { ventasSinFactura } from '../../src/business/invoicing.js';
import { revisarRegistro } from '../../src/data/schema.js';
import { reemplazarColecciones, coleccion, coleccionCompleta } from '../../src/core/state.js';
import { establecerSesion, cerrarSesion } from '../../src/core/sesion.js';
import { exigirPermiso, marcarEliminado } from '../../src/operations/comun.js';

// ---------------- Respaldo: huella y cifrado ----------------

test('huella SHA-256 conocida', async () => {
  assert.equal(await huellaTexto('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('cifrar y descifrar con la frase correcta devuelve el mismo texto; con otra frase, error claro', async () => {
  const texto = JSON.stringify({ clientes: [{ id: 'c1', nombre: 'Ana ñ' }] });
  const { cifrado, datosCifrados } = await cifrarTexto(texto, 'frase segura');
  assert.equal(cifrado.alg, 'AES-GCM');
  assert.equal(cifrado.kdf, 'PBKDF2-SHA256');
  assert.ok(!datosCifrados.includes('Ana'));
  assert.equal(await descifrarTexto(cifrado, datosCifrados, 'frase segura'), texto);
  await assert.rejects(descifrarTexto(cifrado, datosCifrados, 'otra frase'), /frase no es correcta/);
  await assert.rejects(cifrarTexto(texto, '123'), /al menos 6/);
});

const RESPALDO = { app: 'orisma', version: 3, esquema: 2, fecha: '2026-12-14T10:00:00.000Z', datos: { clientes: [{ id: 'c1', nombre: 'Ana', telefono: '', email: '', direccion: '' }], inventario: [], ventas: [], gastos: [], pedidos: [], movimientos: [] } };

test('formato 4 sin frase: huella correcta, se analiza; si alguien cambia un dato, la huella lo detecta', async () => {
  const texto = await empaquetar(RESPALDO);
  const obj = JSON.parse(texto);
  assert.equal(obj.version, 4);
  assert.equal(obj.huella, await huellaTexto(JSON.stringify(RESPALDO.datos)));
  const d = await desempaquetar(texto);
  assert.equal(d.ok, true);
  assert.equal(d.cifrado, false);
  assert.equal(analizar(d.texto).ok, true);
  obj.datos.clientes[0].nombre = 'Otra';
  const alterado = await desempaquetar(JSON.stringify(obj));
  assert.equal(alterado.ok, false);
  assert.match(alterado.errores[0], /huella/);
});

test('formato 4 con frase: sin frase pide la frase; con la frase correcta abre; con otra no', async () => {
  const texto = await empaquetar(RESPALDO, 'mi frase larga');
  assert.ok(!texto.includes('"Ana"'));
  const sin = await desempaquetar(texto);
  assert.equal(sin.ok, false);
  assert.equal(sin.necesitaFrase, true);
  const mal = await desempaquetar(texto, 'equivocada');
  assert.equal(mal.ok, false);
  const bien = await desempaquetar(texto, 'mi frase larga');
  assert.equal(bien.ok, true);
  assert.equal(bien.cifrado, true);
  assert.deepEqual(JSON.parse(bien.texto).datos, RESPALDO.datos);
});

test('un respaldo antiguo (sin huella ni cifrado) se sigue abriendo igual', async () => {
  const d = await desempaquetar(JSON.stringify({ version: 2, datos: RESPALDO.datos }));
  assert.equal(d.ok, true);
});

// ---------------- Retención de copias automáticas ----------------

test('retención: 7 diarias + 4 semanales + 3 mensuales; "antes de migrar" nunca se borra; otras, las 10 últimas', () => {
  const lista = [];
  let id = 1;
  const base = Date.parse('2026-12-14T12:00:00Z');
  for (let d = 0; d < 120; d++) lista.push({ id: id++, motivo: 'diaria', fecha: new Date(base - d * 86400000).toISOString() });
  for (let i = 0; i < 15; i++) lista.push({ id: id++, motivo: 'antes de restaurar', fecha: new Date(base - i * 3600000).toISOString() });
  lista.push({ id: id++, motivo: 'antes de migrar a v2', fecha: '2025-01-01T00:00:00.000Z' });
  const borrar = new Set(idsParaBorrar(lista));
  const quedan = lista.filter((x) => !borrar.has(x.id));
  assert.equal(quedan.filter((x) => x.motivo === 'diaria').length, 7 + 4 + 3);
  assert.equal(quedan.filter((x) => x.motivo === 'antes de restaurar').length, 10);
  assert.equal(quedan.filter((x) => x.motivo === 'antes de migrar a v2').length, 1);
  // Las 7 más recientes siempre quedan.
  for (let i = 0; i < 7; i++) assert.ok(!borrar.has(lista[i].id));
  // Con pocas copias no se borra nada.
  assert.deepEqual(idsParaBorrar(lista.slice(0, 5)), []);
});

// ---------------- Auditoría ----------------

test('auditoría: acción de cada cambio y solo los campos que cambiaron', () => {
  const a = { id: 'c1', nombre: 'Ana', telefono: '1', version: 1, modificadoEn: 'x' };
  assert.equal(accionDe(null, a), 'crear');
  assert.equal(accionDe(a, null), 'borrar');
  assert.equal(accionDe(a, { ...a, estadoRegistro: 'eliminado' }), 'eliminar');
  assert.equal(accionDe({ ...a, estadoRegistro: 'eliminado' }, { ...a, estadoRegistro: 'activo' }), 'recuperar');
  assert.equal(accionDe(a, { ...a, estadoRegistro: 'anulado' }), 'anular');
  assert.equal(accionDe(a, { ...a, nombre: 'Ana M' }), 'modificar');
  assert.deepEqual(diferencias(a, { ...a, nombre: 'Ana M', version: 2, modificadoEn: 'y' }), { antes: { nombre: 'Ana' }, despues: { nombre: 'Ana M' } });
  assert.equal(diferencias(a, { ...a, version: 2 }), null);
  const e = entradasDe([{ coleccion: 'clientes', antes: a, despues: { ...a, version: 2 } }, { coleccion: 'clientes', antes: a, despues: { ...a, telefono: '2' } }], { negocioId: 'n', usuarioId: 'u', fecha: 'f', motivo: 'm' });
  assert.equal(e.length, 1);
  assert.equal(e[0].accion, 'modificar');
  assert.equal(e[0].motivo, 'm');
});

test('auditoría: la cadena verifica; alterar, borrar o reordenar una entrada se detecta', async () => {
  const base = entradasDe([1, 2, 3, 4].map((i) => ({ coleccion: 'clientes', antes: null, despues: { id: 'c' + i, nombre: 'N' + i } })), { negocioId: 'n', usuarioId: 'u', fecha: '2026-12-14' });
  const { entradas } = await encadenar(base, '');
  const conId = entradas.map((x, i) => ({ ...x, id: i + 1 }));
  assert.deepEqual(await verificarCadena(conId), { ok: true, total: 4, rotaEn: null, motivo: '' });
  const alterada = conId.map((x) => (x.id === 2 ? { ...x, despues: { ...x.despues, nombre: 'Falso' } } : x));
  const r1 = await verificarCadena(alterada);
  assert.equal(r1.ok, false);
  assert.equal(r1.rotaEn, 2);
  const r2 = await verificarCadena(conId.filter((x) => x.id !== 2));
  assert.equal(r2.ok, false);
  assert.equal(r2.rotaEn, 3);
  // Continuar la cadena desde la última huella sigue verificando.
  const mas = await encadenar(entradasDe([{ coleccion: 'gastos', antes: null, despues: { id: 'g1' } }], { fecha: 'f' }), entradas[3].huella);
  assert.equal((await verificarCadena([...conId, { ...mas.entradas[0], id: 5 }])).ok, true);
});

// ---------------- Permisos ----------------

test('permisos: el dueño puede todo; vendedor vende pero no anula, ni corrige abonos, ni ve historial; acción desconocida se niega', () => {
  for (const accion of Object.keys(PERMISOS)) assert.ok(puede('dueño', accion), accion);
  assert.deepEqual([...ROLES], ['dueño', 'administrador', 'vendedor', 'consulta']);
  assert.ok(puede('vendedor', 'vender'));
  for (const a of ['anular', 'corregirAbonos', 'inventario', 'gastos', 'eliminar', 'verHistorial', 'ajustes', 'respaldos']) assert.ok(!puede('vendedor', a), a);
  assert.ok(!puede('consulta', 'vender'));
  assert.ok(puede('consulta', 'reportes'));
  assert.ok(!puede('administrador', 'respaldos'));
  assert.ok(!puede('dueño', 'algo-que-no-existe'));
});

test('exigirPermiso: sin sesión no exige; con rol vendedor rechaza anular con un mensaje entendible', () => {
  cerrarSesion();
  assert.doesNotThrow(() => exigirPermiso('anular'));
  establecerSesion({ negocioId: 'n', usuarioId: 'u', rol: 'vendedor' });
  assert.doesNotThrow(() => exigirPermiso('vender'));
  assert.throws(() => exigirPermiso('anular'), /no tiene permiso/);
  establecerSesion({ negocioId: 'n', usuarioId: 'u', rol: 'dueño' });
  assert.doesNotThrow(() => exigirPermiso('anular'));
  cerrarSesion();
});

// ---------------- Borrado lógico ----------------

test('borrado lógico: el eliminado sale de coleccion() pero sigue en coleccionCompleta() y pasa el esquema', () => {
  establecerSesion({ negocioId: 'n', usuarioId: 'u1', rol: 'dueño' });
  const c = { id: 'c1', nombre: 'Ana', telefono: '', email: '', direccion: '' };
  const e = marcarEliminado(c, 'duplicado');
  assert.equal(e.estadoRegistro, 'eliminado');
  assert.equal(e.eliminacion.por, 'u1');
  assert.equal(e.eliminacion.motivo, 'duplicado');
  assert.deepEqual(revisarRegistro('clientes', e, 'c'), []);
  reemplazarColecciones({ clientes: [e, { ...c, id: 'c2' }] });
  assert.deepEqual(coleccion('clientes').map((x) => x.id), ['c2']);
  assert.deepEqual(coleccionCompleta('clientes').map((x) => x.id), ['c1', 'c2']);
  reemplazarColecciones({ clientes: [] });
  cerrarSesion();
});

// ---------------- Anulación con historial (D-21) ----------------

const CTX = { hoy: '2026-12-14', ahora: 1, nuevoId: (() => { let n = 0; return () => 'id' + (++n); })() };
const INV = [{ id: 'p1', nombre: 'Anillo', stock: 2, costo: 100, precio: 300 }];
const VENTA = {
  id: 'v1', clienteId: 'c1', clienteNombre: 'Ana', fecha: '2026-12-01', total: 600, costoTotal: 200, impuesto: 0, gananciaEstimada: 400,
  fiado: true, metodoPago: 'credito', folio: 7,
  items: [{ productoId: 'p1', nombre: 'Anillo', cantidad: 2, precio: 300 }],
  abonos: [{ id: 'a1', fecha: '2026-12-01', monto: 100, metodo: 'efectivo' }, { id: 'a2', fecha: '2026-12-05', monto: 150, metodo: 'tarjeta' }],
};

test('anular exige motivo y no se puede anular dos veces', () => {
  assert.deepEqual(anularVenta(VENTA, { ventas: [VENTA], inventario: INV }, CTX, { motivo: '  ' }).error, 'motivo');
  const r = anularVenta(VENTA, { ventas: [VENTA], inventario: INV }, CTX, { motivo: 'devolvió la pieza', por: 'u1' });
  assert.equal(r.ok, true);
  assert.equal(anularVenta(r.venta, { ventas: r.ventas, inventario: r.inventario }, CTX, { motivo: 'otra vez' }).error, 'anulada');
});

test('anular: la venta se conserva marcada, el stock vuelve y lo pagado se devuelve HOY por medio', () => {
  const r = anularVenta(VENTA, { ventas: [VENTA], inventario: INV }, CTX, { motivo: 'devolvió la pieza', por: 'u1' });
  assert.equal(r.ventas.length, 1);
  assert.ok(esAnulada(r.ventas[0]));
  assert.deepEqual(r.venta.anulacion, { fecha: '2026-12-14', por: 'u1', motivo: 'devolvió la pieza' });
  assert.deepEqual(revisarRegistro('ventas', r.venta, 'v'), []);
  assert.equal(r.inventario[0].stock, 4);
  assert.equal(r.movimientos.length, 1);
  assert.equal(r.movimientos[0].tipo, 'devolucion');
  assert.deepEqual(r.devoluciones.map((g) => [g.metodo, g.monto, g.fecha, g.tipo]), [['efectivo', 100, '2026-12-14', 'devolucion'], ['tarjeta', 150, '2026-12-14', 'devolucion']]);
  // Ya no se debe, no admite abonos ni correcciones, no aparece entre las fiadas del cliente ni por facturar.
  assert.equal(saldoVenta(r.venta), 0);
  assert.equal(totalPorCobrar(r.ventas), 0);
  assert.equal(abonarVenta(r.venta, { monto: 10 }, CTX).ok, false);
  assert.equal(puedeCorregirAbonos(r.venta), false);
  assert.deepEqual(ventasFiadasCliente(r.ventas, 'c1'), []);
  assert.deepEqual(ventasSinFactura([{ ...r.venta, folio: null }]), []);
});

test('pagado por medio: contado antiguo sin abonos = total en efectivo; fiado sin abonos = 0', () => {
  // Etapa 6: con la transferencia (en 0 cuando no hubo).
  assert.deepEqual(pagadoPorMedio({ total: 50, fiado: false, abonos: [] }), { efectivo: 50, tarjeta: 0, transferencia: 0 });
  assert.deepEqual(pagadoPorMedio({ total: 50, fiado: true, abonos: [] }), { efectivo: 0, tarjeta: 0, transferencia: 0 });
});

test('caja: los días pasados no cambian; la devolución sale el día de la anulación', () => {
  const r = anularVenta(VENTA, { ventas: [VENTA], inventario: INV }, CTX, { motivo: 'm' });
  const antes = { ventas: [VENTA], pedidos: [], gastos: [] };
  const despues = { ventas: r.ventas, pedidos: [], gastos: r.devoluciones };
  for (const dia of ['2026-12-01', '2026-12-05']) {
    const a = resumenCaja(antes, rangoDia(dia), CTX.hoy), d = resumenCaja(despues, rangoDia(dia), CTX.hoy);
    assert.equal(d.ingresos, a.ingresos, dia);
    assert.equal(d.neto, a.neto, dia);
  }
  const hoy = resumenCaja(despues, rangoDia('2026-12-14'), CTX.hoy);
  assert.equal(hoy.ingresos, 0);
  assert.equal(hoy.devoluciones, 250);
  assert.equal(hoy.neto, -250);
  assert.equal(hoy.ventasTot, -600); // "Ventas" del día resta la venta anulada
  assert.equal(hoy.efectivoCaja, -100);
  assert.equal(hoy.tarjetaCaja, -150);
});

test('reportes: la venta anulada cuenta su mes y se resta el mes de la anulación; en el histórico queda en cero', () => {
  const v = { ...VENTA, fecha: '2026-11-20', abonos: [] };
  const r = anularVenta(v, { ventas: [v], inventario: INV }, CTX, { motivo: 'm' });
  const cont = ventasContables(r.ventas);
  assert.equal(cont.length, 2);
  assert.equal(ventasContables(cont), cont); // idempotente
  const datos = { ventas: r.ventas, gastos: r.devoluciones, inventario: INV };
  const nov = resumenReportes(datos, 'anterior', { stockMinimo: 1 }, '2026-12-14');
  const dic = resumenReportes(datos, 'mes', { stockMinimo: 1 }, '2026-12-14');
  assert.equal(nov.periodo.ventasTot, 600);
  assert.equal(nov.periodo.ganancia, 400);
  assert.equal(dic.periodo.ventasTot, -600);
  assert.equal(dic.periodo.ganancia, -400);
  assert.equal(dic.historico.ventasTot, 0);
  assert.equal(dic.historico.ganancia, 0);
  assert.equal(dic.porCobrar, 0);
  assert.deepEqual(masVendidos(r.ventas), []);
  const er = estadoDeResultados(datos, '2026-12', { stockMinimo: 1 }, '2026-12-14');
  assert.equal(er.numeroVentas, -1);
  assert.equal(er.actual.ventas, -600);
});

test('sin ventas anuladas, los reportes no cambian (ventasContables devuelve lo mismo)', () => {
  const ventas = [VENTA, { ...VENTA, id: 'v2' }];
  assert.deepEqual(ventasContables(ventas), ventas);
});

// Modelo de datos v2 (modernización, Etapa 2), de extremo a extremo en Chromium.
// La versión instalada hoy (rc.11, base v1) guarda datos; se abre esta versión y se comprueba la migración:
// instantánea independiente, negocio y dueño, envoltorio en cada registro, contenido y cifras idénticos, caminos de
// error (transacción fallida y verificación fallida → vuelta atrás), sellado al guardar, respaldos y aislamiento.
// Uso: node tests/e2e/modelo-v2.e2e.cjs   (requiere playwright y git). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { execSync } = require('child_process');

const RAIZ = path.join(__dirname, '..', '..');
// Versión instalada antes de la Etapa 2 (rc.11, base v1): commit de main con la copia de prueba retirada (si falta:
// git fetch origin main).
const VIEJO = fs.mkdtempSync(path.join(os.tmpdir(), 'orisma-rc11-'));
execSync(`git -C "${RAIZ}" archive 0adf416f1c6513fb3b4c16a81b9ccaab9dce28b4 index.html src styles assets | tar -x -C "${VIEJO}"`);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8845, BASE = `http://localhost:${PUERTO}`;
const servidor = http.createServer((q, r) => {
  let rel = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html';
  let raiz = RAIZ;
  if (rel.startsWith('viejo/')) { raiz = VIEJO; rel = rel.slice(6) || 'index.html'; }
  fs.readFile(path.join(raiz, rel), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPOS[path.extname(rel)] || 'application/octet-stream' }); r.end(d); });
}).listen(PUERTO);

const resultados = [];
async function caso(nombre, fn) {
  const t = Date.now();
  try { await fn(); resultados.push(['OK', nombre, '', Date.now() - t]); } catch (e) { resultados.push(['FALLA', nombre, e.message.split('\n')[0].slice(0, 300), Date.now() - t]); }
}
const afirmar = (c, m) => { if (!c) throw new Error(m); };
const SOBRE = ['negocioId', 'creadoEn', 'creadoPor', 'modificadoEn', 'modificadoPor', 'version', 'estadoRegistro'];
const COLS = ['clientes', 'inventario', 'ventas', 'gastos', 'movimientos', 'pedidos'];
const LS = { clientes: 'cuentas_clientes', inventario: 'cuentas_inventario', ventas: 'cuentas_ventas', gastos: 'cuentas_gastos', movimientos: 'cuentas_movimientos', pedidos: 'cuentas_pedidos', config: 'cuentas_config' };

// Estado completo visto por una versión: colecciones (sin envoltorio), ajustes y las cifras de Reportes, Caja y Flujo.
const foto = (p) => p.evaluate(async ({ SOBRE, COLS }) => {
  const st = await import('./src/core/state.js'); const ac = await import('./src/business/accounting.js'); const cl = await import('./src/core/clock.js');
  const sin = (r) => { const y = { ...r }; for (const k of SOBRE) delete y[k]; return y; };
  const hoy = cl.hoy(); const aj = st.obtenerAjustes();
  const datos = { ventas: st.coleccion('ventas'), gastos: st.coleccion('gastos'), inventario: st.coleccion('inventario'), pedidos: st.coleccion('pedidos') };
  const ajustes = { ...aj }; delete ajustes.negocioId;
  return {
    colecciones: JSON.stringify(COLS.map((c) => st.coleccion(c).map(sin))),
    ajustes: JSON.stringify(ajustes),
    cifras: JSON.stringify({
      mes: ac.resumenReportes(datos, 'mes', aj, hoy), anterior: ac.resumenReportes(datos, 'anterior', aj, hoy), todo: ac.resumenReportes(datos, 'todo', aj, hoy),
      caja: ac.resumenCaja({ ...datos }, ac.rangoMes(hoy.slice(0, 7)), hoy), flujo: ac.flujo(datos, hoy),
    // Etapa 6 (D-61 y bloque 2b): la versión nueva agrega `transferencia`, `transferenciaCaja` y `metal`; con datos sin transferencias valen
    // 0 y se omiten para comparar con la versión anterior. Un valor distinto de 0 sí cuenta como diferencia.
    // D-85: también `porProveedores` (lo que deben los proveedores por material vendido), 0 en datos sin esas ventas.
    }, (k, v) => ((k === 'transferencia' || k === 'transferenciaCaja' || k === 'metal' || k === 'porProveedores') && v === 0 ? undefined : v)),
    conteos: COLS.map((c) => st.coleccion(c).length),
  };
}, { SOBRE, COLS });

async function nuevaPagina(nav, ls) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.errores = [];
  p.on('pageerror', (e) => p.errores.push(e.message));
  await p.goto(BASE + '/viejo/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s || {})) localStorage.setItem(k, JSON.stringify(x)); }, ls);
  await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
  return { ctx, p };
}
const abrirViejo = async (p) => { await p.goto(BASE + '/viejo/index.html'); await p.waitForSelector('.pestanas', { timeout: 20000 }); await p.waitForTimeout(300); };
const abrirNuevo = async (p) => { await p.goto(BASE + '/index.html'); await p.waitForSelector('.pestanas', { timeout: 20000 }); await p.waitForTimeout(300); };

(async () => {
  const nav = await chromium.launch();
  const { generarDatos, generarEncargos } = await import(path.join(RAIZ, 'tests/business/generador.js'));
  const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const aLS = (d) => Object.fromEntries(Object.entries(LS).map(([c, k]) => [k, c === 'config' ? d.config : d[c]]));

  // ================= M1. Actualización real rc.11 → v2 con datos =================
  const d0 = { ...generarDatos(7, { hoy }), pedidos: generarEncargos(7, { hoy }).pedidos };
  const { ctx, p } = await nuevaPagina(nav, aLS(d0));
  let antes;
  await caso('M1 · la versión instalada (rc.11) tiene los datos en la base v1', async () => {
    await abrirViejo(p);
    antes = await foto(p);
    const v = await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('orisma'); q.onsuccess = () => { const v = q.result.version; q.result.close(); r(v); }; }));
    afirmar(v === 1 && antes.conteos.every((n) => n > 0), `base v${v}, conteos ${antes.conteos}`);
  });
  await caso('M2 · al abrir la versión nueva: base v2, negocio y dueño, envoltorio en todo, datos v2', async () => {
    await abrirNuevo(p);
    const r = await p.evaluate(async () => {
      const db = await import('./src/data/database.js'); const se = await import('./src/core/sesion.js');
      const t = await db.leerTodo();
      const base = await new Promise((ok) => { const q = indexedDB.open('orisma'); q.onsuccess = () => { const b = q.result; const ix = b.transaction('ventas').objectStore('ventas').indexNames; const r = { version: b.version, almacenes: [...b.objectStoreNames], indices: [...ix] }; b.close(); ok(r); }; });
      const filas = Object.values(t.filas).flat();
      return { base, datosVersion: t.meta.datosVersion, negocios: t.negocios, usuarios: t.usuarios, sinSobre: filas.filter((f) => !f.r.negocioId || f.r.version !== 1 || f.r.creadoPor !== 'sistema' || f.r.estadoRegistro !== 'activo').length, otroNegocio: filas.filter((f) => f.r.negocioId !== t.negocios[0].id).length, ajustesNegocio: t.ajustes.negocioId === t.negocios[0].id, sesion: se.sesionActual() };
    });
    // Etapa 3: la base sube a v3 (almacén de auditoría); la estructura v2 sigue intacta.
    // Base 5 desde el catálogo de exhibición (2.2.0): solo agrega los almacenes `modelos` y `categoriasCatalogo`.
    afirmar(r.base.version === 5 && r.base.almacenes.includes('modelos') && r.base.almacenes.includes('lotes') && r.base.almacenes.includes('auditoria') && r.base.almacenes.includes('negocios') && r.base.almacenes.includes('usuarios') && r.base.indices.includes('negocio') && r.base.indices.includes('negocio_fecha'), JSON.stringify(r.base));
    afirmar(r.datosVersion === 2 && r.negocios.length === 1 && r.negocios[0].nombre === d0.config.nombre && r.usuarios.length === 1 && r.usuarios[0].rol === 'dueño', JSON.stringify([r.negocios, r.usuarios]));
    afirmar(r.sinSobre === 0 && r.otroNegocio === 0 && r.ajustesNegocio, `${r.sinSobre} sin envoltorio, ${r.otroNegocio} de otro negocio`);
    afirmar(r.sesion.negocioId === r.negocios[0].id && r.sesion.usuarioId === r.usuarios[0].id, 'sesión');
  });
  await caso('M3 · contenido de cada registro, orden, ajustes y cifras de Reportes, Caja y Flujo: idénticos a antes', async () => {
    const despues = await foto(p);
    afirmar(despues.colecciones === antes.colecciones, 'el contenido de los registros cambió');
    afirmar(despues.ajustes === antes.ajustes, 'los ajustes cambiaron');
    afirmar(despues.cifras === antes.cifras, 'las cifras cambiaron');
  });
  await caso('M4 · instantánea "antes de migrar a v2" en la base independiente, con huella válida y los datos de antes', async () => {
    const r = await p.evaluate(async () => {
      const ins = await import('./src/data/instantaneas.js');
      const lista = await ins.listarInstantaneas();
      const una = lista.find((x) => x.motivo === 'antes de migrar a v2');
      const leida = await ins.leerInstantanea(una.id);
      const datos = JSON.parse(leida.contenido).datos;
      return { cuantas: lista.filter((x) => x.motivo !== 'diaria').length, conteos: ['clientes', 'inventario', 'ventas', 'gastos', 'movimientos', 'pedidos'].map((c) => datos[c].length), sinNegocio: datos.ventas.every((v) => !v.negocioId) };
    });
    afirmar(r.cuantas === 1 && JSON.stringify(r.conteos) === JSON.stringify(antes.conteos) && r.sinNegocio, JSON.stringify(r));
  });
  await caso('M5 · se abre de nuevo: no se migra dos veces (ni nueva instantánea, ni versiones que suben)', async () => {
    await abrirNuevo(p);
    const r = await p.evaluate(async () => {
      const ins = await import('./src/data/instantaneas.js'); const st = await import('./src/core/state.js');
      return { instantaneas: (await ins.listarInstantaneas()).filter((x) => x.motivo !== 'diaria').length, versiones: [...new Set(st.coleccion('ventas').map((v) => v.version))] };
    });
    afirmar(r.instantaneas === 1 && JSON.stringify(r.versiones) === '[1]', JSON.stringify(r));
  });
  await caso('M6 · al guardar: se sella con el negocio y el dueño; editar sube la versión y conserva la creación', async () => {
    const r = await p.evaluate(async () => {
      const c = await import('./src/operations/clients.js'); const st = await import('./src/core/state.js'); const se = await import('./src/core/sesion.js');
      await c.guardarCliente(null, { nombre: 'Nueva', telefono: '', email: '', direccion: '' });
      const nuevo = st.coleccion('clientes').find((x) => x.nombre === 'Nueva');
      await new Promise((ok) => setTimeout(ok, 10));
      await c.guardarCliente(nuevo.id, { nombre: 'Nueva Editada', telefono: '1', email: '', direccion: '' });
      const editado = st.coleccion('clientes').find((x) => x.id === nuevo.id);
      const otro = st.coleccion('clientes').find((x) => x.id !== nuevo.id);
      return { s: se.sesionActual(), nuevo, editado, otroVersion: otro.version };
    });
    afirmar(r.nuevo.negocioId === r.s.negocioId && r.nuevo.creadoPor === r.s.usuarioId && r.nuevo.version === 1 && r.nuevo.estadoRegistro === 'activo', JSON.stringify(r.nuevo));
    afirmar(r.editado.version === 2 && r.editado.creadoEn === r.nuevo.creadoEn && r.editado.modificadoEn > r.nuevo.modificadoEn && r.editado.nombre === 'Nueva Editada', JSON.stringify(r.editado));
    afirmar(r.otroVersion === 1, 'se tocó un registro que no cambió');
  });

  // Vuelve a dejar la base "como v1" (sin envoltorio, sin negocios, datos v1) para probar los caminos de error.
  const volverAV1 = () => p.evaluate(async (COLS) => {
    const db = await import('./src/data/database.js'); const env = await import('./src/data/envoltorio.js'); const st = await import('./src/core/state.js'); const se = await import('./src/core/sesion.js');
    const filas = Object.fromEntries(COLS.map((c) => { const pos = db.posicionesDe(c); return [c, st.coleccion(c).map((r, i) => ({ k: r.id, n: pos.get(r.id) ?? i, r: env.sinEnvoltorio(r) }))]; }));
    const aj = { ...st.obtenerAjustes() }; delete aj.negocioId;
    await db.transaccion([...COLS, 'ajustes', 'negocios', 'usuarios', 'meta'], 'readwrite', (a) => {
      for (const c of COLS) for (const f of filas[c]) a(c).put(f);
      a('ajustes').put({ k: 'ajustes', r: aj }); a('negocios').clear(); a('usuarios').clear(); a('meta').put({ k: 'datosVersion', v: 1 });
    });
    se.cerrarSesion();
    await db.cargarEnMemoria();
  }, COLS);
  const estadoV1 = () => p.evaluate(async () => {
    const db = await import('./src/data/database.js'); const t = await db.leerTodo();
    return { datosVersion: t.meta.datosVersion, conNegocio: Object.values(t.filas).flat().filter((f) => f.r.negocioId).length, negocios: t.negocios.length };
  });
  await caso('M7 · si la transacción de la migración falla: no queda nada a medias (sigue en v1, sin envoltorio)', async () => {
    await volverAV1();
    const antesV1 = await foto(p);
    const err = await p.evaluate(() => import('./src/data/migracion-v2.js').then((m) => m.migrarDatosV2({ pruebas: { fallarTransaccion: true } }).then(() => 'sin error', (e) => e.message)));
    const e = await estadoV1();
    afirmar(/Fallo simulado/.test(err) && e.datosVersion === 1 && e.conNegocio === 0 && e.negocios === 0, JSON.stringify({ err, e }));
    const despues = await foto(p);
    afirmar(despues.colecciones === antesV1.colecciones && despues.cifras === antesV1.cifras, 'cambiaron los datos');
  });
  await caso('M8 · si la verificación no cuadra: vuelve a lo de antes (v1) y lo informa; la instantánea queda', async () => {
    const antesV1 = await foto(p);
    const r = await p.evaluate(() => import('./src/data/migracion-v2.js').then((m) => m.migrarDatosV2({ pruebas: { alterarAntesDeVerificar: true } })));
    const e = await estadoV1();
    afirmar(r.estado === 'revertido' && r.instantaneaId && e.datosVersion === 1 && e.conNegocio === 0, JSON.stringify({ r: r.estado, e }));
    const despues = await foto(p);
    afirmar(despues.colecciones === antesV1.colecciones && despues.cifras === antesV1.cifras, 'cambiaron los datos');
    const m = await p.evaluate(() => import('./src/data/database.js').then((db) => db.leerMeta('migracionV2Revertida')));
    afirmar(m && m.sumasAntes && m.sumasDespues, 'no quedó registro de la reversión');
  });
  await caso('M9 · después del error, la migración normal funciona y deja todo idéntico', async () => {
    const antesV1 = await foto(p);
    const r = await p.evaluate(() => import('./src/data/migracion-v2.js').then((m) => m.migrarDatosV2()));
    const e = await estadoV1();
    afirmar(r.estado === 'migrado' && e.datosVersion === 2 && e.negocios === 1, JSON.stringify({ r: r.estado, e }));
    const despues = await foto(p);
    afirmar(despues.colecciones === antesV1.colecciones && despues.cifras === antesV1.cifras, 'cambiaron los datos');
  });
  await caso('M10 · restaurar un respaldo antiguo (sin envoltorio): queda sellado con el negocio actual', async () => {
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js'); const st = await import('./src/core/state.js'); const se = await import('./src/core/sesion.js');
      const viejo = { app: 'cuentas', version: 2, fecha: '2026-11-01', datos: { clientes: [{ id: 'cx', nombre: 'Del respaldo', telefono: '', email: '', direccion: '' }], inventario: [], ventas: [], gastos: [], movimientos: [], pedidos: [], config: { nombre: 'Tienda vieja', moneda: '$' } } };
      const a = await b.analizarRespaldo(JSON.stringify(viejo));
      if (!a.ok) return { error: a.errores };
      await b.restaurarRespaldo(a);
      return { clientes: st.coleccion('clientes'), sesion: se.sesionActual() };
    });
    afirmar(!r.error && r.clientes.length === 1 && r.clientes[0].negocioId === r.sesion.negocioId && r.clientes[0].version === 1, JSON.stringify(r).slice(0, 300));
  });
  await caso('M11 · respaldo v2 de OTRO negocio: trae su negocio y la sesión pasa a ese negocio', async () => {
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js'); const st = await import('./src/core/state.js'); const se = await import('./src/core/sesion.js');
      const neg = { id: 'neg-otro', nombre: 'Otra joyería', creadoEn: '2026-12-01T00:00:00.000Z', estado: 'activo', plan: 'privado' };
      const usr = { id: 'usr-otro', negocioId: 'neg-otro', nombre: 'Dueña', rol: 'dueño', estado: 'activo', creadoEn: '2026-12-01T00:00:00.000Z', credencial: null };
      const cli = { id: 'cy', nombre: 'De la otra', telefono: '', email: '', direccion: '', negocioId: 'neg-otro', creadoEn: '2026-12-01T00:00:00.000Z', creadoPor: 'usr-otro', modificadoEn: '2026-12-01T00:00:00.000Z', modificadoPor: 'usr-otro', version: 3, estadoRegistro: 'activo' };
      const resp = { app: 'orisma', version: 3, esquema: 2, fecha: '2026-12-01', datos: { clientes: [cli], inventario: [], ventas: [], gastos: [], movimientos: [], pedidos: [], config: { nombre: 'Otra joyería', moneda: '$', negocioId: 'neg-otro' }, negocios: [neg], usuarios: [usr] } };
      const a = await b.analizarRespaldo(JSON.stringify(resp));
      if (!a.ok) return { error: a.errores };
      await b.restaurarRespaldo(a);
      const repo = (await import('./src/data/repositorios.js')).repositorio('clientes');
      return { sesion: se.sesionActual(), cli: st.coleccion('clientes')[0], visibles: repo.todos().map((x) => x.id) };
    });
    afirmar(!r.error && r.sesion.negocioId === 'neg-otro' && r.sesion.usuarioId === 'usr-otro' && r.cli.version === 3 && JSON.stringify(r.visibles) === '["cy"]', JSON.stringify(r).slice(0, 300));
  });
  // El esquema actual es 4 desde el catálogo de exhibición (2.2.0); uno más nuevo es el 5.
  await caso('M12 · un respaldo de un esquema más nuevo (5, posterior al catálogo) se rechaza', async () => {
    const r = await p.evaluate(() => import('./src/operations/backup.js').then((b) => b.analizarRespaldo(JSON.stringify({ app: 'orisma', version: 3, esquema: 5, datos: { clientes: [], inventario: [], ventas: [], gastos: [] } }))));
    afirmar(!r.ok && /más nueva/.test(r.errores[0]), JSON.stringify(r.errores));
  });
  await caso('M13 · la versión anterior (base v1) no puede abrir la base v2: muestra un error y no toca los datos', async () => {
    const antesN = await foto(p);
    await p.goto(BASE + '/viejo/index.html'); await p.waitForTimeout(2500);
    const texto = await p.textContent('body');
    await abrirNuevo(p);
    const despues = await foto(p);
    afirmar(/no se pudo|base de datos|versión/i.test(texto), 'la versión anterior no avisó: ' + texto.slice(0, 200));
    afirmar(despues.colecciones === antesN.colecciones, 'cambiaron los datos');
  });
  await caso('M14 · sin errores en la app nueva', async () => {
    const anotados = await p.evaluate(() => import('./src/core/errors.js').then((m) => m.erroresRegistrados()));
    const reales = anotados.filter((a) => !/Migración a v2 revertida/.test(a.mensaje || ''));
    afirmar(!reales.length, JSON.stringify(reales).slice(0, 300));
  });
  await ctx.close();

  // ================= M15. 12 conjuntos al azar: rc.11 → v2 sin cambiar ni un dato ni una cifra =================
  await caso('M15 · 12 conjuntos de datos al azar: la migración deja contenido y cifras idénticos', async () => {
    const malos = [];
    for (let s = 1; s <= 12; s++) {
      const d = s % 4 === 0 ? { ...generarDatos(s, { hoy }), pedidos: generarEncargos(s, { hoy }).pedidos } : generarDatos(s, { hoy });
      const { ctx: c2, p: q } = await nuevaPagina(nav, aLS(d));
      await abrirViejo(q); const a = await foto(q);
      await abrirNuevo(q); const b = await foto(q);
      if (a.colecciones !== b.colecciones || a.cifras !== b.cifras || a.ajustes !== b.ajustes) malos.push(s);
      if (q.errores.length) malos.push(`${s}: ${q.errores.join(' | ').slice(0, 120)}`);
      await c2.close();
    }
    afirmar(!malos.length, 'conjuntos con diferencias: ' + malos.join(', '));
  });

  await nav.close();
  servidor.close();
  fs.rmSync(VIEJO, { recursive: true, force: true });
  for (const [e, nombre, d, ms] of resultados) console.log(`${e.padEnd(5)} ${nombre} ${d ? '→ ' + d : ''} (${ms} ms)`);
  const ok = resultados.filter((r) => r[0] === 'OK').length;
  console.log(`\n${ok}/${resultados.length} casos correctos`);
  process.exit(ok === resultados.length ? 0 : 1);
})();

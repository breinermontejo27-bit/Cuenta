// Etapa 6 (nuevas funcionalidades), bloques 1, 2a, 2b, 3 y 4 · materiales y lotes, transferencia, pago con oro o plata,
// proveedores, compras con recepción y cuentas por pagar, taller (transformaciones, órdenes de trabajo, inventario valorizado),
// de extremo a extremo en Chromium:
// Más › Materiales, material con precio de referencia por gramo fino (con fecha e historial), compra de material
// (lote con código, entrada, gasto de compra por su medio), validaciones junto al campo, salida / merma / ajuste con
// motivo y sin dejar el lote en negativo, ley verificada, valoración, caja y ganancia, permisos, persistencia tras
// recargar y respaldos (con lotes, y respaldos anteriores sin las colecciones nuevas).
// Uso: node tests/e2e/etapa6.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8870, BASE = `http://localhost:${PUERTO}`;
const servidor = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html';
  fs.readFile(path.join(RAIZ, rel), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPOS[path.extname(rel)] || 'application/octet-stream' }); r.end(d); });
}).listen(PUERTO);

const resultados = [];
async function caso(nombre, fn) {
  const t = Date.now();
  if (process.env.VERBOSO) console.error('… ' + nombre);
  try { await fn(); resultados.push(['OK', nombre, '', Date.now() - t]); } catch (e) { resultados.push(['FALLA', nombre, e.message.split('\n')[0], Date.now() - t]); }
}
const afirmar = (c, m) => { if (!c) throw new Error(m); };
const ULT = '#capas .velo:last-child';
const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const DATOS = {
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 1 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [{ id: 'p1', nombre: 'Collar', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false }],
  cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.dialogos = [];
  p.on('dialog', (d) => { p.dialogos.push(d.message()); d.dismiss(); });
  p.errores = [];
  p.on('pageerror', (e) => p.errores.push(e.message));
  if (process.env.VERBOSO) p.on('console', (m) => console.error('consola: ' + m.text()));
  await p.goto(BASE + '/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
  await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
  await p.reload(); await p.waitForSelector('.pestanas');
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  const hoja = (n, x) => p.evaluate(([a, b]) => import('./src/core/navigation.js').then((m) => m.pedirHoja(a, b)), [n, x]);
  const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
  const col = (c) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion(x)), c);
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });
  const llenar = async (campos) => { for (const [id, v] of Object.entries(campos)) await p.fill(`${ULT} #${id}`, String(v)); };
  const guardar = () => p.click(`${ULT} [data-accion="guardar"]`);
  const errorDe = (id) => p.evaluate(([u, i]) => { const c = document.querySelector(`${u} [data-campo="${i}"]`); return c && c.classList.contains('error') ? c.querySelector('.mensaje').textContent.trim() : ''; }, [ULT, id]);
  const situacion = (loteId) => p.evaluate((id) => Promise.all([import('./src/core/state.js'), import('./src/business/materials-rules.js')]).then(([s, r]) => {
    const l = s.coleccion('lotes').find((x) => x.id === id);
    return r.situacionLote(l, s.coleccion('movimientosMaterial'), s.coleccion('materiales').find((m) => m.id === l.materialId), new Date().toISOString().slice(0, 10));
  }), loteId);
  const caja = (dia) => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const r = a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: [], gastos: s.coleccion('gastos') }, a.rangoDia(d), d);
    return { efectivoCaja: r.efectivoCaja, tarjetaCaja: r.tarjetaCaja, compras: r.compras, otros: r.otros, ganancia: a.gananciaDe([], s.coleccion('gastos')).ganancia };
  }), dia);


  const ORO = await p.evaluate(() => import('./src/operations/materials.js').then((o) => o.guardarMaterial(null, { nombre: 'Oro 18k' }).then((m) => m.id)));
  const simular = (lineas) => p.evaluate((l) => import('./src/services/medicion/index.js').then((s) => s.usarAdaptador(s.crearSimulador(l, { dispositivo: 'Gramera de prueba' }))), lineas);
  const sinGramera = () => p.evaluate(() => import('./src/services/medicion/index.js').then((s) => s.usarAdaptador(null)));

  await caso('G1 · sin gramera: Ajustes › Gramera dice que el peso se escribe a mano y la compra no muestra «Pesar»', async () => {
    await p.goto(BASE + '/index.html#/ajustes'); await p.waitForTimeout(400);
    afirmar((await p.textContent('[data-resumen="gramera"]')).includes('Peso escrito a mano'), 'resumen');
    await p.click('[data-seccion="gramera"]'); await p.waitForSelector(`${ULT} .hoja`);
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('El peso se escribe a mano') && t.includes('USB o cable') && t.includes('Bluetooth') && t.includes('Antes de comprar'), t.slice(0, 300));
    await cerrar();
    await hoja('material:compra', { materialId: ORO }); await p.waitForSelector(`${ULT} #l_pesoNeto`);
    afirmar(!(await p.$(`${ULT} [data-accion="pesar"]`)), 'muestra Pesar sin gramera');
    await cerrar();
  });

  await caso('G2 · con gramera: «Pesar» espera la lectura estable, llena el peso neto y el lote guarda cómo se midió', async () => {
    await simular(['US,GS,+  3.100 g', 'US,GS,+  10.240 g', 'ST,GS,+  10.250 g']);
    await hoja('material:compra', { materialId: ORO }); await p.waitForSelector(`${ULT} [data-accion="pesar"]`);
    await p.click(`${ULT} [data-accion="pesar"]`); await p.waitForTimeout(400);
    afirmar(await p.inputValue(`${ULT} #l_pesoNeto`) === '10.25', 'peso ' + await p.inputValue(`${ULT} #l_pesoNeto`));
    await llenar({ l_ley: 750, l_costo: 2000000 }); await guardar(); await p.waitForTimeout(500);
    const lote = (await col('lotes')).slice(-1)[0];
    afirmar(lote.pesoNeto === 10.25 && lote.medicion && lote.medicion.origen === 'dispositivo' && lote.medicion.dispositivo === 'Gramera de prueba' && lote.medicion.valor === 10.25 && lote.medicion.fecha === hoy, JSON.stringify(lote));
    await hoja('lote:detalle', { id: lote.id }); await p.waitForTimeout(300);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Peso neto medido con'), 'detalle sin medición');
    await cerrar();
  });

  await caso('G3 · si después de pesar se cambia el peso a mano, el lote queda con peso escrito', async () => {
    await simular(['ST,GS,+  4.000 g']);
    await hoja('material:compra', { materialId: ORO }); await p.waitForSelector(`${ULT} [data-accion="pesar"]`);
    await p.click(`${ULT} [data-accion="pesar"]`); await p.waitForTimeout(300);
    await llenar({ l_pesoNeto: 4.5, l_ley: 750, l_costo: 900000 }); await guardar(); await p.waitForTimeout(500);
    const lote = (await col('lotes')).slice(-1)[0];
    afirmar(lote.pesoNeto === 4.5 && !('medicion' in lote), JSON.stringify(lote));
  });

  await caso('G4 · una gramera que no se estabiliza avisa y no llena el peso; Ajustes la muestra conectada', async () => {
    await simular(['US,GS,+  1.000 g', 'US,GS,+  1.200 g', 'US,GS,+  1.100 g']);
    await hoja('material:compra', { materialId: ORO }); await p.waitForSelector(`${ULT} [data-accion="pesar"]`);
    await p.click(`${ULT} [data-accion="pesar"]`); await p.waitForTimeout(5600);
    afirmar(await p.inputValue(`${ULT} #l_pesoNeto`) === '', 'llenó un peso inestable');
    afirmar((await ultimoToast()).includes('no se estabilizó') || (await p.textContent(`${ULT} .hoja`)).includes('no se estabilizó'), 'sin aviso: ' + await ultimoToast());
    await cerrar();
    await p.evaluate(() => { location.hash = '#/inicio'; }); await p.waitForTimeout(300);
    await p.evaluate(() => { location.hash = '#/ajustes'; }); await p.waitForTimeout(400);
    afirmar((await p.textContent('[data-resumen="gramera"]')).includes('Conectada: Gramera de prueba'), 'resumen conectado');
    await sinGramera();
  });

  // ---------------- Bloque 2 · varios negocios en el mismo dispositivo (D-71: preparado, sin pantalla) ----------------
  const negocioA = await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.sesionActual()));
  const NB = { id: '0b7e6f0c-1d2e-4f50-9a6b-7c8d9e0f1a2b', usuario: '5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d' };
  const entrar = (negocioId, usuarioId) => p.evaluate(([n, u]) => import('./src/core/sesion.js').then((m) => m.establecerSesion({ negocioId: n, usuarioId: u, rol: 'dueño' })), [negocioId, usuarioId]);
  const op = (ruta, fn, args) => p.evaluate(([r, f, a]) => import(r).then((m) => m[f](...a)), [ruta, fn, args]);
  let respaldoB;

  await caso('N1 · un segundo negocio no ve nada del primero y numera sus lotes desde el principio', async () => {
    await op('./src/operations/clients.js', 'guardarCliente', [null, { nombre: 'Cliente de A', telefono: '', email: '', direccion: '' }]);
    const borrado = await op('./src/operations/clients.js', 'guardarCliente', [null, { nombre: 'Borrado de A', telefono: '', email: '', direccion: '' }]);
    await op('./src/operations/clients.js', 'eliminarCliente', [borrado.id]);
    // El negocio B se agrega directo en la base (aún no hay pantalla para crearlo, D-71).
    await p.evaluate(([nb, u]) => new Promise((ok, mal) => { const q = indexedDB.open('orisma'); q.onsuccess = () => { const t = q.result.transaction(['negocios', 'usuarios'], 'readwrite'); t.objectStore('negocios').put({ id: nb, nombre: 'Negocio B', creadoEn: new Date().toISOString(), estado: 'activo', plan: 'local' }); t.objectStore('usuarios').put({ id: u, negocioId: nb, nombre: 'Dueña B', rol: 'dueño', estado: 'activo', creadoEn: new Date().toISOString(), credencial: null }); t.oncomplete = () => { q.result.close(); ok(); }; t.onerror = () => mal(t.error); }; }), [NB.id, NB.usuario]);
    await entrar(NB.id, NB.usuario);
    afirmar((await col('clientes')).length === 0 && (await col('lotes')).length === 0 && (await col('materiales')).length === 0, 'B ve datos de A');
    await p.evaluate(() => { location.hash = '#/inicio'; }); await p.waitForTimeout(200);
    await p.evaluate(() => { location.hash = '#/clientes'; }); await p.waitForTimeout(400);
    afirmar(!(await p.textContent('#contenido')).includes('Cliente de A'), 'la pantalla muestra clientes de A');
    const eliminados = await op('./src/operations/eliminados.js', 'listarEliminados', []);
    afirmar(eliminados.clientes.length === 0, 'B ve eliminados de A');
    await op('./src/operations/clients.js', 'guardarCliente', [null, { nombre: 'Cliente de B', telefono: '', email: '', direccion: '' }]);
    const oroB = await op('./src/operations/materials.js', 'guardarMaterial', [null, { nombre: 'Oro 18k' }]);
    const r = await op('./src/operations/materials.js', 'comprarMaterial', [oroB.id, { pesoNeto: 5, leyDeclarada: 750, costo: 1000000, metodo: 'efectivo' }]);
    const loteB = (await col('lotes')).find((l) => l.id === r.lote.id);
    afirmar(loteB && loteB.codigo === 'ORO-0001' && loteB.negocioId === NB.id && (await col('lotes')).length === 1, JSON.stringify(loteB));
    afirmar((await col('clientes')).map((c) => c.nombre).join() === 'Cliente de B', 'clientes B');
  });

  await caso('N2 · el respaldo que se descarga lleva solo el negocio activo', async () => {
    const d = await p.evaluate(() => import('./src/operations/backup.js').then(async (b) => { const { texto } = await b.prepararRespaldo(); const a = await b.analizarRespaldo(texto); return { ok: a.ok, texto, clientes: a.datos.colecciones.clientes.map((c) => c.nombre), negocios: a.datos.negocios.map((n) => n.id), usuarios: a.datos.usuarios.map((u) => u.negocioId), lotes: a.datos.colecciones.lotes.length }; }));
    afirmar(d.ok && d.clientes.join() === 'Cliente de B' && d.negocios.join() === NB.id && d.usuarios.every((x) => x === NB.id) && d.lotes === 1, JSON.stringify({ ...d, texto: undefined }));
    respaldoB = d.texto;
  });

  await caso('N3 · restaurar el respaldo de B deja B como estaba y no toca el negocio A', async () => {
    await op('./src/operations/clients.js', 'guardarCliente', [null, { nombre: 'Después del respaldo', telefono: '', email: '', direccion: '' }]);
    const r = await p.evaluate((t) => import('./src/operations/backup.js').then(async (b) => { const a = await b.analizarRespaldo(t); await b.restaurarRespaldo(a); const s = await import('./src/core/sesion.js'); return s.sesionActual().negocioId; }), respaldoB);
    afirmar(r === NB.id, 'sesión ' + r);
    afirmar((await col('clientes')).map((c) => c.nombre).join() === 'Cliente de B', 'B no volvió al respaldo');
    const negocios = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('orisma'); q.onsuccess = () => { const g = q.result.transaction('negocios').objectStore('negocios').getAll(); g.onsuccess = () => { q.result.close(); ok(g.result.map((n) => n.id)); }; }; }));
    afirmar(negocios.length === 2 && negocios.includes(negocioA.negocioId), JSON.stringify(negocios));
  });

  await caso('N4 · de vuelta en A: sus clientes, eliminados y lotes siguen intactos', async () => {
    await entrar(negocioA.negocioId, negocioA.usuarioId);
    const clientes = (await col('clientes')).map((c) => c.nombre);
    afirmar(clientes.includes('Cliente de A') && !clientes.includes('Cliente de B'), JSON.stringify(clientes));
    const eliminados = await op('./src/operations/eliminados.js', 'listarEliminados', []);
    afirmar(eliminados.clientes.map((c) => c.nombre).join() === 'Borrado de A', JSON.stringify(eliminados.clientes));
    const lotes = await col('lotes');
    afirmar(lotes.length === 2 && lotes.every((l) => l.negocioId === negocioA.negocioId), 'lotes de A ' + lotes.length);
    const h = await op('./src/operations/historial.js', 'verificarHistorial', []);
    afirmar(h.ok, 'historial roto');
  });

  // ---------------- Bloque 3 · sincronización entre dos dispositivos con el servidor simulado (D-30) ----------------
  const { crearServidor } = await import(path.join(RAIZ, 'tests/support/servidor-simulado.mjs'));
  const srv = crearServidor();
  const conectar = async (pg) => {
    await pg.exposeFunction('__srvEnviar', (x) => srv.enviar(x));
    await pg.exposeFunction('__srvRecibir', (x) => srv.recibir(x));
  };
  const sincronizar = (pg) => pg.evaluate(() => import('./src/operations/sync.js').then((s) => s.sincronizar({ enviar: (x) => window.__srvEnviar(x), recibir: (x) => window.__srvRecibir(x) })));
  const datosDe = (pg) => pg.evaluate(() => import('./src/core/state.js').then((s) => ['clientes', 'ventas', 'inventario', 'lotes', 'materiales'].map((c) => s.coleccionCompleta(c).filter((r) => r.negocioId === s.coleccion('clientes').concat(s.coleccion('lotes'))[0]?.negocioId).sort((a, b) => (a.id < b.id ? -1 : 1)))));
  const ctxB = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const q = await ctxB.newPage(); q.setDefaultTimeout(8000); q.errores = []; q.on('pageerror', (e) => q.errores.push(e.message));
  let ventaId;

  await caso('S1 · nada sale del dispositivo por su cuenta: la CSP sigue cerrada y no hay sincronización automática', async () => {
    const csp = await p.$eval('meta[http-equiv="Content-Security-Policy"]', (m) => m.content);
    afirmar(csp.includes("connect-src 'self'"), csp);
    const e = await p.evaluate(() => import('./src/operations/sync.js').then((s) => s.estadoSincronizacion()));
    afirmar(!e.ultima && !e.enviadoHasta, JSON.stringify(e));
  });

  await caso('S2 · el teléfono A envía su negocio; el teléfono B (con el respaldo de A) recibe y queda igual', async () => {
    await conectar(p);
    const cl = await op('./src/operations/clients.js', 'guardarCliente', [null, { nombre: 'Cliente sincronizado', telefono: '300', email: '', direccion: '' }]);
    const pr = await op('./src/operations/products.js', 'guardarProducto', [null, { nombre: 'Anillo', categoria: '', descripcion: '', costo: '100', margen: '0', precio: '300', stock: '5', foto: '', stockMinimo: '', sinAlerta: false }]);
    const prod = (await col('inventario')).find((x) => x.nombre === 'Anillo') || pr;
    const v = await p.evaluate(([c, pid]) => import('./src/operations/sales.js').then((m) => m.registrarVenta({ clienteId: c, carrito: [{ productoId: pid, nombre: 'Anillo', precioCatalogo: 300, precioUnit: 300, costo: 100, cantidad: 1, stockDisponible: 5 }], descuento: { tipo: 'monto', valor: 0 }, notas: '', medio: 'credito', montos: { abonoInicial: 0, medioAbono: 'efectivo' } })), [cl.id, prod.id]);
    ventaId = v.id;
    const r = await sincronizar(p);
    afirmar(r.enviados > 0 && r.conflictos === 0, JSON.stringify(r));
    const texto = await p.evaluate(() => import('./src/operations/backup.js').then((b) => b.prepararRespaldo().then((x) => x.texto)));
    // Teléfono B: instala la app, restaura el respaldo de A y sincroniza.
    await q.goto(BASE + '/index.html'); await q.waitForSelector('.pestanas'); await q.waitForTimeout(500);
    await q.evaluate((t) => import('./src/operations/backup.js').then(async (b) => b.restaurarRespaldo(await b.analizarRespaldo(t))), texto);
    await conectar(q);
    const rb = await sincronizar(q);
    afirmar(rb.conflictos === 0, JSON.stringify(rb));
    const [a, b] = [await datosDe(p), await datosDe(q)];
    afirmar(JSON.stringify(a) === JSON.stringify(b), 'A y B distintos');
  });

  await caso('S3 · B cobra un abono y crea un cliente; A los recibe sin volver a sellarlos (mismos datos en los dos)', async () => {
    await q.evaluate((id) => import('./src/operations/credits.js').then((c) => c.abonarVenta(id, { monto: '100', fecha: '', nota: '', metodo: 'efectivo' })), ventaId);
    await q.evaluate(() => import('./src/operations/clients.js').then((c) => c.guardarCliente(null, { nombre: 'Cliente de B', telefono: '', email: '', direccion: '' })));
    const rb = await sincronizar(q);
    afirmar(rb.enviados >= 2, JSON.stringify(rb));
    const ra = await sincronizar(p);
    afirmar(ra.recibidos >= 2 && ra.aplicados >= 2, JSON.stringify(ra));
    const venta = (await col('ventas')).find((x) => x.id === ventaId);
    afirmar(venta.abonos.length === 1 && venta.abonos[0].monto === 100, JSON.stringify(venta.abonos));
    afirmar((await col('clientes')).some((c) => c.nombre === 'Cliente de B'), 'falta el cliente de B');
    await sincronizar(q);
    afirmar(JSON.stringify(await datosDe(p)) === JSON.stringify(await datosDe(q)), 'A y B distintos');
    const h = await op('./src/operations/historial.js', 'verificarHistorial', []);
    afirmar(h.ok, 'historial de A roto');
  });

  await caso('S4 · los dos editan el mismo cliente sin sincronizar: gana el más reciente, el otro queda como conflicto y los dos abonos se suman', async () => {
    const cl = (await col('clientes')).find((c) => c.nombre === 'Cliente sincronizado');
    await op('./src/operations/clients.js', 'guardarCliente', [cl.id, { nombre: 'Cliente sincronizado', telefono: 'A-111', email: '', direccion: '' }]);
    await p.evaluate((id) => import('./src/operations/credits.js').then((c) => c.abonarVenta(id, { monto: '20', fecha: '', nota: '', metodo: 'efectivo' })), ventaId);
    await p.waitForTimeout(30);
    await q.evaluate((id) => import('./src/operations/clients.js').then((c) => c.guardarCliente(id, { nombre: 'Cliente sincronizado', telefono: 'B-222', email: '', direccion: '' })), cl.id);
    await q.evaluate((id) => import('./src/operations/credits.js').then((c) => c.abonarVenta(id, { monto: '30', fecha: '', nota: '', metodo: 'efectivo' })), ventaId);
    await sincronizar(p); const rb = await sincronizar(q); await sincronizar(p); await sincronizar(q);
    afirmar(rb.conflictos >= 1, JSON.stringify(rb));
    const [a, b] = [await datosDe(p), await datosDe(q)];
    afirmar(JSON.stringify(a) === JSON.stringify(b), 'no convergieron');
    const clA = (await col('clientes')).find((c) => c.id === cl.id);
    afirmar(clA.telefono === 'B-222', clA.telefono);
    const venta = (await col('ventas')).find((x) => x.id === ventaId);
    afirmar(venta.abonos.map((x) => x.monto).sort((x, y) => x - y).join() === '20,30,100', JSON.stringify(venta.abonos));
    // El conflicto del cliente lo ve A: su cambio perdió contra el de B (más reciente).
    const e = await p.evaluate(() => import('./src/operations/sync.js').then((s) => s.estadoSincronizacion()));
    afirmar(e.conflictos.some((x) => x.coleccion === 'clientes' && x.perdedor.telefono === 'A-111'), JSON.stringify(e.conflictos.map((x) => x.coleccion)));
  });

  await caso('S5 · un vendedor no puede sincronizar', async () => {
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const msg = await p.evaluate(() => import('./src/operations/sync.js').then((s) => s.sincronizar({ enviar: () => ({}), recibir: () => ({ cambios: {} }) }).then(() => 'sin error', (e) => e.message)));
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(msg.includes('no tiene permiso'), msg);
    afirmar(!q.errores.length, q.errores.join(' | '));
  });

  await caso('G9 · sin errores en la página ni diálogos inesperados', async () => {
    afirmar(!p.errores.length, p.errores.join(' | '));
    afirmar(!p.dialogos.length, p.dialogos.join(' | '));
  });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

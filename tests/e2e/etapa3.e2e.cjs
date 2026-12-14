// Etapa 3 (modernización: respaldo, auditoría y permisos), de extremo a extremo en Chromium:
// respaldo protegido con frase y con huella, copias automáticas y recuperación selectiva, borrado lógico y
// "Elementos eliminados", historial de cambios con verificación, anulación de ventas con historial y permisos.
// Uso: node tests/e2e/etapa3.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8847, BASE = `http://localhost:${PUERTO}`;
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
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 8 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '3001234567', email: '', direccion: '' }, { id: 'c2', nombre: 'Andrés Ruiz', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [
    { id: 'p1', nombre: 'Collar', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false },
    { id: 'p2', nombre: 'Aretes', categoria: '', descripcion: '', costo: 10000, margen: 0, precio: 30000, stock: 5, foto: '', stockMinimo: '', sinAlerta: false },
  ],
  cuentas_ventas: [
    { id: 'v1', creadoTs: 1, clienteId: 'c1', clienteNombre: 'Laura Gómez', fecha: '2026-12-01', items: [{ productoId: 'p1', nombre: 'Collar', precio: 90000, cantidad: 1, costo: 40000 }], sumaItems: 90000, subtotal: 90000, impuesto: 0, total: 90000, costoTotal: 40000, gananciaEstimada: 50000, metodoPago: 'credito', fiado: true, abonos: [{ id: 'a1', fecha: '2026-12-01', monto: 20000, metodo: 'efectivo' }, { id: 'a2', fecha: '2026-12-03', monto: 10000, metodo: 'tarjeta' }] },
    { id: 'v2', creadoTs: 2, clienteId: 'c2', clienteNombre: 'Andrés Ruiz', fecha: '2026-12-02', items: [{ productoId: 'p2', nombre: 'Aretes', precio: 30000, cantidad: 1, costo: 10000 }], sumaItems: 30000, subtotal: 30000, impuesto: 0, total: 30000, costoTotal: 10000, gananciaEstimada: 20000, metodoPago: 'efectivo', fiado: false, abonos: [{ id: 'a3', fecha: '2026-12-02', monto: 30000, metodo: 'efectivo' }] },
  ],
  cuentas_gastos: [{ id: 'g1', fecha: '2026-12-02', descripcion: 'Taxi', monto: 8000, categoria: 'Transporte', tipo: 'general', metodo: 'efectivo' }],
  cuentas_movimientos: [], cuentas_pedidos: [],
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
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
  const col = (c, completa = false) => p.evaluate(([x, k]) => import('./src/core/state.js').then((m) => (k ? m.coleccionCompleta(x) : m.coleccion(x))), [c, completa]);
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });
  const auditoria = () => p.evaluate(() => import('./src/data/database.js').then((m) => m.listarAuditoria({ limite: 1000 })));
  const ajustes = async () => { await cerrar(); await p.goto(BASE + '/index.html#/ajustes'); await p.waitForSelector('[data-seccion="respaldo"]'); };
  const abrirSeccion = async (s) => { await ajustes(); await p.click(`[data-seccion="${s}"]`); await p.waitForSelector(`${ULT} .hoja`); };
  const descargarRespaldo = async (frase) => {
    await abrirSeccion('respaldo');
    if (frase) { await p.click(`${ULT} label:has(#rs_proteger)`); await p.fill(`${ULT} #rs_frase`, frase); await p.fill(`${ULT} #rs_frase2`, frase); }
    const [d] = await Promise.all([p.waitForEvent('download'), p.click(`${ULT} [data-accion="descargar"]`)]);
    const archivo = path.join(os.tmpdir(), `orisma-e3-${Date.now()}.json`);
    await d.saveAs(archivo);
    return { archivo, nombre: d.suggestedFilename(), texto: fs.readFileSync(archivo, 'utf8') };
  };
  const elegirArchivo = async (archivo) => { await abrirSeccion('respaldo'); await p.setInputFiles(`${ULT} [data-accion="archivo"]`, archivo); await p.waitForTimeout(400); };

  // ---------------- Protección y recordatorio ----------------
  await caso('E1 · Inicio avisa que nunca se hizo un respaldo en archivo; Respaldo muestra la protección y la copia diaria', async () => {
    await p.waitForSelector('[data-zona="recordatorio"] .banner');
    afirmar((await p.textContent('[data-zona="recordatorio"]')).toLowerCase().includes('respaldo'), 'sin aviso de respaldo');
    await abrirSeccion('respaldo');
    afirmar((await p.textContent(`${ULT} [data-dato="ultimo"]`)).includes('Nunca'), 'último respaldo');
    afirmar(Number((await p.textContent(`${ULT} [data-dato="copias"]`)).trim().split(' ')[0]) >= 1, 'no hay copia automática diaria');
  });

  let simple, protegido;
  await caso('E2 · respaldo sin frase: formato 4 con huella, legible por la app original (trae "datos"); el aviso de Inicio se va', async () => {
    simple = await descargarRespaldo('');
    const r = JSON.parse(simple.texto);
    afirmar(r.version === 4 && /^[0-9a-f]{64}$/.test(r.huella) && Array.isArray(r.datos.clientes) && !r.cifrado, 'formato');
    afirmar(!simple.nombre.includes('protegido'), simple.nombre);
    await cerrar(); await p.goto(BASE + '/index.html#/inicio'); await p.waitForSelector('.panel-hoy');
    await p.waitForTimeout(300);
    afirmar(!(await p.$('[data-zona="recordatorio"] .banner')), 'el aviso sigue');
  });
  await caso('E3 · respaldo con frase: sin datos legibles en el archivo; frases distintas o cortas se rechazan', async () => {
    await abrirSeccion('respaldo');
    await p.click(`${ULT} label:has(#rs_proteger)`); await p.fill(`${ULT} #rs_frase`, '123'); await p.fill(`${ULT} #rs_frase2`, '123');
    await p.click(`${ULT} [data-accion="descargar"]`); await p.waitForTimeout(200);
    afirmar((await ultimoToast()).includes('6 caracteres'), await ultimoToast());
    await p.fill(`${ULT} #rs_frase`, 'frase larga 1'); await p.fill(`${ULT} #rs_frase2`, 'frase larga 2');
    await p.click(`${ULT} [data-accion="descargar"]`); await p.waitForTimeout(200);
    afirmar((await ultimoToast()).includes('no coinciden'), await ultimoToast());
    protegido = await descargarRespaldo('mi frase secreta');
    const r = JSON.parse(protegido.texto);
    afirmar(r.version === 4 && r.cifrado && r.cifrado.alg === 'AES-GCM' && !r.datos && !protegido.texto.includes('Laura'), 'no está cifrado');
    afirmar(protegido.nombre.includes('protegido'), protegido.nombre);
  });
  await caso('E4 · abrir el respaldo protegido: pide la frase; con una equivocada no abre; con la correcta muestra el contenido', async () => {
    await elegirArchivo(protegido.archivo);
    await p.waitForSelector(`${ULT} #rs_abrir`);
    await p.fill(`${ULT} #rs_abrir`, 'otra frase'); await p.click(`${ULT} [data-accion="abrir-frase"]`); await p.waitForTimeout(1500);
    afirmar((await p.textContent(`${ULT} [data-zona="analisis"]`)).includes('frase no es correcta'), 'frase equivocada aceptada');
    await cerrar(); await elegirArchivo(protegido.archivo); await p.waitForSelector(`${ULT} #rs_abrir`);
    await p.fill(`${ULT} #rs_abrir`, 'mi frase secreta'); await p.click(`${ULT} [data-accion="abrir-frase"]`);
    await p.waitForSelector(`${ULT} [data-accion="restaurar"]`);
    const t = await p.textContent(`${ULT} [data-zona="analisis"]`);
    afirmar(t.includes('protegido con frase') && t.includes('Clientes'), t);
  });
  await caso('E5 · un respaldo modificado a mano se rechaza por la huella', async () => {
    const r = JSON.parse(simple.texto); r.datos.clientes[0].nombre = 'Alterado';
    const archivo = path.join(os.tmpdir(), 'orisma-e3-alterado.json'); fs.writeFileSync(archivo, JSON.stringify(r));
    await elegirArchivo(archivo);
    afirmar((await p.textContent(`${ULT} [data-zona="analisis"]`)).includes('huella'), await p.textContent(`${ULT} [data-zona="analisis"]`));
    afirmar(!(await p.$(`${ULT} [data-accion="restaurar"]`)), 'ofrece restaurar');
  });

  // ---------------- Borrado lógico ----------------
  await caso('E6 · eliminar un cliente lo quita de la lista pero queda guardado (eliminado, con fecha y usuario)', async () => {
    await cerrar(); await p.goto(BASE + '/index.html#/clientes'); await p.waitForSelector('#contenido .fila[data-id="c2"]');
    await p.click('#contenido .fila[data-id="c2"]'); await p.click(`${ULT} [data-accion="eliminar"]`); await p.click('#capas [data-accion="si"]');
    await p.waitForTimeout(500);
    afirmar(!(await col('clientes')).some((c) => c.id === 'c2'), 'sigue en la lista');
    const e = (await col('clientes', true)).find((c) => c.id === 'c2');
    afirmar(e && e.estadoRegistro === 'eliminado' && e.eliminacion.fecha && e.eliminacion.por, JSON.stringify(e));
    afirmar((await col('ventas')).some((v) => v.clienteId === 'c2'), 'se perdieron sus ventas');
  });
  await caso('E7 · Ajustes › Elementos eliminados lo muestra y "Recuperar" lo devuelve con todos sus datos', async () => {
    await ajustes();
    afirmar((await p.textContent('[data-resumen="eliminados"]')).includes('1 para recuperar'), await p.textContent('[data-resumen="eliminados"]'));
    await p.click('[data-seccion="eliminados"]'); await p.waitForSelector(`${ULT} [data-recuperar="clientes|c2"]`);
    afirmar((await p.textContent(`${ULT} .hoja-cuerpo`)).includes('Andrés Ruiz'), 'no lo lista');
    await p.click(`${ULT} [data-recuperar="clientes|c2"]`); await p.waitForTimeout(400);
    const c = (await col('clientes')).find((x) => x.id === 'c2');
    afirmar(c && c.estadoRegistro === 'activo' && c.nombre === 'Andrés Ruiz' && !c.eliminacion, JSON.stringify(c));
    afirmar((await p.textContent(`${ULT} .hoja-cuerpo`)).includes('No hay nada eliminado'), 'la lista no se actualizó');
  });
  await caso('E8 · eliminar un gasto: deja de contar en la caja del día y se puede recuperar', async () => {
    const caja = () => p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: s.coleccion('pedidos'), gastos: s.coleccion('gastos') }, a.rangoDia('2026-12-02'), '2026-12-14').gastosTot));
    afirmar(await caja() === 8000, 'caja antes');
    await p.evaluate(() => import('./src/operations/expenses.js').then((m) => m.eliminarGasto('g1', 'duplicado')));
    afirmar(await caja() === 0, 'sigue contando');
    await p.evaluate(() => import('./src/operations/eliminados.js').then((m) => m.recuperarEliminado('gastos', 'g1')));
    afirmar(await caja() === 8000, 'no volvió');
  });

  // ---------------- Historial de cambios ----------------
  await caso('E9 · el historial anota cada cambio con su acción (eliminar, recuperar) y se ve en Ajustes', async () => {
    const a = await auditoria();
    const de = (id) => a.filter((e) => e.registroId === id).map((e) => e.accion).reverse();
    afirmar(JSON.stringify(de('c2')) === '["eliminar","recuperar"]', JSON.stringify(de('c2')));
    afirmar(JSON.stringify(de('g1')) === '["eliminar","recuperar"]', JSON.stringify(de('g1')));
    afirmar(a.find((e) => e.registroId === 'g1' && e.accion === 'eliminar').motivo === 'duplicado', 'sin motivo');
    await abrirSeccion('historial');
    const t = await p.textContent(`${ULT} .hoja-cuerpo`);
    afirmar(t.includes('Eliminó cliente: Andrés Ruiz') && t.includes('Recuperó cliente'), 'historial en pantalla: ' + t.replace(/\s+/g, ' ').slice(0, 400));
    await p.click(`${ULT} [data-entrada="0"]`); await p.waitForSelector(`${ULT} .hoja-cabecera`);
    afirmar((await p.textContent(`${ULT} .hoja-cuerpo`)).includes('estadoRegistro'), 'el detalle no muestra los campos');
  });
  await caso('E10 · "Verificar" confirma el historial intacto; si alguien altera una entrada por fuera, lo detecta', async () => {
    await abrirSeccion('historial');
    await p.click(`${ULT} [data-accion="verificar"]`); await p.waitForSelector(`${ULT} [data-verificacion]`);
    afirmar(await p.$(`${ULT} [data-verificacion="ok"]`), 'no salió intacto');
    await p.evaluate(() => new Promise((ok) => {
      const q = indexedDB.open('orisma');
      q.onsuccess = () => {
        const tx = q.result.transaction('auditoria', 'readwrite'); const st = tx.objectStore('auditoria');
        st.getAll().onsuccess = (e) => { const x = e.target.result[1]; x.motivo = 'cambiado a escondidas'; st.put(x); };
        tx.oncomplete = () => { q.result.close(); ok(); };
      };
    }));
    await abrirSeccion('historial');
    await p.click(`${ULT} [data-accion="verificar"]`); await p.waitForSelector(`${ULT} [data-verificacion]`);
    afirmar(await p.$(`${ULT} [data-verificacion="rota"]`), 'no detectó la alteración');
  });

  // ---------------- Anulación con historial ----------------
  await caso('E11 · anular exige un motivo', async () => {
    await cerrar(); await hoja('venta:ver', { ventaId: 'v1' });
    await p.click(`${ULT} [data-accion="anular"]`); await p.waitForSelector(`${ULT} #motivoAnulacion`);
    afirmar((await p.textContent(`${ULT} .hoja-cuerpo`)).includes('devolución de $ 30.000'), await p.textContent(`${ULT} .hoja-cuerpo`));
    await p.click(`${ULT} [data-accion="si"]`); await p.waitForTimeout(300);
    afirmar(await p.$eval(`${ULT} [data-campo="motivoAnulacion"]`, (c) => c.classList.contains('error')), 'no pidió el motivo');
    afirmar(!(await col('ventas')).find((v) => v.id === 'v1').estadoRegistro.includes('anulado'), 'anuló sin motivo');
  });
  let cajaAntes;
  await caso('E12 · anular: la venta queda anulada (no se borra), el stock vuelve, la deuda desaparece y lo pagado se devuelve hoy', async () => {
    cajaAntes = await p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => ['2026-12-01', '2026-12-03'].map((d) => a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: [], gastos: s.coleccion('gastos') }, a.rangoDia(d), d).neto)));
    await p.fill(`${ULT} #motivoAnulacion`, 'La clienta devolvió el collar');
    await p.click(`${ULT} [data-accion="si"]`); await p.waitForTimeout(500);
    const v = (await col('ventas')).find((x) => x.id === 'v1');
    afirmar(v && v.estadoRegistro === 'anulado' && v.anulacion.motivo === 'La clienta devolvió el collar' && v.anulacion.fecha === hoy, JSON.stringify(v && v.anulacion));
    afirmar((await col('inventario')).find((x) => x.id === 'p1').stock === 11, 'stock');
    const dev = (await col('gastos')).filter((g) => g.tipo === 'devolucion' && g.ventaId === 'v1');
    afirmar(JSON.stringify(dev.map((g) => [g.metodo, g.monto, g.fecha])) === JSON.stringify([['efectivo', 20000, hoy], ['tarjeta', 10000, hoy]]), JSON.stringify(dev));
    const porCobrar = await p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/payments.js')]).then(([s, m]) => m.totalPorCobrar(s.coleccion('ventas'))));
    afirmar(porCobrar === 0, 'por cobrar ' + porCobrar);
  });
  await caso('E13 · la caja de los días pasados no cambia', async () => {
    const despues = await p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => ['2026-12-01', '2026-12-03'].map((d) => a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: [], gastos: s.coleccion('gastos') }, a.rangoDia(d), d).neto)));
    afirmar(JSON.stringify(despues) === JSON.stringify(cajaAntes), `${cajaAntes} → ${despues}`);
  });
  await caso('E14 · la venta anulada se ve marcada en la lista y en su detalle, sin abonar, facturar ni anular otra vez', async () => {
    await cerrar(); await p.goto(BASE + '/index.html#/ventas'); await p.waitForSelector('#contenido .fila[data-id="v1"]');
    afirmar((await p.textContent('#contenido .fila[data-id="v1"]')).includes('Anulada'), 'sin insignia en la lista');
    await p.click('#contenido .fila[data-id="v1"]'); await p.waitForSelector(`${ULT} .banner`);
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Venta anulada') && t.includes('devolvió el collar'), t.slice(0, 200));
    for (const a of ['abonar', 'factura', 'anular']) afirmar(!(await p.$(`${ULT} [data-accion="${a}"]`)), 'sigue el botón ' + a);
    const r = await p.evaluate(() => import('./src/operations/invoices.js').then((m) => m.generarFactura('v1')).then(() => 'ok', (e) => e.message));
    afirmar(r.includes('anulada'), 'facturó una venta anulada: ' + r);
  });
  await caso('E15 · el historial guarda la anulación con su motivo; persiste al recargar', async () => {
    const a = await auditoria();
    const e = a.find((x) => x.registroId === 'v1' && x.accion === 'anular');
    afirmar(e && e.motivo === 'La clienta devolvió el collar', JSON.stringify(e));
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(300);
    const v = (await col('ventas')).find((x) => x.id === 'v1');
    afirmar(v.estadoRegistro === 'anulado', 'no persistió');
  });

  // ---------------- Permisos ----------------
  await caso('E16 · con rol "vendedor": puede vender, pero anular, eliminar o ver el historial se rechazan sin tocar los datos', async () => {
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const intentos = await p.evaluate(async () => {
      const r = {};
      const prueba = async (n, f) => { try { await f(); r[n] = 'ok'; } catch (e) { r[n] = e.message; } };
      await prueba('anular', () => import('./src/operations/sales.js').then((m) => m.anularVenta('v2', 'x')));
      await prueba('eliminar', () => import('./src/operations/clients.js').then((m) => m.eliminarCliente('c1')));
      await prueba('gasto', () => import('./src/operations/expenses.js').then((m) => m.eliminarGasto('g1')));
      await prueba('historial', () => import('./src/operations/historial.js').then((m) => m.historialDeCambios()));
      await prueba('respaldo', () => import('./src/operations/backup.js').then((m) => m.prepararRespaldo()));
      await prueba('abonoCorregir', () => import('./src/operations/credits.js').then((m) => m.eliminarAbono('v2', 'a3')));
      return r;
    });
    for (const [k, msg] of Object.entries(intentos)) afirmar(msg.includes('no tiene permiso'), `${k}: ${msg}`);
    afirmar((await col('ventas')).find((v) => v.id === 'v2').estadoRegistro === 'activo', 'anuló');
    afirmar((await col('clientes')).some((c) => c.id === 'c1'), 'eliminó');
    // Desde la pantalla: el aviso llega al usuario.
    await hoja('venta:anular', { ventaId: 'v2' }); await p.fill(`${ULT} #motivoAnulacion`, 'x'); await p.click(`${ULT} [data-accion="si"]`); await p.waitForTimeout(300);
    const aviso = await ultimoToast();
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(aviso.includes('no tiene permiso'), aviso);
    // E15 recargó la página con una hoja abierta: antes de la corrección de navegación, esta hoja no se cerraba.
    await Promise.race([cerrar(), new Promise((_, no) => setTimeout(() => no(new Error('la hoja no se cerró (historial con contador viejo)')), 3000))]);
    afirmar(!(await p.$('#capas .hoja')), 'quedó una hoja abierta');
  });

  // ---------------- Copias automáticas: recuperación selectiva ----------------
  await caso('E17 · una copia automática trae de vuelta un registro perdido, sin tocar lo demás', async () => {
    // Se simula una pérdida "por fuera" (p. ej. restaurar un respaldo viejo): el cliente c1 desaparece de verdad.
    await p.evaluate(async () => {
      const s = await import('./src/core/state.js'); const db = await import('./src/data/database.js');
      await db.guardarCambios({ colecciones: { clientes: s.coleccionCompleta('clientes').filter((c) => c.id !== 'c1') }, completas: true });
    });
    afirmar(!(await col('clientes', true)).some((c) => c.id === 'c1'), 'no se perdió');
    const otros = (await col('ventas')).length;
    await abrirSeccion('respaldo');
    await p.click(`${ULT} [data-instantanea]`); await p.waitForSelector(`${ULT} [data-recuperar="clientes"][value="c1"]`);
    await p.click(`${ULT} label:has([data-recuperar="clientes"][value="c1"])`);
    await p.click(`${ULT} [data-accion="recuperar"]`); await p.waitForTimeout(500);
    const c = (await col('clientes')).find((x) => x.id === 'c1');
    afirmar(c && c.nombre === 'Laura Gómez', 'no volvió');
    afirmar((await col('ventas')).length === otros, 'cambió otra cosa');
    afirmar((await ultimoToast()).includes('Se recuperó 1 registro') || (await ultimoToast()).includes('Se recuperaron 1'), await ultimoToast());
  });

  await caso('E18 · si se borra la base principal, la base de copias sigue intacta y "Restaurar todo" devuelve los datos', async () => {
    const antes = { clientes: (await col('clientes')).length, ventas: (await col('ventas', true)).length, gastos: (await col('gastos', true)).length };
    await cerrar();
    await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('orisma'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
    await p.evaluate(() => localStorage.clear());
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(500);
    afirmar((await col('ventas')).length === 0, 'la base no quedó vacía');
    await abrirSeccion('respaldo');
    const copias = await p.$$eval(`${ULT} [data-instantanea] .fila-titulo`, (l) => l.map((x) => x.textContent));
    afirmar(copias.length >= 1, 'se perdieron las copias');
    // La copia diaria de hoy se hizo al abrir con los datos de prueba: es la que trae todo de vuelta.
    const indice = copias.findIndex((t) => t.includes('diaria'));
    await p.click(`${ULT} [data-instantanea] >> nth=${indice}`); await p.waitForSelector(`${ULT} [data-accion="restaurar-todo"]`);
    await p.click(`${ULT} [data-accion="restaurar-todo"]`);
    await p.waitForSelector('#capas .dialogo [data-accion="si"]'); await p.click('#capas .dialogo [data-accion="si"]');
    await p.waitForTimeout(800);
    const despues = { clientes: (await col('clientes')).length, ventas: (await col('ventas', true)).length, gastos: (await col('gastos', true)).length };
    afirmar(despues.clientes === antes.clientes && despues.ventas === antes.ventas && despues.gastos === 1, `${JSON.stringify(antes)} → ${JSON.stringify(despues)}`);
  });

  await caso('E19 · sin errores en la página ni diálogos inesperados', async () => { afirmar(p.errores.length === 0 && p.dialogos.length === 0, [...p.errores, ...p.dialogos].join(' | ')); });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

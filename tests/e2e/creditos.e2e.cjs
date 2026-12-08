// Créditos (dic-2026), de extremo a extremo en Chromium: botón "Registrar abono" visible (detalle de la venta,
// factura y deuda del cliente), monto vacío para abonos parciales, y corregir o eliminar un abono registrado.
// Uso: node tests/e2e/creditos.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8843, BASE = `http://localhost:${PUERTO}`;
const servidor = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html';
  fs.readFile(path.join(RAIZ, rel), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPOS[path.extname(rel)] || 'application/octet-stream' }); r.end(d); });
}).listen(PUERTO);

const resultados = [];
async function caso(nombre, fn) {
  const t = Date.now();
  try { await fn(); resultados.push(['OK', nombre, '', Date.now() - t]); } catch (e) { resultados.push(['FALLA', nombre, e.message.split('\n')[0], Date.now() - t]); }
}
const afirmar = (c, m) => { if (!c) throw new Error(m); };
const ULT = '#capas .velo:last-child';
const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const v = (id, total, extra = {}) => ({ id, creadoTs: 1, clienteId: 'c1', clienteNombre: 'Laura Gómez', fecha: '2026-12-01', items: [{ productoId: 'p1', nombre: 'Collar', precio: total, cantidad: 1, costo: 40000 }], sumaItems: total, subtotal: total, impuesto: 0, total, costoTotal: 40000, gananciaEstimada: total - 40000, metodoPago: 'credito', fiado: true, abonos: [], ...extra });
const DATOS = {
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 8 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '3001234567', email: '', direccion: '' }, { id: 'c2', nombre: 'Andrés', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [{ id: 'p1', nombre: 'Collar', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false }],
  cuentas_ventas: [
    v('v1', 90000),
    v('v2', 50000, { fecha: '2026-12-02', folio: 7 }),
    { ...v('v3', 60000), clienteId: 'c2', clienteNombre: 'Andrés' },
    { ...v('v4', 30000), metodoPago: 'efectivo', fiado: false, abonos: [{ id: 'k1', fecha: '2026-12-01', monto: 30000, metodo: 'efectivo' }] },
  ],
  cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.errores = [];
  p.on('pageerror', (e) => p.errores.push(e.message));
  await p.goto(BASE + '/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('orisma'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
  await p.reload(); await p.waitForSelector('.pestanas');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  const hoja = (n, x) => p.evaluate(([a, b]) => import('./src/core/navigation.js').then((m) => m.pedirHoja(a, b)), [n, x]);
  const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
  const venta = (id) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion('ventas').find((q) => q.id === x)), id);
  const saldo = async (id) => { const x = await venta(id); return x.total - x.abonos.reduce((s, a) => s + a.monto, 0); };
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });

  await caso('C1 · detalle de la venta a crédito: botón "Registrar abono" visible que abre el abono', async () => {
    await hoja('venta:ver', { ventaId: 'v1' });
    afirmar(await p.isVisible(`${ULT} [data-accion="abonar"]`), 'no hay botón de abono');
    await p.click(`${ULT} [data-accion="abonar"]`);
    await p.waitForSelector(`${ULT} #ab_monto`);
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('Registrar abono'), 'no abrió el abono');
  });
  await caso('C2 · el monto empieza vacío (muestra lo que falta); vacío no registra nada', async () => {
    afirmar(await p.inputValue(`${ULT} #ab_monto`) === '', 'el monto viene lleno');
    afirmar((await p.textContent(`${ULT} [data-campo="ab_monto"]`)).includes('90.000'), 'no muestra el saldo como referencia');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar(await p.$eval(`${ULT} [data-campo="ab_monto"]`, (c) => c.classList.contains('error')), 'no avisó del monto vacío');
    afirmar((await venta('v1')).abonos.length === 0, 'registró un abono vacío');
  });
  await caso('C3 · abono parcial: 30.000 de 90.000; el aviso dice el saldo y vuelve al detalle de la venta', async () => {
    await p.fill(`${ULT} #ab_monto`, '30000'); await p.click(`${ULT} [data-accion="guardar"]`);
    await p.waitForTimeout(400);
    afirmar(await saldo('v1') === 60000, 'saldo: ' + await saldo('v1'));
    afirmar((await ultimoToast()).includes('Saldo: $ 60.000'), await ultimoToast());
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('Laura Gómez') && await p.isVisible(`${ULT} [data-accion="abonar"]`), 'no volvió al detalle de la venta');
    await cerrar();
  });
  await caso('C4 · "Usar el saldo completo" llena el monto a propósito', async () => {
    await hoja('credito:abono', { ventaId: 'v1' });
    await p.click(`${ULT} [data-accion="saldo-completo"]`);
    afirmar(await p.inputValue(`${ULT} #ab_monto`) === '60000', await p.inputValue(`${ULT} #ab_monto`));
    await cerrar();
  });
  await caso('C5 · el caso del dueño: abono completo por error → se corrige a parcial y el saldo vuelve', async () => {
    await hoja('credito:abono', { ventaId: 'v1' });
    await p.click(`${ULT} [data-accion="saldo-completo"]`); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    afirmar(await saldo('v1') === 0, 'no quedó pagada');
    await cerrar();
    await hoja('credito:abono', { ventaId: 'v1' });
    afirmar(await p.locator(`${ULT} .fila[data-abono]`).count() === 2, 'no se pueden tocar los abonos');
    const id = (await venta('v1')).abonos[1].id;
    await p.click(`${ULT} .fila[data-abono="${id}"]`);
    await p.waitForSelector(`${ULT} #ca_monto`);
    afirmar(await p.inputValue(`${ULT} #ca_monto`) === '60000', 'el monto actual no aparece');
    await p.fill(`${ULT} #ca_monto`, '20000'); await p.fill(`${ULT} #ca_nota`, 'Era parcial');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    const x = await venta('v1');
    afirmar(await saldo('v1') === 40000 && x.abonos[1].monto === 20000 && x.abonos[1].nota === 'Era parcial' && x.abonos[1].corregido === hoy, JSON.stringify(x.abonos));
    afirmar((await ultimoToast()).includes('Abono corregido') && (await p.textContent(`${ULT} .hoja-cabecera`)).includes('Registrar abono'), 'no volvió al abono');
    afirmar((await p.textContent(`${ULT}`)).includes('Corregido el'), 'no se ve que fue corregido');
    await cerrar();
  });
  await caso('C6 · la caja del día del abono usa el monto corregido', async () => {
    const r = await p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([st, ac]) => ac.resumenCaja({ ventas: st.coleccion('ventas'), pedidos: [], gastos: [] }, ac.rangoDia(d), d)), hoy);
    afirmar(r.efectivo === 50000 && r.abonosCred === 50000, JSON.stringify(r));
  });
  await caso('C7 · corregir no permite más de lo que falta por pagar ni 0', async () => {
    const id = (await venta('v1')).abonos[1].id;
    await hoja('credito:abono', { ventaId: 'v1' }); await p.click(`${ULT} .fila[data-abono="${id}"]`); await p.waitForSelector(`${ULT} #ca_monto`);
    await p.fill(`${ULT} #ca_monto`, '70000'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    const msg = await p.textContent(`${ULT} [data-campo="ca_monto"] .mensaje`);
    afirmar(/no puede ser mayor/.test(msg) && msg.includes('60.000'), msg);
    await p.fill(`${ULT} #ca_monto`, '0'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar(/mayor que 0/.test(await p.textContent(`${ULT} [data-campo="ca_monto"] .mensaje`)), 'no avisó del 0');
    afirmar((await venta('v1')).abonos[1].monto === 20000, 'cambió el abono');
    await cerrar();
  });
  await caso('C8 · eliminar un abono (con confirmación): el saldo sube en ese monto', async () => {
    const id = (await venta('v1')).abonos[1].id;
    await hoja('credito:abono', { ventaId: 'v1' }); await p.click(`${ULT} .fila[data-abono="${id}"]`); await p.waitForSelector(`${ULT} #ca_monto`);
    await p.click(`${ULT} [data-accion="eliminar"]`);
    await p.waitForSelector('.dialogo, [role="alertdialog"], [role="dialog"]');
    await p.click('text=Sí, eliminar'); await p.waitForTimeout(400);
    const x = await venta('v1');
    afirmar(x.abonos.length === 1 && await saldo('v1') === 60000, JSON.stringify(x.abonos));
    await cerrar();
  });
  await caso('C9 · deuda del cliente: "Registrar abono" es el botón principal; "Liquidar deuda" sigue disponible', async () => {
    await hoja('creditos:cliente', { clienteId: 'c2' });
    const b = await p.$$eval(`${ULT} .hoja-pie .btn`, (bs) => bs.map((x) => [x.dataset.accion, x.classList.contains('btn-primario')]));
    afirmar(JSON.stringify(b) === JSON.stringify([['volver', false], ['liquidar', false], ['abonar', true]]), JSON.stringify(b));
    afirmar((await p.textContent(`${ULT} .fila[data-venta]`)).includes('Abonar'), 'la fila no dice Abonar');
    await p.click(`${ULT} [data-accion="abonar"]`); await p.waitForSelector(`${ULT} #ab_monto`);
    await p.fill(`${ULT} #ab_monto`, '10000'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    afirmar(await saldo('v3') === 50000, 'saldo v3: ' + await saldo('v3'));
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('Andrés'), 'no volvió a la deuda del cliente');
    await cerrar();
  });
  await caso('C10 · cliente con varias ventas: "Registrar abono" pide tocar la venta; tocarla abre el abono', async () => {
    await hoja('creditos:cliente', { clienteId: 'c1' });
    afirmar(await p.locator(`${ULT} .fila[data-venta]`).count() === 2, 'no son 2 ventas');
    await p.click(`${ULT} [data-accion="abonar"]`); await p.waitForTimeout(200);
    afirmar((await ultimoToast()).includes('Toca la venta'), await ultimoToast());
    await p.click(`${ULT} .fila[data-venta="v2"]`); await p.waitForSelector(`${ULT} #ab_monto`);
    await cerrar();
  });
  await caso('C11 · liquidar deuda sigue funcionando igual', async () => {
    await hoja('creditos:cliente', { clienteId: 'c2' });
    await p.click(`${ULT} [data-accion="liquidar"]`); await p.click(`${ULT} [data-accion="liquidar"]`);
    await p.click('text=Sí, liquidar'); await p.waitForTimeout(400);
    afirmar(await saldo('v3') === 0, 'no liquidó');
    await cerrar();
  });
  await caso('C12 · la factura de una venta a crédito tiene "Registrar abono"; una pagada no', async () => {
    await hoja('factura:ver', { ventaId: 'v2' });
    afirmar(await p.isVisible(`${ULT} [data-accion="abonar"]`) && (await p.textContent(`${ULT} [data-accion="abonar"]`)).includes('50.000'), 'falta el botón en la factura');
    await p.click(`${ULT} [data-accion="abonar"]`); await p.waitForSelector(`${ULT} #ab_monto`);
    await p.fill(`${ULT} #ab_monto`, '50000'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    afirmar(await saldo('v2') === 0 && (await p.textContent(`${ULT} .hoja-cabecera`)).includes('Factura'), 'no volvió a la factura');
    afirmar((await p.textContent(`${ULT} [data-accion="abonar"]`)).includes('Ver o corregir abonos'), 'una factura pagada no deja corregir sus abonos');
    await cerrar();
  });
  await caso('C12b · venta a crédito ya pagada por un abono equivocado: el detalle ofrece "Ver o corregir abonos" y se corrige', async () => {
    await hoja('credito:abono', { ventaId: 'v1' }); await p.click(`${ULT} [data-accion="saldo-completo"]`); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400); await cerrar();
    afirmar(await saldo('v1') === 0, 'no quedó pagada');
    await hoja('venta:ver', { ventaId: 'v1' });
    afirmar((await p.textContent(`${ULT} [data-accion="abonar"]`)).includes('Ver o corregir abonos'), 'el detalle de una venta pagada no da acceso a sus abonos');
    await p.click(`${ULT} [data-accion="abonar"]`); await p.waitForSelector(`${ULT} .fila[data-abono]`);
    const id = (await venta('v1')).abonos.at(-1).id;
    await p.click(`${ULT} .fila[data-abono="${id}"]`); await p.waitForSelector(`${ULT} #ca_monto`);
    await p.fill(`${ULT} #ca_monto`, '10000'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    afirmar(await saldo('v1') === 50000, 'saldo: ' + await saldo('v1'));
    await cerrar();
  });
  await caso('C13 · venta de contado: sin botón de abono y sus pagos no se pueden corregir', async () => {
    await hoja('venta:ver', { ventaId: 'v4' });
    afirmar(await p.locator(`${ULT} [data-accion="abonar"]`).count() === 0, 'venta de contado con botón de abono');
    await cerrar();
    await hoja('credito:abono', { ventaId: 'v4' });
    afirmar(await p.locator(`${ULT} .fila[data-abono]`).count() === 0, 'se pueden tocar los pagos de una venta de contado');
    await cerrar();
  });
  await caso('C14 · teléfono angosto (320 px): botones de la deuda y de la corrección sin desbordes', async () => {
    await p.setViewportSize({ width: 320, height: 640 });
    await hoja('creditos:cliente', { clienteId: 'c1' });
    const a = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('#capas .hoja-pie .btn')].every((x) => x.getBoundingClientRect().right <= 320));
    await cerrar();
    const id = (await venta('v1')).abonos[0].id;
    await hoja('credito:abono', { ventaId: 'v1' }); await p.click(`${ULT} .fila[data-abono="${id}"]`); await p.waitForSelector(`${ULT} #ca_monto`);
    const b = await p.evaluate(() => document.documentElement.scrollWidth <= 320);
    await cerrar(); await p.setViewportSize({ width: 390, height: 844 });
    afirmar(a && b, `deuda ${a}, corrección ${b}`);
  });
  await caso('C15 · sin errores en la app', async () => {
    const anotados = await p.evaluate(() => import('./src/core/errors.js').then((m) => m.erroresRegistrados()));
    afirmar(!anotados.length && !p.errores.length, JSON.stringify(anotados).slice(0, 300) + p.errores.join(' | '));
  });

  await nav.close();
  servidor.close();
  for (const [e, nombre, d, ms] of resultados) console.log(`${e.padEnd(5)} ${nombre} ${d ? '→ ' + d : ''} (${ms} ms)`);
  const ok = resultados.filter((r) => r[0] === 'OK').length;
  console.log(`\n${ok}/${resultados.length} casos correctos`);
  process.exit(ok === resultados.length ? 0 : 1);
})();

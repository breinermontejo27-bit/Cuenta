// Pedidos, encargos y apartados (dic-2026), de extremo a extremo en Chromium: saldo con descuento, factura al entregar
// (como al terminar una venta) y devolución al cancelar que sale de la caja sin restar ganancia.
// Uso: node tests/e2e/pedidos.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8844, BASE = `http://localhost:${PUERTO}`;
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
const item = { productoId: 'p1', nombre: 'Anillo', precio: 100000, cantidad: 1, caracteristicas: '', foto: '', materiales: [], costo: 40000 };
const DATOS = {
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 5 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [{ id: 'p1', nombre: 'Anillo', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 100000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false }],
  cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [],
  cuentas_pedidos: [
    { id: 'q1', tipo: 'pedido', estado: 'pendiente', clienteId: 'c1', clienteNombre: 'Laura Gómez', fechaEntrega: hoy, descuentoPct: 10, anticipo: 0, abonos: [], items: [item], notas: '', creadoTs: 1 },
    { id: 'q2', tipo: 'apartado', estado: 'pendiente', clienteId: 'c1', clienteNombre: 'Laura Gómez', fechaEntrega: '', anticipo: 100000, fechaAnticipo: hoy, abonos: [{ id: 'a1', fecha: hoy, monto: 100000, metodo: 'efectivo', nota: 'Abono inicial' }], items: [item], notas: '', creadoTs: 2 },
    { id: 'q3', tipo: 'encargo', estado: 'pendiente', clienteId: 'c1', clienteNombre: 'Laura Gómez', fechaEntrega: hoy, anticipo: 25000, fechaAnticipo: hoy, abonos: [{ id: 'a2', fecha: hoy, monto: 25000, metodo: 'efectivo', nota: 'Anticipo' }], items: [item], notas: '', creadoTs: 3 },
  ],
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
  const col = (c) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion(x)), c);
  const ir = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(200); };
  const numeros = async () => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([st, ac]) => {
    const datos = { ventas: st.coleccion('ventas'), gastos: st.coleccion('gastos'), inventario: st.coleccion('inventario'), pedidos: st.coleccion('pedidos') };
    const c = ac.resumenCaja(datos, ac.rangoMes(d.slice(0, 7)), d);
    return { ganancia: ac.resumenReportes(datos, 'mes', st.obtenerAjustes(), d).periodo.ganancia, ingresos: c.ingresos, egresos: c.gastosTot, devoluciones: c.devoluciones };
  }), hoy);

  await caso('D1 · pedido con 10 % de descuento: el detalle muestra suma, descuento, total $ 90.000 y saldo $ 90.000', async () => {
    await hoja('pendiente:ver', { pendienteId: 'q1' });
    const t = await p.textContent(ULT);
    afirmar(t.includes('Descuento (10%)') && t.includes('$ 90.000,00') && t.includes('Suma de productos'), t.slice(0, 400));
  });
  await caso('D2 · abonar más del total real ($ 100.000) se rechaza; abonar $ 90.000 deja saldo 0', async () => {
    await p.click(`${ULT} [data-accion="abonar"]`); await p.waitForSelector(`${ULT} #pa_monto`);
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('90.000'), 'el saldo del abono no es 90.000');
    await p.fill(`${ULT} #pa_monto`, '100000'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar(/mayor que el saldo/.test(await p.textContent(`${ULT} [data-campo="pa_monto"] .mensaje`)), 'no avisó que pasa del saldo');
    await p.fill(`${ULT} #pa_monto`, '90000'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    const q = (await col('pedidos')).find((x) => x.id === 'q1');
    afirmar(q.anticipo === 90000, JSON.stringify(q.abonos));
    afirmar(await p.locator(`${ULT} [data-accion="abonar"]`).count() === 0, 'sigue ofreciendo abonar con saldo 0');
  });
  await caso('D3 · entregar el pedido: aparece "Pedido entregado" con "Generar factura"; genera la factura', async () => {
    await p.click(`${ULT} [data-accion="entregar"]`); await p.click(`${ULT} [data-accion="entregar"]`);
    await p.waitForSelector(`${ULT} [data-accion="factura"]`);
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('Pedido entregado'), await p.textContent(`${ULT} .hoja-cabecera`));
    await p.click(`${ULT} [data-accion="factura"]`); await p.waitForTimeout(500);
    const v = (await col('ventas')).find((x) => x.items[0].productoId === 'p1');
    afirmar(v.folio === 5 && v.total === 90000 && v.abonos.reduce((s, a) => s + a.monto, 0) === 90000, JSON.stringify({ folio: v.folio, total: v.total, abonos: v.abonos }));
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('Factura'), 'no abrió la factura');
    await cerrar();
  });
  await caso('D4 · entregar un apartado pagado: "Apartado entregado" y "Listo, sin factura" deja la venta sin factura', async () => {
    await hoja('pendiente:ver', { pendienteId: 'q2' });
    await p.click(`${ULT} [data-accion="entregar"]`);
    await p.waitForSelector(`${ULT} [data-accion="listo"]`);
    afirmar((await p.textContent(`${ULT} .hoja-cabecera`)).includes('Apartado entregado'), 'título');
    await p.click(`${ULT} [data-accion="listo"]`); await p.waitForTimeout(300);
    const ventas = await col('ventas');
    afirmar(ventas.length === 2 && ventas[1].folio === null, JSON.stringify(ventas.map((v) => v.folio)));
    afirmar(!(await p.$('#capas .velo')), 'quedó una hoja abierta');
  });
  let antesCancelar;
  await caso('D5 · cancelar un encargo con anticipo: la devolución sale de la caja y NO resta ganancia', async () => {
    antesCancelar = await numeros();
    await hoja('pendiente:ver', { pendienteId: 'q3' });
    await p.click(`${ULT} [data-accion="cancelar"]`);
    afirmar((await p.textContent(ULT)).includes('no resta ganancia'), 'el aviso no explica la devolución');
    await p.click(`${ULT} [data-accion="si"]`); await p.waitForTimeout(400);
    const despues = await numeros();
    const g = (await col('gastos')).filter((x) => x.tipo === 'devolucion');
    afirmar(g.length === 1 && g[0].monto === 25000 && g[0].fecha === hoy, JSON.stringify(g));
    afirmar(despues.ganancia === antesCancelar.ganancia, `la ganancia cambió: ${antesCancelar.ganancia} → ${despues.ganancia}`);
    afirmar(despues.egresos === antesCancelar.egresos + 25000 && despues.devoluciones === 25000 && despues.ingresos === antesCancelar.ingresos, JSON.stringify([antesCancelar, despues]));
    await cerrar();
  });
  await caso('D6 · la devolución no aparece en Gastos; sí en Reportes › Caja como "Devoluciones de anticipos"', async () => {
    await ir('#/gastos');
    const t = await p.textContent('#contenido');
    afirmar(!t.includes('Devolución por encargo cancelado'), 'la devolución aparece como gasto');
    await ir('#/reportes/caja');
    const c = await p.textContent('#contenido');
    afirmar(c.includes('Devoluciones de anticipos') && c.includes('25.000'), c.slice(0, 400));
    await ir('#/reportes/resumen');
    const r = await p.textContent('#contenido');
    afirmar(r.includes('Devoluciones de anticipos'), 'Resumen no muestra la devolución aparte');
  });
  await caso('D7 · ganancia: solo las dos entregas cuentan (una sola vez cada una)', async () => {
    const n = await numeros();
    afirmar(n.ganancia === (90000 - 40000) + (100000 - 40000), 'ganancia ' + n.ganancia);
  });
  await caso('D8 · comprobante de abono de un pedido con descuento muestra el descuento y el total real', async () => {
    const r = await p.evaluate((d) => import('./src/business/invoicing.js').then((m) => m.comprobanteDeAbono({ id: 'z', tipo: 'pedido', clienteNombre: 'L', items: [{ nombre: 'Anillo', precio: 100000, cantidad: 1 }], descuentoPct: 10, anticipo: 30000, fechaAnticipo: d }, null, 3, d)), hoy);
    await hoja('comprobante:ver', { documento: r });
    const t = await p.textContent(`${ULT} #zonaImpresion`);
    afirmar(t.includes('Descuento (10%)') && t.includes('90.000') && t.includes('60.000'), t.slice(0, 500));
    await cerrar();
  });
  await caso('D9 · sin errores en la app', async () => {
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

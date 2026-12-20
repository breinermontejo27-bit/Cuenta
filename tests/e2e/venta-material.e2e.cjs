// D-85 · Venta de material de extremo a extremo en Chromium: Materiales › lote › «Vender material» (gramos × precio
// por gramo, proveedor al que se le vende y forma de pago); queda como una venta a nombre del proveedor, el dinero
// entra a la caja por su medio o queda por cobrar al proveedor (y se cobra después desde su ficha), los gramos salen
// del lote; anular o devolver la venta devuelve los gramos; permisos, persistencia tras
// recargar y respaldo. Uso: node tests/e2e/venta-material.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8890, BASE = `http://localhost:${PUERTO}`;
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
const DATOS = {
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 1 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }, { id: 'c2', nombre: 'Taller Ruiz', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [], cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.dialogos = []; p.on('dialog', (d) => { p.dialogos.push(d.message()); d.dismiss(); });
  p.errores = []; p.on('pageerror', (e) => p.errores.push(e.message));
  await p.goto(BASE + '/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
  await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
  await p.reload(); await p.waitForSelector('.pestanas');
  await p.waitForTimeout(600);
  const hoy = await p.evaluate(() => import('./src/core/clock.js').then((m) => m.hoy()));
  const hoja = (n, x) => p.evaluate(([a, b]) => import('./src/core/navigation.js').then((m) => m.pedirHoja(a, b)), [n, x]);
  const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
  const col = (c) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion(x)), c);
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });
  const errorDe = (id) => p.evaluate(([u, i]) => { const c = document.querySelector(`${u} [data-campo="${i}"]`); return c && c.classList.contains('error') ? c.querySelector('.mensaje').textContent.trim() : ''; }, [ULT, id]);
  const queda = (loteId) => p.evaluate((id) => Promise.all([import('./src/core/state.js'), import('./src/business/materials-rules.js')]).then(([s, r]) => r.disponibleDe(id, s.coleccion('movimientosMaterial'))), loteId);
  const caja = () => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const r = a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: [], gastos: s.coleccion('gastos') }, a.rangoDia(d), d);
    return { efectivo: r.efectivoCaja, tarjeta: r.tarjetaCaja };
  }), hoy);
  const abrirVender = async (loteId) => {
    await cerrar(); await hoja('lote:detalle', { id: loteId }); await p.waitForSelector(`${ULT} [data-accion="vender"]`);
    await p.click(`${ULT} [data-accion="vender"]`); await p.waitForSelector(`${ULT} #vm_pesoVenta`);
  };
  const medio = (m) => p.click(`${ULT} [data-grupo="medio-venta-material"] [data-valor="${m}"]`);

  // Material con precio de referencia (320.000 por gramo fino) y un lote de 10 g de 18 k que costó 2.000.000.
  const { lote } = await p.evaluate(() => import('./src/operations/materials.js').then(async (o) => {
    const m = await o.guardarMaterial(null, { nombre: 'Oro 18k' });
    await o.registrarPrecioMaterial(m.id, { precio: 320000 });
    return o.comprarMaterial(m.id, { pesoNeto: 10, quilates: 18, leyDeclarada: 750, costo: 2000000, metodo: 'efectivo' });
  }));
  const L = lote.id;
  // Proveedores a los que se les vende el material (uno eliminado no aparece).
  const prov = await p.evaluate(() => import('./src/operations/suppliers.js').then(async (o) => {
    const f = (nombre) => ({ nombre, documento: '', telefono: '', email: '', direccion: '', notas: '' });
    const a = await o.guardarProveedor(null, f('Fundidora Andes')); const b = await o.guardarProveedor(null, f('Metales del Sur'));
    const c = await o.guardarProveedor(null, f('Proveedor viejo')); await o.eliminarProveedor(c.id, 'ya no');
    return { a: a.id, b: b.id, c: c.id };
  }));
  const cajaInicial = await caja();

  await caso('V1 · el lote ofrece «Vender material»; precio por gramo sugerido y la cuenta a la vista', async () => {
    await p.goto(BASE + '/index.html#/materiales'); await p.waitForTimeout(300);
    await abrirVender(L);
    afirmar(await p.inputValue(`${ULT} #vm_precioGramo`) === '240000', 'sugerido ' + await p.inputValue(`${ULT} #vm_precioGramo`));
    await p.fill(`${ULT} #vm_pesoVenta`, '4');
    await p.fill(`${ULT} #vm_precioGramo`, '250000');
    const t = (await p.textContent(`${ULT} [data-cuenta-venta-material]`)).replace(/\s+/g, ' ');
    afirmar(t.includes('4 g × $ 250.000') && t.includes('= $ 1.000.000'), t);
    afirmar(t.includes('Total a cobrar') && t.includes('Costo de esos gramos') && t.includes('800.000') && t.includes('200.000'), t);
    await p.fill(`${ULT} #vm_pesoVenta`, '11');
    afirmar((await p.textContent(`${ULT} [data-cuenta-venta-material]`)).includes('El lote solo tiene 10 g'), 'sin aviso de máximo');
  });

  await caso('V2 · validaciones: proveedor, gramos, máximo del lote y precio; no se guarda nada', async () => {
    await abrirVender(L);
    await p.fill(`${ULT} #vm_pesoVenta`, '4');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar((await ultimoToast()).includes('Elige el proveedor'), 'toast ' + await ultimoToast());
    const opciones = await p.$$eval(`${ULT} #vm_proveedor option`, (o) => o.map((x) => x.textContent));
    afirmar(opciones.join() === 'Elige el proveedor,Fundidora Andes,Metales del Sur', opciones.join());
    await p.selectOption(`${ULT} #vm_proveedor`, prov.a);
    await p.fill(`${ULT} #vm_pesoVenta`, '0');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar((await errorDe('vm_pesoVenta')).includes('gramos'), 'peso 0: ' + await errorDe('vm_pesoVenta'));
    await p.fill(`${ULT} #vm_pesoVenta`, '10.5');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar((await errorDe('vm_pesoVenta')).includes('no tiene tantos'), 'máximo: ' + await errorDe('vm_pesoVenta'));
    await p.fill(`${ULT} #vm_pesoVenta`, '2');
    await p.fill(`${ULT} #vm_precioGramo`, '0');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar((await errorDe('vm_precioGramo')).includes('precio por gramo'), 'precio: ' + await errorDe('vm_precioGramo'));
    afirmar((await col('ventas')).length === 0 && await queda(L) === 10, 'se guardó algo');
  });

  let v1;
  await caso('V3 · vender 4 g en efectivo: venta, dinero en la caja, gramos fuera del lote', async () => {
    await abrirVender(L);
    await p.selectOption(`${ULT} #vm_proveedor`, prov.a);
    await p.fill(`${ULT} #vm_pesoVenta`, '4');
    await p.fill(`${ULT} #vm_precioGramo`, '250000');
    await p.click(`${ULT} [data-accion="guardar"]`);
    await p.waitForFunction(() => document.querySelectorAll('#capas .velo').length === 1 && !document.querySelector('#vm_pesoVenta'));
    await p.waitForTimeout(400);
    const ventas = await col('ventas');
    afirmar(ventas.length === 1, 'ventas ' + ventas.length);
    v1 = ventas[0];
    afirmar(v1.total === 1000000 && v1.gananciaEstimada === 200000 && v1.clienteNombre === 'Fundidora Andes' && v1.proveedorId === prov.a && v1.clienteId === '' && !v1.fiado, JSON.stringify([v1.total, v1.gananciaEstimada, v1.fiado]));
    afirmar(v1.items[0].nombre === 'Oro 18k · 4 g (ORO-0001)' && v1.items[0].lote.loteId === L && v1.items[0].lote.peso === 4, JSON.stringify(v1.items[0]));
    afirmar(await queda(L) === 6, 'queda ' + await queda(L));
    const mov = (await col('movimientosMaterial')).find((m) => m.destino && m.destino.id === v1.id);
    afirmar(mov && mov.tipo === 'salida' && mov.peso === 4 && mov.destino.tipo === 'venta', JSON.stringify(mov));
    const c = await caja();
    afirmar(c.efectivo - cajaInicial.efectivo === 1000000, JSON.stringify([cajaInicial, c]));
    // Se abre el detalle de la venta (para imprimir la factura si se quiere).
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Oro 18k · 4 g (ORO-0001)'), t.slice(0, 200));
    afirmar((await ultimoToast()).includes('Quedan 6 g'), await ultimoToast());
  });

  let v2;
  await caso('V4 · tarjeta / transferencia; validaciones por dentro; el cliente no queda con la venta', async () => {
    const antes = await caja();
    await abrirVender(L);
    const medios = await p.$$eval(`${ULT} [data-grupo="medio-venta-material"] button`, (b) => b.map((x) => x.dataset.valor));
    afirmar(medios.join() === 'efectivo,tarjeta,credito', medios.join());
    await p.selectOption(`${ULT} #vm_proveedor`, prov.b);
    await p.fill(`${ULT} #vm_pesoVenta`, '1');
    await p.fill(`${ULT} #vm_precioGramo`, '230000');
    await medio('tarjeta');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForFunction(() => !document.querySelector('#vm_pesoVenta')); await p.waitForTimeout(300);
    v2 = (await col('ventas'))[1];
    afirmar(v2.metodoPago === 'tarjeta' && v2.abonos[0].metodo === 'tarjeta' && v2.total === 230000 && v2.clienteNombre === 'Metales del Sur', JSON.stringify(v2.abonos));
    const c = await caja();
    afirmar(c.tarjeta - antes.tarjeta === 230000 && c.efectivo === antes.efectivo, JSON.stringify([antes, c]));
    afirmar(await queda(L) === 5, 'queda ' + await queda(L));
    // Por dentro: a crédito, sin proveedor o con uno eliminado, no se vende.
    const msgs = await p.evaluate(([l, pv]) => import('./src/operations/sales.js').then(async (o) => {
      const intento = (d) => o.venderMaterial(l, { peso: 1, precioGramo: 1000, medio: 'efectivo', ...d }).then(() => 'vendió', (e) => e.message);
      return [await intento({ proveedorId: pv.a, medio: 'mixto' }), await intento({}), await intento({ proveedorId: pv.c }), await intento({ proveedorId: 'c1' })];
    }), [L, prov]);
    afirmar(!msgs.includes('vendió') && await queda(L) === 5, msgs.join(' | '));
    // La venta no aparece en el historial ni en las deudas de ningún cliente.
    const deCliente = await p.evaluate(() => import('./src/core/state.js').then((s) => s.coleccion('ventas').filter((v) => v.clienteId === 'c1').length));
    afirmar(deCliente === 0, 'ventas del cliente ' + deCliente);
  });

  let v3;
  const flujo = () => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js'), import('./src/business/payments.js')]).then(([st, a, pg]) => {
    const f = a.flujo({ ventas: st.coleccion('ventas'), pedidos: [], gastos: st.coleccion('gastos') }, d);
    return { porCredito: f.porCredito, porProveedores: f.porProveedores, porCobrar: f.porCobrar, clientes: pg.totalPorCobrar(st.coleccion('ventas')) };
  }), hoy);
  await caso('V4b · paga después: queda por cobrar al proveedor y se cobra desde su ficha', async () => {
    const antes = await caja();
    await abrirVender(L);
    await p.selectOption(`${ULT} #vm_proveedor`, prov.b);
    await p.fill(`${ULT} #vm_pesoVenta`, '2');
    await p.fill(`${ULT} #vm_precioGramo`, '240000');
    afirmar(!(await p.isVisible(`${ULT} #vm_abonoIni`)), 'abono visible sin elegir después');
    await medio('credito');
    await p.fill(`${ULT} #vm_abonoIni`, '100000');
    afirmar((await p.textContent(`${ULT} [data-pendiente-proveedor]`)).includes('380.000'), await p.textContent(`${ULT} [data-pendiente-proveedor]`));
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForFunction(() => !document.querySelector('#vm_pesoVenta')); await p.waitForTimeout(300);
    afirmar((await ultimoToast()).includes('te debe $ 380.000'), await ultimoToast());
    v3 = (await col('ventas'))[2];
    afirmar(v3.fiado && v3.total === 480000 && v3.proveedorId === prov.b && v3.abonos.length === 1 && v3.abonos[0].monto === 100000 && v3.abonos[0].metodo === 'efectivo', JSON.stringify(v3.abonos));
    let c = await caja();
    afirmar(c.efectivo - antes.efectivo === 100000, JSON.stringify([antes, c]));
    let f = await flujo();
    afirmar(f.porProveedores === 380000 && f.porCredito === 0 && f.clientes === 0 && f.porCobrar === 380000, JSON.stringify(f));
    afirmar(await queda(L) === 3, 'queda ' + await queda(L));
    // Flujo: línea aparte.
    await cerrar(); await p.goto(BASE + '/index.html#/reportes/flujo'); await p.waitForTimeout(400);
    const tf = (await p.textContent('#contenido')).replace(/\s+/g, ' ');
    afirmar(tf.includes('Proveedores (material vendido)$ 380.000,00'), tf.slice(0, 400));
    // Lista de proveedores y su ficha.
    await p.goto(BASE + '/index.html#/proveedores/lista'); await p.waitForTimeout(400);
    afirmar((await p.textContent('#contenido')).includes('Te debe $ 380.000,00 por material'), (await p.textContent('#contenido')).slice(0, 300));
    await hoja('proveedor:ver', { id: prov.b }); await p.waitForSelector(`${ULT} [data-vendida]`);
    const th = (await p.textContent(`${ULT} .hoja`)).replace(/\s+/g, ' ');
    afirmar(th.includes('Te debe $ 380.000') && th.includes('Material que le vendiste') && th.includes('Pagado'), th.slice(0, 500));
    // Cobrar el resto con tarjeta desde la ficha.
    await p.click(`${ULT} [data-vendida="${v3.id}"]`); await p.waitForSelector(`${ULT} #ab_monto`);
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="tarjeta"]`);
    await p.fill(`${ULT} #ab_monto`, '380000');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(600);
    f = await flujo(); c = await caja();
    afirmar(f.porProveedores === 0 && f.porCobrar === 0, JSON.stringify(f));
    afirmar(c.tarjeta - antes.tarjeta === 380000 && c.efectivo - antes.efectivo === 100000, JSON.stringify([antes, c]));
    await cerrar();
  });

  await caso('V5 · un vendedor no puede vender material (los gramos salen de un lote)', async () => {
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const msg = await p.evaluate(([id, pv]) => import('./src/operations/sales.js').then((o) => o.venderMaterial(id, { proveedorId: pv, peso: 1, precioGramo: 1000, medio: 'efectivo' }).then(() => 'vendió', (e) => e.message)), [L, prov.a]);
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(msg !== 'vendió' && await queda(L) === 3, msg);
  });

  await caso('V6 · anular la venta devuelve los gramos al lote y el dinero sale como devolución', async () => {
    const antes = await caja();
    const r = await p.evaluate((id) => import('./src/operations/sales.js').then((o) => o.anularVenta(id, 'Se arrepintió').then((x) => x.devoluciones.map((g) => `${g.metodo}:${g.monto}`).join(), (e) => 'error ' + e.message)), v1.id);
    afirmar(r === 'efectivo:1000000', r);
    afirmar(await queda(L) === 7, 'queda ' + await queda(L));
    const mov = (await col('movimientosMaterial')).filter((m) => m.destino && m.destino.id === v1.id).map((m) => `${m.tipo}:${m.peso}`).join();
    afirmar(mov === 'salida:4,entrada:4', mov);
    const c = await caja();
    afirmar(antes.efectivo - c.efectivo === 1000000, JSON.stringify([antes, c]));
  });

  await caso('V7 · devolver la venta con tarjeta devuelve sus gramos', async () => {
    const r = await p.evaluate((id) => import('./src/operations/sales.js').then((o) => o.devolverVenta(id, { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'No le sirvió' }).then((x) => x.gastos.map((g) => `${g.metodo}:${g.monto}`).join(), (e) => 'error ' + e.message)), v2.id);
    afirmar(r === 'tarjeta:230000', r);
    afirmar(await queda(L) === 8, 'queda ' + await queda(L));
  });

  await caso('V8 · vender todo deja el lote agotado y sin el botón de vender', async () => {
    const r = await p.evaluate(([id, pv]) => import('./src/operations/sales.js').then((o) => o.venderMaterial(id, { proveedorId: pv, peso: 8, precioGramo: 240000, medio: 'efectivo' })), [L, prov.a]);
    afirmar(r.queda === 0, JSON.stringify(r.queda));
    afirmar((await col('lotes')).find((l) => l.id === L).estado === 'agotado', 'no agotado');
    await cerrar(); await hoja('lote:detalle', { id: L }); await p.waitForSelector(`${ULT} [data-accion="mover"]`);
    afirmar(!(await p.$(`${ULT} [data-accion="vender"]`)), 'sigue el botón vender');
    const t = await p.textContent(`${ULT} [data-zona="movimientos-lote"]`);
    afirmar(t.includes('Venta de material · Fundidora Andes'), t.slice(0, 300));
    await cerrar();
  });

  await caso('V9 · tras recargar y en el respaldo la venta conserva su vínculo con el lote', async () => {
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(500);
    const ventas = await col('ventas');
    afirmar(ventas.length === 4 && ventas.every((v) => v.items[0].lote && v.items[0].lote.loteId === L && v.proveedorId), JSON.stringify(ventas.map((v) => [v.proveedorId, v.items[0].lote])));
    afirmar(await queda(L) === 0, 'queda ' + await queda(L));
    const r = await p.evaluate(() => import('./src/operations/backup.js').then(async (b) => {
      const { texto } = await b.prepararRespaldo(); const a = await b.analizarRespaldo(texto);
      return { ok: a.ok, errores: a.errores, lote: a.ok && a.datos.colecciones.ventas[0].items[0].lote, proveedorId: a.ok && a.datos.colecciones.ventas[0].proveedorId };
    }));
    afirmar(r.ok && r.lote && r.lote.peso === 4 && r.proveedorId === prov.a, JSON.stringify(r));
  });

  await caso('V10 · sin errores en la página ni diálogos inesperados', async () => {
    afirmar(!p.errores.length, p.errores.join(' | '));
    afirmar(!p.dialogos.length, p.dialogos.join(' | '));
  });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

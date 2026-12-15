// Etapa 4 (modernización: reglas de negocio), de extremo a extremo en Chromium:
// devolución total o parcial de una venta (RF-N10), descuento del pendiente creado en el asistente (D4-03) y número fijo
// del comprobante de abono (D4-07); para la devolución: validaciones, contado, crédito (primero baja la deuda), pago mixto,
// caja de días pasados intacta, reportes del mes, permisos e historial; código del producto con búsqueda (RF-N11) e
// historial comercial del cliente (RF-N13).
// Uso: node tests/e2e/etapa4.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8848, BASE = `http://localhost:${PUERTO}`;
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
const linea = (id, nombre, precio, cantidad, costo) => ({ productoId: id, nombre, precio, cantidad, costo, caracteristicas: '', foto: '', materiales: [] });
const venta = (x) => ({ sumaItems: x.total, subtotal: x.total, impuesto: 0, descuentoTipo: 'monto', descuentoPct: 0, descuentoMonto: 0, notas: '', ...x });
const DATOS = {
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 8 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '3001234567', email: '', direccion: '' }, { id: 'c2', nombre: 'Andrés Ruiz', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [
    { id: 'p1', nombre: 'Collar', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false },
    { id: 'p2', nombre: 'Aretes', categoria: '', descripcion: '', costo: 10000, margen: 0, precio: 30000, stock: 5, foto: '', stockMinimo: '', sinAlerta: false },
  ],
  cuentas_ventas: [
    // A crédito: debe 120.000; pagó 50.000 en efectivo y 10.000 con tarjeta.
    venta({ id: 'v1', creadoTs: 1, clienteId: 'c1', clienteNombre: 'Laura Gómez', fecha: '2026-12-01', items: [linea('p1', 'Collar', 90000, 2, 40000)], total: 180000, costoTotal: 80000, gananciaEstimada: 100000, metodoPago: 'credito', fiado: true, abonos: [{ id: 'a1', fecha: '2026-12-01', monto: 50000, metodo: 'efectivo' }, { id: 'a2', fecha: '2026-12-03', monto: 10000, metodo: 'tarjeta' }] }),
    // De contado en efectivo.
    venta({ id: 'v2', creadoTs: 2, clienteId: 'c2', clienteNombre: 'Andrés Ruiz', fecha: '2026-12-02', items: [linea('p2', 'Aretes', 30000, 2, 10000)], total: 60000, costoTotal: 20000, gananciaEstimada: 40000, metodoPago: 'efectivo', fiado: false, abonos: [{ id: 'a3', fecha: '2026-12-02', monto: 60000, metodo: 'efectivo' }] }),
    // Pago mixto (mitad y mitad), con factura.
    venta({ id: 'v3', creadoTs: 3, folio: 7, clienteId: 'c2', clienteNombre: 'Andrés Ruiz', fecha: '2026-12-02', items: [linea('p1', 'Collar', 90000, 1, 40000), linea('p2', 'Aretes', 30000, 1, 10000)], total: 120000, costoTotal: 50000, gananciaEstimada: 70000, metodoPago: 'mixto', fiado: false, abonos: [{ id: 'a4', fecha: '2026-12-02', monto: 60000, metodo: 'efectivo' }, { id: 'a5', fecha: '2026-12-02', monto: 60000, metodo: 'tarjeta' }] }),
  ],
  cuentas_gastos: [{ id: 'g1', fecha: '2026-12-02', descripcion: 'Taxi', monto: 8000, categoria: 'Transporte', tipo: 'general', metodo: 'efectivo' }],
  cuentas_movimientos: [], cuentas_pedidos: [],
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
  const vta = async (id) => (await col('ventas')).find((v) => v.id === id);
  const stock = async (id) => (await col('inventario')).find((x) => x.id === id).stock;
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });
  const saldo = (id) => p.evaluate((x) => Promise.all([import('./src/core/state.js'), import('./src/business/payments.js')]).then(([s, pg]) => pg.saldoVenta(s.coleccion('ventas').find((v) => v.id === x))), id);
  const caja = (dia) => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const r = a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: [], gastos: s.coleccion('gastos') }, a.rangoDia(d), d);
    return { efectivo: r.efectivo, tarjeta: r.tarjeta, gastosTot: r.gastosTot, neto: r.neto };
  }), dia);
  const resultadosMes = () => p.evaluate((h) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const e = a.estadoDeResultados({ ventas: s.coleccion('ventas'), gastos: s.coleccion('gastos'), inventario: s.coleccion('inventario'), pedidos: [] }, h.slice(0, 7), s.ajustes ? s.ajustes() : {}, h);
    return { ventas: e.actual.ventas, costo: e.actual.costo, bruta: e.actual.utilidadBruta, neta: e.actual.utilidadNeta, numero: e.numeroVentas };
  }), hoy);
  const abrirDevolucionDesdeDetalle = async (id) => {
    await cerrar(); await hoja('venta:ver', { ventaId: id });
    await p.click(`${ULT} [data-accion="devolver"]`);
    await p.waitForSelector(`${ULT} #motivoDevolucion`);
  };
  const devolver = async (cantidades, motivo) => {
    for (const [i, n] of Object.entries(cantidades)) await p.fill(`${ULT} #dv_${i}`, String(n));
    await p.fill(`${ULT} #motivoDevolucion`, motivo);
    const resumen = await p.textContent(`${ULT} [data-zona="resumen"]`);
    await p.click(`${ULT} [data-accion="devolver"]`);
    await p.waitForTimeout(400);
    return resumen;
  };
  const pasados = ['2026-12-01', '2026-12-02', '2026-12-03'].filter((d) => d !== hoy);
  const cajasPasadas = () => Promise.all(pasados.map(caja));

  const cajaAntes = await cajasPasadas();
  const mesAntes = await resultadosMes();

  await caso('D1 · el detalle de una venta muestra "Devolver productos" y "Anular venta"; la hoja lista lo vendido', async () => {
    await hoja('venta:ver', { ventaId: 'v2' });
    afirmar(await p.$(`${ULT} [data-accion="devolver"]`), 'sin botón Devolver');
    afirmar(await p.$(`${ULT} [data-accion="anular"]`), 'sin botón Anular');
    await abrirDevolucionDesdeDetalle('v2');
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Aretes') && t.includes('vendidas 2'), t.slice(0, 300));
  });

  await caso('D2 · sin unidades, con más de las vendidas o sin motivo no devuelve nada', async () => {
    await p.fill(`${ULT} #motivoDevolucion`, 'x'); await p.click(`${ULT} [data-accion="devolver"]`); await p.waitForTimeout(200);
    afirmar(!(await p.$eval(`${ULT} #devolucionCantidad-error`, (e) => e.hidden)), 'no avisó sin unidades');
    await p.fill(`${ULT} #dv_0`, '3'); await p.click(`${ULT} [data-accion="devolver"]`); await p.waitForTimeout(200);
    afirmar(!(await p.$eval(`${ULT} #devolucionCantidad-error`, (e) => e.hidden)), 'aceptó 3 de 2');
    await p.fill(`${ULT} #dv_0`, '1'); await p.fill(`${ULT} #motivoDevolucion`, ''); await p.click(`${ULT} [data-accion="devolver"]`); await p.waitForTimeout(200);
    afirmar(await p.$(`${ULT} #motivoDevolucion`), 'se cerró sin motivo');
    afirmar(!((await vta('v2')).devoluciones || []).length && (await stock('p2')) === 5, 'cambió los datos');
  });

  await caso('D3 · contado, devolución parcial: vuelve 1 unidad, salen $30.000 en efectivo hoy y la venta queda con su devolución', async () => {
    const res = await devolver({ 0: 1 }, 'No le gustó el color');
    afirmar(res.includes('30.000') && res.toLowerCase().includes('efectivo'), 'vista previa: ' + res);
    afirmar((await ultimoToast()).includes('Devolución registrada'), await ultimoToast());
    afirmar(!(await p.$(`${ULT} #motivoDevolucion`)), 'la hoja sigue abierta');
    const v = await vta('v2');
    afirmar(v.devoluciones.length === 1 && v.devoluciones[0].valor === 30000 && v.devoluciones[0].costo === 10000 && v.devoluciones[0].fecha === hoy, JSON.stringify(v.devoluciones));
    afirmar(v.estadoRegistro === 'activo' && v.total === 60000, 'la venta original cambió');
    afirmar((await stock('p2')) === 6, 'stock ' + (await stock('p2')));
    const g = (await col('gastos')).filter((x) => x.tipo === 'devolucion' && x.ventaId === 'v2');
    afirmar(g.length === 1 && g[0].monto === 30000 && g[0].metodo === 'efectivo' && g[0].fecha === hoy, JSON.stringify(g));
  });

  await caso('D4 · crédito: devolver 1 collar ($90.000) solo baja la deuda (120.000 → 30.000); no sale dinero', async () => {
    await abrirDevolucionDesdeDetalle('v1');
    const res = await devolver({ 0: 1 }, 'Se arrepintió');
    afirmar(res.includes('Baja la deuda') && !res.includes('Se devuelve'), 'vista previa: ' + res);
    afirmar((await saldo('v1')) === 30000, 'saldo ' + (await saldo('v1')));
    afirmar(!(await col('gastos')).some((g) => g.ventaId === 'v1'), 'creó un gasto');
    afirmar((await stock('p1')) === 11, 'stock');
  });

  await caso('D5 · crédito, el resto: baja los $30.000 que debía y devuelve $60.000 por donde entraron (50.000 efectivo, 10.000 tarjeta)', async () => {
    await abrirDevolucionDesdeDetalle('v1');
    await devolver({ 0: 1 }, 'Se arrepintió del segundo');
    const d = (await vta('v1')).devoluciones[1];
    afirmar(d.aDeuda === 30000 && d.reembolso.efectivo === 50000 && d.reembolso.tarjeta === 10000, JSON.stringify(d));
    afirmar((await saldo('v1')) === 0, 'saldo');
    const g = (await col('gastos')).filter((x) => x.ventaId === 'v1');
    afirmar(g.length === 2 && g.every((x) => x.tipo === 'devolucion' && x.fecha === hoy) && g.reduce((s, x) => s + x.monto, 0) === 60000, JSON.stringify(g));
  });

  await caso('D6 · venta totalmente devuelta: sin "Devolver" ni "Anular", con la lista de devoluciones; la lista dice "Devuelta"', async () => {
    await cerrar(); await hoja('venta:ver', { ventaId: 'v1' });
    afirmar(!(await p.$(`${ULT} [data-accion="devolver"]`)) && !(await p.$(`${ULT} [data-accion="anular"]`)), 'quedan botones');
    const z = await p.textContent(`${ULT} [data-zona="devoluciones"]`);
    afirmar(z.includes('Se arrepintió') && z.includes('Bajó la deuda'), z);
    await cerrar(); await p.goto(BASE + '/index.html#/ventas'); await p.waitForTimeout(500);
    const t = await p.textContent('main');
    afirmar(t.includes('Devuelta') && t.includes('Devolución'), 'insignias: ' + t.slice(0, 400));
  });

  await caso('D7 · desde la factura (pago mixto): se devuelve todo, mitad efectivo y mitad tarjeta', async () => {
    await cerrar(); await hoja('factura:ver', { ventaId: 'v3' });
    await p.click(`${ULT} [data-accion="devolver"]`); await p.waitForSelector(`${ULT} #motivoDevolucion`);
    await devolver({ 0: 1, 1: 1 }, 'Defecto de fábrica');
    const d = (await vta('v3')).devoluciones[0];
    afirmar(d.valor === 120000 && d.costo === 50000 && d.reembolso.efectivo === 60000 && d.reembolso.tarjeta === 60000 && d.aDeuda === 0, JSON.stringify(d));
    await hoja('factura:ver', { ventaId: 'v3' });
    afirmar((await p.textContent(`${ULT} [data-zona="devoluciones"]`)).includes('Defecto'), 'la factura no muestra la devolución');
  });

  await caso('D8 · la caja de los días pasados no cambia; la de hoy registra lo que salió', async () => {
    afirmar(JSON.stringify(await cajasPasadas()) === JSON.stringify(cajaAntes), 'cambió un día pasado');
    const c = await caja(hoy);
    afirmar(c.gastosTot === 30000 + 60000 + 120000, JSON.stringify(c));
  });

  await caso('D9 · reportes del mes: las ventas, el costo y la ganancia bajan por lo devuelto; el número de ventas no', async () => {
    const m = await resultadosMes();
    const valor = 30000 + 180000 + 120000, costo = 10000 + 80000 + 50000;
    afirmar(mesAntes.ventas - m.ventas === valor, `ventas ${mesAntes.ventas} → ${m.ventas}`);
    afirmar(mesAntes.costo - m.costo === costo, `costo ${mesAntes.costo} → ${m.costo}`);
    afirmar(mesAntes.bruta - m.bruta === valor - costo, 'utilidad bruta');
    afirmar(mesAntes.neta - m.neta === valor - costo, 'la devolución de dinero se contó como gasto operativo');
    afirmar(m.numero === mesAntes.numero, `número de ventas ${mesAntes.numero} → ${m.numero}`);
  });

  await caso('D10 · una venta con devoluciones ya no se puede anular', async () => {
    const msg = await p.evaluate(() => import('./src/operations/sales.js').then((m) => m.anularVenta('v2', 'x')).then(() => 'anuló', (e) => e.message));
    afirmar(msg !== 'anuló' && (await vta('v2')).estadoRegistro === 'activo', msg);
  });

  await caso('D11 · con rol "vendedor" la devolución se rechaza sin tocar los datos', async () => {
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const msg = await p.evaluate(() => import('./src/operations/sales.js').then((m) => m.devolverVenta('v2', { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'x' })).then(() => 'devolvió', (e) => e.message));
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(msg.includes('no tiene permiso'), msg);
    afirmar((await vta('v2')).devoluciones.length === 1 && (await stock('p2')) === 7, 'cambió los datos');
  });

  await caso('D12 · todo persiste al recargar y el historial guarda cada devolución con su motivo', async () => {
    await cerrar(); await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(500);
    afirmar((await vta('v1')).devoluciones.length === 2 && (await vta('v3')).devoluciones.length === 1 && (await stock('p1')) === 13, 'no persistió');
    const a = await p.evaluate(() => import('./src/data/database.js').then((m) => m.listarAuditoria({ limite: 1000 })));
    const deVentas = a.filter((x) => x.coleccion === 'ventas' && ['v1', 'v2', 'v3'].includes(x.registroId));
    afirmar(deVentas.length >= 4 && deVentas.some((x) => (x.motivo || '').includes('Defecto')), JSON.stringify(deVentas.map((x) => [x.registroId, x.accion, x.motivo])));
  });

  // ---------------- D4-03 y D4-07 (decisiones del dueño) ----------------
  let pedidoId;
  await caso('D13 · D4-03: un pedido creado desde el asistente con 20 % de descuento guarda el descuento y su saldo lo refleja', async () => {
    await cerrar(); await hoja('venta:nueva', {});
    await p.click(`${ULT} .fila[data-cliente="c2"]`);
    await p.type(`${ULT} #w_producto`, 'Coll'); await p.click(`${ULT} [data-producto="p1"]`);
    await p.fill(`${ULT} #w_descuento`, '20'); await p.dispatchEvent(`${ULT} #w_descuento`, 'change');
    await p.click(`${ULT} [data-grupo="tipo-op"] [data-valor="pedido"]`);
    await p.fill(`${ULT} #op_anticipo`, '10000'); await p.click(`${ULT} [data-grupo="op-medio"] [data-valor="efectivo"]`);
    await p.click(`${ULT} [data-accion="guardar"]`);
    await p.waitForFunction(() => !document.querySelector('#capas .velo'), null, { timeout: 5000 });
    const ped = (await col('pedidos')).find((x) => x.clienteId === 'c2');
    afirmar(ped && ped.descuentoPct === 20, JSON.stringify(ped && { d: ped.descuentoPct }));
    pedidoId = ped.id;
    const total = await p.evaluate((x) => import('./src/business/orders-rules.js').then((m) => m.totalPendiente(x, 0)), ped);
    afirmar(total === 72000, 'total ' + total);
  });

  await caso('D14 · D4-07: el comprobante de abono conserva su número al reabrirlo; un abono nuevo recibe el siguiente', async () => {
    const abrirComprobante = async () => {
      await cerrar(); await hoja('pendiente:ver', { pendienteId: pedidoId });
      await p.click(`${ULT} [data-accion="comprobante"]`); await p.waitForSelector('#capas .documento');
      return p.evaluate(() => import('./src/core/state.js').then((m) => m.obtenerAjustes().siguienteComprobante));
    };
    const numeroDelDocumento = () => p.textContent('#capas .documento');
    const c1 = await abrirComprobante(); const t1 = await numeroDelDocumento();
    const c2 = await abrirComprobante(); const t2 = await numeroDelDocumento();
    afirmar(c2 === c1 && t1 === t2, `contador ${c1} → ${c2}`);
    const ped = (await col('pedidos')).find((x) => x.id === pedidoId);
    const n1 = ped.abonos[ped.abonos.length - 1].comprobante;
    afirmar(n1 === c1 - 1, 'número guardado ' + n1);
    await p.evaluate((a) => import('./src/operations/orders.js').then((m) => m.abonar(a.id, { monto: '5000', metodo: 'tarjeta', fecha: a.hoy }, String)), { id: pedidoId, hoy });
    const c3 = await abrirComprobante();
    const ped2 = (await col('pedidos')).find((x) => x.id === pedidoId);
    afirmar(c3 === c1 + 1 && ped2.abonos.map((a) => a.comprobante).join(',') === `${n1},${n1 + 1}`, JSON.stringify(ped2.abonos));
    await cerrar();
  });

  // ---------------- RF-N11 · código o referencia del producto ----------------
  await caso('D15 · código del producto: se guarda desde el formulario, no se repite y se busca en Inventario y al vender', async () => {
    await cerrar(); await p.goto(BASE + '/index.html#/inventario'); await p.waitForTimeout(400);
    await p.click('#contenido .fila[data-id="p1"]'); await p.waitForSelector(`${ULT} #f_codigo`);
    await p.fill(`${ULT} #f_codigo`, ' COL-01 '); await p.click(`${ULT} [data-accion="guardar"]`);
    await p.waitForFunction(() => !document.querySelector('#capas .velo'), null, { timeout: 5000 });
    afirmar((await col('inventario')).find((x) => x.id === 'p1').codigo === 'COL-01', 'no guardó el código');
    await p.click('#contenido .fila[data-id="p2"]'); await p.waitForSelector(`${ULT} #f_codigo`);
    await p.fill(`${ULT} #f_codigo`, 'col-01'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar((await p.textContent(`${ULT} #f_codigo-error`)).includes('otro producto'), 'aceptó un código repetido');
    afirmar(!(await col('inventario')).find((x) => x.id === 'p2').codigo, 'guardó el repetido');
    await cerrar();
    const lista = await p.evaluate(() => import('./src/business/inventory-rules.js').then((m) => import('./src/core/state.js').then((s) => m.buscarProductos(s.coleccion('inventario'), 'col-01').map((x) => x.id))));
    afirmar(lista.join() === 'p1', lista.join());
    await p.fill('#campoBuscar', 'col-01'); await p.waitForTimeout(500);
    const t = await p.textContent('#contenido');
    afirmar(t.includes('Collar') && t.includes('Ref. COL-01') && !t.includes('Aretes'), 'lista: ' + t.slice(0, 200));
    await p.fill('#campoBuscar', ''); await p.waitForTimeout(200);
    await hoja('venta:nueva', {}); await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.type(`${ULT} #w_producto`, 'col-01'); await p.waitForSelector(`${ULT} [data-producto="p1"]`);
    afirmar(!(await p.$(`${ULT} [data-producto="p2"]`)), 'el buscador mostró otro producto');
    await cerrar();
  });

  // ---------------- RF-N13 · historial comercial del cliente ----------------
  await caso('D16 · el cliente muestra su historial comercial (compras, abonos, devoluciones, pedido) y lleva a cada venta', async () => {
    await cerrar(); await p.goto(BASE + '/index.html#/clientes'); await p.waitForTimeout(400);
    await p.click('#contenido .fila[data-id="c2"]'); await p.waitForSelector(`${ULT} [data-zona="historial-cliente"]`);
    const t = await p.textContent(`${ULT} [data-zona="historial-cliente"]`);
    for (const s of ['Historial comercial', 'Compras', 'Total comprado', 'Devuelto', 'Devolución', 'Defecto de fábrica', 'Pedido en curso', 'Anticipo', 'F-0007']) afirmar(t.includes(s), `falta "${s}": ${t.slice(0, 300)}`);
    // Andrés: v2 (60.000, devolvió 30.000) y v3 (120.000, devuelta completa) → comprado 30.000.
    const r = await p.evaluate(() => Promise.all([import('./src/business/clients-rules.js'), import('./src/core/state.js')]).then(([c, s]) => c.historialCliente('c2', { ventas: s.coleccion('ventas'), pedidos: s.coleccion('pedidos') }, { hoy: '2026-12-31' }).resumen));
    afirmar(r.compras === 2 && r.comprado === 30000 && r.devuelto === 150000 && r.pagado === 30000 && r.pendientesActivos === 1, JSON.stringify(r));
    await p.click(`${ULT} [data-zona="historial-cliente"] .fila[data-hventa="v2"]`);
    await p.waitForSelector(`${ULT} [data-zona="devoluciones"]`);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('No le gustó el color'), 'no abrió la venta');
    await cerrar();
  });

  await caso('D17 · sin errores en la página ni diálogos inesperados', async () => {
    afirmar(!p.errores.length, p.errores.join(' | '));
    afirmar(!p.dialogos.length, p.dialogos.join(' | '));
  });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

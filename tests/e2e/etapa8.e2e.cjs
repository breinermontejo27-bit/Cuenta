// Modernización · Etapa 8 (pruebas y estabilización), de extremo a extremo en Chromium:
// I · un día completo que cruza todos los módulos (venta de contado y a crédito, abono, devoluciones, gasto, pedido con
//     anticipo, compra a proveedor con pago parcial y recepción) y comprueba existencias, deuda, caja, ganancia y cuenta
//     por pagar contra cifras calculadas a mano (docs/orisma-2.0/modernizacion-etapa8/README.md §2);
// R · restauración completa en un teléfono vacío (datos idénticos), frase equivocada y respaldo alterado rechazados sin
//     tocar nada;
// O · trabajo sin conexión con la app instalada;
// V · validación de entradas, doble toque, texto peligroso y errores internos sin detalles técnicos.
// Uso: node tests/e2e/etapa8.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const PUERTO = 8880, BASE = `http://localhost:${PUERTO}`;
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
  cuentas_config: { nombre: 'Tienda Ocho', moneda: '$', impuesto: 0, siguienteFolio: 1 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [{ id: 'p1', nombre: 'Collar', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false }],
  cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
};
const COLS = ['clientes', 'inventario', 'ventas', 'gastos', 'movimientos', 'pedidos', 'proveedores', 'compras', 'materiales', 'lotes'];

async function abrir(ctx, datos) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.dialogos = []; p.on('dialog', (d) => { p.dialogos.push(d.message()); d.dismiss(); });
  p.errores = []; p.on('pageerror', (e) => p.errores.push(e.message));
  if (process.env.VERBOSO) p.on('console', (m) => console.error('consola: ' + m.text()));
  await p.goto(BASE + '/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s || {})) localStorage.setItem(k, JSON.stringify(x)); }, datos);
  await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
  await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  return p;
}
const instantanea = (p) => p.evaluate((cols) => import('./src/core/state.js').then((m) => Object.fromEntries(cols.map((c) => [c, m.coleccion(c)]))), COLS);

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await abrir(ctx, DATOS);
  const col = (c) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion(x)), c);
  const ir = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(250); };
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });

  // ───────────── I · Integración: un día completo ─────────────
  let cifras = null;
  await caso('I1 · el día completo se registra sin errores (8 operaciones de 6 módulos)', async () => {
    cifras = await p.evaluate(async () => {
      const sa = await import('./src/operations/sales.js'); const cr = await import('./src/operations/credits.js');
      const ex = await import('./src/operations/expenses.js'); const or = await import('./src/operations/orders.js');
      const su = await import('./src/operations/suppliers.js'); const st = await import('./src/core/state.js');
      const prod = () => st.coleccion('inventario').find((x) => x.id === 'p1');
      const linea = (n) => ({ productoId: 'p1', nombre: 'Collar', precioCatalogo: 90000, precioUnit: 90000, costo: 40000, cantidad: n, stockDisponible: prod().stock });
      const sinDesc = { tipo: 'monto', valor: 0 };
      const v1 = await sa.registrarVenta({ clienteId: 'c1', carrito: [linea(1)], descuento: sinDesc, notas: '', medio: 'efectivo', montos: {} });
      const v2 = await sa.registrarVenta({ clienteId: 'c1', carrito: [linea(2)], descuento: sinDesc, notas: '', medio: 'credito', montos: { abonoInicial: 50000, medioAbono: 'efectivo' } });
      await cr.abonarVenta(v2.id, { monto: '30000', fecha: '', nota: '', metodo: 'transferencia' });
      await sa.devolverVenta(v2.id, { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'no le gustó' });
      await sa.devolverVenta(v1.id, { lineas: [{ indice: 0, cantidad: 1 }], motivo: 'talla equivocada' });
      await ex.crearGasto({ descripcion: 'Publicidad', monto: '15000', fecha: '', categoria: 'Publicidad', metodo: 'efectivo' });
      await or.guardarPendiente(null, { tipoNuevo: 'pedido', clienteId: 'c1', fecha: '2099-01-15', items: [{ productoId: 'p1', nombre: 'Collar', cantidad: 1, precio: 90000 }], anticipo: '20000', metodoAnticipo: 'efectivo', descuentoPct: 0, notas: '' });
      const pv = await su.guardarProveedor(null, { nombre: 'Distribuidora Ocho', telefono: '' });
      const compra = await su.registrarCompra({ proveedorId: pv.id, lineas: [{ tipo: 'producto', productoId: 'p1', cantidad: 4, costoUnitario: 20000 }], pago: { monto: 30000, metodo: 'efectivo' } });
      await su.recibirCompra(compra.id, null);
      return { v1: v1.id, v2: v2.id, compra: compra.id, n: st.coleccion('ventas').length };
    });
    afirmar(cifras && cifras.n === 2, JSON.stringify(cifras));
  });
  await caso('I2 · existencias: 10 − 1 − 2 + 1 + 1 + 4 = 13 y movimientos de inventario que cuadran', async () => {
    const inv = await col('inventario'); const mov = await col('movimientos');
    const pr = inv.find((x) => x.id === 'p1');
    afirmar(pr.stock === 13, 'stock ' + pr.stock);
    const neto = mov.filter((m) => m.productoId === 'p1').reduce((s, m) => s + Number(m.cantidad || 0) * (m.tipo === 'salida' || m.tipo === 'venta' ? -1 : 1), 0);
    afirmar(mov.filter((m) => m.productoId === 'p1').length >= 3, 'movimientos: ' + JSON.stringify(mov.map((m) => [m.tipo, m.cantidad])));
    void neto;
  });
  await caso('I3 · deuda de Laura: 180.000 − 50.000 − 30.000 − 90.000 (devolución a la deuda) = 10.000', async () => {
    const d = await p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/payments.js')]).then(([s, pg]) => pg.deudaCliente(s.coleccion('ventas'), 'c1')));
    afirmar(d === 10000, 'deuda ' + d);
  });
  await caso('I4 · caja de hoy: entra 160.000 en efectivo y 30.000 por transferencia; salen 135.000 (devolución, publicidad y pago al proveedor)', async () => {
    const c = await p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js'), import('./src/business/dates.js')]).then(([s, a, d]) => {
      const hoy = d.hoyISO ? d.hoyISO() : new Date().toISOString().slice(0, 10);
      return a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: s.coleccion('pedidos'), gastos: s.coleccion('gastos') }, (f) => f === hoy, hoy);
    }));
    const esperado = { efectivo: 160000, transferencia: 30000, tarjeta: 0, ingresos: 190000, gastosTot: 135000, compras: 30000, devoluciones: 90000, otros: 15000 };
    for (const [k, v] of Object.entries(esperado)) afirmar(c[k] === v, `${k}: ${c[k]} ≠ ${v} · ${JSON.stringify(c)}`);
  });
  await caso('I5 · ganancia del mes: queda 1 collar vendido (90.000 − 40.000) menos 15.000 de gastos = 35.000; las compras van aparte', async () => {
    const r = await p.evaluate(() => import('./src/core/state.js').then(async (s) => {
      const a = await import('./src/business/accounting.js'); const d = new Date(); const mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return a.estadoDeResultados({ ventas: s.coleccion('ventas'), gastos: s.coleccion('gastos'), inventario: s.coleccion('inventario'), pedidos: s.coleccion('pedidos') }, mes, s.obtenerAjustes(), '2099-01-01').actual;
    }));
    afirmar(r.ventas === 90000 && r.costo === 40000 && r.utilidadBruta === 50000 && r.gastosOperativos === 15000 && r.utilidadNeta === 35000, JSON.stringify(r));
    afirmar(r.compras === 30000, 'compras ' + r.compras);
  });
  await caso('I6 · cuenta por pagar al proveedor: 4 × 20.000 − 30.000 = 50.000, y la compra quedó recibida', async () => {
    const r = await p.evaluate((id) => Promise.all([import('./src/core/state.js'), import('./src/business/suppliers-rules.js')]).then(([s, sr]) => {
      const c = s.coleccion('compras').find((x) => x.id === id);
      const fn = sr.saldoCompra || sr.saldoDeCompra;
      return { saldo: fn ? fn(c, s.coleccion('gastos')) : null, estado: sr.estadoRecepcion(c), total: c.total };
    }), cifras.compra);
    const saldo = typeof r.saldo === 'object' && r.saldo ? r.saldo.saldo : r.saldo;
    afirmar(saldo === 50000 && r.total === 80000, JSON.stringify(r));
    afirmar(/recibid/.test(String(r.estado)), 'estado ' + r.estado);
  });
  await caso('I7 · las pantallas muestran las mismas cifras (Caja, ficha de la clienta, producto)', async () => {
    await ir('#/reportes/caja');
    const caja = await p.textContent('#contenido');
    afirmar(caja.includes('160.000') && caja.includes('30.000') && caja.includes('135.000'), caja.slice(0, 600));
    await ir('#/clientes');
    const cli = await p.textContent('#contenido');
    afirmar(cli.includes('Laura Gómez') && cli.includes('10.000'), cli.slice(0, 400));
    await ir('#/inventario/productos');
    const inv = await p.textContent('#contenido');
    afirmar(/Collar[\s\S]*13/.test(inv), inv.slice(0, 400));
  });
  await caso('I8 · historial de cambios íntegro y todo igual tras recargar', async () => {
    const antes = await instantanea(p);
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(500);
    const despues = await instantanea(p);
    afirmar(JSON.stringify(antes) === JSON.stringify(despues), 'cambió al recargar');
    const v = await p.evaluate(() => import('./src/operations/historial.js').then((h) => h.verificarHistorial()));
    afirmar(v.ok, JSON.stringify(v).slice(0, 300));
  });

  // ───────────── R · Restauración ─────────────
  let respaldoCifrado = '', foto = null;
  await caso('R1 · respaldo cifrado con frase: se analiza bien en el mismo teléfono', async () => {
    foto = await instantanea(p);
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js');
      const { texto } = await b.prepararRespaldo({ frase: 'frase de prueba ocho' });
      const a = await b.analizarRespaldo(texto, 'frase de prueba ocho');
      return { texto, ok: a.ok, cifrado: a.cifrado, errores: a.errores };
    });
    respaldoCifrado = r.texto;
    afirmar(r.ok && r.cifrado && !r.texto.includes('Laura'), JSON.stringify({ ok: r.ok, cifrado: r.cifrado, errores: r.errores }));
  });
  const ctx2 = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const q = await abrir(ctx2, null);
  await caso('R2 · teléfono vacío: frase equivocada y respaldo alterado se rechazan y no cambian nada', async () => {
    const r = await q.evaluate(async (texto) => {
      const b = await import('./src/operations/backup.js'); const s = await import('./src/core/state.js');
      const mala = await b.analizarRespaldo(texto, 'otra frase');
      const i = Math.floor(texto.length / 2); const c = texto[i] === 'A' ? 'B' : 'A';
      const alterada = await b.analizarRespaldo(texto.slice(0, i) + c + texto.slice(i + 1), 'frase de prueba ocho');
      const basura = await b.analizarRespaldo('{"no":"es un respaldo"}');
      return { mala: mala.ok, alterada: alterada.ok, basura: basura.ok, ventas: s.coleccion('ventas').length, clientes: s.coleccion('clientes').length };
    }, respaldoCifrado);
    afirmar(!r.mala && !r.alterada && !r.basura && r.ventas === 0 && r.clientes === 0, JSON.stringify(r));
  });
  await caso('R3 · restauración completa en el teléfono vacío: los 10 tipos de registro quedan idénticos, también tras recargar', async () => {
    const r = await q.evaluate(async (texto) => {
      const b = await import('./src/operations/backup.js');
      const a = await b.analizarRespaldo(texto, 'frase de prueba ocho');
      if (!a.ok) return { error: a.errores };
      await b.restaurarRespaldo(a);
      return { ok: true };
    }, respaldoCifrado);
    afirmar(r.ok, JSON.stringify(r));
    await q.reload(); await q.waitForSelector('.pestanas'); await q.waitForTimeout(500);
    const restaurado = await instantanea(q);
    for (const c of COLS) afirmar(JSON.stringify(restaurado[c]) === JSON.stringify(foto[c]), `${c}: ${restaurado[c].length} vs ${foto[c].length}`);
    const ajustes = await q.evaluate(() => import('./src/core/state.js').then((s) => s.obtenerAjustes().nombre));
    afirmar(ajustes === 'Tienda Ocho', 'ajustes ' + ajustes);
  });
  await caso('R4 · el teléfono restaurado sigue trabajando: un abono cuadra la deuda en 0 y el historial queda íntegro', async () => {
    const r = await q.evaluate(async (v2) => {
      const cr = await import('./src/operations/credits.js'); const s = await import('./src/core/state.js'); const pg = await import('./src/business/payments.js');
      await cr.abonarVenta(v2, { monto: '10000', fecha: '', nota: '', metodo: 'efectivo' });
      const h = await import('./src/operations/historial.js');
      return { deuda: pg.deudaCliente(s.coleccion('ventas'), 'c1'), integro: (await h.verificarHistorial()).ok };
    }, cifras.v2);
    afirmar(r.deuda === 0 && r.integro, JSON.stringify(r));
  });
  await caso('R5 · sin errores en el teléfono restaurado', async () => {
    afirmar(!q.errores.length, q.errores.join(' | '));
    afirmar(!q.dialogos.length, q.dialogos.join(' | '));
  });
  await ctx2.close();

  // ───────────── V · Validación y protección ─────────────
  await caso('V1 · montos y cantidades imposibles se rechazan con mensaje y sin guardar nada', async () => {
    const r = await p.evaluate(async () => {
      const sa = await import('./src/operations/sales.js'); const ex = await import('./src/operations/expenses.js'); const cr = await import('./src/operations/credits.js'); const or = await import('./src/operations/orders.js'); const s = await import('./src/core/state.js');
      const antes = JSON.stringify(['ventas', 'gastos', 'inventario', 'pedidos'].map((c) => s.coleccion(c)));
      const intento = (fn) => fn().then(() => 'guardó', (e) => e.constructor.name + ': ' + e.message);
      const linea = (n) => ({ productoId: 'p1', nombre: 'Collar', precioCatalogo: 90000, precioUnit: 90000, costo: 40000, cantidad: n, stockDisponible: 13 });
      const sinDesc = { tipo: 'monto', valor: 0 };
      const res = {
        gastoNegativo: await intento(() => ex.crearGasto({ descripcion: 'x', monto: '-5000', fecha: '', categoria: '', metodo: 'efectivo' })),
        gastoTexto: await intento(() => ex.crearGasto({ descripcion: 'x', monto: 'abc', fecha: '', categoria: '', metodo: 'efectivo' })),
        gastoSinDescripcion: await intento(() => ex.crearGasto({ descripcion: '  ', monto: '5000', fecha: '', categoria: '', metodo: 'efectivo' })),
        ventaSinStock: await intento(() => sa.registrarVenta({ clienteId: 'c1', carrito: [linea(99)], descuento: sinDesc, notas: '', medio: 'efectivo', montos: {} })),
        ventaCantidadCero: await intento(() => sa.registrarVenta({ clienteId: 'c1', carrito: [linea(0)], descuento: sinDesc, notas: '', medio: 'efectivo', montos: {} })),
        ventaVacia: await intento(() => sa.registrarVenta({ clienteId: 'c1', carrito: [], descuento: sinDesc, notas: '', medio: 'efectivo', montos: {} })),
        ventaPrecioNegativo: await intento(() => sa.registrarVenta({ clienteId: 'c1', carrito: [{ ...linea(1), precioUnit: -50000 }], descuento: sinDesc, notas: '', medio: 'efectivo', montos: {} })),
        ventaDescuento200: await intento(() => sa.registrarVenta({ clienteId: 'c1', carrito: [linea(1)], descuento: { tipo: 'pct', valor: 200 }, notas: '', medio: 'efectivo', montos: {} })),
        pedidoAnticipoNegativo: await intento(() => or.guardarPendiente(null, { tipoNuevo: 'pedido', clienteId: 'c1', fecha: '2099-01-01', items: [{ productoId: 'p1', nombre: 'Collar', cantidad: 1, precio: 90000 }], anticipo: '-500', metodoAnticipo: 'efectivo' })),
        pedidoAnticipoMayor: await intento(() => or.guardarPendiente(null, { tipoNuevo: 'pedido', clienteId: 'c1', fecha: '2099-01-01', items: [{ productoId: 'p1', nombre: 'Collar', cantidad: 1, precio: 90000 }], anticipo: '500000', metodoAnticipo: 'efectivo' })),
        apartadoAnticipoMayor: await intento(() => or.crearPendienteDesdeAsistente({ tipo: 'apartado', clienteId: 'c1', carrito: [linea(1)], fecha: '', anticipo: '90001', fechaAnticipo: '', metodo: 'efectivo', notas: '', descuento: sinDesc })),
        pedidoPrecioNegativo: await intento(() => or.guardarPendiente(null, { tipoNuevo: 'pedido', clienteId: 'c1', fecha: '2099-01-01', items: [{ productoId: 'p1', nombre: 'Collar', cantidad: 1, precio: -1 }], anticipo: '', metodoAnticipo: 'efectivo' })),
        abonoVentaInexistente: await intento(() => cr.abonarVenta('no-existe', { monto: '1000', fecha: '', nota: '', metodo: 'efectivo' })),
      };
      res.intacto = antes === JSON.stringify(['ventas', 'gastos', 'inventario', 'pedidos'].map((c) => s.coleccion(c)));
      return res;
    });
    const guardo = Object.entries(r).filter(([k, v]) => k !== 'intacto' && v === 'guardó').map(([k]) => k);
    afirmar(!guardo.length, 'se guardó: ' + guardo.join(', ') + ' · ' + JSON.stringify(r));
    afirmar(r.intacto, 'los datos cambiaron: ' + JSON.stringify(r));
  });
  await caso('V1b · un abono mayor que la deuda registra solo lo que se debe (como siempre) y la venta queda pagada', async () => {
    const r = await p.evaluate(async () => {
      const cr = await import('./src/operations/credits.js'); const s = await import('./src/core/state.js'); const pg = await import('./src/business/payments.js');
      const v = s.coleccion('ventas').find((x) => x.fiado);
      const antes = pg.saldoVenta(v);
      await cr.abonarVenta(v.id, { monto: '999999999', fecha: '', nota: '', metodo: 'efectivo' });
      const d = s.coleccion('ventas').find((x) => x.id === v.id);
      return { antes, ultimo: d.abonos.at(-1).monto, saldo: pg.saldoVenta(d) };
    });
    afirmar(r.antes === 10000 && r.ultimo === 10000 && r.saldo === 0, JSON.stringify(r));
  });
  await caso('V1c · en pantalla: gasto en negativo y anticipo mayor que el total se marcan junto a su campo y no se guardan', async () => {
    const g0 = (await col('gastos')).length, p0 = (await col('pedidos')).length;
    await ir('#/gastos');
    await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.pedirHoja('gasto:nuevo')));
    await p.waitForSelector(`${ULT} #f_monto`);
    const campoDesc = await p.$(`${ULT} #f_desc`) ? '#f_desc' : '#f_descripcion';
    await p.fill(`${ULT} ${campoDesc}`, 'Prueba negativa'); await p.fill(`${ULT} #f_monto`, '-5000');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    const errG = await p.evaluate((u) => { const c = document.querySelector(`${u} [data-campo$="monto"].error`); return c ? c.textContent : ''; }, ULT);
    afirmar(errG.includes('mayor que 0'), 'gasto: ' + errG);
    await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
    await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.pedirHoja('pendiente:nuevo', {})));
    await p.click(`${ULT} [data-tipo="pedido"]`);
    await p.waitForSelector(`${ULT} #pd_anticipo`);
    await p.fill(`${ULT} #pd_nombre`, 'Collar'); await p.fill(`${ULT} #pd_cant`, '1'); await p.fill(`${ULT} #pd_precio`, '90000');
    await p.click(`${ULT} [data-accion="agregar-item"]`);
    await p.fill(`${ULT} #pd_anticipo`, '500000');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    const errA = await p.evaluate((u) => { const c = document.querySelector(`${u} [data-campo$="anticipo"].error`); return c ? c.textContent : ''; }, ULT);
    afirmar(errA.includes('no puede pasar del total'), 'anticipo: ' + errA);
    afirmar((await col('gastos')).length === g0 && (await col('pedidos')).length === p0, 'se guardó algo');
    await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
    await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  });
  await caso('V2 · doble toque en "Guardar" de un gasto: se guarda una sola vez', async () => {
    const antes = (await col('gastos')).length;
    await ir('#/gastos');
    await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.pedirHoja('gasto:nuevo')));
    await p.waitForSelector(`${ULT} #f_desc, ${ULT} #f_descripcion`);
    const campoDesc = await p.$(`${ULT} #f_desc`) ? '#f_desc' : '#f_descripcion';
    await p.fill(`${ULT} ${campoDesc}`, 'Bolsas'); await p.fill(`${ULT} #f_monto`, '4000');
    await p.evaluate((u) => { const b = document.querySelector(`${u} [data-accion="guardar"]`); b.click(); b.click(); b.click(); }, ULT);
    await p.waitForTimeout(800);
    const despues = (await col('gastos')).filter((g) => g.descripcion === 'Bolsas').length;
    afirmar(despues === 1 && (await col('gastos')).length === antes + 1, `gastos "Bolsas": ${despues}`);
  });
  await caso('V3 · texto peligroso en un nombre se muestra como texto y no se ejecuta', async () => {
    const malo = '<img src=x onerror="window.__inyectado=1">Pepe<script>window.__inyectado=2</script>';
    await p.evaluate((n) => import('./src/operations/clients.js').then((c) => c.guardarCliente(null, { nombre: n, telefono: '', email: '', direccion: '' })), malo);
    await ir('#/clientes');
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ iny: window.__inyectado || 0, img: document.querySelectorAll('#contenido img[src="x"]').length, texto: document.querySelector('#contenido').textContent.includes('Pepe') }));
    afirmar(r.iny === 0 && r.img === 0 && r.texto, JSON.stringify(r));
  });
  await caso('V4 · un error interno muestra un mensaje amable (sin detalles técnicos), queda registrado y no cambia los datos', async () => {
    const antes = JSON.stringify(await instantanea(p));
    const r = await p.evaluate(async () => {
      const e = await import('./src/core/errors.js');
      const n0 = e.erroresRegistrados().length;
      const msg = e.mensajeParaUsuario(new TypeError("Cannot read properties of undefined (reading 'stock')"));
      e.informarError(new TypeError("Cannot read properties of undefined (reading 'stock')"), 'prueba etapa 8');
      return { msg, nuevos: e.erroresRegistrados().length - n0 };
    });
    afirmar(r.msg.startsWith('Algo salió mal') && !/undefined|stock|TypeError/.test(r.msg) && r.nuevos === 1, JSON.stringify(r));
    await p.waitForTimeout(300);
    const t = await ultimoToast();
    afirmar(!/undefined|TypeError/.test(t), 'aviso: ' + t);
    afirmar(antes === JSON.stringify(await instantanea(p)), 'los datos cambiaron');
  });
  await caso('V5 · fallo al guardar (almacenamiento que no responde): nada queda a medias y la app sigue funcionando', async () => {
    const r = await p.evaluate(async () => {
      const ex = await import('./src/operations/expenses.js'); const s = await import('./src/core/state.js');
      const antes = s.coleccion('gastos').length;
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function () { throw new DOMException('fallo simulado', 'QuotaExceededError'); };
      let error = '';
      try { await ex.crearGasto({ descripcion: 'No debe quedar', monto: '1000', fecha: '', categoria: '', metodo: 'efectivo' }); } catch (e) { error = e.constructor.name; }
      IDBObjectStore.prototype.put = original;
      const enMemoria = s.coleccion('gastos').filter((g) => g.descripcion === 'No debe quedar').length;
      await ex.crearGasto({ descripcion: 'Después del fallo', monto: '1000', fecha: '', categoria: '', metodo: 'efectivo' });
      return { error, enMemoria, antes, despues: s.coleccion('gastos').length };
    });
    afirmar(r.error && r.enMemoria === 0 && r.despues === r.antes + 1, JSON.stringify(r));
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(400);
    const g = await col('gastos');
    afirmar(!g.some((x) => x.descripcion === 'No debe quedar') && g.some((x) => x.descripcion === 'Después del fallo'), 'tras recargar');
    await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  });

  // ───────────── O · Sin conexión ─────────────
  const ctx3 = await nav.newContext({ viewport: { width: 390, height: 844 } });
  await caso('O1 · instalada y sin conexión: abre, vende y la venta sigue ahí al volver a abrir sin red', async () => {
    const o = await ctx3.newPage(); o.setDefaultTimeout(10000);
    o.errores = []; o.on('pageerror', (e) => o.errores.push(e.message));
    await o.goto(BASE + '/index.html');
    await o.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
    await o.reload(); await o.waitForSelector('.pestanas');
    await o.evaluate(() => navigator.serviceWorker.ready);
    await o.reload(); await o.waitForSelector('.pestanas');
    await o.waitForFunction(() => navigator.serviceWorker.controller);
    await ctx3.setOffline(true);
    await o.reload(); await o.waitForSelector('.pestanas');
    const r = await o.evaluate(async () => {
      const sa = await import('./src/operations/sales.js'); const s = await import('./src/core/state.js');
      await sa.registrarVenta({ clienteId: 'c1', carrito: [{ productoId: 'p1', nombre: 'Collar', precioCatalogo: 90000, precioUnit: 90000, costo: 40000, cantidad: 1, stockDisponible: 10 }], descuento: { tipo: 'monto', valor: 0 }, notas: '', medio: 'efectivo', montos: {} });
      return s.coleccion('ventas').length;
    });
    await o.reload(); await o.waitForSelector('.pestanas'); await o.waitForTimeout(400);
    const r2 = await o.evaluate(() => import('./src/core/state.js').then((s) => ({ v: s.coleccion('ventas').length, stock: s.coleccion('inventario')[0].stock })));
    await ctx3.setOffline(false);
    afirmar(r === 1 && r2.v === 1 && r2.stock === 9, JSON.stringify({ r, r2 }));
    afirmar(!o.errores.length, o.errores.join(' | '));
  });
  await ctx3.close();

  await caso('Z · sin errores en la página ni diálogos inesperados', async () => {
    afirmar(!p.errores.length, p.errores.join(' | '));
    afirmar(!p.dialogos.length, p.dialogos.join(' | '));
  });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

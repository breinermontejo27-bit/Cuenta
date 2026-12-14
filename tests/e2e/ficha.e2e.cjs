// Ficha técnica de joyería y constancia de garantía (dic-2026), de extremo a extremo en Chromium.
// Pruebas obligatorias del pedido: 1 producto general igual que antes · 2 joya con características · 3 editar sin perder
// campos · 4 anillo · 5 cadena · 6 venta guarda la copia · 7 editar el producto no cambia la ficha · 8 ver, imprimir,
// descargar y compartir la ficha · 9 la factura sigue funcionando. Más: entrega de pedido, ventas antiguas, garantía
// en Ajustes, respaldo y pantallas angostas.
// Uso: node tests/e2e/ficha.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8842, BASE = `http://localhost:${PUERTO}`;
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
const SOBRE = ['negocioId', 'creadoEn', 'creadoPor', 'modificadoEn', 'modificadoPor', 'version', 'estadoRegistro'];
// Modelo v2 (Etapa 2): los registros llevan además el envoltorio; estas pruebas comparan el contenido de siempre.
const sinSobre = (x) => { if (!x) return x; const y = { ...x }; for (const k of SOBRE) delete y[k]; return y; };

const ULT = '#capas .velo:last-child';
const VENTA_ANTIGUA = { id: 'v0', creadoTs: 1, clienteId: 'c1', clienteNombre: 'Laura Gómez', fecha: '2026-11-02', items: [{ productoId: 'p9', nombre: 'Anillo vendido antes', precio: 300000, cantidad: 1, costo: 200000 }], sumaItems: 300000, subtotal: 300000, impuesto: 0, total: 300000, costoTotal: 200000, gananciaEstimada: 100000, metodoPago: 'efectivo', fiado: false, abonos: [], folio: 23 };
const DATOS = {
  cuentas_config: { nombre: 'Joyería de prueba', moneda: '$', impuesto: 0, siguienteFolio: 24 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [{ id: 'p9', nombre: 'Anillo vendido antes', categoria: '', descripcion: '', costo: 200000, margen: 0, precio: 300000, stock: 2, foto: '', stockMinimo: '', sinAlerta: false }],
  cuentas_ventas: [VENTA_ANTIGUA], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(() => { window.__impreso = 0; window.print = () => { window.__impreso++; }; });
  const p = await ctx.newPage();
  p.errores = [];
  p.on('pageerror', (e) => p.errores.push(e.message));
  await p.goto(BASE + '/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('orisma'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
  await p.reload(); await p.waitForSelector('.pestanas');
  await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  const ir = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(150); };
  const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
  const col = (c) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion(x)), c);
  const producto = async (nombre) => sinSobre((await col('inventario')).find((q) => q.nombre === nombre));
  const nuevo = async () => { await ir('#/inventario/productos'); await p.click('#accionMovil'); await p.waitForSelector(`${ULT} #f_nombre`); };
  const guardar = async () => { await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForFunction(() => !document.querySelector('#capas .velo')); };
  const visible = (id) => p.evaluate((x) => { const c = document.querySelector(`#capas .velo:last-child [data-campo="${x}"]`); return !!c && c.offsetParent !== null; }, id);
  const abrirProducto = async (nombre) => { const x = await producto(nombre); await ir('#/inventario/productos'); await p.click(`#contenido .fila[data-id="${x.id}"]`); await p.waitForSelector(`${ULT} #f_nombre`); };
  const textoFicha = () => p.textContent(`${ULT} #zonaImpresion`);

  await caso('1 · producto general: sin "Características técnicas" visibles y el registro de siempre', async () => {
    await nuevo();
    afirmar(!(await p.isChecked(`${ULT} #f_esJoya`)) && await p.$eval(`${ULT} [data-zona="tecnica"]`, (z) => z.hidden), 'la sección técnica está visible en un producto general');
    await p.fill(`${ULT} #f_nombre`, 'Estuche'); await p.fill(`${ULT} #f_costo`, '4000'); await p.fill(`${ULT} #f_precio`, '9000'); await p.fill(`${ULT} #f_stock`, '10');
    await guardar();
    const x = await producto('Estuche');
    afirmar(JSON.stringify(Object.keys(x)) === JSON.stringify(['id', 'nombre', 'categoria', 'descripcion', 'costo', 'margen', 'precio', 'stock', 'foto', 'stockMinimo', 'sinAlerta']) && x.stock === 10 && x.precio === 9000, JSON.stringify(x));
  });
  await caso('2 y 5 · cadena: al marcar "Es una joya" aparece la sección; longitud, ancho y broche sí; talla no', async () => {
    await nuevo();
    await p.fill(`${ULT} #f_nombre`, 'Cadena lazo 45'); await p.fill(`${ULT} #f_costo`, '600000'); await p.fill(`${ULT} #f_precio`, '840000'); await p.fill(`${ULT} #f_stock`, '2');
    await p.check(`${ULT} #f_esJoya`);
    afirmar(!(await p.$eval(`${ULT} [data-zona="tecnica"]`, (z) => z.hidden)), 'no apareció la sección técnica');
    await p.selectOption(`${ULT} #f_tipoJoya`, 'cadena');
    afirmar(await visible('f_longitud') && await visible('f_anchoMm') && await visible('f_broche') && !(await visible('f_talla')) && !(await visible('f_tipoJoyaOtro')), 'campos pertinentes de cadena');
    await p.fill(`${ULT} #f_material`, 'Oro'); await p.fill(`${ULT} #f_colorMetal`, 'Amarillo');
    await p.fill(`${ULT} #f_quilatajeDeclarado`, '18k'); await p.fill(`${ULT} #f_leyDeclarada`, '750'); await p.fill(`${ULT} #f_leyVerificada`, '750');
    await p.fill(`${ULT} #f_peso`, '6,8'); await p.fill(`${ULT} #f_longitud`, '45'); await p.fill(`${ULT} #f_anchoMm`, '3');
    await p.fill(`${ULT} #f_tejido`, 'Lazo'); await p.fill(`${ULT} #f_broche`, 'Langosta'); await p.fill(`${ULT} #f_observacionesTecnicas`, 'Broche con seguro');
    await guardar();
    const x = await producto('Cadena lazo 45');
    afirmar(x.esJoya === true && x.tipoJoya === 'cadena' && x.peso === 6.8 && x.longitud === 45 && x.anchoMm === 3 && x.leyVerificada === '750' && !('quilatajeVerificado' in x) && !('talla' in x), JSON.stringify(x));
    afirmar(x.precio === 840000 && x.costo === 600000 && x.stock === 2, 'cambió precio, costo o unidades');
  });
  await caso('4 · anillo: talla y ancho visibles; longitud y broche ocultos; se guardan sus características', async () => {
    await nuevo();
    await p.fill(`${ULT} #f_nombre`, 'Anillo solitario'); await p.fill(`${ULT} #f_costo`, '300000'); await p.fill(`${ULT} #f_precio`, '450000'); await p.fill(`${ULT} #f_stock`, '1');
    await p.check(`${ULT} #f_esJoya`); await p.selectOption(`${ULT} #f_tipoJoya`, 'anillo');
    afirmar(await visible('f_talla') && await visible('f_anchoMm') && !(await visible('f_longitud')) && !(await visible('f_broche')), 'campos pertinentes de anillo');
    await p.fill(`${ULT} #f_material`, 'Oro'); await p.fill(`${ULT} #f_colorMetal`, 'Blanco'); await p.fill(`${ULT} #f_quilatajeDeclarado`, '18k');
    await p.fill(`${ULT} #f_peso`, '3,2'); await p.fill(`${ULT} #f_talla`, '7'); await p.fill(`${ULT} #f_anchoMm`, '2,5'); await p.fill(`${ULT} #f_piedras`, 'Circón blanco de 4 mm');
    await guardar();
    const x = await producto('Anillo solitario');
    afirmar(x.tipoJoya === 'anillo' && x.talla === '7' && x.anchoMm === 2.5 && x.peso === 3.2 && x.piedras === 'Circón blanco de 4 mm', JSON.stringify(x));
  });
  await caso('detalle del producto: las características técnicas se pueden consultar', async () => {
    await abrirProducto('Anillo solitario');
    const t = await p.textContent(`${ULT} .hoja-cuerpo, ${ULT}`);
    afirmar(t.includes('Características técnicas') && t.includes('Talla del anillo') && t.includes('3,2 g') && t.includes('2,5 mm'), t.slice(0, 300));
    await cerrar();
  });
  await caso('3 · editar la joya (nombre y precio) sin perder ningún campo técnico; peso inválido muestra el error', async () => {
    const antes = await producto('Cadena lazo 45');
    await abrirProducto('Cadena lazo 45');
    await p.fill(`${ULT} #f_peso`, '0'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    afirmar(await p.$eval(`${ULT} [data-campo="f_peso"]`, (c) => c.classList.contains('error')), 'no mostró el error del peso');
    await p.fill(`${ULT} #f_peso`, '6,8');
    await p.fill(`${ULT} #f_nombre`, 'Cadena lazo 45 cm'); await p.fill(`${ULT} #f_precio`, '850000'); await p.dispatchEvent(`${ULT} #f_precio`, 'input');
    await guardar();
    const x = await producto('Cadena lazo 45 cm');
    afirmar(JSON.stringify({ ...x, nombre: antes.nombre, precio: antes.precio, margen: antes.margen }) === JSON.stringify(antes), 'cambió algo más: ' + JSON.stringify(x));
  });
  await caso('desmarcar "Es una joya" no borra las características (y volver a marcarla las muestra)', async () => {
    await abrirProducto('Anillo solitario'); await p.uncheck(`${ULT} #f_esJoya`); await guardar();
    let x = await producto('Anillo solitario');
    afirmar(x.esJoya === false && x.talla === '7' && x.peso === 3.2, JSON.stringify(x));
    await abrirProducto('Anillo solitario'); await p.check(`${ULT} #f_esJoya`);
    afirmar(await p.inputValue(`${ULT} #f_talla`) === '7', 'no recuperó la talla');
    await guardar();
    x = await producto('Anillo solitario'); afirmar(x.esJoya === true && x.talla === '7', JSON.stringify(x));
  });

  let ventaId;
  await caso('6 · vender la cadena con el asistente: la venta guarda la copia de sus características', async () => {
    const cadena = await producto('Cadena lazo 45 cm');
    await ir('#/ventas/ventas'); await p.click('#accionMovil');
    await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.fill(`${ULT} #w_producto`, 'cadena'); await p.click(`${ULT} [data-producto="${cadena.id}"]`);
    await p.click(`${ULT} [data-accion="guardar"]`);
    await p.click(`${ULT} [data-accion="confirmar"]`);
    await p.waitForSelector(`${ULT} [data-accion="listo"]`); await p.click(`${ULT} [data-accion="listo"]`);
    await p.waitForFunction(() => !document.querySelector('#capas .velo'));
    const v = (await col('ventas')).find((q) => q.items.some((it) => it.productoId === cadena.id));
    ventaId = v.id;
    const j = v.items[0].joya;
    afirmar(j && j.tipoJoya === 'cadena' && j.peso === 6.8 && j.longitud === 45 && j.leyVerificada === '750' && j.observacionesTecnicas === 'Broche con seguro' && !('precio' in j), JSON.stringify(j));
    afirmar(v.total === 850000 && v.costoTotal === 600000 && (await producto('Cadena lazo 45 cm')).stock === 1, 'cambió el total, el costo o el stock');
  });
  await caso('la venta sin factura muestra "Ficha técnica y garantía"; una venta antigua no (no se inventan datos)', async () => {
    await p.evaluate((id) => import('./src/core/navigation.js').then((m) => m.pedirHoja('venta:ver', { ventaId: id })), ventaId);
    afirmar(await p.locator(`${ULT} [data-accion="ficha"]`).count() === 1, 'no hay botón de ficha');
    await cerrar();
    const v0 = (await col('ventas')).find((q) => q.id === 'v0');
    afirmar(JSON.stringify(sinSobre(v0)) === JSON.stringify(VENTA_ANTIGUA) && v0.version === 1, 'se modificó una venta antigua');
    await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.pedirHoja('factura:ver', { ventaId: 'v0' })));
    afirmar(await p.locator(`${ULT} [data-accion="ficha"]`).count() === 0, 'la venta antigua ofrece ficha');
    await cerrar();
  });
  await caso('Ajustes › Garantía: los textos empiezan vacíos y se guardan', async () => {
    const aj = await p.evaluate(() => import('./src/core/state.js').then((m) => m.obtenerAjustes()));
    afirmar(!aj.garantiaPlazo && !aj.garantiaCobertura, 'la app propone condiciones por su cuenta');
    await ir('#/ajustes'); await p.click('#contenido [data-seccion="garantia"]');
    await p.fill(`${ULT} #sg_garantiaPlazo`, '6 meses desde la fecha de compra');
    await p.fill(`${ULT} #sg_garantiaCobertura`, 'Defectos de fabricación en soldaduras y broches.');
    await p.fill(`${ULT} #sg_garantiaCuidados`, 'Evitar perfumes y cloro.');
    await guardar();
    const a2 = await p.evaluate(() => import('./src/core/state.js').then((m) => m.obtenerAjustes()));
    afirmar(a2.garantiaPlazo === '6 meses desde la fecha de compra' && a2.garantiaExclusiones === '', JSON.stringify(a2).slice(0, 300));
  });
  await caso('8 · ver la ficha: ventana previa con la garantía editable solo para esta ficha, y el documento', async () => {
    await p.evaluate((id) => import('./src/core/navigation.js').then((m) => m.pedirHoja('venta:ver', { ventaId: id })), ventaId);
    await p.click(`${ULT} [data-accion="ficha"]`);
    afirmar(await p.inputValue(`${ULT} #ft_garantiaPlazo`) === '6 meses desde la fecha de compra', 'no trajo la garantía de Ajustes');
    await p.fill(`${ULT} #ft_garantiaProcedimiento`, 'Traer esta ficha al local.');
    await p.click(`${ULT} [data-accion="ver"]`);
    await p.waitForSelector(`${ULT} .documento.ft`);
    const t = await textoFicha();
    for (const s of ['Joyería de prueba', 'Ficha técnica', 'Laura Gómez', 'Cadena lazo 45 cm', 'Cadena', 'Oro, color amarillo', '18k', 'Sin verificar', '6,8 g', '45 cm', '3 mm', 'Lazo', 'Langosta', 'Broche con seguro', '6 meses desde la fecha de compra', 'Traer esta ficha al local.', 'Evitar perfumes y cloro.', 'complementa el comprobante']) afirmar(t.includes(s), `falta "${s}" en la ficha`);
    afirmar(!t.includes('Qué no cubre'), 'muestra una sección de garantía vacía');
    afirmar(/FT-[A-Z0-9]{6}-1/.test(t), 'número de ficha: ' + t.slice(0, 200));
    const aj = await p.evaluate(() => import('./src/core/state.js').then((m) => m.obtenerAjustes()));
    afirmar(!aj.garantiaProcedimiento, 'el cambio de esta ficha se guardó en Ajustes');
  });
  await caso('8 · descargar PDF (una página), compartir y, sin compartir, descargar', async () => {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click(`${ULT} [data-accion="descargar"]`)]);
    const b = fs.readFileSync(await dl.path());
    const paginas = (b.toString('latin1').match(/\/Type \/Page[^s]/g) || []).length;
    afirmar(/^Ficha-tecnica-FT-[A-Z0-9]{6}-1\.pdf$/.test(dl.suggestedFilename()) && b.slice(0, 5).toString() === '%PDF-' && paginas === 1, `${dl.suggestedFilename()} · ${paginas} páginas`);
    await p.evaluate(() => { window.__compartido = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__compartido = { nombre: d.files[0].name, tipo: d.files[0].type, texto: d.text }; }; });
    await p.click(`${ULT} [data-accion="compartir"]`);
    await p.waitForFunction(() => window.__compartido, null, { timeout: 20000 });
    const c = await p.evaluate(() => window.__compartido);
    afirmar(c.tipo === 'application/pdf' && c.texto.includes('Joyería de prueba'), JSON.stringify(c));
    await p.evaluate(() => { delete navigator.share; navigator.canShare = undefined; });
    const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click(`${ULT} [data-accion="compartir"]`)]);
    afirmar(dl2.suggestedFilename().endsWith('.pdf'), dl2.suggestedFilename());
  });
  await caso('8 · imprimir: abre el diálogo; se imprime solo la ficha, con sus colores', async () => {
    const antes = await p.evaluate(() => window.__impreso);
    await p.click(`${ULT} [data-accion="imprimir"]`);
    afirmar(await p.evaluate(() => window.__impreso) === antes + 1, 'no llamó a imprimir');
    await p.emulateMedia({ media: 'print' });
    const r = await p.evaluate(() => {
      const vis = (e) => !!e && e.offsetParent !== null && e.getBoundingClientRect().height > 0;
      return { ficha: vis(document.querySelector('#zonaImpresion .documento.ft')), app: [...document.querySelectorAll('.barra-sup, .pestanas, #capas .hoja-pie')].filter(vis).length, colores: getComputedStyle(document.querySelector('#zonaImpresion .documento.ft')).printColorAdjust };
    });
    await p.emulateMedia({ media: 'screen' });
    afirmar(r.ficha && r.app === 0 && r.colores === 'exact', JSON.stringify(r));
    await cerrar();
  });
  await caso('7 · editar el producto después de venderlo no cambia la ficha de la venta anterior', async () => {
    const fichaAntes = await p.evaluate((id) => import('./src/core/state.js').then((m) => m.coleccion('ventas').find((v) => v.id === id).items[0].joya), ventaId);
    await abrirProducto('Cadena lazo 45 cm');
    await p.fill(`${ULT} #f_peso`, '7,4'); await p.fill(`${ULT} #f_longitud`, '50'); await p.fill(`${ULT} #f_material`, 'Plata');
    await guardar();
    const prod = await producto('Cadena lazo 45 cm');
    afirmar(prod.peso === 7.4 && prod.longitud === 50, 'no se editó el producto');
    const fichaDespues = await p.evaluate((id) => import('./src/core/state.js').then((m) => m.coleccion('ventas').find((v) => v.id === id).items[0].joya), ventaId);
    afirmar(JSON.stringify(fichaDespues) === JSON.stringify(fichaAntes), 'cambió la copia guardada en la venta');
    await p.evaluate((id) => import('./src/core/navigation.js').then((m) => m.pedirHoja('ficha:abrir', { ventaId: id })), ventaId);
    await p.click(`${ULT} [data-accion="ver"]`); await p.waitForSelector(`${ULT} .documento.ft`);
    const t = await textoFicha();
    afirmar(t.includes('6,8 g') && t.includes('45 cm') && t.includes('Oro') && !t.includes('7,4 g') && !t.includes('50 cm') && !t.includes('Plata'), 'la ficha usa los datos actuales del producto');
    await cerrar();
  });
  await caso('9 · la factura sigue funcionando: se genera, se ve igual y ofrece la ficha como documento aparte', async () => {
    await p.evaluate((id) => import('./src/operations/invoices.js').then((m) => m.generarFactura(id)), ventaId);
    await p.evaluate((id) => import('./src/core/navigation.js').then((m) => m.pedirHoja('factura:ver', { ventaId: id })), ventaId);
    await p.waitForSelector(`${ULT} .documento`);
    const t = await p.textContent(`${ULT} #zonaImpresion`);
    afirmar(t.includes('Nº 0024') && t.includes('Cadena lazo 45 cm') && t.includes('850.000') && !t.includes('Ficha técnica'), 'la factura cambió: ' + t.slice(0, 200));
    afirmar(await p.locator(`${ULT} [data-accion="pdf"]`).count() === 1 && await p.locator(`${ULT} [data-accion="ficha"]`).count() === 1, 'faltan botones');
    await p.click(`${ULT} [data-accion="ficha"]`); await p.click(`${ULT} [data-accion="ver"]`); await p.waitForSelector(`${ULT} .documento.ft`);
    afirmar((await textoFicha()).includes('FT-0024-1') && (await textoFicha()).includes('Factura Nº 0024'), 'la ficha no usa el folio de la factura');
    await cerrar();
  });
  await caso('6 · entregar un pedido de una joya: la venta que se crea guarda la copia', async () => {
    const anillo = await producto('Anillo solitario');
    const r = await p.evaluate(async (pid) => {
      const o = await import('./src/operations/orders.js'); const st = await import('./src/core/state.js'); const db = await import('./src/data/database.js');
      const ped = { id: 'q1', tipo: 'pedido', estado: 'pendiente', clienteId: 'c1', clienteNombre: 'Laura Gómez', items: [{ productoId: pid, nombre: 'Anillo solitario', precio: 450000, cantidad: 1, caracteristicas: '' }], anticipo: 0, creadoTs: 2 };
      await db.guardarCambios({ colecciones: { pedidos: [...st.coleccion('pedidos'), ped] } });
      await o.entregar('q1', { pagaAhora: true, metodo: 'efectivo' });
      return st.coleccion('ventas').find((v) => v.items[0].productoId === pid).items[0].joya;
    }, anillo.id);
    afirmar(r && r.tipoJoya === 'anillo' && r.talla === '7', JSON.stringify(r));
  });
  await caso('respaldo y restauración: las características y la copia de la venta viajan y vuelven iguales', async () => {
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js'); const st = await import('./src/core/state.js');
      const antes = JSON.stringify([st.coleccion('inventario'), st.coleccion('ventas')]);
      const { texto } = await b.prepararRespaldo(); const a = await b.analizarRespaldo(texto);
      if (!a.ok) return 'respaldo inválido: ' + a.errores.slice(0, 3).join('; ');
      await b.restaurarRespaldo(a);
      return antes === JSON.stringify([st.coleccion('inventario'), st.coleccion('ventas')]) ? 'ok' : 'cambió algo';
    });
    afirmar(r === 'ok', r);
  });
  await caso('teléfono angosto (320 px): formulario con la sección técnica, ventana y ficha sin desbordes', async () => {
    await p.setViewportSize({ width: 320, height: 640 });
    await abrirProducto('Anillo solitario'); await p.waitForTimeout(200);
    const a = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('#capas [data-zona="tecnica"] input, #capas [data-zona="tecnica"] select')].filter((i) => i.offsetParent).every((i) => i.getBoundingClientRect().right <= 320));
    await cerrar();
    await p.evaluate((id) => import('./src/core/navigation.js').then((m) => m.pedirHoja('ficha:abrir', { ventaId: id })), ventaId);
    const b = await p.evaluate(() => document.documentElement.scrollWidth <= 320);
    await p.click(`${ULT} [data-accion="ver"]`); await p.waitForSelector(`${ULT} .documento.ft`); await p.waitForTimeout(300);
    const c = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('#capas .hoja-pie .btn')].every((x) => x.getBoundingClientRect().right <= 320));
    await cerrar(); await p.setViewportSize({ width: 390, height: 844 });
    afirmar(a && b && c, `formulario ${a}, ventana ${b}, ficha ${c}`);
  });
  await caso('sin errores en la app', async () => {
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

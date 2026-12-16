// Interfaz (Etapa 5), de extremo a extremo en Chromium: recorre 14 pantallas y 21 hojas en teléfono (390 px), tableta (768 px),
// teléfono angosto (320 px), computador (1280 px) y teléfono en modo oscuro (que debe verse claro, D-42), y exige en todas:
// área de toque de 44 px, nombre accesible en cada control, etiqueta en cada campo, nada que se salga de la
// pantalla, contraste AA del texto (4,5:1; 3:1 si es grande), letra de 12 px o más fuera de los documentos
// (la factura conserva su diseño A4), hojas con role="dialog" y ningún error de JavaScript.
// Uso: node tests/e2e/interfaz.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PUERTO = 8849, BASE = `http://localhost:${PUERTO}`;
const servidor = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html';
  fs.readFile(path.join(RAIZ, rel), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPOS[path.extname(rel)] || 'application/octet-stream' }); r.end(d); });
}).listen(PUERTO);

const afirmarE = (c, m) => { if (!c) throw new Error(m); };
const linea = (id, nombre, precio, cantidad, costo) => ({ productoId: id, nombre, precio, cantidad, costo, caracteristicas: '', foto: '', materiales: [] });
const DATOS = {
  cuentas_config: { nombre: 'Joyería Prueba', moneda: '$', impuesto: 0, siguienteFolio: 8, stockMinimo: 3 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '3001234567', email: 'l@x.co', direccion: 'Calle 1' }, { id: 'c2', nombre: 'Andrés Ruiz', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [
    { id: 'p1', nombre: 'Collar', codigo: 'CO-1', categoria: 'Collares', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false },
    { id: 'p2', nombre: 'Aretes', categoria: 'Aretes', descripcion: '', costo: 10000, margen: 0, precio: 30000, stock: 2, foto: '', stockMinimo: '', sinAlerta: false },
  ],
  cuentas_ventas: [
    { id: 'v1', creadoTs: 1, clienteId: 'c1', clienteNombre: 'Laura Gómez', fecha: '2026-12-01', items: [linea('p1', 'Collar', 90000, 2, 40000)], sumaItems: 180000, subtotal: 180000, impuesto: 0, total: 180000, costoTotal: 80000, gananciaEstimada: 100000, metodoPago: 'credito', fiado: true, abonos: [{ id: 'a1', fecha: '2026-12-01', monto: 50000, metodo: 'efectivo' }] },
    { id: 'v2', creadoTs: 2, folio: 7, clienteId: 'c2', clienteNombre: 'Andrés Ruiz', fecha: '2026-12-02', items: [linea('p2', 'Aretes', 30000, 2, 10000)], sumaItems: 60000, subtotal: 60000, impuesto: 0, total: 60000, costoTotal: 20000, gananciaEstimada: 40000, metodoPago: 'efectivo', fiado: false, abonos: [{ id: 'a3', fecha: '2026-12-02', monto: 60000, metodo: 'efectivo' }] },
  ],
  cuentas_gastos: [{ id: 'g1', fecha: '2026-12-02', descripcion: 'Taxi', monto: 8000, categoria: 'Transporte', tipo: 'general', metodo: 'efectivo' }],
  cuentas_movimientos: [],
  cuentas_pedidos: [{ id: 'pd1', creadoTs: 5, clienteId: 'c1', clienteNombre: 'Laura Gómez', tipo: 'pedido', estado: 'pendiente', fechaEntrega: '2026-12-30', fechaAnticipo: '2026-12-10', anticipo: 10000, anticipoMetodo: 'efectivo', descuentoPct: 0, items: [{ productoId: 'p1', nombre: 'Collar', precio: 90000, cantidad: 1, caracteristicas: '', costo: 0 }], abonos: [{ id: 'b1', fecha: '2026-12-10', monto: 10000, metodo: 'efectivo', nota: 'Anticipo' }], notas: '' }],
};

const RUTAS = ['inicio', 'ventas/ventas', 'ventas/pendientes', 'inventario/productos', 'inventario/stock', 'inventario/historial', 'clientes', 'mas', 'facturas', 'gastos', 'materiales', 'materiales/taller', 'proveedores/compras', 'proveedores/lista', 'reportes/resumen', 'reportes/caja', 'reportes/flujo', 'ajustes'];
const HOJAS = [
  ['venta:nueva', {}], ['venta:ver', { ventaId: 'v1' }], ['factura:ver', { ventaId: 'v2' }], ['venta:devolver', { ventaId: 'v2' }],
  ['pendiente:nuevo', {}], ['pendiente:ver', { pendienteId: 'pd1' }], ['gasto:nuevo', {}], ['creditos:lista', {}], ['credito:abono', { ventaId: 'v1' }], ['venta:anular', { ventaId: 'v2' }],
  ['material:nuevo', {}], ['material:compra', {}],
  ['proveedor:nuevo', {}], ['compra:nueva', {}], ['compra:detalle', { id: 'cmp1' }], ['compra:pagar', { id: 'cmp1' }], ['compra:recibir', { id: 'cmp1' }],
  ['transformacion:nueva', {}], ['orden:nueva', {}], ['orden:ver', { id: 'ot1' }], ['orden:terminar', { id: 'ot1' }],
];
const CLICS = [['inventario/productos', '#contenido .fila[data-id="p1"]', 'producto'],
  ['materiales', '#contenido .fila[data-material]', 'material'], ['materiales', '#contenido .fila[data-lote]', 'lote'], ['proveedores/lista', '#contenido .fila[data-proveedor]', 'proveedor'], ['materiales/taller', '#contenido .fila[data-transformacion]', 'transformacion'], ['materiales/taller', '#contenido .fila[data-orden]', 'orden'], ['clientes', '#contenido .fila[data-id="c1"]', 'cliente'],
  ...['negocio', 'factura', 'garantia', 'productos', 'moneda', 'gramera', 'respaldo', 'eliminados', 'historial', 'bloqueo'].map((s) => ['ajustes', `[data-seccion="${s}"]`, 'ajustes:' + s])];

async function medir(p, nombre) {
  return p.evaluate((nombre) => {
    const capa = document.querySelector('#capas .velo:last-child');
    const raiz = capa || document.body;
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]'); };
    const desc = (e) => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + (e.dataset.accion ? `[${e.dataset.accion}]` : '') + ' «' + (e.textContent || e.getAttribute('aria-label') || e.value || '').trim().slice(0, 25) + '»';
    const inter = [...raiz.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],summary')].filter(vis).filter((e) => !(capa === null && e.closest('#capas')));
    const pequenos = inter.filter((e) => { const r = e.getBoundingClientRect(); if (e.matches('input[type=checkbox],input[type=radio]') && e.closest('label')) { const l = e.closest('label').getBoundingClientRect(); return l.height < 44; } return r.height < 44 && !(e.tagName === 'A' && e.closest('p')); }).map((e) => `${desc(e)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
    const sinNombre = inter.filter((e) => !(e.textContent || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title') && !(e.labels && e.labels.length) && !e.getAttribute('placeholder')).map(desc);
    const campos = [...raiz.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis);
    const sinEtiqueta = campos.filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map(desc);
    const ancho = innerWidth;
    const desborde = document.scrollingElement.scrollWidth > ancho + 1 ? [`página ${document.scrollingElement.scrollWidth}px > ${ancho}px`] : [];
    [...raiz.querySelectorAll('*')].filter(vis).forEach((e) => { const r = e.getBoundingClientRect(); if (r.right > ancho + 2 && !e.closest('.chips,.segmentos,[style*=overflow],.tabla-scroll') && getComputedStyle(e.parentElement || e).overflowX === 'visible') desborde.push(desc(e) + ' right=' + Math.round(r.right)); });
    // Contraste del texto
    const rgb = (c) => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const fondo = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if ((c[3] === undefined ? 1 : c[3]) > 0.5) return c; } return [255, 255, 255]; };
    const bajos = [], letraChica = [];
    const textos = [...raiz.querySelectorAll('*')].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    for (const e of textos) {
      const s = getComputedStyle(e); const fs = parseFloat(s.fontSize); const peso = parseInt(s.fontWeight, 10);
      const c = rgb(s.color), f = fondo(e); const a = c[3] === undefined ? 1 : c[3];
      const mix = c.slice(0, 3).map((v, i) => v * a + f[i] * (1 - a));
      const l1 = lum(mix), l2 = lum(f); const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const grande = fs >= 24 || (fs >= 18.66 && peso >= 700);
      if (ratio < (grande ? 3 : 4.5) && !e.closest('[disabled],:disabled')) bajos.push(`${desc(e)} ${ratio.toFixed(2)}:1 ${fs}px`);
      if (fs < 12 && !e.closest('.documento')) letraChica.push(`${desc(e)} ${fs}px`);
    }
    const dialogo = capa ? capa.querySelector('[role=dialog],[role=alertdialog]') : null;
    const h1 = document.querySelectorAll('h1').length;
    return { nombre, pequenos, sinNombre, sinEtiqueta, desborde: desborde.slice(0, 8), bajos: [...new Set(bajos)], letraChica: [...new Set(letraChica)], dialogo: capa ? !!dialogo : null, h1 };
  }, nombre);
}

(async () => {
  const nav = await chromium.launch();
  const informe = {};
  for (const [disp, vp, esquema] of [['telefono', { width: 390, height: 844 }, 'light'], ['telefono-angosto', { width: 320, height: 640 }, 'light'], ['tableta', { width: 768, height: 1024 }, 'light'], ['computador', { width: 1280, height: 800 }, 'light'], ['telefono-oscuro', { width: 390, height: 844 }, 'dark']]) {
    const ctx = await nav.newContext({ viewport: vp, serviceWorkers: 'block', colorScheme: esquema });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000);
    const errores = []; p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(BASE + '/index.html');
    await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
    await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
    await p.reload(); await p.waitForSelector('.pestanas', { state: 'attached' }); await p.waitForTimeout(700);
    // Etapa 6: materiales y lotes (no existen en la app anterior; se crean con sus casos de uso).
    await p.evaluate(() => import('./src/operations/materials.js').then(async (o) => {
      const m = await o.guardarMaterial(null, { nombre: 'Oro 18k' });
      await o.registrarPrecioMaterial(m.id, { precio: 300000 });
      const r = await o.comprarMaterial(m.id, { pesoNeto: 12.345, pesoBruto: 13, leyDeclarada: 750, costo: 2500000, descripcion: 'Cadena rota con un nombre bastante largo', vendedor: 'Don Luis' });
      await o.moverLote(r.lote.id, { tipo: 'salida', peso: 2, motivo: 'Al taller' });
    }));
    // Etapa 6, bloque 3: un proveedor con una compra a medio recibir y a medio pagar (id fija para abrir sus hojas).
    await p.evaluate(() => import('./src/operations/suppliers.js').then(async (o) => {
      const pv = await o.guardarProveedor(null, { nombre: 'Distribuidora de Joyas con un nombre largo', telefono: '3001234567' });
      const s = await import('./src/core/state.js');
      const m = s.coleccion('materiales')[0];
      const c = await o.registrarCompra({ proveedorId: pv.id, lineas: [{ tipo: 'producto', productoId: 'p1', cantidad: 4, costoUnitario: 20000 }, { tipo: 'material', materialId: m.id, pesoNeto: 5, leyDeclarada: 750, costo: 1200000 }], pago: { monto: 300000, metodo: 'efectivo' } });
      const db = await import('./src/data/database.js');
      await db.guardarCambios({ colecciones: { compras: s.coleccion('compras').map((x) => (x.id === c.id ? { ...x, id: 'cmp1' } : x)), gastos: s.coleccion('gastos').map((g) => (g.compraId === c.id ? { ...g, compraId: 'cmp1' } : g)) } });
    }));
    // Etapa 6, bloque 4: una fundición y una orden de trabajo abierta con material (id fija para abrir sus hojas).
    await p.evaluate(() => import('./src/operations/fabrication.js').then(async (f) => {
      const s = await import('./src/core/state.js');
      const l = s.coleccion('lotes')[0];
      const m = s.coleccion('materiales')[0];
      await f.registrarTransformacion({ tipo: 'fundicion', origen: [{ loteId: l.id, peso: 3 }], resultado: [{ materialId: m.id, pesoNeto: 2.9, leyDeclarada: 750, descripcion: 'Lingote' }] });
      const o = await f.crearOrden({ descripcion: 'Anillo de compromiso con un nombre bastante largo' });
      const db = await import('./src/data/database.js');
      await db.guardarCambios({ colecciones: { ordenesTrabajo: s.coleccion('ordenesTrabajo').map((x) => (x.id === o.id ? { ...x, id: 'ot1' } : x)) } });
      await f.entregarMaterial('ot1', { loteId: l.id, peso: 1.5 });
    }));
    await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
    const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
    const res = [];
    for (const r of RUTAS) { await cerrar(); const t = Date.now(); await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForTimeout(250); const m = await medir(p, 'ruta:' + r); m.ms = Date.now() - t; res.push(m); }
    for (const [h, d] of HOJAS) { await cerrar(); await p.evaluate(([a, b]) => import('./src/core/navigation.js').then((m) => m.pedirHoja(a, b)), [h, d]); await p.waitForTimeout(300); if (h === 'venta:nueva') { await p.click('#capas .velo:last-child .fila[data-cliente="c1"]').catch(() => {}); await p.waitForTimeout(200); } res.push(await medir(p, 'hoja:' + h)); }
    for (const [r, sel, n] of CLICS) { await cerrar(); await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForTimeout(250); try { await p.click(sel); await p.waitForTimeout(300); res.push(await medir(p, 'hoja:' + n)); } catch (e) { res.push({ nombre: 'hoja:' + n, fallo: e.message.split('\n')[0] }); } }
    await cerrar();
    // D-42 (Etapa 6): la app es siempre clara, también con el teléfono en modo oscuro.
    const claro = await p.evaluate(() => { const c = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) || []).map(Number); return { fondo: c.join(','), claro: c.length >= 3 && c[0] > 200 && c[1] > 200 && c[2] > 200, esquema: getComputedStyle(document.documentElement).colorScheme }; });
    informe[disp] = { pantallas: res, errores, claro };
    await ctx.close();
  }
  // ---- Formularios: Enter guarda (Etapa 5) ----
  const extra = [];
  {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000);
    const errores = []; p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(BASE + '/index.html');
    await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
    await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
    await p.reload(); await p.waitForSelector('.pestanas', { state: 'attached' }); await p.waitForTimeout(600);
    const ULT = '#capas .velo:last-child';
    const clientes = () => p.evaluate(() => import('./src/core/state.js').then((m) => m.coleccion('clientes').map((c) => c.nombre)));
    const prueba = async (nombre, fn) => { try { await fn(); extra.push(['OK', nombre, '']); } catch (e) { extra.push(['FALLA', nombre, e.message.split('\n')[0]]); } };
    await prueba('formularios · Enter en un campo vacío obligatorio muestra el error y no guarda', async () => {
      await p.evaluate(() => { location.hash = '#/clientes'; }); await p.waitForTimeout(300);
      await p.click('#accionMovil'); await p.waitForSelector(`${ULT} #f_nombre`);
      afirmarE((await p.getAttribute(`${ULT} #f_nombre`, 'enterkeyhint')) === 'done', 'sin enterkeyhint');
      await p.focus(`${ULT} #f_nombre`); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      afirmarE(!(await p.$eval(`${ULT} #f_nombre-error`, (e) => e.hidden)) && (await clientes()).length === 2, 'guardó o no avisó');
    });
    await prueba('formularios · Enter en la dirección (varias líneas) no guarda; Enter en el teléfono sí guarda', async () => {
      await p.fill(`${ULT} #f_nombre`, 'Marta Ríos'); await p.focus(`${ULT} #f_direccion`); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      afirmarE((await clientes()).length === 2 && (await p.$(`${ULT} #f_nombre`)), 'guardó desde el área de texto');
      await p.focus(`${ULT} #f_telefono`); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
      afirmarE((await clientes()).includes('Marta Ríos') && !(await p.$('#capas .velo')), 'no guardó con Enter');
    });
    await prueba('formularios · el asistente de venta no guarda con Enter (busca productos)', async () => {
      await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.pedirHoja('venta:nueva', {})));
      await p.click(`${ULT} .fila[data-cliente="c1"]`); await p.fill(`${ULT} #w_producto`, 'Coll'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      afirmarE(await p.$(`${ULT} #w_producto`), 'se cerró el asistente');
      await p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
    });
    extra.push([errores.length ? 'FALLA' : 'OK', 'formularios · sin errores de JavaScript', errores.join(' | ')]);
    await ctx.close();
  }
  await nav.close(); servidor.close();
  const resultados = [...extra];
  const CRITERIOS = [['pequenos', 'área de toque menor de 44 px'], ['sinNombre', 'controles sin nombre'], ['sinEtiqueta', 'campos sin etiqueta'], ['desborde', 'se sale de la pantalla'], ['bajos', 'contraste bajo'], ['letraChica', 'letra menor de 12 px']];
  for (const [d, { pantallas, errores }] of Object.entries(informe)) {
    for (const [k, texto] of CRITERIOS) {
      const malos = pantallas.filter((x) => x[k] && x[k].length).map((x) => `${x.nombre}: ${x[k].slice(0, 2).join(' | ')}`);
      resultados.push([malos.length ? 'FALLA' : 'OK', `${d} · ${pantallas.length} pantallas sin ${texto}`, malos.slice(0, 3).join(' ;; ')]);
    }
    const sinAbrir = pantallas.filter((x) => x.fallo).map((x) => x.nombre + ': ' + x.fallo);
    const sinRol = pantallas.filter((x) => x.dialogo === false).map((x) => x.nombre);
    resultados.push([sinAbrir.length || sinRol.length ? 'FALLA' : 'OK', `${d} · todas las hojas abren y son diálogos accesibles`, [...sinAbrir, ...sinRol].join(' ;; ')]);
    resultados.push([errores.length ? 'FALLA' : 'OK', `${d} · sin errores de JavaScript`, errores.join(' | ')]);
    const cl = informe[d].claro;
    resultados.push([cl.claro && /light/.test(cl.esquema) && !/dark/.test(cl.esquema) ? 'OK' : 'FALLA', `${d} · se ve clara (D-42: siempre claro)`, JSON.stringify(cl)]);
  }
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '');
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

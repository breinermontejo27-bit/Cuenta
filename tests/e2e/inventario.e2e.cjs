// Auditoría de inventario, paso 1 (dic-2026), de extremo a extremo en Chromium: al editar un producto desde su
// formulario se conservan los campos que el formulario no maneja (peso, quilataje…). Lo demás sigue igual.
// Uso: node tests/e2e/inventario.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8841, BASE = `http://localhost:${PUERTO}`;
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
// En el orden en que el formulario (paso 2) guarda los datos de joyería.
const EXTRA = { material: 'Oro amarillo', quilataje: '18k', ley: '750', peso: 3.2, talla: '7', dimensiones: '2 × 1,5 cm' };
const JOYA = { id: 'p1', nombre: 'Anillo solitario', categoria: 'Anillos', descripcion: 'Oro 18k', costo: 300000, margen: 50, precio: 450000, stock: 3, foto: '', stockMinimo: 1, sinAlerta: false, ...EXTRA };
const DATOS = {
  cuentas_config: { nombre: 'Joyería de prueba', moneda: '$', impuesto: 0, siguienteFolio: 1 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [JOYA, { id: 'p3', nombre: 'Llavero', categoria: '', descripcion: '', costo: 5000, margen: 0, precio: 12000, stock: 8, foto: '', stockMinimo: '', sinAlerta: false }, { id: 'p2', nombre: 'Cadena', categoria: 'Cadenas', descripcion: '', costo: 80000, margen: 40, precio: 112000, stock: 5, foto: '', stockMinimo: '', sinAlerta: false, peso: 6.5 }],
  cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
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
  const ir = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(150); };
  const producto = (id) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion('inventario').find((q) => q.id === x)), id);
  const abrir = async (id) => { await ir('#/inventario/productos'); await p.click(`#contenido .fila[data-id="${id}"]`); await p.waitForSelector(`${ULT} #f_nombre`); };
  const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
  const guardar = async () => { await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForFunction(() => !document.querySelector('#capas .velo')); };
  const extrasIntactos = (x, m) => { for (const [k, v] of Object.entries(EXTRA)) afirmar(JSON.stringify(x[k]) === JSON.stringify(v), `${m}: se perdió o cambió "${k}" → ${JSON.stringify(x[k])}`); };

  await caso('I1 · los productos con peso, quilataje, etc. se importan con esos campos', async () => {
    extrasIntactos(await producto('p1'), 'al importar');
  });
  await caso('I2 · editar desde el formulario sin cambiar nada: no se pierde ningún campo', async () => {
    await abrir('p1'); await guardar();
    const x = await producto('p1');
    afirmar(JSON.stringify(x) === JSON.stringify(JOYA), 'el producto cambió: ' + JSON.stringify(x));
  });
  await caso('I3 · cambiar nombre y precio: cambian solo esos dos; peso, quilataje y los demás quedan intactos (y tras recargar)', async () => {
    await abrir('p1');
    await p.fill(`${ULT} #f_nombre`, 'Anillo solitario 18k'); await p.fill(`${ULT} #f_precio`, '480000'); await p.dispatchEvent(`${ULT} #f_precio`, 'input');
    await guardar();
    await p.reload(); await p.waitForSelector('.pestanas');
    const x = await producto('p1');
    afirmar(x.nombre === 'Anillo solitario 18k' && x.precio === 480000, 'no guardó nombre/precio: ' + JSON.stringify(x));
    extrasIntactos(x, 'tras editar y recargar');
    afirmar(x.costo === 300000 && x.stock === 3 && x.categoria === 'Anillos' && x.stockMinimo === 1, 'cambió otro campo del formulario: ' + JSON.stringify(x));
  });
  await caso('I4 · vaciar a propósito categoría, descripción y aviso, y pasar a servicio: quedan vacíos; los adicionales se conservan', async () => {
    await abrir('p1');
    await p.fill(`${ULT} #f_categoria`, ''); await p.fill(`${ULT} #f_descripcion`, ''); await p.fill(`${ULT} #f_umbral`, '');
    await p.check(`${ULT} #f_servicio`);
    await guardar();
    const x = await producto('p1');
    afirmar(x.categoria === '' && x.descripcion === '' && x.stockMinimo === '' && x.stock === '', 'no se vaciaron: ' + JSON.stringify(x));
    extrasIntactos(x, 'tras vaciar campos');
    const m = await p.evaluate(() => import('./src/core/state.js').then((s) => s.coleccion('movimientos').filter((q) => q.productoId === 'p1')));
    afirmar(m.length === 1 && m[0].tipo === 'ajuste' && m[0].stockAnterior === 3 && m[0].stockNuevo === 0, 'movimiento de ajuste: ' + JSON.stringify(m));
    // se devuelve a producto con unidades para los casos siguientes
    await abrir('p1'); await p.uncheck(`${ULT} #f_servicio`); await p.fill(`${ULT} #f_stock`, '3'); await guardar();
  });
  await caso('I5 · producto nuevo desde el formulario: mismos campos de siempre, arranca en 0 y con su alta', async () => {
    await ir('#/inventario/productos'); await p.click('#accionMovil');
    await p.fill(`${ULT} #f_nombre`, 'Aretes'); await p.fill(`${ULT} #f_costo`, '50000'); await p.fill(`${ULT} #f_precio`, '90000');
    await guardar();
    const r = await p.evaluate(() => import('./src/core/state.js').then((s) => { const x = s.coleccion('inventario').find((q) => q.nombre === 'Aretes'); return { x, alta: s.coleccion('movimientos').find((m) => m.productoId === x.id) }; }));
    afirmar(JSON.stringify(Object.keys(r.x)) === JSON.stringify(['id', 'nombre', 'categoria', 'descripcion', 'costo', 'margen', 'precio', 'stock', 'foto', 'stockMinimo', 'sinAlerta']), 'campos: ' + Object.keys(r.x));
    afirmar(r.x.stock === 0 && r.x.costo === 50000 && r.x.precio === 90000, JSON.stringify(r.x));
    afirmar(r.alta && r.alta.tipo === 'alta' && r.alta.stockNuevo === 0, 'alta: ' + JSON.stringify(r.alta));
  });
  await caso('I6 · compra desde el producto y venta: stock y costo como siempre, sin perder los campos adicionales', async () => {
    await abrir('p1'); await p.click(`${ULT} [data-accion="compra"]`);
    await p.fill(`${ULT} #c_cantidad`, '2'); await p.fill(`${ULT} #c_costo`, '330000');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForFunction(() => !document.querySelector('#capas .velo'));
    let x = await producto('p1');
    afirmar(x.stock === 5 && Math.abs(x.costo - (3 * 300000 + 2 * 330000) / 5) < 1e-6, 'compra: ' + JSON.stringify(x));
    extrasIntactos(x, 'tras la compra');
    await p.evaluate(async () => {
      const st = await import('./src/core/state.js'); const v = await import('./src/operations/sales.js');
      const prod = st.coleccion('inventario').find((q) => q.id === 'p1');
      await v.registrarVenta({ clienteId: 'c1', carrito: [{ productoId: 'p1', nombre: prod.nombre, precioCatalogo: prod.precio, precioUnit: prod.precio, costo: prod.costo, cantidad: 1, stockDisponible: prod.stock }], descuento: { tipo: 'monto', valor: 0 }, notas: '', medio: 'efectivo', montos: {} });
    });
    x = await producto('p1');
    afirmar(x.stock === 4, 'la venta no descontó 1 unidad: ' + x.stock);
    extrasIntactos(x, 'tras la venta');
  });
  await caso('I7 · respaldo y restauración: los campos adicionales viajan en el archivo y vuelven igual', async () => {
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js'); const st = await import('./src/core/state.js');
      const { texto } = await b.prepararRespaldo();
      const enArchivo = JSON.parse(texto).datos.inventario.find((q) => q.id === 'p1');
      const a = b.analizarRespaldo(texto);
      if (!a.ok) return { error: a.errores.slice(0, 3).join('; ') };
      await b.restaurarRespaldo(a);
      return { enArchivo, tras: st.coleccion('inventario').find((q) => q.id === 'p1'), p2: st.coleccion('inventario').find((q) => q.id === 'p2') };
    });
    afirmar(!r.error, r.error);
    extrasIntactos(r.enArchivo, 'en el archivo de respaldo');
    extrasIntactos(r.tras, 'tras restaurar');
    afirmar(r.p2.peso === 6.5, 'p2 perdió el peso');
  });
  // ================= Paso 2 · datos de joyería =================
  await caso('J1 · la sección "Datos de joyería" está cerrada en un producto sin datos y abierta, con sus valores, en uno con datos', async () => {
    await abrir('p3');
    afirmar(await p.locator(`${ULT} [data-zona="joyeria"]`).count() === 1, 'no hay sección de joyería');
    afirmar(!(await p.$eval(`${ULT} [data-zona="joyeria"]`, (d) => d.open)), 'abierta sin datos');
    afirmar(await p.locator(`${ULT} [data-resumen-joyeria]`).count() === 0, 'resumen sin datos');
    await cerrar();
    await abrir('p1');
    afirmar(await p.$eval(`${ULT} [data-zona="joyeria"]`, (d) => d.open), 'cerrada con datos');
    const vals = await p.evaluate(() => ['material', 'quilataje', 'ley', 'peso', 'talla', 'dimensiones'].map((c) => document.querySelector('#capas .velo:last-child #f_' + c).value));
    afirmar(JSON.stringify(vals) === JSON.stringify(['Oro amarillo', '18k', '750', '3,2', '7', '2 × 1,5 cm']), 'valores: ' + vals);
    const res = await p.textContent(`${ULT} [data-resumen-joyeria]`);
    afirmar(res.includes('Oro amarillo 18k') && res.includes('Ley 750') && res.includes('3,2 g') && res.includes('Talla 7'), 'resumen: ' + res);
    await cerrar();
  });
  await caso('J2 · escribir datos de joyería en un producto: se guardan (peso con coma como número) y se ven en el detalle', async () => {
    await abrir('p3');
    await p.click(`${ULT} [data-zona="joyeria"] summary`);
    await p.fill(`${ULT} #f_tipoPieza`, 'Dije'); await p.fill(`${ULT} #f_material`, 'Plata'); await p.fill(`${ULT} #f_ley`, '925');
    await p.fill(`${ULT} #f_peso`, '2,75'); await p.fill(`${ULT} #f_longitud`, '3'); await p.fill(`${ULT} #f_dimensiones`, '3 × 2 cm');
    await guardar();
    const x = await producto('p3');
    afirmar(x.tipoPieza === 'Dije' && x.material === 'Plata' && x.ley === '925' && x.peso === 2.75 && x.longitud === 3 && x.dimensiones === '3 × 2 cm' && !('talla' in x) && !('quilataje' in x), JSON.stringify(x));
    afirmar(x.precio === 12000 && x.costo === 5000 && x.stock === 8, 'cambió precio/costo/unidades: ' + JSON.stringify(x));
    const movs = await p.evaluate(() => import('./src/core/state.js').then((s) => s.coleccion('movimientos').filter((m) => m.productoId === 'p3').length));
    afirmar(movs === 0, 'creó movimientos de inventario');
    await abrir('p3');
    afirmar((await p.textContent(`${ULT} [data-resumen-joyeria]`)).includes('Dije · Plata · Ley 925 · 2,75 g · 3 cm · 3 × 2 cm'), await p.textContent(`${ULT} [data-resumen-joyeria]`));
    await cerrar();
  });
  await caso('J3 · peso inválido: no guarda, abre la sección y muestra el error junto al campo', async () => {
    await abrir('p3');
    await p.fill(`${ULT} #f_peso`, '0');
    await p.evaluate(() => { document.querySelector('#capas .velo:last-child [data-zona="joyeria"]').open = false; }); // cerrada a propósito
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const d = document.querySelector('#capas .velo:last-child [data-zona="joyeria"]'); const c = d.querySelector('[data-campo="f_peso"]'); return { abierta: d.open, error: c.classList.contains('error'), msg: c.querySelector('.mensaje').textContent, foco: document.activeElement && document.activeElement.id }; });
    afirmar(r.abierta && r.error && /mayor que 0/.test(r.msg) && r.foco === 'f_peso', JSON.stringify(r));
    afirmar((await producto('p3')).peso === 2.75, 'guardó el peso inválido');
    await cerrar();
  });
  await caso('J4 · vaciar un dato de joyería lo quita; los demás datos y campos quedan igual', async () => {
    await abrir('p1'); await p.fill(`${ULT} #f_talla`, ''); await guardar();
    const x = await producto('p1');
    afirmar(!('talla' in x) && x.quilataje === '18k' && x.peso === 3.2 && x.material === 'Oro amarillo', JSON.stringify(x));
    await abrir('p1'); await p.fill(`${ULT} #f_talla`, '7'); await guardar();
  });
  await caso('J5 · un producto sin datos de joyería queda idéntico al guardarlo (no se agregan campos vacíos)', async () => {
    const antes = await producto('p2'); const otro = { ...antes }; delete otro.peso;
    await p.evaluate((o) => import('./src/core/state.js').then(async (s) => { const db = await import('./src/data/database.js'); await db.guardarCambios({ colecciones: { inventario: s.coleccion('inventario').map((x) => (x.id === 'p2' ? o : x)) } }); }), otro);
    await abrir('p2'); await guardar();
    const x = await producto('p2');
    afirmar(JSON.stringify(Object.keys(x)) === JSON.stringify(['id', 'nombre', 'categoria', 'descripcion', 'costo', 'margen', 'precio', 'stock', 'foto', 'stockMinimo', 'sinAlerta']), 'campos: ' + Object.keys(x));
  });
  await caso('J6 · sugerencias: los valores escritos en el inventario aparecen en la lista del campo', async () => {
    await abrir('p2');
    const ops = await p.evaluate(() => [...document.querySelectorAll('#capas .velo:last-child #lista_material option')].map((o) => o.value));
    afirmar(ops.includes('Oro amarillo') && ops.includes('Plata') && new Set(ops).size === ops.length, ops.join(','));
    await cerrar();
  });
  await caso('J7 · teléfono angosto (320 px) con la sección abierta: nada se sale de la pantalla', async () => {
    await p.setViewportSize({ width: 320, height: 640 });
    await abrir('p1'); await p.waitForTimeout(200);
    const r = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('#capas .velo:last-child [data-zona="joyeria"] input')].every((i) => i.getBoundingClientRect().right <= 320));
    await cerrar(); await p.setViewportSize({ width: 390, height: 844 });
    afirmar(r, 'hay desborde');
  });
  await caso('I8 · sin errores en la app', async () => {
    const anotados = await p.evaluate(() => import('./src/core/errors.js').then((m) => m.erroresRegistrados()));
    afirmar(!anotados.length && !p.errores.length, JSON.stringify(anotados).slice(0, 200) + p.errores.join(' | '));
  });

  await nav.close();
  servidor.close();
  for (const [e, n, d, ms] of resultados) console.log(`${e.padEnd(5)} ${n} ${d ? '→ ' + d : ''} (${ms} ms)`);
  const ok = resultados.filter((r) => r[0] === 'OK').length;
  console.log(`\n${ok}/${resultados.length} casos correctos`);
  process.exit(ok === resultados.length ? 0 : 1);
})();

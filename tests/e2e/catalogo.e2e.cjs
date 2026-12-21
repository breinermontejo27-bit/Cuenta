// Catálogo de exhibición (2.2.0) de extremo a extremo en Chromium: galería, categorías, modelo desde un producto y
// fabricado, fotos múltiples (1000 px), precio en vivo de la pieza y precio propio del fabricado, existencias, archivar
// y recuperar, búsqueda y filtros, referencias eliminadas, permisos, doble toque, respaldos (nuevo y antiguo),
// persistencia, pantallas pequeñas y la corrección de la prenda a medida. El inventario nunca cambia por el catálogo.
// Uso: node tests/e2e/catalogo.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8900, BASE = `http://localhost:${PUERTO}`;
const servidor = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html';
  fs.readFile(path.join(RAIZ, rel), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPOS[path.extname(rel)] || 'application/octet-stream' }); r.end(d); });
}).listen(PUERTO);

const resultados = [];
async function caso(nombre, fn) {
  const t = Date.now();
  if (process.env.VERBOSO) console.error('… ' + nombre);
  try { await fn(); resultados.push(['OK', nombre, '', Date.now() - t]); } catch (e) {
    if (process.env.CAPTURAS && caso.pagina) await caso.pagina.screenshot({ path: path.join(process.env.CAPTURAS, nombre.slice(0, 3).trim() + '.png') }).catch(() => {}); resultados.push(['FALLA', nombre, (process.env.VERBOSO ? e.message.split('\n').slice(0, 12).join(' ¶ ') : e.message.split('\n')[0]) + (process.env.VERBOSO ? ' @ ' + (e.stack.split('\n').find((l) => l.includes('catalogo.e2e')) || '') : ''), Date.now() - t]); }
}
const afirmar = (c, m) => { if (!c) throw new Error(m); };
const ULT = '#capas .velo:last-child';
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const DATOS = {
  cuentas_config: { nombre: 'Joyería', moneda: '$', impuesto: 0, siguienteFolio: 1 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [
    { id: 'p1', nombre: 'Cadena cartier 50 cm', codigo: 'CA-50', categoria: 'Cadenas', descripcion: 'Oro 18k nacional', precio: 450000, costo: 300000, margen: '', stock: 0, foto: JPG, esJoya: true, tipoJoya: 'cadena', material: 'Oro', colorMetal: 'Amarillo', quilatajeDeclarado: '18k', longitud: 50 },
    { id: 'p2', nombre: 'Anillo solitario', codigo: 'AN-7', categoria: 'Anillos', precio: 120000, costo: 60000, margen: '', stock: 2, esJoya: true, tipoJoya: 'anillo', material: 'Plata', talla: '7' },
    { id: 'b1', nombre: 'Balín #4', codigo: 'BA-4', categoria: 'Insumos', precio: 5000, costo: 2000, margen: '', stock: 100 },
    { id: 'h1', nombre: 'Hilo encerado', categoria: 'Insumos', precio: 1000, costo: 300, margen: '', stock: '' },
    { id: 'br', nombre: 'Broche langosta', categoria: 'Insumos', precio: 8000, costo: 3000, margen: '', stock: 10 },
    { id: 'x1', nombre: 'Llavero', categoria: 'Accesorios', precio: 9000, costo: 1000, margen: '', stock: 3 },
  ],
  cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  caso.pagina = p;
  p.dialogos = []; p.on('dialog', (d) => { p.dialogos.push(d.message()); d.dismiss(); });
  p.errores = []; p.on('pageerror', (e) => p.errores.push(e.message));
  await p.goto(BASE + '/index.html');
  await p.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, DATOS);
  await p.evaluate(() => Promise.all(['orisma', 'orisma-respaldos'].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); }))));
  await p.reload(); await p.waitForSelector('.pestanas');
  await p.waitForTimeout(600);

  const cerrar = () => p.evaluate(() => import('./src/core/navigation.js').then((m) => m.cerrarTodasLasHojas()));
  const col = (c) => p.evaluate((x) => import('./src/core/state.js').then((m) => m.coleccion(x)), c);
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });
  const errorDe = (id) => p.evaluate(([u, i]) => { const c = document.querySelector(`${u} [data-campo="${i}"]`); return c && c.classList.contains('error') ? c.querySelector('.mensaje').textContent.trim() : ''; }, [ULT, id]);
  // Los avisos (toasts) de pasos anteriores pueden tapar un botón de la hoja: se quitan antes de cada pantalla.
  const sinAvisos = () => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  const irCatalogo = async () => { await cerrar(); await sinAvisos(); await p.goto(BASE + '/index.html#/catalogo'); await p.waitForSelector('#contenido'); await p.waitForTimeout(250); };
  const tarjetas = () => p.$$eval('#contenido .modelo-tarjeta', (b) => b.map((x) => ({ nombre: x.querySelector('.modelo-nombre').textContent.trim(), categoria: x.querySelector('.modelo-categoria').textContent.trim(), precio: x.querySelector('.modelo-precio').textContent.trim(), alerta: !!x.querySelector('.modelo-alerta'), foto: !!x.querySelector('img') })));
  const buscar = async (t) => { await p.fill('#campoBuscar', t); await p.waitForTimeout(150); };
  // El inventario (productos y movimientos) para comprobar que el catálogo nunca lo cambia.
  const huellaInventario = () => p.evaluate(() => import('./src/core/state.js').then((m) => JSON.stringify([m.coleccionCompleta('inventario'), m.coleccionCompleta('movimientos'), m.coleccionCompleta('ventas'), m.coleccionCompleta('pedidos')])));
  // Una foto grande (2000 × 1500) generada en la página, como la que tomaría un teléfono.
  const fotoGrande = async (color) => Buffer.from(await p.evaluate((c) => { const l = document.createElement('canvas'); l.width = 2000; l.height = 1500; const g = l.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 2000, 1500); g.fillStyle = '#fff'; g.fillRect(300, 300, 900, 500); return l.toDataURL('image/png').split(',')[1]; }, color), 'base64');
  const medidas = (ref) => p.evaluate((r) => import('./src/ui/html.js').then((h) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.onerror = () => ok(null); i.src = h.imagenSegura(r); })), ref);
  // Cambiar de usuario en la app pasa por la pantalla de inicio; aquí se cambia el rol y se navega igual.
  const comoRol = async (rol) => { await p.evaluate((r) => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: r })), rol); await p.goto(BASE + '/index.html#/inicio'); await p.waitForTimeout(150); };
  const inventarioInicial = await huellaInventario();

  await caso('K1 · «Catálogo» en Más y en la barra lateral; catálogo vacío con «Nuevo modelo» para el dueño', async () => {
    await p.goto(BASE + '/index.html#/mas'); await p.waitForSelector('[data-destino="catalogo"]');
    await p.click('[data-destino="catalogo"]'); await p.waitForTimeout(300);
    afirmar(await p.textContent('#tituloPantalla') === 'Catálogo', await p.textContent('#tituloPantalla'));
    afirmar((await p.textContent('#contenido')).includes('Tu catálogo está vacío'), 'sin estado vacío');
    afirmar(await p.isVisible('#accionMovil') && (await p.textContent('#accionMovil')).includes('Nuevo modelo'), 'sin botón');
    afirmar(await p.$('.lateral [data-modulo="catalogo"]'), 'no está en la barra lateral');
  });

  await caso('K2 · categorías: sugeridas, crear, nombre repetido, cambiar nombre, ordenar, archivar y recuperar', async () => {
    await irCatalogo();
    await p.click('#contenido [data-accion="categorias"]'); await p.waitForSelector(`${ULT} [data-accion="sugeridas"]`);
    await p.click(`${ULT} [data-accion="sugeridas"]`); await p.waitForTimeout(300);
    let nombres = await p.$$eval(`${ULT} .lista-categorias .fila-titulo`, (x) => x.map((y) => y.textContent));
    afirmar(nombres.join(',') === 'Pulseras,Cadenas,Anillos,Aretes,Dijes,Conjuntos', nombres.join(','));
    await p.click(`${ULT} .hoja-pie [data-accion="nueva"]`); await p.waitForSelector(`${ULT} #cc_nombreCategoria`);
    await p.fill(`${ULT} #cc_nombreCategoria`, 'pulseras'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(200);
    afirmar((await errorDe('cc_nombreCategoria')).includes('Ya hay una categoría'), 'sin error de repetida');
    await p.fill(`${ULT} #cc_nombreCategoria`, 'Tobilleras'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    const tob = (await col('categoriasCatalogo')).find((c) => c.nombre === 'Tobilleras');
    afirmar(tob && tob.orden === 6, JSON.stringify(tob));
    // Cambiar el nombre, subir dos lugares, archivar y recuperar.
    await p.click(`${ULT} [data-categoria="${tob.id}"] [data-accion="editar"]`); await p.waitForSelector(`${ULT} #cc_nombreCategoria`);
    await p.fill(`${ULT} #cc_nombreCategoria`, 'Tobilleras finas'); await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(300);
    await p.click(`${ULT} [data-categoria="${tob.id}"] [data-accion="subir"]`); await p.waitForTimeout(250);
    await p.click(`${ULT} [data-categoria="${tob.id}"] [data-accion="subir"]`); await p.waitForTimeout(250);
    nombres = await p.$$eval(`${ULT} .lista-categorias .fila-titulo`, (x) => x.map((y) => y.textContent));
    afirmar(nombres.join(',') === 'Pulseras,Cadenas,Anillos,Aretes,Tobilleras finas,Dijes,Conjuntos', nombres.join(','));
    await p.click(`${ULT} [data-categoria="${tob.id}"] [data-accion="archivar"]`); await p.waitForTimeout(300);
    afirmar((await col('categoriasCatalogo')).find((c) => c.id === tob.id).activo === false, 'no se archivó');
    afirmar((await p.textContent(ULT)).includes('Archivadas'), 'sin sección de archivadas');
    await p.click(`${ULT} [data-categoria="${tob.id}"] [data-accion="recuperar"]`); await p.waitForTimeout(300);
    afirmar((await col('categoriasCatalogo')).find((c) => c.id === tob.id).activo === true, 'no se recuperó');
    await p.click(`${ULT} [data-categoria="${tob.id}"] [data-accion="archivar"]`); await p.waitForTimeout(300);
    await cerrar();
    const chips = await p.$$eval('#contenido [data-grupo="categoria"] .chip', (x) => x.map((y) => y.textContent));
    afirmar(chips.join(',') === 'Todas,Pulseras,Cadenas,Anillos,Aretes,Dijes,Conjuntos', 'chips ' + chips.join(','));
    afirmar(await huellaInventario() === inventarioInicial, 'el inventario cambió');
  });

  let piezaId;
  await caso('K3 · modelo desde un producto: precarga nombre, foto, categoría; fotos extra a 1000 px; el producto no cambia', async () => {
    await irCatalogo();
    await p.click('#accionMovil'); await p.waitForSelector(`${ULT} [data-tipo="pieza"]`);
    await p.click(`${ULT} [data-tipo="pieza"]`); await p.waitForSelector(`${ULT} #buscaProducto`);
    const orden = await p.$$eval(`${ULT} .fila[data-producto] .fila-titulo`, (x) => x.map((y) => y.textContent.trim()));
    afirmar(orden[0] === 'Anillo solitario' && orden[1] === 'Cadena cartier 50 cm' && orden.length === 6, 'joyas primero, todos: ' + orden.join(','));
    await p.fill(`${ULT} #buscaProducto`, 'ca-50'); await p.waitForTimeout(150);
    afirmar((await p.$$(`${ULT} .fila[data-producto]`)).length === 1, 'búsqueda por código');
    await p.click(`${ULT} .fila[data-producto="p1"]`); await p.waitForSelector(`${ULT} #m_nombre`);
    afirmar(await p.inputValue(`${ULT} #m_nombre`) === 'Cadena cartier 50 cm', 'nombre');
    const cadenas = (await col('categoriasCatalogo')).find((c) => c.nombre === 'Cadenas');
    afirmar(await p.inputValue(`${ULT} #m_categoria`) === cadenas.id, 'categoría propuesta ' + await p.inputValue(`${ULT} #m_categoria`));
    afirmar(await p.inputValue(`${ULT} #m_descripcion`) === 'Oro 18k nacional', 'descripción');
    afirmar((await p.textContent(`${ULT} [data-zona="precioPieza"]`)).includes('450.000'), 'precio del producto a la vista');
    afirmar((await p.$$(`${ULT} .fotos-modelo img`)).length === 1, 'foto del producto precargada');
    await p.setInputFiles(`${ULT} [data-fotos-entrada]`, [{ name: 'a.png', mimeType: 'image/png', buffer: await fotoGrande('#b08d57') }, { name: 'b.png', mimeType: 'image/png', buffer: await fotoGrande('#333366') }]);
    await p.waitForFunction((u) => document.querySelectorAll(`${u} .fotos-modelo img`).length === 3, ULT);
    await p.fill(`${ULT} #m_nombre`, 'Cadena Cartier dorada');
    await p.fill(`${ULT} #m_etiquetas`, 'clásica, regalo');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(500);
    afirmar((await ultimoToast()).includes('Modelo creado'), await ultimoToast());
    const [m] = await col('modelos');
    piezaId = m.id;
    afirmar(m.tipo === 'pieza' && m.productoId === 'p1' && m.categoriaId === cadenas.id && m.fotos.length === 3 && m.precio === undefined, JSON.stringify(m).slice(0, 300));
    afirmar(m.negocioId && m.version === 1 && m.creadoEn && m.estadoRegistro === 'activo', 'envoltorio ' + JSON.stringify([m.negocioId, m.version, m.estadoRegistro]));
    afirmar(m.fotos.every((f) => /^archivo:img-/.test(f.foto)), 'las fotos van al almacén de archivos');
    const [w0] = await medidas(m.fotos[0].foto);
    const d1 = await medidas(m.fotos[1].foto), d2 = await medidas(m.fotos[2].foto);
    afirmar(w0 === 1 && d1[0] === 1000 && d1[1] === 750 && d2[0] === 1000, `medidas ${w0} ${d1} ${d2}`);
    afirmar(await huellaInventario() === inventarioInicial, 'el producto o el inventario cambió');
  });

  await caso('K4 · un producto ya vinculado no se puede volver a elegir (un modelo por producto)', async () => {
    await irCatalogo();
    await p.click('#accionMovil'); await p.click(`${ULT} [data-tipo="pieza"]`); await p.waitForSelector(`${ULT} .fila[data-producto="p1"]`);
    afirmar((await p.textContent(`${ULT} .fila[data-producto="p1"]`)).includes('Ya en el catálogo'), 'sin insignia');
    await p.click(`${ULT} .fila[data-producto="p1"]`); await p.waitForTimeout(250);
    afirmar((await ultimoToast()).includes('ya tiene un modelo'), await ultimoToast());
    afirmar(await p.$(`${ULT} #buscaProducto`), 'debió quedarse en la lista');
    await cerrar();
  });

  let fabId;
  await caso('K5 · modelo fabricado: composición, precio propio, ficha con peso informativo; doble toque crea uno solo', async () => {
    await irCatalogo();
    await p.click('#accionMovil'); await p.click(`${ULT} [data-tipo="fabricado"]`); await p.waitForSelector(`${ULT} #mc0_producto`);
    await p.fill(`${ULT} #m_nombre`, 'Pulsera tejida con balines');
    const pulseras = (await col('categoriasCatalogo')).find((c) => c.nombre === 'Pulseras');
    await p.selectOption(`${ULT} #m_categoria`, pulseras.id);
    await p.selectOption(`${ULT} #mc0_producto`, 'b1'); await p.fill(`${ULT} #mc0_cantidad`, '12'); await p.fill(`${ULT} #mc0_nota`, 'dorados');
    await p.click(`${ULT} [data-accion="agregarComponente"]`); await p.selectOption(`${ULT} #mc1_producto`, 'h1'); await p.fill(`${ULT} #mc1_cantidad`, '4');
    await p.click(`${ULT} [data-accion="agregarComponente"]`); await p.selectOption(`${ULT} #mc2_producto`, 'br'); await p.fill(`${ULT} #mc2_cantidad`, '1');
    await p.dispatchEvent(`${ULT} #mc2_cantidad`, 'change'); await p.waitForTimeout(100);
    const ref = await p.textContent(`${ULT} [data-zona="referencia"]`);
    afirmar(ref.includes('72.000') && ref.includes('28.200'), 'referencia: ' + ref);
    // Sin precio no se guarda.
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(250);
    afirmar((await errorDe('m_precio')).includes('precio'), 'sin error de precio');
    await p.fill(`${ULT} #m_precio`, '95000');
    await p.fill(`${ULT} #m_etiquetas`, 'tejida, unisex');
    afirmar(!(await p.isVisible(`${ULT} #fm_tipoJoya`)), 'la ficha técnica empieza plegada (es opcional)');
    await p.click(`${ULT} .detalle-ficha summary`);
    await p.selectOption(`${ULT} #fm_tipoJoya`, 'pulsera'); await p.fill(`${ULT} #fm_material`, 'Hilo y oro'); await p.fill(`${ULT} #fm_peso`, '3,5');
    await p.setInputFiles(`${ULT} [data-fotos-entrada]`, [{ name: 'c.png', mimeType: 'image/png', buffer: await fotoGrande('#aa3355') }]);
    await p.waitForFunction((u) => document.querySelectorAll(`${u} .fotos-modelo img`).length === 1, ULT);
    await p.dblclick(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(600);
    const fabs = (await col('modelos')).filter((m) => m.tipo === 'fabricado');
    afirmar(fabs.length === 1, 'modelos fabricados: ' + fabs.length);
    const m = fabs[0]; fabId = m.id;
    afirmar(m.precio === 95000 && m.composicion.length === 3 && m.composicion[0].cantidad === 12 && m.composicion[0].nota === 'dorados', JSON.stringify(m.composicion));
    afirmar(m.ficha.peso === 3.5 && m.ficha.tipoJoya === 'pulsera', JSON.stringify(m.ficha));
    afirmar(await huellaInventario() === inventarioInicial, 'el inventario cambió');
  });

  await caso('K6 · galería: foto, nombre, categoría y precio; un modelo sin existencias se muestra', async () => {
    await irCatalogo();
    const t = await tarjetas();
    afirmar(t.length === 2, JSON.stringify(t));
    const pul = t.find((x) => x.nombre === 'Pulsera tejida con balines'), cad = t.find((x) => x.nombre === 'Cadena Cartier dorada');
    afirmar(pul.categoria === 'Pulseras' && pul.precio === '$ 95.000,00' && pul.foto, JSON.stringify(pul));
    afirmar(cad.categoria === 'Cadenas' && cad.precio === '$ 450.000,00' && cad.foto, 'la cadena (0 unidades) debe aparecer: ' + JSON.stringify(cad));
    afirmar(t[0].nombre === 'Pulsera tejida con balines', 'orden de categorías');
    afirmar(await p.evaluate(() => [...document.querySelectorAll('.modelo-tarjeta img')].every((i) => i.complete && i.naturalWidth > 0)), 'una foto no carga');
  });

  await caso('K7 · ficha: fotos, precio, características del producto, existencias informativas y composición con referencia', async () => {
    await irCatalogo();
    await p.click(`#contenido [data-modelo="${piezaId}"]`); await p.waitForSelector(`${ULT} .ficha-fotos`);
    let t = await p.textContent(ULT);
    afirmar(t.includes('$ 450.000,00') && t.includes('Precio actual del producto') && t.includes('Sin unidades en este momento') && t.includes('18k') && t.includes('50 cm') && t.includes('clásica'), t.slice(0, 400));
    afirmar((await p.$$(`${ULT} .ficha-fotos img`)).length === 3 && t.includes('3 fotos'), 'fotos');
    await cerrar(); await p.click(`#contenido [data-modelo="${fabId}"]`); await p.waitForSelector(`${ULT} .ficha-fotos`);
    t = await p.textContent(ULT);
    afirmar(t.includes('$ 95.000,00') && t.includes('Balín #4') && t.includes('× 12') && t.includes('dorados') && t.includes('72.000') && t.includes('28.200') && t.includes('3,5 g'), t.slice(0, 500));
    afirmar(!(await p.$(`${ULT} [data-accion="vender"]`)) && !t.includes('Agregar a la venta'), 'no debe haber venta desde el catálogo');
    await cerrar();
  });

  await caso('K8 · el precio de la pieza sigue al producto; el del fabricado NO cambia con sus componentes', async () => {
    // Se cambian en el inventario (formulario de producto): precio de la cadena y costo/precio del balín.
    const editar = async (id, cambios) => {
      await p.evaluate((x) => import('./src/features/inventory/product-form.js').then((m) => m.abrirFormularioProducto(x)), id);
      await p.waitForSelector(`${ULT} #f_precio`);
      for (const [c, v] of Object.entries(cambios)) await p.fill(`${ULT} #${c}`, v);
      await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    };
    await editar('p1', { f_precio: '480000' });
    await editar('b1', { f_costo: '4000', f_precio: '9000' });
    await irCatalogo();
    const t = await tarjetas();
    afirmar(t.find((x) => x.nombre === 'Cadena Cartier dorada').precio === '$ 480.000,00', 'pieza ' + JSON.stringify(t));
    afirmar(t.find((x) => x.nombre === 'Pulsera tejida con balines').precio === '$ 95.000,00', 'fabricado ' + JSON.stringify(t));
    afirmar((await col('modelos')).find((m) => m.id === fabId).precio === 95000, 'cambió el precio guardado');
    await p.click(`#contenido [data-modelo="${fabId}"]`); await p.waitForSelector(`${ULT} .ficha-fotos`);
    const f = await p.textContent(ULT);
    afirmar(f.includes('52.200') && f.includes('120.000'), 'la referencia sí se actualiza: ' + f.replace(/\s+/g, ' ').slice(0, 500));
    await cerrar();
  });

  let inventarioTrasEdicion;
  await caso('K9 · editar: nombre, quitar una foto y cambiar la portada; editar no toca el inventario', async () => {
    inventarioTrasEdicion = await huellaInventario();
    await irCatalogo();
    await p.click(`#contenido [data-modelo="${piezaId}"]`); await p.click(`${ULT} [data-accion="editar"]`); await p.waitForSelector(`${ULT} #m_nombre`);
    const antes = (await col('modelos')).find((m) => m.id === piezaId).fotos.map((f) => f.foto);
    await p.click(`${ULT} [data-portada="2"]`); await p.click(`${ULT} [data-quitar="2"]`);
    await p.fill(`${ULT} #m_nombre`, 'Cadena Cartier 18k');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(500);
    const m = (await col('modelos')).find((x) => x.id === piezaId);
    afirmar(m.nombre === 'Cadena Cartier 18k' && m.version === 2, m.nombre + ' v' + m.version);
    afirmar(JSON.stringify(m.fotos.map((f) => f.foto)) === JSON.stringify([antes[2], antes[0]]), 'fotos ' + JSON.stringify(m.fotos));
    afirmar(await p.$(`${ULT} .ficha-fotos`), 'vuelve a la ficha');
    await cerrar();
    afirmar(await huellaInventario() === inventarioTrasEdicion, 'el inventario cambió al editar');
  });

  await caso('K10 · búsqueda general y filtros (categoría, material, tipo de joya)', async () => {
    await irCatalogo();
    const nombres = async () => (await tarjetas()).map((x) => x.nombre).join('|');
    await buscar('CLASICA'); afirmar(await nombres() === 'Cadena Cartier 18k', 'etiqueta: ' + await nombres());
    await buscar('ca-50'); afirmar(await nombres() === 'Cadena Cartier 18k', 'código del producto');
    await buscar('hilo oro'); afirmar(await nombres() === 'Pulsera tejida con balines', 'material del fabricado');
    await buscar('balin'); afirmar(await nombres() === 'Pulsera tejida con balines', 'componente');
    await buscar('zafiro'); afirmar((await p.textContent('#contenido')).includes('Sin resultados'), 'sin resultados');
    await buscar('');
    const cadenas = (await col('categoriasCatalogo')).find((c) => c.nombre === 'Cadenas');
    await p.click(`#contenido [data-grupo="categoria"] [data-valor="${cadenas.id}"]`); await p.waitForTimeout(150);
    afirmar(await nombres() === 'Cadena Cartier 18k', 'chip categoría');
    await p.click('#contenido [data-grupo="categoria"] [data-valor=""]'); await p.waitForTimeout(150);
    await p.selectOption('#filtroMaterial', 'Oro'); await p.waitForTimeout(150);
    afirmar(await nombres() === 'Cadena Cartier 18k', 'material');
    await p.selectOption('#filtroMaterial', ''); await p.selectOption('#filtroTipo', 'pulsera'); await p.waitForTimeout(150);
    afirmar(await nombres() === 'Pulsera tejida con balines', 'tipo de joya');
    const tipos = await p.$$eval('#filtroTipo option', (o) => o.map((x) => x.value));
    afirmar(tipos.join(',') === ',cadena,pulsera', 'solo tipos presentes: ' + tipos);
    await p.selectOption('#filtroTipo', ''); await p.waitForTimeout(150);
    afirmar((await tarjetas()).length === 2, 'sin filtros, todos');
  });

  await caso('K11 · archivar (sale del catálogo, sin borrarse) y recuperar', async () => {
    await irCatalogo();
    await p.click(`#contenido [data-modelo="${fabId}"]`); await p.click(`${ULT} [data-accion="archivar"]`);
    await p.waitForSelector(`${ULT} [role="alertdialog"]`);
    await p.click(`${ULT} [data-accion="si"]`); await p.waitForTimeout(500);
    let t = await tarjetas();
    afirmar(t.length === 1 && t[0].nombre === 'Cadena Cartier 18k', JSON.stringify(t));
    const m = (await col('modelos')).find((x) => x.id === fabId);
    afirmar(m && m.activo === false && m.estadoRegistro === 'activo', 'archivado, no eliminado: ' + JSON.stringify([m.activo, m.estadoRegistro]));
    await p.click('#contenido [data-accion="archivados"]'); await p.waitForTimeout(200);
    t = await tarjetas();
    afirmar(t.length === 1 && t[0].nombre === 'Pulsera tejida con balines', 'vista de archivados');
    await p.click(`#contenido [data-modelo="${fabId}"]`); await p.waitForSelector(`${ULT} [data-accion="recuperar"]`);
    afirmar((await p.textContent(ULT)).includes('Modelo archivado'), 'sin aviso de archivado');
    await p.click(`${ULT} [data-accion="recuperar"]`); await p.waitForTimeout(500);
    t = await tarjetas();
    afirmar(t.length === 2, 'vuelve al catálogo: ' + JSON.stringify(t));
    afirmar(await huellaInventario() === inventarioTrasEdicion, 'el inventario cambió');
  });

  await caso('K12 · permisos: vendedor y consulta ven el catálogo y la ficha, pero no crean, editan ni archivan', async () => {
    try { for (const rol of ['vendedor', 'consulta']) {
      await comoRol(rol);
      await irCatalogo();
      afirmar((await tarjetas()).length === 2, rol + ': galería');
      afirmar(!(await p.isVisible('#accionMovil')), rol + ': no debe ver «Nuevo modelo»');
      afirmar(!(await p.$('#contenido [data-accion="categorias"]')), rol + ': no debe ver «Categorías»');
      await p.click(`#contenido [data-modelo="${piezaId}"]`); await p.waitForSelector(`${ULT} .ficha-fotos`);
      afirmar(!(await p.$(`${ULT} [data-accion="editar"]`)) && !(await p.$(`${ULT} [data-accion="archivar"]`)), rol + ': ficha sin editar ni archivar');
      await cerrar();
      const r = await p.evaluate(() => import('./src/operations/catalog.js').then((o) => Promise.allSettled([
        o.guardarModelo(null, { tipo: 'fabricado', nombre: 'X', composicion: [{ productoId: 'b1', cantidad: 1 }], precio: 1 }), o.archivarModelo('x'), o.guardarCategoria(null, { nombre: 'Y' }),
      ]).then((l) => l.map((x) => x.status + ':' + (x.reason ? x.reason.message : '')))));
      afirmar(r.every((x) => x.startsWith('rejected:Tu usuario no tiene permiso')), rol + ': ' + r.join(' | '));
    } } finally { await comoRol('dueño'); await cerrar(); }
    afirmar((await col('modelos')).length === 2 && (await col('categoriasCatalogo')).length === 7, 'nada cambió');
  });

  await caso('K13 · producto o componente eliminado: aviso claro en la galería y la ficha; editar no lo acepta', async () => {
    await p.evaluate(() => import('./src/operations/products.js').then((o) => o.eliminarProducto('h1')));
    await irCatalogo();
    const t = await tarjetas();
    afirmar(t.find((x) => x.nombre === 'Pulsera tejida con balines').alerta && !t.find((x) => x.nombre === 'Cadena Cartier 18k').alerta, JSON.stringify(t));
    await p.click(`#contenido [data-modelo="${fabId}"]`); await p.waitForSelector(`${ULT} .ficha-fotos`);
    const f = await p.textContent(ULT);
    afirmar(f.includes('Un componente ya no está en el inventario') && f.includes('Eliminado') && f.includes('$ 95.000,00'), f.slice(0, 400));
    await p.click(`${ULT} [data-accion="editar"]`); await p.waitForSelector(`${ULT} #mc1_producto`);
    afirmar((await p.textContent(`${ULT} #mc1_producto option:checked`)).includes('Producto eliminado'), 'el select lo marca');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(250);
    afirmar((await errorDe('mc1_producto')).includes('ya no está en el inventario'), 'error: ' + await errorDe('mc1_producto'));
    await cerrar();
    // La pieza cuyo producto se elimina: sin precio y con aviso. Al recuperar el producto, todo vuelve.
    await p.evaluate(() => import('./src/operations/products.js').then((o) => o.eliminarProducto('p1')));
    await irCatalogo();
    const c = (await tarjetas()).find((x) => x.nombre === 'Cadena Cartier 18k');
    afirmar(c.precio === 'Sin precio' && c.alerta, JSON.stringify(c));
    await p.evaluate(() => import('./src/operations/eliminados.js').then(async (o) => { await o.recuperarEliminado('inventario', 'p1'); await o.recuperarEliminado('inventario', 'h1'); }));
    await irCatalogo();
    const d = await tarjetas();
    afirmar(d.every((x) => !x.alerta) && d.find((x) => x.nombre === 'Cadena Cartier 18k').precio === '$ 480.000,00', JSON.stringify(d));
  });

  await caso('K14 · prenda a medida: un material eliminado ya no pasa como disponible sin límite (y lo normal sigue igual)', async () => {
    const r = await p.evaluate(() => Promise.all([import('./src/operations/sales.js'), import('./src/operations/products.js'), import('./src/operations/eliminados.js')]).then(async ([s, pr, el]) => {
      const carrito = [{ productoId: null, nombre: 'Pulsera', cantidad: 2, precioUnit: 50000, precio: 50000, costo: 0, materiales: [{ productoId: 'br', nombre: 'Broche langosta', cantidad: 1 }] }];
      const prueba = () => { try { s.verificarDisponible(carrito); return 'ok'; } catch (e) { return e.message; } };
      const normal = prueba();
      await pr.eliminarProducto('br');
      const eliminado = prueba();
      await el.recuperarEliminado('inventario', 'br');
      return { normal, eliminado, despues: prueba() };
    }));
    afirmar(r.normal === 'ok' && r.despues === 'ok', JSON.stringify(r));
    afirmar(r.eliminado.includes('El material Broche langosta ya no está en el inventario'), r.eliminado);
  });

  await caso('K15 · respaldo nuevo: lleva modelos, categorías y fotos; restaurarlo los devuelve iguales', async () => {
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js'); const st = await import('./src/core/state.js');
      const antes = JSON.stringify([st.coleccion('modelos'), st.coleccion('categoriasCatalogo'), st.coleccion('inventario')]);
      const { texto } = await b.prepararRespaldo(); const a = await b.analizarRespaldo(texto);
      if (!a.ok) return 'inválido: ' + a.errores.slice(0, 3).join('; ');
      const fotos = a.datos.colecciones.modelos.flatMap((m) => m.fotos.map((f) => f.foto));
      if (fotos.length !== 3 || !fotos.every((f) => f.startsWith('data:image/'))) return 'fotos en el respaldo: ' + fotos.map((f) => f.slice(0, 20));
      if (a.conteos.modelos !== 2 || a.conteos.categoriasCatalogo !== 7) return 'conteos ' + JSON.stringify(a.conteos);
      await b.restaurarRespaldo(a);
      return antes === JSON.stringify([st.coleccion('modelos'), st.coleccion('categoriasCatalogo'), st.coleccion('inventario')]) ? 'ok' : 'cambió algo';
    });
    afirmar(r === 'ok', r);
    await irCatalogo();
    afirmar(await p.evaluate(() => [...document.querySelectorAll('.modelo-tarjeta img')].length === 2 && [...document.querySelectorAll('.modelo-tarjeta img')].every((i) => i.complete && i.naturalWidth > 0)), 'fotos tras restaurar');
  });

  await caso('K16 · respaldo antiguo (sin catálogo, esquema 3): se acepta y deja el catálogo vacío; el nuevo lo devuelve', async () => {
    const r = await p.evaluate(async () => {
      const b = await import('./src/operations/backup.js'); const st = await import('./src/core/state.js');
      const { texto } = await b.prepararRespaldo();
      const nuevo = JSON.parse(texto);
      const viejo = { ...nuevo, esquema: 3, datos: { ...nuevo.datos } };
      delete viejo.datos.modelos; delete viejo.datos.categoriasCatalogo; delete viejo.huella;
      const a = await b.analizarRespaldo(JSON.stringify(viejo));
      if (!a.ok) return 'viejo inválido: ' + a.errores.slice(0, 3).join('; ');
      await b.restaurarRespaldo(a);
      const vacio = st.coleccion('modelos').length === 0 && st.coleccion('categoriasCatalogo').length === 0 && st.coleccion('inventario').length === 6;
      await b.restaurarRespaldo(await b.analizarRespaldo(texto));
      return vacio && st.coleccion('modelos').length === 2 ? 'ok' : `vacío ${vacio}, modelos ${st.coleccion('modelos').length}`;
    });
    afirmar(r === 'ok', r);
  });

  await caso('K17 · tras recargar todo sigue igual: modelos, fotos (en el almacén de archivos), base en versión 5', async () => {
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(500);
    await irCatalogo();
    const t = await tarjetas();
    afirmar(t.length === 2 && t.every((x) => x.foto), JSON.stringify(t));
    const v = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('orisma'); q.onsuccess = () => { const db = q.result; const r = [db.version, [...db.objectStoreNames].includes('modelos'), [...db.objectStoreNames].includes('categoriasCatalogo')]; db.close(); ok(r); }; }));
    afirmar(v[0] === 5 && v[1] && v[2], JSON.stringify(v));
    // Limpieza de imágenes: no borra las fotos que usan los modelos.
    const limpia = await p.evaluate(() => import('./src/operations/migration.js').then(async (m) => { await m.limpiarImagenes(); return true; }));
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(400); await irCatalogo();
    afirmar(limpia && await p.evaluate(() => [...document.querySelectorAll('.modelo-tarjeta img')].every((i) => i.complete && i.naturalWidth > 0)), 'la limpieza borró fotos del catálogo');
    await p.click(`#contenido [data-modelo="${piezaId}"]`); await p.waitForSelector(`${ULT} .ficha-fotos img`);
    // Las fotos 2.ª en adelante cargan al deslizar (carga diferida): se fuerzan y se comprueba que todas se decodifican.
    const ok = await p.evaluate((u) => Promise.all([...document.querySelectorAll(`${u} .ficha-fotos img`)].map((i) => { i.loading = 'eager'; return i.decode().then(() => i.naturalWidth > 0, () => false); })).then((l) => l.length === 2 && l.every(Boolean)), ULT);
    afirmar(ok, 'fotos de la ficha');
    await cerrar();
  });

  await caso('K18 · teléfono angosto (320 px) y computador: sin desbordes; la galería usa el ancho', async () => {
    await p.setViewportSize({ width: 320, height: 640 });
    await irCatalogo();
    const a = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('.modelo-tarjeta')].every((x) => x.getBoundingClientRect().right <= 320));
    const columnas = await p.evaluate(() => getComputedStyle(document.querySelector('.galeria-modelos')).gridTemplateColumns.split(' ').length);
    await p.click(`#contenido [data-modelo="${fabId}"]`); await p.click(`${ULT} [data-accion="editar"]`); await p.waitForSelector(`${ULT} #mc0_producto`);
    const b = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('#capas input, #capas select, #capas .btn')].filter((i) => i.offsetParent).every((i) => i.getBoundingClientRect().right <= 321));
    await cerrar();
    await p.click('#contenido [data-accion="categorias"]'); await p.waitForSelector(`${ULT} .lista-categorias`);
    const c = await p.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('#capas .botones-categoria button')].every((i) => i.getBoundingClientRect().right <= 321));
    await cerrar();
    await p.setViewportSize({ width: 1280, height: 800 }); await irCatalogo();
    const d = await p.evaluate(() => getComputedStyle(document.querySelector('.galeria-modelos')).gridTemplateColumns.split(' ').length);
    const lateral = await p.isVisible('.lateral [data-modulo="catalogo"]');
    await p.setViewportSize({ width: 390, height: 844 });
    afirmar(a && columnas === 2 && b && c && d >= 4 && lateral, `galería ${a} (${columnas} col.), formulario ${b}, categorías ${c}, escritorio ${d} col., lateral ${lateral}`);
  });

  await caso('K19 · en todo el recorrido el catálogo no cambió existencias ni movimientos del inventario', async () => {
    const r = await p.evaluate(() => import('./src/core/state.js').then((m) => ({
      stock: m.coleccion('inventario').map((x) => [x.id, x.stock]),
      movimientos: m.coleccionCompleta('movimientos').map((x) => x.tipo),
      ventas: m.coleccionCompleta('ventas').length, pedidos: m.coleccionCompleta('pedidos').length,
    })));
    const esperado = [['p1', 0], ['p2', 2], ['b1', 100], ['h1', ''], ['br', 10], ['x1', 3]];
    afirmar(JSON.stringify(r.stock) === JSON.stringify(esperado), JSON.stringify(r.stock));
    // Solo las bajas de los productos eliminados a propósito (K13 y K14), ninguna entrada ni salida por el catálogo.
    afirmar(r.movimientos.every((t) => t === 'baja') && r.ventas === 0 && r.pedidos === 0, JSON.stringify(r));
  });

  await caso('K20 · sin errores en la página, en el registro de la app ni diálogos inesperados', async () => {
    const anotados = await p.evaluate(() => import('./src/core/errors.js').then((m) => m.erroresRegistrados().map((e) => e.mensaje || String(e))));
    afirmar(!p.errores.length, p.errores.join(' | '));
    afirmar(!anotados.length, anotados.join(' | '));
    afirmar(!p.dialogos.length, p.dialogos.join(' | '));
  });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

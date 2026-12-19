// Etapa 6 (nuevas funcionalidades), bloques 1, 2a, 2b, 3 y 4 · materiales y lotes, transferencia, pago con oro o plata,
// proveedores, compras con recepción y cuentas por pagar, taller (transformaciones, órdenes de trabajo, inventario valorizado),
// de extremo a extremo en Chromium:
// Más › Materiales, material con precio de referencia por gramo fino (con fecha e historial), compra de material
// (lote con código, entrada, gasto de compra por su medio), validaciones junto al campo, salida / merma / ajuste con
// motivo y sin dejar el lote en negativo, ley verificada, valoración, caja y ganancia, permisos, persistencia tras
// recargar y respaldos (con lotes, y respaldos anteriores sin las colecciones nuevas).
// Uso: node tests/e2e/etapa6.e2e.cjs   (requiere playwright). Datos ficticios.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const PUERTO = 8850, BASE = `http://localhost:${PUERTO}`;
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
  cuentas_config: { nombre: 'Tienda', moneda: '$', impuesto: 0, siguienteFolio: 1 },
  cuentas_clientes: [{ id: 'c1', nombre: 'Laura Gómez', telefono: '', email: '', direccion: '' }],
  cuentas_inventario: [{ id: 'p1', nombre: 'Collar', categoria: '', descripcion: '', costo: 40000, margen: 0, precio: 90000, stock: 10, foto: '', stockMinimo: '', sinAlerta: false }],
  cuentas_ventas: [], cuentas_gastos: [], cuentas_movimientos: [], cuentas_pedidos: [],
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
  const ultimoToast = () => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')]; return t.length ? t[t.length - 1].textContent.trim() : ''; });
  const llenar = async (campos) => { for (const [id, v] of Object.entries(campos)) await p.fill(`${ULT} #${id}`, String(v)); };
  const guardar = () => p.click(`${ULT} [data-accion="guardar"]`);
  const errorDe = (id) => p.evaluate(([u, i]) => { const c = document.querySelector(`${u} [data-campo="${i}"]`); return c && c.classList.contains('error') ? c.querySelector('.mensaje').textContent.trim() : ''; }, [ULT, id]);
  const situacion = (loteId) => p.evaluate((id) => Promise.all([import('./src/core/state.js'), import('./src/business/materials-rules.js')]).then(([s, r]) => {
    const l = s.coleccion('lotes').find((x) => x.id === id);
    return r.situacionLote(l, s.coleccion('movimientosMaterial'), s.coleccion('materiales').find((m) => m.id === l.materialId), new Date().toISOString().slice(0, 10));
  }), loteId);
  const caja = (dia) => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const r = a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: [], gastos: s.coleccion('gastos') }, a.rangoDia(d), d);
    return { efectivoCaja: r.efectivoCaja, tarjetaCaja: r.tarjetaCaja, compras: r.compras, otros: r.otros, ganancia: a.gananciaDe([], s.coleccion('gastos')).ganancia };
  }), dia);

  await caso('E1 · Más muestra Materiales; sin materiales invita a crear el primero', async () => {
    await p.goto(BASE + '/index.html#/mas'); await p.waitForSelector('[data-destino="materiales"]');
    await p.click('[data-destino="materiales"]'); await p.waitForTimeout(300);
    const t = await p.textContent('#contenido');
    afirmar(t.includes('Aún no tienes materiales'), t.slice(0, 200));
    // La acción principal sin materiales abre "Nuevo material".
    await p.click('#accionMovil'); await p.waitForSelector(`${ULT} #m_nombre`);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Nuevo material'), 'no abrió nuevo material');
    await cerrar();
  });

  await caso('E2 · crear material con precio de referencia; el nombre es obligatorio y no se repite', async () => {
    await hoja('material:nuevo'); await p.waitForSelector(`${ULT} #m_nombre`);
    await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('m_nombre')).includes('Escribe el nombre'), 'sin error de nombre');
    await llenar({ m_nombre: 'Oro 18k', m_precioReferencia: 300000 });
    await guardar(); await p.waitForTimeout(400);
    const mats = await col('materiales');
    afirmar(mats.length === 1 && mats[0].nombre === 'Oro 18k' && mats[0].precios.length === 1 && mats[0].precios[0].precio === 300000 && mats[0].precios[0].fecha === hoy, JSON.stringify(mats));
    await hoja('material:nuevo'); await p.waitForSelector(`${ULT} #m_nombre`);
    await llenar({ m_nombre: 'oro 18K' }); await guardar(); await p.waitForTimeout(400);
    afirmar((await col('materiales')).length === 1, 'se repitió el material');
    afirmar((await ultimoToast()).includes('Ya hay un material con ese nombre'), await ultimoToast());
    await cerrar();
  });

  await caso('E3 · compra de material: validaciones junto al campo y quilates → ley con fino calculado', async () => {
    await hoja('material:compra', {}); await p.waitForSelector(`${ULT} #l_pesoNeto`);
    await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('l_pesoNeto')).includes('peso neto'), 'sin error de peso');
    await llenar({ l_pesoNeto: 10 }); await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('l_ley')).includes('ley'), 'sin error de ley');
    await llenar({ l_pesoBruto: 9 }); await p.fill(`${ULT} #l_quilates`, '18'); await p.dispatchEvent(`${ULT} #l_quilates`, 'input');
    afirmar((await p.inputValue(`${ULT} #l_ley`)) === '750', 'quilates no llenó la ley');
    await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('l_pesoBruto')).includes('bruto'), 'sin error de bruto');
    afirmar((await col('lotes')).length === 0, 'guardó con errores');
    await cerrar();
  });

  let lote1;
  await caso('E4 · registrar compra: lote ORO-0001, entrada y gasto de compra con tarjeta (no gasto operativo)', async () => {
    await hoja('material:compra', {}); await p.waitForSelector(`${ULT} #l_pesoNeto`);
    await llenar({ l_descripcion: 'Cadena rota', l_vendedor: 'Don Luis', l_pesoBruto: 10.5, l_pesoNeto: 10, l_ley: 750, l_costo: 2000000 });
    await p.dispatchEvent(`${ULT} #l_costo`, 'input');
    const previa = await p.textContent(`${ULT} [data-fino]`);
    afirmar(previa.includes('7,5 g') && previa.includes('266.666,67'), previa);
    await p.click(`${ULT} [data-grupo="medio-material"] [data-valor="tarjeta"]`);
    await guardar(); await p.waitForTimeout(400);
    afirmar((await ultimoToast()).includes('lote ORO-0001'), await ultimoToast());
    const [lotes, movs, gastos] = [await col('lotes'), await col('movimientosMaterial'), await col('gastos')];
    afirmar(lotes.length === 1 && lotes[0].codigo === 'ORO-0001' && lotes[0].pesoNeto === 10 && lotes[0].leyDeclarada === 750 && lotes[0].costo === 2000000 && lotes[0].negocioId, JSON.stringify(lotes));
    lote1 = lotes[0].id;
    afirmar(movs.length === 1 && movs[0].tipo === 'entrada' && movs[0].peso === 10 && movs[0].loteId === lote1, JSON.stringify(movs));
    afirmar(gastos.length === 1 && gastos[0].tipo === 'compra' && gastos[0].categoria === 'Material' && gastos[0].metodo === 'tarjeta' && gastos[0].loteId === lote1 && gastos[0].monto === 2000000 && lotes[0].origen.id === gastos[0].id, JSON.stringify(gastos));
    const c = await caja(hoy);
    afirmar(c.tarjetaCaja === -2000000 && c.efectivoCaja === 0 && c.compras === 2000000 && c.otros === 0 && c.ganancia === 0, JSON.stringify(c));
  });

  await caso('E5 · la lista muestra el material (peso, fino, costo, referencia) y el lote', async () => {
    await p.goto(BASE + '/index.html#/materiales'); await p.waitForTimeout(400);
    const t = await p.textContent('#contenido');
    for (const s of ['Oro 18k', '10 g', 'Fino 7,5 g', 'Costo $ 2.000.000,00', 'ORO-0001', 'Cadena rota', '2.000.000,00', '2.250.000,00']) afirmar(t.includes(s), `falta "${s}": ${t.slice(0, 400)}`);
    // El historial de productos no muestra la compra de material.
    const hist = await p.evaluate(() => Promise.all([import('./src/core/state.js'), import('./src/business/inventory-rules.js')]).then(([s, r]) => r.historialInventario([], s.coleccion('gastos'), [], s.coleccion('inventario')).length));
    afirmar(hist === 0, 'apareció en el historial de productos');
  });

  await caso('E6 · detalle del lote; salida sin motivo o mayor a lo que hay se rechaza; salida, merma y ajuste', async () => {
    await p.click('#contenido .fila[data-lote]'); await p.waitForSelector(`${ULT} [data-zona="movimientos-lote"]`);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Compra de material'), 'sin entrada en el historial');
    await p.click(`${ULT} [data-accion="mover"]`); await p.waitForSelector(`${ULT} #v_pesoMovimiento`);
    await llenar({ v_pesoMovimiento: 3 }); await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('v_motivoMaterial')).includes('motivo'), 'sin error de motivo');
    await llenar({ v_pesoMovimiento: 10.5, v_motivoMaterial: 'Al taller' }); await guardar(); await p.waitForTimeout(150);
    afirmar((await ultimoToast()).includes('no tiene tantos gramos') || (await errorDe('v_pesoMovimiento')).length > 0 || (await p.textContent(`${ULT} .hoja`)).includes('tantos gramos'), 'no avisó del exceso');
    afirmar((await col('movimientosMaterial')).length === 1, 'guardó un exceso');
    await llenar({ v_pesoMovimiento: 3 }); await guardar(); await p.waitForTimeout(400);
    afirmar((await ultimoToast()).includes('Queda 7 g'), await ultimoToast());
    await cerrar();
    await hoja('lote:detalle', { id: lote1 }); await p.click(`${ULT} [data-accion="mover"]`); await p.waitForSelector(`${ULT} #v_pesoMovimiento`);
    await p.click(`${ULT} [data-grupo="tipo-mov"] [data-valor="merma"]`);
    await llenar({ v_pesoMovimiento: 0.25, v_motivoMaterial: 'Limado' }); await guardar(); await p.waitForTimeout(400);
    await cerrar();
    await hoja('lote:detalle', { id: lote1 }); await p.click(`${ULT} [data-accion="mover"]`); await p.waitForSelector(`${ULT} #v_pesoMovimiento`);
    await p.click(`${ULT} [data-grupo="tipo-mov"] [data-valor="ajuste"]`);
    await llenar({ v_pesoMovimiento: -0.75, v_motivoMaterial: 'Repesado' }); await guardar(); await p.waitForTimeout(400);
    await cerrar();
    const movs = await col('movimientosMaterial');
    afirmar(movs.map((m) => m.tipo).join() === 'entrada,salida,merma,ajuste' && movs.every((m) => m.motivo), JSON.stringify(movs));
    const s = await situacion(lote1);
    afirmar(s.disponible === 6 && s.fino === 4.5 && s.costo === 1200000 && s.valorReferencia === 1350000, JSON.stringify(s));
    await hoja('lote:detalle', { id: lote1 });
    const t = await p.textContent(`${ULT} .hoja`);
    for (const x of ['Queda', '6 g', 'Al taller', 'Limado', 'Repesado', '-3 g', '-0,25 g', '-0,75 g', '1.200.000,00']) afirmar(t.includes(x), `falta "${x}"`);
    await cerrar();
  });

  await caso('E7 · ley verificada: reemplaza a la declarada en el fino y el valor', async () => {
    await hoja('lote:detalle', { id: lote1 }); await p.click(`${ULT} [data-accion="ley"]`); await p.waitForSelector(`${ULT} #v_ley`);
    await llenar({ v_ley: 1500 }); await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('v_ley')).includes('1000'), 'sin error de ley');
    await llenar({ v_ley: 700 }); await guardar(); await p.waitForTimeout(400);
    const s = await situacion(lote1);
    afirmar(s.ley === 700 && s.fino === 4.2 && s.valorReferencia === 1260000, JSON.stringify(s));
    await cerrar();
  });

  await caso('E8 · precio de referencia nuevo con fecha: historial y valor al día', async () => {
    const m = (await col('materiales'))[0];
    await p.goto(BASE + '/index.html#/materiales'); await p.waitForTimeout(300);
    await p.click(`#contenido .fila[data-material="${m.id}"]`); await p.waitForSelector(`${ULT} [data-zona="precios"]`);
    await llenar({ m_precioReferencia: 0 }); await p.click(`${ULT} [data-accion="precio"]`); await p.waitForTimeout(150);
    afirmar((await errorDe('m_precioReferencia')).includes('mayor que 0'), 'sin error de precio');
    await llenar({ m_precioReferencia: 320000, m_fechaPrecio: hoy }); await p.click(`${ULT} [data-accion="precio"]`); await p.waitForTimeout(500);
    const precios = (await col('materiales'))[0].precios;
    afirmar(precios.length === 1 && precios[0].precio === 320000, 'el mismo día se reemplaza: ' + JSON.stringify(precios));
    await cerrar();
    await hoja('material:nuevo'); await cerrar();
    // Precio de un día anterior: queda en el historial pero no es el vigente.
    await p.evaluate((id) => import('./src/operations/materials.js').then((o) => o.registrarPrecioMaterial(id, { precio: 290000, fecha: '2026-01-02' })), m.id);
    const s = await situacion(lote1);
    afirmar(s.valorReferencia === 1344000, JSON.stringify(s));
    await p.click(`#contenido .fila[data-material="${m.id}"]`); await p.waitForSelector(`${ULT} [data-zona="precios"]`);
    const t = await p.textContent(`${ULT} [data-zona="precios"]`);
    afirmar(t.includes('320.000,00') && t.includes('290.000,00'), t);
    await cerrar();
  });

  await caso('E9 · compra en efectivo baja la caja en efectivo; sin costo no crea gasto', async () => {
    await p.evaluate(() => import('./src/operations/materials.js').then(async (o) => {
      const plata = await o.guardarMaterial(null, { nombre: 'Plata 925' });
      await o.comprarMaterial(plata.id, { pesoNeto: 50, leyDeclarada: 925, costo: 150000, metodo: 'efectivo' });
      await o.comprarMaterial(plata.id, { pesoNeto: 5, leyDeclarada: 925, costo: 0 });
    }));
    const lotes = await col('lotes');
    afirmar(lotes.map((l) => l.codigo).join() === 'ORO-0001,PLA-0001,PLA-0002', lotes.map((l) => l.codigo).join());
    afirmar((await col('gastos')).length === 2, 'el lote sin costo creó gasto');
    const c = await caja(hoy);
    afirmar(c.efectivoCaja === -150000 && c.tarjetaCaja === -2000000 && c.ganancia === 0, JSON.stringify(c));
  });

  await caso('E10 · el gasto de la compra avisa que no cambia el costo del lote', async () => {
    await p.goto(BASE + '/index.html#/gastos'); await p.waitForTimeout(300);
    const g = (await col('gastos')).find((x) => x.metodo === 'tarjeta');
    await p.click(`#contenido .fila[data-id="${g.id}"]`); await p.waitForTimeout(300);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('compra de material'), 'sin aviso');
    await cerrar();
  });

  await caso('E11 · con rol "vendedor" no se puede comprar ni mover material', async () => {
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const msg = await p.evaluate((id) => import('./src/operations/materials.js').then((o) => o.moverLote(id, { tipo: 'salida', peso: 1, motivo: 'x' }).then(() => 'sin error', (e) => e.message)), lote1);
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(msg.includes('no tiene permiso'), msg);
    afirmar((await col('movimientosMaterial')).length === 6, 'se guardó el movimiento');
  });

  await caso('E12 · todo sigue igual al recargar (IndexedDB) y queda en la auditoría', async () => {
    const antes = JSON.stringify([await col('materiales'), await col('lotes'), await col('movimientosMaterial')]);
    await p.reload(); await p.waitForSelector('.pestanas'); await p.waitForTimeout(500);
    const despues = JSON.stringify([await col('materiales'), await col('lotes'), await col('movimientosMaterial')]);
    afirmar(antes === despues, 'cambió al recargar');
    const aud = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('orisma'); q.onsuccess = () => { const t = q.result.transaction('auditoria').objectStore('auditoria').getAll(); t.onsuccess = () => { ok(t.result.map((e) => e.coleccion)); q.result.close(); }; }; }));
    for (const c of ['materiales', 'lotes', 'movimientosMaterial']) afirmar(aud.includes(c), `sin auditoría de ${c}`);
  });

  // ---------------- Bloque 2a · Transferencia (D-61) ----------------
  const venderCon = async (medio, montos = {}) => {
    await cerrar(); await hoja('venta:nueva', {});
    await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.type(`${ULT} #w_producto`, 'Coll'); await p.click(`${ULT} [data-producto="p1"]`);
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="${medio}"]`);
    for (const [id, v] of Object.entries(montos)) { await p.fill(`${ULT} #${id}`, String(v)); await p.dispatchEvent(`${ULT} #${id}`, 'input'); }
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForSelector(`${ULT} [data-accion="confirmar"]`);
    const resumen = await p.textContent(`${ULT} .hoja`);
    await p.click(`${ULT} [data-accion="confirmar"]`); await p.waitForSelector(`${ULT} [data-accion="listo"]`);
    await p.click(`${ULT} [data-accion="listo"]`); await p.waitForTimeout(300);
    const v = (await col('ventas')).slice(-1)[0];
    return { v, resumen };
  };
  const cajaHoy = () => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const C = a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: s.coleccion('pedidos'), gastos: s.coleccion('gastos') }, a.rangoDia(d), d);
    return { efectivo: C.efectivo, tarjeta: C.tarjeta, transferencia: C.transferencia, efectivoCaja: C.efectivoCaja, transferenciaCaja: C.transferenciaCaja };
  }), hoy);

  // Decisión del dueño (después de la 2.1.0): tarjeta y transferencia son UNA forma de pago, «Tarjeta / Transferencia».
  // Los registros anteriores guardados como 'transferencia' siguen valiendo y se muestran en la misma línea.
  let ventaMixta;
  await caso('T1 · venta por «Tarjeta / Transferencia»: ya no hay botón aparte de transferencia; la caja lo cuenta en tarjeta', async () => {
    const antes = await cajaHoy();
    await cerrar(); await hoja('venta:nueva', {});
    await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.type(`${ULT} #w_producto`, 'Coll'); await p.click(`${ULT} [data-producto="p1"]`);
    const botones = await p.$$eval(`${ULT} [data-grupo="medio"] button`, (bs) => bs.map((b) => b.textContent.trim()));
    afirmar(botones.join('|') === 'Efectivo|Tarjeta / Transferencia|Intercambio|A crédito|Mixto', botones.join('|'));
    const { v, resumen } = await venderCon('tarjeta');
    afirmar(resumen.includes('Tarjeta / Transferencia · pagado completo'), resumen.slice(0, 300));
    afirmar(v.metodoPago === 'tarjeta' && !v.fiado && v.abonos.length === 1 && v.abonos[0].metodo === 'tarjeta' && v.abonos[0].monto === 90000, JSON.stringify(v.abonos));
    const c = await cajaHoy();
    afirmar(c.tarjeta - antes.tarjeta === 90000 && c.efectivo === antes.efectivo && c.transferencia === antes.transferencia && c.efectivoCaja === antes.efectivoCaja, JSON.stringify([antes, c]));
  });

  await caso('T2 · mixto: efectivo + tarjeta/transferencia (sin campo aparte de transferencia ni de oro); el resto queda a crédito', async () => {
    await cerrar(); await hoja('venta:nueva', {});
    await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.type(`${ULT} #w_producto`, 'Coll'); await p.click(`${ULT} [data-producto="p1"]`);
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="mixto"]`);
    afirmar(!(await p.$(`${ULT} #f_transferencia`)) && !(await p.$(`${ULT} #f_conMetal`)) && !(await p.$(`${ULT} #vm_pesoNeto`)), 'quedan campos de transferencia u oro en el mixto');
    const { v, resumen } = await venderCon('mixto', { f_efectivo: 30000, f_tarjeta: 50000 });
    afirmar(resumen.includes('Efectivo $ 30.000,00 · Tarjeta / Transferencia $ 50.000,00 · a crédito $ 10.000,00'), resumen.slice(0, 400));
    afirmar(v.fiado && v.metodoPago === 'mixto' && v.abonos.map((a) => `${a.metodo}:${a.monto}`).join() === 'efectivo:30000,tarjeta:50000', JSON.stringify(v.abonos));
    ventaMixta = v.id;
  });

  await caso('T3 · abono por tarjeta/transferencia; un abono y un gasto anteriores por «transferencia» se suman en la misma línea', async () => {
    await cerrar(); await hoja('credito:abono', { ventaId: ventaMixta });
    const botones = await p.$$eval(`${ULT} [data-grupo="medio"] button`, (bs) => bs.map((b) => b.dataset.valor));
    afirmar(!botones.includes('transferencia') && botones.includes('tarjeta') && botones.includes('metal'), botones.join());
    await p.fill(`${ULT} #ab_monto`, '5000');
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="tarjeta"]`);
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    // Registro como los de la 2.1.0 (por transferencia): la regla lo sigue aceptando.
    await p.evaluate((id) => import('./src/operations/credits.js').then((o) => o.abonarVenta(id, { monto: '5000', fecha: '', nota: '', metodo: 'transferencia' })), ventaMixta);
    const v = (await col('ventas')).find((x) => x.id === ventaMixta);
    afirmar(!v.abonos.length === false && v.abonos.map((a) => `${a.metodo}:${a.monto}`).slice(2).join() === 'tarjeta:5000,transferencia:5000', JSON.stringify(v.abonos));
    const antes = await cajaHoy();
    await cerrar(); await hoja('gasto:nuevo', {});
    await p.fill(`${ULT} #f_descripcion`, 'Pago de internet'); await p.fill(`${ULT} #f_monto`, '15000');
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="tarjeta"]`);
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    const g = (await col('gastos')).slice(-1)[0];
    afirmar(g.descripcion === 'Pago de internet' && g.metodo === 'tarjeta', JSON.stringify(g));
    const c = await cajaHoy();
    afirmar(c.efectivoCaja === antes.efectivoCaja, JSON.stringify([antes, c]));
    // Un gasto anterior por transferencia, al editarlo, aparece marcado en «Tarjeta / Transferencia».
    const g2 = await p.evaluate(() => import('./src/operations/expenses.js').then((o) => o.crearGasto({ descripcion: 'Hosting', monto: '7000', fecha: '', categoria: '', metodo: 'transferencia' })));
    await cerrar(); await p.goto(BASE + '/index.html#/gastos'); await p.waitForTimeout(400);
    await p.click(`#contenido [data-gasto="${g2.id}"], #contenido [data-id="${g2.id}"]`); await p.waitForTimeout(300);
    const marcado = await p.$eval(`${ULT} [data-grupo="medio"] [aria-pressed="true"]`, (b) => b.dataset.valor).catch(() => 'ninguno');
    afirmar(marcado === 'tarjeta', 'marcado: ' + marcado);
    await cerrar();
  });

  await caso('T4 · devolución: se reembolsa por cada medio en proporción; tarjeta y transferencia en una línea', async () => {
    await cerrar(); await hoja('venta:devolver', { ventaId: ventaMixta }); await p.waitForTimeout(300);
    await p.fill(`${ULT} input[id^="dv_"]`, '1'); await p.dispatchEvent(`${ULT} input[id^="dv_"]`, 'input');
    const res = await p.textContent(`${ULT} [data-zona="resumen"]`);
    afirmar(/Se devuelve por tarjeta o transferencia hoy\s*\$ 60\.000,00/.test(res), res);
    await p.fill(`${ULT} #motivoDevolucion`, 'No le gustó');
    await p.click(`${ULT} [data-accion="devolver"]`); await p.waitForTimeout(500);
    const v = (await col('ventas')).find((x) => x.id === ventaMixta);
    const d = v.devoluciones[0];
    // Pagó 30.000 ef + 55.000 tj + 5.000 tr = 90.000: no debe nada; se reembolsa todo, por medio.
    afirmar(d.aDeuda === 0 && d.reembolso.efectivo === 30000 && d.reembolso.tarjeta === 55000 && d.reembolso.transferencia === 5000, JSON.stringify(d));
    await cerrar(); await hoja('venta:ver', { ventaId: ventaMixta });
    afirmar((await p.textContent(`${ULT} [data-zona="devoluciones"]`)).includes('Devuelto por tarjeta o transferencia'), 'sin línea de tarjeta o transferencia');
    await cerrar();
  });

  await caso('T5 · Reportes › Caja y Flujo: una sola línea «Tarjeta / Transferencia» con la suma de las dos', async () => {
    const c = await cajaHoy();
    const suma = (c.tarjeta + c.transferencia).toLocaleString('es-CO', { minimumFractionDigits: 2 });
    await p.goto(BASE + '/index.html#/reportes/caja'); await p.waitForTimeout(400);
    const t = await p.textContent('#contenido');
    afirmar(t.includes('Tarjeta / Transferencia') && !/(^|[^/] )Transferencia\s*\$/.test(t), t.slice(0, 600));
    afirmar(new RegExp('Tarjeta / Transferencia\\s*\\$ ' + suma.replace(/\./g, '\\.')).test(t), 'suma ' + suma + ' · ' + t.slice(0, 600));
    await p.goto(BASE + '/index.html#/reportes/flujo'); await p.waitForTimeout(400);
    const f = await p.textContent('#contenido');
    afirmar(f.includes('en tarjeta o transferencia') && !f.includes('por transferencia'), f.slice(0, 300));
  });

  // ---------------- Bloque 2b · Pago con oro o plata (ventas y abonos a créditos) ----------------
  const errorEn = (id) => p.evaluate((i) => { const c = [...document.querySelectorAll(`[data-campo="${i}"]`)].pop(); return c && c.classList.contains('error') ? c.querySelector('.mensaje').textContent.trim() : ''; }, id);
  const cajaMetal = () => p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/accounting.js')]).then(([s, a]) => {
    const C = a.resumenCaja({ ventas: s.coleccion('ventas'), pedidos: s.coleccion('pedidos'), gastos: s.coleccion('gastos') }, a.rangoDia(d), d);
    return { efectivo: C.efectivo, ingresos: C.ingresos, metal: C.metal };
  }), hoy);
  let ventaOro, creditoOro;
  await caso('M1 · venta por intercambio (oro): errores junto al campo, quilates → ley y valor calculado; el oro se cuenta primero y el resto en efectivo', async () => {
    const antes = await cajaMetal();
    await cerrar(); await hoja('venta:nueva', {});
    await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.type(`${ULT} #w_producto`, 'Coll'); await p.click(`${ULT} [data-producto="p1"]`);
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="intercambio"]`);
    await p.waitForSelector(`${ULT} #vm_pesoNeto`);
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(200);
    afirmar((await errorEn('vm_pesoNeto')).includes('peso neto'), 'sin error de peso: ' + await errorEn('vm_pesoNeto'));
    await p.fill(`${ULT} #vm_pesoNeto`, '0.25'); await p.fill(`${ULT} #vm_quilates`, '18');
    afirmar(await p.inputValue(`${ULT} #vm_ley`) === '750', 'ley ' + await p.inputValue(`${ULT} #vm_ley`));
    // Pedido del dueño: precio por gramo de lo que entrega (referencia 320.000 por gramo fino × 750/1000 = 240.000) y
    // la cuenta a la vista: 0,25 g × 240.000 = 60.000, que se resta del total (90.000) → falta 30.000.
    afirmar(await p.inputValue(`${ULT} #vm_precioGramo`) === '240000', 'precio por gramo ' + await p.inputValue(`${ULT} #vm_precioGramo`));
    afirmar(await p.inputValue(`${ULT} #vm_valorMetal`) === '60000' && await p.$eval(`${ULT} #vm_valorMetal`, (i) => i.readOnly), 'valor ' + await p.inputValue(`${ULT} #vm_valorMetal`));
    const cuenta = await p.textContent(`${ULT} [data-metal-cuenta]`);
    afirmar(cuenta.includes('0,25 g × $ 240.000,00 por gramo') && cuenta.includes('= $ 60.000,00'), cuenta);
    const calc = await p.textContent(`${ULT} [data-metal-calculo]`);
    afirmar(calc.includes('0,188 g') && calc.includes('320.000,00'), calc);
    // Más que la venta: la cuenta lo avisa y no se guarda.
    await p.fill(`${ULT} #vm_precioGramo`, '400000');
    afirmar((await p.textContent(`${ULT} [data-cuenta-intercambio]`)).includes('vale más que la venta'), await p.textContent(`${ULT} [data-cuenta-intercambio]`));
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(200);
    afirmar((await errorEn('vm_valorMetal')).includes('no puede pasar'), 'sin error de valor: ' + await errorEn('vm_valorMetal'));
    await p.fill(`${ULT} #vm_precioGramo`, '240000'); await p.fill(`${ULT} #vm_descripcion`, 'Anillo roto');
    const resta = await p.textContent(`${ULT} [data-cuenta-intercambio]`);
    afirmar(/Total de la venta\s*\$ 90\.000,00/.test(resta) && /Menos el oro o la plata\s*−\$ 60\.000,00/.test(resta) && /Falta por pagar\s*\$ 30\.000,00/.test(resta), resta);
    afirmar(await p.isHidden(`${ULT} [data-linea-credito]`), 'muestra crédito con el resto en efectivo');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForSelector(`${ULT} [data-accion="confirmar"]`);
    const resumen = await p.textContent(`${ULT} .hoja`);
    afirmar(resumen.includes('Oro o plata $ 60.000,00 · Efectivo $ 30.000,00'), resumen.slice(0, 400));
    await p.click(`${ULT} [data-accion="confirmar"]`); await p.waitForSelector(`${ULT} [data-accion="listo"]`);
    await p.click(`${ULT} [data-accion="listo"]`); await p.waitForTimeout(300);
    const v = (await col('ventas')).slice(-1)[0];
    afirmar(!v.fiado && v.metodoPago === 'intercambio' && v.abonos.map((a) => `${a.metodo}:${a.monto}`).join() === 'metal:60000,efectivo:30000', JSON.stringify(v.abonos));
    const lote = (await col('lotes')).slice(-1)[0];
    const m = v.abonos[0].metal;
    afirmar(m.loteId === lote.id && m.peso === 0.25 && m.ley === 750 && m.fino === 0.188 && m.precioPorGramoFino === 320000 && m.valorCalculado === 60160, JSON.stringify(m));
    afirmar(/^ORO-\d{4}$/.test(lote.codigo) && lote.origen.tipo === 'pagoCliente' && lote.origen.id === v.id && lote.costo === 60000 && lote.vendedor === 'Laura Gómez' && lote.descripcion === 'Anillo roto', JSON.stringify(lote));
    const mov = (await col('movimientosMaterial')).slice(-1)[0];
    afirmar(mov.loteId === lote.id && mov.tipo === 'entrada' && mov.peso === 0.25 && mov.motivo === 'Pago de cliente', JSON.stringify(mov));
    const c = await cajaMetal();
    afirmar(c.efectivo - antes.efectivo === 30000 && c.ingresos - antes.ingresos === 30000 && c.metal - antes.metal === 60000, JSON.stringify([antes, c]));
    ventaOro = v.id;
  });

  await caso('M2 · abono a crédito con oro: valor hasta el saldo, lote nuevo; ese abono solo se consulta', async () => {
    const { v } = await venderCon('credito');
    creditoOro = v.id;
    await cerrar(); await hoja('credito:abono', { ventaId: v.id });
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="metal"]`);
    afirmar(await p.isHidden(`${ULT} #ab_monto`) && await p.isVisible(`${ULT} #abm_pesoNeto`), 'no cambió a los campos del metal');
    await p.fill(`${ULT} #abm_pesoNeto`, '0.5'); await p.fill(`${ULT} #abm_quilates`, '18');
    // 0,5 g × 240.000 = 120.000: más que el saldo (90.000).
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(250);
    afirmar((await errorEn('abm_valorMetal')).includes('no puede pasar'), 'sin error de saldo: ' + await errorEn('abm_valorMetal'));
    await p.fill(`${ULT} #abm_pesoNeto`, '0.1');
    afirmar(await p.inputValue(`${ULT} #abm_valorMetal`) === '24000', 'valor ' + await p.inputValue(`${ULT} #abm_valorMetal`));
    await p.fill(`${ULT} #ab_nota`, 'Cadena');
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    const v2 = (await col('ventas')).find((x) => x.id === v.id);
    const a = v2.abonos.slice(-1)[0];
    afirmar(a.metodo === 'metal' && a.monto === 24000 && a.nota === 'Cadena' && a.metal.peso === 0.1, JSON.stringify(a));
    const lote = (await col('lotes')).slice(-1)[0];
    afirmar(lote.id === a.metal.loteId && lote.origen.id === v.id && lote.costo === 24000 && /^ORO-\d{4}$/.test(lote.codigo), JSON.stringify(lote));
    afirmar((await ultimoToast()).includes('Saldo: $ 66.000,00'), await ultimoToast());
    // Tocar el abono abre el detalle, sin corregir ni eliminar.
    await cerrar(); await hoja('credito:abono', { ventaId: v.id });
    await p.click(`${ULT} .fila[data-abono="${a.id}"]`); await p.waitForTimeout(300);
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Abono en oro o plata') && t.includes(lote.codigo) && t.includes('no se puede corregir'), t.slice(0, 300));
    afirmar(!(await p.$(`${ULT} [data-accion="eliminar"]`)), 'ofrece eliminar');
    const msg = await p.evaluate(([vid, aid]) => import('./src/operations/credits.js').then((o) => o.eliminarAbono(vid, aid).then(() => 'sin error', (e) => e.message)), [v.id, a.id]);
    afirmar(msg.includes('no se puede corregir ni borrar'), msg);
    // El lote muestra su origen.
    await cerrar(); await hoja('lote:detalle', { id: lote.id }); await p.waitForTimeout(200);
    const tl = await p.textContent(`${ULT} .hoja`);
    afirmar(tl.includes('Recibido como pago') && tl.includes('Pago de cliente') && tl.includes('Laura Gómez'), tl.slice(0, 400));
    await cerrar();
  });

  await caso('M3 · Caja: lo recibido en oro o plata va aparte y no suma a los ingresos', async () => {
    await p.goto(BASE + '/index.html#/reportes/caja'); await p.waitForTimeout(400);
    const t = await p.textContent('#contenido');
    afirmar(/Recibido en oro o plata \(no entra a la caja\)\s*\$ 84\.000,00/.test(t), t.slice(0, 900));
    afirmar(t.includes('Oro o plata · no entra a la caja'), 'sin movimiento marcado');
  });

  await caso('M4 · anular la venta pagada con oro: se devuelve todo en efectivo y el lote se queda', async () => {
    const r = await p.evaluate((id) => import('./src/operations/sales.js').then((o) => o.anularVenta(id, 'Error de registro').then((x) => x.devoluciones.map((g) => `${g.metodo}:${g.monto}`).join(), (e) => 'error ' + e.message)), ventaOro);
    afirmar(r === 'efectivo:90000', r);
    const lote = (await col('lotes')).find((l) => l.origen && l.origen.id === ventaOro);
    afirmar(lote && lote.costo === 60000, 'el lote cambió');
  });

  await caso('M5 · intercambio con lo que falta a crédito: queda la deuda; el valor del oro no puede pasar del total', async () => {
    await cerrar(); await hoja('venta:nueva', {});
    await p.click(`${ULT} .fila[data-cliente="c1"]`);
    await p.type(`${ULT} #w_producto`, 'Coll'); await p.click(`${ULT} [data-producto="p1"]`);
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="intercambio"]`);
    await p.waitForSelector(`${ULT} #vm_pesoNeto`);
    await p.fill(`${ULT} #vm_pesoNeto`, '0.1'); await p.fill(`${ULT} #vm_quilates`, '18');
    await p.fill(`${ULT} #vm_precioGramo`, '200000'); // 0,1 g × 200.000 = 20.000
    await p.click(`${ULT} [data-grupo="resto-medio"] [data-valor="credito"]`);
    afirmar(await p.isVisible(`${ULT} [data-linea-credito]`) && (await p.textContent(`${ULT} [data-resto]`)).includes('70.000,00'), 'crédito ' + await p.textContent(`${ULT} [data-resto]`));
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForSelector(`${ULT} [data-accion="confirmar"]`);
    const resumen = await p.textContent(`${ULT} .hoja`);
    afirmar(resumen.includes('Oro o plata $ 20.000,00 · a crédito $ 70.000,00'), resumen.slice(0, 400));
    await p.click(`${ULT} [data-accion="confirmar"]`); await p.waitForSelector(`${ULT} [data-accion="listo"]`);
    await p.click(`${ULT} [data-accion="listo"]`); await p.waitForTimeout(300);
    const v = (await col('ventas')).slice(-1)[0];
    const saldo = await p.evaluate((id) => Promise.all([import('./src/core/state.js'), import('./src/business/payments.js')]).then(([s, pg]) => pg.saldoVenta(s.coleccion('ventas').find((x) => x.id === id))), v.id);
    afirmar(v.fiado && v.metodoPago === 'intercambio' && v.abonos.map((a) => `${a.metodo}:${a.monto}`).join() === 'metal:20000' && saldo === 70000, JSON.stringify([v.abonos, saldo]));
    // Más que el total: no se permite (decisión del dueño), ni desde la pantalla ni por dentro.
    const msg = await p.evaluate(() => import('./src/core/state.js').then((st) => st.coleccion('materiales').find((m) => m.nombre === 'Oro 18k').id).then((oro) => import('./src/operations/sales.js').then((o) => o.registrarVenta({ clienteId: 'c1', carrito: [{ productoId: 'p1', nombre: 'Collar', precioCatalogo: 90000, precioUnit: 90000, costo: 40000, cantidad: 1, stockDisponible: 50 }], descuento: { tipo: 'monto', valor: 0 }, notas: '', medio: 'intercambio', montos: { metal: { materialId: oro, pesoNeto: 1, leyDeclarada: 750, valor: 200000 } } }).then(() => 'guardó', (e) => e.message))));
    afirmar(msg !== 'guardó', msg);
    const sinMetal = await p.evaluate(() => import('./src/operations/sales.js').then((o) => o.registrarVenta({ clienteId: 'c1', carrito: [{ productoId: 'p1', nombre: 'Collar', precioCatalogo: 90000, precioUnit: 90000, costo: 40000, cantidad: 1, stockDisponible: 50 }], descuento: { tipo: 'monto', valor: 0 }, notas: '', medio: 'intercambio', montos: {} }).then(() => 'guardó', (e) => e.message)));
    afirmar(sinMetal !== 'guardó', 'intercambio sin metal: ' + sinMetal);
  });

  // ---------------- Bloque 3 · Proveedores, compras, recepción y cuentas por pagar ----------------
  const prod = async (id) => (await col('inventario')).find((x) => x.id === id);
  const toques = async (sel) => { await p.click(sel); await p.waitForTimeout(150); };
  let compra1;
  await caso('P1 · Más › Proveedores; nueva compra sin proveedores pide crearlo primero (nombre obligatorio)', async () => {
    await cerrar(); await p.goto(BASE + '/index.html#/mas'); await p.waitForTimeout(300);
    afirmar((await p.textContent('#contenido')).includes('Proveedores'), 'Más sin Proveedores');
    await p.goto(BASE + '/index.html#/proveedores'); await p.waitForTimeout(300);
    afirmar((await p.textContent('#contenido')).includes('Aún no hay compras'), 'sin estado vacío');
    await hoja('compra:nueva', {}); await p.waitForSelector(`${ULT} #pv_nombre`);
    await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('pv_nombre')).includes('Escribe el nombre'), 'sin error de nombre');
    await llenar({ pv_nombre: 'Joyas del Sur', pv_telefono: '3001234567', pv_documento: '900123' });
    await guardar(); await p.waitForSelector(`${ULT} #cp_proveedor`);
    const provs = await col('proveedores');
    afirmar(provs.length === 1 && provs[0].nombre === 'Joyas del Sur' && provs[0].documento === '900123', JSON.stringify(provs));
    afirmar(await p.inputValue(`${ULT} #cp_proveedor`) === provs[0].id, 'no quedó elegido');
  });

  await caso('P2 · compra con producto y material, pago parcial por tarjeta o transferencia y aún sin llegar: nada sube', async () => {
    const antes = await prod('p1');
    const lotesAntes = (await col('lotes')).length;
    await guardar(); await p.waitForTimeout(200);
    afirmar((await ultimoToast()).includes('Agrega al menos una línea'), await ultimoToast());
    await toques(`${ULT} [data-accion="agregar-producto"]`);
    await p.selectOption(`${ULT} #ln0_productoCompra`, 'p1');
    await p.fill(`${ULT} #ln0_costo`, '38000');
    await guardar(); await p.waitForTimeout(150);
    afirmar((await errorDe('ln0_cantidad')).includes('mayor que 0'), 'sin error de cantidad: ' + await errorDe('ln0_cantidad'));
    await p.fill(`${ULT} #ln0_cantidad`, '5');
    await toques(`${ULT} [data-accion="agregar-material"]`);
    afirmar(await p.inputValue(`${ULT} #ln0_cantidad`) === '5', 'se perdió lo escrito al agregar una línea');
    await p.fill(`${ULT} #ln1_pesoNeto`, '10'); await p.fill(`${ULT} #ln1_quilates`, '18');
    afirmar(await p.inputValue(`${ULT} #ln1_ley`) === '750', 'quilates → ley');
    await p.fill(`${ULT} #ln1_costo`, '2500000'); await p.fill(`${ULT} #ln1_descripcion`, 'Granalla');
    afirmar((await p.textContent(`${ULT} [data-zona="total"]`)).includes('2.690.000,00'), await p.textContent(`${ULT} [data-zona="total"]`));
    await p.click(`${ULT} [data-grupo="forma-pago"] [data-valor="parcial"]`);
    await p.fill(`${ULT} #cp_montoPago`, '3000000');
    await p.uncheck(`${ULT} #cp_recibida`);
    await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('cp_montoPago')).includes('no puede pasar'), 'sin error de pago: ' + await errorDe('cp_montoPago'));
    await p.fill(`${ULT} #cp_montoPago`, '1000000');
    await p.click(`${ULT} [data-grupo="medio-compra"] [data-valor="tarjeta"]`);
    await p.fill(`${ULT} #cp_notas`, 'Factura 55');
    await guardar(); await p.waitForTimeout(500);
    const c = (await col('compras'))[0];
    afirmar(c && c.numero === 1 && c.total === 2690000 && c.lineas.length === 2 && c.notas === 'Factura 55', JSON.stringify(c));
    const g = (await col('gastos')).find((x) => x.compraId === c.id);
    afirmar(g && g.tipo === 'compra' && g.metodo === 'tarjeta' && g.monto === 1000000, JSON.stringify(g));
    const despues = await prod('p1');
    afirmar(despues.stock === antes.stock && despues.costo === antes.costo && (await col('lotes')).length === lotesAntes, 'subió sin recibir');
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Compra Nº 1') && t.includes('Por recibir') && t.includes('Pago parcial') && t.includes('1.690.000,00'), t.slice(0, 400));
    compra1 = c.id;
  });

  await caso('P3 · recepción parcial y luego el resto: stock con costo promedio, lote del material', async () => {
    const antes = await prod('p1');
    await p.click(`${ULT} [data-accion="recibir"]`); await p.waitForSelector(`${ULT} #ln0_cantidadRecibida`);
    afirmar(await p.inputValue(`${ULT} #ln0_cantidadRecibida`) === '5', 'no propone lo que falta');
    await p.fill(`${ULT} #ln0_cantidadRecibida`, '7'); await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('ln0_cantidadRecibida')).includes('No pueden llegar más'), 'sin error: ' + await errorDe('ln0_cantidadRecibida'));
    await p.fill(`${ULT} #ln0_cantidadRecibida`, '2'); await p.uncheck(`${ULT} #ln1_material`);
    await guardar(); await p.waitForTimeout(500);
    let x = await prod('p1');
    afirmar(x.stock === antes.stock + 2 && Math.abs(x.costo - (antes.stock * antes.costo + 2 * 38000) / (antes.stock + 2)) < 1e-6, JSON.stringify([antes, x]));
    let c = (await col('compras')).find((y) => y.id === compra1);
    afirmar(c.lineas[0].recibido === 2 && c.lineas[1].loteId === null, JSON.stringify(c.lineas));
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Llegó una parte'), 'sin estado parcial');
    const mov = (await col('movimientos')).slice(-1)[0];
    afirmar(mov.tipo === 'recepcion' && mov.cantidad === 2 && mov.compraId === compra1, JSON.stringify(mov));
    await p.click(`${ULT} [data-accion="recibir"]`); await p.waitForSelector(`${ULT} #ln0_cantidadRecibida`);
    await guardar(); await p.waitForTimeout(500);
    x = await prod('p1');
    afirmar(x.stock === antes.stock + 5, 'stock ' + x.stock);
    c = (await col('compras')).find((y) => y.id === compra1);
    const lote = (await col('lotes')).find((l) => l.id === c.lineas[1].loteId);
    afirmar(lote && lote.costo === 2500000 && lote.pesoNeto === 10 && lote.leyDeclarada === 750 && lote.origen.tipo === 'compraProveedor' && lote.origen.id === compra1 && lote.vendedor === 'Joyas del Sur', JSON.stringify(lote));
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Recibida') && t.includes(`lote ${lote.codigo}`) && !(await p.$(`${ULT} [data-accion="recibir"]`)), t.slice(0, 500));
  });

  await caso('P4 · pago del resto: no pasa del saldo; "Pagar todo" deja la compra pagada; la caja lo cuenta como compra', async () => {
    const antes = await caja(hoy);
    await p.click(`${ULT} [data-accion="pagar"]`); await p.waitForSelector(`${ULT} #pg_montoPago`);
    await p.fill(`${ULT} #pg_montoPago`, '5000000'); await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('pg_montoPago')).includes('no puede pasar'), 'sin error: ' + await errorDe('pg_montoPago'));
    await p.click(`${ULT} [data-accion="todo"]`);
    afirmar(await p.inputValue(`${ULT} #pg_montoPago`) === '1690000', await p.inputValue(`${ULT} #pg_montoPago`));
    await guardar(); await p.waitForTimeout(500);
    const pagos = (await col('gastos')).filter((g) => g.compraId === compra1);
    afirmar(pagos.length === 2 && pagos[1].monto === 1690000 && pagos[1].metodo === 'efectivo', JSON.stringify(pagos));
    const t = await p.textContent(`${ULT} .hoja`);
    afirmar(t.includes('Pagada') && !(await p.$(`${ULT} [data-accion="pagar"]`)), t.slice(0, 300));
    const d = await caja(hoy);
    afirmar(d.compras - antes.compras === 1690000 && antes.efectivoCaja - d.efectivoCaja === 1690000 && d.otros === antes.otros && d.ganancia === antes.ganancia, JSON.stringify([antes, d]));
    await cerrar();
  });

  await caso('P5 · compra a crédito que ya llegó: sube el stock sin pago; cuentas por pagar por proveedor', async () => {
    const antes = await prod('p1');
    await hoja('compra:nueva', {}); await p.waitForSelector(`${ULT} #cp_proveedor`);
    await toques(`${ULT} [data-accion="agregar-producto"]`);
    await p.selectOption(`${ULT} #ln0_productoCompra`, 'p1');
    await p.fill(`${ULT} #ln0_cantidad`, '2'); await p.fill(`${ULT} #ln0_costo`, '10000');
    await p.click(`${ULT} [data-grupo="forma-pago"] [data-valor="credito"]`);
    await guardar(); await p.waitForTimeout(500);
    const c = (await col('compras')).find((x) => x.numero === 2);
    afirmar(c && c.lineas[0].recibido === 2 && !(await col('gastos')).some((g) => g.compraId === c.id), JSON.stringify(c));
    afirmar((await prod('p1')).stock === antes.stock + 2, 'no subió');
    await cerrar(); await p.goto(BASE + '/index.html#/proveedores'); await p.waitForTimeout(400);
    const t = await p.textContent('#app');
    afirmar(t.includes('Le debes $ 20.000,00') && /Por pagar\s*\$ 20\.000,00/.test(t) && t.includes('Sin pagar'), t.slice(0, 700));
    await p.goto(BASE + '/index.html#/proveedores/lista'); await p.waitForTimeout(400);
    afirmar((await p.textContent('#contenido')).includes('20.000,00'), 'sin deuda en la lista');
  });

  await caso('P6 · historial de inventario, pago en Gastos (sin sobrepago), permisos y eliminar/recuperar proveedor', async () => {
    await p.goto(BASE + '/index.html#/inventario/historial'); await p.waitForTimeout(400);
    afirmar((await p.textContent('#contenido')).includes('Compra recibida'), 'historial sin recepción');
    const pago = (await col('gastos')).find((g) => g.compraId === compra1);
    await p.goto(BASE + '/index.html#/gastos'); await p.waitForTimeout(300);
    await p.click(`#contenido .fila[data-id="${pago.id}"]`); await p.waitForTimeout(300);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('pago a un proveedor'), 'sin aviso en el gasto');
    // D-66: la compra ya está pagada; subir este pago dejaría un sobrepago escondido.
    await p.fill(`${ULT} #f_monto`, String(pago.monto + 1)); await guardar(); await p.waitForTimeout(250);
    afirmar((await errorDe('f_monto')).includes('no puede pasar'), 'sin error de sobrepago: ' + await errorDe('f_monto'));
    afirmar((await col('gastos')).find((g) => g.id === pago.id).monto === pago.monto, 'guardó el sobrepago');
    await cerrar();
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const msg = await p.evaluate(() => import('./src/operations/suppliers.js').then((o) => o.registrarCompra({ proveedorId: 'x', lineas: [] }).then(() => 'sin error', (e) => e.message)));
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(msg.includes('no tiene permiso'), msg);
    const pv = (await col('proveedores'))[0];
    await p.evaluate((id) => import('./src/operations/suppliers.js').then((o) => o.eliminarProveedor(id)), pv.id);
    afirmar((await col('proveedores')).length === 0 && (await col('compras')).length === 2, 'se borraron las compras');
    await p.evaluate((id) => import('./src/operations/eliminados.js').then((o) => o.recuperarEliminado('proveedores', id)), pv.id);
    afirmar((await col('proveedores')).length === 1, 'no se recuperó');
  });

  // ---------------- Bloque 4 · taller: transformaciones, órdenes de trabajo, inventario valorizado ----------------
  let lote2, orden1;
  const disp = async (id) => (await situacion(id)).disponible;
  await caso('F1 · Materiales › Taller; fundición: sale más de lo que entra se rechaza; la merma pasa al costo del lote nuevo', async () => {
    await p.goto(BASE + '/index.html#/materiales/taller'); await p.waitForTimeout(400);
    let t = await p.textContent('#contenido');
    afirmar(t.includes('Inventario valorizado') && t.includes('Aún no hay órdenes') && t.includes('Fundiciones y aleaciones'), t.slice(0, 400));
    const antes = await situacion(lote1);
    await p.click('#contenido [data-accion="nueva-transformacion"]'); await p.waitForSelector(`${ULT} #to0_lote`);
    await p.selectOption(`${ULT} #to0_lote`, lote1);
    await llenar({ to0_peso: 4, tr0_pesoNeto: 5, tr0_quilates: 18 });
    afirmar(await p.inputValue(`${ULT} #tr0_ley`) === '750', 'quilates → ley');
    await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('tr0_pesoNeto')).length > 0, 'sin error de peso resultante');
    afirmar((await col('transformaciones')).length === 0, 'guardó con error');
    await llenar({ tr0_pesoNeto: 3.9 }); await guardar(); await p.waitForTimeout(500);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Transformación Nº 1'), 'no abrió el detalle');
    const tr = (await col('transformaciones'))[0];
    const costoEsperado = Math.round(antes.costo * 4 / antes.disponible * 100) / 100;
    afirmar(tr.merma === 0.1 && Math.abs(tr.costoTotal - costoEsperado) < 0.02 && tr.resultado.length === 1, JSON.stringify(tr));
    lote2 = tr.resultado[0].loteId;
    const l2 = (await col('lotes')).find((l) => l.id === lote2);
    afirmar(l2.costo === tr.costoTotal && l2.pesoNeto === 3.9 && l2.origen.tipo === 'transformacion', JSON.stringify(l2));
    afirmar(await disp(lote1) === antes.disponible - 4 && await disp(lote2) === 3.9, 'disponibles');
    const movs = (await col('movimientosMaterial')).slice(-2);
    afirmar(movs[0].tipo === 'consumo' && movs[0].destino.tipo === 'transformacion' && movs[1].tipo === 'entrada', JSON.stringify(movs));
    await cerrar();
  });

  await caso('F2 · orden de trabajo: descripción obligatoria; entregar no pasa de lo que hay; devolver no pasa de lo entregado', async () => {
    await hoja('orden:nueva'); await p.waitForSelector(`${ULT} #ot_descripcionOrden`);
    await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('ot_descripcionOrden')).length > 0, 'sin error de descripción');
    await llenar({ ot_descripcionOrden: 'Anillo talla 7' }); await guardar(); await p.waitForTimeout(500);
    orden1 = (await col('ordenesTrabajo'))[0].id;
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Orden Nº 1'), 'no abrió el detalle');
    await p.selectOption(`${ULT} #oe_lote`, lote2); await p.fill(`${ULT} #oe_peso`, '10');
    await p.click(`${ULT} [data-accion="entregar"]`); await p.waitForTimeout(200);
    afirmar((await errorDe('oe_peso')).length > 0 || (await ultimoToast()).includes('gramos'), 'sin error de exceso');
    afirmar((await col('ordenesTrabajo'))[0].consumos.length === 0, 'entregó de más');
    await p.fill(`${ULT} #oe_peso`, '3'); await p.click(`${ULT} [data-accion="entregar"]`); await p.waitForTimeout(600);
    let o = (await col('ordenesTrabajo'))[0];
    const l2 = (await col('lotes')).find((l) => l.id === lote2);
    afirmar(o.consumos.length === 1 && o.consumos[0].peso === 3 && Math.abs(o.consumos[0].costo - l2.costo * 3 / 3.9) < 0.02, JSON.stringify(o));
    afirmar(await disp(lote2) === 0.9, 'lote no bajó');
    const c = o.consumos[0];
    await p.click(`${ULT} [data-accion="devolver-${c.id}"]`); await p.waitForSelector(`${ULT} #dv_pesoDevuelto`);
    await llenar({ dv_pesoDevuelto: 5 }); await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('dv_pesoDevuelto')).length > 0, 'sin error de devolución mayor');
    await llenar({ dv_pesoDevuelto: 0.5 }); await guardar(); await p.waitForTimeout(600);
    o = (await col('ordenesTrabajo'))[0];
    afirmar(o.consumos[0].peso === 2.5 && await disp(lote2) === 1.4, JSON.stringify(o.consumos));
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('2,5 g'), 'el detalle no se actualizó');
    await cerrar();
  });

  await caso('F3 · terminar: la pieza entra al inventario con material + mano de obra; la mano de obra pagada sale de la caja como compra', async () => {
    const antes = await caja(hoy);
    const nProd = (await col('inventario')).length;
    const material = (await col('ordenesTrabajo'))[0].consumos[0].costo;
    await hoja('orden:ver', { id: orden1 }); await p.click(`${ULT} [data-accion="terminar"]`); await p.waitForSelector(`${ULT} #tt_manoObra`);
    afirmar(await p.inputValue(`${ULT} #tt_nombreNuevo`) === 'Anillo talla 7', 'no propone el nombre');
    await llenar({ tt_manoObra: 50000, tt_precio: 900000 });
    await p.check(`${ULT} #tt_pagada`);
    await guardar(); await p.waitForTimeout(600);
    const inv = await col('inventario');
    const pieza = inv[inv.length - 1];
    afirmar(inv.length === nProd + 1 && pieza.nombre === 'Anillo talla 7' && pieza.stock === 1 && Math.abs(pieza.costo - (material + 50000)) < 0.02 && pieza.precio === 900000, JSON.stringify(pieza));
    const o = (await col('ordenesTrabajo'))[0];
    afirmar(o.estado === 'terminada' && o.manoObraPagada && o.productoId === pieza.id, JSON.stringify(o));
    const g = (await col('gastos')).find((x) => x.ordenId === orden1);
    afirmar(g && g.tipo === 'compra' && g.monto === 50000 && g.categoria === 'Mano de obra', JSON.stringify(g));
    const d = await caja(hoy);
    afirmar(d.compras - antes.compras === 50000 && antes.efectivoCaja - d.efectivoCaja === 50000 && d.ganancia === antes.ganancia, JSON.stringify([antes, d]));
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('Terminada') && !(await p.$(`${ULT} [data-accion="terminar"]`)), 'detalle sin estado');
    await cerrar();
    await p.goto(BASE + '/index.html#/gastos'); await p.waitForTimeout(300);
    await p.click(`#contenido .fila[data-id="${g.id}"]`); await p.waitForTimeout(300);
    afirmar((await p.textContent(`${ULT} .hoja`)).includes('mano de obra de una orden'), 'sin aviso en el gasto');
    await cerrar();
  });

  await caso('F4 · cancelar orden: pide motivo y el material vuelve al lote; inventario valorizado y permisos', async () => {
    const o2 = await p.evaluate(() => import('./src/operations/fabrication.js').then((f) => f.crearOrden({ descripcion: 'Reparación cadena' })));
    const antes = await disp(lote1);
    await p.evaluate(([id, l]) => import('./src/operations/fabrication.js').then((f) => f.entregarMaterial(id, { loteId: l, peso: 1 })), [o2.id, lote1]);
    afirmar(await disp(lote1) === antes - 1, 'no salió del lote');
    await p.goto(BASE + '/index.html#/materiales/taller'); await p.waitForTimeout(400);
    let t = await p.textContent('#contenido');
    const v = await p.evaluate((d) => Promise.all([import('./src/core/state.js'), import('./src/business/fabrication-rules.js')]).then(([s, r]) => r.inventarioValorizado({ inventario: s.coleccion('inventario'), materiales: s.coleccion('materiales'), lotes: s.coleccion('lotes'), movimientos: s.coleccion('movimientosMaterial'), ordenes: s.coleccion('ordenesTrabajo') }, d)), hoy);
    afirmar(v.ordenesAbiertas === 1 && v.enProceso > 0 && Math.abs(v.total - (v.productos + v.metalesCosto + v.enProceso)) < 0.02, JSON.stringify(v));
    afirmar(t.includes('En el taller') && t.includes('Reparación cadena') && t.includes('En el taller') && t.includes('Terminada') && t.includes('Fundición Nº 1'), t.slice(0, 600));
    await p.click(`#contenido .fila[data-orden="${o2.id}"]`); await p.waitForTimeout(300);
    await p.click(`${ULT} [data-accion="cancelar-orden"]`); await p.waitForSelector(`${ULT} #oc_motivoCancelacion`);
    await guardar(); await p.waitForTimeout(200);
    afirmar((await errorDe('oc_motivoCancelacion')).length > 0, 'sin error de motivo');
    await llenar({ oc_motivoCancelacion: 'El cliente desistió' }); await guardar(); await p.waitForTimeout(600);
    const o = (await col('ordenesTrabajo')).find((x) => x.id === o2.id);
    afirmar(o.estado === 'cancelada' && o.cancelacion.motivo === 'El cliente desistió' && await disp(lote1) === antes, JSON.stringify(o));
    await cerrar();
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'vendedor' })));
    const msg = await p.evaluate(() => import('./src/operations/fabrication.js').then((f) => f.crearOrden({ descripcion: 'x' }).then(() => 'sin error', (e) => e.message)));
    await p.evaluate(() => import('./src/core/sesion.js').then((m) => m.establecerSesion({ ...m.sesionActual(), rol: 'dueño' })));
    afirmar(msg.includes('no tiene permiso'), msg);
  });

  await caso('E13 · respaldo con lotes ida y vuelta; un respaldo anterior (sin colecciones nuevas) se restaura', async () => {
    const r = await p.evaluate(() => import('./src/operations/backup.js').then(async (b) => {
      const { texto } = await b.prepararRespaldo();
      const obj = JSON.parse(texto);
      const a = await b.analizarRespaldo(texto);
      return { ok: a.ok, esquema: obj.esquema ?? (obj.contenido && null), lotes: a.datos && a.datos.colecciones.lotes.length, movs: a.datos && a.datos.colecciones.movimientosMaterial.length, errores: a.errores };
    }));
    afirmar(r.ok && r.lotes === 8 && r.movs === 16, JSON.stringify(r)); // bloque 1 + 3 pagos con oro (2b e intercambio a crédito M5) + 1 compra a proveedor (3) + taller (4: 1 lote, 6 movimientos)
    const r2 = await p.evaluate(() => import('./src/operations/backup.js').then(async (b) => {
      const viejo = { app: 'orisma', version: 3, esquema: 2, fecha: '2026-12-01', datos: { clientes: [{ id: 'cx', nombre: 'Otro', telefono: '', email: '', direccion: '' }], inventario: [], ventas: [], gastos: [], movimientos: [], pedidos: [], config: { nombre: 'Tienda', moneda: '$' } } };
      const a = await b.analizarRespaldo(JSON.stringify(viejo));
      if (!a.ok) return { ok: false, errores: a.errores };
      await b.restaurarRespaldo(a);
      const s = await import('./src/core/state.js');
      return { ok: true, clientes: s.coleccion('clientes').length, lotes: s.coleccion('lotes').length, materiales: s.coleccion('materiales').length };
    }));
    afirmar(r2.ok && r2.clientes === 1 && r2.lotes === 0 && r2.materiales === 0, JSON.stringify(r2));
  });

  await caso('E14 · sin errores en la página ni diálogos inesperados', async () => {
    afirmar(!p.errores.length, p.errores.join(' | '));
    afirmar(!p.dialogos.length, p.dialogos.join(' | '));
  });

  await nav.close(); servidor.close();
  for (const r of resultados) console.log(r[0].padEnd(5), r[1], r[2] ? '→ ' + r[2] : '', `(${r[3]} ms)`);
  const fallas = resultados.filter((r) => r[0] !== 'OK').length;
  console.log(`\n${resultados.length - fallas}/${resultados.length} casos correctos`);
  process.exitCode = fallas ? 1 : 0;
})();

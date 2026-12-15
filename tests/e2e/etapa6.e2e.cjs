// Etapa 6 (nuevas funcionalidades), bloque 1 · materiales y lotes, de extremo a extremo en Chromium:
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

  let ventaMixta;
  await caso('T1 · venta de contado por transferencia: el pago queda como transferencia y la caja lo muestra en su línea', async () => {
    const antes = await cajaHoy();
    const { v, resumen } = await venderCon('transferencia');
    afirmar(resumen.includes('Transferencia · pagado completo'), resumen.slice(0, 300));
    afirmar(v.metodoPago === 'transferencia' && !v.fiado && v.abonos.length === 1 && v.abonos[0].metodo === 'transferencia' && v.abonos[0].monto === 90000, JSON.stringify(v.abonos));
    const c = await cajaHoy();
    afirmar(c.transferencia - antes.transferencia === 90000 && c.efectivo === antes.efectivo && c.tarjeta === antes.tarjeta && c.efectivoCaja === antes.efectivoCaja, JSON.stringify([antes, c]));
  });

  await caso('T2 · pago combinado: efectivo + tarjeta + transferencia; el resto queda a crédito', async () => {
    const { v, resumen } = await venderCon('mixto', { f_efectivo: 30000, f_tarjeta: 20000, f_transferencia: 30000 });
    afirmar(resumen.includes('Efectivo $ 30.000,00 · Tarjeta $ 20.000,00 · Transferencia $ 30.000,00'), resumen.slice(0, 400));
    afirmar(v.fiado && v.abonos.map((a) => `${a.metodo}:${a.monto}`).join() === 'efectivo:30000,tarjeta:20000,transferencia:30000', JSON.stringify(v.abonos));
    ventaMixta = v.id;
  });

  await caso('T3 · abono a crédito por transferencia y gasto pagado por transferencia', async () => {
    await cerrar(); await hoja('credito:abono', { ventaId: ventaMixta });
    await p.fill(`${ULT} #ab_monto`, '10000');
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="transferencia"]`);
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    const v = (await col('ventas')).find((x) => x.id === ventaMixta);
    afirmar(v.abonos.length === 4 && v.abonos[3].metodo === 'transferencia' && v.abonos[3].monto === 10000, JSON.stringify(v.abonos));
    const antes = await cajaHoy();
    await cerrar(); await hoja('gasto:nuevo', {});
    await p.fill(`${ULT} #f_descripcion`, 'Pago de internet'); await p.fill(`${ULT} #f_monto`, '15000');
    await p.click(`${ULT} [data-grupo="medio"] [data-valor="transferencia"]`);
    await p.click(`${ULT} [data-accion="guardar"]`); await p.waitForTimeout(400);
    const g = (await col('gastos')).slice(-1)[0];
    afirmar(g.descripcion === 'Pago de internet' && g.metodo === 'transferencia', JSON.stringify(g));
    const c = await cajaHoy();
    afirmar(antes.transferenciaCaja - c.transferenciaCaja === 15000 && c.efectivoCaja === antes.efectivoCaja, JSON.stringify([antes, c]));
  });

  await caso('T4 · devolución: se reembolsa por cada medio en proporción, también por transferencia', async () => {
    await cerrar(); await hoja('venta:devolver', { ventaId: ventaMixta }); await p.waitForTimeout(300);
    await p.fill(`${ULT} input[id^="dv_"]`, '1'); await p.dispatchEvent(`${ULT} input[id^="dv_"]`, 'input');
    afirmar((await p.textContent(`${ULT} [data-zona="resumen"]`)).includes('Se devuelve por transferencia hoy'), await p.textContent(`${ULT} [data-zona="resumen"]`));
    await p.fill(`${ULT} #motivoDevolucion`, 'No le gustó');
    await p.click(`${ULT} [data-accion="devolver"]`); await p.waitForTimeout(500);
    const v = (await col('ventas')).find((x) => x.id === ventaMixta);
    const d = v.devoluciones[0];
    // Pagó 30.000 ef + 20.000 tj + 40.000 tr = 90.000: no debe nada; se reembolsa todo, por medio.
    afirmar(d.aDeuda === 0 && d.reembolso.efectivo === 30000 && d.reembolso.tarjeta === 20000 && d.reembolso.transferencia === 40000, JSON.stringify(d));
    const gs = (await col('gastos')).filter((g) => g.devolucionId === d.id).map((g) => `${g.metodo}:${g.monto}`).join();
    afirmar(gs === 'efectivo:30000,tarjeta:20000,transferencia:40000', gs);
    await cerrar(); await hoja('venta:ver', { ventaId: ventaMixta });
    afirmar((await p.textContent(`${ULT} [data-zona="devoluciones"]`)).includes('Devuelto por transferencia'), 'sin línea de transferencia');
    await cerrar();
  });

  await caso('T5 · Reportes › Caja y Flujo muestran la transferencia aparte', async () => {
    await p.goto(BASE + '/index.html#/reportes/caja'); await p.waitForTimeout(400);
    const t = await p.textContent('#contenido');
    afirmar(/Transferencia\s*\$ 130\.000,00/.test(t), t.slice(0, 600));
    await p.goto(BASE + '/index.html#/reportes/flujo'); await p.waitForTimeout(400);
    afirmar((await p.textContent('#contenido')).includes('por transferencia'), 'flujo sin transferencia');
  });

  await caso('E13 · respaldo con lotes ida y vuelta; un respaldo anterior (sin colecciones nuevas) se restaura', async () => {
    const r = await p.evaluate(() => import('./src/operations/backup.js').then(async (b) => {
      const { texto } = await b.prepararRespaldo();
      const obj = JSON.parse(texto);
      const a = await b.analizarRespaldo(texto);
      return { ok: a.ok, esquema: obj.esquema ?? (obj.contenido && null), lotes: a.datos && a.datos.colecciones.lotes.length, movs: a.datos && a.datos.colecciones.movimientosMaterial.length, errores: a.errores };
    }));
    afirmar(r.ok && r.lotes === 3 && r.movs === 6, JSON.stringify(r));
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

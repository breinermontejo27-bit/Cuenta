// Ventas: totales, descuento, impuesto, costo, ganancia, pagos, armado de la venta y anulación
// (Etapa 1, Documento 2 §4 y §8: RV-01 … RV-14, RA-01 … RA-03).
// Un "carrito" es una lista de ítems { productoId, nombre, precioCatalogo, precioUnit, costo, cantidad, ... }.

import { num, limitar } from './numbers.js';
import { cantidadesNecesarias, tieneControlStock } from './inventory-rules.js';
import { compararTexto, contiene } from './text.js';
import { MEDIOS_DINERO, sumarPorMedio, porMedioVacio } from './medios.js';

/** RV-02 · Suma de productos (sumaItems, L2609). */
export function sumaCarrito(carrito) {
  return carrito.reduce((s, it) => s + it.precioUnit * it.cantidad, 0);
}

/**
 * RV-03, RV-04 · Totales de la venta (L2610–2620).
 * @param {{ tipo: 'monto'|'pct', valor: number }} descuento
 */
export function totalesVenta(carrito, descuento, impuestoPct) {
  const suma = sumaCarrito(carrito);
  const descuentoMonto = descuento.tipo === 'monto'
    ? Math.min(Math.max(0, num(descuento.valor)), suma)
    : suma * num(descuento.valor) / 100;
  const descuentoPct = suma > 0 ? Math.round(descuentoMonto / suma * 10000) / 100 : 0;
  const subtotal = suma - descuentoMonto;
  const impuesto = subtotal * num(impuestoPct) / 100;
  return { suma, descuentoMonto, descuentoPct, subtotal, impuesto, total: subtotal + impuesto };
}

/**
 * Etapa 8 · protección contra operaciones inválidas. Cantidades mayores que 0, precios no negativos (decisión del
 * dueño: el precio 0 sigue permitido) y descuento de 0 a 100 % o de 0 a la suma. La pantalla ya no deja escribir
 * la mayoría de estos valores; esta regla protege también las demás entradas. Devuelve un código de MENSAJES.
 */
export function revisarCarrito(carrito, descuento = { tipo: 'monto', valor: 0 }) {
  for (const it of carrito || []) {
    const c = Number(it.cantidad), pr = Number(it.precioUnit);
    if (!Number.isFinite(c) || c <= 0) return { ok: false, error: 'cantidad' };
    if (!Number.isFinite(pr) || pr < 0) return { ok: false, error: 'precioNegativo' };
  }
  const v = Number(descuento && descuento.valor) || 0;
  if (v < 0 || (descuento && descuento.tipo === 'pct' && v > 100)) return { ok: false, error: 'descuentoInvalido' };
  return { ok: true };
}

/** RV-03 · Descuento escrito en % (se limita a 0–100) (L3110–3111). */
export function descuentoPorcentaje(valorEscrito) {
  return { tipo: 'pct', valor: limitar(num(valorEscrito), 0, 100) };
}

/**
 * RV-05 · Total escrito a mano → descuento en monto (L3114–3126).
 * @returns {{ ok: true, descuento } | { ok: false, error: 'mayor-que-suma' }}  Texto vacío: descuento 0 conservando el tipo.
 */
export function descuentoDesdeTotal(textoTotal, descuentoActual, suma, impuestoPct) {
  const nuevoTotal = Number(textoTotal);
  if (textoTotal === '' || Number.isNaN(nuevoTotal)) return { ok: true, descuento: { tipo: descuentoActual.tipo, valor: 0 } };
  const base = nuevoTotal / (1 + num(impuestoPct) / 100);
  if (base > suma) return { ok: false, error: 'mayor-que-suma' };
  return { ok: true, descuento: { tipo: 'monto', valor: Math.max(0, suma - base) } };
}

/** RV-06 · Costo del carrito (L2873). */
export function costoCarrito(carrito) {
  return carrito.reduce((s, it) => s + num(it.costo) * it.cantidad, 0);
}

/** RV-07 · Ganancia estimada = base sin impuesto − costo (L2874). */
export function gananciaVenta(carrito, totales) {
  return totales.subtotal - costoCarrito(carrito);
}

/** Margen sobre el costo para el panel de ganancia, o null si no hay costo (L2879). */
export function margenSobreCosto(ganancia, costo) {
  return costo > 0 ? Math.round((ganancia / costo) * 100) : null;
}

/**
 * RV-08 · Prenda a medida: agrupa materiales repetidos, precio = Σ precio × cantidad (sin agrupar),
 * costo = Σ costo × cantidad (L2989–2992, L3040–3047).
 * @param {Array<{productoId, cantidad}>} materiales  tal como se escribieron en el formulario
 */
export function prendaAMedida(materiales, inventario) {
  const precio = materiales.reduce((s, m) => {
    const pr = inventario.find((x) => x.id === m.productoId);
    return s + (pr ? num(pr.precio) * num(m.cantidad) : 0);
  }, 0);
  const agrupados = materiales.reduce((acc, m) => {
    const ex = acc.find((x) => x.productoId === m.productoId);
    if (ex) ex.cantidad += m.cantidad; else acc.push({ productoId: m.productoId, cantidad: m.cantidad });
    return acc;
  }, []);
  const lista = agrupados.map((m) => ({ productoId: m.productoId, nombre: (inventario.find((x) => x.id === m.productoId) || {}).nombre || '', cantidad: m.cantidad }));
  const costo = agrupados.reduce((s, m) => { const pr = inventario.find((x) => x.id === m.productoId); return s + (pr ? num(pr.costo) * m.cantidad : 0); }, 0);
  return { precio, costo, materiales: lista };
}

/** Faltantes del formulario de prenda a medida (L3028–3035). Lista vacía si está completo. */
export function faltantesPrenda({ nombre, cantidad, materiales }) {
  const faltan = [];
  if (!String(nombre || '').trim()) faltan.push('nombre de la prenda');
  if (num(cantidad) <= 0) faltan.push('cantidad de prendas (mayor que 0)');
  materiales.forEach((m, i) => {
    if (!m.productoId) faltan.push(`elegir el material ${i + 1} (o quitarlo)`);
    else if (!(m.cantidad > 0)) faltan.push(`cantidad del material ${i + 1} (mayor que 0)`);
  });
  if (!materiales.some((m) => m.productoId && m.cantidad > 0)) faltan.push('al menos un material del inventario');
  return faltan;
}

/**
 * RV-10, RV-11 · Pagos según el medio (calcPagos, L2836–2852).
 * Etapa 6 (D-61): 'transferencia' como medio de contado y como tercera parte del pago mixto (combinado).
 * Intercambio (decisión del dueño, después de la 2.1.0): el cliente paga con oro o plata, completo o en parte; se cuenta
 * igual que el mixto (primero el metal; lo que falta en efectivo o tarjeta, o queda a crédito) y la venta guarda
 * metodoPago 'intercambio'.
 * @param {'efectivo'|'tarjeta'|'transferencia'|'credito'|'mixto'|'intercambio'} medio
 * @param {{ abonoInicial?, medioAbono?, efectivo?, tarjeta?, transferencia? }} montos
 * @returns {{ fiado: boolean, pagos: Array }}
 */
export function pagosVenta(medio, total, montos, { hoy, nuevoId }) {
  const t = total;
  if (medio === 'efectivo' || medio === 'tarjeta' || medio === 'transferencia') {
    return { fiado: false, pagos: [{ id: nuevoId(), fecha: hoy, monto: t, metodo: medio, nota: '' }] };
  }
  if (medio === 'credito') {
    const ini = Math.min(num(montos.abonoInicial), t);
    return { fiado: true, pagos: ini > 0 ? [{ id: nuevoId(), fecha: hoy, monto: ini, metodo: montos.medioAbono || 'efectivo', nota: 'Abono inicial' }] : [] };
  }
  // Bloque 2b: el oro o plata que entrega el cliente se cuenta primero (por su valor acordado); el dinero, sobre el resto.
  // Aquí el abono en metal va sin sus datos (peso, ley, lote): los completa operations/sales.js con pagoConMetal.
  const me = valorMetalEscrito(montos, t);
  const ef = Math.min(num(montos.efectivo), t - me);
  const tj = Math.min(num(montos.tarjeta), t - me - ef);
  const tr = Math.min(num(montos.transferencia), t - me - ef - tj);
  const pagos = [];
  const nota = medio === 'intercambio' ? 'Intercambio' : 'Mixto';
  if (me > 0) pagos.push({ id: nuevoId(), fecha: hoy, monto: me, metodo: 'metal', nota });
  if (ef > 0) pagos.push({ id: nuevoId(), fecha: hoy, monto: ef, metodo: 'efectivo', nota });
  if (tj > 0) pagos.push({ id: nuevoId(), fecha: hoy, monto: tj, metodo: 'tarjeta', nota });
  if (tr > 0) pagos.push({ id: nuevoId(), fecha: hoy, monto: tr, metodo: 'transferencia', nota });
  return { fiado: (t - me - ef - tj - tr) > 0, pagos };
}

/** Valor acordado del metal escrito en el pago mixto (0 si no hay), sin pasar del total. */
export function valorMetalEscrito(montos, total) {
  return Math.max(0, Math.min(num(montos && montos.metal && montos.metal.valor), total));
}

/** Saldo que queda a crédito según lo escrito (updateRest, L2782–2789). */
export function saldoACredito(medio, total, montos) {
  let rest;
  if (medio === 'credito') rest = total - Math.min(num(montos.abonoInicial), total);
  else {
    const me = valorMetalEscrito(montos, total);
    const ef = Math.min(num(montos.efectivo), total - me);
    const tj = Math.min(num(montos.tarjeta), total - me - ef);
    rest = total - me - ef - tj - Math.min(num(montos.transferencia), total - me - ef - tj);
  }
  return Math.max(0, rest);
}

/**
 * Arma la venta del asistente (L3141–3153). Los ids de los pagos se generan antes que el de la venta, como en la original.
 * @returns {Object} venta
 */
export function construirVenta({ cliente, carrito, descuento, impuestoPct, notas, medio, montos }, { hoy, ahora, nuevoId }) {
  const tot = totalesVenta(carrito, descuento, impuestoPct);
  const pg = pagosVenta(medio, tot.total, montos, { hoy, nuevoId });
  return {
    id: nuevoId(), folio: null, creadoTs: ahora,
    clienteId: cliente.id, clienteNombre: cliente.nombre,
    clienteDireccion: cliente.direccion || '', clienteTelefono: cliente.telefono || '', clienteEmail: cliente.email || '',
    // `joya`: copia de las características técnicas al momento de la venta (solo productos marcados como joya).
    // `costo` (unitario, Etapa 4): para que una devolución parcial reste exactamente la ganancia de esa pieza.
    items: carrito.map((it) => ({ productoId: it.productoId, nombre: it.nombre, precio: it.precioUnit, cantidad: it.cantidad, caracteristicas: it.caracteristicas || '', foto: it.foto || '', materiales: it.materiales || [], costo: num(it.costo), ...(it.joya ? { joya: it.joya } : {}), ...(it.lote ? { lote: it.lote } : {}) })),
    sumaItems: tot.suma, descuentoTipo: descuento.tipo, descuentoPct: tot.descuentoPct, descuentoMonto: tot.descuentoMonto,
    subtotal: tot.subtotal, impuesto: tot.impuesto, total: tot.total,
    costoTotal: costoCarrito(carrito), gananciaEstimada: gananciaVenta(carrito, tot),
    notas, fecha: hoy,
    metodoPago: medio, fiado: pg.fiado,
    abonos: pg.pagos,
  };
}

/** RV-09 · Unidades a descontar del inventario por una venta (productos + materiales). */
export function unidadesDeVenta(items) {
  return cantidadesNecesarias(items);
}

/** ¿La venta está anulada? (Etapa 3: la venta anulada se conserva con estadoRegistro 'anulado'.) */
export const esAnulada = (v) => !!v && v.estadoRegistro === 'anulado';

/**
 * Dinero que el cliente pagó por una venta, por medio: los abonos; una venta de contado antigua sin abonos se pagó
 * completa en efectivo (mismo criterio que la caja, RK-02).
 * @returns {{ efectivo: number, tarjeta: number, transferencia: number }}
 */
export function pagadoPorMedio(venta) {
  const abonos = venta.abonos || [];
  if (!abonos.length) { const r = porMedioVacio(); if (!venta.fiado) r.efectivo = num(venta.total); return r; }
  return sumarPorMedio(abonos);
}

/**
 * RA-01 … RA-03 · Anular una venta (anularVenta, L3649–3663): devuelve unidades y materiales al stock (solo productos
 * que existen y controlan stock) y registra movimientos "devolucion".
 * Etapa 3 (D-21, resuelve D4-08): la venta YA NO se borra. Queda con estadoRegistro 'anulado' y
 * anulacion { fecha (día de la anulación), por, motivo }; lo que el cliente pagó se le devuelve con gastos de tipo
 * 'devolucion' por medio, fechados hoy (como los pendientes cancelados). Así la caja de días pasados no cambia, y
 * los reportes restan la venta el día de la anulación (ventasContables). Lo que faltaba por pagar deja de deberse.
 * @returns {{ ok: true, venta, ventas, inventario, movimientos, devoluciones } | { ok: false, error: 'anulada'|'motivo' }}
 *   movimientos y devoluciones = solo los nuevos
 */
export function anularVenta(venta, { ventas, inventario }, { hoy, ahora, nuevoId }, { motivo = '', por = null } = {}) {
  if (esAnulada(venta)) return { ok: false, error: 'anulada' };
  // Con devoluciones, lo que queda se devuelve con otra devolución (Etapa 4): anular mezclaría las dos cuentas.
  if ((venta.devoluciones || []).length) return { ok: false, error: 'devoluciones' };
  const razon = String(motivo || '').trim();
  if (!razon) return { ok: false, error: 'motivo', campo: 'motivoAnulacion' };
  let inv = inventario;
  const nuevos = [];
  const motivoMov = `Venta anulada · ${venta.clienteNombre}`;
  (venta.items || []).forEach((it) => {
    const cant = num(it.cantidad);
    (it.materiales || []).forEach((m) => {
      const mp = inv.find((x) => x.id === m.productoId);
      if (!mp) return;
      const dev = num(m.cantidad) * cant;
      if (tieneControlStock(mp)) inv = inv.map((x) => (x.id === mp.id ? { ...x, stock: Number(x.stock) + dev } : x));
      nuevos.push({ id: nuevoId(), tipo: 'devolucion', ts: ahora, productoId: mp.id, productoNombre: mp.nombre, cantidad: dev, motivo: motivoMov, fecha: hoy });
    });
    const p = inv.find((x) => x.id === it.productoId);
    if (!p) return;
    if (tieneControlStock(p)) inv = inv.map((x) => (x.id === p.id ? { ...x, stock: Number(x.stock) + cant } : x));
    nuevos.push({ id: nuevoId(), tipo: 'devolucion', ts: ahora, productoId: p.id, productoNombre: p.nombre, cantidad: cant, motivo: motivoMov, fecha: hoy });
  });
  const anulada = { ...venta, estadoRegistro: 'anulado', anulacion: { fecha: hoy, por, motivo: razon } };
  const pagado = pagadoPorMedio(venta);
  const devoluciones = MEDIOS_DINERO.filter((m) => pagado[m] > 0).map((m) => ({
    id: nuevoId(), tipo: 'devolucion', metodo: m, descripcion: `Devolución por venta anulada${venta.folio ? ` (factura ${venta.folio})` : ''} · ${venta.clienteNombre}`,
    monto: pagado[m], fecha: hoy, categoria: 'Devolución', ventaId: venta.id,
  }));
  return { ok: true, venta: anulada, ventas: ventas.map((x) => (x.id === venta.id ? anulada : x)), inventario: inv, movimientos: nuevos, devoluciones };
}

/**
 * Ventas para los reportes de ganancia (Etapa 3): cada venta cuenta el día que se hizo y, si se anuló, se resta el
 * día de la anulación con un "reverso" (copia en negativo). Un periodo que incluye ambos días queda en cero; un mes
 * ya cerrado no cambia. Idempotente: si la lista ya trae reversos, se devuelve igual. La caja NO usa esto: ahí el
 * dinero devuelto ya es un gasto de tipo 'devolucion'.
 */
export function ventasContables(ventas) {
  if (ventas.some((v) => v.reverso)) return ventas;
  const r = [];
  for (const v of ventas) {
    r.push(v);
    // Etapa 4: cada devolución resta su valor, costo, impuesto y unidades el día en que se hizo.
    for (const d of v.devoluciones || []) {
      r.push({
        ...v, id: `${v.id}~devolucion~${d.id}`, reverso: true, devolucion: true, fecha: d.fecha, fiado: false, abonos: [], devoluciones: [],
        total: -num(d.valor), costoTotal: -num(d.costo), impuesto: -num(d.impuesto), gananciaEstimada: -(num(d.valor) - num(d.impuesto) - num(d.costo)),
        items: (d.lineas || []).map((l) => ({ ...(v.items[l.indice] || {}), cantidad: -num(l.cantidad) })),
      });
    }
    if (!esAnulada(v)) continue;
    r.push({
      ...v, id: `${v.id}~reverso`, reverso: true, fecha: (v.anulacion && v.anulacion.fecha) || v.fecha, fiado: false, abonos: [],
      total: -num(v.total), costoTotal: -num(v.costoTotal), impuesto: -num(v.impuesto), gananciaEstimada: -num(v.gananciaEstimada),
      items: (v.items || []).map((it) => ({ ...it, cantidad: -num(it.cantidad) })),
    });
  }
  return r;
}

/** Unidades de una venta (texto de confirmación de anulación, L3636). */
export function unidadesVendidas(venta) {
  return (venta.items || []).reduce((s, it) => s + num(it.cantidad), 0);
}

/** Lista de ventas para la pantalla: búsqueda por cliente o "f<folio>", más recientes primero (L1555–1557). */
export function filtrarVentas(ventas, termino) {
  const t = String(termino || '').trim().toLowerCase();
  return ventas.filter((v) => contiene(v.clienteNombre, t) || (v.folio && ('f' + v.folio).includes(t)))
    .sort((a, b) => compararTexto(b.fecha, a.fecha) || (b.creadoTs || 0) - (a.creadoTs || 0));
}

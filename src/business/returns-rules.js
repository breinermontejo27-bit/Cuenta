// Devoluciones de venta (Etapa 4, RF-N10, decisión del dueño dic-2026): total o parcial, con fecha propia.
// Una pieza pagada y entregada que se devuelve:
//   - vuelve al inventario (con sus materiales, si era una prenda a medida);
//   - si la venta era a crédito, primero baja lo que se debe;
//   - el resto del dinero se devuelve "de la misma manera que entró": en efectivo, tarjeta y transferencia (Etapa 6) en la misma proporción
//     en que se pagó la venta, con gastos de tipo 'devolucion' fechados el día de la devolución (no restan ganancia);
//   - las ventas y la ganancia se restan el día de la devolución (reverso en ventasContables), así que la caja y los
//     reportes de días y meses pasados no cambian.
// La venta guarda cada devolución en `devoluciones[]`: { id, fecha, lineas[], valor, costo, impuesto, aDeuda,
// reembolso { efectivo, tarjeta, transferencia? }, motivo, por }. `lineas`: { indice (posición del ítem), productoId, nombre, cantidad }.

import { num, redondearDinero } from './numbers.js';
import { tieneControlStock } from './inventory-rules.js';
import { esAnulada, pagadoPorMedio } from './sales-rules.js';
import { MEDIOS_DINERO, porMedioVacio, repartirPorMedio, sinCeros } from './medios.js';

/** Unidades ya devueltas de cada ítem de la venta (por posición). */
export function devueltasPorItem(venta) {
  const r = (venta.items || []).map(() => 0);
  for (const d of venta.devoluciones || []) for (const l of d.lineas || []) if (r[l.indice] !== undefined) r[l.indice] += num(l.cantidad);
  return r;
}

/** Unidades que todavía se pueden devolver de cada ítem. */
export function pendientesDeDevolver(venta) {
  const dev = devueltasPorItem(venta);
  return (venta.items || []).map((it, i) => Math.max(0, num(it.cantidad) - dev[i]));
}

/** ¿Se devolvió todo? */
export const totalmenteDevuelta = (venta) => (venta.devoluciones || []).length > 0 && pendientesDeDevolver(venta).every((n) => n === 0);

/** Suma de un campo en las devoluciones de la venta. */
export const sumaDevoluciones = (venta, campo) => (venta.devoluciones || []).reduce((s, d) => s + num(d[campo]), 0);

/** Lo que bajó la deuda por devoluciones (lo usa saldoVenta). */
export const deudaDevuelta = (venta) => sumaDevoluciones(venta, 'aDeuda');

/**
 * Devuelve unidades de una venta al inventario (productos que existen y controlan stock, y los materiales de las prendas
 * a medida) y arma los movimientos "devolucion". La usan la anulación y la devolución.
 * @param {Array<{ item, cantidad }>} lineas
 */
export function devolverUnidades(lineas, inventario, { hoy, ahora, nuevoId }, motivo) {
  let inv = inventario;
  const movimientos = [];
  for (const { item: it, cantidad: cant } of lineas) {
    (it.materiales || []).forEach((m) => {
      const mp = inv.find((x) => x.id === m.productoId);
      if (!mp) return;
      const dev = num(m.cantidad) * cant;
      if (tieneControlStock(mp)) inv = inv.map((x) => (x.id === mp.id ? { ...x, stock: Number(x.stock) + dev } : x));
      movimientos.push({ id: nuevoId(), tipo: 'devolucion', ts: ahora, productoId: mp.id, productoNombre: mp.nombre, cantidad: dev, motivo, fecha: hoy });
    });
    const p = inv.find((x) => x.id === it.productoId);
    if (!p) continue;
    if (tieneControlStock(p)) inv = inv.map((x) => (x.id === p.id ? { ...x, stock: Number(x.stock) + cant } : x));
    movimientos.push({ id: nuevoId(), tipo: 'devolucion', ts: ahora, productoId: p.id, productoNombre: p.nombre, cantidad: cant, motivo, fecha: hoy });
  }
  return { inventario: inv, movimientos };
}

/** Base para repartir el total: la suma de productos de la venta (o la de sus ítems, en ventas antiguas). */
const sumaBase = (venta) => {
  const s = num(venta.sumaItems !== undefined ? venta.sumaItems : venta.subtotal);
  return s > 0 ? s : (venta.items || []).reduce((t, it) => t + num(it.precio) * num(it.cantidad), 0);
};

/**
 * Valor, costo e impuesto de devolver estas unidades. El valor es lo que realmente se cobró por ellas: su parte del
 * total (con descuento e impuesto). El costo, el de la pieza guardado en la venta; en ventas anteriores a la Etapa 4
 * (sin costo por ítem), su parte del costo total según el precio.
 * @param {Array<{ indice, cantidad }>} lineas
 */
export function valorarDevolucion(venta, lineas) {
  const base = sumaBase(venta);
  let valor = 0, costo = 0, impuesto = 0;
  for (const { indice, cantidad } of lineas) {
    const it = venta.items[indice];
    const parte = base > 0 ? (num(it.precio) * cantidad) / base : 0;
    valor += num(venta.total) * parte;
    impuesto += num(venta.impuesto) * parte;
    costo += it.costo !== undefined ? num(it.costo) * cantidad : num(venta.costoTotal) * parte;
  }
  // La última devolución se lleva lo que queda: así la suma de todas es exactamente la venta (sin centavos sueltos).
  const queda = pendientesDeDevolver(venta).reduce((s, n, i) => s + n - num((lineas.find((l) => l.indice === i) || {}).cantidad), 0);
  if (queda === 0) {
    valor = num(venta.total) - sumaDevoluciones(venta, 'valor');
    costo = num(venta.costoTotal) - sumaDevoluciones(venta, 'costo');
    impuesto = num(venta.impuesto) - sumaDevoluciones(venta, 'impuesto');
  }
  return { valor: redondearDinero(valor), costo: redondearDinero(costo), impuesto: redondearDinero(impuesto) };
}

/**
 * Cómo se devuelve el valor: primero baja la deuda (ventas a crédito) y el resto se reembolsa en efectivo y tarjeta en
 * la misma proporción en que se pagó, sin pasar de lo que el cliente pagó y aún no se le devolvió.
 * @param {number} saldo  lo que se debe de la venta ahora
 */
export function repartirDevolucion(venta, valor, saldo) {
  const aDeuda = redondearDinero(Math.min(valor, Math.max(0, saldo)));
  const pagado = pagadoPorMedio(venta);
  const yaDevuelto = porMedioVacio();
  for (const d of venta.devoluciones || []) for (const m of MEDIOS_DINERO) yaDevuelto[m] += num((d.reembolso || {})[m]);
  const disponible = porMedioVacio();
  for (const m of MEDIOS_DINERO) disponible[m] = Math.max(0, pagado[m] - yaDevuelto[m]);
  const totalDisponible = MEDIOS_DINERO.reduce((s, m) => s + disponible[m], 0);
  const reembolsar = redondearDinero(Math.min(valor - aDeuda, totalDisponible));
  // Etapa 6: también por transferencia. El reembolso guardado lleva `transferencia` solo si hubo (forma de siempre).
  return { aDeuda, reembolso: sinCeros(repartirPorMedio(reembolsar, disponible)) };
}

/**
 * Devolución de una venta.
 * @param {{ lineas: Array<{ indice, cantidad }>, motivo: string }} datos
 * @param {number} saldo  saldo actual de la venta (saldoVenta), para bajar primero la deuda
 * @returns {{ ok: true, venta, inventario, movimientos, gastos, devolucion }
 *   | { ok: false, error: 'anulada'|'nada'|'cantidad'|'motivo', campo? }}
 */
export function devolverVenta(venta, { lineas = [], motivo = '' }, { inventario, saldo }, ctx, { por = null } = {}) {
  if (esAnulada(venta)) return { ok: false, error: 'anulada' };
  const pend = pendientesDeDevolver(venta);
  const limpias = lineas.map((l) => ({ indice: Number(l.indice), cantidad: num(l.cantidad) })).filter((l) => l.cantidad > 0);
  if (!limpias.length) return { ok: false, error: 'nada', campo: 'devolucionCantidad' };
  for (const l of limpias) {
    if (!venta.items[l.indice] || !Number.isInteger(l.cantidad) || l.cantidad > pend[l.indice]) return { ok: false, error: 'cantidad', campo: 'devolucionCantidad' };
  }
  const razon = String(motivo || '').trim();
  if (!razon) return { ok: false, error: 'motivo', campo: 'motivoDevolucion' };
  const { valor, costo, impuesto } = valorarDevolucion(venta, limpias);
  const { aDeuda, reembolso } = repartirDevolucion(venta, valor, saldo);
  const { hoy, nuevoId } = ctx;
  const id = nuevoId();
  const devolucion = {
    id, fecha: hoy,
    lineas: limpias.map((l) => ({ indice: l.indice, productoId: venta.items[l.indice].productoId, nombre: venta.items[l.indice].nombre, cantidad: l.cantidad })),
    valor, costo, impuesto, aDeuda, reembolso, motivo: razon, por: por || '',
  };
  const unidades = devolverUnidades(limpias.map((l) => ({ item: venta.items[l.indice], cantidad: l.cantidad })), inventario, ctx, `Devolución de venta · ${venta.clienteNombre}`);
  const gastos = MEDIOS_DINERO.filter((m) => reembolso[m] > 0).map((m) => ({
    id: nuevoId(), tipo: 'devolucion', metodo: m, monto: reembolso[m], fecha: hoy, categoria: 'Devolución',
    descripcion: `Devolución de venta${venta.folio ? ` (factura ${venta.folio})` : ''} · ${venta.clienteNombre}`, ventaId: venta.id, devolucionId: id,
  }));
  return { ok: true, venta: { ...venta, devoluciones: [...(venta.devoluciones || []), devolucion] }, inventario: unidades.inventario, movimientos: unidades.movimientos, gastos, devolucion };
}

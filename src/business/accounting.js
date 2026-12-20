// Caja, flujo de dinero y ganancia (Etapa 1, Documento 2 §10–12: RK-01 … RK-07, RL-01 … RL-03, RR-01 … RR-04).
// Criterio de caja: el dinero cuenta el día que se recibe (abonos), no el día de la venta.

import { num } from './numbers.js';
import { mesDe, mesAnterior } from './dates.js';
import { totalPorCobrar, porCobrarProveedores } from './payments.js';
import { abonosConAnticipo, totalPendiente } from './orders-rules.js';
import { esPocoStock, stockDe } from './inventory-rules.js';
import { ventasContables } from './sales-rules.js';
import { medioDeDinero, esPagoEnMetal } from './medios.js';

const cuentaEnCaja = (p) => p.estado === 'pendiente' || p.estado === 'cancelado';

/**
 * RK-01 … RK-06 · Resumen de caja para un rango de fechas (cajaResumen, L1608–1643).
 * @param {{ ventas, pedidos, gastos }} datos
 * @param {(fecha: string) => boolean} enRango
 */
export function resumenCaja({ ventas: lista, pedidos, gastos }, enRango, hoy) {
  // Etapa 3: el dinero de una venta anulada se queda en los días en que entró; lo devuelto es un gasto 'devolucion'.
  // "Ventas" del rango sí resta la venta anulada el día de la anulación (reverso), igual que los reportes.
  const contables = ventasContables(lista);
  const ventas = contables.filter((x) => !x.reverso);
  // Etapa 6 (D-61): la transferencia tiene su propia línea; solo el efectivo es dinero del cajón.
  const entra = { efectivo: 0, tarjeta: 0, transferencia: 0 };
  let abonosCred = 0;
  let metal = 0; // bloque 2b: valor de lo recibido en oro o plata; no es dinero y no entra a la caja
  ventas.forEach((x) => {
    (x.abonos || []).forEach((a) => {
      if (!enRango(a.fecha)) return;
      const monto = num(a.monto);
      if (esPagoEnMetal(a)) { metal += monto; return; }
      entra[medioDeDinero(a.metodo)] += monto;
      if (x.fiado) abonosCred += monto;
    });
    if (enRango(x.fecha) && !x.fiado && !(x.abonos && x.abonos.length)) entra.efectivo += num(x.total); // RK-02
  });
  pedidos.forEach((p) => {
    if (!cuentaEnCaja(p)) return;
    abonosConAnticipo(p, hoy).forEach((a) => {
      if (!enRango(a.fecha)) return;
      entra[medioDeDinero(a.metodo)] += num(a.monto);
    });
  });
  const ventasTot = contables.filter((x) => enRango(x.fecha)).reduce((s, x) => s + num(x.total), 0);
  const creditoNuevo = ventas.filter((x) => x.fiado && enRango(x.fecha)).reduce((s, x) => s + num(x.total), 0);
  const gs = gastos.filter((g) => enRango(g.fecha));
  const gastosTot = gs.reduce((s, g) => s + num(g.monto), 0);
  const gastosEf = gs.filter((g) => (g.metodo || 'efectivo') === 'efectivo').reduce((s, g) => s + num(g.monto), 0);
  const gastosTr = gs.filter((g) => g.metodo === 'transferencia').reduce((s, g) => s + num(g.monto), 0);
  // Como antes, todo gasto que no es en efectivo ni transferencia sale de la tarjeta.
  const gastosTj = gastosTot - gastosEf - gastosTr;
  const { efectivo, tarjeta, transferencia } = entra;
  const compras = gs.filter((g) => g.tipo === 'compra').reduce((s, g) => s + num(g.monto), 0);
  const devoluciones = gs.filter((g) => g.tipo === 'devolucion').reduce((s, g) => s + num(g.monto), 0);
  const ingresos = efectivo + tarjeta + transferencia;
  return {
    efectivo, tarjeta, transferencia, ingresos, abonosCred, ventasTot, creditoNuevo, metal,
    gastosTot, compras, devoluciones, otros: gastosTot - compras - devoluciones,
    neto: ingresos - gastosTot, efectivoCaja: efectivo - gastosEf, tarjetaCaja: tarjeta - gastosTj,
    transferenciaCaja: transferencia - gastosTr,
  };
}

/** Rango de un día (para resumenCaja). */
export const rangoDia = (dia) => (f) => f === dia;
/** Rango de un mes AAAA-MM (para resumenCaja). */
export const rangoMes = (mes) => (f) => mesDe(f) === mes;

/**
 * Movimientos de caja de un día, en el orden de la versión original (L1655–1671). Datos sin formato:
 * tipo 'venta' | 'abono-credito' | 'venta-anterior' | 'abono-pendiente' | 'gasto'. Un pago en oro o plata lleva enMetal.
 */
export function movimientosDelDia({ ventas: lista, pedidos, gastos }, dia, hoy) {
  const ventas = lista.filter((x) => !x.reverso);
  const movs = [];
  ventas.forEach((x) => {
    (x.abonos || []).forEach((a) => {
      if (a.fecha !== dia) return;
      const mov = { ingreso: true, tipo: x.fiado ? 'abono-credito' : 'venta', cliente: x.clienteNombre || '', folio: x.folio || null, metodo: a.metodo, monto: num(a.monto) };
      if (esPagoEnMetal(a)) mov.enMetal = true; // se muestra, pero no es dinero de la caja
      movs.push(mov);
    });
    if (x.fecha === dia && !x.fiado && !(x.abonos && x.abonos.length)) movs.push({ ingreso: true, tipo: 'venta-anterior', cliente: x.clienteNombre || '', folio: x.folio || null, metodo: 'efectivo', monto: num(x.total) });
  });
  pedidos.forEach((p) => {
    if (!cuentaEnCaja(p)) return;
    abonosConAnticipo(p, hoy).forEach((a) => {
      if (a.fecha !== dia) return;
      movs.push({ ingreso: true, tipo: 'abono-pendiente', tipoPendiente: p.tipo === 'apartado' ? 'apartado' : p.tipo === 'encargo' ? 'encargo' : 'pedido', cancelado: p.estado === 'cancelado', cliente: p.clienteNombre || '', metodo: a.metodo, monto: num(a.monto) });
    });
  });
  gastos.forEach((g) => { if (g.fecha === dia) movs.push({ ingreso: false, tipo: 'gasto', categoria: g.categoria || '', descripcion: g.descripcion || 'Gasto', metodo: g.metodo || 'efectivo', monto: num(g.monto) }); });
  return movs;
}

/** Días de un mes con ventas, abonos de ventas o gastos (cierre de cada día, L1683–1689). */
export function diasConMovimiento({ ventas, gastos }, mes) {
  const dias = new Set();
  ventas.forEach((x) => {
    if (mesDe(x.fecha) === mes) dias.add(x.fecha);
    (x.abonos || []).forEach((a) => { if (mesDe(a.fecha) === mes) dias.add(a.fecha); });
  });
  gastos.forEach((g) => { if (mesDe(g.fecha) === mes) dias.add(g.fecha); });
  return Array.from(dias).sort();
}

/**
 * RL-01 … RL-03 · Flujo: dinero disponible, por cobrar y acumulado por mes (renderFlujoHtml, L1742–1761).
 * Por cobrar de pendientes usa el total real (con descuento e impuesto; D4-02 resuelto en dic-2026).
 */
export function flujo(datos, hoy, impuestoPct = 0) {
  const { ventas, pedidos, gastos } = datos;
  const todo = resumenCaja(datos, () => true, hoy);
  const porCredito = totalPorCobrar(ventas);
  const porProveedores = porCobrarProveedores(ventas); // D-85: material vendido a proveedores que pagan después
  const porPedidos = pedidos.filter((p) => p.estado === 'pendiente').reduce((s, p) => {
    const total = totalPendiente(p, impuestoPct);
    const abonado = (p.abonos && p.abonos.length) ? p.abonos.reduce((a, x) => a + num(x.monto), 0) : num(p.anticipo);
    return s + Math.max(0, total - abonado);
  }, 0);
  const meses = new Set();
  ventas.forEach((v) => { if (v.fecha) meses.add(mesDe(v.fecha)); (v.abonos || []).forEach((a) => a.fecha && meses.add(mesDe(a.fecha))); });
  pedidos.forEach((p) => (p.abonos || []).forEach((a) => a.fecha && meses.add(mesDe(a.fecha))));
  gastos.forEach((g) => g.fecha && meses.add(mesDe(g.fecha)));
  let acum = 0;
  const filas = [...meses].sort().map((m) => {
    const C = resumenCaja(datos, rangoMes(m), hoy);
    acum += C.ingresos - C.gastosTot;
    return { mes: m, entradas: C.ingresos, salidas: C.gastosTot, acumulado: acum, efectivo: C.efectivoCaja, tarjeta: C.tarjetaCaja, transferencia: C.transferenciaCaja };
  });
  return { disponible: todo.efectivoCaja + todo.tarjetaCaja + todo.transferenciaCaja, efectivo: todo.efectivoCaja, tarjeta: todo.tarjetaCaja, transferencia: todo.transferenciaCaja, porCredito, porProveedores, porPedidos, porCobrar: porCredito + porProveedores + porPedidos, filas };
}

/**
 * RR-02 · Ganancia = ventas − costo de lo vendido − otros gastos (gananciaDe, L1804).
 * Conserva el comportamiento actual: "ventas" usa el total CON impuesto (D4-05, decisión 3 pendiente).
 * Ni las compras de inventario ni las devoluciones de anticipos de pedidos cancelados (dic-2026) son "otros gastos".
 */
export function gananciaDe(ventas, gastos) {
  const ventasTot = ventas.reduce((s, v) => s + num(v.total), 0);
  const costo = ventas.reduce((s, v) => s + num(v.costoTotal), 0);
  const gastosTot = gastos.reduce((s, g) => s + num(g.monto), 0);
  const compras = gastos.filter((g) => g.tipo === 'compra').reduce((s, g) => s + num(g.monto), 0);
  const devoluciones = gastos.filter((g) => g.tipo === 'devolucion').reduce((s, g) => s + num(g.monto), 0);
  const otros = gastosTot - compras - devoluciones;
  return { ventasTot, costo, gastosTot, compras, devoluciones, otros, ganancia: ventasTot - costo - otros };
}

/** RR-04 · Los 5 productos más vendidos por unidades, agrupados por nombre (L1840–1842). */
export function masVendidos(ventas, cantidad = 5) {
  const contador = {};
  ventasContables(ventas).forEach((v) => (v.items || []).forEach((it) => { contador[it.nombre] = (contador[it.nombre] || 0) + it.cantidad; }));
  // Una venta anulada en el mismo periodo deja su producto en cero: no aparece.
  return Object.entries(contador).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, cantidad);
}

/**
 * RR-01 … RR-04 · Resumen de Reportes (renderReportes, L1824–1853).
 * @param {'mes'|'anterior'|'todo'} periodo
 */
export function resumenReportes({ ventas: lista, gastos, inventario }, periodo, ajustes, hoy) {
  const ventas = ventasContables(lista); // Etapa 3: la venta anulada se resta el día de la anulación.
  const hoyKey = mesDe(hoy);
  const prevKey = mesAnterior(hoy);
  const clave = periodo === 'mes' ? hoyKey : prevKey;
  const ventasP = periodo === 'todo' ? ventas : ventas.filter((v) => mesDe(v.fecha) === clave);
  const gastosP = periodo === 'todo' ? gastos : gastos.filter((g) => mesDe(g.fecha) === clave);
  const P = gananciaDe(ventasP, gastosP);
  const prev = gananciaDe(ventas.filter((v) => mesDe(v.fecha) === prevKey), gastos.filter((g) => mesDe(g.fecha) === prevKey));
  let comparacion = null;
  if (periodo === 'mes') comparacion = (prev.ventasTot === 0 && prev.gastosTot === 0) ? { sinDatos: true } : { sinDatos: false, diferencia: P.ganancia - prev.ganancia };
  return {
    periodo: P, historico: gananciaDe(ventas, gastos), comparacion,
    porCobrar: totalPorCobrar(ventas) + porCobrarProveedores(ventas),
    valorInventario: inventario.reduce((s, p) => s + (stockDe(p) || 0) * num(p.costo), 0),
    pocoStock: inventario.filter((p) => esPocoStock(p, ajustes)).length,
    masVendidos: masVendidos(ventasP),
  };
}

/**
 * Estado de resultados de un mes (actualización contable, nov-2026), comparado con el mes anterior.
 * No hay fórmulas nuevas de ganancia: todo sale de resumenReportes() / gananciaDe(), las mismas cifras de
 * Reportes › Resumen para ese mes. La utilidad bruta es ventas − costo de lo vendido y la neta es la ganancia de
 * gananciaDe() (= bruta − gastos operativos). Las compras de inventario van aparte: no son gasto operativo.
 * @param {string} mes  AAAA-MM
 * @param {string} hoy  fecha de hoy (para la caja del mes)
 */
export function estadoDeResultados({ ventas, gastos, inventario, pedidos = [] }, mes, ajustes, hoy) {
  const mesAnt = mesAnterior(`${mes}-15`);
  const delMes = (m) => resumenReportes({ ventas, gastos, inventario }, 'mes', ajustes, `${m}-15`);
  const r = delMes(mes);
  const P = r.periodo, Q = delMes(mesAnt).periodo;
  const lineas = (x) => ({
    ventas: x.ventasTot, costo: x.costo, utilidadBruta: x.ventasTot - x.costo,
    gastosOperativos: x.otros, utilidadNeta: x.ganancia, compras: x.compras,
  });
  const actual = lineas(P), anterior = lineas(Q);
  // Mismo criterio que la comparación de Reportes: sin ventas ni gastos en el mes anterior, no hay con qué comparar.
  const sinDatosAnterior = Q.ventasTot === 0 && Q.gastosTot === 0;
  const comparacion = {};
  for (const k of Object.keys(actual)) {
    const base = anterior[k];
    comparacion[k] = {
      actual: actual[k], anterior: base, diferencia: actual[k] - base,
      // Solo con una base distinta de cero; si no, un porcentaje sería engañoso.
      porcentaje: sinDatosAnterior || base === 0 ? null : (actual[k] - base) / Math.abs(base) * 100,
    };
  }
  // Etapa 3: neto de anulaciones (una venta anulada en el mes resta una venta y su impuesto ese mes).
  const ventasDelMes = ventasContables(ventas).filter((v) => mesDe(v.fecha) === mes);
  const caja = resumenCaja({ ventas, pedidos, gastos }, rangoMes(mes), hoy);
  return {
    mes, mesAnterior: mesAnt, actual, anterior, sinDatosAnterior, comparacion,
    margenBruto: actual.ventas > 0 ? actual.utilidadBruta / actual.ventas * 100 : null,
    margenNeto: actual.ventas > 0 ? actual.utilidadNeta / actual.ventas * 100 : null,
    numeroVentas: ventasDelMes.reduce((n, v) => n + (v.devolucion ? 0 : v.reverso ? -1 : 1), 0),
    impuestoIncluido: ventasDelMes.reduce((s, v) => s + num(v.impuesto), 0),
    masVendidos: r.masVendidos,
    caja: { efectivo: caja.efectivo, tarjeta: caja.tarjeta, transferencia: caja.transferencia, ingresos: caja.ingresos, abonosCred: caja.abonosCred, gastosTot: caja.gastosTot, neto: caja.neto },
  };
}

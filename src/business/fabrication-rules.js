// Transformaciones de metal, órdenes de trabajo e inventario valorizado (Etapa 6, bloque 4; docs/10 RF-N43, RF-N44,
// RF-N50, RF-N60). Funciones puras: reciben los datos y devuelven registros nuevos; no guardan nada.
//
// Decisiones del dueño:
// - D-63: la merma de una transformación no es un gasto aparte: su costo pasa al metal que queda, repartido entre los
//   lotes resultantes por su fino.
// - D-68 (bloque 4): en una orden de trabajo el material sale del lote al entregarlo al taller (movimiento 'consumo');
//   si sobra o la orden se cancela, vuelve al lote (ajuste con motivo). La mano de obra suma al costo de la pieza y,
//   si se le pagó a un tercero, sale de la caja como compra de inventario (gasto 'compra' con ordenId: no baja la
//   ganancia dos veces). Al terminar, la pieza entra al inventario (producto existente o nuevo) con ese costo.

import { num, redondearDinero } from './numbers.js';
import { costoPromedio, tieneControlStock, stockDe } from './inventory-rules.js';
import {
  redondearPeso, finoDe, leyDe, leyDeQuilates, disponibleDe, estadoLote, codigoLote, costoDisponible, precioVigente,
} from './materials-rules.js';

const esNumero = (x) => x !== '' && x !== null && x !== undefined && String(x).trim() !== '' && Number.isFinite(Number(x));

/** Costo de `peso` gramos sacados de un lote: su costo repartido por gramo neto. */
export function costoDePeso(lote, peso) {
  const neto = num(lote.pesoNeto);
  return neto > 0 ? redondearDinero((num(lote.costo) * num(peso)) / neto) : 0;
}

/** Número siguiente (1, 2, 3…) de una lista con `numero`. */
const siguiente = (lista) => lista.reduce((m, x) => Math.max(m, num(x.numero)), 0) + 1;

/**
 * Reparte `total` entre partes con pesos `pesos` (por su proporción); la última se lleva el resto para que la suma
 * sea exacta al centavo. Si todos los pesos son 0, en partes iguales.
 */
export function repartirCosto(total, pesos) {
  const suma = pesos.reduce((s, p) => s + num(p), 0);
  const n = pesos.length;
  const partes = [];
  let resto = redondearDinero(total);
  for (let i = 0; i < n; i++) {
    if (i === n - 1) { partes.push(resto); break; }
    const p = redondearDinero(suma > 0 ? (total * num(pesos[i])) / suma : total / n);
    partes.push(p);
    resto = redondearDinero(resto - p);
  }
  return partes;
}

/** Sale `peso` de cada lote sin dejarlo en negativo (también si el mismo lote aparece dos veces). */
function revisarSalidas(salidas, lotes, movimientos, prefijo) {
  const usado = new Map();
  for (let i = 0; i < salidas.length; i++) {
    const s = salidas[i];
    const lote = lotes.find((l) => l.id === s.loteId);
    if (!lote) return { ok: false, campo: `${prefijo}${i}_lote`, mensaje: 'loteOrigen' };
    const peso = redondearPeso(s.peso);
    if (!(peso > 0)) return { ok: false, campo: `${prefijo}${i}_peso`, mensaje: 'pesoMovimiento' };
    const total = redondearPeso((usado.get(lote.id) || 0) + peso);
    if (total > disponibleDe(lote.id, movimientos) + 1e-9) return { ok: false, campo: `${prefijo}${i}_peso`, mensaje: 'pesoDisponible' };
    usado.set(lote.id, total);
  }
  return { ok: true };
}

// ---------------- Transformaciones (fundición o aleación) ----------------

/**
 * Transformación: lotes de origen (con el peso que se usa de cada uno) → lotes resultantes (material, peso, ley).
 * Merma = peso que entra − peso que sale (no puede salir más de lo que entra). El costo del metal que entra pasa
 * completo a los lotes resultantes, repartido por su fino (D-63).
 * Campos con error: "to<i>_lote|peso" (origen) y "tr<i>_material|pesoNeto|ley" (resultado).
 * @param {{ fecha?, tipo?, notas?, origen: Array<{ loteId, peso }>, resultado: Array<{ materialId, pesoNeto, leyDeclarada?, quilates?, descripcion? }> }} f
 * @returns {{ ok: false, campo, mensaje? } | { ok: true, transformacion, lotesNuevos, lotes, movimientos }}
 */
export function transformar(f, { hoy, ahora, nuevoId }, { lotes, movimientos, materiales, transformaciones }) {
  const origen = f.origen || [], resultado = f.resultado || [];
  if (!origen.length) return { ok: false, campo: 'origenTransformacion' };
  const rev = revisarSalidas(origen, lotes, movimientos, 'to');
  if (!rev.ok) return rev;
  if (!resultado.length) return { ok: false, campo: 'resultadoTransformacion' };
  const salidas = [];
  for (let i = 0; i < resultado.length; i++) {
    const r = resultado[i];
    const material = materiales.find((m) => m.id === r.materialId);
    if (!material) return { ok: false, campo: `tr${i}_material`, mensaje: 'material' };
    const pesoNeto = redondearPeso(r.pesoNeto);
    if (!(pesoNeto > 0)) return { ok: false, campo: `tr${i}_pesoNeto`, mensaje: 'pesoNeto' };
    const ley = esNumero(r.leyDeclarada) ? Number(r.leyDeclarada) : leyDeQuilates(r.quilates);
    if (!(ley > 0 && ley <= 1000)) return { ok: false, campo: `tr${i}_ley`, mensaje: 'ley' };
    salidas.push({ material, pesoNeto, ley, descripcion: String(r.descripcion || '').trim() });
  }
  const entra = redondearPeso(origen.reduce((s, o) => s + redondearPeso(o.peso), 0));
  const sale = redondearPeso(salidas.reduce((s, r) => s + r.pesoNeto, 0));
  if (sale > entra + 1e-9) return { ok: false, campo: 'tr0_pesoNeto', mensaje: 'pesoResultado' };
  const fecha = f.fecha || hoy;
  const id = nuevoId();
  const numero = siguiente(transformaciones);
  const usados = origen.map((o) => { const lote = lotes.find((l) => l.id === o.loteId); const peso = redondearPeso(o.peso); return { lote, peso, costo: costoDePeso(lote, peso) }; });
  const costoTotal = redondearDinero(usados.reduce((s, u) => s + u.costo, 0));
  const costos = repartirCosto(costoTotal, salidas.map((r) => finoDe(r.pesoNeto, r.ley)));
  const movs = usados.map((u) => ({
    id: nuevoId(), loteId: u.lote.id, materialId: u.lote.materialId, fecha, ts: ahora, tipo: 'consumo', peso: u.peso,
    motivo: `Transformación Nº ${numero}`, destino: { tipo: 'transformacion', id },
  }));
  const lotesNuevos = [];
  salidas.forEach((r, i) => {
    const lote = {
      id: nuevoId(), materialId: r.material.id, codigo: codigoLote(r.material, [...lotes, ...lotesNuevos]), fecha,
      origen: { tipo: 'transformacion', id }, descripcion: r.descripcion || `Resultado de la transformación Nº ${numero}`, vendedor: '',
      pesoBruto: r.pesoNeto, pesoNeto: r.pesoNeto, leyDeclarada: r.ley, leyVerificada: '', costo: costos[i], estado: 'disponible', notas: '',
    };
    lotesNuevos.push(lote);
    movs.push({ id: nuevoId(), loteId: lote.id, materialId: lote.materialId, fecha, ts: ahora, tipo: 'entrada', peso: r.pesoNeto, motivo: `Transformación Nº ${numero}`, destino: { tipo: '', id: null } });
  });
  const todos = [...movimientos, ...movs];
  const lotesAlDia = lotes.map((l) => (usados.some((u) => u.lote.id === l.id) ? { ...l, estado: estadoLote(disponibleDe(l.id, todos)) } : l));
  const transformacion = {
    id, numero, fecha, tipo: f.tipo === 'aleacion' ? 'aleacion' : 'fundicion', notas: String(f.notas || '').trim(),
    origen: usados.map((u) => ({ loteId: u.lote.id, peso: u.peso, costo: u.costo })),
    resultado: lotesNuevos.map((l) => ({ loteId: l.id, materialId: l.materialId, pesoNeto: l.pesoNeto, ley: l.leyDeclarada, costo: l.costo })),
    merma: redondearPeso(entra - sale), costoTotal,
  };
  return { ok: true, transformacion, lotesNuevos, lotes: [...lotesAlDia, ...lotesNuevos], movimientos: movs };
}

// ---------------- Órdenes de trabajo ----------------

/** Costo de una orden: material entregado (lo que no se devolvió) + mano de obra. */
export function costoOrden(orden) {
  return redondearDinero((orden.consumos || []).reduce((s, c) => s + num(c.costo), 0) + num(orden.manoObra));
}

/** Gramos entregados al taller que siguen en la orden. */
export function pesoEnOrden(orden) {
  return redondearPeso((orden.consumos || []).reduce((s, c) => s + num(c.peso), 0));
}

/** Orden nueva (abierta). La descripción es obligatoria. */
export function crearOrden(f, { hoy, ahora, nuevoId }, ordenes) {
  const descripcion = String(f.descripcion || '').trim();
  if (!descripcion) return { ok: false, campo: 'descripcionOrden' };
  return {
    ok: true,
    orden: {
      id: nuevoId(), numero: siguiente(ordenes), fecha: f.fecha || hoy, creadoTs: ahora, descripcion, estado: 'abierta',
      consumos: [], manoObra: 0, costo: 0, productoId: null, pedidoId: null, notas: String(f.notas || '').trim(),
    },
  };
}

const abierta = (o) => o && o.estado === 'abierta';

/**
 * Entrega de material al taller: sale del lote (movimiento 'consumo' con destino la orden) y queda en la orden con su
 * costo. Solo en órdenes abiertas; no puede sacar más de lo que hay.
 */
export function entregarMaterial(orden, lote, { peso, fecha }, movimientos, { hoy, ahora, nuevoId }) {
  if (!abierta(orden)) return { ok: false, campo: 'ordenCerrada' };
  if (!lote) return { ok: false, campo: 'lote', mensaje: 'loteOrigen' };
  const rev = revisarSalidas([{ loteId: lote.id, peso }], [lote], movimientos, 'oe');
  if (!rev.ok) return { ok: false, campo: rev.campo.replace('oe0_', ''), mensaje: rev.mensaje };
  const p = redondearPeso(peso);
  const dia = fecha || hoy;
  const movimiento = { id: nuevoId(), loteId: lote.id, materialId: lote.materialId, fecha: dia, ts: ahora, tipo: 'consumo', peso: p, motivo: `Orden de trabajo Nº ${orden.numero}`, destino: { tipo: 'ordenTrabajo', id: orden.id } };
  const consumo = { id: nuevoId(), loteId: lote.id, peso: p, costo: costoDePeso(lote, p), fecha: dia };
  const nueva = { ...orden, consumos: [...(orden.consumos || []), consumo] };
  const disp = disponibleDe(lote.id, [...movimientos, movimiento]);
  return { ok: true, orden: { ...nueva, costo: costoOrden(nueva) }, movimiento, lote: { ...lote, estado: estadoLote(disp) } };
}

/**
 * Devuelve al lote material que sobró de una entrega (o todo, al cancelar): ajuste positivo con motivo; la entrega
 * baja en peso y en costo en la misma proporción.
 */
export function devolverMaterial(orden, consumoId, { peso, fecha }, lote, movimientos, { hoy, ahora, nuevoId }) {
  if (!abierta(orden)) return { ok: false, campo: 'ordenCerrada' };
  const c = (orden.consumos || []).find((x) => x.id === consumoId);
  if (!c || !lote) return { ok: false, campo: 'lote', mensaje: 'loteOrigen' };
  const p = redondearPeso(peso);
  if (!(p > 0)) return { ok: false, campo: 'pesoDevuelto', mensaje: 'pesoMovimiento' };
  if (p > num(c.peso) + 1e-9) return { ok: false, campo: 'pesoDevuelto', mensaje: 'devueltoMayor' };
  const movimiento = { id: nuevoId(), loteId: lote.id, materialId: lote.materialId, fecha: fecha || hoy, ts: ahora, tipo: 'ajuste', peso: p, motivo: `Devuelto de la orden de trabajo Nº ${orden.numero}`, destino: { tipo: 'ordenTrabajo', id: orden.id } };
  const queda = redondearPeso(num(c.peso) - p);
  const costo = queda > 0 ? redondearDinero(num(c.costo) - costoDePeso(lote, p)) : 0;
  const consumos = orden.consumos.map((x) => (x.id === consumoId ? { ...x, peso: queda, costo: Math.max(0, costo) } : x)).filter((x) => x.peso > 0);
  const nueva = { ...orden, consumos };
  const disp = disponibleDe(lote.id, [...movimientos, movimiento]);
  return { ok: true, orden: { ...nueva, costo: costoOrden(nueva) }, movimiento, lote: { ...lote, estado: estadoLote(disp) } };
}

/** Cancela una orden abierta: todo el material entregado vuelve a sus lotes. */
export function cancelarOrden(orden, motivo, lotes, movimientos, ctx) {
  if (!abierta(orden)) return { ok: false, campo: 'ordenCerrada' };
  const razon = String(motivo || '').trim();
  if (!razon) return { ok: false, campo: 'motivoCancelacion' };
  let o = orden, movs = movimientos, lts = lotes;
  const nuevos = [];
  for (const c of [...(orden.consumos || [])]) {
    const lote = lts.find((l) => l.id === c.loteId);
    const r = devolverMaterial(o, c.id, { peso: c.peso }, lote, movs, ctx);
    if (!r.ok) return r;
    o = r.orden; movs = [...movs, r.movimiento]; nuevos.push(r.movimiento);
    lts = lts.map((l) => (l.id === r.lote.id ? r.lote : l));
  }
  return { ok: true, orden: { ...o, estado: 'cancelada', cancelacion: { fecha: ctx.hoy, motivo: razon }, costo: 0, manoObra: 0 }, movimientos: nuevos, lotes: lts };
}

/**
 * Termina una orden: la mano de obra suma al costo; la pieza entra al inventario (producto existente: sube el stock
 * con costo promedio; nuevo: se crea con ese costo) y, si la mano de obra se le pagó a un tercero, sale de la caja
 * como compra de inventario (gasto 'compra' con ordenId).
 * @param {{ manoObra, pagada, metodo, productoId?, nombreNuevo?, precio?, cantidad?, pesoFinal?, fecha? }} f
 * @returns {{ ok: false, campo, mensaje? } | { ok: true, orden, producto, esNuevo, movimiento, gasto: Object|null }}
 */
export function terminarOrden(orden, f, { hoy, ahora, nuevoId }, inventario) {
  if (!abierta(orden)) return { ok: false, campo: 'ordenCerrada' };
  const manoObra = esNumero(f.manoObra) ? redondearDinero(f.manoObra) : 0;
  if (manoObra < 0) return { ok: false, campo: 'manoObra' };
  const cantidad = esNumero(f.cantidad) ? num(f.cantidad) : 1;
  if (!(cantidad > 0) || !Number.isInteger(cantidad)) return { ok: false, campo: 'cantidadPiezas', mensaje: 'cantidad' };
  const costo = redondearDinero((orden.consumos || []).reduce((s, c) => s + num(c.costo), 0) + manoObra);
  if (!(costo > 0)) return { ok: false, campo: 'manoObra', mensaje: 'ordenSinCosto' };
  const unitario = costo / cantidad;
  const dia = f.fecha || hoy;
  const existente = f.productoId ? inventario.find((p) => p.id === f.productoId) : null;
  if (f.productoId && !existente) return { ok: false, campo: 'productoOrden', mensaje: 'productoCompra' };
  let producto, movimiento;
  if (existente) {
    const antes = tieneControlStock(existente) ? Number(existente.stock) : 0;
    producto = { ...existente, stock: antes + cantidad, costo: costoPromedio(antes, num(existente.costo), cantidad, unitario) };
    movimiento = { id: nuevoId(), tipo: 'fabricacion', ts: ahora, productoId: producto.id, productoNombre: producto.nombre, cantidad, stockAnterior: antes, stockNuevo: antes + cantidad, costoUnitario: unitario, ordenId: orden.id, motivo: `Orden de trabajo Nº ${orden.numero}`, fecha: dia };
  } else {
    const nombre = String(f.nombreNuevo || '').trim();
    if (!nombre) return { ok: false, campo: 'nombreNuevo' };
    const precio = num(f.precio);
    producto = { id: nuevoId(), nombre, categoria: '', costo: unitario, margen: unitario > 0 && precio > 0 ? Math.round(((precio - unitario) / unitario) * 100) : 0, precio, stock: cantidad };
    movimiento = { id: nuevoId(), tipo: 'alta', ts: ahora, productoId: producto.id, productoNombre: nombre, stockNuevo: cantidad, motivo: `Fabricado en la orden de trabajo Nº ${orden.numero}`, fecha: dia, ordenId: orden.id };
  }
  let gasto = null;
  if (f.pagada && manoObra > 0) {
    gasto = { id: nuevoId(), tipo: 'compra', metodo: f.metodo || 'efectivo', categoria: 'Mano de obra', ordenId: orden.id, descripcion: `Mano de obra · orden de trabajo Nº ${orden.numero}`, monto: manoObra, fecha: dia };
  }
  const pesoFinal = esNumero(f.pesoFinal) ? redondearPeso(f.pesoFinal) : null;
  const entregado = pesoEnOrden(orden);
  return {
    ok: true, esNuevo: !existente, producto, movimiento, gasto,
    orden: {
      ...orden, estado: 'terminada', manoObra, manoObraPagada: !!gasto, costo, productoId: producto.id, cantidad, terminadaFecha: dia,
      pesoFinal, merma: pesoFinal !== null ? redondearPeso(Math.max(0, entregado - pesoFinal)) : null,
    },
  };
}

// ---------------- Inventario valorizado (RF-N60) ----------------

/**
 * Valor del inventario: productos a costo (stock × costo), metales a costo y a precio de referencia, y el material
 * que está en órdenes de trabajo abiertas (a su costo).
 */
export function inventarioValorizado({ inventario, materiales, lotes, movimientos, ordenes }, fecha) {
  const productos = redondearDinero(inventario.reduce((s, p) => s + (stockDe(p) || 0) * num(p.costo), 0));
  let metalesCosto = 0, metalesReferencia = 0, sinPrecio = 0;
  const porId = new Map(materiales.map((m) => [m.id, m]));
  for (const l of lotes) {
    const disp = disponibleDe(l.id, movimientos);
    if (disp <= 0) continue;
    metalesCosto += costoDisponible(l, disp);
    const precio = porId.get(l.materialId) ? precioVigente(porId.get(l.materialId), fecha) : null;
    if (precio) metalesReferencia += finoDe(disp, leyDe(l)) * precio.precio; else sinPrecio += 1;
  }
  const abiertas = ordenes.filter((o) => o.estado === 'abierta');
  const enProceso = redondearDinero(abiertas.reduce((s, o) => s + (o.consumos || []).reduce((a, c) => a + num(c.costo), 0), 0));
  metalesCosto = redondearDinero(metalesCosto);
  return {
    productos, metalesCosto, metalesReferencia: redondearDinero(metalesReferencia), lotesSinPrecio: sinPrecio,
    enProceso, ordenesAbiertas: abiertas.length, total: redondearDinero(productos + metalesCosto + enProceso),
  };
}

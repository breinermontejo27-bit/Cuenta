// Materiales y lotes (Etapa 6, bloque 1; docs/04 §3 y docs/10). Funciones puras: reciben los datos y devuelven
// registros nuevos; no guardan nada.
//
// Unidades: pesos en gramos (3 decimales), ley en milésimas (0–1000), dinero redondeado a centavos.
// Fórmulas (docs/10):  ley = quilates / 24 × 1000   ·   fino = peso × ley / 1000   ·   valor = fino × precio por gramo fino.

import { num, redondearDinero, redondearPeso } from './numbers.js';
import { medicionDelPeso } from './medicion-rules.js';
import { compararTexto } from './text.js';

// Etapa 7: redondearPeso vive en numbers.js (lo usan también las reglas de medición); se reexporta aquí.
export { redondearPeso } from './numbers.js';

/** Ley en milésimas a partir de los quilates (18 k → 750; 14 k → 583,3). Un decimal. */
export function leyDeQuilates(quilates) {
  const k = num(quilates);
  if (k <= 0 || k > 24) return 0;
  return Math.round((k / 24) * 1000 * 10) / 10;
}

const esNumero = (x) => x !== '' && x !== null && x !== undefined && Number.isFinite(Number(x));

/** Ley que vale para el lote: la verificada si se midió; si no, la declarada; si ninguna, 0. */
export function leyDe(lote) {
  if (esNumero(lote.leyVerificada)) return Number(lote.leyVerificada);
  if (esNumero(lote.leyDeclarada)) return Number(lote.leyDeclarada);
  return 0;
}

/** Gramos de metal fino en un peso con una ley. */
export function finoDe(peso, ley) {
  return redondearPeso((num(peso) * num(ley)) / 1000);
}

// ---------------- Materiales y precio de referencia ----------------

/**
 * Alta o edición de un material (oro 18 k, plata 925…). El nombre es obligatorio y no se repite.
 * @returns {{ ok: false, campo: string } | { ok: true, material: Object }}
 */
export function guardarMaterial(anterior, f, { nuevoId }, materiales = []) {
  const nombre = String(f.nombre || '').trim();
  if (!nombre) return { ok: false, campo: 'nombre' };
  const clave = nombre.toLowerCase();
  const repetido = materiales.some((m) => m.id !== (anterior && anterior.id) && String(m.nombre || '').trim().toLowerCase() === clave);
  if (repetido) return { ok: false, campo: 'materialRepetido' };
  const base = anterior || { id: nuevoId(), precios: [], activo: true };
  return { ok: true, material: { ...base, nombre, unidad: 'g', notas: String(f.notas || '').trim(), activo: f.activo === undefined ? base.activo !== false : !!f.activo } };
}

/**
 * El dueño escribe el precio de referencia por gramo fino con su fecha (decisión de la Etapa 6). Se conserva el
 * historial; si ya había un precio ese mismo día, se reemplaza.
 */
export function registrarPrecio(material, { fecha, precio }, { hoy }) {
  const p = num(precio);
  if (p <= 0) return { ok: false, campo: 'precioReferencia' };
  const dia = fecha || hoy;
  const precios = (material.precios || []).filter((x) => x.fecha !== dia).concat([{ fecha: dia, precio: redondearDinero(p) }])
    .sort((a, b) => compararTexto(a.fecha, b.fecha));
  return { ok: true, material: { ...material, precios } };
}

/** Precio de referencia vigente en una fecha (el más reciente que no sea posterior), o null si no hay. */
export function precioVigente(material, fecha) {
  let vigente = null;
  for (const x of material.precios || []) {
    if (fecha && x.fecha > fecha) continue;
    if (!vigente || x.fecha >= vigente.fecha) vigente = x;
  }
  return vigente;
}

// ---------------- Lotes y movimientos ----------------

/** Signo de cada tipo de movimiento: entra (+) o sale (−). El ajuste lleva su propio signo en el peso. */
export const TIPOS_MOVIMIENTO = Object.freeze({ entrada: 1, salida: -1, consumo: -1, merma: -1, ajuste: 1 });

/** Movimientos de un lote, del más antiguo al más reciente. */
export function movimientosDeLote(loteId, movimientos) {
  return movimientos.filter((m) => m.loteId === loteId).sort((a, b) => compararTexto(a.fecha, b.fecha) || num(a.ts) - num(b.ts));
}

/** Peso que queda en el lote: suma de sus movimientos (la entrada inicial incluida). */
export function disponibleDe(loteId, movimientos) {
  return redondearPeso(movimientos.reduce((s, m) => (m.loteId === loteId ? s + (TIPOS_MOVIMIENTO[m.tipo] || 0) * num(m.peso) : s), 0));
}

/** Costo de lo que queda: el costo del lote repartido por gramo neto. */
export function costoDisponible(lote, disponible) {
  const neto = num(lote.pesoNeto);
  if (neto <= 0) return 0;
  return redondearDinero((num(lote.costo) * Math.max(0, disponible)) / neto);
}

/** Estado del lote según lo que queda. */
export function estadoLote(disponible) {
  return disponible > 0 ? 'disponible' : 'agotado';
}

/** Prefijo del código de lote: las primeras letras del material (ORO, PLA…). */
function prefijo(material) {
  const letras = String(material.nombre || '').normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
  return (letras.slice(0, 3) || 'LOT');
}

/** Código siguiente para un lote del material: PREFIJO-0001, PREFIJO-0002… (sin repetir los que existen). */
export function codigoLote(material, lotes) {
  const pre = prefijo(material) + '-';
  let max = 0;
  for (const l of lotes) {
    const c = String(l.codigo || '');
    if (c.startsWith(pre)) max = Math.max(max, parseInt(c.slice(pre.length), 10) || 0);
  }
  return pre + String(max + 1).padStart(4, '0');
}

/**
 * Compra de material: crea el lote, su movimiento de entrada y el gasto de compra.
 * El gasto se guarda como compra de inventario (tipo 'compra', categoría 'Material'), no como gasto operativo:
 * sale de la caja por el medio elegido pero no baja la ganancia. Sin costo (p. ej. material recibido) no hay gasto.
 * @returns {{ ok: false, campo: string } | { ok: true, lote: Object, movimiento: Object, gasto: Object|null }}
 */
export function compraDeMaterial(material, f, { hoy, ahora, nuevoId }, lotes = []) {
  if (!material) return { ok: false, campo: 'material' };
  const pesoNeto = redondearPeso(f.pesoNeto);
  if (pesoNeto <= 0) return { ok: false, campo: 'pesoNeto' };
  const pesoBruto = esNumero(f.pesoBruto) && num(f.pesoBruto) > 0 ? redondearPeso(f.pesoBruto) : pesoNeto;
  if (pesoBruto < pesoNeto) return { ok: false, campo: 'pesoBruto' };
  const leyDeclarada = esNumero(f.leyDeclarada) ? Number(f.leyDeclarada) : (esNumero(f.quilates) ? leyDeQuilates(f.quilates) : '');
  const leyVerificada = esNumero(f.leyVerificada) ? Number(f.leyVerificada) : '';
  for (const ley of [leyDeclarada, leyVerificada]) if (ley !== '' && (ley <= 0 || ley > 1000)) return { ok: false, campo: 'ley' };
  if (leyDeclarada === '' && leyVerificada === '') return { ok: false, campo: 'ley' };
  const costo = redondearDinero(f.costo);
  if (costo < 0) return { ok: false, campo: 'costo' };
  const fecha = f.fecha || hoy;
  const lote = {
    id: nuevoId(), materialId: material.id, codigo: codigoLote(material, lotes), fecha,
    origen: { tipo: 'compra', id: null }, descripcion: String(f.descripcion || '').trim(), vendedor: String(f.vendedor || '').trim(),
    pesoBruto, pesoNeto, leyDeclarada, leyVerificada, costo, estado: 'disponible', notas: String(f.notas || '').trim(),
  };
  // Etapa 7 (D-70): si el peso neto salió de la gramera (y no se cambió a mano), el lote guarda cómo se midió.
  const medicion = medicionDelPeso(f.medicion, pesoNeto);
  if (medicion) lote.medicion = medicion;
  const movimiento = {
    id: nuevoId(), loteId: lote.id, materialId: material.id, fecha, ts: ahora, tipo: 'entrada', peso: pesoNeto,
    motivo: 'Compra de material', destino: { tipo: '', id: null },
  };
  let gasto = null;
  if (costo > 0) {
    gasto = {
      id: nuevoId(), tipo: 'compra', metodo: f.metodo || 'efectivo', categoria: 'Material', loteId: lote.id,
      descripcion: `Compra de material: ${material.nombre} ${pesoNeto} g (${lote.codigo})`, monto: costo, fecha,
    };
    lote.origen = { tipo: 'compra', id: gasto.id };
  }
  return { ok: true, lote, movimiento, gasto };
}

// ---------------- Pago con oro o plata (bloque 2b) ----------------

/**
 * Valor de referencia de un metal que entrega el cliente: fino × precio por gramo fino vigente en la fecha.
 * Sin precio de referencia el valor calculado es 0 (el dueño escribe el valor acordado).
 */
export function valorDeMetal(material, { peso, ley }, fecha) {
  const fino = finoDe(peso, ley);
  const precio = material ? precioVigente(material, fecha) : null;
  const precioPorGramoFino = precio ? num(precio.precio) : 0;
  return { fino, precioPorGramoFino, valorCalculado: redondearDinero(fino * precioPorGramoFino) };
}

/**
 * Pago con oro o plata (decisión del dueño: solo en ventas, dentro del pago mixto, y en abonos a créditos).
 * El metal recibido entra como un lote nuevo con origen «pago de cliente», cuyo costo es el valor acordado, y el pago
 * es un abono con medio 'metal' por ese valor. No es dinero: la caja no lo suma (ver accounting.js).
 * @param {Object} f  { pesoNeto, pesoBruto?, quilates?, leyDeclarada?, valor (acordado; vacío = el calculado), descripcion?, fecha? }
 * @param {{ maximo: number, origenId: string|null, cliente?: string, nota?: string }} pago
 *   maximo: lo que falta por pagar (el metal no puede pasar de ahí)
 * @returns {{ ok: false, campo: string } | { ok: true, lote, movimiento, abono }}
 */
export function pagoConMetal(material, f, { hoy, ahora, nuevoId }, lotes, { maximo, origenId = null, cliente = '', nota = '' }) {
  if (!material) return { ok: false, campo: 'material' };
  const pesoNeto = redondearPeso(f.pesoNeto);
  if (pesoNeto <= 0) return { ok: false, campo: 'pesoNeto' };
  const pesoBruto = esNumero(f.pesoBruto) && num(f.pesoBruto) > 0 ? redondearPeso(f.pesoBruto) : pesoNeto;
  if (pesoBruto < pesoNeto) return { ok: false, campo: 'pesoBruto' };
  const ley = esNumero(f.leyDeclarada) ? Number(f.leyDeclarada) : (esNumero(f.quilates) ? leyDeQuilates(f.quilates) : 0);
  if (!(ley > 0 && ley <= 1000)) return { ok: false, campo: 'ley' };
  const fecha = f.fecha || hoy;
  const calc = valorDeMetal(material, { peso: pesoNeto, ley }, fecha);
  const valor = esNumero(f.valor) && String(f.valor).trim() !== '' ? redondearDinero(f.valor) : calc.valorCalculado;
  if (!(valor > 0)) return { ok: false, campo: 'valorMetal' };
  if (valor > redondearDinero(maximo) + 1e-9) return { ok: false, campo: 'valorMetal', mensaje: 'valorMetalMayor' };
  const lote = {
    id: nuevoId(), materialId: material.id, codigo: codigoLote(material, lotes), fecha,
    origen: { tipo: 'pagoCliente', id: origenId }, descripcion: String(f.descripcion || '').trim() || 'Recibido como pago',
    vendedor: String(cliente || '').trim(), pesoBruto, pesoNeto, leyDeclarada: ley, leyVerificada: '', costo: valor,
    estado: 'disponible', notas: '',
  };
  const movimiento = {
    id: nuevoId(), loteId: lote.id, materialId: material.id, fecha, ts: ahora, tipo: 'entrada', peso: pesoNeto,
    motivo: 'Pago de cliente', destino: { tipo: '', id: null },
  };
  const abono = {
    id: nuevoId(), fecha, monto: valor, metodo: 'metal', nota: String(nota || '').trim(),
    metal: { materialId: material.id, loteId: lote.id, peso: pesoNeto, ley, fino: calc.fino, precioPorGramoFino: calc.precioPorGramoFino, valorCalculado: calc.valorCalculado },
  };
  return { ok: true, lote, movimiento, abono };
}

/**
 * Movimiento manual de un lote: salida, merma o ajuste. El motivo es obligatorio y queda en el historial.
 * Una salida o merma no puede llevarse más de lo que hay; un ajuste lleva signo (+ suma, − resta) y tampoco puede
 * dejar el lote en negativo. Devuelve también el lote con su estado al día.
 * @returns {{ ok: false, campo: string } | { ok: true, movimiento: Object, lote: Object, disponible: number }}
 */
export function movimientoDeLote(lote, f, movimientos, { hoy, ahora, nuevoId }) {
  const tipo = f.tipo;
  if (!['salida', 'merma', 'ajuste'].includes(tipo)) return { ok: false, campo: 'tipoMovimiento' };
  const motivo = String(f.motivo || '').trim();
  if (!motivo) return { ok: false, campo: 'motivoMaterial' };
  const peso = redondearPeso(f.peso);
  if (peso === 0 || (tipo !== 'ajuste' && peso < 0)) return { ok: false, campo: 'pesoMovimiento' };
  const antes = disponibleDe(lote.id, movimientos);
  const despues = redondearPeso(antes + (TIPOS_MOVIMIENTO[tipo] || 0) * peso);
  if (despues < 0) return { ok: false, campo: 'pesoDisponible' };
  const movimiento = {
    id: nuevoId(), loteId: lote.id, materialId: lote.materialId, fecha: f.fecha || hoy, ts: ahora, tipo, peso, motivo,
    destino: { tipo: '', id: null },
  };
  return { ok: true, movimiento, lote: { ...lote, estado: estadoLote(despues) }, disponible: despues };
}

/** Corrige la ley verificada de un lote (medición posterior). Vacía = sin verificar. */
export function verificarLey(lote, leyVerificada) {
  const v = esNumero(leyVerificada) ? Number(leyVerificada) : '';
  if (v !== '' && (v <= 0 || v > 1000)) return { ok: false, campo: 'ley' };
  return { ok: true, lote: { ...lote, leyVerificada: v } };
}

// ---------------- Valoración ----------------

/**
 * Situación de un lote: lo que queda, su fino, su costo y su valor a precio de referencia (null si el material no
 * tiene precio para esa fecha).
 */
export function situacionLote(lote, movimientos, material, fecha) {
  const disponible = disponibleDe(lote.id, movimientos);
  const ley = leyDe(lote);
  const fino = finoDe(disponible, ley);
  const precio = material ? precioVigente(material, fecha) : null;
  return {
    disponible, ley, fino, costo: costoDisponible(lote, disponible),
    valorReferencia: precio ? redondearDinero(fino * precio.precio) : null,
    estado: estadoLote(disponible),
  };
}

/**
 * Inventario valorizado por material: peso, fino, costo y valor de referencia de lo que queda en sus lotes.
 * @returns {Array<{ material, lotes: number, peso, fino, costo, valorReferencia: number|null, precio: Object|null }>}
 */
export function resumenMateriales(materiales, lotes, movimientos, fecha) {
  return materiales.map((m) => {
    const propios = lotes.filter((l) => l.materialId === m.id);
    let peso = 0, fino = 0, costo = 0, conLotes = 0;
    for (const l of propios) {
      const s = situacionLote(l, movimientos, m, fecha);
      if (s.disponible > 0) conLotes += 1;
      peso += s.disponible; fino += s.fino; costo += s.costo;
    }
    const precio = precioVigente(m, fecha);
    fino = redondearPeso(fino);
    return {
      material: m, lotes: conLotes, peso: redondearPeso(peso), fino, costo: redondearDinero(costo),
      valorReferencia: precio ? redondearDinero(fino * precio.precio) : null, precio,
    };
  }).sort((a, b) => compararTexto(a.material.nombre, b.material.nombre));
}

// ---------------- Venta de material (D-85) ----------------

/** Precio por gramo sugerido para un lote: precio de referencia por gramo fino × ley / 1000 (0 si no hay precio). */
export function precioGramoSugerido(material, lote, fecha) {
  const precio = material ? precioVigente(material, fecha) : null;
  return precio ? redondearDinero((num(precio.precio) * leyDe(lote)) / 1000) : 0;
}

/**
 * Venta de gramos de un lote (D-85): devuelve el ítem que se vende (sin producto del inventario) con el vínculo al
 * lote. Precio = gramos × precio por gramo; costo = la parte proporcional del costo del lote. No guarda nada.
 * @param {{ peso, precioGramo }} f
 * @returns {{ ok: false, campo: string } | { ok: true, item: Object }}
 */
export function itemDeVentaMaterial(lote, material, f, movimientos) {
  if (!lote) return { ok: false, campo: 'material' };
  const peso = redondearPeso(f.peso);
  if (!(peso > 0)) return { ok: false, campo: 'pesoVenta' };
  if (peso > disponibleDe(lote.id, movimientos)) return { ok: false, campo: 'pesoVenta', mensaje: 'pesoDisponible' };
  const precioGramo = redondearDinero(f.precioGramo);
  if (!(precioGramo > 0)) return { ok: false, campo: 'precioGramo' };
  const ley = leyDe(lote);
  const nombre = `${material ? material.nombre : 'Material'} · ${String(peso).replace('.', ',')} g (${lote.codigo})`;
  return { ok: true, item: {
    productoId: null, nombre, precioUnit: redondearDinero(peso * precioGramo), cantidad: 1,
    caracteristicas: `${String(peso).replace('.', ',')} g × ${precioGramo} por gramo · ley ${ley || '—'}`,
    costo: costoDisponible(lote, peso),
    lote: { loteId: lote.id, materialId: lote.materialId, codigo: lote.codigo, peso, ley, precioGramo },
  } };
}

/** Movimiento de salida del lote por la venta (destino: la venta). */
export function salidaPorVenta(item, ventaId, { hoy, ahora, nuevoId }, cliente = '') {
  const l = item.lote;
  return {
    id: nuevoId(), loteId: l.loteId, materialId: l.materialId, fecha: hoy, ts: ahora, tipo: 'salida', peso: l.peso,
    motivo: `Venta de material${cliente ? ' · ' + cliente : ''}`, destino: { tipo: 'venta', id: ventaId },
  };
}

/**
 * Los gramos vendidos vuelven a su lote (venta anulada o devuelta): una entrada por cada ítem de material, en la
 * proporción devuelta, y el lote vuelve a quedar disponible.
 * @param {Array<{ item, cantidad }>} lineas
 * @returns {{ movimientos: Object[], lotes: Object[] }}
 */
export function devolverMaterialVendido(lineas, ventaId, lotes, { hoy, ahora, nuevoId }, motivo) {
  const movimientos = [];
  let nuevos = lotes;
  for (const { item, cantidad } of lineas) {
    const l = item && item.lote;
    if (!l || !nuevos.some((x) => x.id === l.loteId)) continue;
    const peso = redondearPeso((num(l.peso) * num(cantidad)) / (num(item.cantidad) || 1));
    if (!(peso > 0)) continue;
    movimientos.push({ id: nuevoId(), loteId: l.loteId, materialId: l.materialId, fecha: hoy, ts: ahora, tipo: 'entrada', peso, motivo, destino: { tipo: 'venta', id: ventaId } });
    nuevos = nuevos.map((x) => (x.id === l.loteId ? { ...x, estado: 'disponible' } : x));
  }
  return { movimientos, lotes: nuevos };
}

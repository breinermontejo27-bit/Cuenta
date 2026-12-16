// Proveedores, compras con líneas, recepción y cuentas por pagar (Etapa 6, bloque 3; docs/10 RF-N30 … RF-N33).
// Funciones puras: reciben los datos y devuelven registros nuevos; no guardan nada.
//
// Decisiones (dueño, bloque 3): una compra lleva líneas de PRODUCTO (cantidad y costo unitario) o de MATERIAL (peso,
// ley y costo; al recibirse crea un lote). Las existencias suben AL RECIBIR, no al registrar la compra; la recepción
// puede ser parcial (productos) y el material se recibe completo.
// D-66 (implementación): los pagos al proveedor son gastos de tipo 'compra' con `compraId` (una sola fuente: la caja,
// los reportes y la ganancia los tratan como cualquier compra de inventario). El saldo de una compra es su total
// menos esos pagos; la compra no guarda una lista de pagos aparte.

import { num, redondearDinero } from './numbers.js';
import { compararTexto } from './text.js';
import { costoPromedio, tieneControlStock } from './inventory-rules.js';
import { compraDeMaterial } from './materials-rules.js';

// ---------------- Proveedores ----------------

/** Alta o edición de un proveedor. El nombre es obligatorio y no se repite (sin distinguir mayúsculas). */
export function guardarProveedor(anterior, f, { nuevoId }, proveedores = []) {
  const nombre = String(f.nombre || '').trim();
  if (!nombre) return { ok: false, campo: 'nombre' };
  const clave = nombre.toLowerCase();
  if (proveedores.some((p) => p.id !== (anterior && anterior.id) && String(p.nombre || '').trim().toLowerCase() === clave)) {
    return { ok: false, campo: 'proveedorRepetido' };
  }
  const t = (x) => String(x || '').trim();
  return {
    ok: true,
    proveedor: { ...(anterior || { id: nuevoId() }), nombre, documento: t(f.documento), telefono: t(f.telefono), email: t(f.email), direccion: t(f.direccion), notas: t(f.notas) },
  };
}

// ---------------- Compras ----------------

/** Valor de una línea: producto = cantidad × costo unitario; material = su costo total. */
export function valorLinea(l) {
  return l.tipo === 'material' ? redondearDinero(l.costo) : redondearDinero(num(l.cantidad) * num(l.costoUnitario));
}

/** Pagos de una compra: los gastos con su compraId, del más antiguo al más reciente. */
export function pagosDeCompra(compraId, gastos) {
  return gastos.filter((g) => g.compraId === compraId).sort((a, b) => compararTexto(a.fecha, b.fecha));
}

/** Lo pagado, lo que falta y el estado de pago de una compra. */
export function saldoCompra(compra, gastos) {
  const pagado = redondearDinero(pagosDeCompra(compra.id, gastos).reduce((s, g) => s + num(g.monto), 0));
  const saldo = redondearDinero(Math.max(0, num(compra.total) - pagado));
  return { pagado, saldo, estado: saldo <= 0 ? 'pagada' : pagado > 0 ? 'parcial' : 'pendiente' };
}

/**
 * D-66 (decisión del dueño): al corregir en Gastos un pago a proveedor, el monto no puede pasar de lo que falta por
 * pagar de su compra contando los demás pagos (así nunca queda un sobrepago escondido).
 * @returns {{ ok: true, maximo: number } | { ok: false, campo: 'monto', mensaje: 'pagoMayorQueSaldo', maximo: number }}
 */
export function revisarEdicionPago(gasto, monto, compra, gastos) {
  const otros = redondearDinero(pagosDeCompra(compra.id, gastos).filter((g) => g.id !== gasto.id).reduce((s, g) => s + num(g.monto), 0));
  const maximo = redondearDinero(Math.max(0, num(compra.total) - otros));
  if (num(monto) > maximo + 1e-9) return { ok: false, campo: 'monto', mensaje: 'pagoMayorQueSaldo', maximo };
  return { ok: true, maximo };
}

/** Lo que falta por recibir de una línea (unidades de producto; material: 1 si no se ha recibido, 0 si sí). */
export function pendienteLinea(l) {
  if (l.tipo === 'material') return l.loteId ? 0 : 1;
  return Math.max(0, num(l.cantidad) - num(l.recibido));
}

/** Estado de recepción de una compra: 'recibida' | 'parcial' | 'pendiente'. */
export function estadoRecepcion(compra) {
  const lineas = compra.lineas || [];
  const falta = lineas.some((l) => pendienteLinea(l) > 0);
  if (!falta) return 'recibida';
  const algo = lineas.some((l) => (l.tipo === 'material' ? !!l.loteId : num(l.recibido) > 0));
  return algo ? 'parcial' : 'pendiente';
}

/** Número siguiente de compra (1, 2, 3…). */
export function numeroCompra(compras) {
  return compras.reduce((m, c) => Math.max(m, num(c.numero)), 0) + 1;
}

const esNumero = (x) => x !== '' && x !== null && x !== undefined && Number.isFinite(Number(x));

/**
 * Normaliza y valida una línea del formulario. Producto: productoId existente, cantidad > 0 entera, costo ≥ 0.
 * Material: materialId existente, peso neto > 0, ley (o quilates) y costo ≥ 0.
 * @returns {{ ok: false, campo: string, indice: number } | { ok: true, linea: Object }}
 */
function lineaDeCompra(f, i, { inventario, materiales, nuevoId }) {
  const err = (campo) => ({ ok: false, campo, indice: i });
  if (f.tipo === 'material') {
    const m = materiales.find((x) => x.id === f.materialId);
    if (!m) return err('material');
    const pesoNeto = num(f.pesoNeto);
    if (!(pesoNeto > 0)) return err('pesoNeto');
    const ley = esNumero(f.leyDeclarada) && String(f.leyDeclarada).trim() !== '' ? Number(f.leyDeclarada) : 0;
    if (!(ley > 0 && ley <= 1000)) return err('ley');
    const costo = redondearDinero(f.costo);
    if (!(costo >= 0)) return err('costo');
    return { ok: true, linea: { id: nuevoId(), tipo: 'material', materialId: m.id, nombre: m.nombre, descripcion: String(f.descripcion || '').trim(), pesoNeto, pesoBruto: num(f.pesoBruto) > 0 ? num(f.pesoBruto) : pesoNeto, leyDeclarada: ley, costo, loteId: null } };
  }
  const p = inventario.find((x) => x.id === f.productoId);
  if (!p) return err('productoCompra');
  const cantidad = num(f.cantidad);
  if (!(cantidad > 0) || !Number.isInteger(cantidad)) return err('cantidad');
  const costoUnitario = redondearDinero(f.costoUnitario);
  if (!(costoUnitario >= 0)) return err('costo');
  return { ok: true, linea: { id: nuevoId(), tipo: 'producto', productoId: p.id, nombre: p.nombre, cantidad, costoUnitario, recibido: 0 } };
}

/**
 * Compra a proveedor con líneas. El pago inicial (opcional) es un gasto de tipo 'compra'; no puede pasar del total.
 * Si `recibidaYa`, se recibe todo en la misma operación (ver recibirCompra).
 * @param {{ proveedorId, fecha?, notas?, lineas: Array, pago?: { monto, metodo }, recibidaYa?: boolean }} f
 * @returns {{ ok: false, campo, indice? } | { ok: true, compra, gasto: Object|null }}
 */
export function registrarCompra(f, { hoy, ahora, nuevoId }, { proveedores, compras, inventario, materiales }) {
  const prov = proveedores.find((p) => p.id === f.proveedorId);
  if (!prov) return { ok: false, campo: 'proveedor' };
  const filas = f.lineas || [];
  if (!filas.length) return { ok: false, campo: 'lineasCompra' };
  const lineas = [];
  for (let i = 0; i < filas.length; i++) {
    const r = lineaDeCompra(filas[i], i, { inventario, materiales, nuevoId });
    if (!r.ok) return r;
    lineas.push(r.linea);
  }
  const total = redondearDinero(lineas.reduce((s, l) => s + valorLinea(l), 0));
  const fecha = f.fecha || hoy;
  const compra = {
    id: nuevoId(), numero: numeroCompra(compras), fecha, proveedorId: prov.id, proveedorNombre: prov.nombre,
    lineas, total, notas: String((f.notas) || '').trim(), creadoTs: ahora,
  };
  let gasto = null;
  const monto = redondearDinero(f.pago && f.pago.monto);
  if (monto < 0) return { ok: false, campo: 'montoPago' };
  if (monto > total + 1e-9) return { ok: false, campo: 'montoPago', mensaje: 'pagoMayorQueSaldo' };
  if (monto > 0) gasto = pagoDeCompra(compra, prov, { monto, metodo: f.pago.metodo, fecha }, nuevoId);
  return { ok: true, compra, gasto };
}

function pagoDeCompra(compra, proveedor, { monto, metodo, fecha }, nuevoId) {
  return {
    id: nuevoId(), tipo: 'compra', metodo: metodo || 'efectivo', categoria: 'Proveedor', compraId: compra.id, proveedorId: proveedor.id,
    descripcion: `Pago a ${proveedor.nombre} · compra Nº ${compra.numero}`, monto: redondearDinero(monto), fecha,
  };
}

/**
 * Pago (total o parcial) de una compra: un gasto de tipo 'compra' por el medio elegido. No puede pasar del saldo.
 * @returns {{ ok: false, campo, mensaje? } | { ok: true, gasto }}
 */
export function pagarCompra(compra, proveedor, gastos, { monto, metodo, fecha }, { hoy, nuevoId }) {
  const m = redondearDinero(monto);
  if (!(m > 0)) return { ok: false, campo: 'montoPago' };
  const { saldo } = saldoCompra(compra, gastos);
  if (m > saldo + 1e-9) return { ok: false, campo: 'montoPago', mensaje: 'pagoMayorQueSaldo' };
  return { ok: true, gasto: pagoDeCompra(compra, proveedor || { id: compra.proveedorId, nombre: compra.proveedorNombre }, { monto: m, metodo, fecha: fecha || hoy }, nuevoId) };
}

/**
 * Recepción (total o parcial). `cantidades` = { lineaId: unidades } para productos (no más de lo pendiente) y
 * { lineaId: true } para material (se recibe completo). Sin cantidades: se recibe todo lo pendiente.
 * Producto: sube el stock, el costo se promedia como en las compras de siempre y queda un movimiento 'recepcion'.
 * Material: crea el lote (origen «compra a proveedor», costo de la línea) y su entrada; no crea gasto (el pago va aparte).
 * @returns {{ ok: false, campo, indice? } | { ok: true, compra, inventario, movimientos, lotes, movimientosMaterial }}
 */
export function recibirCompra(compra, cantidades, { inventario, materiales, lotes }, { hoy, ahora, nuevoId }, fecha) {
  const dia = fecha || hoy;
  let inv = inventario;
  const movimientos = [], nuevosLotes = [], movsMaterial = [];
  let algo = false;
  const lineas = [];
  for (let i = 0; i < (compra.lineas || []).length; i++) {
    const l = compra.lineas[i];
    const pend = pendienteLinea(l);
    const pedido = cantidades ? cantidades[l.id] : (pend > 0 ? (l.tipo === 'material' ? true : pend) : 0);
    if (l.tipo === 'material') {
      if (!pedido || !pend) { lineas.push(l); continue; }
      const material = materiales.find((m) => m.id === l.materialId);
      const r = compraDeMaterial(material, { pesoNeto: l.pesoNeto, pesoBruto: l.pesoBruto, leyDeclarada: l.leyDeclarada, costo: 0, descripcion: l.descripcion, vendedor: compra.proveedorNombre, fecha: dia }, { hoy, ahora, nuevoId }, [...lotes, ...nuevosLotes]);
      if (!r.ok) return { ok: false, campo: r.campo, indice: i };
      const lote = { ...r.lote, costo: l.costo, origen: { tipo: 'compraProveedor', id: compra.id } };
      nuevosLotes.push(lote);
      movsMaterial.push({ ...r.movimiento, motivo: `Compra Nº ${compra.numero} · ${compra.proveedorNombre}` });
      lineas.push({ ...l, loteId: lote.id });
      algo = true;
      continue;
    }
    const cant = num(pedido);
    if (cant < 0 || !Number.isInteger(cant)) return { ok: false, campo: 'cantidadRecibida', indice: i };
    if (cant > pend) return { ok: false, campo: 'cantidadRecibida', mensaje: 'recibidoMayor', indice: i };
    if (cant === 0) { lineas.push(l); continue; }
    const p = inv.find((x) => x.id === l.productoId);
    if (!p) return { ok: false, campo: 'productoCompra', indice: i };
    const stockActual = tieneControlStock(p) ? Number(p.stock) : 0;
    const nuevo = { ...p, stock: stockActual + cant, costo: costoPromedio(stockActual, num(p.costo), cant, num(l.costoUnitario)) };
    inv = inv.map((x) => (x.id === p.id ? nuevo : x));
    movimientos.push({
      id: nuevoId(), tipo: 'recepcion', ts: ahora, productoId: p.id, productoNombre: p.nombre, cantidad: cant,
      stockAnterior: stockActual, stockNuevo: stockActual + cant, costoUnitario: num(l.costoUnitario), compraId: compra.id,
      motivo: `Compra Nº ${compra.numero} · ${compra.proveedorNombre}`, fecha: dia,
    });
    lineas.push({ ...l, recibido: num(l.recibido) + cant });
    algo = true;
  }
  if (!algo) return { ok: false, campo: 'nadaPorRecibir' };
  return { ok: true, compra: { ...compra, lineas }, inventario: inv, movimientos, lotes: nuevosLotes, movimientosMaterial: movsMaterial };
}

// ---------------- Cuentas por pagar ----------------

/**
 * Saldo por proveedor (solo compras con saldo), de mayor a menor, y el total por pagar.
 * @returns {{ total: number, proveedores: Array<{ proveedorId, nombre, saldo, compras: Array<{ compra, saldo }> }> }}
 */
export function cuentasPorPagar(compras, gastos) {
  const porProv = new Map();
  for (const c of compras) {
    const { saldo } = saldoCompra(c, gastos);
    if (saldo <= 0) continue;
    const e = porProv.get(c.proveedorId) || { proveedorId: c.proveedorId, nombre: c.proveedorNombre, saldo: 0, compras: [] };
    e.saldo = redondearDinero(e.saldo + saldo);
    e.compras.push({ compra: c, saldo });
    porProv.set(c.proveedorId, e);
  }
  const proveedores = [...porProv.values()].sort((a, b) => b.saldo - a.saldo);
  return { total: redondearDinero(proveedores.reduce((s, p) => s + p.saldo, 0)), proveedores };
}

/** Lo que se le debe a un proveedor. */
export function deudaConProveedor(proveedorId, compras, gastos) {
  return redondearDinero(compras.filter((c) => c.proveedorId === proveedorId).reduce((s, c) => s + saldoCompra(c, gastos).saldo, 0));
}

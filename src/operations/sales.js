// Operaciones de ventas: registrar (asistente) y anular.

import { coleccion, obtenerAjustes } from '../core/state.js';
import { ErrorDeNegocio } from '../core/errors.js';
import { guardarCambios } from '../data/database.js';
import { construirVenta, unidadesDeVenta, anularVenta as reglaAnular, totalesVenta, revisarCarrito } from '../business/sales-rules.js';
import { MENSAJES } from '../business/validation.js';
import { descontarStock, disponible, mensajeSinStock, validarMateriales, fichaDeProducto } from '../business/inventory-rules.js';
import { contexto } from './contexto.js';
import { buscar, exigir, exigirPermiso, reemplazar } from './comun.js';
import { sesionActual } from '../core/sesion.js';
import { devolverVenta as reglaDevolver } from '../business/returns-rules.js';
import { saldoVenta } from '../business/payments.js';
import { pagoConMetal, itemDeVentaMaterial, salidaPorVenta, devolverMaterialVendido, disponibleDe, estadoLote } from '../business/materials-rules.js';
import { esPagoEnMetal } from '../business/medios.js';

/** Comprueba que el carrito quepa en el disponible (RI-16). Lanza ErrorDeNegocio con el mensaje de la original. */
export function verificarDisponible(carrito) {
  const pedidos = coleccion('pedidos'), inventario = coleccion('inventario');
  const excedido = carrito.find((it) => it.cantidad > disponible(pedidos, inventario, it.productoId));
  if (excedido) throw new ErrorDeNegocio(mensajeSinStock(excedido.nombre, disponible(pedidos, inventario, excedido.productoId)));
  const msg = validarMateriales(carrito, pedidos, inventario);
  if (msg) throw new ErrorDeNegocio(msg);
}

/**
 * Revisa el pago con oro o plata de una venta antes de confirmarla (bloque 2b). Lanza ErrorDeValidacion con el campo
 * (material, pesoNeto, ley, valorMetal) para mostrar el error junto a él. No guarda nada.
 */
export function verificarPagoEnMetal({ carrito, descuento, montos }) {
  const m = (montos && montos.metal) || {};
  const total = totalesVenta(carrito, descuento, obtenerAjustes().impuesto).total;
  exigir(pagoConMetal(coleccion('materiales').find((x) => x.id === m.materialId), m, contexto(), coleccion('lotes'), { maximo: total }));
}

/**
 * Registra una venta del asistente: la venta y el descuento de stock, en una sola transacción.
 * @param {{ clienteId, carrito, descuento, notas, medio, montos }} datos
 */
/** Etapa 8: cantidades, precios y descuento válidos (revisarCarrito); si no, aviso entendible y no se guarda nada. */
export function verificarCarrito(carrito, descuento) {
  const r = revisarCarrito(carrito, descuento || undefined);
  if (!r.ok) throw new ErrorDeNegocio(MENSAJES[r.error]);
}

export async function registrarVenta({ clienteId, carrito, descuento, notas, medio, montos }) {
  exigirPermiso('vender');
  if (!carrito.length) throw new ErrorDeNegocio('Agrega productos primero.');
  verificarCarrito(carrito, descuento);
  // Intercambio: sin oro o plata no hay intercambio (material, peso y valor acordado se revisan junto a su campo).
  if (medio === 'intercambio') verificarPagoEnMetal({ carrito, descuento, montos });
  verificarDisponible(carrito);
  const cliente = buscar('clientes', clienteId);
  // Ficha técnica: las joyas guardan en la venta una copia de sus características tal como están al vender.
  const inv = coleccion('inventario');
  const conFicha = carrito.map((it) => { const ficha = fichaDeProducto(inv.find((x) => x.id === it.productoId)); return ficha ? { ...it, joya: ficha } : it; });
  let venta = construirVenta({ cliente, carrito: conFicha, descuento, impuestoPct: obtenerAjustes().impuesto, notas, medio, montos }, contexto());
  const cambios = {
    ventas: null,
    inventario: descontarStock(coleccion('inventario'), unidadesDeVenta(venta.items)),
  };
  // Bloque 2b: parte pagada con oro o plata → lote nuevo (origen: esta venta) y el abono con sus datos, juntos.
  const enMetal = (venta.abonos || []).find(esPagoEnMetal);
  if (enMetal) {
    const m = montos.metal || {};
    const r = exigir(pagoConMetal(coleccion('materiales').find((x) => x.id === m.materialId), m, contexto(), coleccion('lotes'),
      { maximo: venta.total, origenId: venta.id, cliente: cliente.nombre, nota: enMetal.nota }));
    venta = { ...venta, abonos: venta.abonos.map((a) => (a === enMetal ? { ...r.abono, id: a.id, fecha: a.fecha } : a)) };
    cambios.lotes = [...coleccion('lotes'), r.lote];
    cambios.movimientosMaterial = [...coleccion('movimientosMaterial'), r.movimiento];
  }
  cambios.ventas = [...coleccion('ventas'), venta];
  await guardarCambios({ colecciones: cambios });
  return venta;
}

/**
 * Anula una venta con historial (Etapa 3, D-21): la venta queda marcada como anulada (no se borra), las unidades
 * vuelven al inventario y lo que el cliente pagó sale de la caja HOY como devolución. Todo en una sola transacción.
 * @param {string} motivo  obligatorio; queda en la venta y en el historial de cambios
 */
export async function anularVenta(id, motivo = '') {
  exigirPermiso('anular');
  const venta = buscar('ventas', id);
  const r = exigir(reglaAnular(venta, { ventas: coleccion('ventas'), inventario: coleccion('inventario') }, contexto(), { motivo, por: sesionActual().usuarioId }));
  await guardarCambios({ colecciones: {
    ventas: r.ventas, inventario: r.inventario,
    movimientos: [...coleccion('movimientos'), ...r.movimientos],
    gastos: [...coleccion('gastos'), ...r.devoluciones],
    ...materialDevuelto(venta, (venta.items || []).map((item) => ({ item, cantidad: item.cantidad })), `Venta anulada · ${venta.clienteNombre}`),
  }, motivo: String(motivo).trim() });
  return r;
}

/**
 * Devolución de una venta, total o parcial (Etapa 4, RF-N10): las unidades vuelven al inventario, primero baja la deuda
 * y el resto del dinero sale HOY por el mismo medio por el que entró. Todo en una sola transacción.
 * @param {{ lineas: Array<{ indice, cantidad }>, motivo: string }} datos
 */
export async function devolverVenta(id, datos) {
  exigirPermiso('anular');
  const venta = buscar('ventas', id);
  const r = exigir(reglaDevolver(venta, datos, { inventario: coleccion('inventario'), saldo: saldoVenta(venta) }, contexto(), { por: sesionActual().usuarioId }));
  await guardarCambios({ colecciones: {
    ventas: coleccion('ventas').map((x) => (x.id === id ? r.venta : x)),
    inventario: r.inventario,
    movimientos: [...coleccion('movimientos'), ...r.movimientos],
    gastos: [...coleccion('gastos'), ...r.gastos],
    ...materialDevuelto(venta, r.devolucion.lineas.map((l) => ({ item: venta.items[l.indice], cantidad: l.cantidad })), `Devolución de venta · ${venta.clienteNombre}`),
  }, motivo: String(datos.motivo || '').trim() });
  return r;
}

/** D-85: si la venta llevaba material de un lote, los gramos devueltos vuelven a su lote (cambios para guardarCambios). */
function materialDevuelto(venta, lineas, motivo) {
  if (!lineas.some((l) => l.item && l.item.lote)) return {};
  const r = devolverMaterialVendido(lineas, venta.id, coleccion('lotes'), contexto(), motivo);
  if (!r.movimientos.length) return {};
  return { lotes: r.lotes, movimientosMaterial: [...coleccion('movimientosMaterial'), ...r.movimientos] };
}

/**
 * Formas de pago de una venta de material: el proveedor paga en el momento (el dinero entra a la caja) o después
 * ('credito': queda por cobrar al proveedor, con un abono inicial opcional).
 */
const MEDIOS_VENTA_MATERIAL = ['efectivo', 'tarjeta', 'credito'];

/**
 * Venta de material (D-85): gramos de un lote a un PROVEEDOR (decisión del dueño: el material se les vende a los
 * mismos proveedores). Queda como una venta (caja, flujo, ganancia, anulación y devolución) con un ítem de material,
 * a nombre del proveedor (`proveedorId`, sin cliente), y los gramos salen del lote; todo en una sola transacción.
 * @param {string} loteId
 * @param {{ proveedorId, peso, precioGramo, medio, montos?: { abonoInicial?, medioAbono? }, notas? }} datos
 */
export async function venderMaterial(loteId, { proveedorId, peso, precioGramo, medio = 'efectivo', montos = {}, notas = '' }) {
  exigirPermiso('vender');
  exigirPermiso('inventario'); // los gramos salen de un lote: lo mismo que pide una salida de material
  const lote = buscar('lotes', loteId);
  const movs = coleccion('movimientosMaterial');
  const material = coleccion('materiales').find((m) => m.id === lote.materialId) || null;
  const { item } = exigir(itemDeVentaMaterial(lote, material, { peso, precioGramo }, movs));
  if (!MEDIOS_VENTA_MATERIAL.includes(medio)) throw new ErrorDeNegocio('Elige cómo te paga: efectivo, tarjeta / transferencia o después.');
  const abono = medio === 'credito' ? { abonoInicial: (montos && montos.abonoInicial) || 0, medioAbono: (montos && montos.medioAbono) === 'tarjeta' ? 'tarjeta' : 'efectivo' } : {};
  const proveedor = proveedorId ? coleccion('proveedores').find((x) => x.id === proveedorId) : null; // sin los eliminados
  if (!proveedor) throw new ErrorDeNegocio('Elige el proveedor al que le vendes.');
  const ctx = contexto();
  // La venta va a nombre del proveedor; sin cliente, así no aparece en el historial ni en las deudas de ningún cliente.
  const comprador = { id: '', nombre: proveedor.nombre, direccion: proveedor.direccion || '', telefono: proveedor.telefono || '', email: proveedor.email || '' };
  const venta = { ...construirVenta({ cliente: comprador, carrito: [item], descuento: { tipo: 'monto', valor: 0 }, impuestoPct: obtenerAjustes().impuesto, notas: String(notas || '').trim(), medio, montos: abono }, ctx), proveedorId: proveedor.id };
  const movimiento = salidaPorVenta(item, venta.id, ctx, proveedor.nombre);
  const queda = disponibleDe(lote.id, [...movs, movimiento]);
  await guardarCambios({ colecciones: {
    ventas: [...coleccion('ventas'), venta],
    lotes: reemplazar(coleccion('lotes'), { ...lote, estado: estadoLote(queda) }),
    movimientosMaterial: [...movs, movimiento],
  }, motivo: 'venta de material' });
  return { venta, queda };
}

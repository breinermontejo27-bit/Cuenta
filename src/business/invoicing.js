// Facturas y comprobantes (Etapa 1, Documento 2 §7: RF-01 … RF-08, RP-16, RP-17).

import { num } from './numbers.js';
import { abonadoVenta, saldoVenta } from './payments.js';
import { compararTexto, contiene } from './text.js';
import { totalPendiente } from './orders-rules.js';

/** RF-01 · Asigna folio si la venta no lo tiene; el contador sube 1 (generarFactura, L3204–3211). */
export function asignarFolio(venta, ajustes) {
  if (venta.folio) return { venta, ajustes, asignado: false };
  return { venta: { ...venta, folio: ajustes.siguienteFolio }, ajustes: { ...ajustes, siguienteFolio: ajustes.siguienteFolio + 1 }, asignado: true };
}

/**
 * RP-16 · Número para un comprobante de abono. Conserva el comportamiento actual: se consume uno nuevo
 * cada vez que se abre un comprobante (D4-07, decisión 6 pendiente).
 */
export function siguienteComprobante(ajustes) {
  const numero = ajustes.siguienteComprobante || 1;
  return { numero, ajustes: { ...ajustes, siguienteComprobante: numero + 1 } };
}

/**
 * D4-07 (Etapa 4) · Número fijo del comprobante: queda guardado en el último abono (o en el pendiente si aún no
 * tiene abonos). Si ya lo tiene se reutiliza y el contador no cambia.
 * @returns {{ numero, pendiente, ajustes, nuevo: boolean }}
 */
export function numeroDeComprobante(p, ajustes) {
  const abonos = p.abonos || [];
  const ult = abonos[abonos.length - 1];
  const existente = ult ? ult.comprobante : p.comprobante;
  if (existente) return { numero: existente, pendiente: p, ajustes, nuevo: false };
  const r = siguienteComprobante(ajustes);
  const pendiente = ult
    ? { ...p, abonos: abonos.map((a, i) => (i === abonos.length - 1 ? { ...a, comprobante: r.numero } : a)) }
    : { ...p, comprobante: r.numero };
  return { numero: r.numero, pendiente, ajustes: r.ajustes, nuevo: true };
}

/** RP-17 · Documento "Comprobante de abono" de un pendiente (comprobanteDeAbono, L1230–1244). */
export function comprobanteDeAbono(p, cliente, numero, hoy, impuestoPct = 0) {
  const cli = cliente || {};
  const items = (p.items || []).map((it) => ({ productoId: it.productoId, nombre: it.nombre, precio: num(it.precio), cantidad: num(it.cantidad), caracteristicas: it.caracteristicas || '' }));
  // Total real del pendiente (con descuento e impuesto; D4-02 resuelto en dic-2026), igual al de la venta al entregar.
  const suma = items.reduce((s, it) => s + it.precio * it.cantidad, 0);
  const descuentoPct = Math.min(100, Math.max(0, num(p.descuentoPct)));
  const descuentoMonto = suma * descuentoPct / 100;
  const total = totalPendiente(p, impuestoPct);
  const abonos = p.tipo === 'apartado'
    ? (p.abonos || []).map((a) => ({ fecha: a.fecha, monto: num(a.monto), metodo: a.metodo }))
    : (num(p.anticipo) > 0 ? [{ fecha: p.fechaAnticipo || hoy, monto: num(p.anticipo), metodo: null }] : []);
  return {
    id: p.id, folio: numero, tituloDoc: 'COMPROBANTE DE ABONO', tipoDoc: 'Comprobante', fecha: hoy,
    clienteId: p.clienteId, clienteNombre: p.clienteNombre,
    clienteDireccion: cli.direccion || '', clienteTelefono: cli.telefono || '', clienteEmail: cli.email || '',
    items, sumaItems: suma, subtotal: suma, descuentoTipo: 'pct', descuentoPct, descuentoMonto, impuesto: Math.max(0, Math.round((total - (suma - descuentoMonto)) * 100) / 100), total,
    fiado: true, abonos, metodoPago: '', notas: '',
  };
}

/** RF-04 … RF-07 · Datos calculados para dibujar una factura o comprobante (buildInvoiceHtml, L3279–3304). */
export function datosDocumento(v, ajustes, inventario) {
  const saldo = v.fiado ? saldoVenta(v) : 0;
  const producto = (it) => inventario.find((x) => x.id === it.productoId);
  return {
    color: ajustes.colorFactura || '#1E4FA0',
    titulo: v.tituloDoc || ajustes.facturaTitulo || 'FACTURA',
    saldo, pagada: saldo <= 0,
    abonos: (v.abonos || []).slice().sort((a, b) => compararTexto(a.fecha, b.fecha)),
    abonado: abonadoVenta(v),
    sumaProductos: v.sumaItems !== undefined ? v.sumaItems : v.subtotal,
    descuentoEtiqueta: v.descuentoTipo === 'monto' ? 'Descuento' : `Descuento (${v.descuentoPct}%)`,
    descripcion: (it) => it.caracteristicas || ((producto(it) || {}).descripcion) || '',
    fotos: (v.items || []).map((it) => { const pr = producto(it); const src = it.foto || (pr && pr.foto); return src ? { src, nombre: it.nombre } : null; }).filter(Boolean),
    mostrar: (clave) => ajustes[clave] !== false,
    mostrarOpcional: (clave) => ajustes[clave] === true,
  };
}

/** RF-08 · Texto al compartir la factura (L3497–3498). `dinero` formatea montos. */
export function textoCompartirFactura(v, negocio, numeroDoc, dinero) {
  const saldo = v.fiado ? saldoVenta(v) : 0;
  return `Factura ${numeroDoc} de ${negocio}. Total: ${dinero(v.total)}${saldo > 0 ? '. Saldo pendiente: ' + dinero(saldo) : ''}.`;
}

/** RF-03 · Editar factura: solo datos del cliente, fecha y notas (L3540–3550). */
export function editarFactura(v, { nombre, direccion, telefono, email, fecha, notas }) {
  const n = String(nombre || '').trim();
  if (!n) return { ok: false, campo: 'nombre' };
  return { ok: true, venta: { ...v, clienteNombre: n, clienteDireccion: String(direccion || '').trim(), clienteTelefono: String(telefono || '').trim(), clienteEmail: String(email || '').trim(), fecha: fecha || v.fecha, notas: String(notas || '').trim() } };
}

/** Lista de facturas: con folio, búsqueda por cliente, "f12" o "0012", de mayor a menor folio (L3222–3226). */
export function filtrarFacturas(ventas, termino) {
  const t = String(termino || '').trim().toLowerCase();
  return {
    facturas: ventas.filter((v) => v.folio)
      .filter((v) => contiene(v.clienteNombre, t) || ('f' + v.folio).includes(t) || String(v.folio).padStart(4, '0').includes(t))
      .sort((a, b) => b.folio - a.folio),
    sinFactura: ventas.filter((v) => !v.folio && v.estadoRegistro !== 'anulado').length,
    hayFacturas: ventas.some((v) => v.folio),
  };
}

/** Ventas sin factura, más recientes primero (openSinFacturaPicker, L3250–3252). */
export function ventasSinFactura(ventas) {
  return ventas.filter((v) => !v.folio && v.estadoRegistro !== 'anulado').sort((a, b) => compararTexto(b.fecha, a.fecha) || (b.creadoTs || 0) - (a.creadoTs || 0));
}

// ---------------- Ficha técnica y constancia de garantía de joyería (dic-2026) ----------------

/** Textos de garantía: [clave en ajustes, etiqueta, ejemplo]. Los define el negocio; vacíos por defecto. */
export const CAMPOS_GARANTIA = Object.freeze([
  ['garantiaPlazo', 'Plazo de garantía', 'Ej. 6 meses desde la fecha de compra'],
  ['garantiaCobertura', 'Qué cubre', 'Escribe las condiciones que tu negocio ofrece'],
  ['garantiaExclusiones', 'Qué no cubre (exclusiones)', 'Escribe lo que tu negocio no cubre'],
  ['garantiaCuidados', 'Recomendaciones de cuidado', 'Ej. Evitar el contacto con perfumes y cloro'],
  ['garantiaProcedimiento', 'Cómo solicitar atención', 'Ej. Presentar esta ficha y el comprobante en el local'],
]);

/** Piezas de una venta que tienen ficha técnica (copia guardada al vender), con su posición en la venta. */
export function piezasConFicha(v) {
  return (v.items || []).map((item, indice) => ({ item, indice })).filter((x) => x.item.joya && typeof x.item.joya === 'object');
}

/**
 * Número de la ficha: único por venta y pieza, y siempre el mismo para la misma pieza (no consume contadores).
 * Con factura usa su folio ("FT-0024-1"); sin factura, el final del identificador de la venta ("FT-K3X9QZ-1").
 */
export function numeroFicha(v, indice) {
  const base = v.folio ? String(v.folio).padStart(4, '0') : String(v.id || '').slice(-6).toUpperCase();
  return `FT-${base}-${indice + 1}`;
}

/** Garantía para la ficha: los textos escritos (sin los vacíos), como [etiqueta, texto]. */
export function lineasGarantia(garantia) {
  return CAMPOS_GARANTIA.map(([clave, etiqueta]) => [etiqueta, String((garantia && garantia[clave]) || '').trim()]).filter(([, t]) => t);
}

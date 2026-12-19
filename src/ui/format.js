// Formato de valores para mostrar. Sin reglas de negocio.

import { obtenerAjustes } from '../core/state.js';

/**
 * Dinero: símbolo + espacio + signo + miles con punto + coma + 2 decimales (RG-02).
 * Copia exacta de money() de la versión original (L494).
 */
export function dinero(n, moneda = obtenerAjustes().moneda) {
  const num = Number(n) || 0;
  const abs = Math.abs(num).toFixed(2);
  const [ent, dec] = abs.split('.');
  const grupos = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return moneda + ' ' + (num < 0 ? '-' : '') + grupos + ',' + dec;
}

/** Fecha AAAA-MM-DD → "19 nov 2026" (igual que fmtDate, L508). */
export function fecha(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Número de documento con 4 dígitos: 7 → "0007". */
export function numeroDocumento(n) {
  return String(n).padStart(4, '0');
}

/** Folio visible de una factura: 7 → "F-0007" (RG-04). */
export function folio(n) {
  return 'F-' + numeroDocumento(n);
}

/** Iniciales de un nombre: "Ana Pérez" → "AP" (igual que initials, L504). */
export function iniciales(nombre) {
  return (String(nombre == null ? '' : nombre) || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

/** Nombres de los medios de pago (RV-14). */
// Decisión del dueño (después de la 2.1.0): tarjeta y transferencia son una sola forma de pago, «Tarjeta / Transferencia».
// Los registros guardados como 'transferencia' no cambian; se muestran con el mismo nombre y en la misma línea.
export const MEDIOS = Object.freeze({ efectivo: 'Efectivo', tarjeta: 'Tarjeta / Transferencia', transferencia: 'Tarjeta / Transferencia', metal: 'Oro o plata', intercambio: 'Intercambio (oro o plata)', credito: 'A crédito', mixto: 'Mixto' });

/** Opción del pago con oro o plata (bloque 2b): solo en el pago mixto de una venta y en abonos a créditos. */
export const OPCION_METAL = Object.freeze(['metal', 'Intercambio (oro o plata)']);

/** Opciones de los selectores de medio de pago: efectivo y «Tarjeta / Transferencia» (una sola, decisión del dueño). */
export const OPCIONES_MEDIO = Object.freeze([['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta / Transferencia']]);

/** Opción que se marca al editar un registro: lo guardado como 'transferencia' aparece en «Tarjeta / Transferencia». */
export function opcionDeMedio(metodo) {
  return metodo === 'transferencia' ? 'tarjeta' : metodo;
}

/** Dinero que entra al banco: tarjeta más transferencia (registros anteriores), para mostrarlo en una sola línea. */
export function tarjetaYTransferencia(r) {
  return (Number(r && r.tarjeta) || 0) + (Number(r && r.transferencia) || 0);
}

/** Nombre de un medio de pago; vacío si no se conoce. Recibe el medio (texto), no la venta (corrige D4-04). */
export function etiquetaMedio(medio) {
  return medio ? (MEDIOS[medio] || '') : '';
}

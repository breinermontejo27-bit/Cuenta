// Gastos generales (Etapa 1, Documento 2 §9: RG-07, RG-09). Las compras de inventario están en inventory-rules.js.

import { num } from './numbers.js';
import { compararTexto, contiene } from './text.js';

/**
 * Etapa 8 (decisión del dueño): el monto de un gasto debe ser mayor que 0. La original lo aceptaba como viniera, y un
 * gasto negativo sumaba dinero a la caja. Los gastos ya guardados no se tocan.
 */
function montoValido(monto) {
  const n = num(monto);
  return n > 0 && Number.isFinite(n);
}

/** RG-07 · Gasto general nuevo (L2514–2524). Descripción obligatoria y monto mayor que 0 (Etapa 8). */
export function gastoGeneral({ descripcion, monto, fecha, categoria, metodo }, { hoy, nuevoId }) {
  const d = String(descripcion || '').trim();
  if (!d) return { ok: false, campo: 'descripcion' };
  if (!montoValido(monto)) return { ok: false, campo: 'monto' };
  return { ok: true, gasto: { id: nuevoId(), tipo: 'general', metodo, descripcion: d, monto: num(monto), fecha: fecha || hoy, categoria: String(categoria || '').trim() } };
}

/** RG-09 · Editar un gasto (L2309–2318). Si es una compra, no cambia stock ni costo. Monto mayor que 0 (Etapa 8). */
export function editarGasto(anterior, { descripcion, monto, fecha, categoria, metodo }, { hoy }) {
  const d = String(descripcion || '').trim();
  if (!d) return { ok: false, campo: 'descripcion' };
  if (!montoValido(monto)) return { ok: false, campo: 'monto' };
  return { ok: true, gasto: { ...anterior, descripcion: d, monto: num(monto), fecha: fecha || hoy, categoria: String(categoria || '').trim(), metodo } };
}

/** Lista de gastos: búsqueda en descripción o categoría, más recientes primero (L1578–1580). */
export function filtrarGastos(gastos, termino) {
  const t = String(termino || '').trim().toLowerCase();
  return gastos.filter((g) => contiene(g.descripcion, t) || contiene(g.categoria, t))
    .sort((a, b) => compararTexto(b.fecha, a.fecha));
}

// Clientes (formulario y lista, L624–643, L1968–1981).
import { contiene } from './text.js';
import { num, redondearDinero } from './numbers.js';
import { saldoVenta } from './payments.js';
import { esAnulada, pagadoPorMedio } from './sales-rules.js';
import { abonosConAnticipo, totalPendiente } from './orders-rules.js';

/** Guarda un cliente desde su formulario. Nombre obligatorio (RG-06). */
export function guardarCliente(anterior, { nombre, telefono, email, direccion }, { nuevoId }) {
  const n = String(nombre || '').trim();
  if (!n) return { ok: false, campo: 'nombre' };
  return { ok: true, cliente: { id: anterior ? anterior.id : nuevoId(), nombre: n, telefono: String(telefono || '').trim(), email: String(email || '').trim(), direccion: String(direccion || '').trim() } };
}

/** Búsqueda por nombre, en el orden en que se registraron (L626). */
export function filtrarClientes(clientes, termino) {
  const t = String(termino || '').trim().toLowerCase();
  return clientes.filter((c) => contiene(c.nombre, t));
}

// ----- Historial comercial del cliente (Etapa 4, RF-N13) -----

/** Día local (AAAA-MM-DD) de una marca de tiempo en milisegundos; '' si no es una marca válida. */
function diaDeMarca(ts) {
  const n = Number(ts);
  if (!(n > 1e11)) return '';
  const d = new Date(n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const NOMBRE_PENDIENTE = { pedido: 'Pedido', encargo: 'Encargo', apartado: 'Apartado' };
const ESTADO_PENDIENTE = { pendiente: 'en curso', entregado: 'entregado', cancelado: 'cancelado' };

/**
 * Todo lo que el cliente ha hecho con el negocio, a partir de los registros que ya existen (no guarda nada nuevo):
 * un resumen y la lista de movimientos del más reciente al más antiguo.
 * - compras: ventas no anuladas; comprado: su total menos lo devuelto; pagado: lo que entró menos lo reembolsado.
 * - movimientos: compra, abono a crédito, devolución, anulación, pendiente y abono a un pendiente.
 * @returns {{ resumen: Object, movimientos: Array<{ tipo, fecha, titulo, detalle, monto, ventaId?, pendienteId? }> }}
 */
export function historialCliente(clienteId, { ventas = [], pedidos = [] }, { hoy, impuestoPct = 0 } = {}) {
  const suyas = ventas.filter((v) => v.clienteId === clienteId);
  const activas = suyas.filter((v) => !esAnulada(v));
  const reembolsado = (v) => (v.devoluciones || []).reduce((s, d) => s + num((d.reembolso || {}).efectivo) + num((d.reembolso || {}).tarjeta), 0);
  const devueltoDe = (v) => (v.devoluciones || []).reduce((s, d) => s + num(d.valor), 0);
  const pagadoDe = (v) => { const p = pagadoPorMedio(v); return p.efectivo + p.tarjeta; };
  const suyos = pedidos.filter((p) => p.clienteId === clienteId);
  const resumen = {
    compras: activas.length,
    comprado: redondearDinero(activas.reduce((s, v) => s + num(v.total) - devueltoDe(v), 0)),
    pagado: redondearDinero(activas.reduce((s, v) => s + pagadoDe(v) - reembolsado(v), 0)),
    deuda: redondearDinero(activas.reduce((s, v) => s + saldoVenta(v), 0)),
    devuelto: redondearDinero(activas.reduce((s, v) => s + devueltoDe(v), 0)),
    anuladas: suyas.length - activas.length,
    ultimaCompra: activas.reduce((m, v) => (v.fecha > m ? v.fecha : m), ''),
    pendientesActivos: suyos.filter((p) => p.estado === 'pendiente').length,
    pendientesEntregados: suyos.filter((p) => p.estado === 'entregado').length,
  };
  const movs = [];
  for (const v of suyas) {
    const articulos = (v.items || []).map((it) => `${it.cantidad} × ${it.nombre}`).join(', ');
    movs.push({ tipo: 'venta', fecha: v.fecha, orden: num(v.creadoTs), titulo: v.fiado ? 'Compra a crédito' : 'Compra', detalle: articulos, monto: num(v.total), ventaId: v.id, folio: v.folio || null });
    if (v.fiado) for (const a of v.abonos || []) movs.push({ tipo: 'abono', fecha: a.fecha, orden: num(v.creadoTs) + 0.1, titulo: 'Abono a crédito', detalle: a.nota || '', metodo: a.metodo || '', monto: num(a.monto), ventaId: v.id });
    for (const d of v.devoluciones || []) movs.push({ tipo: 'devolucion', fecha: d.fecha, orden: num(v.creadoTs) + 0.2, titulo: 'Devolución', detalle: [(d.lineas || []).map((l) => `${l.cantidad} × ${l.nombre}`).join(', '), d.motivo].filter(Boolean).join(' · '), monto: -num(d.valor), ventaId: v.id });
    if (esAnulada(v)) movs.push({ tipo: 'anulacion', fecha: (v.anulacion || {}).fecha || v.fecha, orden: num(v.creadoTs) + 0.3, titulo: 'Venta anulada', detalle: (v.anulacion || {}).motivo || '', monto: -num(v.total), ventaId: v.id });
  }
  for (const p of suyos) {
    const pagos = abonosConAnticipo(p, hoy);
    // Un pendiente no guarda fecha de creación: el anticipo, el primer pago o el día de su marca de tiempo.
    const fecha = p.fechaAnticipo || (pagos[0] || {}).fecha || diaDeMarca(p.creadoTs) || p.fechaEntrega || '';
    movs.push({ tipo: 'pendiente', fecha, orden: num(p.creadoTs), titulo: `${NOMBRE_PENDIENTE[p.tipo] || 'Pendiente'} ${ESTADO_PENDIENTE[p.estado] || ''}`.trim(), detalle: (p.items || []).map((it) => `${it.cantidad} × ${it.nombre}`).join(', '), monto: totalPendiente(p, impuestoPct), pendienteId: p.id });
    pagos.forEach((a, i) => movs.push({ tipo: 'abono-pendiente', fecha: a.fecha, orden: num(p.creadoTs) + 0.1 + i / 1000, titulo: i === 0 && p.tipo !== 'apartado' ? 'Anticipo' : 'Abono', detalle: `${NOMBRE_PENDIENTE[p.tipo] || 'Pendiente'}`, metodo: a.metodo || '', monto: num(a.monto), pendienteId: p.id }));
  }
  movs.sort((a, b) => (a.fecha === b.fecha ? b.orden - a.orden : a.fecha < b.fecha ? 1 : -1));
  return { resumen, movimientos: movs.map(({ orden, ...m }) => m) };
}

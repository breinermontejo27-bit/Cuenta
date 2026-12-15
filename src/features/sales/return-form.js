// Devolver productos de una venta (Etapa 4, RF-N10): elegir cuántas unidades de cada producto se devuelven, ver
// cuánto vale, cuánto baja la deuda y cuánto dinero sale hoy (y por qué medio), y confirmar con un motivo.
// Hoja con nombre 'venta:devolver' (también la piden el detalle de la venta y la factura).

import { totalPorMedio } from '../../business/medios.js';
import { registro } from '../../operations/consultas.js';
import { devolverVenta } from '../../operations/sales.js';
import { cerrarTodasLasHojas } from '../../core/navigation.js';
import { html, montar } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { acciones, campo, valor } from '../../ui/components/fields.js';
import { tarjetaLineas } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { pendientesDeDevolver, valorarDevolucion, repartirDevolucion } from '../../business/returns-rules.js';
import { saldoVenta } from '../../business/payments.js';
import { esAnulada } from '../../business/sales-rules.js';

export function abrirDevolucion(ventaId) {
  const v = registro('ventas', ventaId);
  if (!v || esAnulada(v)) return;
  const pend = pendientesDeDevolver(v);
  const capa = abrirHoja({
    titulo: 'Devolver productos',
    paso: `${v.clienteNombre} · ${dinero(v.total)} · ${fecha(v.fecha)}`,
    cuerpo: html`
      <p class="nota">Marca cuántas unidades devuelve el cliente. Vuelven al inventario; si la venta es a crédito, primero baja lo que debe, y el resto del dinero se le devuelve hoy por el mismo medio con que pagó. Los días anteriores no cambian.</p>
      ${v.items.map((it, i) => (pend[i] > 0
        ? campo({ id: `dv_${i}`, etiqueta: `${it.nombre} · vendidas ${it.cantidad}${pend[i] < it.cantidad ? `, quedan ${pend[i]}` : ''}`, tipo: 'number', valor: '', placeholder: '0' })
        : html`<p class="nota">${it.nombre}: ya se devolvieron todas.</p>`))}
      <div class="campo" data-campo="devolucionCantidad"><span class="mensaje" id="devolucionCantidad-error" hidden></span></div>
      <div data-zona="resumen"></div>
      ${campo({ id: 'motivoDevolucion', etiqueta: 'Motivo de la devolución', placeholder: 'Ej. la talla no le quedó' })}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Devolver', accion: 'devolver', tipo: 'peligro' }]),
  });
  const el = capa.elemento;
  const lineas = () => v.items.map((_, i) => ({ indice: i, cantidad: Number(valor(el, `dv_${i}`)) || 0 })).filter((l) => l.cantidad > 0);
  const resumen = () => {
    const ls = lineas();
    const zona = el.querySelector('[data-zona="resumen"]');
    if (!ls.length || ls.some((l) => l.cantidad > pend[l.indice] || !Number.isInteger(l.cantidad))) { montar(zona, html``); return; }
    const { valor: total } = valorarDevolucion(v, ls);
    const { aDeuda, reembolso } = repartirDevolucion(v, total, saldoVenta(v));
    montar(zona, tarjetaLineas([
      ['Valor de lo devuelto', dinero(total), 'fuerte'],
      aDeuda > 0 ? ['Baja la deuda', dinero(aDeuda)] : null,
      reembolso.efectivo > 0 ? ['Se devuelve en efectivo hoy', dinero(reembolso.efectivo)] : null,
      reembolso.tarjeta > 0 ? ['Se devuelve a tarjeta hoy', dinero(reembolso.tarjeta)] : null,
      reembolso.transferencia > 0 ? ['Se devuelve por transferencia hoy', dinero(reembolso.transferencia)] : null,
    ]));
  };
  el.querySelectorAll('input[id^="dv_"]').forEach((x) => x.addEventListener('input', resumen));
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="devolver"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => devolverVenta(v.id, { lineas: lineas(), motivo: valor(el, 'motivoDevolucion') }));
    if (!r.ok) return;
    const d = r.valor.devolucion;
    const sale = totalPorMedio(d.reembolso);
    await cerrarTodasLasHojas();
    notificar(`Devolución registrada. Las unidades volvieron al inventario${sale > 0 ? ` y salen ${dinero(sale)} de la caja de hoy` : ''}${d.aDeuda > 0 ? `; la deuda bajó ${dinero(d.aDeuda)}` : ''}.`, { tipo: 'exito', duracion: 7000 });
  });
}

// Detalle de una compra a proveedor (Etapa 6, bloque 3): líneas con lo recibido y lo que falta, pagos y saldo;
// registrar un pago (total o parcial) y recibir lo que llegó (total o parcial).

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { pedirHoja } from '../../core/navigation.js';
import { html } from '../../ui/html.js';
import { dinero, fecha, MEDIOS, OPCIONES_MEDIO } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton, botonTexto, interruptor } from '../../ui/components/fields.js';
import { segmentos, conectarSegmentos } from '../../ui/components/segmented.js';
import { lineas, seccion, nota, tarjetaLineas } from '../../ui/components/cards.js';
import { insignia } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';
import { pagarCompra, recibirCompra } from '../../operations/suppliers.js';
import { saldoCompra, pagosDeCompra, estadoRecepcion, pendienteLinea, valorLinea } from '../../business/suppliers-rules.js';

const gramos = (n) => (Number(n) || 0).toLocaleString('es', { maximumFractionDigits: 3 }) + ' g';
export const RECEPCION = { recibida: ['pagado', 'Recibida'], parcial: ['aviso', 'Llegó una parte'], pendiente: ['aviso', 'Por recibir'] };
export const PAGO = { pagada: ['pagado', 'Pagada'], parcial: ['aviso', 'Pago parcial'], pendiente: ['deuda', 'Sin pagar'] };

function textoLinea(l) {
  if (l.tipo === 'material') return `${l.nombre} · ${gramos(l.pesoNeto)} · ley ${l.leyDeclarada}${l.descripcion ? ' · ' + l.descripcion : ''}`;
  return `${l.cantidad} × ${l.nombre} a ${dinero(l.costoUnitario)}`;
}
function estadoLinea(l, lotes) {
  if (l.tipo === 'material') { const lote = l.loteId && lotes.find((x) => x.id === l.loteId); return l.loteId ? `Recibido · lote ${lote ? lote.codigo : ''}` : 'Por recibir'; }
  const falta = pendienteLinea(l);
  return falta ? `Llegaron ${l.recibido || 0} · faltan ${falta}` : 'Recibido completo';
}

/** Detalle de la compra. */
export function abrirDetalleCompra({ id }) {
  const c = listar('compras').find((x) => x.id === id);
  if (!c) return;
  const gastos = listar('gastos');
  const lotes = listar('lotes');
  const s = saldoCompra(c, gastos);
  const pagos = pagosDeCompra(c.id, gastos);
  const rec = estadoRecepcion(c);
  const capa = abrirHoja({
    titulo: `Compra Nº ${c.numero}`,
    paso: `${c.proveedorNombre} · ${fecha(c.fecha)}`,
    cuerpo: html`
      <p>${insignia(...RECEPCION[rec])} ${insignia(...PAGO[s.estado])}</p>
      ${tarjetaLineas([['Total', dinero(c.total), 'fuerte'], ['Pagado', dinero(s.pagado), '', 'pos'], ['Falta por pagar', dinero(s.saldo), 'fuerte', s.saldo > 0 ? 'neg' : 'pos']])}
      ${seccion('Líneas', html`<div data-zona="lineas-compra">${tarjetaLineas(c.lineas.map((l) => [html`<span class="linea-titulo">${textoLinea(l)}</span><span class="linea-sub">${estadoLinea(l, lotes)}</span>`, dinero(valorLinea(l))]))}</div>`)}
      ${seccion('Pagos', pagos.length ? tarjetaLineas(pagos.map((g) => [`${fecha(g.fecha)} · ${MEDIOS[g.metodo] || 'Efectivo'}`, dinero(g.monto)])) : nota('Aún no hay pagos.'))}
      ${pagos.length ? nota('Cada pago es un gasto de compra (sale de la caja por su medio). Si uno quedó mal, corrígelo o elimínalo en Gastos.') : ''}
      ${c.notas ? nota(`Notas: ${c.notas}`) : ''}
      ${s.saldo > 0 ? boton({ texto: 'Registrar pago', accion: 'pagar', bloque: true }) : ''}
      ${rec !== 'recibida' ? boton({ texto: 'Recibir mercancía', accion: 'recibir', bloque: true }) : ''}`,
    pie: acciones([{ texto: 'Cerrar', accion: 'cerrar' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cerrar"]').addEventListener('click', capa.cerrar);
  const volver = () => pedirHoja('compra:detalle', { id: c.id });
  const pagar = el.querySelector('[data-accion="pagar"]');
  if (pagar) pagar.addEventListener('click', async () => { await capa.cerrar(); abrirPagoCompra(c.id, volver); });
  const recibir = el.querySelector('[data-accion="recibir"]');
  if (recibir) recibir.addEventListener('click', async () => { await capa.cerrar(); abrirRecepcion(c.id, volver); });
}

/** Pago a una compra: monto (hasta el saldo), medio y fecha. */
export function abrirPagoCompra(compraId, alVolver) {
  const c = listar('compras').find((x) => x.id === compraId);
  if (!c) return;
  const { saldo } = saldoCompra(c, listar('gastos'));
  const volver = async () => { await capa.cerrar(); if (alVolver) alVolver(); };
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Pago al proveedor',
    paso: `Compra Nº ${c.numero} · ${c.proveedorNombre}`,
    cuerpo: html`
      ${tarjetaLineas([['Falta por pagar', dinero(saldo), 'fuerte', 'neg']])}
      ${filaCampos(campo({ id: 'pg_montoPago', etiqueta: 'Monto', tipo: 'number', dinero: true, placeholder: '0' }), campo({ id: 'pg_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() }))}
      ${botonTexto(`Pagar todo (${dinero(saldo)})`, 'todo')}
      <div class="campo"><span class="etiqueta-campo">Medio</span>${segmentos('medio-pago-compra', OPCIONES_MEDIO, 'efectivo')}</div>`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Registrar pago', accion: 'guardar', tipo: 'primario' }]),
    alAtras: alVolver ? volver : null,
  });
  const el = capa.elemento;
  const medio = conectarSegmentos(el, 'medio-pago-compra');
  el.querySelector('[data-accion="volver"]').addEventListener('click', volver);
  el.querySelector('[data-accion="todo"]').addEventListener('click', () => { el.querySelector('#pg_montoPago').value = String(saldo); });
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => pagarCompra(c.id, { monto: valor(el, 'pg_montoPago'), metodo: medio() || 'efectivo', fecha: valor(el, 'pg_fecha') }));
    if (r.ok) { notificar(`Pago de ${dinero(r.valor.monto)} registrado.`, { tipo: 'exito' }); await volver(); }
  });
}

/** Recepción: unidades que llegaron de cada producto (por defecto, todo lo que falta) y material completo. */
export function abrirRecepcion(compraId, alVolver) {
  const c = listar('compras').find((x) => x.id === compraId);
  if (!c) return;
  const pendientes = c.lineas.map((l, i) => ({ l, i })).filter(({ l }) => pendienteLinea(l) > 0);
  const volver = async () => { await capa.cerrar(); if (alVolver) alVolver(); };
  const capa = abrirHoja({
    titulo: 'Recibir mercancía',
    paso: `Compra Nº ${c.numero} · ${c.proveedorNombre}`,
    cuerpo: html`
      ${nota('Al recibir sube el stock de los productos (el costo se promedia como en toda compra) y el material entra como un lote.')}
      ${pendientes.map(({ l, i }) => (l.tipo === 'material'
        ? html`<div class="tarjeta">${lineas([[textoLinea(l), dinero(l.costo)]])}${interruptor(`ln${i}_material`, 'Llegó', true)}</div>`
        : campo({ id: `ln${i}_cantidadRecibida`, etiqueta: `${l.nombre} · faltan ${pendienteLinea(l)}`, tipo: 'number', valor: pendienteLinea(l), ayuda: 'Unidades que llegaron ahora.' })))}
      ${campo({ id: 'rc_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() })}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Recibir', accion: 'guardar', tipo: 'primario' }]),
    alAtras: alVolver ? volver : null,
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="volver"]').addEventListener('click', volver);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const cantidades = {};
    for (const { l, i } of pendientes) cantidades[l.id] = l.tipo === 'material' ? valor(el, `ln${i}_material`) : (valor(el, `ln${i}_cantidadRecibida`) === '' ? 0 : Number(valor(el, `ln${i}_cantidadRecibida`)));
    const r = await operar(el, e.currentTarget, () => recibirCompra(c.id, cantidades, valor(el, 'rc_fecha')));
    if (r.ok) { notificar(estadoRecepcion(r.valor) === 'recibida' ? 'Compra recibida completa.' : 'Recepción registrada. Falta una parte.', { tipo: 'exito' }); await volver(); }
  });
}

// Órdenes de trabajo (Etapa 6, bloque 4; D-68): crear, entregar material al taller (sale del lote), devolver lo que
// sobró, terminar (la pieza entra al inventario con su costo; la mano de obra pagada sale de la caja) o cancelar
// (el material vuelve a sus lotes).

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { pedirHoja } from '../../core/navigation.js';
import { html } from '../../ui/html.js';
import { dinero, fecha, OPCIONES_MEDIO } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton, botonTexto, interruptor } from '../../ui/components/fields.js';
import { segmentos, conectarSegmentos } from '../../ui/components/segmented.js';
import { lineas, seccion, nota, tarjetaLineas } from '../../ui/components/cards.js';
import { insignia } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';
import { crearOrden, entregarMaterial, devolverMaterial, cancelarOrden, terminarOrden } from '../../operations/fabrication.js';
import { pesoEnOrden } from '../../business/fabrication-rules.js';
import { gramos } from './lot-forms.js';
import { opcionesLotes } from './transform-form.js';

export const ESTADO_ORDEN = { abierta: ['aviso', 'En el taller'], terminada: ['pagado', 'Terminada'], cancelada: ['neutra', 'Cancelada'] };

/** Orden nueva: descripción, fecha y notas. Al crearla se abre su detalle para entregar material. */
export function abrirNuevaOrden() {
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Nueva orden de trabajo',
    paso: 'Una pieza que se fabrica o se repara en el taller',
    cuerpo: html`
      ${campo({ id: 'ot_descripcionOrden', etiqueta: 'Pieza o trabajo', placeholder: 'Ej. Anillo de compromiso talla 7' })}
      ${campo({ id: 'ot_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() })}
      ${campo({ id: 'ot_notas', etiqueta: 'Notas', tipo: 'textarea', placeholder: 'Ej. joyero, medidas, cliente' })}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Crear orden', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => crearOrden({ descripcion: valor(el, 'ot_descripcionOrden'), fecha: valor(el, 'ot_fecha'), notas: valor(el, 'ot_notas') }));
    if (r.ok) { await capa.cerrar(); notificar(`Orden Nº ${r.valor.numero} creada.`, { tipo: 'exito' }); pedirHoja('orden:ver', { id: r.valor.id }); }
  });
}

/** Detalle de la orden, con sus acciones según el estado. */
export function abrirOrden({ id }) {
  const o = listar('ordenesTrabajo').find((x) => x.id === id);
  if (!o) return;
  const lotes = new Map(listar('lotes').map((l) => [l.id, l]));
  const prod = o.productoId ? listar('inventario').find((p) => p.id === o.productoId) : null;
  const abierta = o.estado === 'abierta';
  const material = (o.consumos || []).reduce((s, c) => s + Number(c.costo || 0), 0);
  const capa = abrirHoja({
    titulo: `Orden Nº ${o.numero}`,
    paso: `${o.descripcion} · ${fecha(o.fecha)}`,
    cuerpo: html`
      <p>${insignia(...ESTADO_ORDEN[o.estado])}</p>
      ${tarjetaLineas([
        ['Material entregado', `${gramos(pesoEnOrden(o))} · ${dinero(material)}`],
        o.estado === 'terminada' ? ['Mano de obra', `${dinero(o.manoObra)}${o.manoObra > 0 ? (o.manoObraPagada ? ' · pagada' : ' · propia') : ''}`] : null,
        ['Costo de la pieza', dinero(o.estado === 'terminada' ? o.costo : material), 'fuerte'],
        o.estado === 'terminada' && o.pesoFinal !== null && o.pesoFinal !== undefined ? ['Peso final / merma', `${gramos(o.pesoFinal)} / ${gramos(o.merma)}`] : null,
        prod ? ['Producto', `${prod.nombre}${o.cantidad > 1 ? ` × ${o.cantidad}` : ''}`] : null,
        o.estado === 'cancelada' && o.cancelacion ? ['Motivo', o.cancelacion.motivo] : null,
      ])}
      ${(o.consumos || []).length ? seccion('Material en la orden', html`${(o.consumos || []).map((c) => { const l = lotes.get(c.loteId); return html`<div class="tarjeta">${lineas([[`${l ? l.codigo : 'Lote'} · ${fecha(c.fecha)}`, `${gramos(c.peso)} · ${dinero(c.costo)}`]])}${abierta ? botonTexto('Devolver lo que sobró', `devolver-${c.id}`) : ''}</div>`; })}`) : ''}
      ${abierta ? html`<section class="seccion" data-zona="entregar"><h3 class="seccion-titulo">Entregar material al taller</h3>
        ${opcionesLotes().length ? html`${filaCampos(campo({ id: 'oe_lote', etiqueta: 'Lote', tipo: 'select', opciones: opcionesLotes() }), campo({ id: 'oe_peso', etiqueta: 'Gramos', tipo: 'number', modo: 'decimal', placeholder: '0' }))}
          ${boton({ texto: 'Entregar', accion: 'entregar', bloque: true })}` : nota('No hay lotes con metal. Compra material en Materiales.')}</section>` : ''}
      ${o.notas ? nota(`Notas: ${o.notas}`) : ''}
      ${abierta ? boton({ texto: 'Terminar orden', accion: 'terminar', tipo: 'primario', bloque: true }) : ''}
      ${abierta ? botonTexto('Cancelar orden', 'cancelar-orden', true) : ''}`,
    pie: acciones([{ texto: 'Cerrar', accion: 'cerrar' }]),
  });
  const el = capa.elemento;
  const otraVez = async () => { await capa.cerrar(); abrirOrden({ id }); };
  el.querySelector('[data-accion="cerrar"]').addEventListener('click', capa.cerrar);
  const ent = el.querySelector('[data-accion="entregar"]');
  if (ent) ent.addEventListener('click', async () => {
    const r = await operar(el, ent, () => entregarMaterial(o.id, { loteId: valor(el, 'oe_lote'), peso: valor(el, 'oe_peso') }));
    if (r.ok) { notificar('Material entregado al taller.', { tipo: 'exito' }); await otraVez(); }
  });
  (o.consumos || []).forEach((c) => {
    const b = el.querySelector(`[data-accion="devolver-${c.id}"]`);
    if (b) b.addEventListener('click', async () => { await capa.cerrar(); abrirDevolucionMaterial(o.id, c.id, () => abrirOrden({ id })); });
  });
  const ter = el.querySelector('[data-accion="terminar"]');
  if (ter) ter.addEventListener('click', async () => { await capa.cerrar(); abrirTerminarOrden(o.id); });
  const can = el.querySelector('[data-accion="cancelar-orden"]');
  if (can) can.addEventListener('click', async () => { await capa.cerrar(); abrirCancelarOrden(o.id); });
}

function abrirDevolucionMaterial(ordenId, consumoId, alVolver) {
  const o = listar('ordenesTrabajo').find((x) => x.id === ordenId);
  const c = o && (o.consumos || []).find((x) => x.id === consumoId);
  if (!c) return;
  const volver = async () => { await capa.cerrar(); if (alVolver) alVolver(); };
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Devolver material',
    paso: `Orden Nº ${o.numero} · se entregaron ${gramos(c.peso)}`,
    cuerpo: html`${campo({ id: 'dv_pesoDevuelto', etiqueta: 'Gramos que vuelven al lote', tipo: 'number', modo: 'decimal', valor: c.peso })}
      ${nota('Vuelven al mismo lote con su costo; la orden baja en peso y en costo.')}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Devolver', accion: 'guardar', tipo: 'primario' }]),
    alAtras: volver,
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="volver"]').addEventListener('click', volver);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => devolverMaterial(ordenId, consumoId, { peso: valor(el, 'dv_pesoDevuelto') }));
    if (r.ok) { notificar('Material devuelto al lote.', { tipo: 'exito' }); await volver(); }
  });
}

function abrirCancelarOrden(ordenId) {
  const o = listar('ordenesTrabajo').find((x) => x.id === ordenId);
  if (!o) return;
  const volver = async () => { await capa.cerrar(); abrirOrden({ id: ordenId }); };
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: `¿Cancelar la orden Nº ${o.numero}?`,
    paso: o.descripcion,
    cuerpo: html`${campo({ id: 'oc_motivoCancelacion', etiqueta: 'Motivo', placeholder: 'Ej. El cliente desistió' })}
      ${pesoEnOrden(o) > 0 ? nota(`Los ${gramos(pesoEnOrden(o))} entregados vuelven a sus lotes.`) : ''}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Cancelar orden', accion: 'guardar', tipo: 'peligro' }]),
    alAtras: volver,
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="volver"]').addEventListener('click', volver);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => cancelarOrden(ordenId, valor(el, 'oc_motivoCancelacion')));
    if (r.ok) { notificar('Orden cancelada; el material volvió a sus lotes.'); await volver(); }
  });
}

/** Terminar: mano de obra (y si se pagó), producto existente o nuevo, cantidad, peso final opcional. */
export function abrirTerminarOrden(ordenId) {
  const o = listar('ordenesTrabajo').find((x) => x.id === ordenId);
  if (!o) return;
  const productos = listar('inventario');
  const material = (o.consumos || []).reduce((s, c) => s + Number(c.costo || 0), 0);
  const volver = async () => { await capa.cerrar(); abrirOrden({ id: ordenId }); };
  const capa = abrirHoja({
    titulo: `Terminar orden Nº ${o.numero}`,
    paso: o.descripcion,
    cuerpo: html`
      ${tarjetaLineas([['Material', dinero(material)], ['Costo de la pieza', '', 'fuerte']])}
      ${campo({ id: 'tt_manoObra', etiqueta: 'Mano de obra', tipo: 'number', dinero: true, placeholder: '0' })}
      ${interruptor('tt_pagada', 'Se le pagó a un joyero (sale de la caja)', false)}
      <div data-zona="medio" hidden><div class="campo"><span class="etiqueta-campo">Medio del pago</span>${segmentos('medio-mano', OPCIONES_MEDIO, 'efectivo')}</div></div>
      <div class="campo"><span class="etiqueta-campo">La pieza entra al inventario como</span>${segmentos('destino-pieza', [['nuevo', 'Producto nuevo'], ['existente', 'Uno que ya existe']], 'nuevo')}</div>
      <div data-zona="nuevo">${filaCampos(campo({ id: 'tt_nombreNuevo', etiqueta: 'Nombre del producto', valor: o.descripcion }), campo({ id: 'tt_precio', etiqueta: 'Precio de venta', tipo: 'number', dinero: true, placeholder: '0' }))}</div>
      <div data-zona="existente" hidden>${productos.length ? campo({ id: 'tt_productoOrden', etiqueta: 'Producto', tipo: 'select', opciones: productos.map((p) => [p.id, p.nombre]) }) : nota('No hay productos: usa «Producto nuevo».')}</div>
      ${filaCampos(campo({ id: 'tt_cantidadPiezas', etiqueta: 'Piezas', tipo: 'number', valor: 1 }), campo({ id: 'tt_pesoFinal', etiqueta: 'Peso final (g, opcional)', tipo: 'number', modo: 'decimal', placeholder: '0' }))}
      ${nota('El costo de la pieza es el material entregado más la mano de obra. Si se pagó a un joyero, ese pago sale de la caja como compra de inventario (no baja la ganancia hasta que la pieza se venda).')}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Terminar', accion: 'guardar', tipo: 'primario' }]),
    alAtras: volver,
  });
  const el = capa.elemento;
  const $ = (s) => el.querySelector(s);
  const total = () => { $('.tarjeta .linea.fuerte dd').textContent = dinero(material + (Number($('#tt_manoObra').value) || 0)); };
  $('#tt_manoObra').addEventListener('input', total);
  $('#tt_pagada').addEventListener('change', () => { $('[data-zona="medio"]').hidden = !$('#tt_pagada').checked; });
  const medio = conectarSegmentos(el, 'medio-mano');
  let destino = 'nuevo';
  conectarSegmentos(el, 'destino-pieza', (v) => { destino = v; $('[data-zona="nuevo"]').hidden = v !== 'nuevo'; $('[data-zona="existente"]').hidden = v !== 'existente'; });
  $('[data-accion="volver"]').addEventListener('click', volver);
  $('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => terminarOrden(ordenId, {
      manoObra: valor(el, 'tt_manoObra'), pagada: valor(el, 'tt_pagada'), metodo: medio() || 'efectivo',
      productoId: destino === 'existente' ? valor(el, 'tt_productoOrden') || '__ninguno__' : null,
      nombreNuevo: valor(el, 'tt_nombreNuevo'), precio: valor(el, 'tt_precio'), cantidad: valor(el, 'tt_cantidadPiezas'), pesoFinal: valor(el, 'tt_pesoFinal'),
    }));
    if (r.ok) { notificar(`Orden terminada: la pieza entró al inventario con costo ${dinero(r.valor.costo)}.`, { tipo: 'exito' }); await volver(); }
  });
  total();
}

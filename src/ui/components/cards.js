// Tarjetas: líneas de detalle, cifra destacada, cuadrícula de cifras y avisos (banners).

import { html, icono } from '../html.js';
import { fecha, dinero } from '../format.js';

/** Etapa 5: una cifra (dinero, número o porcentaje) no se parte en dos renglones ("$" arriba y el número abajo). */
const esCifra = (v) => typeof v === 'string' && /^[-+]?[^\d\s]{0,4}\s?-?[\d.,]+\s?%?$/.test(v.trim());

/** Líneas "concepto · valor". Cada línea: [concepto, valor, clase?] (clase: 'fuerte', 'total'; valorClase en el 4.º). */
export function lineas(filas) {
  return html`<dl class="lineas">${filas.filter(Boolean).map(([a, b, c = '', d = '']) => html`<div class="linea ${c}"><dt>${a}</dt><dd class="${d}${esCifra(b) ? ' cifra-linea' : ''}">${b}</dd></div>`)}</dl>`;
}

/** Tarjeta con líneas. */
export function tarjetaLineas(filas, clase = '') {
  return html`<div class="tarjeta ${clase}">${lineas(filas)}</div>`;
}

/** Cifra principal: { etiqueta, valor, clase ('pos'/'neg'), detalle (HTML o texto) }. */
export function destacada({ etiqueta, valor, clase = '', detalle = '' }) {
  return html`<div class="destacada"><div class="etq">${etiqueta}</div><div class="val ${clase}">${valor}</div>${detalle ? html`<div class="sub">${detalle}</div>` : ''}</div>`;
}

/** Cuadrícula de cifras: [{ etiqueta, valor, clase }]. */
export function cifras(lista) {
  return html`<div class="cifras">${lista.map((c) => html`<div class="tarjeta cifra"><div class="etq">${c.etiqueta}</div><div class="val ${c.clase || ''}">${c.valor}</div></div>`)}</div>`;
}

/** Aviso destacado: tipo 'aviso' | 'error' | 'info'. `accion` agrega data-accion para hacerlo tocable. */
export function banner(tipo, titulo, texto = '', accion = '') {
  const contenido = html`${icono(tipo === 'info' ? 'facturas' : 'alerta')}<div><strong>${titulo}</strong>${texto}</div>`;
  return accion
    ? html`<button type="button" class="banner ${tipo} banner-boton" data-accion="${accion}">${contenido}</button>`
    : html`<div class="banner ${tipo}" role="status">${contenido}</div>`;
}

/** Sección con título. */
export function seccion(titulo, contenido) {
  return html`<section class="seccion"><h3 class="seccion-titulo">${titulo}</h3>${contenido}</section>`;
}

/** Nota pequeña de ayuda. */
export function nota(texto) {
  return html`<p class="nota">${texto}</p>`;
}

/** Aviso de venta anulada (Etapa 3): cuándo y por qué. Vacío si el registro no está anulado. */
export function avisoAnulada(registro) {
  if (!registro || registro.estadoRegistro !== 'anulado') return '';
  const a = registro.anulacion || {};
  return banner('error', `Venta anulada el ${fecha(a.fecha)}`, a.motivo ? ` · ${a.motivo}` : '');
}

/** Lista de devoluciones ya hechas de una venta (para el detalle y la factura). */
export function listaDevoluciones(v) {
  const ds = v.devoluciones || [];
  if (!ds.length) return '';
  return html`<section class="seccion" data-zona="devoluciones"><h3 class="seccion-titulo">Devoluciones</h3>
    ${ds.map((d) => tarjetaLineas([
      [html`<span class="linea-titulo">${fecha(d.fecha)} · ${d.lineas.map((l) => `${l.cantidad} × ${l.nombre}`).join(', ')}</span><span class="linea-sub">${d.motivo}</span>`, '-' + dinero(d.valor), 'fuerte'],
      d.aDeuda > 0 ? ['Bajó la deuda', dinero(d.aDeuda)] : null,
      d.reembolso.efectivo > 0 ? ['Devuelto en efectivo', dinero(d.reembolso.efectivo)] : null,
      d.reembolso.tarjeta > 0 ? ['Devuelto a tarjeta', dinero(d.reembolso.tarjeta)] : null,
      d.reembolso.transferencia > 0 ? ['Devuelto por transferencia', dinero(d.reembolso.transferencia)] : null,
    ]))}</section>`;
}

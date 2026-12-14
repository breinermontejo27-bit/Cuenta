// Ficha técnica y constancia de garantía de una joya vendida (dic-2026). Documento complementario: no reemplaza la
// factura ni el comprobante. Usa SOLO la copia de las características guardada en la venta (item.joya), nunca el
// producto actual del inventario: si el producto se edita después, la ficha de una venta anterior no cambia.
// Se ve, imprime, descarga y comparte con el mismo visor, pdf.js e impresión de la factura y el estado de resultados.

import { obtenerAjustes } from '../../core/state.js';
import { listar } from '../../operations/consultas.js';
import { informarError } from '../../core/errors.js';
import { html, imagenSegura } from '../../ui/html.js';
import { fecha, iniciales, numeroDocumento } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, acciones, botonTexto, valor } from '../../ui/components/fields.js';
import { nota } from '../../ui/components/cards.js';
import { conectarVisor, colorDocumento } from '../../ui/components/document-viewer.js';
import { piezasConFicha, numeroFicha, lineasGarantia, CAMPOS_GARANTIA } from '../../business/invoicing.js';
import { nombreTipoJoya, valorJoya, campoPertinente, ETIQUETAS_JOYERIA } from '../../business/inventory-rules.js';
import { crearPdf, compartirArchivo, descargar } from '../../operations/documentos.js';

/** Ventana previa: elegir la pieza (si hay varias) y revisar los textos de garantía de esta ficha. */
export function abrirFicha(ventaId) {
  const v = listar('ventas').find((x) => x.id === ventaId);
  if (!v) return;
  const piezas = piezasConFicha(v);
  if (!piezas.length) { notificar('Esta venta no tiene joyas con características técnicas guardadas.'); return; }
  const aj = obtenerAjustes();
  const capa = abrirHoja({
    titulo: 'Ficha técnica y garantía',
    paso: `${v.clienteNombre} · ${fecha(v.fecha)}`,
    cuerpo: html`
      ${piezas.length > 1
        ? campo({ id: 'ft_pieza', etiqueta: 'Pieza', tipo: 'select', valor: piezas[0].indice, opciones: piezas.map(({ item, indice }) => [indice, `${item.nombre}${nombreTipoJoya(item.joya) ? ' · ' + nombreTipoJoya(item.joya) : ''}`]) })
        : html`<div class="tarjeta er-periodo"><div class="linea"><dt>Pieza</dt><dd>${piezas[0].item.nombre}</dd></div><div class="linea"><dt>Ficha Nº</dt><dd>${numeroFicha(v, piezas[0].indice)}</dd></div></div>`}
      <h3 class="seccion-titulo">Garantía de esta ficha</h3>
      ${nota('Vienen de Ajustes › Garantía. Lo que cambies aquí solo se usa en esta ficha. Lo que quede vacío no aparece.')}
      ${CAMPOS_GARANTIA.map(([clave, etiqueta, ejemplo]) => campo({ id: 'ft_' + clave, etiqueta, tipo: clave === 'garantiaPlazo' ? 'text' : 'textarea', filas: 3, valor: aj[clave] || '', placeholder: ejemplo }))}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Ver ficha', accion: 'ver', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="ver"]').addEventListener('click', async () => {
    const indice = piezas.length > 1 ? Number(valor(el, 'ft_pieza')) : piezas[0].indice;
    const garantia = Object.fromEntries(CAMPOS_GARANTIA.map(([clave]) => [clave, valor(el, 'ft_' + clave).trim()]));
    await capa.cerrar();
    verFicha(v, indice, garantia);
  });
}

/** Ficha generada, con Imprimir, Descargar PDF y Compartir PDF. */
export function verFicha(v, indice, garantia) {
  const aj = obtenerAjustes();
  const numero = numeroFicha(v, indice);
  const capa = abrirHoja({
    titulo: 'Ficha técnica y garantía',
    paso: `Ficha ${numero} · ${v.items[indice].nombre}`,
    cuerpo: html`
      <div id="zonaImpresion" class="visor-doc"><div class="escala-doc">${documentoFicha(v, indice, garantia, aj)}</div></div>
      <div class="acciones-doc">${botonTexto('Ver a tamaño real', 'ampliar')}</div>`,
    pie: html`<div class="acciones-er">${acciones([{ texto: 'Imprimir', accion: 'imprimir', icono: 'imprimir' }, { texto: 'Descargar PDF', accion: 'descargar' }, { texto: 'Compartir PDF', accion: 'compartir', tipo: 'primario', icono: 'compartir' }])}</div>`,
  });
  const el = capa.elemento;
  colorDocumento(el, aj.colorFactura);
  conectarVisor(el);
  const nombre = `Ficha-tecnica-${numero}.pdf`;
  el.querySelector('[data-accion="imprimir"]').addEventListener('click', () => window.print());
  el.querySelector('[data-accion="descargar"]').addEventListener('click', (ev) => conPdf(ev.currentTarget, v, indice, garantia, aj, async (blob) => {
    descargar(blob, nombre, 'application/pdf');
    notificar('Se descargó la ficha técnica. Revisa la carpeta de Descargas.', { tipo: 'exito' });
  }));
  el.querySelector('[data-accion="compartir"]').addEventListener('click', (ev) => conPdf(ev.currentTarget, v, indice, garantia, aj, async (blob) => {
    if (await compartirArchivo(blob, nombre, `Ficha técnica ${numero} · ${aj.nombre}`)) return;
    descargar(blob, nombre, 'application/pdf');
    notificar('Este teléfono no permite compartir archivos desde aquí: se descargó el PDF para que lo envíes.', { tipo: 'exito', duracion: 7000 });
  }));
}

/** Arma el PDF fuera de pantalla y se lo pasa a `usar`. */
async function conPdf(boton, v, indice, garantia, aj, usar) {
  const texto = boton.textContent;
  boton.disabled = true; boton.textContent = 'Preparando PDF…';
  const nodo = document.createElement('div');
  nodo.className = 'documento-pdf';
  try {
    nodo.insertAdjacentHTML('beforeend', documentoFicha(v, indice, garantia, aj).texto);
    colorDocumento(nodo, aj.colorFactura);
    document.body.appendChild(nodo);
    const blob = await crearPdf(nodo);
    nodo.remove();
    await usar(blob);
  } catch (err) {
    nodo.remove();
    if (!(err && err.name === 'AbortError')) informarError(new Error('No pude preparar el PDF. ' + ((err && err.message) || 'Intenta de nuevo.')), 'pdf');
  } finally {
    boton.disabled = false; boton.textContent = texto;
  }
}

/** Declarado y verificado, siempre por separado. Sin dato verificado se dice "Sin verificar". */
function declaradoVerificado(declarado, verificado) {
  if (!declarado && !verificado) return '';
  return html`<span class="ft-par"><span><em>Declarado</em> ${declarado || 'No informado'}</span><span><em>Verificado</em> ${verificado || html`<span class="ft-sin">Sin verificar</span>`}</span></span>`;
}

/** El documento (una hoja). Solo usa la copia guardada en la venta (`item.joya`). */
export function documentoFicha(v, indice, garantia, aj) {
  const item = v.items[indice];
  const j = item.joya || {};
  const logo = imagenSegura(aj.logo);
  const foto = imagenSegura(j.foto);
  const metaNegocio = [aj.direccion, aj.telefono, aj.email].filter(Boolean);
  const fila = (etq, val) => (val ? html`<tr><th>${etq}</th><td>${val}</td></tr>` : '');
  const medida = (clave) => (campoPertinente(clave, j.tipoJoya) ? valorJoya(clave, j[clave]) : '');
  const medidas = ['talla', 'longitud', 'anchoMm', 'altoMm', 'diametroMm'].map((c) => [ETIQUETAS_JOYERIA[c].replace(/ \((cm|mm)\)$/, ''), medida(c)]).filter(([, t]) => t);
  const garantiaLineas = lineasGarantia(garantia);
  const material = [j.material, j.colorMetal ? `color ${String(j.colorMetal).toLowerCase()}` : ''].filter(Boolean).join(', ');
  return html`
    <article class="documento ft">
      <div class="doc-cabecera">
        ${logo ? html`<img class="doc-logo" src="${logo}" alt="">` : html`<div class="doc-logo-vacio">${iniciales(aj.nombre)}</div>`}
        <div class="doc-negocio"><div class="doc-nombre">${aj.nombre}</div><div class="doc-meta">${metaNegocio.map((x, i) => html`${i ? html`<br>` : ''}${x}`)}</div></div>
        <div class="ft-numero"><span>Ficha Nº</span><strong>${numeroFicha(v, indice)}</strong></div>
      </div>
      <div class="ft-titulo">Ficha técnica<span>y constancia de garantía</span></div>
      <div class="ft-identificacion">
        <div><span>Fecha de compra</span><strong>${fecha(v.fecha)}</strong></div>
        <div><span>Cliente</span><strong>${v.clienteNombre || '—'}</strong></div>
        <div><span>Pieza</span><strong>${item.nombre}</strong></div>
        <div><span>Comprobante de compra</span><strong>${v.folio ? `Factura Nº ${numeroDocumento(v.folio)}` : 'Venta registrada sin factura'}</strong></div>
        ${item.productoId ? html`<div><span>Referencia interna</span><strong>${item.productoId}</strong></div>` : ''}
        ${item.cantidad > 1 ? html`<div><span>Cantidad</span><strong>${item.cantidad} unidades</strong></div>` : ''}
      </div>
      <div class="ft-seccion">Características de la joya</div>
      <div class="ft-caracteristicas${foto ? ' con-foto' : ''}">
        <table class="ft-tabla"><tbody>
          ${fila('Tipo de pieza', nombreTipoJoya(j))}
          ${fila('Material', material)}
          ${fila('Quilataje', declaradoVerificado(j.quilatajeDeclarado, j.quilatajeVerificado))}
          ${fila('Ley', declaradoVerificado(j.leyDeclarada, j.leyVerificada))}
          ${fila('Peso', valorJoya('peso', j.peso))}
          ${medidas.map(([etq, t]) => fila(etq, t))}
          ${fila('Tejido o diseño', j.tejido)}
          ${fila('Broche', campoPertinente('broche', j.tipoJoya) ? j.broche : '')}
          ${fila('Piedras o detalles', j.piedras)}
          ${fila('Observaciones técnicas', j.observacionesTecnicas)}
        </tbody></table>
        ${foto ? html`<figure class="ft-foto"><img src="${foto}" alt=""><figcaption>Fotografía de referencia</figcaption></figure>` : ''}
      </div>
      <p class="ft-nota">Características registradas al momento de la venta. «Sin verificar» indica que no se registró una verificación del valor.</p>
      <div class="ft-seccion">Garantía</div>
      ${garantiaLineas.length
        ? html`<dl class="ft-garantia">${garantiaLineas.map(([etq, t]) => html`<dt>${etq}</dt><dd>${t.split('\n').map((x, i) => html`${i ? html`<br>` : ''}${x}`)}</dd>`)}</dl>`
        : html`<p class="ft-nota">El establecimiento no definió condiciones de garantía en esta ficha.</p>`}
      <div class="ft-firmas"><div><span></span>Firma del establecimiento</div><div><span></span>Recibí conforme · cliente</div></div>
      <p class="ft-pie">Este documento complementa el comprobante de compra y no lo reemplaza.</p>
    </article>`;
}

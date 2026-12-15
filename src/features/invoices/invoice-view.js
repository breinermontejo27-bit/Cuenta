// Ver factura o comprobante: imprimir, compartir PDF por WhatsApp, editar y anular (L3425–3514, L1247–1264).

import { obtenerAjustes } from '../../core/state.js';
import { listar } from '../../operations/consultas.js';
import { pedirHoja } from '../../core/navigation.js';
import { informarError } from '../../core/errors.js';
import { html } from '../../ui/html.js';
import { dinero, numeroDocumento } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { acciones, botonTexto } from '../../ui/components/fields.js';
import { textoCompartirFactura, piezasConFicha } from '../../business/invoicing.js';
import { saldoVenta } from '../../business/payments.js';
import { crearPdf, compartirArchivo, descargar } from '../../operations/documentos.js';
import { abrirWhatsApp } from '../../operations/contacto.js';
import { documento, aplicarColor } from './invoice-document.js';
import { conectarVisor } from '../../ui/components/document-viewer.js';
import { abrirEdicionFactura } from './invoice-edit.js';
import { esAnulada } from '../../business/sales-rules.js';
import { avisoAnulada, listaDevoluciones } from '../../ui/components/cards.js';
import { pendientesDeDevolver } from '../../business/returns-rules.js';

export function verFactura(ventaId) {
  const v = listar('ventas').find((x) => x.id === ventaId);
  if (v) abrirDocumento(v, { esFactura: true });
}

export function verComprobante(doc) {
  abrirDocumento(doc, { esFactura: false });
}

function abrirDocumento(v, { esFactura }) {
  const capa = abrirHoja({
    titulo: esFactura ? `Factura ${numeroDocumento(v.folio)}` : `Comprobante ${numeroDocumento(v.folio)}`,
    cuerpo: html`
      ${esFactura ? avisoAnulada(v) : ''}
      ${esFactura && esAnulada(v) ? '' : esFactura && saldoVenta(v) > 0 ? html`<button type="button" class="btn btn-primario btn-bloque" data-accion="abonar">Registrar abono · debe ${dinero(saldoVenta(v))}</button>`
        : esFactura && v.fiado && (v.abonos || []).length ? html`<button type="button" class="btn btn-secundario btn-bloque" data-accion="abonar">Ver o corregir abonos</button>` : ''}
      <div id="zonaImpresion" class="visor-doc"><div class="escala-doc">${documento(v)}</div></div>
      <div class="acciones-doc">${botonTexto('Ver a tamaño real', 'ampliar')}</div>
      ${esFactura ? html`<div class="acciones-texto">${piezasConFicha(v).length ? botonTexto('Ficha técnica y garantía', 'ficha') : ''}${esAnulada(v) ? '' : html`${botonTexto('Editar datos de la factura', 'editar')}${pendientesDeDevolver(v).some((n) => n > 0) ? botonTexto('Devolver productos', 'devolver') : ''}${(v.devoluciones || []).length ? '' : botonTexto('Anular factura', 'anular', true)}`}</div>${listaDevoluciones(v)}` : ''}`,
    pie: html`${acciones([{ texto: 'Imprimir', accion: 'imprimir', icono: 'imprimir' }, { texto: 'Compartir PDF', accion: 'pdf', tipo: 'primario', icono: 'compartir' }])}`,
  });
  const el = capa.elemento;
  aplicarColor(el);
  conectarVisor(el);
  el.querySelector('[data-accion="imprimir"]').addEventListener('click', () => window.print());
  el.querySelector('[data-accion="pdf"]').addEventListener('click', (e) => compartirPdf(v, e.currentTarget));
  const editar = el.querySelector('[data-accion="editar"]');
  if (editar) editar.addEventListener('click', async () => { await capa.cerrar(); abrirEdicionFactura(v.id, () => verFactura(v.id)); });
  const abonar = el.querySelector('[data-accion="abonar"]');
  if (abonar) abonar.addEventListener('click', async () => { await capa.cerrar(); pedirHoja('credito:abono', { ventaId: v.id, alVolver: () => verFactura(v.id) }); });
  const ficha = el.querySelector('[data-accion="ficha"]');
  if (ficha) ficha.addEventListener('click', () => pedirHoja('ficha:abrir', { ventaId: v.id }));
  const anular = el.querySelector('[data-accion="anular"]');
  if (anular) anular.addEventListener('click', () => pedirHoja('venta:anular', { ventaId: v.id }));
  const devolver = el.querySelector('[data-accion="devolver"]');
  if (devolver) devolver.addEventListener('click', () => pedirHoja('venta:devolver', { ventaId: v.id }));
}

/** Genera el PDF y lo comparte; si el teléfono no permite compartir archivos, lo descarga y abre el chat (L3467–3514). */
async function compartirPdf(v, boton) {
  const textoBoton = boton.textContent;
  boton.disabled = true;
  boton.textContent = 'Preparando PDF…';
  const nombre = `${v.tipoDoc || 'Factura'}-${numeroDocumento(v.folio)}.pdf`;
  const texto = textoCompartirFactura(v, obtenerAjustes().nombre, numeroDocumento(v.folio), dinero);
  const nodo = document.createElement('div');
  nodo.className = 'documento-pdf';
  try {
    nodo.insertAdjacentHTML('beforeend', documento(v).texto);
    aplicarColor(nodo);
    document.body.appendChild(nodo);
    const blob = await crearPdf(nodo);
    nodo.remove();
    if (await compartirArchivo(blob, nombre, texto)) return;
    descargar(blob, nombre, 'application/pdf');
    const cli = listar('clientes').find((c) => c.id === v.clienteId);
    notificar('Se descargó el PDF. Ábrelo y compártelo en WhatsApp. Te abrimos el chat del cliente.', { tipo: 'exito', duracion: 7000 });
    abrirWhatsApp(cli ? cli.telefono : v.clienteTelefono, texto);
  } catch (e) {
    nodo.remove();
    if (e && e.name === 'AbortError') return;
    informarError(new Error('No pude preparar el PDF. ' + ((e && e.message) || 'Intenta de nuevo.')), 'pdf');
  } finally {
    boton.disabled = false;
    boton.textContent = textoBoton;
  }
}

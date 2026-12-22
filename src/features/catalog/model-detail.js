// Ficha de un modelo del catálogo: fotos, precio, categoría, etiquetas, descripción y características; producto
// vinculado (pieza) o composición (fabricado). Solo consulta: no vende ni cambia existencias. Quien administra el
// inventario puede editarlo, archivarlo o recuperarlo.

import { listar, registro } from '../../operations/consultas.js';
import { archivarModelo, recuperarModelo, puedeAdministrarCatalogo, puedeVerCostosCatalogo } from '../../operations/catalog.js';
import { html, imagenSegura } from '../../ui/html.js';
import { dinero, iniciales } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { confirmar } from '../../ui/overlays/dialog.js';
import { notificar } from '../../ui/notifications/toast.js';
import { acciones, boton } from '../../ui/components/fields.js';
import { seccion, tarjetaLineas, nota, banner, destacada } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { vistaModelo, NOMBRE_TIPO_MODELO } from '../../business/catalog-rules.js';
import { abrirFormularioModelo } from './model-form.js';

const cantidad = (n) => Number(n).toLocaleString('es', { maximumFractionDigits: 3 });

function fotos(v) {
  if (!v.fotos.length) return html`<div class="ficha-fotos vacia"><span aria-hidden="true">${iniciales(v.nombre)}</span><span class="nota">Sin fotos</span></div>`;
  return html`<div class="ficha-fotos" data-fotos tabindex="0" aria-label="Fotos del modelo">
    ${v.fotos.map((f, i) => html`<img src="${imagenSegura(f)}" alt="${v.nombre}, foto ${i + 1} de ${v.fotos.length}"${i ? html` loading="lazy"` : ''}>`)}
  </div>${v.fotos.length > 1 ? html`<p class="nota ficha-fotos-nota">${v.fotos.length} fotos · desliza para verlas</p>` : ''}`;
}

function existenciasTexto(v) {
  if (v.existencias === null) return 'Sin control de unidades';
  if (v.existencias === 0) return 'Sin unidades en este momento';
  return `${v.existencias} ${v.existencias === 1 ? 'unidad' : 'unidades'} en inventario`;
}

/** Abre la ficha del modelo. */
export function abrirDetalleModelo(id) {
  const m = registro('modelos', id);
  if (!m) { notificar('Ese modelo ya no existe.', { tipo: 'error' }); return; }
  const v = vistaModelo(m, { inventario: listar('inventario'), categorias: listar('categoriasCatalogo') });
  const admin = puedeAdministrarCatalogo();
  const costos = puedeVerCostosCatalogo();
  const p = v.producto;
  const capa = abrirHoja({
    titulo: v.nombre,
    paso: [v.categoriaNombre ? v.categoriaNombre + (v.categoriaArchivada ? ' (archivada)' : '') : 'Sin categoría', v.codigo ? 'Ref. ' + v.codigo : ''].filter(Boolean).join(' · '),
    cuerpo: html`
      ${!v.activo ? banner('aviso', 'Modelo archivado', 'No se muestra en el catálogo. Puedes recuperarlo.') : ''}
      ${v.avisos.map((a) => banner('error', 'Revisa este modelo', a))}
      ${fotos(v)}
      ${destacada({ etiqueta: 'Precio', valor: v.precio === null ? 'Sin precio' : dinero(v.precio), detalle: v.tipo === 'pieza' ? 'Precio actual del producto del inventario' : '' })}
      ${v.etiquetas.length ? html`<ul class="etiquetas-modelo" aria-label="Etiquetas">${v.etiquetas.map((e) => html`<li>${e}</li>`)}</ul>` : ''}
      ${v.descripcion ? seccion('Descripción', html`<p class="texto-largo">${v.descripcion}</p>`) : ''}
      ${v.lineasFicha.length ? seccion('Características', tarjetaLineas(v.lineasFicha)) : ''}
      ${v.tipo === 'pieza' && p ? seccion('Producto del inventario', html`
        ${tarjetaLineas([['Producto', p.nombre], p.codigo ? ['Código', p.codigo] : null, ['Existencias', existenciasTexto(v)]])}
        ${nota('El precio y las características se toman de este producto y se actualizan solos. El catálogo no cambia el producto ni sus unidades.')}`) : ''}
      ${v.tipo === 'fabricado' ? seccion('Composición (por prenda)', html`
        ${tarjetaLineas(v.composicion.map((l) => [
          html`<span class="linea-titulo">${l.nombre}${l.existe ? '' : html` <span class="insignia deuda">Eliminado</span>`}</span>${l.nota ? html`<span class="linea-sub">${l.nota}</span>` : ''}`,
          `× ${cantidad(l.cantidad)}`,
        ]))}
        ${v.precioReferencia !== null ? tarjetaLineas([['Suma de precios de los componentes', dinero(v.precioReferencia)], costos ? ['Costo de los componentes', dinero(v.costoReferencia)] : null]) : ''}
        ${nota('Solo como referencia: el precio del modelo lo fija el administrador y no cambia solo. Las cantidades son unidades de cada producto; el peso es informativo.')}`) : ''}
      <p class="nota">${NOMBRE_TIPO_MODELO[v.tipo]}</p>`,
    pie: admin ? acciones(v.activo
      ? [{ texto: 'Archivar', accion: 'archivar' }, { texto: 'Editar', accion: 'editar', tipo: 'primario' }]
      : [{ texto: 'Editar', accion: 'editar' }, { texto: 'Recuperar', accion: 'recuperar', tipo: 'primario' }])
      : html`<div class="acciones">${boton({ texto: 'Cerrar', accion: 'cerrarFicha', bloque: true })}</div>`,
  });
  const el = capa.elemento;
  const en = (accion, fn) => { const b = el.querySelector(`.hoja-pie [data-accion="${accion}"]`); if (b) b.addEventListener('click', fn); };
  en('cerrarFicha', capa.cerrar);
  en('editar', async () => { await capa.cerrar(); abrirFormularioModelo({ id: v.id, alGuardar: () => abrirDetalleModelo(v.id) }); });
  en('archivar', async (e) => {
    const btn = e.currentTarget;
    const si = await confirmar({ titulo: `¿Archivar «${v.nombre}»?`, mensaje: 'Deja de verse en el catálogo. No se borra: lo recuperas desde «Archivados». El inventario no cambia.', aceptar: 'Archivar' });
    if (!si) return;
    const r = await operar(el, btn, () => archivarModelo(v.id));
    if (r.ok) { await capa.cerrar(); notificar('Modelo archivado.'); }
  });
  en('recuperar', async (e) => {
    const r = await operar(el, e.currentTarget, () => recuperarModelo(v.id));
    if (r.ok) { await capa.cerrar(); notificar('Modelo recuperado: vuelve a estar en el catálogo.', { tipo: 'exito' }); }
  });
}

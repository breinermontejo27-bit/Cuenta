// Formulario de producto: crear, editar (con ajuste de stock), eliminar, historial de compras (L1997–2170).

import { coleccion, obtenerAjustes } from '../../core/state.js';
import { informarError } from '../../core/errors.js';
import { html, icono } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { confirmar } from '../../ui/overlays/dialog.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, interruptor, valor, acciones, botonTexto } from '../../ui/components/fields.js';
import { selectorImagen, conectarSelectorImagen } from '../../ui/components/image-picker.js';
import { seccion, tarjetaLineas, nota, cifras } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { guardarProducto, eliminarProducto } from '../../operations/products.js';
import { categorias, comprasDeProducto, recalcularProducto, vistaPreviaProducto, tieneControlStock, gananciaUnitaria, esPocoStock, umbralStock, CAMPOS_JOYERIA } from '../../business/inventory-rules.js';
import { prepararImagen } from '../../services/images.js';
import { abrirCompra } from './purchase-form.js';

// Datos de joyería (paso 2): opcionales y solo descriptivos. Las sugerencias se suman a lo que ya está escrito en el
// inventario; se puede escribir cualquier otro valor.
const SUGERENCIAS = {
  tipoPieza: ['Anillo', 'Argolla', 'Aretes', 'Topos', 'Cadena', 'Collar', 'Dije', 'Pulsera', 'Manilla', 'Tobillera', 'Juego'],
  material: ['Oro amarillo', 'Oro blanco', 'Oro rosado', 'Plata', 'Acero inoxidable', 'Enchapado en oro'],
  quilataje: ['10k', '14k', '18k', '24k'],
  ley: ['417', '585', '750', '999', '925', '950'],
};
const numeroCorto = (n) => Number(n).toLocaleString('es', { maximumFractionDigits: 2 });
/** Resumen de una línea para el detalle del producto, o '' si no tiene datos de joyería. */
function resumenJoyeria(p) {
  const partes = [p.tipoPieza, [p.material, p.quilataje].filter(Boolean).join(' '), p.ley ? `Ley ${p.ley}` : '',
    p.peso ? `${numeroCorto(p.peso)} g` : '', p.talla ? `Talla ${p.talla}` : '', p.longitud ? `${numeroCorto(p.longitud)} cm` : '', p.dimensiones];
  return partes.filter(Boolean).join(' · ');
}
function seccionJoyeria(p) {
  const inv = coleccion('inventario');
  const opciones = (clave) => [...new Set([...SUGERENCIAS[clave], ...inv.map((x) => x[clave]).filter((v) => typeof v === 'string' && v)])];
  const lista = (clave) => html`<datalist id="lista_${clave}">${opciones(clave).map((v) => html`<option value="${v}">`)}</datalist>`;
  const v = (clave) => (p && p[clave] !== undefined && p[clave] !== null ? (typeof p[clave] === 'number' ? String(p[clave]).replace('.', ',') : p[clave]) : '');
  const tiene = !!p && CAMPOS_JOYERIA.some(([clave]) => v(clave) !== '');
  return html`<details class="plegable" data-zona="joyeria"${tiene ? html` open` : ''}><summary>Datos de joyería (opcional)${icono('abajo')}</summary><div class="contenido-plegable">
    ${filaCampos(
      campo({ id: 'f_tipoPieza', etiqueta: 'Tipo de pieza', valor: v('tipoPieza'), placeholder: 'Ej. Anillo', lista: 'lista_tipoPieza' }),
      campo({ id: 'f_material', etiqueta: 'Material', valor: v('material'), placeholder: 'Ej. Oro amarillo', lista: 'lista_material' }))}
    ${filaCampos(
      campo({ id: 'f_quilataje', etiqueta: 'Quilataje', valor: v('quilataje'), placeholder: 'Ej. 18k', lista: 'lista_quilataje' }),
      campo({ id: 'f_ley', etiqueta: 'Ley', valor: v('ley'), placeholder: 'Ej. 750', lista: 'lista_ley' }))}
    ${filaCampos(
      campo({ id: 'f_peso', etiqueta: 'Peso (g)', valor: v('peso'), placeholder: 'Ej. 3,2', modo: 'decimal' }),
      campo({ id: 'f_talla', etiqueta: 'Talla', valor: v('talla'), placeholder: 'Ej. 7' }))}
    ${filaCampos(
      campo({ id: 'f_longitud', etiqueta: 'Longitud (cm)', valor: v('longitud'), placeholder: 'Ej. 45', modo: 'decimal' }),
      campo({ id: 'f_dimensiones', etiqueta: 'Dimensiones', valor: v('dimensiones'), placeholder: 'Ej. 2 × 1,5 cm' }))}
    ${lista('tipoPieza')}${lista('material')}${lista('quilataje')}${lista('ley')}
    <p class="nota">Son datos para describir la pieza. No cambian el precio, el costo ni las unidades.</p>
  </div></details>`;
}

export function abrirFormularioProducto(id) {
  const p = id ? coleccion('inventario').find((x) => x.id === id) : null;
  if (id && !p) return;
  const aj = obtenerAjustes();
  let foto = p && p.foto ? p.foto : '';
  const hist = p ? comprasDeProducto(p, coleccion('gastos'), coleccion('ventas')) : null;
  const historial = p ? seccion('Historial de compras', hist.compras.length ? html`
    ${tarjetaLineas([['Unidades compradas', hist.unidades, 'fuerte'], ['Total invertido', dinero(hist.invertido)], ['Costo promedio por unidad', dinero(hist.costoPromedio)], ['Unidades vendidas', hist.vendidas]])}
    ${tarjetaLineas(hist.compras.map((g) => [html`<span class="linea-titulo">${fecha(g.fecha)} · ${g.cantidad} unid.</span><span class="linea-sub">${dinero(g.cantidad ? g.monto / g.cantidad : 0)} por unidad</span>`, dinero(g.monto)]))}`
    : nota('Aún no hay compras registradas para este producto. Usa "Registrar compra" para agregarlas.')) : '';
  // Ajuste autorizado por el dueño: un producto nuevo arranca con 0 unidades (no se puede vender sin stock).
  // Solo los servicios, marcados a propósito, quedan "sin control de stock".
  const esServicio = !!p && !tieneControlStock(p);
  const g = p ? gananciaUnitaria(p) : null;
  const clave = p ? cifras([
    { etiqueta: 'Precio', valor: dinero(p.precio) },
    { etiqueta: 'Costo', valor: dinero(Number(p.costo) || 0) },
    { etiqueta: 'Ganancia por unidad', valor: g ? `${dinero(g.ganancia)} (${g.porcentaje >= 0 ? '+' : ''}${g.porcentaje}%)` : '—', clase: g && g.ganancia < 0 ? 'neg' : 'pos' },
    { etiqueta: tieneControlStock(p) ? (umbralStock(p, aj) === null ? 'En stock · sin aviso' : `En stock · aviso desde ${umbralStock(p, aj)}`) : 'Stock', valor: tieneControlStock(p) ? String(p.stock) : 'Sin control', clase: esPocoStock(p, aj) ? 'aviso' : '' },
  ]) : '';
  const joya = p ? resumenJoyeria(p) : '';
  const capa = abrirHoja({
    titulo: p ? p.nombre : 'Nuevo producto',
    paso: p ? `${p.categoria || 'Sin categoría'} · toca un campo para editarlo` : '',
    cuerpo: html`
      ${clave}
      ${joya ? html`<p class="nota" data-resumen-joyeria>${joya}</p>` : ''}
      ${campo({ id: 'f_nombre', etiqueta: 'Nombre del producto', valor: p ? p.nombre : '', placeholder: 'Nombre' })}
      ${selectorImagen('pfoto', 'Foto del producto (opcional)', foto, 'Sin foto')}
      ${campo({ id: 'f_categoria', etiqueta: 'Categoría (opcional)', valor: p ? (p.categoria || '') : '', placeholder: 'Ej. Bebidas, Ropa, Accesorios', lista: 'listaCategorias' })}
      <datalist id="listaCategorias">${categorias(coleccion('inventario')).map((c) => html`<option value="${c}">`)}</datalist>
      ${campo({ id: 'f_descripcion', etiqueta: 'Descripción para la factura (opcional)', tipo: 'textarea', valor: p ? (p.descripcion || '') : '', placeholder: 'Ej. Balines #4 en oro 18k, nacional, diamantado' })}
      ${seccionJoyeria(p)}
      ${filaCampos(
        campo({ id: 'f_costo', etiqueta: `Costo (${aj.moneda})`, tipo: 'number', dinero: true, valor: p && p.costo ? p.costo : '', placeholder: '¿Cuánto te cuesta?' }),
        campo({ id: 'f_margen', etiqueta: 'Ganancia deseada (%)', tipo: 'number', dinero: true, valor: p ? (p.margen || '') : (aj.margenDefault || ''), placeholder: 'Ej. 40' }))}
      ${interruptor('f_servicio', 'Es un servicio (no lleva control de unidades)', esServicio)}
      ${filaCampos(
        campo({ id: 'f_precio', etiqueta: `Precio de venta (${aj.moneda})`, tipo: 'number', dinero: true, valor: p ? p.precio : '', placeholder: '0' }),
        campo({ id: 'f_stock', etiqueta: 'Unidades en stock', tipo: 'number', valor: p ? (p.stock !== '' ? p.stock : '') : '0', placeholder: '0' }))}
      <p class="nota" data-nota-stock>${esServicio ? 'Un servicio se puede vender sin unidades en stock.' : 'Sin unidades no se puede vender: registra una compra o escribe cuántas tienes.'}</p>
      <p class="nota" data-vista-ganancia></p>
      ${campo({ id: 'f_umbral', etiqueta: 'Avisar si baja de (unid.)', tipo: 'number', valor: p && p.stockMinimo !== undefined && p.stockMinimo !== '' && p.stockMinimo !== null ? p.stockMinimo : '', placeholder: String(aj.stockMinimo), ayuda: `Déjalo vacío para usar el límite general (${aj.stockMinimo} unid.).` })}
      ${interruptor('f_sinAlerta', 'No avisar de poco stock para este producto', p && p.sinAlerta)}
      ${p ? html`<div data-zona-motivo hidden>${campo({ id: 'f_stockMotivo', etiqueta: 'Motivo del ajuste de stock (opcional)', placeholder: 'Ej. producto dañado, conteo físico, devolución' })}</div>` : ''}
      ${p ? botonTexto('Registrar compra (reabastecer stock)', 'compra') : ''}
      ${historial}
      ${p ? botonTexto('Eliminar producto', 'eliminar', true) : ''}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Guardar', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const $ = (sel) => el.querySelector(sel);
  conectarSelectorImagen(el, 'pfoto', 'Sin foto', { procesar: (a) => prepararImagen(a, 300), alCambiar: (d) => { foto = d; }, alFallar: (e) => informarError(e, 'foto') });
  // Precio ↔ ganancia (L2064–2091)
  let ultimo = (!p && aj.margenDefault) ? 'margen' : 'precio';
  const vista = () => {
    const v = vistaPreviaProducto($('#f_costo').value, $('#f_precio').value);
    $('[data-vista-ganancia]').textContent = v ? `Ganas ${dinero(v.ganancia)} por unidad (${v.porcentaje}% sobre el costo)` : '';
  };
  const recalcular = (fuente) => {
    const r = recalcularProducto(fuente, $('#f_costo').value, $('#f_margen').value, $('#f_precio').value);
    $('#f_precio').value = r.precio; $('#f_margen').value = r.margen;
    vista();
  };
  $('#f_costo').addEventListener('input', () => recalcular(ultimo === 'precio' ? 'precio' : 'costo'));
  $('#f_margen').addEventListener('input', () => { ultimo = 'margen'; recalcular('margen'); });
  $('#f_precio').addEventListener('input', () => { ultimo = 'precio'; recalcular('precio'); });
  vista();
  // "Es un servicio": oculta las unidades (se guarda sin control de stock).
  const servicio = $('#f_servicio');
  const pintarServicio = () => {
    $('[data-campo="f_stock"]').hidden = servicio.checked;
    $('[data-nota-stock]').textContent = servicio.checked ? 'Un servicio se puede vender sin unidades en stock.' : 'Sin unidades no se puede vender: registra una compra o escribe cuántas tienes.';
    if (!servicio.checked && $('#f_stock').value === '') $('#f_stock').value = '0';
  };
  servicio.addEventListener('change', () => { pintarServicio(); $('#f_stock').dispatchEvent(new Event('input')); });
  pintarServicio();
  // Motivo del ajuste si cambia el stock
  const stockOriginal = p && tieneControlStock(p) ? Number(p.stock) : null;
  const motivo = $('[data-zona-motivo]');
  if (motivo) $('#f_stock').addEventListener('input', () => { const v = servicio.checked || $('#f_stock').value === '' ? null : Number($('#f_stock').value); motivo.hidden = v === stockOriginal; });

  $('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  $('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => guardarProducto(id, {
      nombre: valor(el, 'f_nombre'), categoria: valor(el, 'f_categoria'), descripcion: valor(el, 'f_descripcion'),
      costo: valor(el, 'f_costo'), margen: valor(el, 'f_margen'), precio: valor(el, 'f_precio'),
      stock: servicio.checked ? '' : (valor(el, 'f_stock') === '' ? '0' : valor(el, 'f_stock')),
      foto, stockMinimo: valor(el, 'f_umbral'), sinAlerta: valor(el, 'f_sinAlerta'), motivo: valor(el, 'f_stockMotivo'),
      ...Object.fromEntries(CAMPOS_JOYERIA.map(([c]) => [c, valor(el, 'f_' + c)])),
    }));
    // Un error en los datos de joyería: se abre la sección para que se vea junto al campo.
    const errJoya = !r.ok && $('[data-zona="joyeria"] .campo.error');
    if (errJoya) { $('[data-zona="joyeria"]').open = true; errJoya.querySelector('input').focus(); }
    if (r.ok) { await capa.cerrar(); notificar(p ? 'Producto actualizado.' : 'Producto agregado.', { tipo: 'exito' }); }
  });
  const compra = $('[data-accion="compra"]');
  if (compra) compra.addEventListener('click', async () => { await capa.cerrar(); abrirCompra(p.id); });
  const borrar = $('[data-accion="eliminar"]');
  if (borrar) borrar.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: `¿Eliminar ${p.nombre}?`, mensaje: '¿Seguro que quieres eliminarlo del inventario? Esta acción no se puede deshacer.', aceptar: 'Sí, eliminar', peligro: true }))) return;
    const r = await operar(el, borrar, () => eliminarProducto(p.id));
    if (r.ok) { await capa.cerrar(); notificar('Producto eliminado.'); }
  });
}

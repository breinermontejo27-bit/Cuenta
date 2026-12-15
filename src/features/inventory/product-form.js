// Formulario de producto: crear, editar (con ajuste de stock), eliminar, historial de compras (L1997–2170).

import { obtenerAjustes } from '../../core/state.js';
import { listar } from '../../operations/consultas.js';
import { informarError } from '../../core/errors.js';
import { html } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { confirmar } from '../../ui/overlays/dialog.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, interruptor, valor, acciones, botonTexto } from '../../ui/components/fields.js';
import { selectorImagen, conectarSelectorImagen } from '../../ui/components/image-picker.js';
import { seccion, tarjetaLineas, nota, cifras } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { guardarProducto, eliminarProducto } from '../../operations/products.js';
import { categorias, comprasDeProducto, recalcularProducto, vistaPreviaProducto, tieneControlStock, gananciaUnitaria, esPocoStock, umbralStock, CAMPOS_JOYERIA, TIPOS_JOYA, ETIQUETAS_JOYERIA, campoPertinente, lineasFichaJoya } from '../../business/inventory-rules.js';
import { prepararImagen } from '../../operations/documentos.js';
import { abrirCompra } from './purchase-form.js';

// Características técnicas de joyería (ficha técnica, dic-2026). Se habilitan con "Es una joya"; son opcionales y
// solo descriptivas. Se muestran los campos pertinentes al tipo de joya; los ocultos que tengan valor se conservan.
// Las sugerencias se suman a lo ya escrito en el inventario; se puede escribir cualquier otro valor.
const SUGERENCIAS = {
  material: ['Oro', 'Plata', 'Acero inoxidable', 'Enchapado en oro', 'Rodio'],
  colorMetal: ['Amarillo', 'Blanco', 'Rosado', 'Bicolor', 'Tricolor'],
  quilataje: ['10k', '14k', '18k', '24k'],
  ley: ['417', '585', '750', '999', '925', '950'],
  broche: ['Langosta', 'Reasa', 'Caja', 'Mosquetón', 'Presión', 'Mariposa', 'Gancho'],
};
const LISTA_DE = { material: 'material', colorMetal: 'colorMetal', quilatajeDeclarado: 'quilataje', quilatajeVerificado: 'quilataje', leyDeclarada: 'ley', leyVerificada: 'ley', broche: 'broche' };
const NUMEROS = { peso: 'Ej. 3,2', longitud: 'Ej. 45', anchoMm: 'Ej. 4', altoMm: 'Ej. 20', diametroMm: 'Ej. 15' };

function seccionTecnica(p) {
  const inv = listar('inventario');
  const opciones = (lista) => [...new Set([...SUGERENCIAS[lista], ...inv.flatMap((x) => Object.entries(LISTA_DE).filter(([, l]) => l === lista).map(([c]) => x[c])).filter((v) => typeof v === 'string' && v)])];
  const datalist = (lista) => html`<datalist id="lista_${lista}">${opciones(lista).map((v) => html`<option value="${v}">`)}</datalist>`;
  const v = (clave) => (p && p[clave] !== undefined && p[clave] !== null ? (typeof p[clave] === 'number' ? String(p[clave]).replace('.', ',') : p[clave]) : '');
  const c = (clave, extra = {}) => campo({ id: 'f_' + clave, etiqueta: ETIQUETAS_JOYERIA[clave], valor: v(clave), lista: LISTA_DE[clave] ? 'lista_' + LISTA_DE[clave] : '', ...(NUMEROS[clave] ? { placeholder: NUMEROS[clave], modo: 'decimal' } : {}), ...extra });
  return html`<section class="seccion-tecnica" data-zona="tecnica">
    <h3 class="seccion-titulo">Características técnicas</h3>
    ${campo({ id: 'f_tipoJoya', etiqueta: ETIQUETAS_JOYERIA.tipoJoya, tipo: 'select', valor: v('tipoJoya'), opciones: [['', 'Elige el tipo'], ...TIPOS_JOYA] })}
    ${c('tipoJoyaOtro', { placeholder: 'Ej. Juego, broche, piercing' })}
    ${filaCampos(c('material', { placeholder: 'Ej. Oro' }), c('colorMetal', { placeholder: 'Ej. Amarillo' }))}
    ${filaCampos(c('quilatajeDeclarado', { placeholder: 'Ej. 18k' }), c('quilatajeVerificado', { placeholder: 'Sin verificar' }))}
    ${filaCampos(c('leyDeclarada', { placeholder: 'Ej. 750' }), c('leyVerificada', { placeholder: 'Sin verificar' }))}
    ${filaCampos(c('peso'), c('talla', { placeholder: 'Ej. 7' }))}
    ${filaCampos(c('longitud'), c('anchoMm'))}
    ${filaCampos(c('altoMm'), c('diametroMm'))}
    ${filaCampos(c('tejido', { placeholder: 'Ej. Lazo, cartier, liso' }), c('broche', { placeholder: 'Ej. Langosta' }))}
    ${c('piedras', { placeholder: 'Ej. Circón blanco de 2 mm' })}
    ${c('observacionesTecnicas', { tipo: 'textarea', placeholder: 'Ej. Soldadura reforzada en el broche' })}
    ${datalist('material')}${datalist('colorMetal')}${datalist('quilataje')}${datalist('ley')}${datalist('broche')}
    <p class="nota">Deja vacío el valor verificado si no se ha comprobado: la ficha dirá "Sin verificar". La foto de la pieza es la foto del producto. Estos datos no cambian el precio, el costo ni las unidades.</p>
  </section>`;
}

/** Características técnicas para consultar en el detalle del producto (solo las escritas y pertinentes). */
function detalleTecnico(p) {
  if (!p || p.esJoya !== true) return '';
  const lineas = lineasFichaJoya(p);
  return seccion('Características técnicas', lineas.length ? tarjetaLineas(lineas) : nota('Aún no hay características escritas para esta joya.'));
}

export function abrirFormularioProducto(id) {
  const p = id ? listar('inventario').find((x) => x.id === id) : null;
  if (id && !p) return;
  const aj = obtenerAjustes();
  let foto = p && p.foto ? p.foto : '';
  const hist = p ? comprasDeProducto(p, listar('gastos'), listar('ventas'), listar('movimientos')) : null;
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
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: p ? p.nombre : 'Nuevo producto',
    paso: p ? `${p.categoria || 'Sin categoría'} · toca un campo para editarlo` : '',
    cuerpo: html`
      ${clave}
      ${detalleTecnico(p)}
      ${campo({ id: 'f_nombre', etiqueta: 'Nombre del producto', valor: p ? p.nombre : '', placeholder: 'Nombre' })}
      ${campo({ id: 'f_codigo', etiqueta: 'Código o referencia (opcional)', valor: p ? (p.codigo || '') : '', placeholder: 'Ej. AN-0142', ayuda: 'Para encontrarlo rápido al vender o buscar.' })}
      ${selectorImagen('pfoto', 'Foto del producto (opcional)', foto, 'Sin foto')}
      ${campo({ id: 'f_categoria', etiqueta: 'Categoría (opcional)', valor: p ? (p.categoria || '') : '', placeholder: 'Ej. Bebidas, Ropa, Accesorios', lista: 'listaCategorias' })}
      <datalist id="listaCategorias">${categorias(listar('inventario')).map((c) => html`<option value="${c}">`)}</datalist>
      ${campo({ id: 'f_descripcion', etiqueta: 'Descripción para la factura (opcional)', tipo: 'textarea', valor: p ? (p.descripcion || '') : '', placeholder: 'Ej. Balines #4 en oro 18k, nacional, diamantado' })}
      ${interruptor('f_esJoya', 'Es una joya (habilita las características técnicas)', !!p && p.esJoya === true)}
      ${seccionTecnica(p)}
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
  // "Es una joya": muestra la sección técnica y, dentro, los campos pertinentes al tipo de joya.
  const esJoya = $('#f_esJoya');
  const pintarTecnica = () => {
    $('[data-zona="tecnica"]').hidden = !esJoya.checked;
    const tipo = $('#f_tipoJoya').value;
    for (const [clave] of CAMPOS_JOYERIA) { const caja = $(`[data-campo="f_${clave}"]`); if (caja) caja.hidden = !campoPertinente(clave, tipo); }
    el.querySelectorAll('[data-zona="tecnica"] .fila-campos').forEach((f) => { f.hidden = [...f.children].every((x) => x.hidden); });
  };
  esJoya.addEventListener('change', pintarTecnica);
  $('#f_tipoJoya').addEventListener('change', pintarTecnica);
  pintarTecnica();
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
      nombre: valor(el, 'f_nombre'), codigo: valor(el, 'f_codigo'), categoria: valor(el, 'f_categoria'), descripcion: valor(el, 'f_descripcion'),
      costo: valor(el, 'f_costo'), margen: valor(el, 'f_margen'), precio: valor(el, 'f_precio'),
      stock: servicio.checked ? '' : (valor(el, 'f_stock') === '' ? '0' : valor(el, 'f_stock')),
      foto, stockMinimo: valor(el, 'f_umbral'), sinAlerta: valor(el, 'f_sinAlerta'), motivo: valor(el, 'f_stockMotivo'),
      // Joya: se envían sus características (también las ocultas, que así se conservan). Si se desmarca, solo se
      // envía esJoya: false y las características guardadas se conservan.
      esJoya: esJoya.checked,
      ...(esJoya.checked ? Object.fromEntries(CAMPOS_JOYERIA.map(([c]) => [c, valor(el, 'f_' + c)])) : {}),
    }));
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

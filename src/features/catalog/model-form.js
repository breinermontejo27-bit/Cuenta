// Formularios del catálogo: elegir cómo crear un modelo, elegir el producto (pieza) y crear o editar el modelo.
// Guardar un modelo NUNCA cambia el inventario: el producto vinculado y los componentes solo se leen.

import { listar, registro } from '../../operations/consultas.js';
import { guardarModelo, prepararFotoCatalogo, puedeVerCostosCatalogo } from '../../operations/catalog.js';
import { informarError } from '../../core/errors.js';
import { html, montar, imagenSegura, icono } from '../../ui/html.js';
import { dinero } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton } from '../../ui/components/fields.js';
import { seccion, nota, tarjetaLineas } from '../../ui/components/cards.js';
import { fila, lista, insignia } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';
import {
  modeloDesdeProducto, productosParaCatalogo, categoriasOrdenadas, sugeridasQueFaltan, vistaModelo, normalizar,
  MAX_FOTOS, NOMBRE_TIPO_MODELO,
} from '../../business/catalog-rules.js';
import { CAMPOS_JOYERIA, TIPOS_JOYA, ETIQUETAS_JOYERIA } from '../../business/inventory-rules.js';

/** Primer paso de «Nuevo modelo»: desde un producto del inventario o fabricado. */
export function abrirNuevoModelo() {
  const capa = abrirHoja({
    titulo: 'Nuevo modelo',
    paso: '¿Cómo es este modelo?',
    cuerpo: html`<div class="opciones-modelo">
      <button type="button" class="opcion-modelo" data-tipo="pieza">
        <strong>Desde un producto del inventario</strong>
        <span>Una joya o producto que ya tienes registrado. El precio y las existencias se toman del producto.</span>
      </button>
      <button type="button" class="opcion-modelo" data-tipo="fabricado">
        <strong>Modelo fabricado</strong>
        <span>Una prenda que armas con componentes del inventario (balines, hilo, broches…). Tiene su propio precio.</span>
      </button>
    </div>
    ${nota('Crear un modelo no cambia el inventario ni sus unidades.')}`,
  });
  capa.elemento.querySelectorAll('[data-tipo]').forEach((b) => b.addEventListener('click', async () => {
    await capa.cerrar();
    if (b.dataset.tipo === 'pieza') abrirElegirProducto();
    else abrirFormularioModelo({ inicial: { tipo: 'fabricado' } });
  }));
}

/** Elegir el producto de una pieza (todos los productos; primero los marcados como joya). */
export function abrirElegirProducto() {
  const inv = productosParaCatalogo(listar('inventario'));
  const conModelo = new Map(listar('modelos').filter((m) => m.tipo === 'pieza').map((m) => [m.productoId, m]));
  const capa = abrirHoja({
    titulo: 'Elige el producto',
    paso: 'El modelo se crea con sus datos; el producto no cambia',
    alAtras: async () => { await capa.cerrar(); abrirNuevoModelo(); },
    cuerpo: html`
      ${campo({ id: 'buscaProducto', etiqueta: 'Buscar producto', placeholder: 'Nombre, código o categoría' })}
      <div data-zona="productos"></div>`,
  });
  const el = capa.elemento;
  const pintar = () => {
    const t = normalizar(valor(el, 'buscaProducto'));
    const visibles = inv.filter((p) => !t || [p.nombre, p.codigo, p.categoria].some((x) => normalizar(x).includes(t))).slice(0, 200);
    montar(el.querySelector('[data-zona="productos"]'), visibles.length ? lista(visibles.map((p) => {
      const m = conModelo.get(p.id);
      return fila({
        datos: { producto: p.id }, foto: p.foto, iniciales: p.foto ? undefined : p.nombre, titulo: p.nombre,
        sub: [p.codigo ? 'Ref. ' + p.codigo : '', p.categoria, p.esJoya === true ? 'Joya' : ''].filter(Boolean).join(' · ') || 'Sin categoría',
        valor: p.precio === '' || p.precio === undefined ? '' : dinero(p.precio),
        insignias: m ? [insignia('neutra', m.activo === false ? 'Modelo archivado' : 'Ya en el catálogo')] : [],
      });
    })) : nota(inv.length ? 'Ningún producto coincide.' : 'Aún no hay productos en el inventario.'));
    el.querySelectorAll('.fila[data-producto]').forEach((b) => b.addEventListener('click', async () => {
      const m = conModelo.get(b.dataset.producto);
      if (m) { notificar(`Ese producto ya tiene un modelo: «${m.nombre}»${m.activo === false ? ' (archivado)' : ''}.`, { tipo: 'error' }); return; }
      const p = inv.find((x) => x.id === b.dataset.producto);
      await capa.cerrar();
      abrirFormularioModelo({ inicial: modeloDesdeProducto(p, listar('categoriasCatalogo')) });
    }));
  };
  el.querySelector('#buscaProducto').addEventListener('input', pintar);
  pintar();
}

// ---------------- Formulario del modelo ----------------

const numeroTexto = (n) => (n === undefined || n === null || n === '' ? '' : String(n).replace('.', ','));

function opcionesCategoria(actualId) {
  const todas = listar('categoriasCatalogo');
  const activas = categoriasOrdenadas(todas);
  const actual = actualId ? todas.find((c) => c.id === actualId && c.activo === false) : null;
  return [
    ['', 'Sin categoría'],
    ...activas.map((c) => [c.id, c.nombre]),
    ...(actual ? [[actual.id, `${actual.nombre} (archivada)`]] : []),
    ...sugeridasQueFaltan(todas).map((n) => ['nueva:' + n, `${n} (nueva)`]),
  ];
}

function seccionFicha(ficha) {
  const v = (k) => numeroTexto(ficha[k]);
  const c = (clave, extra = {}) => campo({ id: 'fm_' + clave, etiqueta: ETIQUETAS_JOYERIA[clave], valor: v(clave), ...extra });
  const tipos = CAMPOS_JOYERIA.filter(([k]) => !['tipoJoya', 'tipoJoyaOtro', 'observacionesTecnicas'].includes(k)).map(([k, t]) => [k, t]);
  const pares = [];
  for (let i = 0; i < tipos.length; i += 2) pares.push(tipos.slice(i, i + 2));
  const hay = Object.keys(ficha).length > 0;
  return html`<details class="detalle-ficha"${hay ? html` open` : ''}>
    <summary>Características técnicas (opcional)</summary>
    ${campo({ id: 'fm_tipoJoya', etiqueta: ETIQUETAS_JOYERIA.tipoJoya, tipo: 'select', valor: ficha.tipoJoya || '', opciones: [['', 'Elige el tipo'], ...TIPOS_JOYA] })}
    ${c('tipoJoyaOtro', { placeholder: 'Ej. Juego, piercing' })}
    ${pares.map((par) => filaCampos(...par.map(([k, t]) => c(k, t === 'numero' ? { modo: 'decimal', placeholder: 'Ej. 3,5' } : {}))))}
    ${c('observacionesTecnicas', { tipo: 'textarea' })}
    <p class="nota">El peso es informativo: no descuenta gramos ni usa el módulo Materiales.</p>
  </details>`;
}

/**
 * Crear o editar un modelo.
 * @param {{ id?: string, inicial?: Object, alGuardar?: Function }} o  `inicial` (alta): { tipo, …datos precargados }
 */
export function abrirFormularioModelo({ id = null, inicial = null, alGuardar = null } = {}) {
  const m = id ? registro('modelos', id) : null;
  if (id && !m) { notificar('Ese modelo ya no existe.', { tipo: 'error' }); return; }
  const d = m ? { ...m, fotos: (m.fotos || []).map((x) => x.foto) } : { etiquetas: [], fotos: [], ...inicial };
  const tipo = d.tipo;
  const inv = listar('inventario');
  const productos = productosParaCatalogo(inv);
  let fotos = [...(d.fotos || [])];
  let lineas = tipo === 'fabricado' ? (d.composicion || []).map((l) => ({ productoId: l.productoId, cantidad: numeroTexto(l.cantidad), nota: l.nota || '' })) : [];
  if (tipo === 'fabricado' && !lineas.length) lineas = [{ productoId: '', cantidad: '1', nota: '' }];
  const opcionesProducto = (actual) => [['', 'Elegir…'], ...productos.map((p) => [p.id, `${p.nombre}${p.codigo ? ' · ' + p.codigo : ''}${p.precio !== '' && p.precio !== undefined ? ' · ' + dinero(p.precio) : ''}`]),
    ...(actual && !inv.some((p) => p.id === actual) ? [[actual, 'Producto eliminado (elige otro)']] : [])];
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: m ? `Editar · ${m.nombre}` : 'Nuevo modelo',
    paso: NOMBRE_TIPO_MODELO[tipo],
    cuerpo: html`
      ${tipo === 'pieza' ? html`
        ${campo({ id: 'm_producto', etiqueta: 'Producto del inventario', tipo: 'select', valor: d.productoId || '', opciones: opcionesProducto(d.productoId) })}
        <div data-zona="precioPieza"></div>` : ''}
      ${campo({ id: 'm_nombre', etiqueta: 'Nombre comercial', valor: d.nombre || '', placeholder: 'Ej. Pulsera tejida con balines' })}
      ${filaCampos(
        campo({ id: 'm_categoria', etiqueta: 'Categoría del catálogo', tipo: 'select', valor: d.categoriaId || '', opciones: opcionesCategoria(d.categoriaId) }),
        campo({ id: 'm_codigo', etiqueta: 'Código (opcional)', valor: d.codigo || '', placeholder: 'Ej. PT-01' }))}
      <div class="campo" data-campo="m_fotos">
        <span class="etiqueta-campo">Fotos (la primera es la portada)</span>
        <div data-zona="fotos"></div>
        <span class="mensaje" id="m_fotos-error" hidden></span>
      </div>
      ${campo({ id: 'm_etiquetas', etiqueta: 'Etiquetas (opcional)', valor: (d.etiquetas || []).join(', '), placeholder: 'Ej. tejida, unisex, regalo', ayuda: 'Sepáralas con comas. Sirven para buscar.' })}
      ${campo({ id: 'm_descripcion', etiqueta: 'Descripción (opcional)', tipo: 'textarea', filas: 3, valor: d.descripcion || '', placeholder: 'Cómo es, para quién, cuidados…' })}
      ${tipo === 'fabricado' ? html`
        ${seccion('Composición por prenda', html`
          <div class="campo" data-campo="m_composicion"><div data-zona="composicion"></div><span class="mensaje" id="m_composicion-error" hidden></span></div>
          ${boton({ texto: 'Agregar componente', accion: 'agregarComponente', tipo: 'secundario', icono: 'mas' })}
          <div data-zona="referencia"></div>`)}
        ${campo({ id: 'm_precio', etiqueta: 'Precio del modelo', tipo: 'number', dinero: true, valor: d.precio !== undefined ? d.precio : '', placeholder: '0', ayuda: 'Lo fijas tú. No cambia solo si cambian los componentes.' })}
        ${seccionFicha(d.ficha || {})}` : ''}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: m ? 'Guardar' : 'Crear modelo', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const zona = (n) => el.querySelector(`[data-zona="${n}"]`);

  // --- Fotos: varias, la primera es la portada; nuevas a 1000 px. ---
  const pintarFotos = () => {
    montar(zona('fotos'), html`<ul class="fotos-modelo">
      ${fotos.map((f, i) => html`<li>
        <img src="${imagenSegura(f)}" alt="Foto ${i + 1}">
        ${i === 0 ? html`<span class="portada">Portada</span>` : html`<button type="button" class="btn-foto" data-portada="${i}" aria-label="Usar como portada">${icono('ok', 'sm')}</button>`}
        <button type="button" class="btn-foto quitar" data-quitar="${i}" aria-label="Quitar foto ${i + 1}">${icono('cerrar', 'sm')}</button>
      </li>`)}
      ${fotos.length < MAX_FOTOS ? html`<li class="agregar-foto"><label>${icono('mas')}<span>Agregar</span><input type="file" accept="image/*" multiple data-fotos-entrada class="oculto-visual"></label></li>` : ''}
    </ul>
    <p class="nota">${fotos.length}/${MAX_FOTOS} fotos. Las nuevas se guardan optimizadas (máximo 1000 px).</p>`);
    zona('fotos').querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', () => { fotos.splice(Number(b.dataset.quitar), 1); pintarFotos(); }));
    zona('fotos').querySelectorAll('[data-portada]').forEach((b) => b.addEventListener('click', () => { const [f] = fotos.splice(Number(b.dataset.portada), 1); fotos.unshift(f); pintarFotos(); }));
    const entrada = zona('fotos').querySelector('[data-fotos-entrada]');
    if (entrada) entrada.addEventListener('change', async () => {
      const archivos = [...(entrada.files || [])];
      entrada.value = '';
      const libres = MAX_FOTOS - fotos.length;
      if (archivos.length > libres) notificar(`Solo caben ${libres} fotos más (máximo ${MAX_FOTOS}).`, { tipo: 'error' });
      for (const a of archivos.slice(0, libres)) {
        try { const f = await prepararFotoCatalogo(a); if (!fotos.includes(f)) fotos.push(f); } catch (e) { informarError(e, 'foto del catálogo'); }
      }
      pintarFotos();
    });
  };
  pintarFotos();

  // --- Pieza: el precio que se mostrará (del producto, en vivo). ---
  if (tipo === 'pieza') {
    const pintarPrecio = () => {
      const p = inv.find((x) => x.id === valor(el, 'm_producto'));
      montar(zona('precioPieza'), p ? html`${tarjetaLineas([['Precio que se mostrará', p.precio === '' || p.precio === undefined ? 'Sin precio' : dinero(p.precio), 'fuerte']])}
        ${nota('Es el precio del producto: si cambia en el inventario, el catálogo lo muestra actualizado. El producto no cambia.')}` : html``);
    };
    el.querySelector('#m_producto').addEventListener('change', pintarPrecio);
    pintarPrecio();
  }

  // --- Fabricado: composición y referencia de costos. ---
  const leerLineas = () => lineas.map((_, i) => ({ productoId: valor(el, `mc${i}_producto`), cantidad: valor(el, `mc${i}_cantidad`), nota: valor(el, `mc${i}_nota`) }));
  const pintarReferencia = () => {
    const ref = vistaModelo({ tipo: 'fabricado', composicion: leerLineas().filter((l) => l.productoId).map((l) => ({ ...l, cantidad: Number(String(l.cantidad).replace(',', '.')) || 0 })) }, { inventario: inv, categorias: [] });
    const filas = [['Suma de precios de los componentes', ref.precioReferencia === null ? '—' : dinero(ref.precioReferencia)]];
    if (puedeVerCostosCatalogo()) filas.push(['Costo de los componentes', ref.costoReferencia === null ? '—' : dinero(ref.costoReferencia)]);
    montar(zona('referencia'), html`${tarjetaLineas(filas)}<p class="nota">Solo como referencia. ${ref.precioReferencia ? html`<button type="button" class="btn btn-texto" data-accion="usarSuma" data-suma="${ref.precioReferencia}">Usar la suma como precio</button>` : ''}</p>`);
    const usar = zona('referencia').querySelector('[data-accion="usarSuma"]');
    if (usar) usar.addEventListener('click', () => { el.querySelector('#m_precio').value = usar.dataset.suma; });
  };
  const pintarComposicion = () => {
    montar(zona('composicion'), html`${lineas.map((l, i) => html`<div class="linea-componente">
      ${campo({ id: `mc${i}_producto`, etiqueta: `Componente ${i + 1}`, tipo: 'select', valor: l.productoId, opciones: opcionesProducto(l.productoId) })}
      ${filaCampos(
        campo({ id: `mc${i}_cantidad`, etiqueta: 'Cantidad por prenda', valor: l.cantidad, modo: 'decimal', placeholder: 'Ej. 12' }),
        campo({ id: `mc${i}_nota`, etiqueta: 'Nota (opcional)', valor: l.nota, placeholder: 'Ej. dorados' }))}
      ${lineas.length > 1 ? html`<button type="button" class="btn btn-texto peligro" data-quitar-linea="${i}">Quitar componente</button>` : ''}
    </div>`)}`);
    zona('composicion').querySelectorAll('[data-quitar-linea]').forEach((b) => b.addEventListener('click', () => {
      lineas = leerLineas(); lineas.splice(Number(b.dataset.quitarLinea), 1); pintarComposicion();
    }));
    zona('composicion').querySelectorAll('select, input').forEach((c) => c.addEventListener('change', pintarReferencia));
    pintarReferencia();
  };
  if (tipo === 'fabricado') {
    pintarComposicion();
    el.querySelector('[data-accion="agregarComponente"]').addEventListener('click', () => {
      lineas = [...leerLineas(), { productoId: '', cantidad: '1', nota: '' }];
      pintarComposicion();
      const ultimo = el.querySelector(`#mc${lineas.length - 1}_producto`);
      if (ultimo) ultimo.focus();
    });
    const tipoJoya = el.querySelector('#fm_tipoJoya');
    const otro = () => { el.querySelector('[data-campo="fm_tipoJoyaOtro"]').hidden = tipoJoya.value !== 'otro'; };
    tipoJoya.addEventListener('change', otro);
    otro();
  }

  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const categoria = valor(el, 'm_categoria');
    const f = {
      tipo, nombre: valor(el, 'm_nombre'), codigo: valor(el, 'm_codigo'), etiquetas: valor(el, 'm_etiquetas'), descripcion: valor(el, 'm_descripcion'),
      fotos, ...(categoria.startsWith('nueva:') ? { categoriaNueva: categoria.slice(6), categoriaId: '' } : { categoriaId: categoria }),
    };
    if (tipo === 'pieza') f.productoId = valor(el, 'm_producto');
    else {
      f.composicion = leerLineas();
      f.precio = valor(el, 'm_precio');
      f.ficha = Object.fromEntries(CAMPOS_JOYERIA.map(([k]) => [k, valor(el, 'fm_' + k)]));
    }
    const r = await operar(el, e.currentTarget, () => guardarModelo(m ? m.id : null, f));
    if (!r.ok) return;
    await capa.cerrar();
    notificar(m ? 'Modelo guardado.' : 'Modelo creado en el catálogo.', { tipo: 'exito' });
    if (alGuardar) alGuardar(r.valor);
  });
}

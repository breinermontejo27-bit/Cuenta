// Módulo Catálogo (2.2.0): catálogo de EXHIBICIÓN de modelos de joyería, con fotos, características, descripción y
// precio. Todos los modelos en una sola galería (pieza del inventario o fabricado, sin separarlos), con buscador y
// filtros por categoría, material y tipo de joya. Un modelo sin existencias se sigue mostrando.
// No vende, no reserva ni descuenta inventario (eso será una etapa posterior). Se abre desde Más (teléfono) o la barra
// lateral (computador). Cualquier usuario lo consulta; crear, editar y archivar requiere el permiso de inventario.

import { leerInterfaz, escribirInterfaz } from '../../core/state.js';
import { listar } from '../../operations/consultas.js';
import { puedeAdministrarCatalogo } from '../../operations/catalog.js';
import { html, montar, imagenSegura, icono } from '../../ui/html.js';
import { dinero, iniciales } from '../../ui/format.js';
import { estadoVacio, paginar, botonMostrarMas, conectarMostrarMas } from '../../ui/components/list.js';
import { chips } from '../../ui/components/segmented.js';
import { campo, boton } from '../../ui/components/fields.js';
import { vistasCatalogo, buscarModelos, filtrarModelos, opcionesDeFiltro, categoriasOrdenadas } from '../../business/catalog-rules.js';
import { abrirDetalleModelo } from './model-detail.js';
import { abrirNuevoModelo, abrirFormularioModelo } from './model-form.js';
import { abrirCategorias } from './categories.js';

const CLAVES = { categoria: 'catalogo:categoria', material: 'catalogo:material', tipo: 'catalogo:tipo', estado: 'catalogo:estado' };
const leer = (k) => leerInterfaz(CLAVES[k], '');

/** Tarjeta de la galería: foto principal, nombre comercial, categoría y precio. */
function tarjeta(v) {
  const src = imagenSegura(v.portada);
  return html`<li><button type="button" class="modelo-tarjeta" data-modelo="${v.id}">
    <span class="modelo-foto">${src ? html`<img src="${src}" alt="" loading="lazy">` : html`<span class="modelo-sin-foto" aria-hidden="true">${iniciales(v.nombre)}</span>`}
      ${v.avisos.length ? html`<span class="modelo-alerta" title="Revisa este modelo">${icono('alerta', 'sm')}<span class="oculto-visual">Tiene un aviso</span></span>` : ''}</span>
    <span class="modelo-datos">
      <span class="modelo-nombre">${v.nombre}</span>
      <span class="modelo-categoria">${v.categoriaNombre || 'Sin categoría'}</span>
      <span class="modelo-precio">${v.precio === null ? 'Sin precio' : dinero(v.precio)}</span>
    </span>
  </button></li>`;
}

function dibujar(contenedor, busqueda) {
  const modelos = listar('modelos');
  const categorias = listar('categoriasCatalogo');
  const admin = puedeAdministrarCatalogo();
  const todas = vistasCatalogo(modelos, { inventario: listar('inventario'), categorias });
  const activas = categoriasOrdenadas(categorias);
  let estado = admin && leer('estado') === 'archivados' ? 'archivados' : 'activos';
  const archivados = todas.filter((v) => !v.activo).length;
  if (estado === 'archivados' && !archivados) { estado = 'activos'; escribirInterfaz(CLAVES.estado, ''); }
  const delEstado = filtrarModelos(todas, { estado });
  const opciones = opcionesDeFiltro(delEstado);
  // Un filtro que ya no tiene opciones (p. ej. se archivó la categoría) se quita solo.
  let categoriaId = leer('categoria');
  if (categoriaId && !activas.some((c) => c.id === categoriaId)) { categoriaId = ''; escribirInterfaz(CLAVES.categoria, ''); }
  let material = leer('material');
  if (material && !opciones.materiales.includes(material)) { material = ''; escribirInterfaz(CLAVES.material, ''); }
  let tipoJoya = leer('tipo');
  if (tipoJoya && !opciones.tipos.some(([v]) => v === tipoJoya)) { tipoJoya = ''; escribirInterfaz(CLAVES.tipo, ''); }
  const termino = String(busqueda || '').trim();
  const visibles = buscarModelos(filtrarModelos(delEstado, { estado, categoriaId, material, tipoJoya }), termino);
  const pag = paginar(visibles, `catalogo|${estado}|${categoriaId}|${material}|${tipoJoya}|${termino}`);
  const hayFiltros = opciones.materiales.length || opciones.tipos.length;
  montar(contenedor, html`
    ${activas.length ? chips('categoria', [['', 'Todas'], ...activas.map((c) => [c.id, c.nombre])], categoriaId) : ''}
    ${hayFiltros || admin ? html`<div class="catalogo-filtros">
      ${opciones.materiales.length ? campo({ id: 'filtroMaterial', etiqueta: 'Material', tipo: 'select', valor: material, opciones: [['', 'Todos'], ...opciones.materiales.map((m) => [m, m])] }) : ''}
      ${opciones.tipos.length ? campo({ id: 'filtroTipo', etiqueta: 'Tipo de joya', tipo: 'select', valor: tipoJoya, opciones: [['', 'Todos'], ...opciones.tipos] }) : ''}
      ${admin ? html`<div class="catalogo-admin">
        ${archivados || estado === 'archivados' ? boton({ texto: estado === 'archivados' ? 'Ver el catálogo' : `Archivados (${archivados})`, accion: 'archivados', tipo: 'texto' }) : ''}
        ${boton({ texto: 'Categorías', accion: 'categorias', tipo: 'secundario' })}
      </div>` : ''}
    </div>` : ''}
    ${estado === 'archivados' ? html`<p class="nota">Modelos archivados: no se muestran en el catálogo. Ábrelos para recuperarlos.</p>` : ''}
    ${visibles.length ? html`<ul class="galeria-modelos">${pag.visibles.map(tarjeta)}</ul>${botonMostrarMas(pag)}`
      : estadoVacio(todas.length
        ? { icono: 'buscar', titulo: 'Sin resultados', texto: 'Prueba con otra palabra o quita los filtros.' }
        : { icono: 'catalogo', titulo: 'Tu catálogo está vacío', texto: admin ? 'Toca "Nuevo modelo" para exhibir una joya del inventario o un modelo que fabricas.' : 'Aún no hay modelos para mostrar.' })}`);
  contenedor.querySelectorAll('[data-modelo]').forEach((b) => b.addEventListener('click', () => abrirDetalleModelo(b.dataset.modelo)));
  conectarMostrarMas(contenedor, () => dibujar(contenedor, busqueda));
  contenedor.querySelectorAll('[data-grupo="categoria"] .chip').forEach((b) => b.addEventListener('click', () => {
    escribirInterfaz(CLAVES.categoria, b.dataset.valor);
    dibujar(contenedor, busqueda);
  }));
  for (const [id, clave] of [['filtroMaterial', CLAVES.material], ['filtroTipo', CLAVES.tipo]]) {
    const sel = contenedor.querySelector('#' + id);
    if (sel) sel.addEventListener('change', () => { escribirInterfaz(clave, sel.value); dibujar(contenedor, busqueda); });
  }
  const verArchivados = contenedor.querySelector('[data-accion="archivados"]');
  if (verArchivados) verArchivados.addEventListener('click', () => { escribirInterfaz(CLAVES.estado, estado === 'archivados' ? '' : 'archivados'); dibujar(contenedor, busqueda); });
  const cats = contenedor.querySelector('[data-accion="categorias"]');
  if (cats) cats.addEventListener('click', abrirCategorias);
}

export default {
  id: 'catalogo',
  titulo: 'Catálogo',
  icono: 'catalogo',
  orden: 41,
  grupo: 'Negocio',
  padre: 'mas',
  buscador: 'Buscar modelo, material, etiqueta…',
  subvistas: [],
  usa: ['modelos', 'categoriasCatalogo', 'inventario'],
  hojas: {
    // Para otros módulos (p. ej. una futura integración con ventas): ver un modelo por su id.
    'catalogo:ver': ({ id }) => abrirDetalleModelo(id),
    'catalogo:editar': ({ id }) => abrirFormularioModelo({ id }),
  },
  // Solo quien administra el inventario ve el botón (las operaciones lo exigen igual).
  get accionPrincipal() {
    return puedeAdministrarCatalogo() ? { texto: 'Nuevo modelo', ejecutar: () => abrirNuevoModelo() } : null;
  },
  encabezado: () => {
    const activos = listar('modelos').filter((m) => m.activo !== false).length;
    return { subtitulo: activos ? `${activos} ${activos === 1 ? 'modelo' : 'modelos'} en exhibición` : 'Modelos de joyería para mostrar a tus clientes' };
  },
  dibujar(contenedor, { busqueda }) {
    dibujar(contenedor, busqueda);
  },
};

// Categorías del catálogo: crear, cambiar el nombre, ordenar, archivar y recuperar. Son propias del catálogo: no
// cambian las categorías del inventario ni los tipos de joya. Archivar una categoría no cambia sus modelos.

import { listar } from '../../operations/consultas.js';
import { guardarCategoria, cambiarEstadoDeCategoria, moverCategoria, crearCategoriasSugeridas } from '../../operations/catalog.js';
import { html, montar, icono } from '../../ui/html.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, acciones, boton } from '../../ui/components/fields.js';
import { etiquetaGrupo } from '../../ui/components/list.js';
import { nota } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { categoriasOrdenadas, sugeridasQueFaltan } from '../../business/catalog-rules.js';

/** Hoja con la lista de categorías. */
export function abrirCategorias() {
  const capa = abrirHoja({
    titulo: 'Categorías del catálogo',
    paso: 'Ordénalas como quieres que aparezcan',
    cuerpo: html`<div data-zona="categorias"></div>`,
    pie: acciones([{ texto: 'Listo', accion: 'listo' }, { texto: 'Nueva categoría', accion: 'nueva', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const zona = el.querySelector('[data-zona="categorias"]');
  const pintar = () => {
    const todas = listar('categoriasCatalogo');
    const modelos = listar('modelos');
    const cuantos = (id) => modelos.filter((m) => m.categoriaId === id && m.activo !== false).length;
    const activas = categoriasOrdenadas(todas);
    const archivadas = categoriasOrdenadas(todas, { incluirArchivadas: true }).filter((c) => c.activo === false);
    const faltan = sugeridasQueFaltan(todas);
    const filaCat = (c, i, n) => html`<li class="fila-categoria" data-categoria="${c.id}">
      <span class="fila-principal"><span class="fila-titulo">${c.nombre}</span><span class="fila-sub">${cuantos(c.id)} ${cuantos(c.id) === 1 ? 'modelo' : 'modelos'}</span></span>
      ${c.activo === false
        ? boton({ texto: 'Recuperar', accion: 'recuperar', tipo: 'texto' })
        : html`<span class="botones-categoria">
          <button type="button" class="boton-icono" data-accion="subir" aria-label="Subir ${c.nombre}"${i === 0 ? html` disabled` : ''}>${icono('abajo', 'sm girado')}</button>
          <button type="button" class="boton-icono" data-accion="bajar" aria-label="Bajar ${c.nombre}"${i === n - 1 ? html` disabled` : ''}>${icono('abajo', 'sm')}</button>
          <button type="button" class="boton-icono" data-accion="editar" aria-label="Cambiar el nombre de ${c.nombre}">${icono('editar', 'sm')}</button>
          <button type="button" class="boton-icono" data-accion="archivar" aria-label="Archivar ${c.nombre}">${icono('archivar', 'sm')}</button>
        </span>`}
    </li>`;
    montar(zona, html`
      ${activas.length ? html`<ul class="lista lista-categorias">${activas.map((c, i) => filaCat(c, i, activas.length))}</ul>` : nota('Aún no hay categorías. Crea las tuyas o agrega las sugeridas.')}
      ${faltan.length ? html`<div class="tarjeta sugeridas"><p class="nota">Sugeridas: ${faltan.join(', ')}.</p>${boton({ texto: faltan.length === 1 ? `Agregar ${faltan[0]}` : 'Agregar las sugeridas', accion: 'sugeridas', tipo: 'secundario' })}</div>` : ''}
      ${archivadas.length ? html`${etiquetaGrupo('Archivadas')}<ul class="lista lista-categorias">${archivadas.map((c, i) => filaCat(c, i, archivadas.length))}</ul>
        ${nota('Una categoría archivada no aparece en los filtros ni al crear modelos; sus modelos no cambian.')}` : ''}`);
    zona.querySelectorAll('[data-categoria]').forEach((li) => {
      const id = li.dataset.categoria;
      const en = (accion, fn) => { const b = li.querySelector(`[data-accion="${accion}"]`); if (b) b.addEventListener('click', (e) => fn(e.currentTarget)); };
      en('subir', (b) => operar(el, b, () => moverCategoria(id, -1)).then(pintar));
      en('bajar', (b) => operar(el, b, () => moverCategoria(id, +1)).then(pintar));
      en('editar', () => abrirEditarCategoria(id, pintar));
      en('archivar', async (b) => { const r = await operar(el, b, () => cambiarEstadoDeCategoria(id, false)); if (r.ok) { notificar('Categoría archivada.'); pintar(); } });
      en('recuperar', async (b) => { const r = await operar(el, b, () => cambiarEstadoDeCategoria(id, true)); if (r.ok) { notificar('Categoría recuperada.', { tipo: 'exito' }); pintar(); } });
    });
    const sug = zona.querySelector('[data-accion="sugeridas"]');
    if (sug) sug.addEventListener('click', async () => { const r = await operar(el, sug, crearCategoriasSugeridas); if (r.ok) { notificar('Categorías agregadas.', { tipo: 'exito' }); pintar(); } });
  };
  pintar();
  el.querySelector('.hoja-pie [data-accion="listo"]').addEventListener('click', capa.cerrar);
  el.querySelector('.hoja-pie [data-accion="nueva"]').addEventListener('click', () => abrirEditarCategoria(null, pintar));
}

/** Nueva categoría (sin id) o cambiar el nombre de una. `alGuardar` vuelve a pintar la lista. */
function abrirEditarCategoria(id, alGuardar) {
  const c = id ? listar('categoriasCatalogo').find((x) => x.id === id) : null;
  if (id && !c) return;
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: c ? 'Cambiar el nombre' : 'Nueva categoría',
    cuerpo: campo({ id: 'cc_nombreCategoria', etiqueta: 'Nombre de la categoría', valor: c ? c.nombre : '', placeholder: 'Ej. Tobilleras' }),
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: c ? 'Guardar' : 'Crear', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => guardarCategoria(c ? c.id : null, { nombre: el.querySelector('#cc_nombreCategoria').value }));
    if (!r.ok) return;
    await capa.cerrar();
    notificar(c ? 'Categoría guardada.' : 'Categoría creada.', { tipo: 'exito' });
    alGuardar();
  });
}

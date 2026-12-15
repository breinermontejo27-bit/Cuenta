// Módulo Materiales (Etapa 6, bloque 1): metales por material (peso, fino, costo y valor de referencia) y sus lotes.
// Se abre desde Más (teléfono) o la barra lateral (computador).

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { html, montar } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { estadoVacio, fila, lista, alTocarFila, paginar, botonMostrarMas, conectarMostrarMas, etiquetaGrupo, insignia } from '../../ui/components/list.js';
import { cifras } from '../../ui/components/cards.js';
import { boton } from '../../ui/components/fields.js';
import { resumenMateriales, situacionLote } from '../../business/materials-rules.js';
import { abrirMaterial } from './material-form.js';
import { abrirCompraMaterial, abrirLote, gramos } from './lot-forms.js';

const coincide = (texto, t) => String(texto || '').toLowerCase().includes(t);

export default {
  id: 'materiales',
  titulo: 'Materiales',
  icono: 'inventario',
  orden: 42,
  grupo: 'Negocio',
  padre: 'mas',
  buscador: 'Buscar material o lote',
  subvistas: [],
  usa: ['materiales', 'lotes', 'movimientosMaterial'],
  accionPrincipal: { texto: 'Comprar material', ejecutar: () => (listar('materiales').length ? abrirCompraMaterial() : abrirMaterial()) },
  hojas: {
    'material:nuevo': () => abrirMaterial(),
    'material:compra': (p) => abrirCompraMaterial(p),
    'lote:detalle': (p) => abrirLote(p),
  },
  encabezado: () => ({ subtitulo: 'Metal en lotes: peso, fino y valor' }),
  dibujar(contenedor, { busqueda }) {
    const materiales = listar('materiales');
    if (!materiales.length) {
      montar(contenedor, html`${estadoVacio({ icono: 'inventario', titulo: 'Aún no tienes materiales', texto: 'Crea el primero (por ejemplo, Oro 18k) para registrar compras de metal por lotes.' })}
        ${boton({ texto: 'Nuevo material', accion: 'nuevo-material', tipo: 'primario', bloque: true })}`);
      contenedor.querySelector('[data-accion="nuevo-material"]').addEventListener('click', () => abrirMaterial());
      return;
    }
    const dia = hoy();
    const lotes = listar('lotes');
    const movs = listar('movimientosMaterial');
    const resumen = resumenMateriales(materiales, lotes, movs, dia);
    const porId = new Map(materiales.map((m) => [m.id, m]));
    const t = String(busqueda || '').trim().toLowerCase();
    const visiblesMat = t ? resumen.filter((r) => coincide(r.material.nombre, t)) : resumen;
    const lotesFiltrados = lotes
      .filter((l) => !t || coincide(l.codigo, t) || coincide(l.descripcion, t) || coincide(l.vendedor, t) || coincide((porId.get(l.materialId) || {}).nombre, t))
      .map((l) => ({ l, s: situacionLote(l, movs, porId.get(l.materialId), dia) }))
      // Primero los que tienen metal; dentro, los más recientes.
      .sort((a, b) => (b.s.disponible > 0) - (a.s.disponible > 0) || String(b.l.fecha).localeCompare(String(a.l.fecha)) || String(b.l.codigo).localeCompare(String(a.l.codigo)));
    const totalCosto = resumen.reduce((s, r) => s + r.costo, 0);
    const conRef = resumen.filter((r) => r.valorReferencia !== null);
    const totalRef = conRef.reduce((s, r) => s + r.valorReferencia, 0);
    const pag = paginar(lotesFiltrados, `lotes|${t}`);
    montar(contenedor, html`
      ${t ? '' : cifras([
        { etiqueta: 'Costo del metal', valor: dinero(totalCosto) },
        { etiqueta: 'A precio de referencia', valor: conRef.length ? dinero(totalRef) : 'Sin precio' },
      ])}
      ${etiquetaGrupo('Materiales', String(visiblesMat.length))}
      ${lista(visiblesMat.map((r) => fila({
        datos: { material: r.material.id }, icono: 'inventario', titulo: r.material.nombre,
        sub: `${gramos(r.peso)} · fino ${gramos(r.fino)} · ${r.lotes} lote${r.lotes === 1 ? '' : 's'}`,
        sub2: r.precio ? `Referencia ${dinero(r.precio.precio)}/g fino (${fecha(r.precio.fecha)})` : 'Sin precio de referencia',
        valor: dinero(r.costo),
      })))}
      ${t ? '' : boton({ texto: 'Nuevo material', accion: 'nuevo-material', bloque: true })}
      ${etiquetaGrupo('Lotes', String(lotesFiltrados.length))}
      ${lotesFiltrados.length ? lista(pag.visibles.map(({ l, s }) => fila({
        datos: { lote: l.id }, icono: 'inventario', titulo: `${l.codigo} · ${(porId.get(l.materialId) || {}).nombre || 'Material'}`,
        sub: `${fecha(l.fecha)}${l.descripcion ? ' · ' + l.descripcion : ''}${l.vendedor ? ' · ' + l.vendedor : ''}`,
        sub2: `Queda ${gramos(s.disponible)} de ${gramos(l.pesoNeto)} · ley ${s.ley || '—'}`,
        valor: dinero(s.costo),
        insignias: s.disponible > 0 ? [] : [insignia('neutra', 'Agotado')],
      }))) : html`<p class="nota">${t ? 'Ningún lote coincide.' : 'Aún no hay lotes. Toca "Comprar material".'}</p>`}
      ${botonMostrarMas(pag)}`);
    alTocarFila(contenedor, 'material', (id) => abrirMaterial(id));
    alTocarFila(contenedor, 'lote', (id) => abrirLote({ id }));
    const nuevo = contenedor.querySelector('[data-accion="nuevo-material"]');
    if (nuevo) nuevo.addEventListener('click', () => abrirMaterial());
    conectarMostrarMas(contenedor, () => this.dibujar(contenedor, { busqueda }));
  },
};

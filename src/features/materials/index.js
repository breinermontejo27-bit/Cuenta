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
import { inventarioValorizado, pesoEnOrden } from '../../business/fabrication-rules.js';
import { abrirMaterial } from './material-form.js';
import { abrirCompraMaterial, abrirLote, gramos } from './lot-forms.js';
import { abrirTransformacion, abrirDetalleTransformacion, opcionesLotes } from './transform-form.js';
import { abrirNuevaOrden, abrirOrden, abrirTerminarOrden, ESTADO_ORDEN } from './work-orders.js';

const coincide = (texto, t) => String(texto || '').toLowerCase().includes(t);

export default {
  id: 'materiales',
  titulo: 'Materiales',
  icono: 'inventario',
  orden: 42,
  grupo: 'Negocio',
  padre: 'mas',
  buscador: (sub) => (sub === 'taller' ? 'Buscar orden o transformación' : 'Buscar material o lote'),
  subvistas: [{ id: 'materiales', titulo: 'Metales' }, { id: 'taller', titulo: 'Taller' }],
  usa: ['materiales', 'lotes', 'movimientosMaterial', 'transformaciones', 'ordenesTrabajo', 'inventario'],
  accionPrincipal: {
    texto: (sub) => (sub === 'taller' ? 'Nueva orden de trabajo' : 'Comprar material'),
    ejecutar: ({ sub } = {}) => (sub === 'taller' ? abrirNuevaOrden() : listar('materiales').length ? abrirCompraMaterial() : abrirMaterial()),
  },
  hojas: {
    'material:nuevo': () => abrirMaterial(),
    'material:compra': (p) => abrirCompraMaterial(p),
    'lote:detalle': (p) => abrirLote(p),
    'transformacion:nueva': () => abrirTransformacion(),
    'transformacion:ver': (p) => abrirDetalleTransformacion(p),
    'orden:nueva': () => abrirNuevaOrden(),
    'orden:ver': (p) => abrirOrden(p),
    'orden:terminar': ({ id }) => abrirTerminarOrden(id),
  },
  encabezado: ({ sub } = {}) => ({ subtitulo: sub === 'taller' ? 'Fundiciones, aleaciones y piezas en el taller' : 'Metal en lotes: peso, fino y valor' }),
  dibujar(contenedor, { sub, busqueda }) {
    if (sub === 'taller') { dibujarTaller(contenedor, busqueda); return; }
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
        sub: `Fino ${gramos(r.fino)}${r.precio ? ` · ref. ${dinero(r.precio.precio)}/g` : ''}`,
        sub2: `Costo ${dinero(r.costo)}`,
        valor: gramos(r.peso),
        insignias: r.precio ? [] : [insignia('aviso', 'Sin precio')],
      })))}
      ${t ? '' : boton({ texto: 'Nuevo material', accion: 'nuevo-material', bloque: true })}
      ${etiquetaGrupo('Lotes', String(lotesFiltrados.length))}
      ${lotesFiltrados.length ? lista(pag.visibles.map(({ l, s }) => fila({
        datos: { lote: l.id }, icono: 'inventario', titulo: l.codigo,
        sub: `${(porId.get(l.materialId) || {}).nombre || 'Material'} · ${fecha(l.fecha)}`,
        sub2: `${dinero(s.costo)}${l.descripcion ? ' · ' + l.descripcion : ''}`,
        valor: gramos(s.disponible),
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

/** Subvista Taller (Etapa 6, bloque 4): inventario valorizado, órdenes de trabajo y transformaciones. */
function dibujarTaller(contenedor, busqueda) {
  const t = String(busqueda || '').trim().toLowerCase();
  const ordenes = listar('ordenesTrabajo');
  const transf = listar('transformaciones');
  const lotes = listar('lotes');
  const v = inventarioValorizado({ inventario: listar('inventario'), materiales: listar('materiales'), lotes, movimientos: listar('movimientosMaterial'), ordenes }, hoy());
  const codigo = new Map(lotes.map((l) => [l.id, l.codigo]));
  const peso = { abierta: 0, terminada: 1, cancelada: 2 };
  const ords = ordenes.filter((o) => !t || coincide(o.descripcion, t) || coincide(o.numero, t))
    .sort((a, b) => peso[a.estado] - peso[b.estado] || Number(b.numero) - Number(a.numero));
  const trs = transf.filter((x) => !t || coincide(x.numero, t) || coincide(x.notas, t) || x.origen.some((o) => coincide(codigo.get(o.loteId), t)))
    .sort((a, b) => Number(b.numero) - Number(a.numero));
  const pag = paginar(ords, `ordenes|${t}`);
  montar(contenedor, html`
    ${t ? '' : cifras([
      { etiqueta: 'En el taller', valor: dinero(v.enProceso) },
      { etiqueta: 'Órdenes abiertas', valor: String(v.ordenesAbiertas) },
    ])}
    ${t ? '' : html`${etiquetaGrupo('Inventario valorizado', dinero(v.total))}
      <div class="tarjeta"><dl class="lineas">
        <div class="linea"><dt>Productos (a costo)</dt><dd class="cifra-linea">${dinero(v.productos)}</dd></div>
        <div class="linea"><dt>Metal en lotes (a costo)</dt><dd class="cifra-linea">${dinero(v.metalesCosto)}</dd></div>
        <div class="linea"><dt>Material en el taller</dt><dd class="cifra-linea">${dinero(v.enProceso)}</dd></div>
        <div class="linea fuerte"><dt>Total</dt><dd class="cifra-linea">${dinero(v.total)}</dd></div>
      </dl>${v.metalesReferencia > 0 ? html`<p class="nota">Metal a precio de referencia: ${dinero(v.metalesReferencia)}${v.lotesSinPrecio ? ` (${v.lotesSinPrecio} lote(s) sin precio)` : ''}.</p>` : ''}</div>`}
    ${etiquetaGrupo('Órdenes de trabajo', String(ords.length))}
    ${ords.length ? lista(pag.visibles.map((o) => fila({
      datos: { orden: o.id }, icono: 'inventario', titulo: o.descripcion,
      sub: `Nº ${o.numero} · ${fecha(o.fecha)}`,
      sub2: o.estado === 'abierta' ? `Material ${gramos(pesoEnOrden(o))}` : '',
      valor: dinero(o.costo || 0),
      insignias: [insignia(...ESTADO_ORDEN[o.estado])],
    }))) : html`<p class="nota">${t ? 'Ninguna orden coincide.' : 'Aún no hay órdenes. Toca "Nueva orden de trabajo".'}</p>`}
    ${botonMostrarMas(pag)}
    ${etiquetaGrupo('Fundiciones y aleaciones', String(trs.length))}
    ${trs.length ? lista(trs.map((x) => fila({
      datos: { transformacion: x.id }, icono: 'inventario',
      titulo: `${x.tipo === 'aleacion' ? 'Aleación' : 'Fundición'} Nº ${x.numero}`,
      sub: `${fecha(x.fecha)} · ${x.origen.map((o) => codigo.get(o.loteId) || 'Lote').join(', ')}`,
      sub2: `Merma ${gramos(x.merma)}`,
      valor: dinero(x.costoTotal),
    }))) : html`<p class="nota">${t ? 'Ninguna coincide.' : 'Funde o alea metal de tus lotes; la merma pasa al costo del metal que queda.'}</p>`}
    ${t ? '' : boton({ texto: 'Nueva fundición o aleación', accion: 'nueva-transformacion', bloque: true })}`);
  alTocarFila(contenedor, 'orden', (id) => abrirOrden({ id }));
  alTocarFila(contenedor, 'transformacion', (id) => abrirDetalleTransformacion({ id }));
  const nt = contenedor.querySelector('[data-accion="nueva-transformacion"]');
  if (nt) nt.addEventListener('click', () => (opcionesLotes().length ? abrirTransformacion() : abrirCompraMaterial()));
  conectarMostrarMas(contenedor, () => dibujarTaller(contenedor, busqueda));
}

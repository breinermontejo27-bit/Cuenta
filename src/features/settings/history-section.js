// Ajustes › Elementos eliminados y Ajustes › Historial de cambios (Etapa 3, docs/05).
// Eliminados: clientes, productos y gastos borrados (borrado lógico); se pueden recuperar con un toque.
// Historial: lo que cambió, cuándo y por quién; "Verificar" comprueba que nadie alteró el historial por fuera.

import { boton } from '../../ui/components/fields.js';
import { listarEliminados, recuperarEliminado } from '../../operations/eliminados.js';
import { historialDeCambios, verificarHistorial } from '../../operations/historial.js';
import { informarError } from '../../core/errors.js';
import { html, montar } from '../../ui/html.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { estadoVacio, insignia } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';

const NOMBRES = { clientes: 'Clientes', inventario: 'Productos', gastos: 'Gastos', ventas: 'Ventas', pedidos: 'Pendientes', movimientos: 'Movimientos de inventario', ajustes: 'Ajustes', negocios: 'Negocio', usuarios: 'Usuarios', proveedores: 'Proveedores', compras: 'Compras a proveedores', materiales: 'Materiales', lotes: 'Lotes', movimientosMaterial: 'Movimientos de material', modelos: 'Modelos del catálogo', categoriasCatalogo: 'Categorías del catálogo', todo: 'Todos los datos' };
const SINGULAR = { clientes: 'cliente', inventario: 'producto', gastos: 'gasto', ventas: 'venta', pedidos: 'pendiente', movimientos: 'movimiento', ajustes: 'ajustes', negocios: 'negocio', usuarios: 'usuario', proveedores: 'proveedor', compras: 'compra', materiales: 'material', lotes: 'lote', movimientosMaterial: 'movimiento de material', modelos: 'modelo del catálogo', categoriasCatalogo: 'categoría del catálogo' };
const ACCIONES = { crear: 'Creó', modificar: 'Cambió', eliminar: 'Eliminó', recuperar: 'Recuperó', anular: 'Anuló', borrar: 'Borró', 'reemplazar todo': 'Reemplazó todo', 'migrar a v2': 'Actualizó la estructura', 'revertir migración a v2': 'Revirtió la actualización' };
const fechaHora = (iso) => (iso ? new Date(iso).toLocaleString('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const nombreDe = (c, r) => {
  if (!r) return '';
  if (c === 'gastos') return [r.fecha, r.descripcion, r.monto !== undefined ? `$${r.monto}` : ''].filter(Boolean).join(' · ');
  return r.nombre || r.clienteNombre || r.descripcion || r.productoNombre || '';
};
const valorCorto = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return t.length > 80 ? t.slice(0, 77) + '…' : t;
};
const titulo = (e) => `${ACCIONES[e.accion] || e.accion}${e.coleccion === '*' ? '' : ' ' + (SINGULAR[e.coleccion] || NOMBRES[e.coleccion] || e.coleccion)}`;

/** Ajustes › Elementos eliminados. */
export function abrirEliminados() {
  const capa = abrirHoja({ titulo: 'Elementos eliminados', cuerpo: html`<div data-zona="eliminados"></div>` });
  const zona = capa.elemento.querySelector('[data-zona="eliminados"]');
  const pintar = () => {
    let grupos;
    try { grupos = listarEliminados(); } catch (e) { informarError(e, 'eliminados'); return; }
    const hay = Object.values(grupos).some((l) => l.length);
    montar(zona, hay ? html`
      <p class="nota">Lo que eliminas no se borra de verdad: queda aquí y puedes recuperarlo con todos sus datos.</p>
      ${Object.entries(grupos).filter(([, l]) => l.length).map(([c, l]) => html`
        <section class="seccion"><h3 class="seccion-titulo">${NOMBRES[c]} (${l.length})</h3>
          <ul class="lista">${l.map((r) => html`<li><div class="fila">
            <span class="fila-principal"><span class="fila-titulo">${nombreDe(c, r) || r.id}</span>
              <span class="fila-sub">Eliminado ${fechaHora((r.eliminacion || {}).fecha)}${(r.eliminacion || {}).motivo ? ` · ${r.eliminacion.motivo}` : ''}</span></span>
            <button type="button" class="btn btn-secundario" data-recuperar="${c}|${r.id}">Recuperar</button>
          </div></li>`)}</ul></section>`)}`
      : estadoVacio({ icono: 'borrar', titulo: 'No hay nada eliminado', texto: 'Cuando elimines un cliente, un producto, un gasto o un proveedor, aparecerá aquí por si necesitas recuperarlo.' }));
    zona.querySelectorAll('[data-recuperar]').forEach((b) => b.addEventListener('click', async () => {
      const [c, id] = b.dataset.recuperar.split('|');
      const r = await operar(zona, b, () => recuperarEliminado(c, id));
      if (r.ok) { notificar(`Se recuperó el ${SINGULAR[c]}`, { tipo: 'exito' }); pintar(); }
    }));
  };
  pintar();
  return capa;
}

function detalleCambio(e) {
  const campos = [...new Set([...Object.keys(e.antes || {}), ...Object.keys(e.despues || {})])];
  abrirHoja({
    titulo: titulo(e),
    paso: fechaHora(e.fecha),
    cuerpo: html`
      <div class="tarjeta"><dl class="lineas">
        <div class="linea"><dt>Quién</dt><dd>${e.usuarioId || 'sistema'}</dd></div>
        <div class="linea"><dt>Registro</dt><dd>${e.registroId}</dd></div>
        ${e.motivo ? html`<div class="linea"><dt>Motivo</dt><dd>${e.motivo}</dd></div>` : ''}
      </dl></div>
      ${campos.length ? html`<h3 class="seccion-titulo">Campos</h3><div class="tarjeta"><dl class="lineas">${campos.map((k) => html`
        <div class="linea"><dt>${k}</dt><dd>${e.accion === 'crear' ? valorCorto((e.despues || {})[k]) : `${valorCorto((e.antes || {})[k])} → ${valorCorto((e.despues || {})[k])}`}</dd></div>`)}</dl></div>` : ''}`,
  });
}

/** Ajustes › Historial de cambios. */
export async function abrirHistorial() {
  let entradas;
  try { entradas = await historialDeCambios({ limite: 300 }); } catch (e) { informarError(e, 'historial'); return null; }
  const capa = abrirHoja({
    titulo: 'Historial de cambios',
    cuerpo: html`
      <div data-zona="verificacion"></div>
      ${boton({ texto: 'Verificar que el historial está intacto', accion: 'verificar', tipo: 'secundario', bloque: true })}
      ${entradas.length ? html`<p class="nota">Últimos ${entradas.length} cambios, el más reciente primero.</p>
        <ul class="lista">${entradas.map((e, i) => html`<li><button type="button" class="fila" data-entrada="${i}">
          <span class="fila-principal"><span class="fila-titulo">${titulo(e)}${nombreDe(e.coleccion, e.registro) ? `: ${nombreDe(e.coleccion, e.registro)}` : ''}</span>
            <span class="fila-sub">${fechaHora(e.fecha)}${e.motivo ? ` · ${e.motivo}` : ''}</span></span>
          ${['eliminar', 'borrar', 'anular'].includes(e.accion) ? insignia('aviso', ACCIONES[e.accion]) : ''}
        </button></li>`)}</ul>`
      : estadoVacio({ icono: 'facturas', titulo: 'Todavía no hay cambios', texto: 'Desde esta versión, cada venta, gasto o cambio que hagas queda anotado aquí.' })}`,
  });
  const el = capa.elemento;
  el.querySelectorAll('[data-entrada]').forEach((b) => b.addEventListener('click', () => detalleCambio(entradas[Number(b.dataset.entrada)])));
  el.querySelector('[data-accion="verificar"]').addEventListener('click', async (ev) => {
    const r = await operar(el, ev.currentTarget, () => verificarHistorial());
    if (!r.ok) return;
    const v = r.valor;
    montar(el.querySelector('[data-zona="verificacion"]'), v.ok
      ? html`<div class="tarjeta"><p class="pos" data-verificacion="ok">Historial intacto: ${v.total} ${v.total === 1 ? 'cambio revisado' : 'cambios revisados'}.</p></div>`
      : html`<div class="tarjeta"><p class="neg" data-verificacion="rota">El historial fue alterado fuera de la app (${v.motivo}, entrada ${v.rotaEn}). Tus datos no cambiaron, pero el historial ya no es confiable desde ese punto.</p></div>`);
  });
  return capa;
}

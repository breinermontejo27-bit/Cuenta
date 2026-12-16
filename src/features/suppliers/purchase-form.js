// Compra a proveedor (Etapa 6, bloque 3): proveedor, líneas de producto o de material, pago (todo, una parte o a
// crédito) y si ya llegó la mercancía (las existencias suben al recibir).

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { pedirHoja } from '../../core/navigation.js';
import { html, montar } from '../../ui/html.js';
import { dinero, OPCIONES_MEDIO } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton, botonTexto, interruptor } from '../../ui/components/fields.js';
import { segmentos, conectarSegmentos } from '../../ui/components/segmented.js';
import { nota, tarjetaLineas } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { registrarCompra } from '../../operations/suppliers.js';
import { valorLinea } from '../../business/suppliers-rules.js';
import { leyDeQuilates } from '../../business/materials-rules.js';
import { abrirProveedor } from './supplier-form.js';

const FORMAS = [['total', 'Pagada completa'], ['parcial', 'Una parte'], ['credito', 'A crédito']];

/** Campos de una línea. Los ids llevan el índice ("ln0_cantidad") para mostrar cada error junto a su campo. */
function camposLinea(l, i, productos, materiales) {
  const id = (c) => `ln${i}_${c}`;
  const quitar = botonTexto('Quitar línea', `quitar-${i}`, true);
  if (l.tipo === 'material') {
    return html`<div class="tarjeta linea-compra" data-linea="${i}">
      <p class="seccion-titulo">Línea ${i + 1} · material</p>
      ${campo({ id: id('material'), etiqueta: 'Material', tipo: 'select', opciones: materiales.map((m) => [m.id, m.nombre]), valor: l.materialId })}
      ${campo({ id: id('descripcion'), etiqueta: 'Descripción (opcional)', valor: l.descripcion || '', placeholder: 'Ej. Granalla, lámina' })}
      ${filaCampos(campo({ id: id('pesoNeto'), etiqueta: 'Peso neto (g)', tipo: 'number', modo: 'decimal', valor: l.pesoNeto || '', placeholder: '0' }), campo({ id: id('quilates'), etiqueta: 'Quilates', tipo: 'number', modo: 'decimal', valor: l.quilates || '', placeholder: 'Ej. 18' }))}
      ${filaCampos(campo({ id: id('ley'), etiqueta: 'Ley (milésimas)', tipo: 'number', modo: 'decimal', valor: l.leyDeclarada || '', placeholder: 'Ej. 750' }), campo({ id: id('costo'), etiqueta: 'Costo total', tipo: 'number', dinero: true, valor: l.costo || '', placeholder: '0' }))}
      ${quitar}</div>`;
  }
  return html`<div class="tarjeta linea-compra" data-linea="${i}">
    <p class="seccion-titulo">Línea ${i + 1} · producto</p>
    ${campo({ id: id('productoCompra'), etiqueta: 'Producto', tipo: 'select', opciones: productos.map((p) => [p.id, p.nombre]), valor: l.productoId })}
    ${filaCampos(campo({ id: id('cantidad'), etiqueta: 'Cantidad', tipo: 'number', valor: l.cantidad || '', placeholder: '0' }), campo({ id: id('costo'), etiqueta: 'Costo por unidad', tipo: 'number', dinero: true, valor: l.costoUnitario || '', placeholder: '0' }))}
    ${quitar}</div>`;
}

/** Nueva compra a proveedor. */
export function abrirCompra({ proveedorId } = {}) {
  const proveedores = listar('proveedores');
  if (!proveedores.length) {
    notificar('Primero crea el proveedor.');
    abrirProveedor(null, (pv) => abrirCompra({ proveedorId: pv.id }));
    return;
  }
  const productos = listar('inventario');
  const materiales = listar('materiales').filter((m) => m.activo !== false);
  const est = { lineas: [], forma: 'total' };
  const capa = abrirHoja({
    titulo: 'Nueva compra',
    paso: 'A un proveedor: productos o material',
    cuerpo: html`
      ${filaCampos(
        campo({ id: 'cp_proveedor', etiqueta: 'Proveedor', tipo: 'select', opciones: proveedores.map((p) => [p.id, p.nombre]), valor: proveedorId || proveedores[0].id }),
        campo({ id: 'cp_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() }))}
      <div data-zona="lineas"></div>
      <div class="fila-campos">
        ${productos.length ? boton({ texto: 'Agregar producto', accion: 'agregar-producto' }) : ''}
        ${materiales.length ? boton({ texto: 'Agregar material', accion: 'agregar-material' }) : ''}
      </div>
      ${!productos.length && !materiales.length ? nota('No hay productos ni materiales: créalos primero en Inventario o en Materiales.') : ''}
      <div data-zona="total"></div>
      <div class="campo"><span class="etiqueta-campo">Pago</span>${segmentos('forma-pago', FORMAS, 'total')}</div>
      <div data-zona="pago">
        <div data-zona="monto" hidden>${campo({ id: 'cp_montoPago', etiqueta: 'Cuánto pagas ahora', tipo: 'number', dinero: true, placeholder: '0' })}</div>
        <div class="campo"><span class="etiqueta-campo">Medio</span>${segmentos('medio-compra', OPCIONES_MEDIO, 'efectivo')}</div>
      </div>
      ${interruptor('cp_recibida', '¿Ya llegó todo? (sube las existencias)', true)}
      ${campo({ id: 'cp_notas', etiqueta: 'Notas', tipo: 'textarea', placeholder: 'Ej. número de factura del proveedor' })}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Registrar compra', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const $ = (s) => el.querySelector(s);
  const zona = $('[data-zona="lineas"]');
  const total = () => est.lineas.reduce((s, l) => s + valorLinea({ ...l, costo: Number(l.costo) || 0 }), 0);
  const pintarTotal = () => montar($('[data-zona="total"]'), est.lineas.length ? tarjetaLineas([['Total de la compra', dinero(total()), 'fuerte total']]) : html``);
  const pintarLineas = () => {
    montar(zona, html`${est.lineas.map((l, i) => camposLinea(l, i, productos, materiales))}`);
    est.lineas.forEach((l, i) => {
      const q = zona.querySelector(`[data-accion="quitar-${i}"]`);
      if (q) q.addEventListener('click', () => { est.lineas.splice(i, 1); pintarLineas(); });
    });
    pintarTotal();
  };
  // Lo escrito en cada línea se guarda en el estado (así sobrevive al agregar o quitar líneas).
  const CAMPO = { productoCompra: 'productoId', cantidad: 'cantidad', costo: null, material: 'materialId', descripcion: 'descripcion', pesoNeto: 'pesoNeto', quilates: 'quilates', ley: 'leyDeclarada' };
  const leer = (e) => {
    const m = /^ln(\d+)_(\w+)$/.exec(e.target.id || '');
    if (!m) return;
    const l = est.lineas[Number(m[1])];
    if (!l) return;
    const clave = m[2] === 'costo' ? (l.tipo === 'material' ? 'costo' : 'costoUnitario') : CAMPO[m[2]];
    if (clave) l[clave] = e.target.value;
    if (m[2] === 'quilates') {
      const ley = leyDeQuilates(e.target.value);
      if (ley) { l.leyDeclarada = String(ley); const c = zona.querySelector(`#ln${m[1]}_ley`); if (c) c.value = ley; }
    }
    pintarTotal();
  };
  zona.addEventListener('input', leer);
  zona.addEventListener('change', leer);
  const ap = $('[data-accion="agregar-producto"]');
  if (ap) ap.addEventListener('click', () => { est.lineas.push({ tipo: 'producto', productoId: productos[0].id, cantidad: '', costoUnitario: productos[0].costo || '' }); pintarLineas(); });
  const am = $('[data-accion="agregar-material"]');
  if (am) am.addEventListener('click', () => { est.lineas.push({ tipo: 'material', materialId: materiales[0].id }); pintarLineas(); });
  conectarSegmentos(el, 'forma-pago', (f) => { est.forma = f; $('[data-zona="monto"]').hidden = f !== 'parcial'; $('[data-zona="pago"]').hidden = f === 'credito'; });
  const medio = conectarSegmentos(el, 'medio-compra');
  $('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  $('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const monto = est.forma === 'total' ? total() : est.forma === 'parcial' ? valor(el, 'cp_montoPago') : 0;
    const r = await operar(el, e.currentTarget, () => registrarCompra({
      proveedorId: valor(el, 'cp_proveedor'), fecha: valor(el, 'cp_fecha'), notas: valor(el, 'cp_notas'),
      lineas: est.lineas, pago: { monto, metodo: medio() || 'efectivo' }, recibidaYa: valor(el, 'cp_recibida'),
    }));
    if (r.ok) {
      await capa.cerrar();
      notificar(`Compra Nº ${r.valor.numero} registrada.`, { tipo: 'exito' });
      pedirHoja('compra:detalle', { id: r.valor.id });
    }
  });
  pintarLineas();
}

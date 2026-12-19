// Campos del pago con oro o plata (Etapa 6, bloque 2b). Los usan el abono a un crédito y el pago mixto de una venta.
// Solo presentación: el cálculo (fino, precio de referencia, valor) llega como función desde la pantalla, que lo toma de
// business/materials-rules.js (la capa ui no importa reglas de negocio).

import { html, montar } from '../html.js';
import { dinero } from '../format.js';
import { campo, filaCampos } from './fields.js';

const gramos = (n) => (Number(n) || 0).toLocaleString('es', { maximumFractionDigits: 3 }) + ' g';

/**
 * Campos: material, peso neto, quilates o ley, valor acordado y descripción. Los ids llevan el prefijo `p`
 * (p. ej. "abm_pesoNeto"), así los errores de la regla (pesoNeto, ley, valorMetal…) aparecen junto a su campo.
 * @param {string} p  prefijo de los ids
 * @param {Array} materiales  materiales activos
 * @param {Object} [v]  valores ya escritos (para volver a pintar)
 */
export function camposMetal(p, materiales, v = {}) {
  return html`<div class="pago-metal" data-pago-metal="${p}">
    ${campo({ id: `${p}_material`, etiqueta: 'Material que entrega el cliente', tipo: 'select', opciones: materiales.map((m) => [m.id, m.nombre]), valor: v.materialId || (materiales[0] && materiales[0].id) })}
    ${filaCampos(
      campo({ id: `${p}_pesoNeto`, etiqueta: 'Peso neto (g)', tipo: 'number', modo: 'decimal', valor: v.pesoNeto || '', placeholder: '0' }),
      campo({ id: `${p}_quilates`, etiqueta: 'Quilates', tipo: 'number', modo: 'decimal', valor: v.quilates || '', placeholder: 'Ej. 18' }))}
    ${campo({ id: `${p}_ley`, etiqueta: 'Ley (milésimas)', tipo: 'number', modo: 'decimal', valor: v.leyDeclarada || '', placeholder: 'Ej. 750', ayuda: 'Se llena con los quilates; puedes corregirla.' })}
    ${campo({ id: `${p}_precioGramo`, etiqueta: 'Precio por gramo', tipo: 'number', dinero: true, valor: v.precioGramo || '', placeholder: '0', ayuda: 'Lo que pagas por cada gramo de lo que entrega el cliente (por ejemplo, el gramo de 18 k).' })}
    <div class="tarjeta calculo-metal" data-metal-cuenta></div>
    ${campo({ id: `${p}_valorMetal`, etiqueta: 'Valor del oro o la plata (peso × precio por gramo)', tipo: 'number', dinero: true, valor: v.valor || '', placeholder: '0' })}
    <p class="nota" data-metal-calculo></p>
    ${campo({ id: `${p}_descripcion`, etiqueta: 'Descripción (opcional)', valor: v.descripcion || '', placeholder: 'Ej. Anillo roto, cadena' })}
  </div>`;
}

/**
 * Conecta los campos (pedido del dueño): quilates → ley; precio por gramo (lleno con la referencia del material
 * convertida a la ley, mientras no se escriba a mano); valor = peso × precio por gramo, a la vista y sin escribirlo.
 * Devuelve `leer()` con el formulario para la regla pagoConMetal.
 * @param {{ calcular: (materialId, peso, ley) => { fino, precioPorGramoFino, valorCalculado },
 *           leyDeQuilates: (k) => number, alCambiar?: (datos) => void }} opciones
 */
export function conectarMetal(el, p, { calcular, leyDeQuilates, alCambiar }) {
  const $ = (n) => el.querySelector(`#${p}_${n}`);
  if (!$('material')) return () => null;
  let precioEditado = $('precioGramo').value !== '';
  $('valorMetal').readOnly = true;
  const leer = () => ({
    materialId: $('material').value, pesoNeto: $('pesoNeto').value, quilates: $('quilates').value,
    leyDeclarada: $('ley').value, precioGramo: $('precioGramo').value, valor: $('valorMetal').value, descripcion: $('descripcion').value,
  });
  const recalcular = () => {
    const peso = Number($('pesoNeto').value) || 0;
    const ley = Number($('ley').value) || 0;
    const c = calcular($('material').value, peso, ley);
    // Precio del gramo de lo que entrega el cliente = precio del gramo fino × ley / 1000 (18 k = 750).
    if (!precioEditado) $('precioGramo').value = c.precioPorGramoFino > 0 && ley > 0 ? String(Math.round(c.precioPorGramoFino * ley / 1000)) : '';
    const precio = Number($('precioGramo').value) || 0;
    const valor = Math.round(peso * precio * 100) / 100;
    $('valorMetal').value = valor > 0 ? String(valor) : '';
    const cuenta = el.querySelector(`[data-pago-metal="${p}"] [data-metal-cuenta]`);
    montar(cuenta, peso > 0 && precio > 0
      ? html`<span class="linea-sub">${gramos(peso)} × ${dinero(precio)} por gramo</span><strong class="num">= ${dinero(valor)}</strong>`
      : html`<span class="linea-sub">Escribe el peso y el precio por gramo para ver cuánto vale.</span>`);
    const caja = el.querySelector(`[data-pago-metal="${p}"] [data-metal-calculo]`);
    caja.textContent = peso > 0 && ley > 0
      ? `Fino: ${gramos(c.fino)}${c.precioPorGramoFino > 0 ? ` · referencia ${dinero(c.precioPorGramoFino)} por gramo fino` : ' · este material no tiene precio de referencia: escribe el precio por gramo.'}`
      : '';
    if (alCambiar) alCambiar(leer());
  };
  $('quilates').addEventListener('input', () => { const ley = leyDeQuilates($('quilates').value); if (ley) $('ley').value = ley; recalcular(); });
  ['pesoNeto', 'ley'].forEach((n) => $(n).addEventListener('input', recalcular));
  $('material').addEventListener('change', recalcular);
  $('precioGramo').addEventListener('input', () => { precioEditado = $('precioGramo').value !== ''; recalcular(); });
  $('descripcion').addEventListener('input', () => { if (alCambiar) alCambiar(leer()); });
  recalcular();
  return leer;
}

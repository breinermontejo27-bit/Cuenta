// Campos del pago con oro o plata (Etapa 6, bloque 2b). Los usan el abono a un crédito y el pago mixto de una venta.
// Solo presentación: el cálculo (fino, precio de referencia, valor) llega como función desde la pantalla, que lo toma de
// business/materials-rules.js (la capa ui no importa reglas de negocio).

import { html } from '../html.js';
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
    <p class="nota" data-metal-calculo></p>
    ${campo({ id: `${p}_valorMetal`, etiqueta: 'Valor acordado', tipo: 'number', dinero: true, valor: v.valor || '', placeholder: '0', ayuda: 'Lo que se le reconoce al cliente. Empieza con el valor calculado y lo puedes cambiar.' })}
    ${campo({ id: `${p}_descripcion`, etiqueta: 'Descripción (opcional)', valor: v.descripcion || '', placeholder: 'Ej. Anillo roto, cadena' })}
  </div>`;
}

/**
 * Conecta los campos: quilates → ley, cálculo a la vista y valor acordado lleno con el calculado mientras no se
 * escriba a mano. Devuelve `leer()` con el formulario para la regla pagoConMetal.
 * @param {{ calcular: (materialId, peso, ley) => { fino, precioPorGramoFino, valorCalculado },
 *           leyDeQuilates: (k) => number, alCambiar?: (datos) => void }} opciones
 */
export function conectarMetal(el, p, { calcular, leyDeQuilates, alCambiar }) {
  const $ = (n) => el.querySelector(`#${p}_${n}`);
  if (!$('material')) return () => null;
  let editado = $('valorMetal').value !== '';
  const leer = () => ({
    materialId: $('material').value, pesoNeto: $('pesoNeto').value, quilates: $('quilates').value,
    leyDeclarada: $('ley').value, valor: $('valorMetal').value, descripcion: $('descripcion').value,
  });
  const recalcular = () => {
    const peso = Number($('pesoNeto').value) || 0;
    const ley = Number($('ley').value) || 0;
    const c = calcular($('material').value, peso, ley);
    const caja = el.querySelector(`[data-pago-metal="${p}"] [data-metal-calculo]`);
    if (peso > 0 && ley > 0) {
      caja.textContent = c.precioPorGramoFino > 0
        ? `Fino: ${gramos(c.fino)} · referencia ${dinero(c.precioPorGramoFino)} por gramo fino · valor calculado ${dinero(c.valorCalculado)}`
        : `Fino: ${gramos(c.fino)} · este material no tiene precio de referencia: escribe el valor acordado.`;
    } else caja.textContent = '';
    if (!editado) $('valorMetal').value = c.valorCalculado > 0 ? String(c.valorCalculado) : '';
    if (alCambiar) alCambiar(leer());
  };
  $('quilates').addEventListener('input', () => { const ley = leyDeQuilates($('quilates').value); if (ley) $('ley').value = ley; recalcular(); });
  ['pesoNeto', 'ley'].forEach((n) => $(n).addEventListener('input', recalcular));
  $('material').addEventListener('change', recalcular);
  $('valorMetal').addEventListener('input', () => { editado = $('valorMetal').value !== ''; if (alCambiar) alCambiar(leer()); });
  $('descripcion').addEventListener('input', () => { if (alCambiar) alCambiar(leer()); });
  recalcular();
  return leer;
}

// Ajustes › Garantía (ficha técnica de joyería, dic-2026). Textos que el negocio define para la "Ficha técnica y
// constancia de garantía". Vienen vacíos: la app no propone condiciones. Se pueden cambiar también al generar cada
// ficha, solo para ese documento.

import { obtenerAjustes } from '../../core/state.js';
import { html } from '../../ui/html.js';
import { campo, valor } from '../../ui/components/fields.js';
import { nota } from '../../ui/components/cards.js';
import { abrirSeccion } from './section.js';
import { CAMPOS_GARANTIA } from '../../business/invoicing.js';

export function abrirGarantia() {
  const aj = obtenerAjustes();
  abrirSeccion({
    titulo: 'Garantía',
    nota: 'Textos de la ficha técnica y constancia de garantía.',
    campos: html`
      ${nota('Escribe solo lo que tu negocio ofrece. Lo que dejes vacío no aparece en la ficha. También podrás ajustarlo al generar cada ficha.')}
      ${CAMPOS_GARANTIA.map(([clave, etiqueta, ejemplo]) => campo({ id: 'sg_' + clave, etiqueta, tipo: clave === 'garantiaPlazo' ? 'text' : 'textarea', filas: 3, valor: aj[clave] || '', placeholder: ejemplo }))}`,
    leer: (el) => Object.fromEntries(CAMPOS_GARANTIA.map(([clave]) => [clave, valor(el, 'sg_' + clave).trim()])),
  });
}

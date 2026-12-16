// Ajustes › Gramera (Etapa 7, D-70): cómo se toma el peso hoy y qué permite este navegador, para elegir una gramera.

import { html } from '../../ui/html.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { acciones } from '../../ui/components/fields.js';
import { tarjetaLineas, nota, seccion } from '../../ui/components/cards.js';
import { estadoMedicion, compatibilidad } from '../../operations/medicion.js';

export function resumenGramera() {
  const e = estadoMedicion();
  return e.conectada ? `Conectada: ${e.dispositivo}` : 'Peso escrito a mano';
}

export function abrirGramera() {
  const e = estadoMedicion();
  const c = compatibilidad();
  const si = (x) => (x ? 'Sí' : 'No');
  const capa = abrirHoja({
    titulo: 'Gramera',
    paso: 'Cómo se toma el peso del metal',
    cuerpo: html`
      ${tarjetaLineas([
        ['Ahora', e.conectada ? `Gramera conectada: ${e.dispositivo}` : 'El peso se escribe a mano', 'fuerte'],
        ['USB o cable (este navegador)', si(c.serie)],
        ['Bluetooth (este navegador)', si(c.bluetooth)],
      ])}
      ${seccion('Antes de comprar una gramera', html`<ul class="nota">
        <li>Que diga cómo se conecta: USB, cable serie o Bluetooth.</li>
        <li>Que el fabricante publique cómo envía el peso (su protocolo).</li>
        <li>En qué equipo la usarás: USB solo funciona en Chrome o Edge de computador; Bluetooth en Chrome de Android y de computador. En iPhone no funciona ninguna de las dos.</li>
      </ul>`)}
      ${nota('Con la marca y el modelo se agrega su conexión a la app. Mientras tanto todo funciona igual: los pesos se escriben a mano. Las grameras que «escriben» el número como un teclado ya sirven en los campos de peso.')}`,
    pie: acciones([{ texto: 'Cerrar', accion: 'cerrar' }]),
  });
  capa.elemento.querySelector('[data-accion="cerrar"]').addEventListener('click', capa.cerrar);
}

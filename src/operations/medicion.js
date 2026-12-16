// Medición de peso (Etapa 7, D-70): lo que las pantallas usan de la gramera. El servicio entrega el texto que envía
// la gramera; aquí se interpreta (business/medicion-rules.js) y se espera a que la lectura sea estable.

import { grameraActiva, estadoMedicion, compatibilidad } from '../services/medicion/index.js';
import { interpretarLectura, lecturaEstable, registroDeMedicion } from '../business/medicion-rules.js';
import { contexto } from './contexto.js';
import { ErrorDeNegocio } from '../core/errors.js';

export { estadoMedicion, compatibilidad };

/**
 * Lee un peso estable de la gramera activa: { valor, dispositivo }, o null si no hay gramera. Si no se estabiliza en
 * `esperaMs`, falla con un mensaje para el usuario.
 */
export function leerPeso({ esperaMs = 5000, n = 3, tolerancia = 0.002 } = {}) {
  const gramera = grameraActiva();
  if (!gramera) return Promise.resolve(null);
  return new Promise((resolver, rechazar) => {
    const serie = [];
    let detener = () => {};
    const fin = setTimeout(() => { detener(); rechazar(new ErrorDeNegocio('La gramera no se estabilizó. Deja quieta la pieza y vuelve a intentar.')); }, esperaMs);
    detener = gramera.lecturas((texto) => {
      const l = interpretarLectura(texto);
      if (!l) return;
      serie.push(l);
      const valor = lecturaEstable(serie, { n, tolerancia });
      if (valor !== null) { clearTimeout(fin); detener(); resolver({ valor, dispositivo: gramera.dispositivo }); }
    });
  });
}

/** Pesa con la gramera activa: { valor, medicion } para guardar con el peso, o null si no hay gramera. */
export async function pesarConGramera(opciones) {
  const l = await leerPeso(opciones);
  if (!l) return null;
  return { valor: l.valor, medicion: registroDeMedicion(l.valor, { dispositivo: l.dispositivo, fecha: contexto().hoy }) };
}

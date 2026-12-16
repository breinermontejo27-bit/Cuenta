// Servicio de medición (Etapa 7, D-70; docs/09 §2). Las pantallas y los casos de uso piden un peso con leerPeso();
// de dónde sale lo decide el adaptador activo. Hoy hay dos:
// - manual: no hay gramera; el peso se escribe a mano (leerPeso devuelve null y nada cambia en las pantallas);
// - simulador: para las pruebas; entrega una serie de lecturas como si fueran de una gramera.
// El adaptador USB/serie (Web Serial) o Bluetooth (Web Bluetooth) se escribe cuando haya una gramera concreta, con su
// protocolo: implementa { nombre, dispositivo, conectado(), lecturas(alLeer) → detener }. El servicio solo entrega
// el texto que envía la gramera; interpretarlo y esperar a que sea estable lo hace operations/medicion.js con las
// reglas de business/medicion-rules.js.

const manual = { nombre: 'manual', dispositivo: null, conectado: () => false, lecturas: null };

/** Simulador: `valores` son las líneas de texto que "envía" la gramera, una cada `cadaMs`. */
export function crearSimulador(valores, { cadaMs = 20, dispositivo = 'Simulador' } = {}) {
  return {
    nombre: 'simulador', dispositivo, conectado: () => true,
    lecturas(alLeer) {
      let i = 0;
      const t = setInterval(() => { if (i < valores.length) alLeer(valores[i++]); }, cadaMs);
      return () => clearInterval(t);
    },
  };
}

let activo = manual;

/** Cambia el adaptador (null o 'manual' vuelve a escribir a mano). */
export function usarAdaptador(adaptador) {
  activo = adaptador && adaptador.nombre !== 'manual' ? adaptador : manual;
}

/** Estado para mostrar: modo y si hay una gramera lista. */
export function estadoMedicion() {
  return { modo: activo.nombre, dispositivo: activo.dispositivo, conectada: !!activo.conectado() };
}

/** Qué conexiones permite este navegador (no garantiza que una gramera concreta funcione). */
export function compatibilidad() {
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  return { serie: 'serial' in nav, bluetooth: 'bluetooth' in nav };
}

/** El adaptador activo, si hay una gramera lista; null si el peso se escribe a mano. */
export function grameraActiva() {
  return activo.conectado() && activo.lecturas ? activo : null;
}

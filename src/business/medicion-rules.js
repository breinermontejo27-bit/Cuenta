// Medición de peso (Etapa 7, D-70): reglas puras para leer lo que envía una gramera y decidir cuándo la lectura es
// estable. Sin dispositivo, el peso se sigue escribiendo a mano; estas reglas son las que usará el adaptador de la
// gramera concreta (USB/serie o Bluetooth) cuando el dueño la tenga.

import { num, redondearPeso } from './numbers.js';

/** Factores a gramos de las unidades que suelen enviar las grameras de joyería. */
const A_GRAMOS = { g: 1, gr: 1, mg: 0.001, kg: 1000, ct: 0.2, oz: 28.349523125, ozt: 31.1034768, dwt: 1.55517384 };

/**
 * Interpreta una línea de texto de una gramera: «ST,GS,+  12.345 g», «US,GS,  12.34g», «12,345 g», «0.5 ct», «  7.2».
 * Devuelve { valor (en gramos, 3 decimales), unidad, estable: true|false|null } o null si no hay un peso.
 * `estable` es true con «ST» (stable), false con «US» (unstable) y null si la gramera no lo dice.
 */
export function interpretarLectura(texto) {
  const t = String(texto || '').trim();
  if (!t) return null;
  const m = /([+-]?)\s*(\d+(?:[.,]\d+)?)\s*(mg|kg|gr|g|ct|ozt|oz|dwt)?\b/i.exec(t);
  if (!m) return null;
  const unidad = (m[3] || 'g').toLowerCase();
  const signo = m[1] === '-' ? -1 : 1;
  const valor = redondearPeso(signo * Number(m[2].replace(',', '.')) * A_GRAMOS[unidad]);
  if (!Number.isFinite(valor)) return null;
  const estable = /\bST\b/i.test(t) ? true : /\b(US|MO)\b/i.test(t) ? false : null;
  return { valor, unidad, estable };
}

/**
 * Lectura estable de una serie: la última que la gramera marca estable, o la última si las `n` últimas coinciden
 * (dentro de `tolerancia` gramos). Las lecturas negativas o en cero no cuentan (gramera sin nada encima o sin tara).
 * @param {Array<{ valor: number, estable: boolean|null }>} lecturas de la más antigua a la más reciente
 * @returns {number|null}
 */
export function lecturaEstable(lecturas, { n = 3, tolerancia = 0.002 } = {}) {
  const validas = (lecturas || []).filter((l) => l && Number.isFinite(l.valor));
  if (!validas.length) return null;
  const ultima = validas[validas.length - 1];
  if (!(ultima.valor > 0)) return null;
  if (ultima.estable === true) return ultima.valor;
  if (ultima.estable === false) return null;
  const cola = validas.slice(-n);
  if (cola.length < n) return null;
  return cola.every((l) => Math.abs(l.valor - ultima.valor) <= tolerancia) ? ultima.valor : null;
}

/** Registro de cómo se obtuvo un peso medido con una gramera (se guarda en el lote). */
export function registroDeMedicion(valor, { dispositivo, fecha }) {
  return { origen: 'dispositivo', dispositivo: String(dispositivo || 'gramera'), valor: redondearPeso(valor), fecha };
}

/**
 * La medición solo se guarda si el peso que quedó en el formulario es el medido: si el usuario lo cambió a mano, el
 * peso es escrito (sin medición).
 */
export function medicionDelPeso(medicion, peso) {
  if (!medicion || medicion.origen !== 'dispositivo') return null;
  return Math.abs(num(medicion.valor) - redondearPeso(peso)) < 0.0005 ? { ...medicion } : null;
}

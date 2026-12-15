// Medios de pago (Etapa 6, bloque 2; decisión del dueño D-61). Única definición de cómo se clasifica el dinero.
//
// - efectivo: el dinero del cajón. Un medio desconocido o ausente cuenta como efectivo (criterio de siempre: la versión
//   original y las anteriores contaban como efectivo todo lo que no era tarjeta).
// - tarjeta y transferencia: entran al banco; cada uno con su línea en la caja.
// Con datos que no tienen transferencias, todos los resultados son idénticos a los de antes.

import { num, redondearDinero } from './numbers.js';

/** Medios de dinero, en el orden en que se muestran. */
export const MEDIOS_DINERO = Object.freeze(['efectivo', 'tarjeta', 'transferencia']);

/**
 * Pago con oro o plata (bloque 2b). No es dinero: la caja no lo suma. Para devolver (devoluciones y anulaciones) cuenta
 * como efectivo, por decisión del dueño: esa parte se le devuelve al cliente en efectivo por el valor acordado.
 */
export const MEDIO_METAL = 'metal';
export const esPagoEnMetal = (a) => !!a && a.metodo === MEDIO_METAL;

/** Medio de dinero de un pago o gasto ('efectivo' si no se reconoce; el metal también, ver arriba). */
export function medioDeDinero(metodo) {
  return metodo === 'tarjeta' || metodo === 'transferencia' ? metodo : 'efectivo';
}

/** { efectivo: 0, tarjeta: 0, transferencia: 0 } */
export function porMedioVacio() {
  return { efectivo: 0, tarjeta: 0, transferencia: 0 };
}

/** Suma por medio de una lista de pagos ({ metodo, monto }). */
export function sumarPorMedio(pagos, base = porMedioVacio()) {
  const r = { ...base };
  for (const a of pagos || []) r[medioDeDinero(a.metodo)] += num(a.monto);
  return r;
}

/** Total de un objeto por medio. */
export function totalPorMedio(r) {
  return MEDIOS_DINERO.reduce((s, m) => s + num(r && r[m]), 0);
}

/**
 * Reparte `monto` entre los medios disponibles en la misma proporción (para devolver el dinero "de la misma manera que
 * entró"). Tarjeta y transferencia se redondean a centavos y el efectivo se lleva el resto, así la suma es exacta.
 * Con solo efectivo y tarjeta da el mismo resultado que antes de la Etapa 6.
 */
export function repartirPorMedio(monto, disponible) {
  const total = totalPorMedio(disponible);
  const r = porMedioVacio();
  if (total <= 0 || monto <= 0) return r;
  let resto = redondearDinero(monto);
  for (const m of ['tarjeta', 'transferencia']) {
    r[m] = redondearDinero(Math.min(num(disponible[m]), (monto * num(disponible[m])) / total));
    resto = redondearDinero(resto - r[m]);
  }
  r.efectivo = resto;
  return r;
}

/** Copia de un reparto sin los medios en cero (los registros guardados no cambian de forma si no hubo transferencia). */
export function sinCeros(r, siempre = ['efectivo', 'tarjeta']) {
  const o = {};
  for (const m of MEDIOS_DINERO) if (siempre.includes(m) || num(r[m]) !== 0) o[m] = num(r[m]);
  return o;
}

// Números: conversión segura y sumas. Base de todas las reglas.

/** Número o 0 (equivale a `Number(x) || 0` de la versión original). */
export function num(x) {
  return Number(x) || 0;
}

/** Suma de `fn(elemento)` sobre una lista (lista ausente = 0). */
export function sumar(lista, fn) {
  return (lista || []).reduce((s, el) => s + fn(el), 0);
}

/** Limita un número entre mínimo y máximo. */
export function limitar(x, min, max) {
  return Math.min(max, Math.max(min, x));
}

/**
 * Redondeo de dinero a centavos (modernización, decisión D-05). Se aplicará en el dominio a todo monto que se guarda,
 * módulo por módulo (Etapa 4); aquí queda la única definición. Corrige los residuos de coma flotante
 * (0,1 + 0,2 = 0,30000000000000004 → 0,3) y redondea la mitad hacia arriba en valor absoluto.
 */
export function redondearDinero(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100;
  return n < 0 ? -r : r;
}

/** Redondeo de pesos a miligramos (3 decimales), sin residuos de coma flotante. */
export function redondearPeso(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((Math.abs(n) + Number.EPSILON) * 1000) / 1000;
  return n < 0 ? -r : r;
}

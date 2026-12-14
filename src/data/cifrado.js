// Cifrado de respaldos (docs/05 §5, docs/06 §3): AES-GCM de 256 bits con una clave derivada de una frase del dueño
// (PBKDF2-SHA256, 200.000 iteraciones, sal al azar). Solo API del navegador (crypto.subtle), sin dependencias.
// Si se pierde la frase, el respaldo NO se puede abrir: no hay forma de recuperarla.

export const ITERACIONES_RESPALDO = 200000;

const aBase64 = (bytes) => {
  let s = '';
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const deBase64 = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));

/** Huella SHA-256 (hex) de un texto. */
export async function huellaTexto(texto) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function clave(frase, sal, iteraciones, usos) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(frase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones }, base, { name: 'AES-GCM', length: 256 }, false, usos);
}

/** Cifra un texto con una frase. Devuelve { cifrado: { alg, kdf, iteraciones, sal, iv }, datosCifrados }. */
export async function cifrarTexto(texto, frase) {
  if (!frase || String(frase).length < 6) throw new Error('La frase debe tener al menos 6 caracteres.');
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await clave(frase, sal, ITERACIONES_RESPALDO, ['encrypt']);
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(texto));
  return { cifrado: { alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', iteraciones: ITERACIONES_RESPALDO, sal: aBase64(sal), iv: aBase64(iv) }, datosCifrados: aBase64(datos) };
}

/** Descifra. Con una frase equivocada (o un archivo alterado) lanza un error con mensaje claro. */
export async function descifrarTexto(cifrado, datosCifrados, frase) {
  try {
    const k = await clave(frase, deBase64(cifrado.sal), Number(cifrado.iteraciones) || ITERACIONES_RESPALDO, ['decrypt']);
    const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(cifrado.iv) }, k, deBase64(datosCifrados));
    return new TextDecoder().decode(plano);
  } catch (_) {
    throw new Error('No se pudo abrir el respaldo: la frase no es correcta o el archivo está dañado.');
  }
}

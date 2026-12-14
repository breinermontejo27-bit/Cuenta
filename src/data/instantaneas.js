// Instantáneas en una base APARTE ("orisma-respaldos"), independiente de la base que protegen (docs/06). En la
// Etapa 2 se usan antes de migrar; en la Etapa 3 se agregan las diarias y su retención. Borrar o dañar la base
// principal no las afecta (y al revés).

import { ErrorDeAlmacenamiento } from '../core/errors.js';
import { NOMBRE_BD } from '../core/config.js';

// "orisma-respaldos" (o "<base>-respaldos" si la base principal tiene otro nombre).
export const NOMBRE_BD_RESPALDOS = `${NOMBRE_BD}-respaldos`;
const VERSION = 1;
let db = null;

const pedir = (p) => new Promise((ok, ko) => { p.onsuccess = () => ok(p.result); p.onerror = () => ko(p.error); });

function abrir() {
  if (db) return Promise.resolve(db);
  return new Promise((ok, ko) => {
    const pet = indexedDB.open(NOMBRE_BD_RESPALDOS, VERSION);
    pet.onupgradeneeded = () => { pet.result.createObjectStore('instantaneas', { keyPath: 'id', autoIncrement: true }).createIndex('motivo', 'motivo'); };
    pet.onerror = () => ko(new ErrorDeAlmacenamiento('No se pudo abrir la base de respaldos: ' + (pet.error && pet.error.message), pet.error));
    pet.onblocked = () => ko(new ErrorDeAlmacenamiento('La base de respaldos está ocupada por otra pestaña.'));
    pet.onsuccess = () => { db = pet.result; db.onversionchange = () => { db.close(); db = null; }; ok(db); };
  });
}

/** Huella SHA-256 (hex) de un texto, para comprobar que la instantánea no se dañó. */
async function huella(texto) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Guarda una instantánea (contenido = texto de un respaldo completo). Devuelve su id. */
export async function guardarInstantanea(motivo, contenido, extra = {}) {
  const base = await abrir();
  const registro = { fecha: new Date().toISOString(), motivo, huella: await huella(contenido), tamano: contenido.length, contenido, ...extra };
  const tx = base.transaction('instantaneas', 'readwrite');
  const id = await pedir(tx.objectStore('instantaneas').add(registro));
  await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
  return id;
}

/** Lista de instantáneas sin su contenido. */
export async function listarInstantaneas() {
  const base = await abrir();
  const todas = await pedir(base.transaction('instantaneas').objectStore('instantaneas').getAll());
  return todas.map(({ contenido, ...resto }) => resto);
}

/** Lee una instantánea y comprueba su huella; si no coincide, lanza un error (el contenido no es confiable). */
export async function leerInstantanea(id) {
  const base = await abrir();
  const r = await pedir(base.transaction('instantaneas').objectStore('instantaneas').get(id));
  if (!r) throw new ErrorDeAlmacenamiento('No existe esa instantánea.');
  if (await huella(r.contenido) !== r.huella) throw new ErrorDeAlmacenamiento('La instantánea está dañada (su huella no coincide).');
  return r;
}

/** Cierra la conexión (pruebas). */
export function cerrarInstantaneas() {
  if (db) { db.close(); db = null; }
}

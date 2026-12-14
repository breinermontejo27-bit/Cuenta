// Consultas (Etapa 4, docs/02 §1.1): la única forma en que las pantallas leen datos. Pasan por el repositorio de cada
// colección, que filtra por el negocio de la sesión y quita los eliminados. Las listas son de solo lectura: para
// cambiar algo se usa un caso de uso de operations.

import { repositorio } from '../data/repositorios.js';
import { coleccion } from '../core/state.js';
import { sesionActual } from '../core/sesion.js';

// Sin negocio en la sesión los datos no están migrados a v2 (por ejemplo, si la migración se revirtió): todos son del
// único negocio del dispositivo y se muestran igual que antes, en vez de dejar la app vacía.
const sinNegocio = () => !sesionActual().negocioId;

/** Registros del negocio actual de una colección (sin los eliminados), en el orden guardado. */
export function listar(nombre) {
  return sinNegocio() ? coleccion(nombre) : repositorio(nombre).todos();
}

/** Un registro por id, o null si no existe (o es de otro negocio, o está eliminado). */
export function registro(nombre, id) {
  return sinNegocio() ? coleccion(nombre).find((r) => r.id === id) || null : repositorio(nombre).porId(id);
}

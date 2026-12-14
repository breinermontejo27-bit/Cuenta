// Repositorios (modelo v2, docs/02 §2): la forma de leer una colección SIEMPRE filtrada por el negocio de la sesión
// y sin los registros eliminados (salvo que se pidan). En la Etapa 4 cada módulo dejará de leer coleccion()
// directamente y usará su repositorio; así ningún negocio puede ver datos de otro.

import { coleccionCompleta } from '../core/state.js';
import { sesionActual } from '../core/sesion.js';
import { COLECCIONES } from './schema.js';

/**
 * Repositorio de una colección. Si no hay negocio en la sesión (antes de cargar), no devuelve nada.
 * @param {string} nombre colección de COLECCIONES
 */
export function repositorio(nombre) {
  if (!COLECCIONES.includes(nombre)) throw new Error(`Colección desconocida: ${nombre}`);
  const delNegocio = ({ incluirEliminados = false } = {}) => {
    const { negocioId } = sesionActual();
    if (!negocioId) return [];
    return coleccionCompleta(nombre).filter((r) => r.negocioId === negocioId && (incluirEliminados || r.estadoRegistro !== 'eliminado'));
  };
  return {
    /** Todos los registros del negocio (en el orden guardado). */
    todos: (opciones) => delNegocio(opciones),
    /** Un registro por id, solo si es del negocio. */
    porId: (id, opciones) => delNegocio(opciones).find((r) => r.id === id) || null,
    /** Registros del negocio que cumplen `filtro`. */
    donde: (filtro, opciones) => delNegocio(opciones).filter(filtro),
    /** Cantidad de registros del negocio. */
    cantidad: (opciones) => delNegocio(opciones).length,
  };
}

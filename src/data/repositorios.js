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
const memoria = new Map(); // colección → { fuente, clave, lista }

export function repositorio(nombre) {
  if (!COLECCIONES.includes(nombre)) throw new Error(`Colección desconocida: ${nombre}`);
  const delNegocio = ({ incluirEliminados = false } = {}) => {
    const { negocioId } = sesionActual();
    if (!negocioId) return [];
    const fuente = coleccionCompleta(nombre);
    // Etapa 4: las pantallas leen por aquí muchas veces por dibujo. Las listas del estado no se modifican (cada
    // guardado pone una lista nueva), así que el resultado se reutiliza mientras la lista y el negocio sean los mismos.
    const clave = `${negocioId}|${incluirEliminados ? 1 : 0}`;
    const previo = memoria.get(nombre);
    if (previo && previo.fuente === fuente && previo.clave === clave) return previo.lista;
    const lista = fuente.filter((r) => r.negocioId === negocioId && (incluirEliminados || r.estadoRegistro !== 'eliminado'));
    memoria.set(nombre, { fuente, clave, lista });
    return lista;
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

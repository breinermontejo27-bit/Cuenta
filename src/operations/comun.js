// Utilidades de las operaciones: errores de validación con mensaje y búsqueda de registros.

import { ErrorDeValidacion, ErrorDeNegocio } from '../core/errors.js';
import { coleccion } from '../core/state.js';
import { MENSAJES } from '../business/validation.js';
import { puede } from '../business/permisos.js';
import { rolActual, sesionActual } from '../core/sesion.js';

/** Si una regla devolvió { ok: false, campo }, lanza el error con el mensaje para ese campo. */
export function exigir(resultado) {
  // `mensaje` (opcional) elige otro texto para el mismo campo (p. ej. valorMetal: vacío o mayor que el saldo).
  if (!resultado.ok) throw new ErrorDeValidacion(MENSAJES[resultado.mensaje || resultado.campo || resultado.error] || 'Revisa los datos.', resultado.campo || null);
  return resultado;
}

/** Registro de una colección por id; si no existe (p. ej. se borró en otra pestaña), error entendible. */
export function buscar(nombreColeccion, id) {
  const r = coleccion(nombreColeccion).find((x) => x.id === id);
  if (!r) throw new ErrorDeNegocio('Ese registro ya no existe. Puede que se haya borrado.');
  return r;
}

/** Reemplaza un registro por id en una lista (la lista nueva conserva el orden). */
export function reemplazar(lista, nuevo) {
  return lista.map((x) => (x.id === nuevo.id ? nuevo : x));
}

/**
 * Permisos (Etapa 3, docs/05 §3): cada caso de uso que cambia datos sensibles lo comprueba aquí, no en la pantalla.
 * Sin usuario en sesión (arranque, migraciones internas) no se exige: no hay nadie a quien negar.
 */
export function exigirPermiso(accion) {
  const rol = rolActual();
  if (rol && !puede(rol, accion)) throw new ErrorDeNegocio('Tu usuario no tiene permiso para hacer esto. Pídeselo al dueño del negocio.');
}

/**
 * Borrado lógico (Etapa 3): el registro queda con estadoRegistro "eliminado" y quién, cuándo y por qué. Desde ese
 * momento coleccion() no lo devuelve (la app lo ignora), pero sigue guardado y se puede recuperar.
 */
export function marcarEliminado(registro, motivo = '') {
  return { ...registro, estadoRegistro: 'eliminado', eliminacion: { fecha: new Date().toISOString(), por: sesionActual().usuarioId, motivo: String(motivo || '').trim() } };
}

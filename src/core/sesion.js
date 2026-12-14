// Sesión: negocio y usuario activos (modernización, Etapa 2). Todo lo que se guarda lleva el negocio y el usuario de
// la sesión (ver data/envoltorio.js). Antes de que la app cargue los datos no hay sesión: se usa "sistema".

let actual = { negocioId: null, usuarioId: null, rol: null };

/** Fija el negocio y el usuario activos. */
export function establecerSesion({ negocioId, usuarioId, rol = null }) {
  actual = { negocioId: negocioId || null, usuarioId: usuarioId || null, rol: rol || null };
}

/** Negocio y usuario activos ({ negocioId, usuarioId }); usuarioId es 'sistema' si no hay sesión. */
export function sesionActual() {
  return { negocioId: actual.negocioId, usuarioId: actual.usuarioId || 'sistema' };
}

/** Rol del usuario activo, o null si no hay sesión de usuario (arranque y procesos internos). */
export function rolActual() {
  return actual.usuarioId ? actual.rol : null;
}

/** Cierra la sesión (pruebas y, en la Etapa 3, cerrar sesión). */
export function cerrarSesion() {
  actual = { negocioId: null, usuarioId: null, rol: null };
}

// Migración de datos v1 → v2 (docs/07_MIGRACIONES.md §3). Se ejecuta una vez, al abrir la app, después de cargar los
// datos (y de traer los de la app anterior, si es la primera vez).
//   1. Instantánea previa en la base independiente "orisma-respaldos" (motivo "antes de migrar a v2"). Nunca se borra.
//   2. Negocio inicial (nombre de los ajustes) y usuario dueño.
//   3. Cada registro recibe el envoltorio (negocio, fechas, "sistema", versión 1, activo), en UNA transacción, sin
//      cambiar ningún otro campo ni el orden. Los ajustes quedan con el negocio.
//   4. Verificación: mismos registros, mismo contenido (sin el envoltorio) y mismas sumas de control. Si algo no
//      coincide, se vuelve a escribir lo de antes y la versión de datos sigue en 1.
// Es idempotente: si se interrumpe, la transacción no deja nada a medias y se repite al abrir de nuevo.

import { COLECCIONES } from './schema.js';
import { leerTodo, escribirMigracion, posicionesDe, cargarEnMemoria } from './database.js';
import { exportar } from './backup.js';
import { guardarInstantanea } from './instantaneas.js';
import { sellarAntiguo, sinEnvoltorio, nuevoUuid } from './envoltorio.js';
import { coleccionCompleta, obtenerAjustes } from '../core/state.js';

export const VERSION_DATOS = 2;

/** Sumas de control de los datos (lo que la migración nunca debe cambiar). */
export function sumasDeControl(colecciones) {
  const n = (x) => Number(x) || 0;
  const v = colecciones.ventas || [];
  return {
    conteos: Object.fromEntries(COLECCIONES.map((c) => [c, (colecciones[c] || []).length])),
    ventasTotal: v.reduce((s, x) => s + n(x.total), 0),
    ventasCosto: v.reduce((s, x) => s + n(x.costoTotal), 0),
    abonos: v.reduce((s, x) => s + (x.abonos || []).reduce((a, y) => a + n(y.monto), 0), 0),
    gastos: (colecciones.gastos || []).reduce((s, x) => s + n(x.monto), 0),
    stock: (colecciones.inventario || []).reduce((s, x) => s + n(x.stock), 0),
    pedidosAbonado: (colecciones.pedidos || []).reduce((s, x) => s + n(x.anticipo), 0),
  };
}

const huellaContenido = (colecciones) => JSON.stringify(COLECCIONES.map((c) => (colecciones[c] || []).map(sinEnvoltorio)));

/**
 * Ejecuta la migración si hace falta. Devuelve { estado: 'ya-migrado' | 'migrado' | 'revertido', negocio, usuario, ... }.
 * `pruebas` (solo pruebas): { fallarTransaccion, alterarAntesDeVerificar } para comprobar los caminos de error.
 */
export async function migrarDatosV2({ ahora = () => new Date(), pruebas = {} } = {}) {
  const todo = await leerTodo();
  if (Number(todo.meta.datosVersion) >= VERSION_DATOS && todo.negocios.length) {
    return { estado: 'ya-migrado', negocio: todo.negocios[0], usuario: todo.usuarios.find((u) => u.rol === 'dueño') || todo.usuarios[0] };
  }
  const momento = ahora().toISOString();
  const antes = Object.fromEntries(COLECCIONES.map((c) => [c, coleccionCompleta(c)]));
  const sumasAntes = sumasDeControl(antes);
  const contenidoAntes = huellaContenido(antes);
  // 1. Instantánea independiente (con las imágenes incluidas, como un respaldo).
  const instantaneaId = await guardarInstantanea('antes de migrar a v2', JSON.stringify(await exportar()), { sumas: sumasAntes });
  // 2. Negocio y dueño (si ya existían, p. ej. por una migración interrumpida, se reutilizan).
  const ajustesAntes = obtenerAjustes();
  const negocio = todo.negocios[0] || { id: nuevoUuid(), nombre: String(ajustesAntes.nombre || 'Mi negocio'), creadoEn: momento, estado: 'activo', plan: 'privado' };
  const usuario = todo.usuarios.find((u) => u.negocioId === negocio.id && u.rol === 'dueño')
    || { id: nuevoUuid(), negocioId: negocio.id, nombre: 'Dueño', rol: 'dueño', estado: 'activo', creadoEn: momento, credencial: null };
  // 3. Envoltorio, conservando posición y contenido.
  const filas = {};
  for (const c of COLECCIONES) {
    const pos = posicionesDe(c);
    filas[c] = antes[c].map((r, i) => ({ k: r.id, n: pos.has(r.id) ? pos.get(r.id) : i, r: sellarAntiguo(r, negocio.id, momento) }));
  }
  const ajustesGuardados = todo.ajustes ? { ...todo.ajustes, negocioId: todo.ajustes.negocioId || negocio.id } : null;
  await escribirMigracion({ filas, ajustes: ajustesGuardados, negocios: [negocio], usuarios: [usuario], meta: { datosVersion: VERSION_DATOS, migradoV2: { fecha: momento, instantaneaId, sumas: sumasAntes } }, fallar: !!pruebas.fallarTransaccion,
    auditoria: { negocioId: negocio.id, fecha: momento, usuarioId: 'sistema', accion: 'migrar a v2', coleccion: '*', registroId: 'v2', antes: null, despues: { instantaneaId, sumas: sumasAntes }, motivo: 'modelo de datos v2' } });
  await cargarEnMemoria();
  // 4. Verificación.
  const despues = Object.fromEntries(COLECCIONES.map((c) => [c, coleccionCompleta(c)]));
  if (pruebas.alterarAntesDeVerificar && despues.ventas[0]) despues.ventas = [{ ...despues.ventas[0], total: Number(despues.ventas[0].total) + 1 }, ...despues.ventas.slice(1)];
  const sumasDespues = sumasDeControl(despues);
  const igual = JSON.stringify(sumasDespues) === JSON.stringify(sumasAntes) && huellaContenido(despues) === contenidoAntes
    && COLECCIONES.every((c) => despues[c].every((r) => r.negocioId === negocio.id));
  if (!igual) {
    // Volver a lo de antes: mismos registros sin envoltorio y versión de datos 1. El negocio y el usuario se quedan
    // (no tienen datos ligados) y la instantánea sigue disponible.
    const filasAntes = {};
    for (const c of COLECCIONES) { const pos = posicionesDe(c); filasAntes[c] = antes[c].map((r, i) => ({ k: r.id, n: pos.has(r.id) ? pos.get(r.id) : i, r })); }
    await escribirMigracion({ filas: filasAntes, ajustes: todo.ajustes, negocios: [], usuarios: [], meta: { datosVersion: 1, migracionV2Revertida: { fecha: momento, instantaneaId, sumasAntes, sumasDespues } },
      auditoria: { negocioId: negocio.id, fecha: momento, usuarioId: 'sistema', accion: 'revertir migración a v2', coleccion: '*', registroId: 'v2', antes: { sumas: sumasDespues }, despues: { sumas: sumasAntes }, motivo: 'la verificación no cuadró' } });
    await cargarEnMemoria();
    return { estado: 'revertido', instantaneaId, sumasAntes, sumasDespues };
  }
  return { estado: 'migrado', negocio, usuario, instantaneaId, sumas: sumasAntes };
}

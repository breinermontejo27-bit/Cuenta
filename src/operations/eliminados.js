// Elementos eliminados (Etapa 3, borrado lógico): listar y recuperar clientes, productos, gastos y
// proveedores (Etapa 6) eliminados.

import { coleccionCompleta, esDelNegocioActivo } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import { ErrorDeNegocio } from '../core/errors.js';
import { exigirPermiso } from './comun.js';

export const COLECCIONES_RECUPERABLES = Object.freeze(['clientes', 'inventario', 'gastos', 'proveedores']);

/** Eliminados por colección, el más reciente primero. */
export function listarEliminados() {
  return Object.fromEntries(COLECCIONES_RECUPERABLES.map((c) => [c, coleccionCompleta(c)
    .filter((r) => r.estadoRegistro === 'eliminado' && esDelNegocioActivo(r))
    .sort((a, b) => String((b.eliminacion || {}).fecha || '').localeCompare(String((a.eliminacion || {}).fecha || '')))]));
}

/** Recupera un registro eliminado: vuelve a estar activo, con todos sus datos. */
export async function recuperarEliminado(coleccion, id) {
  exigirPermiso('eliminar');
  if (!COLECCIONES_RECUPERABLES.includes(coleccion)) throw new ErrorDeNegocio('No se puede recuperar ese tipo de registro.');
  const lista = coleccionCompleta(coleccion);
  const r = lista.find((x) => x.id === id && x.estadoRegistro === 'eliminado' && esDelNegocioActivo(x));
  if (!r) throw new ErrorDeNegocio('Ese registro ya no está entre los eliminados.');
  const { eliminacion, ...resto } = r;
  const recuperado = { ...resto, estadoRegistro: 'activo' };
  await guardarCambios({ colecciones: { [coleccion]: lista.map((x) => (x.id === id ? recuperado : x)) }, completas: true, motivo: 'recuperado de eliminados' });
  return recuperado;
}

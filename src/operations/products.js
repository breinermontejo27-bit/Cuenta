// Operaciones de productos.

import { coleccion } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import { guardarProducto as reglaGuardar, movimientoBaja } from '../business/inventory-rules.js';
import { contexto } from './contexto.js';
import { exigir, buscar, reemplazar, exigirPermiso, marcarEliminado } from './comun.js';

export async function guardarProducto(id, formulario) {
  exigirPermiso('inventario');
  const anterior = id ? buscar('inventario', id) : null;
  const { producto, movimiento } = exigir(reglaGuardar(anterior, formulario, contexto(), coleccion('inventario')));
  const inv = coleccion('inventario');
  const cambios = { inventario: anterior ? reemplazar(inv, producto) : [...inv, producto] };
  if (movimiento) cambios.movimientos = [...coleccion('movimientos'), movimiento];
  await guardarCambios({ colecciones: cambios });
  return producto;
}

/** Elimina un producto (movimiento de baja, como siempre). Borrado lógico (Etapa 3): se puede recuperar. */
export async function eliminarProducto(id, motivo = '') {
  exigirPermiso('eliminar');
  const p = buscar('inventario', id);
  await guardarCambios({ colecciones: {
    movimientos: [...coleccion('movimientos'), movimientoBaja(p, contexto())],
    inventario: reemplazar(coleccion('inventario'), marcarEliminado(p, motivo)),
  }, motivo });
}

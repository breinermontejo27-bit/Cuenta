// Operaciones de gastos generales.

import { coleccion } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import { gastoGeneral, editarGasto as reglaEditar } from '../business/expenses-rules.js';
import { contexto } from './contexto.js';
import { exigir, buscar, reemplazar, exigirPermiso, marcarEliminado } from './comun.js';

export async function crearGasto(formulario) {
  exigirPermiso('gastos');
  const { gasto } = exigir(gastoGeneral(formulario, contexto()));
  await guardarCambios({ colecciones: { gastos: [...coleccion('gastos'), gasto] } });
  return gasto;
}

export async function editarGasto(id, formulario) {
  exigirPermiso('gastos');
  const { gasto } = exigir(reglaEditar(buscar('gastos', id), formulario, contexto()));
  await guardarCambios({ colecciones: { gastos: reemplazar(coleccion('gastos'), gasto) } });
  return gasto;
}

/** Elimina un gasto. Borrado lógico (Etapa 3): deja de contar en la caja y se puede recuperar. */
export async function eliminarGasto(id, motivo = '') {
  exigirPermiso('gastos');
  const g = buscar('gastos', id);
  await guardarCambios({ colecciones: { gastos: reemplazar(coleccion('gastos'), marcarEliminado(g, motivo)) }, motivo });
}

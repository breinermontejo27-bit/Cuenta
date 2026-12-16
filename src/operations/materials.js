// Operaciones de materiales y lotes (Etapa 6, bloque 1). Cada caso de uso comprueba el permiso de inventario,
// aplica la regla pura y guarda todo en una sola transacción (con auditoría).

import { coleccion } from '../core/state.js';
import { guardarCambios } from '../data/database.js';
import {
  guardarMaterial as reglaMaterial, registrarPrecio as reglaPrecio, compraDeMaterial as reglaCompra,
  movimientoDeLote as reglaMovimiento, verificarLey as reglaLey,
} from '../business/materials-rules.js';
import { contexto } from './contexto.js';
import { exigir, buscar, reemplazar, exigirPermiso } from './comun.js';

/** Alta o edición de un material. */
export async function guardarMaterial(id, formulario) {
  exigirPermiso('inventario');
  const anterior = id ? buscar('materiales', id) : null;
  const lista = coleccion('materiales');
  const { material } = exigir(reglaMaterial(anterior, formulario, contexto(), lista));
  await guardarCambios({ colecciones: { materiales: anterior ? reemplazar(lista, material) : [...lista, material] } });
  return material;
}

/** El dueño escribe el precio de referencia por gramo fino, con su fecha. */
export async function registrarPrecioMaterial(id, formulario) {
  exigirPermiso('inventario');
  const { material } = exigir(reglaPrecio(buscar('materiales', id), formulario, contexto()));
  await guardarCambios({ colecciones: { materiales: reemplazar(coleccion('materiales'), material) }, motivo: 'precio de referencia' });
  return material;
}

/** Compra de material: lote nuevo, su entrada y (si tuvo costo) el gasto de compra, juntos. */
export async function comprarMaterial(materialId, formulario) {
  exigirPermiso('inventario');
  const material = buscar('materiales', materialId);
  const r = exigir(reglaCompra(material, formulario, contexto(), coleccion('lotes')));
  const cambios = { lotes: [...coleccion('lotes'), r.lote], movimientosMaterial: [...coleccion('movimientosMaterial'), r.movimiento] };
  if (r.gasto) cambios.gastos = [...coleccion('gastos'), r.gasto];
  await guardarCambios({ colecciones: cambios, motivo: 'compra de material' });
  return r;
}

/** Salida, merma o ajuste de un lote, con motivo. */
export async function moverLote(loteId, formulario) {
  exigirPermiso('inventario');
  const movs = coleccion('movimientosMaterial');
  const r = exigir(reglaMovimiento(buscar('lotes', loteId), formulario, movs, contexto()));
  await guardarCambios({ colecciones: { lotes: reemplazar(coleccion('lotes'), r.lote), movimientosMaterial: [...movs, r.movimiento] }, motivo: r.movimiento.motivo });
  return r;
}

/** Registra la ley verificada (medida) de un lote. */
export async function verificarLeyLote(loteId, leyVerificada) {
  exigirPermiso('inventario');
  const { lote } = exigir(reglaLey(buscar('lotes', loteId), leyVerificada));
  await guardarCambios({ colecciones: { lotes: reemplazar(coleccion('lotes'), lote) }, motivo: 'ley verificada' });
  return lote;
}

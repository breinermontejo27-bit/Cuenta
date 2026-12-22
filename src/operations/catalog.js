// Catálogo de exhibición (2.2.0): casos de uso de modelos y categorías. Cada uno comprueba el permiso de inventario,
// aplica la regla pura y guarda en una sola transacción (con auditoría). NUNCA escriben en el inventario ni en otra
// colección que no sea `modelos` o `categoriasCatalogo`: el catálogo solo exhibe.
// Consultar el catálogo no exige permiso: cualquier usuario lo ve; solo quien administra el inventario lo cambia.

import { coleccion } from '../core/state.js';
import { rolActual } from '../core/sesion.js';
import { ErrorDeValidacion, ErrorDeNegocio } from '../core/errors.js';
import { guardarCambios } from '../data/database.js';
import { puede } from '../business/permisos.js';
import {
  guardarModelo as reglaModelo, cambiarEstadoModelo, guardarCategoria as reglaCategoria, cambiarEstadoCategoria,
  moverCategoria as reglaMover, crearSugeridas, LADO_FOTO_CATALOGO, CALIDAD_FOTO_CATALOGO,
} from '../business/catalog-rules.js';
import { prepararImagen } from '../services/images.js';
import { contexto } from './contexto.js';
import { buscar, reemplazar, exigirPermiso } from './comun.js';

/** Un resultado { ok: false, campo, mensaje } de las reglas del catálogo → error junto al campo. */
function exigirCatalogo(r) {
  if (!r.ok) throw new ErrorDeValidacion(r.mensaje || 'Revisa los datos.', r.campo || null);
  return r;
}

/** ¿El usuario de la sesión puede crear, editar y archivar en el catálogo? (sin sesión: sí, como en el resto). */
export function puedeAdministrarCatalogo() {
  const rol = rolActual();
  return !rol || puede(rol, 'inventario');
}

/** ¿El usuario puede ver costos? (el costo de los componentes es solo una referencia para quien los ve). */
export function puedeVerCostosCatalogo() {
  const rol = rolActual();
  return !rol || puede(rol, 'verCostos');
}

/** Foto nueva del catálogo: máximo 1000 px en el lado mayor, JPEG comprimido. Las del inventario no se tocan. */
export function prepararFotoCatalogo(archivo) {
  return prepararImagen(archivo, LADO_FOTO_CATALOGO, CALIDAD_FOTO_CATALOGO);
}

/**
 * Alta o edición de un modelo. Si el formulario trae `categoriaNueva` (una categoría sugerida que aún no existe), se
 * crea en la misma transacción. El inventario no cambia.
 */
export async function guardarModelo(id, formulario) {
  exigirPermiso('inventario');
  const anterior = id ? buscar('modelos', id) : null;
  const ctx = contexto();
  let categorias = coleccion('categoriasCatalogo');
  const cambios = {};
  const f = { ...formulario };
  if (f.categoriaNueva) {
    const r = exigirCatalogo(reglaCategoria(null, { nombre: f.categoriaNueva }, ctx, categorias));
    categorias = [...categorias, r.categoria];
    cambios.categoriasCatalogo = categorias;
    f.categoriaId = r.categoria.id;
  }
  const modelos = coleccion('modelos');
  const { modelo } = exigirCatalogo(reglaModelo(anterior, f, ctx, { inventario: coleccion('inventario'), categorias, modelos }));
  cambios.modelos = anterior ? reemplazar(modelos, modelo) : [...modelos, modelo];
  await guardarCambios({ colecciones: cambios, motivo: anterior ? 'modelo del catálogo editado' : 'modelo del catálogo creado' });
  return modelo;
}

/** Archiva un modelo (deja de verse en el catálogo; se recupera desde «Archivados»). No se borra. */
export async function archivarModelo(id) {
  return cambiarModelo(id, false, 'modelo del catálogo archivado');
}

/** Recupera un modelo archivado. */
export async function recuperarModelo(id) {
  return cambiarModelo(id, true, 'modelo del catálogo recuperado');
}

async function cambiarModelo(id, activo, motivo) {
  exigirPermiso('inventario');
  const m = buscar('modelos', id);
  if ((m.activo !== false) === activo) throw new ErrorDeNegocio(activo ? 'Ese modelo ya está en el catálogo.' : 'Ese modelo ya está archivado.');
  const nuevo = cambiarEstadoModelo(m, activo);
  await guardarCambios({ colecciones: { modelos: reemplazar(coleccion('modelos'), nuevo) }, motivo });
  return nuevo;
}

/** Alta o edición de una categoría del catálogo. */
export async function guardarCategoria(id, formulario) {
  exigirPermiso('inventario');
  const anterior = id ? buscar('categoriasCatalogo', id) : null;
  const lista = coleccion('categoriasCatalogo');
  const { categoria } = exigirCatalogo(reglaCategoria(anterior, formulario, contexto(), lista));
  await guardarCambios({ colecciones: { categoriasCatalogo: anterior ? reemplazar(lista, categoria) : [...lista, categoria] }, motivo: anterior ? 'categoría del catálogo editada' : 'categoría del catálogo creada' });
  return categoria;
}

/** Archiva (activo false) o recupera (true) una categoría. Sus modelos no cambian. */
export async function cambiarEstadoDeCategoria(id, activo) {
  exigirPermiso('inventario');
  const c = buscar('categoriasCatalogo', id);
  const nueva = cambiarEstadoCategoria(c, activo);
  await guardarCambios({ colecciones: { categoriasCatalogo: reemplazar(coleccion('categoriasCatalogo'), nueva) }, motivo: activo ? 'categoría del catálogo recuperada' : 'categoría del catálogo archivada' });
  return nueva;
}

/** Sube (-1) o baja (+1) una categoría en el orden del catálogo. */
export async function moverCategoria(id, direccion) {
  exigirPermiso('inventario');
  const lista = coleccion('categoriasCatalogo');
  const cambiadas = reglaMover(lista, id, direccion);
  if (!cambiadas.length) return;
  const porId = new Map(cambiadas.map((c) => [c.id, c]));
  await guardarCambios({ colecciones: { categoriasCatalogo: lista.map((c) => porId.get(c.id) || c) }, motivo: 'orden de categorías del catálogo' });
}

/** Crea las categorías sugeridas (Pulseras, Cadenas, Anillos, Aretes, Dijes, Conjuntos) que aún no existen. */
export async function crearCategoriasSugeridas() {
  exigirPermiso('inventario');
  const lista = coleccion('categoriasCatalogo');
  const nuevas = crearSugeridas(lista, contexto());
  if (!nuevas.length) return [];
  await guardarCambios({ colecciones: { categoriasCatalogo: [...lista, ...nuevas] }, motivo: 'categorías sugeridas del catálogo' });
  return nuevas;
}

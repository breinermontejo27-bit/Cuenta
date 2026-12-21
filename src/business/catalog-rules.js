// Catálogo de exhibición (2.2.0; docs/orisma-2.0/catalogo). Funciones puras: reciben los datos y devuelven registros
// o vistas nuevas; no guardan nada.
//
// Un MODELO es lo que se exhibe; no es un producto. Nunca cambia el inventario ni tiene existencias propias:
//  - «pieza»: apunta a un producto del inventario (`productoId`). El precio y las existencias se leen SIEMPRE del
//    producto (no se copian). Nombre comercial, descripción, fotos, etiquetas y categoría son propios del modelo.
//  - «fabricado»: guarda su composición (productos del inventario, cantidad por prenda y nota) y su precio propio. El
//    costo y la suma de precios de los componentes son solo una referencia: el precio no se recalcula solo. La ficha
//    técnica (incluido el peso) es informativa: no descuenta gramos ni usa el módulo Materiales.
// Un modelo no se borra: se archiva (activo: false) y se puede recuperar. Las categorías del catálogo son una lista
// propia (no son las categorías de texto del inventario ni los tipos de joya) y también se archivan.
//
// Integración comercial futura (no implementada aquí): el `id` del modelo es estable; una venta podrá guardar
// `modeloId` en su ítem y reutilizar el flujo de venta de productos (pieza) o de prenda a medida (fabricado). El
// histórico de la venta seguirá siendo su propia copia.

import { num, redondearDinero } from './numbers.js';
import { compararTexto } from './text.js';
import { CAMPOS_JOYERIA, TIPOS_JOYA, nombreTipoJoya, lineasFichaJoya, tieneControlStock } from './inventory-rules.js';

export const TIPOS_MODELO = Object.freeze(['pieza', 'fabricado']);
export const NOMBRE_TIPO_MODELO = Object.freeze({ pieza: 'Pieza del inventario', fabricado: 'Modelo fabricado' });
export const CATEGORIAS_SUGERIDAS = Object.freeze(['Pulseras', 'Cadenas', 'Anillos', 'Aretes', 'Dijes', 'Conjuntos']);
export const MAX_FOTOS = 8;
export const MAX_ETIQUETAS = 15;
// Fotos nuevas del catálogo: 1000 px en el lado mayor, JPEG con calidad 0,8 (las del inventario siguen en 300 px).
export const LADO_FOTO_CATALOGO = 1000;
export const CALIDAD_FOTO_CATALOGO = 0.8;

const t = (x) => String(x === undefined || x === null ? '' : x).trim();
const fallo = (campo, mensaje) => ({ ok: false, campo, mensaje });
/** Texto para comparar sin mayúsculas ni tildes. */
export function normalizar(x) {
  return t(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// ---------------- Categorías del catálogo ----------------

/** Categorías en su orden (y, a igual orden, por nombre). Sin `incluirArchivadas`, solo las activas. */
export function categoriasOrdenadas(categorias, { incluirArchivadas = false } = {}) {
  return (categorias || []).filter((c) => incluirArchivadas || c.activo !== false)
    .slice().sort((a, b) => num(a.orden) - num(b.orden) || compararTexto(a.nombre, b.nombre));
}

/** Alta o edición de una categoría. El nombre es obligatorio y no se repite (sin mayúsculas ni tildes). */
export function guardarCategoria(anterior, f, { nuevoId }, categorias = []) {
  const nombre = t(f.nombre);
  if (!nombre) return fallo('nombreCategoria', 'Escribe el nombre de la categoría.');
  if (nombre.length > 40) return fallo('nombreCategoria', 'El nombre es muy largo (máximo 40 letras).');
  const clave = normalizar(nombre);
  const otra = categorias.find((c) => c.id !== (anterior && anterior.id) && normalizar(c.nombre) === clave);
  if (otra) return fallo('nombreCategoria', otra.activo === false ? 'Ya hay una categoría archivada con ese nombre: recupérala.' : 'Ya hay una categoría con ese nombre.');
  if (anterior) return { ok: true, categoria: { ...anterior, nombre } };
  const orden = categorias.reduce((m, c) => Math.max(m, num(c.orden)), -1) + 1;
  return { ok: true, categoria: { id: nuevoId(), nombre, orden, activo: true } };
}

/** Archiva (activo false) o recupera (true) una categoría. Sus modelos no cambian. */
export function cambiarEstadoCategoria(categoria, activo) {
  return { ...categoria, activo: !!activo };
}

/**
 * Sube (-1) o baja (+1) una categoría entre las activas. Devuelve las categorías cuyo orden cambió (con el orden
 * renumerado 0, 1, 2… según la lista resultante) o [] si no se puede mover.
 */
export function moverCategoria(categorias, id, direccion) {
  const lista = categoriasOrdenadas(categorias, { incluirArchivadas: true });
  const activas = lista.filter((c) => c.activo !== false);
  const i = activas.findIndex((c) => c.id === id);
  const j = i + (direccion < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= activas.length) return [];
  [activas[i], activas[j]] = [activas[j], activas[i]];
  const archivadas = lista.filter((c) => c.activo === false);
  return [...activas, ...archivadas].map((c, n) => (num(c.orden) === n && c.orden !== undefined ? null : { ...c, orden: n })).filter(Boolean);
}

/** Categorías sugeridas que aún no existen (ni activas ni archivadas). */
export function sugeridasQueFaltan(categorias) {
  const hay = new Set((categorias || []).map((c) => normalizar(c.nombre)));
  return CATEGORIAS_SUGERIDAS.filter((n) => !hay.has(normalizar(n)));
}

/** Crea las categorías sugeridas que faltan, al final del orden actual. */
export function crearSugeridas(categorias, { nuevoId }) {
  const nuevas = [];
  let lista = categorias || [];
  for (const nombre of sugeridasQueFaltan(lista)) {
    const r = guardarCategoria(null, { nombre }, { nuevoId }, lista);
    if (r.ok) { nuevas.push(r.categoria); lista = [...lista, r.categoria]; }
  }
  return nuevas;
}

// ---------------- Modelos ----------------

/** Etiquetas: lista o texto separado por comas → lista sin repetidas (sin mayúsculas ni tildes), en el orden escrito. */
export function limpiarEtiquetas(entrada) {
  const crudas = Array.isArray(entrada) ? entrada : t(entrada).split(',');
  const vistas = new Set();
  const r = [];
  for (const e of crudas) {
    const x = t(e).replace(/^#/, '').replace(/\s+/g, ' ');
    if (!x || vistas.has(normalizar(x))) continue;
    vistas.add(normalizar(x));
    r.push(x.slice(0, 30));
  }
  return r;
}

/** Lee la ficha técnica de un modelo fabricado (mismos campos que la joya del inventario). Vacíos se omiten. */
function leerFicha(entrada) {
  const ficha = {};
  const f = entrada || {};
  for (const [clave, tipo] of CAMPOS_JOYERIA) {
    const texto = t(f[clave]);
    if (!texto) continue;
    if (tipo === 'numero') {
      const n = Number(texto.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0) return { ok: false, campo: `fm_${clave}`, mensaje: 'Escribe un número mayor que 0 (o déjalo vacío).' };
      ficha[clave] = n;
    } else if (tipo === 'tipo') {
      if (!TIPOS_JOYA.some(([v]) => v === texto)) return { ok: false, campo: `fm_${clave}`, mensaje: 'Elige un tipo de joya de la lista.' };
      ficha[clave] = texto;
    } else ficha[clave] = texto.slice(0, 300);
  }
  if (ficha.tipoJoya !== 'otro') delete ficha.tipoJoyaOtro;
  return { ok: true, ficha };
}

/** Un número escrito por el usuario ('12,5', 12.5, '') → número o NaN ('' → NaN). */
function numeroEscrito(x) {
  if (typeof x === 'number') return x;
  const s = t(x).replace(/\s/g, '');
  if (!s) return NaN;
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
}

/**
 * Alta o edición de un modelo desde su formulario.
 * @param {Object|null} anterior  el modelo guardado (edición) o null (alta). El tipo no cambia al editar.
 * @param {{ tipo, nombre, codigo?, categoriaId?, etiquetas?, descripcion?, fotos?: string[], productoId?,
 *   composicion?: Array<{ productoId, cantidad, nota? }>, precio?, ficha? }} f
 * @param {{ inventario: Array, categorias: Array, modelos: Array }} datos  inventario SIN eliminados
 * @returns {{ ok: true, modelo } | { ok: false, campo, mensaje }}
 */
export function guardarModelo(anterior, f, { nuevoId }, { inventario = [], categorias = [], modelos = [] } = {}) {
  const tipo = anterior ? anterior.tipo : f.tipo;
  if (!TIPOS_MODELO.includes(tipo)) return fallo('tipoModelo', 'Elige el tipo de modelo.');
  const nombre = t(f.nombre);
  if (!nombre) return fallo('m_nombre', 'Escribe el nombre comercial del modelo.');
  if (nombre.length > 80) return fallo('m_nombre', 'El nombre es muy largo (máximo 80 letras).');
  const codigo = t(f.codigo);
  if (codigo && modelos.some((m) => m.id !== (anterior && anterior.id) && normalizar(m.codigo) === normalizar(codigo))) {
    return fallo('m_codigo', 'Ese código ya lo tiene otro modelo del catálogo.');
  }
  const categoriaId = t(f.categoriaId);
  if (categoriaId) {
    const cat = categorias.find((c) => c.id === categoriaId);
    // Una categoría archivada solo se acepta si el modelo ya la tenía (no se le quita al editar otra cosa).
    if (!cat || (cat.activo === false && !(anterior && anterior.categoriaId === categoriaId))) return fallo('m_categoria', 'Elige una categoría del catálogo.');
  }
  const fotos = (f.fotos || []).map(t).filter(Boolean);
  if (fotos.length > MAX_FOTOS) return fallo('m_fotos', `Máximo ${MAX_FOTOS} fotos por modelo.`);
  const etiquetas = limpiarEtiquetas(f.etiquetas);
  if (etiquetas.length > MAX_ETIQUETAS) return fallo('m_etiquetas', `Máximo ${MAX_ETIQUETAS} etiquetas.`);
  const base = {
    ...(anterior || { id: nuevoId(), activo: true }),
    tipo, nombre, codigo, categoriaId, etiquetas, descripcion: t(f.descripcion).slice(0, 2000),
    fotos: [...new Set(fotos)].map((foto) => ({ foto })),
  };
  // Los campos del otro tipo no se guardan.
  delete base.productoId; delete base.composicion; delete base.precio; delete base.ficha;
  const existe = (id) => inventario.find((p) => p.id === id) || null;
  if (tipo === 'pieza') {
    const productoId = t(f.productoId);
    if (!productoId) return fallo('m_producto', 'Elige el producto del inventario.');
    if (!existe(productoId)) return fallo('m_producto', 'Ese producto ya no está en el inventario (se eliminó). Elige otro o recupéralo en Ajustes › Elementos eliminados.');
    const otro = modelos.find((m) => m.id !== (anterior && anterior.id) && m.tipo === 'pieza' && m.productoId === productoId);
    if (otro) return fallo('m_producto', `Ese producto ya tiene un modelo en el catálogo: «${otro.nombre}»${otro.activo === false ? ' (archivado)' : ''}.`);
    return { ok: true, modelo: { ...base, productoId } };
  }
  // Fabricado
  const lineas = (f.composicion || []).filter((l) => l && (t(l.productoId) || t(l.cantidad) || t(l.nota)));
  if (!lineas.length) return fallo('m_composicion', 'Agrega al menos un componente del inventario.');
  const composicion = [];
  const usados = new Set();
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const productoId = t(l.productoId);
    if (!productoId) return fallo(`mc${i}_producto`, 'Elige el componente.');
    const p = existe(productoId);
    if (!p) return fallo(`mc${i}_producto`, 'Ese componente ya no está en el inventario (se eliminó). Quítalo o recupéralo en Ajustes › Elementos eliminados.');
    if (usados.has(productoId)) return fallo(`mc${i}_producto`, `${p.nombre} ya está en la composición: suma las cantidades en una sola línea.`);
    usados.add(productoId);
    const cantidad = numeroEscrito(l.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) return fallo(`mc${i}_cantidad`, 'Escribe cuántas unidades lleva cada prenda (más de 0).');
    composicion.push({ productoId, cantidad: Math.round(cantidad * 1000) / 1000, nota: t(l.nota).slice(0, 200) });
  }
  const precio = numeroEscrito(f.precio);
  if (!Number.isFinite(precio) || precio < 0) return fallo('m_precio', 'Escribe el precio del modelo (0 o más).');
  const ficha = leerFicha(f.ficha);
  if (!ficha.ok) return ficha;
  const modelo = { ...base, composicion, precio: redondearDinero(precio) };
  if (Object.keys(ficha.ficha).length) modelo.ficha = ficha.ficha;
  return { ok: true, modelo };
}

/** Archiva (false) o recupera (true) un modelo. Nada más cambia. */
export function cambiarEstadoModelo(modelo, activo) {
  return { ...modelo, activo: !!activo };
}

// ---------------- Desde un producto del inventario ----------------

/** Clave para comparar un nombre de categoría con un tipo de joya («Pulseras» ~ «pulsera», «Aretes» ~ «aretes»). */
const claveCategoria = (x) => normalizar(x).replace(/s$/, '');

/** Categoría del catálogo que corresponde a un producto: por su categoría de inventario o por su tipo de joya. */
export function categoriaParaProducto(producto, categorias) {
  const activas = categoriasOrdenadas(categorias);
  const candidatos = [producto.categoria, producto.esJoya === true ? nombreTipoJoya(producto) : ''].map(claveCategoria).filter(Boolean);
  for (const c of candidatos) {
    const cat = activas.find((x) => claveCategoria(x.nombre) === c);
    if (cat) return cat.id;
  }
  return '';
}

/**
 * Datos iniciales del formulario para un modelo «pieza» creado desde un producto: nombre, foto, categoría y
 * descripción del producto (se pueden cambiar). Las características técnicas no se copian: se leen del producto.
 * El producto no cambia.
 */
export function modeloDesdeProducto(producto, categorias) {
  return {
    tipo: 'pieza', productoId: producto.id, nombre: t(producto.nombre), codigo: '', descripcion: t(producto.descripcion),
    categoriaId: categoriaParaProducto(producto, categorias), etiquetas: [], fotos: producto.foto ? [producto.foto] : [],
  };
}

/** Productos para elegir: primero los marcados como joya; luego por nombre. */
export function productosParaCatalogo(inventario) {
  return inventario.slice().sort((a, b) => (b.esJoya === true) - (a.esJoya === true) || compararTexto(a.nombre, b.nombre));
}

// ---------------- Vista combinada (lo que se muestra) ----------------

/** Características técnicas de un producto (solo si está marcado como joya; si no, ninguna). */
function fichaDelProducto(p) {
  if (!p || p.esJoya !== true) return {};
  const ficha = {};
  for (const [clave] of CAMPOS_JOYERIA) if (p[clave] !== undefined && p[clave] !== null && p[clave] !== '') ficha[clave] = p[clave];
  return ficha;
}

/** Precio de un producto como número, o null si no tiene. */
function precioDe(p) {
  if (!p || p.precio === '' || p.precio === null || p.precio === undefined) return null;
  const n = Number(p.precio);
  return Number.isFinite(n) ? n : null;
}

/**
 * Lo que se muestra de un modelo, combinado con el inventario de HOY (precio, existencias y ficha de una pieza;
 * componentes de un modelo fabricado). Las referencias rotas no se ignoran: quedan en `avisos`.
 * @param {Object} modelo
 * @param {{ inventario: Array, categorias: Array }} datos  inventario SIN eliminados
 */
export function vistaModelo(modelo, { inventario = [], categorias = [] } = {}) {
  const porId = (id) => inventario.find((p) => p.id === id) || null;
  const cat = modelo.categoriaId ? categorias.find((c) => c.id === modelo.categoriaId) || null : null;
  const avisos = [];
  let precio = null, producto = null, ficha = {}, composicion = [], existencias = null;
  let costoReferencia = null, precioReferencia = null;
  if (modelo.tipo === 'pieza') {
    producto = porId(modelo.productoId);
    if (!producto) avisos.push('El producto de esta pieza ya no está en el inventario (se eliminó). Recupéralo en Ajustes › Elementos eliminados o vincula otro producto.');
    else {
      precio = precioDe(producto);
      if (precio === null) avisos.push('El producto vinculado no tiene precio de venta.');
      ficha = fichaDelProducto(producto);
      // Preparado para la integración comercial: solo informativo, nunca impide mostrar el modelo.
      existencias = tieneControlStock(producto) ? Math.max(0, num(producto.stock)) : null;
    }
  } else {
    precio = Number.isFinite(Number(modelo.precio)) ? Number(modelo.precio) : null;
    ficha = { ...(modelo.ficha || {}) };
    let costo = 0, suma = 0, completa = true;
    composicion = (modelo.composicion || []).map((l) => {
      const p = porId(l.productoId);
      if (!p) completa = false;
      else { costo += num(p.costo) * num(l.cantidad); suma += num(p.precio) * num(l.cantidad); }
      return { productoId: l.productoId, cantidad: num(l.cantidad), nota: l.nota || '', existe: !!p, nombre: p ? p.nombre : 'Componente eliminado', codigo: p ? p.codigo || '' : '', foto: p ? p.foto || '' : '' };
    });
    const faltan = composicion.filter((l) => !l.existe).length;
    if (faltan) avisos.push(faltan === 1 ? 'Un componente ya no está en el inventario (se eliminó). Edita la composición o recupéralo en Ajustes › Elementos eliminados.' : `${faltan} componentes ya no están en el inventario (se eliminaron). Edita la composición o recupéralos en Ajustes › Elementos eliminados.`);
    if (completa) { costoReferencia = redondearDinero(costo); precioReferencia = redondearDinero(suma); }
  }
  if (modelo.categoriaId && !cat) avisos.push('La categoría de este modelo ya no existe.');
  const fotos = (modelo.fotos || []).map((x) => x && x.foto).filter(Boolean);
  return {
    id: modelo.id, tipo: modelo.tipo, nombre: modelo.nombre, codigo: modelo.codigo || '', activo: modelo.activo !== false,
    categoriaId: modelo.categoriaId || '', categoriaNombre: cat ? cat.nombre : '', categoriaArchivada: !!cat && cat.activo === false,
    etiquetas: modelo.etiquetas || [], descripcion: modelo.descripcion || '', fotos, portada: fotos[0] || '',
    precio, producto, existencias, ficha, lineasFicha: lineasFichaJoya(ficha), material: t(ficha.material), tipoJoya: t(ficha.tipoJoya),
    nombreTipoJoya: nombreTipoJoya(ficha), composicion, costoReferencia, precioReferencia, avisos,
  };
}

/** Vistas de todos los modelos, en el orden del catálogo: categoría (su orden), luego nombre. Sin categoría al final. */
export function vistasCatalogo(modelos, datos) {
  const orden = new Map(categoriasOrdenadas(datos.categorias, { incluirArchivadas: true }).map((c, i) => [c.id, i]));
  const pos = (v) => (orden.has(v.categoriaId) ? orden.get(v.categoriaId) : Infinity);
  return modelos.map((m) => vistaModelo(m, datos)).sort((a, b) => pos(a) - pos(b) || compararTexto(a.nombre, b.nombre));
}

// ---------------- Búsqueda y filtros ----------------

/** Textos en los que busca el buscador general. */
function textosDeBusqueda(v) {
  const p = v.producto;
  return [
    v.nombre, v.codigo, v.categoriaNombre, v.descripcion, ...v.etiquetas, v.nombreTipoJoya,
    ...Object.entries(v.ficha).filter(([k]) => k !== 'tipoJoya').map(([, x]) => x),
    p ? p.nombre : '', p ? p.codigo : '', ...v.composicion.map((l) => l.nombre),
  ];
}

/** Modelos cuyo texto contiene todas las palabras buscadas (sin mayúsculas ni tildes). Vacío: todos. */
export function buscarModelos(vistas, termino) {
  const palabras = normalizar(termino).split(/\s+/).filter(Boolean);
  if (!palabras.length) return vistas.slice();
  return vistas.filter((v) => {
    const texto = textosDeBusqueda(v).map(normalizar).join(' ');
    return palabras.every((w) => texto.includes(w));
  });
}

/**
 * Filtra por estado ('activos' | 'archivados'), categoría, material y tipo de joya. Un filtro vacío no filtra.
 * La existencia NO es un filtro: un modelo sin existencias se sigue mostrando.
 */
export function filtrarModelos(vistas, { estado = 'activos', categoriaId = '', material = '', tipoJoya = '' } = {}) {
  return vistas.filter((v) => (estado === 'archivados' ? !v.activo : v.activo)
    && (!categoriaId || v.categoriaId === categoriaId)
    && (!material || normalizar(v.material) === normalizar(material))
    && (!tipoJoya || v.tipoJoya === tipoJoya));
}

/** Opciones de los filtros de material y tipo de joya (solo los valores que tienen los modelos). */
export function opcionesDeFiltro(vistas) {
  const materiales = new Map();
  for (const v of vistas) if (v.material && !materiales.has(normalizar(v.material))) materiales.set(normalizar(v.material), v.material);
  const tipos = TIPOS_JOYA.filter(([valor]) => vistas.some((v) => v.tipoJoya === valor));
  return { materiales: [...materiales.values()].sort(compararTexto), tipos };
}

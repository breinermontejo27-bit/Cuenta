// Inventario: stock, poco stock, reservas, costo promedio, precio y ganancia, compras, historial
// (Etapa 1, Documento 2 §3: RI-01 … RI-17). Funciones puras: reciben los datos y devuelven resultados nuevos.

import { num } from './numbers.js';
import { compararTexto, contiene } from './text.js';

/** RI-01 · ¿El producto controla stock? (stock vacío = sin control; ver "diferencias de borde" en la documentación). */
export function tieneControlStock(p) {
  return !!p && p.stock !== '' && p.stock !== null && p.stock !== undefined;
}

/** Stock como número, o null si no tiene control. */
export function stockDe(p) {
  return tieneControlStock(p) ? Number(p.stock) : null;
}

/** Categorías distintas, en orden alfabético (getCategorias, L645). */
export function categorias(inventario) {
  const set = new Set();
  inventario.forEach((p) => { if (p.categoria) set.add(p.categoria); });
  return Array.from(set).sort((a, b) => compararTexto(a, b));
}

/** RI-04 · Límite de poco stock del producto, o null si no avisa (umbralStock, L709). */
export function umbralStock(p, ajustes) {
  if (p.sinAlerta) return null;
  const u = p.stockMinimo;
  return (u === '' || u === undefined || u === null) ? (num(ajustes.stockMinimo)) : Number(u);
}

/** RI-04 · ¿Está en poco stock? (esPocoStock, L714). */
export function esPocoStock(p, ajustes) {
  const st = stockDe(p);
  const um = umbralStock(p, ajustes);
  return st !== null && um !== null && st <= um;
}

/** Productos en poco stock (de menor a mayor stock) y productos sin aviso (openPocoStock, L724–725). */
export function pocoStock(inventario, ajustes) {
  return {
    bajos: inventario.filter((p) => esPocoStock(p, ajustes)).sort((a, b) => Number(a.stock) - Number(b.stock)),
    sinAviso: inventario.filter((p) => p.sinAlerta),
  };
}

// ---------------- Reservas por pendientes (RI-13, RI-14) ----------------

/** Unidades de un producto que un ítem de pendiente usa (el producto mismo y como material). */
function unidadesEnItem(it, productoId, contarProducto) {
  let u = 0;
  if (contarProducto && it.productoId === productoId) u += num(it.cantidad);
  (it.materiales || []).forEach((m) => { if (m.productoId === productoId) u += num(m.cantidad) * num(it.cantidad); });
  return u;
}

/** RI-13 · Reservado por pedidos y apartados pendientes (y por materiales de cualquier pendiente) (L850). */
export function reservadoSinEncargos(pedidos, productoId) {
  return pedidos.filter((p) => p.estado === 'pendiente')
    .reduce((s, p) => s + (p.items || []).reduce((a, it) => a + unidadesEnItem(it, productoId, p.tipo !== 'encargo'), 0), 0);
}

/** RI-14 · Un encargo aparta sus unidades solo si el stock libre alcanza, por orden de creación (L861). */
export function reservadoPorEncargos(pedidos, inventario, productoId) {
  const prod = inventario.find((x) => x.id === productoId);
  if (!tieneControlStock(prod)) return 0;
  let libre = num(prod.stock) - reservadoSinEncargos(pedidos, productoId);
  const encargos = pedidos.filter((p) => p.estado === 'pendiente' && p.tipo === 'encargo')
    .sort((a, b) => (a.creadoTs || 0) - (b.creadoTs || 0));
  let total = 0;
  for (const p of encargos) {
    const q = (p.items || []).reduce((s, it) => s + (it.productoId === productoId ? num(it.cantidad) : 0), 0);
    if (q <= 0) continue;
    if (q > libre) break;
    total += q;
    libre -= q;
  }
  return total;
}

/** RI-13 + RI-14 · Unidades reservadas de un producto (unidadesReservadas, L878). */
export function unidadesReservadas(pedidos, inventario, productoId) {
  return reservadoPorEncargos(pedidos, inventario, productoId) + reservadoSinEncargos(pedidos, productoId);
}

/** RI-15 · Disponible para vender: stock − reservadas, o Infinity sin control de stock (stockMax, L2621). */
export function disponible(pedidos, inventario, productoId) {
  const p = inventario.find((x) => x.id === productoId);
  if (!tieneControlStock(p)) return Infinity;
  return Math.max(0, num(p.stock) - unidadesReservadas(pedidos, inventario, productoId));
}

/** Mensaje cuando no alcanza el disponible (sinStockMsg, L2626). */
export function mensajeSinStock(nombre, max) {
  return max <= 0 ? `${nombre} no tiene stock disponible (puede estar reservado para pedidos).` : `Solo tienes ${max} unid. disponibles de ${nombre} (el resto está reservado para pedidos).`;
}

/**
 * Unidades que necesitan unos ítems, por producto: el producto mismo + cada material × cantidad de prendas.
 * @param {Array<{productoId, cantidad, materiales?}>} items
 * @returns {Object<string, number>}
 */
export function cantidadesNecesarias(items) {
  const need = {};
  items.forEach((it) => {
    if (it.productoId) need[it.productoId] = (need[it.productoId] || 0) + num(it.cantidad);
    (it.materiales || []).forEach((m) => { need[m.productoId] = (need[m.productoId] || 0) + num(m.cantidad) * num(it.cantidad); });
  });
  return need;
}

/**
 * RI-16 · Valida que alcance el disponible para los materiales (validarMateriales, L3057). Devuelve '' o el mensaje.
 * Corrección (catálogo 2.2.0, aprobada): un material de una prenda que ya no está en el inventario (se eliminó) no se
 * trata como disponible sin límite: antes la venta pasaba sin descontarlo y sin avisar. `inventario` va sin eliminados.
 */
export function validarMateriales(items, pedidos, inventario) {
  for (const it of items) {
    for (const m of it.materiales || []) {
      if (m.productoId && !inventario.some((x) => x.id === m.productoId)) {
        return `El material ${m.nombre ? m.nombre + ' ' : ''}ya no está en el inventario (se eliminó). Quítalo de la prenda o recupéralo en Ajustes › Elementos eliminados.`;
      }
    }
  }
  const need = {};
  items.forEach((it) => {
    if (it.productoId) need[it.productoId] = (need[it.productoId] || 0) + it.cantidad;
    (it.materiales || []).forEach((m) => { need[m.productoId] = (need[m.productoId] || 0) + m.cantidad * it.cantidad; });
  });
  for (const id of Object.keys(need)) {
    const pr = inventario.find((x) => x.id === id);
    const max = disponible(pedidos, inventario, id);
    if (pr && max !== Infinity && need[id] > max) return `No hay suficiente ${pr.nombre}. Disponibles: ${max}, necesitas: ${need[id]}.`;
  }
  return '';
}

/**
 * Descuenta unidades del stock (venta L3155–3163 y entrega L1215–1219). Nunca baja de 0; sin control de stock no cambia.
 * @param {Object<string, number>} cantidades  producto → unidades
 */
export function descontarStock(inventario, cantidades) {
  return inventario.map((x) => {
    const cant = cantidades[x.id];
    if (!cant || !tieneControlStock(x)) return x;
    return { ...x, stock: Math.max(0, Number(x.stock) - cant) };
  });
}

// ---------------- Precio, ganancia y costo (RI-02, RI-07 … RI-10) ----------------

/**
 * RI-02 · Precio sugerido desde costo y ganancia % (2 decimales). null si no aplica.
 * Formulario de producto (L2081): exige ganancia distinta de 0. Formularios de compra (L2229, L2481): no la exigen.
 */
export function precioDesdeMargen(costo, margen, { exigirMargen = true } = {}) {
  if (!(num(costo) > 0) || (exigirMargen && num(margen) === 0)) return null;
  return Number((num(costo) * (1 + num(margen) / 100)).toFixed(2));
}

/** RI-02 · Ganancia % desde costo y precio (redondeada). null si no hay costo (L2084). */
export function margenDesdePrecio(costo, precio) {
  return num(costo) > 0 ? Math.round(((num(precio) - num(costo)) / num(costo)) * 100) : null;
}

/** Ganancia por unidad y % sobre el costo, como en la lista de productos (L815–817). null si no hay costo. */
export function gananciaUnitaria(p) {
  const costo = num(p.costo);
  if (!(costo > 0)) return null;
  const ganancia = p.precio - costo;
  return { ganancia, porcentaje: Math.round((ganancia / costo) * 100) };
}

/** RI-07 · Costo promedio ponderado tras una compra (calcularNuevoCosto, L2205). */
export function costoPromedio(stockActual, costoActual, cantidad, costoCompra) {
  if (stockActual > 0 && costoActual > 0) return ((stockActual * costoActual) + (cantidad * costoCompra)) / (stockActual + cantidad);
  return costoCompra || costoActual;
}

/**
 * RI-07 … RI-10 · Compra registrada desde el PRODUCTO (openCompraForm, L2249–2268).
 * Corrección contable autorizada por el dueño (actualización contable, nov-2026; antes D4-01, decisión 4): el gasto
 * se guarda igual que una compra desde Gastos — tipo 'compra', medio, producto y cantidad —, así que la compra es
 * inventario y no un gasto operativo (gananciaDe no la resta). El medio por defecto es efectivo, como la caja ya la
 * contaba cuando el registro no lo traía.
 * @returns {{ ok: false } | { ok: true, producto: Object, gasto: Object }}
 */
export function compraDesdeProducto(p, { cantidad, costoUnitario, fecha, precioNuevo, margenNuevo, metodo = 'efectivo' }, { hoy, nuevoId }) {
  const cant = num(cantidad);
  const costoCompra = num(costoUnitario);
  if (cant <= 0) return { ok: false };
  const stockActual = tieneControlStock(p) ? Number(p.stock) : 0;
  const costoActual = num(p.costo);
  const producto = {
    ...p,
    stock: stockActual + cant,
    costo: costoPromedio(stockActual, costoActual, cant, costoCompra),
    precio: num(precioNuevo) || p.precio || 0,
    margen: num(margenNuevo),
  };
  const gasto = {
    id: nuevoId(), tipo: 'compra', metodo: metodo || 'efectivo', productoId: p.id, cantidad: cant,
    descripcion: `Compra de inventario: ${p.nombre} x${cant}`, monto: cant * costoCompra, fecha: fecha || hoy, categoria: 'Inventario',
  };
  return { ok: true, producto, gasto };
}

/**
 * RI-07 … RI-10, RG-08 · Compra registrada desde GASTOS, de un producto existente o nuevo (L2531–2580).
 * @param {Object|null} p  producto existente, o null para crear uno nuevo con `nombreNuevo`
 * @returns {{ ok: false, campo: string } | { ok: true, producto: Object, esNuevo: boolean, gasto: Object, movimiento: Object|null }}
 */
export function compraDesdeGastos(p, { nombreNuevo, cantidad, costoUnitario, fecha, precioNuevo, margenNuevo, metodo }, { hoy, ahora, nuevoId }) {
  const cant = num(cantidad);
  const costoCompra = num(costoUnitario);
  if (cant <= 0) return { ok: false, campo: 'cantidad' };
  const nombre = p ? p.nombre : String(nombreNuevo || '').trim();
  if (!p && !nombre) return { ok: false, campo: 'nombreNuevo' };
  const precioFinal = num(precioNuevo) || costoCompra || 0;
  const margenFinal = num(margenNuevo);
  let producto, movimiento = null;
  if (!p) {
    producto = { id: nuevoId(), nombre, categoria: '', costo: costoCompra, margen: margenFinal, precio: precioFinal, stock: cant };
    movimiento = { id: nuevoId(), tipo: 'alta', ts: ahora, productoId: producto.id, productoNombre: nombre, stockNuevo: cant, motivo: 'Creado desde una compra', fecha: hoy };
  } else {
    const stockActual = tieneControlStock(p) ? Number(p.stock) : 0;
    producto = { ...p, stock: stockActual + cant, costo: costoPromedio(stockActual, num(p.costo), cant, costoCompra), precio: precioFinal, margen: margenFinal };
  }
  const gasto = {
    id: nuevoId(), tipo: 'compra', metodo, productoId: producto.id, cantidad: cant,
    descripcion: `Compra de inventario: ${nombre} x${cant}`, monto: cant * costoCompra, fecha: fecha || hoy, categoria: 'Inventario',
  };
  return { ok: true, producto, esNuevo: !p, gasto, movimiento };
}

// ---------------- Alta, edición y baja de productos (RI-05, RI-06) ----------------

/**
 * Características técnicas de joyería (ficha técnica, dic-2026; reemplaza los "datos de joyería" del paso 2, que no
 * llegaron a instalarse). Solo aplican a los productos marcados como joya (`esJoya: true`); son opcionales y solo
 * descriptivas: no intervienen en precio, costo, existencias, compras, ventas ni reportes. Un campo vacío no se
 * guarda. Los valores declarados y los verificados son campos distintos: nunca se completa uno con el otro.
 * Números: peso en gramos, longitud en centímetros y ancho/alto/diámetro en milímetros.
 */
export const CAMPOS_JOYERIA = Object.freeze([
  ['tipoJoya', 'tipo'], ['tipoJoyaOtro', 'texto'], ['material', 'texto'], ['colorMetal', 'texto'],
  ['quilatajeDeclarado', 'texto'], ['quilatajeVerificado', 'texto'], ['leyDeclarada', 'texto'], ['leyVerificada', 'texto'],
  ['peso', 'numero'], ['longitud', 'numero'], ['talla', 'texto'], ['anchoMm', 'numero'], ['altoMm', 'numero'], ['diametroMm', 'numero'],
  ['tejido', 'texto'], ['broche', 'texto'], ['piedras', 'texto'], ['observacionesTecnicas', 'texto'],
]);

/** Tipos de joya (valor guardado → nombre). */
export const TIPOS_JOYA = Object.freeze([
  ['cadena', 'Cadena'], ['anillo', 'Anillo'], ['pulsera', 'Pulsera'], ['aretes', 'Aretes'], ['dije', 'Dije'],
  ['esclava', 'Esclava'], ['tobillera', 'Tobillera'], ['balines', 'Balines'], ['otro', 'Otro'],
]);

/** Nombre de cada característica (formulario, detalle del producto y ficha). */
export const ETIQUETAS_JOYERIA = Object.freeze({
  tipoJoya: 'Tipo de joya', tipoJoyaOtro: '¿Qué tipo de joya?', material: 'Material o metal', colorMetal: 'Color del metal',
  quilatajeDeclarado: 'Quilataje declarado', quilatajeVerificado: 'Quilataje verificado', leyDeclarada: 'Ley declarada', leyVerificada: 'Ley verificada',
  peso: 'Peso (g)', longitud: 'Longitud (cm)', talla: 'Talla del anillo', anchoMm: 'Ancho (mm)', altoMm: 'Alto (mm)', diametroMm: 'Diámetro (mm)',
  tejido: 'Tipo de tejido o diseño', broche: 'Tipo de broche', piedras: 'Piedras o detalles adicionales', observacionesTecnicas: 'Observaciones técnicas',
});

// Campos que se muestran para cada tipo de joya, además de los comunes. Sin tipo elegido, o "Otro", se muestran todos.
const ESPECIFICOS = ['tipoJoyaOtro', 'longitud', 'talla', 'anchoMm', 'altoMm', 'diametroMm', 'broche'];
const POR_TIPO = {
  cadena: ['longitud', 'anchoMm', 'broche'], pulsera: ['longitud', 'anchoMm', 'broche'], tobillera: ['longitud', 'anchoMm', 'broche'],
  esclava: ['diametroMm', 'anchoMm'], anillo: ['talla', 'anchoMm'], aretes: ['altoMm', 'anchoMm', 'diametroMm', 'broche'],
  dije: ['altoMm', 'anchoMm'], balines: ['diametroMm', 'broche'],
};

/** ¿Se muestra este campo para el tipo de joya elegido? (los campos ocultos con valor se conservan igual). */
export function campoPertinente(clave, tipoJoya) {
  if (!ESPECIFICOS.includes(clave)) return true;
  if (clave === 'tipoJoyaOtro') return tipoJoya === 'otro';
  return !POR_TIPO[tipoJoya] || POR_TIPO[tipoJoya].includes(clave);
}

/** Nombre del tipo de joya de un producto o de una ficha ("Otro" usa lo escrito). */
export function nombreTipoJoya(d) {
  if (!d || !d.tipoJoya) return '';
  if (d.tipoJoya === 'otro') return d.tipoJoyaOtro || 'Otro';
  return (TIPOS_JOYA.find(([v]) => v === d.tipoJoya) || [, d.tipoJoya])[1];
}

/**
 * Lee lo que envía el formulario sobre joyería. Solo se tocan los campos que el formulario trae: los que no trae se
 * conservan como estén (paso 1). Un campo vacío queda marcado para quitarse (valor undefined).
 * `esJoya`: true lo marca; false lo desmarca solo si ya estaba marcado (un producto general no recibe el campo).
 * Al desmarcar, las características NO se borran: el formulario deja de enviarlas y se conservan.
 * @returns {{ ok: true, datos: Object } | { ok: false, campo: string }}
 */
function datosJoyeria(f, anterior) {
  const datos = {};
  const tiene = (k) => Object.prototype.hasOwnProperty.call(f, k);
  if (tiene('esJoya')) {
    if (f.esJoya === true) datos.esJoya = true;
    else datos.esJoya = anterior && anterior.esJoya !== undefined ? false : undefined;
  }
  for (const [clave, tipo] of CAMPOS_JOYERIA) {
    if (!tiene(clave)) continue;
    const texto = String(f[clave] === undefined || f[clave] === null ? '' : f[clave]).trim();
    if (texto === '') { datos[clave] = undefined; continue; }
    if (tipo === 'numero') {
      const n = Number(texto.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0) return { ok: false, campo: clave };
      datos[clave] = n;
    } else if (tipo === 'tipo') {
      if (!TIPOS_JOYA.some(([v]) => v === texto)) return { ok: false, campo: clave };
      datos[clave] = texto;
    } else datos[clave] = texto;
  }
  return { ok: true, datos };
}

const UNIDADES = { peso: 'g', longitud: 'cm', anchoMm: 'mm', altoMm: 'mm', diametroMm: 'mm' };
/** Texto de un valor técnico con su unidad (coma decimal): 3.2 → "3,2 g". */
export function valorJoya(clave, v) {
  if (v === undefined || v === null || v === '') return '';
  if (clave === 'tipoJoya') return nombreTipoJoya({ tipoJoya: v });
  if (typeof v === 'number') return `${v.toLocaleString('es', { maximumFractionDigits: 3 })} ${UNIDADES[clave] || ''}`.trim();
  return String(v);
}

/**
 * Características escritas y pertinentes al tipo de joya, como [etiqueta, valor] (detalle del producto).
 * Funciona igual con un producto o con la copia guardada en una venta.
 */
export function lineasFichaJoya(d) {
  const lineas = [];
  for (const [clave] of CAMPOS_JOYERIA) {
    if (clave === 'tipoJoyaOtro' || !campoPertinente(clave, d.tipoJoya)) continue;
    const texto = clave === 'tipoJoya' ? nombreTipoJoya(d) : valorJoya(clave, d[clave]);
    if (texto) lineas.push([ETIQUETAS_JOYERIA[clave].replace(/ \((g|cm|mm)\)$/, ''), texto]);
  }
  return lineas;
}

/**
 * Copia de las características técnicas de una joya para guardarla DENTRO de la venta (ficha técnica, fase 4).
 * La ficha de una venta usa solo esta copia: si después se edita el producto, la ficha no cambia.
 * Incluye la foto del producto (misma referencia de imagen). null si el producto no es joya.
 */
export function fichaDeProducto(p) {
  if (!p || p.esJoya !== true) return null;
  const ficha = {};
  for (const [clave] of CAMPOS_JOYERIA) {
    const v = p[clave];
    if (v !== undefined && v !== null && v !== '') ficha[clave] = v;
  }
  if (ficha.tipoJoya !== 'otro') delete ficha.tipoJoyaOtro;
  if (p.foto) ficha.foto = p.foto;
  return ficha;
}

/**
 * Guarda un producto desde su formulario (L2107–2144). Los valores del formulario llegan como texto.
 * Corrección autorizada (auditoría de inventario, paso 1, dic-2026): al EDITAR se conservan los campos que el
 * formulario no maneja (p. ej. datos agregados después, como peso o quilataje). Antes el producto se armaba desde
 * cero y esos campos se perdían, igual que en la versión original. Los campos del formulario siguen reemplazando a
 * los anteriores, también cuando se vacían a propósito (foto, categoría, unidades, aviso…).
 * @returns {{ ok: false, campo: 'nombre' } | { ok: true, producto: Object, movimiento: Object|null }}
 */
export function guardarProducto(anterior, f, { hoy, ahora, nuevoId }, inventario = []) {
  const nombre = String(f.nombre || '').trim();
  if (!nombre) return { ok: false, campo: 'nombre' };
  // Código o referencia (Etapa 4, RF-N11): opcional y único entre los productos (sin distinguir mayúsculas).
  const codigo = f.codigo === undefined ? undefined : limpiarCodigo(f.codigo);
  if (codigo && productoPorCodigo(inventario, codigo, anterior ? anterior.id : null)) return { ok: false, campo: 'codigo', error: 'codigoRepetido' };
  const joyeria = datosJoyeria(f, anterior);
  if (!joyeria.ok) return joyeria;
  const producto = {
    id: anterior ? anterior.id : nuevoId(),
    nombre,
    categoria: String(f.categoria || '').trim(),
    descripcion: String(f.descripcion || '').trim(),
    costo: f.costo === '' ? 0 : Number(f.costo),
    margen: f.margen === '' ? 0 : Number(f.margen),
    precio: f.precio === '' ? 0 : Number(f.precio),
    stock: f.stock === '' ? '' : Number(f.stock),
    foto: f.foto || '',
    stockMinimo: f.stockMinimo === '' ? '' : Number(f.stockMinimo),
    sinAlerta: !!f.sinAlerta,
  };
  if (codigo) producto.codigo = codigo;
  // Datos de joyería escritos en el formulario (los vaciados a propósito no se guardan).
  for (const [clave, dato] of Object.entries(joyeria.datos)) if (dato !== undefined) producto[clave] = dato;
  // Campos que el formulario no maneja: se copian del producto anterior al final, sin tocar los del formulario
  // (así el registro queda idéntico al de siempre cuando el producto no tiene campos adicionales).
  // El código lo maneja el formulario: vaciado a propósito no se copia (si el formulario no lo envía, se conserva).
  if (anterior) for (const [clave, dato] of Object.entries(anterior)) if (!(clave in producto) && !(clave in joyeria.datos) && !(clave === 'codigo' && codigo !== undefined)) producto[clave] = dato;
  let movimiento = null;
  if (anterior) {
    const stockOriginal = (anterior.stock !== '' && anterior.stock !== null) ? Number(anterior.stock) : null;
    const stockAnterior = stockOriginal === null ? 0 : stockOriginal;
    const stockNuevo = f.stock === '' ? 0 : Number(f.stock);
    if (stockAnterior !== stockNuevo) {
      movimiento = { id: nuevoId(), tipo: 'ajuste', ts: ahora, productoId: producto.id, productoNombre: nombre, stockAnterior, stockNuevo, motivo: String(f.motivo || '').trim(), fecha: hoy };
    }
  } else {
    movimiento = { id: nuevoId(), tipo: 'alta', ts: ahora, productoId: producto.id, productoNombre: nombre, stockNuevo: producto.stock === '' ? '' : producto.stock, fecha: hoy };
  }
  return { ok: true, producto, movimiento };
}

/** Código tal como se guarda: sin espacios a los lados ni repetidos por dentro. */
export function limpiarCodigo(t) {
  return String(t == null ? '' : t).trim().replace(/\s+/g, ' ');
}

/** Producto con ese código exacto (sin distinguir mayúsculas), salvo el de `exceptoId`. */
export function productoPorCodigo(inventario, codigo, exceptoId = null) {
  const c = limpiarCodigo(codigo).toLowerCase();
  if (!c) return null;
  return (inventario || []).find((p) => p.id !== exceptoId && p.codigo && String(p.codigo).toLowerCase() === c) || null;
}

/**
 * Búsqueda de productos por nombre o por código (Etapa 4, RF-N11). Un código exacto va primero; luego los demás en
 * el orden de la lista. `termino` se compara sin distinguir mayúsculas; vacío devuelve todos.
 */
export function buscarProductos(inventario, termino) {
  const t = String(termino || '').trim().toLowerCase();
  if (!t) return inventario.slice();
  const coincide = inventario.filter((p) => contiene(p.nombre, t) || contiene(p.codigo, t));
  const exacto = coincide.filter((p) => p.codigo && String(p.codigo).toLowerCase() === t);
  return [...exacto, ...coincide.filter((p) => !exacto.includes(p))];
}

/** RI-06 · Movimiento de baja al eliminar un producto (L2161). */
export function movimientoBaja(p, { hoy, ahora, nuevoId }) {
  return { id: nuevoId(), tipo: 'baja', ts: ahora, productoId: p.id, productoNombre: p.nombre, stockAnterior: p.stock, fecha: hoy };
}

/** Historial de compras de un producto (L1999–2002). */
export function comprasDeProducto(p, gastos, ventas, movimientos = []) {
  // Etapa 6 (bloque 3): lo recibido de compras a proveedor también es compra del producto (al costo de la línea).
  const recibidas = movimientos.filter((m) => m.tipo === 'recepcion' && m.productoId === p.id)
    .map((m) => ({ fecha: m.fecha, cantidad: num(m.cantidad), monto: num(m.cantidad) * num(m.costoUnitario), compraId: m.compraId }));
  const compras = gastos.filter((g) => g.tipo === 'compra' && g.productoId === p.id).concat(recibidas).sort((a, b) => compararTexto(b.fecha, a.fecha));
  const unidades = compras.reduce((s, g) => s + num(g.cantidad), 0);
  const invertido = compras.reduce((s, g) => s + num(g.monto), 0);
  const devueltas = (v) => (v.devoluciones || []).reduce((a, d) => a + (d.lineas || []).filter((l) => l.productoId === p.id).reduce((b, l) => b + num(l.cantidad), 0), 0);
  const vendidas = ventas.filter((v) => v.estadoRegistro !== 'anulado').reduce((s, v) => s + (v.items || []).filter((it) => it.productoId === p.id).reduce((a, it) => a + num(it.cantidad), 0) - devueltas(v), 0);
  return { compras, unidades, invertido, costoPromedio: unidades ? invertido / unidades : 0, vendidas };
}

// ---------------- Resumen de stock e historial (RI-11, RI-12) ----------------

/** RI-11 · Resumen de stock (renderStockHtml, L749–760). */
export function resumenStock(inventario, pedidos, ajustes) {
  const enStock = (p) => ((p.stock === '' || p.stock === null) ? null : Number(p.stock));
  // Optimización (Etapa 9): las reservas se calculan una vez por producto, y solo para los que aparecen en algún
  // pendiente; para los demás son 0 (mismo resultado que calcularlas, sin recorrer todos los pedidos).
  const enPendientes = new Set();
  for (const pd of pedidos) {
    if (pd.estado !== 'pendiente') continue;
    for (const it of pd.items || []) { enPendientes.add(it.productoId); for (const m of it.materiales || []) enPendientes.add(m.productoId); }
  }
  const memo = new Map();
  const reservadas = (p) => {
    if (!enPendientes.has(p.id)) return 0;
    if (!memo.has(p.id)) memo.set(p.id, unidadesReservadas(pedidos, inventario, p.id));
    return memo.get(p.id);
  };
  return {
    productos: inventario.length,
    unidades: inventario.reduce((s, p) => s + (enStock(p) || 0), 0),
    valorCosto: inventario.reduce((s, p) => s + (enStock(p) || 0) * num(p.costo), 0),
    valorVenta: inventario.reduce((s, p) => s + (enStock(p) || 0) * num(p.precio), 0),
    sinControl: inventario.filter((p) => enStock(p) === null).length,
    reservadas: inventario.reduce((s, p) => s + reservadas(p), 0),
    bajos: inventario.filter((p) => esPocoStock(p, ajustes)).length,
    detalle: inventario.map((p) => ({ producto: p, stock: enStock(p), valor: (enStock(p) || 0) * num(p.costo), reservadas: reservadas(p) }))
      .sort((a, b) => b.valor - a.valor),
  };
}

/**
 * RI-12 · Historial de inventario: ventas (−), compras (+), ajustes, altas, bajas y devoluciones (movimientosInventario, L655).
 * Devuelve datos; el texto lo arma la pantalla.
 */
export function historialInventario(ventas, gastos, movimientos, inventario) {
  const ev = [];
  ventas.forEach((v) => (v.items || []).forEach((it) => ev.push({
    tipo: 'venta', fecha: v.fecha, ts: v.creadoTs || 0, nombre: it.nombre, cantidad: num(it.cantidad),
    cliente: v.clienteNombre, folio: v.folio || null, precio: it.precio,
  })));
  // Etapa 6: las compras de material (con lote) tienen su propio historial en Materiales; aquí solo productos.
  // Bloque 3: los pagos a proveedores (compraId) no son unidades; lo recibido llega como movimiento 'recepcion'.
  gastos.filter((g) => g.tipo === 'compra' && !g.loteId && !g.compraId && !g.ordenId).forEach((g) => {
    const prod = inventario.find((p) => p.id === g.productoId);
    ev.push({ tipo: 'compra', fecha: g.fecha, ts: 0, nombre: prod ? prod.nombre : (g.descripcion || 'Producto'), cantidad: num(g.cantidad), unitario: g.cantidad ? g.monto / g.cantidad : 0, total: g.monto });
  });
  movimientos.forEach((m) => {
    const tipo = m.tipo || 'ajuste';
    ev.push({ tipo, fecha: m.fecha, ts: m.ts || 0, nombre: m.productoNombre || m.nombre || 'Producto', stockAnterior: m.stockAnterior, stockNuevo: m.stockNuevo, cantidad: m.cantidad, motivo: m.motivo || '' });
  });
  return ev.sort((a, b) => compararTexto(b.fecha, a.fecha) || b.ts - a.ts);
}

/** Variación de unidades que muestra el historial para cada evento (qty, L691–698). */
export function variacionHistorial(e) {
  if (e.tipo === 'venta') return { texto: `-${e.cantidad}`, signo: 'neg' };
  if (e.tipo === 'devolucion' || e.tipo === 'compra' || e.tipo === 'recepcion' || e.tipo === 'fabricacion') return { texto: `+${e.cantidad}`, signo: 'pos' };
  if (e.tipo === 'ajuste') { const d = num(e.stockNuevo) - num(e.stockAnterior); return { texto: `${d > 0 ? '+' : ''}${d}`, signo: d >= 0 ? 'pos' : 'neg' }; }
  if (e.tipo === 'alta') return { texto: (e.stockNuevo !== undefined && e.stockNuevo !== '') ? `Stock ${e.stockNuevo}` : '', signo: '' };
  return { texto: '', signo: 'neg' };
}

// ---------------- Sincronización precio ↔ ganancia en formularios (texto tal como se muestra) ----------------

/**
 * Formulario de producto (recalc, L2077–2087). `fuente`: 'costo' | 'margen' | 'precio' (lo último que se escribió).
 * Devuelve los textos de precio y ganancia que deben quedar en los campos.
 */
export function recalcularProducto(fuente, costoTexto, margenTexto, precioTexto) {
  const costo = num(costoTexto);
  if (fuente === 'costo' || fuente === 'margen') {
    const margen = num(margenTexto);
    return { precio: costo > 0 && margen !== 0 ? (costo * (1 + margen / 100)).toFixed(2) : precioTexto, margen: margenTexto };
  }
  return { precio: precioTexto, margen: costo > 0 ? String(Math.round(((num(precioTexto) - costo) / costo) * 100)) : margenTexto };
}

/** Vista previa del formulario de producto (L2066–2075): null si falta costo o precio. */
export function vistaPreviaProducto(costoTexto, precioTexto) {
  const costo = num(costoTexto), precio = num(precioTexto);
  if (!(costo > 0 && precio > 0)) return null;
  return { ganancia: precio - costo, porcentaje: Math.round(((precio - costo) / costo) * 100) };
}

/**
 * Formularios de compra (syncPrecioNuevo, L2223–2241 y L2475–2490): con el nuevo costo promedio, recalcula el precio
 * (si lo último fue la ganancia) o la ganancia (si fue el precio). Devuelve textos y la ganancia por unidad o null.
 */
export function sincronizarCompra(ultimo, stockActual, costoActual, cantidadTexto, costoCompraTexto, precioTexto, margenTexto) {
  const nuevoCosto = costoPromedio(stockActual, costoActual, num(cantidadTexto), num(costoCompraTexto));
  let precio = precioTexto, margen = margenTexto;
  if (ultimo === 'margen') { if (nuevoCosto > 0) precio = (nuevoCosto * (1 + num(margenTexto) / 100)).toFixed(2); }
  else if (nuevoCosto > 0) margen = String(Math.round(((num(precioTexto) - nuevoCosto) / nuevoCosto) * 100));
  const precioFinal = num(precio);
  return { precio, margen, nuevoCosto, gananciaUnidad: nuevoCosto > 0 && precioFinal > 0 ? precioFinal - nuevoCosto : null };
}

// ---------------- Compras antiguas registradas como gasto (actualización contable, nov-2026) ----------------

const PATRON_COMPRA = /^Compra de inventario: (.+) x(\d+(?:\.\d+)?)$/;

/**
 * Compras hechas desde el PRODUCTO antes de la corrección: se guardaron sin tipo 'compra', así que la ganancia las
 * restó como gasto operativo. Se reconocen por la descripción exacta que pone el sistema y la categoría
 * "Inventario". SOLO PROPONE la corrección (no cambia nada): `confiable` es true cuando hay exactamente un producto
 * con ese nombre; si el producto se renombró o se eliminó, queda para revisar a mano.
 * @returns {Array<{ gasto, nombre, cantidad, productoId: string|null, confiable: boolean, corregido: Object|null }>}
 */
export function comprasAntiguasSinMarcar(gastos, inventario) {
  return gastos.filter((g) => !g.tipo && g.categoria === 'Inventario' && PATRON_COMPRA.test(String(g.descripcion || '')))
    .map((g) => {
      const [, nombre, cant] = PATRON_COMPRA.exec(g.descripcion);
      const productos = inventario.filter((p) => p.nombre === nombre);
      const confiable = productos.length === 1;
      const productoId = confiable ? productos[0].id : null;
      return {
        gasto: g, nombre, cantidad: Number(cant), productoId, confiable,
        corregido: confiable ? { ...g, tipo: 'compra', metodo: g.metodo || 'efectivo', productoId, cantidad: Number(cant) } : null,
      };
    });
}

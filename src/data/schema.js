// Esquema de datos: almacenes de IndexedDB y forma de cada registro.
// Los campos son los de la versión original (Etapa 1, Documento 2 §1), sin renombrar (Etapa 2, A6).
// La validación tiene dos niveles:
//  - 'legado'  (datos propios de localStorage): nunca bloquea por tipos; solo informa. Se conserva todo.
//  - 'estricto' (archivo de respaldo que viene de fuera): los errores bloquean la restauración (D4-11).

// 2 = modelo v2 (envoltorio con negocio, usuario, fechas, versión y estado; negocios y usuarios). Un respaldo con un
// esquema mayor que este se rechaza (es de una versión más nueva de la app).
// 3 = Etapa 6 (materiales, lotes, proveedores, compras y fabricación).
// 4 = catálogo de exhibición (modelos y categorías del catálogo). Una versión anterior de la app rechaza estos
//     respaldos en vez de restaurarlos sin el catálogo.
export const VERSION_ESQUEMA = 4;

import { COLECCIONES, COLECCIONES_OPCIONALES, AJUSTES_INICIALES, CONFIG_DEFAULTS } from '../core/config.js';

export { COLECCIONES };

// Campos de imagen por colección (rutas dentro del registro). Se guardan aparte, en el almacén "archivos".
export const CAMPOS_IMAGEN = {
  inventario: [['foto']],
  ventas: [['items', '*', 'foto'], ['items', '*', 'joya', 'foto']],
  pedidos: [['items', '*', 'foto']],
  ajustes: [['logo'], ['fotoPerfil'], ['firmaImg']],
  modelos: [['fotos', '*', 'foto']],
};

// ----- Tipos de campo -----
const esNumero = (v) => typeof v === 'number' && Number.isFinite(v);
const esNumerico = (v) => esNumero(v) || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));
const TIPOS = {
  texto: (v) => typeof v === 'string',
  numero: (v) => esNumerico(v),
  numeroOVacio: (v) => v === '' || esNumerico(v),            // stock, stockMinimo, stockAnterior…
  numeroONulo: (v) => v === null || esNumerico(v),           // folio
  booleano: (v) => typeof v === 'boolean',
  fecha: (v) => v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)),
  textoONulo: (v) => v === null || typeof v === 'string',    // productoId de servicios, metodo de abonos antiguos
  imagen: (v) => v === '' || esImagen(v),
  lista: (v) => Array.isArray(v),
  color: (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v),
};

export const PATRON_ID = /^[A-Za-z0-9_-]{1,64}$/;
const IMAGEN_DATOS = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
export const PREFIJO_ARCHIVO = 'archivo:';
export function esImagen(v) {
  return typeof v === 'string' && (IMAGEN_DATOS.test(v) || /^archivo:img-[0-9a-f]{16,64}$/.test(v));
}

const ABONO = {
  id: 'texto', fecha: 'fecha', monto: 'numero', metodo: 'textoONulo', nota: 'texto', corregido: 'fecha', comprobante: 'numero',
  // Etapa 6 (bloque 2b): pago con oro o plata (metodo 'metal'); el monto es el valor acordado.
  metal: { objeto: { materialId: 'texto', loteId: 'texto', peso: 'numero', ley: 'numero', fino: 'numero', precioPorGramoFino: 'numero', valorCalculado: 'numero' } },
};
// Devolución de venta (Etapa 4): ver business/returns-rules.js.
const DEVOLUCION = {
  id: 'texto', fecha: 'fecha', lineas: { lista: { indice: 'numero', productoId: 'textoONulo', nombre: 'texto', cantidad: 'numero' } },
  valor: 'numero', costo: 'numero', impuesto: 'numero', aDeuda: 'numero', reembolso: { objeto: { efectivo: 'numero', tarjeta: 'numero', transferencia: 'numero' } },
  motivo: 'texto', por: 'texto',
};
const MATERIAL = { productoId: 'textoONulo', nombre: 'texto', cantidad: 'numero' };
// Características técnicas de una joya: en el producto (con esJoya) y, copiadas al vender, en el ítem de la venta.
const JOYA = {
  esJoya: 'booleano', tipoJoya: 'texto', tipoJoyaOtro: 'texto', material: 'texto', colorMetal: 'texto',
  quilatajeDeclarado: 'texto', quilatajeVerificado: 'texto', leyDeclarada: 'texto', leyVerificada: 'texto',
  peso: 'numero', longitud: 'numero', talla: 'texto', anchoMm: 'numero', altoMm: 'numero', diametroMm: 'numero',
  tejido: 'texto', broche: 'texto', piedras: 'texto', observacionesTecnicas: 'texto',
};
const FICHA_JOYA = { ...JOYA, foto: 'imagen' };
// Ficha técnica propia de un modelo fabricado del catálogo (los mismos campos de la joya, sin la marca).
const FICHA_MODELO = Object.fromEntries(Object.entries(JOYA).filter(([campo]) => campo !== 'esJoya'));
const ITEM = {
  productoId: 'textoONulo', nombre: 'texto', precio: 'numero', cantidad: 'numero', caracteristicas: 'texto',
  foto: 'imagen', materiales: { lista: MATERIAL }, costo: 'numero', joya: { objeto: FICHA_JOYA },
  // D-85: gramos vendidos de un lote de material (venta de material).
  lote: { objeto: { loteId: 'texto', materialId: 'texto', codigo: 'texto', peso: 'numero', ley: 'numero', precioGramo: 'numero' } },
};

// Envoltorio v2 (data/envoltorio.js), común a todos los registros de negocio.
const ENVOLTORIO = {
  negocioId: 'texto', creadoEn: 'texto', creadoPor: 'texto', modificadoEn: 'texto', modificadoPor: 'texto',
  version: 'numero', estadoRegistro: 'texto',
  // Etapa 3: quién, cuándo y por qué se eliminó o se anuló (el registro no se borra).
  eliminacion: { objeto: { fecha: 'texto', por: 'texto', motivo: 'texto' } },
  anulacion: { objeto: { fecha: 'texto', por: 'texto', motivo: 'texto' } },
};

export const FORMAS = {
  clientes: { _requeridos: ['id', 'nombre'], id: 'texto', nombre: 'texto', telefono: 'texto', email: 'texto', direccion: 'texto', ...ENVOLTORIO },
  inventario: {
    _requeridos: ['id', 'nombre'], id: 'texto', nombre: 'texto', codigo: 'texto', categoria: 'texto', descripcion: 'texto',
    costo: 'numero', margen: 'numeroOVacio', precio: 'numeroOVacio', stock: 'numeroOVacio', foto: 'imagen',
    stockMinimo: 'numeroOVacio', sinAlerta: 'booleano',
    // Características técnicas de joyería (opcionales; ficha técnica, dic-2026)
    ...JOYA,
    ...ENVOLTORIO,
  },
  ventas: {
    _requeridos: ['id', 'clienteNombre', 'fecha', 'items'], id: 'texto', folio: 'numeroONulo', creadoTs: 'numero',
    clienteId: 'texto', clienteNombre: 'texto', clienteDireccion: 'texto', clienteTelefono: 'texto', clienteEmail: 'texto',
    items: { lista: ITEM }, sumaItems: 'numero', descuentoTipo: 'texto', descuentoPct: 'numero', descuentoMonto: 'numero',
    subtotal: 'numero', impuesto: 'numero', total: 'numero', costoTotal: 'numero', gananciaEstimada: 'numero',
    notas: 'texto', fecha: 'fecha', metodoPago: 'texto', fiado: 'booleano', abonos: { lista: ABONO },
    devoluciones: { lista: DEVOLUCION },
    proveedorId: 'texto', // D-85: venta de material a un proveedor (sin cliente)
    ...ENVOLTORIO,
  },
  gastos: {
    _requeridos: ['id', 'descripcion', 'fecha'], id: 'texto', tipo: 'texto', metodo: 'texto', descripcion: 'texto',
    monto: 'numero', fecha: 'fecha', categoria: 'texto', productoId: 'texto', cantidad: 'numero',
    // Etapa 6: la salida de dinero de una compra de material o de un pago a proveedor apunta a su origen.
    loteId: 'texto', compraId: 'texto', proveedorId: 'texto', ordenId: 'texto',
    ...ENVOLTORIO,
  },
  movimientos: {
    _requeridos: ['id'], id: 'texto', tipo: 'texto', ts: 'numero', productoId: 'texto', productoNombre: 'texto', fecha: 'fecha',
    stockAnterior: 'numeroOVacio', stockNuevo: 'numeroOVacio', cantidad: 'numero', motivo: 'texto',
    // Etapa 6 (bloque 3): recepción de una compra a proveedor.
    costoUnitario: 'numero', compraId: 'texto', ordenId: 'texto',
    ...ENVOLTORIO,
  },
  pedidos: {
    _requeridos: ['id', 'clienteNombre', 'items'], id: 'texto', tipo: 'texto', estado: 'texto', clienteId: 'texto', clienteNombre: 'texto',
    fechaEntrega: 'fecha', anticipo: 'numeroOVacio', anticipoMetodo: 'texto', fechaAnticipo: 'fecha', descuentoPct: 'numero',
    abonos: { lista: ABONO }, items: { lista: ITEM }, notas: 'texto', creadoTs: 'numero', canceladoFecha: 'fecha', comprobante: 'numero',
    ...ENVOLTORIO,
  },
  // ----- Etapa 6 (docs/04 §3): materiales, lotes, proveedores, compras y fabricación -----
  materiales: {
    _requeridos: ['id', 'nombre'], id: 'texto', nombre: 'texto', unidad: 'texto', activo: 'booleano', notas: 'texto',
    // Precio de referencia por gramo fino, escrito por el dueño, con su fecha (el último vigente es el más reciente).
    precios: { lista: { fecha: 'fecha', precio: 'numero' } },
    ...ENVOLTORIO,
  },
  lotes: {
    _requeridos: ['id', 'materialId', 'codigo', 'fecha'], id: 'texto', materialId: 'texto', codigo: 'texto', fecha: 'fecha',
    origen: { objeto: { tipo: 'texto', id: 'textoONulo' } }, descripcion: 'texto', vendedor: 'texto',
    pesoBruto: 'numero', pesoNeto: 'numero', leyDeclarada: 'numeroOVacio', leyVerificada: 'numeroOVacio',
    costo: 'numero', estado: 'texto', notas: 'texto',
    medicion: { objeto: { origen: 'texto', dispositivo: 'texto', valor: 'numero', fecha: 'fecha' } }, // Etapa 7 (D-70)
    ...ENVOLTORIO,
  },
  movimientosMaterial: {
    _requeridos: ['id', 'loteId', 'tipo', 'fecha'], id: 'texto', loteId: 'texto', materialId: 'texto', fecha: 'fecha', ts: 'numero',
    tipo: 'texto', peso: 'numero', motivo: 'texto', destino: { objeto: { tipo: 'texto', id: 'textoONulo' } },
    ...ENVOLTORIO,
  },
  proveedores: {
    _requeridos: ['id', 'nombre'], id: 'texto', nombre: 'texto', documento: 'texto', telefono: 'texto', email: 'texto',
    direccion: 'texto', notas: 'texto',
    ...ENVOLTORIO,
  },
  compras: {
    // Bloque 3 (D-66): sin lista de pagos; los pagos son gastos de tipo 'compra' con compraId.
    _requeridos: ['id', 'fecha'], id: 'texto', numero: 'numero', fecha: 'fecha', proveedorId: 'textoONulo', proveedorNombre: 'texto',
    lineas: { lista: {
      id: 'texto', tipo: 'texto', nombre: 'texto',
      productoId: 'texto', cantidad: 'numero', costoUnitario: 'numero', recibido: 'numero',
      materialId: 'texto', descripcion: 'texto', pesoNeto: 'numero', pesoBruto: 'numero', leyDeclarada: 'numero', costo: 'numero', loteId: 'textoONulo',
    } },
    total: 'numero', notas: 'texto', creadoTs: 'numero',
    ...ENVOLTORIO,
  },
  transformaciones: {
    _requeridos: ['id', 'fecha'], id: 'texto', numero: 'numero', fecha: 'fecha', tipo: 'texto',
    origen: { lista: { loteId: 'texto', peso: 'numero', costo: 'numero' } },
    resultado: { lista: { loteId: 'texto', materialId: 'texto', pesoNeto: 'numero', ley: 'numero', costo: 'numero' } },
    merma: 'numero', costoTotal: 'numero', notas: 'texto',
    ...ENVOLTORIO,
  },
  ordenesTrabajo: {
    _requeridos: ['id', 'fecha'], id: 'texto', numero: 'numero', fecha: 'fecha', creadoTs: 'numero', descripcion: 'texto', estado: 'texto',
    pedidoId: 'textoONulo', consumos: { lista: { id: 'texto', loteId: 'texto', peso: 'numero', costo: 'numero', fecha: 'fecha' } },
    manoObra: 'numero', manoObraPagada: 'booleano', costo: 'numero', productoId: 'textoONulo', cantidad: 'numero', terminadaFecha: 'fecha',
    pesoFinal: 'numeroONulo', merma: 'numeroONulo', cancelacion: { objeto: { fecha: 'fecha', motivo: 'texto' } }, notas: 'texto',
    ...ENVOLTORIO,
  },
  // ----- Catálogo de exhibición (2.2.0; docs/orisma-2.0/catalogo) -----
  // Un modelo NO es un producto: no tiene existencias propias ni cambia el inventario. «pieza» apunta a un producto
  // (precio y existencias se leen de él); «fabricado» guarda su composición (productos del inventario) y su precio.
  modelos: {
    _requeridos: ['id', 'tipo', 'nombre'], id: 'texto', tipo: 'texto', nombre: 'texto', codigo: 'texto',
    categoriaId: 'texto', etiquetas: 'lista', descripcion: 'texto', fotos: { lista: { foto: 'imagen' } },
    productoId: 'texto',
    composicion: { lista: { productoId: 'texto', cantidad: 'numero', nota: 'texto' } },
    precio: 'numero', ficha: { objeto: FICHA_MODELO },
    activo: 'booleano',
    ...ENVOLTORIO,
  },
  categoriasCatalogo: {
    _requeridos: ['id', 'nombre'], id: 'texto', nombre: 'texto', orden: 'numero', activo: 'booleano',
    ...ENVOLTORIO,
  },
  ajustes: {
    _requeridos: [], nombre: 'texto', moneda: 'texto', impuesto: 'numero', siguienteFolio: 'numero', siguienteComprobante: 'numero',
    direccion: 'texto', telefono: 'texto', email: 'texto', logo: 'imagen', fotoPerfil: 'imagen', margenDefault: 'numeroOVacio',
    stockMinimo: 'numeroOVacio', facturaTitulo: 'texto', facturaPie: 'texto', colorFactura: 'color', tengaTexto: 'texto', firmaImg: 'imagen',
    mostrarDireccion: 'booleano', mostrarTelefono: 'booleano', mostrarEmail: 'booleano', mostrarTenga: 'booleano', mostrarPagos: 'booleano',
    mostrarFirma: 'booleano', mostrarPie: 'booleano', mostrarFotos: 'booleano', mostrarSello: 'booleano',
    // Garantía de la ficha técnica (la define el negocio; vacía por defecto)
    garantiaPlazo: 'texto', garantiaCobertura: 'texto', garantiaExclusiones: 'texto', garantiaCuidados: 'texto', garantiaProcedimiento: 'texto',
    // Modelo v2: los ajustes son del negocio
    negocioId: 'texto',
  },
  // Modelo v2 (docs/04): negocios y usuarios. No son colecciones de COLECCIONES: tienen su propio almacén.
  negocios: { _requeridos: ['id', 'nombre'], id: 'texto', nombre: 'texto', creadoEn: 'texto', estado: 'texto', plan: 'texto' },
  usuarios: {
    _requeridos: ['id', 'negocioId', 'nombre', 'rol'], id: 'texto', negocioId: 'texto', nombre: 'texto', rol: 'texto',
    estado: 'texto', creadoEn: 'texto', credencial: 'textoONulo',
  },
};

// Claves que podrían alterar los objetos de JavaScript si se copian sin cuidado (contaminación de prototipos).
const CLAVES_PROHIBIDAS = ['__proto__', 'constructor', 'prototype'];

function revisarObjeto(obj, forma, ruta, problemas) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { problemas.push(`${ruta}: no es un registro`); return; }
  for (const k of CLAVES_PROHIBIDAS) if (Object.prototype.hasOwnProperty.call(obj, k)) problemas.push(`${ruta}: campo no permitido "${k}"`);
  for (const req of forma._requeridos || []) {
    if (obj[req] === undefined || obj[req] === null || obj[req] === '') problemas.push(`${ruta}: falta "${req}"`);
  }
  for (const [campo, tipo] of Object.entries(forma)) {
    if (campo.startsWith('_') || obj[campo] === undefined) continue;
    const valor = obj[campo];
    if (typeof tipo === 'object' && tipo.objeto) {
      revisarObjeto(valor, { _requeridos: [], ...tipo.objeto }, `${ruta}.${campo}`, problemas);
    } else if (typeof tipo === 'object') {
      if (!Array.isArray(valor)) { problemas.push(`${ruta}.${campo}: debe ser una lista`); continue; }
      valor.forEach((el, i) => revisarObjeto(el, { _requeridos: [], ...tipo.lista }, `${ruta}.${campo}[${i}]`, problemas));
    } else if (!TIPOS[tipo](valor)) {
      problemas.push(`${ruta}.${campo}: valor no válido (${tipo}): ${JSON.stringify(valor).slice(0, 40)}`);
    }
  }
}

/** Problemas de forma de un registro (lista vacía si está bien). */
export function revisarRegistro(coleccion, registro, ruta = coleccion) {
  const problemas = [];
  revisarObjeto(registro, FORMAS[coleccion], ruta, problemas);
  if (registro && typeof registro.id === 'string' && !PATRON_ID.test(registro.id)) problemas.push(`${ruta}: identificador no válido`);
  return problemas;
}

/**
 * Revisa un conjunto completo de datos.
 * @param {{ colecciones: Object<string, Array>, ajustes: Object }} datos
 * @returns {{ errores: string[], advertencias: string[], conteos: Object<string, number> }}
 *  errores: impiden guardar (en cualquier modo): listas que no son listas, ids ausentes o repetidos.
 *  advertencias: forma de campos (en modo 'estricto' se tratan como errores) y referencias huerfanas.
 */
export function revisarDatos(datos, modo = 'legado') {
  const errores = [], forma = [], huerfanas = [], conteos = {};
  for (const c of COLECCIONES) {
    // Datos y respaldos anteriores a la Etapa 6 (o al catálogo) no traen sus colecciones: equivalen a listas vacías.
    const lista = datos.colecciones[c] === undefined && COLECCIONES_OPCIONALES.includes(c) ? [] : datos.colecciones[c];
    if (!Array.isArray(lista)) { errores.push(`${c}: no es una lista`); continue; }
    conteos[c] = lista.length;
    const vistos = new Set();
    lista.forEach((r, i) => {
      const id = r && r.id;
      if (typeof id !== 'string' || !id) { errores.push(`${c}[${i}]: sin identificador`); return; }
      if (vistos.has(id)) errores.push(`${c}: identificador repetido "${id}"`);
      vistos.add(id);
      forma.push(...revisarRegistro(c, r, `${c}[${i}]`));
    });
  }
  if (datos.ajustes !== undefined && datos.ajustes !== null) forma.push(...revisarRegistro('ajustes', datos.ajustes, 'ajustes'));
  // Referencias: en la versión original es normal que queden huerfanas (borrar un cliente o producto no borra sus ventas).
  if (!errores.length) {
    const ids = (c) => new Set(datos.colecciones[c].map((r) => r.id));
    const clientes = ids('clientes');
    for (const c of ['ventas', 'pedidos']) {
      for (const r of datos.colecciones[c]) if (r.clienteId && !clientes.has(r.clienteId)) huerfanas.push(`${c} ${r.id}: el cliente ${r.clienteId} ya no existe`);
    }
  }
  return modo === 'estricto'
    ? { errores: [...errores, ...forma], advertencias: huerfanas, conteos }
    : { errores, advertencias: [...forma, ...huerfanas], conteos };
}

/**
 * Ajustes traídos de la versión anterior con un campo no válido (p. ej. una imagen o un color dañados): ese campo
 * vuelve a su valor por defecto. Sin esto, ningún ajuste se podría volver a guardar (y con ellos los folios de
 * factura y los números de comprobante). La versión original siempre guarda valores válidos, así que con datos
 * reales no debería ocurrir; la copia literal de lo original se conserva igual en "respaldos".
 * @returns {{ ajustes: Object|null, cambiados: string[] }}
 */
export function sanearAjustesLegado(ajustes) {
  if (!ajustes || typeof ajustes !== 'object' || Array.isArray(ajustes)) return { ajustes, cambiados: [] };
  const limpio = {}, cambiados = [];
  for (const [campo, valor] of Object.entries(ajustes)) {
    if (CLAVES_PROHIBIDAS.includes(campo)) { cambiados.push(campo); continue; }
    const tipo = FORMAS.ajustes[campo];
    if (typeof tipo === 'string' && !TIPOS[tipo](valor)) {
      cambiados.push(campo);
      const defecto = campo in CONFIG_DEFAULTS ? CONFIG_DEFAULTS[campo] : AJUSTES_INICIALES[campo];
      if (defecto !== undefined) limpio[campo] = defecto;
      continue;
    }
    limpio[campo] = valor;
  }
  return { ajustes: cambiados.length ? limpio : ajustes, cambiados };
}

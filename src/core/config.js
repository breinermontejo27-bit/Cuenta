// Constantes de la aplicación. Sin lógica: solo valores que el resto de módulos consulta.

export const NOMBRE_APP = 'Orisma';
export const VERSION_APP = '2.1.2';

// Copia de prueba (Etapa 10): si la app se abre desde una carpeta "/prueba/", usa su PROPIA base de datos.
// Así el dueño puede probarla en su teléfono con sus datos reales (se copian, nunca se modifican) sin gastar
// la migración real ni mezclar lo que registre en la prueba con la app definitiva.
export const MODO_PRUEBA = typeof location !== 'undefined' && /\/prueba\//.test(location.pathname);

// Base de datos (se usa desde la Etapa 5).
export const NOMBRE_BD = MODO_PRUEBA ? 'orisma-prueba' : 'orisma';

// Colecciones del negocio. Los nombres coinciden con las claves de la versión original
// (`cuentas_<coleccion>`) para que la migración no tenga que renombrar nada (Etapa 2, A6).
// Las seis de la versión original (en su orden); los pasos 1 y 2 de la base se crearon con estas.
export const COLECCIONES_ORIGINALES = Object.freeze(['clientes', 'inventario', 'ventas', 'gastos', 'movimientos', 'pedidos']);
// Etapa 6 (materiales, lotes, proveedores, compras y fabricación). Un respaldo o unos datos sin ellas valen igual
// (se toman como listas vacías).
export const COLECCIONES_ETAPA6 = Object.freeze(['materiales', 'lotes', 'movimientosMaterial', 'proveedores', 'compras', 'transformaciones', 'ordenesTrabajo']);
// Catálogo de exhibición (2.2.0): modelos y sus categorías. Igual que las de la Etapa 6, un respaldo o unos datos
// sin ellas valen igual (se toman como listas vacías).
export const COLECCIONES_CATALOGO = Object.freeze(['modelos', 'categoriasCatalogo']);
// Colecciones que pueden faltar en datos o respaldos anteriores (se toman como listas vacías).
export const COLECCIONES_OPCIONALES = Object.freeze([...COLECCIONES_ETAPA6, ...COLECCIONES_CATALOGO]);
export const COLECCIONES = Object.freeze([...COLECCIONES_ORIGINALES, ...COLECCIONES_ETAPA6, ...COLECCIONES_CATALOGO]);

// Valores por defecto de los ajustes. Copia exacta de la versión original:
// configuración inicial (index.html L465) + CONFIG_DEFAULTS (L474).
export const AJUSTES_INICIALES = Object.freeze({
  nombre: 'Mi negocio', moneda: '$', impuesto: 0, siguienteFolio: 1,
  direccion: '', telefono: '', email: '', logo: '',
});
export const CONFIG_DEFAULTS = Object.freeze({
  impuesto: 0, siguienteFolio: 1, direccion: '', telefono: '', email: '', logo: '', fotoPerfil: '',
  margenDefault: '', stockMinimo: 3, facturaTitulo: 'FACTURA', facturaPie: 'Gracias por su compra',
  mostrarDireccion: true, mostrarTelefono: true, mostrarEmail: true, colorFactura: '#1E4FA0',
  mostrarTenga: true, mostrarPagos: true, mostrarFirma: true, mostrarPie: true, mostrarFotos: false,
  mostrarSello: true, firmaImg: '', tengaTexto: '',
});

/** Completa unos ajustes con los valores por defecto, igual que la versión original (L475–477). */
export function completarAjustes(ajustes) {
  const resultado = { ...AJUSTES_INICIALES, ...(ajustes || {}) };
  for (const clave of Object.keys(CONFIG_DEFAULTS)) {
    if (resultado[clave] === undefined) resultado[clave] = CONFIG_DEFAULTS[clave];
  }
  return resultado;
}

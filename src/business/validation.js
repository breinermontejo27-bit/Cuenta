// Mensajes de validación comerciales (Etapa 2, §6). Las reglas devuelven { ok: false, campo } o un código de error;
// aquí está el texto que verá el usuario. La versión original solo ponía el cursor en el campo, sin explicar.

/** Texto para cada campo o código de error. */
export const MENSAJES = Object.freeze({
  nombre: 'Escribe el nombre.',
  codigo: 'Ese código ya lo tiene otro producto.',
  motivoAnulacion: 'Escribe por qué se anula (queda en el historial).',
  anulada: 'Esta venta ya está anulada.',
  devoluciones: 'Esta venta ya tiene devoluciones: devuelve lo que queda con "Devolver productos".',
  devolucionCantidad: 'Elige cuántas unidades se devuelven (sin pasar de las que quedan).',
  motivoDevolucion: 'Escribe por qué se devuelve (queda en el historial).',
  cliente: 'Elige un cliente.',
  fecha: 'Elige la fecha.',
  items: 'Agrega al menos un producto.',
  cantidad: 'La cantidad debe ser mayor que 0.',
  monto: 'El monto debe ser mayor que 0.',
  // Etapa 8 · anticipos de pedidos, encargos y apartados
  anticipoNegativo: 'El anticipo no puede ser negativo.',
  anticipoMayor: 'El anticipo no puede pasar del total del pedido.',
  precioNegativo: 'El precio no puede ser negativo.',
  descuentoInvalido: 'El descuento va de 0 a 100 % (o de 0 al total).',
  descripcion: 'Escribe en qué se gastó.',
  nombreNuevo: 'Escribe el nombre del producto nuevo.',
  sinClientes: 'Primero registra un cliente en la pestaña Clientes.',
  'mayor-que-suma': 'El total no puede ser mayor que la suma de productos.',
  peso: 'El peso debe ser un número mayor que 0 (en gramos).',
  longitud: 'La longitud debe ser un número mayor que 0 (en centímetros).',
  anchoMm: 'El ancho debe ser un número mayor que 0 (en milímetros).',
  altoMm: 'El alto debe ser un número mayor que 0 (en milímetros).',
  diametroMm: 'El diámetro debe ser un número mayor que 0 (en milímetros).',
  tipoJoya: 'Elige un tipo de joya de la lista.',
  // Etapa 6 · materiales y lotes
  material: 'Elige el material.',
  materialRepetido: 'Ya hay un material con ese nombre.',
  precioReferencia: 'El precio por gramo fino debe ser mayor que 0.',
  pesoNeto: 'El peso neto debe ser mayor que 0 (en gramos).',
  pesoBruto: 'El peso bruto no puede ser menor que el neto.',
  ley: 'La ley va de 1 a 1000 milésimas (18 k = 750). Escribe la ley o los quilates.',
  costo: 'El costo no puede ser negativo.',
  tipoMovimiento: 'Elige el tipo de movimiento.',
  motivoMaterial: 'Escribe el motivo (queda en el historial del lote).',
  pesoMovimiento: 'Escribe los gramos (en un ajuste, con − si se resta).',
  pesoDisponible: 'El lote no tiene tantos gramos.',
  pesoVenta: 'Escribe cuántos gramos vendes (más de 0).',
  precioGramo: 'Escribe el precio por gramo (mayor que 0).',
  proveedor: 'Elige el proveedor.',
  proveedorRepetido: 'Ya hay un proveedor con ese nombre.',
  lineasCompra: 'Agrega al menos una línea (producto o material).',
  productoCompra: 'Elige el producto.',
  montoPago: 'El pago debe ser mayor que 0.',
  pagoMayorQueSaldo: 'El pago no puede pasar de lo que falta por pagar.',
  cantidadRecibida: 'Escribe las unidades que llegaron (número entero).',
  recibidoMayor: 'No pueden llegar más unidades de las que faltan.',
  nadaPorRecibir: 'Marca lo que llegó.',
  loteOrigen: 'Elige el lote.',
  origenTransformacion: 'Agrega al menos un lote de origen.',
  resultadoTransformacion: 'Agrega al menos un lote resultante.',
  pesoResultado: 'No puede salir más metal del que entra (la diferencia es la merma).',
  descripcionOrden: 'Describe la pieza o el trabajo.',
  ordenCerrada: 'Esta orden ya está terminada o cancelada.',
  devueltoMayor: 'No se puede devolver más de lo que se entregó.',
  motivoCancelacion: 'Escribe el motivo de la cancelación.',
  manoObra: 'La mano de obra no puede ser negativa.',
  ordenSinCosto: 'La orden no tiene costo: entrega material o escribe la mano de obra.',
  valorMetal: 'Escribe el valor acordado del metal (o registra antes el precio de referencia del material).',
  valorMetalMayor: 'El valor del metal no puede pasar de lo que falta por pagar.',
});

/** Mensaje para un error de abono de pendiente (L1339, L1514). `dinero` formatea el saldo. */
export function mensajeAbono(error, saldo, dinero) {
  if (error === 'mayor-que-saldo') return `El abono es mayor que el saldo (${dinero(saldo)}).`;
  return MENSAJES[error] || '';
}

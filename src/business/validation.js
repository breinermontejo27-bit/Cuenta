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
});

/** Mensaje para un error de abono de pendiente (L1339, L1514). `dinero` formatea el saldo. */
export function mensajeAbono(error, saldo, dinero) {
  if (error === 'mayor-que-saldo') return `El abono es mayor que el saldo (${dinero(saldo)}).`;
  return MENSAJES[error] || '';
}

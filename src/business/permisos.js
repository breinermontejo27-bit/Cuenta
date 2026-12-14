// Permisos por rol (docs/05 §3). Regla pura: la capa de aplicación (operations) la consulta en cada caso de uso, así
// que un permiso no depende de que la pantalla oculte un botón.

export const ROLES = Object.freeze(['dueño', 'administrador', 'vendedor', 'consulta']);

/** Acción → roles que pueden hacerla. */
export const PERMISOS = Object.freeze({
  vender: ['dueño', 'administrador', 'vendedor'],          // ventas, abonos, pedidos, clientes
  anular: ['dueño', 'administrador'],                      // anular ventas y facturas, cancelar con devolución
  corregirAbonos: ['dueño', 'administrador'],              // corregir o eliminar abonos
  inventario: ['dueño', 'administrador'],                  // productos, compras, ajustes de stock
  gastos: ['dueño', 'administrador'],
  eliminar: ['dueño', 'administrador'],                    // eliminar y recuperar clientes, productos y gastos
  verCostos: ['dueño', 'administrador', 'consulta'],
  reportes: ['dueño', 'administrador', 'consulta'],
  verHistorial: ['dueño', 'administrador'],
  ajustes: ['dueño'],
  respaldos: ['dueño'],                                    // descargar, restaurar y recuperar
  usuarios: ['dueño'],
});

/** ¿El rol puede hacer la acción? Una acción desconocida se niega. */
export function puede(rol, accion) {
  const roles = PERMISOS[accion];
  return !!roles && roles.includes(rol);
}

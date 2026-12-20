# 12 · Historial de cambios

El detalle de cada versión está en `docs/orisma-2.0/` (informes por etapa y por actualización) y en
`docs/orisma-2.0/SEGUIMIENTO.md`.

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-11-19 a 20 | 2.0.0-rc.1 | Reconstrucción de Orisma 2.0 en 10 etapas: módulos, IndexedDB, reglas probadas contra la original, seguridad, migración y pruebas integrales |
| 2026-11-21 | rc.2 · rc.3 | Ajuste visual (Estilo 1, factura A); producto nuevo con 0 unidades; forma de pago en pedidos |
| 2026-11-21 | rc.4 | Preparación de la instalación (aviso falso de versión nueva y caché anterior) |
| 2026-11-21 | rc.4 instalada | Orisma reemplaza a "Cuentas" en la dirección principal |
| 2026-11-27 | rc.5 instalada | Compras desde el producto como compra de inventario; Estado de resultados |
| 2026-12-02 | rc.6 · rc.7 | Conservar los campos al editar un producto; datos de joyería (reemplazados en la rc.8) |
| 2026-12-03 | rc.8 instalada | Características técnicas de joyería; ficha técnica y constancia de garantía |
| 2026-12-08 | rc.9 instalada | Créditos: abono visible, monto vacío, corregir o eliminar abonos |
| 2026-12-12 | rc.10 instalada | Pendientes: saldo con descuento, devolución sin restar ganancia, factura al entregar |
| 2026-12-14 | — | **Etapa 0 de la modernización:** auditoría (`01_AUDITORIA_ACTUAL.md`), sin cambios de código |
| 2026-12-14 | — | **Etapa 1 de la modernización:** diseño arquitectónico (`02` a `11` y registro de decisiones en `00`), sin cambios de código |
| 2026-12-14 | rc.11 | Retiro de la copia `/prueba/` (página que borra su copia guardada y lleva a la app). El service worker solo responde con la app en su propia dirección (antes respondía a cualquier dirección del sitio) |
| 2026-12-14 | 2.1.0-alfa.1 | **Etapa 2 · infraestructura y datos:** modelo v2 (envoltorio en cada registro, negocio y dueño, base IndexedDB v2 con índices por negocio), instantánea independiente antes de migrar, migración verificada con vuelta atrás, sellado al guardar, sesión, repositorios por negocio, `redondearDinero`, avisos de arquitectura, respaldos con negocio y usuarios (esquema 2) |
| 2026-12-14 | 2.1.0-alfa.2 | **Etapa 3 · seguridad, respaldo y auditoría:** respaldo formato 4 con huella y frase opcional (AES-GCM), copias automáticas diarias con retención y recuperación de registros sueltos, recordatorio en Inicio, base v3 con historial de cambios encadenado y verificable, borrado lógico con "Elementos eliminados", permisos por rol en cada operación, anulación de ventas con historial (D-21). Corrige un error de navegación al recargar con una hoja abierta |
| 2026-12-15 | 2.1.0-alfa.3 | **Etapa 4 · reglas de negocio:**
- devolución de venta total o parcial (RF-N10): stock, deuda primero, dinero por el medio por el que entró, reverso en el mes de la devolución y la caja de días pasados intacta;
- descuento del pendiente creado en el asistente (D4-03);
- número fijo del comprobante de abono (D4-07);
- código del producto con búsqueda (RF-N11);
- historial comercial del cliente (RF-N13);
- las pantallas leen a través de consultas (sin `coleccion()` ni servicios). |
| 2026-12-15 | 2.1.0-alfa.4 | **Etapa 5 · interfaz y experiencia** (sin cambiar el estilo aprobado):
- área de toque de 44 px;
- letra mínima de 12 px;
- en teléfonos de 320 px, el detalle de venta ya no se sale de la pantalla;
- las cifras no se parten en dos renglones;
- contraste de la factura y de los botones rojos en modo oscuro;
- componente `boton()`;
- Enter guarda los formularios simples;
- el verificador detecta variables que tapan importaciones;
- nueva prueba `interfaz`. |
| 2026-12-15 | 2.1.0-alfa.5 | **Etapa 6 · nuevas funcionalidades** (D-60 a D-68):
- materiales y lotes: precio de referencia por gramo fino con fecha e historial, compra de material que crea un lote, salida, merma y ajuste con motivo, ley verificada y valoración (base IndexedDB v4, esquema 3);
- siempre claro (D-42);
- transferencia como medio de pago con línea propia en la caja (D-61);
- pago con oro o plata en ventas mixtas y abonos: crea un lote y no entra a la caja (D-65);
- proveedores, compras de productos y material con pago completo, parcial o a crédito, recepción por partes y cuentas por pagar (D-66, D-67);
- taller: fundición y aleación con la merma en el costo (D-63), órdenes de trabajo y inventario valorizado (D-68). |
| 2026-12-14 | 2.1.0-alfa.2 instalada | Etapas 2 y 3 publicadas juntas en la dirección principal (solicitud #12). Actualización real desde la rc.11 con datos comprobada |
| 2026-12-16 | 2.1.0-alfa.5 instalada | Etapas 4, 5 y 6 publicadas juntas en la dirección principal (solicitud #13). Actualización real desde la 2.1.0-alfa.2 con datos comprobada |
| 2026-12-16 | 2.1.0-alfa.6 | **Etapa 7 · integraciones y escalabilidad** (D-30, D-70, D-71), preparada sin proveedor de nube:
- gramera: servicio de medición (manual y simulador), «Pesar con la gramera» en la compra de material y Ajustes › Gramera;
- varios negocios aislados también en las operaciones, eliminados y respaldos por negocio;
- sincronización (reglas de fusión, paso de sincronización, contrato de la API v1) probada con un servidor simulado;
- identificadores nuevos con UUID. |
| 2026-12-16 | 2.1.0 | **Etapa 8 · pruebas y estabilización**: versión estable (D-80). Validación decidida por el dueño: gasto mayor que 0 (D-81), anticipo entre 0 y el total (D-82), precio de venta no negativo (D-83). Batería `etapa8` (día completo con cifras a mano, restauración, sin conexión, validación y fallos) y rendimiento con 20.000 ventas. Informe en `orisma-2.0/modernizacion-etapa8/` |
| 2026-12-16 | 2.1.0 instalada | Etapas 7 y 8 publicadas juntas en la dirección principal (solicitud #14). Actualización real desde la 2.1.0-alfa.5 con datos comprobada |
| 2026-12-19 | 2.1.1 | **Formas de pago** (pedido del dueño): «Tarjeta / Transferencia» como una sola opción (D-61 cambiada) y «Intercambio» (oro o plata, completo o en parte; el resto se paga ahora o queda a crédito) como forma de pago propia al vender (D-84). Informe en `orisma-2.0/formas-de-pago/` |
| 2026-12-19 | 2.1.1 instalada | Formas de pago publicadas en la dirección principal (solicitud #15). Actualización real desde la 2.1.0 con datos comprobada |
| 2026-12-20 | 2.1.2 | **Venta de material** (pedido del dueño): «Vender material» en el lote, a un proveedor; queda como una venta a su nombre; el dinero entra a la caja o queda por cobrar al proveedor (línea aparte en «Por cobrar», se cobra desde su ficha); los gramos salen del lote y vuelven si se anula o se devuelve (D-85). Informe en `orisma-2.0/venta-de-material/` |
| 2026-12-20 | 2.1.2 instalada | Venta de material a proveedores publicada en la dirección principal (solicitud #16). Actualización real desde la 2.1.1 con datos comprobada |

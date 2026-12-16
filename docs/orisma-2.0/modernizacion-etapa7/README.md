# Modernización · Etapa 7 · Integraciones y escalabilidad (2.1.0-alfa.6)

Rama `claude/modernizacion-etapa7`. **Sin instalar** en la dirección principal.

## Decisiones del dueño
- **D-30 · Nube:** preparar sin proveedor. Se construye y prueba todo con un servidor simulado; los datos no salen
  del teléfono; sin cuentas ni costos.
- **D-70 · Gramera:** aún no hay. Servicio de medición con modo manual y simulador; el adaptador real se escribe con
  la gramera concreta.
- **D-71 · Varios negocios:** solo preparar. Datos y respaldos aislados y probados, sin pantalla nueva.

## Bloque 1 · Gramera
- Reglas puras para interpretar lo que envía una gramera (gramos, kg, mg, quilates, onzas) y decidir cuándo la
  lectura es estable.
- Adaptadores manual (el de hoy) y simulador (pruebas). El de USB o Bluetooth se agrega con la gramera.
- **Compra de material:** «Pesar con la gramera» aparece solo con una gramera conectada; el lote guarda cómo se midió
  (y nada si después se cambió el peso a mano). Si la gramera no se estabiliza en 5 s, avisa.
- **Ajustes › Gramera:** cómo se toma el peso hoy, qué conexiones permite el navegador y qué revisar antes de comprar.

Capturas: `1-ajustes-gramera.png`, `2-pesar-con-gramera.png` (gramera simulada).

## Bloque 2 · Varios negocios (preparado)
- Las operaciones (no solo las pantallas) trabajan con los datos del negocio activo: números de compra, códigos de
  lote, folios y búsquedas nunca mezclan negocios. Con un solo negocio todo es igual que antes.
- Elementos eliminados y recuperación desde copias, por negocio.
- El respaldo que se descarga lleva solo el negocio activo; restaurar reemplaza ese negocio y conserva los demás.

## Bloque 3 · Sincronización y API (preparadas, sin proveedor)
- Lo pendiente de enviar se calcula con la fecha de cambio que ya tiene cada registro (sin bandeja nueva ni migración).
- Fusión igual en el dispositivo y en el servidor: gana lo más reciente; en ventas y pedidos se suman los abonos y
  devoluciones de los dos lados; lo anulado o eliminado no revive; los conflictos quedan guardados.
- Lo recibido se guarda sin volver a sellar (no hay ecos) y queda en el historial.
- Contrato de la API v1 y transporte HTTP listos, sin usar (la CSP sigue cerrada). Servidor simulado en las pruebas.
- **Identificadores nuevos con UUID**, como dice el modelo (antes podían repetirse entre dispositivos).

## Bloque 4 · Infraestructura de nube
Diseño y lista de pasos para cuando se elija proveedor: `docs/08` §7. No se creó nada.

## Pruebas
- Unitarias 223/223: `medicion.test.js` (3) y `sincronizacion.test.js` (6, con dos dispositivos que convergen).
- Navegador: nueva suite `etapa7` 14/14:
  - G1–G4: gramera;
  - N1–N4: dos negocios en un teléfono;
  - S1–S5: dos teléfonos con el servidor simulado;
  - G9: sin errores en la página.
- Batería completa: 20 suites en verde.
- Comprobado con errores provocados (medición guardada aunque se cambie el peso; sin aislamiento; restaurar sin
  conservar otros negocios; volver a sellar lo recibido; no sumar abonos): las pruebas fallan cada vez.

## Riesgos y límites (antes de encender la nube)
- Stock y costo de un producto cambiados en dos teléfonos sin sincronizar: queda el más reciente (conflicto anotado).
- Folios de factura sin conexión en dos teléfonos pueden repetirse.
- Un abono borrado mientras el otro teléfono cambiaba la misma venta puede reaparecer (conflicto anotado).
- Falta una pantalla para ver y resolver conflictos, y una para crear o cambiar de negocio.

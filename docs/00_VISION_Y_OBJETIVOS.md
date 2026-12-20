# 00 · Visión y objetivos de Orisma

**Fecha:** 2026-12-14
**Origen:** documento maestro "Modernización integral de Orisma 2.0" entregado por el dueño.
**Estado:** actualizado en la Etapa 1 con el registro de decisiones (al final del documento).

## Visión
Orisma es una aplicación de gestión para joyerías.
- **Hoy:** uso privado en una joyería.
- **Mañana:** producto comercializable para otros negocios del sector.

La arquitectura debe permitir crecer sin reconstruir la aplicación una y otra vez.

## Objetivos
- **Funcionamiento:** local, sin conexión, en teléfono y computador, instalable como PWA.
- **Datos:** protección y recuperación de la información (respaldos independientes y verificados), y trazabilidad de
  las operaciones económicas.
- **Arquitectura:** modular, con capas separadas (presentación, aplicación, dominio e infraestructura).
- **Crecimiento:** preparación para varios negocios, usuarios y permisos, sincronización y nube.
- **Joyería:** materiales y metales con lotes y trazabilidad, pago con oro y otros metales, e integración futura con
  grameras digitales.

## Reglas permanentes
1. **No se pierde ninguna funcionalidad.** Se puede reconstruir la implementación si se demuestra que el
   comportamiento se conserva o mejora.
2. **Primero los datos:** nada de migraciones sin respaldo ni prueba previa sobre copias.
3. **Una etapa a la vez:** cada etapa se presenta antes y se entrega con evidencia. El trabajo se detiene hasta la
   aprobación del dueño.
4. **Nada de afirmaciones sin pruebas ejecutadas.**
5. **No se publica ni se instala nada sin autorización.**

## Etapas
| Etapa | Tema |
|---|---|
| 0 | Auditoría |
| 1 | Diseño arquitectónico |
| 2 | Infraestructura y datos |
| 3 | Seguridad y recuperación |
| 4 | Módulos existentes |
| 5 | Interfaz |
| 6 | Nuevas funcionalidades |
| 7 | Integraciones y escalabilidad |
| 8 | Pruebas y estabilización |

## Documentos
`docs/00` a `docs/12`, según el documento maestro:
- se crean en la etapa que corresponde;
- en la Etapa 0 se crearon `00`, `01` y `12`; en la Etapa 1, `02` a `11`;
- los informes históricos de Orisma 2.0 siguen en `docs/orisma-2.0/`.

## Registro de decisiones (Etapa 1)

Para todas las decisiones de esta tabla:
- **Estado "propuesta":** se aplica en la Etapa 2 salvo que el dueño diga otra cosa.
- **Estado "pendiente":** necesita la respuesta del dueño.
- **Columna "Supuesto":** es lo que se usó para diseñar mientras no hay respuesta.

| Código | Decisión | Estado | Supuesto mientras tanto | Dónde |
|---|---|---|---|---|
| D-01 | Evolucionar la arquitectura actual, no reconstruirla | Propuesta | — | `02` |
| D-02 | Sin frameworks ni compilación | Propuesta | — | `02` |
| D-03 | IndexedDB como almacenamiento principal | Propuesta | — | `02` |
| D-04 | Sin dependencias nuevas de ejecución | Propuesta | — | `02` |
| D-05 | Dinero en número decimal con redondeo a centavos en el dominio | Propuesta | — | `02` |
| D-06 | Metales: gramos con 3 decimales y ley en milésimas (declarada y verificada) | Propuesta | — | `02`, `10` |
| D-07 | Fechas de negocio `AAAA-MM-DD` y marcas de tiempo ISO 8601 | Propuesta | — | `02` |
| D-08 | Una base con `negocioId` e índices (no una base por negocio) | Aplicada (Etapa 2) | — | `04` |
| D-09 | El estado del registro se llama `estadoRegistro` (los pedidos ya usan `estado`) | Aplicada (Etapa 2) | — | `04` |
| D-10 | `pagos[]` y los almacenes de módulos nuevos se crean en la etapa que los usa | Aplicada (Etapa 2) | — | `04`, `07` |
| D-20 | Usuarios: el modelo se hace en la Etapa 3; la pantalla para empleados puede esperar | Pendiente | Solo el dueño al principio. **Aplicado en la Etapa 3:** roles y permisos listos; la sesión es la del dueño | `05` |
| D-21 | Anular con historia y movimientos correctivos (resuelve D4-08) | Pendiente | Sí. **Aplicado en la Etapa 3** (ventas): venta marcada, devolución del dinero el día de la anulación, reverso en reportes | `05` §7 |
| D-22 | No cifrar la base local; sí los respaldos exportados (opcional) | Propuesta | — | `05` |
| D-30 | Proveedor de nube | Decidida por el dueño (Etapa 7): preparar sin proveedor | La sincronización y el contrato de la API se construyen y se prueban con un servidor simulado; los datos no salen del teléfono. El proveedor se elige más adelante | `08` |
| D-70 | Gramera (Etapa 7) | Decidida por el dueño: aún no hay gramera | Servicio de medición con modo manual y simulador; el adaptador USB o Bluetooth se escribe cuando haya una gramera concreta (marca, modelo y protocolo) | `09` |
| D-71 | Varios negocios (Etapa 7) | Decidida por el dueño: solo preparar | Datos y respaldos aislados por negocio y probados; sin pantalla para crear o cambiar de negocio | `08` §5 |
| D-40 | PDF con texto real en vez de imagen | Decidida por el dueño (Etapa 5): se deja como está | El PDF sigue siendo una imagen fiel del documento | `09` |
| D-41 | Navegación por áreas (Etapa 5) | Decidida por el dueño: sin cambio | La barra sigue con Inicio, Ventas, Inventario, Clientes y Más; Materiales y Compras se agregan en la Etapa 6 | `03` |
| D-42 | Modo oscuro | Decidida por el dueño (Etapa 6): siempre claro | **Aplicado:** se quitó el oscuro automático (seguía el ajuste del teléfono) y la página se declara «solo clara» (`color-scheme: only light`), así el navegador tampoco la oscurece. El tema oscuro forzado (`data-tema="oscuro"`) queda en el CSS sin nada que lo active. La prueba `interfaz` comprueba que con el teléfono en oscuro la app se ve clara | `02` |
| D-50 | Integración continua con GitHub Actions y pruebas en `main` | Decidida por el dueño (Etapa 8): aún no | Las pruebas se corren en cada etapa antes de instalar; `main` sigue con solo los archivos de la app | `11` |
| D-84 | Pago por intercambio (oro o plata) | Decidida por el dueño (después de la 2.1.0) | **Aplicado:** «Intercambio (oro o plata)» es una forma de pago propia al vender (antes estaba escondida dentro de Mixto). El metal se cuenta primero por su valor acordado; lo que falta se paga en efectivo o tarjeta/transferencia, o queda a crédito; el metal no puede valer más que el total. La venta guarda `metodoPago: 'intercambio'`; el metal entra como lote, igual que en D-65. En abonos se llama igual | `10` RF-N22 |
| D-85 | Venta de material de un lote | Pedido del dueño (después de la 2.1.1): el material se vende a los mismos **proveedores**, que pueden pagar después | **Aplicado:** «Vender material» en el lote: proveedor, gramos × precio por gramo (sugerido = referencia × ley) y cómo paga: efectivo, tarjeta/transferencia o **después** (pago opcional ahora; el resto queda por cobrar al proveedor y se cobra desde su ficha). Queda como una **venta a nombre del proveedor** (`proveedorId`, sin cliente): caja, flujo, ganancia y factura; lo que deben los proveedores va en su propia línea de «Por cobrar», aparte de los créditos de clientes. El costo es la parte proporcional del lote; los gramos salen del lote y vuelven si la venta se anula o se devuelve. Pide permiso de vender y de inventario | `10` RF-N92 |
| D-80 | Nombre de la versión estable (Etapa 8) | Decidida por el dueño: 2.1.0 | La versión que se instala con las Etapas 4 a 8 se llama 2.1.0 (sin «alfa») | `12` |
| D-81 | Monto de un gasto (Etapa 8) | Decidida por el dueño: mayor que 0 | **Aplicado:** al crear o corregir un gasto, un monto vacío, 0, negativo o que no es número se marca junto al campo y no se guarda (la original lo aceptaba y un gasto negativo sumaba a la caja). Los gastos guardados no se tocan | `10` |
| D-82 | Anticipo de pedidos, encargos y apartados (Etapa 8) | Decidida por el dueño: entre 0 y el total | **Aplicado** en el formulario y en el asistente de venta; los pendientes guardados no se tocan | `10` |
| D-83 | Precio en el carrito (Etapa 8) | Decidida por el dueño: no negativo | **Aplicado:** el precio 0 (regalo) sigue permitido. Además, por protección, ninguna venta ni pendiente se guarda con cantidad 0 o negativa ni con descuento fuera de 0–100 % (la pantalla ya no los permitía) | `10` |
| D-60 | Prioridad de la Etapa 6 | Decidida por el dueño (Etapa 6) | Orden: 1) materiales y lotes; 2) medios de pago, incluido oro; 3) proveedores y cuentas por pagar; 4) transformaciones y fabricación | `03`, `10` |
| D-61 | Transferencia en la caja | **Cambiada por el dueño (después de la 2.1.0):** tarjeta y transferencia son una sola forma de pago | **Aplicado:** un solo botón «Tarjeta / Transferencia» en todas las pantallas y una sola línea en Caja, Flujo, Estado de resultados y devoluciones (suma de las dos). Los registros guardados como transferencia no se cambian; al editarlos aparecen en esa opción. Por dentro la regla sigue aceptando `transferencia` | `04` §4 |
| D-64 | Lista de pagos (Etapa 6) | Aprobada por el dueño (revisión de la Etapa 6) | Se conserva `abonos[]` como la única lista de pagos (sin `pagos[]` duplicado ni migración), con el medio en `metodo` | `04` §4 |
| D-62 | Precio de referencia del oro y la plata | Decidida por el dueño (Etapa 6) | Lo escribe el dueño por gramo fino, con fecha; se guarda el historial y funciona sin conexión. **Aplicado en el bloque 1** | `04`, `10` |
| D-65 | Pago con oro o plata (Etapa 6) | Decidida por el dueño (Etapa 6) | Solo en ventas (pago mixto) y abonos a créditos; si la venta se anula o se devuelve, esa parte se devuelve en efectivo y el lote se queda. **Aplicado en el bloque 2b** | `04` §4, `10` RF-N22 |
| D-66 | Pagos a proveedores (Etapa 6) | Aprobada por el dueño (revisión de la Etapa 6) | Cada pago es un gasto de tipo `compra` con `compraId` (la caja, los reportes y la ganancia ya los tratan bien); la compra no guarda otra lista de pagos y su saldo se calcula. **Agregado a pedido del dueño:** al corregir un pago en Gastos, el monto no puede pasar de lo que falta por pagar de la compra (contando los demás pagos), así no queda un sobrepago escondido | `04`, `10` RF-N33 |
| D-67 | Compras a proveedor (Etapa 6) | Decidida por el dueño (Etapa 6) | Llevan productos y material; las existencias suben al recibir (total o parcial). **Aplicado en el bloque 3** | `10` RF-N31, RF-N32 |
| D-63 | Merma de una transformación | Decidida por el dueño (Etapa 6) | El costo pasa al metal que queda (se reparte entre los lotes resultantes por su fino); no es un gasto aparte. **Aplicado en el bloque 4** | `10` RF-N44 |
| D-68 | Órdenes de trabajo (Etapa 6) | Decidida por el dueño (Etapa 6) | La mano de obra suma al costo y, si se pagó, sale de la caja (gasto de compra); la pieza entra al inventario; el material sale del lote al entregarlo al taller. **Aplicado en el bloque 4** | `10` RF-N50 |
| D4-03 | Al crear un pendiente desde el asistente, ¿guardar el descuento? | Decidida por el dueño: sí | **Aplicado en la Etapa 4** (como porcentaje; sin descuento el registro no cambia) | `10` |
| D4-05 | "Ventas" en reportes, ¿con o sin impuesto? | Decidida por el dueño: sin cambio | "Ventas" sigue incluyendo el impuesto | `10` |
| D4-07 | Comprobante de abono: ¿número fijo por abono en vez de uno nuevo al abrirlo? | Decidida por el dueño: número fijo. **Aplicado en la Etapa 4** | Número fijo (recomendado) | `10` |
| H-1, H-2 | Corregir compras y devoluciones antiguas | Pendiente | No se tocan hasta autorizar | `07` |

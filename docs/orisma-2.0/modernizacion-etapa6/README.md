# Modernización · Etapa 6 · Nuevas funcionalidades

Rama `claude/modernizacion-etapa6` (sale de la Etapa 5). Sin unir a `main`.

## Decisiones del dueño (inicio de la etapa)

| Pregunta | Respuesta |
|---|---|
| Orden de trabajo | Materiales → medios de pago → proveedores → fabricación (D-60) |
| Transferencia | Línea propia "Transferencia" en la caja; solo el efectivo es dinero del cajón (D-61) |
| Precio del oro y la plata | Lo escribe el dueño por gramo fino, con fecha e historial; sin conexión (D-62) |
| Merma | Su costo pasa al metal que queda (lotes resultantes), no es un gasto aparte (D-63) |

## Modo oscuro (D-42) · siempre claro

El dueño decidió que la app sea siempre clara. `styles/variables.css`: se quitó el bloque
`@media (prefers-color-scheme: dark)` (era lo que la oscurecía con el teléfono en modo oscuro) y `color-scheme` pasa a
`only light`; `index.html` agrega `<meta name="color-scheme" content="only light">` para que el navegador no la
oscurezca por su cuenta. El tema oscuro forzado con `data-tema="oscuro"` se conserva (nada lo activa) por si se quiere
después. `interfaz` agrega un caso por formato: «se ve clara»; con el CSS anterior falla en «teléfono oscuro»
(comprobado). `interfaz` 49/49.

## Bloque 1 · Materiales y lotes · terminado

**Qué hace (Más › Materiales; en el computador, barra lateral › Negocio):**
- **materiales** (Oro 18k, Plata 925…), con nombre que no se repite y **precio de referencia por gramo fino** escrito
  por el dueño con fecha. Se guarda el historial; el vigente es el más reciente que no sea posterior a la fecha;
- **comprar material** crea un **lote** con código propio (`ORO-0001`, `PLA-0001`…), su movimiento de **entrada** y,
  si tuvo costo, el **gasto de compra** por el medio elegido (efectivo o tarjeta). Es compra de inventario: sale de la
  caja pero **no baja la ganancia**. Datos: descripción, vendedor, peso bruto y neto, quilates → ley declarada, ley
  verificada, costo, fecha y notas; muestra el fino y el costo por gramo fino mientras se escribe;
- **detalle del lote:** lo que queda, ley (verificada si se midió), fino, costo de lo que queda, valor a precio de
  referencia, datos de la compra e historial de movimientos;
- **salida, merma y ajuste** con **motivo obligatorio**; nunca dejan el lote en negativo; el lote queda "Agotado" en 0;
- **ley verificada** posterior: reemplaza a la declarada para el fino y el valor;
- **lista:** costo total del metal y valor a precio de referencia; por material, peso, fino, lotes con metal, costo y
  precio vigente; lotes con metal primero; búsqueda por material, código, descripción o vendedor.

**Fórmulas (docs/10):** `ley = quilates / 24 × 1000` (un decimal) · `fino = peso × ley / 1000` (3 decimales) ·
`valor = fino × precio por gramo fino` · costo de lo que queda = costo del lote × gramos que quedan / peso neto.

**Archivos:**

| Capa | Archivo |
|---|---|
| Configuración | `src/core/config.js` (`COLECCIONES_ORIGINALES`, `COLECCIONES_ETAPA6`) |
| Datos | `src/data/migrations.js` (paso 4), `schema.js` (esquema 3 y formas nuevas), `backup.js`, `legacy-import.js`, `database.js` |
| Reglas | `src/business/materials-rules.js` (nuevo), `validation.js` (mensajes), `inventory-rules.js` (el historial de productos no muestra compras de material) |
| Operaciones | `src/operations/materials.js` (nuevo; permiso `inventario`, una transacción, auditoría) |
| Pantallas | `src/features/materials/` (nuevo: `index.js`, `material-form.js`, `lot-forms.js`), `more/index.js`, `expenses/expense-form.js` (aviso en el gasto de una compra de material), `app.js` |

**Problema encontrado y corregido:** con las colecciones nuevas, la importación desde la app anterior fallaba
(`reemplazarTodo` esperaba todas las listas). La suite `datos` lo detectó (8/17); ahora las listas que faltan quedan
vacías y vuelve a 17/17.

**Pruebas:**
- unitarias 187/187 (nuevas: `tests/business/materiales.test.js`, 7 pruebas);
- `etapa6` 14/14 (nueva); comprobada con 2 errores provocados a propósito: falla en 6 casos;
- `interfaz` 44/44 con 40 pantallas (5 nuevas) en los 5 formatos;
- pruebas que cambiaron por el esquema 3 y la base versión 4 (cambio esperado y documentado): `data.test.js`
  (conteos), `modelo-v2.test.js`, `datos` B1 y `modelo-v2` M2 y M12.

**Capturas:** `1-materiales.png`, `2-lote.png` y `3-compra.png` en esta carpeta (datos ficticios).

**Batería completa:** las 19 suites de navegador en verde (contable 16, creditos 16, datos 17, etapa3 19, etapa4 17,
etapa6 14, ficha 18, funciones 24, instalacion 9, integral 19, interfaz 44, inventario 8, migracion 17, modelo-v2 15,
modulos 9/9, nucleo 28, pedidos 9, reglas 46, seguridad 31). `nucleo` cambió una línea esperada: la barra lateral
del computador ahora muestra Materiales.

**Pendiente en este bloque:** nada. El consumo de material por órdenes de trabajo y las transformaciones son del
bloque 4.

## Bloque 2a · Transferencia · terminado

**Qué hace:** "Transferencia" es un medio más en todos los lugares donde se elige cómo se paga o se cobra:
- venta de contado, abono inicial de una venta a crédito y **pago combinado** (efectivo + tarjeta + transferencia;
  lo que falta queda a crédito);
- abonos de créditos (y su corrección), liquidar deuda, anticipos y abonos de pedidos, encargos y apartados, entrega
  con pago del saldo;
- gastos, compra de inventario y compra de material.

**Caja (D-61):** la transferencia tiene su propia línea en Reportes › Caja, en el cierre de cada día, en el flujo
(«por transferencia») y en el estado de resultados. **Solo el efectivo es dinero del cajón**: la transferencia ni lo
sube ni lo baja. Las líneas de transferencia solo aparecen si hubo alguna, así que sin transferencias las pantallas
quedan idénticas a antes (las comparaciones con la app original siguen iguales).

**Devoluciones, anulaciones y cancelaciones:** el dinero vuelve por el medio por el que entró, en la misma
proporción, también por transferencia; el total es exacto al centavo.

**Diseño (D-64):** la lista de pagos sigue siendo `abonos[]` (no se crea `pagos[]`); ver `04` §4. La regla única está
en `src/business/medios.js`.

**Archivos:** `src/business/medios.js` (nuevo), `accounting.js`, `sales-rules.js`, `returns-rules.js`,
`orders-rules.js`, `clients-rules.js`, `data/schema.js` (reembolso con transferencia), `ui/format.js`
(`OPCIONES_MEDIO`), `styles/components.css` (los selectores pasan a dos renglones si no caben: la venta tiene 5
opciones), y 13 pantallas de ventas, créditos, gastos, inventario, materiales y reportes.

**Pruebas:**
- `tests/business/transferencia.test.js` (6): incluye 2.000 repartos al azar idénticos a la fórmula anterior con
  efectivo y tarjeta, y 2.000 con los tres medios con suma exacta;
- `etapa6` T1–T5 (venta por transferencia, pago combinado, abono y gasto por transferencia, devolución por medio,
  Caja y Flujo) → 19/19;
- comprobado con un error provocado (transferencia contada como efectivo): fallan 4 unitarias y 3 del navegador;
- 2 pruebas antiguas ajustadas: los resultados traen `transferencia` en 0 (ahora se exige que sea 0 con datos de la
  app original).

## Bloque 2b · Pago con oro o plata · terminado

**Decisiones del dueño:** se acepta **solo en ventas (dentro del pago mixto) y en abonos a créditos**; pedidos,
encargos y apartados siguen solo con dinero. Si la venta se anula o se devuelve, **la parte pagada con metal se le
devuelve al cliente en efectivo** por el valor acordado; el lote se queda en el inventario de materiales.

**Qué hace:**
- En el pago mixto de una venta aparece «El cliente entrega oro o plata» (si hay materiales creados): material, peso
  neto, quilates (llenan la ley) o ley, **valor acordado** y descripción. A la vista: fino, precio de referencia y
  valor calculado; el valor acordado empieza con el calculado y se puede cambiar. El metal se cuenta primero y el
  dinero sobre el resto; lo que falte queda a crédito. Los errores se muestran junto a su campo **antes** de confirmar.
- En «Registrar abono» de un crédito, el medio «Oro o plata» cambia el monto por los mismos campos. El valor acordado
  no puede pasar del saldo.
- En los dos casos, en una sola transacción: un **lote nuevo** con origen «pago de cliente» (código del material,
  costo = valor acordado, cliente, venta), su **entrada** y el **abono** con medio `metal` y sus datos (peso, ley,
  fino, precio por gramo fino, valor calculado, lote).
- **Caja:** el metal **no es dinero**: no suma a efectivo ni a ingresos; Reportes › Caja muestra aparte «Recibido en
  oro o plata (no entra a la caja)» y, en los movimientos del día, «Oro o plata · no entra a la caja». La deuda sí
  baja.
- Un abono en metal **no se corrige ni se borra** (su metal ya es un lote); al tocarlo se ve su detalle. El detalle
  del lote muestra «Recibido como pago», el cliente y la venta.

**Archivos:** `business/materials-rules.js` (`valorDeMetal`, `pagoConMetal`), `medios.js` (`MEDIO_METAL`,
`esPagoEnMetal`), `accounting.js` (caja), `sales-rules.js` (pago mixto), `payments.js` (no corregir/borrar),
`validation.js` (2 mensajes), `data/schema.js` (abono con `metal`), `operations/sales.js`
(`verificarPagoEnMetal`, venta con lote), `operations/credits.js` (`abonarConMetal`), `operations/comun.js` (un
resultado puede elegir el mensaje con `mensaje`), `ui/components/metal-payment.js` (nuevo, campos compartidos),
`ui/format.js`, y las pantallas de venta, abono, caja y lote.

**Pruebas:**
- `tests/business/pago-metal.test.js` (7): valor con el precio vigente, validaciones con su campo, lote + entrada +
  abono exactos, venta mixta (metal primero; sin metal, igual que antes), caja sin el metal, anulación y devolución
  en efectivo, abono en metal sin corregir ni borrar;
- `etapa6` M1–M4 (venta mixta con oro desde la pantalla, abono a crédito con oro, Caja, anulación) → 23/23;
- comprobado con errores provocados (el metal sumado a la caja; abono en metal corregible): fallan 2 unitarias y 4
  del navegador;
- `diferencial` y `modelo-v2` aceptan la cifra nueva `metal` solo si vale 0 con datos de la app original.

**Capturas:** `4-venta-con-oro.png`, `5-confirmar.png`, `6-abono-con-oro.png`, `7-caja.png`.

## Bloque 3 · Proveedores, compras y cuentas por pagar · terminado

**Decisiones del dueño (D-67):** una compra lleva **productos y material**; las existencias suben **al recibir**, no
al registrar la compra, y se puede recibir por partes.

**Qué hace:** Más › **Proveedores**, con dos vistas:
- **Compras:** lo que se debe («Por pagar»), cuántas compras faltan por recibir y cada compra con su estado de pago y
  de recepción.
- **Proveedores:** datos de contacto y lo que se le debe a cada uno; eliminar (queda en Ajustes › Elementos
  eliminados y se recupera).

**Nueva compra:** proveedor (si no hay, pide crearlo primero), fecha, líneas de **producto** (cantidad y costo por
unidad) o de **material** (peso, quilates → ley, costo), total a la vista, pago **completo, una parte o a crédito**
por su medio, «¿Ya llegó todo?» y notas. Cada error aparece junto al campo de su línea.

**Detalle de la compra:** total, pagado y lo que falta; líneas con lo que llegó y lo que falta; pagos. Desde ahí:
- **Registrar pago** (no pasa del saldo; «Pagar todo»): es un gasto de compra por su medio (D-66), así que la caja lo
  descuenta y la ganancia no lo resta, como cualquier compra de inventario. Si un pago quedó mal se corrige o elimina en
  Gastos (avisa que cambia lo que falta por pagar y no deja subirlo por encima de lo que falta; D-66 aprobada por el
  dueño).
- **Recibir mercancía:** unidades que llegaron de cada producto (propone lo que falta; no deja pasar de ahí) y el
  material completo. Los productos suben con **costo promedio** (como toda compra) y quedan en Inventario › Historial
  como «Compra recibida» y en la ficha del producto; el material crea su **lote** con el costo de la línea y origen
  «compra a proveedor».

**Archivos:** `business/suppliers-rules.js` (nuevo), `operations/suppliers.js` (nuevo), `features/suppliers/` (nuevo:
módulo, proveedor, compra, detalle con pago y recepción), `inventory-rules.js` (historial y compras del producto),
`validation.js` (9 mensajes), `data/schema.js` (compra con líneas; movimiento de recepción), `operations/eliminados.js`
(proveedores recuperables), `app.js` y Más, y el aviso en Gastos.

**Pruebas:**
- `tests/business/proveedores.test.js` (6): proveedor, validaciones por línea, total y pago inicial, recepción
  parcial y total (costo promedio, lote), pagos y cuentas por pagar con caja y ganancia, historial;
- `etapa6` P1–P6 (crear proveedor desde la compra, compra mixta sin llegar, recepción parcial y total, pago del resto,
  compra a crédito ya recibida, historial, aviso en Gastos, permisos y eliminar/recuperar) → 29/29;
- comprobado con errores provocados (recibir de más; recibir aunque no haya llegado): fallan 1 unitaria y 4 del
  navegador;
- `interfaz` revisa 2 pantallas y 6 hojas nuevas.

**Capturas:** `8-compras.png`, `9-detalle-compra.png`, `10-nueva-compra.png`, `11-recibir.png`.

**Pendiente para más adelante:** comprobantes (archivos) de la compra y anular una compra.

## Bloque 4 · Taller: transformaciones, órdenes de trabajo e inventario valorizado · terminado

**Decisiones del dueño (D-63 y D-68):** la merma de una fundición o aleación no es un gasto: su costo pasa al metal que
queda, repartido entre los lotes resultantes por su fino. En una orden de trabajo la **mano de obra suma al costo** de la
pieza y, si se le pagó a un joyero, **también sale de la caja**; la pieza terminada **entra al inventario**; el material
**sale del lote al entregarlo al taller**.

**Qué hace:** Más › Materiales tiene ahora dos vistas, **Metales** (la de antes) y **Taller**:
- arriba, lo que hay **en el taller** (costo del material entregado a órdenes abiertas) y cuántas órdenes están
  abiertas;
- el **inventario valorizado**: productos a costo + metal en lotes a costo + material en el taller = total; y, aparte,
  el metal a precio de referencia (y cuántos lotes no tienen precio);
- las **órdenes de trabajo** (abiertas primero) y las **fundiciones y aleaciones**.

**Fundición o aleación:** uno o varios lotes de origen con el peso que se usa → uno o varios lotes resultantes
(material, peso, quilates → ley). La merma se ve mientras se escribe; si sale más de lo que entra, o se usa más de lo
que tiene un lote, se avisa junto al campo. Al registrar: una salida «consumo» de cada lote de origen, un lote nuevo
por resultado (origen «transformación») con su entrada, y el costo de lo que entró repartido por fino.

**Orden de trabajo:** descripción (obligatoria), fecha y notas. Desde su detalle:
- **Entregar material** de un lote (no más de lo que hay): sale del lote y queda en la orden con su costo;
- **Devolver lo que sobró** de una entrega (no más de lo entregado): vuelve al mismo lote;
- **Terminar:** mano de obra, «¿se le pagó a un joyero?» y medio, producto **nuevo** (nombre y precio) o **uno que ya
  existe** (sube el stock con costo promedio), piezas y peso final (opcional, calcula la merma). La pieza entra al
  inventario con costo = material + mano de obra. La mano de obra pagada es un gasto de compra con `ordenId` (la caja
  la descuenta y la ganancia no la resta hasta vender la pieza); Gastos avisa que editarla no cambia el costo de la
  pieza.
- **Cancelar** (con motivo): todo el material entregado vuelve a sus lotes.

**Archivos:** `business/fabrication-rules.js` (nuevo), `operations/fabrication.js` (nuevo),
`features/materials/transform-form.js` y `work-orders.js` (nuevos), `features/materials/index.js` (vista Taller y
hojas), `inventory-rules.js` (historial: «Pieza fabricada»; los gastos con `ordenId` no se repiten), `history-view.js`,
`validation.js` (10 mensajes), `data/schema.js` (transformaciones y órdenes completas; `ordenId` en gastos y
movimientos) y el aviso en Gastos.

**Pruebas:**
- `tests/business/taller.test.js` (7): reparto de costo, fundición con merma y validaciones, entrega y devolución,
  cancelar, terminar con producto nuevo o existente y mano de obra pagada o propia, inventario valorizado;
- `etapa6` F1–F4 (fundición desde la pantalla, orden con entrega y devolución, terminar, cancelar, inventario
  valorizado y permisos) → 33/33; E13 cuenta el lote y los 6 movimientos nuevos en el respaldo;
- comprobado con errores provocados (devolver más de lo entregado; mano de obra fuera del costo): fallan 3 unitarias y
  4 del navegador;
- `interfaz` revisa 1 pantalla y 6 hojas nuevas (55 pantallas).

**Capturas:** `12-taller.png`, `13-fundicion.png`, `14-detalle-fundicion.png`, `15-orden.png`,
`16-terminar-orden.png`.

**Pendiente para más adelante:** ligar una orden a un pedido (`pedidoId`), varias piezas con peso propio (RF-N52) y
rentabilidad por pieza (RF-N61).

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

## Próximos bloques

2b. Pago con oro o plata que crea un lote sin entrar a la caja ("Recibido en metal").
3. Proveedores, compras con líneas, pago total, parcial o a crédito, cuentas por pagar y recepción.
4. Transformaciones (merma con costo trasladado), órdenes de trabajo e inventario valorizado completo.

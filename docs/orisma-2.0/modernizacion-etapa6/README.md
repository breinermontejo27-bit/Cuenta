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

## Próximos bloques

2. Medios de pago: Transferencia con línea propia, pagos combinados, `pagos[]` compatible con `abonos[]`, pago con
   oro o plata que crea un lote sin entrar a la caja ("Recibido en metal").
3. Proveedores, compras con líneas, pago total, parcial o a crédito, cuentas por pagar y recepción.
4. Transformaciones (merma con costo trasladado), órdenes de trabajo e inventario valorizado completo.

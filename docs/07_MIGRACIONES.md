# 07 · Migraciones (Etapa 1 · propuesta por aprobar)

## 1. Situación actual
- **Pasos de estructura:** `src/data/migrations.js` define los pasos de IndexedDB. Hoy hay solo **la versión 1**, que
  crea los almacenes.
- **Importación de la app anterior** (`legacy-import.js`), comprobada en 4 instalaciones reales de prueba:
  - lee `localStorage` sin modificarlo;
  - guarda una copia literal;
  - verifica registro por registro.

## 2. Reglas para toda migración
1. **Instantánea previa obligatoria** en la base `orisma-respaldos` (ver `06`), con el motivo "antes de migrar a vN".
   Nunca se borra sola.
2. **Probada antes sobre copias:**
   - con respaldos de prueba generados al azar;
   - con un respaldo real del dueño (que él entrega; la prueba corre en local, sin subirlo a ningún lado);
   - nunca se prueba directamente sobre los datos de producción.
3. **Verificación al terminar:** conteo por colección, sumas de control (total de ventas, abonos, gastos y stock por
   producto) y la cadena de auditoría. Si algo no coincide, **se revierte**: se restaura la instantánea y se informa.
4. **Reversible cuando sea viable:** cada paso declara cómo deshacerse.
5. **No destructiva:** no se eliminan campos ni registros. Los campos viejos se mantienen mientras exista código o
   respaldos que los usen.
6. **Idempotente:** si se interrumpe (por ejemplo, se cierra la app), se puede reanudar sin duplicar.
7. **Documentada:** cada migración tiene su sección aquí y en `12_HISTORIAL_DE_CAMBIOS.md`.

## 3. Migración v1 → v2 (Etapa 2) · implementada

**Dónde está:**
- estructura: `src/data/migrations.js` (paso 2);
- datos: `src/data/migracion-v2.js`;
- instantánea independiente: `src/data/instantaneas.js`;
- envoltorio: `src/data/envoltorio.js`.

**Pruebas:** `tests/e2e/modelo-v2.e2e.cjs` (15 casos) y `tests/data/modelo-v2.test.js` (10).

**Ajustes respecto del diseño:**
1. En la versión 2 de IndexedDB solo se crean `negocios` y `usuarios`, más los índices `negocio` y
   `negocio_fecha`. Los almacenes de módulos nuevos (lotes, compras y demás) se crean en su propio paso, en la etapa
   que los usa: crearlos vacíos ahora no aporta nada y fijaría un diseño que todavía puede cambiar.
2. El paso 2.5 (`pagos[]`) pasa a la Etapa 6 (ver `04`, §4).
3. **Cómo se ejecuta:**
   - corre una sola vez, al abrir, después de cargar los datos;
   - es una única transacción;
   - después se comprueba: el contenido sin envoltorio debe ser idéntico registro por registro y las sumas de control
     (conteos, total y costo de ventas, abonos, gastos, stock y abonos de pedidos) deben ser iguales;
   - si algo no cuadra, se vuelven a escribir los registros de antes, la versión de datos queda en 1, se guarda
     `migracionV2Revertida` con las sumas y se avisa en la app.
4. **Restaurar** un respaldo sin envoltorio (Cuentas o Orisma rc.11 o anterior) o **traer de nuevo** la app anterior
   sella los registros con el negocio activo. Un respaldo v2 de otro negocio trae su negocio y la sesión pasa a él.

**Medición (`npm run rendimiento`):**
- con 5.000 ventas, la **primera** apertura después de actualizar pasa de 1,1 s a 2,3 s (instantánea más
  verificación, una sola vez);
- las aperturas siguientes (0,3 s) y las pantallas (menos de 30 ms) no cambian.

**Vuelta atrás:**
- la versión rc.11 no puede abrir una base v2: muestra un error y no toca los datos (comprobado, caso M13);
- para volver a la rc.11 hay que restaurar la instantánea "antes de migrar a v2" o un respaldo descargado antes de
  actualizar.

| Paso | Qué hace | Cómo se deshace |
|---|---|---|
| 2.1 Estructura | Versión de IndexedDB a 2: índices `negocioId`, fecha y relaciones; almacenes nuevos vacíos (`negocios`, `usuarios`, `auditoria`, `piezas`, `proveedores`, `compras`, `pagosProveedor`, `materiales`, `lotes`, `movimientosMaterial`, `transformaciones`, `ordenesTrabajo`, `lecturasPeso`, `mediosPago`, `devolucionesVenta`, `garantiasReclamos`) | Almacenes e índices adicionales; la v1 los ignora |
| 2.2 Negocio inicial | Crea el negocio con el nombre de los ajustes actuales y el usuario **dueño** | Se borran (no hay datos ligados antes del paso 2.3) |
| 2.3 Envoltorio | Agrega a cada registro `negocioId`, `creadoEn`/`modificadoEn` (de `creadoTs`, `ts` o la fecha del registro; si no hay, la fecha de migración), `creadoPor: sistema`, `version: 1` y `estado: activo` | Quitar los campos agregados (lista conocida) |
| 2.4 Ajustes por negocio | Los ajustes pasan a tener `negocioId` | Igual al anterior |
| 2.5 Pagos | Deriva `pagos[]` de `abonos[]` y `metodoPago`, sin borrar `abonos` | Borrar `pagos` |
| 2.6 Medios de pago | Crea Efectivo, Tarjeta, Transferencia, Oro y Plata | Borrar |
| 2.7 Auditoría | Primera entrada: "migración a v2", con los conteos y las sumas de control | Es parte del registro |

**Antes de dar por buena la migración se comprueba:**
- la batería completa de pruebas corre igual **antes y después de migrar**;
- todas las cifras de Reportes, Caja y Flujo son idénticas antes y después (comparación de pantalla, como en la
  suite `integral`).

## 3.1 Etapa 6 · IndexedDB versión 4 y esquema 3 · implementada

- **Estructura** (`src/data/migrations.js`, paso 4): crea los almacenes `materiales`, `lotes`, `movimientosMaterial`,
  `proveedores`, `compras`, `transformaciones` y `ordenesTrabajo`, con los índices `n`, `negocio` y (los que tienen
  fecha) `negocio_fecha`. Solo agrega: no toca ningún registro existente. Cada almacén se crea solo si no existe.
- **Datos:** ninguno. Las colecciones nuevas empiezan vacías.
- **Respaldos:** los nuevos llevan `esquema: 3` e incluyen las colecciones nuevas. Los respaldos anteriores (esquema
  1 o 2, Cuentas o Orisma) se restauran igual: las colecciones que no traen quedan vacías. La importación de la app
  anterior también (corregido durante la etapa: al importar sin las listas nuevas fallaba, lo detectó `datos`).
- **Vuelta atrás:** la 2.1.0-alfa.4 no abre una base versión 4 (avisa y no toca los datos, como en la v2). Para volver
  hay que restaurar la copia automática "antes de actualizar" o un respaldo descargado antes; un respaldo esquema 3
  se rechaza en versiones anteriores ("versión más nueva").
- **Pruebas:** `datos` 17/17, `migracion` 17/17, `modelo-v2` 15/15 (ahora exige la versión 4 y el almacén `lotes`),
  `instalacion` 9/9, `etapa3` 19/19 y `etapa6` (E12, E13).

## 4. Correcciones históricas (opcionales, cada una con autorización aparte)

| Corrección | Qué detecta | Qué cambia |
|---|---|---|
| H-1 · Compras antiguas | Compras desde el producto anteriores a la rc.5, sin `tipo` (ya existe `comprasAntiguasSinMarcar`) | Marca `tipo: compra`. La ganancia de esos meses sube |
| H-2 · Devoluciones antiguas | Cancelaciones anteriores a la rc.10 (`tipo: general`, categoría "Devolución") | Marca `tipo: devolucion`. La ganancia de esos meses sube |
| H-3 · Pedidos con cobro de más | Abonos por encima del total con descuento (anteriores a la rc.10) | **Solo informa**: lo resuelve el dueño |

Las tres funcionan con **vista previa**: lista de registros y efecto en cada mes. Quedan en la auditoría y se pueden
revertir.

## 5. Compatibilidad durante la transición
- La app v2 lee respaldos de formato 2, 3 y 4.
- La exportación en formato 3 (sin los campos nuevos) se mantiene mientras sea necesario poder volver a la rc.10.
- La copia `/prueba/` (rc.3) **debe retirarse o actualizarse antes de migrar a v2**, porque comparte la base. Una
  versión vieja no debe abrir una base v2: IndexedDB lo impide por versión, y la app vieja mostraría un error.

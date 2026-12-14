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

## 3. Migración v1 → v2 (Etapa 2)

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

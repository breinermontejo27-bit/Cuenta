# 04 · Modelo de datos v2 (Etapa 1 · propuesta por aprobar)

**Punto de partida:** modelo v1 de la rc.10 (`src/data/schema.js`). La v2 **agrega** campos y colecciones. **No borra
ni renombra** los campos existentes, para que los datos, los respaldos y las reglas actuales sigan siendo válidos.

## 1. Envoltorio común (todo registro de negocio)

| Campo | Tipo | Regla |
|---|---|---|
| `id` | texto | Los registros existentes **conservan su id**. Los nuevos usan `crypto.randomUUID()` (**aplicado en la Etapa 7**; antes de eso, hora + 5 caracteres al azar) |
| `negocioId` | texto (UUID) | Obligatorio. Los datos existentes se asignan al negocio inicial al migrar |
| `creadoEn`, `modificadoEn` | ISO 8601 | Marcas de tiempo |
| `creadoPor`, `modificadoPor` | texto (id de usuario) | `sistema` para lo migrado |
| `version` | número entero | Sube en cada cambio. Sirve para auditoría y para detectar conflictos al sincronizar |
| `estadoRegistro` | texto | `activo` \| `anulado` \| `eliminado`. **Ajuste de la Etapa 2:** se llama `estadoRegistro` y no `estado`, porque los pedidos ya usan `estado` (pendiente, entregado o cancelado) |
| `anulacion` / `eliminacion` | `{ fecha, por, motivo }` | Se llena al anular o eliminar. **El registro no se borra** |

El campo `n` (posición) de las filas actuales se conserva solo como orden de la app original.

## 2. Colecciones existentes, con lo que se agrega

| Colección | Agrega en v2 | Notas |
|---|---|---|
| `clientes` | envoltorio, `documento` (opcional) | Eliminar = `estado: eliminado` |
| `inventario` (productos) | envoltorio, `codigo` (referencia), `controlPorPieza` (booleano) | Las características de joyería (rc.8) siguen igual |
| `ventas` | envoltorio, `estado` (`activa`/`anulada`), `pagos[]` (ver §4) | `abonos[]` se conserva y pasa a ser un caso de `pagos` |
| `gastos` | envoltorio | Los tipos `general`, `compra` y `devolucion` siguen. `compra` se ligará a `compras` |
| `movimientos` | envoltorio, `cantidad` firmada, `origen` (`{ tipo, id }`) | Pasa a ser **el** libro de inventario (ver §3) |
| `pedidos` | envoltorio | Sin cambio funcional |
| `ajustes` | se vuelve un registro **por negocio** (`negocioId`) | `siguienteFolio` y los demás contadores, por negocio |

## 3. Colecciones nuevas

**Administración**

| Colección | Campos principales |
|---|---|
| `negocios` | `id`, `nombre`, `creadoEn`, `plan` (para el futuro), `estado` |
| `usuarios` | `id`, `negocioId`, `nombre`, `rol` (`dueño` \| `administrador` \| `vendedor` \| `consulta`), `credencial` (huella PBKDF2, como el PIN actual), `estado` |
| `auditoria` | `id`, `negocioId`, `fecha`, `usuarioId`, `accion`, `coleccion`, `registroId`, `antes`, `despues`, `motivo`, `huellaAnterior`, `huella`. **Solo se agrega** (ver `05`) |

**Comercial**

| Colección | Campos principales |
|---|---|
| `devolucionesVenta` | `ventaId`, `fecha`, `lineas[]` (cantidad devuelta y monto), `reintegro[]` (medio y monto), `motivo`, `vuelveAlStock` |
| `garantiasReclamos` | `ventaId`, `linea`, `fecha`, `descripcion`, `estado`, `resolucion` |

**Inventario**

| Colección | Campos principales |
|---|---|
| `piezas` | `productoId`, `codigo`, `peso`, `costo`, `ficha` (características), `estado` (`disponible`/`reservada`/`vendida`/`baja`), `loteOrigenId` |
| `movimientos` (ampliada) | `{ productoId, piezaId?, cantidad (+/-), tipo (venta, compra, ajuste, devolución, baja, fabricación), origen }` |

**Abastecimiento**

| Colección | Campos principales |
|---|---|
| `proveedores` | `nombre`, `documento`, `telefono`, `notas`, `estado` |
| `compras` | `numero`, `proveedorId`, `proveedorNombre`, `fecha`, `lineas[]` (producto: `productoId`, `cantidad`, `costoUnitario`, `recibido`; material: `materialId`, `pesoNeto`, `pesoBruto`, `leyDeclarada`, `costo`, `loteId`), `total`, `notas`. **Bloque 3 (D-66):** sin `pagos[]` ni `estadoRecepcion` guardados: los pagos son gastos `tipo: 'compra'` con `compraId` y `proveedorId`, y los estados se calculan. La recepción de productos deja un movimiento `recepcion` (con `costoUnitario` y `compraId`); el material crea un lote con `origen { tipo: 'compraProveedor', id }`. Comprobantes, más adelante |
| `pagosProveedor` | Pagos parciales de una compra o de la cuenta del proveedor (`medio`, `monto`, `fecha`) |

**Materiales y metales**

| Colección | Campos principales |
|---|---|
| `materiales` | Tipo configurable: `nombre` (Oro 18k, Plata 925…), `unidad` (g), `precios[]` (`{ fecha, precio }` por gramo fino, escrito por el dueño; vigente = el más reciente no posterior a la fecha), `activo`, `notas` |
| `lotes` | `materialId`, `codigo`, `origen` (`{ tipo: compra \| pagoCliente \| transformacion \| ajuste, id }`), `fechaRecepcion`, `pesoBruto`, `pesoNeto`, `leyDeclarada`, `leyVerificada`, `oroFino` (calculado), `costo`, `valoracion` (`{ precioRef, fecha }`), `estado` (`disponible` \| `agotado` \| `transformado` \| `baja`), `lecturaPesoId?` |
| `movimientosMaterial` | `loteId`, `fecha`, `tipo` (`entrada` \| `salida` \| `consumo` \| `merma` \| `transferencia` \| `ajuste`), `peso` (+/-), `destino` (`{ tipo, id }`), `motivo` |
| `transformaciones` | `numero`, `fecha`, `tipo` (`fundicion`/`aleacion`), `origen[]` (`{ loteId, peso, costo }`), `resultado[]` (`{ loteId, materialId, pesoNeto, ley, costo }`), `merma`, `costoTotal`, `notas`. **Bloque 4:** cada origen deja un movimiento `consumo` con `destino { tipo: 'transformacion', id }`; cada resultado es un lote con `origen { tipo: 'transformacion', id }` y su entrada; el costo se reparte por fino (D-63) |
| `ordenesTrabajo` | `numero`, `fecha`, `descripcion`, `notas`, `estado` (`abierta`/`terminada`/`cancelada`), `consumos[]` (`{ id, loteId, peso, costo, fecha }`), `manoObra`, `manoObraPagada`, `costo`, `productoId`, `cantidad`, `terminadaFecha`, `pesoFinal`, `merma`, `cancelacion { fecha, motivo }`, `pedidoId` (más adelante). **Bloque 4 (D-68):** entregar = movimiento `consumo` con `destino { tipo: 'ordenTrabajo', id }`; devolver o cancelar = `ajuste` positivo; terminar = movimiento de inventario `fabricacion` (producto existente) o `alta` (nuevo) con `ordenId`, y la mano de obra pagada es un gasto `compra` con `ordenId` |

**Implementado en la Etapa 6, bloque 1** (`src/data/schema.js`, esquema 3; base IndexedDB versión 4):
- `lotes`: `fecha` (en vez de `fechaRecepcion`), `descripcion`, `vendedor` y `notas`; el fino y la valoración **no se
  guardan**, se calculan (`src/business/materials-rules.js`) para que nunca queden desactualizados;
- `movimientosMaterial`: `peso` siempre positivo y el signo lo da el `tipo` (entrada +; salida, consumo y merma −;
  el ajuste lleva su signo), con `materialId` y `ts`;
- la compra de material crea además un gasto `{ tipo: 'compra', categoria: 'Material', loteId, metodo }`: inventario,
  no gasto operativo (sale de la caja, no baja la ganancia);
- se crean también, vacíos, los almacenes `proveedores`, `compras`, `transformaciones` y `ordenesTrabajo` (bloques 3 y 4).

**Dispositivos**

| Colección | Campos principales |
|---|---|
| `lecturasPeso` | `valor`, `unidad`, `precision`, `fecha`, `origen` (`manual` \| `dispositivo`), `dispositivoId`, `estado` (`valida` \| `descartada`), `asociadoA` (`{ tipo, id }`) |

**Configuración**

| Colección | Campos principales |
|---|---|
| `mediosPago` | `nombre`, `tipo` (`dinero` \| `metal` \| `credito`), `cuentaCaja` (`efectivo` \| `banco` \| `ninguna`), `activo` |

Por defecto vienen Efectivo, Tarjeta, Transferencia, Oro y Plata.

## 4. Pagos con varios medios, incluido metal

```
venta.pagos[] = { id, fecha, medioId, monto, metal?: { loteId, peso, ley, precioPorGramoFino } }
```

- **Un pago con oro** crea, en la misma transacción:
  1. un **lote** con `origen: { tipo: pagoCliente, id: ventaId }`;
  2. su **movimiento de entrada**;
  3. el **pago** en la venta, por el **valor acordado**.
- **La caja de dinero no suma ese pago**, porque el medio tiene `cuentaCaja: ninguna`. Reportes muestra
  "Recibido en metal" aparte. Así no se duplican ingresos.
- **Cálculos del dominio:**
  - `oroFino = peso × ley / 1000`;
  - `valor = oroFino × precioPorGramoFino`.

  El valor acordado puede diferir del calculado; se guardan los dos.
- **Compatibilidad:** `abonos[]` y `metodoPago` siguen existiendo y se derivan de `pagos[]`, para que reportes,
  facturas y respaldos antiguos funcionen igual. La migración de `abonos` a `pagos` es reversible (ver `07`).
- **Etapa 6, bloque 2 (D-64):** `pagos[]` **no se crea**. La lista de pagos sigue siendo `abonos[]` (ventas y
  pendientes), con `metodo` `efectivo` | `tarjeta` | `transferencia` | `metal` (paso 2b: el abono en metal lleva
  `metal { materialId, loteId, peso, ley, fino, precioPorGramoFino, valorCalculado }` y `monto` = valor acordado; su
  lote tiene `origen { tipo: 'pagoCliente', id: ventaId }`). Así no hay
  dos listas que puedan dejar de coincidir, no hace falta migrar datos y los respaldos siguen abriéndose en la app
  original (que lee `abonos`). La regla única de medios está en `src/business/medios.js`: lo que no es tarjeta ni
  transferencia cuenta como efectivo, como siempre. Los reembolsos de devoluciones guardan `transferencia` solo si
  hubo.
- **Ajuste de la Etapa 2:** `pagos[]` **no se crea todavía**. Se creará en la Etapa 6, junto con los medios de pago.
  Tenerlo antes duplicaría la información de `abonos[]` sin ningún uso, con riesgo de que las dos listas dejen de
  coincidir.

## 5. Almacenamiento en IndexedDB (base `orisma`, versión 2)

- Se conserva un almacén por colección con filas `{ k, n, r }`.
- **Índices nuevos:** `negocioId` y `[negocioId, fecha]` en las colecciones con fecha, más índices por
  `clienteId`, `proveedorId`, `loteId` y `estado` donde se consultan.
- **Base separada `orisma-respaldos`** para los respaldos automáticos, que así quedan independientes de la base que
  protegen (ver `06`).
- **D-08:** una sola base con `negocioId` (y no una base por negocio), porque:
  - permite cambiar de negocio sin reabrir;
  - deja un único lugar para las migraciones;
  - se corresponde con un servidor multiempresa (filtro por `negocio_id`).

  Los repositorios **siempre** filtran por el negocio de la sesión; ninguna consulta puede omitirlo (lo verificará
  una prueba).

## 6. Integridad

- **Validación:** `schema.js` se amplía con las formas nuevas; sigue en modo "legado" (avisa) para lo antiguo y
  "estricto" (bloquea) para los respaldos externos.
- **Integridad referencial** en los casos de uso:
  - no se puede anular un lote consumido;
  - no se puede borrar un cliente con ventas (se marca eliminado);
  - un pago con metal exige un lote válido.
- **Las cifras derivadas no se guardan como verdad.** Saldos y existencias se calculan de los registros, como hoy.
  Para rendimiento se podrán guardar en caché, siempre recalculables.

## Etapa 7 (2.1.0-alfa.6)
- `lotes.medicion` (opcional): `{ origen: 'dispositivo', dispositivo, valor, fecha }` cuando el peso neto se midió con
  una gramera (D-70). Sin migración: los lotes de antes no lo tienen.
- `meta` por dispositivo: `dispositivoId` (UUID), `sync:<negocioId>` (`enviadoHasta`, `cursor`, `ultima`) y
  `syncConflictos:<negocioId>` (últimos 200). Solo se crean al sincronizar.
- Sin cambios en la base IndexedDB (sigue en la versión 4).


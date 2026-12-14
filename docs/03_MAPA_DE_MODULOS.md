# 03 · Mapa de módulos (Etapa 1 · propuesta por aprobar)

**Leyenda:**

| Marca | Significado |
|---|---|
| **E** | Existe hoy (se conserva y se moderniza) |
| **A** | Existe y se amplía |
| **N** | Nuevo |

Las etapas son las de `02_ARQUITECTURA_GENERAL.md`.

## A. Gestión comercial

| Módulo | Estado | Pantallas hoy | Reglas hoy | Cambio | Etapa |
|---|---|---|---|---|---|
| Clientes | E | `features/clients` | `business/clients-rules.js` | Historial comercial del cliente (ventas, pagos, garantías); eliminar con borrado lógico | 4 |
| Ventas | A | `features/sales` (asistente, lista, detalle) | `sales-rules.js`, `payments.js` | Pagos con varios medios, incluido metal; **anular con historia** en vez de borrar (D4-08) | 4 y 6 |
| Facturas y comprobantes | E | `features/invoices` | `invoicing.js` | Numeración sin saltos (D4-07); PDF igual | 4 |
| Devoluciones de venta | N | — | — | Devolución total o parcial con fecha propia: stock, caja del día y ganancia del mes de la devolución | 4 |
| Garantías | A | Ficha técnica (`sales/technical-sheet.js`) | `invoicing.js` | Registro de reclamos de garantía ligado a la venta y la pieza | 6 |

## B. Inventario

| Módulo | Estado | Hoy | Cambio | Etapa |
|---|---|---|---|---|
| Prendas, existencias y movimientos | E | `features/inventory`, `inventory-rules.js` | Movimientos como registro propio (hoy el historial se arma uniendo ventas, compras y movimientos) | 4 |
| Catálogo y referencias | A | Producto sin código | Código o referencia del producto, búsqueda por código | 4 |
| Variantes y piezas | N | Un costo, precio y peso por producto | **Piezas** dentro de una referencia, cada una con su peso, costo y estado (resuelve "pesos distintos por unidad") | 6 |

## C. Abastecimiento

| Módulo | Estado | Hoy | Cambio | Etapa |
|---|---|---|---|---|
| Proveedores | N | — | Ficha del proveedor | 6 |
| Compra de productos terminados | A | Compra desde el producto o desde Gastos (siempre de contado) | Pantalla única de compra con proveedor, varias líneas y pago total, parcial o a crédito | 6 |
| Compra de material | N | — | Ver D | 6 |
| Recepción de mercancía | N | — | Recibida, pendiente o parcial, ligada a la compra | 6 |
| Cuentas con proveedores (por pagar) | N | — | Saldo por proveedor, pagos parciales y caja | 6 |

## D. Materiales y metales

| Módulo | Estado | Cambio | Etapa |
|---|---|---|---|
| Tipos de material (oro, plata, otros configurables) | N | Catálogo con unidad, leyes habituales y precio de referencia | 6 |
| Lotes | N | Origen (compra, pago de cliente, transformación), peso bruto y neto, ley declarada y verificada, oro fino, costo, valoración, estado e historial | 6 |
| Movimientos de material | N | Entrada, salida, transferencia, consumo y merma. **Nunca** se consolida un lote sin conservar el origen | 6 |
| Transformaciones (fundición, aleación) | N | Lotes de origen → lotes resultantes, con su merma | 6 |
| Consumo en fabricación | N | Ligado a encargos y prendas a medida | 6 |
| Valoración | N | A costo y a precio de referencia por gramo fino | 6 |

## E. Operaciones

| Módulo | Estado | Hoy | Cambio | Etapa |
|---|---|---|---|---|
| Pedidos y encargos | E | `sales/pending-*`, `orders-rules.js` | Sin cambio funcional; pasan a repositorios | 4 |
| Apartados | E | `sales/layaway-detail.js` | Igual | 4 |
| Prendas a medida | A | Consume materiales del inventario por **unidades** | Consumo por **peso** desde lotes de material | 6 |
| Fabricación y seguimiento de trabajos | N | — | Orden de trabajo con estados, materiales consumidos, mano de obra y costo | 6 |

## F. Finanzas

| Módulo | Estado | Hoy | Cambio | Etapa |
|---|---|---|---|---|
| Caja y movimientos | A | `reports/cash-view.js`, `accounting.js` (calculada a partir de ventas, abonos, pedidos y gastos) | Agregar el medio "transferencia" y "metal recibido" (sin sumarse al efectivo) | 6 |
| Gastos | E | `features/expenses` | Borrado lógico | 4 |
| Cuentas por cobrar y pagos parciales | E | `features/credits` | Guardar el valor anterior al corregir (pendiente de la rc.9) | 3 y 4 |
| Cuentas por pagar | N | — | Ver C | 6 |
| Costos y rentabilidad | A | Costo promedio y ganancia por venta | Costo real por pieza o lote y costo de fabricación | 6 |

## G. Análisis

| Módulo | Estado | Hoy | Cambio | Etapa |
|---|---|---|---|---|
| Reportes, indicadores y estado de resultados | E | `features/reports` | Rentabilidad por línea (piezas, materiales, servicios) | 6 |
| Inventario valorizado | A | A costo y a precio | Más metales por gramo fino | 6 |
| Historial de operaciones | N | — | Consulta de la auditoría con filtros | 3 |

## H. Administración

| Módulo | Estado | Hoy | Cambio | Etapa |
|---|---|---|---|---|
| Configuración del negocio | E | `features/settings` | Por negocio | 2 |
| Usuarios y permisos | N | PIN del dispositivo | Usuarios por negocio con roles (ver `05`) | 3 |
| Auditoría | N | — | Ver `05` | 3 |
| Respaldos y restauración | A | Manual más automáticos dentro de la misma base | Respaldos independientes, programados, verificados y recuperación selectiva (ver `06`) | 3 |
| Integraciones y dispositivos | A | WhatsApp, agenda y compartir | Gramera (ver `09`) | 7 |
| Negocios (multiempresa) | N | Uno implícito | Crear y cambiar de negocio, con datos aislados | 2 (modelo) y 7 (completo) |

## Relaciones principales

```
Cliente ─┬─< Venta ─┬─< Línea (producto o pieza, copia de precio, costo y ficha)
         │          ├─< Pago (medio: efectivo | tarjeta | transferencia | metal → Lote) ─┐
         │          └─< Devolución                                                         │
         └─< Pedido/Encargo/Apartado ─< Abono                                              │
Proveedor ─< Compra ─┬─< Línea (producto | material) → Recepción → Movimiento / Lote ◄─────┘
                     └─< Pago a proveedor (cuenta por pagar)
Material ─< Lote ─< Movimiento de material (entrada, salida, consumo, merma, transferencia)
Transformación: Lote(s) de origen ─► Lote(s) resultante(s) + merma
Orden de trabajo ─< Consumo de lote, mano de obra → Producto o pieza
Todo registro → negocioId; toda escritura → Auditoría
```

## Ubicación en la navegación (para la Etapa 5)

| Área | Contenido |
|---|---|
| Inicio | Igual que hoy |
| Ventas | Ventas, pendientes y devoluciones |
| Inventario | Productos, piezas, stock e historial |
| Materiales | Lotes, movimientos y transformaciones (nuevo) |
| Compras | Proveedores, compras y por pagar (nuevo) |
| Más | Facturas, gastos, créditos, reportes, ajustes, historial (auditoría), negocios y usuarios |

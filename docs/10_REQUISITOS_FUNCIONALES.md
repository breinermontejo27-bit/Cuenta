# 10 · Requisitos funcionales (Etapa 1 · propuesta por aprobar)

**Prioridad:**

| Código | Significado |
|---|---|
| P1 | Imprescindible |
| P2 | Importante |
| P3 | Conveniente |

**Estado:**

| Marca | Significado |
|---|---|
| E | Existe y debe conservarse |
| N | Nuevo |

Los requisitos existentes (E) están descritos con detalle, regla por regla, en `docs/orisma-2.0/etapa-1` (98
funciones y 92 reglas) y en la auditoría `01`. Todos se **conservan**: ninguno se elimina.

## RF-E · Existentes (resumen; se conservan todos)

| Código | Requisito |
|---|---|
| RF-E01 | Clientes: crear, editar, eliminar, importar de la agenda, WhatsApp, llamar, ver créditos |
| RF-E02 | Venta con el asistente: productos, servicio libre, prenda a medida, descuento, impuesto, medios (efectivo, tarjeta, crédito, mixto) y ganancia estimada |
| RF-E03 | Facturas: folio, ver, imprimir, PDF, compartir, editar datos, anular |
| RF-E04 | Créditos: abonar, liquidar, corregir o eliminar abonos, recordatorio |
| RF-E05 | Pedidos, encargos y apartados: anticipos, abonos, descuento, reservas, entrega con factura, cancelación con devolución, comprobante |
| RF-E06 | Inventario: productos, joyas con ficha técnica, compras con costo promedio, poco stock, historial |
| RF-E07 | Gastos: generales y compras |
| RF-E08 | Reportes: resumen, caja, flujo, estado de resultados (PDF) |
| RF-E09 | Ficha técnica y constancia de garantía (copia guardada en la venta) |
| RF-E10 | Ajustes: negocio, factura, garantía, productos, moneda e impuesto, respaldo, PIN, versión anterior |
| RF-E11 | Funcionamiento sin conexión, instalación como PWA y actualización controlada |

## RF-N · Nuevos

### Protección y trazabilidad (Etapa 3) · P1

| Código | Requisito |
|---|---|
| RF-N01 | Instantáneas automáticas diarias en una base independiente, con retención (ver `06`) |
| RF-N02 | Recordatorio y estado del último respaldo en archivo; indicador de almacenamiento protegido |
| RF-N03 | Respaldo con huella de integridad; cifrado opcional con frase |
| RF-N04 | Recuperación selectiva de colecciones y registros |
| RF-N05 | Auditoría de toda escritura (antes, después, usuario, motivo), encadenada y consultable |
| RF-N06 | Anular con historia (ventas, facturas, gastos, abonos y compras), con movimientos correctivos fechados el día de la anulación |
| RF-N07 | Borrado lógico y "Elementos eliminados" para clientes, productos y proveedores |
| RF-N08 | Usuarios por negocio con roles y permisos comprobados en la capa de aplicación |

### Comercial e inventario (Etapa 4) · P1–P2

| Código | Requisito | Prioridad |
|---|---|---|
| RF-N10 | Devolución de venta total o parcial con fecha propia (stock, caja del día, ganancia del mes de la devolución) | P1 |
| RF-N11 | Código o referencia del producto y búsqueda por código | P2 |
| RF-N12 | Resolver las decisiones pendientes D4-03, D4-05, D4-07 y D4-08 (ver `00`) | P2 |
| RF-N13 | Historial comercial por cliente | P3 |

**Implementado en la Etapa 4 (2.1.0-alfa.3):**

- **RF-N10 · Devolución de venta** (`business/returns-rules.js`, `operations/sales.js` `devolverVenta`, hoja `venta:devolver`).
  Botón "Devolver productos" en el detalle de la venta y en la factura; se eligen las unidades y el motivo es obligatorio.
  - Las unidades vuelven al stock con un movimiento `devolucion`.
  - En crédito, primero baja la deuda; el resto se devuelve hoy por el medio por el que entró (proporcional a lo pagado en efectivo y tarjeta), como gasto `devolucion` con `ventaId`. Así sale de la caja de hoy sin contarse como gasto operativo.
  - La venta original no cambia: guarda `devoluciones[]` con fecha, líneas, valor, costo, impuesto, lo que bajó la deuda y lo reembolsado.
  - Reportes y estado de resultados restan valor, costo e impuesto en el mes de la devolución (reverso en `ventasContables`); el número de ventas no cambia. La caja de días pasados no cambia.
  - Una venta con devoluciones ya no se puede anular. Hace falta el permiso `anular`. Queda en el historial con su motivo. La línea de venta guarda ahora su costo unitario.
  - Decisión del dueño: en pedidos y encargos cancelados solo se devuelve el efectivo (ya era así, porque su ganancia no se había sumado).
- **RF-N11 · Código del producto:** campo opcional, único sin distinguir mayúsculas. Se busca por nombre o código en Inventario, en el asistente de venta y en la compra desde Gastos; el código exacto aparece primero.
- **RF-N12:**
  - D4-03 aplicado: el pendiente del asistente guarda el descuento.
  - D4-05 sin cambio.
  - D4-07 aplicado: el número del comprobante queda en el último abono y se reutiliza.
  - D4-08 ya estaba resuelto en la Etapa 3.
- **RF-N13 · Historial comercial** en la ficha del cliente: un resumen (compras, comprado, pagado, deuda, devuelto, última compra y pendientes) y los 30 movimientos más recientes, que llevan a cada venta o pendiente. Se calcula a partir de los registros existentes.
- **Consultas:** las pantallas ya no leen el estado ni los servicios directamente; leen a través de `operations/consultas.js` y de las fachadas `documentos`, `contacto` y `lock`. El verificador de arquitectura lo exige como error.
- **Fuera de alcance:**
  - movimientos de inventario como registro propio (pasan a la Etapa 6, con los lotes);
  - borrar un abono erróneo sigue siendo una corrección.

### Medios de pago (Etapa 6) · P1

| Código | Requisito |
|---|---|
| RF-N20 | Medios configurables: efectivo, tarjeta, **transferencia**, oro, plata y otros, cada uno con su efecto en caja. **Transferencia hecha (bloque 2a)**; oro y plata hechos en el 2b (medio «Oro o plata», sin efecto en la caja) |
| RF-N21 | Venta pagada con varios medios combinados. **Hecho (bloque 2a):** efectivo + tarjeta + transferencia; lo que falta queda a crédito |
| RF-N22 | **Pago con oro o plata:** peso (manual o de gramera), ley declarada y verificada, oro fino, precio por gramo fino y valor acordado. Crea un lote y su entrada **sin sumar efectivo**. **Hecho (bloque 2b)** en el pago mixto de ventas y en abonos a créditos (decisión del dueño); peso manual (la gramera, en la Etapa 7) |

### Abastecimiento (Etapa 6) · P1–P2

| Código | Requisito | Prioridad |
|---|---|---|
| RF-N30 | Proveedores | P1 · Hecho (bloque 3): alta, edición, deuda por proveedor y borrado lógico recuperable |
| RF-N31 | Compra de productos terminados con proveedor, varias líneas y pago total, parcial o a crédito | P1 · Hecho (bloque 3), también con líneas de material (decisión del dueño); comprobantes, más adelante |
| RF-N32 | Recepción de mercancía (total o parcial) | P2 · Hecho (bloque 3): las existencias suben al recibir (decisión del dueño); el material se recibe completo y crea su lote |
| RF-N33 | Cuentas por pagar: saldo por proveedor, pagos parciales y caja | P1 · Hecho (bloque 3): los pagos son gastos de compra (D-66) |

### Materiales y metales (Etapa 6) · P1–P2

| Código | Requisito | Prioridad |
|---|---|---|
| RF-N40 | Tipos de material configurables (oro, plata, otros) con precio de referencia por gramo fino | P1 · Hecho (bloque 1): precio escrito por el dueño con fecha e historial |
| RF-N41 | Compra de material: vendedor o proveedor, peso, quilataje o ley (declarada y verificada), pureza estimada y comprobada, oro fino teórico, precio de referencia, valor acordado, forma de pago y comprobantes. Genera un lote | P1 · Hecho (bloque 1) con vendedor ocasional; proveedor y comprobantes en el bloque 3 |
| RF-N42 | Lotes con origen, fecha, peso bruto y neto, ley, pureza, valoración, costo, estado, historial y destino | P1 · Hecho (bloque 1) |
| RF-N43 | Movimientos de material: entrada, salida, consumo, merma, transferencia y ajuste con motivo | P1 · Hecho (bloques 1 y 4): entrada, salida, merma y ajuste con motivo; consumo al fundir o al entregar al taller. La transferencia entre ubicaciones queda para la Etapa 7 (multisede) |
| RF-N44 | Transformaciones (fundición o aleación): lotes de origen → lotes resultantes, con merma y costo trasladado | P2 · Hecho (bloque 4): costo repartido por fino (D-63) |
| RF-N45 | Existencias y valoración por material y por lote, sin consolidar perdiendo el origen | P1 · Hecho (bloque 1) |

### Operaciones (Etapa 6) · P2

| Código | Requisito |
|---|---|
| RF-N50 | Orden de trabajo de fabricación con estados, consumo de material por peso, mano de obra y costo. **Hecho en el bloque 4** (abierta, terminada, cancelada; D-68) |
| RF-N51 | Prenda a medida que consume material por peso desde lotes |
| RF-N52 | Piezas con peso y costo propios dentro de una referencia |

### Análisis (Etapa 6) · P2

| Código | Requisito |
|---|---|
| RF-N60 | Inventario valorizado que incluye metales (a costo y a referencia). **Hecho:** metales en el bloque 1; completo (productos + metales + material en el taller) en el bloque 4 (Materiales › Taller) |
| RF-N61 | Rentabilidad por pieza, material, fabricación y servicio |
| RF-N62 | Reclamos de garantía con estado |

### Integraciones y escalabilidad (Etapa 7) · P2–P3

| Código | Requisito | Prioridad |
|---|---|---|
| RF-N70 | Lectura de peso desde una gramera compatible (ver `09`) | P2 · **Preparado (Etapa 7, D-70):** servicio con modo manual y simulador, «Pesar» en la compra de material; el adaptador real llega con la gramera |
| RF-N71 | Varios negocios por dispositivo, con datos aislados y respaldos por negocio | P2 · **Preparado (Etapa 7, D-71):** datos, operaciones y respaldos aislados y probados; sin pantalla para crear o cambiar de negocio |
| RF-N72 | Sincronización entre dispositivos y copia en la nube (según D-30) | P3 · **Preparado (Etapa 7):** reglas, paso de sincronización y contrato de la API probados con un servidor simulado; sin proveedor (D-30) |

### Formas de pago (ajuste del dueño, después de la 2.1.0) · P1

| Código | Requisito | Prioridad |
|---|---|---|
| RF-N90 | Una sola forma de pago «Tarjeta / Transferencia» (D-61 cambiada) | P1 · Hecho |
| RF-N91 | Venta por intercambio: el cliente paga con oro o plata, completo o en parte; el resto en efectivo, tarjeta/transferencia o a crédito; el metal no pasa del total (D-84) | P1 · Hecho |
| RF-N92 | Vender gramos de un lote a un proveedor, como una venta: el dinero entra a la caja (efectivo o tarjeta/transferencia) o queda por cobrar al proveedor y se cobra desde su ficha; los gramos salen del lote y vuelven si se anula o se devuelve (D-85) | P1 · Hecho |

### Estabilización (Etapa 8) · P1

| Código | Requisito | Prioridad |
|---|---|---|
| RF-N80 | Un gasto (nuevo o corregido) tiene monto mayor que 0 (D-81). Cambia RG-07, que lo aceptaba como viniera | P1 · Hecho |
| RF-N81 | El anticipo o abono inicial de un pedido, encargo o apartado va de 0 al total del pendiente (D-82) | P1 · Hecho |
| RF-N82 | Ninguna venta ni pendiente se guarda con precio negativo (0 sí), cantidad 0 o negativa, o descuento fuera de 0–100 % (D-83) | P1 · Hecho |

## Fórmulas del dominio (para los materiales)

| Cálculo | Fórmula |
|---|---|
| Ley de un quilataje | `ley = quilates / 24 × 1000` (18 k = 750; 14 k = 583,3; se guarda con 1 decimal) |
| Oro fino | `pesoNeto × ley / 1000` (gramos, 3 decimales) |
| Valor de referencia | `oroFino × precioReferenciaGramoFino` |
| Merma de una transformación | `Σ peso de origen − Σ peso resultante` (y su equivalente en fino) |
| Costo trasladado | El costo de los lotes de origen se reparte entre los resultantes **en proporción al fino** |

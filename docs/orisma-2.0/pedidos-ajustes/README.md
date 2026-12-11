# Pedidos, encargos y apartados: descuento, devolución y factura · Informe

**Rama:** `claude/pedidos-ajustes`, creada desde `claude/creditos-abonos` (2.0.0-rc.9, la versión instalada).
**Versión resultante:** 2.0.0-rc.10. **Sin unir a `main` ni publicar.**

## Lo que encontró la revisión (antes de los cambios)
- **Ganancia:** se registraba **una sola vez**, al entregar, con la fecha de entrega. No se contaba dos veces ni en la
  ganancia ni en la caja. Esto no cambió.
- **Descuento (D4-02):** el saldo de pedidos y encargos se calculaba **sin** descuento, pero la venta al entregar sí lo
  aplicaba. Se podía cobrar más que el total real sin aviso. Ejemplo: $ 100.000 con 10 % → se aceptaban $ 100.000 en
  abonos para una venta de $ 90.000.
- **Cancelar:** la devolución del anticipo se guardaba como gasto general y **restaba ganancia**, aunque ese anticipo
  nunca había contado como venta.
- **Entregar:** creaba la venta sin ofrecer la factura. Solo un aviso decía que se podía generar desde Ventas.

## Cambios (autorizados por el dueño)
1. **Saldo con descuento.**
   - El total de un pedido, encargo o apartado es `(suma − descuento %) × (1 + impuesto %)`, el mismo de la venta que
     se crea al entregar. Se redondea a centavos.
   - Lo usan el saldo, los abonos (no se puede abonar más), el detalle (ahora muestra suma, descuento y total), la
     lista de pendientes, Inicio, el Flujo ("por cobrar de pedidos") y el comprobante de abono (muestra el descuento).
   - **Con impuesto configurado, el saldo del pedido ahora lo incluye.** Antes se cobraba al entregar sin haberlo
     mostrado.
2. **Devolución al cancelar.**
   - Se guarda con tipo `devolucion`.
   - **Sale de la caja** el día de la cancelación, igual que antes. **No resta ganancia** y no es un gasto operativo.
   - **Dónde se ve:**
     - no aparece en la lista de Gastos;
     - aparece en Reportes › Caja como "Devoluciones de anticipos";
     - en Reportes › Resumen aparece aparte;
     - en los movimientos del día figura como salida.
   - El aviso de cancelación lo explica.
3. **Factura al entregar.**
   - Al entregar un pedido, encargo o apartado aparece la misma hoja que al terminar una venta ("Pedido entregado" /
     "Apartado entregado"), con **"Generar factura"** o **"Listo, sin factura"**.
   - Si la entrega queda a crédito, la hoja dice "Total de la venta" en vez de "Total cobrado".

## Archivos
- **Reglas:**
  - `src/business/orders-rules.js`: `totalPendiente` (nueva); saldo, abonos y `totalApartado` con descuento; devolución
    con tipo `devolucion`.
  - `src/business/accounting.js`: `gananciaDe` y `resumenCaja` separan `devoluciones`; `flujo` usa el total real.
  - `src/business/invoicing.js`: comprobante con descuento y total real.
- **Operaciones:** `src/operations/orders.js` pasa el impuesto a los abonos y al comprobante.
- **Pantallas:**
  - `pending-detail.js`, `layaway-detail.js`, `pending-list.js`, `sale-payment.js` (ventas);
  - Inicio;
  - Reportes: Flujo, Caja y Resumen;
  - Gastos.
- **Pruebas:**
  - nuevas: `tests/business/pedidos.test.js` (8) y `tests/e2e/pedidos.e2e.cjs` (9);
  - ajustadas para documentar las desviaciones autorizadas frente a la app original: `diferencial.test.js`,
    `reglas.e2e.cjs`, `modulos.e2e.cjs` e `integral.e2e.cjs`. En cada una, todo lo demás sigue idéntico a la original.
- Versión y lista de precarga.

## Pruebas (todas ejecutadas)

| Prueba | Resultado |
|---|---|
| Unitarias | 130/130 |
| Núcleo | 28/28 |
| Datos | 17/17 |
| Reglas | 46/46 |
| Módulos | 9/9 |
| Seguridad | 31/31 |
| Migración | 17/17 |
| Integral | 19/19 |
| Funciones | 24/24 |
| Instalación | 9/9 |
| Contable | 16/16 |
| Inventario | 8/8 |
| Ficha | 18/18 |
| Créditos | 16/16 |
| **Pedidos (nueva)** | **9/9** |

## Riesgos y limitaciones
1. **Datos anteriores:**
   - Las devoluciones de cancelaciones anteriores a esta versión siguen guardadas como gasto general y siguen restando
     ganancia en su mes. No se modificaron. Se pueden detectar (categoría "Devolución", descripción "Devolución por …
     cancelado") y corregir con autorización, como se propuso para las compras antiguas.
   - Un pedido que ya tenga abonos por encima del total real queda con saldo 0, pero lo cobrado de más no se corrige
     solo.
2. **Pedidos pendientes con impuesto:** su saldo sube, porque ahora incluye el impuesto que antes se cobraba al
   entregar.
3. **Estado de resultados:** las devoluciones ya no están en "gastos operativos". Siguen incluidas en las salidas de
   dinero de la hoja 2.

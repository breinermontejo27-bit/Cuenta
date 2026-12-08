# Créditos: abono visible y corrección de abonos · Informe

**Rama:** `claude/creditos-abonos`, creada desde `claude/ficha-tecnica-joyeria` (2.0.0-rc.8, la versión instalada).
**Versión resultante:** 2.0.0-rc.9. **Sin unir a `main` ni publicar.**

## Problema (informado por el dueño)
- **No encontraba cómo abonar.** El abono parcial existía, pero solo se abría tocando la fila de la venta en la deuda
  del cliente. El botón visible era "Liquidar deuda". El detalle de la venta y la factura no tenían cómo abonar.
- **Registró un pago completo por error.** El monto del abono venía lleno con el saldo completo, y no había forma de
  corregir ni eliminar un abono ya registrado.

## Cambios
1. **Botón "Registrar abono" visible:**
   - en el detalle de la venta a crédito, cuando queda saldo;
   - en la factura de una venta a crédito ("Registrar abono · debe $ X");
   - en la deuda del cliente es el botón principal. Con una sola venta la abre directo; con varias pide tocar la venta.
     "Liquidar deuda" sigue disponible como botón secundario, sin cambios.
   - Cada venta con saldo dice "Abonar o corregir abonos ›".
2. **Monto vacío:**
   - el abono empieza vacío y muestra "Falta por pagar $ X";
   - para pagar todo hay un botón a propósito: "Usar el saldo completo";
   - con el monto vacío no se registra nada y aparece el aviso junto al campo;
   - al guardar, el aviso dice el monto y el saldo que queda.
3. **Corregir o eliminar un abono:**
   - en "Abonos registrados", cada abono se puede tocar;
   - "Corregir abono" permite cambiar el monto, la fecha, la nota y el medio, o **eliminar** el abono (con confirmación);
   - el monto debe ser mayor que 0 y no puede pasar de lo que falta por pagar (saldo + monto anterior del mismo abono);
   - el abono queda marcado con la fecha de la corrección ("Corregido el …");
   - el saldo, la caja del día del abono, el flujo y "por cobrar" se recalculan solos con el monto correcto;
   - **solo para ventas a crédito.** Los pagos de ventas de contado no se pueden corregir aquí.
   - Si un abono equivocado dejó la venta como **pagada**, el detalle de la venta y la factura muestran
     **"Ver o corregir abonos"**, para llegar a los abonos y corregirlos.

## Archivos
- `src/business/payments.js`: `puedeCorregirAbonos`, `corregirAbono` y `eliminarAbono` (nuevas). `abonarVenta` no
  cambió.
- `src/operations/credits.js`: `corregirAbono` y `eliminarAbono` (nuevas).
- `src/data/schema.js`: campo opcional `corregido` (fecha) en los abonos.
- `src/features/credits/payment-form.js`: monto vacío, "Usar el saldo completo", lista de abonos que se pueden tocar y
  la hoja "Corregir abono".
- `src/features/credits/credits-view.js`: botones de la deuda del cliente.
- `src/features/sales/sale-detail.js` y `src/features/invoices/invoice-view.js`: el botón "Registrar abono".
- `styles/components.css`: dos reglas pequeñas.
- Pruebas nuevas: `tests/business/creditos.test.js` (6) y `tests/e2e/creditos.e2e.cjs` (16).
- Versión y lista de precarga.

**No cambian:** la regla de abonar, la de liquidar, los cálculos de caja, flujo o ganancia, ni otros módulos.

## Pruebas (todas ejecutadas)

| Prueba | Resultado |
|---|---|
| Unitarias | 122/122 |
| Núcleo | 28/28 |
| Datos | 17/17 |
| Reglas | 46/46 |
| Módulos | 9/9, idénticos a la original |
| Seguridad | 31/31 |
| Migración | 17/17 |
| Integral | 19/19 |
| Funciones | 24/24 |
| Instalación | 9/9 |
| Contable | 16/16 |
| Inventario | 8/8 |
| Ficha | 18/18 |
| **Créditos (nueva)** | **16/16** |

Entre los casos nuevos está **el caso del dueño**: un abono completo registrado por error se corrige a parcial, el
saldo vuelve y la caja del día queda con el monto correcto.

## Riesgos
- **Corregir un abono cambia la caja de ese día.** Si ese día ya se cerró la caja, el total cambia. Es lo esperado al
  corregir un error, pero conviene saberlo.
- **No se guarda una copia del valor anterior del abono**, solo la fecha de la corrección.

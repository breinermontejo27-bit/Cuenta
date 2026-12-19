# Formas de pago · ajuste del dueño (2.1.1)

Rama `claude/formas-de-pago`. Sale de la 2.1.0 instalada.

## Qué pidió el dueño
> "Se implementó pago por transferencia y ya estaba el pago por tarjeta, que es lo mismo. La idea es implementar
> pago por intercambio: que el cliente pueda dar material como oro como medio de pago, bien sea completo o parcial."

Decisiones:
- **D-61 cambiada:** tarjeta y transferencia son una sola forma de pago.
- **D-84 nueva:**
  - lo que falta después del intercambio se paga ahora o queda a crédito;
  - el metal no puede valer más que el total.

## Qué cambió
1. **«Tarjeta / Transferencia».**
   - Un solo botón en todas las pantallas: venta, abonos, pedidos, gastos, compras y taller.
   - Una sola línea en Caja, Flujo, Estado de resultados y devoluciones, con la suma de las dos.
   - Lo guardado antes como transferencia no se cambia. Se muestra en esa línea y, al editarlo, aparece marcado en
     esa opción.
2. **«Intercambio» al vender.** Es una forma de pago propia; antes estaba escondida dentro de «Mixto».
   - Se escoge el material, el peso y los quilates (o la ley). La app calcula el valor con el precio de referencia, y
     el valor acordado se puede cambiar.
   - Muestra **«Falta por pagar»** y pregunta **«¿Cómo paga lo que falta?»**: Efectivo, Tarjeta / Transferencia o
     Queda a crédito.
   - El metal entra como un lote nuevo de materiales y no suma a la caja, como antes. Si la venta se anula o se
     devuelve, esa parte se le devuelve en efectivo (D-65).
   - Si el metal vale más que el total, se marca junto al campo y no se guarda.
   - La venta queda como «Intercambio (oro o plata)» en las listas.
3. **«Mixto»** queda solo para efectivo más tarjeta / transferencia.
4. **Abonos a créditos:** la opción del metal se llama «Intercambio (oro o plata)».

Por dentro no hubo migración. La regla de pagos sigue aceptando `transferencia` y usa el mismo cálculo probado del
pago con metal. El intercambio se guarda con `metodoPago: 'intercambio'`.

## Capturas
- `1-formas-de-pago.png`: los botones y el intercambio.
- `2-intercambio-resto-credito.png`: falta por pagar y cómo se paga.
- `3-confirmar-intercambio.png`: confirmación con oro y saldo a crédito.

## Pruebas
- Unitarias: 226/226.
- Navegador: las 21 suites en verde.
- `etapa6` 34/34:
  - T1–T5: una sola opción, registros anteriores por transferencia sumados, devoluciones, caja y flujo;
  - M1: intercambio con el resto en efectivo;
  - M5: intercambio con el resto a crédito, metal mayor que el total rechazado e intercambio sin metal rechazado.
- Prueba de las pruebas: se rompió el reparto de «lo que falta» y M5 lo detectó; luego se restauró.
- Actualización real desde la 2.1.0 instalada, con datos que incluyen un gasto por transferencia: datos idénticos,
  base IndexedDB en 4, historial íntegro y 0 errores.

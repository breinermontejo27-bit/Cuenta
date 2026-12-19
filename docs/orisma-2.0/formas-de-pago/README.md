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
   - Se escoge el material, el peso y los quilates (o la ley).
   - Se escribe el **precio por gramo** de lo que entrega el cliente (por ejemplo, el gramo de 18 k). Si el material
     tiene precio de referencia, aparece lleno con `precio del gramo fino × ley / 1000` (320.000 × 750 / 1000 =
     240.000) y se puede cambiar.
   - **La cuenta queda a la vista** (pedido del dueño): `5 g × $ 240.000 por gramo = $ 1.200.000`. El valor del oro o
     la plata ya no se escribe a mano.
   - Debajo se ve la resta: **Total de la venta − el oro o la plata = Falta por pagar**. Si el metal vale más, lo
     avisa.
   - Pregunta **«¿Cómo paga lo que falta?»**: Efectivo, Tarjeta / Transferencia o Queda a crédito.
   - El metal entra como un lote nuevo de materiales y no suma a la caja, como antes. Si la venta se anula o se
     devuelve, esa parte se le devuelve en efectivo (D-65).
   - Si el metal vale más que el total, se marca junto al campo y no se guarda.
   - La venta queda como «Intercambio (oro o plata)» en las listas.
3. **«Mixto»** queda solo para efectivo más tarjeta / transferencia.
4. **Abonos a créditos:** la opción del metal se llama «Intercambio (oro o plata)». Usa los mismos campos: precio
   por gramo y la cuenta a la vista.

Por dentro no hubo migración. La regla de pagos sigue aceptando `transferencia` y usa el mismo cálculo probado del
pago con metal. El intercambio se guarda con `metodoPago: 'intercambio'`.

## Capturas
Ejemplo: una venta de $ 1.500.000 y 5 g de 18 k a $ 240.000 por gramo.
- `1-formas-de-pago.png`: los botones y el intercambio.
- `2-calculo-del-oro.png`: precio por gramo y la cuenta 5 g × $ 240.000 = $ 1.200.000.
- `3-intercambio-resto-credito.png`: total − oro = falta $ 300.000, y cómo se paga.
- `4-confirmar-intercambio.png`: confirmación con el oro y el saldo a crédito.

## Pruebas
- Unitarias: 226/226.
- Navegador: las 21 suites en verde.
- `etapa6` 34/34:
  - T1–T5: una sola opción, registros anteriores por transferencia sumados, devoluciones, caja y flujo;
  - M1: intercambio con el resto en efectivo; precio por gramo lleno desde la referencia, la cuenta peso × precio a la
    vista, el valor sin escribir a mano, la resta total − oro y el aviso cuando el oro vale más que la venta;
  - M5: intercambio con el resto a crédito, metal mayor que el total rechazado e intercambio sin metal rechazado.
- Prueba de las pruebas: se rompió el reparto de «lo que falta» y M5 lo detectó; luego se restauró.
- Actualización real desde la 2.1.0 instalada, con datos que incluyen un gasto por transferencia: datos idénticos,
  base IndexedDB en 4, historial íntegro y 0 errores.

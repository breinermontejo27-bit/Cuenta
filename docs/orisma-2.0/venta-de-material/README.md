# Venta de material · pedido del dueño (2.1.2)

Rama `claude/venta-de-material`. Sale de la 2.1.1 instalada.

## Qué pidió el dueño
> "Revisé el apartado de material: ahí aparece para fundir material o mandar hacer una nueva pieza, pero no encontré
> si simplemente quiero vender ese material y que aparezca como efectivo en el flujo de caja."

Antes, un lote solo tenía salida, merma o ajuste, y ninguno llevaba dinero.

## Decisión D-85
La pregunta sobre cómo registrarlo no tuvo respuesta. Se aplicó lo recomendado; si el dueño prefiere otra cosa, se
cambia:
- **Se registra como una venta.** Así entra sola a la caja, el flujo, la ganancia y los créditos, y se puede anular,
  devolver o facturar como cualquier venta.
- **Se elige el cliente**, como en toda venta.

## Cómo se usa
Más › Materiales › tocar el lote › **Vender material**.
1. Se elige el **cliente**.
2. Se escriben los **gramos que vendes**. No pueden pasar de lo que queda en el lote.
3. Se escribe el **precio por gramo**. Si el material tiene precio de referencia, aparece lleno con
   `precio del gramo fino × ley / 1000` (320.000 × 750 / 1000 = 240.000) y se puede cambiar.
4. **La cuenta queda a la vista:** `4 g × $ 250.000 por gramo = $ 1.000.000`. Debajo aparecen el total a cobrar, el
   costo de esos gramos (la parte del costo del lote) y la ganancia.
5. Se elige la **forma de pago**:
   - **Efectivo**: entra a la caja como efectivo.
   - **Tarjeta / Transferencia**: entra a la caja en esa línea.
   - **A crédito**: lleva un abono inicial opcional, con su medio. El resto queda por cobrar en Créditos.
6. **Registrar venta**:
   - los gramos salen del lote, con el motivo «Venta de material · cliente» en el historial;
   - si se vende todo, el lote queda agotado;
   - se abre la venta, desde donde se puede generar la factura.

## Qué pasa después
- **Anular la venta:** el dinero sale de la caja como devolución, igual que en cualquier venta, y **los gramos
  vuelven al lote**.
- **Devolver la venta:** también devuelve los gramos al lote.
- **Permisos:** vender material lo pueden hacer el dueño y el administrador, porque los gramos salen de un lote.
  Es el mismo permiso que pide una salida de material. Un vendedor no puede.

## Por dentro
- La venta lleva un ítem sin producto del inventario: «Oro 18k · 4 g (ORO-0001)». El precio es gramos × precio por
  gramo y el costo es la parte proporcional del costo del lote.
- El ítem guarda `lote: { loteId, materialId, codigo, peso, ley, precioGramo }`. Es un campo nuevo opcional del
  ítem: las ventas anteriores no cambian y no hubo migración.
- El movimiento de salida del lote apunta a la venta: `destino: { tipo: 'venta', id }`.
- Al anular o devolver, se agrega una entrada con el mismo destino.
- Todo se guarda en una sola transacción.
- Reglas nuevas en `materials-rules.js`: `precioGramoSugerido`, `itemDeVentaMaterial`, `salidaPorVenta` y
  `devolverMaterialVendido`. La operación es `venderMaterial` en `operations/sales.js`.

## Capturas
Ejemplo: lote ORO-0001, 10 g de 18 k que costaron $ 2.000.000, comprado en noviembre. Se venden 4 g a $ 250.000 por
gramo.
- `1-lote-con-vender.png`: el lote con el botón «Vender material».
- `2-vender-cuenta.png`: cliente, gramos, precio por gramo y la cuenta: total $ 1.000.000, costo $ 800.000 y
  ganancia $ 200.000.
- `3-forma-de-pago-credito.png`: a crédito, con abono inicial opcional.
- `4-venta-registrada.png`: la venta abierta y el aviso «Quedan 6 g en el lote».
- `5-caja-del-dia.png`: la caja del día con $ 1.000.000 en efectivo.

## Pruebas
- Unitarias: 231/231, con 5 nuevas en `tests/business/venta-material.test.js`.
- Navegador: suite nueva `venta-material` 10/10 (V1–V10):
  - precio sugerido y la cuenta a la vista;
  - validaciones: cliente, gramos, máximo del lote y precio;
  - venta en efectivo con el dinero en la caja y los gramos fuera del lote;
  - tarjeta, y crédito con abono inicial;
  - permiso del vendedor;
  - anular y devolver devuelven los gramos;
  - lote agotado;
  - persistencia tras recargar y respaldo.
- Prueba de las pruebas: se quitó la devolución de gramos al anular y V6–V9 fallaron; luego se restauró.
- Las 22 suites de navegador en verde (las 21 anteriores sin cambios, más `venta-material`).
- Actualización real desde la 2.1.1 instalada, en la misma dirección y con el service worker. Los datos incluían una
  venta, un lote con merma y gastos en efectivo y tarjeta:
  - datos idénticos;
  - base IndexedDB en 4 (sin migración);
  - historial íntegro y respaldo válido;
  - 0 errores;
  - sobre esos datos se vendieron 3 g del lote: $ 720.000 y quedaron 6,5 g.

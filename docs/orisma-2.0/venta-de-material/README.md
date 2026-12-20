# Venta de material · pedido del dueño (2.1.2)

Rama `claude/venta-de-material`. Sale de la 2.1.1 instalada.

## Qué pidió el dueño
> "Revisé el apartado de material: ahí aparece para fundir material o mandar hacer una nueva pieza, pero no encontré
> si simplemente quiero vender ese material y que aparezca como efectivo en el flujo de caja."

Y luego aclaró:
> "El material se vende a los mismos proveedores, no a los clientes."

Y sobre si el proveedor puede pagar después:
> "Sí, puede que demore, para que quede pendiente."

Antes, un lote solo tenía salida, merma o ajuste, y ninguno llevaba dinero.

## Decisión D-85
- **El comprador es un proveedor** (decisión del dueño). Se escoge de la lista de Proveedores; los eliminados no
  aparecen.
- **Se registra como una venta a nombre del proveedor.** Así entra sola a la caja, el flujo y la ganancia, y se
  puede anular, devolver o facturar como cualquier venta. No tiene cliente, así que no aparece en el historial ni en
  las deudas de ningún cliente.
- **El proveedor paga en el momento o después** (decisión del dueño):
  - en efectivo o con tarjeta / transferencia, y el dinero entra a la caja;
  - o **«Paga después»**, con un pago opcional en el momento. Lo que falta queda **por cobrar al proveedor**.
- **Lo que deben los proveedores va aparte de los créditos de clientes.**
  - En el Flujo, «Por cobrar» suma una línea «Proveedores (material vendido)».
  - El total por cobrar de clientes, que aparece en Inicio, Clientes y Créditos, no cambia.
  - Se cobra desde la ficha del proveedor.

## Cómo se usa
Más › Materiales › tocar el lote › **Vender material**.
1. Se elige el **proveedor al que le vendes**.
2. Se escriben los **gramos que vendes**. No pueden pasar de lo que queda en el lote.
3. Se escribe el **precio por gramo**. Si el material tiene precio de referencia, aparece lleno con
   `precio del gramo fino × ley / 1000` (320.000 × 750 / 1000 = 240.000) y se puede cambiar.
4. **La cuenta queda a la vista:** `4 g × $ 250.000 por gramo = $ 1.000.000`. Debajo aparecen el total a cobrar, el
   costo de esos gramos (la parte del costo del lote) y la ganancia.
5. **¿Cómo te paga?**
   - **Efectivo**: entra a la caja como efectivo.
   - **Tarjeta / Transferencia**: entra a la caja en esa línea.
   - **Paga después**: aparece «Te paga algo ahora · opcional», con su medio, y la línea «Queda pendiente: $ …».
6. **Registrar venta**:
   - los gramos salen del lote, con el motivo «Venta de material · proveedor» en el historial;
   - si se vende todo, el lote queda agotado;
   - se abre la venta, desde donde se puede generar la factura.

Si no hay proveedores, avisa que primero se registre uno en Más › Proveedores.

## Cobrar lo pendiente
- En Más › Proveedores › Proveedores, la fila del proveedor dice «Te debe $ … por material».
- Su ficha tiene la sección **«Material que le vendiste»**: el total que te debe y cada venta («Te debe $ …» o
  «Pagado»).
- Al tocar una venta pendiente se abre «Registrar abono»: monto, medio y fecha. Es el mismo cobro que usan las
  ventas a crédito. El dinero entra a la caja ese día por el medio elegido.
- Al tocar una venta pagada se abre la venta.

## Qué pasa después
- **Anular la venta:** el dinero sale de la caja como devolución, igual que en cualquier venta, y **los gramos
  vuelven al lote**.
- **Devolver la venta:** también devuelve los gramos al lote.
- **Permisos:** vender material lo pueden hacer el dueño y el administrador, porque los gramos salen de un lote.
  Es el mismo permiso que pide una salida de material. Un vendedor no puede.

## Por dentro
- La venta guarda `proveedorId` (campo nuevo opcional) y el nombre del proveedor donde va el del cliente.
  `clienteId` queda vacío.
- «Paga después» es la venta a crédito de siempre (`fiado` con sus abonos).
- `payments.js` agrega:
  - `esVentaAProveedor`;
  - `porCobrarProveedores`, en total o por proveedor.
- `totalPorCobrar` ahora cuenta solo lo de clientes. Las ventas anteriores no tienen `proveedorId`, así que su
  resultado no cambia.
- Lleva un ítem sin producto del inventario: «Oro 18k · 4 g (ORO-0001)». El precio es gramos × precio por gramo y
  el costo es la parte proporcional del costo del lote.
- El ítem guarda `lote: { loteId, materialId, codigo, peso, ley, precioGramo }`. Es otro campo nuevo opcional: las
  ventas anteriores no cambian y no hubo migración.
- El movimiento de salida del lote apunta a la venta: `destino: { tipo: 'venta', id }`.
- Al anular o devolver, se agrega una entrada con el mismo destino.
- Todo se guarda en una sola transacción.
- Reglas nuevas en `materials-rules.js`: `precioGramoSugerido`, `itemDeVentaMaterial`, `salidaPorVenta` y
  `devolverMaterialVendido`. La operación es `venderMaterial` en `operations/sales.js`.

## Capturas
Ejemplo: lote ORO-0001, 10 g de 18 k que costaron $ 2.000.000, comprado en noviembre. Se venden 4 g a $ 250.000 por
gramo a «Fundidora Andes», que paga $ 200.000 ahora y el resto después.
- `1-lote-con-vender.png`: el lote con el botón «Vender material».
- `2-vender-cuenta.png`: proveedor, gramos, precio por gramo y la cuenta: total $ 1.000.000, costo $ 800.000 y
  ganancia $ 200.000.
- `3-paga-despues.png`: «Paga después» con $ 200.000 ahora; queda pendiente $ 800.000.
- `4-venta-registrada.png`: la venta abierta a nombre del proveedor.
- `5-proveedor-te-debe.png`: la ficha del proveedor: «Te debe $ 800.000» y la venta pendiente.
- `6-flujo-por-cobrar.png`: «Por cobrar» del Flujo, con la línea de proveedores aparte.
- `7-caja-del-dia.png`: la caja del día, con los $ 200.000 que entraron.

## Pruebas
- Unitarias: 232/232, con 6 nuevas en `tests/business/venta-material.test.js`.
- Navegador: suite nueva `venta-material` 11/11:
  - V1: precio sugerido y la cuenta a la vista;
  - V2: validaciones de proveedor (los eliminados no aparecen), gramos, máximo del lote y precio;
  - V3: venta en efectivo a un proveedor; el dinero entra a la caja y los gramos salen del lote;
  - V4: tarjeta / transferencia. Sin proveedor, con uno eliminado, con un cliente en su lugar o con otra forma de
    pago, no se vende. La venta no queda en ningún cliente;
  - V4b, «Paga después»:
    - pago opcional y la línea de lo pendiente;
    - en la caja entra solo lo pagado;
    - el Flujo muestra la línea de proveedores aparte, y los créditos de clientes siguen en 0;
    - la lista y la ficha del proveedor muestran lo que te debe;
    - el resto se cobra con tarjeta desde la ficha y queda en 0;
  - V5: permiso del vendedor;
  - V6–V7: anular y devolver devuelven los gramos;
  - V8: lote agotado;
  - V9: persistencia tras recargar y respaldo;
  - V10: sin errores.
- Pruebas de las pruebas, cada una restaurada después:
  - se quitó la devolución de gramos al anular, y V6–V9 fallaron;
  - se permitió otra forma de pago, y V4 falló;
  - se mezcló lo que deben los proveedores con los créditos de clientes, y V4b falló.
- Las 22 suites de navegador en verde. `modelo-v2` compara las cifras antes y después de la migración: ahora omite
  la clave nueva `porProveedores` cuando vale 0, como ya hacía con `transferencia` y `metal`.
- Actualización real desde la 2.1.1 instalada, en la misma dirección y con el service worker. Los datos incluían una
  venta, un lote con merma, gastos en efectivo y tarjeta y un proveedor:
  - datos idénticos;
  - base IndexedDB en 4 (sin migración);
  - historial íntegro y respaldo válido;
  - 0 errores.
- Sobre esos mismos datos se le vendieron 3 g al proveedor por $ 720.000, con «Paga después» y $ 120.000 en el
  momento:
  - quedó debiendo $ 600.000, y los créditos de clientes siguieron en $ 0;
  - se le cobraron los $ 600.000 con tarjeta y la deuda quedó en $ 0;
  - quedaron 6,5 g en el lote.

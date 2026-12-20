# Venta de material · pedido del dueño (2.1.2)

Rama `claude/venta-de-material`. Sale de la 2.1.1 instalada.

## Qué pidió el dueño
> "Revisé el apartado de material: ahí aparece para fundir material o mandar hacer una nueva pieza, pero no encontré
> si simplemente quiero vender ese material y que aparezca como efectivo en el flujo de caja."

Y luego aclaró:
> "El material se vende a los mismos proveedores, no a los clientes."

Antes, un lote solo tenía salida, merma o ajuste, y ninguno llevaba dinero.

## Decisión D-85
- **El comprador es un proveedor** (decisión del dueño). Se escoge de la lista de Proveedores; los eliminados no
  aparecen.
- **Se registra como una venta a nombre del proveedor.** Así entra sola a la caja, el flujo y la ganancia, y se
  puede anular, devolver o facturar como cualquier venta. No tiene cliente, así que no aparece en el historial ni en
  las deudas de ningún cliente.
- **El proveedor paga en el momento:** en efectivo o con tarjeta / transferencia. No hay venta a crédito, porque los
  créditos de la app son de clientes.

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
6. **Registrar venta**:
   - los gramos salen del lote, con el motivo «Venta de material · proveedor» en el historial;
   - si se vende todo, el lote queda agotado;
   - se abre la venta, desde donde se puede generar la factura.

Si no hay proveedores, avisa que primero se registre uno en Más › Proveedores.

## Qué pasa después
- **Anular la venta:** el dinero sale de la caja como devolución, igual que en cualquier venta, y **los gramos
  vuelven al lote**.
- **Devolver la venta:** también devuelve los gramos al lote.
- **Permisos:** vender material lo pueden hacer el dueño y el administrador, porque los gramos salen de un lote.
  Es el mismo permiso que pide una salida de material. Un vendedor no puede.

## Por dentro
- La venta guarda `proveedorId` (campo nuevo opcional) y el nombre del proveedor donde va el del cliente.
  `clienteId` queda vacío.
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
gramo a «Fundidora Andes».
- `1-lote-con-vender.png`: el lote con el botón «Vender material».
- `2-vender-cuenta.png`: proveedor, gramos, precio por gramo y la cuenta: total $ 1.000.000, costo $ 800.000 y
  ganancia $ 200.000.
- `3-venta-registrada.png`: la venta abierta a nombre del proveedor y el aviso «Quedan 6 g en el lote».
- `4-caja-del-dia.png`: la caja del día con $ 1.000.000 en efectivo.

## Pruebas
- Unitarias: 231/231, con 5 nuevas en `tests/business/venta-material.test.js`.
- Navegador: suite nueva `venta-material` 10/10 (V1–V10):
  - precio sugerido y la cuenta a la vista;
  - validaciones: proveedor (los eliminados no aparecen), gramos, máximo del lote y precio;
  - venta en efectivo a un proveedor, con el dinero en la caja y los gramos fuera del lote;
  - tarjeta / transferencia;
  - sin crédito, sin proveedor, con un proveedor eliminado o con un cliente en lugar de proveedor: no se vende;
  - la venta no queda en ningún cliente;
  - permiso del vendedor;
  - anular y devolver devuelven los gramos;
  - lote agotado;
  - persistencia tras recargar y respaldo.
- Pruebas de las pruebas, cada una restaurada después:
  - se quitó la devolución de gramos al anular, y V6–V9 fallaron;
  - se permitió vender a crédito, y V4 falló.
- Las 22 suites de navegador en verde (las 21 anteriores sin cambios, más `venta-material`).
- Actualización real desde la 2.1.1 instalada, en la misma dirección y con el service worker. Los datos incluían una
  venta, un lote con merma, gastos en efectivo y tarjeta y un proveedor:
  - datos idénticos;
  - base IndexedDB en 4 (sin migración);
  - historial íntegro y respaldo válido;
  - 0 errores;
  - sobre esos datos se le vendieron 3 g del lote al proveedor: $ 720.000, y quedaron 6,5 g.

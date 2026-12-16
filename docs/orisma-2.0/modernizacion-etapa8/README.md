# Modernización · Etapa 8 · Pruebas y estabilización (2.1.0)

Rama `claude/modernizacion-etapa8`. **Sin instalar** en la dirección principal: el dueño decidió instalar todo junto
(Etapas 7 y 8) cuando apruebe.

## 1. Decisiones del dueño
- **D-50 · Pruebas automáticas en GitHub:** aún no. Se siguen corriendo aquí antes de cada instalación.
- **D-80 · Nombre de la versión estable:** 2.1.0.
- **D-81 · Gastos:** el monto debe ser mayor que 0 (al crear y al corregir).
- **D-82 · Anticipos:** entre 0 y el total del pedido, encargo o apartado.
- **D-83 · Precio en el carrito:** no negativo (0 sí, para regalos).

Los registros guardados antes no se tocan; las reglas nuevas solo revisan lo que se escribe desde ahora.

## 2. Día completo con cifras calculadas a mano (prueba `etapa8`, casos I1–I8)
Datos de partida: un collar con costo 40.000, precio 90.000 y 10 unidades; una clienta (Laura). Todo el mismo día.

| # | Operación | Efecto esperado |
|---|---|---|
| 1 | Venta de contado, 1 collar, efectivo | +90.000 efectivo; existencias 9 |
| 2 | Venta a crédito, 2 collares (180.000), abono inicial 50.000 en efectivo | +50.000 efectivo; deuda 130.000; existencias 7 |
| 3 | Abono de 30.000 por transferencia a la venta 2 | +30.000 transferencia; deuda 100.000 |
| 4 | Devolución de 1 collar de la venta 2 (90.000) | Baja la deuda primero: deuda 10.000; nada sale de la caja; existencias 8 |
| 5 | Devolución del collar de la venta 1 (90.000, contado) | Sale 90.000 en efectivo (gasto «devolución»); existencias 9 |
| 6 | Gasto de publicidad 15.000 en efectivo | Sale 15.000 |
| 7 | Pedido de 1 collar con anticipo de 20.000 en efectivo | +20.000 efectivo |
| 8 | Compra al proveedor: 4 collares a 20.000 (80.000), pago 30.000 en efectivo, recibida | Sale 30.000; existencias 13; por pagar 50.000 |

**Resultado esperado y comprobado:**
- **Existencias:** 10 − 1 − 2 + 1 + 1 + 4 = **13**.
- **Deuda de Laura:** 180.000 − 50.000 − 30.000 − 90.000 = **10.000**.
- **Entradas a la caja:**
  - efectivo 90.000 + 50.000 + 20.000 = **160.000**;
  - transferencia **30.000**;
  - total **190.000**.
- **Salidas de la caja:**
  - devolución 90.000 + publicidad 15.000 + proveedor 30.000 = **135.000**;
  - por tipo: compras 30.000, devoluciones 90.000, otros 15.000.
- **Ganancia del mes:**
  - queda vendido 1 collar: 90.000 − 40.000 = 50.000 de utilidad bruta;
  - menos 15.000 de gastos operativos = **35.000**;
  - la compra (30.000) va aparte y no es gasto operativo.
- **Por pagar al proveedor:** 80.000 − 30.000 = **50.000**; la compra quedó recibida.
- Las pantallas de Caja, Clientes e Inventario muestran esas mismas cifras.
- Al recargar, todo queda igual y el historial de cambios está íntegro.

## 3. Lo que se probó
| Tipo | Dónde | Resultado |
|---|---|---|
| Unitarias | `npm test` (nuevo `validacion-etapa8.test.js`) | 226/226 |
| Navegador | 21 suites (`npm run test:e2e`, ahora con `etapa7` y `etapa8`) | Todas en verde; `reglas` 46/46 tras ajustar el caso del gasto negativo a D-81 |
| Integración entre módulos | `etapa8` I1–I8 (§2) más las suites `integral`, `funciones` y `modulos` | En verde |
| Completas (todas las pantallas) | `interfaz` (55 pantallas en 4 tamaños) y las demás suites | En verde |
| Migración | `migracion`, `modelo-v2` y la actualización real desde la versión instalada (§5) | En verde |
| Restauración | `etapa8` R1–R5: respaldo cifrado restaurado en un teléfono vacío, los 10 tipos de registro idénticos; frase equivocada, respaldo alterado y archivo que no es respaldo se rechazan sin cambiar nada; el teléfono restaurado sigue trabajando | En verde |
| Seguridad | `seguridad`, y en `etapa8`: texto peligroso en un nombre (no se ejecuta), error interno sin detalles técnicos | En verde |
| Sin conexión | `etapa8` O1: con la app instalada y sin red, abre, vende y la venta sigue ahí al volver a abrir; además `instalacion` y `nucleo` | En verde |
| Rendimiento | `node tests/rendimiento/rendimiento.cjs 20000` | 20.000 ventas: carga 0,9 s; pantallas ≤ 47 ms; búsqueda < 20 ms; 0 errores |
| Validación de datos | `etapa8` V1–V5: entradas imposibles, doble toque (se guarda una vez), fallo del almacenamiento (nada a medias) | En verde |

**Prueba de las pruebas (mutación):**
- Se quitaron a propósito las tres validaciones nuevas.
- `etapa8` falló en V1 (9 entradas imposibles guardadas) y en V1c (sin aviso junto al campo).
- 3 pruebas unitarias fallaron.
- Se restauró el código y se volvió a comprobar.

## 4. Lo que se encontró y se corrigió
La batería nueva encontró entradas que se guardaban sin sentido. Se corrigieron con aprobación del dueño:

| Hallazgo | Antes | Ahora |
|---|---|---|
| Gasto con monto negativo, 0, vacío o texto | Se guardaba; un gasto negativo **sumaba** a la caja | Aviso junto al campo: «El monto debe ser mayor que 0.» |
| Anticipo negativo o mayor que el total del pedido | Se guardaba y entraba así a la caja | «El anticipo no puede ser negativo.» / «… no puede pasar del total del pedido.» |
| Precio negativo en el carrito | Venta con total negativo (restaba caja y ganancia) | «El precio no puede ser negativo.» (0 sigue permitido) |
| Cantidad 0 o negativa, descuento de más de 100 % (solo fuera de la pantalla) | Se guardaba | Se rechaza (protección; la pantalla ya no lo permitía) |

**Comportamiento que se conserva a propósito:**
- Un abono mayor que la deuda registra solo lo que se debe, igual que la app original.
- Un descuento en dinero mayor que la suma queda en la suma.

## 5. Actualización real
Se comprobó desde la versión instalada (2.1.0-alfa.5, `main`) a la 2.1.0, con datos ficticios: clientes, ventas,
gastos, pedidos, metales y lotes.
- Los datos quedaron idénticos.
- La base IndexedDB sigue en la versión 4 (no hace falta migrar).
- Los registros están sellados y el historial está íntegro.
- Hubo 0 errores.
- Sobre esos mismos datos se comprobaron: identificador UUID, pesada con la gramera simulada, envío de
  sincronización y respaldo.

## 6. Riesgos y límites que siguen
- Las pruebas usan Chromium de computador imitando un teléfono. En el teléfono real conviene una revisión del
  dueño después de instalar.
- Los límites de la Etapa 7 siguen igual: conflictos sin pantalla, folios sin conexión y relojes de los teléfonos.
- **El PIN protege del uso casual, no de quien tenga el teléfono desbloqueado y las herramientas de desarrollo.**
  La base local no está cifrada (D-22); los respaldos cifrados sí.

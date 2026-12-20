# Orisma 2.0 · Seguimiento del proyecto

**Referencia original:** app "Cuentas", commit `9300dfa` del repositorio (equivale al ZIP de referencia;
el dueño autorizó usar esta versión). Se conserva intacta en el historial de git:
`git archive 9300dfa | tar -x -C <carpeta>` la recupera completa.

| Etapa | Nombre | Estado | Entregable |
|---|---|---|---|
| 1 | Auditoría funcional y técnica | Aprobada (2026-11-19) | `etapa-1/` |
| 2 | Diseño de arquitectura | Aprobada (2026-11-19) | `etapa-2/` |
| 3 | Diseño de interfaz y experiencia de uso | Aprobada (2026-11-19) | `etapa-3/` |
| 4 | Construcción del núcleo | Aprobada (2026-11-19) | `etapa-4/` + código en la raíz |
| 5 | Sistema de datos y almacenamiento | Aprobada (2026-11-19) | `etapa-5/` + `src/data/` |
| 6 | Motor de reglas comerciales | Aprobada (2026-11-19) | `etapa-6/` + `src/business/` |
| 7 | Reconstrucción de módulos | Aprobada (2026-11-20) | `etapa-7/` + `src/features/`, `src/operations/`, `src/services/` |
| 8 | Integración y seguridad | Aprobada (2026-11-20) | `etapa-8/` |
| 9 | Optimización y migración | Aprobada (2026-11-20) | `etapa-9/` |
| 10 | Pruebas integrales y estabilización | Aprobada (2026-11-20) | `etapa-10/` |

## Decisiones pendientes del dueño

Las nueve preguntas de `etapa-1/02-reglas-comerciales.md` §15. Hasta que se respondan, Orisma 2.0 conserva el
comportamiento actual en todos esos puntos. Desde la Etapa 6 cada una está aislada en una función (`etapa-6/01-motor-de-reglas.md` §2).

## Datos confirmados por el dueño

- 2026-11-20: bloqueo con PIN opcional, apagado por defecto, que se puede quitar desde la pantalla de bloqueo escribiendo QUITAR PIN (sin borrar datos).
- La app se publica en `breinermontejo27-bit.github.io/Cuenta`. Orisma 2.0 se publicará en el mismo dominio, así que la migración podrá leer los datos actuales de `localStorage` directamente.

## Decisiones visuales pendientes

V1–V4 en `etapa-3/01-sistema-de-diseno.md` §11. Mientras no se respondan, la app instalada conserva el nombre "Cuentas" y los íconos actuales.

## Trabajo previo a este plan

Antes de recibir el documento maestro se hizo una división del `index.html` en módulos (`css/`, `js/`,
commit `1480bd7`, con comportamiento idéntico verificado en 53 pantallas). No forma parte de las etapas.
Decisión de la Etapa 2 (A9): no se usa como base; se reemplaza en la Etapa 4 y queda en el historial.

## Registro

| Fecha | Etapa | Hecho |
|---|---|---|
| 2026-11-19 | 1 | Auditoría completa: 4 documentos, 20 pruebas de ejecución, recorrido de 53 pantallas, medición de rendimiento. |
| 2026-11-19 | 2 | Arquitectura: documento maestro, estructura definitiva (87 archivos en `src/`), trazabilidad 98/98 funciones y 92/92 reglas, prueba de viabilidad de IndexedDB. |
| 2026-11-19 | 3 | Sistema de diseño, 16 pantallas prototipadas, 25 capturas; contraste 38/38 AA, sin errores ni desbordes. |
| 2026-11-19 | 4 | Núcleo: app base navegable en teléfono y computador, sin conexión y con actualización controlada; 29/29 pruebas de núcleo y 25/25 de extremo a extremo. Se eliminan `css/` y `js/` (A9). |
| 2026-11-19 | 5 | Datos: IndexedDB con transacciones, imágenes aparte, importación verificada registro por registro sin tocar localStorage, respaldos compatibles en ambos sentidos con la app original; 43/43 pruebas, 17/17 de datos y 25/25 de núcleo en navegador. |
| 2026-11-19 | 6 | Motor de reglas: 101 funciones puras; iguales a la versión original en 400+400 conjuntos aleatorios (oráculo literal) y 46 operaciones reales en la app original; 14/14 mutaciones detectadas; 69/69 pruebas. |
| 2026-11-19 | 7 | Módulos reconstruidos (55 archivos nuevos): 9/9 escenarios con datos idénticos a la versión original operando ambas apps; 69/69, 25/25, 17/17 y 46/46 pruebas; recorrido sin errores en teléfono y computador. |
| 2026-11-20 | 8 | Integración y seguridad: arranque integrado, PIN opcional, registro de errores persistente, saneo de ajustes dañados, D4-23 corregido; 31/31 pruebas de seguridad, 75/75 unitarias y todas las anteriores iguales. |
| 2026-11-20 | 9 | Optimización y migración: listas 10–20 veces más rápidas que la original con 5.000 ventas; paso real desde la app instalada comprobado; aviso y "traer de nuevo" si la versión anterior cambia; limpieza de imágenes sin uso; plan de publicación y de vuelta atrás. 13/13 de migración, 77/77 unitarias y todas las anteriores iguales. |
| 2026-11-20 | 10 | Pruebas integrales: 111/111 funciones con prueba ejecutada; reportes, búsquedas y mensajes idénticos a la original pantalla contra pantalla; estrés de 600 operaciones; 3 rondas completas sin fallos; copia de prueba para el teléfono. Versión 2.0.0-rc.1, lista para publicar con autorización. |
| 2026-11-20 | 10 | El dueño aprueba la Etapa 10 y autoriza la copia de prueba. Solicitud de cambios #2 (rama `claude/copia-de-prueba`): agrega solo `prueba/` a `main`; la app actual no cambia. Pendiente: que el dueño la una y pruebe en su teléfono. La publicación definitiva de Orisma requiere otra autorización. |
| 2026-11-21 | Ajuste visual | Estilo 1 y factura A aprobados por el dueño y aplicados (rama `claude/orisma-ajuste-visual`, 2.0.0-rc.2): Inicio, navegación de 5 destinos, listas, detalles, reportes, formularios y factura como hoja. Se corrigió la impresión (salía en blanco). Reglas, cálculos y datos sin cambios: todas las pruebas, incluidas las comparaciones con la original, pasan. Informe en `ajuste-visual/`. |
| 2026-11-21 | Ajuste visual | Solicitud de cambios #3 (rama `claude/copia-de-prueba-rc2`): actualiza solo `prueba/` a la 2.0.0-rc.2. Corrige además el aviso falso de "versión nueva" en la primera instalación. Pendiente: que el dueño la una y revise en su teléfono. |
| 2026-11-21 | Ajuste visual | Dos ajustes autorizados por el dueño (2.0.0-rc.3): producto nuevo con 0 unidades (no se vende sin stock; casilla "Es un servicio") y forma de pago visible en el detalle de pedidos y encargos. Todas las pruebas pasan (24/24 funciones; comparaciones con la original idénticas). |
| 2026-11-21 | Ajuste visual | El dueño unió la #3 (copia 2.0.0-rc.2). Solicitud de cambios #4 (rama `claude/copia-de-prueba-rc3`): actualiza solo `prueba/` a la 2.0.0-rc.3. |
| 2026-11-21 | Instalación | El dueño autoriza instalar. La prueba del escenario real encontró un aviso falso de "versión nueva" y un caché viejo que reaparecía; corregidos en la 2.0.0-rc.4 con una prueba nueva (instalación 9/9). Toda la batería pasa. Solicitud de instalación preparada (rama `claude/instalar-orisma`). |
| 2026-11-21 | Instalación | Solicitud de cambios #5 (rama `claude/instalar-orisma`): instala Orisma 2.0.0-rc.4 en la dirección principal. Escenario real comprobado 9/9 contra el `main` actual. Pendiente: respaldo del dueño y unión. |
| 2026-11-27 | Actualización contable | Rama `claude/estado-resultados` (2.0.0-rc.5): la compra desde el producto se registra como compra de inventario (ya no resta utilidad), con forma de pago; botón "Estado de resultados" en Reportes › Resumen con comparación mensual, PDF, compartir e impresión. Registros antiguos detectados, sin modificar (requiere autorización). Toda la batería pasa, más 13 unitarias y 16 de navegador nuevas. Informe en `actualizacion-contable/`. Sin unir a `main`. |
| 2026-11-27 | Instalación | Autorizada por el dueño. Solicitud #6 (rama `claude/instalar-rc5`, 13 archivos de la app) unida a `main`: Orisma 2.0.0-rc.5 publicada en la dirección principal (GitHub Pages correcto). Actualización desde la rc.4 probada: aviso de versión nueva y datos intactos. `prueba/` sin cambios. |
| 2026-12-02 | Inventario paso 1 | Autorizado por el dueño. Rama `claude/inventario-conservar-campos` (2.0.0-rc.6): editar un producto conserva los campos que el formulario no maneja (R1 de la auditoría). Toda la batería pasa, comparaciones con la original idénticas; 12 unitarias y 8 de navegador nuevas. Sin unir a `main`. Informe en `inventario-paso-1/`. |
| 2026-12-02 | Inventario paso 2 | Autorizado por el dueño. Rama `claude/inventario-joyeria` (2.0.0-rc.7, incluye el paso 1): sección opcional "Datos de joyería" (tipo, material, quilataje, ley, peso, talla, longitud, dimensiones), solo descriptiva. Toda la batería pasa; comparaciones con la original idénticas. Sin unir a `main`. Informe en `inventario-paso-2/`. |
| 2026-12-02 | Ficha técnica | Autorizado por el dueño. Rama `claude/ficha-tecnica-joyeria` (2.0.0-rc.8): "Es una joya" con características técnicas (declarado/verificado separados, campos según el tipo), copia en la venta al vender y "Ficha técnica y constancia de garantía" (ver, imprimir, PDF, compartir); garantía en Ajustes, vacía por defecto. Toda la batería pasa (ficha 18/18). Sin unir a `main`. Informe en `ficha-tecnica/`. |
| 2026-12-03 | Instalación | Autorizado por el dueño. Solicitud #7 (rama `claude/instalar-rc8`, solo archivos de la app) unida a `main`: Orisma 2.0.0-rc.8 publicada en la dirección principal (GitHub Pages correcto). Actualización desde la rc.5 probada con datos: aviso de versión nueva, datos idénticos. `prueba/` sin cambios. |
| 2026-12-08 | Créditos | Pedido del dueño. Rama `claude/creditos-abonos` (2.0.0-rc.9): botón "Registrar abono" visible (venta, factura, deuda del cliente), monto vacío con "Usar el saldo completo", y corregir o eliminar abonos de ventas a crédito. Toda la batería pasa (créditos 16/16). Sin unir a `main`. Informe en `creditos-abonos/`. |
| 2026-12-08 | Instalación | Autorizado por el dueño. Solicitud #9 (rama `claude/instalar-rc9`, solo archivos de la app) unida a `main`: Orisma 2.0.0-rc.9 publicada en la dirección principal (GitHub Pages correcto). Actualización desde la rc.8 probada con datos, incluida la corrección de un abono completo registrado por error. |
| 2026-12-11 | Pedidos | Autorizado por el dueño. Rama `claude/pedidos-ajustes` (2.0.0-rc.10): saldo de pendientes con descuento (e impuesto), devolución al cancelar que sale de la caja sin restar ganancia, y "Generar factura" al entregar. Toda la batería pasa (pedidos 9/9); desviaciones frente a la original documentadas en las pruebas. Sin unir a `main`. Informe en `pedidos-ajustes/`. |
| 2026-12-12 | Instalación | Autorizado por el dueño. Solicitud #10 (rama `claude/instalar-rc10`, solo archivos de la app) unida a `main`: Orisma 2.0.0-rc.10 publicada en la dirección principal. Actualización desde la rc.9 probada con datos (pedido con descuento, entrega y devoluciones). |
| 2026-12-14 | Modernización | Etapas 0 y 1 (auditoría y diseño, solo documentos `docs/00` a `12`). Autorizado por el dueño: retiro de `/prueba/` (2.0.0-rc.11, solicitud #11 unida a `main`). |
| 2026-12-14 | Modernización | Etapa 2 (rama `claude/modernizacion-etapa2`, 2.1.0-alfa.1): modelo de datos v2 con migración verificada y vuelta atrás. Etapa 3 (rama `claude/modernizacion-etapa3`, 2.1.0-alfa.2): respaldo con huella y frase, copias automáticas, historial de cambios, borrado lógico, permisos y anulación con historial. Unitarias 157/157; 16 suites e2e con 310/310 casos. |
| 2026-12-14 | Instalación | Autorizado por el dueño ("instalamos todo al final"). Solicitud #12 (rama `claude/instalar-etapas-2-3`, solo archivos de la app) unida a `main`: Orisma 2.1.0-alfa.2 publicada en la dirección principal (GitHub Pages correcto). Actualización real desde la rc.11 con datos: aviso de versión nueva, base v3, datos idénticos, funciones nuevas comprobadas sobre los datos migrados. |
| 2026-12-15 | Modernización | Etapa 4 (rama `claude/modernizacion-etapa4`, 2.1.0-alfa.3):
- consultas sin `coleccion()` ni servicios en las pantallas;
- devolución de venta total o parcial;
- D4-03 y D4-07 aplicados (D4-05 sin cambio, por decisión del dueño);
- código del producto con búsqueda;
- historial comercial del cliente.

Unitarias 180/180; 17 suites e2e, 328/328 casos (nueva `etapa4` 17/17); comparaciones con la original iguales (desviaciones decididas documentadas en las pruebas). Sin unir a `main`. |
| 2026-12-15 | Modernización | Etapa 5 (rama `claude/modernizacion-etapa5`, 2.1.0-alfa.4): interfaz medida en 35 pantallas y hojas y 5 formatos. Se corrigieron:
- 68 controles con área de toque menor de 44 px (174 en computador);
- la letra de 11,5 px;
- el desborde a 320 px;
- 2 problemas de contraste, uno de ellos los botones rojos en modo oscuro automático.

También se agregaron el componente `boton()` (25 botones), Enter para guardar en formularios simples y una regla del verificador. Decisiones del dueño: el PDF y la navegación se quedan igual. Unitarias 180/180; 18 suites e2e (nueva `interfaz` 44/44). Sin unir a `main`. |
| 2026-12-15 | Modernización · Etapa 6 (bloque 1) | Materiales y lotes (rama `claude/modernizacion-etapa6`): base IndexedDB v4 y esquema 3, precio de referencia por gramo fino con fecha, compra de material que crea lote + entrada + gasto de compra, salida/merma/ajuste con motivo sin negativos, ley verificada y valoración; Más › Materiales. Corregida la importación de la app anterior con las colecciones nuevas. Unitarias 187/187; 19 suites e2e en verde (nueva `etapa6` 14/14; `interfaz` 44/44 con 40 pantallas). Capturas en `modernizacion-etapa6/`. Sin unir a `main`. |
| 2026-12-15 | Modernización · Etapa 6 | D-42 decidida por el dueño: la app siempre clara (se quita el oscuro automático; página «solo clara»). `interfaz` 49/49 con el caso nuevo «se ve clara», que falla con el CSS anterior; `funciones` G1 ahora exige clara con el teléfono en oscuro (antes exigía oscura), 24/24. |
| 2026-12-15 | Modernización · Etapa 6 (bloque 2a) | Transferencia como medio de pago en todos los cobros, pagos y gastos; línea propia en Caja, Flujo y estado de resultados; solo el efectivo es dinero del cajón (D-61); devoluciones por el medio por el que entró. D-64: se conserva `abonos[]`. Unitarias 193/193; 19 suites e2e en verde (`etapa6` 19/19; `modelo-v2` compara sin las claves nuevas en 0). |
| 2026-12-15 | Modernización · Etapa 6 (bloque 2b) | Pago con oro o plata (D-65): en el pago mixto de ventas y en abonos a créditos; crea un lote «pago de cliente» (costo = valor acordado) y su entrada; la caja no lo suma y lo muestra aparte; anulación y devolución en efectivo; el abono en metal no se corrige ni se borra. Unitarias 200/200; `etapa6` 23/23. Capturas 4–7. |
| 2026-12-15 | Modernización · Etapa 6 (bloque 3) | Proveedores, compras con líneas de producto o material, pago completo, parcial o a crédito (pagos = gastos de compra, D-66), recepción total o parcial (las existencias suben al recibir, D-67; el material crea su lote) y cuentas por pagar; proveedores recuperables. Unitarias 206/206; `etapa6` 29/29. Capturas 8–11. |
| 2026-12-15 | Modernización · Etapa 6 (bloque 4) | Taller en Materiales: fundición y aleación (merma con costo repartido por fino, D-63), órdenes de trabajo (entregar y devolver material, terminar con mano de obra que suma al costo y, si se pagó, sale de la caja; la pieza entra al inventario; cancelar devuelve el material, D-68) e inventario valorizado completo. Unitarias 213/213; `etapa6` 33/33; `interfaz` 49/49 (55 pantallas). Capturas 12–16. |
| 2026-12-15 | Modernización · Etapa 6 (revisión) | El dueño aprueba D-64 y D-66 y pide que un pago a proveedor corregido en Gastos no pueda pasar de lo que falta por pagar: hecho (`revisarEdicionPago`). Unitarias 214/214; `etapa6` 33/33 (P6 lo comprueba; sin el límite, falla). |
| 2026-12-16 | Instalación 2.1.0-alfa.5 | Etapas 4, 5 y 6 publicadas juntas en la dirección principal (solicitud #13, autorizada por el dueño). Actualización real desde la 2.1.0-alfa.2 con datos: datos idénticos, base IndexedDB 3 → 4 (solo almacenes nuevos vacíos), registros sellados, historial íntegro, funciones nuevas comprobadas, 0 errores. Publicación de GitHub Pages terminada con éxito. |
| 2026-12-16 | Modernización · Etapa 7 | Rama `claude/modernizacion-etapa7`, 2.1.0-alfa.6. Decisiones del dueño: nube sin proveedor (D-30), gramera aún no (D-70), varios negocios solo preparado (D-71). Gramera con modo manual y simulador; aislamiento por negocio en operaciones, eliminados y respaldos; sincronización y contrato de la API con servidor simulado; identificadores UUID. Unitarias 223/223; 20 suites e2e en verde (nueva `etapa7` 14/14). Actualización real desde la 2.1.0-alfa.5 instalada, con datos (incluidos metales y lotes): datos idénticos, base IndexedDB sigue en 4 (sin migración), historial íntegro, 0 errores; sobre esos datos se comprobaron id UUID, peso con gramera simulada, envío de sincronización y respaldo. Sin unir a `main`; espera aprobación del dueño. |
| 2026-12-16 | Modernización · Etapa 8 | Rama `claude/modernizacion-etapa8`, **2.1.0**. Decisiones del dueño: instalar Etapas 7 y 8 juntas al aprobar; sin pruebas automáticas en GitHub aún (D-50); versión estable 2.1.0 (D-80); gasto mayor que 0 (D-81); anticipo entre 0 y el total (D-82); precio de venta no negativo (D-83). Batería nueva `etapa8` 22/22: día completo con cifras a mano, restauración en teléfono vacío, respaldo alterado rechazado, sin conexión, validación, doble toque, texto peligroso, fallos. Unitarias 226/226; 21 suites e2e en verde (`reglas` ajustada a D-81); rendimiento con 20.000 ventas: carga 0,9 s y pantallas ≤ 47 ms. Actualización real desde la 2.1.0-alfa.5 instalada, con datos: datos idénticos, base IndexedDB sigue en 4, historial íntegro, 0 errores. Sin unir a `main`; espera aprobación del dueño. |
| 2026-12-16 | Instalación 2.1.0 | Autorizado por el dueño ("Si, instala todo"). Etapas 7 y 8 publicadas juntas en la dirección principal (solicitud #14, solo archivos de la app, idénticos a los probados). Actualización real desde la 2.1.0-alfa.5 comprobada antes con datos. Publicación de GitHub Pages terminada con éxito. Con esto quedan instaladas las 8 etapas de la modernización. |
| 2026-12-19 | Formas de pago (2.1.1) | Pedido del dueño: tarjeta y transferencia son lo mismo (D-61 cambiada, una sola opción) y el pago por intercambio con oro o plata, completo o parcial, como forma de pago propia (D-84: el resto se paga ahora o queda a crédito; el metal no pasa del total). Rama `claude/formas-de-pago`. Unitarias 226/226; 21 suites e2e en verde (`etapa6` 34/34 con T1–T5, M1 y M5 nuevos); prueba de mutación detectada. Actualización real desde la 2.1.0 instalada con datos (incluido un gasto por transferencia): datos idénticos, base 4, 0 errores. Sin unir a `main`; espera autorización del dueño. |
| 2026-12-19 | Formas de pago · cálculo del oro (2.1.1) | Pedido del dueño: en el intercambio se escribe el precio por gramo (lleno con la referencia convertida a la ley) y la cuenta peso × precio queda a la vista; debajo, total de la venta − oro = falta por pagar (o aviso si el oro vale más). Mismos campos en abonos. Unitarias 226/226; 21 suites e2e en verde (`etapa6` 34/34). Sin unir a `main`. |
| 2026-12-19 | Instalación 2.1.1 | Autorizado por el dueño ("Si, instala la 2.1.1"). Formas de pago publicadas en la dirección principal (solicitud #15, solo archivos de la app, idénticos a los probados). Actualización real desde la 2.1.0 repetida con la versión final: datos idénticos, base 4, 0 errores. Publicación de GitHub Pages terminada con éxito. |
| 2026-12-20 | Venta de material (2.1.2) | Pedido del dueño: vender material de un lote y que el dinero aparezca en la caja. «Vender material» en el lote (D-85, se aplicó lo recomendado: como una venta y con cliente): gramos × precio por gramo, efectivo, tarjeta/transferencia o a crédito; los gramos salen del lote y vuelven si se anula o se devuelve. Rama `claude/venta-de-material`. Unitarias 231/231; 22 suites e2e en verde (nueva `venta-material` 10/10); prueba de mutación detectada. Actualización real desde la 2.1.1 instalada con datos: datos idénticos, base 4, historial íntegro, 0 errores. Sin unir a `main`; espera autorización del dueño. |
| 2026-12-20 | Venta de material · a proveedores (2.1.2) | El dueño aclara que el material se vende a los mismos proveedores, no a clientes. Cambiado: se elige el proveedor (sin los eliminados); la venta va a su nombre (`proveedorId`, sin cliente) y se paga en efectivo o tarjeta/transferencia (sin crédito). Unitarias 231/231; `venta-material` 10/10; dos pruebas de mutación detectadas. Sin unir a `main`. |
| 2026-12-20 | Venta de material · paga después (2.1.2) | El dueño pide que el proveedor pueda pagar después y quede pendiente. Agregado «Paga después» (pago opcional ahora); lo pendiente va en «Por cobrar» como línea propia (Proveedores, material vendido), aparte de los créditos de clientes; la ficha y la lista del proveedor muestran lo que te debe y se cobra desde ahí. Unitarias 232/232; `venta-material` 11/11; tres pruebas de mutación detectadas. Sin unir a `main`. |
| 2026-12-20 | Instalación 2.1.2 | Autorizado por el dueño ("Si, instala la 2.1.2"). Venta de material a proveedores publicada en la dirección principal (solicitud #16, solo archivos de la app, idénticos a los probados). Actualización real desde la 2.1.1 repetida sobre el commit de instalación: datos idénticos, base 4, historial íntegro, 0 errores; venta con «paga después» y su cobro comprobados. Publicación de GitHub Pages terminada con éxito. |

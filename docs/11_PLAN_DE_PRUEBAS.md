# 11 · Plan de pruebas (Etapa 1 · propuesta por aprobar)

## 1. Línea base (ejecutada el 2026-12-14, ver `01`)

| Prueba | Resultado |
|---|---|
| Unitarias (`npm test`) | 130/130 |
| Navegador (14 suites, `npm run test:e2e`) | 267/267: núcleo, datos, reglas, módulos, seguridad, migración, integral, funciones, instalación, contable, inventario, ficha, créditos y pedidos |
| Navegador, modernización | `modelo-v2`, `etapa3`, `etapa4`, `etapa6` (materiales y lotes, transferencia, pago con oro o plata, proveedores y compras, taller), `etapa7` (gramera simulada, dos negocios en un dispositivo y dos dispositivos sincronizando con el servidor simulado) e `interfaz` (Etapa 5). `interfaz` recorre 55 pantallas (desde la Etapa 6, con Materiales, Taller, Proveedores y sus hojas) y hojas en teléfono (390 px), teléfono angosto (320 px), tableta (768 px), computador (1280 px) y modo oscuro. Exige en todas: área de toque de 44 px, nombre en cada control, etiqueta en cada campo, nada fuera de la pantalla, contraste AA, letra de 12 px o más fuera de los documentos, hojas como diálogo y 0 errores. Comprueba además que Enter guarda los formularios simples |
| Revisión de arquitectura y lista sin conexión (`npm run verificar`) | Correctas |
| Rendimiento (`npm run rendimiento`) | 5.000 ventas: carga en 0,3 s; pantallas en menos de 30 ms |
| Rendimiento, Etapa 8 (`node tests/rendimiento/rendimiento.cjs 20000`) | 20.000 ventas (mediana de 3): carga en 0,9 s; cada pantalla en 47 ms o menos (Flujo 47, historial de inventario 46); búsqueda por tecla menos de 20 ms; 0 errores |
| Navegador, Etapa 8 (`etapa8`) | Día completo que cruza ventas, créditos, devoluciones, gastos, pedidos y proveedores con cifras calculadas a mano (`modernizacion-etapa8/README.md` §2); restauración completa en un teléfono vacío; frase equivocada y respaldo alterado rechazados; trabajo sin conexión con la app instalada; entradas imposibles, doble toque, texto peligroso, error interno y fallo del almacenamiento |
| Navegador, venta de material (`venta-material`) | Vender gramos de un lote a un proveedor (D-85): precio sugerido y cuenta a la vista, validaciones, efectivo y tarjeta en la caja, «paga después» con lo pendiente aparte de los créditos de clientes y cobrado desde la ficha del proveedor, permiso, anular y devolver devuelven los gramos, lote agotado, persistencia y respaldo |

**Regla:** cada etapa termina con **toda** la batería en verde. Una prueba nunca se declara aprobada sin haberla
ejecutado.

## 2. Cambios en la estrategia
1. **De "igual a la app original" a "comportamiento de Orisma".**
   - Hoy: las suites `diferencial`, `reglas`, `modulos` e `integral` comparan contra el código original, y cada
     mejora obliga a anotar desviaciones.
   - Etapa 2: se **congelan** los resultados actuales de esas suites como casos fijos ("con estos datos, estas
     cifras"). La comparación con la original pasa a ser opcional.
2. **Pruebas por capa:**

   | Capa | Cómo se prueba |
   |---|---|
   | Dominio | Unitarias puras, incluidas propiedades con datos al azar (ya existe un generador) |
   | Aplicación | Casos de uso con base en memoria: permisos, auditoría y transacción completa o nada |
   | Infraestructura | Repositorios, migraciones y respaldos en un navegador real (Playwright) |
   | Presentación | Recorridos de extremo a extremo por módulo y pantallas en 320 px y 390 px, en tema claro y oscuro |
3. **Integración continua (por aprobar, D-50):** un flujo de GitHub Actions que corre `npm run verificar`,
   `npm test` y `npm run test:e2e` en cada solicitud de cambios. Requiere llevar las pruebas a `main` (ver `01`,
   §11).

## 3. Pruebas obligatorias por etapa

| Etapa | Pruebas nuevas | Criterio de aceptación |
|---|---|---|
| 2 · Datos | Migración v1→v2 sobre 12 conjuntos al azar y sobre un respaldo real del dueño (en local); cifras idénticas antes y después; reversión ante un fallo forzado; repositorios que nunca devuelven otro negocio; reanudar una migración interrumpida | Batería completa en verde antes y después de migrar; cero diferencias en Reportes, Caja y Flujo |
| 3 · Seguridad y recuperación | Instantáneas y retención; respaldo con huella alterada rechazado; cifrado de ida y vuelta; recuperación selectiva; cadena de auditoría rota detectada; permisos rechazados en la capa de aplicación aunque la pantalla falle; anulación con movimientos correctivos sin cambiar la caja de días pasados | Cada riesgo P1–P6 de `01` cubierto por al menos una prueba |
| 4 · Módulos | Una suite por módulo migrado, con los casos de hoy más anular y eliminar con historia; devolución parcial | Ninguna funcionalidad RF-E perdida (lista de comprobación de `10`) |
| 5 · Interfaz | 320 px, tema oscuro, contraste, navegación con teclado, tiempo de pantalla menor que 50 ms con 5.000 ventas | Sin desbordes ni errores; contraste AA |
| 6 · Nuevas funciones | Fórmulas de metales (casos de referencia); pago con oro que no suma efectivo; transformación con merma y costo trasladado; trazabilidad de lote a pieza a venta; cuentas por pagar | Las cifras coinciden con cálculos a mano documentados |
| 7 · Integraciones | Simulador de gramera (lectura estable o inestable, desconexión); sincronización con servidor simulado (conflictos de ficha, operaciones que se suman); aislamiento entre negocios | Ningún dato cruza entre negocios; ninguna operación de dinero se pierde ni se duplica |
| 8 · Estabilización | Todo lo anterior, más: instalación y actualización real desde la versión instalada, sin conexión, restauración completa, rendimiento con 20.000 ventas | Versión candidata aprobada por el dueño. **Ejecutado** (2.1.0): ver `orisma-2.0/modernizacion-etapa8/README.md` |

## 4. Datos de prueba
- **Siempre ficticios**, generados (`tests/business/generador.js`).
- **Respaldos reales del dueño:**
  - solo para probar migraciones;
  - en local;
  - nunca dentro del repositorio, que es público.

# 01 · Auditoría actual de Orisma (Etapa 0)

**Fecha:** 2026-12-14
**Versión auditada:** 2.0.0-rc.10, la instalada en `main` (commit `30f56c9`).
**Rama de trabajo:** `claude/modernizacion-etapa0`, creada desde `claude/pedidos-ajustes`. Esa rama tiene el mismo
código de la app que `main` (`git diff` vacío en `src/`, `styles/`, `index.html`, `sw.js` y `manifest.json`), más
las pruebas, las herramientas y la documentación.

**Alcance:** solo inspección. No se modificó código, datos, base de datos ni archivos de la app. Los únicos archivos
nuevos son estos documentos.

**Cómo leer las marcas:**

| Marca | Significado |
|---|---|
| ✅ | Comprobado en el código o al ejecutar |
| ◐ | Parcial |
| ✗ | No existe |
| ❔ | No se pudo verificar |

---

## 1. Resumen ejecutivo

1. **La app ya está modernizada en buena parte.** No es la app monolítica original ("Cuentas", un solo
   `index.html` con datos en `localStorage`). Orisma 2.0 se reconstruyó en 10 etapas, entre noviembre y diciembre de
   2026:
   - JavaScript modular sin dependencias de ejecución;
   - **IndexedDB** con transacciones, esquema versionado, migraciones y validación;
   - capas separadas, cuyas reglas se comprueban de forma automática;
   - PWA sin conexión;
   - respaldos con validación estricta;
   - una batería de pruebas amplia.

   **Recomendación de fondo: evolucionar esta base, no reconstruirla.**
2. **Estado de las pruebas (ejecutadas hoy):**
   - 130/130 unitarias;
   - 14 suites de navegador con 267/267 casos, incluida la comparación literal contra la app original;
   - revisión de arquitectura y lista sin conexión correctas;
   - rendimiento con 5.000 ventas: carga en 0,3 s y pantallas en menos de 30 ms.
3. **Lo que falta frente a la visión del documento maestro.** Los vacíos están sobre todo en tres frentes:
   - **protección de la información:** los respaldos automáticos viven dentro de la misma base que protegen, no hay
     respaldos periódicos ni externos, y varias operaciones **borran definitivamente**;
   - **trazabilidad:** no hay usuarios, auditoría ni anulación con historia, salvo en el inventario;
   - **módulos nuevos:** proveedores, cuentas por pagar, materiales y metales, lotes, pago con oro, multiempresa,
     sincronización y gramera.
4. **Riesgo principal hoy: pérdida de datos.** Todo vive en el navegador de **un solo dispositivo**. Si se borra el
   navegador o se pierde el teléfono sin un respaldo descargado recientemente, se pierde la información.
5. **Riesgo de organización del repositorio:**
   - **`main` (la rama estable y publicada) solo tiene la app.** Las pruebas, las herramientas y la documentación
     viven en ramas de trabajo.
   - **El repositorio es público.** Hoy no contiene datos del negocio ni secretos, y debe seguir así.

---

## 2. Estructura de archivos y tecnologías

### 2.1 Contenido de `main` (lo que publica GitHub Pages)

| Carpeta o archivo | Contenido |
|---|---|
| `index.html` | Entrada única de la app, con política de seguridad de contenido (CSP) estricta |
| `src/` (106 archivos) | Código de la app |
| `styles/` (7) | Estilos |
| `assets/` | Íconos, y `html2canvas` y `jsPDF` incluidos en el repositorio (sin CDN) |
| `sw.js`, `manifest.json` | PWA |
| `prueba/` (118) | **Copia de prueba antigua** (2.0.0-rc.3) servida en `/prueba/` |
| `icon-*.png`, `apple-touch-icon.png` | Íconos sueltos de la app anterior |

En las ramas de trabajo además están:
- `tests/`: unitarias (`node --test`), navegador (Playwright) y rendimiento;
- `tools/`: revisión de arquitectura y generador de la lista sin conexión;
- `docs/orisma-2.0/`: informes de las etapas 1 a 10 y de las actualizaciones posteriores;
- `package.json`.

### 2.2 Tecnologías (✅)

| Tema | Detalle |
|---|---|
| Lenguaje | JavaScript con módulos ES nativos, sin compilación ni empaquetador |
| Dependencias en ejecución | **Ninguna**. `html2canvas` y `jsPDF` se cargan bajo demanda desde `assets/vendor/` |
| Dependencias de desarrollo | Node 22 (pruebas con `node --test`) y Playwright con Chromium (pruebas de navegador). No hay `node_modules` en el repositorio |
| Almacenamiento | IndexedDB (base `orisma`, versión 1). `localStorage` solo se **lee**, una vez, para traer los datos de la app anterior |
| PWA | Service worker propio con precarga versionada por huella de contenido |
| Publicación | GitHub Pages desde `main`. ❔ No se pudo leer la configuración de Pages por el proxy; se deduce de las publicaciones automáticas al unir a `main` |

### 2.3 Tamaño del código (✅)

| Capa | Archivos | Líneas | Función |
|---|---|---|---|
| `src/core` | 6 | 380 | Configuración, estado en memoria, navegación, eventos, errores y reloj |
| `src/data` | 6 | 922 | IndexedDB, esquema y validación, migraciones, imágenes, respaldos e importación de la app anterior |
| `src/business` | 12 | 1.577 | Reglas comerciales **puras**: ventas, pagos, inventario, pedidos, contabilidad, facturas, gastos y validación |
| `src/operations` | 15 | 439 | Casos de uso: aplican una regla y guardan en una transacción |
| `src/services` | 6 | 179 | PDF, exportar, imágenes, PIN, WhatsApp y contactos |
| `src/ui` | 14 | 812 | Componentes, hojas, avisos y marco de la app |
| `src/features` | 45 | 3.418 | 10 módulos de pantalla |
| **Total** (con estilos) | | **8.590** | |

Archivos más grandes:
- `business/inventory-rules.js` (524 líneas);
- `data/database.js` (327);
- `business/orders-rules.js` (319).

Ningún archivo es inmanejable.

---

## 3. Arquitectura actual (✅)

```
features (pantallas) ──► operations (casos de uso) ──► business (reglas puras)
        │                        │
        ▼                        ▼
   ui (componentes)          data (IndexedDB, esquema, respaldos) ◄── core (estado en memoria)
        services (PDF, imágenes, PIN, WhatsApp)
```

- **Las capas se comprueban solas** (`tools/check-architecture.js`, en `npm run verificar`):
  - `business` no importa nada de pantalla ni de datos;
  - un módulo de pantalla no importa a otro: se comunican con "hojas con nombre" (`registrarHoja` y `pedirHoja`).
- **Equivalencias con la arquitectura pedida:**

  | Capa pedida | Capa actual |
  |---|---|
  | Dominio | `business` |
  | Aplicación | `operations` |
  | Infraestructura | `data` y `services` |
  | Presentación | `features` y `ui` |

  La separación pedida **ya existe**. No hay "repositorios" con ese nombre: `operations` lee del estado en memoria y
  guarda con `guardarCambios()`.
- **Modelo de guardado:**
  - todas las colecciones se cargan en memoria al abrir;
  - cada operación entrega las listas nuevas completas;
  - `planDeCambios()` calcula qué filas cambiaron y las escribe en **una sola transacción**;
  - la memoria solo se actualiza si la transacción se confirma.

  Es seguro y rápido con el volumen actual. Para miles de registros por negocio y varios negocios será el primer
  límite de escala (ver §10).

---

## 4. Inventario de funcionalidades

**Ventas**
- ✅ Asistente de venta: cliente, productos, servicio libre y prenda a medida con materiales.
- ✅ Precio rebajado, descuento en % o monto, impuesto y ganancia estimada.
- ✅ Medios: efectivo, tarjeta, crédito o mixto, con abono inicial.
- ✅ Lista por día y búsqueda por cliente o folio.
- ✅ Detalle de la venta y anulación (con borrado; ver riesgos).

**Pendientes**
- ✅ Pedidos, encargos y apartados: anticipo, abonos, descuento e impuesto.
- ✅ Reservas de stock y entrega (crea la venta y ofrece la factura).
- ✅ Cancelación con devolución que no resta ganancia (rc.10).
- ✅ Comprobante de abono y recordatorio por WhatsApp.

**Créditos**
- ✅ Deudores y deuda por cliente.
- ✅ Registrar abono (monto vacío), liquidar deuda.
- ✅ Corregir o eliminar abonos (rc.9) y recordatorio por WhatsApp.

**Facturas**
- ✅ Factura con folio, vista como hoja, imprimir, PDF y compartir.
- ✅ Editar los datos del cliente, la fecha y las notas.
- ✅ Anular (anula la venta).
- ✅ Ficha técnica y constancia de garantía de joyas (rc.8).

**Clientes**
- ✅ Alta, edición, eliminación e importación desde la agenda (Contact Picker).
- ✅ WhatsApp, llamar y créditos del cliente.

**Inventario**
- ✅ Productos con foto, categoría, costo, % de ganancia, precio, stock, aviso de poco stock y "servicio".
- ✅ Joyas con características técnicas (rc.8).
- ✅ Compras desde el producto o desde Gastos, con costo promedio ponderado.
- ✅ Resumen de stock e historial de movimientos.

**Gastos**
- ✅ Gastos generales y compras de inventario.
- ✅ Edición, eliminación (con borrado) y resumen del mes.

**Reportes**
- ✅ Resumen: ganancia, comparación con el mes anterior y gráfico de 6 meses.
- ✅ Caja diaria y mensual con movimientos.
- ✅ Flujo, por cobrar y estado de resultados con PDF (rc.5).

**Inicio**
- ✅ Cifras del día, accesos rápidos, últimas ventas y entregas próximas.

**Ajustes**
- ✅ Negocio, factura (color, textos, firma, sello), garantía, productos, moneda e impuesto.
- ✅ Respaldo (descargar y restaurar), PIN de bloqueo y "versión anterior" (volver a traer datos de Cuentas).

**Datos**
- ✅ Importación de la app anterior sin tocar `localStorage`.
- ✅ Respaldos automáticos antes de restaurar o importar.
- ✅ Limpieza de imágenes sin uso.

### 4.1 Comparación con la estructura objetivo del documento maestro

| Área objetivo | Estado | Comentario |
|---|---|---|
| A. Clientes | ✅ | Sin historial comercial agregado por cliente, salvo créditos |
| A. Ventas, facturas y comprobantes | ✅ | |
| A. Devoluciones de ventas | ◐ | Solo anulación total, que **borra** la venta y reescribe la caja de días pasados (D4-08). No hay devolución parcial |
| A. Garantías | ◐ | Constancia en la ficha de joyas; no hay seguimiento de reclamos |
| B. Prendas, existencias y movimientos | ✅ | Historial de inventario armado a partir de ventas, compras y movimientos |
| B. Catálogo, referencias y variantes | ✗ | No hay código o SKU, ni variantes. Un producto tiene un solo costo, precio y peso |
| C. Proveedores, recepción, cuentas por pagar | ✗ | La compra no guarda proveedor y siempre se paga de contado |
| D. Materiales, metales y lotes | ✗ | Solo características descriptivas (quilataje y ley declarados o verificados, peso). No hay existencias de metal, lotes, pureza, mermas ni fundición |
| E. Pedidos y encargos | ✅ | |
| E. Prendas a medida | ◐ | Consume materiales del inventario por unidades, no por peso |
| E. Fabricación y seguimiento de trabajos | ✗ | |
| F. Caja, movimientos y gastos | ✅ | |
| F. Cuentas por cobrar y pagos parciales | ✅ | |
| F. Cuentas por pagar | ✗ | |
| F. Medios de pago | ◐ | Solo efectivo y tarjeta. No hay transferencia como medio propio, ni oro, plata o medios configurables |
| G. Reportes, rentabilidad e inventario valorizado | ✅ | Valor del inventario a costo y a precio |
| G. Historial de operaciones (auditoría) | ✗ | |
| H. Configuración, respaldos y restauración | ✅ | |
| H. Usuarios, permisos y auditoría | ✗ | Solo un PIN de bloqueo del dispositivo |
| H. Integraciones y dispositivos | ◐ | WhatsApp por enlace, agenda de contactos, compartir archivos. No hay gramera ni API |
| Multiempresa | ✗ | Los registros no tienen identificador de negocio; hay una sola base por navegador |
| Sincronización y nube | ✗ | |

---

## 5. Sistema de almacenamiento y modelo de datos (✅)

**Base IndexedDB `orisma`, versión 1** (`src/data/migrations.js`). Tiene un almacén por colección, con filas
`{ k: id, n: posición, r: registro }`.

| Almacén | Para qué sirve |
|---|---|
| `clientes`, `inventario`, `ventas`, `gastos`, `movimientos`, `pedidos` | Una colección cada uno |
| `ajustes` | Configuración |
| `archivos` | Imágenes, guardadas por huella SHA-256 y sin repetir |
| `respaldos` | Respaldos automáticos |
| `meta` | Datos internos |

**Validación** (`src/data/schema.js`):
- cada registro se revisa contra su forma al guardar;
- en modo "legado" los datos propios nunca se bloquean por tipo;
- en modo "estricto", un respaldo externo no válido se rechaza.

**Relaciones (por identificador, sin integridad referencial forzada):**
- Venta → cliente (`clienteId`, con copia del nombre).
- Venta → productos (`items[].productoId`, con copia del nombre, el precio y el costo).
- Venta → abonos (dentro de la venta) y, para joyas, copia de la ficha (`items[].joya`).
- Pedido → cliente y productos.
- Gasto → producto (`productoId`, solo compras).
- Movimiento → producto.

Borrar un cliente o un producto deja las ventas con referencias huérfanas. Es lo esperado y está documentado: las
ventas conservan su copia.

**Tipos de gasto:**
- `general`: gasto operativo;
- `compra`: inventario;
- `devolucion`: devolución de anticipo, no resta ganancia (rc.10).

**Identificadores:** `nuevoId()` = marca de tiempo en base 36 más 5 caracteres al azar. Sirve en un solo
dispositivo. **No es un identificador global** apto para sincronizar varios dispositivos (riesgo bajo de choque;
conviene UUID).

**Lo que no tienen los registros:**
- identificador de negocio;
- usuario que creó o modificó;
- fecha de creación o modificación (solo algunos: `creadoTs` en ventas y pedidos, `ts` en movimientos);
- versión del registro;
- marca de borrado lógico.

Todo eso es necesario para auditoría, multiempresa y sincronización.

---

## 6. Service worker y PWA (✅)

**Precarga:**
- `sw.js` precarga todos los archivos de la app (lista generada y comprobada en `npm run verificar`);
- la versión del caché es una huella del contenido.

**Estrategias:**
- navegación: la página guardada;
- archivos: primero el caché.

**Actualización:**
- una versión nueva espera a que el usuario toque "Actualizar";
- las cuatro instalaciones (rc.4, rc.8, rc.9 y rc.10) se probaron en el escenario real.

**Coexistencia:** la copia de `/prueba/` usa su propio caché; el de la app anterior se retira.

**Comprobado en las pruebas:** funcionamiento sin conexión (suite `nucleo`) e instalación desde la app anterior
(`instalacion`).

**Observación:** la copia `/prueba/` (rc.3) quedó desactualizada y comparte el **mismo IndexedDB de origen**. Si
alguien la usa, trabaja sobre los mismos datos con una versión vieja de las reglas. Riesgo bajo, pero real.

---

## 7. Documentos PDF, impresión e integraciones (✅)

**Documentos que genera:**
- factura;
- comprobante de abono;
- estado de resultados (2 hojas);
- ficha técnica de joyas.

**Cómo se genera el PDF:**
- es una hoja HTML de 720 px;
- `services/pdf.js` la convierte con `html2canvas` y `jsPDF`, cargados solo cuando se usan;
- la impresión usa `#zonaImpresion` con colores exactos.

**Limitación:** el PDF es una **imagen** de la hoja: el texto no se puede seleccionar ni buscar. Un contenido muy
largo se corta en varias páginas.

**Integraciones:**

| Integración | Cómo funciona |
|---|---|
| WhatsApp | Enlace `wa.me` con texto; no usa ninguna API |
| Agenda de contactos | Contact Picker API, solo Chrome en Android |
| Compartir archivos | Web Share API; si no está, descarga |
| API externas | **Ninguna**. La CSP solo permite `connect-src 'self'` |

---

## 8. Rendimiento (✅ medido hoy, `npm run rendimiento`)

Con **5.000 ventas y 200 fotos**:

| Medición | Resultado |
|---|---|
| Importación inicial | 1,1 s |
| Carga al abrir | 0,3 s |
| Pantallas (clientes, inventario, ventas, facturas, gastos, stock, historial, reportes, caja, flujo) | Entre 7 y 30 ms |
| Respuesta al teclear en el buscador | 10 a 19 ms |
| Elementos en la lista de ventas | 1.925 (lista por partes de 100) |
| Errores | 0 |

**Cuellos de botella previsibles:**
1. **Todo en memoria:** la carga crece con el total de registros.
2. **Listas completas por operación:** `planDeCambios` recorre colecciones enteras.
3. **El historial de inventario** se recalcula uniendo ventas, compras y movimientos cada vez.
4. **El PDF** con `html2canvas` es lento en teléfonos modestos: varios segundos por hoja (❔ no medido en un teléfono
   real).

No hay un problema de rendimiento con el volumen de una joyería; sí lo habría con multiempresa en el mismo
dispositivo o muchos años de datos.

---

## 9. Seguridad (✅ salvo indicación)

**Lo que está bien:**
- **CSP estricta:** solo recursos del mismo origen y sin scripts en línea.
- **HTML con escape automático:** en `ui/html.js`; la suite `seguridad` lo prueba con datos maliciosos.
- **Validación de datos** al guardar y al restaurar (modo estricto).
- **Protección contra contaminación de prototipos** (`__proto__`, `constructor`).
- **PIN:**
  - huella PBKDF2-SHA256 con 150.000 iteraciones y sal;
  - comparación en tiempo constante;
  - espera después de 5 intentos fallidos.

**Lo que falta o es débil:**
- **El PIN no cifra los datos** (el código lo dice expresamente). Quien tenga el dispositivo desbloqueado y abra las
  herramientas del navegador puede leer o cambiar todo.
- **Usuarios, roles y permisos:** no existen; todo el que abre la app puede hacer todo.
- **Registro de accesos y cambios:** no existe.
- **Seguridad solo en el cliente:** no hay servidor. Cuando exista una API, toda la validación y la autorización
  deberán repetirse allí; la interfaz no puede ser la única defensa.
- **Repositorio público:** no hay secretos ni datos en él (✅ revisado), y hay que mantenerlo así.

---

## 10. Riesgos de pérdida de información (ordenados por gravedad)

| # | Riesgo | Evidencia | Gravedad |
|---|---|---|---|
| P1 | **Un solo dispositivo y sin copia externa automática.** Si se pierde el teléfono o se borran los datos del navegador, solo queda lo que el dueño haya descargado a mano | Los respaldos se descargan a mano (`backup-section`) | **Alta** |
| P2 | **Los respaldos automáticos no son independientes.** Viven en el almacén `respaldos` de la **misma** base, se guardan solo antes de restaurar o importar (no periódicamente) y se conservan los últimos 5 | `database.js`: `agregarRespaldo`, `MAX_RESPALDOS_AUTOMATICOS = 5` | **Alta** |
| P3 | **No hay recordatorio de respaldo** ni indicador de "último respaldo hace N días" | Búsqueda sin resultados | Media |
| P4 | **Borrado definitivo** de clientes, productos, gastos y ventas anuladas. La anulación borra la venta y sus abonos: la caja de días pasados cambia (D4-08) | `operations/clients.js:20`, `products.js:23`, `expenses.js:23`, `business/sales-rules.js:176` | **Alta** (trazabilidad) |
| P5 | **Correcciones sin el valor anterior:** editar un gasto, una factura o un producto, o corregir un abono, reemplaza el valor. Solo los abonos quedan marcados con la fecha de corrección | `editarGasto`, `editarFactura`, `corregirAbono` | Media |
| P6 | **Persistencia del almacenamiento:** la app pide `navigator.storage.persist()`, pero el navegador puede negarlo. Si lo niega, puede borrar los datos por falta de espacio. La pantalla de respaldo no lo muestra | `app.js:95`; `meta.persistente` se guarda pero no se ve | Media |
| P7 | La copia `/prueba/` (rc.3) usa la misma base de datos con reglas viejas | §6 | Baja |
| P8 | **Datos históricos con criterios viejos:** compras desde el producto anteriores a la rc.5 y devoluciones anteriores a la rc.10 siguen restando ganancia. Hay detección para las compras; no se aplicó | `comprasAntiguasSinMarcar` | Media (exactitud) |

---

## 11. Mantenibilidad

**A favor:**
- capas claras y verificadas automáticamente;
- reglas puras probadas contra la app original (oráculo literal);
- documentación por etapa;
- código en español y coherente;
- sin dependencias que mantener.

**Problemas encontrados:**
1. **Pruebas, herramientas y documentación no están en `main`.** La rama estable solo tiene la app; la referencia
   completa es la última rama de trabajo. Si una rama se pierde, se pierden las pruebas.
2. **Muchas ramas acumuladas:** 18 remotas, más dos solicitudes viejas abiertas (#1 y #8, "Reestructurar la app en
   módulos") que ya no aplican.
3. **Archivos sobrantes en `main`:** íconos de la raíz y la carpeta `prueba/` (rc.3).
4. **Comentarios desactualizados:**
   - `operations/purchases.js` dice "D4-01, decisión 4 pendiente", ya resuelta en la rc.5;
   - `business/sales-rules.js` y `operations/sales.js` mencionan la "decisión 5 pendiente" (anulación).
5. **Pruebas contra la app original:** cada mejora que se aparta del comportamiento original exige documentar la
   desviación en `diferencial`, `reglas`, `modulos` e `integral`. Es útil, pero cada vez cuesta más; conviene
   convertirlas en pruebas de comportamiento propio de Orisma.
6. **Sin integración continua:** las pruebas solo corren a mano. GitHub Actions solo publica Pages.

---

## 12. Funcionalidades incompletas, duplicadas o con decisiones pendientes

| Código | Tema | Estado |
|---|---|---|
| D4-03 | El asistente de venta, al crear un pendiente, **no guarda el descuento** | Resuelto en la Etapa 4: se guarda (decisión del dueño) |
| D4-05 | "Ventas" en ganancia y reportes **incluye el impuesto** | Decidido: sin cambio |
| D4-07 | El comprobante de abono **consume un número cada vez que se abre** | Resuelto en la Etapa 4: número fijo por abono |
| D4-08 | La anulación borra la venta y reescribe la caja de días pasados | Resuelto en la Etapa 3 (D-21) |
| D4-09, D4-15, D4-18 | Comportamientos de la original conservados: editar anticipo, reservas al entregar, stock en el formulario de pendientes | Documentados en `docs/orisma-2.0/etapa-1` |
| RK-02 | Ventas de contado sin abonos se cuentan como efectivo en la caja | Conservado |
| Duplicado | **Dos rutas para comprar inventario** (producto y Gastos). Ya dejan el mismo registro (rc.5), pero son dos pantallas | Aceptable; unificable en Abastecimiento |
| Incompleto | **Devolución de ventas**: solo anulación total | Ver §4.1 |
| Incompleto | **Un solo peso y costo por referencia**: piezas con peso propio = un producto por pieza | Requiere el diseño de "piezas" o "lotes" |

---

## 13. Lo que no se pudo verificar (❔)

- La configuración exacta de GitHub Pages (el proxy bloquea esa consulta).
- El comportamiento y la velocidad en el **teléfono real** del dueño: todas las pruebas usan Chromium de escritorio
  emulando un teléfono.
- El volumen y la calidad de los **datos reales** del dueño (no están en el repositorio ni en esta sesión).
- Si el navegador del teléfono **concedió el almacenamiento persistente** (`meta.persistente`).
- Grameras concretas y sus protocolos (USB, Bluetooth o serie): depende del modelo que se elija.

---

## 14. Propuesta técnica para la modernización

**Evolucionar, no reconstruir.** La base cumple la mayoría de los principios del documento maestro: capas,
transacciones, validación, migraciones, pruebas y PWA. Reconstruirla tendría alto riesgo y poco beneficio. Las
etapas siguientes deberían concentrarse en:

1. **Protección primero (P1–P6):**
   - respaldos automáticos periódicos guardados **fuera** de la base (archivo con la File System Access API donde
     exista, o descarga recordada);
   - recordatorio de respaldo;
   - indicador de almacenamiento persistente;
   - verificación de integridad (huella) de cada respaldo.
2. **Modelo de datos v2**, con una migración probada sobre copias. Cada registro tendría:
   - `negocioId`;
   - identificador UUID;
   - `creado` y `modificado` (fecha y usuario);
   - `version`;
   - `eliminado` (borrado lógico).

   Además, una colección de **auditoría** de solo agregar (antes y después, motivo, usuario) y la **anulación con
   historia** en vez de borrar.
3. **Repositorios por colección** sobre la capa `data` actual, para poder:
   - leer por consultas, no todo en memoria;
   - más adelante, sincronizar.
4. **Usuarios y permisos locales:** varios usuarios por negocio con PIN o contraseña por usuario y roles. Es la
   preparación para la nube; no reemplaza la seguridad de un servidor.
5. **Módulos nuevos en orden de valor para la joyería:**
   1. medios de pago configurables, incluidos transferencia y metal;
   2. proveedores y cuentas por pagar;
   3. materiales, metales y lotes con trazabilidad;
   4. pago con oro;
   5. transformaciones y mermas;
   6. fabricación.
6. **Nube y multiempresa:** diseñarlas en la Etapa 1, pero implementar el servidor solo cuando haya una decisión de
   proveedor y presupuesto.
7. **Orden del repositorio:**
   - llevar pruebas, herramientas y documentación a `main`, sin publicarlas en Pages o publicando solo la app;
   - integración continua con las pruebas;
   - cerrar las solicitudes viejas;
   - retirar o actualizar `/prueba/`.

**Decisiones que el dueño debe tomar antes o durante la Etapa 1:**
- proveedor de nube (o "todavía no");
- si los usuarios y permisos son para empleados reales a corto plazo;
- prioridad entre materiales y lotes frente a proveedores y cuentas por pagar;
- qué hacer con D4-03, D4-05, D4-07 y D4-08;
- si se corrigen los datos históricos (P8).

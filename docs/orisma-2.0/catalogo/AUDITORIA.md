# Catálogo unificado · auditoría y propuesta de arquitectura (sobre Orisma 2.1.2)

Rama `claude/catalogo`. **No se modificó ningún archivo de la app**: este documento es solo lectura del código y
propuesta. Todo lo que aparece como «encontrado» se comprobó leyendo la implementación (archivo:línea); lo que aparece
como «propuesto» todavía no existe.

---

## 1. Diagnóstico de la arquitectura actual

**Capas** (las vigila `tools/check-architecture.js`):

| Capa | Carpeta | Qué hace | Puede importar de |
|---|---|---|---|
| Núcleo | `src/core` | estado en memoria, sesión, navegación, errores | core |
| Datos | `src/data` | IndexedDB, esquema, migraciones, respaldos, imágenes, auditoría | core, data |
| Reglas | `src/business` | funciones puras (reciben datos, devuelven datos nuevos) | business |
| Operaciones | `src/operations` | casos de uso: permiso, regla y guardado en una transacción | business, data, core, services, operations |
| Servicios | `src/services` | PDF, imágenes, WhatsApp, gramera, sincronización | core, services |
| Pantallas | `src/features/<módulo>` | hojas y listas | operations, business, ui, core |
| Interfaz | `src/ui` | componentes | core, ui |

- **Sin dependencias entre módulos.** Un módulo de pantallas no puede importar otro
  (`check-architecture.js:78`). Para abrir pantallas de otro módulo se usan hojas registradas por nombre, a las que
  se les puede pasar una función de respuesta: `registrarHoja` / `pedirHoja` (`core/navigation.js:125-135`). Ejemplo
  real: `pedirHoja('credito:abono', { ventaId, alVolver })`.
- **Persistencia:** IndexedDB, base en versión 4.
  - Hay un almacén por colección (`data/migrations.js:7`, `PASOS`).
  - Las colecciones son 13 (`core/config.js:17-21`):
    - 6 originales: clientes, inventario, ventas, gastos, movimientos y pedidos;
    - 7 de la Etapa 6: materiales, lotes, movimientosMaterial, proveedores, compras, transformaciones y
      ordenesTrabajo.
- **Guardado:** `guardarCambios` (`data/database.js:195`) hace todo en una sola transacción:
  - sella el registro con negocio, usuario y versión;
  - lo valida con el esquema (`data/schema.js`, `revisarRegistro`);
  - separa las imágenes a su almacén `archivos`;
  - escribe la auditoría encadenada.
- **Borrado lógico:** `estadoRegistro: 'eliminado'`. Pueden recuperarse clientes, inventario, gastos y proveedores
  (`operations/eliminados.js:9`).
- **Respaldos** (`data/backup.js:18`): recorren todas las colecciones e incluyen las imágenes. Un respaldo que no
  trae colecciones de la Etapa 6 se toma como si las tuviera vacías (`data/schema.js:234`).
- **Doble toque:** `ui/operar.js` bloquea el botón mientras se guarda.

## 2. Funcionamiento actual de Joyas, inventario, materiales y ventas

### 2.1 «Joyas» no es un módulo: es una marca del producto de inventario
No existe una colección ni una pantalla «Joyas». Una joya es un **producto de `inventario` con `esJoya: true`**.
- **Formulario del producto** (`features/inventory/product-form.js`):
  - el interruptor «Es una joya (habilita las características técnicas)» muestra la sección técnica;
  - **los datos técnicos son solo descriptivos**: el propio código dice que no intervienen en precio, costo,
    existencias, compras, ventas ni reportes (`business/inventory-rules.js:225-231`).
- **Características** (`CAMPOS_JOYERIA`, `inventory-rules.js:233`):
  - tipoJoya y tipoJoyaOtro;
  - material y colorMetal;
  - quilataje declarado y verificado;
  - ley declarada y verificada;
  - peso, longitud, talla, ancho, alto y diámetro;
  - tejido, broche, piedras y observaciones técnicas.
- **Tipos de joya fijos en el código** (`TIPOS_JOYA`, `inventory-rules.js:241`): cadena, anillo, pulsera, aretes,
  dije, esclava, tobillera, balines y otro.
- **Al desmarcar «Es una joya»** las características no se borran: se conservan ocultas (`datosJoyeria`,
  `inventory-rules.js:283`).
- **Al vender una joya**, la venta guarda una **copia** de su ficha y su foto (`fichaDeProducto`,
  `inventory-rules.js:334`; usada en `operations/sales.js` y en `entregarPendiente`, `orders-rules.js:260`). Si
  después se edita el producto, la venta no cambia.

### 2.2 Inventario
- **Campos del producto** (`data/schema.js`, `inventario`):
  - nombre, código, categoría y descripción;
  - costo, margen y precio;
  - stock y stockMinimo;
  - **una sola foto**;
  - las características de joya.
- **Control de unidades:** `stock: ''` significa «sin control» (servicio). Un número significa que se controla
  (`tieneControlStock`, `inventory-rules.js:8`).
- **Categorías:** texto libre del producto. La lista es la de los valores distintos que ya existen
  (`categorias`, `inventory-rules.js:18`). No hay una colección para administrarlas.
- **Búsqueda:** solo por nombre o código (`buscarProductos`, `inventory-rules.js:412`). La lista de Inventario
  filtra además por categoría con chips (`features/inventory/index.js:18-23`).
- **Disponible** = stock − lo reservado por pendientes (`disponible`, `inventory-rules.js:86`; reservas en
  `57-83`).
- **Fotos:** se reducen a **300 px** de lado mayor (`prepararImagen(a, 300)`, `product-form.js:117`;
  `services/images.js`).
- **Altas y entradas:**
  - al editar el stock queda un movimiento de ajuste (`guardarProducto`, `inventory-rules.js:354`);
  - las compras suben el stock con costo promedio;
  - una orden de trabajo terminada en el Taller hace entrar la pieza al inventario como producto
    (`terminarOrden`, `fabrication-rules.js:213`).

### 2.3 Materiales (metal por gramos) — proceso aparte
- **Colecciones:** `materiales`, `lotes` y `movimientosMaterial`, en gramos y con ley
  (`business/materials-rules.js`). Las alimentan:
  - la compra de material;
  - el oro recibido como pago (intercambio);
  - el Taller;
  - la venta de material a proveedores (D-85).
- **No se cruza con el inventario de productos.** Coincide con lo que pide el planteamiento: el material recibido
  o vendido a proveedores **no** es parte del catálogo.

### 2.4 La composición ya existe: «Prenda a medida»
Es el caso 1 del planteamiento (pulsera tejida con balines y broche) y ya funciona dentro de la venta:
- **Dónde:** asistente de venta › «+ Prenda a medida» (`features/sales/sale-items.js:47`).
- **Qué se elige:** nombre, foto, características, cantidad de prendas y una lista de **materiales que son
  productos del inventario**, cada uno con su cantidad por prenda.
- **Precio sugerido:** la suma de los precios de esos productos; el costo, la suma de sus costos
  (`prendaAMedida`, `sales-rules.js:83`). El precio se puede cambiar en el carrito.
- **El ítem:** `{ productoId: null, nombre, caracteristicas, foto, materiales: [{ productoId, nombre, cantidad }],
  precioUnit, costo, cantidad }`.
- **Consumo:** `cantidad por prenda × cantidad de prendas` (`cantidadesNecesarias`, `inventory-rules.js:102`). Es
  exactamente el ejemplo pedido: 12 balines por pulsera × 3 pulseras = 36.
- **Validación:** contra lo disponible (`validarMateriales`, `inventory-rules.js:112`) al agregar y otra vez al
  confirmar (`verificarDisponible`, `operations/sales.js:18`).
- **Descuento:** al confirmar la venta (`registrarVenta`, `operations/sales.js:46`) o al **entregar** un pendiente
  (`orders-rules.js:301`).
- **En un pedido o apartado** los materiales quedan **reservados**, no descontados (`reservadoSinEncargos`).
- **Lo que falta:** **la prenda no se guarda como modelo** (lo dice la propia hoja: «La prenda no se guarda como
  producto»). Hoy hay que armar la composición en cada venta. **Esto es lo que el catálogo debe resolver.**

### 2.5 Ventas y pendientes
- **Asistente de venta** (`features/sales/sale-wizard.js`). Hay tres formas de agregar ítems:
  - un producto del inventario (búsqueda por nombre o código, línea 167): se agrega con su precio actual y se
    controla el disponible;
  - un servicio o producto libre (sin descuento de stock);
  - una prenda a medida.
- **Tipos de operación:** venta, pedido, encargo o apartado.
- **Cotización: no existe** en la app. Los pendientes son pedido, encargo y apartado
  (`orders-rules.js`, `NOMBRE_TIPO`).
- **Cuándo se descuenta:**
  - en una **venta**, al confirmar el cobro (`registrarVenta`): una sola transacción con la venta y el stock;
  - **pedido y apartado** reservan las unidades y los materiales. **Encargo** no reserva si no alcanza;
  - al **entregar** un pendiente, se crea la venta y se descuenta.
  - Editar un pendiente no descuenta (`guardarPendiente`, `operations/orders.js:15`).
- **Histórico:** el ítem de la venta guarda su propia copia de nombre, precio, cantidad, características, foto,
  materiales (con nombre y cantidad), costo unitario y ficha de joya (`construirVenta`, `sales-rules.js:167`).
  - Anular y devolver usan esa copia para devolver unidades y materiales (`anularVenta`, `sales-rules.js:215`;
    `devolverUnidades`, `returns-rules.js:44`).
  - **Los cambios posteriores en productos no alteran las ventas.**

## 3. Estructuras y funcionalidades que se pueden reutilizar

| Necesidad del catálogo | Ya existe | Cómo se reutiliza |
|---|---|---|
| Joya terminada que se vende por unidad | Producto de `inventario` (con o sin `esJoya`); venta por `productoId`; `disponible`; `descontarStock` | El modelo **apunta** al producto. Precio y existencias se leen del producto: no se copian ni se recalculan |
| Prenda fabricada con componentes | Ítem con `materiales[]` de la prenda a medida; `cantidadesNecesarias`, `validarMateriales`, reservas y descuento al confirmar o entregar | El modelo **guarda** su composición. Al venderlo se arma el **mismo ítem** que hoy arma la prenda a medida, así que todo el flujo de ventas sigue igual |
| Ajuste de la composición en una venta | La hoja de prenda a medida edita materiales y cantidades por venta | Se abre con la composición del modelo ya cargada; lo que se cambia queda solo en esa venta |
| Ficha técnica | `CAMPOS_JOYERIA`, `lineasFichaJoya`, `fichaDeProducto` | Mismos campos y etiquetas en el modelo; para un modelo de joya se leen del producto |
| Histórico inmutable | Copia en `items[]` de ventas y pendientes | Solo se agrega un dato opcional `modeloId` al ítem, para saber de qué modelo vino |
| Fotos | Almacén `archivos`; la misma imagen se guarda una sola vez (por su huella) | Las fotos del modelo se registran en `CAMPOS_IMAGEN`; reutilizar la foto del producto no la duplica |
| Abrir otra pantalla y recibir una respuesta | `pedirHoja(nombre, { alAgregar })` | Ventas abre «elegir del catálogo» sin importar el módulo Catálogo |
| Filtros por chips, búsqueda, paginación | `ui/components/segmented.js` (chips), `list.js` (paginar) | Pantalla del catálogo |
| PDF para compartir | `services/pdf.js` (`crearPdf`, `compartirArchivo`) | Catálogo en PDF (etapa opcional) |
| Archivar sin perder historial | Borrado lógico y `activo` (como en `materiales`) | Estado del modelo: activo o archivado |
| Guardar seguro | `guardarCambios` (una transacción, esquema, auditoría), `operar` (doble toque) | Igual que todos los módulos |

## 4. Problemas, limitaciones y riesgos encontrados

1. **No hay un módulo Joyas aparte.** «Crear el modelo desde Joyas» significa: elegir un **producto del
   inventario**, normalmente con `esJoya: true`.
   - Recomiendo permitir también productos sin la marca de joya. El planteamiento pide usar los datos existentes y
     completar a mano lo que falte.
2. **Un material eliminado no se detecta al vender** (riesgo actual, no del catálogo):
   - `validarMateriales` solo revisa productos que existen (`if (pr && …)`, `inventory-rules.js:121`);
   - `disponible` devuelve «sin límite» para un producto que no encuentra (`inventory-rules.js:88`);
   - `descontarStock` lo ignora.
   - Resultado: si un componente se elimina del inventario, la venta pasa **sin descontarlo y sin avisar**.
   - Con modelos guardados esto se vuelve más probable (la composición vive meses). **El catálogo debe validar que
     cada componente exista** al guardar el modelo, al agregarlo a una venta y al confirmar. Recomiendo además
     corregirlo para la prenda a medida actual (decisión 4).
3. **Fotos de 300 px.** Las fotos de productos ya guardadas quedan pequeñas para un catálogo visual.
   - Se puede subir el tamaño solo para las fotos nuevas del catálogo (p. ej. 1000 px).
   - Costo: más espacio en el teléfono y respaldos más pesados (cada foto pasa de ~25 KB a ~150 KB).
   - Las fotos ya guardadas no se pueden agrandar.
4. **Categorías y tipos están dispersos:**
   - la categoría del producto es texto libre;
   - los tipos de joya están fijos en el código.
   - Una lista administrable de categorías del catálogo es nueva. No conviene cambiar `TIPOS_JOYA` (lo usan la ficha
     técnica y las ventas guardadas).
5. **Unidades de la composición:**
   - el inventario cuenta en **unidades** del producto; no hay campo de unidad ni descuento por peso;
   - un componente se medirá en las unidades de su producto (balín = 1 unidad; broche = 1 unidad).
   - El **peso** se podrá anotar como dato informativo, pero **no descontará gramos**. Descontar gramos es el
     módulo Materiales, que el planteamiento pide no mezclar.
6. **Precio de la prenda fabricada.** Hoy se sugiere como suma de los precios de los componentes. Para un modelo
   conviene un **precio propio**, con esa suma solo como referencia (decisión 1).
7. **Encargo:** no valida existencias por diseño (D4-18 / original), así que un modelo fabricado en un encargo
   tampoco las validará. Se mantiene como está.
8. **Nueva colección = nueva versión de la base (5).** Hay que:
   - agregar un paso de migración que solo **crea** almacenes vacíos (como el paso 4);
   - aceptar respaldos y sincronización sin las colecciones nuevas;
   - poner sus nombres en Historial y Respaldos;
   - incluir sus fotos en la limpieza de imágenes sin uso.
   - Es el mismo procedimiento probado en la Etapa 6.
9. **Doble descuento:** no hay riesgo nuevo si el catálogo no descuenta por su cuenta y deja que lo haga
   `registrarVenta` o `entregar` (una transacción, botón bloqueado por `operar`). **Regla:** el catálogo nunca
   llama a `descontarStock`.

## 5. Arquitectura propuesta para el catálogo unificado

**Idea central:** el catálogo es una **capa de presentación y de configuración**, no un segundo inventario ni un
segundo módulo de ventas.

Cada **modelo** dice **cómo se muestra** (nombre comercial, categoría, etiquetas, fotos, descripción, ficha) y
**cómo se vende**. Hay dos comportamientos internos, que en pantalla no se separan:

- **`pieza`** (joya terminada):
  - apunta a **un producto del inventario** (`productoId`);
  - **precio y existencias se leen siempre del producto**, nunca se copian;
  - al venderla se agrega el producto al carrito, igual que buscarlo por nombre hoy;
  - descuenta 1 unidad por pieza al confirmar;
  - no hay cálculo por gramos ni descuento de materiales.
- **`fabricado`** (prenda armada con componentes):
  - guarda su **composición**: lista de productos del inventario con cantidad por prenda y una nota;
  - tiene su **precio propio**;
  - al venderla arma el **mismo ítem de la prenda a medida** (`productoId: null`, `materiales[]`), y todo el
    flujo existente valida, reserva y descuenta;
  - se pueden ajustar componentes en una venta sin cambiar el modelo.

**Lo que el modelo NO hace:**
- no tiene stock propio;
- no descuenta nada;
- no escribe en el producto de inventario;
- no referencia lotes ni metal por gramos.

**A. Almacenamiento (propuesto):**
- colección nueva **`modelos`** (un registro por modelo);
- colección nueva **`categoriasCatalogo`** (lista administrable con orden y estado activo);
- etiquetas: lista de textos dentro de cada modelo, con sugerencias tomadas de las ya usadas (sin colección
  propia);
- fotos: lista de imágenes del modelo, en el almacén `archivos` (como las demás).

**B. Relaciones:**
- `modelo.productoId` → `inventario` (solo `pieza`);
- `modelo.composicion[].productoId` → `inventario` (solo `fabricado`);
- `modelo.categoriaId` → `categoriasCatalogo`;
- `venta.items[].modeloId` y `pedido.items[].modeloId` (dato opcional nuevo) → `modelos`, solo para trazabilidad.
  El histórico sigue siendo la copia del ítem.

**C. Comportamientos:** un campo `tipo: 'pieza' | 'fabricado'`. En la ficha se nota solo en dos detalles:
- «Disponible: 3» (pieza), o «Se fabrica con: …» (fabricado);
- el botón «Agregar a la venta».

**D. Búsqueda y filtros** (en memoria, como el resto de la app):
- **Buscador general:** nombre comercial, código, categoría, etiquetas, descripción y características (tipo,
  material, color, quilataje, tejido, piedras). Las de una pieza se leen de su producto.
- **Filtros:**
  - categoría (chips);
  - material;
  - tipo de joya;
  - «solo con existencias» (pieza con disponible > 0, o fabricado con componentes suficientes para al menos 1);
  - activos / archivados.
- Rendimiento: cientos de modelos no son un problema (la app ya se probó con 20.000 ventas).

**E. Integridad:**
- validar que los productos a los que apunta el modelo existan y estén activos: al guardar, al mostrar (aviso «un
  componente ya no existe») y al agregarlo a una venta (bloquea);
- el producto de inventario nunca se modifica desde el catálogo;
- los datos personalizados del modelo (nombre comercial, descripción, fotos) se guardan **en el modelo**. Los datos
  vivos (precio, existencias y ficha técnica de una pieza) se leen del producto. Así un cambio en el producto no
  pisa lo personalizado, y lo personalizado no cambia el producto;
- un modelo nunca se borra: se **archiva** (sigue apareciendo en el historial de ventas por su `modeloId`);
- el descuento solo ocurre en `registrarVenta` o `entregar`, como hoy.

**F. Compatibilidad:**
- las ventas y pendientes existentes no cambian (`modeloId` es opcional);
- la prenda a medida y la búsqueda de productos siguen igual;
- respaldos anteriores sin `modelos` se aceptan como si la colección estuviera vacía;
- migración de la base de 4 a 5: solo crea almacenes vacíos.

## 6. Flujo desde la creación del modelo hasta su venta

1. **Crear desde un producto (pieza).**
   - Catálogo › Nuevo modelo › «Desde un producto del inventario»: se elige el producto (los marcados como joya
     primero).
   - Se proponen su nombre, foto, categoría y ficha. El dueño puede cambiar el nombre comercial, agregar fotos,
     etiquetas y descripción, y elegir la categoría del catálogo.
   - Se guarda el modelo. **El producto no se toca y el stock no cambia.**
2. **Crear a mano (fabricado o pieza sin producto).**
   - Se escriben nombre, categoría, fotos, descripción, características (los mismos campos de la ficha técnica) y,
     si se fabrica, la **composición**: componente del inventario, cantidad por prenda y nota.
   - Se muestran el costo y el precio sugerido (suma de componentes), y el dueño fija el **precio**.
   - Se guarda el modelo. **No cambia el stock.**
3. **Consultar.** Catálogo con fotos, búsqueda y filtros. La ficha completa muestra:
   - pieza: precio y existencias del producto, en vivo;
   - fabricado: «alcanza para N» según los componentes.
4. **Vender** desde el asistente de venta › «+ Del catálogo» (o desde la ficha › «Agregar a una venta»):
   - **pieza:** se agrega el producto con su precio de inventario y se controla el disponible, como hoy;
   - **fabricado:** se abre la hoja de prenda a medida con la composición precargada y el precio del modelo. Se
     puede ajustar para esa venta y se agrega el ítem con `materiales[]` y `modeloId`.
5. **Pedido o apartado:** reserva, como hoy. **Encargo:** no valida, como hoy.
6. **Confirmar el cobro o entregar:** `registrarVenta` o `entregar` validan y descuentan (unidades de la pieza o
   componentes × prendas) en una transacción. La venta guarda su copia histórica.
7. **Anular o devolver:** devuelve unidades o componentes según la copia del ítem, como hoy.
8. **Editar o archivar el modelo después:** no cambia ventas ni pendientes ya creados, porque guardan su copia.

## 7. Estructuras de datos propuestas (todavía no existen)

```js
// colección `modelos`
{
  id, codigo?,                    // código opcional del catálogo
  nombre,                         // nombre comercial
  tipo: 'pieza' | 'fabricado',
  categoriaId, etiquetas: ['tejida', 'unisex'],
  descripcion, fotos: [imagen, …], // la primera es la portada
  // pieza
  productoId,                     // → inventario; precio y existencias se leen de aquí
  // fabricado
  composicion: [{ productoId, cantidad, nota }], // cantidad por prenda, en unidades del producto
  precio, pesoReferencia?,        // precio propio; peso solo informativo
  ficha: { tipoJoya, material, colorMetal, … }, // mismos campos de CAMPOS_JOYERIA (opcionales)
  activo: true,                   // false = archivado
  ...ENVOLTORIO                   // negocio, creado/modificado, versión, estadoRegistro (como todas)
}

// colección `categoriasCatalogo`
{ id, nombre, orden, activo, ...ENVOLTORIO }
// Iniciales sugeridas: Pulseras, Cadenas, Anillos, Aretes, Dijes, Conjuntos.

// ítem de venta o pendiente (ya existe): un solo campo opcional nuevo
{ …, modeloId? }
```

En el esquema:
- `CAMPOS_IMAGEN.modelos = [['fotos', '*']]`;
- `COLECCIONES` suma `modelos` y `categoriasCatalogo`;
- migración: paso 5, que solo crea los dos almacenes.

## 8. Archivos que sería necesario modificar o crear

**Crear:**
- `src/business/catalog-rules.js`: guardar y validar un modelo, vista combinada con el producto, búsqueda y
  filtros, «alcanza para N», ítem para la venta;
- `src/operations/catalog.js`: crear, editar y archivar modelos; administrar categorías (con permiso de
  inventario);
- `src/features/catalog/` (`index.js`, `model-form.js`, `model-detail.js`, `categories.js`): la pantalla del
  catálogo, en Más o en la barra lateral;
- pruebas: `tests/business/catalogo.test.js` y `tests/e2e/catalogo.e2e.cjs`.

**Modificar (cambios pequeños y aditivos):**
- `src/core/config.js`: colecciones nuevas;
- `src/data/schema.js`: formas de `modelos` y `categoriasCatalogo`, `CAMPOS_IMAGEN`, `modeloId` en el ítem,
  respaldos sin las colecciones nuevas;
- `src/data/migrations.js`: paso 5;
- `src/operations/eliminados.js`, `features/settings/history-section.js` y `backup-section.js`: nombres y
  recuperables;
- `src/features/sales/sale-wizard.js`: botón «+ Del catálogo» (abre una hoja por `pedirHoja`);
- `src/features/sales/sale-items.js`: la prenda a medida acepta una composición inicial, un precio y un
  `modeloId`;
- `src/business/sales-rules.js` y `orders-rules.js`: copiar `modeloId` al ítem;
- `src/business/inventory-rules.js`: validación de componentes inexistentes, solo si se aprueba la decisión 4;
- `src/app.js`: registrar el módulo;
- `src/core/config.js` y `package.json`: versión;
- `src/precache-list.js`: se regenera.

**No se tocan:**
- inventario y su formulario (salvo la decisión 4);
- materiales, lotes y Taller;
- caja y reportes;
- créditos;
- la venta de material a proveedores.

## 9. Plan de implementación por etapas

Cada etapa se prueba y se aprueba antes de la siguiente.

### C1 · Base de datos del catálogo
- **Objetivo:** que existan las colecciones `modelos` y `categoriasCatalogo`, sin pantallas.
- **Archivos:**
  - `config.js` (colecciones);
  - `schema.js` (formas, imágenes, `modeloId`);
  - `migrations.js` (paso 5);
  - respaldos, sincronización e historial (nombres).
- **Riesgos:**
  - una migración mal hecha impide abrir la base. Mitigación: el paso solo crea almacenes, se prueba la
    actualización real desde la 2.1.2 con datos, y se respalda antes;
  - un respaldo antiguo sin las colecciones nuevas debe aceptarse.
- **Pruebas:**
  - unitarias del esquema;
  - e2e: actualización real 2.1.2 → nueva con datos (idénticos, base 5, historial íntegro);
  - respaldo y restauración con y sin las colecciones nuevas;
  - batería completa.
- **Terminada cuando:** los datos quedan idénticos, la base está en 5, 0 errores y todas las suites en verde.

### C2 · Reglas del catálogo (puras)
- **Objetivo:** `catalog-rules.js` con:
  - guardar y validar un modelo (nombre, tipo, producto o composición existentes y activos, cantidades > 0,
    precio ≥ 0);
  - vista combinada con el producto (precio y existencias en vivo);
  - búsqueda y filtros;
  - «alcanza para N»;
  - `itemDeModelo` (el ítem del carrito, igual al de hoy).
- **Depende de:** C1.
- **Riesgo:** divergencia con la prenda a medida. Mitigación: `itemDeModelo` arma el ítem con `prendaAMedida`, y
  una prueba compara los dos ítems.
- **Pruebas:** unitarias (incluido el ejemplo 12 + 4 + 1 × 3 prendas).
- **Terminada cuando:** las unitarias están en verde y la arquitectura pasa la verificación.

### C3 · Pantalla del catálogo
- **Objetivo:**
  - galería con foto, nombre, categoría y precio;
  - buscador y filtros;
  - ficha completa;
  - crear a mano, crear desde un producto, editar, archivar y recuperar;
  - administrar categorías;
  - **sin** vender todavía.
- **Archivos:** `operations/catalog.js`, `features/catalog/*`, `app.js`.
- **Depende de:** C2.
- **Riesgos:**
  - fotos pesadas (decisión 3);
  - permisos (crear modelos = inventario; consultar = todos).
- **Pruebas:**
  - e2e: crear, editar y archivar;
  - crear desde una joya con y sin características;
  - el producto y el stock no cambian (comparación antes y después);
  - un componente eliminado avisa;
  - búsqueda y filtros;
  - interfaz a 320 px;
  - sin errores.
- **Terminada cuando:** el e2e del catálogo, `interfaz` y la batería están en verde, y el dueño revisó las
  capturas.

### C4 · Venta desde el catálogo
- **Objetivo:**
  - «+ Del catálogo» en el asistente (venta y pendientes);
  - pieza → producto al carrito;
  - fabricado → prenda a medida precargada y ajustable;
  - `modeloId` en el ítem;
  - componentes inexistentes bloqueados.
- **Archivos:** `sale-wizard.js`, `sale-items.js`, `sales-rules.js`, `orders-rules.js` (y `inventory-rules.js` si
  se aprueba la decisión 4).
- **Depende de:** C3.
- **Riesgos:**
  - descuentos dobles o en momentos indebidos. Mitigación: el catálogo no descuenta; las pruebas comparan el stock
    en cada paso: elegir, pedido, editar pendiente, confirmar, entregar, anular y devolver;
  - cambiar el modelo después de vender no debe cambiar la venta.
- **Pruebas:**
  - e2e: 3 pulseras fabricadas descuentan 36 + 12 + 3;
  - ajuste solo en esa venta (el modelo queda igual);
  - pieza por unidad sin cálculo por gramos;
  - pedido o apartado reservan y no descuentan; entregar descuenta;
  - anular y devolver reponen;
  - doble toque;
  - histórico intacto tras editar el modelo;
  - mutaciones que deben detectarse;
  - batería completa.
- **Terminada cuando:** todo lo anterior está en verde y se probó una actualización real.

### C5 (opcional) · Catálogo para compartir
- **Objetivo:** PDF del catálogo filtrado (con o sin precios) para WhatsApp, reutilizando `services/pdf.js`.
- **Depende de:** C3.
- **Pruebas:** e2e de generación; contenido según los filtros; sin precios cuando se elige así.

### C6 · Estabilización e instalación
- Versión nueva, batería completa, rendimiento con muchos modelos y fotos, actualización real con datos.
- Instalación solo con autorización del dueño.

## 10. Pruebas y criterios de aceptación (resumen)

1. Crear o editar un modelo **no cambia** ningún producto ni su stock. Se compara el inventario completo antes y
   después.
2. Vender una pieza descuenta **1 unidad por pieza** al confirmar; el precio es el del producto. Sin cálculo por
   gramos y sin materiales.
3. Vender N prendas fabricadas descuenta **cantidad × N** de cada componente al confirmar. Un pedido o apartado
   solo reserva; entregar descuenta.
4. Un ajuste en una venta no cambia el modelo.
5. Editar o archivar un modelo no cambia ventas ni pendientes ya creados.
6. Un componente o producto eliminado: aviso en el catálogo y bloqueo al agregar o confirmar.
7. Sin doble descuento: doble toque, recargar a mitad y volver atrás.
8. Respaldo y restauración con modelos y fotos; respaldo antiguo sin modelos aceptado.
9. Actualización real desde la 2.1.2: datos idénticos, base 5, 0 errores.
10. Las 22 suites actuales siguen en verde, más las nuevas.

## 11. Recomendación técnica final

Hacer el catálogo como una **capa nueva de modelos que apunta al inventario y reutiliza la prenda a medida** para
vender. **No** como un inventario aparte ni como una venta aparte.

Así, todo lo delicado (reservas, descuentos, transacción, histórico, anulación y devolución) sigue pasando por el
código que ya está probado. El catálogo solo agrega:
- cómo se muestra cada modelo;
- la composición guardada de los modelos fabricados.

Empezar por **C1 y C2**, que no cambian nada visible, y pasar a C3 cuando estén aprobadas.

### Decisiones que necesito del dueño antes de empezar

1. **Precio del modelo fabricado:**
   - (a) precio propio fijo, con la suma de componentes solo como referencia (recomendado);
   - (b) siempre la suma de los precios de los componentes, como la prenda a medida de hoy.
2. **Categorías del catálogo:**
   - (a) lista propia administrable, que empieza con Pulseras, Cadenas, Anillos, Aretes, Dijes y Conjuntos
     (recomendado);
   - (b) usar la categoría de texto libre del inventario.
3. **Tamaño de las fotos nuevas del catálogo:**
   - (a) 1000 px, mejor calidad y más espacio (recomendado);
   - (b) 300 px, como hoy.
4. **Componente eliminado en la prenda a medida actual:**
   - (a) corregirlo también ahí: la venta se bloquea con un aviso (recomendado);
   - (b) dejarlo como está y validar solo en el catálogo.
5. **Crear un modelo desde un producto:**
   - (a) cualquier producto del inventario, con los marcados como joya primero (recomendado);
   - (b) solo los marcados como joya.
6. **Variantes** (la misma cadena en 45 y 50 cm): en esta primera versión, ¿un modelo por producto (recomendado), o
   un modelo con varias medidas, que se dejaría para después?

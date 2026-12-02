# Ficha técnica de joyería y constancia de garantía · Informe

**Rama:** `claude/ficha-tecnica-joyeria`, creada desde `claude/inventario-joyeria` (pasos 1 y 2, rc.7).
**Versión resultante:** 2.0.0-rc.8. **Sin unir a `main`, publicar ni instalar.**

## Fase 1 · Auditoría previa
- **Corrección del paso 1 (conservar campos al editar):** funciona como se diseñó. No se encontraron problemas. Las 8
  pruebas de inventario siguen pasando.
- **Productos:** se crean y editan con `guardarProducto()` y se consultan en su hoja de detalle. Se venden con el
  asistente (`registrarVenta`) o al entregar un pedido o apartado (`entregarPendiente`).
- **Documentos:** la factura y el estado de resultados usan la misma hoja de 720 px, el visor con "Ver a tamaño real",
  `crearPdf()` y `compartirArchivo()` de `services/pdf.js`, y la impresión de `#zonaImpresion`. La ficha reutiliza
  todo eso.
- **Ventas históricas:** cada ítem guarda una copia del nombre, el precio y el costo, pero **no** guardaba ninguna
  característica del producto. La factura todavía lee la descripción del producto actual (riesgo R2 de la auditoría;
  no se cambió).
- **Paso 2 (no instalado):** sus 8 "datos de joyería" se **reemplazan** por el modelo pedido aquí. Como nunca se
  instalaron, ningún dato real los tiene. Si algún producto de prueba los tuviera, se conservan (paso 1), pero ya no
  se muestran.

## Fase 2 · Características técnicas
- **Interruptor:** en el formulario general, **"Es una joya (habilita las características técnicas)"**. Al marcarlo
  aparece la sección **"Características técnicas"**.
- **Campos:**
  - tipo de joya (Cadena, Anillo, Pulsera, Aretes, Dije, Esclava, Tobillera, Balines u Otro, con "¿Qué tipo de joya?");
  - material o metal y color del metal;
  - **quilataje declarado / verificado** y **ley declarada / verificada**, siempre separados;
  - peso (g), longitud (cm), talla, ancho, alto y diámetro (mm);
  - tejido o diseño, broche, piedras o detalles y observaciones técnicas.
  - La foto de la pieza es la foto del producto (se reutiliza el sistema actual).
- **Campos según el tipo:**

  | Tipo | Campos de medida que se muestran |
  |---|---|
  | Anillo | talla y ancho |
  | Cadena, pulsera, tobillera | longitud, ancho y broche |
  | Esclava | diámetro y ancho |
  | Aretes | alto, ancho, diámetro y broche |
  | Dije | alto y ancho |
  | Balines | diámetro y broche |
  | Sin tipo u "Otro" | todos |

  Los comunes se muestran siempre. Un campo oculto que tenga valor se conserva.
- **Nada es obligatorio.** Los números aceptan coma decimal y deben ser mayores que 0. Lo vacío no se guarda.
- **No se asume verificación:** si el valor verificado está vacío, la ficha dice "Sin verificar".
- **Desmarcar "Es una joya"** no borra las características, que vuelven a aparecer al marcarla de nuevo. Mientras está
  desmarcado, el producto se vende como uno general (sin ficha).
- **Producto general:** sigue guardando exactamente el registro de siempre, sin campos nuevos.
- **Consulta:** en el detalle del producto se ve el bloque "Características técnicas" (solo los valores escritos y
  pertinentes).

## Fase 3 · Ficha técnica para el cliente
- **Dónde está:** el botón **"Ficha técnica y garantía"** aparece en el detalle de la venta y en la factura, solo si la
  venta tiene joyas con características guardadas.
- **Ventana previa:**
  - si hay varias joyas, se elige la pieza;
  - los textos de garantía vienen de **Ajustes › Garantía** y se pueden cambiar **solo para esa ficha**.
- **Contenido del documento:**
  - nombre o marca y logo del negocio;
  - número único `FT-<folio de la factura o código de la venta>-<pieza>`: siempre el mismo para la misma pieza, sin
    consumir contadores;
  - fecha de compra, cliente, pieza, referencia interna y comprobante de compra;
  - características, con declarado y verificado por separado, y la foto;
  - la garantía: plazo, qué cubre, exclusiones, cuidados y cómo solicitar atención;
  - firmas y la nota "complementa el comprobante de compra y no lo reemplaza".
- **Garantía:** en Ajustes empieza **vacía**, porque la app no propone condiciones. Lo vacío no aparece. Si todo está
  vacío, la ficha dice "El establecimiento no definió condiciones de garantía en esta ficha".

## Fase 4 · Protección de los datos históricos
- **Copia al vender:** al vender una joya, la venta guarda en el ítem una **copia** de sus características y de la
  referencia de su foto (`item.joya`). Se hace igual al entregar pedidos y apartados (`entregarPendiente`), con los
  datos del producto en el momento de la entrega.
- **La ficha usa solo esa copia:** editar el producto después no la cambia (prueba 7).
- **Ventas anteriores:** no se tocan y no reciben características inventadas. Por eso no ofrecen ficha.
- **La foto copiada queda protegida:** la limpieza de imágenes sin uso la respeta y viaja en los respaldos.

## Fase 5 · Generación y entrega
Se ve antes de generarla y se puede imprimir, descargar en PDF (una página) y compartir; si el teléfono no permite
compartir, se descarga. El comprobante de compra y la factura no cambian: la ficha es un documento aparte.

## Archivos
- **Nuevos:**
  - `src/features/sales/technical-sheet.js` (la ventana y el documento);
  - `src/features/settings/warranty-section.js` (Ajustes › Garantía);
  - `tests/e2e/ficha.e2e.cjs` (18 casos);
  - este informe y sus capturas.
- **Modificados:**
  - `src/business/inventory-rules.js`: `CAMPOS_JOYERIA`, `TIPOS_JOYA`, `ETIQUETAS_JOYERIA`, `campoPertinente`,
    `nombreTipoJoya`, `valorJoya`, `lineasFichaJoya`, `fichaDeProducto` y la lectura de los campos en
    `guardarProducto`.
  - `src/business/invoicing.js`: `CAMPOS_GARANTIA`, `piezasConFicha`, `numeroFicha` y `lineasGarantia`.
  - `src/business/sales-rules.js`: `construirVenta` pasa la copia `joya` al ítem.
  - `src/business/orders-rules.js`: `entregarPendiente` guarda la copia.
  - `src/business/validation.js`: mensajes de error.
  - `src/operations/sales.js`: toma la copia del inventario al vender.
  - `src/data/schema.js`:
    - tipos de las características;
    - copia en la venta y su foto;
    - textos de garantía;
    - validación de objetos anidados en los respaldos.
  - `src/features/inventory/product-form.js`: el interruptor, la sección y el detalle.
  - `src/features/sales/index.js` y `sale-detail.js`, `src/features/invoices/invoice-view.js`: el botón y la hoja con nombre.
  - `src/features/settings/settings-menu.js`: la nueva sección.
  - `styles/invoice.css` y `styles/components.css`.
  - Pruebas: `tests/business/joyeria.test.js` reescrita para el modelo nuevo; en `tests/e2e/inventario.e2e.cjs` se
    quitaron los casos del paso 2 (cubiertos ahora en `ficha.e2e.cjs`).
  - Versión y lista de precarga.
- **No se tocaron:**
  - precios, costos, márgenes, ganancia, stock, compras ni contabilidad;
  - la estructura de IndexedDB ni las migraciones;
  - las ventas ni las facturas anteriores.

## Pruebas (todas ejecutadas)

| Prueba | Resultado |
|---|---|
| Unitarias (14 de ficha técnica) | 116/116 |
| Arquitectura y lista sin conexión | correctas |
| Núcleo | 28/28 |
| Datos (respaldos) | 17/17 |
| Reglas | 46/46 |
| Módulos | 9/9, idénticos a la original |
| Seguridad | 31/31 |
| Migración | 17/17 |
| Integral | 19/19 |
| Funciones (incluye ventas y estrés) | 24/24 |
| Instalación | 9/9 |
| Contable | 16/16 |
| Inventario | 8/8 |
| **Ficha técnica (nueva)** | **18/18** |

Además se revisaron como imágenes el formulario (claro y oscuro), la ventana, la ficha en el teléfono y el PDF.

## Riesgos y limitaciones
1. **Pesos distintos dentro de una misma referencia:** no se implementó. Un producto tiene un solo peso y una sola
   ficha para todas sus unidades. Para piezas con peso propio, hoy se registra **un producto por pieza** (stock 1).
   - Propuesta para después, con autorización: un registro de "piezas" dentro del producto (código, peso y
     características por unidad), elegido al vender. Afecta inventario, ventas y reservas, así que requiere su propio
     diseño.
2. **Referencia de la pieza:** la ficha muestra el identificador interno del producto. No hay un campo de "código o
   referencia" propio porque no estaba en el alcance.
3. **Garantía larga:** con textos muy largos la ficha puede pasar a una segunda página del PDF.
4. **La factura sigue leyendo la descripción del producto actual** (R2). No se cambió, porque no estaba en el alcance.
5. **Ficha antes de vender:** la copia de la venta del asistente se toma al confirmar el cobro. Si alguien edita el
   producto en otra pestaña mientras la venta está abierta, la copia tendrá los datos guardados en ese momento.
6. **Datos del paso 2:** sus campos quedaron reemplazados. Solo afecta a datos de prueba, porque no se instaló.

# Inventario · Paso 2: datos de joyería en el producto · Informe

**Rama:** `claude/inventario-joyeria`, creada desde `claude/inventario-conservar-campos` (paso 1, 2.0.0-rc.6).
**Versión resultante:** 2.0.0-rc.7. **Sin unir a `main` ni publicar.** Incluye el paso 1.

## Qué se agregó
Sección plegable **"Datos de joyería (opcional)"** en el formulario del producto, debajo de la descripción:

| Campo | Se guarda como | Sugerencias (se puede escribir cualquier otro valor) |
|---|---|---|
| Tipo de pieza (`tipoPieza`) | texto | Anillo, Argolla, Aretes, Topos, Cadena, Collar, Dije, Pulsera, Manilla, Tobillera, Juego |
| Material (`material`) | texto | Oro amarillo, Oro blanco, Oro rosado, Plata, Acero inoxidable, Enchapado en oro |
| Quilataje (`quilataje`) | texto | 10k, 14k, 18k, 24k |
| Ley (`ley`) | texto | 417, 585, 750, 999, 925, 950 |
| Peso (`peso`) | número, gramos (acepta coma decimal) | — |
| Talla (`talla`) | texto | — |
| Longitud (`longitud`) | número, centímetros | — |
| Dimensiones (`dimensiones`) | texto libre | — |

Las sugerencias también incluyen los valores ya escritos en otros productos.

- La sección aparece **cerrada** si el producto no tiene datos y **abierta** si los tiene.
- El detalle del producto muestra un **resumen de una línea**, por ejemplo: "Anillo · Oro amarillo 18k · Ley 750 · 3,2 g · Talla 7".
- **Peso y longitud** deben ser números mayores que 0. Si no lo son, no se guarda nada, la sección se abre y el error aparece junto al campo.
- **Vaciar un dato lo quita del producto.** Un producto sin datos de joyería queda exactamente igual que antes: no se agregan campos vacíos.
- **Son solo descriptivos:** no cambian el precio, el costo, la ganancia, las unidades, los movimientos, las compras, las ventas, las facturas ni los reportes.

## Archivos modificados
- `src/business/inventory-rules.js`:
  - `CAMPOS_JOYERIA`;
  - la lectura y validación de esos campos;
  - su uso en `guardarProducto`.
- `src/business/validation.js`: 2 mensajes (peso, longitud).
- `src/data/schema.js`: los tipos de los 8 campos, para validar los respaldos.
- `src/features/inventory/product-form.js`: la sección, las sugerencias y el resumen.
- Pruebas:
  - nueva `tests/business/joyeria.test.js` (9);
  - `tests/e2e/inventario.e2e.cjs` (+7 casos J1–J7);
  - en `tests/business/producto-campos.test.js` y en el ejemplo de `inventario.e2e.cjs`, `dimensiones` pasa a ser texto, porque ahora es un campo con tipo definido.
- Versión y lista de precarga.
- **No se tocó:** la base de datos, las migraciones, los estilos ni otros módulos.

## Pruebas (todas ejecutadas)

| Prueba | Resultado |
|---|---|
| Unitarias | 111/111 |
| Arquitectura y lista sin conexión | correctas |
| Núcleo | 28/28 |
| Datos | 17/17 |
| Reglas | 46/46 |
| Módulos (contra la original) | 9/9, idénticos |
| Seguridad (incluye tema oscuro y 320 px) | 31/31 |
| Migración | 17/17 |
| Integral | 19/19 |
| Funciones | 24/24 |
| Instalación | 9/9 |
| Contable | 16/16 |
| Inventario (pasos 1 y 2) | 15/15 |

Además se revisó visualmente el formulario en el teléfono, en tema claro y oscuro: `formulario.png`.

## Riesgos y limitaciones
1. **Validación más estricta de los respaldos:** un respaldo que traiga `peso` o `longitud` que no sean números, o textos guardados como números, se rechaza al restaurar. Los respaldos actuales no tienen estos campos, así que no se ven afectados.
2. **Quilataje y ley no se relacionan entre sí** (18k ≠ 750 no se avisa). Relacionarlos sería una regla nueva.
3. **Las facturas y ventas no muestran ni copian estos datos**, la búsqueda no los usa y la lista de productos no los muestra. Cada cosa sería un paso aparte.
4. **El peso no interviene en el precio ni en el costo** (eso fue a propósito en este paso).

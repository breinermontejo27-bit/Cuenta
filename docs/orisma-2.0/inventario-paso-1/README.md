# Inventario · Paso 1: conservar los campos del producto al editar · Informe

**Rama:** `claude/inventario-conservar-campos`, creada desde `claude/estado-resultados` (2.0.0-rc.5, la versión
instalada). **Versión resultante:** 2.0.0-rc.6. **Sin unir a `main` ni publicar.**

## Problema (riesgo R1 de la auditoría)
`guardarProducto()` armaba el producto desde cero con los 11 campos del formulario. Al editar un producto, cualquier
otro campo que tuviera (por ejemplo `peso` o `quilataje`) se perdía. La app original hacía lo mismo.

## Corrección (`src/business/inventory-rules.js`, 1 línea de código y su comentario)
- Los campos del formulario se arman exactamente igual que antes y siguen mandando, también cuando se vacían a
  propósito (foto, categoría, descripción, aviso, unidades/servicio, costo, precio).
- Después, si es una edición, se copian del producto anterior **solo los campos que el formulario no maneja**, al final
  del registro. Así se conservan los campos actuales y los que se agreguen en el futuro aunque el formulario todavía no
  los muestre.
- El `id` no se puede cambiar desde el formulario.
- Un producto sin campos adicionales queda **idéntico** al de siempre, en valores y en orden. Por eso las comparaciones
  con la app original siguen dando 46/46 y 9/9 sin ajustes.
- Crear un producto no cambia. Compras, ventas, costo promedio, existencias y movimientos tampoco: esas funciones ya
  conservaban los campos del producto.

## Archivos
- Modificado: `src/business/inventory-rules.js` (`guardarProducto`).
- Pruebas nuevas: `tests/business/producto-campos.test.js` (12) y `tests/e2e/inventario.e2e.cjs` (8, agregada a
  `npm run test:e2e`).
- Versión (`package.json`, `src/core/config.js`) y lista de precarga.
- No se tocó el formulario, la base de datos, la validación, los respaldos ni otros módulos.

## Pruebas (todas ejecutadas)
| Prueba | Resultado |
|---|---|
| Unitarias (12 nuevas) | 102/102 |
| Arquitectura y lista sin conexión | correctas |
| Núcleo · Datos (respaldos) · Seguridad · Migración | 28/28 · 17/17 · 31/31 · 17/17 |
| Reglas (contra la original) | 46/46 |
| Módulos (contra la original) | 9/9 idénticos |
| Integral · Funciones · Instalación · Contable | 19/19 · 24/24 · 9/9 · 16/16 |
| **Inventario (nueva)** | **8/8** |

Las pruebas nuevas fallan con el código anterior (6 de 12 unitarias y 5 de 8 en el navegador) y pasan con la
corrección: detectan exactamente el problema.

## Riesgos pendientes
1. Si el producto se restaura en la **app original** y se edita allí, esa app sigue perdiendo los campos adicionales
   (no se modifica la app original). Hoy no está en uso.
2. Los campos adicionales se conservan tal como estén; esta corrección no los valida. La validación de cada campo
   corresponde al paso 2.
3. Quitar un campo adicional a propósito todavía no es posible desde la app (no hay dónde editarlo). Será parte del
   formulario del paso 2.

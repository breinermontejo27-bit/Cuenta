# Catálogo de exhibición (Orisma 2.2.0)

Rama `claude/catalogo`. Este documento explica cómo quedó el catálogo. La auditoría y la propuesta previas están en
[`AUDITORIA.md`](AUDITORIA.md).

**Alcance de esta versión: C1, C2 y C3.** El catálogo es solo de exhibición. Todavía **no** tiene:
- venta, reserva ni pedidos o apartados desde el catálogo;
- descuento de inventario;
- cambios en el flujo comercial.

## Decisiones del dueño aplicadas

| Tema | Decisión |
|---|---|
| Tipos de modelo | **Pieza** del inventario (de cualquier producto, sea joya o no) y **fabricado**. En la galería no se separan. |
| Precio de la pieza | Es siempre el precio actual del producto. La pieza no tiene precio propio. |
| Precio del fabricado | Es un precio propio que fija el administrador. El costo y la suma de precios de los componentes se muestran solo como referencia y nunca cambian el precio. |
| Peso del fabricado | Es informativo: no descuenta gramos ni usa el módulo Materiales. |
| Categorías | Colección propia que se puede administrar: crear, cambiar el nombre, ordenar, archivar y recuperar. Sugeridas: Pulseras, Cadenas, Anillos, Aretes, Dijes y Conjuntos. No se tocan las categorías del inventario ni `TIPOS_JOYA`. |
| Fotos | Hasta 8 por modelo; la primera es la portada. Las nuevas se reducen a un máximo de 1000 px en el lado mayor, en JPEG con calidad 0,8. Se guardan en el almacén `archivos` con su huella, sin duplicarlas. Las fotos del inventario no se tocan. |
| Variantes | Un modelo por producto. No hay variantes. |
| Existencias | No deciden si un modelo se muestra: uno sin existencias aparece igual. En la ficha de una pieza solo se informan. |
| Corrección aprobada | En la prenda a medida, un material eliminado ya no cuenta como «disponible sin límite». |

## Estructuras de datos (implementadas)

```js
// modelos (nueva colección; un registro por modelo)
{
  id, tipo: 'pieza' | 'fabricado', nombre, codigo, categoriaId, etiquetas: ['tejida', …], descripcion,
  fotos: [{ foto: 'archivo:img-…' }, …],     // la primera es la portada
  productoId,                                 // solo pieza → inventario
  composicion: [{ productoId, cantidad, nota }], precio, ficha: { tipoJoya, material, peso, … },   // solo fabricado
  activo: true | false,                       // false = archivado (nunca se borra)
  negocioId, creadoEn, creadoPor, modificadoEn, modificadoPor, version, estadoRegistro   // envoltorio de siempre
}
// categoriasCatalogo (nueva colección)
{ id, nombre, orden, activo, …envoltorio }
```

- La **ficha** del fabricado usa los mismos campos de la joya del inventario (`CAMPOS_JOYERIA`), sin la marca `esJoya`.
- La ficha de una pieza **no se copia**: se lee del producto, solo si el producto está marcado como joya.
- `cantidad` está en unidades del producto (1 balín, 1 broche…). No es un peso.
- **No hay campos nuevos en ventas ni en pendientes.** El `modeloId` del ítem queda para la etapa comercial (ver más abajo).

## Base de datos y respaldos (C1)

- **IndexedDB 4 → 5:** el paso 5 solo crea los almacenes `modelos` y `categoriasCatalogo` vacíos, con los índices `n` y `negocio`. No usa la transacción, así que no lee ni cambia datos existentes.
- **Esquema 3 → 4:** un respaldo nuevo dice «esquema 4». Una app 2.1.2 o anterior lo rechaza, en vez de restaurarlo sin el catálogo y perder los modelos.
- **Respaldos antiguos:** los que no traen las colecciones nuevas siguen sirviendo: se toman como listas vacías (`COLECCIONES_OPCIONALES`).
- **Fotos:** `CAMPOS_IMAGEN.modelos = [['fotos', '*', 'foto']]`. Con esto:
  - se guardan aparte y sin duplicar;
  - el respaldo las incluye como imagen;
  - la limpieza de imágenes no borra las que usa un modelo.
- **Historial y respaldos en Ajustes:** tienen nombre para las dos colecciones.
- **Sincronización:** las incluye, porque recorre `COLECCIONES`.

## Archivos

**Creados:**
- `src/business/catalog-rules.js`: reglas puras.
- `src/operations/catalog.js`: casos de uso, permisos y transacción única.
- `src/features/catalog/index.js`: galería, buscador y filtros.
- `src/features/catalog/model-detail.js`: ficha del modelo.
- `src/features/catalog/model-form.js`: nuevo modelo, elegir producto, crear y editar, fotos y composición.
- `src/features/catalog/categories.js`: administración de categorías.
- `tests/business/catalogo.test.js`: 22 pruebas.
- `tests/e2e/catalogo.e2e.cjs`: 20 casos.

**Modificados** (cambios pequeños, solo se agrega):
- `src/core/config.js`: colecciones nuevas.
- `src/data/migrations.js`: paso 5.
- `src/data/schema.js`: formas, imágenes y esquema 4.
- `src/data/backup.js`: colecciones opcionales.
- `src/services/images.js`: calidad opcional; por defecto sigue en 0,85.
- `src/business/inventory-rules.js`: la corrección de `validarMateriales`.
- `src/app.js`: registro del módulo.
- `src/features/more/index.js`: acceso en Más.
- `src/features/settings/history-section.js` y `backup-section.js`: nombres de las colecciones.
- `index.html`: ícono `catalogo`.
- `styles/components.css`: estilos del catálogo.
- `src/precache-list.js`: regenerado.
- `package.json`: suite e2e.
- Pruebas ajustadas por el cambio de esquema, con el motivo escrito en cada una:
  - `tests/data/data.test.js`: conteos de las colecciones nuevas;
  - `tests/data/modelo-v2.test.js`: esquema 4;
  - `tests/e2e/datos.e2e.cjs` (B1): esquema 4.

**No se tocaron:** ventas, pendientes, Materiales, lotes, Taller, Caja, Reportes, Créditos, compra y venta de material,
y el formulario y la lista del inventario.

## Integridad

- **El catálogo no cambia el inventario.** Las operaciones solo escriben `modelos` y `categoriasCatalogo`. Lo vigilan:
  - una prueba unitaria que lee el código;
  - la prueba e2e, que compara inventario, movimientos, ventas y pendientes antes y después de cada paso.
- **Referencias:**
  - al crear o editar, el producto o los componentes tienen que existir; uno eliminado se rechaza con un mensaje claro;
  - después, si un producto o componente se elimina, la galería marca el modelo con un aviso y la ficha explica qué pasó;
  - la pieza queda «Sin precio» y el componente aparece como «Eliminado»;
  - nada se ignora en silencio.
- **Permisos:**
  - cualquier usuario consulta el catálogo;
  - crear, editar, archivar y administrar categorías pide el permiso de inventario (dueño y administrador), en la operación y no solo en la pantalla;
  - el costo de los componentes solo lo ve quien puede ver costos.
- **Doble toque:** todas las acciones pasan por `operar()`.
- **Guardado:** todo pasa por `guardarCambios`, que hace una transacción, valida el esquema, deja auditoría y sella el envoltorio.

## Preparado para la integración comercial (no implementada)

- **Identificador estable:** cada modelo tiene un `id` fijo que no cambia al editar ni al archivar.
- **Pieza:**
  - venderla será agregar `{ productoId }` al carrito, como hoy se hace al buscar el producto;
  - precio y existencias ya se leen del producto (`vistaModelo`).
- **Fabricado:**
  - `composicion` tiene la misma forma que los `materiales` de la prenda a medida (`{ productoId, cantidad }` + nota);
  - venderlo será abrir la prenda a medida con esa composición y el precio del modelo ya cargados, y ajustarla solo para esa venta. Así la validación, la reserva, el descuento al confirmar o entregar, la devolución y la anulación serán las de siempre.
- **Trazabilidad:** se agregará `modeloId` (opcional) al ítem de venta o pendiente. El histórico seguirá siendo la copia del ítem, así que editar o archivar un modelo no cambiará ventas pasadas.
- **Responsabilidades:**
  - el catálogo nunca descontará inventario;
  - el descuento seguirá ocurriendo solo en `registrarVenta` o al entregar un pendiente.

## Riesgos pendientes

1. **Pendientes ya creados:** un pendiente con un material que luego se elimina sigue sin bloquearse al entregar. La entrega usa su propia regla (`faltanteParaEntregar`), que no se cambió por estar fuera del alcance aprobado. La corrección cubre agregar la prenda, confirmar la venta y crear el pendiente.
2. **Espacio:** las fotos de 1000 px ocupan unas 6 veces más que las de 300 px (unos 100–200 KB cada una). Con muchos modelos crecen el espacio del teléfono y el tamaño de los respaldos.
3. **Rol cambiado sin navegar:** el botón «Nuevo modelo» se recalcula al cambiar de pantalla. Si el rol cambiara sin navegar, el botón podría verse un momento, pero la operación igual lo rechaza.

## Capturas

Datos ficticios: `capturas/1-galeria.png`, `2-ficha-fabricado.png`, `3-formulario-fabricado.png`, `4-nuevo-modelo.png`,
`5-categorias.png` y `6-computador.png`.

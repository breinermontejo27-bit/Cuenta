# Orisma Web

Web pública de catálogo, independiente de la app Orisma. No la modifica, no lee sus datos y no usa servicios externos.

| Carpeta | Qué es |
|---|---|
| `identidad/` | Etapa 2: identidad visual aprobada |
| `sitio/` | Etapa 3: la web. Se abre con `sitio/index.html` |
| `admin/` | Etapa 4: la administración. **No se sube con la web pública** |
| `docs/` | Etapa 5: [plan de integración](docs/INTEGRACION.md) y esquema del contrato |
| `pruebas/` | `reglas.js`, `admin.js` y `compatibilidad.mjs` (se ejecutan con `node`) |

**Este repositorio es público.** No subas piezas, precios, fotos ni teléfonos reales. Las carpetas `logo/` son privadas y git las ignora; sin ellas, la web muestra el nombre escrito.

## Capas de `sitio/js`

| Archivo | Responsabilidad |
|---|---|
| `datos-demo.js` | Datos inventados, con la forma del contrato |
| `fuente.js` | Único archivo que sabe de dónde salen los datos |
| `catalogo.js` | Reglas: qué se publica, precios, búsqueda, mensaje, tallas. Sin página ni red |
| `app.js` | Pantallas, rutas y eventos |

## Contrato público (versión 1)

`{ contrato, demostracion, config, categorias[], joyas[] }`

- `config`: `whatsapp`, `sitio` (https), `correo`, `direccion`, `horario`, `instagram`. Lo vacío no se muestra.
- `categorias[]`: `id`, `nombre`, `orden`.
- `joyas[]`: `id`, `enlace`, `nombre`, `referencia`, `descripcion`, `categoriaId`, `estado`, `precio`, `disponibilidad`, `destacada`, `fotos[{src, pequena, alt}]`, `caracteristicas{material, color, ley, peso, talla, largo, ancho, alto, diametro, tejido, piedras, broche}`.

Reglas:

- Solo se ve lo que tiene `estado: 'publicado'`. Borrador, archivado o sin estado no aparecen.
- Precio vacío, 0, negativo o ilegible: «Consultar precio». Va al final al ordenar por precio.
- `enlace` se asigna una vez y no cambia, aunque cambien el nombre o la referencia.
- Cualquier campo fuera del contrato (costo, existencias, proveedor, composición…) se descarta. Aun así, **no debe enviarse**: lo que llega al navegador se puede leer.

## Administración (`admin/`)

Usa los estilos y las reglas de `sitio/`. Necesita servidor (por ejemplo `python3 -m http.server` en `orisma-web/`) para que funcione la vista previa.

| Archivo | Responsabilidad |
|---|---|
| `js/reglas.js` | Modelos, categorías, estados, precios, publicación, copias y lectura de respaldos. Sin página |
| `js/almacen.js` | Único archivo que guarda. Hoy: IndexedDB de este navegador |
| `js/demo.js` | Inventario y costos inventados |
| `js/app.js` | Pantallas |

- **Modelo:** misma forma que `modelos` de Orisma (`id`, `tipo`, `nombre`, `codigo`, `categoriaId`, `etiquetas`, `descripcion`, `fotos`, `productoId` o `composicion` + `precio` + `ficha`), más lo propio de la web: `estado`, `enlace`, `enlaceFijo`, `disponibilidad`, `destacada`, `actualizado`.
- **Pieza:** no guarda precio ni características; se leen siempre del producto. Un producto tiene como máximo un modelo.
- **Fabricado:** precio propio o vacío. El costo de la composición es informativo y no descuenta nada.
- **Publicar** exige nombre, categoría activa, una foto y, en las piezas, que el producto exista. El enlace queda fijo al publicar por primera vez.
- **Archivar** no borra. Al recuperar vuelve como borrador.
- **Ley y quilataje** solo salen si están verificados; los declarados se quedan aquí.
- **Orden en la web:** destacadas, luego categoría y nombre.
- **Sin accesos:** no hay usuarios ni contraseñas. Llegarán con los de Orisma en la integración.
- **Dos espacios:** `demo` y `real` se guardan aparte.
- **Dos pestañas:** si otra guardó antes, no se pisa su cambio.

## Antes de publicar

Quitar `noindex` y añadir `og:image` y `og:url` en `index.html`; poner `demostracion: false`; completar contacto y condiciones; usar fotos reales.

# Orisma Web

Web pública de catálogo, independiente de la app Orisma. No la modifica, no lee sus datos y no usa servicios externos.

| Carpeta | Qué es |
|---|---|
| `identidad/` | Etapa 2: identidad visual aprobada |
| `sitio/` | Etapa 3: la web. Se abre con `sitio/index.html` |
| `pruebas/` | `node orisma-web/pruebas/reglas.js` |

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

## Antes de publicar

Quitar `noindex` y añadir `og:image` y `og:url` en `index.html`; poner `demostracion: false`; completar contacto y condiciones; usar fotos reales.

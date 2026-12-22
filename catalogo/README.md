# Catálogo público de joyas

Página independiente de la app, sin dependencias ni compilación. Se abre en `/catalogo/`.

| Archivo | Qué hace |
|---|---|
| `datos.js` | Piezas de muestra, con la forma de los datos de Orisma |
| `orisma.js` | Convierte datos de Orisma en la vista pública y lee respaldos |
| `app.js` | Galería, ficha, selección, medidas y ajustes |
| `estilos.css` | Identidad visual (colores y letras al inicio) |
| `img/` | Imágenes de muestra, generadas en 3D |

**Privacidad.** El repositorio es público: no guardes aquí datos ni fotos reales. `orisma.js` copia solo los campos
que un cliente puede ver; nunca costos, existencias, clientes, ventas ni observaciones técnicas.

## Integrarlo en Orisma

La app entrega sus datos y el catálogo se dibuja solo:

```js
CatalogoOrisma.mostrar({
  modelos: listar('modelos'),
  categoriasCatalogo: listar('categoriasCatalogo'),
  inventario: listar('inventario'),
  config: obtenerAjustes(),
});
```

Las fotos deben llegar como `data:image/…` (igual que en un respaldo). Para que funcione sin conexión hay que sumar
estos archivos a `src/precache-list.js` y servir Forum y Figtree desde el propio sitio.

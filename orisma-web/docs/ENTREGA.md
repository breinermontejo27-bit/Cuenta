# Orisma Web: guía de entrega (Etapa 6)

La web y su administración están terminadas y funcionan con datos de demostración. **No están publicadas en internet** y Orisma no se ha modificado.

## Usar la administración

1. Abre la administración y toca **Ir a Mi catálogo**. La demostración queda aparte. La primera vez, agrega las categorías con el botón que aparece allí.
2. En **Copias**, usa *Traer de Orisma* con un respaldo sin frase, o crea los modelos a mano. Después borra ese respaldo del dispositivo si ya no lo necesitas.
3. En cada modelo revisa nombre, fotos, categoría, precio y ley verificada. Luego toca **Publicar**.
4. En **Datos comerciales** completa WhatsApp, contacto y condiciones.
5. En **Ver la web** revisa el resultado en celular y computador.
6. En **Copias** descarga una copia. Hazlo siempre después de trabajar: todo vive en ese navegador.

Dentro del modelo, «Publicar» solo lo marca para salir. La web se arma en la sección **Publicar**.

## Poner la web en internet

Hazlo solo después de la auditoría (abajo).

1. Consigue un dominio y un alojamiento de archivos con HTTPS, **separado del de la app Orisma**. El paquete incluye reglas de seguridad para Cloudflare Pages y Netlify; en otro alojamiento funciona con la protección que trae cada página.
2. Escribe el dominio en **Datos comerciales, Dirección de la web**.
3. En **Publicar**, revisa qué cambia y descarga el paquete.
4. Descomprime el ZIP y sube **todo su contenido** a la raíz del alojamiento. Si subes archivo por archivo, deja `publicacion.json` para el final.
5. Abre la web en el celular, entra a una joya, compártela por WhatsApp y revisa el mensaje.
6. Guarda ese ZIP. **Para volver atrás, sube el anterior.**

Para cambiar un precio o una joya se repiten los pasos 3 a 6. La web no se actualiza sola.

El ZIP no se abre con doble clic en `index.html`: necesita un alojamiento.

## Auditoría antes de publicar

- [ ] Fotos reales, fieles y con permiso de uso. Ninguna imagen de demostración, **incluida la portada** (`sitio/img/portada.webp` y `portada-movil.webp`).
- [ ] Precios, pesos y leyes revisados contra cada pieza.
- [ ] Textos de «Nuestra marca» aprobados por el dueño.
- [ ] Condiciones completas y revisadas: garantía, cambios, envíos, pagos y tratamiento de datos personales. Conviene que las mire un abogado en Colombia.
- [ ] El paquete viene de «Mi catálogo», no de la demostración.
- [ ] Buscar en `publicacion.json` un costo, un proveedor y un cliente conocidos: no deben aparecer.
- [ ] Prueba en un iPhone y un Android reales.
- [ ] El paquete anterior está guardado.

## Estado frente al proyecto

| Pedido | Estado |
|---|---|
| Inicio, catálogo, categorías, buscador, filtros, orden, fichas, galería | Listo |
| Nuestra marca, guías, materiales y cuidados | Listo; los textos de marca esperan aprobación |
| Contacto y condiciones | Listo; faltan los datos reales |
| Selección y mensaje de WhatsApp | Listo; falta el número |
| Administración | Lista, en un solo navegador |
| Página propia por joya, imagen y texto al compartir | Listo; se activa con el dominio |
| Integración con Orisma | Planificada en [INTEGRACION.md](INTEGRACION.md) |
| Publicación | Pendiente de integración y auditoría |

## Lo que se comprobó

- Recorrido completo de la web, la administración y el paquete ya descomprimido, en Chromium con tamaños de celular, tableta y computador.
- Accesibilidad automática (axe, WCAG 2.2 AA) en 9 páginas públicas y 7 de administración: 0 problemas. No reemplaza una prueba con personas.
- Primera carga en celular: unos 250 KB en el inicio y 300 KB en una joya.
- Con 300 piezas de prueba, la lista carga por partes.

**No se ha probado** en Safari, Firefox ni teléfonos físicos, ni la vista de los enlaces dentro de WhatsApp, que necesita el dominio real.

## Limitaciones conocidas

- La administración no tiene usuarios ni contraseña, y no sincroniza entre dispositivos.
- Las imágenes de demostración son modelos 3D inventados, no joyas de Orisma.
- El logotipo es una imagen. Para impresión grande o grabado hace falta el SVG.

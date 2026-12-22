# Orisma Web: preparación de la integración (Etapa 5)

Referencia: Orisma 2.2.0, esquema de datos 4. **Nada está conectado y Orisma no se ha modificado.** Este documento propone; lo marcado con «Decisión» lo aprueba el dueño.

## 1. Resumen

- **Orisma manda.** Inventario, precios, categorías y modelos viven allí. La web no guarda una segunda verdad.
- **La web recibe una foto fija**, la *publicación*: un archivo con solo lo público. Nunca lee la base de Orisma.
- **Publicar es un acto a propósito**, con una revisión previa de lo que va a cambiar.
- **Primero con archivo, después automático.** El archivo es el mismo en los dos casos, así que la web no se reconstruye.

```
Orisma (privado, en el dispositivo)          Alojamiento web (público)
inventario + modelos + categorías  ──►  publicacion.json + fotos  ──►  Orisma Web
                 publicar(): lista cerrada de campos       solo lectura
```

## 2. Qué hay hoy en Orisma

| Hecho | Dónde se ve | Consecuencia |
|---|---|---|
| Los datos están solo en el dispositivo (IndexedDB) | `src/data/database.js` | La web no puede preguntarle a Orisma: alguien tiene que publicar |
| La sincronización está escrita, pero sin servidor elegido | `src/services/sync/http.js` | No hay nube a la cual conectarse todavía |
| Hay roles: dueño, administrador, vendedor y consulta | `src/business/permisos.js` | Se aprovechan; no se crean otros |
| No se encontró inicio de sesión contra un servidor. El PIN bloquea el dispositivo | `src/operations/lock.js` | El PIN **no** sirve para autorizar una publicación en internet |
| La app solo permite conexiones a su propio sitio | `index.html` (`connect-src 'self'`) | Publicar desde la app exigirá autorizar una dirección exacta |
| Ya existen `modelos` y `categoriasCatalogo` | `src/data/schema.js` | La web usa esos registros; no crea otros |

## 3. Quién manda en cada dato

| Dato | Fuente de verdad | En la web |
|---|---|---|
| Precio de una pieza | Producto del inventario | Se lee al publicar; el modelo no lo copia |
| Características de una pieza | Producto, si está marcado como joya | Igual |
| Precio, características y composición de un fabricado | Modelo | La composición y el costo no salen |
| Nombre comercial, referencia, descripción, fotos | Modelo | Igual |
| Categorías y su orden | `categoriasCatalogo` | Solo las activas con joyas publicadas |
| Estado, enlace, disponibilidad, destacada | Modelo, bloque nuevo `web` | Igual |
| WhatsApp, contacto, condiciones, mostrar precios | Bloque nuevo `web` en los ajustes | Lo vacío no se muestra |
| Existencias | Inventario | **No salen**, y no cambian la disponibilidad por sí solas |
| Selección del cliente | Navegador del cliente | No llega a Orisma ni reserva nada |

No se reutilizan sin preguntar el teléfono, correo ni dirección de los ajustes de Orisma: pueden ser personales o de facturación.

## 4. Identificadores y relaciones

- **`modelo.id`** es la identidad de la joya, para siempre. Formato de Orisma: letras, números, `-` y `_`, hasta 64.
- **`enlace`** es la dirección pública. Se propone desde el nombre, queda fijo al publicar por primera vez y no se reutiliza, ni siquiera el de un archivado.
- **`codigo`** (referencia) puede cambiar. No se usa como llave.
- Una **pieza** apunta a un producto por `productoId`, y un producto tiene como máximo un modelo.
- Un **fabricado** apunta a productos desde `composicion[].productoId`.
- Un modelo apunta a su categoría por `categoriaId`. Si la categoría se archiva, la joya sigue visible sin categoría y se avisa.
- Una venta futura podrá guardar `modeloId`. No forma parte de esta integración.

## 5. Cambios que necesitará Orisma

Son aditivos y se harán en una versión nueva, con respaldo previo.

```js
modelo.web  = { estado, enlace, enlaceFijo, disponibilidad, destacada, publicadoEn }
modelo.fotos = [{ foto, alt }]                       // se agrega alt
ajustes.web = { whatsapp, sitio, correo, direccion, horario, instagram, condiciones, mostrarPrecios }
```

1. **Subir el esquema de 4 a 5**, para que una versión anterior rechace estos respaldos en vez de perder el bloque `web`.
2. **Conservar `alt` al editar.** Hoy, guardar un modelo reconstruye las fotos y borraría ese texto. El bloque `web`, en cambio, sí se conserva.
3. **Permiso nuevo `publicarWeb`** para dueño y administrador. Editar modelos sigue usando `inventario`.
4. **Estados.** `activo: false` equivale a archivado y siempre gana. Al recuperar, `web.estado` queda en borrador.
5. **Auditoría.** Publicar registra quién, cuándo y qué revisión.

### Diferencias por resolver

| Caso | Administración web | Orisma 2.2.0 | Propuesta |
|---|---|---|---|
| Fabricado sin precio | Vacío | Exige un número; acepta 0 | Orisma acepta vacío. Mientras tanto, 0 se publica como «Consultar precio» |
| Fabricado sin composición | Permitido | Exige al menos un componente | Permitirlo como borrador y para publicar en la web |
| Componente que no está en el inventario | Texto y costo libres | No existe | Crear el producto en el inventario. No agregar texto libre a Orisma |
| Foto | 1250 px y una pequeña | 1000 px | Conservar el original de Orisma y crear los tamaños al publicar |

La pantalla `admin/` es un modelo funcional. Al integrar, sus reglas y pantallas pasan al módulo Catálogo de Orisma; no quedan dos administraciones.

## 6. El archivo que recibe la web

- Definición exacta: [`contrato-v1.schema.json`](contrato-v1.schema.json). Es una lista cerrada: lo que no está ahí no se publica.
- Lo genera `publicar()` en `admin/js/reglas.js` y lo vuelve a revisar `preparar()` en `sitio/js/catalogo.js`.
- `precio: null` significa «Consultar precio». Nunca se publica 0.
- Ley y quilataje salen solo si están **verificados**.
- **No salen nunca:** costos, márgenes, existencias, composición, productos vinculados, proveedores, clientes, ventas, etiquetas, observaciones, valores declarados, borradores, archivados, usuarios ni fechas internas.
- **Versiones.** Agregar un campo opcional no rompe la web actual, pero exige actualizar el esquema. Quitar un campo o cambiar su significado exige `contrato: 2`.

## 7. Publicar y actualizar

1. Se revisa el permiso y se genera la publicación con los datos de ese momento.
2. Se valida contra el esquema. Si algo falla, no se publica nada.
3. Se muestra la diferencia: joyas nuevas, retiradas y **precios que cambian**. La persona confirma.
4. Se suben primero las fotos, cada una con un nombre según su contenido (`img/<huella>`), y **al final** `publicacion.json`. Así la web nunca ve una publicación a medias.
5. Se guarda la publicación anterior para poder volver atrás.

Reglas de protección:

- Una publicación sin joyas, o que retira más de la mitad, pide una segunda confirmación.
- Si dos personas publican a la vez, la segunda se rechaza y vuelve a ver la diferencia.
- Entre publicaciones, un precio cambiado en Orisma **no** se ve en la web. Orisma mostrará «Hay cambios sin publicar».
- Si la web no puede leer la publicación, dice que hubo un problema. No muestra datos de demostración.
- Un enlace a una joya retirada muestra «Esta página no está» y lleva al catálogo.

Sobre la sincronización futura entre dispositivos: gana el registro completo más reciente. Si un dispositivo archiva un modelo y otro lo edita después sin sincronizar, el modelo vuelve a quedar activo. Por eso la diferencia se revisa siempre antes de publicar.

El respaldo JSON sirve para la carga inicial y para emergencias. **No es la sincronización.**

## 8. Seguridad y permisos

| Acción | Dueño | Administrador | Vendedor | Consulta |
|---|---|---|---|---|
| Ver el catálogo en Orisma | Sí | Sí | Sí | Sí |
| Editar modelos y categorías (`inventario`) | Sí | Sí | No | No |
| Ver costos (`verCostos`) | Sí | Sí | No | Sí |
| Publicar y volver atrás (`publicarWeb`, nuevo) | Sí | Sí | No | No |
| Datos comerciales de la web (`ajustes`) | Sí | No | No | No |

- **La web va en un dominio distinto al de la app.** Dos páginas del mismo origen comparten el almacenamiento del navegador: una falla en la web pública podría leer los datos de Orisma.
- **El repositorio actual es público.** Ni la publicación real, ni las fotos, ni el logotipo se guardan en él.
- **Quien autoriza es el servidor**, no la pantalla. La llave para publicar solo permite publicar, se puede anular y nunca va dentro del código.
- La web pública solo lee. No tiene formularios, cuentas ni pagos.
- Las fotos se vuelven a crear al prepararlas, lo que elimina la ubicación y otros datos ocultos.
- `admin/` no se sube con la web pública.

## 9. Decisiones

El dueño aprobó las cuatro recomendaciones el 22 de diciembre de 2026. La 1A y la 4B ya están construidas en `admin/js/paquete.js`.

| # | Decisión | Alternativas | Recomendación |
|---|---|---|---|
| 1 | ¿Cómo se publica? | **A.** Orisma prepara un paquete y se sube a mano. **B.** Botón en Orisma que publica por internet. **C.** La web lee la base sincronizada | **Empezar con A y pasar a B.** A no exige servidor propio. B necesita un servicio con inicio de sesión real. C se descarta: expone datos internos |
| 2 | ¿Dónde se administra? | **A.** En Orisma. **B.** En una página aparte | **A.** Una sola fuente y los permisos que ya existen |
| 3 | ¿Dirección de la web? | **A.** Dominio propio. **B.** La misma dirección de la app | **A.** Seguridad e imagen de marca |
| 4 | ¿Una página por joya? | **A.** Enlaces actuales (`#joya-…`). **B.** Páginas reales (`/joya/…`) creadas al publicar | **B.** Con A, WhatsApp y Google no distinguen una joya de otra. Los enlaces con `#` seguirían funcionando |

## 10. Orden de la integración

1. Aprobar las decisiones y hacer un respaldo de Orisma.
2. Versión nueva de Orisma: bloque `web`, `alt`, permiso y esquema 5. Sin publicar aún.
3. Cargar modelos reales y revisar precios, leyes verificadas y fotos.
4. Preparar el dominio y la publicación por paquete.
5. Auditoría: privacidad del archivo, permisos, volver atrás, accesibilidad y rendimiento.
6. Publicar. El botón directo llega después, cuando se elija el servicio.

**Está lista cuando:** el archivo real cumple el esquema; una búsqueda de costos, proveedores y clientes en lo publicado no encuentra nada; un vendedor no puede publicar; volver atrás funciona; y Orisma sigue vendiendo y respaldando igual que antes.

## 11. Pruebas

```
node orisma-web/pruebas/reglas.js            # reglas de la web pública
node orisma-web/pruebas/admin.js             # administración y privacidad
node orisma-web/pruebas/compatibilidad.mjs   # contra las reglas reales de Orisma y el esquema
```

La tercera solo lee `src/`. Comprueba las diferencias de la sección 5 y avisa si una versión futura de Orisma las cambia.

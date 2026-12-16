# 06 · Respaldos y recuperación (Etapa 1 · diseño; Etapa 3 · implementado, ver §7)

**Objetivo:** cerrar los riesgos P1 a P6 de la auditoría. Es la **prioridad** de la Etapa 3. Una parte pequeña
(recordatorio e indicador) se puede adelantar si el dueño lo pide.

## 1. Principios
- **Respaldo independiente:** nunca en la misma base que protege.
- **Verificable:** cada respaldo lleva su huella y se comprueba al guardarlo y al restaurarlo.
- **La sincronización no reemplaza los respaldos.** Si un error se sincroniza, se copia a todos lados.
- **Restaurar no destruye:** antes de restaurar se guarda un respaldo de lo actual (ya ocurre hoy).

## 2. Niveles

| Nivel | Dónde | Cuándo | Cuántos se conservan |
|---|---|---|---|
| **1. Instantáneas automáticas** | Base IndexedDB aparte, `orisma-respaldos` | Al abrir la app, si la última tiene más de 24 h; antes de migrar, restaurar, importar o anular en lote | 7 diarias + 4 semanales + 3 mensuales + todas las de "antes de migrar" |
| **2. Archivo en el dispositivo** | Archivo `.orisma` (JSON, opcionalmente cifrado) | Manual (hoy) y **programado**: la app recuerda a diario o semanalmente. Donde el navegador lo permite (File System Access API, Chrome en computador), escribe en una carpeta elegida sin preguntar cada vez | Los decide el dueño |
| **3. Copia externa** (preparada) | Google Drive o iCloud del dueño (compartir o guardar como archivo), más adelante el servidor | Con el recordatorio; en la nube, automática y cifrada | Según el proveedor |

- **Limitación del nivel 1:** protege de errores de la app y de operaciones equivocadas. **No** protege de perder el
  teléfono ni de borrar el navegador; para eso están los niveles 2 y 3.
- ❔ **Por verificar en el teléfono del dueño:**
  - en Android, Chrome no tiene File System Access para carpetas;
  - en iPhone, Safari tampoco.

  En esos casos el nivel 2 funciona como "Guardar en Archivos o Drive" con el menú de compartir, ya usado para los PDF.

## 3. Formato del respaldo v4
```
{ app: 'orisma', formato: 4, esquema: 2, negocioId, creado, dispositivo,
  conteos: { coleccion: n }, huella: SHA-256(datos),
  cifrado: null | { alg: 'AES-GCM', kdf: 'PBKDF2', iteraciones, sal, iv },
  datos: { ...colecciones, ajustes, archivos } }
```
- Los respaldos de formato 2 (Cuentas) y 3 (Orisma actual) **se siguen aceptando**.
- `huella` permite comprobar que el archivo no se dañó ni se alteró.

## 4. Recuperación

| Caso | Cómo |
|---|---|
| Restauración completa | Ya existe, con validación estricta y respaldo previo. Se agrega la comprobación de la huella |
| Recuperación selectiva | Elegir un respaldo y traer **una colección** o **registros sueltos** (por ejemplo, un cliente borrado por error), con vista previa de lo que cambia |
| Registros eliminados | Con el borrado lógico (`05`), "Elementos eliminados" los devuelve sin usar respaldos |
| Migración fallida | La migración guarda una instantánea "antes de migrar" y puede volver atrás (ver `07`) |

## 5. Visibilidad para el dueño
En **Ajustes › Respaldo** y como aviso en Inicio:
- "Último respaldo en archivo: hace N días", en amarillo a los 7 días y en rojo a los 14 (umbrales configurables);
- "Almacenamiento protegido: sí / no", con `navigator.storage.persisted()`; si es "no", se explica cómo pedirlo;
- el espacio usado.

## 6. Pruebas de la Etapa 3
- Crear, verificar y restaurar en los tres formatos.
- Detectar un respaldo alterado (huella).
- Respaldo cifrado: ida y vuelta; una frase equivocada no abre.
- Recuperación selectiva de un registro sin tocar el resto.
- Política de retención de las instantáneas.
- Borrar la base principal: la base de respaldos sigue intacta y permite recuperar.

## 7. Implementado en la Etapa 3 (2.1.0-alfa.2)

**Formato 4** (`data/backup.js › empaquetar / desempaquetar`)
```
{ app: 'orisma', version: 4, esquema: 2, fecha, huella: SHA-256(JSON de datos),
  datos }                                   ← sin frase
  cifrado: { alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', iteraciones: 200000, sal, iv }, datosCifrados   ← con frase
```
- **Ajuste al diseño:** el número de formato sigue en `version` (no `formato`), y sin frase `datos` queda a la vista,
  para que **la app original "Cuentas" pueda seguir leyendo un respaldo de Orisma** (camino de regreso, prueba B2 de
  `datos.e2e.cjs`). Un respaldo con frase solo lo abre Orisma. `conteos`, `negocioId` y `dispositivo` no se agregaron:
  los conteos se calculan al analizar, y el negocio viaja dentro de `datos.negocios`.
- Al abrir un archivo: si trae frase, se pide; una frase equivocada no abre (mensaje claro). Después se comprueba la
  huella: un archivo dañado o modificado a mano se rechaza. Los formatos 2 y 3 se siguen aceptando (sin huella).
- La frase: mínimo 6 caracteres y repetida para confirmar. El archivo se llama `…-protegido.json`.

**Copias automáticas (nivel 1)** en la base aparte `orisma-respaldos` (`data/instantaneas.js`)
- Diaria: al abrir la app, si la última diaria tiene más de 24 h. También "antes de restaurar", "antes de traer de
  nuevo" y "antes de migrar a v2".
- Retención: 7 diarias + 4 semanales + 3 mensuales; las de "antes de migrar" nunca se borran; de las demás, las 10
  más recientes.
- Cada copia lleva su huella y se verifica al abrirla.

**Archivo y copia externa (niveles 2 y 3)**
- "Descargar respaldo" y "Guardar en Drive o compartir" (menú de compartir del teléfono, el mismo de los PDF).
- La escritura programada en una carpeta (File System Access) **no se implementó**: ni Chrome en Android ni Safari en
  iPhone la tienen. El recordatorio cumple esa función.

**Recuperación**
- Restaurar desde un archivo: igual que antes, más la frase y la huella; antes se guarda una copia "antes de restaurar".
- Desde una copia automática: lista de lo que la copia tiene y ya no está en los datos, con casillas para traer
  **registros sueltos**; o "Restaurar todo desde esta copia". (Traer una colección entera se hace marcando todos.)
- Elementos eliminados: ver `05` §7.

**Visibilidad**
- Ajustes › Respaldo: último respaldo en archivo (verde, amarillo desde 7 días, rojo desde 14 o nunca), copias
  automáticas, almacenamiento protegido (`navigator.storage.persisted()`) y espacio usado. Umbrales fijos por ahora.
- Inicio: aviso tocable cuando hace 7 días o más (o nunca) que no se descarga un respaldo; abre Ajustes › Respaldo.

**Pruebas** (`tests/data/etapa3.test.js` y `tests/e2e/etapa3.e2e.cjs`): huella conocida, cifrado de ida y vuelta,
frase equivocada, archivo alterado, formato 4 con y sin frase, retención, recuperación selectiva, borrar la base
principal y recuperar todo desde la base de copias.

## 8. Etapa 7 (2.1.0-alfa.6): respaldos por negocio
- El **respaldo que se descarga** lleva solo el negocio activo (sus registros, el negocio y sus usuarios).
- Las **copias internas** (diaria, antes de restaurar) siguen guardando todo el dispositivo.
- **Restaurar** reemplaza el negocio activo (y el del respaldo, si es otro) y conserva los demás negocios del
  dispositivo. Con un solo negocio, todo funciona como antes.
- Recuperar registros sueltos de una copia: solo del negocio activo.

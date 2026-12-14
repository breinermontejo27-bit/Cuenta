# 06 · Respaldos y recuperación (Etapa 1 · propuesta por aprobar)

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

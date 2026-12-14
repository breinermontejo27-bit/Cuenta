# 05 · Seguridad y auditoría (Etapa 1 · propuesta por aprobar)

## 1. Lo que hay hoy (auditoría, §9)
- **CSP estricta**, escape automático del HTML, validación al guardar y al restaurar, y protección contra
  contaminación de prototipos.
- **PIN del dispositivo:** PBKDF2-SHA256 con 150.000 iteraciones y espera después de intentos fallidos. **No cifra
  los datos.**
- **Faltan:** usuarios, permisos, auditoría y anulación con historia.

## 2. Usuarios y sesión (local, Etapa 3)
- **Usuarios por negocio** con credencial propia: PIN de 4 a 8 dígitos o contraseña, guardada como huella
  PBKDF2-SHA256 con sal (el mismo mecanismo probado del PIN actual).
- **El primer usuario** es el **dueño**, creado en la migración a partir del PIN actual si existe.
- **Sesión** en `core/sesion.js`:
  - guarda el negocio y el usuario activos;
  - se cierra por inactividad (configurable);
  - "bloquear" pide la credencial de nuevo.
- **D-20 (por aprobar):** si el dueño no va a tener empleados pronto, se implementa el modelo con un solo usuario
  (dueño) y la pantalla de usuarios se activa después. El modelo de datos y las comprobaciones quedan listos desde
  la Etapa 3.

## 3. Permisos

Los comprueba la capa de aplicación, **no la pantalla**. Cada caso de uso declara su acción, y
`business/permisos.js` decide con la matriz. La pantalla solo oculta lo que no se puede hacer; si la pantalla falla,
el caso de uso igual lo rechaza.

| Acción | Dueño | Administrador | Vendedor | Consulta |
|---|---|---|---|---|
| Vender, abonar, crear pedidos | ✔ | ✔ | ✔ | — |
| Anular venta o factura, devoluciones | ✔ | ✔ | — | — |
| Corregir o eliminar abonos | ✔ | ✔ | — | — |
| Ver costos y ganancia | ✔ | ✔ | — | ✔ |
| Productos, compras, proveedores, materiales | ✔ | ✔ | — | — |
| Gastos | ✔ | ✔ | — | — |
| Reportes y estado de resultados | ✔ | ✔ | — | ✔ |
| Ajustes, usuarios, respaldos y restaurar | ✔ | — | — | — |
| Ver la auditoría | ✔ | ✔ | — | — |

## 4. Auditoría e integridad histórica (Etapa 3)
- **Cada caso de uso que escribe** agrega en la **misma transacción** un registro en `auditoria`:

  ```
  { fecha, usuarioId, accion, coleccion, registroId, antes, despues, motivo }
  ```

  `antes` y `despues` guardan solo los campos que cambiaron.
- **Solo agregar:** no hay caso de uso para editar o borrar la auditoría.
- **Cadena de huellas:** cada entrada guarda `huella = SHA-256(huellaAnterior + contenido)`. Una verificación recorre
  la cadena y **detecta** cualquier alteración hecha por fuera de la app (por ejemplo, con las herramientas del
  navegador). En el dispositivo no se puede **impedir** esa alteración; solo detectarla. Con la nube, la cadena se
  copia al servidor y la alteración local queda en evidencia.
- **Motivo obligatorio** en anulaciones, correcciones de abonos, ajustes de stock y devoluciones.
- **Anular en vez de borrar** ventas, facturas, gastos, abonos, compras y lotes:
  - el registro queda con `estado: anulado` y la información de la anulación;
  - los efectos se revierten con **movimientos correctivos** fechados el día de la anulación (stock que vuelve, caja
    que sale);
  - **la caja de días pasados no cambia.** Esto resuelve D4-08 si el dueño lo aprueba (D-21).
- **Eliminar** (clientes, productos y proveedores) = `estado: eliminado`. Se pueden recuperar desde
  "Elementos eliminados".

## 5. Protección de la información
- **Cifrado de los respaldos exportados** (opcional, recomendado): AES-GCM con una clave derivada de una frase del
  dueño (PBKDF2), usando `crypto.subtle` y sin dependencias. Si se pierde la frase, el respaldo no se puede abrir; la
  app lo advierte.
- **Cifrado de la base local: no se propone por ahora (D-22).** En una app web, la clave tendría que estar en el mismo
  dispositivo, lo que protege poco y complica la recuperación. La protección real llega con:
  - el bloqueo del teléfono;
  - el PIN o la sesión;
  - los respaldos cifrados;
  - en la nube, el servidor.
- **Validación de entradas:** se mantienen el esquema estricto y el escape del HTML, con pruebas nuevas para las
  colecciones nuevas.
- **Repositorio público:** ningún dato, clave ni configuración sensible en el código. Las claves de la nube, cuando
  existan, irán solo en el servidor.

## 6. Con la nube (diseño, Etapa 7)
- **Autenticación en el servidor** con sesiones o tokens de vida corta, renovables y revocables.
- **Autorización en el servidor:** la matriz de §3 se aplica también allí. El cliente nunca es la única defensa.
- **Aislamiento por negocio en la base central:** filtro obligatorio por `negocio_id`, por ejemplo con políticas a
  nivel de fila. Las pruebas intentarán leer otro negocio y deberán fallar.
- **Registro de accesos** (inicio de sesión, dispositivo, IP) en el servidor.

# 05 · Seguridad y auditoría (Etapa 1 · diseño; Etapa 3 · implementado, ver §7)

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

## 7. Implementado en la Etapa 3 (2.1.0-alfa.2)

**Permisos**
- `business/permisos.js`: roles `dueño`, `administrador`, `vendedor` y `consulta`, con la matriz de §3 (una acción
  desconocida se niega).
- `operations/comun.js › exigirPermiso(accion)` al inicio de cada caso de uso sensible: vender, abonar y pedidos
  (`vender`); anular venta y cancelar pendiente (`anular`); corregir o eliminar abonos (`corregirAbonos`); productos y
  compras (`inventario`); gastos (`gastos`); eliminar y recuperar (`eliminar`); historial (`verHistorial`); ajustes
  (`ajustes`); respaldar, restaurar y recuperar (`respaldos`).
- Sin usuario en sesión (arranque, migraciones internas) no se exige. Hoy la sesión es siempre la del dueño
  (D-20: solo el dueño al principio), así que **nada cambia para él**. La pantalla de usuarios, las credenciales por
  usuario y el cierre por inactividad quedan para cuando haya empleados (D-20).
- `verCostos` y `reportes` están en la matriz pero todavía no se comprueban: solo importan cuando exista un usuario
  de consulta o vendedor.

**Auditoría** (`data/auditoria.js`, almacén `auditoria` de la base v3)
- Entrada: `{ negocioId, fecha, usuarioId, accion, coleccion, registroId, antes, despues, motivo, huellaAnterior, huella }`.
  `accion`: crear, modificar, eliminar, recuperar, anular, borrar, y además "reemplazar todo" (restaurar o importar)
  y "migrar a v2".
- Se escribe en `guardarCambios`, **en la misma transacción** que el cambio. La última huella vive en
  `meta.auditoriaUltima`.
- `antes` y `despues` guardan solo los campos que cambiaron (sin `modificadoEn`, `modificadoPor` ni `version`); al
  crear, el registro completo.
- **Ajustes › Historial de cambios:** los últimos 300 cambios, el detalle de cada uno (campo: antes → después) y el
  botón "Verificar que el historial está intacto", que recorre la cadena y dice dónde se rompió.
- Crece sin límite: con el uso normal son unos pocos KB por día. Si hiciera falta archivarla, se verá en la Etapa 5.

**Borrado lógico**
- Eliminar un cliente, un producto o un gasto lo marca `estadoRegistro: 'eliminado'` con
  `eliminacion { fecha, por, motivo }`. `coleccion()` ya no lo devuelve (toda la app lo ignora sin cambios) y
  `coleccionCompleta()` sí. Al guardar, los eliminados se conservan en su lugar.
- **Ajustes › Elementos eliminados** los lista y "Recuperar" los devuelve con todos sus datos.
- Los abonos siguen borrándose dentro de su venta (corregir o eliminar un abono), pero el cambio queda en el historial
  con el abono anterior completo.

**Anulación de ventas con historial (D-21, resuelve D4-08)**
- La venta **no se borra**: queda `estadoRegistro: 'anulado'` con `anulacion { fecha (día), por, motivo }`.
  **El motivo es obligatorio.**
- El stock vuelve con movimientos "devolucion" (igual que antes).
- Lo que el cliente pagó se le devuelve con gastos de tipo `devolucion`, uno por medio (efectivo o tarjeta), fechados
  el día de la anulación (como los pendientes cancelados). Lo que faltaba por pagar deja de deberse (`saldoVenta` = 0).
- **La caja de días pasados no cambia:** el dinero que entró sigue en su día; la devolución sale hoy.
- **Reportes y estado de resultados:** la venta cuenta el día que se hizo y se resta el día de la anulación
  (`ventasContables`: un "reverso" en negativo). Un periodo que incluye ambos días queda en cero. "Vendido hoy" y el
  número de ventas del mes son netos de anulaciones.
- Una venta anulada se ve con la insignia "Anulada" y un aviso con el motivo; no admite abonos, factura, edición de la
  factura ni otra anulación. Si ya tenía factura, el folio no se reutiliza.
- **Desviación de la versión original** (autorizada por D-21): la original borraba la venta y no devolvía dinero. Las
  pruebas que comparan con la original (`reglas`, `modulos`) comprueban la marca y comparan el resto.

**Corrección de un error anterior (navegación)**
- Si la página se recargaba con una hoja abierta, la entrada del historial conservaba su contador de hojas y la
  siguiente hoja que se abría ya no se cerraba con su botón. Ahora, al iniciar, ese contador se pone en cero
  (`core/navigation.js`). Lo encontró la prueba E16 de `etapa3.e2e.cjs`.

## 8. Implementado en la Etapa 7 (2.1.0-alfa.6)
- **Aislamiento por negocio también en las operaciones** (antes solo en las pantallas): ver `08` §8. Probado con dos
  negocios en el mismo dispositivo (`etapa7` N1–N4) y con errores provocados.
- **Sincronizar** exige el permiso `respaldos` (solo el dueño). Lo recibido se valida y solo se aceptan registros del
  propio negocio.
- **Nada sale del dispositivo:** la CSP sigue con `connect-src 'self'` y no hay sincronización automática. El token
  del servidor, cuando exista, vivirá en la sesión, nunca en el repositorio.

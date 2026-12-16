# 08 · Sincronización y nube (Etapa 1 · diseño; Etapa 7 · preparado sin proveedor, ver §6–§8)

**D-30 (decidida por el dueño en la Etapa 7):** preparar sin proveedor. Todo se construye y se prueba **sin depender
de un proveedor** y no se monta ningún servidor; los datos no salen del dispositivo.

## 1. Principios
- **Primero local:** la app funciona completa sin conexión. La nube agrega copia, varios dispositivos y varios
  negocios, pero no es requisito para vender.
- **La sincronización no reemplaza los respaldos** (ver `06`).
- **El servidor es la autoridad de seguridad:** autentica, autoriza y aísla negocios. El cliente nunca es la única
  defensa.

## 2. Lo que el modelo v2 deja listo (Etapa 2)
- Identificadores **UUID**: se pueden crear sin conexión sin chocar entre dispositivos.
- `negocioId` en todo registro.
- `version` y `modificadoEn` por registro, para detectar cambios y conflictos.
- **Borrado lógico:** las eliminaciones se pueden sincronizar.
- **Auditoría encadenada:** el servidor puede verificarla.

## 3. Mecanismo propuesto
1. **Bandeja de salida** (`sincronizacion/pendientes`): cada transacción local agrega los registros cambiados, con su
   `version`.
2. **Envío** cuando hay conexión. El servidor acepta si la `version` base coincide con la suya, o marca **conflicto**.
3. **Recepción:** el dispositivo pide los cambios desde su último punto de sincronización y los aplica en una
   transacción, sin pasar por la bandeja.
4. **Conflictos:**
   - **Operaciones de dinero y de material** (ventas, pagos, abonos, movimientos y lotes) son registros **nuevos**
     que no se editan: se anulan y se corrigen con otro registro. No hay conflicto: se suman.
   - **Fichas** (clientes, productos, proveedores, ajustes): gana el cambio más reciente **por campo**, y el
     perdedor queda en la auditoría para revisarlo.
   - **Contadores** (folio de factura): se asignan en el servidor, o por bloques reservados por dispositivo, para que
     no se repitan sin conexión.

## 4. Servidor (contrato, sin implementar)
- **API REST con versión:**
  - `/v1/negocios/{id}/sync` (enviar y recibir);
  - `/v1/negocios/{id}/respaldos`;
  - `/v1/auth/*`.
- **Base central** relacional, con `negocio_id` en cada tabla y aislamiento a nivel de fila.
- **Autenticación:** usuario y contraseña con segundo factor opcional; sesiones o tokens de vida corta.
- **Registro de accesos** y límite de intentos.

**Opciones de proveedor** (para cuando el dueño decida):

| Opción | A favor | En contra |
|---|---|---|
| Servicio gestionado con base relacional y políticas por fila | Rápido de montar, aislamiento por fila incluido | Dependencia del proveedor; costo mensual |
| Servidor propio (Node + PostgreSQL) | Control total | Más mantenimiento y seguridad a cargo propio |
| Base documental gestionada | Buena sincronización sin conexión | Reglas de seguridad propias y difíciles de probar; menos adecuada para informes |

## 5. Multiempresa y suscripciones
- **Negocios y usuarios:** un negocio tiene usuarios con rol, y un usuario puede pertenecer a varios negocios (por
  ejemplo, un contador).
- **Suscripciones (futuro):** el estado de la suscripción del negocio lo controla el servidor. Sin conexión, el
  negocio sigue funcionando un tiempo de gracia.
- **Respaldos por negocio:** independientes, de modo que un negocio se puede exportar sin los datos de otro.

## 6. Implementado en la Etapa 7 (2.1.0-alfa.6) · preparado, sin proveedor (D-30)

**Qué hay:**
- **Qué se envía:** no hace falta una bandeja aparte ni migrar la base. Cada registro ya guarda `modificadoEn` y
  `version` (Etapa 2); lo pendiente es lo del negocio que cambió después del último envío (`business/sync-rules.js`,
  `cambiosDesde`). El punto de envío y el cursor de recepción se guardan por negocio en `meta` (`sync:<negocioId>`).
- **Fusión determinista** (`fusionar`), la misma en el dispositivo y en el servidor:
  - gana el cambio más reciente (`modificadoEn`; a igual momento, la versión mayor);
  - **ventas y pedidos:** se juntan los abonos y las devoluciones de los dos lados (el dinero que entró en cada
    dispositivo no se pierde);
  - un registro **anulado o eliminado no revive** por un cambio de otro dispositivo;
  - si los dos cambiaron el mismo registro, queda un **conflicto** con las dos versiones (`meta`
    `syncConflictos:<negocioId>`, últimos 200) para revisarlo.
- **Lo recibido se guarda sin volver a sellar** (`guardarCambios({ sinSellar: true })`): conserva su versión y su
  autor, pasa por la validación y queda en el historial de cambios con el motivo «sincronización».
- **Paso de sincronización** (`operations/sync.js`, `sincronizar(transporte)`): solo el dueño; envía, recibe, fusiona
  y guarda. Acepta solo registros de su negocio y de colecciones conocidas. **La app no sincroniza sola.**
- **Contrato de la API v1** y transporte HTTP (`services/sync/http.js`) con token en la cabecera. No se usa todavía:
  la CSP sigue con `connect-src 'self'`.
- **Servidor simulado** para las pruebas (`tests/support/servidor-simulado.mjs`), con las mismas reglas.
- **Identificadores:** los registros nuevos usan UUID (`nuevoId()`), como dice `04` §1; antes era hora + 5
  caracteres al azar, que podía repetirse entre dispositivos. Los existentes conservan el suyo.

**Límites conocidos (a resolver antes de encender la nube):**
- **Stock y costo de un producto** cambiados en dos dispositivos sin sincronizar entre medio: queda el valor del
  cambio más reciente y el otro queda como conflicto. Para sumarlos bien hace falta llevar el stock por movimientos
  (cada venta, compra y ajuste como registro propio).
- **Folios de factura:** dos dispositivos sin conexión pueden dar el mismo número. Opciones: asignarlos en el servidor
  o reservar bloques por dispositivo.
- Un abono **borrado** en un dispositivo mientras el otro cambiaba la misma venta puede reaparecer (la venta no guarda
  qué abonos se borraron); queda como conflicto.
- Los relojes de los dispositivos deciden «lo más reciente»; el servidor debería poner su propia hora al recibir.
- Pantalla para ver y resolver conflictos: pendiente (hoy quedan guardados).

## 7. Infraestructura de nube (Etapa 7 · diseño para cuando se elija proveedor)

**Lo que falta, en orden, cuando el dueño decida D-30:**
1. Elegir proveedor (tabla de §4) y crear la cuenta **a nombre del dueño**.
2. Base central: una tabla por colección con `negocio_id`, `id`, `version`, `modificado_en`, `datos` (JSON) y
   `seq` (orden de llegada); índice por `(negocio_id, seq)`; **aislamiento por fila** (cada consulta filtrada por los
   negocios del usuario autenticado).
3. Servicio con el contrato v1 (`services/sync/http.js`) que aplique `business/sync-rules.js` (el mismo código).
4. Autenticación con tokens de vida corta; el token vive en la sesión del dispositivo, **nunca en el repositorio**.
5. Abrir `connect-src` de la CSP solo a la dirección del servidor y configurar el transporte.
6. Antes de encender: resolver los límites de §6, probar con copias de datos reales (nunca en producción primero) y
   una pantalla de conflictos.
7. Respaldos en el servidor (`POST /v1/negocios/{id}/respaldos`) cifrados, además de los del dispositivo (la
   sincronización no reemplaza los respaldos).

## 8. Varios negocios (Etapa 7 · preparado, D-71)
- `coleccion()` entrega solo los registros del negocio de la sesión, así ninguna operación mezcla datos de otro
  (números de compra, códigos de lote, folios, búsquedas). Con un solo negocio es la misma lista de siempre.
- Al guardar se conservan los registros de los demás negocios (`conEliminados` con el negocio de la sesión).
- Elementos eliminados y recuperación desde copias: solo del negocio activo. El historial ya lo era.
- El **respaldo que se descarga lleva solo el negocio activo**; las copias internas, todo. Restaurar reemplaza el
  negocio activo (y el del respaldo) y conserva los demás.
- Falta, cuando el dueño lo pida: pantalla para crear y cambiar de negocio, y ajustes por negocio (hoy son unos solos).

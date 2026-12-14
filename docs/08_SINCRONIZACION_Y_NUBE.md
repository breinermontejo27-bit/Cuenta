# 08 · Sincronización y nube (Etapa 1 · diseño; se implementa en la Etapa 7)

**D-30 (decisión del dueño, pendiente):** proveedor de nube. Mientras no se elija, todo se diseña **sin depender de
un proveedor** y no se construye ningún servidor.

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

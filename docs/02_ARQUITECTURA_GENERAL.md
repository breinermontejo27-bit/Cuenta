# 02 · Arquitectura general (Etapa 1 · propuesta por aprobar)

**Fecha:** 2026-12-14
**Base:** auditoría `01_AUDITORIA_ACTUAL.md` (rc.10).

**Decisión de fondo (D-01): evolucionar la arquitectura actual, no reconstruirla.** Las capas, las transacciones, la
validación, las migraciones y las pruebas ya existen y funcionan. Se agregan las piezas que faltan, en etapas.

## 1. Capas

| Capa del documento maestro | Carpeta actual | Cambio propuesto |
|---|---|---|
| **Presentación** | `src/features/` (pantallas), `src/ui/` (componentes) | Sin acceso a datos ni reglas críticas. Hoy algunas pantallas leen `coleccion()` del estado en memoria: pasarán a leer mediante **consultas** de la capa de aplicación |
| **Aplicación** | `src/operations/` (casos de uso) | Será la **única** puerta de escritura. Cada caso de uso: comprueba permiso → aplica la regla → guarda en una transacción → registra la auditoría |
| **Dominio** | `src/business/` (reglas puras) | Sigue siendo puro, sin acceso a datos ni pantallas. Se le agregan las reglas de materiales, lotes, pagos con metal y permisos |
| **Infraestructura** | `src/data/` (IndexedDB, esquema, respaldos), `src/services/` (PDF, imágenes, PIN, WhatsApp) | Nuevos: **repositorios**, **auditoría**, **respaldos independientes**, **medición (gramera)** y, más adelante, **sincronización** |
| (Transversal) | `src/core/` | Configuración, sesión (negocio y usuario activos), eventos, errores y reloj |

```
Presentación (features, ui)
      │  consultas y casos de uso (nunca la base de datos directamente)
      ▼
Aplicación (operations)  ── permisos ── auditoría ── transacción
      │                          │
      ▼                          ▼
Dominio (business: reglas puras, sin E/S)
      ▲
Infraestructura (data: repositorios, IndexedDB, respaldos, migraciones · services: PDF, medición, sincronización)
```

### 1.1 Reglas de dependencia

Hoy las comprueba `tools/check-architecture.js` en cada `npm run verificar`. Las nuevas son:

| Capa | Puede importar de |
|---|---|
| `core` | `core` |
| `business` | `business` |
| `data` | `core`, `data` |
| `services` | `core`, `services` |
| `operations` | `business`, `data`, `core`, `services`, `operations` |
| `ui` | `core`, `ui` |
| `features` | `operations`, `business`, `ui`, `core` |

Cambios respecto de hoy:
- **`features` deja de importar `services`.** Por ejemplo, el PDF pasa a pedirse con un caso de uso. Así la
  presentación no toca la infraestructura.
- **`features` deja de leer el estado en memoria directamente.** Hoy `coleccion()` de `core/state.js` está permitido;
  se reemplaza por **consultas** de `operations`, con filtro por negocio. Es la base del aislamiento multiempresa
  (ver `05` y `08`).
- **`features` no importa otros `features`.** Se comunican con hojas con nombre (`registrarHoja` y `pedirHoja`), como
  hoy.

Estas reglas se agregarán al verificador en la Etapa 2, de forma progresiva: primero como aviso, y como error cuando
cada módulo esté migrado.

## 2. Piezas nuevas de infraestructura

| Pieza | Ubicación | Responsabilidad | Etapa |
|---|---|---|---|
| **Repositorios** | `src/data/repositorios/` | Leer y escribir una colección **siempre filtrada por `negocioId`**, consultar por índice (fecha, cliente, estado) y paginar. Hoy todo está en memoria | 2 |
| **Unidad de trabajo** | `src/data/database.js` (evolución de `guardarCambios`) | Varias escrituras más la auditoría en **una** transacción | 2 |
| **Auditoría** | `src/data/auditoria.js` | Registro de solo agregar, encadenado con huellas (ver `05`) | 3 |
| **Respaldos independientes** | `src/data/respaldos/` | Copias en una base aparte y exportables a archivo, con verificación (ver `06`) | 3 |
| **Sesión** | `src/core/sesion.js` | Negocio activo y usuario activo; nadie lee datos sin sesión | 3 |
| **Permisos** | `src/business/permisos.js` (regla) y la comprobación en `operations` | Matriz de rol × acción (ver `05`) | 3 |
| **Medición** | `src/services/medicion/` | Lecturas de peso manuales o desde un dispositivo (ver `09`) | 7 |
| **Sincronización** | `src/data/sincronizacion/` | Bandeja de salida y aplicación de cambios remotos (ver `08`) | 7 |

## 3. Decisiones técnicas (por aprobar)

- **D-02 · Sin frameworks ni compilación.** Se mantiene JavaScript con módulos ES nativos. No hay una necesidad
  demostrada de React, Vue o un empaquetador. Agregarlos rompería el funcionamiento sin conexión simple y obligaría a
  reescribir. Se revisará si la interfaz de la Etapa 5 lo exige.
- **D-03 · IndexedDB sigue siendo el almacenamiento local principal.** `localStorage` solo se lee una vez, para la
  app anterior.
- **D-04 · Sin dependencias nuevas de ejecución.** Se usan las API del navegador:
  - `crypto.randomUUID()` para los identificadores;
  - `crypto.subtle` para las huellas y el cifrado;
  - la File System Access API para los respaldos donde exista;
  - Web Bluetooth y Web Serial para las grameras.

  Las de desarrollo siguen igual: Node y Playwright.
- **D-05 · Dinero:** se sigue usando número decimal, con **redondeo a centavos en el dominio** al guardar cualquier
  monto (una sola función, `redondearDinero`). No se pasa a enteros en centavos, porque obligaría a migrar todos los
  montos y todas las reglas. Se reevaluará si aparece un error de redondeo en las pruebas.
- **D-06 · Metales:**
  - el peso se guarda en **gramos con 3 decimales**;
  - la pureza como **ley en milésimas** (750 = 18 k);
  - el quilataje se convierte a ley (k / 24 × 1000) y se guarda **declarado** y **verificado** por separado.
- **D-07 · Fechas:** fecha de negocio en `AAAA-MM-DD`, como hoy, y marcas de tiempo en ISO 8601 con zona.
- **D-08 · Un negocio a la vez en la pantalla, varios por dispositivo.** Todos los datos llevan `negocioId` en una
  sola base, con índices por negocio (ver `04`).

## 4. Orden de las etapas siguientes

| Etapa | Contenido | Requisito previo |
|---|---|---|
| 2 · Infraestructura y datos | Modelo v2 (envoltorio de auditoría, `negocioId`, UUID, borrado lógico), repositorios, unidad de trabajo, migración v1→v2 probada sobre copias | Aprobar `04` y `07` |
| 3 · Seguridad y recuperación | Respaldos independientes y recordatorio, auditoría encadenada, anulación con historia, usuarios y permisos locales | Etapa 2 |
| 4 · Módulos existentes | Migrar cada módulo a repositorios y consultas; anular en vez de borrar; devoluciones de venta; decisiones D4 pendientes | Etapa 3 |
| 5 · Interfaz | Navegación por áreas (comercial, inventario, abastecimiento, materiales, finanzas), componentes unificados, accesibilidad | Etapa 4 |
| 6 · Nuevas funcionalidades | Medios de pago configurables, proveedores y cuentas por pagar, materiales y lotes, pago con oro, transformaciones, mermas, costos de fabricación | Etapa 5 (o antes, en paralelo, si el dueño lo prioriza) |
| 7 · Integraciones y escalabilidad | Gramera, sincronización, contrato de API, multiempresa completa | Decisión de nube (D-30) |
| 8 · Estabilización | Batería completa, migración real, restauración, seguridad, sin conexión, rendimiento | Todas |

Cada etapa se presenta antes y se entrega con evidencia. El trabajo se detiene hasta la aprobación.

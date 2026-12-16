# 09 · Integraciones y dispositivos (Etapa 1 · propuesta; Etapa 7 · gramera preparada, ver §4)

## 1. Integraciones actuales (se conservan)

| Integración | Cómo funciona | Dónde |
|---|---|---|
| WhatsApp | Enlace `wa.me` con texto | `services/whatsapp.js` |
| Agenda de contactos | Contact Picker API (Chrome en Android) | `services/contacts.js` |
| Compartir archivos | Web Share API, con descarga si no está | `services/pdf.js` |
| PDF | `html2canvas` y `jsPDF` en el repositorio, cargados bajo demanda | `services/pdf.js` |

**Mejora evaluada en la Etapa 5 (D-40, el dueño decidió dejarla como está):** PDF con **texto real**, que se pueda seleccionar y buscar, en lugar
de una imagen de la hoja. `jsPDF` ya lo permite sin dependencias nuevas, pero obliga a rehacer el dibujo de cada
documento. Se evaluará contra su costo.

## 2. Servicio de medición (gramera)

**Objetivo:** el peso se escribe a mano desde el primer día. Después, se recibe de una gramera compatible **sin
cambiar las pantallas ni las reglas**.

```
services/medicion/
  index.js            → leerPeso({ asociadoA }) : LecturaPeso    (lo que usan los casos de uso)
  manual.js           → la lectura se arma con lo que escribe el usuario
  web-serial.js       → grameras USB o serie (Chrome o Edge en computador)
  web-bluetooth.js    → grameras Bluetooth de baja energía con perfil conocido
  simulador.js        → para pruebas
```

**Lectura (colección `lecturasPeso`, ver `04`):**
```
{ valor, unidad: 'g', precision, fecha, origen: 'manual'|'dispositivo', dispositivoId, estado: 'valida'|'descartada', asociadoA }
```

**Cómo funciona:**
- Un lote, una pieza o una compra guardan el `lecturaPesoId` de donde salió su peso. Así se sabe si fue escrito o
  medido.
- **Estabilidad:** el adaptador solo entrega una lectura cuando la gramera la marca como estable, o cuando N lecturas
  seguidas coinciden.

**Compatibilidad real (no se asume que funciona con cualquier gramera):**

| Conexión | Dónde funciona | Notas |
|---|---|---|
| USB o serie (Web Serial) | Chrome o Edge en computador | ❔ No disponible en Chrome de Android ni en iPhone |
| Bluetooth LE (Web Bluetooth) | Chrome en Android y en computador | Solo grameras que expongan un servicio GATT documentado. ❔ No disponible en iPhone (Safari) |
| Teclado (la gramera "escribe" el número) | Cualquier navegador | Funciona con el modo manual; útil como paso intermedio |
| Aplicación propia del fabricante | No integrable desde la web | Descartada |

**Antes de comprar una gramera** se debe verificar:
- su conexión (USB, serie o Bluetooth);
- su protocolo (comandos y formato de la lectura);
- en qué dispositivo se usará (computador o teléfono).

Con eso se escribe su adaptador.

**CSP:** Web Serial y Web Bluetooth no necesitan red. La CSP actual no cambia.

## 3. Integraciones futuras (solo preparadas)
- **Factura electrónica:** ❔ no se sabe si el negocio la necesita. Se haría con un proveedor autorizado y desde el
  servidor, no desde el teléfono.
- **Precio de referencia del oro:** se escribe a mano. Consultarlo en línea exigiría abrir la CSP a ese servicio; se
  decide más adelante.
- **Pagos con tarjeta o transferencia:** se registran a mano. No hay integración con pasarelas.

## 4. Implementado en la Etapa 7 (2.1.0-alfa.6) · gramera preparada (D-70)
- `business/medicion-rules.js`: interpreta lo que envía una gramera («ST,GS,+ 12.345 g», «12,3 g», kg, mg, ct, oz,
  ozt, dwt → gramos con 3 decimales) y decide cuándo la lectura es **estable** (la gramera la marca «ST», o 3
  lecturas seguidas iguales dentro de 2 mg; nunca en cero, negativa o «US»).
- `services/medicion/`: adaptadores **manual** (hoy, en producción: el peso se escribe a mano) y **simulador** (para
  las pruebas). El adaptador real se escribe con la gramera concreta: implementa
  `{ nombre, dispositivo, conectado(), lecturas(alLeer) → detener }`.
- `operations/medicion.js`: `pesarConGramera()` espera una lectura estable (máximo 5 s; si no, avisa «La gramera no se
  estabilizó…»).
- **Compra de material:** con una gramera conectada aparece «Pesar con la gramera»; el lote guarda
  `medicion { origen: 'dispositivo', dispositivo, valor, fecha }` **solo si el peso neto es el medido** (si se cambió
  a mano, queda como escrito). Sin gramera, nada cambia.
- **Ajustes › Gramera:** cómo se toma el peso hoy, qué conexiones permite este navegador (USB/serie, Bluetooth) y qué
  revisar antes de comprar una.
- **Cambio respecto al diseño:** la lectura se guarda dentro del lote (`medicion`) en vez de una colección
  `lecturasPeso` aparte: no hace falta migrar la base. Se puede mover a una colección cuando haya grameras en uso.
- Pendiente: «Pesar» en el pago con oro, las transformaciones y las órdenes de trabajo (mismo servicio).

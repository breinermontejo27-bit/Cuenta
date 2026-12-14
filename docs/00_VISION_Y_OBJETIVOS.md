# 00 · Visión y objetivos de Orisma

**Fecha:** 2026-12-14
**Origen:** documento maestro "Modernización integral de Orisma 2.0" entregado por el dueño.
**Estado:** borrador inicial (Etapa 0). Se confirmará en la Etapa 1.

## Visión
Orisma es una aplicación de gestión para joyerías.
- **Hoy:** uso privado en una joyería.
- **Mañana:** producto comercializable para otros negocios del sector.

La arquitectura debe permitir crecer sin reconstruir la aplicación una y otra vez.

## Objetivos
- **Funcionamiento:** local, sin conexión, en teléfono y computador, instalable como PWA.
- **Datos:** protección y recuperación de la información (respaldos independientes y verificados), y trazabilidad de
  las operaciones económicas.
- **Arquitectura:** modular, con capas separadas (presentación, aplicación, dominio e infraestructura).
- **Crecimiento:** preparación para varios negocios, usuarios y permisos, sincronización y nube.
- **Joyería:** materiales y metales con lotes y trazabilidad, pago con oro y otros metales, e integración futura con
  grameras digitales.

## Reglas permanentes
1. **No se pierde ninguna funcionalidad.** Se puede reconstruir la implementación si se demuestra que el
   comportamiento se conserva o mejora.
2. **Primero los datos:** nada de migraciones sin respaldo ni prueba previa sobre copias.
3. **Una etapa a la vez:** cada etapa se presenta antes y se entrega con evidencia. El trabajo se detiene hasta la
   aprobación del dueño.
4. **Nada de afirmaciones sin pruebas ejecutadas.**
5. **No se publica ni se instala nada sin autorización.**

## Etapas
| Etapa | Tema |
|---|---|
| 0 | Auditoría |
| 1 | Diseño arquitectónico |
| 2 | Infraestructura y datos |
| 3 | Seguridad y recuperación |
| 4 | Módulos existentes |
| 5 | Interfaz |
| 6 | Nuevas funcionalidades |
| 7 | Integraciones y escalabilidad |
| 8 | Pruebas y estabilización |

## Documentos
`docs/00` a `docs/12`, según el documento maestro:
- se crean en la etapa que corresponde;
- en la Etapa 0 se crean `00`, `01` y `12`;
- los informes históricos de Orisma 2.0 siguen en `docs/orisma-2.0/`.

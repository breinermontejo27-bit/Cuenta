// Versiones de la estructura de la base (IndexedDB). Cada paso crea o cambia almacenes;
// el navegador los ejecuta en orden al abrir una base más antigua. Nunca se edita un paso ya publicado:
// los cambios futuros se agregan como pasos nuevos.

import { COLECCIONES_ORIGINALES, COLECCIONES_ETAPA6, COLECCIONES_CATALOGO } from '../core/config.js';

export const PASOS = [
  {
    version: 1,
    descripcion: 'Almacenes iniciales: una por colección (en orden de la versión original), ajustes, imágenes, respaldos automáticos y datos internos',
    aplicar(db) {
      for (const c of COLECCIONES_ORIGINALES) {
        // Cada fila es { k: id, n: posición, r: registro tal cual }. La posición conserva el orden de la versión original.
        db.createObjectStore(c, { keyPath: 'k' }).createIndex('n', 'n');
      }
      db.createObjectStore('ajustes', { keyPath: 'k' });
      db.createObjectStore('archivos', { keyPath: 'id' });
      db.createObjectStore('respaldos', { keyPath: 'id', autoIncrement: true });
      db.createObjectStore('meta', { keyPath: 'k' });
    },
  },
  {
    version: 2,
    descripcion: 'Modelo v2 (modernización, Etapa 2): negocios y usuarios, e índices por negocio (y negocio + fecha) en las colecciones',
    aplicar(db, tx) {
      if (!db.objectStoreNames.contains('negocios')) db.createObjectStore('negocios', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('usuarios')) db.createObjectStore('usuarios', { keyPath: 'id' }).createIndex('negocio', 'negocioId');
      for (const c of COLECCIONES_ORIGINALES) {
        const almacen = tx.objectStore(c);
        if (!almacen.indexNames.contains('negocio')) almacen.createIndex('negocio', 'r.negocioId');
        if (CON_FECHA.includes(c) && !almacen.indexNames.contains('negocio_fecha')) almacen.createIndex('negocio_fecha', ['r.negocioId', 'r.fecha']);
      }
    },
  },
  {
    version: 3,
    descripcion: 'Auditoría (modernización, Etapa 3): historial de cambios de solo agregar, encadenado con huellas',
    aplicar(db) {
      if (db.objectStoreNames.contains('auditoria')) return;
      const a = db.createObjectStore('auditoria', { keyPath: 'id', autoIncrement: true });
      a.createIndex('negocio', 'negocioId');
      a.createIndex('registro', ['coleccion', 'registroId']);
      a.createIndex('fecha', 'fecha');
    },
  },
  {
    version: 4,
    descripcion: 'Etapa 6: materiales, lotes, movimientos de material, proveedores, compras, transformaciones y órdenes de trabajo',
    aplicar(db) {
      for (const c of COLECCIONES_ETAPA6) {
        if (db.objectStoreNames.contains(c)) continue;
        const almacen = db.createObjectStore(c, { keyPath: 'k' });
        almacen.createIndex('n', 'n');
        almacen.createIndex('negocio', 'r.negocioId');
        if (CON_FECHA_ETAPA6.includes(c)) almacen.createIndex('negocio_fecha', ['r.negocioId', 'r.fecha']);
      }
    },
  },
  {
    version: 5,
    descripcion: 'Catálogo de exhibición (2.2.0): modelos y categorías del catálogo. Solo crea almacenes vacíos; no toca los datos existentes',
    aplicar(db) {
      for (const c of COLECCIONES_CATALOGO) {
        if (db.objectStoreNames.contains(c)) continue;
        const almacen = db.createObjectStore(c, { keyPath: 'k' });
        almacen.createIndex('n', 'n');
        almacen.createIndex('negocio', 'r.negocioId');
      }
    },
  },
];

const CON_FECHA_ETAPA6 = ['lotes', 'movimientosMaterial', 'compras', 'transformaciones', 'ordenesTrabajo'];

// Colecciones que se consultan por fecha (índice negocio + fecha).
const CON_FECHA = ['ventas', 'gastos', 'movimientos'];

export const VERSION_BD = PASOS[PASOS.length - 1].version;

/** Ejecuta los pasos pendientes (se llama dentro de onupgradeneeded). */
export function actualizarEstructura(db, versionAnterior, tx) {
  for (const paso of PASOS) if (paso.version > versionAnterior) paso.aplicar(db, tx);
}

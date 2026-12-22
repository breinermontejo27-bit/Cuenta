// Compara la administración con las reglas y el esquema REALES de Orisma (solo los lee). Uso: node orisma-web/pruebas/compatibilidad.mjs
// Cada comprobación respalda una afirmación de docs/INTEGRACION.md: si Orisma cambia, esta prueba avisa.
import assert from 'node:assert'; import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
import { guardarModelo, vistaModelo } from '../../src/business/catalog-rules.js';
import { CAMPOS_JOYERIA, TIPOS_JOYA } from '../../src/business/inventory-rules.js';
import { revisarRegistro, PATRON_ID } from '../../src/data/schema.js';
import { fusionar } from '../../src/business/sync-rules.js';
import { PERMISOS } from '../../src/business/permisos.js';
globalThis.window = {}; const require = createRequire(import.meta.url); for (const f of ['../sitio/js/datos-demo.js', '../sitio/js/catalogo.js', '../admin/js/reglas.js', '../admin/js/demo.js']) require(f);
const A = window.OrismaAdmin.reglas; const D = window.OrismaAdmin.demo();
const FOTO = 'data:image/webp;base64,AAAA'; let n = 0; const ctx = { nuevoId: () => 'n' + ++n };
const inventario = D.productos.map((p) => ({ id: p.id, nombre: p.nombre, codigo: p.codigo, precio: p.precio ?? '', costo: p.costo ?? 0, esJoya: true, ...p.ficha })); const base = { inventario, categorias: D.categorias, modelos: [] };

// 1. Mismas características y tipos de joya, con las mismas claves
assert.deepEqual(A.FICHA.map(([k]) => k).sort(), CAMPOS_JOYERIA.map(([k]) => k).sort()); assert.deepEqual(A.TIPOS_JOYA.map(([k]) => k), TIPOS_JOYA.map(([k]) => k));
// 2. Todos los modelos de la administración con precio entran en Orisma y muestran el mismo precio
let entraron = 0; for (const m of D.modelos) { const r = guardarModelo(null, { ...m, fotos: [FOTO] }, ctx, base); assert(r.ok, `${m.nombre}: ${r.mensaje}`); assert.deepEqual(revisarRegistro('modelos', r.modelo), []); assert.equal(vistaModelo(r.modelo, base).precio || null, A.vista(m, D).precio); entraron++; }
assert.equal(entraron, 16); assert(PATRON_ID.test(crypto.randomUUID()));
// 3. Diferencias: Orisma exige precio y al menos un componente del inventario en los fabricados
const fab = { ...D.modelos.find((m) => m.tipo === 'fabricado'), fotos: [] };
assert.equal(guardarModelo(null, { ...fab, precio: null }, ctx, base).campo, 'm_precio'); assert(guardarModelo(null, { ...fab, precio: 0 }, ctx, base).ok);
assert.equal(guardarModelo(null, { ...fab, composicion: [] }, ctx, base).campo, 'm_composicion'); assert.equal(guardarModelo(null, { ...fab, composicion: [{ nombre: 'Circón', cantidad: 1 }] }, ctx, base).ok, false);
// 4. Un bloque «web» en el modelo pasa el esquema actual y no se pierde al editar en Orisma; el texto de cada foto sí se pierde
const conWeb = { ...guardarModelo(null, fab, ctx, base).modelo, web: { estado: 'publicado', enlace: 'x' }, fotos: [{ foto: FOTO, alt: 'Detalle' }] }; assert.deepEqual(revisarRegistro('modelos', conWeb), []);
const editado = guardarModelo(conWeb, { ...conWeb, fotos: [FOTO], nombre: 'Otro' }, ctx, base).modelo; assert.deepEqual(editado.web, conWeb.web); assert.equal(editado.fotos[0].alt, undefined);
// 5. Al sincronizar gana el registro completo más reciente: un cambio viejo de precio no se mezcla campo a campo, y archivar no está protegido
const a = { id: 'm', modificadoEn: '2026-01-01', version: 2, activo: false, estadoRegistro: 'activo' }; const b = { id: 'm', modificadoEn: '2026-01-02', version: 2, activo: true, estadoRegistro: 'activo' }; assert.equal(fusionar('modelos', a, b).registro.activo, true);
// 6. No existe aún un permiso propio para publicar
assert(!Object.keys(PERMISOS).some((k) => /public|web|catalogo/i.test(k))); assert.deepEqual(PERMISOS.inventario, ['dueño', 'administrador']);
// 7. El ejemplo y lo que genera la administración cumplen el esquema publicado del contrato
const esquema = JSON.parse(readFileSync(new URL('../docs/contrato-v1.schema.json', import.meta.url))); const ref = (s) => (s.$ref ? esquema.$defs[s.$ref.split('/').pop()] : s);
function valida(s, v, ruta) { s = ref(s); const t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v; const tipos = [s.type].flat(); if (s.type) assert(tipos.includes(t), `${ruta}: es ${t}, se espera ${tipos}`); if ('const' in s) assert.equal(v, s.const, ruta); if (s.enum) assert(s.enum.includes(v), `${ruta}: ${v}`);
  if (s.pattern && t === 'string') assert(new RegExp(s.pattern).test(v), `${ruta}: ${v.slice(0, 60)}`); if ('exclusiveMinimum' in s && t === 'number') assert(v > s.exclusiveMinimum, ruta); if (s.maxItems) assert(v.length <= s.maxItems, ruta);
  if (t === 'array' && s.items) v.forEach((x, i) => valida(s.items, x, `${ruta}[${i}]`)); if (t === 'object') { for (const k of s.required || []) assert(k in v, `${ruta}: falta ${k}`); for (const k of Object.keys(v)) { if (s.properties?.[k]) valida(s.properties[k], v[k], `${ruta}.${k}`); else assert(s.additionalProperties !== false, `${ruta}: sobra ${k}`); } } }
valida(esquema, A.publicar(D, { demostracion: true }), 'publicacion'); assert.throws(() => valida(esquema, { ...A.publicar(D), costo: 1 }, 'p')); const cero = A.publicar(D); cero.joyas[0].precio = 0; assert.throws(() => valida(esquema, cero, 'p'));
console.log('Compatibilidad con Orisma: todo bien');

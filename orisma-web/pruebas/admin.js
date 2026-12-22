// Pruebas de las reglas de administración. Uso: node orisma-web/pruebas/admin.js
const assert = require('assert'); const path = require('path'); global.window = global.window || {};
for (const f of ['sitio/js/datos-demo', 'sitio/js/catalogo', 'admin/js/reglas', 'admin/js/demo']) require(path.join(__dirname, '..', f + '.js'));
const W = window.Orisma.reglas; const A = window.OrismaAdmin.reglas; const D = window.OrismaAdmin.demo(); let n = 0; const op = { nuevoId: () => 'n' + ++n, ahora: 'hoy' };
const F = [{ foto: 'img/a.webp', pequena: '', alt: '' }]; const bien = (r) => { assert(r.ok, r.mensaje); return r; }; const falla = (r, campo) => { assert(!r.ok); assert.equal(r.campo, campo, r.mensaje); };
// La demostración administrada produce la misma web que los datos de demostración
const igual = (x) => W.preparar(x).joyas.map((j) => JSON.stringify([j.enlace, j.nombre, j.precio, j.ficha, j.fotos, j.disponibilidad])).sort(); assert.deepEqual(igual(A.publicar(D)), igual(window.ORISMA_DEMO));
// Privacidad: nada interno sale
const pub = JSON.stringify(A.publicar(D)); for (const x of ['costo', 'composicion', 'productoId', 'etiquetas', 'INV-', 'MAT-', 'tipo"', 'borrador', 'archivad', 'actualizado', 'observaciones']) assert(!pub.includes(x), x);
// Pieza: precio y ficha del producto, sin copia propia
let r = bien(A.guardarModelo(D, { tipo: 'pieza', nombre: 'Veneciana', productoId: 'p-libre', precio: '5', categoriaId: 'cadenas', fotos: F }, op)); assert(!('precio' in r.modelo) && !('ficha' in r.modelo)); assert.equal(r.modelo.estado, 'borrador'); assert.equal(A.vista(r.modelo, r.datos).precio, 1450000);
const subio = { ...r.datos, productos: r.datos.productos.map((p) => (p.id === 'p-libre' ? { ...p, precio: 2 } : p)) }; assert.equal(A.vista(r.modelo, subio).precio, 2);
falla(A.guardarModelo(D, { tipo: 'pieza', nombre: 'X', productoId: 'p-candongas' }, op), 'productoId'); falla(A.guardarModelo(D, { tipo: 'pieza', nombre: 'X' }, op), 'productoId');
// Ley declarada pero sin verificar: no sale y avisa
r = bien(A.guardarModelo(r.datos, { ...r.modelo }, { ...op, estado: 'publicado' })); const j = A.publicar(r.datos).joyas.find((x) => x.enlace === 'veneciana'); assert(!j.caracteristicas.ley); assert(A.vista(r.modelo, r.datos).avisos.some((x) => /verificad/.test(x)));
// Enlace: cambia mientras es borrador, queda fijo al publicar
r = bien(A.guardarModelo(r.datos, { ...r.modelo, nombre: 'Otro nombre' }, op)); assert.equal(r.modelo.enlace, 'veneciana'); assert.equal(r.modelo.estado, 'publicado');
// Publicado no puede quedar incompleto; producto borrado: no sale
falla(A.guardarModelo(r.datos, { ...r.modelo, fotos: [] }, op), 'estado'); const sin = { ...r.datos, productos: [] }; assert(!A.publicar(sin).joyas.some((x) => x.id === r.modelo.id));
// Archivar y recuperar conserva todo
const id = 'demo-esclava'; const antes = D.modelos.find((m) => m.id === id); let a = bien(A.cambiarEstado(D, id, 'archivado', 'x')); assert(!A.publicar(a.datos).joyas.some((x) => x.id === id)); a = bien(A.cambiarEstado(a.datos, id, 'borrador', 'x')); assert.deepEqual({ ...a.modelo, estado: 0, actualizado: 0 }, { ...antes, estado: 0, actualizado: 0 });
// Fabricado: precio propio, costo informativo
const f = { tipo: 'fabricado', nombre: 'Aro', categoriaId: 'anillos', fotos: F, precio: '$ 1.500.000', ficha: { peso: '2,9' }, composicion: [{ productoId: 'mat-oro', cantidad: '2,5' }, { nombre: 'Circón', cantidad: '1', costo: '45.000' }, {}] };
r = bien(A.guardarModelo(D, f, op)); assert.equal(r.modelo.precio, 1500000); assert.equal(r.modelo.ficha.peso, 2.9); assert.equal(A.vista(r.modelo, r.datos).costo, 820000); assert.deepEqual(r.datos.productos, D.productos);
for (const p of ['0', '-5', 'abc', '1.5', '1,5']) falla(A.guardarModelo(D, { ...f, precio: p }, op), 'precio'); assert.equal(bien(A.guardarModelo(D, { ...f, precio: '' }, op)).modelo.precio, null);
falla(A.guardarModelo(D, { ...f, composicion: [{ productoId: 'mat-oro', cantidad: 0 }] }, op), 'c0-cantidad'); falla(A.guardarModelo(D, { ...f, codigo: 'ani-01' }, op), 'codigo'); falla(A.guardarModelo(D, { ...f, ficha: { peso: 'x' } }, op), 'f-peso');
// Categorías
falla(A.guardarCategoria(D, { nombre: 'ANILLOS' }, op.nuevoId), 'nombre'); assert.equal(A.ordenadas(A.moverCategoria(D, 'cadenas', -1).categorias)[0].id, 'cadenas'); assert(!A.publicar(A.activarCategoria(D, 'dijes', false)).categorias.some((c) => c.id === 'dijes'));
// Configuración
falla(A.guardarConfig(D, { whatsapp: '3005550123' }), 'whatsapp'); assert.equal(bien(A.guardarConfig(D, { whatsapp: '+57 300 555 0123', instagram: 'https://instagram.com/orisma/' })).datos.config.whatsapp, '573005550123'); falla(A.guardarConfig(D, { sitio: 'http://x.co' }), 'sitio'); assert(A.publicar(bien(A.guardarConfig(D, { mostrarPrecios: false })).datos).joyas.every((x) => x.precio === null));
// Copia
assert.deepEqual(bien(A.leerCopia(JSON.stringify({ tipo: 'orisma-web-copia', datos: D }))).datos.modelos.length, 16); falla(A.leerCopia('{}'), 'copia');
// Respaldo de Orisma
const resp = JSON.stringify({ datos: { negocios: [{ id: 'g' }], inventario: [{ id: 'p1', nombre: 'Aro', precio: 0, costo: 9, stock: 77, proveedor: 'SECRETO', esJoya: true, material: 'Oro', peso: 2 }, { id: 'p2', nombre: 'Borrado', estadoRegistro: 'eliminado' }, { id: 'p3', nombre: 'Ajeno', negocioId: 'h' }], categoriasCatalogo: [{ id: 'k', nombre: 'Anillos', orden: 0 }], modelos: [{ id: 'm1', tipo: 'pieza', nombre: 'Aro', productoId: 'p1', categoriaId: 'k', fotos: [{ foto: 'data:image/jpeg;base64,AAAA' }], activo: true }, { id: 'm2', tipo: 'fabricado', nombre: 'Viejo', precio: 0, composicion: [{ productoId: 'p1', cantidad: 2 }], activo: false }, { id: 'm3', tipo: 'pieza', nombre: 'Roto', productoId: 'p2' }] } });
const o = bien(A.traerDeOrisma(A.vacio(), resp, 'x')); assert.deepEqual([o.resumen.productos, o.resumen.nuevos, o.resumen.omitidos.length], [1, 2, 1]); assert.deepEqual(o.datos.modelos.map((m) => m.estado), ['borrador', 'archivado']); assert(!/SECRETO|77/.test(JSON.stringify(o.datos))); assert.equal(o.datos.modelos[1].precio, null);
const o2 = bien(A.traerDeOrisma({ ...o.datos, modelos: o.datos.modelos.map((m) => ({ ...m, nombre: 'Editado' })) }, resp, 'x')); assert.equal(o2.resumen.yaEstaban, 2); assert(o2.datos.modelos.every((m) => m.nombre === 'Editado')); falla(A.traerDeOrisma(D, '{"datosCifrados":1}'), 'orisma');
// Diferencia entre publicaciones
{ const p = A.publicar(D); const u = A.huella(p, 'x'); u.joyas = u.joyas.slice(1).map((y, i) => (i ? y : { ...y, precio: 1 })); u.joyas.push({ id: 'fuera', nombre: 'Fuera', precio: 1 }); const d = A.diferencia(p, u); assert.deepEqual([d.nuevas.length, d.retiradas.length, d.precios.length, d.riesgo], [1, 1, 1, false]); assert(A.diferencia({ joyas: [] }, u).riesgo); }
// Paquete: páginas, privacidad y texto peligroso
{
  require('../admin/js/paquete.js'); const plantilla = require('fs').readFileSync(path.join(__dirname, '../sitio/index.html'), 'utf8'); const P = window.OrismaAdmin.paquete; const con = bien(A.guardarConfig(D, { sitio: 'https://orisma.example/index.html', condiciones: { garantia: 'G', otra: 'X' } })).datos; assert.equal(con.config.sitio, 'https://orisma.example/'); assert.deepEqual(con.config.condiciones, { garantia: 'G' });
  const pub = A.publicar(con); pub.joyas[0].nombre = '"><script>alert(1)</script>$&'; const x = P.textos(pub, plantilla, () => 'img/a.jpg'); const pagina = x[`joya/${pub.joyas[0].enlace}/index.html`];
  assert.equal(Object.keys(x).filter((k) => k.startsWith('joya/')).length, 14); assert(!pagina.includes('<script>alert') && !pagina.includes('datos-demo.js') && !pagina.includes('noindex') && !pagina.includes('CABEZA')); assert(x['sitemap.xml'].includes('https://orisma.example/joya/candongas/')); assert(!/INV-|productoId|costo"/.test(Object.values(x).join('')));
  const demo = P.textos(A.publicar(con, { demostracion: true }), plantilla); assert(demo['index.html'].includes('noindex') && !demo['sitemap.xml'] && /Disallow: \/\n/.test(demo['robots.txt'])); assert.throws(() => P.textos(pub, plantilla.replace('<!--CABEZA', '')));
}
console.log('Administración: todo bien');

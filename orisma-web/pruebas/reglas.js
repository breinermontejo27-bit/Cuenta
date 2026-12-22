// Pruebas de las reglas del catálogo. Uso: node orisma-web/pruebas/reglas.js
const assert = require('assert'); const path = require('path');
global.window = {}; for (const f of ['datos-demo', 'catalogo']) require(path.join(__dirname, '../sitio/js', f + '.js'));
const R = window.Orisma.reglas; const D = window.ORISMA_DEMO;
const una = (x) => R.preparar({ joyas: [{ id: 'a', nombre: 'Aro', estado: 'publicado', ...x }] }).joyas[0];
const d = R.preparar(D);
// Estados: solo lo publicado de forma explícita
assert.equal(d.joyas.length, 14); assert(!d.joyas.some((j) => /borrador|archivada/.test(j.enlace)));
for (const estado of [undefined, 'borrador', 'archivado', true, 'Publicado']) assert.equal(una({ estado }), undefined);
// Precio: nunca inventado ni convertido en cero
for (const x of [0, '0', '', ' ', null, undefined, -5, 'abc', NaN, Infinity, {}, []]) { assert.equal(una({ precio: x }).precio, null); }
assert.equal(una({ precio: '1500000' }).precio, 1500000); assert.equal(R.precio(1980000), '$ 1.980.000'); assert.equal(R.precio(null), 'Consultar precio');
// Enlaces estables: no cambian con el nombre, la referencia ni el orden
assert.equal(una({ enlace: 'aro-uno', nombre: 'Otro', referencia: 'Z' }).enlace, 'aro-uno'); assert.equal(una({ nombre: 'Otro' }).enlace, 'a');
const dup = [{ id: '1', enlace: 'x', nombre: 'A', estado: 'publicado' }, { id: '2', enlace: 'x', nombre: 'B', estado: 'publicado' }]; assert.deepEqual(R.preparar({ joyas: dup }).joyas.map((j) => j.enlace), ['x', 'x-2']);
// Privacidad: lo que no está en el contrato no pasa
const s = JSON.stringify(una({ costo: 777, stock: 42, proveedor: 'SECRETO', caracteristicas: { peso: 2, observaciones: 'NOTA' }, composicion: [1] })); for (const x of ['777', '42', 'SECRETO', 'NOTA', 'composicion']) assert(!s.includes(x), x);
assert.equal(una({ fotos: [{ src: 'javascript:alert(1)' }, { src: 'http://x/y.jpg' }, { src: 'img/a.webp" onerror="x' }, { src: 'img/a.webp' }] }).fotos.length, 1);
assert.equal(una({ disponibilidad: 'constructor' }).disponibilidad, '');
// Datos rotos no tumban la web
for (const x of [null, {}, { joyas: 'x' }, { joyas: [null, 3, {}], categorias: [null] }]) assert.equal(R.preparar(x).joyas.length, 0);
// Búsqueda, filtros y orden
const b = (f) => R.buscar(d.joyas, f); assert.equal(b({ texto: 'circon' })[0].enlace, 'anillo-solitario'); assert.equal(b({ texto: 'CAD-03' }).length, 1); assert.equal(b({ categoria: 'anillos' }).length, 3);
assert.equal(b({ categoria: 'cadenas', material: 'Plata 925' }).length, 1); assert.equal(b({ orden: 'menor' })[0].precio, 310000); assert.equal(b({ orden: 'mayor' })[0].precio, 9850000);
for (const orden of ['menor', 'mayor']) assert.equal(b({ orden }).at(-1).precio, null);
// Mensaje
const [x, y, z] = d.joyas; const m = R.mensaje([[x, 2], [z, 1]], 'https://orisma.co/'); assert(m.includes('2 × Anillo solitario (ANI-01)\n$ 1.980.000 COP cada una\nhttps://orisma.co/#joya-anillo-solitario') && m.includes('Precio por consultar'));
assert(!R.mensaje([[y, 1]], '').includes('#joya')); assert.deepEqual(R.total([[x, 2], [z, 1]]), { suma: 3960000, faltan: true });
// Tallas US conocidas: 7 ≈ 17,3 mm; 10 ≈ 19,8 mm
assert.equal(R.tallaAnillo(17.32 * Math.PI).us, 7); assert.equal(R.tallaAnillo(19.76 * Math.PI).us, 10);
console.log('Reglas: todo bien');

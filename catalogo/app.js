// Catálogo público: galería, ficha, selección, guía de medidas y preparación. Sin dependencias.
// Los datos llegan ya filtrados por orisma.js. Todo texto se escapa con esc() antes de entrar al HTML.
{
  const $ = (s, en = document) => en.querySelector(s);
  const $$ = (s, en = document) => [...en.querySelectorAll(s)];
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const plano = (x) => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const numero = (n, d = 1) => n.toLocaleString('es', { minimumFractionDigits: 0, maximumFractionDigits: d });

  // ---- Lo que se recuerda en este navegador
  const guardado = { leer(k, d) { try { return JSON.parse(localStorage.getItem('catalogo:' + k)) ?? d; } catch (_) { return d; } }, poner(k, v) { try { localStorage.setItem('catalogo:' + k, JSON.stringify(v)); } catch (_) { /* sin almacenamiento */ } } };
  const almacen = (modo, fn) => new Promise((si, no) => {
    const r = indexedDB.open('catalogo-orisma', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('vista');
    r.onerror = () => no(r.error);
    r.onsuccess = () => { const t = r.result.transaction('vista', modo); const p = fn(t.objectStore('vista')); t.oncomplete = () => { r.result.close(); si(p.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error); }; };
  });

  const MUESTRA = PuenteOrisma.vistaPublica(CATALOGO_MUESTRA);
  let vista = MUESTRA;
  let filtro = { categoria: '', material: '', orden: '', texto: '' };
  let seleccion = guardado.leer('seleccion', {}); // id → cantidad
  let ajustes = { precios: true, whatsapp: '', ...guardado.leer('ajustes', {}) };

  const pieza = (id) => vista.piezas.find((p) => p.id === id);
  const categoria = (p) => vista.categorias.find((c) => c.id === p.categoriaId)?.nombre || p.tipo;
  const dinero = (n) => { const [e, d] = Math.abs(n).toFixed(2).split('.'); return `${vista.negocio.moneda} ${e.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${d === '00' ? '' : ',' + d}`; };
  const precio = (p) => (ajustes.precios && p.precio !== null ? dinero(p.precio) : 'Consultar precio');
  const imagen = (p, i = 0, alt = '') => (p.fotos[i] ? `<img src="${esc(p.fotos[i])}" alt="${esc(alt)}" loading="lazy">` : `<span class="inicial" aria-hidden="true">${esc(p.nombre.slice(0, 1))}</span>`);

  // ---- Galería
  function visibles() {
    const palabras = plano(filtro.texto).split(/\s+/).filter(Boolean);
    const r = vista.piezas.filter((p) => (!filtro.categoria || p.categoriaId === filtro.categoria) && (!filtro.material || p.material === filtro.material)
      && palabras.every((w) => plano([p.nombre, p.codigo, p.descripcion, categoria(p), ...p.etiquetas, ...p.ficha.map((f) => f[1])].join(' ')).includes(w)));
    const v = (p, vacio) => (p.precio === null ? vacio : p.precio);
    if (filtro.orden === 'menor') r.sort((a, b) => v(a, Infinity) - v(b, Infinity));
    if (filtro.orden === 'mayor') r.sort((a, b) => v(b, -1) - v(a, -1));
    if (filtro.orden === 'nombre') r.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return r;
  }
  function pintarGaleria() {
    const lista = visibles();
    const completa = lista.length === vista.piezas.length && !filtro.orden;
    let grandes = 0;
    $('#galeria').classList.toggle('completa', completa);
    $('#galeria').innerHTML = lista.map((p) => {
      const g = completa && grandes < 2 && p.fotos.length && p.etiquetas.some((e) => plano(e) === 'destacada') ? (grandes++ ? 'grande der' : 'grande') : '';
      const medida = p.ficha.find(([n]) => n === 'Peso')?.[1];
      return `<li class="${g}"><a class="foto" href="#pieza-${p.clave}" tabindex="-1" aria-hidden="true">${imagen(p)}${p.fotos[1] ? imagen(p, 1) : ''}</a>
        <div class="datos"><a href="#pieza-${p.clave}">${esc(p.nombre)}</a><p>${esc([p.material || categoria(p), medida].filter(Boolean).join(' · '))}</p><p class="precio">${esc(precio(p))}</p>
        <button type="button" class="mas" data-elegir="${esc(p.id)}" aria-pressed="${!!seleccion[p.id]}" aria-label="${seleccion[p.id] ? 'Quitar' : 'Agregar'} ${esc(p.nombre)}">${seleccion[p.id] ? '✓' : '+'}</button></div></li>`;
    }).join('') || '<li class="vacio"><h3>Nada con esos filtros</h3><button type="button" class="enlace" data-limpiar>Ver toda la colección</button></li>';
    $('#resumen').textContent = lista.length === vista.piezas.length ? `${lista.length} ${lista.length === 1 ? 'pieza' : 'piezas'}` : `${lista.length} de ${vista.piezas.length} piezas`;
    $$('#chips button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.categoria === filtro.categoria));
  }
  function pintarTodo() {
    const n = vista.negocio;
    $$('[data-negocio]').forEach((e) => { e.textContent = n.nombre; });
    $('#contacto').textContent = [n.direccion, n.telefono, n.email].filter(Boolean).join(' · ');
    $('#avisoMuestra').hidden = !vista.muestra;
    $('#volverMuestra').hidden = vista.muestra;
    $('#franjas').innerHTML = vista.categorias.map((c) => { const p = vista.piezas.find((q) => q.categoriaId === c.id && q.fotos.length) || vista.piezas.find((q) => q.categoriaId === c.id); return `<a href="#coleccion" data-categoria="${esc(c.id)}">${imagen(p, p.fotos[1] ? 1 : 0)}<span>${esc(c.nombre)}</span></a>`; }).join('');
    $('#chips').innerHTML = [{ id: '', nombre: 'Todo' }, ...vista.categorias].map((c) => `<button type="button" data-categoria="${esc(c.id)}">${esc(c.nombre)}</button>`).join('');
    const materiales = [...new Set(vista.piezas.map((p) => p.material).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    if (!materiales.includes(filtro.material)) filtro.material = '';
    if (!vista.categorias.some((c) => c.id === filtro.categoria)) filtro.categoria = '';
    $('#material').innerHTML = '<option value="">Todos los metales</option>' + materiales.map((m) => `<option>${esc(m)}</option>`).join('');
    $('#material').value = filtro.material;
    aplicarPrecios();
    pintarCuenta();
  }
  function aplicarPrecios() {
    $$('#orden [data-precio]').forEach((o) => { o.hidden = o.disabled = !ajustes.precios; });
    if (!ajustes.precios && ['menor', 'mayor'].includes(filtro.orden)) filtro.orden = '';
    $('#orden').value = filtro.orden; $('#buscar').value = filtro.texto;
    pintarGaleria();
  }

  // ---- Ficha de una pieza (se abre por su dirección: #pieza-cad-01)
  const ficha = $('#ficha');
  function abrirFicha(p) {
    const orden = visibles().includes(p) ? visibles() : vista.piezas;
    const i = orden.indexOf(p); const al = (d) => orden[(i + d + orden.length) % orden.length];
    ficha.innerHTML = `<div class="ficha"><button type="button" class="cerrar" data-cerrar aria-label="Cerrar">×</button>
      <div class="visor"><div class="pase" tabindex="0" aria-label="Fotos de ${esc(p.nombre)}">${p.fotos.length ? p.fotos.map((_, k) => imagen(p, k, `${p.nombre}, foto ${k + 1} de ${p.fotos.length}`)).join('') : `<div>${imagen(p)}</div>`}</div>
        ${p.fotos.length > 1 ? `<div class="minis">${p.fotos.map((f, k) => `<button type="button" data-foto="${k}" aria-pressed="${!k}" aria-label="Foto ${k + 1}">${imagen(p, k)}</button>`).join('')}</div>` : ''}</div>
      <div class="detalle"><div><p class="nota">${esc([categoria(p), p.codigo && 'Ref. ' + p.codigo].filter(Boolean).join(' · '))}</p><h2 id="fichaNombre">${esc(p.nombre)}</h2></div>
        <p class="precio">${esc(precio(p))}</p><p class="desc">${esc(p.descripcion)}</p>
        <button type="button" class="boton" data-elegir="${esc(p.id)}">${seleccion[p.id] ? 'Quitar de mi selección' : 'Agregar a mi selección'}</button>
        <dl>${p.ficha.map(([n, v]) => `<div><dt>${esc(n)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${orden.length > 1 ? `<nav class="pasos" aria-label="Otras piezas"><a class="enlace" href="#pieza-${al(-1).clave}">Anterior</a><a class="enlace" href="#pieza-${al(1).clave}">Siguiente</a></nav>` : ''}</div></div>`;
    const pase = $('.pase', ficha);
    const ir = (k) => pase.scrollTo({ left: k * pase.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    const actual = () => Math.round(pase.scrollLeft / (pase.clientWidth || 1));
    pase.addEventListener('scroll', () => $$('[data-foto]', ficha).forEach((b, k) => b.setAttribute('aria-pressed', k === actual())), { passive: true });
    pase.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); ir(actual() + d); } });
    $$('[data-foto]', ficha).forEach((b) => b.addEventListener('click', () => ir(Number(b.dataset.foto))));
    if (!ficha.open) ficha.showModal();
    ficha.scrollTop = 0;
  }
  function segunDireccion() {
    const m = /^#pieza-([a-z0-9-]+)$/.exec(location.hash);
    const p = m && vista.piezas.find((x) => x.clave === m[1]);
    if (p) abrirFicha(p); else if (ficha.open) ficha.close();
  }
  addEventListener('hashchange', segunDireccion);
  // Al cerrar se quita la pieza de la dirección sin mover la página.
  ficha.addEventListener('close', () => { if (location.hash.startsWith('#pieza-')) { const y = scrollY; location.hash = 'coleccion'; scrollTo({ top: y, behavior: 'instant' }); } });

  // ---- Selección y mensaje
  const panel = $('#seleccion');
  const elegidas = () => Object.keys(seleccion).map((id) => [pieza(id), seleccion[id]]).filter(([p]) => p);
  function pintarCuenta() { $('#cuenta').textContent = elegidas().reduce((s, [, n]) => s + n, 0); }
  function cambiar(id, n) {
    if (n > 0) seleccion[id] = Math.min(n, 99); else delete seleccion[id];
    guardado.poner('seleccion', seleccion); pintarCuenta();
    const nombre = pieza(id)?.nombre;
    $$('.mas').filter((b) => b.dataset.elegir === id).forEach((b) => { b.setAttribute('aria-pressed', n > 0); b.textContent = n > 0 ? '✓' : '+'; b.setAttribute('aria-label', `${n > 0 ? 'Quitar' : 'Agregar'} ${nombre}`); });
    const b = $('.detalle [data-elegir]', ficha); if (b && b.dataset.elegir === id) b.textContent = n > 0 ? 'Quitar de mi selección' : 'Agregar a mi selección';
    if (panel.open) pintarSeleccion();
  }
  const total = () => elegidas().reduce((s, [p, n]) => s + (p.precio || 0) * n, 0);
  const sinPrecio = () => elegidas().some(([p]) => p.precio === null);
  const mensaje = () => ['Hola, me interesan estas piezas del catálogo:', '', ...elegidas().map(([p, n]) => `${n} × ${p.nombre}${p.codigo ? ` (${p.codigo})` : ''}${ajustes.precios ? `, ${p.precio === null ? 'precio por consultar' : dinero(p.precio * n)}` : ''}`),
    ...(ajustes.precios && total() ? ['', `Total${sinPrecio() ? ' sin las piezas por consultar' : ''}: ${dinero(total())}`] : []), '', '¿Están disponibles?'].join('\n');
  function pintarSeleccion() {
    const lista = elegidas(); const foco = panel.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
    const tel = ajustes.whatsapp.replace(/\D/g, '');
    panel.innerHTML = `<header><h2 id="tituloSeleccion">Mi selección</h2><button type="button" class="cerrar" data-cerrar aria-label="Cerrar">×</button></header><div class="cuerpo">${lista.length ? `
      <ul>${lista.map(([p, n]) => `<li class="linea"><div class="mini">${imagen(p)}</div><div><h3>${esc(p.nombre)}</h3><p>${esc(precio(p))}</p></div><span></span>
        <div class="cant"><button type="button" data-menos="${esc(p.id)}" aria-label="Una menos de ${esc(p.nombre)}">−</button><output>${n}</output><button type="button" data-mas="${esc(p.id)}" aria-label="Una más de ${esc(p.nombre)}">+</button></div></li>`).join('')}</ul>
      ${ajustes.precios && total() ? `<p class="total"><span>Total</span><span>${esc(dinero(total()))}</span></p>` : ''}
      <div class="campo"><b>Mensaje para enviar</b><p class="mensaje">${esc(mensaje())}</p></div>
      <p class="fila">${tel ? `<a class="boton" target="_blank" rel="noopener" href="https://wa.me/${tel}?text=${encodeURIComponent(mensaje())}">Abrir en WhatsApp</a>` : ''}<button type="button" class="boton ${tel ? 'claro' : ''}" data-copiar>Copiar mensaje</button><button type="button" class="enlace" data-vaciar>Vaciar</button></p>`
      : '<p>Aún no has elegido piezas. Toca + en las que te gusten y aquí se arma el mensaje.</p><p><button type="button" class="boton" data-cerrar>Ver la colección</button></p>'}</div>`;
    if (foco) ($$('[aria-label]', panel).find((e) => e.getAttribute('aria-label') === foco) || $('.cerrar', panel)).focus();
  }
  async function copiar(b) {
    let bien = true;
    try { await navigator.clipboard.writeText(mensaje()); } catch (_) { bien = false; getSelection().selectAllChildren($('.mensaje', panel)); }
    b.textContent = bien ? 'Mensaje copiado' : 'Quedó marcado: cópialo';
    setTimeout(() => { b.textContent = 'Copiar mensaje'; }, 2500);
  }

  // ---- Medidas
  function pintarAnillo() {
    const c = Number($('#contorno').value); const d = c / Math.PI; const r = d * 4.1; // talla US: diámetro = 11,63 + 0,8128 × talla
    const us = Math.round((d - 11.63) / 0.8128 * 2) / 2;
    $('#contornoValor').textContent = `${numero(c)} mm`; $('#tallaUS').textContent = numero(us); $('#tallaEU').textContent = numero(Math.round(c), 0); $('#diametro').textContent = `${numero(d)} mm`;
    $('#dibujoAnillo').innerHTML = `<circle cx="160" cy="110" r="${r + 7}" fill="none" stroke="#4a0a1b" stroke-width="14"/><circle cx="160" cy="110" r="${r + 9}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><path d="M${160 - r} 110H${160 + r}M${160 - r + 7} 105l-7 5 7 5M${160 + r - 7} 105l7 5-7 5" fill="none" stroke="#4a0a1b" stroke-width="1.5"/><text x="160" y="98" text-anchor="middle" font-size="19" fill="#4a0a1b">${numero(d)} mm</text>`;
  }
  const LARGOS = [[40, 92, 'Pegada a la base del cuello. Ideal con escotes abiertos o un dije pequeño.'], [45, 112, 'Justo sobre las clavículas. El largo más usado para dijes.'], [50, 134, 'Bajo las clavículas. Funciona por dentro o por fuera de la camisa.'], [60, 178, 'A mitad del pecho. Para cadenas con cuerpo y dijes grandes.'], [70, 220, 'Bajo el pecho. Para usar sobre la ropa o en capas.']];
  function pintarLargo(cm) {
    const caida = (y, o, w) => `<path d="M131 74C${124} ${y * .72 + 10} ${142} ${y} 160 ${y}S${196} ${y * .72 + 10} 189 74" fill="none" stroke="#4a0a1b" stroke-opacity="${o}" stroke-width="${w}"/>`;
    const [, y, texto] = LARGOS.find((l) => l[0] === cm);
    $('#dibujoCadena').innerHTML = `<path d="M133 0c2 34 1 54-9 66-14 15-62 20-84 40C22 124 14 190 10 300h300c-4-110-12-176-30-194-22-20-70-25-84-40-10-12-11-32-9-66z" fill="#f7e3e0"/><path d="M146 102c-22-10-50-12-78-6M174 102c22-10 50-12 78-6" fill="none" stroke="#e2a9a3" stroke-width="3" stroke-linecap="round"/>${LARGOS.map((l) => caida(l[1], l[0] === cm ? 1 : .22, l[0] === cm ? 4 : 1.5)).join('')}<path d="M160 ${y + 1}l9 12-9 14-9-14z" fill="#c4122f"/><text x="184" y="${y + 20}" font-size="19" fill="#4a0a1b">${cm} cm</text>`;
    $('#largoTexto').textContent = texto;
    $$('#largos button').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.largo) === cm));
  }

  // ---- Preparar el catálogo (dueño)
  function guardarAjustes() { guardado.poner('ajustes', ajustes); }
  const estado = (t) => { $('#estadoCarga').textContent = t; };
  function usar(v) { vista = v; pintarTodo(); }
  $('#respaldo').addEventListener('change', async (e) => {
    const archivo = e.target.files[0]; e.target.value = '';
    if (!archivo) return;
    estado('Leyendo el respaldo…');
    let r;
    try { r = PuenteOrisma.leerRespaldo(await archivo.text()); } catch (_) { r = { ok: false, mensaje: 'No se pudo leer el archivo. Vuelve a elegirlo.' }; }
    if (!r.ok) { estado(r.mensaje); return; }
    filtro = { categoria: '', material: '', orden: '', texto: '' };
    usar(r.vista);
    const tel = r.vista.negocio.telefono.replace(/\D/g, '');
    if (!ajustes.whatsapp && tel) { ajustes.whatsapp = /^3\d{9}$/.test(tel) ? '57' + tel : tel; $('#whatsapp').value = ajustes.whatsapp; guardarAjustes(); }
    let recordado = true;
    try { await almacen('readwrite', (s) => s.put(r.vista, 'actual')); } catch (_) { recordado = false; }
    estado(`Listo: ${r.vista.piezas.length} ${r.vista.piezas.length === 1 ? 'pieza cargada' : 'piezas cargadas'}.${recordado ? '' : ' Este navegador no permite guardarlas; tendrás que cargarlas de nuevo al volver.'}`);
  });
  $('#volverMuestra').addEventListener('click', async () => { try { await almacen('readwrite', (s) => s.delete('actual')); } catch (_) { /* nada guardado */ } usar(MUESTRA); estado('Se muestran otra vez las piezas de ejemplo.'); });
  $('#conPrecios').addEventListener('change', (e) => { ajustes.precios = e.target.checked; guardarAjustes(); aplicarPrecios(); });
  $('#whatsapp').addEventListener('input', (e) => { ajustes.whatsapp = e.target.value; guardarAjustes(); });

  // ---- Eventos generales
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button,a'); 
    if (e.target.matches('dialog')) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); }
    if (!b) return;
    const d = b.dataset;
    if ('cerrar' in d) b.closest('dialog').close();
    else if (d.elegir !== undefined) cambiar(d.elegir, seleccion[d.elegir] ? 0 : 1);
    else if (d.mas !== undefined) cambiar(d.mas, seleccion[d.mas] + 1);
    else if (d.menos !== undefined) cambiar(d.menos, seleccion[d.menos] - 1);
    else if (d.categoria !== undefined) { filtro.categoria = d.categoria; if (b.closest('#franjas')) { filtro.texto = filtro.material = ''; $('#material').value = ''; $('#buscar').value = ''; } pintarGaleria(); }
    else if ('limpiar' in d) { filtro = { categoria: '', material: '', orden: '', texto: '' }; pintarTodo(); }
    else if ('copiar' in d) copiar(b);
    else if ('vaciar' in d) { const ids = Object.keys(seleccion); seleccion = {}; ids.forEach((id) => cambiar(id, 0)); guardado.poner('seleccion', seleccion); }
    else if (d.largo) pintarLargo(Number(d.largo));
  });
  $('#verSeleccion').addEventListener('click', () => { pintarSeleccion(); panel.showModal(); });
  $('#abrirAjustes').addEventListener('click', () => { estado(''); $('#ajustes').showModal(); });
  $('#buscar').addEventListener('input', (e) => { filtro.texto = e.target.value; pintarGaleria(); });
  $('#material').addEventListener('change', (e) => { filtro.material = e.target.value; pintarGaleria(); });
  $('#orden').addEventListener('change', (e) => { filtro.orden = e.target.value; pintarGaleria(); });
  $('#contorno').addEventListener('input', pintarAnillo);

  // ---- Arranque
  $('#sellos').innerHTML = [['750', 'Oro de 18 quilates', '75 % oro. El equilibrio clásico entre color y resistencia.', 75], ['585', 'Oro de 14 quilates', '58,5 % oro. Más duro, bueno para uso diario.', 58.5], ['925', 'Plata de ley', '92,5 % plata. Clara y brillante; se oscurece y vuelve a limpiarse.', 92.5]].map(([n, t, x, p]) => `<article><b>${n}</b><i style="--p:${p}%"></i><h3>${t}</h3><p>${x}</p></article>`).join('');
  $('#largos').innerHTML = LARGOS.map(([cm]) => `<button type="button" data-largo="${cm}">${cm} cm</button>`).join('');
  $('#conPrecios').checked = ajustes.precios; $('#whatsapp').value = ajustes.whatsapp;
  pintarAnillo(); pintarLargo(45); pintarTodo(); segunDireccion();
  almacen('readonly', (s) => s.get('actual')).then((v) => { if (v && Array.isArray(v.piezas)) { usar(v); segunDireccion(); } }).catch(() => {});
  const caliente = window.claude?.hot;
  caliente?.snapshot?.(() => ({ filtro, contorno: $('#contorno').value }));
  caliente?.ready?.((d) => { if (d && d.filtro) { filtro = { ...filtro, ...d.filtro }; $('#contorno').value = d.contorno; pintarAnillo(); pintarTodo(); } });

  /** Para integrarlo en Orisma: muestra los datos que entregue la app, sin pasar por un archivo. */
  window.CatalogoOrisma = { mostrar: (datos) => usar(PuenteOrisma.vistaPublica(datos)) };
}

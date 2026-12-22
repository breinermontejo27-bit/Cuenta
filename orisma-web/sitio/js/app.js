// Presentación: rutas, vistas y eventos. Las reglas están en catalogo.js y los datos llegan por fuente.js.
// Rutas (#): inicio, joyas, joyas-<categoría>, joya-<enlace>, seleccion, marca, guias, guia-<tema>, contacto, politicas.
{
  const { reglas: R, fuente } = window.Orisma;
  const $ = (s, en = document) => en.querySelector(s);
  const $$ = (s, en = document) => [...en.querySelectorAll(s)];
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const PASO = 24;
  // Web publicada: cada joya tiene su página (/joya/<enlace>/), que es esta misma con la joya ya elegida.
  const PAGINAS = 'paginas' in document.body.dataset; const PROPIA = document.body.dataset.joya || '';
  const aqui = () => location.hash || (PROPIA ? `#joya-${PROPIA}` : document.body.dataset.ruta || '#inicio');
  const memoria = (donde) => ({
    leer(k, d) { try { return JSON.parse(donde().getItem('orisma-web:' + k)) ?? d; } catch (_) { return d; } },
    poner(k, v) { try { donde().setItem('orisma-web:' + k, JSON.stringify(v)); } catch (_) { /* navegador sin almacenamiento */ } },
  });
  const local = memoria(() => localStorage); const sesion = memoria(() => sessionStorage);

  let datos = null;
  const FILTROS = { texto: '', material: '', color: '', disponibilidad: '', orden: '' };
  let filtro = { ...FILTROS, ...sesion.leer('filtro', {}) };
  let categoria = ''; let cuantas = PASO;
  let seleccion = local.leer('seleccion', {}); // id de la joya → cantidad
  if (!seleccion || typeof seleccion !== 'object' || Array.isArray(seleccion)) seleccion = {};

  const elegidas = () => datos.joyas.filter((j) => seleccion[j.id] > 0).map((j) => [j, seleccion[j.id]]);
  const sitio = () => datos.config.sitio || (self === top && /^https?:$/.test(location.protocol) ? document.baseURI.split('#')[0] : '');
  const foto = (f, sizes, extra = '') => `<img src="${esc(f.src)}"${f.pequena ? ` srcset="${esc(f.pequena)} 480w, ${esc(f.src)} 800w" sizes="${sizes}"` : ''} alt="${esc(f.alt)}" width="800" height="1000" ${extra}>`;
  const sinFoto = '<span class="sin-foto">Foto en preparación</span>';
  const tarjeta = (j, sizes) => `<a class="pieza" href="#joya-${j.enlace}">${j.fotos[0] ? foto(j.fotos[0], sizes, 'loading="lazy"') : sinFoto}<h3>${esc(j.nombre)}</h3><p class="nota">${esc([j.material, j.disponibilidad && j.disponibilidad !== 'disponible' ? R.DISPONIBILIDAD[j.disponibilidad] : ''].filter(Boolean).join(' · '))}</p><p class="precio">${esc(R.precio(j.precio))}</p></a>`;

  // ---------- Inicio
  function pintarInicio() {
    const conFoto = (c) => datos.joyas.find((j) => j.categoria === c && j.fotos[0]);
    $('#indice').innerHTML = datos.categorias.map((c) => `<li><a href="#joyas-${c.ruta}" data-foto-de="${esc(conFoto(c)?.id)}">${esc(c.nombre)}</a></li>`).join('');
    const primera = datos.categorias.map(conFoto).filter(Boolean).pop();
    if (primera) $('#indiceFoto').innerHTML = foto(primera.fotos[0], '(max-width:820px) 92vw, 42vw', 'loading="lazy"');
    const d = datos.joyas.filter((j) => j.destacada); const escogidas = (d.length ? d : datos.joyas).slice(0, 3);
    $$('[data-escogida]').forEach((e, i) => { e.hidden = !escogidas[i]; e.innerHTML = escogidas[i] ? tarjeta(escogidas[i], '(max-width:820px) 92vw, 54vw') : ''; });
  }
  function cambiarFotoIndice(a) {
    const j = datos.joyas.find((x) => x.id === a.dataset.fotoDe); const img = $('#indiceFoto img');
    if (j && img && matchMedia('(min-width:821px)').matches) { const f = j.fotos[0]; if (f.pequena) img.srcset = `${f.pequena} 480w, ${f.src} 800w`; else img.removeAttribute('srcset'); img.src = f.src; img.alt = f.alt; }
  }

  // ---------- Joyas
  function pintarFiltros() {
    const op = R.opciones(datos.joyas);
    $('#categorias').innerHTML = [{ ruta: '', nombre: 'Todas' }, ...datos.categorias].map((c) => `<a class="filtro" href="#joyas${c.ruta ? '-' + c.ruta : ''}"${c.ruta === categoria ? ' aria-current="page"' : ''}>${esc(c.nombre)}</a>`).join('');
    for (const [k, todos] of [['material', 'Todos los metales'], ['color', 'Todos los colores'], ['disponibilidad', 'Cualquier disponibilidad']]) {
      if (!op[k].some(([v]) => v === filtro[k])) filtro[k] = '';
      const s = $('#f-' + k); s.closest('label').hidden = op[k].length < 2;
      s.innerHTML = `<option value="">${todos}</option>` + op[k].map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join(''); s.value = filtro[k];
    }
    $('#f-orden').value = filtro.orden; if ($('#f-texto') !== document.activeElement) $('#f-texto').value = filtro.texto;
  }
  function pintarJoyas() {
    const lista = R.buscar(datos.joyas, { ...filtro, categoria });
    const activos = ['material', 'color', 'disponibilidad'].filter((k) => filtro[k]).length;
    $('#joyasTitulo').textContent = datos.categorias.find((c) => c.ruta === categoria)?.nombre || 'Todas las joyas';
    $('#resumen').textContent = `${lista.length} ${lista.length === 1 ? 'joya' : 'joyas'}`;
    $('#masFiltros summary').textContent = activos ? `Filtros y orden (${activos})` : 'Filtros y orden';
    $('#limpiar').hidden = !activos && !filtro.texto;
    $('#galeria').innerHTML = lista.slice(0, cuantas).map((j) => `<li>${tarjeta(j, '(max-width:820px) 46vw, 30vw')}</li>`).join('')
      + (lista.length ? (lista.length <= cuantas ? '<li class="invita"><h3>¿No encuentras lo que buscas?</h3><p>Cuéntanos qué tienes en mente.</p><a class="enlace" href="#contacto">Escribirnos</a></li>' : '')
        : '<li class="invita vacia"><h2>Ninguna joya coincide</h2><p>Prueba con otra palabra o quita los filtros.</p><button type="button" class="boton" data-limpiar>Ver todas las joyas</button></li>');
    $('#verMas').hidden = lista.length <= cuantas;
  }
  function filtrar(cambio) { filtro = { ...filtro, ...cambio }; cuantas = PASO; sesion.poner('filtro', filtro); pintarJoyas(); }

  // ---------- Ficha
  function pintarFicha(j) {
    const n = j.fotos.length; const cat = j.categoria;
    const otras = datos.joyas.filter((x) => x !== j && x.categoria === cat).concat(datos.joyas.filter((x) => x !== j && x.categoria !== cat)).slice(0, 3);
    const guia = { anillos: ['guia-anillos', 'Cómo medir mi talla'], cadenas: ['guia-cadenas', 'Cómo elegir el largo'] }[cat?.ruta] || ['guia-cuidados', 'Cómo cuidar esta joya'];
    $('#v-joya').innerHTML = `<div class="ficha"><div class="fotos"${n > 1 ? ` tabindex="0" role="group" aria-label="${n} fotos de ${esc(j.nombre)}"` : ''}>${j.fotos.map((f, i) => `<button type="button" data-ampliar="${i}" aria-label="Ampliar foto ${i + 1} de ${n}">${foto(f, '(max-width:820px) 92vw, 58vw', i ? 'loading="lazy"' : 'fetchpriority="high"')}</button>`).join('') || sinFoto}</div>
      <div class="info"><div><nav class="nota migas" aria-label="Ubicación"><a href="#joyas">Joyas</a>${cat ? ` / <a href="#joyas-${cat.ruta}">${esc(cat.nombre)}</a>` : ''}</nav><h1 tabindex="-1">${esc(j.nombre)}</h1></div>
      <p class="precio">${esc(R.precio(j.precio))}${j.precio === null ? '' : ' <small>COP</small>'}</p>${j.descripcion ? `<p class="desc">${esc(j.descripcion)}</p>` : ''}
      ${botonWhats([[j, 1]], 'Preguntar por WhatsApp', 'principal')}<button type="button" class="boton linea" data-elegir="${esc(j.id)}"></button>
      <dl class="datos">${[...(j.disponibilidad ? [['Disponibilidad', R.DISPONIBILIDAD[j.disponibilidad]]] : []), ...j.ficha, ...(j.referencia ? [['Referencia', j.referencia]] : [])].map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <p><a class="enlace" href="#${guia[0]}">${guia[1]}</a></p><p class="nota">El precio y la disponibilidad se confirman por WhatsApp antes de cualquier compra.</p></div></div>
      ${otras.length ? `<section class="banda arena"><h2>Míralas también</h2><ul class="galeria">${otras.map((x) => `<li>${tarjeta(x, '(max-width:820px) 46vw, 30vw')}</li>`).join('')}</ul></section>` : ''}
      <div class="fijo"><span class="precio">${esc(R.precio(j.precio))}</span>${botonWhats([[j, 1]], 'WhatsApp')}</div>`;
    marcarElegidas();
  }
  const visor = $('#visor');
  function ampliar(j, i) {
    const n = j.fotos.length; const k = (i + n) % n; const f = j.fotos[k];
    visor.dataset.i = k;
    visor.innerHTML = `<img src="${esc(f.src)}" alt="${esc(f.alt)}"><div class="acciones"><span>${k + 1} de ${n}</span>${n > 1 ? '<button type="button" class="enlace" data-foto="-1">Anterior</button><button type="button" class="enlace" data-foto="1">Siguiente</button>' : ''}<button type="button" class="enlace" data-cerrar>Cerrar</button></div>`;
    if (!visor.open) visor.showModal();
  }

  // ---------- Selección y WhatsApp
  // Con número configurado es un enlace directo; sin él, abre el mensaje para copiarlo.
  function botonWhats(items, titulo, clase = '') {
    const t = R.mensaje(items, sitio(), PAGINAS);
    return datos.config.whatsapp ? `<a class="boton ${clase}" target="_blank" rel="noopener" href="https://wa.me/${datos.config.whatsapp}?text=${encodeURIComponent(t)}">${titulo}</a>` : `<button type="button" class="boton ${clase}" data-mensaje="${esc(t)}">${titulo}</button>`;
  }
  const carta = $('#carta');
  function abrirMensaje(t) { $('#cartaTexto').textContent = t; $('#cartaCopiar').textContent = 'Copiar mensaje'; carta.showModal(); }
  async function copiar(b, zona) {
    let bien = true;
    try { await navigator.clipboard.writeText(zona.textContent); } catch (_) { bien = false; getSelection().selectAllChildren(zona); }
    b.textContent = bien ? 'Mensaje copiado' : 'Quedó marcado: cópialo'; setTimeout(() => { b.textContent = 'Copiar mensaje'; }, 2500);
  }
  function marcarElegidas() {
    const n = elegidas().reduce((s, [, c]) => s + c, 0);
    $$('[data-cuenta]').forEach((e) => { e.textContent = n; });
    $$('[data-elegir]').forEach((b) => { b.textContent = seleccion[b.dataset.elegir] ? 'Quitar de mi selección' : 'Agregar a mi selección'; });
  }
  function elegir(id, n) {
    if (n > 0) seleccion[id] = Math.min(n, 99); else delete seleccion[id];
    local.poner('seleccion', seleccion); marcarElegidas();
  }
  let reloj; const aviso = $('#aviso');
  function avisar(html) { aviso.innerHTML = html; aviso.classList.add('ver'); clearTimeout(reloj); reloj = setTimeout(() => aviso.classList.remove('ver'), 5000); }
  function pintarSeleccion() {
    const items = elegidas(); const { suma, faltan } = R.total(items); const zona = $('#lista');
    const foco = zona.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : '';
    zona.innerHTML = items.length ? `<div class="seleccion"><ul>${items.map(([j, n]) => `<li><a class="mini" href="#joya-${j.enlace}" tabindex="-1" aria-hidden="true">${j.fotos[0] ? foto({ ...j.fotos[0], alt: '' }, '120px') : ''}</a><div><h2><a href="#joya-${j.enlace}">${esc(j.nombre)}</a></h2><p class="nota">${esc([j.referencia, j.material].filter(Boolean).join(' · '))}</p><p class="precio">${esc(R.precio(j.precio))}</p>
        <div class="cantidad"><button type="button" data-cantidad="-1" data-id="${esc(j.id)}" aria-label="Una menos de ${esc(j.nombre)}">−</button><output>${n}</output><button type="button" data-cantidad="1" data-id="${esc(j.id)}" aria-label="Una más de ${esc(j.nombre)}">+</button><button type="button" class="enlace" data-quitar="${esc(j.id)}" aria-label="Quitar ${esc(j.nombre)}">Quitar</button></div></div></li>`).join('')}</ul>
      <div class="envio">${suma ? `<p class="suma"><span>${faltan ? 'Total de las que tienen precio' : 'Total'}</span><span class="precio">${esc(R.precio(suma))} COP</span></p>` : ''}<h2>Así llegará tu mensaje</h2><p class="mensaje" id="mensaje">${esc(R.mensaje(items, sitio(), PAGINAS))}</p>
      <div class="acciones">${datos.config.whatsapp ? botonWhats(items, 'Abrir en WhatsApp') : ''}<button type="button" class="boton${datos.config.whatsapp ? ' linea' : ''}" data-copiar>Copiar mensaje</button><button type="button" class="enlace" data-vaciar>Vaciar</button></div>
      <p class="nota">Tú revisas y envías el mensaje. Preparar la selección no es una compra ni aparta las piezas.</p></div></div>`
      : '<div class="vacia"><p class="guia">Aún no has elegido ninguna. Abre una joya, agrégala y aquí se arma un solo mensaje con todas.</p><a class="boton" href="#joyas">Ver las joyas</a></div>';
    if (foco) ($$('[aria-label]', zona).find((e) => e.getAttribute('aria-label') === foco) || $('#v-seleccion h1')).focus();
  }

  // ---------- Guías
  function pintarAnillo() {
    const c = Number($('#contorno').value); const { diametro: d, us, eu } = R.tallaAnillo(c); const r = d * 4.1; const dia = R.numero(d);
    $('#contornoValor').textContent = `${R.numero(c)} mm`; $('#tallaUS').textContent = R.numero(us); $('#tallaEU').textContent = eu; $('#diametro').textContent = `${dia} mm`;
    $('#dibujoAnillo').innerHTML = `<circle class="aro" cx="160" cy="110" r="${r + 6}" stroke-width="12"/><path class="cota" d="M${160 - r} 110H${160 + r}M${160 - r + 7} 105l-7 5 7 5M${160 + r - 7} 105l7 5-7 5"/><text x="160" y="98" text-anchor="middle">${dia} mm</text>`;
  }
  const LARGOS = [[40, 92, 'En la base del cuello. Va bien con escotes abiertos o un dije pequeño.'], [45, 112, 'Sobre las clavículas. Un largo versátil para dijes.'], [50, 134, 'Bajo las clavículas. Se lleva por dentro o por fuera de la camisa.'], [60, 178, 'A mitad del pecho. Para cadenas con cuerpo y dijes grandes.'], [70, 220, 'Bajo el pecho. Para usar sobre la ropa o en capas.']];
  function pintarLargo(cm) {
    const caida = (y, on) => `<path class="caida${on ? ' on' : ''}" d="M131 74C124 ${y * 0.72 + 10} 142 ${y} 160 ${y}S196 ${y * 0.72 + 10} 189 74"/>`;
    const [, y, t] = LARGOS.find((l) => l[0] === cm);
    $('#dibujoCadena').innerHTML = `<path class="busto" d="M133 0c2 34 1 54-9 66-14 15-62 20-84 40C22 124 14 190 10 300h300c-4-110-12-176-30-194-22-20-70-25-84-40-10-12-11-32-9-66z"/><path class="hueso" d="M146 102c-22-10-50-12-78-6M174 102c22-10 50-12 78-6"/>${LARGOS.map((l) => caida(l[1], false)).join('')}${caida(y, true)}<path class="dije" d="M160 ${y + 1}l9 12-9 14-9-14z"/><text x="186" y="${y + 20}">${cm} cm</text>`;
    $('#largoTexto').textContent = t; $$('#largos button').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.largo) === cm));
  }

  // ---------- Contacto
  function pintarContacto() {
    const c = datos.config;
    const filas = [['WhatsApp', c.whatsapp && `<a href="https://wa.me/${c.whatsapp}" target="_blank" rel="noopener">+${c.whatsapp}</a>`], ['Correo', c.correo && `<a href="mailto:${esc(c.correo)}">${esc(c.correo)}</a>`], ['Dirección', esc(c.direccion)], ['Horario', esc(c.horario)], ['Instagram', c.instagram && `<a href="https://instagram.com/${encodeURIComponent(c.instagram)}" target="_blank" rel="noopener">@${esc(c.instagram)}</a>`]];
    $('#contactoDatos').innerHTML = filas.map(([n, v]) => (v ? `<div><dt>${n}</dt><dd>${v}</dd></div>` : datos.demostracion ? `<div><dt>${n}</dt><dd class="falta">Por definir</dd></div>` : '')).join('');
    const cs = c.condiciones; $('#condiciones').hidden = !cs.length; $('#condiciones').innerHTML = cs.map(([n, t]) => `<h2>${n}</h2><p class="desc">${esc(t)}</p>`).join('');
    $$('[data-demo]').forEach((e) => { e.hidden = !datos.demostracion; });
  }

  // ---------- Rutas
  const NOMBRES = { inicio: 'Orisma, joyería', joyas: 'Joyas', seleccion: 'Mi selección', marca: 'Nuestra marca', guias: 'Guías', contacto: 'Contacto', politicas: 'Condiciones', nada: 'No encontrada' };
  const alturas = new Map(); let actual = null; let desdeEnlace = false; let joyaActual = null;
  function leerRuta() {
    const h = aqui().slice(1);
    if (h === 'inicio') return { vista: 'inicio' };
    if (h.startsWith('joya-')) { const j = datos.joyas.find((x) => x.enlace === h.slice(5)); return j ? { vista: 'joya', joya: j } : { vista: 'nada' }; }
    if (h === 'joyas') return { vista: 'joyas', categoria: '' };
    if (h.startsWith('joyas-')) return datos.categorias.some((c) => c.ruta === h.slice(6)) ? { vista: 'joyas', categoria: h.slice(6) } : { vista: 'nada' };
    if (/^guia-(anillos|cadenas|metales|cuidados)$/.test(h)) return { vista: 'guias', ancla: h };
    return { vista: Object.hasOwn(NOMBRES, h) ? h : 'nada' };
  }
  function ir({ primera = false } = {}) {
    const ruta = leerRuta(); const antes = actual; actual = aqui();
    if (visor.open) visor.close(); if (carta.open) carta.close(); $('.menu').open = false; aviso.classList.remove('ver');
    joyaActual = ruta.joya || null;
    if (ruta.vista === 'joyas') { if (categoria !== ruta.categoria || primera) cuantas = PASO; categoria = ruta.categoria; pintarFiltros(); pintarJoyas(); }
    if (ruta.joya) pintarFicha(ruta.joya);
    if (ruta.vista === 'seleccion') pintarSeleccion();
    $$('main > section').forEach((s) => { s.hidden = s.id !== 'v-' + ruta.vista; });
    document.body.dataset.vista = ruta.vista;
    $$('.barra nav a, .menu a').forEach((a) => { const d = a.getAttribute('href').slice(1); if (d === ruta.vista || (d === 'joyas' && ruta.vista === 'joya')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const nombre = ruta.joya ? ruta.joya.nombre : ruta.vista === 'joyas' ? $('#joyasTitulo').textContent : NOMBRES[ruta.vista];
    document.title = ruta.vista === 'inicio' ? nombre : `${nombre} | Orisma`;
    const y = desdeEnlace || primera ? 0 : alturas.get(actual) || 0; const eraEnlace = desdeEnlace; desdeEnlace = false;
    if (ruta.ancla) $('#' + ruta.ancla).scrollIntoView(); else scrollTo(0, y);
    if (!primera && antes !== actual && (eraEnlace || !y)) $(ruta.ancla ? `#${ruta.ancla} h2` : `#v-${ruta.vista} h1`)?.focus({ preventScroll: true });
  }

  // ---------- Eventos
  document.addEventListener('click', (e) => {
    if (e.target === visor || e.target === carta) { e.target.close(); return; }
    const b = e.target.closest('a,button'); if (!b || !datos) return; const d = b.dataset;
    const h = b.tagName === 'A' ? b.getAttribute('href') : '';
    if (h === '#contenido') { e.preventDefault(); $('#contenido').focus(); $('#contenido').scrollIntoView(); return; }
    if (h.startsWith('#')) { if (h === aqui()) { e.preventDefault(); $('.menu').open = false; if (h.startsWith('#guia-')) $(h).scrollIntoView(); else scrollTo(0, 0); } else desdeEnlace = true; }
    if ('cerrar' in d) b.closest('dialog').close();
    else if (d.ampliar) ampliar(joyaActual, Number(d.ampliar));
    else if (d.foto) { ampliar(joyaActual, Number(visor.dataset.i) + Number(d.foto)); $(`[data-foto="${d.foto}"]`, visor).focus(); }
    else if (d.elegir) { const poner = !seleccion[d.elegir]; elegir(d.elegir, poner ? 1 : 0); avisar(poner ? 'Agregada a tu selección. <a href="#seleccion">Ver selección</a>' : 'Quitada de tu selección.'); }
    else if (d.cantidad) { elegir(d.id, (seleccion[d.id] || 0) + Number(d.cantidad)); pintarSeleccion(); }
    else if (d.quitar) { elegir(d.quitar, 0); pintarSeleccion(); }
    else if ('vaciar' in d) { seleccion = {}; local.poner('seleccion', seleccion); marcarElegidas(); pintarSeleccion(); $('#v-seleccion h1').focus(); }
    else if (d.mensaje) abrirMensaje(d.mensaje);
    else if ('copiar' in d) copiar(b, $('#mensaje'));
    else if (b.id === 'cartaCopiar') copiar(b, $('#cartaTexto'));
    else if ('limpiar' in d) { filtrar(FILTROS); if (categoria && !R.buscar(datos.joyas, { categoria }).length) location.hash = 'joyas'; pintarFiltros(); $('#f-texto').value = ''; $('#joyasTitulo').focus({ preventScroll: true }); }
    else if (b.id === 'verMas') { const desde = cuantas; cuantas += PASO; pintarJoyas(); $$('#galeria a')[desde]?.focus({ preventScroll: true }); }
    else if (d.largo) pintarLargo(Number(d.largo));
  });
  for (const ev of ['pointerover', 'focusin']) $('#indice').addEventListener(ev, (e) => { const a = e.target.closest('a'); if (a && datos) cambiarFotoIndice(a); });
  $('#f-texto').addEventListener('input', (e) => filtrar({ texto: e.target.value }));
  $('#buscador').addEventListener('submit', (e) => e.preventDefault());
  for (const k of ['material', 'color', 'disponibilidad', 'orden']) $('#f-' + k).addEventListener('change', (e) => filtrar({ [k]: e.target.value }));
  $('#contorno').addEventListener('input', pintarAnillo);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('.menu').open = false; const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && visor.open && joyaActual.fotos.length > 1) ampliar(joyaActual, Number(visor.dataset.i) + d); });
  addEventListener('scroll', () => { if (actual === aqui()) alturas.set(actual, scrollY); }, { passive: true });
  addEventListener('hashchange', () => { if (datos) ir(); });
  addEventListener('storage', (e) => { if (e.key === 'orisma-web:seleccion' && datos) { seleccion = local.leer('seleccion', {}); marcarElegidas(); if (actual === '#seleccion') pintarSeleccion(); } });

  // ---------- Arranque
  async function arrancar() {
    try { datos = R.preparar(await fuente.leer()); } catch (_) { $('#fallo').hidden = false; return; }
    $('#fallo').hidden = true;
    try { history.scrollRestoration = 'manual'; } catch (_) { /* no disponible */ }
    $('#largos').innerHTML = LARGOS.map(([cm]) => `<button type="button" class="filtro" data-largo="${cm}">${cm} cm</button>`).join('');
    pintarInicio(); pintarContacto(); pintarAnillo(); pintarLargo(45); marcarElegidas(); ir({ primera: true });
  }
  $('#reintentar').addEventListener('click', arrancar);
  // Conserva la guía si la página se recarga por una versión nueva (los filtros y la selección ya se guardan solos).
  const caliente = window.claude?.hot;
  caliente?.snapshot?.(() => ({ contorno: $('#contorno').value }));
  caliente?.ready?.((d) => { if (d?.contorno) { $('#contorno').value = d.contorno; pintarAnillo(); } });
  arrancar();
}

// Pantallas de la administración. Las reglas están en reglas.js y el guardado en almacen.js.
// Rutas (#): modelos, nuevo, modelo-<id>, categorias, comercial, copias, ver-web, publicar.
{
  const { reglas: A, almacen, demo } = window.OrismaAdmin; const W = window.Orisma.reglas; const BASE = document.body.dataset.sitio;
  const $ = (s, en = document) => en.querySelector(s); const $$ = (s, en = document) => [...en.querySelectorAll(s)];
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const main = $('#contenido'); const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')); const ahora = () => new Date().toISOString();
  const url = (s) => (s.startsWith('img/') ? BASE + s : s); const verNumero = (n) => (typeof n === 'number' ? String(n).replace('.', ',') : n ?? ''); const verPesos = (n) => (typeof n === 'number' ? W.precio(n).slice(2) : '');
  const img = (f, alt = '') => (f ? `<img src="${esc(url(f.pequena || f.foto))}" alt="${esc(alt)}">` : '<span class="sin-foto">Sin foto</span>');

  let espacio = 'demo'; try { if (localStorage.getItem('orisma-web-admin:espacio') === 'real') espacio = 'real'; } catch (_) { /* sin almacenamiento */ }
  let datos = null; let rev = 0; let actual = ''; let filtro = { texto: '', estado: 'publicado' };
  let ed = null; // edición abierta: { id, tipo, fotos, composicion }
  let sucio = false; let ocupado = false; let conBorradores = false; let celular = false;

  // ---------- Avisos y preguntas
  let reloj; function avisar(m) { const a = $('#aviso'); a.textContent = m; a.classList.add('ver'); clearTimeout(reloj); reloj = setTimeout(() => a.classList.remove('ver'), 5000); }
  function preguntar(titulo, texto, botones) {
    const d = $('#pregunta'); $('#preguntaTitulo').textContent = titulo; $('#preguntaTexto').textContent = texto;
    $('#preguntaBotones').innerHTML = botones.map(([v, n], i) => `<button type="button" class="${i ? 'enlace' : 'boton'}" value="${v}">${esc(n)}</button>`).join('');
    d.showModal(); return new Promise((si) => { let r = ''; $$('button', d).forEach((b) => { b.onclick = () => { r = b.value; d.close(); }; }); d.onclose = () => si(r); });
  }
  const NO_GUARDO = 'No se pudo guardar en este navegador. Puede faltar espacio o estar en modo privado. Tus cambios siguen en pantalla.';
  /** Guarda primero y solo entonces cambia lo que se ve. */
  async function aplicar(nuevos, mensaje) {
    if (ocupado) return false; ocupado = true;
    try { rev = await almacen.guardar(espacio, nuevos, rev); datos = nuevos; if (mensaje) avisar(mensaje); return true; }
    catch (e) {
      if (e && e.message === 'otra-pestana') { if (await preguntar('El catálogo cambió en otra pestaña', 'Para no borrar esos cambios, no guardamos este. Recarga para ver lo último; lo que tengas sin guardar aquí se pierde.', [['si', 'Recargar'], ['', 'Seguir aquí']])) { sucio = false; await cargar(); } } else avisar(NO_GUARDO);
      return false;
    } finally { ocupado = false; }
  }
  function marcarError(r, zona = main) {
    $$('.error', zona).forEach((e) => e.remove()); $$('[aria-invalid]', zona).forEach((e) => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
    if (!r || r.ok) return;
    const c = zona.querySelector(`[name="${CSS.escape(r.campo)}"]`) || $(`[data-error="${CSS.escape(r.campo)}"]`, zona); const p = document.createElement('p'); p.className = 'error'; p.id = 'elError'; p.textContent = r.mensaje; p.setAttribute('role', 'alert');
    if (!c) { avisar(r.mensaje); return; }
    if (c.name) { c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', 'elError'); (c.closest('.campo') || c.parentElement).append(p); c.focus(); } else { c.append(p); c.scrollIntoView({ block: 'center' }); }
  }

  // ---------- Modelos
  function pintarModelos() {
    main.innerHTML = `<div class="cabeza"><h1 tabindex="-1">Modelos</h1><a class="boton" href="#nuevo">Crear modelo</a></div><div class="herramientas"><label class="campo"><span>Buscar</span><input type="search" id="buscar" placeholder="Nombre, referencia, categoría o etiqueta" value="${esc(filtro.texto)}"></label><div class="pestanas" role="group" aria-label="Estado" id="estados"></div></div><p class="ayuda" id="cuantos" role="status"></p><ul class="modelos" id="lista"></ul>`;
    pintarLista();
  }
  function pintarLista() {
    const palabras = W.plano(filtro.texto).split(/\s+/).filter(Boolean);
    const casan = datos.modelos.map((m) => [m, A.vista(m, datos)]).filter(([m, v]) => { const t = W.plano([m.nombre, m.codigo, v.categoria?.nombre, m.etiquetas.join(' '), v.producto?.nombre, v.producto?.codigo].join(' ')); return palabras.every((p) => t.includes(p)); });
    $('#estados').innerHTML = [['publicado', 'Publicados'], ['borrador', 'Borradores'], ['archivado', 'Archivados'], ['', 'Todos']].map(([v, n]) => `<button type="button" class="filtro" data-estado="${v}" aria-pressed="${filtro.estado === v}">${n} (${casan.filter(([m]) => !v || m.estado === v).length})</button>`).join('');
    const l = casan.filter(([m]) => !filtro.estado || m.estado === filtro.estado).sort(([a], [b]) => a.nombre.localeCompare(b.nombre, 'es'));
    $('#cuantos').textContent = l.length === 1 ? '1 modelo' : `${l.length} modelos`;
    $('#lista').innerHTML = l.map(([m, v]) => `<li><a class="mini" href="#modelo-${esc(m.id)}" tabindex="-1" aria-hidden="true">${m.fotos[0] ? img(m.fotos[0]) : ''}</a><div><h2><a href="#modelo-${esc(m.id)}">${esc(m.nombre)}</a></h2><p class="nota">${esc([m.codigo, v.categoria?.nombre, A.TIPOS[m.tipo]].filter(Boolean).join(' · '))}</p>${m.estado !== 'archivado' && v.falta.length ? `<p class="error">Falta: ${esc(v.falta.join(', ').toLowerCase())}</p>` : ''}</div><p class="precio">${esc(W.precio(v.precio))}</p><p><span class="estado ${m.estado}">${A.ESTADOS[m.estado]}</span></p>${m.estado === 'archivado' ? `<button type="button" class="enlace" data-recuperar="${esc(m.id)}" aria-label="Recuperar ${esc(m.nombre)}">Recuperar</button>` : `<a class="enlace" href="#modelo-${esc(m.id)}" aria-label="Editar ${esc(m.nombre)}">Editar</a>`}</li>`).join('')
      || (!datos.modelos.length && !filtro.texto ? `<li class="vacia"><h2>Carga tu primera joya</h2><ol class="puntos"><li>Agrega las categorías.</li><li>Crea un modelo con nombre, precio y fotos, y toca «Publicar».</li><li>Mira el resultado en «Ver la web».</li></ol><div class="acciones">${datos.categorias.length ? '' : `<button type="button" class="boton linea" data-sugeridas>Agregar ${A.CATEGORIAS_SUGERIDAS.length} categorías</button>`}<a class="boton" href="#nuevo">Crear modelo</a></div><p class="ayuda">¿Ya tienes modelos en Orisma? Tráelos desde <a href="#copias">Copias</a>.</p></li>` : '')
      || `<li class="vacia"><p>${filtro.texto ? 'Ningún modelo coincide con la búsqueda.' : datos.modelos.length ? 'No hay modelos en este estado.' : ''}</p></li>`;
  }

  // ---------- Editor
  const campo = (n, rotulo, valor = '', extra = '', ayuda = '') => `<label class="campo"><span>${rotulo}</span><input name="${n}" value="${esc(valor)}" ${extra} autocomplete="off">${ayuda ? `<small>${ayuda}</small>` : ''}</label>`;
  const opciones = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const listaProductos = () => datos.productos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => [p.id, [p.nombre, p.codigo].filter(Boolean).join(', ')]);
  function abrirEditor(m, borrador) {
    ed = { id: m?.id || '', tipo: borrador?.tipo || m?.tipo || (datos.productos.length ? 'pieza' : 'fabricado'), fotos: (borrador?.fotos || m?.fotos || []).slice(), composicion: (borrador?.composicion || m?.composicion || []).map((l) => ({ ...l, otro: !l.productoId && !!l.nombre, cantidad: verNumero(l.cantidad), costo: typeof l.costo === 'number' ? verPesos(l.costo) : l.costo ?? '' })) };
    const v = borrador || m || {}; const enUso = new Set(datos.modelos.filter((x) => x.tipo === 'pieza' && x.id !== ed.id).map((x) => x.productoId));
    const cats = A.ordenadas(datos.categorias).filter((c) => c.activo !== false || c.id === v.categoriaId).map((c) => [c.id, c.nombre + (c.activo === false ? ' (archivada)' : '')]);
    main.innerHTML = `<div class="cabeza"><div><a class="enlace" href="#modelos">Volver a modelos</a><h1 tabindex="-1">${m ? esc(m.nombre) : 'Nuevo modelo'}</h1></div></div><form class="editor" id="editor" novalidate><div>
      ${m ? '' : `<fieldset><legend>Tipo de modelo</legend><div class="tipos"><label><input type="radio" name="tipo" value="pieza"${ed.tipo === 'pieza' ? ' checked' : ''}><span><b>Pieza del inventario</b><small>Usa el precio y las características del producto que elijas.</small></span></label><label><input type="radio" name="tipo" value="fabricado"${ed.tipo === 'fabricado' ? ' checked' : ''}><span><b>Modelo fabricado</b><small>Tiene precio, características y composición propios.</small></span></label></div></fieldset>`}
      <fieldset data-tipo="pieza"><legend>Producto vinculado</legend><label class="campo"><span>Producto del inventario</span><select name="productoId"><option value="">Elegir</option>${opciones([...listaProductos().filter(([id]) => !enUso.has(id)), ...(v.productoId && !datos.productos.some((p) => p.id === v.productoId) ? [[v.productoId, 'Producto que ya no está']] : [])], v.productoId)}</select><small>Solo aparecen los que aún no tienen modelo. Este vínculo no cambia el inventario ni las existencias.</small></label><div id="delProducto"></div></fieldset>
      <fieldset><legend>Presentación</legend><div class="rejilla">${campo('nombre', 'Nombre comercial', v.nombre, 'maxlength="80"')}${campo('codigo', 'Referencia', v.codigo, 'maxlength="40"')}<label class="campo"><span>Categoría</span><select name="categoriaId"><option value="">Elegir</option>${opciones(cats, v.categoriaId)}</select>${cats.length ? '' : '<small>Aún no hay categorías.</small>'}</label>${cats.length ? '' : `<div class="ancho"><button type="button" class="boton linea" data-sugeridas>Agregar ${A.CATEGORIAS_SUGERIDAS.length} categorías</button></div>`}
        <label class="campo ancho"><span>Descripción</span><textarea name="descripcion" rows="4" maxlength="2000">${esc(v.descripcion)}</textarea><small>Lo que la foto no cuenta: forma, uso, qué incluye. Solo características verificadas.</small></label><div class="ancho">${campo('etiquetas', 'Etiquetas internas', Array.isArray(v.etiquetas) ? v.etiquetas.join(', ') : v.etiquetas, '', 'Separadas por comas. Sirven para buscar aquí; no salen en la web.')}</div></div></fieldset>
      <fieldset data-error="fotos"><legend>Fotos</legend><p class="ayuda">La primera es la portada. Vertical 4:5, con la joya entera; luego, los detalles. Hasta ${A.MAX_FOTOS}.</p><br><ul class="fotos" id="fotos"></ul></fieldset>
      <fieldset data-tipo="fabricado"><legend>Precio</legend>${campo('precio', 'Precio en pesos (COP)', typeof v.precio === 'number' ? verPesos(v.precio) : v.precio, 'inputmode="numeric" placeholder="1.980.000"', 'Vacío: la web dirá «Consultar precio».')}</fieldset>
      <fieldset data-tipo="fabricado"><legend>Características</legend><div class="rejilla">${A.FICHA.map(([k, n, tipo]) => (tipo === 'tipo' ? `<label class="campo"><span>${n}</span><select name="f-${k}"><option value="">Sin definir</option>${opciones(A.TIPOS_JOYA, v.ficha?.[k])}</select></label>` : campo('f-' + k, n, verNumero(v.ficha?.[k]), tipo === 'numero' ? 'inputmode="decimal"' : 'maxlength="300"', /Declarad[ao]$/.test(k) || k === 'observacionesTecnicas' ? 'No sale en la web.' : ''))).join('')}</div></fieldset>
      <fieldset data-tipo="fabricado"><legend>Composición</legend><p class="ayuda">Privada. El costo es informativo: no cambia el precio ni descuenta materiales.</p><div id="composicion"></div><p><button type="button" class="enlace" data-linea>Agregar componente</button></p><p class="total"><span>Costo de los componentes</span><b id="costo"></b></p></fieldset>
      <fieldset><legend>En la web</legend><label class="campo"><span>Disponibilidad</span><select name="disponibilidad"><option value="">No mostrar</option>${opciones(Object.entries(W.DISPONIBILIDAD), v.disponibilidad)}</select><small>Es informativa: no se calcula con las existencias.</small></label><label class="casilla"><input type="checkbox" name="destacada"${v.destacada ? ' checked' : ''}><span>Destacar en el inicio<small>El inicio muestra las tres primeras destacadas.</small></span></label></fieldset></div>
      <aside class="lado" aria-label="Estado y vista rápida"><div class="muestra" id="muestra"></div><div id="estadoModelo"></div></aside></form>`;
    pintarTipo(); pintarFotos(); pintarComposicion(); refrescar(); if (borrador) sucio = true;
  }
  const guardado = () => (ed && datos.modelos.find((m) => m.id === ed.id)) || null;
  function leer() {
    const f = $('#editor'); if (!f) return null; const v = (n) => f.elements[n]?.value ?? '';
    return { id: ed.id, tipo: ed.tipo, nombre: v('nombre'), codigo: v('codigo'), categoriaId: v('categoriaId'), descripcion: v('descripcion'), etiquetas: v('etiquetas'), productoId: v('productoId'), precio: v('precio'), disponibilidad: v('disponibilidad'), destacada: f.elements.destacada.checked, fotos: ed.fotos,
      ficha: Object.fromEntries(A.FICHA.map(([k]) => [k, v('f-' + k)])), composicion: ed.composicion.map((l) => (l.otro ? { nombre: l.nombre, costo: l.costo, cantidad: l.cantidad, nota: l.nota } : { productoId: l.productoId, cantidad: l.cantidad, nota: l.nota })) };
  }
  function pintarTipo() { $$('[data-tipo]').forEach((e) => { e.hidden = e.dataset.tipo !== ed.tipo; }); $('[name=f-tipoJoyaOtro]').closest('.campo').hidden = $('[name=f-tipoJoya]').value !== 'otro'; }
  function pintarFotos() {
    $('#fotos').innerHTML = ed.fotos.map((f, i) => `<li>${img(f, `Foto ${i + 1}`)}<div class="acciones"><button type="button" class="cuadro" data-mover="-1" data-i="${i}" aria-label="Mover la foto ${i + 1} antes"${i ? '' : ' disabled'}>←</button><button type="button" class="cuadro" data-mover="1" data-i="${i}" aria-label="Mover la foto ${i + 1} después"${i < ed.fotos.length - 1 ? '' : ' disabled'}>→</button><button type="button" class="enlace" data-quitar-foto="${i}" aria-label="Quitar la foto ${i + 1}">Quitar</button></div><label class="campo"><span>${i ? 'Qué muestra' : 'Portada: qué muestra'}</span><input data-alt="${i}" value="${esc(f.alt)}" maxlength="160" placeholder="Para quien no ve la foto"></label></li>`).join('')
      + (ed.fotos.length < A.MAX_FOTOS ? '<li><label class="mas"><span>Agregar fotos</span><input type="file" id="archivoFotos" accept="image/*" multiple></label></li>' : '');
  }
  function pintarComposicion() {
    const ps = listaProductos();
    $('#composicion').innerHTML = ed.composicion.map((l, i) => `<div class="linea-c"><label class="campo"><span>Componente</span><select data-c="${i}" data-k="productoId"><option value="">Elegir</option>${opciones(ps, l.productoId)}${l.productoId && !ps.some(([id]) => id === l.productoId) ? `<option value="${esc(l.productoId)}" selected>Producto que ya no está</option>` : ''}<option value="+"${l.otro ? ' selected' : ''}>Otro material…</option></select></label><label class="campo"><span>Cantidad</span><input name="c${i}-cantidad" data-c="${i}" data-k="cantidad" inputmode="decimal" value="${esc(l.cantidad)}"></label><label class="campo"><span>Nota</span><input data-c="${i}" data-k="nota" maxlength="200" value="${esc(l.nota)}"></label><button type="button" class="cuadro" data-quitar-linea="${i}" aria-label="Quitar el componente ${i + 1}">Quitar</button>
      ${l.otro ? `<div class="otro"><label class="campo"><span>Material</span><input name="c${i}-nombre" data-c="${i}" data-k="nombre" maxlength="80" value="${esc(l.nombre)}"></label><label class="campo"><span>Costo por unidad</span><input name="c${i}-costo" data-c="${i}" data-k="costo" inputmode="numeric" value="${esc(l.costo)}"></label></div>` : `<div data-error="c${i}-nombre" class="ancho"></div>`}</div>`).join('');
  }
  /** Vista rápida, costo y botones según lo que hay escrito ahora. */
  function refrescar() {
    const f = leer(); const m = guardado(); const num = (x, fn) => { const n = fn(x); return Number.isNaN(n) ? null : n; };
    const v = A.vista({ ...f, precio: num(f.precio, A.dinero), composicion: f.composicion.map((l) => ({ ...l, cantidad: num(l.cantidad, A.medida) || 0, costo: num(l.costo, A.dinero) })) }, datos); const p = v.producto;
    $('#delProducto').innerHTML = ed.tipo === 'pieza' && p ? `<dl class="datos">${[['Precio', W.precio(v.precio)], ...A.FICHA.filter(([k]) => p.ficha[k]).map(([k, n]) => [n, k === 'tipoJoya' ? A.TIPOS_JOYA.find(([x]) => x === p.ficha[k])?.[1] : verNumero(p.ficha[k])])].map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl><p class="ayuda">El precio y las características se cambian en el producto, no aquí.</p>` : '';
    $('#costo').textContent = v.costo ? W.precio(v.costo) + (v.costoIncompleto ? ' (faltan costos)' : '') : 'Sin costos';
    $('#muestra').innerHTML = `${img(f.fotos[0], 'Portada')}<div><h2>${esc(f.nombre.trim() || 'Sin nombre')}</h2><p class="precio">${esc(W.precio(v.precio))}</p></div>`;
    const e = m ? m.estado : 'borrador'; const li = (l) => `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    $('#estadoModelo').innerHTML = `<div class="bloque"><p><span class="estado ${e}">${m ? A.ESTADOS[e] : 'Sin guardar'}</span></p>${v.falta.length ? `<div><b>${e === 'publicado' ? 'Le falta' : 'Para publicar falta'}</b>${li(v.falta)}</div>` : ''}${v.avisos.length ? `<div class="ayuda">${li(v.avisos)}</div>` : ''}
      ${e === 'publicado' ? '<button type="submit" class="boton">Guardar cambios</button><button type="button" class="boton linea" data-pasar="borrador">Pasar a borrador</button>' : e === 'archivado' ? '<button type="button" class="boton" data-pasar="borrador">Recuperar como borrador</button>' : '<button type="button" class="boton" data-pasar="publicado">Publicar</button><button type="submit" class="boton linea">Guardar borrador</button>'}
      ${m && e !== 'archivado' ? '<button type="button" class="enlace" data-pasar="archivado">Archivar</button>' : ''}<p class="ayuda" data-error="estado">${m ? (m.enlaceFijo ? `Enlace fijo: #joya-${esc(m.enlace)}` : `Enlace: #joya-${esc(m.enlace)}. Queda fijo al publicar.`) : 'El enlace se crea al guardar y queda fijo al publicar.'}</p></div>`;
  }
  async function guardarEditor(estado) {
    const antes = guardado(); const r = A.guardarModelo(datos, leer(), { nuevoId, ahora: ahora(), estado }); marcarError(r); if (!r.ok) return false;
    const e = r.modelo.estado; const cambio = !antes || antes.estado !== e;
    if (!(await aplicar(r.datos, !cambio ? 'Cambios guardados.' : { publicado: 'Publicado en tu catálogo.', borrador: antes ? 'Ahora es un borrador.' : 'Borrador guardado.', archivado: 'Archivado. Puedes recuperarlo cuando quieras.' }[e]))) return false;
    sucio = false; if (!antes) { actual = `#modelo-${r.modelo.id}`; history.replaceState(null, '', actual); } const y = scrollY; abrirEditor(r.modelo); scrollTo(0, y); return true;
  }
  /** Reduce la foto y la vuelve a crear: queda liviana y sin los datos ocultos del teléfono (como la ubicación). */
  async function prepararFoto(archivo) {
    const bmp = await createImageBitmap(archivo);
    const a = (lado) => { const k = Math.min(1, lado / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); const x = c.getContext('2d'); x.fillStyle = '#f8f1e2'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); const w = c.toDataURL('image/webp', 0.82); return w.startsWith('data:image/webp') ? w : c.toDataURL('image/jpeg', 0.82); };
    const r = { foto: a(1250), pequena: a(600), alt: '' }; bmp.close(); return r;
  }
  async function agregarFotos(archivos) {
    const destino = ed; let malas = 0; const caben = A.MAX_FOTOS - ed.fotos.length; avisar('Preparando las fotos…');
    for (const f of archivos.slice(0, caben)) { try { const x = await prepararFoto(f); if (ed !== destino) return; ed.fotos.push(x); sucio = true; } catch (_) { malas++; } }
    if (ed !== destino || !$('#fotos')) return; pintarFotos(); refrescar();
    avisar([malas ? `No pudimos abrir ${malas === 1 ? 'una foto' : malas + ' fotos'}: usa JPG, PNG o WebP.` : 'Fotos listas. Falta guardar.', archivos.length > caben ? `Solo caben ${A.MAX_FOTOS}.` : ''].join(' '));
  }

  // ---------- Categorías
  function pintarCategorias() {
    const cs = A.ordenadas(datos.categorias); const activas = cs.filter((c) => c.activo !== false); const cuantos = (c) => datos.modelos.filter((m) => m.categoriaId === c.id && m.estado !== 'archivado').length;
    const faltan = A.CATEGORIAS_SUGERIDAS.filter((n) => !cs.some((c) => W.plano(c.nombre) === W.plano(n)));
    main.innerHTML = `<div class="cabeza"><h1 tabindex="-1">Categorías</h1></div><p class="guia">Se muestran en la web en este orden. Las que no tienen joyas publicadas no aparecen.</p><br><ul class="categorias">${cs.map((c) => { const i = activas.indexOf(c); return `<li><form class="campo" data-categoria="${esc(c.id)}"><label class="campo"><span>${cuantos(c) === 1 ? '1 modelo' : cuantos(c) + ' modelos'}${i < 0 ? ', archivada' : ''}</span><input name="nombre" value="${esc(c.nombre)}" maxlength="40" aria-label="Nombre de la categoría ${esc(c.nombre)}"></label></form><button type="button" class="cuadro" data-subir="${esc(c.id)}" data-paso="-1" aria-label="Subir ${esc(c.nombre)}"${i > 0 ? '' : ' disabled'}>↑</button><button type="button" class="cuadro" data-subir="${esc(c.id)}" data-paso="1" aria-label="Bajar ${esc(c.nombre)}"${i >= 0 && i < activas.length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="enlace" data-renombrar="${esc(c.id)}">Guardar nombre</button><button type="button" class="enlace" data-activar="${esc(c.id)}" data-valor="${i < 0 ? 1 : ''}">${i < 0 ? 'Recuperar' : 'Archivar'}</button></li>`; }).join('')}
      <li><form class="campo" data-categoria=""><label class="campo"><span>Nueva categoría</span><input name="nombre" maxlength="40"></label></form><button type="button" class="boton" data-renombrar="">Agregar</button></li></ul>${faltan.length ? `<p><button type="button" class="enlace" data-sugeridas>Agregar las sugeridas: ${esc(faltan.join(', '))}</button></p>` : ''}`;
  }
  async function guardarCategoria(id) { const f = $(`form[data-categoria="${CSS.escape(id)}"]`); const r = A.guardarCategoria(datos, { id, nombre: f.elements.nombre.value }, nuevoId); marcarError(r, f); if (r.ok && await aplicar(r.datos, id ? 'Nombre guardado.' : 'Categoría agregada.')) { pintarCategorias(); $(`form[data-categoria="${CSS.escape(id)}"] input`).focus(); } }

  // ---------- Datos comerciales
  function pintarComercial() {
    const c = { ...A.CONFIG, ...datos.config };
    main.innerHTML = `<div class="cabeza"><h1 tabindex="-1">Datos comerciales</h1></div><p class="guia">Son públicos: aparecen en la web. Lo que dejes vacío no se muestra.</p><br><form id="comercial" novalidate><div class="rejilla">${campo('whatsapp', 'WhatsApp', c.whatsapp, 'inputmode="tel" placeholder="57 300 000 0000"', 'Con indicativo del país. Aquí llegarán los mensajes.')}${campo('correo', 'Correo', c.correo, 'inputmode="email"')}${campo('instagram', 'Instagram', c.instagram, 'placeholder="usuario"')}${campo('direccion', 'Dirección', c.direccion)}${campo('horario', 'Horario', c.horario)}${campo('sitio', 'Dirección de la web', c.sitio, 'inputmode="url" placeholder="https://"', 'Cuando exista, los mensajes llevarán el enlace de cada joya.')}</div><br><label class="casilla"><input type="checkbox" name="mostrarPrecios"${c.mostrarPrecios !== false ? ' checked' : ''}><span>Mostrar precios en la web<small>Si lo quitas, todas dirán «Consultar precio». Los precios no se borran.</small></span></label><br><h2>Condiciones</h2><p class="ayuda">Escribe solo lo que Orisma cumple. Lo vacío no aparece en la página Condiciones.</p><br><div class="rejilla">${W.CONDICIONES.map(([k, n]) => `<label class="campo"><span>${n}</span><textarea name="c-${k}" rows="4" maxlength="2000">${esc(c.condiciones?.[k])}</textarea></label>`).join('')}</div><br><button type="submit" class="boton">Guardar</button></form>`;
  }

  async function guardarComercial() {
    const f = $('#comercial'); const v = Object.fromEntries(new FormData(f)); const r = A.guardarConfig(datos, { ...v, condiciones: Object.fromEntries(W.CONDICIONES.map(([k]) => [k, v['c-' + k]])), mostrarPrecios: f.elements.mostrarPrecios.checked }); marcarError(r);
    if (!r.ok || !(await aplicar(r.datos, 'Datos guardados.'))) return false; sucio = false; pintarComercial(); $('h1').focus({ preventScroll: true }); return true;
  }

  // ---------- Copias
  function pintarCopias() {
    const n = datos.modelos.length; const archivo = (id, t, clase = '') => `<label class="boton ${clase} archivo">${t}<input type="file" id="${id}" accept=".json,application/json"></label>`;
    main.innerHTML = `<div class="cabeza"><h1 tabindex="-1">Copias</h1></div><p class="guia">Este trabajo se guarda solo en este navegador. Descarga una copia con frecuencia: si borras los datos del navegador, se pierde.</p><br><div class="bloques">
      <section class="bloque"><h2>Copia de seguridad</h2><p>Todo tu trabajo: ${n === 1 ? '1 modelo' : n + ' modelos'}, fotos, costos y datos comerciales. Es privada, no la compartas.</p><div class="acciones"><button type="button" class="boton" data-bajar="copia">Descargar copia</button>${archivo('subirCopia', 'Restaurar una copia', 'linea')}</div><div data-error="copia"></div></section>
      <section class="bloque"><h2>Traer de Orisma</h2><p>Carga un respaldo sin frase. Trae productos, categorías y modelos nuevos como borradores a «Mi catálogo». No cambia lo que ya editaste ni toca la app.</p>${archivo('subirOrisma', 'Cargar respaldo')}<p class="ayuda">Es una ayuda temporal; la conexión definitiva se hará en la integración.</p><div data-error="orisma"></div></section>
      ${espacio === 'demo' ? '<section class="bloque"><h2>Demostración</h2><p>Vuelve a los ejemplos originales. No afecta «Mi catálogo».</p><button type="button" class="boton linea" data-reiniciar>Reiniciar demostración</button></section>' : ''}</div>`;
  }
  async function bajar(nombre, objeto) {
    const texto = objeto instanceof Blob ? objeto : JSON.stringify(objeto);
    try {
      if (window.claude?.use) { const d = await window.claude.use('downloads'); if (!d) throw new Error('sin descargas'); await d.save({ filename: nombre, data: texto }); }
      else { const u = URL.createObjectURL(new Blob([texto], { type: 'application/json' })); const a = document.createElement('a'); a.href = u; a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
      avisar('Descarga preparada.'); return true;
    } catch (_) { avisar('No se descargó el archivo.'); return false; }
  }
  async function subirCopia(f) {
    const r = A.leerCopia(await f.text()); marcarError(r); if (!r.ok) return;
    if (await preguntar('Restaurar esta copia', `Tiene ${r.datos.modelos.length} modelos. Reemplaza todo lo que hay ahora en ${espacio === 'demo' ? 'la demostración' : '«Mi catálogo»'}.`, [['si', 'Reemplazar'], ['', 'Cancelar']]) && await aplicar(r.datos, 'Copia restaurada.')) pintarCopias();
  }
  async function subirOrisma(f) {
    const texto = await f.text(); let base; try { base = espacio === 'real' ? { rev, datos } : (await almacen.leer('real')) || { rev: 0, datos: A.vacio() }; } catch (_) { avisar(NO_GUARDO); return; }
    const r = A.traerDeOrisma(base.datos, texto, ahora()); marcarError(r); if (!r.ok) return; const s = r.resumen;
    const partes = [`${s.productos} productos`, `${s.nuevos} modelos nuevos`, s.yaEstaban ? `${s.yaEstaban} ya estaban y no cambian` : '', s.omitidos.length ? `${s.omitidos.length} no se pueden traer (${s.omitidos.slice(0, 3).join(' ')})` : ''].filter(Boolean).join(', ');
    if (!(await preguntar('Traer a «Mi catálogo»', partes + '.', [['si', 'Traer'], ['', 'Cancelar']]))) return;
    try { const nueva = await almacen.guardar('real', r.datos, base.rev); ponerEspacio('real'); datos = r.datos; rev = nueva; filtro = { texto: '', estado: 'borrador' }; avisar('Listo. Los modelos nuevos están en borradores.'); pintarEspacio(); if (location.hash === '#modelos') ir(); else location.hash = 'modelos'; } catch (_) { avisar(NO_GUARDO); }
  }

  // ---------- Publicar: paquete completo de la web
  function pintarPublicar() {
    const p = A.publicar(datos, { demostracion: espacio === 'demo' }); const d = A.diferencia(p, datos.ultima); const c = p.config; const n = p.joyas.length;
    const falta = [!c.whatsapp && 'WhatsApp: el cliente tendrá que copiar el mensaje.', !c.sitio && 'Dirección de la web: al compartir una joya no saldrá su foto, y Google no la mostrará.', !(c.correo || c.direccion || c.instagram) && 'Otro dato de contacto.', !Object.keys(c.condiciones).length && 'Condiciones: garantía, cambios, envíos.'].filter(Boolean);
    const li = (l) => `<ul class="puntos">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`; const bloque = (t, l) => (l.length ? `<h3>${t} (${l.length})</h3>${li(l)}` : '');
    main.innerHTML = `<div class="cabeza"><h1 tabindex="-1">Publicar</h1></div><p class="guia">Prepara un archivo ZIP con la web completa para subirla a tu alojamiento. Nada llega a internet desde aquí.</p><br><div class="bloques">
      <section class="bloque"><h2>${datos.ultima ? 'Qué cambia' : 'Primera publicación'}</h2><p>${n === 1 ? '1 joya' : n + ' joyas'} en total.${datos.ultima ? ` Último paquete: ${new Date(datos.ultima.fecha).toLocaleDateString('es-CO', { dateStyle: 'long' })}.` : ''}</p>${datos.ultima ? bloque('Nuevas', d.nuevas.map((j) => j.nombre)) + bloque('Salen de la web', d.retiradas.map((j) => j.nombre)) + bloque('Precios que cambian', d.precios.map((x) => `${x.nombre}: ${W.precio(x.antes)} → ${W.precio(x.ahora)}`)) || '<p class="ayuda">Mismas joyas y precios. Pueden cambiar textos, fotos o datos comerciales.</p>' : ''}</section>
      <section class="bloque"><h2>Antes de publicar</h2>${falta.length ? `<p>Falta completar:</p>${li(falta)}<a class="enlace" href="#comercial">Ir a datos comerciales</a>` : '<p>Los datos comerciales están completos.</p>'}${espacio === 'demo' ? '<p class="error">Estás en la demostración. El paquete sirve para probar; los buscadores no lo mostrarán.</p>' : ''}</section>
      <section class="bloque"><h2>Paquete</h2><p>Incluye solo lo público. Sin costos, composición, inventario, borradores ni esta administración.</p><button type="button" class="boton" data-paquete${n ? '' : ' disabled'}>Descargar paquete</button>${n ? '' : '<p class="error">Publica al menos una joya.</p>'}</section></div>`;
  }
  async function descargarPaquete(b) {
    const p = A.publicar(datos, { demostracion: espacio === 'demo' }); const d = A.diferencia(p, datos.ultima); const enEspacio = espacio;
    if (d.riesgo && !(await preguntar('Saldrán muchas joyas de la web', `${d.retiradas.length} de ${datos.ultima.joyas.length} joyas dejarán de verse. ¿Es lo que quieres?`, [['si', 'Continuar'], ['', 'Cancelar']]))) return;
    b.disabled = true; b.textContent = 'Preparando…';
    try {
      const zip = await window.OrismaAdmin.paquete.armar(p, BASE);
      if (await bajar(`orisma-web-${enEspacio === 'demo' ? 'demo-' : ''}${new Date().toLocaleDateString('sv')}.zip`, zip) && espacio === enEspacio) await aplicar({ ...datos, ultima: A.huella(p, ahora()) });
    } catch (_) { avisar('No se pudo preparar el paquete. Abre la administración desde un servidor e inténtalo otra vez.'); }
    if (location.hash === '#publicar') pintarPublicar();
  }

  // ---------- Vista previa de la web
  let pedida = false;
  window.OrismaVistaPrevia = () => { pedida = true; return A.publicar(datos, { demostracion: espacio === 'demo', conBorradores }); };
  function pintarVista() {
    main.innerHTML = `<div class="cabeza"><h1 tabindex="-1">Ver la web</h1><div class="acciones"><label class="casilla"><input type="checkbox" id="conBorradores"${conBorradores ? ' checked' : ''}><span>Incluir borradores</span></label><div class="pestanas" role="group" aria-label="Tamaño"><button type="button" class="filtro" data-ancho="" aria-pressed="${!celular}">Computador</button><button type="button" class="filtro" data-ancho="1" aria-pressed="${celular}">Celular</button></div></div></div><p class="ayuda" id="vistaNota" role="status">Así se verá con lo que tienes guardado ahora.</p><br><iframe class="marco${celular ? ' celular' : ''}" title="Vista previa de la web" src="${BASE}index.html"></iframe>`;
    pedida = false; $('iframe').addEventListener('load', () => setTimeout(() => { if (!pedida && $('#vistaNota')) { $('#vistaNota').textContent = 'Aquí no se pueden leer tus datos: lo que ves es la demostración. Abre la administración desde un servidor, no como archivo suelto.'; } }, 600));
  }

  // ---------- Espacios y rutas
  function ponerEspacio(e) { espacio = e; try { localStorage.setItem('orisma-web-admin:espacio', e); } catch (_) { /* sin almacenamiento */ } }
  function pintarEspacio() { $('#espacio').innerHTML = espacio === 'demo' ? '<span><b>Demostración.</b> Piezas y costos inventados.</span><button type="button" class="enlace" data-espacio="real">Ir a Mi catálogo</button>' : '<span><b>Mi catálogo.</b> Guardado solo en este navegador.</span><button type="button" class="enlace" data-espacio="demo">Ir a la demostración</button>'; }
  async function cargar() {
    try { let e = await almacen.leer(espacio); if (!e) { const d = espacio === 'demo' ? demo() : A.vacio(); e = { datos: d, rev: await almacen.guardar(espacio, d, 0) }; } datos = e.datos; rev = e.rev; }
    catch (_) { datos = null; main.innerHTML = '<div class="vacia"><h1>No pudimos abrir tus datos</h1><p>Este navegador no permite guardar aquí. Prueba sin modo privado o con otro navegador.</p></div>'; return; }
    pintarEspacio(); ir(true);
  }
  async function puedeSalir() {
    if (!sucio) return true; const r = await preguntar('Tienes cambios sin guardar', '¿Qué hacemos con ellos?', [['guardar', 'Guardar'], ['descartar', 'Descartar'], ['', 'Seguir editando']]);
    if (r === 'guardar') return ed ? guardarEditor() : guardarComercial(); if (r === 'descartar') { sucio = false; return true; } return false;
  }
  let preguntando = false;
  async function alCambiarRuta() {
    if (!datos || location.hash === actual) return; if (location.hash === '#contenido') { history.replaceState(null, '', actual); return; } if (preguntando) return;
    if (sucio) { const destino = location.hash; preguntando = true; history.replaceState(null, '', actual); const si = await puedeSalir(); preguntando = false; if (si) location.hash = destino; return; }
    ir();
  }
  function ir(primera) {
    const h = location.hash.slice(1) || 'modelos'; actual = location.hash; ed = null; sucio = false; const m = h.startsWith('modelo-') ? datos.modelos.find((x) => x.id === h.slice(7)) : null;
    const v = { modelos: pintarModelos, nuevo: () => abrirEditor(null), categorias: pintarCategorias, comercial: pintarComercial, copias: pintarCopias, publicar: pintarPublicar, 'ver-web': pintarVista }; const vista = Object.hasOwn(v, h) ? h : 'modelos';
    if (m) abrirEditor(m); else v[vista]();
    if (primera === true && caliente?.data?.ed && caliente.data.hash === actual && (m || h === 'nuevo')) { abrirEditor(m, caliente.data.ed); refrescar(); }
    $$('.barra nav a').forEach((a) => { if (a.getAttribute('href') === '#' + (m || h === 'nuevo' ? 'modelos' : vista)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = `${$('h1')?.textContent || 'Modelos'} | Administración Orisma Web`; if (!primera) { scrollTo(0, 0); $('h1')?.focus({ preventScroll: true }); }
  }

  // ---------- Eventos
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !datos || b.closest('dialog')) return; const d = b.dataset;
    if ('estado' in d) { filtro.estado = d.estado; pintarLista(); $(`[data-estado="${d.estado}"]`).focus(); }
    else if (d.recuperar) { const r = A.cambiarEstado(datos, d.recuperar, 'borrador', ahora()); if (!r.ok) avisar(`${r.mensaje} Ábrelo para corregirlo.`); else if (await aplicar(r.datos, 'Recuperado como borrador.')) pintarLista(); }
    else if (d.pasar) { if (d.pasar !== 'archivado' || await preguntar('Archivar este modelo', 'Deja de verse en la web. No se borra: lo encuentras en Archivados.', [['si', 'Archivar'], ['', 'Cancelar']])) guardarEditor(d.pasar); }
    else if (d.mover) { const i = Number(d.i); const j = i + Number(d.mover); [ed.fotos[i], ed.fotos[j]] = [ed.fotos[j], ed.fotos[i]]; sucio = true; pintarFotos(); refrescar(); ($(`[data-i="${j}"][data-mover="${d.mover}"]:not([disabled])`) || $(`[data-i="${j}"]:not([disabled])`)).focus(); }
    else if (d.quitarFoto) { ed.fotos.splice(Number(d.quitarFoto), 1); sucio = true; pintarFotos(); refrescar(); $('#archivoFotos')?.focus(); }
    else if ('linea' in d) { ed.composicion.push({ productoId: '', cantidad: '1', nota: '' }); sucio = true; pintarComposicion(); refrescar(); $$('[data-k=productoId]').at(-1).focus(); }
    else if (d.quitarLinea) { ed.composicion.splice(Number(d.quitarLinea), 1); sucio = true; pintarComposicion(); refrescar(); $('[data-linea]').focus(); }
    else if (d.subir) { if (await aplicar(A.moverCategoria(datos, d.subir, Number(d.paso)))) { pintarCategorias(); ($(`[data-subir="${CSS.escape(d.subir)}"][data-paso="${d.paso}"]:not([disabled])`) || $(`[data-subir="${CSS.escape(d.subir)}"]:not([disabled])`))?.focus(); } }
    else if ('renombrar' in d) guardarCategoria(d.renombrar);
    else if (d.activar) {
      const n = datos.modelos.filter((m) => m.categoriaId === d.activar && m.estado === 'publicado').length;
      if (!d.valor && n && !(await preguntar('Archivar esta categoría', `${n === 1 ? 'Una joya publicada quedará' : n + ' joyas publicadas quedarán'} visible${n === 1 ? '' : 's'} en la web, pero sin categoría, hasta que elijas otra.`, [['si', 'Archivar'], ['', 'Cancelar']]))) return;
      if (await aplicar(A.activarCategoria(datos, d.activar, !!d.valor), d.valor ? 'Categoría recuperada.' : 'Categoría archivada.')) pintarCategorias();
    } else if ('sugeridas' in d) { let x = datos; for (const nombre of A.CATEGORIAS_SUGERIDAS) { const r = A.guardarCategoria(x, { nombre }, nuevoId); if (r.ok) x = r.datos; } const editando = $('#editor'); const antes = sucio;
      if (await aplicar(x, 'Categorías agregadas.')) {
        // En el formulario solo se llena la lista: lo escrito no se toca.
        if (editando) { const s = $('[name=categoriaId]'); s.insertAdjacentHTML('beforeend', opciones(A.ordenadas(datos.categorias).map((c) => [c.id, c.nombre]), '')); $('small', s.parentElement)?.remove(); b.parentElement.remove(); sucio = antes; s.focus(); } else if (location.hash === '#categorias') pintarCategorias(); else pintarModelos();
      } }
    else if (d.bajar) { const dia = new Date().toLocaleDateString('sv'); if (d.bajar === 'copia') bajar(`orisma-web-copia-${espacio}-${dia}.json`, { tipo: 'orisma-web-copia', fecha: ahora(), datos }); }
    else if ('paquete' in d) descargarPaquete(b);
    else if ('reiniciar' in d) { if (await preguntar('Reiniciar la demostración', 'Se pierden los cambios que hiciste en los ejemplos.', [['si', 'Reiniciar'], ['', 'Cancelar']]) && await aplicar(demo(), 'Demostración reiniciada.')) pintarCopias(); }
    else if (d.espacio) { if (await puedeSalir()) { ponerEspacio(d.espacio); filtro = { texto: '', estado: d.espacio === 'demo' ? 'publicado' : '' }; if (/^#modelo-/.test(location.hash)) history.replaceState(null, '', '#modelos'); await cargar(); $('[data-espacio]')?.focus(); } }
    else if ('ancho' in d) { celular = !!d.ancho; $('.marco').classList.toggle('celular', celular); $$('[data-ancho]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }
  });
  main.addEventListener('input', (e) => {
    const x = e.target; if (x.hasAttribute('aria-invalid')) marcarError(null);
    if (x.id === 'buscar') { filtro.texto = x.value; pintarLista(); return; } if (!ed || !x.closest('#editor') || x.type === 'file') { if (x.closest('#comercial')) sucio = true; return; } sucio = true;
    if (x.dataset.alt) ed.fotos[x.dataset.alt] = { ...ed.fotos[x.dataset.alt], alt: x.value };
    else if (x.dataset.c && x.dataset.k !== 'productoId') ed.composicion[x.dataset.c][x.dataset.k] = x.value;
    refrescar();
  });
  main.addEventListener('change', async (e) => {
    const x = e.target; const f = x.type === 'file' ? [...x.files] : [];
    if (f.length) { x.value = ''; try { if (x.id === 'archivoFotos') await agregarFotos(f); if (x.id === 'subirCopia') await subirCopia(f[0]); if (x.id === 'subirOrisma') await subirOrisma(f[0]); } catch (_) { avisar('No pudimos leer ese archivo.'); } return; }
    if (x.id === 'conBorradores') { conBorradores = x.checked; pintarVista(); $('#conBorradores').focus(); return; }
    if (!ed) return;
    if (x.name === 'f-tipoJoya') pintarTipo();
    if (x.name === 'tipo') { ed.tipo = x.value; pintarTipo(); refrescar(); }
    if (x.dataset.k === 'productoId') { const l = ed.composicion[x.dataset.c]; l.otro = x.value === '+'; l.productoId = l.otro ? '' : x.value; pintarComposicion(); refrescar(); $(`[data-c="${x.dataset.c}"][data-k="${l.otro ? 'nombre' : 'cantidad'}"]`).focus(); }
    // Al elegir el producto se propone su nombre, solo si aún no hay uno escrito.
    if (x.name === 'productoId') { const p = datos.productos.find((y) => y.id === x.value); const n = $('[name=nombre]'); if (p && !n.value.trim()) n.value = p.nombre; refrescar(); }
  });
  main.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; if (f.id === 'editor') guardarEditor();
    else if (f.id === 'comercial') guardarComercial();
    else if (f.dataset.categoria !== undefined) guardarCategoria(f.dataset.categoria);
  });
  addEventListener('hashchange', alCambiarRuta);
  addEventListener('beforeunload', (e) => { if (sucio) e.preventDefault(); });

  // Si la página se recarga por una versión nueva, conserva lo que se estaba editando.
  const caliente = window.claude?.hot; caliente?.snapshot?.(() => (sucio && ed ? { hash: actual, ed: leer() } : null));
  cargar();
}

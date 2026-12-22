// Reglas de la administración. Funciones puras: reciben los datos y devuelven otros nuevos; no guardan ni pintan nada.
//
// Un MODELO usa la misma forma que el catálogo de Orisma (id, tipo, nombre, codigo, categoriaId, etiquetas, descripcion,
// fotos, productoId | composicion + precio + ficha) y le suma lo propio de la web (enlace, estado, disponibilidad, destacada).
//  - «pieza»: apunta a un producto. Precio y características se leen SIEMPRE del producto; aquí no se copian.
//  - «fabricado»: precio, características y composición propios. El costo es informativo y no descuenta nada.
{
  const R = window.Orisma.reglas; const { slug, plano, precioValido, fotoSegura } = R;
  const t = (x) => (x === undefined || x === null ? '' : String(x)).trim();
  const lista = (x) => (Array.isArray(x) ? x : []);
  const mal = (campo, mensaje) => ({ ok: false, campo, mensaje });
  const MAX_FOTOS = 8;
  const ESTADOS = { borrador: 'Borrador', publicado: 'Publicado', archivado: 'Archivado' };
  const TIPOS = { pieza: 'Pieza del inventario', fabricado: 'Modelo fabricado' };
  const TIPOS_JOYA = [['cadena', 'Cadena'], ['anillo', 'Anillo'], ['pulsera', 'Pulsera'], ['aretes', 'Aretes'], ['dije', 'Dije'], ['esclava', 'Esclava'], ['tobillera', 'Tobillera'], ['balines', 'Balines'], ['otro', 'Otro']];
  // Características: clave de Orisma, rótulo, tipo y clave del contrato público (sin ella, no sale de aquí).
  const FICHA = [['tipoJoya', 'Tipo de joya', 'tipo'], ['tipoJoyaOtro', '¿Qué tipo de joya?', 'texto'], ['material', 'Material', 'texto', 'material'], ['colorMetal', 'Color del metal', 'texto', 'color'],
    ['quilatajeDeclarado', 'Quilataje declarado', 'texto'], ['quilatajeVerificado', 'Quilataje verificado', 'texto', 'quilataje'], ['leyDeclarada', 'Ley declarada', 'texto'], ['leyVerificada', 'Ley verificada', 'texto', 'ley'],
    ['peso', 'Peso (g)', 'numero', 'peso'], ['longitud', 'Largo (cm)', 'numero', 'largo'], ['talla', 'Talla', 'texto', 'talla'], ['anchoMm', 'Ancho (mm)', 'numero', 'ancho'], ['altoMm', 'Alto (mm)', 'numero', 'alto'], ['diametroMm', 'Diámetro (mm)', 'numero', 'diametro'],
    ['tejido', 'Tejido o diseño', 'texto', 'tejido'], ['broche', 'Broche', 'texto', 'broche'], ['piedras', 'Piedras', 'texto', 'piedras'], ['observacionesTecnicas', 'Observaciones internas', 'texto']];
  const CATEGORIAS_SUGERIDAS = ['Pulseras', 'Cadenas', 'Anillos', 'Aretes', 'Dijes', 'Conjuntos'];
  const CONFIG = { whatsapp: '', sitio: '', correo: '', direccion: '', horario: '', instagram: '', condiciones: {}, mostrarPrecios: true };

  /** «1.980.000», «$ 1980000» → 1980000. Vacío → null. Lo dudoso → NaN (nunca se adivina). */
  function dinero(x) {
    const s = t(x).replace(/[\s$]|COP/gi, ''); if (!s) return null;
    return /^\d+$/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : NaN;
  }
  /** «2,9» o «2.9» → 2.9. Vacío → null. */
  const medida = (x) => { const s = t(x).replace(',', '.'); return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
  const vacio = () => ({ esquema: 1, modelos: [], categorias: [], productos: [], config: { ...CONFIG } });
  const cambiar = (l, x) => (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [...l, x]);

  // ---------- Categorías
  const ordenadas = (cs) => cs.slice().sort((a, b) => (a.activo === false) - (b.activo === false) || (a.orden || 0) - (b.orden || 0) || a.nombre.localeCompare(b.nombre, 'es'));
  function guardarCategoria(datos, { id, nombre }, nuevoId) {
    const n = t(nombre); const antes = datos.categorias.find((c) => c.id === id);
    if (!n) return mal('nombre', 'Escribe el nombre de la categoría.');
    if (n.length > 40) return mal('nombre', 'Usa máximo 40 letras.');
    if (!slug(n)) return mal('nombre', 'Usa letras o números.');
    const otra = datos.categorias.find((c) => c.id !== id && plano(c.nombre) === plano(n));
    if (otra) return mal('nombre', otra.activo === false ? 'Ya existe, archivada: recupérala.' : 'Ya hay una categoría con ese nombre.');
    const c = antes ? { ...antes, nombre: n } : { id: nuevoId(), nombre: n, orden: datos.categorias.reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1, activo: true };
    return { ok: true, datos: { ...datos, categorias: cambiar(datos.categorias, c) } };
  }
  function moverCategoria(datos, id, paso) {
    const l = ordenadas(datos.categorias); const i = l.findIndex((c) => c.id === id); const j = i + paso;
    if (i < 0 || !l[j] || l[i].activo === false || l[j].activo === false) return datos;
    [l[i], l[j]] = [l[j], l[i]]; return { ...datos, categorias: l.map((c, n) => ({ ...c, orden: n + 1 })) };
  }
  const activarCategoria = (datos, id, activo) => ({ ...datos, categorias: datos.categorias.map((c) => (c.id === id ? { ...c, activo } : c)) });

  // ---------- Lo que se sabe de un modelo hoy
  function vista(m, datos) {
    const producto = m.tipo === 'pieza' ? datos.productos.find((p) => p.id === m.productoId) || null : null;
    const ficha = (m.tipo === 'pieza' ? producto && producto.ficha : m.ficha) || {};
    const categoria = datos.categorias.find((c) => c.id === m.categoriaId) || null;
    const lineas = lista(m.composicion).map((l) => {
      const p = l.productoId ? datos.productos.find((x) => x.id === l.productoId) : null;
      const costo = l.productoId ? precioValido(p && p.costo) : precioValido(l.costo);
      return { ...l, nombre: l.productoId ? (p ? p.nombre : 'Producto que ya no está') : l.nombre, falta: !!l.productoId && !p, subtotal: costo === null ? null : costo * l.cantidad };
    });
    const falta = []; const avisos = [];
    if (m.tipo === 'pieza' && !producto) falta.push(m.productoId ? 'El producto vinculado ya no está en el inventario' : 'Elegir el producto del inventario');
    if (!t(m.nombre)) falta.push('Nombre');
    if (!categoria || categoria.activo === false) falta.push(categoria ? 'Una categoría activa' : 'Categoría');
    if (!lista(m.fotos).length) falta.push('Al menos una foto');
    const precio = precioValido(producto ? producto.precio : m.tipo === 'fabricado' ? m.precio : null);
    if (precio === null) avisos.push('Sin precio: la web dirá «Consultar precio».');
    if ((ficha.leyDeclarada && !ficha.leyVerificada) || (ficha.quilatajeDeclarado && !ficha.quilatajeVerificado)) avisos.push('La ley o el quilataje están declarados, pero no verificados: no saldrán en la web.');
    if (lineas.some((l) => l.falta)) avisos.push('Un componente ya no está en el inventario.');
    return { producto, ficha, categoria, precio, lineas, costo: lineas.reduce((s, l) => s + (l.subtotal || 0), 0), costoIncompleto: lineas.some((l) => l.subtotal === null), falta, avisos };
  }

  // ---------- Guardar un modelo
  function leerFicha(f) {
    const r = {};
    for (const [k, , tipo] of FICHA) {
      const v = t(f && f[k]); if (!v) continue;
      if (tipo === 'numero') { const n = medida(v); if (!(n > 0)) return mal('f-' + k, 'Escribe un número mayor que 0 o déjalo vacío.'); r[k] = n; }
      else if (tipo === 'tipo') { if (!TIPOS_JOYA.some(([x]) => x === v)) return mal('f-' + k, 'Elige un tipo de la lista.'); r[k] = v; } else r[k] = v.slice(0, 300);
    }
    if (r.tipoJoya !== 'otro') delete r.tipoJoyaOtro;
    return { ok: true, ficha: r };
  }
  function enlaceLibre(datos, id, nombre) {
    const usados = new Set(datos.modelos.filter((m) => m.id !== id).map((m) => m.enlace)); const base = slug(nombre) || slug(id); let e = base;
    for (let n = 2; usados.has(e); n++) e = `${base}-${n}`;
    return e;
  }
  /** Crea o edita. `estado` pide además un cambio de estado; publicar exige que no falte nada. */
  function guardarModelo(datos, f, { nuevoId, ahora, estado }) {
    const antes = datos.modelos.find((m) => m.id === f.id) || null; const tipo = antes ? antes.tipo : f.tipo;
    if (!Object.hasOwn(TIPOS, t(tipo))) return mal('tipo', 'Elige el tipo de modelo.');
    const nombre = t(f.nombre); if (!nombre) return mal('nombre', 'Escribe el nombre comercial.');
    if (nombre.length > 80) return mal('nombre', 'Usa máximo 80 letras.');
    const codigo = t(f.codigo); const otros = datos.modelos.filter((m) => m !== antes);
    if (codigo && otros.some((m) => plano(m.codigo) === plano(codigo))) return mal('codigo', 'Otro modelo ya tiene esa referencia.');
    const categoriaId = t(f.categoriaId); if (categoriaId && !datos.categorias.some((c) => c.id === categoriaId)) return mal('categoriaId', 'Elige una categoría de la lista.');
    const fotos = lista(f.fotos).filter((x) => x && fotoSegura(t(x.foto))).map((x) => ({ foto: x.foto, pequena: fotoSegura(t(x.pequena)), alt: t(x.alt).slice(0, 160) }));
    if (fotos.length > MAX_FOTOS) return mal('fotos', `Máximo ${MAX_FOTOS} fotos por modelo.`);
    const id = antes ? antes.id : nuevoId();
    const m = { id, tipo, nombre, codigo, categoriaId, descripcion: t(f.descripcion).slice(0, 2000), etiquetas: [...new Map(t(lista(f.etiquetas).join(',') || f.etiquetas).split(',').map(t).filter(Boolean).map((e) => [plano(e), e.slice(0, 30)])).values()].slice(0, 15), fotos,
      estado: antes ? antes.estado : 'borrador', enlace: antes && antes.enlaceFijo ? antes.enlace : enlaceLibre(datos, id, nombre), enlaceFijo: !!(antes && antes.enlaceFijo),
      disponibilidad: Object.hasOwn(R.DISPONIBILIDAD, t(f.disponibilidad)) ? f.disponibilidad : '', destacada: !!f.destacada, actualizado: ahora };
    if (tipo === 'pieza') {
      m.productoId = t(f.productoId); if (!m.productoId) return mal('productoId', 'Elige el producto del inventario.');
      if (!datos.productos.some((p) => p.id === m.productoId) && !(antes && antes.productoId === m.productoId)) return mal('productoId', 'Ese producto ya no está en el inventario.');
      const otro = otros.find((x) => x.tipo === 'pieza' && x.productoId === m.productoId); if (otro) return mal('productoId', `Ese producto ya tiene un modelo: «${otro.nombre}»${otro.estado === 'archivado' ? ', archivado' : ''}.`);
    } else {
      const p = dinero(f.precio); if (p !== null && !(p > 0)) return mal('precio', p === 0 ? 'Déjalo vacío para mostrar «Consultar precio».' : 'Escribe solo pesos, por ejemplo 1.980.000.');
      m.precio = p; const r = leerFicha(f.ficha); if (!r.ok) return r; m.ficha = r.ficha; m.composicion = []; const vistos = new Set();
      for (const [i, l] of lista(f.composicion).entries()) {
        if (!l || !(t(l.productoId) || t(l.nombre) || t(l.cantidad) || t(l.nota) || t(l.costo))) continue;
        const productoId = t(l.productoId); const clave = productoId || 'n:' + plano(l.nombre);
        if (!productoId && !t(l.nombre)) return mal(`c${i}-nombre`, 'Escribe el material o elige un producto.');
        if (vistos.has(clave)) return mal(`c${i}-cantidad`, 'Está repetido: suma las cantidades en una sola línea.'); vistos.add(clave);
        const cantidad = medida(l.cantidad); if (!(cantidad > 0)) return mal(`c${i}-cantidad`, 'Escribe una cantidad mayor que 0.');
        const costo = dinero(l.costo); if (Number.isNaN(costo)) return mal(`c${i}-costo`, 'Escribe solo pesos, por ejemplo 45.000.');
        m.composicion.push(productoId ? { productoId, cantidad, nota: t(l.nota).slice(0, 200) } : { nombre: t(l.nombre).slice(0, 80), costo, cantidad, nota: t(l.nota).slice(0, 200) });
      }
    }
    if (estado) m.estado = Object.hasOwn(ESTADOS, estado) ? estado : 'borrador';
    const { falta } = vista(m, datos);
    if (m.estado === 'publicado') { if (falta.length) return mal('estado', `${antes && antes.estado === 'publicado' ? 'Está publicado y le falta' : 'Para publicar falta'}: ${falta.join(', ').toLowerCase()}.${antes && antes.estado === 'publicado' ? ' Complétalo o pásalo a borrador.' : ''}`); m.enlaceFijo = true; }
    return { ok: true, modelo: m, datos: { ...datos, modelos: cambiar(datos.modelos, m) } };
  }
  /** Archivar o recuperar sin abrir el editor. Lo recuperado vuelve como borrador. */
  const cambiarEstado = (datos, id, estado, ahora) => { const m = datos.modelos.find((x) => x.id === id); return m ? guardarModelo(datos, { ...m, precio: m.precio ?? '', composicion: lista(m.composicion).map((l) => ({ ...l, costo: l.costo ?? '' })) }, { ahora, estado }) : mal('estado', 'Ese modelo ya no existe.'); };

  // ---------- Configuración comercial
  function guardarConfig(datos, f) {
    const c = { whatsapp: t(f.whatsapp).replace(/[\s()+-]/g, ''), sitio: t(f.sitio).split(/[?#]/)[0].replace(/index\.html$/, '').replace(/([^/])$/, '$1/'), correo: t(f.correo), direccion: t(f.direccion), horario: t(f.horario), instagram: t(f.instagram).replace(/^(https:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@|\/.*$/g, ''), condiciones: Object.fromEntries(R.CONDICIONES.map(([k]) => [k, t((f.condiciones || {})[k]).slice(0, 2000)]).filter(([, v]) => v)), mostrarPrecios: f.mostrarPrecios !== false };
    if (c.whatsapp && !/^\d{11,15}$/.test(c.whatsapp)) return mal('whatsapp', 'Escribe el número con el indicativo del país. En Colombia: 57 y los 10 dígitos.');
    if (c.sitio && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(c.sitio)) return mal('sitio', 'Debe empezar por https://');
    if (c.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.correo)) return mal('correo', 'Revisa el correo.');
    if (c.instagram && !/^[\w.]{1,30}$/.test(c.instagram)) return mal('instagram', 'Escribe solo el usuario, sin espacios.');
    return { ok: true, datos: { ...datos, config: c } };
  }

  // ---------- Publicación: datos privados → contrato público (versión 1). Cada campo se elige a mano; nada más sale.
  function publicar(datos, { demostracion = false, conBorradores = false } = {}) {
    const cats = ordenadas(datos.categorias).filter((c) => c.activo !== false); const pos = new Map(cats.map((c, i) => [c.id, i])); const con = datos.config || CONFIG;
    const joyas = datos.modelos.filter((m) => m.estado === 'publicado' || (conBorradores && m.estado === 'borrador')).map((m) => [m, vista(m, datos)]).filter(([m, v]) => m.tipo !== 'pieza' || v.producto)
      .sort(([a], [b]) => (b.destacada === true) - (a.destacada === true) || (pos.get(a.categoriaId) ?? 99) - (pos.get(b.categoriaId) ?? 99) || a.nombre.localeCompare(b.nombre, 'es'))
      .map(([m, v]) => ({ id: m.id, enlace: m.enlace, nombre: m.nombre, referencia: m.codigo, descripcion: m.descripcion, categoriaId: pos.has(m.categoriaId) ? m.categoriaId : '', estado: 'publicado',
        precio: con.mostrarPrecios === false ? null : v.precio, disponibilidad: m.disponibilidad, destacada: m.destacada === true, fotos: lista(m.fotos).map((x) => ({ src: x.foto, pequena: x.pequena || '', alt: x.alt || '' })),
        caracteristicas: Object.fromEntries(FICHA.filter(([k, , , pub]) => pub && v.ficha[k]).map(([k, , , pub]) => [pub, v.ficha[k]])) }));
    return { contrato: 1, demostracion, config: { nombre: 'Orisma', moneda: 'COP', whatsapp: con.whatsapp, sitio: con.sitio, correo: con.correo, direccion: con.direccion, horario: con.horario, instagram: con.instagram, condiciones: con.condiciones || {} }, categorias: cats.map((c, i) => ({ id: c.id, nombre: c.nombre, orden: i + 1 })), joyas };
  }

  /** Lo mínimo para comparar con la próxima publicación. */
  const huella = (p, fecha) => ({ fecha, joyas: p.joyas.map((j) => ({ id: j.id, nombre: j.nombre, precio: j.precio })) });
  /** Qué cambia frente a la última: joyas nuevas, retiradas y precios distintos. `riesgo`: retira más de la mitad. */
  function diferencia(p, ultima) {
    const antes = new Map(lista(ultima && ultima.joyas).map((j) => [j.id, j])); const ahora = new Set(p.joyas.map((j) => j.id)); const retiradas = [...antes.values()].filter((j) => !ahora.has(j.id));
    return { nuevas: p.joyas.filter((j) => !antes.has(j.id)), retiradas, precios: p.joyas.filter((j) => antes.has(j.id) && antes.get(j.id).precio !== j.precio).map((j) => ({ nombre: j.nombre, antes: antes.get(j.id).precio, ahora: j.precio })), riesgo: antes.size > 0 && retiradas.length > antes.size / 2 };
  }

  // ---------- Copias y respaldo de Orisma
  function leerCopia(texto) {
    let o; try { o = JSON.parse(texto); } catch (_) { o = null; }
    const d = o && o.tipo === 'orisma-web-copia' && o.datos;
    if (!d || d.esquema !== 1 || ![d.modelos, d.categorias, d.productos].every(Array.isArray)) return mal('copia', 'Ese archivo no es una copia de esta administración.');
    const conId = (l) => l.filter((x) => x && t(x.id) && t(x.nombre));
    const modelos = conId(d.modelos).filter((m) => Object.hasOwn(TIPOS, t(m.tipo))).map((m) => ({ ...m, estado: Object.hasOwn(ESTADOS, t(m.estado)) ? m.estado : 'borrador', enlace: slug(m.enlace) || slug(m.id), fotos: lista(m.fotos).filter((x) => x && fotoSegura(t(x.foto))).map((x) => ({ foto: x.foto, pequena: fotoSegura(t(x.pequena)), alt: t(x.alt) })), composicion: lista(m.composicion), etiquetas: lista(m.etiquetas).map(t) }));
    return { ok: true, datos: { esquema: 1, modelos, categorias: conId(d.categorias), productos: conId(d.productos), config: { ...CONFIG, ...(d.config || {}) }, ...(d.ultima && Array.isArray(d.ultima.joyas) ? { ultima: d.ultima } : {}) } };
  }
  /** Trae de un respaldo de Orisma productos, categorías y modelos nuevos (como borrador). No cambia modelos que ya están aquí. */
  function traerDeOrisma(datos, texto, ahora) {
    let o; try { o = JSON.parse(texto); } catch (_) { return mal('orisma', 'Ese archivo no es un respaldo de Orisma.'); }
    if (o && o.datosCifrados) return mal('orisma', 'Este respaldo está protegido con frase. En Orisma, crea uno sin frase, cárgalo aquí y después bórralo.');
    const d = o && o.datos; if (!d || !Array.isArray(d.inventario)) return mal('orisma', 'Ese archivo no es un respaldo de Orisma.');
    const negocio = Array.isArray(d.negocios) && d.negocios[0] ? d.negocios[0].id : '';
    const suyos = (x) => lista(x).filter((r) => r && t(r.id) && r.estadoRegistro !== 'eliminado' && (!negocio || !r.negocioId || r.negocioId === negocio));
    const limpia = (f) => Object.fromEntries(FICHA.filter(([k, , tipo]) => (tipo === 'numero' ? Number(f[k]) > 0 : t(f[k]))).map(([k, , tipo]) => [k, tipo === 'numero' ? Number(f[k]) : t(f[k])]));
    const productos = suyos(d.inventario).map((p) => ({ id: t(p.id), nombre: t(p.nombre) || 'Sin nombre', codigo: t(p.codigo), precio: precioValido(p.precio), costo: precioValido(p.costo), ficha: p.esJoya === true ? limpia(p) : {} }));
    const categorias = datos.categorias.slice(); const mapa = new Map();
    for (const c of suyos(d.categoriasCatalogo)) {
      if (!slug(c.nombre)) continue;
      const igual = categorias.find((x) => x.id === c.id || plano(x.nombre) === plano(c.nombre)); mapa.set(c.id, igual ? igual.id : c.id);
      if (!igual) categorias.push({ id: t(c.id), nombre: t(c.nombre), orden: categorias.reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1, activo: c.activo !== false });
    }
    let r = { ...datos, productos, categorias }; let nuevos = 0; let yaEstaban = 0; const omitidos = [];
    for (const m of suyos(d.modelos)) {
      if (r.modelos.some((x) => x.id === m.id)) { yaEstaban++; continue; }
      const g = guardarModelo(r, { ...m, id: '', categoriaId: mapa.get(m.categoriaId) || '', precio: precioValido(m.precio) === null ? '' : String(Math.round(Number(m.precio))), ficha: limpia(m.ficha || {}), fotos: lista(m.fotos).slice(0, MAX_FOTOS) }, { nuevoId: () => t(m.id), ahora, estado: m.activo === false ? 'archivado' : 'borrador' });
      if (g.ok) { r = g.datos; nuevos++; } else omitidos.push(`${t(m.nombre) || 'Sin nombre'}: ${g.mensaje}`);
    }
    return { ok: true, datos: r, resumen: { productos: productos.length, nuevos, yaEstaban, omitidos } };
  }

  window.OrismaAdmin = Object.assign(window.OrismaAdmin || {}, { reglas: { ESTADOS, TIPOS, TIPOS_JOYA, FICHA, MAX_FOTOS, CATEGORIAS_SUGERIDAS, CONFIG, vacio, dinero, medida, ordenadas, guardarCategoria, moverCategoria, activarCategoria, vista, guardarModelo, cambiarEstado, guardarConfig, publicar, huella, diferencia, leerCopia, traerDeOrisma } });
}

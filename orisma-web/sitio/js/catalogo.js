// Reglas del catálogo público. Funciones puras: no tocan la página, la red ni el navegador.
// Reciben los datos del contrato público, desconfían de ellos y devuelven solo lo que se puede mostrar.
{
  const texto = (x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '').trim();
  const lista = (x) => (Array.isArray(x) ? x : []);
  const plano = (x) => texto(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const slug = (x) => plano(x).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');

  const DISPONIBILIDAD = { disponible: 'Disponible', encargo: 'Por encargo', agotada: 'No disponible por ahora' };
  // Características que se muestran, en este orden. Lo que no esté en la lista no llega a la página.
  const CARACTERISTICAS = [['material', 'Material'], ['color', 'Color'], ['quilataje', 'Quilataje'], ['ley', 'Ley'], ['peso', 'Peso', 'g'], ['talla', 'Talla'], ['largo', 'Largo', 'cm'],
    ['ancho', 'Ancho', 'mm'], ['alto', 'Alto', 'mm'], ['diametro', 'Diámetro', 'mm'], ['tejido', 'Tejido o diseño'], ['piedras', 'Piedras'], ['broche', 'Broche']];

  const CONDICIONES = [['garantia', 'Garantía'], ['cambios', 'Cambios y devoluciones'], ['fabricacion', 'Tiempos de fabricación'], ['envios', 'Envíos'], ['pagos', 'Formas de pago'], ['datos', 'Tratamiento de datos personales']];

  /** Precio mostrable: número mayor que 0. Vacío, 0, negativo o ilegible → null («Consultar precio»). */
  function precioValido(x) {
    const n = typeof x === 'number' ? x : texto(x) === '' ? NaN : Number(x);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const fotoSegura = (s) => (/^(https:\/\/|img\/)[^\s"'<>\\]+$/.test(s) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '');
  const numero = (n, d = 1) => n.toLocaleString('es-CO', { maximumFractionDigits: d });

  /** Contrato público → datos para la web. Solo pasa lo publicado de forma explícita. */
  function preparar(datos) {
    const d = datos || {};
    const c = d.config || {};
    const publicadas = lista(d.joyas).filter((j) => j && j.estado === 'publicado' && texto(j.id) && texto(j.nombre));
    const categorias = lista(d.categorias).filter((x) => x && slug(x.id) && texto(x.nombre))
      .sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0))
      .map((x) => ({ id: texto(x.id), ruta: slug(x.id), nombre: texto(x.nombre) }))
      .filter((x) => publicadas.some((j) => j.categoriaId === x.id));
    const usados = new Set();
    const joyas = publicadas.map((j) => {
      // El enlace es fijo: viene guardado con la joya (o de su id). Nunca del nombre ni la referencia, que pueden cambiar.
      let enlace = slug(j.enlace) || slug(j.id);
      if (usados.has(enlace)) enlace = `${enlace}-${slug(j.id)}`;
      usados.add(enlace);
      const f = j.caracteristicas || {};
      return {
        id: texto(j.id), enlace, nombre: texto(j.nombre), referencia: texto(j.referencia), descripcion: texto(j.descripcion),
        categoria: categorias.find((x) => x.id === j.categoriaId) || null, precio: precioValido(j.precio),
        disponibilidad: Object.hasOwn(DISPONIBILIDAD, j.disponibilidad) ? j.disponibilidad : '', destacada: j.destacada === true,
        material: texto(f.material), color: texto(f.color),
        ficha: CARACTERISTICAS.map(([k, n, u]) => [n, typeof f[k] === 'number' ? (f[k] > 0 ? `${numero(f[k], 2)}${u ? ` ${u}` : ''}` : '') : texto(f[k])]).filter(([, v]) => v),
        fotos: lista(j.fotos).map((x) => ({ src: fotoSegura(texto(x && x.src)), pequena: fotoSegura(texto(x && x.pequena)), alt: texto(x && x.alt) || texto(j.nombre) })).filter((x) => x.src),
      };
    });
    return {
      demostracion: d.demostracion === true, categorias, joyas,
      config: { whatsapp: texto(c.whatsapp).replace(/\D/g, ''), sitio: /^https:\/\/[^\s#]+$/.test(texto(c.sitio)) ? texto(c.sitio) : '', correo: texto(c.correo), direccion: texto(c.direccion), horario: texto(c.horario), instagram: texto(c.instagram).replace(/^@/, ''),
        condiciones: CONDICIONES.map(([k, n]) => [n, texto((c.condiciones || {})[k])]).filter(([, v]) => v) },
    };
  }

  /** «$ 1.980.000». Sin precio: «Consultar precio». */
  const precio = (n) => (n === null ? 'Consultar precio' : `$ ${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`);

  /** Busca (sin tildes ni mayúsculas), filtra y ordena. Un filtro vacío no filtra. Sin precio va siempre al final. */
  function buscar(joyas, { categoria = '', texto: t = '', material = '', color = '', disponibilidad = '', orden = '' } = {}) {
    const palabras = plano(t).split(/\s+/).filter(Boolean);
    const r = joyas.filter((j) => (!categoria || (j.categoria && j.categoria.ruta === categoria)) && (!material || j.material === material) && (!color || j.color === color)
      && (!disponibilidad || j.disponibilidad === disponibilidad)
      && palabras.every((p) => plano([j.nombre, j.referencia, j.descripcion, j.categoria ? j.categoria.nombre : '', ...j.ficha.map((x) => x[1])].join(' ')).includes(p)));
    const conPrecio = (a, b, s) => (a.precio === null) - (b.precio === null) || (a.precio === null ? 0 : s * (a.precio - b.precio));
    if (orden === 'menor') r.sort((a, b) => conPrecio(a, b, 1));
    if (orden === 'mayor') r.sort((a, b) => conPrecio(a, b, -1));
    if (orden === 'nombre') r.sort(porNombre);
    return r;
  }
  /** Valores que existen de verdad para cada filtro. */
  const opciones = (joyas) => {
    const u = (k) => [...new Set(joyas.map((j) => j[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return { material: u('material').map((x) => [x, x]), color: u('color').map((x) => [x, x]), disponibilidad: Object.entries(DISPONIBILIDAD).filter(([k]) => joyas.some((j) => j.disponibilidad === k)) };
  };

  /** Dirección para compartir una joya. `paginas`: la web publicada tiene una página propia por joya. */
  const direccion = (j, sitio, paginas) => (paginas ? `${sitio.replace(/\/?$/, '/')}joya/${j.enlace}/` : `${sitio}#joya-${j.enlace}`);
  /** Mensaje para WhatsApp: [[joya, cantidad]…]. `sitio` vacío: sin enlaces. No vende, reserva ni descuenta nada. */
  function mensaje(items, sitio, paginas = false) {
    const una = items.length === 1 && items[0][1] === 1;
    const lineas = items.map(([j, n]) => [`${una ? '' : `${n} × `}${j.nombre}${j.referencia ? ` (${j.referencia})` : ''}`, j.precio === null ? 'Precio por consultar' : `${precio(j.precio)} COP${n > 1 ? ' cada una' : ''}`, sitio ? direccion(j, sitio, paginas) : ''].filter(Boolean).join('\n'));
    return [una ? 'Hola, Orisma. Me interesa esta joya:' : 'Hola, Orisma. Me interesan estas joyas:', ...lineas, una ? '¿Está disponible?' : '¿Están disponibles?'].join('\n\n');
  }
  /** Suma de lo que tiene precio, y si quedó algo por consultar. */
  const total = (items) => ({ suma: items.reduce((s, [j, n]) => s + (j.precio || 0) * n, 0), faltan: items.some(([j]) => j.precio === null) });

  /** Contorno del dedo (mm) → tallas. US: diámetro interior = 11,63 + 0,8128 × talla. Europea (ISO 8653): el contorno. */
  const tallaAnillo = (contorno) => { const d = contorno / Math.PI; return { diametro: d, us: Math.round((d - 11.63) / 0.8128 * 2) / 2, eu: Math.round(contorno) }; };

  window.Orisma = Object.assign(window.Orisma || {}, { reglas: { DISPONIBILIDAD, CONDICIONES, direccion, preparar, precio, buscar, opciones, mensaje, total, tallaAnillo, numero, slug, plano, precioValido, fotoSegura } });
}

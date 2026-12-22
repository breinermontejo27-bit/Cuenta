// Puente entre Orisma y el catálogo público. Recibe los datos de la app (o un respaldo) y devuelve SOLO lo que un
// cliente puede ver: nunca costos, existencias, márgenes, clientes, ventas ni observaciones internas.
// Reglas tomadas de src/business/catalog-rules.js: una «pieza» toma precio y ficha del producto del inventario; un
// modelo «fabricado» tiene los suyos.
{
  const TIPOS = { cadena: 'Cadena', anillo: 'Anillo', pulsera: 'Pulsera', aretes: 'Aretes', dije: 'Dije', esclava: 'Esclava', tobillera: 'Tobillera', balines: 'Balines' };
  const FICHA = [['material', 'Material'], ['colorMetal', 'Color'], ['quilataje', 'Quilataje'], ['ley', 'Ley'], ['peso', 'Peso', 'g'], ['longitud', 'Largo', 'cm'],
    ['talla', 'Talla'], ['anchoMm', 'Ancho', 'mm'], ['altoMm', 'Alto', 'mm'], ['diametroMm', 'Diámetro', 'mm'], ['tejido', 'Tejido o diseño'], ['piedras', 'Piedras'], ['broche', 'Broche']];
  const t = (x) => (x === undefined || x === null ? '' : String(x)).trim();
  const lista = (x) => (Array.isArray(x) ? x : []);
  const vivos = (x) => lista(x).filter((r) => r && r.estadoRegistro !== 'eliminado');
  const precioDe = (x) => (t(x) === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  // Solo fotos incrustadas o propias del catálogo; nada que cargue de otro sitio.
  const fotoSegura = (f) => (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(f) || /^img\/[\w-]+\.jpg$/.test(f) ? f : '');
  const slug = (s) => t(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /** Datos de Orisma → vista pública { negocio, categorias, piezas }. */
  function vistaPublica({ modelos, categoriasCatalogo, inventario, config, muestra }) {
    const productos = new Map(vivos(inventario).map((p) => [p.id, p]));
    const cats = vivos(categoriasCatalogo).filter((c) => c.activo !== false).sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0));
    const claves = new Set();
    const piezas = [];
    for (const m of vivos(modelos)) {
      if (m.activo === false) continue;
      const producto = m.tipo === 'pieza' ? productos.get(m.productoId) : null;
      if (m.tipo === 'pieza' && !producto) continue; // el producto se eliminó: no se exhibe
      const f = (m.tipo === 'pieza' ? (producto.esJoya === true ? producto : {}) : m.ficha) || {};
      const datos = { ...f, quilataje: t(f.quilatajeVerificado) || t(f.quilatajeDeclarado), ley: t(f.leyVerificada) || t(f.leyDeclarada) };
      const base = slug(m.codigo) || slug(m.nombre) || 'pieza';
      let clave = base;
      for (let n = 2; claves.has(clave); n++) clave = `${base}-${n}`;
      claves.add(clave);
      piezas.push({
        id: t(m.id), clave, nombre: t(m.nombre), codigo: t(m.codigo), descripcion: t(m.descripcion),
        categoriaId: cats.some((c) => c.id === m.categoriaId) ? m.categoriaId : '',
        precio: precioDe(producto ? producto.precio : m.precio), etiquetas: lista(m.etiquetas).map(t).filter(Boolean),
        fotos: lista(m.fotos).map((x) => fotoSegura(t(x && x.foto))).filter(Boolean),
        tipo: f.tipoJoya === 'otro' ? t(f.tipoJoyaOtro) : TIPOS[f.tipoJoya] || '', material: t(f.material),
        ficha: FICHA.map(([k, nombre, unidad]) => {
          const v = datos[k];
          return [nombre, typeof v === 'number' ? `${v.toLocaleString('es', { maximumFractionDigits: 3 })} ${unidad || ''}`.trim() : t(v)];
        }).filter(([, v]) => v),
      });
    }
    const c = config || {};
    const nombre = t(c.nombre);
    return {
      muestra: !!muestra,
      negocio: { nombre: nombre && nombre !== 'Mi negocio' ? nombre : 'Orisma', moneda: t(c.moneda) || '$', telefono: t(c.telefono), email: t(c.email), direccion: t(c.direccion) },
      categorias: cats.map((x) => ({ id: x.id, nombre: t(x.nombre) })).filter((x) => piezas.some((q) => q.categoriaId === x.id)),
      piezas,
    };
  }

  /** Texto de un respaldo de Orisma → { ok, vista } o { ok: false, mensaje }. */
  function leerRespaldo(texto) {
    const fallo = (mensaje) => ({ ok: false, mensaje });
    let o;
    try { o = JSON.parse(texto); } catch (_) { return fallo('Ese archivo no es un respaldo de Orisma. Busca uno que se llame orisma-respaldo y termine en .json.'); }
    if (o && o.datosCifrados) return fallo('Este respaldo está protegido con frase. En Orisma, crea uno sin frase, cárgalo aquí y después bórralo.');
    const d = o && o.datos;
    if (!d || !Array.isArray(d.inventario)) return fallo('Ese archivo no es un respaldo de Orisma.');
    // Con varios negocios, el primero del respaldo es el activo (igual que en la app).
    const negocio = Array.isArray(d.negocios) && d.negocios[0] ? d.negocios[0].id : '';
    const suyos = (x) => lista(x).filter((r) => r && (!negocio || !r.negocioId || r.negocioId === negocio));
    const vista = vistaPublica({ modelos: suyos(d.modelos), categoriasCatalogo: suyos(d.categoriasCatalogo), inventario: suyos(d.inventario), config: d.config });
    if (!vista.piezas.length) return fallo('El respaldo no tiene modelos en su catálogo. En Orisma, abre Más, Catálogo y crea al menos uno.');
    return { ok: true, vista };
  }

  window.PuenteOrisma = { vistaPublica, leerRespaldo };
}

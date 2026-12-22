// Arma el paquete para publicar: un ZIP con la web, sus fotos, publicacion.json y una página real por joya.
// `textos` es pura (se prueba sin navegador); `armar` busca los archivos de la web y prepara las fotos.
{
  const W = window.Orisma.reglas; const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const FIJOS = ['css/orisma.css', 'css/sitio.css', 'js/catalogo.js', 'js/fuente.js', 'js/app.js', 'logo/icono.png', 'logo/orisma.webp', 'logo/orisma-slogan.webp', 'img/portada.webp', 'img/portada-movil.webp',
    'fuentes/cormorant-garamond-latin-wght-normal.woff2', 'fuentes/cormorant-garamond-latin-wght-italic.woff2', 'fuentes/hanken-grotesk-latin-wght-normal.woff2', 'fuentes/LICENCIA-cormorant-garamond.txt', 'fuentes/LICENCIA-hanken-grotesk.txt'];
  const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'none'";
  const LEMA = 'lo que eres, en cada detalle'; const RESUMEN = 'Joyas en oro y plata: fotos de cerca, características y precio. Arma tu selección y escríbenos por WhatsApp.';

  /** Páginas y archivos de texto. `og(enlace)` dice qué imagen usar al compartir ('' = ninguna). → { ruta: texto } */
  function textos(pub, plantilla, og = () => '') {
    const sitio = pub.config.sitio; const buscable = !!sitio && !pub.demostracion; const datos = W.preparar(pub);
    const partes = /<!--CABEZA[\s\S]*?<!--\/CABEZA-->/; if (!partes.test(plantilla) || !plantilla.includes('<body data-vista="inicio">') || !plantilla.includes('<script src="js/datos-demo.js"></script>')) throw new Error('La plantilla de la web cambió: revisa las marcas.');
    const pagina = ({ titulo, resumen, base = '', cuerpo = '', ruta = '', imagen = '', sinScript = '', ld = null, indexar = buscable }) => plantilla
      .replace(partes, () => [base && `<base href="${esc(base)}">`, `<meta http-equiv="Content-Security-Policy" content="${CSP}">`, `<title>${esc(titulo)}</title>`, `<meta name="description" content="${esc(resumen)}">`, '<meta name="viewport" content="width=device-width, initial-scale=1">', indexar ? '' : '<meta name="robots" content="noindex, nofollow">', '<meta name="theme-color" content="#3c0110">', '<meta name="orisma-publicacion" content="publicacion.json">',
        '<meta property="og:type" content="website"><meta property="og:locale" content="es_CO"><meta property="og:site_name" content="Orisma">', `<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(resumen)}">`, sitio && `<meta property="og:url" content="${esc(sitio + ruta)}"><link rel="canonical" href="${esc(sitio + ruta)}">`, sitio && imagen && `<meta property="og:image" content="${esc(sitio + imagen)}"><meta name="twitter:card" content="summary_large_image">`,
        ld && `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`].filter(Boolean).join('\n'))
      .replace('<body data-vista="inicio">', () => `<body data-vista="${cuerpo ? 'joya' : 'inicio'}" data-paginas${cuerpo}>`).replace('<script src="js/datos-demo.js"></script>', '')
      .replace(/<noscript>[\s\S]*?<\/noscript>/, (x) => (sinScript ? `<noscript>${sinScript}</noscript>` : x));
    const r = { 'publicacion.json': JSON.stringify(pub), 'index.html': pagina({ titulo: 'Orisma, joyería', resumen: RESUMEN, imagen: og('') }) };
    for (const j of datos.joyas) {
      const resumen = [j.descripcion || LEMA, [j.material, W.precio(j.precio) + (j.precio === null ? '' : ' COP')].filter(Boolean).join(', ')].join(' ').slice(0, 300); const imagen = og(j.enlace); const ruta = `joya/${j.enlace}/`;
      r[`${ruta}index.html`] = pagina({ titulo: `${j.nombre} | Orisma`, resumen, base: '../../', cuerpo: ` data-joya="${esc(j.enlace)}"`, ruta, imagen,
        sinScript: `<div class="banda"><h1>${esc(j.nombre)}</h1><p>${esc(resumen)}</p><dl class="datos">${j.ficha.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></div>`,
        ld: { '@context': 'https://schema.org', '@type': 'Product', name: j.nombre, brand: { '@type': 'Brand', name: 'Orisma' }, ...(j.descripcion ? { description: j.descripcion } : {}), ...(j.referencia ? { sku: j.referencia } : {}), ...(j.material ? { material: j.material } : {}), ...(sitio && j.fotos.length ? { image: j.fotos.map((f) => sitio + f.src) } : {}),
          ...(j.precio === null ? {} : { offers: { '@type': 'Offer', price: j.precio, priceCurrency: 'COP', ...(sitio ? { url: sitio + ruta } : {}), ...(j.disponibilidad ? { availability: `https://schema.org/${{ disponible: 'InStock', encargo: 'MadeToOrder', agotada: 'OutOfStock' }[j.disponibilidad]}` } : {}) } }) } });
    }
    r['404.html'] = pagina({ titulo: 'Página no encontrada | Orisma', resumen: RESUMEN, base: sitio ? new URL(sitio).pathname : '/', cuerpo: ' data-ruta="#nada"', indexar: false }).replace(/<link rel="canonical"[^>]*>/, '');
    r['robots.txt'] = buscable ? `User-agent: *\nAllow: /\nSitemap: ${sitio}sitemap.xml\n` : 'User-agent: *\nDisallow: /\n';
    if (buscable) r['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...datos.joyas.map((j) => `joya/${j.enlace}/`)].map((x) => `<url><loc>${esc(sitio + x)}</loc></url>`).join('\n')}\n</urlset>\n`;
    // Lo leen Cloudflare Pages y Netlify; otros alojamientos lo ignoran y queda la protección que ya trae cada página.
    r._headers = `/*\n  Content-Security-Policy: ${CSP}; frame-ancestors 'none'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n/img/*\n  Cache-Control: public, max-age=604800\n/fuentes/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
    return r;
  }

  // ---------- ZIP sin comprimir (las fotos ya vienen comprimidas)
  const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  /** [[ruta, Uint8Array]…] → partes de un archivo ZIP. */
  function zip(archivos) {
    const d = new Date(); const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const cuerpo = []; const indice = []; let pos = 0; let largoIndice = 0;
    const cabeza = (firma, campos) => { const v = new DataView(new ArrayBuffer(4 + campos.reduce((s, [n]) => s + n, 0))); v.setUint32(0, firma, true); let p = 4; for (const [n, x] of campos) { if (n === 2) v.setUint16(p, x, true); else v.setUint32(p, x, true); p += n; } return new Uint8Array(v.buffer); };
    for (const [ruta, b] of archivos) {
      const nombre = new TextEncoder().encode(ruta); const comun = [[2, 20], [2, 0x800], [2, 0], [2, hora], [2, dia], [4, crc(b)], [4, b.length], [4, b.length], [2, nombre.length], [2, 0]];
      const c = cabeza(0x04034b50, comun); cuerpo.push(c, nombre, b);
      const i = cabeza(0x02014b50, [[2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]); indice.push(i, nombre); largoIndice += i.length + nombre.length; pos += c.length + nombre.length + b.length;
    }
    return [...cuerpo, ...indice, cabeza(0x06054b50, [[2, 0], [2, 0], [2, archivos.length], [2, archivos.length], [4, largoIndice], [4, pos], [2, 0]])];
  }

  // ---------- Fotos
  const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
  const deData = (s) => { const [, tipo, b] = /^data:image\/(\w+);base64,(.*)$/.exec(s); return [tipo === 'jpeg' ? 'jpg' : tipo, Uint8Array.from(atob(b), (c) => c.charCodeAt(0))]; };
  const lienzo = async (bytes, ancho, alto, tipo, calidad, entera) => {
    const bmp = await createImageBitmap(new Blob([bytes])); const k = alto ? Math[entera ? 'min' : 'max'](ancho / bmp.width, alto / bmp.height) : Math.min(1, ancho / bmp.width); const c = document.createElement('canvas'); c.width = alto ? ancho : Math.round(bmp.width * k); c.height = alto || Math.round(bmp.height * k);
    const x = c.getContext('2d'); x.fillStyle = entera ? '#3c0110' : '#f8f1e2'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, (c.width - bmp.width * k) / 2, (c.height - bmp.height * k) / 2, bmp.width * k, bmp.height * k); bmp.close();
    const b = await new Promise((si) => { c.toBlob(si, tipo, calidad); }); return [b.type === 'image/webp' ? 'webp' : 'jpg', new Uint8Array(await b.arrayBuffer())];
  };

  async function armar(pub, base) {
    const traer = async (r) => { const x = await fetch(base + r); if (!x.ok) throw new Error(`Falta ${r}`); return new Uint8Array(await x.arrayBuffer()); };
    const texto = new TextDecoder(); const plantilla = texto.decode(await traer('index.html')); const archivos = new Map(await Promise.all(FIJOS.map(async (r) => [r, await traer(r)]))); const og = {};
    const guardar = async ([ext, b], prefijo = 'img') => { const ruta = `${prefijo}/${await hex(b)}.${ext}`; archivos.set(ruta, b); return ruta; };
    const leer = async (s) => (s.startsWith('data:') ? deData(s) : [s.split('.').pop(), await traer(s)]);
    const joyas = [];
    for (const j of pub.joyas) {
      const fotos = [];
      for (const [i, f] of j.fotos.entries()) {
        const grande = await leer(f.src); if (!i) og[j.enlace] = await guardar(await lienzo(grande[1], 1200, 630, 'image/jpeg', 0.82, true), 'img/compartir');
        fotos.push({ src: await guardar(grande), pequena: await guardar(f.pequena ? await leer(f.pequena) : await lienzo(grande[1], 480, 0, 'image/webp', 0.8)), alt: f.alt });
      }
      joyas.push({ ...j, fotos });
    }
    og[''] = await guardar(await lienzo(archivos.get('img/portada.webp'), 1200, 630, 'image/jpeg', 0.82), 'img/compartir');
    for (const [r, t] of Object.entries(textos({ ...pub, joyas }, plantilla, (e) => og[e] || ''))) archivos.set(r, new TextEncoder().encode(t));
    // La publicación va al final: quien suba los archivos en orden nunca deja la web a medias.
    const p = archivos.get('publicacion.json'); archivos.delete('publicacion.json'); archivos.set('publicacion.json', p);
    return new Blob(zip([...archivos]), { type: 'application/zip' });
  }
  window.OrismaAdmin = Object.assign(window.OrismaAdmin || {}, { paquete: { textos, zip, armar } });
}

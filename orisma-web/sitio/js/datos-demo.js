// DATOS DE DEMOSTRACIÓN. Piezas, precios, pesos e imágenes inventados; no son joyas de Orisma.
// Tienen la forma del «contrato público» (ver ../../README.md). No pongas datos reales: el repositorio es público.
{
  const ORO = { material: 'Oro 18K', color: 'Amarillo', ley: '750' };
  const ROSA = { material: 'Oro 18K', color: 'Rosa', ley: '750' };
  const PLATA = { material: 'Plata 925', color: 'Blanco', ley: '925' };
  const joya = (enlace, nombre, referencia, categoriaId, precio, caracteristicas, descripcion, extra = {}) => ({
    id: `demo-${enlace}`, enlace, nombre, referencia, categoriaId, precio, caracteristicas, descripcion, estado: 'publicado',
    fotos: [1, 2].map((n) => ({ src: `img/${enlace}-${n}.webp`, pequena: `img/${enlace}-${n}-480.webp`, alt: n === 1 ? nombre : `${nombre}, detalle` })), ...extra,
  });
  window.ORISMA_DEMO = {
    contrato: 1,
    demostracion: true,
    config: {
      nombre: 'Orisma', moneda: 'COP',
      whatsapp: '',   // con indicativo del país, solo números. Vacío: el cliente copia el mensaje.
      sitio: '',      // dirección pública de la web; se usa para los enlaces del mensaje.
      correo: '', direccion: '', horario: '', instagram: '',
    },
    categorias: [
      { id: 'anillos', nombre: 'Anillos', orden: 1 }, { id: 'cadenas', nombre: 'Cadenas', orden: 2 }, { id: 'pulseras', nombre: 'Pulseras', orden: 3 },
      { id: 'aretes', nombre: 'Aretes', orden: 4 }, { id: 'dijes', nombre: 'Dijes', orden: 5 },
    ],
    joyas: [
      joya('anillo-solitario', 'Anillo solitario', 'ANI-01', 'anillos', 1980000, { ...ORO, peso: 2.9, talla: '7 US', piedras: 'Circón de 6 mm' }, 'Una sola piedra en seis uñas, elevada sobre un aro liso.', { destacada: true, disponibilidad: 'disponible' }),
      joya('cadena-cubana', 'Cadena cubana', 'CAD-01', 'cadenas', 9850000, { ...ORO, peso: 21.4, largo: 55, ancho: 6, tejido: 'Cubano', broche: 'Caja con doble seguro' }, 'Eslabones planos que caen parejos sobre el cuello.', { destacada: true, disponibilidad: 'encargo' }),
      joya('candongas', 'Candongas lisas', 'ARE-01', 'aretes', null, { ...ORO, peso: 3.1, diametro: 28, broche: 'Clip a presión' }, 'Más gruesas abajo y finas en el cierre.', { destacada: true }),
      joya('dije-corazon', 'Dije corazón', 'DIJ-02', 'dijes', 890000, { ...ROSA, peso: 1.8, alto: 16, ancho: 17 }, 'Corazón con volumen. La cadena se elige aparte.', { disponibilidad: 'disponible' }),
      joya('pulsera-cubana', 'Pulsera cubana', 'PUL-01', 'pulseras', 520000, { ...PLATA, peso: 28.5, largo: 21, ancho: 8, tejido: 'Cubano', broche: 'Caja' }, 'Eslabón cubano en plata, con caras planas.', { disponibilidad: 'disponible' }),
      joya('argollas', 'Argollas de matrimonio', 'ANI-03', 'anillos', 3890000, { ...ORO, peso: 8.4, ancho: 4, talla: 'A la medida' }, 'El par, con interior redondeado. El precio es por las dos.', { disponibilidad: 'encargo' }),
      joya('esclava', 'Esclava para grabar', 'PUL-03', 'pulseras', 5640000, { ...ORO, peso: 12.2, largo: 19, ancho: 7, tejido: 'Cubano', broche: 'Mosquetón' }, 'Placa curva que sigue la muñeca, con espacio para un nombre o una fecha.', { disponibilidad: 'encargo' }),
      joya('cadena-cordon', 'Cadena cordón', 'CAD-02', 'cadenas', 6420000, { ...ORO, peso: 13.9, largo: 50, ancho: 3.5, tejido: 'Cordón', broche: 'Mosquetón' }, 'Tejido torcido, de sección redonda.'),
      joya('topos-perla', 'Topos de perla', 'ARE-02', 'aretes', 980000, { ...ORO, peso: 2.2, diametro: 8, piedras: 'Perla cultivada', broche: 'Mariposa' }, 'Perla rodeada por un aro de balines de oro.', { disponibilidad: 'agotada' }),
      joya('anillo-sello', 'Anillo sello', 'ANI-02', 'anillos', 3150000, { ...ORO, peso: 6.8, talla: '9 US', tejido: 'Sello ovalado' }, 'Cara plana con espacio para tu inicial.', { disponibilidad: 'encargo' }),
      joya('dije-cruz', 'Dije cruz', 'DIJ-01', 'dijes', 1120000, { ...ORO, peso: 2.4, alto: 28, ancho: 19 }, 'Cruz de líneas rectas con borde biselado. La cadena se elige aparte.', { disponibilidad: 'disponible' }),
      joya('pulsera-balines', 'Pulsera de balines', 'PUL-02', 'pulseras', 2260000, { ...ORO, color: 'Amarillo y rosa', peso: 5.1, largo: 18, diametro: 5 }, 'Doble vuelta de balines, con acentos en oro rosa.', { disponibilidad: 'disponible' }),
      joya('cadena-rolo', 'Cadena rolo', 'CAD-03', 'cadenas', 310000, { ...PLATA, peso: 14.6, largo: 60, ancho: 4, tejido: 'Rolo', broche: 'Mosquetón' }, 'Eslabón redondo clásico, en dos gruesos.', { disponibilidad: 'disponible' }),
      joya('dije-medalla', 'Medalla estrella', 'DIJ-03', 'dijes', null, { ...ORO, peso: 3.7, diametro: 24 }, 'Medalla con estrella en relieve y borde alto.'),
      // Estos dos comprueban que un borrador y un archivado nunca se ven.
      joya('borrador-demo', 'Pieza en borrador', 'DEMO-B', 'anillos', 1000, ORO, '', { estado: 'borrador' }),
      joya('archivada-demo', 'Pieza archivada', 'DEMO-A', 'anillos', 1000, ORO, '', { estado: 'archivado' }),
    ],
  };
}

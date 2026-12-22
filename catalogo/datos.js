// Datos de MUESTRA del catálogo, con la misma forma que usa Orisma (modelos, categoriasCatalogo, inventario, config).
// Los nombres, precios, pesos e imágenes son inventados. No pongas aquí datos reales: este repositorio es público.
// Tus joyas se cargan desde la página («Preparar el catálogo») y solo quedan en tu navegador.
{
  const categorias = [['cadenas', 'Cadenas'], ['pulseras', 'Pulseras'], ['anillos', 'Anillos'], ['aretes', 'Aretes'], ['dijes', 'Dijes']];
  const ORO = { material: 'Oro 18K', colorMetal: 'Amarillo', leyDeclarada: '750' };
  const ROSA = { material: 'Oro 18K', colorMetal: 'Rosa', leyDeclarada: '750' };
  const PLATA = { material: 'Plata 925', colorMetal: 'Blanco', leyDeclarada: '925' };
  const p = (id, nombre, codigo, categoriaId, precio, tipoJoya, ficha, descripcion, etiquetas = []) => ({
    id, tipo: 'fabricado', nombre, codigo, categoriaId, precio, descripcion, etiquetas, activo: true,
    fotos: [{ foto: `img/${id}-1.jpg` }, { foto: `img/${id}-2.jpg` }], ficha: { tipoJoya, ...ficha },
  });
  window.CATALOGO_MUESTRA = {
    muestra: true,
    config: { nombre: 'Orisma', moneda: '$', telefono: '', email: '', direccion: '' },
    categoriasCatalogo: categorias.map(([id, nombre], orden) => ({ id, nombre, orden, activo: true })),
    inventario: [],
    modelos: [
      p('cadena-cubana', 'Cadena cubana', 'CAD-01', 'cadenas', 9850000, 'cadena', { ...ORO, peso: 21.4, longitud: 55, anchoMm: 6, tejido: 'Cubano', broche: 'Caja con doble seguro' },
        'Eslabones planos y pulidos que caen parejos sobre el cuello. Se ve bien sola o con un dije pesado.', ['Destacada', 'Hombre']),
      p('anillo-solitario', 'Anillo solitario', 'ANI-01', 'anillos', 1980000, 'anillo', { ...ORO, peso: 2.9, talla: '7', piedras: 'Circón talla brillante de 6 mm' },
        'Una sola piedra en seis uñas, elevada para que le entre luz por todos los lados.', ['Compromiso']),
      p('dije-corazon', 'Dije corazón', 'DIJ-02', 'dijes', 890000, 'dije', { ...ROSA, peso: 1.8, altoMm: 16, anchoMm: 17 },
        'Corazón con volumen y pulido espejo. La cadena se elige aparte.', ['Regalo']),
      p('pulsera-cubana', 'Pulsera cubana', 'PUL-01', 'pulseras', 520000, 'pulsera', { ...PLATA, peso: 28.5, longitud: 21, anchoMm: 8, tejido: 'Cubano', broche: 'Caja' },
        'Plata maciza con peso de verdad en la muñeca y caras planas que reflejan.', ['Hombre']),
      p('candongas', 'Candongas lisas', 'ARE-01', 'aretes', 1240000, 'aretes', { ...ORO, peso: 3.1, diametroMm: 28, broche: 'Clip a presión' },
        'Tubo más grueso abajo y fino en el cierre: se ven llenas sin pesar.', ['Diario']),
      p('esclava', 'Esclava para grabar', 'PUL-03', 'pulseras', 5640000, 'esclava', { ...ORO, peso: 12.2, longitud: 19, anchoMm: 7, tejido: 'Cubano', broche: 'Mosquetón' },
        'Placa curva que sigue la muñeca, lista para grabar un nombre o una fecha.', ['Destacada', 'Regalo']),
      p('cadena-cordon', 'Cadena cordón', 'CAD-02', 'cadenas', 6420000, 'cadena', { ...ORO, peso: 13.9, longitud: 50, anchoMm: 3.5, tejido: 'Cordón', broche: 'Mosquetón' },
        'Tejido torcido que brilla desde cualquier ángulo.', ['Unisex']),
      p('anillo-sello', 'Anillo sello', 'ANI-02', 'anillos', 3150000, 'anillo', { ...ORO, peso: 6.8, talla: '9', tejido: 'Sello ovalado' },
        'Cara plana con espacio para tu inicial. Se muestra con la letra O.', ['Hombre', 'Regalo']),
      p('topos-perla', 'Topos de perla', 'ARE-02', 'aretes', 980000, 'aretes', { ...ORO, peso: 2.2, diametroMm: 8, piedras: 'Perla cultivada', broche: 'Mariposa' },
        'Perla rodeada por un aro de balines de oro.', ['Novia']),
      p('dije-cruz', 'Dije cruz', 'DIJ-01', 'dijes', 1120000, 'dije', { ...ORO, peso: 2.4, altoMm: 28, anchoMm: 19 },
        'Cruz de líneas rectas con borde biselado. La cadena se elige aparte.', ['Unisex']),
      p('pulsera-balines', 'Pulsera de balines', 'PUL-02', 'pulseras', 2260000, 'balines', { ...ORO, colorMetal: 'Amarillo y rosa', peso: 5.1, longitud: 18, diametroMm: 5 },
        'Doble vuelta de balines, con acentos en oro rosa.', ['Diario']),
      p('argollas', 'Argollas de matrimonio', 'ANI-03', 'anillos', 3890000, 'anillo', { ...ORO, peso: 8.4, anchoMm: 4, talla: 'A la medida' },
        'El par, con interior redondeado para que no apriete. Precio por las dos.', ['Compromiso']),
      p('cadena-rolo', 'Cadena rolo', 'CAD-03', 'cadenas', 310000, 'cadena', { ...PLATA, peso: 14.6, longitud: 60, anchoMm: 4, tejido: 'Rolo', broche: 'Mosquetón' },
        'Eslabón redondo clásico, en dos gruesos para usar juntas o separadas.', ['Unisex']),
      p('dije-medalla', 'Medalla estrella', 'DIJ-03', 'dijes', 1690000, 'dije', { ...ORO, peso: 3.7, diametroMm: 24 },
        'Medalla con estrella en relieve y borde alto que la protege de rayones.', ['Regalo']),
    ],
  };
}

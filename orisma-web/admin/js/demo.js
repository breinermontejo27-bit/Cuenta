// Espacio de demostración: convierte las joyas inventadas de la web en modelos, con un inventario y costos también inventados.
{
  const PUBLICA_A_ORISMA = { material: 'material', color: 'colorMetal', ley: 'leyVerificada', peso: 'peso', largo: 'longitud', talla: 'talla', ancho: 'anchoMm', alto: 'altoMm', diametro: 'diametroMm', tejido: 'tejido', piedras: 'piedras', broche: 'broche' };
  const FABRICADOS = { argollas: [['mat-oro', 8.4, 'Peso del par terminado']], esclava: [['mat-oro', 12.2, ''], ['mat-broche', 1, 'Mosquetón']], 'pulsera-balines': [['mat-balin', 62, 'Dos vueltas']] };
  window.OrismaAdmin = Object.assign(window.OrismaAdmin || {}, {
    demo() {
      const D = window.ORISMA_DEMO; const R = window.OrismaAdmin.reglas; const datos = R.vacio();
      datos.categorias = D.categorias.map((c) => ({ ...c, activo: true }));
      datos.productos = [{ id: 'mat-oro', nombre: 'Oro 18K por gramo', codigo: 'MAT-01', precio: null, costo: 310000, ficha: {} }, { id: 'mat-broche', nombre: 'Broche mosquetón', codigo: 'MAT-02', precio: null, costo: 95000, ficha: {} }, { id: 'mat-balin', nombre: 'Balín de 5 mm', codigo: 'MAT-03', precio: null, costo: 21000, ficha: {} },
        { id: 'p-libre', nombre: 'Cadena veneciana', codigo: 'INV-90', precio: 1450000, costo: 900000, ficha: { material: 'Oro 18K', colorMetal: 'Amarillo', leyDeclarada: '750', peso: 3.2, longitud: 45 } }];
      for (const j of D.joyas) {
        const ficha = Object.fromEntries(Object.entries(j.caracteristicas).map(([k, v]) => [PUBLICA_A_ORISMA[k], v])); const fabrica = FABRICADOS[j.enlace];
        const m = { id: j.id, tipo: fabrica ? 'fabricado' : 'pieza', nombre: j.nombre, codigo: j.referencia, categoriaId: j.categoriaId, descripcion: j.descripcion, etiquetas: [], fotos: j.fotos.map((f) => ({ foto: f.src, pequena: f.pequena, alt: f.alt })),
          estado: j.estado, enlace: j.enlace, enlaceFijo: j.estado !== 'borrador', disponibilidad: j.disponibilidad || '', destacada: j.destacada === true, actualizado: '' };
        if (/^(borrador|archivada)/.test(j.enlace)) m.fotos = [];
        if (fabrica) Object.assign(m, { precio: j.precio, ficha, composicion: fabrica.map(([productoId, cantidad, nota]) => ({ productoId, cantidad, nota })) });
        else { m.productoId = 'p-' + j.enlace; datos.productos.push({ id: m.productoId, nombre: j.nombre, codigo: 'INV-' + j.referencia, precio: j.precio, costo: j.precio ? Math.round(j.precio * 0.6) : null, ficha }); }
        datos.modelos.push(m);
      }
      return datos;
    },
  });
}

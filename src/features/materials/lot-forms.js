// Lotes de material (Etapa 6): compra de material (crea el lote), detalle con su historial y movimientos con motivo
// (salida, merma, ajuste) y ley verificada.

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { html, montar } from '../../ui/html.js';
import { dinero, fecha, folio, etiquetaMedio, OPCIONES_MEDIO } from '../../ui/format.js';
import { pedirHoja } from '../../core/navigation.js';
import { obtenerAjustes } from '../../core/state.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton } from '../../ui/components/fields.js';
import { segmentos, conectarSegmentos, chips } from '../../ui/components/segmented.js';
import { lineas, seccion, nota } from '../../ui/components/cards.js';
import { fila, lista } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';
import { comprarMaterial, moverLote, verificarLeyLote } from '../../operations/materials.js';
import { venderMaterial } from '../../operations/sales.js';
import { totalesVenta } from '../../business/sales-rules.js';
import { estadoMedicion, pesarConGramera } from '../../operations/medicion.js';
import { situacionLote, movimientosDeLote, leyDeQuilates, finoDe, TIPOS_MOVIMIENTO, precioGramoSugerido, costoDisponible } from '../../business/materials-rules.js';
import { compararTexto } from '../../business/text.js';

/** Gramos con hasta 3 decimales: 10.5 → "10,5 g". */
export function gramos(n) {
  return (Number(n) || 0).toLocaleString('es', { maximumFractionDigits: 3 }) + ' g';
}

const NOMBRE_MOVIMIENTO = { entrada: 'Entrada', salida: 'Salida', consumo: 'Consumo', merma: 'Merma', ajuste: 'Ajuste' };

/** Compra de material: elige material, pesos, ley (o quilates), costo y medio de pago. */
export function abrirCompraMaterial({ materialId } = {}) {
  const materiales = listar('materiales').filter((m) => m.activo !== false);
  if (!materiales.length) { notificar('Primero crea un material (por ejemplo, Oro 18k).', { tipo: 'error' }); return; }
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Comprar material',
    paso: 'Se crea un lote con su código; el pago sale de la caja como compra de inventario',
    cuerpo: html`
      ${campo({ id: 'l_material', etiqueta: 'Material', tipo: 'select', opciones: materiales.map((m) => [m.id, m.nombre]), valor: materialId || materiales[0].id })}
      ${campo({ id: 'l_descripcion', etiqueta: 'Descripción', placeholder: 'Ej. Cadena rota, chatarra, lingote' })}
      ${campo({ id: 'l_vendedor', etiqueta: 'A quién se le compró', placeholder: 'Nombre (opcional)' })}
      ${filaCampos(campo({ id: 'l_pesoBruto', etiqueta: 'Peso bruto (g)', tipo: 'number', modo: 'decimal', placeholder: '0' }), campo({ id: 'l_pesoNeto', etiqueta: 'Peso neto (g)', tipo: 'number', modo: 'decimal', placeholder: '0' }))}
      ${estadoMedicion().conectada ? boton({ texto: 'Pesar con la gramera', accion: 'pesar', bloque: true }) : ''}
      ${filaCampos(campo({ id: 'l_quilates', etiqueta: 'Quilates', tipo: 'number', modo: 'decimal', placeholder: 'Ej. 18' }), campo({ id: 'l_ley', etiqueta: 'Ley declarada (milésimas)', tipo: 'number', modo: 'decimal', placeholder: 'Ej. 750' }))}
      ${campo({ id: 'l_leyVerificada', etiqueta: 'Ley verificada (milésimas)', tipo: 'number', modo: 'decimal', placeholder: 'Si se midió', ayuda: 'Si se midió, es la que vale para calcular el fino.' })}
      ${filaCampos(campo({ id: 'l_costo', etiqueta: 'Costo total', tipo: 'number', dinero: true, placeholder: '0' }), campo({ id: 'l_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() }))}
      <div class="campo"><span class="etiqueta-campo">Forma de pago</span>${segmentos('medio-material', OPCIONES_MEDIO, 'efectivo')}</div>
      <p class="nota" data-fino></p>
      ${campo({ id: 'l_notas', etiqueta: 'Notas', tipo: 'textarea' })}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Registrar compra', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const $ = (s) => el.querySelector(s);
  const medio = conectarSegmentos(el, 'medio-material');
  // Quilates → ley declarada (se puede corregir a mano).
  $('#l_quilates').addEventListener('input', () => { const ley = leyDeQuilates($('#l_quilates').value); if (ley) $('#l_ley').value = ley; calcular(); });
  const calcular = () => {
    const neto = Number($('#l_pesoNeto').value) || 0;
    const ley = Number($('#l_leyVerificada').value) || Number($('#l_ley').value) || 0;
    const costo = Number($('#l_costo').value) || 0;
    const fino = finoDe(neto, ley);
    $('[data-fino]').textContent = neto > 0 && ley > 0 ? `Fino: ${gramos(fino)}${costo > 0 && fino > 0 ? ` · ${dinero(costo / fino)} por gramo fino` : ''}` : '';
  };
  ['#l_pesoNeto', '#l_ley', '#l_leyVerificada', '#l_costo'].forEach((s) => $(s).addEventListener('input', calcular));
  // Etapa 7 (D-70): con una gramera conectada, el peso neto se puede medir; si luego se cambia a mano, queda escrito.
  let medicion = null;
  const pesar = $('[data-accion="pesar"]');
  if (pesar) pesar.addEventListener('click', async () => {
    const r = await operar(el, pesar, () => pesarConGramera());
    if (r.ok && r.valor) { $('#l_pesoNeto').value = r.valor.valor; medicion = r.valor.medicion; calcular(); notificar(`Peso medido: ${gramos(r.valor.valor)}.`); }
  });
  $('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  $('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => comprarMaterial(valor(el, 'l_material'), {
      descripcion: valor(el, 'l_descripcion'), vendedor: valor(el, 'l_vendedor'), pesoBruto: valor(el, 'l_pesoBruto'), pesoNeto: valor(el, 'l_pesoNeto'),
      leyDeclarada: valor(el, 'l_ley'), leyVerificada: valor(el, 'l_leyVerificada'), costo: valor(el, 'l_costo'), fecha: valor(el, 'l_fecha'),
      metodo: medio() || 'efectivo', notas: valor(el, 'l_notas'), medicion,
    }));
    if (r.ok) { await capa.cerrar(); notificar(`Compra registrada: lote ${r.valor.lote.codigo}.`, { tipo: 'exito' }); }
  });
}

/** Detalle de un lote: situación, historial de movimientos y acciones. */
export function abrirLote({ id }) {
  const lote = listar('lotes').find((l) => l.id === id);
  if (!lote) return;
  const material = listar('materiales').find((m) => m.id === lote.materialId) || null;
  const movs = listar('movimientosMaterial');
  const s = situacionLote(lote, movs, material, hoy());
  const historial = movimientosDeLote(lote.id, movs).reverse();
  // Origen: compra (con su gasto) o pago de un cliente con oro o plata (bloque 2b, con su venta).
  const deCliente = !!lote.origen && lote.origen.tipo === 'pagoCliente';
  const gasto = !deCliente && lote.origen && lote.origen.id ? listar('gastos').find((g) => g.id === lote.origen.id) : null;
  const venta = deCliente && lote.origen.id ? listar('ventas').find((v) => v.id === lote.origen.id) : null;
  const capa = abrirHoja({
    titulo: `Lote ${lote.codigo}`,
    paso: `${material ? material.nombre : 'Material'} · ${s.estado === 'agotado' ? 'Agotado' : 'Disponible'}`,
    cuerpo: html`
      ${lineas([
        ['Queda', gramos(s.disponible), 'fuerte'],
        ['Ley', `${s.ley || '—'}${lote.leyVerificada !== '' && lote.leyVerificada !== undefined ? ' (verificada)' : ' (declarada)'}`],
        ['Fino', gramos(s.fino)],
        ['Costo de lo que queda', dinero(s.costo)],
        s.valorReferencia !== null ? ['Valor a precio de referencia', dinero(s.valorReferencia)] : null,
      ])}
      ${seccion(deCliente ? 'Recibido como pago' : 'Datos de la compra', lineas([
        ['Fecha', fecha(lote.fecha)],
        deCliente ? ['Origen', `Pago de cliente${venta ? ` · venta${venta.folio ? ' ' + folio(venta.folio) : ''} del ${fecha(venta.fecha)}` : ''}`] : null,
        lote.descripcion ? ['Descripción', lote.descripcion] : null,
        lote.vendedor ? [deCliente ? 'Cliente' : 'Vendedor', lote.vendedor] : null,
        ['Peso bruto / neto', `${gramos(lote.pesoBruto)} / ${gramos(lote.pesoNeto)}`],
        lote.medicion ? ['Peso neto medido con', `${lote.medicion.dispositivo} · ${fecha(lote.medicion.fecha)}`] : null,
        ['Ley declarada', lote.leyDeclarada === '' ? '—' : String(lote.leyDeclarada)],
        ['Ley verificada', lote.leyVerificada === '' ? 'Sin verificar' : String(lote.leyVerificada)],
        [deCliente ? 'Valor acordado (costo)' : 'Costo total', dinero(lote.costo)],
        gasto ? ['Pagado con', etiquetaMedio(gasto.metodo || 'efectivo')] : null,
        lote.notas ? ['Notas', lote.notas] : null,
      ]))}
      <section class="seccion" data-zona="movimientos-lote"><h3 class="seccion-titulo">Historial</h3>
        ${lista(historial.map((m) => fila({
          icono: TIPOS_MOVIMIENTO[m.tipo] > 0 && !(m.tipo === 'ajuste' && m.peso < 0) ? 'inventario' : 'atras', flecha: false,
          titulo: `${NOMBRE_MOVIMIENTO[m.tipo] || m.tipo} · ${fecha(m.fecha)}`, sub: m.motivo,
          valor: `${(TIPOS_MOVIMIENTO[m.tipo] || 0) * m.peso < 0 ? '-' : '+'}${gramos(Math.abs(m.peso))}`,
          valorClase: (TIPOS_MOVIMIENTO[m.tipo] || 0) * m.peso < 0 ? 'neg' : 'pos',
        })))}</section>
      <div class="acciones-lote">
        ${s.disponible > 0 ? boton({ texto: 'Vender material', accion: 'vender', tipo: 'primario', bloque: true }) : ''}
        ${s.disponible > 0 ? boton({ texto: 'Registrar salida, merma o ajuste', accion: 'mover', bloque: true }) : boton({ texto: 'Registrar ajuste', accion: 'mover', bloque: true })}
        ${boton({ texto: 'Ley verificada', accion: 'ley', bloque: true, tipo: 'texto' })}
      </div>`,
  });
  const el = capa.elemento;
  const vender = el.querySelector('[data-accion="vender"]');
  if (vender) vender.addEventListener('click', () => abrirVentaMaterial(lote, material, s.disponible, capa));
  el.querySelector('[data-accion="mover"]').addEventListener('click', () => abrirMovimiento(lote, s.disponible));
  el.querySelector('[data-accion="ley"]').addEventListener('click', () => abrirLeyVerificada(lote));
}

/** Cómo paga el proveedor el material: ahora (entra a la caja) o después (queda por cobrar). */
const OPCIONES_VENTA_MATERIAL = [...OPCIONES_MEDIO, ['credito', 'Paga después']];

/**
 * Venta de material (D-85): gramos × precio por gramo, a un proveedor (el material se les vende a los mismos
 * proveedores), en efectivo, tarjeta / transferencia o después (queda por cobrar al proveedor). Queda como una venta y el dinero entra a la caja; los gramos
 * salen del lote.
 */
function abrirVentaMaterial(lote, material, disponible, capaLote) {
  const proveedores = listar('proveedores').slice().sort((a, b) => compararTexto(a.nombre, b.nombre));
  if (!proveedores.length) { notificar('Primero registra el proveedor al que le vendes, en Más › Proveedores.', { tipo: 'error' }); return; }
  const sugerido = precioGramoSugerido(material, lote, hoy());
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Vender material',
    paso: `${lote.codigo} · ${material ? material.nombre : 'Material'} · Queda ${gramos(disponible)}`,
    cuerpo: html`
      ${campo({ id: 'vm_proveedor', etiqueta: 'Proveedor al que le vendes', tipo: 'select', opciones: [['', 'Elige el proveedor'], ...proveedores.map((c) => [c.id, c.nombre])] })}
      ${filaCampos(
        campo({ id: 'vm_pesoVenta', etiqueta: 'Gramos que vendes', tipo: 'number', modo: 'decimal', placeholder: '0', ayuda: `Máximo ${gramos(disponible)}` }),
        campo({ id: 'vm_precioGramo', etiqueta: 'Precio por gramo', tipo: 'number', dinero: true, valor: sugerido || '', placeholder: '0', ayuda: sugerido ? 'Sugerido: precio de referencia × ley.' : 'Escribe el precio acordado.' }))}
      <div class="totales" data-cuenta-venta-material></div>
      <div class="campo"><span class="etiqueta-campo">¿Cómo te paga?</span>${segmentos('medio-venta-material', OPCIONES_VENTA_MATERIAL, 'efectivo')}</div>
      <div data-zona-despues hidden>
        ${campo({ id: 'vm_abonoIni', etiqueta: 'Te paga algo ahora · opcional', tipo: 'number', dinero: true, placeholder: '0' })}
        <div class="campo"><span class="etiqueta-campo">¿Con qué?</span>${segmentos('medio-abono-material', OPCIONES_MEDIO, 'efectivo')}</div>
        <p class="nota">Queda pendiente: <strong data-pendiente-proveedor></strong>. Lo cobras después desde la ficha del proveedor.</p>
      </div>
      ${campo({ id: 'vm_notas', etiqueta: 'Notas (opcional)', tipo: 'textarea' })}
      ${nota('Queda registrada como una venta a nombre del proveedor: el dinero entra al flujo de caja y los gramos salen de este lote.')}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Registrar venta', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const $ = (q) => el.querySelector(q);
  const medioAbono = conectarSegmentos(el, 'medio-abono-material');
  const medio = conectarSegmentos(el, 'medio-venta-material', (m) => { $('[data-zona-despues]').hidden = m !== 'credito'; calcular(); });
  const calcular = () => {
    const peso = Number($('#vm_pesoVenta').value) || 0;
    const precio = Number($('#vm_precioGramo').value) || 0;
    const zona = $('[data-cuenta-venta-material]');
    const pendiente = $('[data-pendiente-proveedor]');
    if (!(peso > 0 && precio > 0)) { montar(zona, html``); pendiente.textContent = '—'; return; }
    const subtotal = Math.round(peso * precio * 100) / 100;
    const total = totalesVenta([{ precioUnit: subtotal, cantidad: 1 }], { tipo: 'monto', valor: 0 }, obtenerAjustes().impuesto).total;
    const costo = costoDisponible(lote, Math.min(peso, disponible));
    pendiente.textContent = dinero(Math.max(0, total - Math.min(Math.max(0, Number($('#vm_abonoIni').value) || 0), total)));
    montar(zona, html`<p class="nota calculo-metal" data-venta-material-cuenta>${gramos(peso)} × ${dinero(precio)} por gramo = ${dinero(subtotal)}</p>
      ${lineas([
        ['Total a cobrar', dinero(total), 'fuerte total'],
        ['Costo de esos gramos', dinero(costo)],
        ['Ganancia', dinero(subtotal - costo), '', subtotal - costo >= 0 ? 'pos' : 'neg'],
      ])}${peso > disponible ? nota(`El lote solo tiene ${gramos(disponible)}.`) : ''}`);
  };
  ['#vm_pesoVenta', '#vm_precioGramo', '#vm_abonoIni'].forEach((q) => $(q).addEventListener('input', calcular));
  calcular();
  $('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  $('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const m = medio() || 'efectivo';
    const r = await operar(el, e.currentTarget, () => venderMaterial(lote.id, {
      proveedorId: valor(el, 'vm_proveedor'), peso: valor(el, 'vm_pesoVenta'), precioGramo: valor(el, 'vm_precioGramo'), medio: m, notas: valor(el, 'vm_notas'),
      montos: m === 'credito' ? { abonoInicial: valor(el, 'vm_abonoIni'), medioAbono: medioAbono() || 'efectivo' } : {},
    }));
    if (r.ok) {
      await capa.cerrar();
      if (capaLote) await capaLote.cerrar();
      const v = r.valor.venta;
      const debe = v.fiado ? v.total - (v.abonos || []).reduce((s, a) => s + a.monto, 0) : 0;
      notificar(`Venta registrada: ${dinero(v.total)}${debe > 0 ? ` · te debe ${dinero(debe)}` : ''}. Quedan ${gramos(r.valor.queda)} en el lote.`, { tipo: 'exito' });
      pedirHoja('venta:ver', { ventaId: r.valor.venta.id });
    }
  });
}

/** Movimiento manual del lote: salida, merma o ajuste (con motivo). */
function abrirMovimiento(lote, disponible) {
  const tipos = disponible > 0 ? [['salida', 'Salida'], ['merma', 'Merma'], ['ajuste', 'Ajuste']] : [['ajuste', 'Ajuste']];
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Movimiento del lote',
    paso: `${lote.codigo} · Queda ${gramos(disponible)}`,
    cuerpo: html`
      ${chips('tipo-mov', tipos, tipos[0][0])}
      ${campo({ id: 'v_pesoMovimiento', etiqueta: 'Gramos', tipo: 'number', modo: 'decimal', placeholder: '0', ayuda: 'En un ajuste: positivo suma, con − resta.' })}
      ${campo({ id: 'v_motivoMaterial', etiqueta: 'Motivo', placeholder: 'Ej. Entregado al taller, repesado' })}
      ${campo({ id: 'v_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() })}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Registrar', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const tipo = conectarSegmentos(el, 'tipo-mov');
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => moverLote(lote.id, { tipo: tipo() || tipos[0][0], peso: valor(el, 'v_pesoMovimiento'), motivo: valor(el, 'v_motivoMaterial'), fecha: valor(el, 'v_fecha') }));
    if (r.ok) { await capa.cerrar(); notificar(`Movimiento registrado. Queda ${gramos(r.valor.disponible)}.`, { tipo: 'exito' }); }
  });
}

/** Ley verificada (medición posterior). Vacía = sin verificar. */
function abrirLeyVerificada(lote) {
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Ley verificada',
    paso: `${lote.codigo} · Declarada ${lote.leyDeclarada === '' ? '—' : lote.leyDeclarada}`,
    cuerpo: html`${campo({ id: 'v_ley', etiqueta: 'Ley verificada (milésimas)', tipo: 'number', modo: 'decimal', valor: lote.leyVerificada === '' ? '' : lote.leyVerificada, placeholder: 'Ej. 740' })}
      ${nota('La ley verificada reemplaza a la declarada para calcular el fino y el valor. Déjala vacía si no se midió.')}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Guardar', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => verificarLeyLote(lote.id, valor(el, 'v_ley')));
    if (r.ok) { await capa.cerrar(); notificar('Ley guardada.', { tipo: 'exito' }); }
  });
}

// Asistente de venta: forma de pago, confirmación antes de cobrar y "Venta registrada" (L2763–2834, L3174–3202).

import { obtenerAjustes } from '../../core/state.js';
import { pedirHoja } from '../../core/navigation.js';
import { hoy } from '../../core/clock.js';
import { html, montar } from '../../ui/html.js';
import { dinero, fecha, MEDIOS, OPCIONES_MEDIO } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, acciones } from '../../ui/components/fields.js';
import { camposMetal, conectarMetal } from '../../ui/components/metal-payment.js';
import { listar } from '../../operations/consultas.js';
import { segmentos, conectarSegmentos } from '../../ui/components/segmented.js';
import { lineas, seccion, nota } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { generarFactura } from '../../operations/invoices.js';
import { pagosVenta, saldoACredito, totalesVenta, valorMetalEscrito } from '../../business/sales-rules.js';
import { valorDeMetal, leyDeQuilates } from '../../business/materials-rules.js';

/** Cómo paga el cliente lo que falta en un intercambio (lo que no cubre el oro o la plata). */
const OPCIONES_RESTO = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta / Transferencia'], ['credito', 'Queda a crédito']];

/**
 * Pago que se guarda según lo elegido en la pantalla. Intercambio: primero el oro o la plata por su valor acordado; lo
 * que falta se paga en efectivo o tarjeta, o queda a crédito. Mixto: efectivo y tarjeta (sin metal: ahora es
 * «Intercambio»). Así cada forma de pago solo usa sus propios montos aunque antes se haya escrito en otra.
 */
export function pagoAGuardar(est) {
  const m = est.montos;
  if (est.medio === 'intercambio') {
    const total = totalesVenta(est.carrito, est.descuento, obtenerAjustes().impuesto).total;
    const falta = Math.max(0, total - valorMetalEscrito(m, total));
    const resto = m.restoMedio || 'efectivo';
    return { medio: 'intercambio', montos: { metal: m.metal || null, efectivo: resto === 'efectivo' ? falta : 0, tarjeta: resto === 'tarjeta' ? falta : 0 } };
  }
  if (est.medio === 'mixto') return { medio: 'mixto', montos: { metal: null, efectivo: m.efectivo, tarjeta: m.tarjeta } };
  return { medio: est.medio, montos: m };
}

/** Pinta los campos según el medio (crédito: abono inicial; intercambio: oro o plata y lo que falta; mixto: efectivo + tarjeta). */
export function pintarPago(zona, est) {
  const aj = obtenerAjustes();
  const m = est.montos;
  let contenido = '';
  if (est.medio === 'credito') {
    contenido = html`
      ${campo({ id: 'f_abonoIni', etiqueta: `Abono inicial (${aj.moneda}) · opcional`, tipo: 'number', dinero: true, valor: m.abonoInicial || '', placeholder: '0' })}
      <div class="campo"><span class="etiqueta-campo">Medio del abono inicial</span>${segmentos('medio-abono', OPCIONES_MEDIO, m.medioAbono)}</div>
      <p class="nota">Saldo a crédito: <strong data-resto></strong></p>`;
  } else if (est.medio === 'intercambio') {
    const materiales = listar('materiales').filter((x) => x.activo !== false);
    if (!materiales.length) {
      contenido = nota('Para recibir oro o plata como pago, primero crea el material (por ejemplo «Oro 18 k» o «Plata 925») en Más › Materiales, con su precio de referencia.');
    } else {
      if (!m.metal) m.metal = { valor: '' };
      contenido = html`
        ${nota('El cliente entrega oro o plata como pago, completo o en parte.')}
        ${camposMetal('vm', materiales, m.metal)}
        <div class="totales" data-cuenta-intercambio></div>
        <div class="campo"><span class="etiqueta-campo">¿Cómo paga lo que falta?</span>${segmentos('resto-medio', OPCIONES_RESTO, m.restoMedio || 'efectivo')}</div>
        ${nota('El metal entra como un lote nuevo de materiales; no entra a la caja. Si la venta se anula o se devuelve, esa parte se le devuelve en efectivo.')}
        <p class="nota" data-linea-credito>Queda a crédito: <strong data-resto></strong></p>`;
    }
  } else if (est.medio === 'mixto') {
    contenido = html`
      ${filaCampos(campo({ id: 'f_efectivo', etiqueta: `Efectivo (${aj.moneda})`, tipo: 'number', dinero: true, valor: m.efectivo || '', placeholder: '0' }), campo({ id: 'f_tarjeta', etiqueta: `Tarjeta / Transferencia (${aj.moneda})`, tipo: 'number', dinero: true, valor: m.tarjeta || '', placeholder: '0' }))}
      <p class="nota">Lo que quede se registra como saldo a crédito: <strong data-resto></strong></p>`;
  }
  montar(zona, html`${contenido}`);
  conectarSegmentos(zona, 'medio-abono', (v) => { m.medioAbono = v; });
  conectarSegmentos(zona, 'resto-medio', (v) => { m.restoMedio = v; actualizarResto(zona, est); });
  if (zona.querySelector('[data-pago-metal="vm"]')) {
    const materiales = listar('materiales');
    conectarMetal(zona, 'vm', {
      leyDeQuilates,
      calcular: (id, peso, ley) => valorDeMetal(materiales.find((x) => x.id === id), { peso, ley }, hoy()),
      alCambiar: (datos) => { m.metal = datos; actualizarResto(zona, est); },
    });
  }
  actualizarResto(zona, est);
}

/** Guarda en el estado lo que se escribe en los montos de pago (se conecta una sola vez a la zona). */
export function leerMontosPago(e, est) {
  const m = est.montos;
  if (e.target.id === 'f_abonoIni') m.abonoInicial = Number(e.target.value) || 0;
  if (e.target.id === 'f_efectivo') m.efectivo = Number(e.target.value) || 0;
  if (e.target.id === 'f_tarjeta') m.tarjeta = Number(e.target.value) || 0;
}

/** Actualiza lo que falta y el saldo a crédito que se muestran (updateRest, L2782–2789). */
export function actualizarResto(zona, est) {
  const t = totalesVenta(est.carrito, est.descuento, obtenerAjustes().impuesto).total;
  const pago = pagoAGuardar(est);
  // Intercambio (pedido del dueño): total de la venta − valor del oro o la plata = lo que falta por pagar.
  const cuenta = zona.querySelector('[data-cuenta-intercambio]');
  if (cuenta) {
    const oro = Number(est.montos.metal && est.montos.metal.valor) || 0;
    montar(cuenta, html`${lineas([
      ['Total de la venta', dinero(t)],
      ['Menos el oro o la plata', '−' + dinero(oro)],
      oro > t ? ['El oro o la plata vale más que la venta', dinero(oro - t), '', 'neg'] : ['Falta por pagar', dinero(Math.max(0, t - oro)), 'fuerte total'],
    ])}${oro > t ? nota('No se puede recibir más de lo que vale la venta: baja el peso o el precio por gramo, o agrega otro producto.') : ''}`);
  }
  const linea = zona.querySelector('[data-linea-credito]');
  if (linea) linea.hidden = (est.montos.restoMedio || 'efectivo') !== 'credito';
  const el = zona.querySelector('[data-resto]');
  if (el) el.textContent = dinero(saldoACredito(pago.medio, t, pago.montos));
}

/** Pantalla de confirmación antes de cobrar (openConfirmarVenta, L2791–2834). Llama a `alConfirmar` al aceptar. */
export function confirmarCobro(est, alConfirmar) {
  const aj = obtenerAjustes();
  const t = totalesVenta(est.carrito, est.descuento, aj.impuesto);
  const pago = pagoAGuardar(est);
  const pg = pagosVenta(pago.medio, t.total, pago.montos, { hoy: hoy(), nuevoId: () => '' });
  const pagado = pg.pagos.reduce((s, a) => s + (Number(a.monto) || 0), 0);
  let pagoTxt;
  if (est.medio === 'credito') pagoTxt = `A crédito · abono inicial ${dinero(pagado)} · saldo ${dinero(t.total - pagado)}`;
  else if (est.medio === 'mixto' || est.medio === 'intercambio') {
    pagoTxt = [...pg.pagos.map((a) => `${MEDIOS[a.metodo] || 'Efectivo'} ${dinero(a.monto)}`), t.total - pagado > 0.005 ? `a crédito ${dinero(t.total - pagado)}` : ''].filter(Boolean).join(' · ');
  } else pagoTxt = `${MEDIOS[est.medio] || est.medio} · pagado completo`;
  const capa = abrirHoja({
    titulo: 'Confirmar venta',
    paso: 'Revisa antes de cobrar',
    cuerpo: html`
      <div class="totales">${lineas([['Cliente', est.cliente.nombre], ['Fecha', fecha(hoy())]])}</div>
      ${seccion('Productos', html`<div class="totales">${lineas(est.carrito.map((it) => [`${it.cantidad} × ${it.nombre}`, dinero(it.precioUnit * it.cantidad)]))}</div>`)}
      ${seccion('Cobro', html`<div class="totales">${lineas([
        ['Suma de productos', dinero(t.suma)],
        t.descuentoMonto > 0 ? ['Descuento', '-' + dinero(t.descuentoMonto)] : null,
        t.impuesto > 0 ? [`Impuesto (${aj.impuesto}%)`, dinero(t.impuesto)] : null,
        ['Total a cobrar', dinero(t.total), 'fuerte total'],
        ['Forma de pago', pagoTxt],
      ])}</div>`)}
      ${est.notas ? nota(`Notas: ${est.notas}`) : ''}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Confirmar cobro', accion: 'confirmar', tipo: 'primario' }]),
  });
  capa.elemento.querySelector('[data-accion="volver"]').addEventListener('click', capa.cerrar);
  capa.elemento.querySelector('[data-accion="confirmar"]').addEventListener('click', (e) => alConfirmar(capa, e.currentTarget));
}

/**
 * "Venta registrada": total, ganancia y opción de generar la factura ahora (L3174–3202).
 * También se muestra al entregar un pedido, encargo o apartado (dic-2026), con otro título.
 */
export function mostrarVentaRegistrada(v, titulo = 'Venta registrada') {
  const capa = abrirHoja({
    titulo,
    paso: `Cliente: ${v.clienteNombre} · ${fecha(v.fecha)}`,
    cuerpo: html`
      <div class="totales">${lineas([[v.fiado ? 'Total de la venta' : 'Total cobrado', dinero(v.total), 'fuerte total'], ['Ganancia de esta venta', dinero(v.gananciaEstimada), '', v.gananciaEstimada >= 0 ? 'pos' : 'neg']])}</div>
      ${nota('La factura es opcional: puedes generarla ahora para enviársela al cliente, o hacerlo más tarde desde esta misma venta.')}`,
    pie: acciones([{ texto: 'Listo, sin factura', accion: 'listo' }, { texto: 'Generar factura', accion: 'factura', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="listo"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="factura"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => generarFactura(v.id));
    if (r.ok) { await capa.cerrar(); notificar('Factura generada.', { tipo: 'exito' }); pedirHoja('factura:ver', { ventaId: v.id }); }
  });
}

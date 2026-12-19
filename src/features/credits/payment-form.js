// Abono a una venta a crédito (RC-04): monto (se limita al saldo), fecha, nota y medio.
// Créditos (dic-2026): el monto empieza VACÍO (antes venía lleno con el saldo y era fácil registrar un pago completo
// por error); "Usar el saldo completo" lo llena a propósito. Los abonos de una venta a crédito se pueden corregir o
// eliminar tocándolos.

import { medioDeDinero, esPagoEnMetal } from '../../business/medios.js';
import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { html } from '../../ui/html.js';
import { dinero, fecha, folio, etiquetaMedio, OPCIONES_MEDIO, OPCION_METAL, opcionDeMedio } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { confirmar } from '../../ui/overlays/dialog.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, botonTexto } from '../../ui/components/fields.js';
import { segmentos, conectarSegmentos } from '../../ui/components/segmented.js';
import { camposMetal, conectarMetal } from '../../ui/components/metal-payment.js';
import { seccion, tarjetaLineas, nota } from '../../ui/components/cards.js';
import { fila, lista, alTocarFila } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';
import { abonarVenta, abonarConMetal, corregirAbono, eliminarAbono } from '../../operations/credits.js';
import { saldoVenta, abonadoVenta, puedeCorregirAbonos } from '../../business/payments.js';
import { compararTexto } from '../../business/text.js';
import { valorDeMetal, leyDeQuilates } from '../../business/materials-rules.js';

const gramos = (n) => (Number(n) || 0).toLocaleString('es', { maximumFractionDigits: 3 }) + ' g';

const textoAbono = (a) => `${fecha(a.fecha)}${etiquetaMedio(a.metodo) ? ' · ' + etiquetaMedio(a.metodo) : ''}`;

export function abrirAbono(ventaId, alVolver) {
  const v = listar('ventas').find((x) => x.id === ventaId);
  if (!v) return;
  const saldo = saldoVenta(v);
  const abonos = (v.abonos || []).slice().sort((a, b) => compararTexto(b.fecha, a.fecha));
  const corregibles = puedeCorregirAbonos(v);
  // Bloque 2b: el cliente puede abonar con oro o plata si hay materiales creados.
  const materiales = listar('materiales').filter((m) => m.activo !== false);
  const opciones = materiales.length ? [...OPCIONES_MEDIO, OPCION_METAL] : OPCIONES_MEDIO;
  const volver = async () => { await capa.cerrar(); if (alVolver) alVolver(); };
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Registrar abono',
    paso: `${v.clienteNombre} · ${v.folio ? folio(v.folio) + ' · ' : ''}${fecha(v.fecha)}`,
    cuerpo: html`
      ${tarjetaLineas([['Total de la venta', dinero(v.total)], ['Abonado', dinero(abonadoVenta(v)), '', 'pos'], ['Saldo pendiente', dinero(saldo), 'fuerte', saldo > 0 ? 'neg' : 'pos']])}
      ${saldo > 0 ? html`
        <div class="campo"><span class="etiqueta-campo">Medio de pago</span>${segmentos('medio', opciones, 'efectivo')}</div>
        <div data-zona="dinero">
          ${campo({ id: 'ab_monto', etiqueta: 'Monto que te pagan', tipo: 'number', dinero: true, valor: '', placeholder: 'Ej. 20000', ayuda: `Falta por pagar ${dinero(saldo)}.` })}
          ${botonTexto(`Usar el saldo completo (${dinero(saldo)})`, 'saldo-completo')}
        </div>
        ${materiales.length ? html`<div data-zona="metal" hidden>
          ${camposMetal('abm', materiales)}
          ${nota(`El metal entra como un lote nuevo de materiales y el valor acordado baja la deuda (hasta ${dinero(saldo)}). No entra a la caja. Este abono no se puede corregir ni borrar después.`)}
        </div>` : ''}
        ${campo({ id: 'ab_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() })}
        ${campo({ id: 'ab_nota', etiqueta: 'Nota (opcional)', placeholder: 'Ej. Nequi, transferencia, número de recibo' })}`
        : nota('Esta venta ya está pagada por completo.')}
      ${abonos.length ? seccion('Abonos registrados', corregibles
        ? html`${lista(abonos.map((a) => fila({ datos: { abono: a.id }, titulo: textoAbono(a), sub: [a.nota, a.corregido ? `Corregido el ${fecha(a.corregido)}` : ''].filter(Boolean).join(' · ') || (esPagoEnMetal(a) ? 'Toca para ver el detalle' : 'Toca para corregir o eliminar'), valor: dinero(a.monto), valorClase: 'pos' })))}
            ${nota('¿Registraste un abono con un valor equivocado? Tócalo para corregirlo o eliminarlo.')}`
        : tarjetaLineas(abonos.map((a) => [`${textoAbono(a)}${a.nota ? ' · ' + a.nota : ''}`, dinero(a.monto)]))) : ''}`,
    pie: acciones(saldo > 0 ? [{ texto: 'Volver', accion: 'volver' }, { texto: 'Registrar abono', accion: 'guardar', tipo: 'primario' }] : [{ texto: 'Volver', accion: 'volver' }]),
    alAtras: alVolver ? volver : null,
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="volver"]').addEventListener('click', volver);
  const medio = conectarSegmentos(el, 'medio', (m) => {
    el.querySelector('[data-zona="dinero"]').hidden = m === 'metal';
    const zm = el.querySelector('[data-zona="metal"]');
    if (zm) zm.hidden = m !== 'metal';
  });
  const leerMetal = conectarMetal(el, 'abm', {
    leyDeQuilates,
    calcular: (id, peso, ley) => valorDeMetal(materiales.find((m) => m.id === id), { peso, ley }, valor(el, 'ab_fecha') || hoy()),
  });
  const todo = el.querySelector('[data-accion="saldo-completo"]');
  if (todo) todo.addEventListener('click', () => { const m = el.querySelector('#ab_monto'); m.value = String(saldo); m.focus(); });
  const guardar = el.querySelector('[data-accion="guardar"]');
  if (guardar) guardar.addEventListener('click', async () => {
    const r = await operar(el, guardar, () => (medio() === 'metal'
      ? abonarConMetal(v.id, { ...leerMetal(), fecha: valor(el, 'ab_fecha'), nota: valor(el, 'ab_nota') })
      : abonarVenta(v.id, { monto: valor(el, 'ab_monto'), fecha: valor(el, 'ab_fecha'), nota: valor(el, 'ab_nota'), metodo: medio() || 'efectivo' })));
    if (r.ok) {
      const quedan = saldoVenta(r.valor);
      notificar(`Abono de ${dinero(r.valor.abonos[r.valor.abonos.length - 1].monto)} registrado. ${quedan > 0 ? `Saldo: ${dinero(quedan)}.` : 'Venta pagada por completo.'}`, { tipo: 'exito' });
      await volver();
    }
  });
  alTocarFila(el, 'abono', async (abonoId) => { await capa.cerrar(); abrirCorreccion(v.id, abonoId, () => abrirAbono(v.id, alVolver)); });
}

/** Corregir o eliminar un abono ya registrado (solo ventas a crédito). */
export function abrirCorreccion(ventaId, abonoId, alVolver) {
  const v = listar('ventas').find((x) => x.id === ventaId);
  const a = v && (v.abonos || []).find((x) => x.id === abonoId);
  if (!a) { if (alVolver) alVolver(); return; }
  if (esPagoEnMetal(a)) { verAbonoEnMetal(v, a, alVolver); return; }
  const maximo = saldoVenta(v) + Number(a.monto || 0);
  const volver = async () => { await capa.cerrar(); if (alVolver) alVolver(); };
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: 'Corregir abono',
    paso: `${v.clienteNombre} · ${v.folio ? folio(v.folio) + ' · ' : ''}${fecha(v.fecha)}`,
    cuerpo: html`
      ${tarjetaLineas([['Total de la venta', dinero(v.total)], ['Monto registrado', dinero(a.monto), 'fuerte'], ['Máximo para este abono', dinero(maximo)]])}
      ${filaCampos(
        campo({ id: 'ca_monto', etiqueta: 'Monto correcto', tipo: 'number', dinero: true, valor: a.monto, ayuda: `Hasta ${dinero(maximo)}.` }),
        campo({ id: 'ca_fecha', etiqueta: 'Fecha', tipo: 'date', valor: a.fecha }))}
      ${campo({ id: 'ca_nota', etiqueta: 'Nota (opcional)', valor: a.nota || '', placeholder: 'Ej. Nequi, transferencia, número de recibo' })}
      <div class="campo"><span class="etiqueta-campo">Medio de pago</span>${segmentos('medio-ca', OPCIONES_MEDIO, opcionDeMedio(medioDeDinero(a.metodo)))}</div>
      ${nota('Al guardar, el saldo de la venta y la caja del día del abono se recalculan con el monto correcto.')}
      ${botonTexto('Eliminar este abono', 'eliminar', true)}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }, { texto: 'Guardar corrección', accion: 'guardar', tipo: 'primario' }]),
    alAtras: alVolver ? volver : null,
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="volver"]').addEventListener('click', volver);
  const medio = conectarSegmentos(el, 'medio-ca');
  const guardar = el.querySelector('[data-accion="guardar"]');
  guardar.addEventListener('click', async () => {
    const r = await operar(el, guardar, () => corregirAbono(v.id, a.id, { monto: valor(el, 'ca_monto'), fecha: valor(el, 'ca_fecha'), nota: valor(el, 'ca_nota'), metodo: medio() || 'efectivo' }, dinero));
    if (r.ok) { const quedan = saldoVenta(r.valor); notificar(`Abono corregido. ${quedan > 0 ? `Saldo: ${dinero(quedan)}.` : 'Venta pagada por completo.'}`, { tipo: 'exito' }); await volver(); }
  });
  const borrar = el.querySelector('[data-accion="eliminar"]');
  borrar.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: '¿Eliminar este abono?', mensaje: `Se quitará el abono de ${dinero(a.monto)} del ${fecha(a.fecha)} y el saldo de la venta subirá en ese valor.`, aceptar: 'Sí, eliminar', peligro: true }))) return;
    const r = await operar(el, borrar, () => eliminarAbono(v.id, a.id));
    if (r.ok) { notificar(`Abono eliminado. Saldo: ${dinero(saldoVenta(r.valor))}.`, { tipo: 'exito' }); await volver(); }
  });
}

/** Un abono en oro o plata solo se consulta: su metal ya es un lote de materiales (bloque 2b). */
function verAbonoEnMetal(v, a, alVolver) {
  const m = a.metal || {};
  const material = listar('materiales').find((x) => x.id === m.materialId);
  const lote = listar('lotes').find((x) => x.id === m.loteId);
  const volver = async () => { await capa.cerrar(); if (alVolver) alVolver(); };
  const capa = abrirHoja({
    titulo: 'Abono en oro o plata',
    paso: `${v.clienteNombre} · ${fecha(a.fecha)}`,
    cuerpo: html`
      ${tarjetaLineas([
        ['Valor acordado', dinero(a.monto), 'fuerte'],
        ['Material', material ? material.nombre : '—'],
        ['Peso neto', gramos(m.peso)],
        ['Ley', `${Number(m.ley) || 0} milésimas`],
        ['Fino', gramos(m.fino)],
        m.valorCalculado ? ['Valor calculado con la referencia', dinero(m.valorCalculado)] : null,
        ['Lote', lote ? lote.codigo : '—'],
        a.nota ? ['Nota', a.nota] : null,
      ])}
      ${nota('Este abono no se puede corregir ni borrar: el metal ya entró al inventario de materiales. Si hubo un error, haz un ajuste en el lote y registra lo que corresponda.')}`,
    pie: acciones([{ texto: 'Volver', accion: 'volver' }]),
    alAtras: alVolver ? volver : null,
  });
  capa.elemento.querySelector('[data-accion="volver"]').addEventListener('click', volver);
}

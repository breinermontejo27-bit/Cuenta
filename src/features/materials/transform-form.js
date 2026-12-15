// Transformación de metal (Etapa 6, bloque 4): fundición o aleación. Lotes de origen (con el peso que se usa) →
// lotes resultantes (material, peso, ley). La merma se calcula sola y su costo pasa al metal que queda (D-63).

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { pedirHoja } from '../../core/navigation.js';
import { html, montar } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton, botonTexto } from '../../ui/components/fields.js';
import { segmentos, conectarSegmentos } from '../../ui/components/segmented.js';
import { lineas, seccion, nota, tarjetaLineas } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { registrarTransformacion } from '../../operations/fabrication.js';
import { disponibleDe, leyDeQuilates, redondearPeso } from '../../business/materials-rules.js';
import { gramos } from './lot-forms.js';

/** Lotes con metal, para elegir: "ORO-0001 · Oro 18k · 7,5 g". */
export function opcionesLotes() {
  const movs = listar('movimientosMaterial');
  const mats = new Map(listar('materiales').map((m) => [m.id, m.nombre]));
  return listar('lotes').map((l) => ({ l, d: disponibleDe(l.id, movs) })).filter((x) => x.d > 0)
    .map(({ l, d }) => [l.id, `${l.codigo} · ${mats.get(l.materialId) || 'Material'} · ${gramos(d)}`]);
}

const TIPOS = [['fundicion', 'Fundición'], ['aleacion', 'Aleación']];

/** Nueva transformación. */
export function abrirTransformacion() {
  const lotes = opcionesLotes();
  const materiales = listar('materiales').filter((m) => m.activo !== false);
  if (!lotes.length) { notificar('No hay lotes con metal para transformar.'); return; }
  const est = { origen: [{ loteId: lotes[0][0], peso: '' }], resultado: [{ materialId: materiales[0].id, pesoNeto: '', leyDeclarada: '', quilates: '', descripcion: '' }] };
  const capa = abrirHoja({
    titulo: 'Nueva transformación',
    paso: 'Fundir o alear: el costo del metal que entra pasa al que sale',
    cuerpo: html`
      ${segmentos('tipo-transformacion', TIPOS, 'fundicion')}
      <section class="seccion"><h3 class="seccion-titulo">Entra</h3><div data-zona="origen"></div>${boton({ texto: 'Agregar lote de origen', accion: 'mas-origen' })}</section>
      <section class="seccion"><h3 class="seccion-titulo">Sale</h3><div data-zona="resultado"></div>${boton({ texto: 'Agregar lote resultante', accion: 'mas-resultado' })}</section>
      <div data-zona="merma"></div>
      ${filaCampos(campo({ id: 'tf_fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoy() }), campo({ id: 'tf_notas', etiqueta: 'Notas', placeholder: 'Opcional' }))}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: 'Registrar', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  const $ = (s) => el.querySelector(s);
  const pintarMerma = () => {
    const entra = redondearPeso(est.origen.reduce((s, o) => s + (Number(o.peso) || 0), 0));
    const sale = redondearPeso(est.resultado.reduce((s, r) => s + (Number(r.pesoNeto) || 0), 0));
    montar($('[data-zona="merma"]'), tarjetaLineas([['Entra', gramos(entra)], ['Sale', gramos(sale)], ['Merma', gramos(Math.max(0, redondearPeso(entra - sale))), 'fuerte', entra - sale < 0 ? 'neg' : '']]));
  };
  const pintar = () => {
    montar($('[data-zona="origen"]'), html`${est.origen.map((o, i) => html`<div class="tarjeta">
      ${filaCampos(campo({ id: `to${i}_lote`, etiqueta: 'Lote', tipo: 'select', opciones: lotes, valor: o.loteId }), campo({ id: `to${i}_peso`, etiqueta: 'Peso que se usa (g)', tipo: 'number', modo: 'decimal', valor: o.peso, placeholder: '0' }))}
      ${est.origen.length > 1 ? botonTexto('Quitar', `quitar-o${i}`, true) : ''}</div>`)}`);
    montar($('[data-zona="resultado"]'), html`${est.resultado.map((r, i) => html`<div class="tarjeta">
      ${filaCampos(campo({ id: `tr${i}_material`, etiqueta: 'Material', tipo: 'select', opciones: materiales.map((m) => [m.id, m.nombre]), valor: r.materialId }), campo({ id: `tr${i}_pesoNeto`, etiqueta: 'Peso (g)', tipo: 'number', modo: 'decimal', valor: r.pesoNeto, placeholder: '0' }))}
      ${filaCampos(campo({ id: `tr${i}_quilates`, etiqueta: 'Quilates', tipo: 'number', modo: 'decimal', valor: r.quilates, placeholder: 'Ej. 18' }), campo({ id: `tr${i}_ley`, etiqueta: 'Ley (milésimas)', tipo: 'number', modo: 'decimal', valor: r.leyDeclarada, placeholder: 'Ej. 750' }))}
      ${campo({ id: `tr${i}_descripcion`, etiqueta: 'Descripción (opcional)', valor: r.descripcion, placeholder: 'Ej. Lingote, lámina' })}
      ${est.resultado.length > 1 ? botonTexto('Quitar', `quitar-r${i}`, true) : ''}</div>`)}`);
    el.querySelectorAll('[data-accion^="quitar-"]').forEach((b) => b.addEventListener('click', () => {
      const [, lado, i] = /^quitar-([or])(\d+)$/.exec(b.dataset.accion);
      (lado === 'o' ? est.origen : est.resultado).splice(Number(i), 1); pintar();
    }));
    pintarMerma();
  };
  const CAMPOS = { lote: 'loteId', peso: 'peso', material: 'materialId', pesoNeto: 'pesoNeto', quilates: 'quilates', ley: 'leyDeclarada', descripcion: 'descripcion' };
  const leer = (e) => {
    const m = /^t([or])(\d+)_(\w+)$/.exec(e.target.id || '');
    if (!m) return;
    const fila = (m[1] === 'o' ? est.origen : est.resultado)[Number(m[2])];
    if (!fila) return;
    fila[CAMPOS[m[3]]] = e.target.value;
    if (m[3] === 'quilates') { const ley = leyDeQuilates(e.target.value); if (ley) { fila.leyDeclarada = String(ley); el.querySelector(`#tr${m[2]}_ley`).value = ley; } }
    pintarMerma();
  };
  el.addEventListener('input', leer);
  el.addEventListener('change', leer);
  const tipo = conectarSegmentos(el, 'tipo-transformacion');
  $('[data-accion="mas-origen"]').addEventListener('click', () => { est.origen.push({ loteId: lotes[0][0], peso: '' }); pintar(); });
  $('[data-accion="mas-resultado"]').addEventListener('click', () => { est.resultado.push({ materialId: materiales[0].id, pesoNeto: '', leyDeclarada: '', quilates: '', descripcion: '' }); pintar(); });
  $('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  $('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => registrarTransformacion({ tipo: tipo() || 'fundicion', fecha: valor(el, 'tf_fecha'), notas: valor(el, 'tf_notas'), origen: est.origen, resultado: est.resultado }));
    if (r.ok) { await capa.cerrar(); notificar(`Transformación Nº ${r.valor.numero} registrada.`, { tipo: 'exito' }); pedirHoja('transformacion:ver', { id: r.valor.id }); }
  });
  pintar();
}

/** Detalle de una transformación. */
export function abrirDetalleTransformacion({ id }) {
  const t = listar('transformaciones').find((x) => x.id === id);
  if (!t) return;
  const lotes = new Map(listar('lotes').map((l) => [l.id, l]));
  const mats = new Map(listar('materiales').map((m) => [m.id, m.nombre]));
  const nombre = (loteId) => { const l = lotes.get(loteId); return l ? `${l.codigo} · ${mats.get(l.materialId) || ''}` : 'Lote'; };
  const capa = abrirHoja({
    titulo: `Transformación Nº ${t.numero}`,
    paso: `${t.tipo === 'aleacion' ? 'Aleación' : 'Fundición'} · ${fecha(t.fecha)}`,
    cuerpo: html`
      ${tarjetaLineas([['Costo trasladado', dinero(t.costoTotal), 'fuerte'], ['Merma', gramos(t.merma)]])}
      ${seccion('Entró', lineas(t.origen.map((o) => [nombre(o.loteId), `${gramos(o.peso)} · ${dinero(o.costo)}`])))}
      ${seccion('Salió', lineas(t.resultado.map((r) => [`${nombre(r.loteId)} · ley ${r.ley}`, `${gramos(r.pesoNeto)} · ${dinero(r.costo)}`])))}
      ${nota('El costo de la merma no es un gasto: pasa al metal que salió, repartido por su fino.')}
      ${t.notas ? nota(`Notas: ${t.notas}`) : ''}`,
    pie: acciones([{ texto: 'Cerrar', accion: 'cerrar' }]),
  });
  capa.elemento.querySelector('[data-accion="cerrar"]').addEventListener('click', capa.cerrar);
}

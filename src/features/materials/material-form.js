// Material (Etapa 6): alta y edición, y precio de referencia por gramo fino que escribe el dueño con su fecha
// (con historial; funciona sin conexión).

import { listar } from '../../operations/consultas.js';
import { hoy } from '../../core/clock.js';
import { html } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, boton } from '../../ui/components/fields.js';
import { lineas, seccion, nota } from '../../ui/components/cards.js';
import { operar } from '../../ui/operar.js';
import { guardarMaterial, registrarPrecioMaterial } from '../../operations/materials.js';
import { precioVigente } from '../../business/materials-rules.js';

const MAX_PRECIOS = 12;

function seccionPrecios(m) {
  const vigente = precioVigente(m, hoy());
  const historial = [...(m.precios || [])].reverse().slice(0, MAX_PRECIOS);
  return html`<section class="seccion" data-zona="precios"><h3 class="seccion-titulo">Precio de referencia (por gramo fino)</h3>
    ${vigente ? lineas([['Vigente', dinero(vigente.precio), 'fuerte'], ['Desde', fecha(vigente.fecha)]]) : nota('Aún no tiene precio de referencia: sin él, los lotes se valoran solo por su costo.')}
    ${filaCampos(campo({ id: 'm_precioReferencia', etiqueta: 'Precio nuevo por gramo fino', tipo: 'number', dinero: true, placeholder: '0' }), campo({ id: 'm_fechaPrecio', etiqueta: 'Fecha', tipo: 'date', valor: hoy() }))}
    ${boton({ texto: 'Guardar precio', accion: 'precio', bloque: true })}
    ${historial.length > 1 ? lineas(historial.map((p) => [fecha(p.fecha), dinero(p.precio)])) : ''}</section>`;
}

/** Hoja de material: nuevo (sin id) o existente (con su precio de referencia). */
export function abrirMaterial(id) {
  const m = id ? listar('materiales').find((x) => x.id === id) : null;
  if (id && !m) return;
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: m ? m.nombre : 'Nuevo material',
    paso: m ? 'Material' : 'Ej. Oro 18k, Oro 24k, Plata 925',
    cuerpo: html`
      ${campo({ id: 'm_nombre', etiqueta: 'Nombre', valor: m ? m.nombre : '', placeholder: 'Ej. Oro 18k' })}
      ${campo({ id: 'm_notas', etiqueta: 'Notas', tipo: 'textarea', valor: m ? m.notas || '' : '' })}
      ${m ? seccionPrecios(m) : campo({ id: 'm_precioReferencia', etiqueta: 'Precio de referencia por gramo fino (opcional)', tipo: 'number', dinero: true, placeholder: '0' })}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: m ? 'Guardar' : 'Crear material', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, async () => {
      const guardado = await guardarMaterial(m ? m.id : null, { nombre: valor(el, 'm_nombre'), notas: valor(el, 'm_notas') });
      if (!m && Number(valor(el, 'm_precioReferencia')) > 0) await registrarPrecioMaterial(guardado.id, { precio: valor(el, 'm_precioReferencia'), fecha: hoy() });
      return guardado;
    });
    if (r.ok) { await capa.cerrar(); notificar(m ? 'Material guardado.' : 'Material creado.', { tipo: 'exito' }); }
  });
  const btnPrecio = el.querySelector('[data-accion="precio"]');
  if (btnPrecio) btnPrecio.addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => registrarPrecioMaterial(m.id, { precio: valor(el, 'm_precioReferencia'), fecha: valor(el, 'm_fechaPrecio') }));
    if (r.ok) { await capa.cerrar(); notificar('Precio de referencia guardado.', { tipo: 'exito' }); abrirMaterial(m.id); }
  });
}

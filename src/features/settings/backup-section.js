// Ajustes › Respaldo (Etapa 3, docs/06): estado de la protección, descargar o compartir un respaldo (con frase
// opcional), restaurar desde un archivo, copias automáticas del dispositivo (restaurar todo o recuperar registros
// sueltos) y diagnóstico.

import {
  prepararRespaldo, analizarRespaldo, restaurarRespaldo, resumenDatos, registrarRespaldoEnArchivo,
  analizarInstantanea, registrosRecuperables, recuperarRegistros,
} from '../../operations/backup.js';
import { descargar, compartirArchivo } from '../../operations/documentos.js';
import { informarError, erroresRegistrados } from '../../core/errors.js';
import { VERSION_APP } from '../../core/config.js';
import { html, montar } from '../../ui/html.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { confirmar } from '../../ui/overlays/dialog.js';
import { notificar } from '../../ui/notifications/toast.js';
import { interruptor, campo, valor, acciones, boton } from '../../ui/components/fields.js';
import { operar } from '../../ui/operar.js';

const NOMBRES = { clientes: 'Clientes', inventario: 'Productos', ventas: 'Ventas', gastos: 'Gastos', pedidos: 'Pendientes', movimientos: 'Movimientos de inventario', modelos: 'Modelos del catálogo', categoriasCatalogo: 'Categorías del catálogo' };
const MOTIVOS = {
  legado: 'Copia original de Cuentas (antes de importar)', 'antes de restaurar': 'Antes de restaurar un respaldo', 'antes de traer de nuevo': 'Antes de traer de nuevo los datos anteriores',
  diaria: 'Copia diaria automática', 'antes de migrar a v2': 'Antes de actualizar la estructura de los datos (v2)',
};
const megas = (b) => (b / 1048576).toLocaleString('es', { maximumFractionDigits: 1 }) + ' MB';
const fechaHora = (iso) => new Date(iso).toLocaleString('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const etiquetaRegistro = (c, r) => ({
  clientes: r.nombre, inventario: r.nombre, ventas: `${r.fecha} · ${r.clienteNombre} · $${r.total}`, gastos: `${r.fecha} · ${r.descripcion} · $${r.monto}`,
  pedidos: `${r.clienteNombre} · ${(r.items || []).map((i) => i.nombre).join(', ')}`, movimientos: `${r.fecha} · ${r.productoNombre || ''} · ${r.tipo}`,
  modelos: r.nombre, categoriasCatalogo: r.nombre,
}[c] || r.id);

function lineasConteo(conteos) {
  return html`<dl class="lineas">${Object.entries(NOMBRES).map(([c, n]) => html`<div class="linea"><dt>${n}</dt><dd>${conteos[c] ?? 0}</dd></div>`)}</dl>`;
}

function textoUltimo(r) {
  if (!r.ultimoArchivo) return { texto: 'Nunca', clase: 'neg' };
  const d = r.diasSinArchivo;
  return { texto: d === 0 ? 'Hoy' : d === 1 ? 'Hace 1 día' : `Hace ${d} días`, clase: d >= 14 ? 'neg' : d >= 7 ? 'aviso' : 'pos' };
}

/** Abre la sección de respaldo. */
export async function abrirRespaldo() {
  let r;
  try { r = await resumenDatos(); } catch (e) { informarError(e, 'respaldo'); return; }
  const ultimo = textoUltimo(r);
  const capa = abrirHoja({
    titulo: 'Respaldo',
    cuerpo: html`
      <section class="seccion" data-zona="proteccion"><h3 class="seccion-titulo">Protección de tus datos</h3>
        <div class="tarjeta"><dl class="lineas">
          <div class="linea"><dt>Último respaldo en archivo</dt><dd class="${ultimo.clase}" data-dato="ultimo">${ultimo.texto}${r.ultimoArchivo && r.ultimoArchivo.cifrado ? ' · protegido' : ''}</dd></div>
          <div class="linea"><dt>Copias automáticas en este dispositivo</dt><dd data-dato="copias">${r.instantaneas.length}${r.instantaneas[0] ? ` · última ${fechaHora(r.instantaneas[0].fecha)}` : ''}</dd></div>
          <div class="linea"><dt>Almacenamiento protegido</dt><dd class="${r.persistente ? 'pos' : 'aviso'}" data-dato="persistente">${r.persistente ? 'Sí' : 'No'}</dd></div>
        </dl></div>
        <p class="nota">Las copias automáticas te protegen de errores dentro de la app, pero viven en este teléfono. Si lo pierdes o borras el navegador, solo te queda el respaldo en archivo: descárgalo o guárdalo en Drive al menos cada semana.${r.persistente ? '' : ' El navegador todavía no marcó tus datos como protegidos: si el teléfono se queda sin espacio, podría borrarlos. Instalar la app en la pantalla de inicio suele activarlo.'}</p>
      </section>
      <section class="seccion"><h3 class="seccion-titulo">Hacer un respaldo</h3>
        ${interruptor('rs_proteger', 'Proteger el archivo con una frase', false)}
        <div data-zona="frase" hidden>
          ${campo({ id: 'rs_frase', etiqueta: 'Frase (mínimo 6 caracteres)', tipo: 'password' })}
          ${campo({ id: 'rs_frase2', etiqueta: 'Repite la frase', tipo: 'password' })}
          <p class="nota">Guárdala en un lugar seguro: sin la frase el respaldo no se puede abrir, y nadie puede recuperarla. Un respaldo protegido solo lo abre Orisma.</p>
        </div>
        <div class="acciones">${boton({ texto: 'Guardar en Drive o compartir', accion: 'compartir', tipo: 'secundario' })}${boton({ texto: 'Descargar respaldo', accion: 'descargar', tipo: 'primario' })}</div>
      </section>
      <section class="seccion"><h3 class="seccion-titulo">Datos guardados</h3>
        <div class="tarjeta">${lineasConteo(r.conteos)}</div>
        ${r.espacio ? html`<p class="nota">Espacio usado: ${megas(r.espacio.usado)}.</p>` : ''}
        ${r.limpieza ? html`<p class="nota">Fotos que ya no se usaban y se borraron solas: ${r.limpieza.borradas} (${megas(r.limpieza.bytes)}).</p>` : ''}
        ${r.migracion ? html`<p class="nota">Datos traídos de la versión anterior el ${fechaHora(r.migracion.fecha)}. Los originales siguen intactos en este navegador.</p>` : ''}
      </section>
      <section class="seccion"><h3 class="seccion-titulo">Restaurar desde un respaldo</h3>
        <p class="nota">Tus datos actuales se reemplazan por los del archivo. Antes se guarda una copia automática de lo que tienes.</p>
        <label class="campo"><span class="etiqueta-campo">Archivo de respaldo (.json)</span><input type="file" class="control" accept="application/json,.json" data-accion="archivo"></label>
        <div data-zona="analisis"></div>
      </section>
      ${r.instantaneas.length ? html`<section class="seccion"><h3 class="seccion-titulo">Copias automáticas</h3>
        <p class="nota">Toca una copia para traer de vuelta algo que se borró, o para volver a como estaba todo ese día.</p>
        <ul class="lista">${r.instantaneas.map((b) => html`<li><button type="button" class="fila" data-instantanea="${b.id}"><span class="fila-principal"><span class="fila-titulo">${MOTIVOS[b.motivo] || b.motivo}</span><span class="fila-sub">${fechaHora(b.fecha)} · ${megas(b.tamano || 0)}</span></span></button></li>`)}</ul></section>` : ''}
      ${r.respaldos.length ? html`<section class="seccion"><h3 class="seccion-titulo">Copias internas anteriores</h3>
        <div class="tarjeta"><dl class="lineas">${r.respaldos.slice().reverse().map((b) => html`<div class="linea"><dt>${MOTIVOS[b.motivo] || b.motivo}</dt><dd>${fechaHora(b.fecha)}</dd></div>`)}</dl></div></section>` : ''}
      ${erroresRegistrados().length ? html`<section class="seccion"><h3 class="seccion-titulo">Diagnóstico</h3>
        <p class="nota">La app anotó ${erroresRegistrados().length} ${erroresRegistrados().length === 1 ? 'error' : 'errores'} en este dispositivo. Si algo falla, descarga el registro y compártelo con quien te ayude con la app. No se envía solo a ningún lado.</p>
        ${boton({ texto: 'Descargar registro de errores', accion: 'diagnostico', tipo: 'secundario', bloque: true })}</section>` : ''}`,
  });
  const el = capa.elemento;
  const proteger = el.querySelector('#rs_proteger');
  proteger.addEventListener('change', () => { el.querySelector('[data-zona="frase"]').hidden = !proteger.checked; });
  const preparar = async () => {
    let frase = '';
    if (proteger.checked) {
      frase = valor(el, 'rs_frase');
      if (frase.length < 6) { notificar('La frase debe tener al menos 6 caracteres.', { tipo: 'error' }); return null; }
      if (frase !== valor(el, 'rs_frase2')) { notificar('Las dos frases no coinciden.', { tipo: 'error' }); return null; }
    }
    return { ...(await prepararRespaldo({ frase })), cifrado: !!frase };
  };
  el.querySelector('[data-accion="descargar"]').addEventListener('click', async (e) => {
    const res = await operar(el, e.currentTarget, preparar);
    if (!res.ok || !res.valor) return;
    descargar(res.valor.texto, res.valor.nombre, 'application/json');
    await registrarRespaldoEnArchivo({ cifrado: res.valor.cifrado });
    notificar('Respaldo descargado. Revisa la carpeta de Descargas y guárdalo también fuera del teléfono.', { tipo: 'exito', duracion: 7000 });
    el.querySelector('[data-dato="ultimo"]').textContent = 'Hoy';
  });
  el.querySelector('[data-accion="compartir"]').addEventListener('click', async (e) => {
    const res = await operar(el, e.currentTarget, preparar);
    if (!res.ok || !res.valor) return;
    const blob = new Blob([res.valor.texto], { type: 'application/json' });
    try {
      if (!(await compartirArchivo(blob, res.valor.nombre, 'Respaldo de Orisma', 'application/json'))) descargar(blob, res.valor.nombre, 'application/json');
      await registrarRespaldoEnArchivo({ cifrado: res.valor.cifrado });
      notificar('Respaldo listo. Guárdalo en Drive, en tu correo o en otro dispositivo.', { tipo: 'exito', duracion: 7000 });
      el.querySelector('[data-dato="ultimo"]').textContent = 'Hoy';
    } catch (err) { if (!(err && err.name === 'AbortError')) informarError(err, 'compartir respaldo'); }
  });
  const diag = el.querySelector('[data-accion="diagnostico"]');
  if (diag) diag.addEventListener('click', () => {
    const texto = [`Orisma ${VERSION_APP} · ${navigator.userAgent}`, ...erroresRegistrados().map((x) => `${x.fecha} · ${x.tipo} · ${x.contexto} · ${x.mensaje}`)].join('\n');
    descargar(texto, 'orisma-registro-de-errores.txt', 'text/plain');
  });
  el.querySelectorAll('[data-instantanea]').forEach((b) => b.addEventListener('click', () => abrirCopia(Number(b.dataset.instantanea), capa)));
  el.querySelector('[data-accion="archivo"]').addEventListener('change', async (ev) => {
    const archivo = ev.target.files && ev.target.files[0];
    const zona = el.querySelector('[data-zona="analisis"]');
    if (!archivo) return;
    const texto = await archivo.text();
    const mostrar = async (frase) => {
      const analisis = await analizarRespaldo(texto, frase);
      if (!analisis.ok && analisis.necesitaFrase) {
        montar(zona, html`<div class="tarjeta"><p class="nota">Este respaldo está protegido con una frase.</p>${campo({ id: 'rs_abrir', etiqueta: 'Frase del respaldo', tipo: 'password' })}${boton({ texto: 'Abrir respaldo', accion: 'abrir-frase', tipo: 'primario', bloque: true })}</div>`);
        zona.querySelector('[data-accion="abrir-frase"]').addEventListener('click', () => mostrar(valor(zona, 'rs_abrir')));
        return;
      }
      if (!analisis.ok) {
        montar(zona, html`<div class="banner error" role="alert"><div><strong>No se puede restaurar este archivo.</strong>
          <ul class="lista-problemas">${analisis.errores.slice(0, 8).map((x) => html`<li>${x}</li>`)}</ul>
          ${analisis.errores.length > 8 ? html`<span>… y ${analisis.errores.length - 8} problemas más.</span>` : ''}</div></div>`);
        return;
      }
      montar(zona, html`<div class="tarjeta"><p class="nota">${analisis.formato}${analisis.fecha ? html` · ${analisis.fecha}` : ''}${analisis.cifrado ? ' · protegido con frase' : ''}</p>${lineasConteo(analisis.conteos)}</div>
        ${boton({ texto: 'Reemplazar mis datos con este respaldo', accion: 'restaurar', tipo: 'peligro', bloque: true })}`);
      zona.querySelector('[data-accion="restaurar"]').addEventListener('click', () => confirmarRestaurar(analisis, capa));
    };
    await mostrar('');
  });
}

async function confirmarRestaurar(analisis, capa) {
  const si = await confirmar({ titulo: '¿Reemplazar tus datos?', mensaje: `Se reemplazarán tus datos actuales por los de la copia (${analisis.conteos.clientes} clientes, ${analisis.conteos.inventario} productos, ${analisis.conteos.ventas} ventas, ${analisis.conteos.gastos} gastos). Antes se guardará una copia automática de lo que tienes.`, aceptar: 'Sí, reemplazar', peligro: true });
  if (!si) return;
  try {
    await restaurarRespaldo(analisis);
    await capa.cerrar();
    notificar('Datos restaurados.', { tipo: 'exito' });
  } catch (e) { informarError(e, 'restaurar respaldo'); }
}

/** Una copia automática: qué se puede recuperar de ella, o restaurar todo como estaba. */
async function abrirCopia(id, capaRespaldo) {
  let analisis;
  try { analisis = await analizarInstantanea(id); } catch (e) { informarError(e, 'abrir copia'); return; }
  if (!analisis.ok) { notificar('Esta copia no se puede usar: ' + analisis.errores.slice(0, 2).join(' '), { tipo: 'error' }); return; }
  const recuperables = registrosRecuperables(analisis);
  const hay = Object.values(recuperables).some((l) => l.length);
  const capa = abrirHoja({
    titulo: MOTIVOS[analisis.instantanea.motivo] || analisis.instantanea.motivo,
    paso: fechaHora(analisis.instantanea.fecha),
    cuerpo: html`
      <div class="tarjeta">${lineasConteo(analisis.conteos)}</div>
      <h3 class="seccion-titulo">Lo que ya no está en tus datos</h3>
      ${hay ? html`<p class="nota">Marca lo que quieres traer de vuelta. Lo demás no cambia.</p>
        ${Object.entries(recuperables).filter(([, l]) => l.length).map(([c, l]) => html`<div class="tarjeta" data-coleccion="${c}"><strong>${NOMBRES[c]} (${l.length})</strong>
          ${l.slice(0, 100).map((x) => html`<label class="interruptor"><span>${etiquetaRegistro(c, x)}</span><input type="checkbox" data-recuperar="${c}" value="${x.id}"></label>`)}</div>`)}`
        : html`<p class="nota">Todo lo que tenía esta copia sigue en tus datos.</p>`}
      <h3 class="seccion-titulo">Volver a como estaba todo</h3>
      <p class="nota">Reemplaza todos tus datos por los de esta copia. Antes se guarda otra copia de lo que tienes ahora.</p>
      ${boton({ texto: 'Restaurar todo desde esta copia', accion: 'restaurar-todo', tipo: 'peligro', bloque: true })}`,
    pie: acciones(hay ? [{ texto: 'Volver', accion: 'volver' }, { texto: 'Recuperar lo marcado', accion: 'recuperar', tipo: 'primario' }] : [{ texto: 'Volver', accion: 'volver' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="volver"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="restaurar-todo"]').addEventListener('click', async () => { await capa.cerrar(); confirmarRestaurar(analisis, capaRespaldo); });
  const rec = el.querySelector('[data-accion="recuperar"]');
  if (rec) rec.addEventListener('click', async (e) => {
    const seleccion = {};
    el.querySelectorAll('[data-recuperar]:checked').forEach((x) => { (seleccion[x.dataset.recuperar] ||= []).push(x.value); });
    const r = await operar(el, e.currentTarget, () => recuperarRegistros(analisis, seleccion));
    if (r.ok) { await capa.cerrar(); notificar(`Se recuperaron ${r.valor} ${r.valor === 1 ? 'registro' : 'registros'}.`, { tipo: 'exito' }); }
  });
}

// Proveedor (Etapa 6, bloque 3): alta, edición, sus compras y lo que se le debe; borrado lógico.

import { listar } from '../../operations/consultas.js';
import { pedirHoja } from '../../core/navigation.js';
import { html } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { abrirHoja } from '../../ui/overlays/sheet.js';
import { confirmar } from '../../ui/overlays/dialog.js';
import { notificar } from '../../ui/notifications/toast.js';
import { campo, filaCampos, valor, acciones, botonTexto } from '../../ui/components/fields.js';
import { seccion, tarjetaLineas } from '../../ui/components/cards.js';
import { fila, lista, alTocarFila } from '../../ui/components/list.js';
import { operar } from '../../ui/operar.js';
import { guardarProveedor, eliminarProveedor } from '../../operations/suppliers.js';
import { saldoCompra, deudaConProveedor } from '../../business/suppliers-rules.js';
import { saldoVenta, porCobrarProveedores } from '../../business/payments.js';

/** Hoja de proveedor: nuevo (sin id) o existente (con sus compras). `alGuardar` recibe el proveedor guardado. */
export function abrirProveedor(id, alGuardar) {
  const pv = id ? listar('proveedores').find((x) => x.id === id) : null;
  if (id && !pv) return;
  const compras = pv ? listar('compras').filter((c) => c.proveedorId === pv.id).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))) : [];
  const gastos = listar('gastos');
  const deuda = pv ? deudaConProveedor(pv.id, compras, gastos) : 0;
  // D-85: material que se le vendió a este proveedor y lo que todavía te debe por él.
  const vendidas = pv ? listar('ventas').filter((x) => x.proveedorId === pv.id && x.estadoRegistro !== 'anulado').sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))) : [];
  const teDebe = pv ? porCobrarProveedores(vendidas, pv.id) : 0;
  const estado = [deuda > 0 ? `Le debes ${dinero(deuda)}` : '', teDebe > 0 ? `Te debe ${dinero(teDebe)}` : ''].filter(Boolean).join(' · ');
  const v = (k) => (pv ? pv[k] || '' : '');
  const capa = abrirHoja({ enviarConEnter: true,
    titulo: pv ? pv.nombre : 'Nuevo proveedor',
    paso: pv ? (estado || 'Sin saldo pendiente') : 'A quién le compras mercancía o material',
    cuerpo: html`
      ${campo({ id: 'pv_nombre', etiqueta: 'Nombre', valor: v('nombre'), placeholder: 'Ej. Joyas del Sur' })}
      ${filaCampos(campo({ id: 'pv_documento', etiqueta: 'NIT o documento', valor: v('documento') }), campo({ id: 'pv_telefono', etiqueta: 'Teléfono', tipo: 'tel', valor: v('telefono') }))}
      ${campo({ id: 'pv_email', etiqueta: 'Correo', tipo: 'email', valor: v('email') })}
      ${campo({ id: 'pv_direccion', etiqueta: 'Dirección', valor: v('direccion') })}
      ${campo({ id: 'pv_notas', etiqueta: 'Notas', tipo: 'textarea', valor: v('notas') })}
      ${pv ? seccion('Compras', compras.length ? html`
        ${tarjetaLineas([['Le debes', dinero(deuda), 'fuerte', deuda > 0 ? 'neg' : 'pos']])}
        ${lista(compras.map((c) => { const s = saldoCompra(c, gastos); return fila({ datos: { compra: c.id }, icono: 'inventario', titulo: `Compra Nº ${c.numero}`, sub: `${fecha(c.fecha)} · ${s.saldo > 0 ? 'Debe ' + dinero(s.saldo) : 'Pagada'}`, valor: dinero(c.total) }); }))}`
        : html`<p class="nota">Aún no le has comprado.</p>`) : ''}
      ${vendidas.length ? seccion('Material que le vendiste', html`
        ${tarjetaLineas([['Te debe', dinero(teDebe), 'fuerte', teDebe > 0 ? 'neg' : 'pos']])}
        ${lista(vendidas.map((x) => { const s = saldoVenta(x); return fila({ datos: { vendida: x.id }, icono: 'inventario', titulo: String((x.items[0] || {}).nombre || 'Material').replace(/\s*\([^)]*\)$/, ''), sub: s > 0 ? `Te debe ${dinero(s)}` : 'Pagado', sub2: `${fecha(x.fecha)} · total ${dinero(x.total)}` }); }))}
        ${teDebe > 0 ? html`<p class="nota">Toca una venta pendiente para registrar lo que te paga.</p>` : ''}`) : ''}
      ${pv ? botonTexto('Eliminar proveedor', 'eliminar', true) : ''}`,
    pie: acciones([{ texto: 'Cancelar', accion: 'cancelar' }, { texto: pv ? 'Guardar' : 'Crear proveedor', accion: 'guardar', tipo: 'primario' }]),
  });
  const el = capa.elemento;
  el.querySelector('[data-accion="cancelar"]').addEventListener('click', capa.cerrar);
  el.querySelector('[data-accion="guardar"]').addEventListener('click', async (e) => {
    const r = await operar(el, e.currentTarget, () => guardarProveedor(pv ? pv.id : null, {
      nombre: valor(el, 'pv_nombre'), documento: valor(el, 'pv_documento'), telefono: valor(el, 'pv_telefono'),
      email: valor(el, 'pv_email'), direccion: valor(el, 'pv_direccion'), notas: valor(el, 'pv_notas'),
    }));
    if (r.ok) { await capa.cerrar(); notificar(pv ? 'Proveedor guardado.' : 'Proveedor creado.', { tipo: 'exito' }); if (alGuardar) alGuardar(r.valor); }
  });
  alTocarFila(el, 'compra', async (compraId) => { await capa.cerrar(); pedirHoja('compra:detalle', { id: compraId }); });
  alTocarFila(el, 'vendida', async (ventaId) => {
    const x = vendidas.find((y) => y.id === ventaId);
    await capa.cerrar();
    if (x && saldoVenta(x) > 0) pedirHoja('credito:abono', { ventaId, alVolver: () => abrirProveedor(pv.id, alGuardar) });
    else pedirHoja('venta:ver', { ventaId });
  });
  const borrar = el.querySelector('[data-accion="eliminar"]');
  if (borrar) borrar.addEventListener('click', async () => {
    const si = await confirmar({ titulo: `¿Eliminar a ${pv.nombre}?`, mensaje: `${deuda > 0 ? `Le debes ${dinero(deuda)}. ` : ''}Sus compras y pagos se conservan. Podrás recuperarlo en Ajustes › Elementos eliminados.`, aceptar: 'Eliminar', peligro: true });
    if (!si) return;
    const r = await operar(el, borrar, () => eliminarProveedor(pv.id));
    if (r.ok) { await capa.cerrar(); notificar('Proveedor eliminado.'); }
  });
}

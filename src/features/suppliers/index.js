// Módulo Proveedores (Etapa 6, bloque 3): subvistas Compras (con lo que falta por pagar y por recibir) y
// Proveedores (con lo que se le debe a cada uno). Se abre desde Más (teléfono) o la barra lateral (computador).

import { listar } from '../../operations/consultas.js';
import { html, montar } from '../../ui/html.js';
import { dinero, fecha } from '../../ui/format.js';
import { estadoVacio, fila, lista, alTocarFila, paginar, botonMostrarMas, conectarMostrarMas, insignia } from '../../ui/components/list.js';
import { cifras } from '../../ui/components/cards.js';
import { cuentasPorPagar, saldoCompra, estadoRecepcion, deudaConProveedor } from '../../business/suppliers-rules.js';
import { porCobrarProveedores } from '../../business/payments.js';
import { abrirProveedor } from './supplier-form.js';
import { abrirCompra } from './purchase-form.js';
import { abrirDetalleCompra, abrirPagoCompra, abrirRecepcion, RECEPCION, PAGO } from './purchase-detail.js';

const coincide = (texto, t) => String(texto || '').toLowerCase().includes(t);

function dibujarCompras(contenedor, busqueda) {
  const compras = listar('compras');
  const gastos = listar('gastos');
  if (!compras.length) {
    montar(contenedor, estadoVacio({ icono: 'inventario', titulo: 'Aún no hay compras', texto: 'Registra lo que le compras a tus proveedores: productos o material, pagado, en parte o a crédito.' }));
    return;
  }
  const t = String(busqueda || '').trim().toLowerCase();
  const visibles = compras
    .filter((c) => !t || coincide(c.proveedorNombre, t) || String(c.numero) === t)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.numero - a.numero);
  const cxp = cuentasPorPagar(compras, gastos);
  const porRecibir = compras.filter((c) => estadoRecepcion(c) !== 'recibida').length;
  const pag = paginar(visibles, `compras|${t}`);
  montar(contenedor, html`
    ${t ? '' : cifras([{ etiqueta: 'Por pagar', valor: dinero(cxp.total), clase: cxp.total > 0 ? 'neg' : '' }, { etiqueta: 'Por recibir', valor: `${porRecibir} ${porRecibir === 1 ? 'compra' : 'compras'}` }])}
    ${visibles.length ? lista(pag.visibles.map((c) => {
      const s = saldoCompra(c, gastos);
      const rec = estadoRecepcion(c);
      return fila({
        datos: { compra: c.id }, icono: 'inventario', titulo: c.proveedorNombre,
        sub: `Nº ${c.numero} · ${fecha(c.fecha)}`,
        sub2: s.saldo > 0 ? `Debes ${dinero(s.saldo)}` : 'Pagada',
        valor: dinero(c.total),
        insignias: [s.estado !== 'pagada' ? insignia(...PAGO[s.estado]) : '', rec !== 'recibida' ? insignia(...RECEPCION[rec]) : ''].filter(Boolean),
      });
    })) : html`<p class="nota">Ninguna compra coincide.</p>`}
    ${botonMostrarMas(pag)}`);
  alTocarFila(contenedor, 'compra', (id) => abrirDetalleCompra({ id }));
  conectarMostrarMas(contenedor, () => dibujarCompras(contenedor, busqueda));
}

function dibujarProveedores(contenedor, busqueda) {
  const proveedores = listar('proveedores');
  if (!proveedores.length) {
    montar(contenedor, estadoVacio({ icono: 'clientes', titulo: 'Aún no tienes proveedores', texto: 'Crea a quienes les compras mercancía o material.' }));
    return;
  }
  const compras = listar('compras'), gastos = listar('gastos'), ventas = listar('ventas');
  const t = String(busqueda || '').trim().toLowerCase();
  const filas = proveedores.filter((p) => !t || coincide(p.nombre, t) || coincide(p.documento, t) || coincide(p.telefono, t))
    .map((p) => ({ p, deuda: deudaConProveedor(p.id, compras, gastos), teDebe: porCobrarProveedores(ventas, p.id) }))
    .sort((a, b) => b.deuda - a.deuda || b.teDebe - a.teDebe || String(a.p.nombre).localeCompare(String(b.p.nombre)));
  montar(contenedor, filas.length ? lista(filas.map(({ p, deuda, teDebe }) => fila({
    datos: { proveedor: p.id }, icono: 'clientes', titulo: p.nombre,
    sub: [p.telefono, p.documento].filter(Boolean).join(' · ') || 'Sin datos de contacto',
    sub2: teDebe > 0 ? `Te debe ${dinero(teDebe)} por material` : '',
    valor: deuda > 0 ? dinero(deuda) : '', valorClase: deuda > 0 ? 'neg' : '',
    insignias: deuda > 0 ? [insignia('deuda', 'Le debes')] : [],
  }))) : html`<p class="nota">Ningún proveedor coincide.</p>`);
  alTocarFila(contenedor, 'proveedor', (id) => abrirProveedor(id));
}

export default {
  id: 'proveedores',
  titulo: 'Proveedores',
  icono: 'clientes',
  orden: 43,
  grupo: 'Negocio',
  padre: 'mas',
  buscador: (sub) => (sub === 'lista' ? 'Buscar proveedor' : 'Buscar por proveedor o número'),
  subvistas: [{ id: 'compras', titulo: 'Compras' }, { id: 'lista', titulo: 'Proveedores' }],
  usa: ['proveedores', 'compras', 'gastos', 'inventario', 'materiales', 'lotes', 'ventas'],
  hojas: {
    'proveedor:nuevo': () => abrirProveedor(null),
    'proveedor:ver': ({ id }) => abrirProveedor(id),
    'compra:nueva': (p) => abrirCompra(p || {}),
    'compra:detalle': (p) => abrirDetalleCompra(p),
    'compra:pagar': ({ id }) => abrirPagoCompra(id),
    'compra:recibir': ({ id }) => abrirRecepcion(id),
  },
  encabezado: () => {
    const { total } = cuentasPorPagar(listar('compras'), listar('gastos'));
    return { subtitulo: total > 0 ? `Le debes ${dinero(total)} a tus proveedores` : 'Compras a proveedores y cuentas por pagar' };
  },
  accionPrincipal: {
    texto: (sub) => (sub === 'lista' ? 'Nuevo proveedor' : 'Nueva compra'),
    ejecutar: ({ sub }) => (sub === 'lista' ? abrirProveedor(null) : abrirCompra()),
  },
  dibujar(contenedor, { sub, busqueda }) {
    if (sub === 'lista') dibujarProveedores(contenedor, busqueda);
    else dibujarCompras(contenedor, busqueda);
  },
};

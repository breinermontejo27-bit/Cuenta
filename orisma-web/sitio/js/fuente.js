// Acceso a los datos. Es el ÚNICO archivo que sabe de dónde salen.
//  - Web publicada: la página trae <meta name="orisma-publicacion"> y se lee ese archivo. Si falla, se avisa: nunca se
//    muestran datos de demostración en su lugar.
//  - Vista previa de la administración (misma dirección): los datos que la administración tiene guardados.
//  - Si no hay nada de lo anterior: la demostración.
{
  const meta = document.querySelector('meta[name="orisma-publicacion"]');
  async function publicada() {
    const r = await fetch(meta.content, { cache: 'no-cache' }); if (!r.ok) throw new Error(`publicación: ${r.status}`);
    const d = await r.json(); if (!d || d.contrato !== 1) throw new Error('publicación: versión no compatible');
    return d;
  }
  const vistaPrevia = () => { try { return parent !== self && typeof parent.OrismaVistaPrevia === 'function' ? parent.OrismaVistaPrevia() : null; } catch (_) { return null; } };
  window.Orisma = Object.assign(window.Orisma || {}, { fuente: { leer: async () => (meta ? publicada() : vistaPrevia() || window.ORISMA_DEMO) } });
}

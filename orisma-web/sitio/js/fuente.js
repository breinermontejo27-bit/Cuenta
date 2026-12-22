// Acceso a los datos. Es el ÚNICO archivo que sabe de dónde salen. Hoy: demostración.
// En la integración se cambia `leer` para pedir la publicación de Orisma; el resto de la web no se entera.
{
  // Vista previa: solo si esta página está dentro de la administración, en el mismo sitio. Un sitio ajeno no puede usarlo.
  const vistaPrevia = () => { try { return parent !== self && typeof parent.OrismaVistaPrevia === 'function' ? parent.OrismaVistaPrevia() : null; } catch (_) { return null; } };
  window.Orisma = Object.assign(window.Orisma || {}, { fuente: { leer: async () => vistaPrevia() || window.ORISMA_DEMO } });
}

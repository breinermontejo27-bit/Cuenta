// Acceso a los datos. Es el ÚNICO archivo que sabe de dónde salen. Hoy: demostración.
// En la integración se cambia `leer` para pedir la publicación de Orisma; el resto de la web no se entera.
window.Orisma = Object.assign(window.Orisma || {}, {
  fuente: { leer: async () => window.ORISMA_DEMO },
});

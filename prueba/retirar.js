// Copia de prueba retirada (dic-2026). Quita del navegador el service worker y la copia guardada de "/prueba/"
// (cachés "orisma-prueba-…") y lleva a la app real. No toca los datos (IndexedDB) ni la app principal.
(async () => {
  try {
    if ('serviceWorker' in navigator) {
      for (const r of await navigator.serviceWorker.getRegistrations()) if (/\/prueba\/$/.test(new URL(r.scope).pathname)) await r.unregister();
    }
    if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('orisma-prueba-')) await caches.delete(k);
  } catch (_) { /* aunque falle, se lleva a la app */ }
  location.replace('../');
})();

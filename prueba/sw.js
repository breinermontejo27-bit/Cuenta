// Copia de prueba retirada (dic-2026). Este service worker reemplaza al anterior de "/prueba/" en los teléfonos que
// lo tenían: borra su copia guardada ("orisma-prueba-…"), lleva las ventanas abiertas a la app real y se da de baja.
// No toca los datos (IndexedDB) ni el service worker de la app principal.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.clients.claim();
  for (const k of await caches.keys()) if (k.startsWith('orisma-prueba-')) await caches.delete(k);
  const app = new URL('../', self.registration.scope).href;
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) { try { await c.navigate(app); } catch (_) { /* la página de retiro lo hará */ } }
  await self.registration.unregister();
})()));

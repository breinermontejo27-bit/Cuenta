// Copia de prueba retirada (dic-2026). Este service worker reemplaza al anterior de "/prueba/" en los teléfonos que
// lo tenían: borra su copia guardada ("orisma-prueba-…"), se da de baja y lleva las ventanas abiertas a la app real.
// No toca los datos (IndexedDB) ni el service worker de la app principal.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.clients.claim();
  for (const k of await caches.keys()) if (k.startsWith('orisma-prueba-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(new URL('../', self.registration.scope).href);
})()));

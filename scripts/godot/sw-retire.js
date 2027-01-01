// The old Three.js web version registered /kiro-first-5d-game/sw.js and cached its whole
// build. This replacement clears those caches and unregisters itself, so browsers that
// visited the old site load the Godot build instead of the cached one.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith('UP Chairman')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => c.navigate(c.url));
  })());
});

// The GitHub workflow replaces DEV with the commit id, so every deploy refreshes the whole set of files together.
const V = 'gap-DEV', FILES = ['./', 'app.css', 'config.js', 'net.js', 'call.js', 'app.js', 'manifest.json', 'icon-192.png', 'test.html'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('gap-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === location.origin && !u.pathname.endsWith('speed.bin'))
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
self.addEventListener('push', e => e.waitUntil((async () => {
  const open = await clients.matchAll({ type: 'window' });
  if (open.some(c => c.visibilityState === 'visible')) return;
  await self.registration.showNotification('گپ', { body: 'پیام یا تماس جدید', icon: 'icon-192.png', tag: 'gap', renotify: true, vibrate: [400, 200, 400, 200, 400] });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./')));
});

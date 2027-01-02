// The GitHub workflow replaces DEV with the commit id, so every deploy refreshes the whole set of files together.
const V = 'gap-DEV', FILES = ['./', 'app.css', 'call.js', 'meet.js', 'board.js', 'app.js', 'manifest.json', 'icon-192.png', 'test.html'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('gap-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === location.origin && !u.pathname.endsWith('speed.bin'))
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});

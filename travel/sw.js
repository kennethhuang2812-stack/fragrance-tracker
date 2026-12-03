// Offline support for the flights app. The page, its code and the price data always come fresh
// from the network (skipping the browser's HTTP cache); the saved copy is only used when offline.
const CACHE = 'tvl-v2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'routes.json', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
  'lib/flights.js', 'lib/pairs.js', 'lib/links.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fresh = url.origin === location.origin &&
    (req.mode === 'navigate' || url.pathname.endsWith('/') || /\.(html|json|webmanifest|js)$/.test(url.pathname));
  if (fresh) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => {
      // Cache each file once under its path without the ?t=… query, so the cache doesn't grow every load.
      const key = url.origin + url.pathname;
      if (r.ok && !url.pathname.endsWith('data.json')) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req.mode === 'navigate' ? 'index.html' : key, c)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
    return r;
  })));
});

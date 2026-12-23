// Offline support. The page and price data always come fresh from the network
// (skipping the browser's HTTP cache); the saved copy is only used when offline.
const CACHE = 'fpt-v30';
const DATA = 'mega-data'; // the app keeps the last prices here for offline use
const SHELL = ['./', 'index.html', 'app/style.css', 'app/core.js', 'app/fragrance.js', 'app/drinks.js', 'app/flights.js', 'app/sales.js', 'app/convert.js', 'app/move.js', 'app/today.js', 'app/bodoni-moda.woff2',
  'travel/lib/flights.js', 'travel/lib/pairs.js', 'travel/lib/links.js', 'travel/routes.json',
  'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Store photos, exchange rates and Wise fees go straight to the network. Only the photo reader's code is kept.
  if (url.origin !== location.origin && url.hostname !== 'cdn.jsdelivr.net') return;
  if (url.origin === location.origin && url.pathname.endsWith('data.json')) return; // the app fetches and saves prices itself
  if (url.origin === location.origin && /\/jobs\//.test(url.pathname)) return; // the jobs app has its own worker
  const fresh = url.origin === location.origin &&
    (req.mode === 'navigate' || url.pathname.endsWith('/') || /\.(html|js|css|json|webmanifest)$/.test(url.pathname));
  if (fresh) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => {
      if (r.ok && !r.redirected) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
    return r;
  })));
});

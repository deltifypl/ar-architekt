// Panel ma się otworzyć także bez zasięgu: pliki strony leżą w pamięci przeglądarki, nowa wersja wchodzi przy następnym otwarciu.
const WERSJA = '__WERSJA__', PLIKI = ['./', 'pomiar.js', 'familjen-latin.woff2', 'familjen-ext.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(WERSJA).then((c) => c.addAll(PLIKI.map((p) => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('arvidi-') && n !== WERSJA).map((n) => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => { const u = new URL(e.request.url); if (e.request.method === 'GET' && u.origin === location.origin && u.href.startsWith(self.registration.scope)) e.respondWith(caches.open(WERSJA).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) ?? fetch(e.request))); });

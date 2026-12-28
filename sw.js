const CACHE_NAME = 'treino-mtb-v1';
const ASSETS_ESTATICOS = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/charts.css',
  './js/app.js',
  './data/templates/periodizacao-8meses.json',
  './data/templates/exames-marcadores.json',
  './data/templates/metas-peso.json',
  './data/seed/atleta-ricardo.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_ESTATICOS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((chaves) =>
      Promise.all(chaves.filter((c) => c !== CACHE_NAME).map((c) => caches.delete(c)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const mesmaOrigem = url.origin === location.origin;

  if (!mesmaOrigem) {
    // CDNs (Chart.js, PDF.js, Lucide) e API do Strava: network-first, sem cache-first.
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        const copia = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
        return resp;
      });
    })
  );
});

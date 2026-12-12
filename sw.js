const CACHE_NAME = 'hiroshima-9trip-v17';
const APP_SHELL = ['./', './index.html', './pc.html', './mobile.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const CDN_ASSETS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css',
  'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css',
  'https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await Promise.allSettled(CDN_ASSETS.map(async (u) => {
      try {
        const res = await fetch(u, { mode: 'cors' });
        if (res && res.ok) await cache.put(u, res);
      } catch (_) {}
    }));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/firebaseio\.com|firebasedatabase\.app/.test(url.hostname)) return;

  if (url.hostname === 'unpkg.com') {
    event.respondWith((async () => {
      const hit = await caches.match(req.url) || await caches.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req.url, { mode: 'cors' });
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req.url, copy)).catch(() => {});
        }
        return res;
      } catch (_) {
        return Response.error();
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;

  const cacheKey = new Request(url.origin + url.pathname);
  event.respondWith((async () => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
    try {
      const res = await fetch(req, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(cacheKey, copy)).catch(() => {});
      }
      return res;
    } catch (_) {
      if (timer) clearTimeout(timer);
      const hit = await caches.match(cacheKey);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const fallback = url.pathname.endsWith('pc.html') ? './pc.html' : './mobile.html';
        return (await caches.match(fallback)) || Response.error();
      }
      return Response.error();
    }
  })());
});

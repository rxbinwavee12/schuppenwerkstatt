const CACHE_NAME = 'schuppenwerkstatt-v4.6.1';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=4.6.1',
  './app.js?v=4.6.1',
  './manifest.json',
  './icon.jpg'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)));
});

self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim());
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
  )));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Static Firebase SDKs (Cache-First)
  if (url.hostname.includes('gstatic.com')) {
    e.respondWith(
      caches.match(e.request).then(cachedResponse => {
        return cachedResponse || fetch(e.request).then(networkResponse => {
          return caches.open(CACHE_NAME).then(cache => {
            cache.put(e.request, networkResponse.clone());
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // Niemals Firebase API Domains abfangen
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firebaseapp.com') ||
    url.hostname.includes('firebasestorage.app')
  ) {
    return; // Lässt den Request normal ans Netz durch
  }

  // Network-First Strategie für eigene Dateien
  e.respondWith(
    fetch(e.request)
      .then(networkResponse => {
        return caches.open(CACHE_NAME).then(cache => {
          if (e.request.method === 'GET' && !url.protocol.startsWith('chrome-extension')) {
             cache.put(e.request, networkResponse.clone());
          }
          return networkResponse;
        });
      })
      .catch(() => {
        return caches.match(e.request).then(cachedResponse => {
           return cachedResponse || caches.match('./index.html');
        });
      })
  );
});
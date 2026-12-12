const CACHE_NAME = 'schuppenwerkstatt-v5.3.2';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=5.3.2',
  './app.js?v=5.3.2',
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

self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) {}
  const n = payload.notification || payload.data || {};
  const title = n.title || 'Schuppenwerkstatt';
  const body = n.body || 'Neue Crew-Nachricht!';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './icon.jpg',
      badge: './icon.jpg',
      vibrate: [200, 100, 200],
      data: { url: './' }
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('./');
    })
  );
});
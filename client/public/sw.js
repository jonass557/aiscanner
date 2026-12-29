// Lightweight PWA Service Worker for AIScanner (enables native 1-click app install without caching stale API/HTML data)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Always network-first pass-through so live quotes, auth & updates stay 100% fresh
  if (event.request.method !== 'GET') return;
});

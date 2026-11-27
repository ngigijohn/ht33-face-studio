/* Face Studio service worker: caches the whole app so it runs offline once installed.
   The asset list and version come from sw-assets.js (tools/build_pwa.py). */
importScripts('sw-assets.js');
const CACHE = 'face-studio-' + self.FS_VERSION;

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(self.FS_ASSETS)));
});
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('face-studio-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', ev => { if (ev.data === 'skip-waiting') self.skipWaiting(); });
self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // cache first (the cache is versioned as a whole), fall back to the network
  ev.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => req.mode === 'navigate' ? caches.match('face-studio.html') : Response.error())));
});

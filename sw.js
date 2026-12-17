// Kleiner Service Worker: Die App lädt immer zuerst frisch aus dem Netz.
// Nur ohne Internet nimmt sie die zuletzt geladene Version (ohne KI, Klassen-Themen und Bestenliste).
const CACHE = 'lernapp-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', e => {
  const req = e.request;
  // Nur eigene Dateien der App; Server (KI), Schriften, KaTeX usw. laufen ganz normal übers Netz
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || (req.mode === 'navigate' ? caches.match('./', { ignoreSearch: true }) : undefined))
        .then(hit => hit || Response.error()))
  );
});

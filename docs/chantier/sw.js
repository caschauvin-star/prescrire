// Prescrire Chantier : l'application est mise en cache pour s'ouvrir sans réseau.
// Les échanges avec le relais ne passent jamais par le cache.
const VERSION = "chantier-1.1.0";
const FICHIERS = ["./", "index.html", "app.css", "app.js", "manifest.webmanifest", "vendor/jsQR.js",
  "fonts/archivo-latin-400-normal.woff2", "fonts/archivo-latin-500-normal.woff2", "fonts/archivo-latin-600-normal.woff2", "fonts/archivo-latin-700-normal.woff2",
  "icones/icone-192.png", "icones/apple-touch-icon.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // le réseau d'abord (mise à jour), le cache si pas de réseau
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copie = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});

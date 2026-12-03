/*
 * Service worker de la PWA "Flota ISA".
 * - La pizarra (index.html) se pide primero a la red para recibir siempre la última versión;
 *   si no hay señal, se abre la copia guardada.
 * - Íconos y manifest se sirven desde la copia guardada.
 * - Nunca guarda ni intercepta los datos de Google Sheets (Apps Script) ni otras páginas:
 *   solo archivos de este mismo sitio.
 */
var CACHE = 'flota-isa-202612021258';
var ARCHIVOS = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARCHIVOS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Apps Script, fuentes, librerías: directo a la red

  // La pizarra: red primero (versión nueva), copia guardada si no hay conexión
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    e.respondWith(fetch(req).then(function (res) {
      var copia = res.clone();
      caches.open(CACHE).then(function (c) { c.put('./index.html', copia); });
      return res;
    }).catch(function () {
      return caches.match('./index.html');
    }));
    return;
  }
  // Íconos y manifest: copia guardada primero
  e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req); }));
});

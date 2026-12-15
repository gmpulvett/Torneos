// Guarda la aplicación para que abra sin conexión. Los datos de Lichess no se guardan: siempre van a la red.
const CACHE = 'torneos-v5';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'app.js', 'partida.js', 'vistas.js', 'bases.js', 'nucleo.js', 'aperturas.js', 'piezas.js', 'sonido.js', 'motor.js', 'lib/chess.js',
  'contenido.json', 'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-180.png', 'iconos/icono-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Primero la red, para que las versiones nuevas lleguen en cuanto hay conexión; si falla, lo guardado.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});

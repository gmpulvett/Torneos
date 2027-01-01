// Guarda la aplicación para que abra al instante y sin conexión. Los datos de Lichess no se guardan: siempre van a la red.
// Cómo llegan las versiones nuevas: la página (index.html) se pide siempre a la red, con un tope de espera corto; ella nombra cada archivo con su número de versión (?v=N).
// Los archivos con número de versión se sirven de lo guardado sin preguntar a la red: abrir la aplicación cuesta una sola petición pequeña.
const V = '106', CACHE = 'torneos-v' + V;
// El motor se guarda aparte y no se borra con cada versión: pesa, no cambia sin cambiar de nombre y tiene que estar a mano sin internet. La primera vez lo trae app.js.
const MOTOR = 'motor-sf19';
// Lo mismo el reconocedor de voz del dictado (carpeta voz). Su modelo, de 40 megas, no se guarda aquí: lo guarda el propio reconocedor, ya descomprimido, y guardarlo dos veces ocuparía el doble.
const VOZ = 'voz-1';
// Y los problemas de Lichess (carpeta problemas): los guarda problemas.js, tema a tema, en su propio almacén. Aquí solo se cuida de no borrarlo ni guardarlo dos veces.
const PROBLEMAS = 'problemas-1';
// Y lo último que llegó de Lichess (listas, torneos y rondas): lo guarda app.js para enseñarlo si Lichess no contesta (V87).
const DATOS = 'datos-1';
// Y el resumen de las rondas terminadas (quién jugó con quién y el resultado), para la ficha de cada jugador: lo guarda vistas.js (V105).
const RONDAS = 'rondas-1';
const CON_VERSION = ['estilos.css', 'app.js', 'partida.js', 'vistas.js', 'bases.js', 'busca.js', 'eco.js', 'zip.js', 'nucleo.js', 'aperturas.js', 'piezas.js', 'lienzo.js', 'sonido.js', 'motor.js', 'vision.js', 'escaner.js', 'dictado.js', 'voz.js', 'posvoz.js', 'problemas.js', 'lib/chess.js',
  'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-180.png', 'iconos/presentacion.webp', 'iconos/presentacion-base.webp'];
const SUELTOS = ['./', 'index.html', 'contenido.json', 'iconos/icono-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CON_VERSION.map((a) => a + '?v=' + V).concat(SUELTOS))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== MOTOR && k !== VOZ && k !== PROBLEMAS && k !== DATOS && k !== RONDAS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// El motor de varios hilos solo arranca si la página está «aislada» de otras webs, y eso se pide con estas cabeceras. El servidor (GitHub Pages) no deja ponerlas,
// así que las pone este archivo a todo lo que sirve de la propia aplicación. Lo de Lichess no pasa por aquí y sigue llegando igual (Lichess permite pedirle datos desde otras webs).
function aislar(r) {
  if (!r || r.type === 'opaque' || r.type === 'opaqueredirect' || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(r.status === 204 || r.status === 304 ? null : r.body, { status: r.status, statusText: r.statusText, headers: h });
}
function deLaRed(pedido, donde) {
  return fetch(pedido).then((r) => { if (r.ok) { const copia = r.clone(); caches.open(donde || CACHE).then((c) => c.put(pedido, copia)); } return r; });
}
const guardado = (pedido) => caches.match(pedido).then((r) => r || caches.match(pedido, { ignoreSearch: true }));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/voz/') && u.pathname.endsWith('.tar.gz')) return;
  if (u.pathname.includes('/problemas/')) return;
  // Archivos con número de versión y el motor (no cambia sin cambiar de nombre): lo guardado, sin esperar a la red.
  const aparte = u.pathname.includes('/motor/') ? MOTOR : u.pathname.includes('/voz/') ? VOZ : '';
  if (u.searchParams.has('v') || aparte) {
    e.respondWith(caches.match(e.request).then((r) => r || deLaRed(e.request, aparte || CACHE).catch(() => guardado(e.request))).then(aislar));
    return;
  }
  // La página y los textos: primero la red, para que las versiones nuevas lleguen en cuanto hay conexión; si tarda más de tres segundos o falla, lo guardado.
  const red = deLaRed(e.request);
  const tope = new Promise((ok) => setTimeout(ok, 3000)).then(() => guardado(e.request));
  e.respondWith(Promise.race([red.catch(() => null), tope]).then((r) => r || red.catch(() => guardado(e.request))).then((r) => r || caches.match('index.html')).then(aislar));
});

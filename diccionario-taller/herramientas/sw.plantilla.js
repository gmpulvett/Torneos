// Diccionario Pro — guarda la aplicación y sus diccionarios para que funcione entera sin internet.
// Lo guardado va en una base propia (IndexedDB «dp-app») y no en la caché del navegador: así otra aplicación del mismo
// sitio no puede borrarlo al limpiar sus cachés, y esta tampoco toca nada de las demás.
// Cada archivo se guarda por su huella: al llegar una versión nueva solo se descargan los archivos que han cambiado.
const VERSION = '__VERSION__';
const ARCHIVOS = __ARCHIVOS__;      // ruta → [huella, tipo]
const BD = 'dp-app';

function abrir() {
  return new Promise((ok, mal) => {
    const p = indexedDB.open(BD, 1);
    p.onupgradeneeded = () => { const d = p.result; d.createObjectStore('f'); d.createObjectStore('m'); };
    p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error);
  });
}
const pide = (q) => new Promise((ok, mal) => { q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); });
async function leer(almacen, clave) { const d = await abrir(); try { return await pide(d.transaction(almacen).objectStore(almacen).get(clave)); } finally { d.close(); } }
async function poner(almacen, clave, valor) {
  const d = await abrir();
  try { await new Promise((ok, mal) => { const t = d.transaction(almacen, 'readwrite'); t.objectStore(almacen).put(valor, clave); t.oncomplete = ok; t.onerror = () => mal(t.error); t.onabort = () => mal(t.error); }); } finally { d.close(); }
}
async function claves(almacen) { const d = await abrir(); try { return await pide(d.transaction(almacen).objectStore(almacen).getAllKeys()); } finally { d.close(); } }
async function quitar(almacen, lista) {
  if (!lista.length) return; const d = await abrir();
  try { await new Promise((ok) => { const t = d.transaction(almacen, 'readwrite'); for (const k of lista) t.objectStore(almacen).delete(k); t.oncomplete = ok; t.onerror = ok; t.onabort = ok; }); } finally { d.close(); }
}

const direccion = (ruta) => new URL(ruta, self.registration.scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const tengo = new Set(await claves('f'));
    for (const [ruta, [huella]] of Object.entries(ARCHIVOS)) {
      if (tengo.has(huella)) continue;
      const r = await fetch(direccion(ruta), { cache: 'no-cache' });
      if (!r.ok) throw new Error('No se pudo guardar ' + ruta);
      await poner('f', huella, await r.arrayBuffer());
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    await poner('m', 'actual', { version: VERSION, archivos: ARCHIVOS });
    const vivas = new Set(Object.values(ARCHIVOS).map((x) => x[0]));
    await quitar('f', (await claves('f')).filter((k) => !vivas.has(k)));
    await self.clients.claim();
  })());
});

let mapa = null;                                   // dirección completa → [huella, tipo]
function elMapa() {
  if (!mapa) { mapa = new Map(); for (const [ruta, v] of Object.entries(ARCHIVOS)) mapa.set(direccion(ruta), v); mapa.set(self.registration.scope, ARCHIVOS['index.html']); }
  return mapa;
}
self.addEventListener('fetch', (e) => {
  const p = e.request; if (p.method !== 'GET') return;
  const u = new URL(p.url); if (u.origin !== location.origin) return;
  const dato = elMapa().get(u.origin + u.pathname);
  if (!dato) return;                               // lo que no es de la aplicación sigue su camino normal
  e.respondWith((async () => {
    try {
      const cuerpo = await leer('f', dato[0]);
      if (cuerpo) return new Response(cuerpo, { status: 200, headers: { 'Content-Type': dato[1], 'Content-Length': String(cuerpo.byteLength), 'Cache-Control': 'no-store' } });
    } catch (err) { /* a la red */ }
    return fetch(p);
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION }); });

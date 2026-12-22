// Diccionario Pro — guarda la aplicación y sus diccionarios para que funcione entera sin internet.
// Lo guardado va en una base propia (IndexedDB «dp-app») y no en la caché del navegador: así otra aplicación del mismo
// sitio no puede borrarlo al limpiar sus cachés, y esta tampoco toca nada de las demás.
// Cada archivo se guarda por su huella: al llegar una versión nueva solo se descargan los archivos que han cambiado.
const VERSION = '1.1-96a78c71';
const ARCHIVOS = {
 "../voz/captura.js": [
  "cf0d84a228dd139a1ce8",
  "text/javascript; charset=utf-8"
 ],
 "../voz/vosk.wasm": [
  "e2a33196eacd6cd7d863",
  "application/wasm"
 ],
 "../voz/vosk.worker.js": [
  "702b6c96207e2a2ce086",
  "text/javascript; charset=utf-8"
 ],
 "css/estilos.css": [
  "72155509ab68b5909a49",
  "text/css; charset=utf-8"
 ],
 "datos/defs.bin": [
  "9ff3cada5122ddbb5a84",
  "application/octet-stream"
 ],
 "datos/fon.bin": [
  "f30adba8df8e62b31e80",
  "application/octet-stream"
 ],
 "datos/formas.bin": [
  "c3bceeba3645c20ada68",
  "application/octet-stream"
 ],
 "datos/info.json": [
  "94de85d03edd56d2837b",
  "application/json"
 ],
 "datos/nombres.bin": [
  "761fe407d3aed58431c7",
  "application/octet-stream"
 ],
 "datos/propio.bin": [
  "94b12898d382e81c86c2",
  "application/octet-stream"
 ],
 "datos/sinos.bin": [
  "3410cf3fe08ba9e798d6",
  "application/octet-stream"
 ],
 "iconos/icono-180.png": [
  "8936ca808a6e0b2419cf",
  "image/png"
 ],
 "iconos/icono-192.png": [
  "db5af1a137f8f22f2e2f",
  "image/png"
 ],
 "iconos/icono-512-m.png": [
  "2db4a0a6ac7a1053312f",
  "image/png"
 ],
 "iconos/icono-512.png": [
  "10036e305f20f061e537",
  "image/png"
 ],
 "index.html": [
  "d3f0b9d97a0af0257594",
  "text/html; charset=utf-8"
 ],
 "js/a11y.js": [
  "e710582da78fff6dcd0f",
  "text/javascript; charset=utf-8"
 ],
 "js/almacen.js": [
  "14fae2291143d8ac2978",
  "text/javascript; charset=utf-8"
 ],
 "js/analisis.js": [
  "2aa995246b50ff5c2116",
  "text/javascript; charset=utf-8"
 ],
 "js/app.js": [
  "de30e30438fb6aea3ff4",
  "text/javascript; charset=utf-8"
 ],
 "js/config.js": [
  "95a3585b9cba6d731027",
  "text/javascript; charset=utf-8"
 ],
 "js/deletreo.js": [
  "d4bd39d7dfba4c2e0f42",
  "text/javascript; charset=utf-8"
 ],
 "js/dictado.js": [
  "b6996fbca5b9d35b2631",
  "text/javascript; charset=utf-8"
 ],
 "js/dudas.js": [
  "78b9ffb96259ec595b70",
  "text/javascript; charset=utf-8"
 ],
 "js/escritura.js": [
  "0bc9e26d489bc54d004b",
  "text/javascript; charset=utf-8"
 ],
 "js/lexico.js": [
  "8d7ccfc59c059e2a84b3",
  "text/javascript; charset=utf-8"
 ],
 "js/memoria.js": [
  "e357fb00e49dd6f85199",
  "text/javascript; charset=utf-8"
 ],
 "js/nube.js": [
  "8cc287aceccfa698edae",
  "text/javascript; charset=utf-8"
 ],
 "js/ortografia.js": [
  "e086bb77707b9ed05a5b",
  "text/javascript; charset=utf-8"
 ],
 "js/preguntas.js": [
  "52accbad3b6022c080ed",
  "text/javascript; charset=utf-8"
 ],
 "js/propio.js": [
  "8c1758f5c81b3d9293e7",
  "text/javascript; charset=utf-8"
 ],
 "js/pulido.js": [
  "a8dfffa8a3e4031f6e4f",
  "text/javascript; charset=utf-8"
 ],
 "js/puntuacion.js": [
  "9e16af3be3b8bc038275",
  "text/javascript; charset=utf-8"
 ],
 "js/significado.js": [
  "57a11397fb204d436acb",
  "text/javascript; charset=utf-8"
 ],
 "js/sinonimos.js": [
  "8a8105fd1ceb3e0e46dc",
  "text/javascript; charset=utf-8"
 ],
 "js/sonido.js": [
  "c6198d00ec0149e2737c",
  "text/javascript; charset=utf-8"
 ],
 "js/texto.js": [
  "b58d7c9fdad29468e84a",
  "text/javascript; charset=utf-8"
 ],
 "js/voz-interna.js": [
  "21a91a65177d178e96c2",
  "text/javascript; charset=utf-8"
 ],
 "manifest.webmanifest": [
  "fe9bf01c99d90a262ba7",
  "application/manifest+json"
 ]
};      // ruta → [huella, tipo]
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

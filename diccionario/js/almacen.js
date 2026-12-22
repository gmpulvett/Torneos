// ALMACÉN del teléfono (IndexedDB): ajustes, memoria e historial. Todo queda en el dispositivo.
const NOMBRE = 'dp-datos', V = 1;
let bd = null; const enMemoria = { kv: new Map(), historial: new Map() }; let sinBD = false;

function abrir() {
  if (bd || sinBD) return Promise.resolve(bd);
  return new Promise((ok) => {
    let p;
    try { p = indexedDB.open(NOMBRE, V); } catch (e) { sinBD = true; ok(null); return; }
    p.onupgradeneeded = () => { const d = p.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('historial')) d.createObjectStore('historial', { keyPath: 'id' }); };
    p.onsuccess = () => { bd = p.result; bd.onversionchange = () => { try { bd.close(); } catch (e) { /* nada */ } bd = null; }; ok(bd); };
    p.onerror = () => { sinBD = true; ok(null); };
    p.onblocked = () => { sinBD = true; ok(null); };
  });
}
function tx(almacen, modo, fn) {
  return abrir().then((d) => {
    if (!d) return fn(null);
    return new Promise((ok, mal) => {
      let r; const t = d.transaction(almacen, modo); const s = t.objectStore(almacen);
      const q = fn(s); if (q && 'onsuccess' in q) q.onsuccess = () => { r = q.result; };
      t.oncomplete = () => ok(r); t.onerror = () => mal(t.error); t.onabort = () => mal(t.error);
    });
  });
}
export async function leer(clave, porDefecto = null) {
  try { const v = await tx('kv', 'readonly', (s) => (s ? s.get(clave) : null)); if (v === undefined || v === null) return enMemoria.kv.has(clave) ? enMemoria.kv.get(clave) : porDefecto; return v; } catch (e) { return enMemoria.kv.has(clave) ? enMemoria.kv.get(clave) : porDefecto; }
}
export async function guardar(clave, valor) {
  enMemoria.kv.set(clave, valor);
  try { await tx('kv', 'readwrite', (s) => (s ? s.put(valor, clave) : null)); } catch (e) { /* queda en memoria */ }
}
export async function historialLista() {
  let l = [];
  try { l = (await tx('historial', 'readonly', (s) => (s ? s.getAll() : null))) || []; } catch (e) { l = []; }
  if (!l.length) l = [...enMemoria.historial.values()];
  return l.sort((a, b) => b.fecha - a.fecha);
}
export async function historialPoner(e) {
  enMemoria.historial.set(e.id, e);
  try { await tx('historial', 'readwrite', (s) => (s ? s.put(e) : null)); } catch (err) { /* queda en memoria */ }
}
export async function historialBorrar(id) {
  enMemoria.historial.delete(id);
  try { await tx('historial', 'readwrite', (s) => (s ? s.delete(id) : null)); } catch (e) { /* nada */ }
}
export async function historialVaciar() {
  enMemoria.historial.clear();
  try { await tx('historial', 'readwrite', (s) => (s ? s.clear() : null)); } catch (e) { /* nada */ }
}
/** Deja como mucho «tope» textos y quita los de más de «dias» días. */
export async function historialLimpiar(tope = 30, dias = 30) {
  const l = await historialLista(); const limite = Date.now() - dias * 864e5;
  for (let i = 0; i < l.length; i++) if (i >= tope || l[i].fecha < limite) await historialBorrar(l[i].id);
}
export function pedirPersistencia() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* da igual */ } }

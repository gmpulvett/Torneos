// NUBE: copia cifrada de la memoria, ligada a un código que solo tiene el usuario.
// El servicio guarda un bloque ilegible: sin el código no se puede leer ni encontrar. Cada persona tiene su código y su memoria.
import { CONFIG } from './config.js';
import { fusionar } from './memoria.js';

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';        // sin I, O, 0 ni 1, que se confunden
const cod = new TextEncoder(), dec = new TextDecoder();
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const disponible = () => !!CONFIG.nubeUrl && !!(globalThis.crypto && crypto.subtle);

/** Código nuevo: 16 letras y números en cuatro grupos. */
export function generarCodigo() {
  const r = new Uint8Array(16); crypto.getRandomValues(r);
  let s = ''; for (let i = 0; i < 16; i++) s += ALFABETO[r[i] % 32];
  return s.replace(/(.{4})(?=.)/g, '$1-');
}
/** Limpia un código escrito por el usuario (con o sin guiones, en mayúsculas o minúsculas). Devuelve '' si no vale. */
export function normalizarCodigo(texto) {
  const limpio = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (limpio.length !== 16 || [...limpio].some((c) => !ALFABETO.includes(c))) return '';
  return limpio.replace(/(.{4})(?=.)/g, '$1-');
}
/** Cómo se lee el código en voz alta: letra a letra. */
export const codigoLeido = (c) => c.split('-').map((g) => g.split('').join(' ')).join(', ');

const claves = new Map();
async function derivar(codigo) {
  if (claves.has(codigo)) return claves.get(codigo);
  const base = await crypto.subtle.importKey('raw', cod.encode(codigo.replace(/-/g, '')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: cod.encode('diccionario-pro/memoria/v1'), iterations: 200000 }, base, 512));
  const clave = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const id = b64u(await crypto.subtle.digest('SHA-256', bits.slice(32)));
  const r = { clave, id }; claves.set(codigo, r); return r;
}
export async function cifrar(codigo, pares) {
  const { clave } = await derivar(codigo); const iv = new Uint8Array(12); crypto.getRandomValues(iv);
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, cod.encode(JSON.stringify({ v: 1, pares })));
  return JSON.stringify({ v: 1, iv: b64u(iv), datos: b64u(datos) });
}
export async function descifrar(codigo, bloque) {
  const { clave } = await derivar(codigo); const o = JSON.parse(bloque);
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64u(o.iv) }, clave, deB64u(o.datos));
  const j = JSON.parse(dec.decode(claro)); return Array.isArray(j.pares) ? j.pares : [];
}
async function pedir(metodo, id, cuerpo) {
  const ctl = new AbortController(); const reloj = setTimeout(() => ctl.abort(), 12000);
  try {
    return await fetch(CONFIG.nubeUrl.replace(/\/$/, '') + '/m/' + id, { method: metodo, body: cuerpo, headers: cuerpo ? { 'content-type': 'application/json' } : undefined, signal: ctl.signal, cache: 'no-store' });
  } finally { clearTimeout(reloj); }
}
/**
 * Une la memoria del teléfono con la de la nube y deja las dos iguales.
 * Devuelve { ok, pares, motivo }. Si no hay conexión, ok es false y los pares quedan como estaban: se reintenta después.
 */
export async function sincronizar(codigo, pares) {
  if (!disponible()) return { ok: false, pares, motivo: 'sin-servicio' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, pares, motivo: 'sin-conexion' };
  try {
    const { id } = await derivar(codigo);
    const r = await pedir('GET', id);
    let remotos = [];
    if (r.status === 200) { try { remotos = await descifrar(codigo, await r.text()); } catch (e) { return { ok: false, pares, motivo: 'codigo' }; } }
    else if (r.status !== 404) return { ok: false, pares, motivo: 'servicio' };
    const unidos = fusionar(pares, remotos);
    const igual = JSON.stringify(unidos) === JSON.stringify(fusionar(remotos, []));
    // sin nada aprendido no se sube nada: no hace falta ocupar sitio en la nube
    if ((!igual || r.status === 404) && unidos.length) { const w = await pedir('PUT', id, await cifrar(codigo, unidos)); if (!w.ok) return { ok: false, pares: unidos, motivo: 'servicio' }; }
    return { ok: true, pares: unidos, habia: r.status === 200 };
  } catch (e) { return { ok: false, pares, motivo: 'sin-conexion' }; }
}

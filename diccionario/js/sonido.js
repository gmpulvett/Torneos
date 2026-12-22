// ASOCIAR POR SONIDO: de lo que se oyó (o se escribió como suena) a la palabra real que más se le parece.
// La clave de sonido iguala lo que suena igual: b/v, s/z/c, ll/y, g/j, la hache muda, qu/k, las tildes.
// La misma función está en herramientas/construir_datos.py (codigo_sonido): si se cambia una, se cambia la otra.
import { minus } from './texto.js';

const SIN = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
export function codigoSonido(palabra) {
  let w = minus(palabra).replace(/[áéíóú]/g, (c) => SIN[c]).replace(/[^a-zñü]/g, '');
  w = w.replace(/ch/g, 'C').replace(/ll/g, 'y').replace(/rr/g, 'r')
    .replace(/qu(?=[ei])/g, 'k').replace(/q/g, 'k')
    .replace(/gü/g, 'gW').replace(/ü/g, 'u')
    .replace(/gu(?=[ei])/g, 'g').replace(/g(?=[ei])/g, 'j')
    .replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
    .replace(/z/g, 's').replace(/v/g, 'b').replace(/w/g, 'u')
    .replace(/^x/, 's').replace(/x/g, 'ks').replace(/h/g, '').replace(/ñ/g, 'N')
    .replace(/y$/, 'i').replace(/^y$/, 'i').replace(/W/g, 'u').replace(/^ps/, 's');
  return w.replace(/(.)\1+/g, '$1');
}

const ALFA = 'abCdefgijklmnNoprstuy';
// sonidos que el oído (y el micrófono) confunde con facilidad: cambiarlos cuesta menos
const CERCA = ['bp', 'dt', 'gk', 'mn', 'nN', 'lr', 'sf', 'jg', 'ei', 'ou', 'yi', 'Cs', 'bd', 'bg', 'ly', 'kp', 'kt', 'pt'];
const cerca = (a, b) => CERCA.includes(a + b) || CERCA.includes(b + a);

/** Distancia entre dos claves de sonido (0 = suenan igual). */
export function distanciaSonido(a, b) {
  const n = a.length, m = b.length; let ant = Array.from({ length: m + 1 }, (_, j) => j), act = new Array(m + 1);
  for (let i = 1; i <= n; i++) {
    act[0] = i;
    for (let j = 1; j <= m; j++) {
      const cambio = a[i - 1] === b[j - 1] ? 0 : cerca(a[i - 1], b[j - 1]) ? 0.6 : 1;
      act[j] = Math.min(ant[j] + 1, act[j - 1] + 1, ant[j - 1] + cambio);
    }
    [ant, act] = [act, ant];
  }
  return ant[m];
}

function vecinas(c) {
  const r = new Set();
  for (let i = 0; i <= c.length; i++) {
    if (i < c.length) { r.add(c.slice(0, i) + c.slice(i + 1)); for (const l of ALFA) if (l !== c[i]) r.add(c.slice(0, i) + l + c.slice(i + 1)); }
    for (const l of ALFA) r.add(c.slice(0, i) + l + c.slice(i));
    if (i < c.length - 1) r.add(c.slice(0, i) + c[i + 1] + c[i] + c.slice(i + 2));
  }
  r.delete(c); r.delete('');
  return r;
}

/**
 * Palabras reales que suenan como el texto dado (que puede ser una palabra desconocida o varias palabras mal oídas).
 * Devuelve [{ palabra, d }] de más a menos parecida; d = 0 si suena igual.
 */
export function parecidas(lex, texto, cuantas = 3) {
  if (!lex.t.fon) return [];
  const c = codigoSonido(String(texto || '').replace(/\s+/g, ''));
  if (c.length < 2) return [];
  const vistas = new Map();
  const mira = (clave) => { for (const p of lex.porSonido(clave)) if (!vistas.has(p)) vistas.set(p, distanciaSonido(c, clave)); };
  mira(c);
  const v1 = vecinas(c); for (const k of v1) mira(k);
  // si a un paso no hay nada (o la palabra es larga), se mira a dos pasos
  if (!vistas.size || (c.length >= 7 && vistas.size < cuantas)) { let n = 0; for (const k of v1) { if (k.length < 2) continue; for (const k2 of vecinas(k)) mira(k2); if (++n > 400) break; } }
  const tope = c.length <= 4 ? 1 : c.length <= 7 ? 1.7 : 2.3;
  return [...vistas].map(([palabra, d]) => ({ palabra, d, f: lex.frecuencia(palabra) }))
    .filter((x) => x.d <= tope && minus(x.palabra) !== minus(String(texto)))
    .sort((a, b) => (a.d - b.d) || (b.f - a.f) || (a.palabra.length - b.palabra.length))
    .slice(0, cuantas).map(({ palabra, d }) => ({ palabra, d }));
}

/**
 * Búsqueda amplia: recorre todas las claves de sonido. Para cuando lo oído queda lejos de cualquier palabra
 * (el micrófono destroza las palabras largas que no conoce). Más lenta: solo para preguntas.
 */
export function parecidasLejos(lex, texto, cuantas = 3) {
  if (!lex.t.fon) return [];
  const c = codigoSonido(String(texto || '').replace(/\s+/g, '')); if (c.length < 8) return [];
  const tope = c.length * 0.3; const mejores = [];
  for (const k of lex.clavesDeSonido()) {
    if (Math.abs(k.length - c.length) > tope || k[0] !== c[0] && k[1] !== c[1] && k[0] !== c[1] && k[1] !== c[0]) continue;
    const d = distanciaSonido(c, k); if (d > tope) continue;
    mejores.push({ k, d }); if (mejores.length > 60) { mejores.sort((a, b) => a.d - b.d); mejores.length = 20; }
  }
  mejores.sort((a, b) => a.d - b.d);
  const r = [];
  for (const { k, d } of mejores.slice(0, 12)) for (const palabra of lex.porSonido(k).slice(0, 2)) r.push({ palabra, d, f: lex.frecuencia(palabra) });
  return r.sort((a, b) => (a.d - b.d) || (b.f - a.f)).slice(0, cuantas).map(({ palabra, d }) => ({ palabra, d }));
}

/**
 * ¿Qué palabra quiso decir? Para preguntas: una palabra que el léxico no conoce, o varias que juntas suenan a una sola.
 * Devuelve { palabra, aviso, otras } (aviso vacío si se toma tal cual) o null si no hay nada parecido.
 */
export function entender(lex, entrada, ortografia = null, op = {}) {
  const q = String(entrada || '').trim().replace(/[¿?¡!.,;:"]/g, '').replace(/\s+/g, ' '); const w = minus(q);
  if (!q) return null;
  const conocida = (x) => !!(lex.forma(x) || lex.nombreInfo(x) || lex.propio(x).length || lex.definiciones(x).length);
  const lemaDe = (x) => { const d = lex.forma(x); return d ? d.tags[0].lema : x; };
  const distintas = (principal, lista) => lista.filter((x) => x !== principal && lemaDe(x) !== lemaDe(principal) && lemaDe(x) !== principal).slice(0, 2);
  const oido = (principal, otras, oida) => 'He oído ' + oida + '. Entiendo ' + principal + (otras.length ? '. Si no, puede ser ' + otras.join(' o ') : '') + '. ';
  if (!/\s/.test(w)) {
    if (conocida(w)) return { palabra: q, aviso: '', otras: [] };
    if (!/[aeiouáéíóú]/.test(w)) return null;
    const orto = ortografia ? ortografia(w).filter((x) => x.coste < 2.6) : [];
    const son = parecidas(lex, w, 4).filter((x) => x.d <= (codigoSonido(w).length <= 6 ? 1.2 : 2.3));
    // seguro: solo le faltaba la tilde o una letra de las que suenan igual (b/v, h, s/z/c…)
    if (son.length && son[0].d === 0) return { palabra: son[0].palabra, aviso: 'Se escribe ' + son[0].palabra + '. ', otras: [] };
    if (orto.length && orto[0].coste < 1.5) return { palabra: orto[0].palabra, aviso: 'Se escribe ' + orto[0].palabra + '. ', otras: [] };
    let cand = [...new Set([...orto.slice(0, 2).map((x) => x.palabra), ...son.map((x) => x.palabra)])];
    if (!cand.length) cand = parecidasLejos(lex, w, 3).map((x) => x.palabra);
    if (!cand.length) return null;
    const otras = distintas(cand[0], cand.slice(1));
    return { palabra: cand[0], aviso: 'No conozco ' + q + '. Lo más parecido es ' + cand[0] + (otras.length ? '. Si no, puede ser ' + otras.join(' o ') : '') + '. ', otras };
  }
  // varias palabras: una expresión conocida se queda como está
  if (lex.propio(w).length || lex.definiciones(w).length) return { palabra: q, aviso: '', otras: [] };
  const junta = w.replace(/\s+/g, '');
  const trozos = w.split(' ');
  // ¿son palabras de verdad (o les falta solo una tilde)? Entonces puede ser una frase y no una palabra partida
  const vale = (t) => conocida(t) || (ortografia && (ortografia(t)[0] || { coste: 9 }).coste < 1.2);
  const sueltas = trozos.every(vale);
  // el micrófono parte en trozos la palabra que no reconoce («mur ciego lago»): juntos suenan a una sola
  const p = parecidas(lex, junta, 4).filter((x) => x.palabra.length >= 5 && x.d <= (junta.length >= 9 ? 2.3 : 1.2));
  if (lex.forma(junta) && junta.length >= 5 && !(sueltas && trozos.every((t) => t.length >= 3))) return { palabra: junta, aviso: oido(junta, [], q), otras: [] };
  if (p.length) {
    const rara = trozos.some((t) => lex.frecuencia(t) < 4);
    const acepta = !sueltas || p[0].d === 0 || (p[0].d <= 1.2 && junta.length >= 9 && rara) || (p[0].d <= 2.3 && junta.length >= 10 && rara && trozos.length >= 3);
    if (acepta) { const otras = p[0].d === 0 ? [] : distintas(p[0].palabra, p.slice(1).map((x) => x.palabra)); return { palabra: p[0].palabra, aviso: oido(p[0].palabra, otras, q), otras }; }
  }
  // se sabe que dijo UNA palabra (pulsó Deletrear y habló): aunque los trozos sean palabras de verdad, se busca a qué suena todo junto
  if (op.unaPalabra) {
    if (lex.forma(junta) && junta.length >= 5) return { palabra: junta, aviso: oido(junta, [], q), otras: [] };
    const lejos = (p.length ? p : parecidasLejos(lex, junta, 3)).filter((x) => x.palabra.length >= 5);
    if (lejos.length) { const otras = distintas(lejos[0].palabra, lejos.slice(1).map((x) => x.palabra)); return { palabra: lejos[0].palabra, aviso: 'He oído ' + q + '. Lo más parecido es ' + lejos[0].palabra + (otras.length ? '. Si no, puede ser ' + otras.join(' o ') : '') + '. ', otras, dudosa: true }; }
    return { palabra: q, aviso: 'He oído ' + q + ' y no encuentro ninguna palabra que suene así. Dila otra vez, más despacio.', otras: [], dudosa: true, nada: true };
  }
  return { palabra: q, aviso: '', otras: [] };
}

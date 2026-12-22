// Utilidades de texto en español: tildes, mayúsculas, sílabas y acento.
// Pieza sin dependencias: la usan el pulido, el deletreo y las preguntas.

const MAPA_TILDES = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ü: 'U' };
const CON_TILDE = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };

export function sinTildes(s) { return s.replace(/[áéíóúüÁÉÍÓÚÜ]/g, (c) => MAPA_TILDES[c]); }
export function sinAcentos(s) { return s.replace(/[áéíóúÁÉÍÓÚ]/g, (c) => MAPA_TILDES[c]); }
export function tieneTilde(s) { return /[áéíóúÁÉÍÓÚ]/.test(s); }
export const minus = (s) => s.toLocaleLowerCase('es');
export const mayus = (s) => s.toLocaleUpperCase('es');
export function capitalizar(s) { return s ? mayus(s[0]) + s.slice(1) : s; }
export function esLetras(s) { return /^[a-záéíóúüñ]+$/i.test(s); }
export function empiezaMayuscula(s) { return !!s && s[0] !== minus(s[0]) && s[0] === mayus(s[0]); }
export function todoMayusculas(s) { return s.length > 1 && s === mayus(s) && s !== minus(s); }

/** Copia la forma de mayúsculas de «modelo» sobre «palabra». */
export function comoModelo(palabra, modelo) {
  if (!modelo) return palabra;
  if (todoMayusculas(modelo)) return mayus(palabra);
  if (empiezaMayuscula(modelo)) return capitalizar(palabra);
  return palabra;
}

// ---------- Sílabas ----------
const FUERTE = 'aeoáéó', DEBIL = 'iuü', DEBIL_TILDE = 'íú', VOCAL = 'aeiouáéíóúü';
const esVocal = (c) => VOCAL.includes(c);
const GRUPOS = new Set(['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr', 'ch', 'll', 'rr', 'tl']);

/** Divide una palabra (en minúsculas) en sílabas. */
export function silabas(palabra) {
  // la «u» muda de que, qui, gue, gui se marca para que no cuente como vocal
  const w = minus(palabra).replace(/([qg])u(?=[eiéí])/g, '$1\u0001');
  const trozos = []; // { t: texto, v: es núcleo vocálico }
  let i = 0;
  while (i < w.length) {
    if (!esVocal(w[i])) {
      let j = i; while (j < w.length && !esVocal(w[j])) j++;
      trozos.push({ t: w.slice(i, j), v: false }); i = j; continue;
    }
    let nucleo = w[i]; let j = i + 1;
    while (j < w.length && esVocal(w[j])) {
      const a = nucleo[nucleo.length - 1], b = w[j];
      const aF = FUERTE.includes(a) || DEBIL_TILDE.includes(a), bF = FUERTE.includes(b) || DEBIL_TILDE.includes(b);
      if (aF && bF) break;                                   // hiato
      if (nucleo.length === 2 && !DEBIL.includes(b)) break;  // triptongo: solo débil al final
      if (nucleo.length >= 3) break;
      nucleo += b; j++;
    }
    trozos.push({ t: nucleo, v: true }); i = j;
  }
  const sil = []; let actual = '';
  const ultimoNucleo = trozos.map((x) => x.v).lastIndexOf(true);
  let vistoNucleo = false;
  for (let k = 0; k < trozos.length; k++) {
    const tr = trozos[k];
    if (tr.v) { if (vistoNucleo && actual && /[aeiouáéíóúü]$/.test(actual)) { sil.push(actual); actual = ''; } actual += tr.t; vistoNucleo = true; continue; }
    if (!vistoNucleo || k > ultimoNucleo) { actual += tr.t; continue; }
    const c = tr.t, cons = c.replace(/\u0001/g, '');
    let corte;                                               // cuántas consonantes se quedan con la sílaba anterior
    if (cons.length === 1) corte = 0;
    else if (GRUPOS.has(cons.slice(-2))) corte = cons.length - 2;
    else corte = cons.length - 1;
    // posición real del corte dentro de c (la marca va siempre al final, tras q o g)
    sil.push(actual + c.slice(0, corte)); actual = c.slice(corte);
  }
  if (actual) sil.push(actual);
  return sil.map((x) => x.replace(/\u0001/g, 'u'));
}

/** Índice (desde el final: 1 = última) de la sílaba tónica según la escritura. */
export function tonicaDesdeFinal(palabra) {
  const s = silabas(palabra);
  for (let i = s.length - 1; i >= 0; i--) if (/[áéíóú]/.test(s[i])) return s.length - i;
  if (s.length === 1) return 1;
  const w = minus(palabra);
  return /[nsaeiou]$/.test(w) ? 2 : 1;
}

/** ¿Necesita tilde una palabra cuya sílaba tónica es la n-ésima desde el final? */
export function necesitaTilde(palabraSinTilde, desdeFinal) {
  const s = silabas(palabraSinTilde); const w = minus(palabraSinTilde);
  if (s.length === 1) return false;
  if (desdeFinal >= 3) return true;
  const finNSV = /[nsaeiou]$/.test(w);
  if (desdeFinal === 1) return finNSV;
  return !finNSV;
}

/** Pone la tilde en la sílaba indicada (desde el final) de una palabra sin tilde. */
export function ponerTilde(palabraSinTilde, desdeFinal) {
  const s = silabas(palabraSinTilde); const k = s.length - desdeFinal;
  if (k < 0) return palabraSinTilde;
  let si = s[k];
  // vocal que lleva la tilde: la fuerte; si hay dos débiles, la segunda
  let pos = -1;
  for (let i = 0; i < si.length; i++) if ('aeo'.includes(si[i])) { pos = i; break; }
  if (pos < 0) { for (let i = si.length - 1; i >= 0; i--) if ('iu'.includes(si[i]) && !(i > 0 && /[qg]/.test(si[i - 1]) && si[i] === 'u' && /[ei]/.test(si[i + 1] || ''))) { pos = i; break; } }
  if (pos < 0) return palabraSinTilde;
  si = si.slice(0, pos) + CON_TILDE[si[pos]] + si.slice(pos + 1);
  return s.slice(0, k).concat(si, s.slice(k + 1)).join('');
}

/** Nombre del tipo de palabra por su acento. */
export function tipoAcento(palabra) {
  const n = tonicaDesdeFinal(palabra);
  return n === 1 ? 'aguda' : n === 2 ? 'llana' : n === 3 ? 'esdrújula' : 'sobresdrújula';
}

/** Variantes de una palabra con una tilde en cada vocal posible (y sin ninguna). */
export function variantesDeTilde(palabra) {
  const base = sinAcentos(minus(palabra)); const r = new Set([base]);
  for (let i = 0; i < base.length; i++) if (CON_TILDE[base[i]]) r.add(base.slice(0, i) + CON_TILDE[base[i]] + base.slice(i + 1));
  return [...r];
}

/** Distancia de edición (Levenshtein) con tope. */
export function distancia(a, b, tope = 99) {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i]; let min = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(ant[j] + 1, fila[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      fila.push(v); if (v < min) min = v;
    }
    if (min > tope) return tope + 1;
    ant = fila;
  }
  return ant[b.length];
}

/** Lista en español: «a, b y c» (o con «o»). */
export function enumerar(lista, conj = 'y') {
  if (lista.length <= 1) return lista.join('');
  const ult = lista[lista.length - 1];
  let c = conj;
  if (conj === 'y' && /^h?i[^aeo]/i.test(sinTildes(ult))) c = 'e';
  if (conj === 'o' && /^h?o/i.test(sinTildes(ult))) c = 'u';
  return lista.slice(0, -1).join(', ') + ' ' + c + ' ' + ult;
}

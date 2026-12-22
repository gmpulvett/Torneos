// Ortografía de palabras sueltas: propone la forma correcta de una palabra que no está en el léxico.
// No cambia palabras que existen: solo corrige lo que no es una palabra.
import { sinAcentos, variantesDeTilde, minus } from './texto.js';

// Confusiones típicas: cada regla da variantes de la palabra con UN cambio.
function confusiones(w) {
  const r = new Set();
  const pon = (x) => { if (x && x !== w && x.length >= 1) r.add(x); };
  for (let i = 0; i < w.length; i++) {
    const c = w[i], sig = w[i + 1] || '', ant = w[i - 1] || '';
    const a = w.slice(0, i), z = w.slice(i + 1);
    if (c === 'b') pon(a + 'v' + z);
    if (c === 'v') pon(a + 'b' + z);
    if (c === 'h' && ant !== 'c') pon(a + z);                               // h de más
    if ('aeiou'.includes(c) && ant !== 'h' && (i === 0 || 'aeiou'.includes(ant) || /[nsblrd]/.test(ant))) pon(a + 'h' + c + z); // h de menos
    if (c === 'g' && 'ei'.includes(sig)) { pon(a + 'j' + z); pon(a + 'gu' + z); }
    if (c === 'j' && 'ei'.includes(sig)) pon(a + 'g' + z);
    if (c === 'l' && sig === 'l') pon(a + 'y' + w.slice(i + 2));
    if (c === 'y' && 'aeiou'.includes(sig)) pon(a + 'll' + z);
    if (c === 's') { if ('ei'.includes(sig)) pon(a + 'c' + z); pon(a + 'z' + z); if (i > 0 && 'aeiou'.includes(ant)) pon(a + 'x' + z); }
    if (c === 'c' && 'ei'.includes(sig)) { pon(a + 's' + z); pon(a + 'z' + z); }
    if (c === 'z') { pon(a + 's' + z); if ('ei'.includes(sig)) pon(a + 'c' + z); }
    if (c === 'x') pon(a + 's' + z);
    if (c === 'k') { pon(a + ('ei'.includes(sig) ? 'qu' : 'c') + z); }
    if (c === 'q' && sig !== 'u') pon(a + 'qu' + z);
    if (c === 'c' && sig === 's') pon(a + 'x' + w.slice(i + 2));
    if (c === 'n' && 'bp'.includes(sig)) pon(a + 'm' + z);
    if (c === 'm' && sig === 'v') pon(a + 'n' + z);
    if (c === 'r' && sig !== 'r' && ant !== 'r' && 'aeiou'.includes(ant) && 'aeiou'.includes(sig)) pon(a + 'rr' + z);
    if (c === 'r' && sig === 'r') pon(a + w.slice(i + 1));
    if (c === 'i' && (i === w.length - 1 || i === 0)) pon(a + 'y' + z);
    if (c === 'y' && i === w.length - 1) pon(a + 'i' + z);
    if (c === 'g' && sig === 'u' && 'ei'.includes(w[i + 2] || '')) pon(a + 'gü' + w.slice(i + 2));
    if (c === 'ñ') pon(a + 'n' + z);
    if (c === 'n' && 'aeiou'.includes(sig)) pon(a + 'ñ' + z);
    if (c === sig && !'lrceno'.includes(c)) pon(a + z);                    // letra doble
  }
  return r;
}

// Cambios generales de una letra (erratas de teclado): borrar, cambiar, intercambiar, añadir.
const ABC = 'abcdefghijklmnñopqrstuvwxyzáéíóú';
function erratas(w) {
  const r = new Set();
  for (let i = 0; i < w.length; i++) {
    r.add(w.slice(0, i) + w.slice(i + 1));
    if (i < w.length - 1) r.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
    for (const c of ABC) { if (c !== w[i]) r.add(w.slice(0, i) + c + w.slice(i + 1)); }
  }
  for (let i = 0; i <= w.length; i++) for (const c of ABC) r.add(w.slice(0, i) + c + w.slice(i));
  r.delete(w);
  return r;
}

/**
 * Candidatos para una palabra desconocida (en minúsculas).
 * Devuelve [{ palabra, coste, f }] ordenados del mejor al peor.
 */
export function candidatos(lex, palabra, op = {}) {
  const w = minus(palabra);
  if (w.length > 24) return [];                      // no es una palabra: no se busca parecido
  const vistos = new Map();
  const anota = (x, coste) => {
    if (x === w || x.length < 1) return;
    const d = lex.directa(x); if (!d) return;
    const ant = vistos.get(x);
    if (!ant || coste < ant.coste) vistos.set(x, { palabra: x, coste, f: d.f });
  };
  // letras alargadas: holaaa, siii
  const base0 = w.replace(/(.)\1{2,}/g, '$1');
  const bases = new Set([w]);
  if (base0 !== w) { bases.add(base0); bases.add(w.replace(/(.)\1{2,}/g, '$1$1')); }
  for (const b0 of bases) {
    const extra = b0 === w ? 0 : 0.5;
    if (b0 !== w) anota(b0, extra);
    for (const t of variantesDeTilde(b0)) anota(t, extra + 0.3);
    const b = sinAcentos(b0);
    // verbo con pronombres mal acentuado: dimelo → dímelo
    const cl = lex.cliticoCorregido(b0);
    if (cl && cl !== w) vistos.set(cl, { palabra: cl, coste: extra + 0.3, f: 3 });
    const n1 = confusiones(b);
    for (const x of n1) { anota(x, extra + 1); for (const t of variantesDeTilde(x)) anota(t, extra + 1.3); }
    if (b.length >= 4) {
      let cuenta = 0;
      for (const x of n1) {
        if (++cuenta > 60) break;
        for (const y of confusiones(x)) { anota(y, extra + 2); for (const t of variantesDeTilde(y)) anota(t, extra + 2.3); }
      }
    }
    if (b.length >= 5 && !op.sinErratas) {
      for (const x of erratas(b0)) anota(x, extra + 2.6);
      if (b0 !== b) for (const x of erratas(b)) anota(x, extra + 2.9);
    }
  }
  const lista = [...vistos.values()].map((c) => ({ ...c, nota: c.coste - 0.12 * c.f }));
  lista.sort((p, q) => p.nota - q.nota);
  return lista;
}

/**
 * Corrección segura de una palabra desconocida: la devuelve solo si hay un candidato claro.
 * { palabra } si se corrige; { dudas: [...] } si hay varias posibles; null si no hay nada parecido.
 */
export function corregir(lex, palabra) {
  const c = candidatos(lex, palabra);
  if (!c.length) return null;
  const mejor = c[0], seg = c[1];
  const errata = mejor.coste >= 2.6;
  if (errata) {
    // una errata solo se corrige si lleva a una palabra corriente y no hay otra parecida
    const otras = c.filter((x) => x.coste >= 2.6 && x.f >= mejor.f - 1);
    if (mejor.f >= 5 && otras.length === 1) return { palabra: mejor.palabra };
    return { dudas: c.slice(0, 3).map((x) => x.palabra) };
  }
  if (!seg || seg.nota - mejor.nota >= 0.55) return { palabra: mejor.palabra };
  // dos candidatos que solo se distinguen por la tilde (hablo, habló): se elige el más corriente si lo es con claridad
  if (sinAcentos(seg.palabra) === sinAcentos(mejor.palabra) && (mejor.f - seg.f >= 2 || (mejor.coste < seg.coste && mejor.f >= seg.f))) return { palabra: mejor.palabra };
  return { dudas: c.slice(0, 3).map((x) => x.palabra) };
}

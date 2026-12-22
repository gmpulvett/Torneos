// CAPA PROPIA: sentidos escritos a mano (definición, sinónimos y pistas de contexto). Aquí se elige el sentido que pide la frase.
import { minus, sinAcentos } from './texto.js';

export const NOMBRE_CLASE = { v: 'Verbo', n: 'Sustantivo', a: 'Adjetivo', r: 'Adverbio', x: '' };

/** Palabras de la frase (y sus formas básicas), sin tildes, para comparar con las pistas. */
export function bolsa(lex, frase, menos = '') {
  const b = new Set();
  for (const p of minus(frase || '').replace(/[^a-záéíóúüñ\s]/g, ' ').split(/\s+/)) {
    if (!p || p === menos) continue;
    b.add(sinAcentos(p));
    const d = lex.forma(p); if (d) for (const t of d.tags) b.add(sinAcentos(t.lema));
  }
  return b;
}

/** Cuántas pistas del sentido están en la frase. */
export function puntosDe(sentido, bolsaFrase) {
  let n = 0;
  for (const p of sentido.pistas) if (bolsaFrase.has(sinAcentos(p))) n++;
  return n;
}

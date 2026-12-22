// SIGNIFICADO: definiciones del diccionario interno. Si no tiene la palabra, lo dice: nunca inventa.
import { minus, enumerar } from './texto.js';
import { candidatos } from './ortografia.js';
import { bolsa, puntosDe, NOMBRE_CLASE } from './propio.js';

const TIPO = { n: 'sustantivo', a: 'adjetivo', r: 'adverbio', v: 'verbo', i: 'verbo', g: 'verbo', p: 'verbo', q: 'adjetivo' };

function deLema(lex, lema, tope = 3) {
  const ds = lex.definiciones(lema); if (!ds.length) return '';
  const partes = ds.slice(0, tope).map((d, k) => (ds.length > 1 ? (k + 1) + '. ' : '') + (d.pos ? capital(d.pos) + '. ' : '') + d.texto);
  return partes.join(' ');
}
const capital = (s) => (s ? s[0].toLocaleUpperCase('es') + s.slice(1) : s);

/** Texto de los sentidos de la capa propia de una palabra; con frase, solo el que encaja. */
function dePropio(lex, lema, frase, dicha) {
  const ss = lex.propio(lema).filter((s) => s.def); if (!ss.length) return null;
  if (frase) {
    const bf = bolsa(lex, frase, dicha);
    const con = ss.map((s) => ({ s, p: puntosDe(s, bf) })).sort((a, b) => b.p - a.p);
    if (con[0].p > 0 && (con.length === 1 || con[0].p > con[1].p)) return { texto: con[0].s.def, uno: true };
  }
  const lista = ss.slice(0, 4);
  return { texto: lista.map((s, k) => (lista.length > 1 ? (k + 1) + '. ' : '') + (NOMBRE_CLASE[s.clase] ? NOMBRE_CLASE[s.clase] + '. ' : '') + s.def).join(' '), uno: false };
}

/** Respuesta a «¿qué significa X?» (frase: opcional, donde aparece). Devuelve { texto, palabra, encontrado }. */
export function significado(lex, entrada, frase = '', vuelta = false) {
  const q = String(entrada || '').trim().replace(/[¿?¡!.,;:"]/g, '').replace(/\s+/g, ' ');
  if (!q) return { texto: 'Dime qué palabra quieres que te explique.', palabra: '', encontrado: false };
  const w = minus(q);
  if (!lex.t.defs) return { texto: 'El diccionario todavía se está cargando. Prueba en un momento.', palabra: q, encontrado: false };
  // primero la capa propia: la palabra tal cual, o la palabra de la que es forma
  if (lex.t.propio) {
    let pr = dePropio(lex, w, frase, w);
    if (pr) return { texto: pr.uno ? 'En esa frase, ' + q + ' significa: ' + pr.texto : capital(q) + ': ' + pr.texto, palabra: w, encontrado: true };
    const df = lex.forma(w);
    if (df) for (const tag of df.tags) {
      if (tag.lema === w) continue;
      pr = dePropio(lex, tag.lema, frase, w);
      if (pr) return { texto: capital(q) + ' es una forma de ' + tag.lema + '. ' + (pr.uno ? 'En esa frase significa: ' + pr.texto : capital(tag.lema) + ': ' + pr.texto), palabra: tag.lema, encontrado: true };
    }
  }
  // el Wikcionario la tiene solo como otra manera (o una manera incorrecta) de escribir otra palabra: se explica esa
  {
    const ds = lex.definiciones(w);
    const m = ds.length && /^(Deletreo incorrecto|Grafía alternativa|Grafía obsoleta|Variante|Forma alternativa|Grafía incorrecta) de ([a-záéíóúüñ]+)/i.exec(ds[0].texto.replace(/^[^:]{0,40}: /, ''));
    if (m && minus(m[2]) !== w && !vuelta) {
      const r = significado(lex, m[2], frase, true);
      if (r.encontrado) return { texto: (/incorrect/i.test(m[1]) ? 'Lo correcto es ' + minus(m[2]) + '. ' : capital(q) + ' es otra forma de escribir ' + minus(m[2]) + '. ') + r.texto, palabra: minus(m[2]), encontrado: true };
    }
  }
  // tal cual (también expresiones de varias palabras)
  let t = deLema(lex, w);
  const d = lex.forma(w);
  // «casas» tiene entrada propia, pero solo con usos regionales o antiguos: vale más la de «casa»
  const marcada = (x) => /^[A-ZÁÉÍÓÚÑ][^:.]{2,60}: [a-záéíóúñ]/.test(x.texto);
  const propias = lex.definiciones(w);
  const base = d && d.tags.find((tag) => tag.lema !== w && lex.definiciones(tag.lema).length);
  if (t && !(base && propias.length && propias.every(marcada))) return { texto: capital(q) + ': ' + t, palabra: w, encontrado: true };
  // forma de otra palabra: «corriendo» → correr
  if (d) {
    const vistos = new Set();
    for (const tag of d.tags) {
      if (vistos.has(tag.lema) || tag.lema === w) continue; vistos.add(tag.lema);
      t = deLema(lex, tag.lema);
      if (t) return { texto: capital(q) + ' es una forma de ' + tag.lema + '. ' + capital(tag.lema) + ': ' + t, palabra: tag.lema, encontrado: true };
    }
    const tipo = TIPO[d.tags[0].t];
    return { texto: 'Conozco la palabra ' + q + (tipo ? ', es un ' + tipo : '') + ', pero no tengo su significado. No quiero inventarlo.', palabra: w, encontrado: false };
  }
  const nombre = lex.nombreInfo(w);
  if (nombre) return { texto: nombre.forma + ' es un nombre propio. No tengo más datos.', palabra: nombre.forma, encontrado: false };
  // quizá está mal escrita
  const c = candidatos(lex, w, {}).filter((x) => x.coste < 2.6).slice(0, 2);
  for (const x of c) {
    const r = significado(lex, x.palabra);
    if (r.encontrado) return { texto: 'No conozco ' + q + '. Quizá quieres decir ' + x.palabra + '. ' + r.texto, palabra: x.palabra, encontrado: true };
  }
  return { texto: 'No conozco la palabra ' + q + (c.length ? '. Se parece a ' + enumerar(c.map((x) => x.palabra), 'o') : '') + '. No tengo su significado y no quiero inventarlo.', palabra: q, encontrado: false };
}

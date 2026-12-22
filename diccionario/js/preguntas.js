// PREGUNTAS: entiende lo que se pregunta (hablado o escrito) y lo manda a la pieza que toca.
// Añadir un tipo de pregunta nuevo es añadir una línea en PATRONES y una función en RESPUESTAS.
import { minus } from './texto.js';
import { comoSeEscribe, explicarTilde } from './escritura.js';
import { entender } from './sonido.js';
import { candidatos } from './ortografia.js';
import { significado } from './significado.js';
import { sinonimos } from './sinonimos.js';
import { deletrear } from './deletreo.js';

const limpia = (s) => String(s || '').replace(/[¿?¡!"«»]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '');
const sinArt = (s) => s.replace(/^(la palabra|el verbo|la expresión|la frase|el término|palabra) /i, '').trim();

const PATRONES = [
  ['sinonimos', /^(?:dime |dame |busca |quiero |necesito |me das |me dices )?(?:un |unos |algunos |algún |dos |tres )?(?:sinónimos?|sinonimos?) (?:de |para |a )(.+?)(?: en (?:la frase|la oración|esta frase|el contexto(?: de)?)[:,]? (.+))?$/i],
  ['sinonimos', /^(?:otra palabra|otra forma de decir|otra manera de decir|cómo más puedo decir|como mas puedo decir|qué otra palabra hay|palabras parecidas a) (?:para |de |que )?(.+?)(?: en (?:la frase|la oración|esta frase)[:,]? (.+))?$/i],
  ['significado', /^(?:qué|que) (?:significa|quiere decir|es|son) (.+?)(?: en (?:la frase|la oración|esta frase|el contexto(?: de)?)[:,]? (.+))?$/i],
  ['significado', /^(?:significado|definición|definicion|define|definir|explícame|explicame) (?:de |del |de la )?(.+?)(?: en (?:la frase|la oración|esta frase)[:,]? (.+))?$/i],
  ['deletrear', /^(?:deletrea|deletréame|deletreame|deletrear|deletreo de|cómo se deletrea|como se deletrea|letra por letra) (.+)$/i],
  ['tilde', /^(?:lleva|tiene) (?:tilde|acento) (.+)$/i],
  ['tilde', /^(.+?) (?:lleva|tiene|va con|se escribe con) (?:tilde|acento)$/i],
  ['escribe', /^(?:cómo|como) se (?:escribe|escriben|escribiría) (.+?)(?: en (?:la frase|la oración|esta frase)[:,]? (.+))?$/i],
  ['escribe', /^(?:cómo|como) (?:escribo|se pone|va) (.+)$/i],
  ['escribe', /^(.+?) (?:se escribe|es|va|lleva) con (?:be|b|uve|v|hache|h|ge|g|jota|j|elle|ll|i griega|y|ce|c|ese|s|zeta|z)(?: o (?:con |sin )?(?:\S+(?: \S+)?))?$/i],
  ['escribe', /^(.+?) (?:con|sin) (?:hache|h|tilde|acento) o (?:con|sin) (?:hache|h|tilde|acento)$/i],
  ['escribe', /^(?:se escribe) (.+?) (?:junto o separado|separado o junto)$/i],
  ['escribe', /^(.+?) (?:va |se escribe )?(?:junto o separado|separado o junto)$/i],
];

/** Interpreta una pregunta. Devuelve { tipo, palabra, frase } o null si no es una pregunta reconocible. */
export function interpretar(texto) {
  let t = limpia(texto); if (!t) return null;
  // hasta dos palabras sueltas delante («oye», «a ver», o lo que el micrófono oyó al pulsar el botón) no estorban
  for (let salto = 0; salto < 3; salto++) {
    for (const [tipo, re] of PATRONES) {
      if (salto && /^\(\.\+\?\)/.test(re.source.slice(1))) continue;        // los patrones que empiezan por la palabra no admiten relleno delante
      const m = re.exec(t);
      if (m && m[1]) { let pal = sinArt(m[1].trim()); if (tipo === 'significado' || tipo === 'sinonimos' || /^(un|una|el|la|los|las) \S+$/i.test(pal)) pal = pal.replace(/^(un|una|unos|unas|el|la|los|las) (?=\S)/i, ''); return { tipo, palabra: pal, frase: (m[2] || '').trim() }; }
    }
    const i = t.indexOf(' '); if (i < 0) break; t = t.slice(i + 1);
  }
  return null;
}

/** Responde a una pregunta ya clasificada. ctx: { lex, pulidor }. Devuelve { texto, palabra }. */
export function responder(ctx, tipo, palabra, frase = '', op = {}) {
  const lex = ctx.lex;
  const orto = (w) => candidatos(lex, w, {});
  // lo que el micrófono oyó mal, o lo que se escribió como suena, se asocia con la palabra real más parecida
  const e = tipo === 'escribe' || tipo === 'tilde' ? null : entender(lex, palabra, orto, op);
  const pal = e ? e.palabra : palabra, aviso = e ? e.aviso : '';
  if (e && e.nada) return { texto: e.aviso, palabra: '' };
  switch (tipo) {
    case 'escribe': case 'tilde': {
      let r = comoSeEscribe(lex, palabra, frase, ctx.pulidor);
      // no la conoce ni con las reglas de escritura: se busca por el sonido
      if (!r.seguro && /^No conozco/.test(r.texto) || (/\s/.test(palabra.trim()) && !r.seguro)) {
        const x = entender(lex, palabra, orto, op);
        if (x && x.aviso) { const r2 = comoSeEscribe(lex, x.palabra, '', ctx.pulidor); r = { texto: x.aviso + r2.texto, palabra: x.palabra, seguro: false }; }
      } else if (/\s/.test(palabra.trim())) {
        const x = entender(lex, palabra, orto, op);
        if (x && x.aviso && x.palabra !== minus(r.palabra || '')) { const r2 = comoSeEscribe(lex, x.palabra, '', ctx.pulidor); r = { texto: x.aviso + r2.texto, palabra: x.palabra, seguro: false }; }
      }
      if (tipo === 'tilde') { const p = r.palabra || palabra; return { texto: /\s/.test(p) || !r.seguro ? r.texto : 'Se escribe ' + p + '. ' + explicarTilde(p), palabra: p }; }
      return r;
    }
    case 'significado': { const r = significado(lex, pal, frase); return aviso ? { ...r, texto: aviso + r.texto } : r; }
    case 'sinonimos': { const r = sinonimos(lex, pal, frase); return aviso ? { ...r, texto: aviso + r.texto } : r; }
    case 'deletrear': {
      if (!e) return { texto: 'No conozco ' + palabra + ' ni encuentro nada que suene parecido. Tal como la he oído: ' + deletrear(palabra).texto, palabra };
      // una palabra conocida puede necesitar tilde o mayúscula: «camion» → camión
      const base = comoSeEscribe(lex, pal, frase, ctx.pulidor);
      const p = base.seguro && base.palabra && !/\s/.test(base.palabra) === !/\s/.test(pal) ? base.palabra : pal;
      return { texto: aviso + deletrear(p).texto, palabra: p };
    }
    default: return { texto: 'No he entendido la pregunta.', palabra: '' };
  }
}

export const nombreTipo = (t) => ({ escribe: 'Cómo se escribe', significado: 'Significado', sinonimos: 'Sinónimos', deletrear: 'Deletrear', tilde: 'Tilde' }[t] || '');
export { minus };

// Análisis del texto: lo parte en palabras con sus signos y da las preguntas básicas que usan las reglas
// (¿es un verbo?, ¿empieza frase aquí?). No cambia nada por sí mismo.
import { minus, empiezaMayuscula } from './texto.js';

const ABREV = new Set(['sr', 'sra', 'srta', 'dr', 'dra', 'ud', 'uds', 'etc', 'pág', 'págs', 'núm', 'tel', 'av', 'avda', 'ej', 'aprox', 'máx', 'mín', 'art', 'prof', 'lic', 'ing', 'dpto', 'atte']);
const SOLO_LETRAS = /^[a-záéíóúüñ]+$/i;
const TERMINAL = /[.!?…]/;

/** Parte un texto en elementos: { w, o, pre, post, nl, x, fijo, pausa }. */
export function trocear(texto) {
  const items = []; let prePend = '';
  const lineas = String(texto).replace(/\r\n?/g, '\n').split('\n');
  lineas.forEach((linea, n) => {
    for (const tr of linea.split(/[ \t\u00A0]+/).filter(Boolean)) {
      const m = /^([¿¡("'«“‘[]*)(.*?)([.,;:!?)"'»”’\]…]*)$/.exec(tr);
      let pre = m[1], nucleo = m[2], post = m[3];
      if (!nucleo) {
        if (/^[.,;:!?…)"'»”’\]]+$/.test(tr) && items.length) { items[items.length - 1].post += tr; continue; }
        if (/^[¿¡("'«“‘[]+$/.test(tr)) { prePend += tr; continue; }
        nucleo = tr; pre = ''; post = '';
      }
      if (post.startsWith('.') && ABREV.has(minus(nucleo))) { nucleo += '.'; post = post.slice(1); }
      const x = !SOLO_LETRAS.test(nucleo);
      items.push({ w: nucleo, o: nucleo, pre: prePend + pre, post, nl: 0, x, fijo: false, pausa: 0 });
      prePend = '';
    }
    if (items.length && n < lineas.length - 1) items[items.length - 1].nl++;
  });
  if (items.length) items[items.length - 1].nl = 0;
  return items;
}

/** Vuelve a montar el texto. */
export function componer(items) {
  let s = '';
  items.forEach((it, i) => {
    s += it.pre + it.w + it.post;
    if (i < items.length - 1) s += it.nl ? '\n'.repeat(Math.min(it.nl, 2)) : ' ';
  });
  return s;
}

export const DET = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'nuestro', 'nuestra', 'nuestros', 'nuestras',
  'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas', 'aquel', 'aquella', 'del', 'al', 'cada', 'otro', 'otra', 'otros', 'otras', 'algún', 'ningún', 'alguna', 'ninguna',
  'mucho', 'mucha', 'muchos', 'muchas', 'poco', 'poca', 'pocos', 'pocas', 'varios', 'varias', 'dos', 'tres', 'cuatro', 'cinco', 'qué', 'cuánto', 'cuánta', 'tanto', 'tanta', 'gran', 'buen', 'mal', 'primer', 'tercer']);
export const PREP = new Set(['a', 'ante', 'bajo', 'con', 'contra', 'de', 'desde', 'durante', 'en', 'entre', 'hacia', 'hasta', 'mediante', 'para', 'por', 'según', 'sin', 'sobre', 'tras']);
export const CLIT = new Set(['me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'la', 'los', 'las']);
export const SUJETO = new Set(['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'ellos', 'ellas', 'ustedes', 'eso', 'esto', 'aquello', 'alguien', 'nadie', 'todos', 'quien']);
export const SUBORD = new Set(['que', 'si', 'cuando', 'donde', 'como', 'porque', 'aunque', 'mientras', 'quien', 'quienes', 'cual', 'cuales', 'cuyo', 'cuya', 'apenas',
  'qué', 'cómo', 'cuándo', 'dónde', 'quién', 'quiénes', 'cuál', 'cuáles', 'cuánto', 'cuánta', 'cuántos', 'cuántas']);
export const COORD = new Set(['y', 'e', 'o', 'u', 'ni', 'pero', 'sino', 'mas']);
// Palabras que coinciden con una forma verbal pero casi nunca lo son.
const NO_VERBO = new Set(['para', 'sobre', 'entre', 'bajo', 'como', 'nada', 'una', 'uno', 'cerca', 'fuera', 'sino', 'salvo', 'ante', 'mas', 'vía', 'pese', 'cosa', 'casa', 'mañana', 'tarde',
  'cuenta', 'parte', 'forma', 'modo', 'lado', 'favor', 'cara', 'nombre', 'vale', 'ojo', 'mira', 'ora', 'ya', 'bien', 'hacia', 'sal', 'ven', 've', 'di', 'da', 'den', 'solo', 'sola',
  'media', 'medio', 'visto', 'claro', 'clara', 'calle', 'calles', 'tela', 'cura', 'coma', 'punto', 'marca', 'lista', 'listo', 'junto', 'junta', 'justo', 'justa', 'seguro', 'segura',
  'libre', 'limpio', 'limpia', 'vivo', 'viva', 'contento', 'contenta', 'tranquilo', 'tranquila', 'amo', 'ama', 'era', 'eras', 'traje', 'trajes', 'vino', 'vinos', 'río', 'ríos', 'haya',
  'creo que', 'desde', 'sin', 'con', 'mucho', 'poco', 'tanto', 'cuanto', 'alto', 'alta', 'grave', 'santa', 'pronto', 'cierto', 'cierta', 'adelante', 'presente', 'ambiente',
  'manda', 'gracias', 'saludos', 'besos', 'abrazos', 'cuida']);
NO_VERBO.delete('era'); NO_VERBO.delete('eras'); NO_VERBO.delete('creo que'); NO_VERBO.delete('manda'); NO_VERBO.delete('cuida'); NO_VERBO.delete('mira');
// Formas verbales muy corrientes que el léxico marca también como otra cosa.
const VERBO_SEGURO = new Set(('sé es son era eran fue fueron soy eres somos está están estoy estás estamos estaba estaban estabas hay había he ha has han hemos tengo tiene tienes tenemos tienen tenía ' +
  'voy vas va vamos van iba ibas vengo viene vienes quiero quieres quiere queremos puedo puedes puede podemos pueden sabes sabe creo crees cree digo dice dices dijo dije hago hace haces hizo hice ' +
  'veo ves vi vio doy das dio estuve tuve tuvo pude pudo quise quiso llegó llegué espero necesito necesitas pienso piensas gusta gustaría parece pasa pasó queda sigue sale llega haré será sería ' +
  'podría podrías debería quería sea esté tenga haga pueda quiera vine fui fuimos vimos hacemos decimos salgo pongo traigo llevo llamo mando envío escribo aviso cuento vuelvo llego ' +
  'quedo quedamos quedé logré logro pasó llegó intenté intento hablamos vemos trabajo estudio compro vendo pago cambio paso camino juego gano pierdo empiezo termino acabo intento logro deseo saludo regalo cocino').split(' '));

export class Ctx {
  constructor(lex, items) { this.lex = lex; this.it = items; }
  get n() { return this.it.length; }
  /** Palabra en minúsculas, o '' si no es una palabra. */
  L(i) { const it = this.it[i]; return it && !it.x ? minus(it.w) : ''; }
  d(i) { const w = this.L(i); return w ? this.lex.forma(w) : null; }
  finFrase(i) { const it = this.it[i]; return i >= this.n - 1 || !it || TERMINAL.test(it.post) || it.nl > 0; }
  inicioFrase(i) { return i <= 0 || this.finFrase(i - 1); }
  corte(i) { const it = this.it[i]; return !it || this.finFrase(i) || /[,;:]/.test(it.post); }       // pausa de cualquier tipo tras i
  tras(i) { return i <= 0 || this.corte(i - 1); }                                                   // hay pausa justo antes de i
  tiene(i, tipos) { const d = this.d(i); return !!d && d.tags.some((x) => tipos.includes(x.t)); }
  solo(i, tipos) { const d = this.d(i); return !!d && d.tags.every((x) => tipos.includes(x.t)); }
  esInf(i) { return this.tiene(i, 'i'); }
  esGer(i) { return this.tiene(i, 'g'); }
  esPart(i) { return this.tiene(i, 'p'); }
  esPropio(i) {
    const it = this.it[i]; if (!it || it.x) return false;
    if (empiezaMayuscula(it.w) && !this.inicioFrase(i)) return true;
    const w = this.L(i);
    return !!this.lex.nombre(w) && !this.lex.directa(w);
  }
  /** ¿Es (probablemente) un sustantivo o adjetivo? */
  esNominal(i) {
    const d = this.d(i); if (!d) return this.esPropio(i);
    return d.tags.some((x) => x.t === 'n' || x.t === 'a' || x.t === 'q');
  }
  /** ¿Es (probablemente) un verbo conjugado? */
  esVerbo(i) {
    const w = this.L(i); if (!w) return false;
    const d = this.d(i); if (!d || !d.tags.some((x) => x.t === 'v')) return false;
    const ant = this.tras(i) ? '' : this.L(i - 1);
    const otros = d.tags.filter((x) => !'vpq'.includes(x.t));
    const antDet = DET.has(ant) && !(CLIT.has(ant) && !otros.some((x) => x.t === 'n' || x.t === 'a'));
    if (VERBO_SEGURO.has(w)) return !(antDet && otros.some((x) => x.t === 'n'));
    if (NO_VERBO.has(w)) return ['di', 'da', 've', 'ven', 'sal', 'den', 'vino', 'cuenta', 'vale', 'cuida', 'manda'].includes(w) && (['me', 'te', 'se', 'le', 'nos', 'les', 'no'].includes(ant) || SUJETO.has(ant) || (!!ant && this.esPropio(i - 1)));
    if (!otros.length) return !(['el', 'un', 'del', 'al', 'mi', 'tu', 'su'].includes(ant) && d.clitico);
    if (otros.some((x) => x.t === 'o' || x.t === 'r')) return false;
    if (antDet || PREP.has(ant)) return false;
    if (CLIT.has(ant) || SUJETO.has(ant) || ['no', 'ya', 'que', 'si', 'cuando', 'también', 'nunca', 'siempre', 'tampoco', 'casi', 'aún', 'todavía'].includes(ant)) return true;
    if (ant && this.esPropio(i - 1)) return true;
    const sig = this.corte(i) ? '' : this.L(i + 1);
    if (sig === 'que') return true;
    // un nombre sin determinante al principio es raro: «trabajo en casa», «llegue a casa» son verbos
    if (!ant && !otros.some((x) => x.t === 'a') && (PREP.has(sig) || DET.has(sig) || CLIT.has(sig) || ['mucho', 'poco', 'bien', 'mal', 'hoy', 'mañana', 'ayer', 'ya', 'aquí', 'tarde', 'temprano'].includes(sig))) return true;
    return false;
  }
  /** Segunda persona del singular (tú). */
  es2a(i) { const w = this.L(i); return this.esVerbo(i) && (/(as|es|ás|és|ste)$/.test(w) && !/(mos|is)$/.test(w)); }
}

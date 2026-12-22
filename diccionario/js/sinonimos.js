// SINÓNIMOS: dos o tres opciones que encajen, a ser posible en la frase que da el usuario. Si no tiene, lo dice.
import { minus, enumerar, sinAcentos } from './texto.js';
import { bolsa, puntosDe } from './propio.js';

const TERM = {
  ar: { o: 'o', as: 'as', a: 'a', amos: 'amos', áis: 'áis', an: 'an', é: 'é', aste: 'aste', ó: 'ó', asteis: 'asteis', aron: 'aron', aba: 'aba', abas: 'abas', ábamos: 'ábamos', aban: 'aban',
    aré: 'aré', arás: 'arás', ará: 'ará', aremos: 'aremos', arán: 'arán', aría: 'aría', arías: 'arías', aríamos: 'aríamos', arían: 'arían', e: 'e', es: 'es', emos: 'emos', en: 'en',
    ando: 'ando', ado: 'ado', ada: 'ada', ados: 'ados', adas: 'adas', ar: 'ar', ara: 'ara', aras: 'aras', aran: 'aran' },
};
// equivalencias de terminaciones entre conjugaciones (ar → er/ir)
const A_ER = { o: 'o', as: 'es', a: 'e', amos: 'emos', áis: 'éis', an: 'en', é: 'í', aste: 'iste', ó: 'ió', asteis: 'isteis', aron: 'ieron', aba: 'ía', abas: 'ías', ábamos: 'íamos', aban: 'ían',
  aré: 'eré', arás: 'erás', ará: 'erá', aremos: 'eremos', arán: 'erán', aría: 'ería', arías: 'erías', aríamos: 'eríamos', arían: 'erían', e: 'a', es: 'as', emos: 'amos', en: 'an',
  ando: 'iendo', ado: 'ido', ada: 'ida', ados: 'idos', adas: 'idas', ar: 'er', ara: 'iera', aras: 'ieras', aran: 'ieran' };
const A_IR = { ...A_ER, amos: 'imos', áis: 'ís', aré: 'iré', arás: 'irás', ará: 'irá', aremos: 'iremos', arán: 'irán', aría: 'iría', arías: 'irías', aríamos: 'iríamos', arían: 'irían', ar: 'ir' };
const DESDE = { ar: (t) => t, er: (t) => Object.keys(A_ER).find((k) => A_ER[k] === t), ir: (t) => Object.keys(A_IR).find((k) => A_IR[k] === t) };
const HACIA = { ar: (k) => k, er: (k) => A_ER[k], ir: (k) => A_IR[k] };

/** Pone el sinónimo (en infinitivo) en la misma forma que el verbo original. Devuelve la forma o null si no se puede comprobar. */
function conjugarComo(lex, forma, lema, sinonimo) {
  const cl = lema.slice(-2).replace('ír', 'ir'), cs = sinonimo.slice(-2).replace('ír', 'ir');
  if (!DESDE[cl] || !HACIA[cs]) return null;
  // la terminación más larga que case con la forma
  const tabla = cl === 'ar' ? TERM.ar : cl === 'er' ? A_ER : A_IR;
  // la terminación más larga cuya raíz sea la del verbo («querían» acaba en -erían, pero su raíz es quer-: es -ían)
  const rl = lema.slice(0, -2), sr = sinAcentos(rl);
  const ultimo = (x, de, a) => { const i = x.lastIndexOf(de); return i >= 0 ? x.slice(0, i) + a + x.slice(i + de.length) : x; };
  const regular = (propia) => { const sp = sinAcentos(propia); return propia === rl || ultimo(sp, 'ie', 'e') === sr || ultimo(sp, 'ue', 'o') === sr || ultimo(sp, 'ue', 'u') === sr || propia.replace(/qu$/, 'c').replace(/gu$/, 'g').replace(/c$/, 'z') === rl || propia.replace(/zc$/, 'c') === rl || propia.replace(/j$/, 'g') === rl || propia.replace(/i([^i]*)$/, 'e$1') === rl || propia.replace(/u([^u]*)$/, 'o$1') === rl; };
  let clave = null, largo = 0;
  for (const k of Object.keys(TERM.ar)) { const t = cl === 'ar' ? k : tabla[k]; if (t && forma.endsWith(t) && t.length > largo && forma.length > t.length && regular(forma.slice(0, forma.length - t.length))) { clave = k; largo = t.length; } }
  // formas irregulares corrientes del verbo original: «dijo», «tuve», «hicieron», «digo», «tengo»
  const IRREG = /^(?:[a-zñ]*(?:venir|tener|poner|decir|traer|hacer|facer|ducir|salir|valer|oír|caer)|estar|andar|poder|saber|querer|caber|haber)$/;
  let irregular = false;
  if (IRREG.test(lema) && cl !== 'ar' || /^(estar|andar)$/.test(lema)) {
    const fuerte = [[/(?:uv|ud|us|up|ub|ij|aj|uj|iz|ic|is|in)ieron$|jeron$/, 'aron'], [/(?:uv|ud|us|up|ub|ij|aj|uj|ic|is|in)isteis$/, 'asteis'], [/(?:uv|ud|us|up|ub|ij|aj|uj|ic|is|in)iste$/, 'aste'], [/(?:uv|ud|us|up|ub|ij|aj|uj|ic|is|in)imos$/, 'amos'], [/(?:uv|ud|us|up|ub|ij|aj|uj|ic|is|in)e$/, 'é'], [/(?:uv|ud|us|up|ub|ij|aj|uj|iz|is|in)o$/, 'ó'], [/[^aeiou]go$|igo$/, 'o']];
    const f = fuerte.find(([re]) => re.test(forma) && !forma.endsWith(lema.slice(0, -2) + (re.source.endsWith('o$') ? 'o' : '\u0000')));
    if (f && sinAcentos(forma) === forma) { clave = f[1]; irregular = true; }
  }
  if (!clave) return null;
  const term = HACIA[cs](clave); if (!term) return null;
  // pretéritos irregulares («vine», «tuve», «dije»): no se pueden construir con la terminación regular
  if (/^(?:[a-zñ]*(?:venir|tener|poner|decir|traer|hacer|facer|ducir)|estar|andar|desandar|poder|saber|querer|caber|haber|ir|ser|dar|ver|prever)$/.test(sinonimo) && ['é', 'aste', 'ó', 'asteis', 'aron', 'ara', 'aras', 'aran'].includes(clave)) return null;
  // primeras personas que no siguen ninguna regla
  const YO = { saber: 'sé', caber: 'quepo', dar: 'doy', ir: 'voy', ser: 'soy', estar: 'estoy', ver: 'veo', haber: 'he', prever: 'preveo' };
  if (clave === 'o' && YO[sinonimo]) return YO[sinonimo];
  const raiz = sinonimo.slice(0, -2);
  // raíces con cambio: empezar → empiezo, contar → cuento, pedir → pido; y cambios de letra: buscar → busqué, llegar → llegué
  const raices = new Set([raiz]);
  const ult = (r, de, a) => { const i = r.lastIndexOf(de); return i >= 0 ? r.slice(0, i) + a + r.slice(i + de.length) : null; };
  for (const [de, a] of [['e', 'ie'], ['o', 'ue'], ['e', 'i'], ['u', 'ue'], ['o', 'u']]) { const x = ult(raiz, de, a); if (x) raices.add(x); }
  for (const r of [...raices]) {
    if (/[ei]/.test(sinAcentos(term[0]))) { if (/c$/.test(r)) raices.add(r.slice(0, -1) + 'qu'); if (/z$/.test(r)) raices.add(r.slice(0, -1) + 'c'); if (/g$/.test(r)) raices.add(r + 'u'); }
    else { if (/c$/.test(r)) { raices.add(r.slice(0, -1) + 'z'); raices.add(r.slice(0, -1) + 'zc'); } if (/g$/.test(r)) raices.add(r.slice(0, -1) + 'j'); if (/gu$/.test(r)) raices.add(r.slice(0, -1)); }
    if (/[nl]$/.test(r)) raices.add(r + 'g');
    if (/(hac|dec)$/.test(r)) raices.add(r.replace(/hac$/, 'hag').replace(/dec$/, 'dig'));
    if (/(tra|ca|o)$/.test(r) && /(traer|caer|oír)$/.test(sinonimo)) raices.add(r + 'ig');
  }
  for (const r of raices) {
    const cand = r + term; const d = lex.forma(cand);
    if (d && d.tags.some((t) => t.lema === sinonimo && 'vigpq'.includes(t.t))) return cand;
  }
  return null;
}

const capitalizar = (x) => (x ? x[0].toLocaleUpperCase('es') + x.slice(1) : x);
const CLASE = (t) => ('vigp'.includes(t) ? 'v' : (t === 'a' || t === 'q') ? 'a' : t === 'n' ? 'n' : t === 'r' ? 'r' : 'z');

/** Pone un sustantivo o adjetivo en el mismo género y número que el original. */
function flexionarComo(lex, forma, lema, sinonimo) {
  if (forma === lema) return sinonimo;
  const plural = /s$/.test(forma) && !/s$/.test(lema);
  const femenino = /a(s)?$/.test(forma) && /o$/.test(lema);
  let c = sinonimo;
  if (femenino) { if (/o$/.test(c)) c = c.slice(0, -1) + 'a'; else if (/(or|ón|án|ín|és)$/.test(c)) c = sinAcentos(c) + 'a'; }
  if (plural) { if (/[aeiouáéó]$/.test(c)) c += 's'; else if (/z$/.test(c)) c = c.slice(0, -1) + 'ces'; else if (/[áéíóú][ns]$/.test(c)) c = sinAcentos(c) + 'es'; else c += 'es'; }
  const d = lex.forma(c);
  return d ? c : null;
}

/**
 * Respuesta a «sinónimos de X». frase: opcional, donde aparece la palabra.
 * Devuelve { texto, palabra, opciones }.
 */
export function sinonimos(lex, entrada, frase = '') {
  const q = String(entrada || '').trim().replace(/[¿?¡!.,;:"]/g, '').replace(/\s+/g, ' ');
  if (!q) return { texto: 'Dime de qué palabra quieres sinónimos.', palabra: '', opciones: [] };
  const w = minus(q);
  if (!lex.t.sinos) return { texto: 'El diccionario todavía se está cargando. Prueba en un momento.', palabra: q, opciones: [] };
  const d = lex.forma(w);
  // en qué forma está la palabra (por la frase, si sirve)
  const fr = minus(frase).replace(/[^a-záéíóúüñ\s]/g, ' ').split(/\s+/).filter(Boolean);
  let pos = fr.indexOf(w), enFrase = w;
  if (pos < 0 && d && fr.length) {
    // la palabra puede estar en otra forma: «empezar» → «mañana empiezo a trabajar»
    const mios = new Set([w, ...d.tags.map((t) => t.lema)]);
    pos = fr.findIndex((x) => { const dx = lex.forma(x); return !!dx && dx.tags.some((t) => mios.has(t.lema)); });
    if (pos >= 0) enFrase = fr[pos];
  }
  const dF = enFrase !== w ? lex.forma(enFrase) : d;
  const antes = pos > 0 ? fr[pos - 1] : '';
  let tags = dF ? dF.tags.slice() : [];
  if (tags.length > 1 && antes) {
    const nominal = ['el', 'la', 'los', 'las', 'un', 'una', 'mi', 'tu', 'su', 'este', 'esta', 'muy', 'más', 'tan', 'es', 'está', 'estoy', 'son', 'del', 'al'].includes(antes);
    const verbal = ['yo', 'no', 'me', 'te', 'se', 'nos', 'le', 'lo', 'que', 'ya', 'él', 'ella', 'tú'].includes(antes);
    if (nominal) tags = tags.filter((t) => 'naq'.includes(t.t)).concat(tags.filter((t) => !'naq'.includes(t.t)));
    else if (verbal) tags = tags.filter((t) => 'vigp'.includes(t.t)).concat(tags.filter((t) => !'vigp'.includes(t.t)));
  } else if (tags.length > 1 && pos >= 0 && !antes && ['que', 'un', 'una', 'mucho'].includes(fr[pos + 1] || '')) {
    // al principio de la frase y seguida de «que» o «un»: es el verbo («pienso que…», «quiero un…»)
    tags = tags.filter((t) => 'vigp'.includes(t.t)).concat(tags.filter((t) => !'vigp'.includes(t.t)));
  }
  // un infinitivo es antes verbo que sustantivo: «comer», «querer»
  if (tags.some((t) => t.t === 'i') && tags[0].t !== 'i' && !(pos > 0 && ['el', 'un', 'mi', 'tu', 'su', 'este', 'del', 'al'].includes(antes))) tags = tags.filter((t) => t.t === 'i').concat(tags.filter((t) => t.t !== 'i'));
  // si se pidió una palabra («mirar») y en la frase va en otra forma («mira»), manda la palabra pedida
  if (enFrase !== w && d) {
    const pedidos = new Set([w, ...d.tags.map((t) => t.lema)]);
    tags = tags.filter((t) => pedidos.has(t.lema)).concat(tags.filter((t) => !pedidos.has(t.lema)));
  }
  // si la palabra es ella misma una entrada del diccionario («cosa»), no se dan sinónimos de otra de la que podría ser forma («coser»), salvo que la frase lo pida
  const lemas = tags.length && tags[0].lema === enFrase && enFrase === w ? [enFrase] : [...new Set([...tags.map((t) => t.lema), enFrase])];
  const contexto = new Set(fr.filter((x) => x !== w && x.length > 3));
  const frec = (x) => (/\s/.test(x) ? 3 : lex.frecuencia(minus(x)));
  // prueba de que dos palabras significan lo mismo: una sale en la definición de la otra
  const cacheDef = new Map();
  const textoDef = (x) => { if (!cacheDef.has(x)) cacheDef.set(x, ' ' + lex.definiciones(x).slice(0, 4).map((d) => minus(d.texto)).join(' ').replace(/[^a-záéíóúüñ]+/g, ' ') + ' '); return cacheDef.get(x); };
  const mutua = (lema, x) => (/\s/.test(x) ? 0 : (textoDef(lema).includes(' ' + minus(x) + ' ') ? 1 : 0) + (textoDef(minus(x)).includes(' ' + lema + ' ') ? 1 : 0));
  // ---------- primero, la capa propia: sentidos escritos a mano, con pistas de contexto ----------
  {
    const orden = [...new Set(tags.map((t) => CLASE(t.t)))];
    const lemasP = [...new Set([enFrase, ...tags.map((t) => t.lema), w, ...(d ? d.tags.map((t) => t.lema) : [])])];
    const bf = pos >= 0 ? bolsa(lex, frase, enFrase) : new Set();
    const cand = [];
    lemasP.forEach((lema) => lex.propio(lema).forEach((s, k) => {
      if (!s.sinos.length) return;
      // ¿puede esta forma ser de esa clase de palabra?
      const mias = tags.filter((t) => t.lema === lema).map((t) => CLASE(t.t));
      if (s.clase !== 'x' && tags.length && lema !== enFrase && !mias.includes(s.clase)) return;
      const lugar = orden.indexOf(s.clase);
      const puntos = puntosDe(s, bf);
      cand.push({ lema, s, k, puntos, nota: puntos * 10 - (lugar < 0 ? (s.clase === 'x' ? 0.5 : 1.5) : lugar) * 2 - k * 0.5 - (lema === enFrase || tags.some((t) => t.lema === lema) ? 0 : 3) + (lema === enFrase && lema !== (tags[0] || {}).lema ? 3 : 0) });
    }));
    // la palabra está en la capa propia y allí no se le puso ningún sinónimo: es que no tiene uno corriente
    if (!cand.length) {
      const base = [enFrase, ...tags.map((t) => t.lema)].find((l) => lex.propio(l).length);
      if (base && (base === enFrase || tags[0].lema === base)) return { texto: capitalizar(base === enFrase ? q : base) + ' no tiene un sinónimo corriente.', palabra: w, opciones: [] };
    }
    if (cand.length) {
      cand.sort((a, b) => b.nota - a.nota);
      const el = cand[0];
      const poner = (c) => {
        const con = [], bas = [];
        for (const sn of c.s.sinos) {
          let forma = sn;
          if (enFrase !== c.lema) {
            forma = /\s/.test(sn) ? null : (c.s.clase === 'v' ? conjugarComo(lex, enFrase, c.lema, minus(sn)) : (c.s.clase === 'r' || c.s.clase === 'x') ? sn : flexionarComo(lex, enFrase, c.lema, minus(sn)));
            if (!forma) { bas.push(sn); continue; }
          }
          if (minus(forma) !== enFrase && !con.includes(forma)) con.push(forma);
        }
        let op = con.slice(0, 3), sinForma = false;
        if (op.length < 2 && bas.length) { op = op.concat(bas.slice(0, 3 - op.length)); sinForma = true; }
        return { op, sinForma };
      };
      const r = poner(el);
      if (r.op.length) {
        const otros = cand.filter((c) => c !== el && c.lema === el.lema && c.s.etiqueta);
        let texto;
        if (frase && pos >= 0) {
          texto = 'En esa frase, en lugar de ' + enFrase + ' puedes decir: ' + enumerar(r.op, 'o') + '.';
          if (!el.puntos && otros.length && el.s.etiqueta) texto += ' Lo tomo como: ' + el.s.etiqueta + '.';
        } else {
          texto = 'Sinónimos de ' + q + (otros.length && el.s.etiqueta ? ', ' + el.s.etiqueta : '') + ': ' + enumerar(r.op, 'o') + '.';
          for (const c of otros.slice(0, 2)) { const x = poner(c); if (x.op.length) texto += ' Para ' + q + ', ' + c.s.etiqueta + ': ' + enumerar(x.op, 'o') + '.'; }
          if (frase && pos < 0) texto += ' No encuentro esa palabra en la frase, así que no sé cuál encaja.';
        }
        if (r.sinForma) texto += ' Alguno va en su forma básica: ajústalo a tu frase.';
        return { texto, palabra: w, opciones: r.op };
      }
    }
  }
  let mejor = null;
  for (const lema of lemas) {
    const grupos = lex.sinonimos(lema); if (!grupos.length) continue;
    // cada tipo de palabra que puede ser (verbo, adjetivo, sustantivo, adverbio), por orden de probabilidad
    let clases = [...new Set(tags.filter((t) => t.lema === lema || lema === enFrase).map((t) => CLASE(t.t)))];
    if (!clases.length) clases = [lema === enFrase && tags[0] ? CLASE(tags[0].t) : 'z'];
    clases.forEach((clase, orden) => {
      const tag = tags.find((t) => t.lema === lema && CLASE(t.t) === clase) || (lema === enFrase && tags[0]) || { t: 'z', lema };
      const esVerbo = clase === 'v';
      // solo sinónimos del mismo tipo de palabra
      const valida = (s) => {
        if (minus(s) === 'haber') return false;
        if (/\s/.test(s)) return !esVerbo;
        const ds = lex.forma(minus(s)); if (!ds) return false;
        if (esVerbo) return ds.tags.some((t) => t.t === 'i');
        if (clase === 'z') return true;
        return ds.tags.some((t) => CLASE(t.t) === clase && !(clase === 'a' && esVerbo));
      };
      grupos.forEach((g, n) => {
        const validos = g.filter(valida);
        if (!validos.length) return;
        // encaje con la frase: palabras de la frase que salen en las definiciones de los sinónimos del grupo
        let puntos = 0;
        if (contexto.size) for (const s of validos.slice(0, 6)) for (const def of lex.definiciones(s).slice(0, 2)) for (const p of minus(def.texto).split(/[^a-záéíóúüñ]+/)) if (contexto.has(p)) puntos++;
        const fs = validos.map((x) => frec(x)).sort((x, y) => y - x).slice(0, 3);
        // prueba de sentido: palabras del grupo que salen en la definición de la palabra, o al revés
        const prueba = Math.min(validos.slice(0, 12).reduce((x, y) => x + mutua(lema, y), 0), 3);
        // el grupo del sentido principal del Wikcionario pesa más
        const nota = Math.min(puntos, 3) * 4 + fs.reduce((x, y) => x + y, 0) / 3 + Math.min(validos.length, 5) * 0.3 - n * 0.2 + (g.principal && !orden ? 8 : g.fino ? 1 : 0) + Math.min(prueba, 2) * 1.5 - orden * 1.5;
        if (!mejor || nota > mejor.nota) mejor = { nota, validos, lema, tag, esVerbo, n, g, valida, grupos };
      });
    });
    if (mejor && tags.length && tags[0].lema === lema) break;
  }
  if (!mejor) {
    if (!d) return { texto: 'No conozco la palabra ' + q + '. No tengo sinónimos.', palabra: q, opciones: [] };
    return { texto: 'No tengo sinónimos de ' + q + '.', palabra: q, opciones: [] };
  }
  const todos = mejor.grupos.flat();
  const finos = new Set(mejor.grupos.filter((g) => g.fino).flat());
  const veces = (x) => Math.min(todos.filter((y) => y === x).length, 3) + (finos.has(x) ? 2 : 0);
  // si el grupo elegido se queda corto, se completa con los grupos que comparten alguna palabra con él (mismo sentido)
  const lista = mejor.validos.slice();
  if (lista.filter((x) => frec(x) >= 3).length < 3) {
    const base = new Set(mejor.g);
    const afines = mejor.grupos.filter((g) => g !== mejor.g && g.some((x) => base.has(x))).flatMap((g) => g.filter(mejor.valida)).filter((x) => !lista.includes(x));
    const seguros = [...new Set(afines)].filter((x) => frec(x) >= 3 && (mutua(mejor.lema, x) > 0 || veces(x) >= 2));
    lista.push(...seguros);
    if (!lista.some((x) => frec(x) >= 3)) for (const x of afines) if (!lista.includes(x)) lista.push(x);
  }
  // primero los que tienen prueba, los que salen en varios sentidos de la palabra y los más corrientes
  const orden = lista.map((s, k) => ({ s, f: frec(s), v: veces(s), m: mutua(mejor.lema, s), k })).filter((x) => x.f >= 3 || lista.length <= 3).sort((a, b) => (b.m * 2 + b.v + b.f * 1.5) - (a.m * 2 + a.v + a.f * 1.5) || (a.k - b.k));
  const conForma = [], basicas = [];
  for (const { s } of orden) {
    let forma = s;
    if (!/\s/.test(s) && enFrase !== mejor.lema) {
      forma = mejor.esVerbo ? conjugarComo(lex, enFrase, mejor.lema, minus(s)) : flexionarComo(lex, enFrase, mejor.lema, minus(s));
      if (!forma) { if (!basicas.includes(s)) basicas.push(s); continue; }
    }
    if (minus(forma) !== enFrase && !conForma.includes(forma)) conForma.push(forma);
  }
  let opciones = conForma.slice(0, 3), sinForma = false;
  if (opciones.length < 2 && basicas.length) { opciones = opciones.concat(basicas.slice(0, 3 - opciones.length)); sinForma = true; }
  const dicha = enFrase;
  if (!opciones.length) return { texto: 'No tengo sinónimos de ' + q + '.', palabra: q, opciones: [] };
  let texto = (frase && pos >= 0 ? 'En esa frase, en lugar de ' + dicha + ' puedes decir: ' : 'Sinónimos de ' + q + ': ') + enumerar(opciones, 'o') + '.';
  if (sinForma) texto += ' Alguno va en su forma básica: ajústalo a tu frase.';
  if (frase && pos < 0) texto += ' No encuentro esa palabra en la frase, así que no sé si encajan.';
  else if (!frase && mejor.grupos.length > 1) texto += ' Depende del sentido: si me das la frase, afino más.';
  return { texto, palabra: w, opciones };
}

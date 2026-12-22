// PULIDO: ortografía, tildes, puntuación y mayúsculas. Nunca cambia las palabras del usuario ni su orden:
// solo corrige cómo están escritas, quita muletillas y repeticiones evidentes y arregla errores típicos.
// Pieza independiente: recibe el léxico y la memoria, devuelve el texto y la lista de cambios.
import { parecidas } from './sonido.js';
import { minus, sinAcentos, comoModelo, empiezaMayuscula, todoMayusculas, variantesDeTilde } from './texto.js';
import { trocear, componer, Ctx, DET, PREP, CLIT } from './analisis.js';
import { corregir } from './ortografia.js';
import { puntuar, PERFILES } from './puntuacion.js';
import { aplicarMemoria } from './memoria.js';

const nuevo = (w, o = '') => ({ w, o, pre: '', post: '', nl: 0, x: false, fijo: false, pausa: 0 });

// ---------- palabras pegadas y abreviaturas de chat ----------
const SEPARAR = {
  aver: 'a ver', aveces: 'a veces', enserio: 'en serio', porfavor: 'por favor', osea: 'o sea', apesar: 'a pesar', derrepente: 'de repente', derepente: 'de repente',
  almenos: 'al menos', atravez: 'a través', atraves: 'a través', através: 'a través', nose: 'no sé', nosé: 'no sé', ami: 'a mí', amí: 'a mí', ati: 'a ti', dela: 'de la', enverdad: 'en verdad',
  talves: 'tal vez', asique: 'así que', asíque: 'así que', porsupuesto: 'por supuesto', denada: 'de nada', depronto: 'de pronto', envez: 'en vez', nisiquiera: 'ni siquiera',
  amenudo: 'a menudo', apartir: 'a partir', haci: 'así', porcierto: 'por cierto', enseguidita: 'enseguidita', esque: 'es que', aloMejor: 'a lo mejor', alomejor: 'a lo mejor',
  talcual: 'tal cual', sinembargo: 'sin embargo', nomas: 'no más', porqe: 'porque', ademas: 'además',
};
const ABREVIA = { q: 'que', k: 'que', xq: 'porque', pq: 'porque', porq: 'porque', xk: 'porque', tb: 'también', tmb: 'también', tbn: 'también', tambn: 'también', bn: 'bien',
  xfa: 'por favor', pf: 'por favor', pfv: 'por favor', dnd: 'donde', vdd: 'verdad', msj: 'mensaje', mñn: 'mañana', tqm: 'te quiero mucho', ntp: 'no te preocupes', xd: null };

const MULETILLAS = new Set(['eh', 'ehh', 'eeh', 'ehhh', 'em', 'emm', 'ehm', 'mm', 'mmm', 'mmmm', 'hmm', 'hm', 'aja', 'umm', 'um']);
const REPETIBLES = new Set(['muy', 'no', 'sí', 'ya', 'tan', 'más', 'poco', 'casi', 'ja', 'je', 'ji', 'jo', 'ha', 'bla', 'tic', 'toc', 'vamos', 'venga', 'corre', 'bien', 'nunca', 'siempre',
  'claro', 'gracias', 'bye', 'chao', 'mua', 'pum', 'dale', 'ok', 'vale', 'mucho', 'nada', 'todo', 'ay', 'uy', 'oye', 'mira', 'espera', 'anda', 'eh', 'hola', 'adiós', 'rápido', 'jaja',
  'gol', 'toma', 'mañana', 'pronto', 'lento', 'cuidado', 'arriba', 'abajo']);

const PART_SEGUROS = new Set(('sido estado hecho dicho ido visto vuelto puesto dado tenido podido llegado salido venido quedado comido llamado escrito mandado enviado dejado hablado ' +
  'pensado sabido habido tocado gustado encantado terminado empezado comenzado olvidado perdido encontrado comprado vendido traído llevado tomado decidido cambiado conseguido ' +
  'logrado preguntado respondido contestado contado pagado abierto cerrado roto muerto nacido vivido trabajado estudiado jugado ganado caído oído leído creído').split(' '));

export class Pulidor {
  constructor(lex) { this.lex = lex; }

  /**
   * Pule un texto.
   * op.memoria: pares aprendidos. op.perfil: número de variante de puntuación (0 = la normal).
   * op.palabras: en lugar de texto, palabras dictadas [{ w, pausa }] (pausa en ms antes de la palabra).
   * op.ordenes: en un dictado, entender «coma», «punto», etc. como signos.
   * Devuelve { texto, cambios, dudas, mapa }.
   */
  pulir(texto, op = {}) {
    const lex = this.lex;
    let items;
    const dictado = !!op.palabras;
    if (dictado) items = op.palabras.filter((p) => p.w).map((p) => { const r = trocear(p.w); r.forEach((x, k) => { x.pausa = k ? 0 : (p.pausa || 0); }); return r; }).flat();
    else items = trocear(texto);
    const original = componer(items);
    const reg = [];                                   // cambios de palabras
    const dudas = [];
    const cambia = (tipo, de, a) => { if (minus(de) !== minus(a) || tipo === 'nombre' || tipo === 'quitar') reg.push({ tipo, de, a }); };
    if (!items.length) return { texto: '', cambios: [], dudas: [], mapa: [], original };
    if (!lex.listo) return { texto: original, cambios: [], dudas: [], mapa: [], original };

    const todoGrita = items.filter((x) => !x.x && x.w.length > 1).length > 2 && items.filter((x) => !x.x && x.w.length > 1).every((x) => todoMayusculas(x.w));

    // 1. memoria del usuario (lo primero: lo que él corrigió manda)
    items = aplicarMemoria(items, op.memoria || [], (de, a) => reg.push({ tipo: 'memoria', de, a }));

    // 2. palabras pegadas y abreviaturas
    items = this._separar(items, cambia);
    // 2b. dictado: trozos sueltos sin sentido que juntos suenan a una palabra («mur ciego lago» → murciélago)
    if (dictado) items = this._juntarOido(items, cambia);
    // 3. órdenes de puntuación dictadas
    if (dictado && op.ordenes !== false) items = ordenesDictadas(items);
    // 4. errores típicos (dependen de las palabras vecinas)
    items = this._tipicos(items, cambia);
    // 5. muletillas y repeticiones
    items = this._muletillas(items, cambia);
    // 6. nombres propios y ortografía palabra a palabra
    this._nombres(items, cambia);
    this._ortografia(items, cambia, dudas);
    // 7. tildes que dependen del sentido
    this._tildes(items, cambia);
    // 8. puntuación y mayúsculas
    const antesPunt = items.map((x) => x.w);
    const perfil = PERFILES[(op.perfil || 0) % PERFILES.length];
    items = puntuar(new Ctx(lex, items), { perfil, dictado, modo: op.modo || 'normal', todoGrita });
    items.forEach((x, i) => { if (antesPunt[i] !== undefined && minus(antesPunt[i]) !== minus(x.w) && !x.fijo) cambia('tilde', antesPunt[i], x.w); });

    const final = componer(items);
    return { texto: final, cambios: resumir(reg, original, final), dudas: [...new Set(dudas)], mapa: items.filter((x) => !x.x).map((x) => ({ p: x.w, o: x.o })), original, perfil: perfil.nombre };
  }

  _juntarOido(items, cambia) {
    const lex = this.lex; if (!lex.t.fon) return items;
    const L = (it) => minus(it.w);
    const CORTAS = new Set('a al de del el la lo le les los las me te se mi tu su un y o u e en es ha he ya no ni si sí yo tú él va voy ve da di sé vi ir que qué por con sin más muy ay oh eh ah fue son hay mal tan una uno dos ver dar ser fe ti mí os nos has han doy soy vas ven pon haz sal ten paz luz sol mar pan té día hoy mes año rey ley voz vez fin par pie mil cien tres seis diez ojo oro uso'.split(' '));
    // trozo raro: no es una palabra corriente ni un nombre seguro (el micrófono lo pone cuando no reconoce lo que oye)
    const raro = (it) => { if (it.x || it.fijo || it.w.length > 6) return false; const w = L(it), n = lex.nombreInfo(w); if (n && n.seguro) return false; if (lex.propio(w).length) return false; return lex.frecuencia(w) < 1 || (w.length <= 3 && !CORTAS.has(w)); };
    const seguido = (a, b) => !a.x && !b.x && !a.fijo && !b.fijo && !a.post && !b.pre && !a.nl && (b.pausa || 0) < 550;
    // la palabra a la que suena un grupo de trozos, y lo lejos que queda (null si a ninguna)
    const suena = (g) => {
      if (g.length < 2 || !g.some(raro) || !g.every((x, k) => k === 0 || seguido(g[k - 1], x))) return null;
      const junta = g.map(L).join(''); if (junta.length < 6) return null;
      if (lex.forma(junta) && lex.frecuencia(junta) >= 1) return { a: junta, d: 0 };
      const p = parecidas(lex, junta, 1)[0];
      if (p && p.palabra.length >= 6 && (p.d === 0 || (p.d <= 0.6 && junta.length >= 8) || (p.d <= 1.2 && junta.length >= 9) || (p.d <= 2.3 && junta.length >= 10 && g.length >= 3))) return { a: p.palabra, d: p.d };
      return null;
    };
    const sal = [];
    for (let i = 0; i < items.length; i++) {
      let hecho = false;
      for (let n = 6; n >= 2 && !hecho; n--) {
        const g = items.slice(i, i + n); if (g.length < n) continue;
        const r = suena(g); if (!r) continue;
        // si quitando la palabra de un extremo suena igual o mejor, esa palabra no era parte («el es ter non» → el esternón)
        const sinPrimera = suena(g.slice(1)), sinUltima = suena(g.slice(0, -1));
        if ((sinPrimera && sinPrimera.d < r.d) || (sinUltima && sinUltima.d < r.d)) continue;
        if (!raro(g[0]) && !raro(g[n - 1]) && r.d > 0.6) continue;
        const de = g.map((x) => x.w).join(' ');
        const x = nuevo(comoModelo(r.a, g[0].w), g[0].o); x.pre = g[0].pre; x.pausa = g[0].pausa; x.post = g[n - 1].post; x.nl = g[n - 1].nl;
        cambia('error', de, x.w); sal.push(x); i += n - 1; hecho = true;
      }
      if (!hecho) sal.push(items[i]);
    }
    return sal;
  }
  _separar(items, cambia) {
    const sal = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.x || it.fijo) { sal.push(it); continue; }
      const w = minus(it.w);
      let a = null;
      if (Object.prototype.hasOwnProperty.call(SEPARAR, w) && !(w === 'através') ) a = SEPARAR[w];
      else if (Object.prototype.hasOwnProperty.call(ABREVIA, w) && ABREVIA[w] && it.w === minus(it.w)) a = ABREVIA[w];
      else if (w === 'x' && it.w === 'x') { const s = items[i + 1] && !items[i + 1].x ? minus(items[i + 1].w) : ''; if (['favor', 'eso', 'qué', 'que', 'ti', 'mí', 'mi', 'fin', 'cierto', 'ejemplo', 'supuesto', 'lo', 'la', 'el'].includes(s)) a = 'por'; }
      else if (w === 'sobretodo') { const p = sal.length && !sal[sal.length - 1].x ? minus(sal[sal.length - 1].w) : ''; if (!['un', 'el', 'mi', 'su', 'tu', 'este', 'ese'].includes(p)) a = 'sobre todo'; }
      if (w === 'ósea' || w === 'através') a = null;
      if (w === 'ami' && !this.lex) a = null;
      if (!a) { sal.push(it); continue; }
      cambia('error', it.w, a);
      const partes = a.split(' ');
      partes.forEach((p, k) => {
        const x = nuevo(k === 0 ? comoModelo(p, it.w) : p, k === 0 ? it.o : '');
        if (k === 0) { x.pre = it.pre; x.pausa = it.pausa; }
        if (k === partes.length - 1) { x.post = it.post; x.nl = it.nl; }
        sal.push(x);
      });
    }
    return sal;
  }

  _tipicos(items, cambia) {
    const lex = this.lex;
    let c = new Ctx(lex, items);
    const pon = (i, a, tipo = 'error') => { const it = items[i]; if (it.fijo) return false; cambia(tipo, it.w, a); it.w = comoModelo(a, it.w); return true; };
    // sustituye el elemento i por varias palabras
    const parte = (i, palabras) => {
      const it = items[i]; if (it.fijo) return;
      cambia('error', it.w, palabras.join(' '));
      const ns = palabras.map((p, k) => { const x = nuevo(k === 0 ? comoModelo(p, it.w) : p, k === 0 ? it.o : ''); if (k === 0) { x.pre = it.pre; x.pausa = it.pausa; } if (k === palabras.length - 1) { x.post = it.post; x.nl = it.nl; } return x; });
      items.splice(i, 1, ...ns); c = new Ctx(lex, items);
    };
    // une i e i+1 en una palabra
    const une = (i, a) => {
      const p = items[i], q = items[i + 1]; if (p.fijo || q.fijo) return;
      cambia('error', p.w + ' ' + q.w, a);
      const x = nuevo(comoModelo(a, p.w), p.o); x.pre = p.pre; x.pausa = p.pausa; x.post = q.post; x.nl = q.nl;
      items.splice(i, 2, x); c = new Ctx(lex, items);
    };
    const esPartSeguro = (i) => { const w = c.L(i); return !!w && (PART_SEGUROS.has(w) || (c.esPart(i) && !c.tiene(i, 'n'))); };
    const INTERROG = ['si', 'que', 'qué', 'cuando', 'cuándo', 'como', 'cómo', 'donde', 'dónde', 'quien', 'quién', 'cual', 'cuál', 'cuanto', 'cuánto', 'cuantos', 'cuántos'];
    for (let i = 0; i < items.length; i++) {
      const w = c.L(i); if (!w) continue;
      const ant = c.tras(i) ? '' : c.L(i - 1), ant2 = ant && !c.tras(i - 1) ? c.L(i - 2) : '';
      const sig = c.corte(i) ? '' : c.L(i + 1), sig2 = sig && !c.corte(i + 1) ? c.L(i + 2) : '';
      const ini = c.tras(i);
      if (w === 'aber' && !items[i].fijo) { cambia('ortografia', items[i].w, 'haber'); items[i].w = comoModelo('haber', items[i].w); }
      switch (w === 'aber' ? 'haber' : w) {
        case 'haber': {
          const noAntes = ['de', 'puede', 'debe', 'debería', 'podría', 'parece', 'suele', 'por', 'para', 'sin', 'tras', 'al', 'deben', 'pueden', 'podía', 'debía', 'a', 'que', 'va', 'iba', 'el', 'del', 'un', 'tiene', 'tenía'];
          if (noAntes.includes(ant)) break;
          if (INTERROG.includes(sig) || ['vamos', 'voy', 'vas', 'van', 'ven', 'venga', 'vengan', 'vente', 'espera', 'déjame'].includes(ant)
            || (ini && (items[i].post.includes(',') || ['dime', 'cuéntame', 'mira', 'explícame', 'enséñame', 'déjame', 'pásame', 'dame'].includes(sig)))) parte(i, ['a', 'ver']);
          break;
        }
        case 'a':
          if (sig === 'ver' && ['puede', 'debe', 'debería', 'podría', 'suele', 'deben', 'pueden', 'podía', 'debía'].includes(ant) && (esPartSeguro(i + 2) || ['un', 'una', 'algún', 'alguna', 'algo', 'más', 'muchos', 'muchas', 'problemas', 'gente'].includes(sig2))) { une(i, 'haber'); break; }
          if (sig && esPartSeguro(i + 1) && !['voy', 'vas', 'va', 'vamos', 'van', 'iba', 'ir', 'frente', 'junto', 'debido', 'gracias', 'respecto', 'cuanto'].includes(ant) && !PREP.has(ant)) pon(i, 'ha');
          else if (sig === 'el') {
            // «a el» + nombre → «al»; si no, «a él»
            if (!c.corte(i + 1) && c.esNominal(i + 2) && !c.esVerbo(i + 2)) une(i, 'al'); else { if (pon(i + 1, 'él', 'tilde')) { /* a él */ } }
          }
          break;
        case 'ha':
          if (sig && c.solo(i + 1, 'in') && c.esInf(i + 1) && !c.esPart(i + 1)) pon(i, 'a');
          else if (sig === 'ver' && !ant) pon(i, 'a');
          break;
        case 'e': if (sig && esPartSeguro(i + 1) && !/^h?i/.test(sinAcentos(sig))) pon(i, 'he'); else if (sig && esPartSeguro(i + 1) && ['yo', 'ya', 'no', 'lo', 'la', 'le', 'me', 'te', 'se', 'nunca', 'siempre', ''].includes(ant)) pon(i, 'he'); break;
        case 'as': if (sig && esPartSeguro(i + 1)) pon(i, 'has'); break;
        case 'haz': if (sig && esPartSeguro(i + 1)) pon(i, 'has'); break;
        case 'has': if (ini && ['lo', 'me', 'le', 'el', 'caso', 'algo', 'tu', 'un', 'una', 'clic', 'eso', 'esto', 'como', 'la'].includes(sig) && !esPartSeguro(i + 1) && !(sig === 'lo' && esPartSeguro(i + 2)) && !(['me', 'le', 'la'].includes(sig) && esPartSeguro(i + 2))) pon(i, 'haz'); break;
        case 'ay':
          if (sig === 'que' && !c.esInf(i + 2)) break;
          if (['que', 'un', 'una', 'unos', 'unas', 'algo', 'alguien', 'mucho', 'mucha', 'muchos', 'muchas', 'más', 'dos', 'tres', 'gente', 'alguna', 'algún', 'pocos', 'pocas', 'varios', 'varias', 'tiempo', 'clase', 'comida', 'nadie', 'nada', 'problema', 'problemas'].includes(sig) && sig2 !== 'dolor') pon(i, 'hay');
          else if (['no', 'si', 'ya', 'aquí', 'ahí', 'allí', 'donde', 'cuando', 'porque'].includes(ant) && sig) pon(i, 'hay');
          break;
        case 'ahí': case 'ahi':
          if (sig === 'que' && c.esInf(i + 2)) pon(i, 'hay');
          else if (['un', 'una', 'unos', 'unas', 'alguien', 'gente', 'muchos', 'muchas', 'algún', 'alguna'].includes(sig) && ['no', 'si', 'ya', 'que', 'donde', 'cuando', 'porque', 'aquí', ''].includes(ant) && ant !== '' ) pon(i, 'hay');
          break;
        case 'hay':
          if (['está', 'están', 'estás', 'estoy', 'estaba', 'viene', 'vienen', 'voy', 'vamos', 'mismo', 'dentro', 'arriba', 'abajo', 'afuera', 'nomás', 'fuera', 'estamos', 'va', 'van', 'te', 'lo', 'los', 'la', 'las', 'nos', 'me', 'se'].includes(sig)
            || ['por', 'de', 'desde', 'hasta', 'para'].includes(ant) || (['está', 'están', 'estoy', 'estás', 'quédate', 'déjalo', 'ponlo', 'estaba'].includes(ant) && !sig)) pon(i, 'ahí');
          break;
        case 'halla': if (sig && esPartSeguro(i + 1)) pon(i, 'haya'); break;
        case 'haya': case 'aya':
          if (!(sig && c.esPart(i + 1)) && ((['o', 'y'].includes(sig) && ['aquí', 'aqui', 'acá', 'aca'].includes(sig2)) || ['para', 'por', 'hacia', 'hasta', 'desde', 'más', 'voy', 'vamos', 'vas', 'van', 'pa'].includes(ant))) pon(i, 'allá');
          break;
        case 'hecho':
          if (sig === 'de' && sig2 === 'menos') pon(i, 'echo');
          else if (['te', 'lo', 'la', 'le', 'me', 'los', 'las', 'les', 'os'].includes(ant) && !['he', 'ha', 'has', 'han', 'hemos', 'había', 'habían', 'haya', 'habrá', 'se', 'el', 'un'].includes(ant2)
            && ((sig === 'en' && ['falta', 'cara'].includes(sig2)) || (sig === 'a' && sig2 === 'perder') || ['sal', 'agua', 'azúcar', 'gasolina', 'ganas'].includes(sig) || (['un', 'una'].includes(sig) && ['vistazo', 'mano', 'ojo', 'cable', 'siesta', 'carrera'].includes(sig2)) || (sig === 'la' && ['culpa', 'siesta', 'llave', 'basura'].includes(sig2)))) pon(i, 'echo');
          break;
        case 'echo':
          if (['he', 'ha', 'has', 'han', 'hemos', 'había', 'habían', 'habías', 'haya', 'hayas', 'habrá', 'habría', 'hubiera', 'habéis'].includes(ant) || (['de', 'un', 'el', 'este', 'ese', 'del', 'al'].includes(ant))) pon(i, 'hecho');
          break;
        case 'echa': case 'echas': case 'echos':
          if (['he', 'ha', 'has', 'han', 'hemos', 'había', 'está', 'están', 'bien', 'mal', 'recién'].includes(ant)) pon(i, 'h' + w);
          break;
        case 'tubo': if (sig === 'que' || ['se', 'no', 'lo', 'la', 'le', 'me', 'te', 'nos', 'él', 'ella', 'usted', 'ya', 'nunca', 'siempre', 'quien'].includes(ant)) pon(i, 'tuvo'); break;
        case 'valla': if (['te', 'le', 'me', 'nos', 'les', 'se', 'lo', 'os'].includes(ant) || (ini && ['que', 'con', 'por', 'qué', 'usted', 'a'].includes(sig)) || ['que', 'cuando', 'ojalá', 'aunque'].includes(ant)) pon(i, 'vaya'); break;
        case 'asta': if (['luego', 'mañana', 'pronto', 'el', 'la', 'los', 'las', 'que', 'ahora', 'aquí', 'ahí', 'allá', 'allí', 'cuando', 'donde', 'entonces', 'hoy', 'tarde', 'siempre', 'nunca', 'mi', 'tu', 'su', 'un', 'una', 'ya', 'otra', 'otro', 'nuevo'].includes(sig) || (items[i + 1] && /\d/.test(items[i + 1].w))) pon(i, 'hasta'); break;
        case 'ola':
          if (ini && !DET.has(ant) && (items.length === 1 || items[i].post.includes(',') || c.esPropio(i + 1) || ['cómo', 'como', 'buenas', 'buenos', 'qué', 'que', 'amigo', 'amiga', 'amor', 'mamá', 'papá', 'mami', 'papi', 'a', 'hermano', 'hermana', 'profe', 'señor', 'señora', 'chicos', 'chicas', 'gente', 'familia', 'cariño', 'mi', 'te', 'soy', 'necesito', 'quería', 'quiero', 'disculpa', 'perdona', 'oye', 'una', 'me'].includes(sig))) pon(i, 'hola');
          break;
        case 'ves':
          if (['otra', 'una', 'tal', 'cada', 'alguna', 'esta', 'primera', 'última', 'rara', 'esa', 'aquella', 'próxima', 'segunda', 'tercera', 'única'].includes(ant) || (ant === 'la' && ['a', 'de'].includes(ant2)) || (ant === 'en' && sig === 'de')) pon(i, 'vez');
          break;
        case 'vez': if (['ya', 'no', 'me', 'te', 'lo', 'la', 'cómo', 'como'].includes(ant) && ['?', ''].includes(sig) && ant !== 'la' && ['ya', 'no', 'cómo', 'como', 'lo', 'me'].includes(ant) && ant2 !== 'a' && !['otra', 'una'].includes(ant)) { if (ant === 'ya' || ant === 'no' || ant === 'cómo' || ant === 'como' || ant === 'lo' || ant === 'me') pon(i, 'ves'); } break;
        case 'de':
          if (sig === 'el') { if (!c.corte(i + 1) && c.esNominal(i + 2) && !c.esVerbo(i + 2)) une(i, 'del'); else pon(i + 1, 'él', 'tilde'); }
          break;
        case 'por':
          if (sig === 'que' && ['entiendo', 'entiendes', 'sé', 'se', 'sabes', 'sabe', 'dime', 'explícame', 'pregunto', 'pregunta', 'saber', 'entender', 'explicar', 'preguntar', 'explicó', 'dijo', 'imagino'].includes(ant) && !items[i + 1].fijo) { cambia('tilde', 'que', 'qué'); items[i + 1].w = 'qué'; }
          else if (sig === 'que' && !ini && !['razón', 'motivo', 'causa', 'lo', 'la', 'el', 'las', 'los', 'y', 'o', 'pero'].includes(ant) && (c.esVerbo(i + 2) || ['no', 'me', 'te', 'se', 'le', 'nos', 'ya', 'es', 'era', 'tenia', 'habia', 'estaba', 'queria', 'yo', 'él', 'ella', 'el'].includes(sig2))) une(i, 'porque');
          break;
        case 'porque':
          if (['el', 'un', 'su', 'cuyo'].includes(ant) && (!sig || sig === 'de')) pon(i, 'porqué', 'tilde');
          else if (['entiendo', 'entiendes', 'sé', 'sabes', 'dime', 'explícame', 'pregunto', 'saber', 'entender', 'explicar', 'preguntar'].includes(ant) && (ant !== 'sé' || ant2 === 'no')) parte(i, ['por', 'qué']);
          break;
        case 'tan': if (sig === 'bien' && (c.corte(i + 1) || !sig2) && ['yo', 'tú', 'él', 'ella', 'nosotros', 'ellos', 'eso', 'y', 'a', 'mí', 'ti', 'pero', 'que', 'me', 'te', 'nos'].includes(ant)) une(i, 'también'); break;
        case 'iva':
          if (DET.has(ant) || PREP.has(ant) || ['más', 'sin', 'con'].includes(ant)) { items[i].w = 'IVA'; items[i].fijo = true; }
          else if (items[i].w === 'iva') pon(i, 'iba');
          break;
        case 'dios':
          if (items[i].w === 'dios' && ((ant === 'a' && ant2 === 'gracias') || ['por', 'ay', 'si', 'ojalá', 'que', 'con', 'de'].includes(ant) || ['mío', 'mio', 'te', 'quiera', 'quiere', 'santo', 'los', 'lo'].includes(sig) || !ant)) { items[i].w = 'Dios'; cambia('nombre', 'dios', 'Dios'); }
          break;
        default:
      }
    }
    return items;
  }

  _muletillas(items, cambia) {
    const L = (it) => (it && !it.x ? minus(it.w) : '');
    const quita = (sal, it) => {
      // lo que llevaba detrás (punto, salto de línea) pasa a la palabra anterior
      const p = sal[sal.length - 1];
      if (p) { if (/[.!?…]/.test(it.post) && !/[.!?…,;:]$/.test(p.post)) p.post += it.post.replace(/[,;:]/g, ''); p.nl = Math.max(p.nl, it.nl); }
      else if (it.pre) this._prePend = it.pre;
    };
    let sal = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; const w = L(it);
      if (it.fijo || !w) { sal.push(it); continue; }
      const sig = L(items[i + 1]);
      if (MULETILLAS.has(w) && !(w === 'eh' && /[?!]/.test(it.post))) { cambia('quitar', it.w, ''); quita(sal, it); continue; }
      if (w === 'o' && sig === 'sea' && !items[i + 1].fijo) { cambia('quitar', it.w + ' ' + items[i + 1].w, ''); quita(sal, items[i + 1]); i++; continue; }
      if (w === 'este' && (sig === 'este' || /…|\.\.\./.test(it.post))) { cambia('quitar', it.w, ''); quita(sal, { ...it, post: it.post.replace(/…|\.\.\./, '') }); continue; }
      sal.push(it);
    }
    // repeticiones: palabra, pareja o trío repetidos seguidos
    for (const n of [3, 2, 1]) {
      const r = [];
      for (let i = 0; i < sal.length; i++) {
        let rep = r.length >= n && i + n <= sal.length + 0;
        if (rep && n > 1 && i + n > sal.length) rep = false;
        if (rep) {
          for (let k = 0; k < n; k++) {
            const a = r[r.length - n + k], b = sal[i + k];
            if (!b || !L(a) || L(a) !== L(b) || a.fijo || b.fijo) { rep = false; break; }
            if (/[.,;:!?…]/.test(a.post) && k === n - 1) { rep = false; break; }       // «no, no» se respeta
            if (k < n - 1 && /[.,;:!?…]/.test(b.post)) { rep = false; break; }
          }
        }
        if (rep && n === 1 && (REPETIBLES.has(L(sal[i])) || sal[i].w.length === 1 && 'aeiouy'.includes(L(sal[i])) === false)) rep = false;
        if (rep && n === 1 && ['nos', 'os'].includes(L(sal[i]))) rep = true;
        if (rep) {
          const ult = sal[i + n - 1], prev = r[r.length - 1];
          cambia('repetir', sal.slice(i, i + n).map((x) => x.w).join(' '), '');
          prev.post = ult.post; prev.nl = ult.nl; i += n - 1; continue;
        }
        r.push(sal[i]);
      }
      sal = r;
    }
    return sal;
  }

  _ortografia(items, cambia, dudas) {
    const lex = this.lex;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; if (it.x || it.fijo) continue;
      const w = minus(it.w);
      if (w.length < 2 && !'aeouy'.includes(w)) continue;
      if (lex.forma(w)) continue;
      if (todoMayusculas(it.w) && it.w.length <= 5) continue;                 // siglas
      if (it.w !== w && lex.nombre(w)) continue;                             // nombre propio ya puesto
      if (empiezaMayuscula(it.w) && i > 0 && !/[.!?…]/.test(items[i - 1].post) && !items[i - 1].nl) continue;  // nombre propio desconocido
      if (/^(ja|je|ji|jo|ha){2,}j?$/.test(w) || /^a?j[aj]+$/.test(w)) continue;  // risas
      const r = corregir(lex, w);
      const antNombre = i > 0 && !items[i - 1].x && !items[i - 1].post && empiezaMayuscula(items[i - 1].w) && !!lex.nombre(minus(items[i - 1].w)) && !lex.directa(minus(items[i - 1].w));
      if (antNombre && (!r || !r.palabra || /^[a-záéíóúñ]+(tt|ff|ss|th|sky|ski|ez|son)$/.test(w))) { const a = it.w[0].toLocaleUpperCase('es') + it.w.slice(1); cambia('nombre', it.w, a); it.w = a; continue; }   // apellido tras un nombre
      if (r && r.palabra) { const a = r.palabra; cambia(sinAcentos(a) === sinAcentos(w) ? 'tilde' : 'ortografia', it.w, a); it.w = comoModelo(a, it.w); }
      else dudas.push(it.w);
    }
  }

  _tildes(items, cambia) {
    const c = new Ctx(this.lex, items);
    const pon = (i, a) => { const it = items[i]; if (it.fijo) return; cambia('tilde', it.w, a); it.w = comoModelo(a, it.w); };
    const FIN_SE = ['que', 'qué', 'si', 'cómo', 'como', 'cuándo', 'cuando', 'dónde', 'donde', 'quién', 'quien', 'cuál', 'cual', 'por', 'nada', 'mucho', 'de', 'cuánto', 'cuanto', 'bien', 'todo', 'algo', 'pero', 'y', 'nadar', 'cocinar', 'ni'];
    const TRAS_ESTA = ['bien', 'mal', 'muy', 'aquí', 'ahí', 'allí', 'acá', 'allá', 'en', 'con', 'de', 'sin', 'para', 'por', 'a', 'ya', 'todo', 'lista', 'listo', 'claro', 'más', 'tan', 'bastante', 'demasiado',
      'cerca', 'lejos', 'dentro', 'fuera', 'arriba', 'abajo', 'un', 'una', 'el', 'la', 'mi', 'tu', 'su', 'que', 'como', 'siempre', 'nunca', 'también', 'todavía', 'aún', 'casi', 'solo', 'sola', 'mejor', 'peor', 'igual', 'ok', 'perfecto', 'genial'];
    for (let i = 0; i < items.length; i++) {
      const w = c.L(i); if (!w || items[i].fijo) continue;
      const ant = c.tras(i) ? '' : c.L(i - 1), ant2 = ant && !c.tras(i - 1) ? c.L(i - 2) : '';
      const fin = c.corte(i); const sig = fin ? '' : c.L(i + 1), sig2 = sig && !c.corte(i + 1) ? c.L(i + 2) : '';
      const sigVerbo = (() => { if (!sig) return false; let k = i + 1, saltos = 0; while (saltos < 3 && ['no', 'me', 'te', 'se', 'nos', 'le', 'les', 'lo', 'la', 'los', 'las', 'ya'].includes(c.L(k)) && !c.corte(k)) { k++; saltos++; } if (saltos && ['la', 'los', 'las', 'lo'].includes(sig) && saltos === 1 && c.tiene(k, 'n')) return false; return c.esVerbo(k); })();
      // palabra que existe pero que casi siempre va con tilde: «medico» → médico, «sera» → será
      if (!SIN_REGLA_GENERAL.has(w) && !/ia$/.test(w) && w === sinAcentos(w)) {
        const d0 = c.d(i);
        if (d0 && !d0.clitico) {
          const soloVerbo = d0.tags.every((x) => 'vz'.includes(x.t)), sinVerbo = !d0.tags.some((x) => x.t === 'v');
          let mejor = null;
          for (const v of variantesDeTilde(w)) { if (v === w) continue; const dv = this.lex.directa(v); if (dv && (!mejor || dv.f > mejor.d.f)) mejor = { v, d: dv }; }
          if (mejor) {
            const vNominal = mejor.d.tags.some((x) => 'nao'.includes(x.t) || x.t === 'r'), vVerbo = mejor.d.tags.some((x) => x.t === 'v');
            const ctxVerbo = CLIT.has(ant) && !DET.has(ant) || ['yo', 'no', 'me', 'te', 'se', 'nos', 'le', 'lo', 'ya', 'siempre', 'nunca', 'también'].includes(ant);
            const ctxNombre = DET.has(ant) || PREP.has(ant);
            if (soloVerbo && vNominal && !ctxVerbo && (ctxNombre || mejor.d.f >= d0.f + 1)) { pon(i, mejor.v); continue; }
            if (sinVerbo && mejor.d.f >= d0.f + 2 && !(DET.has(ant) && !vNominal)) { pon(i, mejor.v); continue; }
            void vVerbo;
          }
        }
      }
      switch (w) {
        case 'mas': pon(i, 'más'); break;
        case 'aun': if (!(['así', 'cuando', 'con', 'siendo', 'sin'].includes(sig) || c.esGer(i + 1))) pon(i, 'aún'); break;
        case 'el':
          if (fin) pon(i, 'él');
          else if (['venga', 'vaya', 'sepa', 'quiera', 'pueda', 'tenga', 'diga', 'haga', 'vea', 'esté', 'sea', 'llegue', 'salga', 'vuelva', 'llame', 'venía', 'iba', 'tenía', 'estaba', 'quería', 'sabía', 'podía', 'decía', 'hacía', 'llegó', 'tuvo', 'pudo', 'quiso', 'supo', 'estuvo', 'vio', 'dio', 'vive', 'trabaja', 'piensa', 'cree', 'necesita', 'llamó', 'vino'].includes(sig) && !(sig === 'vino' && !(['que', 'y', 'pero', 'cuando', 'si', 'porque'].includes(ant) || ['ayer', 'hoy', 'anoche', 'tarde', 'temprano', 'a', 'con', 'por', 'para', 'aquí', 'solo', 'también', ''].includes(sig2)))) pon(i, 'él');
          else if (['es', 'está', 'era', 'fue', 'tiene', 'dijo', 'dice', 'quiere', 'sabe', 'puede', 'va', 'viene', 'hace', 'hizo', 'no', 'me', 'nos', 'también', 'tampoco', 'ya', 'nunca', 'siempre', 'mismo', 'se', 'te', 'le', 'les'].includes(sig) && (sig !== 'te' && sig !== 'se' && sig !== 'le' && sig !== 'les' || sigVerbo)) pon(i, 'él');
          else if (sig && ['que', 'si', 'cuando', 'porque', 'aunque', 'como', 'y', 'pero'].includes(ant) && c.esVerbo(i + 1) && !c.tiene(i + 1, 'na') && !variantesDeTilde(sig).some((v) => v !== sig && this.lex.tiene(v, 'na'))) pon(i, 'él');
          else if (sig && (c.solo(i + 1, 'v') && !variantesDeTilde(sig).some((v) => v !== sig && this.lex.tiene(v, 'na')) || ['es', 'está', 'era', 'fue', 'tiene', 'dijo', 'dice', 'quiere', 'sabe', 'puede', 'va', 'viene', 'hace', 'hizo', 'no', 'me', 'te', 'nos', 'también', 'tampoco', 'ya', 'nunca', 'siempre', 'mismo'].includes(sig)) && !c.tiene(i + 1, 'n')) pon(i, 'él');
          else if (PREP.has(ant) && ['y', 'o', 'pero', 'porque', 'cuando', 'si'].includes(sig) && ant !== 'de' && ant !== 'a') pon(i, 'él');
          break;
        case 'tu':
          if (fin && (PREP.has(ant) && false)) break;
          if ((fin && ['y', 'como', 'que', 'ni', 'o', 'también', 'eres', 'pero', 'porque', 'si'].includes(ant)) || (sig && !c.tiene(i + 1, 'na') && sigVerbo) || ['eres', 'tienes', 'sabes', 'puedes', 'quieres', 'vas', 'estás', 'has', 'también', 'tampoco', 'no', 'sí', 'me', 'te', 'crees', 'dices', 'haces', 'vienes', 'mismo', 'misma', 'qué', 'cómo', 'cuándo', 'dónde', 'y'].includes(sig)) pon(i, 'tú');
          break;
        case 'mi':
          if (PREP.has(ant) && ant !== 'entre' && ant !== 'según' && (fin || ['me', 'no', 'que', 'también', 'tampoco', 'mismo', 'misma', 'sí', 'y', 'o', 'ni', 'pero', 'porque', 'es', 'nunca', 'siempre', 'ya', 'nadie', 'se', 'te', 'lo', 'nos', 'tú', 'él', 'ella'].includes(sig) || (sigVerbo && !c.tiene(i + 1, 'na')))) pon(i, 'mí');
          break;
        case 'si':
          if (['que', 'dijo', 'dije', 'digo', 'dice', 'creo', 'parece', 'claro'].includes(ant) && ['pero', 'y', 'o', 'porque', 'aunque'].includes(sig) && ant !== 'claro') pon(i, 'sí');
          else if (ant === 'que' && (ant2 === 'claro' || (sig === 'por' && sig2 === 'favor') || ['claro', 'hombre', 'gracias', 'obvio'].includes(sig))) pon(i, 'sí');
          else if (['yo', 'tú', 'él', 'ella', 'hoy', 'mañana', 'ahora', 'eso', 'esto', 'aquí', 'ahí', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo', 'vez', 'noche', 'tarde', 'año', 'semana', 'nosotros', 'ellos'].includes(ant) && sigVerbo && ant2 && (c.corte(i + 1) || c.corte(i + 2) || c.corte(i + 3)) && !['como', 'y', 'o', 'que'].includes(ant2) && !c.esVerbo(i - 2) && ['pero', 'y', 'porque', 'el', 'la', 'este', 'esta', 'ese'].includes(ant2 === 'el' || ant2 === 'la' || ant2 === 'este' || ant2 === 'esta' ? ant2 : (c.tras(i - 2) ? 'pero' : c.L(i - 3) || 'pero'))) pon(i, 'sí');
          else if (fin && ant && !['y', 'e', 'o', 'pero', 'como', 'ni', 'pues'].includes(ant) && !/…|\.\.\./.test(items[i].post)) pon(i, 'sí');
          else if (fin && (!ant || ['que', 'claro', 'eso', 'pues', 'creo', 'dijo', 'digo', 'dije', 'ah', 'bueno', 'yo', 'ahora', 'esta', 'hoy', 'obvio', 'porque', 'dice', 'dicen', 'parece', 'espero', 'supongo'].includes(ant))) pon(i, 'sí');
          else if (['por', 'en', 'entre', 'para', 'de', 'ante', 'sobre'].includes(ant) && (fin || ['mismo', 'misma', 'mismos', 'mismas', 'solo', 'sola', 'solos'].includes(sig))) pon(i, 'sí');
          else if (ant === 'a' && ['mismo', 'misma', 'mismos', 'mismas'].includes(sig)) pon(i, 'sí');
          else if (!ant && items[i].post.includes(',')) pon(i, 'sí');
          else if (sig === 'que' && ['yo', 'eso', 'esto', 'ahora', 'tú', 'él', 'ella', 'hoy', 'aquí', 'ahí', 'esta', 'este'].includes(ant)) pon(i, 'sí');
          else if (!ant && ['claro', 'señor', 'señora', 'gracias', 'por', 'porfa', 'obvio', 'vale', 'dale', 'perfecto', 'mañana', 'ya', 'también', 'está', 'es', 'me', 'lo', 'te', 'quiero', 'puedo', 'voy', 'tengo', 'estoy', 'soy', 'sé', 'se', 'hay', 'fui', 'vi', 'llegó', 'llegué', 'cómo', 'como'].includes(sig) && !['me', 'lo', 'te', 'está', 'es', 'quiero', 'puedo', 'voy', 'tengo', 'estoy', 'soy', 'hay', 'se', 'ya', 'mañana'].includes(sig)) pon(i, 'sí');
          break;
        case 'se':
          if (['no', 'yo', 'lo', 'ya', 'ni', 'bien', 'que', 'solo', 'sólo', 'también', 'tampoco', ''].includes(ant) && (fin ? ['no', 'yo', 'lo', 'ya', 'ni', 'bien'].includes(ant) : (FIN_SE.includes(sig) && !(ant === 'que' || ant === '') && !(sig === 'de' && sig2 === 'cuenta')))) {
            if (!(ant === 'lo' && !fin && !['que', 'y', 'pero'].includes(sig))) pon(i, 'sé');
          } else if (ant === 'yo' && !sigVerbo) pon(i, 'sé');
          break;
        case 'de':
          if (['me', 'te', 'le', 'nos', 'les', 'lo', 'os'].includes(ant) && sig !== 'el' && !(ant === 'lo' && sig)) pon(i, 'dé');
          else if (ant === 'se' && ['cuenta', 'prisa', 'la'].includes(sig) && ['que', 'cuando', 'no', 'para', 'hasta', 'aunque', 'ojalá'].includes(ant2)) pon(i, 'dé');
          break;
        case 'te':
          if ((['un', 'el', 'del', 'este', 'ese', 'mi', 'tu', 'su'].includes(ant) && !sigVerbo && !CLIT.has(sig) && !c.esVerbo(i + 1)) || (ant === 'de' && ['taza', 'tacita', 'bolsa', 'bolsita', 'vaso', 'hora', 'hojas'].includes(ant2)) || ['verde', 'negro', 'rojo', 'helado', 'caliente', 'frío'].includes(sig) && ['un', 'el', 'tomar', 'tomo', 'quiero', 'de', 'con', ''].includes(ant)) pon(i, 'té');
          break;
        case 'esta': case 'estas': {
          const a = w === 'esta' ? 'está' : 'estás';
          if (DET.has(ant) && ant !== 'que') break;
          if (fin) { if (['dónde', 'donde', 'cómo', 'como', 'ya', 'no', 'aquí', 'ahí', 'allí', 'quién', 'qué', 'bien', 'así', 'también', 'todavía', 'aún', 'nunca', 'siempre', 'tú', 'él', 'ella', 'quien', 'cuando', 'si'].includes(ant)) pon(i, a); break; }
          const masc = /os?$/.test(sig) && c.tiene(i + 1, 'naq') && !['mano', 'foto', 'moto', 'radio', 'manos', 'fotos', 'motos', 'radios'].includes(sig) && (w === 'esta') === !/s$/.test(sig);
          if (masc || TRAS_ESTA.includes(sig) || ['esto', 'eso', 'aquello'].includes(sig) || c.esGer(i + 1) || (c.esPart(i + 1) && !c.tiene(i + 1, 'n')) || (c.tiene(i + 1, 'q') && !c.tiene(i + 1, 'n')) || (c.tiene(i + 1, 'a') && !c.tiene(i + 1, 'n') && !['última', 'próxima', 'primera', 'segunda', 'nueva', 'misma', 'otra', 'gran', 'buena', 'mala', 'pequeña', 'bonita', 'hermosa', 'linda'].includes(sig))) {
            if (!(w === 'esta' && ['noche', 'tarde', 'mañana', 'semana', 'vez'].includes(sig))) pon(i, a);
          } else if (['cómo', 'como', 'dónde', 'donde', 'quién', 'quien'].includes(ant) || (['tú', 'él', 'ella', 'ya', 'no', 'todo', 'nada'].includes(ant) && !c.tiene(i + 1, 'n'))) pon(i, a);
          break;
        }
        case 'este':
          if (['que', 'cuando', 'aunque', 'ojalá', 'mientras', 'quizá', 'quizás'].includes(ant) && (['bien', 'mal', 'aquí', 'ahí', 'listo', 'lista', 'todo', 'en', 'con', 'muy'].includes(sig) || c.esGer(i + 1))) pon(i, 'esté');
          break;
        case 'solo': break;
        case 'papa': if (['mi', 'tu', 'su', 'nuestro', 'hola', 'querido', 'gracias', 'adiós', 'oye'].includes(ant) || ['y', 'o', 'ni'].includes(sig) && ['mamá', 'mama'].includes(sig2) || (['y', 'o', 'ni', 'con'].includes(ant) && ['mamá', 'mama'].includes(ant2))) pon(i, 'papá'); break;
        case 'mama': if (!(ant === 'de' && ['cáncer', 'leche', 'glándula', 'cancer'].includes(ant2)) && !['la', 'una', 'cada'].includes(ant) || ['mi', 'tu', 'su'].includes(ant)) pon(i, 'mamá'); break;
        case 'que': case 'como': case 'cuando': case 'donde': case 'quien': case 'cual': case 'cuanto': case 'cuanta': case 'cuantos': case 'cuantas': {
          // preguntas indirectas: «no sé qué», «dime cómo»
          const T = { que: 'qué', como: 'cómo', cuando: 'cuándo', donde: 'dónde', quien: 'quién', cual: 'cuál', cuanto: 'cuánto', cuanta: 'cuánta', cuantos: 'cuántos', cuantas: 'cuántas' };
          const saber = (ant === 'sé' || ant === 'se') && ['no', 'yo', 'ya', 'ni'].includes(ant2);
          const pide = ['saber', 'sepas', 'sepa', 'decirme', 'decirte', 'preguntar', 'preguntarte', 'entiendo', 'entiendes', 'dime', 'sabes', 'sabe', 'saben', 'pregunta', 'pregúntale', 'explícame', 'cuéntame', 'mira', 'adivina', 'imagina', 'averigua', 'pregunto', 'preguntó', 'ver'].includes(ant);
          if (w === 'que') {
            if (['ver', 'saber', 'dime', 'sabes'].includes(ant) && ['pasa', 'pasó', 'es', 'hacer', 'hago', 'hacemos', 'tal', 'dice', 'dijo', 'quiere', 'quieres', 'onda', 'más', 'tiene', 'hay', 'sale', 'sucede'].includes(sig)) pon(i, 'qué');
            else if ((saber || (ant === 'ver' && ant2 === 'a')) && (fin || c.esVerbo(i + 1) || c.esInf(i + 1) || ['es', 'pasa', 'pasó', 'hacer', 'decir', 'te', 'le', 'me', 'se', 'tal', 'más'].includes(sig))) pon(i, 'qué');
            else if (ant === 'por' && (saber && false)) pon(i, 'qué');
          } else if (saber || pide) pon(i, T[w]);
          else if (w !== 'como' && ant === 'de' && ['depende', 'idea'].includes(ant2)) pon(i, T[w]);
          break;
        }
        default: {
          if (!ant && false) break;
          const d = c.d(i); if (!d) break;
          // «se me olvido» → olvidó; «él hablo» → habló
          if (/o$/.test(w) && d.tags.some((x) => x.t === 'v')) {
            const pas = w.slice(0, -1) + 'ó';
            const lemaV = (d.tags.find((x) => x.t === 'v') || {}).lema || '';
            const DATIVOS = ['gustar', 'encantar', 'tocar', 'pasar', 'quedar', 'costar', 'importar', 'interesar', 'faltar', 'sobrar', 'molestar', 'sorprender', 'alegrar', 'llegar', 'funcionar', 'resultar', 'fascinar', 'asustar', 'emocionar', 'preocupar', 'afectar', 'ayudar', 'avisar', 'contestar', 'escribir'].slice(0, 20);
            if (w === 'paso' && (['qué', 'que', 'nada', 'algo', 'eso', 'esto', 'ya', 'nunca'].includes(ant) || ['eso', 'esto', 'algo', 'nada', 'aquello', 'ayer', 'anoche'].includes(sig)) && !DET.has(ant) && !(ant === 'que' && ['por', 'a', 'me'].includes(sig))) pon(i, 'pasó');
            else if (lemaV === 'llegar' && ['me', 'te', 'le', 'nos', 'les'].includes(ant) && (DET.has(sig) || ['tu', 'su', 'mi'].includes(sig)) && this.lex.tiene(pas, 'v')) pon(i, pas);
            else if (this.lex.tiene(pas, 'v') && ['me', 'te', 'le', 'nos', 'les'].includes(ant) && DATIVOS.includes(lemaV) && !['yo', 'si', 'cuando'].includes(ant2) && !(lemaV === 'pasar' && ['por', 'a', 'el', 'la'].includes(sig)) && !(lemaV === 'quedar' && ['con', 'en', 'aquí'].includes(sig)) && !(lemaV === 'llegar') && !(lemaV === 'tocar' && ['la', 'el'].includes(sig))) pon(i, pas);
            else if (this.lex.tiene(pas, 'v') && ((['me', 'te', 'le', 'nos', 'les'].includes(ant) && ant2 === 'se') || ['él', 'ella', 'usted', 'quien', 'quién'].includes(ant) || (ant === 'se' && ['él', 'ella', 'ayer', 'anoche'].includes(ant2)))) pon(i, pas);
          } else if (/e$/.test(w) && d.tags.some((x) => x.t === 'v') && !d.tags.some((x) => 'aor'.includes(x.t))) {
            // «llegue a casa», «ya compre el pan» → llegué, compré (primera persona del pasado)
            const pas = w.slice(0, -1) + 'é';
            const lema = (d.tags.find((x) => x.t === 'v') || {}).lema || '';
            const conInf = !!sig && c.esInf(i + 1) && !c.esVerbo(i + 1) && !['que', 'cuando', 'si', 'ojalá', 'aunque', 'quizá', 'quizás', 'no', 'se', 'usted', 'para', 'como', 'donde', 'quien'].includes(ant);
            if (/ar$/.test(lema) && this.lex.tiene(pas, 'v') && this.lex.frecuencia(pas) >= 4 && (conInf || ['', 'y', 'pero', 'ya', 'yo', 'ayer', 'anoche', 'hoy', 'luego', 'después', 'entonces', 'también', 'me', 'te', 'le', 'lo', 'la', 'nos', 'les', 'los', 'las', 'casi', 'apenas', 'nunca', 'siempre'].includes(ant))
              && !['que', 'cuando', 'si', 'ojalá', 'aunque', 'quizá', 'quizás', 'espero', 'quiero', 'no', 'para', 'hasta', 'usted', 'él', 'ella', 'mientras', 'como', 'donde', 'se'].includes(ant2 || '') && !(CLIT.has(ant) && ['no', 'que', 'se', 'cuando', 'ojalá', 'usted', 'para'].includes(ant2))
              && !(ant === '' && ['usted', 'por', 'señor', 'señora'].includes(sig)) && !/[!]/.test(items[i].post)) pon(i, pas);
          } else if (/ia$/.test(w) && !d.tags.some((x) => x.t === 'v') ) {
            // «tenia», «venia», «sabia», «seria»: casi siempre es el verbo con tilde
            const con = w.slice(0, -2) + 'ía';
            if (this.lex.tiene(con, 'v') && w !== 'hacia') {
              const nominal = DET.has(ant) || (ant && c.esNominal(i - 1) && !c.esPropio(i - 1) && !['yo', 'él', 'ella'].includes(ant)) || ['muy', 'más', 'tan', 'persona', 'gente', 'cosa', 'mujer', 'chica', 'niña'].includes(ant);
              if (w === 'tenia' || w === 'venia' || !nominal) pon(i, con);
            } else if (w === 'hacia' && (['frío', 'calor', 'falta', 'tiempo', 'mucho', 'años', 'días', 'meses', 'sol', 'viento', 'rato'].includes(sig) || ['me', 'te', 'se', 'lo', 'la', 'le', 'nos', 'yo', 'él', 'ella', 'no', 'que'].includes(ant) && !['el', 'la', 'los', 'las', 'allá', 'acá', 'arriba', 'abajo', 'adelante', 'atrás', 'mi', 'tu', 'su', 'un', 'una', 'donde', 'ti', 'mí'].includes(sig))) pon(i, 'hacía');
          }
        }
      }
    }
  }

  _nombres(items, cambia) {
    const lex = this.lex;
    const TRATO = ['hola', 'gracias', 'adiós', 'oye', 'querido', 'querida', 'estimado', 'estimada', 'señor', 'señora', 'señorita', 'don', 'doña', 'doctor', 'doctora', 'profesor', 'profesora', 'tío', 'tía', 'san', 'chao', 'hey'];
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; if (it.x || it.fijo) continue;
      const w = minus(it.w); if (w.length < 3) continue;
      if (it.w !== w && i > 0 && !/[.!?…]/.test(items[i - 1].post) && !items[i - 1].nl) continue;   // ya lleva mayúsculas puestas por el usuario
      const n = lex.nombreInfo(w); if (!n) continue;
      const comun = lex.directa(w);
      const ant = i > 0 && !items[i - 1].x ? minus(items[i - 1].w) : '';
      const trato = TRATO.includes(ant) || (i > 0 && items[i - 1].w !== ant && !!lex.nombre(ant) && !lex.directa(ant));
      let poner = false;
      if (n.seguro) poner = true;
      else if (comun) poner = trato && comun.f <= 6 && !['señor', 'señora', 'don', 'doña'].includes(w);
      else {
        // sin tilde puede ser una palabra corriente: «dias» es «días», no el apellido
        const corriente = variantesDeTilde(w).some((v) => v !== w && (lex.directa(v) || { f: 0 }).f >= 4);
        poner = trato || !corriente;
      }
      if (!poner || it.w === n.forma) continue;
      cambia('nombre', it.w, n.forma); it.w = n.forma;
    }
  }
}

const SIN_REGLA_GENERAL = new Set(['el', 'tu', 'mi', 'si', 'se', 'de', 'te', 'aun', 'mas', 'esta', 'estas', 'este', 'estos', 'que', 'como', 'cuando', 'donde', 'quien', 'quienes', 'cual', 'cuales',
  'cuanto', 'cuanta', 'cuantos', 'cuantas', 'porque', 'solo', 'sola', 'papa', 'mama', 'hacia', 'aquel', 'aquella', 'ese', 'esa', 'eso', 'esto', 'bebe', 'ira', 'carne', 'sabana', 'secretaria', 'rey', 'pie']);

// ---------- órdenes dictadas («coma», «punto») ----------
function ordenesDictadas(items) {
  const L = (i) => (items[i] && !items[i].x ? minus(items[i].w) : '');
  const sal = [];
  const NO_ANTES_PUNTO = new Set(['el', 'un', 'al', 'del', 'este', 'ese', 'aquel', 'mi', 'tu', 'su', 'cada', 'a', 'en', 'de', 'por', 'hasta', 'desde', 'primer', 'segundo', 'otro', 'algún', 'ningún', 'qué', 'mismo', 'buen', 'gran', 'cierto', 'tal', 'último', 'único', 'cuyo', 'ese', 'tercer', 'cuarto', 'y', 'con', 'sin', 'sobre', 'como']);
  const NO_ANTES_COMA = new Set(['en', 'el', 'un', 'de', 'que', 'no', 'se', 'me', 'te', 'le', 'lo', 'la', 'nos', 'y', 'ni', 'usted', 'él', 'ella', 'quien', 'nunca', 'siempre', 'ya', 'cuando', 'aunque', 'ojalá', 'del', 'al', 'estado', 'su', 'mi', 'tu', 'una']);
  let abrir = '';
  const pone = (s, nl = 0) => { const p = sal[sal.length - 1]; if (p) { if (!p.post.endsWith(s)) p.post += s; p.nl = Math.max(p.nl, nl); } };
  for (let i = 0; i < items.length; i++) {
    const w = L(i), s1 = L(i + 1), s2 = L(i + 2), s3 = L(i + 3);
    const ant = sal.length ? (sal[sal.length - 1].x ? '' : minus(sal[sal.length - 1].w)) : '';
    if (!w || items[i].fijo) { if (abrir) { items[i].pre = abrir + items[i].pre; abrir = ''; } sal.push(items[i]); continue; }
    const hay = sal.length > 0;
    if (w === 'punto' && s1 === 'y' && (s2 === 'aparte' || s2 === 'a' && s3 === 'parte') && hay) { pone('.', 2); i += s2 === 'aparte' ? 2 : 3; continue; }
    if (w === 'punto' && s1 === 'y' && s2 === 'seguido' && hay) { pone('.'); i += 2; continue; }
    if (w === 'punto' && s1 === 'y' && s2 === 'coma' && hay) { pone(';'); i += 2; continue; }
    if (w === 'dos' && s1 === 'puntos' && hay && !['los', 'las', 'de', 'con', 'por', 'otros', 'esos', 'estos', 'tengo', 'tiene', 'son', 'hay'].includes(ant)) { pone(':'); i += 1; continue; }
    if (w === 'puntos' && s1 === 'suspensivos' && hay) { pone('...'); i += 1; continue; }
    if ((w === 'nueva' && (s1 === 'línea' || s1 === 'linea')) || (w === 'salto' && s1 === 'de' && (s2 === 'línea' || s2 === 'linea')) || (w === 'nuevo' && (s1 === 'párrafo' || s1 === 'parrafo'))) { if (hay) { const p = sal[sal.length - 1]; p.nl = Math.max(p.nl, w === 'nuevo' ? 2 : 1); } i += w === 'salto' ? 2 : 1; continue; }
    if ((w === 'abre' || w === 'abrir') && (s1 === 'interrogación' || s1 === 'interrogacion' || s1 === 'pregunta')) { abrir += '¿'; i += 1; continue; }
    if ((w === 'abre' || w === 'abrir') && (s1 === 'exclamación' || s1 === 'exclamacion' || s1 === 'admiración')) { abrir += '¡'; i += 1; continue; }
    if ((w === 'cierra' || w === 'cerrar') && (s1 === 'interrogación' || s1 === 'interrogacion' || s1 === 'pregunta') && hay) { pone('?'); i += 1; continue; }
    if ((w === 'cierra' || w === 'cerrar') && (s1 === 'exclamación' || s1 === 'exclamacion' || s1 === 'admiración') && hay) { pone('!'); i += 1; continue; }
    if (w === 'signo' && s1 === 'de' && ['interrogación', 'interrogacion', 'pregunta'].includes(s2) && hay) { pone('?'); i += 2; continue; }
    if (w === 'signo' && s1 === 'de' && ['exclamación', 'exclamacion', 'admiración', 'admiracion'].includes(s2) && hay) { pone('!'); i += 2; continue; }
    if (w === 'coma' && hay && !NO_ANTES_COMA.has(ant) && !/[,.;:!?]$/.test(sal[sal.length - 1].post)) { pone(','); continue; }
    if (w === 'punto' && hay && !NO_ANTES_PUNTO.has(ant) && !['de', 'en', 'final', 'débil', 'fuerte', 'muerto', 'limpio', 'clave', 'medio', 'com', 'es', 'net', 'org'].includes(s1) && !/[.!?]$/.test(sal[sal.length - 1].post)) { pone('.'); continue; }
    if (abrir) { items[i].pre = abrir + items[i].pre; abrir = ''; }
    sal.push(items[i]);
  }
  return sal;
}

// ---------- lista de cambios para enseñar ----------
function contar(s, re) { const m = s.match(re); return m ? m.length : 0; }
function resumir(reg, original, final) {
  const cambios = [];
  const visto = new Set();
  for (const r of reg) {
    const k = r.tipo + '|' + minus(r.de) + '|' + minus(r.a); if (visto.has(k)) continue; visto.add(k);
    cambios.push(r);
  }
  // puntuación y mayúsculas: en resumen
  const p = [];
  const dif = (re, uno, varios) => { const n = contar(final, re) - contar(original, re); if (n > 0) p.push(n === 1 ? '1 ' + uno : n + ' ' + varios); };
  dif(/,/g, 'coma', 'comas'); dif(/\.(?!\.)/g, 'punto', 'puntos'); dif(/\?/g, 'pregunta', 'preguntas'); dif(/!/g, 'exclamación', 'exclamaciones'); dif(/[;:]/g, 'signo más', 'signos más');
  const may = contarMayusculas(original, final);
  if (may > 0) p.push(may === 1 ? '1 mayúscula' : may + ' mayúsculas');
  if (p.length) cambios.push({ tipo: 'puntuacion', de: '', a: p.join(', ') });
  return cambios;
}
function contarMayusculas(a, b) {
  const pa = a.split(/\s+/), pb = b.split(/\s+/); let n = 0;
  const limpia = (s) => s.replace(/^[¿¡("'«]+/, '');
  if (pa.length === pb.length) { for (let i = 0; i < pa.length; i++) { const x = limpia(pa[i]), y = limpia(pb[i]); if (x && y && x[0] !== y[0] && minus(x[0]) === minus(y[0]) && y[0] !== minus(y[0])) n++; } return n; }
  return Math.max(0, contar(b, /(^|[\s¿¡])[A-ZÁÉÍÓÚÑ]/g) - contar(a, /(^|[\s¿¡])[A-ZÁÉÍÓÚÑ]/g));
}

/** Frase corta que describe un cambio, para leerla. */
export function describir(c) {
  switch (c.tipo) {
    case 'memoria': return 'Por memoria: ' + c.de + ', cambiado por ' + c.a;
    case 'quitar': return 'Quitado: ' + c.de;
    case 'repetir': return 'Repetido, quitado: ' + c.de;
    case 'tilde': return 'Tilde: ' + c.de + ', cambiado por ' + (c.de === minus(c.de) ? minus(c.a[0]) + c.a.slice(1) : c.a);
    case 'nombre': return 'Nombre propio: ' + c.a;
    case 'puntuacion': return 'Puntuación: ' + c.a;
    default: return c.de + ', cambiado por ' + (c.de === minus(c.de) && c.tipo !== 'memoria' ? minus(c.a[0]) + c.a.slice(1) : c.a);
  }
}

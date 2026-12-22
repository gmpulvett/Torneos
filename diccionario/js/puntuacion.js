// PUNTUACIÓN por reglas: puntos, comas, preguntas, exclamaciones y mayúsculas.
// No añade ni quita palabras. Respeta la puntuación que ya puso el usuario y completa la que falta.
import { minus, capitalizar, empiezaMayuscula, sinAcentos } from './texto.js';
import { DET, PREP, CLIT, SUJETO, SUBORD, COORD } from './analisis.js';

/** Formas de puntuar. «Pulir de nuevo» va pasando de una a otra. */
export const PERFILES = [
  { nombre: 'normal' },
  { nombre: 'frases cortas', corta: true },
  { nombre: 'frases largas', larga: true },
  { nombre: 'expresiva', expresiva: true },
  { nombre: 'sin punto final', sinFinal: true },
  { nombre: 'más preguntas', preguntas: true },
  { nombre: 'cortas y expresiva', corta: true, expresiva: true },
  { nombre: 'largas, sin punto final', larga: true, sinFinal: true },
];

const TERM = /[.!?…]/;
const SALUDO1 = new Set(['hola', 'buenas', 'hey', 'ey', 'oye', 'oiga', 'disculpa', 'disculpe', 'perdona', 'perdone', 'perdón', 'adiós', 'chao', 'chau', 'aló', 'holis', 'holaa']);
const VOCATIVO = new Set(['amigo', 'amiga', 'amigos', 'amor', 'mamá', 'papá', 'mami', 'papi', 'hermano', 'hermana', 'profe', 'profesor', 'profesora', 'señor', 'señora', 'chicos', 'chicas', 'familia', 'cariño',
  'jefe', 'jefa', 'doctor', 'doctora', 'tío', 'tía', 'abuela', 'abuelo', 'hijo', 'hija', 'equipo', 'gente', 'todos', 'compañeros', 'maestro', 'maestra', 'vecino', 'vecina', 'primo', 'prima', 'guapa', 'guapo', 'mijo', 'mija', 'pana', 'chamo', 'chama', 'bro', 'tocayo']);
const INTERR = { que: 'qué', qué: 'qué', como: 'cómo', cómo: 'cómo', cuando: 'cuándo', cuándo: 'cuándo', donde: 'dónde', dónde: 'dónde', adonde: 'adónde', adónde: 'adónde', quien: 'quién', quién: 'quién', quienes: 'quiénes', quiénes: 'quiénes',
  cual: 'cuál', cuál: 'cuál', cuales: 'cuáles', cuáles: 'cuáles', cuanto: 'cuánto', cuánto: 'cuánto', cuanta: 'cuánta', cuánta: 'cuánta', cuantos: 'cuántos', cuántos: 'cuántos', cuantas: 'cuántas', cuántas: 'cuántas' };
const CON_TILDE = new Set(['qué', 'cómo', 'cuándo', 'dónde', 'adónde', 'quién', 'quiénes', 'cuál', 'cuáles', 'cuánto', 'cuánta', 'cuántos', 'cuántas']);
// Tras la palabra interrogativa sin tilde, lo que hace pensar en una pregunta de verdad.
const TRAS = {
  como: /^(estás|estas|está|esta|están|estan|andas|anda|sigues|sigue|seguimos|amaneciste|amanecieron|amaneció|vas|va|van|fue|así|es eso|es que|se (dice|escribe|llama|hace|llega|usa|pronuncia)|te (va|fue|llamas|sientes|encuentras|parece|quedó|ha ido|trata)|le (va|fue)|les (va|fue)|hago|hacemos|puedo|podemos|llego|quedamos|lo (hago|hiciste|sabes|ves)|que no|vamos|voy|ha ido|han estado|has estado)(?![a-záéíóúüñ])/,
  que: /^(tal|haces|hacen|hacemos|hago|pasa|pasó|paso|hora|día|dia|quieres|quiere|dices|dice|dijo|te (parece|pasa|pasó|dijo|gusta|trae)|le (pasa|pasó|dijo)|opinas|piensas|necesitas|significa|es eso|es esto|vas a|van a|vamos a|tienes|hiciste|comiste|edad|precio|más|hay de|me (dices|cuentas|recomiendas)|planes|prefieres|te pasa|quiere decir|sucede|sucedió|ocurre|estás haciendo|andas haciendo|novedades)(?![a-záéíóúüñ])/,
  donde: /^(estás|estas|está|esta|están|vives|vive|queda|quedamos|nos vemos|andas|es|lo|la|te|puedo|hay|fue|trabajas|estaban|estabas)(?![a-záéíóúüñ])/,
  adonde: /^(vas|van|vamos|fue|fuiste)(?![a-záéíóúüñ])/,
  cuando: /^(vienes|viene|vuelves|vuelve|llegas|llega|nos vemos|es|puedes|podemos|empieza|termina|sale|salen|te|vas|van|quedamos|fue|sería|será|regresas|pasas|vas a|lo)(?![a-záéíóúüñ])/,
  quien: /^(es|eres|era|fue|viene|va|te|lo|quiere|sabe|tiene|puede|dijo|ganó|está|habla|llama|llamó)(?![a-záéíóúüñ])/,
  quienes: /^(son|van|vienen|eran|fueron|están)(?![a-záéíóúüñ])/,
  cual: /^(es|era|fue|prefieres|quieres|te|sería|será)(?![a-záéíóúüñ])/, cuales: /^(son|eran|prefieres|quieres)(?![a-záéíóúüñ])/,
  cuanto: /^(cuesta|vale|es|son|tiempo|falta|tarda|te|hay|cobras|pesa|mide|dinero|queda|debo|sería|pagaste)(?![a-záéíóúüñ])/, cuanta: /^(gente|plata|agua|comida|falta)(?![a-záéíóúüñ])/,
  cuantos: /^(años|son|hay|quedan|días|somos|vienen|faltan|quieres)(?![a-záéíóúüñ])/, cuantas: /^(son|hay|quedan|veces|horas|personas|faltan|quieres)(?![a-záéíóúüñ])/,
};
const INDIRECTA = new Set(['sé', 'se', 'sabes', 'sabe', 'saben', 'sabemos', 'dime', 'dile', 'pregunta', 'pregúntale', 'explícame', 'cuéntame', 'mira', 'adivina', 'imagina', 'averigua', 'pregunto', 'preguntó',
  'ver', 'entiendo', 'entiendes', 'recuerdo', 'recuerdas', 'importa', 'según', 'depende', 'idea', 'vi', 'viste', 'fíjate', 'dijo', 'dije', 'saber', 'decir', 'explicar', 'de', 'sobre', 'lo', 'igual', 'tal', 'tan', 'así', 'tanto']);
const SI_NO = [
  /^(me |nos |te |le )?(puedes|podrías|podrás|podría|pueden|podrían|podemos|podríamos) /,
  /^(quieres|quieren|queréis) (que|un|una|algo|más|venir|ir|salir|comer|tomar|ver|hablar|jugar|hacer|pasar|quedar|saber|probar|ayuda)(?![a-záéíóúüñ])/,
  /^(vienes|vienen|venís)(?![a-záéíóúüñ])/, /^(vas|van) a [a-záéíóúñ]+(ar|er|ir|arte|erte|irte|arme|arlo)(?![a-záéíóúüñ])/,
  /^(tienes|tiene|tienen) (hora|tiempo|un|una|algún|alguna|algo|planes|hambre|sed|frío|calor|sueño|clase|clases|libre|dinero|cambio|idea|el|la|mi|los|las|whatsapp|carro|ganas)(?![a-záéíóúüñ])/,
  /^(estás|estas) (bien|ahí|en|libre|ocupado|ocupada|despierto|despierta|listo|lista|seguro|segura|mejor|con|aquí|por|disponible|ya)(?![a-záéíóúüñ])/,
  /^(sabes|sabe|saben) (si|qué|que|cómo|como|cuándo|cuando|dónde|donde|quién|quien|cuál|cuánto|algo|de)(?![a-záéíóúüñ])/,
  /^(te|le|les|os) (parece|importa|molesta|gusta|gustó|gustaría|apetece|acuerdas|llegó|sirve|viene bien|queda bien|provoca|animas)(?![a-záéíóúüñ])/,
  /^(me|nos) (ayudas|avisas|dices|explicas|prestas|pasas|llamas|escuchas|oyes|entiendes|haces el favor|recuerdas|acompañas|esperas|oíste|escuchaste|entendiste|copias)(?![a-záéíóúüñ])/,
  /^hay (alguien|algún|alguna|algo|noticias|novedades|clase|clases|paso)(?![a-záéíóúüñ])/, /^en serio [a-záéíóúñ]+ /, /^(tú |tu )?(crees|te parece) que /,
  /^(y tú|y tu|y usted|y ustedes|y eso|y entonces|en serio|de verdad|seguro|a qué hora|por qué|por que)( \S+)?( \S+)? $/, /^todo bien( por \S+| contigo| con \S+| en \S+| allá| ahí| amigo| amiga)? $/,
];
const SI_NO_AMPLIA = [/^(ya )?[a-záéíóúñ]+(aste|iste)(?![a-záéíóúüñ])/, /^(nos vemos|quedamos|vamos|salimos|hablamos) /, /^(tienes|eres|estás|sabes|quieres|puedes|vas|necesitas|crees|piensas|vives|trabajas|conoces|entiendes|recuerdas) /];
const EXCLAMA = /^(feliz (cumpleaños|cumple|navidad|año nuevo|año|día|aniversario|viaje|fin de semana|noche)|felicidades|felicitaciones|muchas felicidades|enhorabuena|ánimo|mucho ánimo|suerte|mucha suerte|cuidado|socorro|auxilio|bravo|guau|wow|ojalá( .*)?|(qué|que) (bien|bueno|buena|rico|rica|lindo|linda|bonito|bonita|alegría|pena|lástima|emoción|susto|horror|asco|suerte|maravilla|genial|chévere|fino|bello|bella|hermoso|hermosa|calor|frío|rabia|risa|vergüenza|locura|va|barbaridad|desastre|sorpresa|ganas|día|noche|gusto|alivio|fastidio|pereza|nervios|miedo|dolor|envidia|grande|difícil|fácil|raro|rara|feo|fea|malo|mala|triste|cansancio|sueño|hambre)( .*)?|cuánto tiempo( .*)?|cuanto tiempo( .*)?|dios mío|madre mía|por dios|ay( .*)?|uy( .*)?|uf( .*)?|viva .*|buen provecho|salud|bienvenido|bienvenida|bienvenidos|feliz|felices (fiestas|pascuas))$/;
const EXCLAMA_EXPRESIVA = /^(hola( .*)?|buenos días( .*)?|buenas tardes( .*)?|buenas noches( .*)?|buen día( .*)?|gracias( .*)?|muchas gracias( .*)?|mil gracias( .*)?|genial|excelente|increíble|buenísimo|perfecto|claro que sí|por supuesto|vamos|dale|eso|listo|un abrazo|un beso|besos|abrazos|saludos|nos vemos( .*)?|hasta (luego|mañana|pronto)|adiós|chao|te quiero( .*)?|te amo( .*)?|qué .*)$/;
const INICIO_COMA = ['claro que sí', 'claro que no', 'pues nada', 'pues bien', 'además', 'bueno', 'en fin', 'por cierto', 'mira', 'oye', 'ok', 'vale', 'listo', 'perfecto', 'por favor', 'por supuesto', 'sin embargo', 'por lo tanto', 'por tanto', 'en cambio', 'es decir',
  'por ejemplo', 'de hecho', 'en serio', 'sinceramente', 'honestamente', 'lamentablemente', 'afortunadamente', 'obviamente', 'finalmente', 'primero', 'segundo', 'por último', 'en resumen', 'la verdad',
  'por otro lado', 'por otra parte', 'eso sí', 'ah', 'oh', 'dale', 'tranquilo', 'tranquila', 'nada', 'total', 'igual', 'de todas formas', 'de todos modos', 'en realidad', 'por suerte', 'menos mal', 'claro', 'okey', 'okay'];
const ABRE_CLAUSULA = new Set(['luego', 'después', 'entonces', 'además', 'igual', 'total', 'bueno', 'pues', 'también', 'tampoco', 'así', 'solo', 'sólo', 'solamente']);
const NO_FINAL = new Set([...DET, ...PREP, 'y', 'e', 'o', 'u', 'ni', 'que', 'si', 'pero', 'porque', 'muy', 'tan', 'más', 'menos', 'he', 'ha', 'has', 'han', 'hemos', 'había', 'como', 'cuando', 'donde', 'me', 'te', 'se', 'nos', 'le', 'les', 'lo', 'no', 'es', 'son', 'está', 'están', 'voy', 'vas', 'va', 'vamos', 'van']);
['todos', 'nada', 'todo', 'mucho', 'poco', 'dos', 'tres', 'cuatro', 'cinco'].forEach((x) => NO_FINAL.delete(x));
['estoy', 'estás', 'estamos', 'estaba', 'soy', 'eres', 'somos', 'era', 'fue', 'tengo', 'tiene', 'tienes', 'quiero', 'quieres', 'puedo', 'puedes', 'creo', 'hay', 'sea', 'esté', 'será', 'sería', 'tan', 'mi', 'tu', 'su'].forEach((x) => NO_FINAL.add(x));

export function puntuar(c, op) {
  const it = c.it, P = op.perfil || PERFILES[0], lex = c.lex;
  const L = (i) => c.L(i);
  const n = it.length;
  if (op.todoGrita) return it;

  // ---- 0. modos de repaso («Pulir de nuevo»): olvidar parte de la puntuación que había
  if (op.modo === 'sinComas') it.forEach((x) => { x.post = x.post.replace(/[,;:]/g, ''); });
  if (op.modo === 'desdeCero') it.forEach((x) => { x.post = x.post.replace(/[,;:.…]/g, ''); if (!/[?!]/.test(x.post)) x.pre = x.pre.replace(/[¿¡]/g, ''); });
  const delUsuario = it.map((x) => x.post);
  // pausas del dictado
  if (op.dictado) {
    for (let i = 1; i < n; i++) {
      const p = it[i].pausa || 0, ant = L(i - 1);
      if (!p || it[i - 1].post || !ant || NO_FINAL.has(ant)) continue;
      if (['que', 'de', 'a', 'en', 'con', 'por', 'para', 'y', 'o', 'e', 'u', 'ni', 'si', 'cuando', 'porque', 'donde', 'como', 'mientras'].includes(L(i))) { if (p >= 1600 && !['que', 'de', 'a', 'en', 'con'].includes(L(i))) it[i - 1].post = '.'; continue; }
      if (p >= 1100) it[i - 1].post = '.'; else if (p >= 550 && !COORD.has(L(i))) it[i - 1].post = ',';
    }
  }
  const esTerm = (i) => TERM.test(it[i].post) || it[i].nl > 0;
  const frases = () => { const r = []; let a = 0; for (let i = 0; i < n; i++) if (i === n - 1 || esTerm(i)) { r.push([a, i]); a = i + 1; } return r; };
  const textoDe = (a, b) => { let s = []; for (let i = a; i <= b; i++) s.push(it[i].x ? '§' : minus(it[i].w)); return s.join(' '); };
  const esVocativo = (i) => !!L(i) && (VOCATIVO.has(L(i)) || (c.esPropio(i) && !!lex.nombre(L(i))) || (!!lex.nombre(L(i)) && empiezaMayuscula(it[i].w) && (!lex.directa(L(i)) || (lex.nombreInfo(L(i)) || {}).seguro)));
  const es1a = (i) => c.esVerbo(i) && /(o|é|í|oy)$/.test(L(i));

  const LEMAS_IND = new Set(['saber', 'preguntar', 'decir', 'explicar', 'contar', 'ver', 'entender', 'recordar', 'imaginar', 'averiguar', 'adivinar', 'mirar', 'consultar', 'confirmar', 'avisar', 'comentar', 'informar', 'indicar', 'enseñar', 'mostrar', 'olvidar', 'descubrir', 'comprobar', 'importar', 'depender']);
  const indirecta = (i) => { const w = L(i); if (!w) return false; if (INDIRECTA.has(w)) return true; return lex.lemas(w, 'vigp').some((l) => LEMAS_IND.has(l)); };
  const FORMULA = /^(muchas gracias|mil gracias|muchísimas gracias|gracias|saludos|un saludo|un abrazo|un beso|besos|abrazos|felicidades|de acuerdo|todo bien|muy bien|buenas noches|buenos días|buenas tardes|hasta luego|hasta mañana|hasta pronto|feliz día|feliz noche|bendiciones|cuídate|cuídense)( |$)/;
  const DESEO = /^que (descanses|tengas|te vaya|estés|pases|duermas|te mejores|te diviertas|disfrutes|dios|les vaya|la pases|lo pases|sigas)( |$)/;
  const imperativo = (i) => { const d = c.d(i); return (!!d && !!d.clitico && d.tags[0].t === 'v') || ['ven', 'mira', 'oye', 'dime', 'espera', 'escucha', 'recuerda', 'avisa', 'llama', 'toma', 'pasa', 'cuida', 'dile', 'hazlo', 'dale', 'vente', 'anda', 'pregunta', 'escribe', 'manda', 'trae', 'compra'].includes(L(i)); };

  /** ¿Empieza una pregunta en i? Devuelve cuántas palabras ocupa la parte interrogativa (0 = no). */
  const inicioPregunta = (i, fin, estricta) => {
    let k = i; const w0 = L(k);
    if (!w0) return 0;
    if (w0 === 'por' && i + 1 <= fin && (L(i + 1) === 'qué' || (L(i + 1) === 'que' && !estricta))) return 2;
    if (PREP.has(w0) && INTERR[L(k + 1)] && k + 1 <= fin) k++;
    else if (w0 === 'y' && INTERR[L(k + 1)] && k + 1 <= fin && !estricta) k++;
    else if (w0 === 'y' && ['tu', 'tú', 'usted', 'ustedes', 'él', 'ella', 'eso', 'ellos', 'nosotros', 'vos'].includes(L(k + 1)) && INTERR[L(k + 2)] && k + 2 <= fin && !estricta) k += 2;
    const w = L(k);
    if (!INTERR[w]) {
      if (w0 === 'por' && L(i + 1) === 'que' && i + 1 <= fin) return 2;
      return 0;
    }
    if (CON_TILDE.has(w)) {
      // «qué bueno» es exclamación, no pregunta
      if (w === 'qué' && EXCLAMA.test(textoDe(k, Math.min(fin, k + 1)))) return 0;
      return k - i + 1;
    }
    const resto = textoDe(k + 1, Math.min(fin, k + 4));
    const base = sinAcentos(w);
    if (k > i && PREP.has(w0)) {
      // «a qué hora», «de dónde eres», «con quién vas»: con preposición delante casi siempre es pregunta si sigue un verbo o un sustantivo de hora
      if (base === 'que' && !/^(hora|horas|día|dia|precio|te|se|edad|sitio|lugar|parte|altura|distancia|vas|vienes|esperas|juegas|te dedicas|se debe|viene|hora es)(?![a-záéíóúüñ])/.test(resto)) return 0;
      if (base !== 'que' && !(c.esVerbo(k + 1) || CLIT.has(L(k + 1)))) return 0;
      return k - i + 1;
    }
    if (TRAS[base] && TRAS[base].test(resto)) {
      if (base === 'que' && EXCLAMA.test('que ' + resto.split(' ')[0])) return 0;
      // a mitad de frase, «que» sin tilde casi siempre es la conjunción («pienso que tienes razón»)
      if (estricta && base === 'que' && !/^(tal|hora|haces|hacen|pasó|pasa|te parece|opinas|piensas|dices|día|dia|planes|novedades)(?![a-záéíóúüñ])/.test(resto)) return 0;
      if (estricta && (c.esVerbo(i - 1) || c.esInf(i - 1)) && !indirecta(i - 1)) return 0;
      return k - i + 1;
    }
    return 0;
  };
  const siNo = (a, fin) => {
    const t = textoDe(a, Math.min(fin, a + 5)) + ' ';
    if (SI_NO.some((r) => r.test(t))) return true;
    if (P.preguntas && SI_NO_AMPLIA.some((r) => r.test(t))) return true;
    return false;
  };

  // ---- 1. saludos y vocativos al principio
  for (const [a, b] of frases()) saludo(a, b);
  function saludo(a, b) {
    if (it[a].x) return;
    const w = L(a), w2 = L(a + 1);
    let fin = -1;                                           // última palabra del saludo
    const DISCULPA = ['oye', 'oiga', 'disculpa', 'disculpe', 'perdona', 'perdone', 'perdón', 'mira'];
    if ((w === 'buenos' && ['días', 'dias'].includes(w2)) || (w === 'buenas' && ['tardes', 'noches'].includes(w2)) || (w === 'buen' && ['día', 'dia'].includes(w2))) fin = a + 1;
    else if (SALUDO1.has(w) || (w === 'mira' && esVocativo(a + 1))) {
      fin = a;
      // «perdona la tardanza», «disculpa que te moleste»: ahí es un verbo con su complemento
      if (DISCULPA.includes(w) && (DET.has(w2) || PREP.has(w2) || ['que', 'si', 'por', 'pero', 'y'].includes(w2)) && !esVocativo(a + 1) && !(inicioPregunta(a + 1, b) > 0)) fin = -1;
    }
    else if ((w === 'querido' || w === 'querida' || w === 'estimado' || w === 'estimada') && a + 1 <= b) { fin = a; }
    if (fin < 0) {
      const m = /^(feliz cumpleaños|feliz cumple|feliz navidad|feliz año nuevo|feliz año|feliz aniversario|muchas felicidades|felicidades|felicitaciones|enhorabuena|feliz día|feliz dia|feliz noche|feliz tarde|feliz viaje|feliz fin de semana)( |$)/.exec(textoDe(a, Math.min(b, a + 2)) + ' ');
      if (m) {
        let u = a + m[1].split(' ').length - 1;
        if (u < b && !it[u].post && L(u + 1) !== 'de' && L(u + 1) !== 'del') {
          let v = u;
          if (esVocativo(u + 1) && !DET.has(L(u + 1))) { it[u].post = ','; v = u + 1; }
          if (v === u && ['mi', 'mis'].includes(L(u + 1)) && u + 2 <= b && (VOCATIVO.has(L(u + 2)) || ['vida', 'cielo', 'rey', 'reina', 'niña', 'niño', 'corazón'].includes(L(u + 2)))) { it[u].post = ','; v = u + 2; }
          if (v < b && (L(v + 1) === 'que' || v > u || c.esVerbo(v + 1) || CLIT.has(L(v + 1)) || L(v + 1) === 'espero')) { it[a].pre += '¡'; it[v].post = '!'; }
          else if (v > u) it[u].post = ',';
        }
        return;
      }
    }
    if (fin < 0 || fin > b) { vocativoInicial(a, b); return; }
    if (w === 'buenas' && fin === a && (c.esNominal(a + 1) && !['tardes', 'noches'].includes(w2)) && !esVocativo(a + 1)) return;      // «buenas noticias»
    let k = fin;
    // saludos encadenados: «hola buenas tardes»
    while (k < b && !it[k].post) {
      const x = L(k + 1), y = L(k + 2);
      if ((x === 'buenos' && ['días', 'dias'].includes(y)) || (x === 'buenas' && ['tardes', 'noches'].includes(y)) || (x === 'buen' && ['día', 'dia'].includes(y))) { if (!['querido', 'querida', 'estimado', 'estimada'].includes(w)) it[k].post = ','; k += 2; }
      else if (x === 'buenas' && SALUDO1.has(w) && (k + 1 === b || it[k + 1].post)) { it[k].post = ','; k += 1; }
      else break;
    }
    // vocativo: «hola Juan», «hola mi amor»
    let v = k;
    if (v < b && !it[v].post) {
      let j = v + 1;
      if (['mi', 'mis'].includes(L(j)) && j <= b - 1 && (VOCATIVO.has(L(j + 1)) || ['vida', 'cielo', 'rey', 'reina', 'niña', 'niño', 'gente', 'querido', 'querida', 'estimado', 'corazón', 'bebé'].includes(L(j + 1)))) j++;
      if (esVocativo(j) || (empiezaMayuscula(it[j].w) && !it[j].x && !lex.directa(L(j))) || j > v + 1 || ((w === 'querido' || w === 'querida' || w === 'estimado' || w === 'estimada') && c.esNominal(j))) {
        while (j < b && !it[j].post && c.esPropio(j + 1) && lex.nombre(L(j + 1)) && !c.esVerbo(j + 1)) j++;   // nombre y apellido
        if (!['querido', 'querida', 'estimado', 'estimada'].includes(w)) it[v].post = ',';
        v = j;
      }
    }
    if (v >= b || it[v].post) return;
    // lo que sigue al saludo
    const sigPreg = inicioPregunta(v + 1, b) > 0 || siNo(v + 1, b);
    if (DISCULPA.includes(w)) { it[v].post = ','; return; }
    if (['querido', 'querida', 'estimado', 'estimada'].includes(w)) it[v].post = ':';
    else if (P.expresiva) it[v].post = '!';
    else if (P.larga) it[v].post = ',';
    else if (v === a && !P.corta) it[v].post = ',';                               // «Hola, soy Daniel», «Hola, ¿cómo estás?»
    else it[v].post = '.';
    void sigPreg;
  }
  function vocativoInicial(a, b) {
    // «Juan, ¿cómo estás?», «mamá, ya llegué»
    if (a >= b || it[a].post) return;
    if (!esVocativo(a)) {
      // «rosa cómo estás»: una palabra corriente que también es nombre, seguida de una pregunta
      const n = lex.nombreInfo(L(a));
      if (!n || !(inicioPregunta(a + 1, b) > 0 || siNo(a + 1, b)) || DET.has(L(a)) || L(a).length < 3 || c.esVerbo(a) || c.tiene(a, 'or')) return;
      if (!it[a].fijo) it[a].w = n.forma;
    }
    if (DET.has(L(a)) || PREP.has(L(a))) return;
    let j = a; if (c.esPropio(a) && c.esPropio(a + 1) && lex.nombre(L(a + 1)) && !c.esVerbo(a + 1) && a + 1 < b) j = a + 1;
    const s = j + 1, w = L(s), w2 = L(s + 1);
    const imperativo = () => { const d = c.d(s); return (!!d && d.clitico && d.tags[0].t === 'v') || ['ven', 'mira', 'oye', 'dime', 'espera', 'escucha', 'perdona', 'disculpa', 'recuerda', 'avisa', 'llama', 'toma', 'pasa', 'cuida'].includes(w); };
    if (inicioPregunta(s, b) > 0 || siNo(s, b) || c.es2a(s) || imperativo() || ['gracias', 'por', 'feliz', 'felicidades', 'perdón', 'buenos', 'buenas', 'hola'].includes(w)
      || ((CLIT.has(w) || w === 'ya' || w === 'no') && es1a(s + 1)) || (w === 'ya' && c.esVerbo(s + 1) && /(é|í|amos|imos)$/.test(w2))) it[j].post = ',';
  }

  // ---- 2. cortes entre oraciones (solo donde el usuario no puso signos)
  for (const [a, b] of frases()) {
    // las comas (y los dos puntos) que puso el usuario se respetan: cada trozo entre ellas se mira por separado
    let ini = a;
    for (let i = a; i <= b; i++) {
      if (i === b || (delUsuario[i] && /[,;:]/.test(delUsuario[i]))) {
        if (i - ini >= 1) { const abierta = clausulas(ini, i, b); if (abierta && i < b && /,/.test(it[i].post) && !/[?]/.test(it[b].post) && !it.slice(a, b + 1).some((x) => x.pre.includes('¿'))) it[i].post = it[i].post.replace(/,/, '?'); }
        ini = i + 1;
      }
    }
  }
  function grupoVerbal(i, a) {
    // retrocede sobre pronombres, «no» y el sujeto que van delante del verbo
    let k = i;
    while (k - 1 >= a && !it[k - 1].post && (CLIT.has(L(k - 1)) && !(DET.has(L(k - 1)) && k - 2 >= a && PREP.has(L(k - 2))) || ['no', 'ya', 'nunca', 'siempre', 'casi', 'tampoco', 'también', 'aún', 'todavía'].includes(L(k - 1)))) k--;
    if (k - 1 >= a && !it[k - 1].post) {
      const p = L(k - 1);
      if (SUJETO.has(p) && p !== 'quien') k--;
      else if (c.esPropio(k - 1) && !PREP.has(L(k - 2)) && !(k - 2 >= a && c.esVerbo(k - 2))) { k--; while (k - 1 >= a && !it[k - 1].post && c.esPropio(k - 1)) k--; }
      else if (c.esNominal(k - 1) && !c.esVerbo(k - 1)) {
        // determinante + (adjetivo) + nombre, si no es el complemento del verbo anterior
        let j = k - 1; if (j - 1 >= a && c.esNominal(j - 1) && !DET.has(L(j - 1)) && !it[j - 1].post && j - 2 >= a && DET.has(L(j - 2))) j--;
        if (j - 1 >= a && DET.has(L(j - 1)) && !it[j - 1].post) {
          const d = j - 1, antes = d - 1;
          if (antes < a) { /* principio: ya es el inicio */ }
          else if (!it[antes].post && !PREP.has(L(antes)) && !c.esVerbo(antes) && !COORD.has(L(antes)) && !SUBORD.has(L(antes)) && !c.esInf(antes)) k = d;
        }
      }
    }
    while (k - 1 >= a && !it[k - 1].post && ABRE_CLAUSULA.has(L(k - 1)) && k - 1 > a) k--;
    if (L(k) === 'así' && k - 1 >= a && L(k - 1) === 'aun' && !it[k - 1].post) k--;
    if (k - 2 >= a && !it[k - 1].post && !it[k - 2].post && ['por eso', 'así que', 'al final', 'de repente', 'por cierto', 'en fin', 'sin embargo', 'y entonces'].includes(L(k - 2) + ' ' + L(k - 1))) k -= 2;
    return k;
  }
  function clausulas(a, b, finReal = b) {
    let ini = a, principal = false, sub = false, iniSub = false, subVisto = false, pregunta = false, formula = false, midSub = -1, midVisto = false, gracia = -1, hayIndirecta = false, trasPero = false, subCaduca = -1;
    const arranca = (k) => {
      ini = k; principal = false; sub = false; iniSub = false; subVisto = false; pregunta = false; formula = false; midSub = -1; midVisto = false; gracia = -1; hayIndirecta = false; trasPero = false; subCaduca = -1;
      const q = inicioPregunta(k, b);
      if (q > 0) { pregunta = true; it[k].qIni = true; gracia = k + q + 1; return k + q - 1; }
      if (siNo(k, finReal)) { pregunta = true; it[k].qIni = true; gracia = k + 2; return k - 1; }
      const w = L(k), t = textoDe(k, Math.min(b, k + 2)) + ' ';
      if (FORMULA.test(t) && !(/^gracias a /.test(t))) { principal = true; formula = true; return k - 1; }
      if (/^a ver (si|qué|que|cuándo|cuando|cómo|como|dónde|donde) /.test(t)) { principal = true; sub = true; return k + 2; }
      if (/^ojalá /.test(t)) { principal = true; sub = true; return k; }
      if (['si', 'cuando', 'aunque', 'como', 'mientras', 'apenas', 'porque'].includes(w) || (w === 'en' && L(k + 1) === 'cuanto')) { iniSub = true; sub = true; return k; }
      return k - 1;
    };
    let i = arranca(a) + 1;
    for (; i <= b; i++) {
      const w = L(i); if (!w) continue;
      // coma ya puesta por las reglas o por una pausa del dictado: ahí empieza otra parte
      if (i > a && i > ini && it[i - 1].post === ',' && !delUsuario[i - 1]) {
        const habiaOracion = principal && i - ini >= 3, eraPregunta = pregunta && principal;
        const sal = arranca(i);
        if (eraPregunta || (pregunta && habiaOracion) || (habiaOracion && op.dictado && formula)) it[i - 1].post = '.';
        if (sal >= i) { i = sal; continue; }
      }
      const libre = i === 0 || !it[i - 1].post, ant = i > 0 ? L(i - 1) : '';
      // en «¿qué pasó con...?» el verbo va pegado a la palabra interrogativa: pasado ese hueco, la pregunta ya tiene verbo
      if (pregunta && !principal && gracia >= 0 && i > gracia && !sub) principal = true;
      if (indirecta(i) && !pregunta) hayIndirecta = true;
      // tras «cuánto», «dónde»... el verbo va enseguida; si no se reconoce como verbo («cuánto cuesta»), la subordinada se da por cerrada
      if (sub && subCaduca >= 0 && i > subCaduca) { sub = false; subCaduca = -1; }
      // fórmulas sueltas a mitad: «ya llegué todo bien gracias», «... que descanses»
      if (i > ini && principal && libre && !sub) {
        const t = textoDe(i, Math.min(b, i + 2)) + ' ';
        const esF = FORMULA.test(t) && !/^gracias( |$)/.test(t) && !/^(muy bien|buenas noches|buenos días|buenas tardes|feliz)/.test(t) && !['y', 'que', 'muy', 'está', 'es', 'estoy', 'estamos', 'va', 'salió', 'estuvo', 'fue', 'anda', 'sigue', 'con', 'de', 'un', 'las', 'los', 'dar', 'doy', 'mando', 'envío', 'manda', 'mandan', 'te', 'le'].includes(ant) && !PREP.has(ant) && !DET.has(ant);
        const esD = DESEO.test(t) && !c.esVerbo(i - 1) && !['y', 'para', 'espero', 'ojalá', 'quiero', 'deseo'].includes(ant);
        if (esF || esD) { corta(i - 1, P.larga ? ',' : '.'); const sal = arranca(i); if (esD) { sub = true; } i = Math.max(i, sal); continue; }
        // «... a ver si nos vemos», «... ojalá puedas»: empiezan oración
        if (/^(a ver (si|qué|que|cuándo|cuando|cómo|como|dónde|donde)|ojalá|por cierto|en fin|por otro lado|de todos modos|de todas formas|menos mal|en serio \S+ \S+) /.test(textoDe(i, Math.min(b, i + 3)) + ' ') && !['vamos', 'voy', 'vas', 'van', 'va', 'ven', 'y', 'que', 'pero', 'o'].includes(ant) && !PREP.has(ant)) {
          corta(i - 1, P.larga && !/^a ver/.test(t) ? ',' : '.'); const sal = arranca(i); i = Math.max(i, sal); continue;
        }
      }
      // pregunta directa que empieza a mitad («te escribí ayer cómo estás»)
      if (i > ini && principal && !sub && libre) {
        const q = inicioPregunta(i, b, true);
        if (q > 0) {
          if (indirecta(i - 1) || (PREP.has(ant) && i - 2 >= ini && indirecta(i - 2)) || (COORD.has(ant) && hayIndirecta)) {
            // pregunta indirecta («te quería preguntar a qué hora es»): solo la tilde
            let k = i; if (PREP.has(L(k)) && INTERR[L(k + 1)]) k++;
            if (INTERR[L(k)] && !it[k].fijo) it[k].w = INTERR[L(k)];
            sub = true; subCaduca = k + 2; i = k; continue;
          }
          if (!COORD.has(ant) && !PREP.has(ant)) { corta(i - 1, '.'); i = arranca(i); continue; }
          if (COORD.has(ant) && ant !== 'sino' && i - 2 >= ini && !it[i - 2].post) { corta(i - 2, pregunta ? '.' : ','); const sal = arranca(i); ini = i - 1; it[i].qIni = false; it[i - 1].qIni = true; i = Math.max(i, sal); continue; }
        }
      }
      if (SUBORD.has(w) && !(w === 'como' && ['tan', 'tanto', 'así'].includes(ant))) {
        // «tengo que ir», «hay que hacer», «no sé qué hacer»: sin verbo conjugado detrás
        if (c.esInf(i + 1) && !c.esVerbo(i + 1)) { sub = false; continue; }
        if (w === 'que' && ['bien', 'mal', 'sí', 'no', 'igual', 'también', 'tampoco', 'nada', 'pronto', 'así', 'todo'].includes(L(i + 1)) && !c.esVerbo(i + 2) && (!CLIT.has(L(i + 2)) || (es1a(i + 3) && ['bien', 'mal', 'sí', 'igual', 'también', 'tampoco'].includes(L(i + 1))))) { sub = false; continue; }
        if (['si', 'cuando', 'aunque', 'mientras'].includes(w) && principal && libre && !COORD.has(ant) && !PREP.has(ant) && !indirecta(i - 1) && i > ini) { midSub = i; midVisto = false; }
        sub = true; continue;
      }
      if (['pero', 'sino', 'aunque'].includes(w) && i > ini) trasPero = true;
      if (!c.esVerbo(i)) continue;
      if (trasPero) { trasPero = false; if (sub) { sub = false; } if (principal) continue; }
      if (c.esPart(i) && ['he', 'ha', 'has', 'han', 'hemos', 'había', 'habían', 'haya', 'habrá', 'habría', 'hubiera'].includes(ant)) continue;
      if (sub) { sub = false; subCaduca = -1; if (iniSub) subVisto = true; if (midSub >= 0) midVisto = true; continue; }
      const g = grupoVerbal(i, ini);
      const antes = g - 1 >= ini ? L(g - 1) : '';
      const coord = COORD.has(antes) || antes === 'que';
      if (iniSub && subVisto && !principal) {
        if (coord) continue;
        if (g > ini + 1 && !it[g - 1].post) it[g - 1].post = ',';
        principal = true; iniSub = false; continue;
      }
      if (!principal) { principal = true; continue; }
      if (coord || g <= ini) continue;
      if (it[g - 1].post) { ini = g; principal = true; midSub = -1; continue; }
      if (PREP.has(antes) || (DET.has(antes) && !CLIT.has(antes))) continue;
      // «... vamos a la playa si quieres venir avísame»: la condición va con lo que sigue
      if (midSub > ini && midVisto && !it[midSub - 1].post && (imperativo(i) || c.es2a(i) || (['te', 'me', 'nos', 'le', 'lo', 'se'].includes(L(g)) && es1a(i)))) {
        corta(midSub - 1, P.larga ? ',' : '.'); it[g - 1].post = ',';
        ini = midSub; principal = true; midSub = -1; midVisto = false; pregunta = false; continue;
      }
      // oración nueva
      const largo = g - ini;
      let signo;
      if (pregunta) signo = '.';
      else if (inicioPregunta(g, b) > 0 || siNo(g, b)) signo = '.';
      else if (P.corta || formula) signo = '.';
      else if (P.larga) signo = ',';
      else signo = largo >= 5 || ABRE_CLAUSULA.has(L(g)) || ['yo', 'nosotros', 'gracias'].includes(L(g)) ? '.' : ',';
      corta(g - 1, signo);
      if (signo === '.') {
        const sal = arranca(g);
        if (pregunta || iniSub) { i = Math.max(i - 1, sal); if (!pregunta && iniSub) i = g; if (pregunta) i = sal; continue; }
        if (formula) { i = Math.max(i, sal); continue; }
        principal = true;
      } else { ini = g; principal = true; pregunta = false; formula = false; midSub = -1; }
    }
    return pregunta;
  }
  function corta(i, signo) { if (i >= 0 && !it[i].post) it[i].post = signo; }

  // ---- 3. cada frase: preguntas, exclamaciones, comas de palabras fijas, mayúsculas
  const fr = frases();
  fr.forEach(([a, b], nf) => {
    const ultima = nf === fr.length - 1;
    while (a <= b && it[a].x && a < b && !it[a].post && false) a++;
    const txt = textoDe(a, b);
    const cierre = it[b].post;
    const nPal = b - a + 1;
    // -- pregunta
    let qPos = -1;
    for (let k = a; k <= b; k++) if (it[k].qIni) { qPos = k; break; }
    const hayInterr = /\?/.test(cierre);
    const yaAbierta = () => { for (let k = a; k <= b; k++) if (it[k].pre.includes('¿')) return true; return false; };
    if (qPos < 0) {
      // candidatos: principio de la frase o tras una coma
      const puntos = [a]; for (let k = a; k < b; k++) if (/[,;:]/.test(it[k].post)) puntos.push(k + 1);
      for (const k of puntos) {
        let s = k; if (['y', 'pero', 'entonces', 'pues', 'o', 'e'].includes(L(s)) && s < b && k === a) { if (inicioPregunta(s, b) > 0 || siNo(s, b)) { qPos = s; break; } s++; }
        if (inicioPregunta(s, b) > 0 || siNo(s, b)) { qPos = (s > k && ['y', 'o', 'e', 'pero'].includes(L(k))) ? k : s; if (L(k) === 'y' || L(k) === 'o' || L(k) === 'e') qPos = k; break; }
      }
      if (qPos < 0 && hayInterr) { qPos = a; for (let k = b - 1; k >= a; k--) if (/[,;:]/.test(it[k].post) && (inicioPregunta(k + 1, b) > 0 || siNo(k + 1, b) || ['no', 'verdad', 'cierto', 'vale', 'sí', 'eh', 'ok', 'sabes'].includes(L(k + 1)) && k + 1 === b)) { qPos = k + 1; break; } }
    }
    // coletilla: «..., ¿verdad?»
    let coletilla = false;
    const qAntes = qPos;
    if (nPal >= 3 && !/[!?]/.test(cierre) && !it[b - 1].post.includes(';') && !it[b - 1].post) {
      const u = L(b), p = L(b - 1);
      if ((u === 'verdad' || u === 'cierto') && !DET.has(p) && !PREP.has(p) && !['es', 'la', 'una', 'de', 'gran', 'pura', 'en', 'es', 'por'].includes(p) && !it[b - 1].post.includes('.')) { coletilla = true; }
      else if (u === 'no' && c.es2a(a) && !['que', 'todavía', 'aún', 'mejor', 'ya', 'pues', 'o', 'si', 'también', 'claro', 'creo', 'pero', 'porque', 'y', 'cómo', 'como', 'qué', 'no'].includes(p)) coletilla = true;
      else if (u === 'no' && (c.esNominal(b - 1) || c.tiene(b - 1, 'r') || c.esVerbo(b - 1)) && !['que', 'todavía', 'aún', 'mejor', 'yo', 'mí', 'ya', 'pues', 'o', 'si', 'ahora', 'hoy', 'así', 'eso', 'esto', 'aquí', 'también', 'verdad', 'claro', 'creo', 'pero', 'porque', 'y', 'nosotros', 'él', 'ella', 'tú', 'casi', 'cómo', 'como', 'qué', 'mañana', 'ayer', 'nunca', 'siempre', 'digo', 'dije', 'dijo', 'obvio', 'seguro', 'gracias', 'no', 'sí', 'tampoco', 'quizás', 'quizá', 'ojalá', 'espero', 'parece', 'supongo', 'nada', 'nadie'].includes(p) && (c.es2a(a) || c.esVerbo(a) && /(s|n|mos)$/.test(L(a)) || ['es', 'está', 'son', 'están', 'era'].some((v) => txt.split(' ').includes(v)))) coletilla = true;
      if (coletilla) { if (!it[b - 1].post) it[b - 1].post = ','; qPos = b; }
      void qAntes;
    }
    if (qPos >= 0 && (!/!/.test(cierre) || hayInterr)) {
      if (!yaAbierta()) it[qPos].pre = it[qPos].pre.replace(/¡/g, '') + '¿';
      if (!hayInterr) it[b].post = it[b].post.replace(/[.,;:…]+$/, '') + '?';
      // tildes de las palabras interrogativas
      if (!coletilla) {
        let k = qPos; if (['y', 'o', 'e', 'pero'].includes(L(k))) k++;
        if (L(k) === 'tu' && INTERR[L(k + 1)] && !it[k].fijo) it[k].w = 'tú';
        if (['tu', 'tú', 'usted', 'ustedes', 'él', 'ella', 'eso', 'ellos', 'nosotros', 'vos'].includes(L(k)) && INTERR[L(k + 1)]) k++;
        if (PREP.has(L(k)) && INTERR[L(k + 1)]) k++;
        const w = L(k);
        if (w === 'por' && L(k + 1) === 'que' && !it[k + 1].fijo) it[k + 1].w = 'qué';
        else if (w === 'porque' && k === qPos && !it[k].fijo) { it[k].w = empiezaMayuscula(it[k].w) ? 'Por qué' : 'por qué'; }
        else if (INTERR[w] && !it[k].fijo && INTERR[w] !== w) it[k].w = empiezaMayuscula(it[k].w) ? capitalizar(INTERR[w]) : INTERR[w];
      }
    } else if (/!/.test(cierre)) {
      let abierta = false; for (let k = a; k <= b; k++) if (it[k].pre.includes('¡')) abierta = true;
      if (!abierta) it[a].pre += '¡';
    } else if (!/[?!…]/.test(cierre) && !it[a].x) {
      // -- exclamación por fórmula
      let ea = a; const eb = b;
      // «jajaja qué risa», «ay qué rico»: la interjección va delante, con coma
      while (ea < b && /^(a?j[aeiou]j?[jaeiou]*|jaja+|ay|uy|uf|oh|wow|guau|dios)$/.test(L(ea)) && /^(que|qué) /.test(textoDe(ea + 1, b) + ' ') && !it[ea].post) ea++;
      const t2 = textoDe(ea, b);
      if (EXCLAMA.test(t2) || (P.expresiva && EXCLAMA_EXPRESIVA.test(t2) && nPal <= 8)) {
        if (ea > a) { it[ea - 1].post = ','; }
        const interj = ea > a && /^(ay|uy|uf|oh|wow|guau)$/.test(L(a));
        it[interj ? a : ea].pre += '¡'; it[eb].post = it[eb].post.replace(/[.,;:]+$/, '') + '!';
        if (/^que /.test(t2) && !it[ea].fijo) it[ea].w = empiezaMayuscula(it[ea].w) ? 'Qué' : 'qué';
        if (/^cuanto /.test(t2) && !it[ea].fijo) it[ea].w = empiezaMayuscula(it[ea].w) ? 'Cuánto' : 'cuánto';
        // «qué rico esta esto» → está
        for (let k = ea + 1; k <= b; k++) if (L(k) === 'esta' && !it[k].fijo && /^(que|qué) /.test(t2) && !c.tiene(k + 1, 'n')) it[k].w = 'está';
      }
    }
    // -- comas de palabras fijas
    comas(a, b);
    // -- punto final
    if (!TERM.test(it[b].post) && !/[:;]$/.test(it[b].post)) {
      const esUltimaDelTexto = ultima;
      const finDeLinea = it[b].nl > 0;
      if (it[b].x && /[\p{Extended_Pictographic}]|^https?:|^www\.|@/u.test(it[b].w)) { /* tras un emoji o un enlace no se pone punto */ }
      else if (esUltimaDelTexto && P.sinFinal) it[b].post = it[b].post.replace(/,$/, '');
      else if (finDeLinea && nPal <= 3) { /* línea corta: título o lista */ }
      else it[b].post = it[b].post.replace(/,$/, '') + '.';
    }
    // -- mayúscula inicial
    if (!it[a].x && !it[a].fijo) it[a].w = capitalizar(it[a].w);
    else if (it[a].fijo && !it[a].x && it[a].w === minus(it[a].w)) it[a].w = capitalizar(it[a].w);
  });

  function comas(aIni, b) {
    let a = aIni;
    const pc = (i) => { if (i >= aIni && i < b && !it[i].post) it[i].post = ','; };
    // «..., mi amor», «..., mi vida» al final
    if (b - a >= 3 && L(b - 1) === 'mi' && ['amor', 'vida', 'cielo', 'rey', 'reina', 'niña', 'niño', 'corazón', 'bebé', 'querido', 'querida', 'gente'].includes(L(b)) && !it[b - 2].post && !PREP.has(L(b - 2)) && !['es', 'eres', 'de', 'y', 'como', 'que'].includes(L(b - 2))) it[b - 2].post = ',';
    // al principio: «Además, ...», «Bueno, ...» (pueden ir dos seguidas: «Ok, perfecto, ...»)
    let a0 = a;
    for (let vuelta = 0; vuelta < 3; vuelta++) { const antesDe = a0; a = a0;
    if (it[a].pre.includes('¿') || it[a].pre.includes('¡')) break;
    for (const f of INICIO_COMA) {
      const ws = f.split(' '); let ok = true;
      for (let k = 0; k < ws.length; k++) if (L(a + k) !== ws[k]) { ok = false; break; }
      if (!ok) continue;
      const u = a + ws.length - 1, s = L(u + 1);
      if (u >= b) break;
      if (f === 'claro' && (s === 'que' || s === 'está')) break;
      if (f === 'la verdad' && (s === 'es' || s === 'que' || s === 'de')) break;
      if (['bueno', 'primero', 'segundo', 'igual', 'total', 'nada', 'listo', 'perfecto', 'tranquilo', 'tranquila', 'claro'].includes(f) && (c.esNominal(u + 1) && !c.esVerbo(u + 1) && !DET.has(s) && !['yo', 'te', 'me', 'ya', 'no', 'que', 'pues', 'gracias', 'entonces', 'nos', 'le', 'lo', 'se', 'les', 'la'].includes(s) || PREP.has(s) || s === 'que' || s === 'y' || s === 'es' || s === 'para')) break;
      if (['nada', 'igual', 'total', 'primero', 'segundo', 'mira', 'oye'].includes(f) && c.esVerbo(u + 1) && f !== 'mira' && f !== 'oye' && f !== 'primero') break;
      if (f === 'mira' && (DET.has(s) || PREP.has(s) || s === 'que' || CLIT.has(s) && s !== 'te')) break;
      pc(u); a0 = u + 1; break;
    }
    if (a0 === antesDe) break; }
    a = aIni;
    // «jajaja, no te creo»
    if (/^(a?j[aeiou]j?[jaeiou]{2,}|jaja+|jeje+)$/.test(L(aIni)) && aIni < b && !it[aIni].post) it[aIni].post = ',';
    // «sí, claro», «no, gracias»
    if (['sí', 'no'].includes(L(a)) && ['gracias', 'señor', 'señora', 'claro', 'pero', 'porque', 'tranquilo', 'tranquila', 'perdona', 'disculpa', 'mira', 'bueno', 'hombre', 'mujer', 'vale', 'ok', 'obvio', 'lo', 'para'].includes(L(a + 1)) && !(L(a) === 'no' && ['lo', 'para'].includes(L(a + 1))) && !(L(a) === 'sí' && ['lo', 'para'].includes(L(a + 1)) && false)) pc(a);
    for (let i = a + 1; i <= b; i++) {
      const w = L(i); if (!w) continue;
      const ant = L(i - 1), sig = L(i + 1);
      if (it[i - 1].post) continue;
      if (w === 'pero' && !['sino', 'y', 'o'].includes(ant) && i - a >= 1) pc(i - 1);
      else if (w === 'aunque' && i - a >= 2 && !COORD.has(ant)) pc(i - 1);
      else if (w === 'sino' && i - a >= 2 && ant !== 'no') pc(i - 1);
      else if ((w === 'así' || w === 'ya' || w === 'puesto') && sig === 'que' && i - a >= 2 && !COORD.has(ant) && !(w === 'ya' && c.esVerbo(i - 1) && false)) { if (!(w === 'así' && ['es', 'fue', 'era'].includes(ant))) pc(i - 1); }
      else if (w === 'es' && sig === 'decir' && i - a >= 1 && ant !== 'que') { pc(i - 1); pc(i + 1); }
      else if (w === 'por' && sig === 'ejemplo') { if (i - a >= 1 && ant !== 'como') pc(i - 1); pc(i + 1); }
      else if (w === 'sin' && sig === 'embargo') { pc(i - 1); pc(i + 1); }
      else if (w === 'por' && sig === 'favor' && i + 1 === b && i - a >= 1 && !COORD.has(ant)) pc(i - 1);
      else if (w === 'gracias' && i === b && !['muchas', 'mil', 'de', 'las', 'dar', 'doy', 'damos', 'dando', 'muchísimas', 'tantas', 'y', 'dio', 'di', 'dieron', 'dan', 'da'].includes(ant) && i - a >= 1) pc(i - 1);
      else if (w === 'etc' || w === 'etcétera') pc(i - 1);
      else if (i === b && i - a >= 1 && esVocativo(i) && lex.nombre(L(i)) && !VOCATIVO.has('§') && (c.esPropio(i) || VOCATIVO.has(w)) && !DET.has(ant) && !PREP.has(ant) && !COORD.has(ant) && ant !== 'de' && !c.esPropio(i - 1)
        && !['señor', 'señora', 'don', 'doña', 'san', 'santa', 'tío', 'tía', 'doctor', 'doctora', 'profesor', 'profesora', 'llamo', 'llama', 'llaman', 'soy', 'es', 'era', 'fue', 'son', 'que', 'como', 'ni'].includes(ant)
        && (!c.esVerbo(i - 1) || c.es2a(i - 1) || /(a|e)$/.test(ant) && c.d(i - 1) && c.d(i - 1).clitico)) pc(i - 1);
    }
    // enumeraciones de sustantivos: «pan leche huevos y queso»
    for (let i = a; i + 3 <= b; i++) {
      const soloNombre = (k) => !!L(k) && c.tiene(k, 'n') && !c.tiene(k, 'aor') && !c.esVerbo(k) && !it[k].post && !DET.has(L(k)) && L(k).length > 2 && !it[k].x;
      if (soloNombre(i) && soloNombre(i + 1) && (['y', 'e', 'o', 'u'].includes(L(i + 2)) || (soloNombre(i + 2) && ['y', 'e', 'o', 'u'].includes(L(i + 3))))) {
        let k = i; while (soloNombre(k) && soloNombre(k + 1)) { it[k].post = ','; k++; }
        i = k;
      }
    }
  }
  it.forEach((x) => { delete x.qIni; });
  return it;
}

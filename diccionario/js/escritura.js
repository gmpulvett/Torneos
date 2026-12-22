// CÓMO SE ESCRIBE: dice la forma correcta de una palabra y en qué hay que fijarse. Si no está segura, lo dice.
import { minus, sinAcentos, silabas, tonicaDesdeFinal, enumerar, tieneTilde } from './texto.js';
import { candidatos } from './ortografia.js';

// Palabras que suenan igual o casi: [formas], y una pista corta de cada una.
export const PARECIDAS = [
  [['haber', 'del verbo haber: va a haber fiesta'], ['a ver', 'separado, de mirar: a ver si vienes']],
  [['hay', 'del verbo haber: hay pan'], ['ahí', 'lugar: ponlo ahí'], ['ay', 'exclamación: ay, qué dolor']],
  [['haya', 'del verbo haber: ojalá haya sitio'], ['halla', 'de encontrar: se halla en casa'], ['allá', 'lugar lejano: vamos para allá']],
  [['hecho', 'de hacer: lo he hecho'], ['echo', 'de echar: te echo de menos']],
  [['vaya', 'del verbo ir: que te vaya bien'], ['valla', 'cerca o cartel: saltó la valla'], ['baya', 'fruto pequeño']],
  [['tuvo', 'del verbo tener: tuvo suerte'], ['tubo', 'cilindro hueco: un tubo de metal']],
  [['iba', 'del verbo ir: iba a casa'], ['IVA', 'el impuesto, en mayúsculas']],
  [['hola', 'el saludo'], ['ola', 'la del mar']],
  [['hasta', 'indica límite: hasta mañana'], ['asta', 'palo o cuerno']],
  [['a', 'preposición: voy a casa'], ['ha', 'del verbo haber: ha llegado'], ['ah', 'exclamación']],
  [['e', 'conjunción: padre e hijo'], ['he', 'del verbo haber: he comido'], ['eh', 'exclamación']],
  [['vez', 'ocasión: una vez'], ['ves', 'del verbo ver: ¿lo ves?']],
  [['has', 'del verbo haber: has venido'], ['haz', 'del verbo hacer: haz la tarea'], ['as', 'carta o campeón']],
  [['voy', 'del verbo ir'], ['boy', 'palabra inglesa: chico']],
  [['bello', 'hermoso'], ['vello', 'pelo fino']],
  [['botar', 'tirar o rebotar'], ['votar', 'dar el voto']],
  [['cayó', 'de caer: se cayó'], ['calló', 'de callar: se calló']],
  [['hierba', 'planta'], ['hierva', 'de hervir: que hierva el agua']],
  [['rayar', 'hacer rayas'], ['rallar', 'desmenuzar con el rallador']],
  [['sabia', 'mujer que sabe mucho'], ['savia', 'líquido de las plantas'], ['sabía', 'del verbo saber, con tilde']],
  [['vaca', 'el animal'], ['baca', 'portaequipajes del coche']],
  [['vienes', 'del verbo venir'], ['bienes', 'posesiones']],
  [['basta', 'es suficiente'], ['vasta', 'muy extensa']],
  [['grabar', 'registrar sonido o imagen'], ['gravar', 'poner un impuesto']],
  [['revelar', 'descubrir un secreto'], ['rebelar', 'levantarse contra alguien: rebelarse']],
  [['casa', 'vivienda'], ['caza', 'de cazar']],
  [['coser', 'con aguja e hilo'], ['cocer', 'cocinar en agua']],
  [['siento', 'de sentir'], ['ciento', 'cien']],
  [['abrazar', 'dar un abrazo'], ['abrasar', 'quemar']],
  [['taza', 'para beber'], ['tasa', 'precio o porcentaje']],
  [['zumo', 'jugo'], ['sumo', 'de sumar, o lucha japonesa']],
  [['hora', 'sesenta minutos'], ['ora', 'de orar']],
  [['honda', 'profunda'], ['onda', 'ola o vibración']],
  [['ojear', 'mirar por encima'], ['hojear', 'pasar las hojas']],
  [['desecho', 'basura, o de desechar'], ['deshecho', 'de deshacer']],
  [['arroyo', 'río pequeño'], ['arrollo', 'de arrollar']],
  [['pollo', 'el ave'], ['poyo', 'banco de piedra']],
  [['malla', 'red'], ['maya', 'pueblo de América']],
  [['cabo', 'extremo, o militar'], ['cavo', 'de cavar']],
  [['sino', 'pero sí: no es rojo, sino azul'], ['si no', 'separado, condición: si no vienes, me voy']],
  [['porque', 'causa: voy porque quiero'], ['por qué', 'separado y con tilde, pregunta: ¿por qué vienes?'], ['porqué', 'junto y con tilde, el motivo: no sé el porqué']],
  [['también', 'además: yo también'], ['tan bien', 'separado, de lo bien: lo hizo tan bien']],
  [['tampoco', 'negación: yo tampoco'], ['tan poco', 'separado, cantidad: come tan poco']],
  [['demás', 'los otros: los demás'], ['de más', 'separado, de sobra: hay uno de más']],
  [['aparte', 'separado o además'], ['a parte', 'separado: a parte de la gente']],
  [['conque', 'así que'], ['con que', 'separado: con que vengas, basta'], ['con qué', 'pregunta: ¿con qué lo abro?']],
  [['asimismo', 'también'], ['así mismo', 'de la misma manera'], ['a sí mismo', 'a él mismo']],
  [['sobre todo', 'separado, especialmente'], ['sobretodo', 'junto, un abrigo']],
  [['o sea', 'separado, es decir'], ['ósea', 'del hueso']],
  [['él', 'con tilde, la persona'], ['el', 'sin tilde, el artículo: el libro']],
  [['tú', 'con tilde, la persona'], ['tu', 'sin tilde, posesivo: tu casa']],
  [['mí', 'con tilde, la persona: para mí'], ['mi', 'sin tilde, posesivo: mi casa']],
  [['sí', 'con tilde, afirmación'], ['si', 'sin tilde, condición: si quieres']],
  [['sé', 'con tilde, de saber: no lo sé'], ['se', 'sin tilde, pronombre: se fue']],
  [['té', 'con tilde, la bebida'], ['te', 'sin tilde, pronombre: te quiero']],
  [['dé', 'con tilde, de dar: que me dé'], ['de', 'sin tilde, preposición']],
  [['más', 'con tilde, cantidad: quiero más'], ['mas', 'sin tilde, pero; casi no se usa']],
  [['aún', 'con tilde, todavía'], ['aun', 'sin tilde, incluso']],
  [['está', 'con tilde, del verbo estar'], ['esta', 'sin tilde, señala: esta casa']],
  [['qué', 'con tilde, para preguntar o exclamar'], ['que', 'sin tilde, en los demás casos']],
  [['cómo', 'con tilde, para preguntar'], ['como', 'sin tilde, comparación, o del verbo comer']],
];
const INDICE = new Map();
for (const g of PARECIDAS) for (const [f] of g) INDICE.set(sonido(f), g);

/** Clave de sonido aproximada: quita lo que no se oye (h, tildes, b/v, ll/y, c/s/z, espacios). */
export function sonido(s) {
  return sinAcentos(minus(s)).replace(/\s+/g, '').replace(/h/g, '').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/[zc](?=[ei])/g, 's').replace(/z/g, 's').replace(/qu/g, 'k').replace(/c/g, 'k').replace(/x/g, 'ks');
}

/** En qué hay que fijarse al escribir una palabra. Devuelve una lista de frases cortas. */
export function dificultades(palabra) {
  const w = minus(palabra), r = [];
  const pon = (x) => { if (!r.includes(x)) r.push(x); };
  if (/\s/.test(w)) pon(w.split(/\s+/).length === 2 ? 'son dos palabras' : 'son varias palabras');
  for (const p of w.split(/\s+/)) {
    for (let i = 0; i < p.length; i++) {
      const c = p[i], sig = p[i + 1] || '', ant = p[i - 1] || '';
      if (c === 'h' && ant !== 'c') pon(i === 0 ? 'con hache al principio' : 'con hache en medio');
      else if (c === 'b') pon(sig === 'b' ? 'con dos bes' : (/[mn]/.test(ant) && ant === 'm' ? 'con eme y be' : 'con be'));
      else if (c === 'v') pon(ant === 'n' ? 'con ene y uve' : 'con uve');
      else if (c === 'g' && /[eiéí]/.test(sig)) pon('con ge');
      else if (c === 'g' && sig === 'ü') pon('con diéresis en la u');
      else if (c === 'j' && /[eiéí]/.test(sig)) pon('con jota');
      else if (c === 'l' && sig === 'l') { pon('con elle'); i++; }
      else if (c === 'y' && /[aeiouáéíóú]/.test(sig)) pon('con i griega');
      else if (c === 'y' && i === p.length - 1 && p.length > 1) pon('con i griega al final');
      else if (c === 'z') pon('con zeta');
      else if (c === 'c' && /[eiéí]/.test(sig)) pon(ant === 'c' ? 'con dos ces' : 'con ce');
      else if (c === 's' && /[aeiouáéíóú]/.test(sig)) pon('con ese');
      else if (c === 'x') pon('con equis');
      else if (c === 'k') pon('con ka');
      else if (c === 'w') pon('con uve doble');
      else if (c === 'm' && sig === 'p') pon('con eme antes de pe');
      else if (c === 'r' && sig === 'r') { pon('con dos erres'); i++; }
      else if (c === 'ñ') pon('con eñe');
      else if (c === 'q') pon('con cu');
    }
    const m = /[áéíóú]/.exec(p);
    if (m) pon('con tilde en la ' + sinAcentos(m[0]));
  }
  return r;
}

/** Por qué lleva o no lleva tilde. */
export function explicarTilde(palabra) {
  const w = minus(palabra).trim();
  if (/\s/.test(w) || !w) return '';
  const s = silabas(w), n = tonicaDesdeFinal(w), con = tieneTilde(w);
  const fin = /[nsaeiouáéíóú]$/.test(w) ? 'acaba en vocal, ene o ese' : 'no acaba en vocal, ni en ene ni en ese';
  if (s.length === 1) return con ? 'Tiene una sola sílaba y lleva tilde para distinguirla de otra igual.' : 'No lleva tilde: tiene una sola sílaba.';
  if (/[íú][aeo]|[aeoáéó][íú]/.test(w)) return 'Lleva tilde porque la ' + sinAcentos(/[íú]/.exec(w)[0]) + ' suena fuerte junto a otra vocal.';
  const tipo = n === 1 ? 'aguda' : n === 2 ? 'llana' : 'esdrújula';
  if (n >= 3) return 'Lleva tilde: es esdrújula, y las esdrújulas la llevan siempre.';
  if (con) return 'Lleva tilde: es ' + tipo + ' y ' + fin + '.';
  return 'No lleva tilde: es ' + tipo + ' y ' + fin + '.';
}

/**
 * Respuesta a «¿cómo se escribe X?». frase: opcional, una frase donde aparece.
 * pulidor: opcional, para decidir entre palabras parecidas según la frase.
 * Devuelve { texto, palabra, seguro }.
 */
export function comoSeEscribe(lex, entrada, frase = '', pulidor = null) {
  const q = String(entrada || '').trim().replace(/[¿?¡!.,;:"]/g, '').replace(/\s+/g, ' ');
  if (!q) return { texto: 'Dime qué palabra quieres saber cómo se escribe.', palabra: '', seguro: false };
  const w = minus(q);
  // 1. palabras que suenan igual
  const grupo = INDICE.get(sonido(w));
  if (grupo) {
    let elegido = '';
    if (frase && pulidor) {
      const r = pulidor.pulir(frase).texto;
      const enFrase = grupo.map(([f]) => f).filter((f) => new RegExp('(^|[^a-záéíóúñ])' + f.replace(/ /g, '\\s+') + '($|[^a-záéíóúñ])', 'i').test(r));
      if (enFrase.length === 1) elegido = enFrase[0];
    }
    const lista = grupo.map(([f, pista]) => f + ', ' + pista).join('. ');
    if (elegido) { const pista = (grupo.find(([f]) => f === elegido) || [])[1] || ''; const otras = grupo.filter(([f]) => f !== elegido).map(([f, p2]) => f + ', ' + p2).join('. '); return { texto: 'En esa frase se escribe ' + elegido + ': ' + pista + '. No lo confundas con ' + otras + '.', palabra: elegido, seguro: true }; }
    return { texto: 'Depende de lo que quieras decir. ' + lista + '.', palabra: grupo[0][0], seguro: true };
  }
  // 2. varias palabras: se pule la frase entera
  if (/\s/.test(q)) {
    if (pulidor) {
      const r = pulidor.pulir(q, { perfil: 4 });
      let t = r.texto.replace(/[.]$/, ''); if (q[0] === minus(q[0]) && !lex.nombre(t.split(' ')[0])) t = minus(t[0]) + t.slice(1);
      const dif = dificultades(t).filter((x) => /palabras|tilde/.test(x));
      return { texto: 'Se escribe ' + t + (dif.length ? ', ' + enumerar(dif) : '') + '.' + (r.dudas.length ? ' No estoy segura de: ' + enumerar(r.dudas) + '.' : ''), palabra: t, seguro: !r.dudas.length };
    }
    return { texto: 'Dime una sola palabra.', palabra: '', seguro: false };
  }
  // 3. una palabra
  const nombre = lex.nombreInfo(w), d = lex.forma(w);
  const conDetalle = (p) => { const dif = dificultades(p); return 'Se escribe ' + p + (dif.length ? ', ' + enumerar(dif) : '') + '. ' + explicarTilde(p); };
  if (d) {
    let t = conDetalle(w);
    if (nombre && nombre.forma !== w) t += ' Como nombre propio va con mayúscula: ' + nombre.forma + '.';
    return { texto: t.trim(), palabra: w, seguro: true };
  }
  if (nombre) return { texto: 'Es un nombre propio. ' + conDetalle(nombre.forma).replace('Se escribe ' + nombre.forma, 'Se escribe ' + nombre.forma + ', con mayúscula'), palabra: nombre.forma, seguro: true };
  const c = candidatos(lex, w, {});
  if (!c.length) return { texto: 'No conozco la palabra ' + q + '. No estoy segura de cómo se escribe.', palabra: q, seguro: false };
  const mejores = c.filter((x) => x.nota <= c[0].nota + 0.55).slice(0, 3);
  if (mejores.length === 1 && c[0].coste < 2.6) return { texto: conDetalle(c[0].palabra), palabra: c[0].palabra, seguro: true };
  if (mejores.length === 1) return { texto: 'No estoy segura. Creo que es ' + c[0].palabra + '. ' + conDetalle(c[0].palabra), palabra: c[0].palabra, seguro: false };
  return { texto: 'No estoy segura. Puede ser ' + enumerar(mejores.map((x) => x.palabra), 'o') + '.', palabra: mejores[0].palabra, seguro: false };
}

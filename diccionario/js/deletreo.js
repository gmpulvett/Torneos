// DELETREO: dice una palabra letra por letra con una pista fija. Cada letra tiene SIEMPRE la misma palabra de pista.
// Pieza independiente: no necesita el léxico.

/** Nombre de cada letra y su palabra de pista. No cambiar nunca una pista ya publicada. */
export const LETRAS = {
  a: ['a', 'árbol'], b: ['be', 'barco'], c: ['ce', 'casa'], d: ['de', 'dedo'], e: ['e', 'elefante'], f: ['efe', 'foca'], g: ['ge', 'gato'],
  h: ['hache', 'huevo'], i: ['i', 'iglesia'], j: ['jota', 'jirafa'], k: ['ka', 'kilo'], l: ['ele', 'luna'], m: ['eme', 'mano'], n: ['ene', 'nube'],
  ñ: ['eñe', 'ñandú'], o: ['o', 'oso'], p: ['pe', 'perro'], q: ['cu', 'queso'], r: ['erre', 'ratón'], s: ['ese', 'sapo'], t: ['te', 'taza'],
  u: ['u', 'uva'], v: ['uve', 'vaca'], w: ['uve doble', 'wifi'], x: ['equis', 'xilófono'], y: ['i griega', 'yate'], z: ['zeta', 'zapato'],
};
const CON_TILDE = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const SIGNOS = { ' ': 'espacio', '-': 'guion', '.': 'punto', ',': 'coma', '@': 'arroba', '_': 'guion bajo', '/': 'barra', "'": 'apóstrofo', ':': 'dos puntos', '#': 'almohadilla', '&': 'y comercial', '+': 'más' };
const NUMEROS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];

/** Cómo se dice una sola letra o signo. */
export function decirLetra(c) {
  const m = c.toLocaleLowerCase('es'), may = c !== m && c === c.toLocaleUpperCase('es');
  const cola = may ? ' mayúscula' : '';
  if (LETRAS[m]) return LETRAS[m][0] + cola + ' de ' + LETRAS[m][1];
  if (CON_TILDE[m]) { const b = CON_TILDE[m]; return LETRAS[b][0] + cola + ' con tilde, de ' + LETRAS[b][1]; }
  if (m === 'ü') return 'u con diéresis, de uva';
  if (/\d/.test(c)) return 'número ' + NUMEROS[Number(c)];
  if (SIGNOS[c]) return SIGNOS[c];
  return 'signo ' + c;
}

/**
 * Deletrea un texto. Devuelve { letras: [...], texto } donde texto es la frase completa para leer de una vez.
 */
export function deletrear(texto) {
  const t = String(texto || '').trim().replace(/\s+/g, ' ');
  if (!t) return { letras: [], texto: '' };
  const letras = [...t].map(decirLetra);
  return { letras, texto: t + ': ' + letras.join(', ') + '.' };
}

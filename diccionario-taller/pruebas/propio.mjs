// Revisa la capa propia: palabras que el léxico no conoce, clases que no cuadran, sinónimos repetidos.
import fs from 'fs';
import { lexico } from './cargar.mjs';
const lex = lexico(); let mal = 0, n = 0; const C = (t) => ('vigp'.includes(t) ? 'v' : (t === 'a' || t === 'q') ? 'a' : t === 'n' ? 'n' : t === 'r' ? 'r' : 'z');
const dir = new URL('../propio/', import.meta.url); const vistos = new Map();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt') && x !== 'LEEME.txt')) {
  fs.readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((l, k) => {
    l = l.trim(); if (!l || l[0] === '#') return; n++;
    const p = l.split('|').map((x) => x.trim()); const donde = f + ':' + (k + 1) + ' ' + p[0];
    const aviso = (m) => { mal++; console.log(donde, '-', m); };
    if (p.length === 5 && p[2] === '') p.splice(2, 0, '');
    if (p.length !== 6) return aviso('no tiene 6 campos');
    const [pal, clase, eti, , def, sin] = p;
    const clave = pal + '|' + clase + '|' + eti; if (vistos.has(clave)) aviso('sentido repetido (ya en ' + vistos.get(clave) + ')'); vistos.set(clave, f);
    const una = !/\s/.test(pal);
    if (una) {
      const d = lex.forma(pal.toLowerCase());
      if (!d && !(clase === 'v' && /se$/.test(pal) && lex.forma(pal.slice(0, -2)))) aviso('el léxico no conoce la palabra');
      else if (d && clase === 'v' && !d.tags.some((t) => t.t === 'i')) aviso('no es infinitivo');
      else if (d && 'nar'.includes(clase) && !d.tags.some((t) => C(t.t) === clase || (clase === 'a' && t.t === 'p'))) aviso('el léxico no la tiene como ' + clase + ' (' + d.tags.map((t) => t.t).join('') + ')');
    }
    if (def.length > 190) aviso('definición larga (' + def.length + ')');
    const ss = sin.split(',').map((x) => x.trim()).filter(Boolean);
    if (new Set(ss).size !== ss.length) aviso('sinónimo repetido');
    for (const s of ss) {
      if (s.toLowerCase() === pal.toLowerCase()) aviso('se da a sí misma como sinónimo');
      if (/\s/.test(s)) continue;
      const d = lex.forma(s.toLowerCase());
      if (!d) { if (!(clase === 'v' && /se$/.test(s) && lex.forma(s.slice(0, -2)))) aviso('sinónimo desconocido: ' + s); continue; }
      if (clase === 'v' && !d.tags.some((t) => t.t === 'i')) aviso('sinónimo que no es infinitivo: ' + s);
      if ('na'.includes(clase) && !d.tags.some((t) => C(t.t) === clase || (clase === 'a' && (t.t === 'n' || t.t === 'p')) || (clase === 'n' && C(t.t) === 'a'))) aviso('sinónimo de otra clase: ' + s + ' (' + d.tags.map((t) => t.t).join('') + ')');
    }
  });
}
console.log(n, 'sentidos,', new Set([...vistos.keys()].map((x) => x.split('|')[0])).size, 'palabras,', mal, 'avisos');

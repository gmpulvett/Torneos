import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
import { PERFILES } from '../app/js/puntuacion.js';
import fs from 'fs';
const P = new Pulidor(lexico());
const src = '';
const casos = fs.readFileSync(new URL('./casos.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);
let mal = 0;
for (const t of casos) {
  const r1 = P.pulir(t).texto, r2 = P.pulir(r1).texto;
  if (r1 !== r2) { mal++; console.log('NO ESTABLE:', t, '\n   1:', r1, '\n   2:', r2); }
}
console.log('casos', casos.length, 'no estables', mal);
if (process.argv[2]) { for (const t of process.argv.slice(2)) { const vistos = new Set(); for (const modo of ['normal', 'sinComas', 'desdeCero']) PERFILES.forEach((p, k) => { const r = P.pulir(t, { perfil: k, modo }).texto; if (!vistos.has(r)) { vistos.add(r); console.log('  [' + modo + '/' + p.nombre + '] ' + r); } }); } }

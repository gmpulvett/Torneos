import { lexico } from './cargar.mjs';
import { candidatos, corregir } from '../app/js/ortografia.js';
const L = lexico();
for (const w of process.argv.slice(2)) console.log(w, JSON.stringify(L.forma(w)), L.cliticoCorregido(w), JSON.stringify(corregir(L, w)), candidatos(L, w).slice(0, 5).map((c) => c.palabra + ':' + c.coste + ':' + c.f).join(' '));

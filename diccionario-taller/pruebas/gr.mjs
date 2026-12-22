import { lexico } from './cargar.mjs';
const lex = lexico();
for (const w of process.argv.slice(2)) { console.log('##', w); for (const g of lex.sinonimos(w)) console.log((g.fino ? ' W ' : ' t ') + g.map((s) => s + ':' + (/\s/.test(s) ? '-' : lex.frecuencia(s).toFixed(1))).join(', ').slice(0, 330)); }

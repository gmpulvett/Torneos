import { lexico } from './cargar.mjs';
const L = lexico();
for (const w of process.argv.slice(2)) console.log(w, JSON.stringify(L.forma(w)), L.nombre(w));

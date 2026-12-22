import { lexico } from './cargar.mjs';
import { variantesDeTilde } from '../app/js/texto.js';
const L = lexico();
for (const w of process.argv.slice(2)) { const d = L.directa(w); console.log(w, d ? d.f + ':' + d.tags.map((t) => t.t).join('') : '-', variantesDeTilde(w).filter((v) => v !== w && L.directa(v)).map((v) => v + ' ' + L.directa(v).f + ':' + L.directa(v).tags.map((t) => t.t).join('')).join(' | ')); }

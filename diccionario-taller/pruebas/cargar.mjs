import fs from 'fs';
import { Lexico } from '../app/js/lexico.js';
const D = new URL('../app/datos/', import.meta.url);
export function lexico() {
  const t = {}; for (const n of ['formas', 'nombres', 'defs', 'sinos', 'propio', 'fon']) t[n] = new Uint8Array(fs.readFileSync(new URL(n + '.bin', D)));
  return new Lexico(t);
}

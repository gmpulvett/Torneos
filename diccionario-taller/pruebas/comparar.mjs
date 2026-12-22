// Compara el pulido de ahora con el resultado guardado (esperado.json). Cualquier diferencia se enseña.
import fs from 'fs';
import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
const P = new Pulidor(lexico());
const esp = JSON.parse(fs.readFileSync(new URL('./esperado.json', import.meta.url), 'utf8'));
let dif = 0;
for (const [t, e] of esp) { const r = P.pulir(t).texto; if (r !== e) { dif++; console.log('CAMBIA: ' + t + '\n   antes: ' + e + '\n   ahora: ' + r); } }
console.log(esp.length + ' casos, ' + dif + ' diferencias');
process.exit(dif ? 1 : 0);

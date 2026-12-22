// Guarda el resultado del pulido de todos los casos de casos.txt. Solo se usa tras REVISAR los resultados a mano.
import fs from 'fs';
import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
const P = new Pulidor(lexico());
const casos = fs.readFileSync(new URL('./casos.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);
fs.writeFileSync(new URL('./esperado.json', import.meta.url), JSON.stringify(casos.map((t) => [t, P.pulir(t).texto]), null, 0).replace(/\],\[/g, '],\n['));
console.log(casos.length, 'casos guardados');

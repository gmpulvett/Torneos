import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
const P = new Pulidor(lexico());
for (const t of process.argv.slice(2)) { const r = P.pulir('', { palabras: t.split(' ').map((w) => ({ w, pausa: 100 })) }); console.log(t, '\n   →', r.texto, '|', r.cambios.map((c) => c.de + '→' + c.a).join('; ')); }

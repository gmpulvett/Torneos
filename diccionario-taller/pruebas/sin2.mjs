import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
import { interpretar, responder } from '../app/js/preguntas.js';
const lex = lexico(); const ctx = { lex, pulidor: new Pulidor(lex) };
for (const t of process.argv.slice(2)) { const i = interpretar(t); console.log(t, '\n    →', i ? responder(ctx, i.tipo, i.palabra, i.frase).texto : '(no es pregunta)'); }

import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
import { interpretar, responder } from '../app/js/preguntas.js';
import { deletrear } from '../app/js/deletreo.js';
const lex = lexico(); const ctx = { lex, pulidor: new Pulidor(lex) };
for (const t of ['¿Cómo se escribe zanahoria?', 'como se escribe haber', 'cómo se escribe aber en la frase aber si vienes mañana', 'qué significa efímero', 'que significa corriendo', 'qué significa xyzabc', 'sinónimos de contento en la frase estoy muy contento con el resultado',
  'sinónimo de casa', 'sinonimos de caminaban en la frase los niños caminaban por la calle', 'otra palabra para bonitas', 'deletrea murciélago', 'lleva tilde camion', 'examen lleva tilde', 'vaca se escribe con b o con v', 'cómo se escribe desidir', 'como se escribe pulvett',
  'qué significa procrastinar', 'cómo se escribe a traves', 'sinónimos de rápido', 'como se escribe exelente', 'cómo se escribe maria', 'que significa casas', 'hola qué tal', 'sinónimos de empezar en la frase mañana empiezo a trabajar', 'cómo se escribe el', 'sobretodo junto o separado', 'qué es un sinónimo']) {
  const i = interpretar(t); console.log(t, '\n   ', JSON.stringify(i), '\n    →', i ? responder(ctx, i.tipo, i.palabra, i.frase).texto : '(no es pregunta)');
}
console.log(deletrear('Sapo-2 ñu').texto);

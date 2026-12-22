import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
import { aprender, aplicarMemoria, anotar, olvidar, fusionar } from '../app/js/memoria.js';
const P = new Pulidor(lexico());
const D = (s) => s.split(' ').map((w) => { const m = /^(.*?)(?:\/(\d+))?$/.exec(w); return { w: m[1], pausa: Number(m[2] || 0) }; });
for (const t of [
  'hola maría coma cómo estás signo de interrogación yo bien punto y aparte te llamo luego',
  'llegué a casa estoy/1300 cansado pero/700 contento', 'hola/200 buenas tardes/300 quería/1200 preguntar si/800 tienen mesa para/500 esta noche',
  'el punto de encuentro es la plaza punto nos vemos a las ocho',
  'quiero que coma bien coma y que descanse',
  'compra pan coma leche y huevos punto',
  'dos puntos de vista distintos',
  'te lo dije dos puntos no vengas tarde',
  'rosa cómo estás',
  'abre interrogación vienes mañana cierra interrogación',
  'bueno eh/900 yo/400 creo que sí/600 puedo ir mañana',
]) console.log(t, '\n  →', JSON.stringify(P.pulir('', { palabras: D(t) }).texto));
// memoria
let mem = [];
const r1 = P.pulir('hola soy daniel pulvet y juego ajedres');
console.log(r1.texto, r1.cambios.map((c) => c.tipo + ':' + c.de + '>' + c.a).join(' | '));
const ed = r1.texto.replace('pulvet', 'Pulvett').replace('Pulvet', 'Pulvett');
const nuevos = aprender(r1.texto, ed, r1.mapa); console.log('aprende', JSON.stringify(nuevos));
for (const p of nuevos) mem = anotar(mem, p);
const r2 = P.pulir('me llamo daniel pulvet', { memoria: mem }); console.log(r2.texto, JSON.stringify(r2.cambios));
// el usuario deshace una corrección de la app
const r3 = P.pulir('voy a la valla que te vaya bien el iva es alto');
console.log(r3.texto);
const r4 = P.pulir('me gusta el te hecho en casa haber que tal'); console.log(r4.texto, JSON.stringify(r4.mapa.filter((m) => m.p !== m.o)));
const n2 = aprender(r4.texto, r4.texto.replace('A ver', 'Haber'), r4.mapa); console.log('aprende2', JSON.stringify(n2));
const n3 = aprender('Vamos al cine mañana.', 'Vamos al teatro mañana.', []); console.log('no debe aprender', JSON.stringify(n3));
const n4 = aprender('Hola, pul vez. ¿Cómo estás?', 'Hola, Pulvett. ¿Cómo estás?', []); console.log('dos a una', JSON.stringify(n4));
mem = anotar(mem, n4[0] || { de: 'x', a: 'y' });
console.log(P.pulir('hola pul vez como estas', { memoria: mem }).texto);
mem = olvidar(mem, 'pul vez'); console.log(P.pulir('hola pul vez como estas', { memoria: mem }).texto, JSON.stringify(fusionar(mem, [{ de: 'pul vez', a: 'Pulvett', ts: 5 }]).map((p) => p.de + ':' + !!p.borrado)));

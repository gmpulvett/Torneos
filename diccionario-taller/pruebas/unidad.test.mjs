// Pruebas sin pantalla de cada pieza. Uso: node --test pruebas/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import crypto from 'node:crypto';
import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
import { PERFILES } from '../app/js/puntuacion.js';
import { aprender, anotar, olvidar, fusionar, paresVivos } from '../app/js/memoria.js';
import { interpretar, responder } from '../app/js/preguntas.js';
import { deletrear, LETRAS } from '../app/js/deletreo.js';
import { silabas, tipoAcento } from '../app/js/texto.js';
import { DUDAS } from '../app/js/dudas.js';

const lex = lexico(); const P = new Pulidor(lex); const ctx = { lex, pulidor: P };
const esperado = JSON.parse(fs.readFileSync(new URL('./esperado.json', import.meta.url), 'utf8'));

test('pulido: los casos guardados no cambian', () => { for (const [t, e] of esperado) assert.equal(P.pulir(t).texto, e, t); });
test('pulido: pulir dos veces da lo mismo', () => { for (const [t] of esperado) { const r = P.pulir(t).texto; assert.equal(P.pulir(r).texto, r, t); } });
test('pulido: nunca cambia las palabras ni su orden (solo cómo se escriben)', () => {
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zñ0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const sonido = (w) => w.replace(/h/g, '').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/[zc](?=[ei])/g, 's').replace(/z/g, 's').replace(/qu|k/g, 'c').replace(/(.)\1+/g, '$1');
  for (const [t] of esperado) {
    const a = norm(t).filter((w) => !['eh', 'o', 'sea'].includes(w)), b = norm(P.pulir(t).texto).filter((w) => !['o', 'sea'].includes(w));
    const A = sonido(a.join('')), B = sonido(b.join(''));
    // misma secuencia de sonidos, salvo abreviaturas desarrolladas, repeticiones quitadas y contracciones
    if (/\b(q|xq|tb|que que|de el|a el|ay|ahi|hay|haya|halla|iva|tubo|hecho|echo|ola|asta|haber|aver|ves|osea|sobretodo|aveces|porfavor)\b/.test(t.toLowerCase())) continue;
    assert.equal(B, A, t + ' → ' + P.pulir(t).texto);
  }
});
test('pulido: «Pulir de nuevo» da formas distintas y Deshacer conserva el original', () => {
  const t = 'hola juan como estas espero que bien te escribo para decirte que la reunion es mañana puedes venir';
  const vistos = new Set();
  for (const modo of ['normal', 'sinComas', 'desdeCero']) PERFILES.forEach((_, k) => vistos.add(P.pulir(t, { perfil: k, modo }).texto));
  assert.ok(vistos.size >= 5, 'formas: ' + vistos.size);
  assert.equal(P.pulir(t).original, t);
});
test('pulido: muestra siempre qué ha cambiado', () => {
  const r = P.pulir('haber si vienes eh mañana ke te parece');
  const tipos = r.cambios.map((c) => c.tipo);
  assert.ok(tipos.includes('error') && tipos.includes('quitar') && tipos.includes('ortografia') && tipos.includes('puntuacion'), JSON.stringify(r.cambios));
});
test('pulido: lo que no conoce no lo toca y lo dice', () => { const r = P.pulir('me gusta el zzyxqo'); assert.deepEqual(r.dudas, ['zzyxqo']); assert.ok(r.texto.includes('zzyxqo')); });
test('pulido: textos raros no rompen nada', () => { for (const t of ['', '   ', '\n\n', '😀', '...', '¿?', 'a', '123 456', 'http://x.y/z?a=1', '@yo #tu', 'A'.repeat(3000), 'ja '.repeat(500), '¡¡¡hola!!!', 'él/ella', 'e-mail', "d'accord", '- uno\n- dos\n- tres']) { const r = P.pulir(t); assert.equal(typeof r.texto, 'string'); } });
test('pulido: un texto largo se pule rápido', () => { const t = esperado.map((x) => x[0]).join(' ').repeat(3); const t0 = Date.now(); P.pulir(t); const ms = Date.now() - t0; assert.ok(ms < 4000, ms + ' ms'); });

test('dictado: pausas y órdenes dictadas', () => {
  const D = (s) => s.split(' ').map((w) => { const m = /^(.*?)(?:\/(\d+))?$/.exec(w); return { w: m[1], pausa: Number(m[2] || 0) }; });
  assert.equal(P.pulir('', { palabras: D('llegué a casa estoy/1300 cansado pero/700 contento') }).texto, 'Llegué a casa. Estoy cansado, pero contento.');
  assert.equal(P.pulir('', { palabras: D('hola maría coma cómo estás signo de interrogación yo bien punto y aparte te llamo luego') }).texto, 'Hola, María, ¿cómo estás? Yo bien.\n\nTe llamo luego.');
  assert.equal(P.pulir('', { palabras: D('el punto de encuentro es la plaza punto nos vemos a las ocho') }).texto, 'El punto de encuentro es la plaza. Nos vemos a las ocho.');
  assert.equal(P.pulir('', { palabras: D('quiero que coma bien') }).texto, 'Quiero que coma bien.');
  assert.equal(P.pulir('', { palabras: D('compra pan coma leche y huevos'), ordenes: false }).texto.includes('coma'), true);
});

test('memoria: aprende un par, lo aplica, lo enseña y lo olvida', () => {
  let mem = [];
  const r1 = P.pulir('hola soy daniel pulvet');
  const nuevos = aprender(r1.texto, r1.texto.replace('Pulvet', 'Pulvett'), r1.mapa);
  assert.deepEqual(nuevos, [{ de: 'pulvet', a: 'Pulvett', tipo: 'cambiar' }]);
  for (const p of nuevos) mem = anotar(mem, p);
  const r2 = P.pulir('me llamo pulvet', { memoria: mem });
  assert.equal(r2.texto, 'Me llamo Pulvett.'); assert.ok(r2.cambios.some((c) => c.tipo === 'memoria' && c.a === 'Pulvett'));
  mem = olvidar(mem, 'pulvet'); assert.equal(paresVivos(mem).length, 0);
  assert.equal(P.pulir('me llamo pulvet', { memoria: mem }).texto, 'Me llamo pulvet.');
});
test('memoria: no aprende cambios de sentido, solo de escritura', () => {
  assert.deepEqual(aprender('Vamos al cine mañana.', 'Vamos al teatro mañana.', []), []);
  assert.deepEqual(aprender('Hola, pul vez.', 'Hola, Pulvett.', []), [{ de: 'pul vez', a: 'Pulvett', tipo: 'cambiar' }]);
  assert.deepEqual(aprender('Te veo luego.', 'Te veo luego, amigo.', []), []);
});
test('memoria: si el usuario deshace una corrección de la aplicación, aprende a no tocarla', () => {
  const r = P.pulir('me gusta el ajedres');
  const n = aprender(r.texto, r.texto.replace('ajedrez', 'ajedres'), r.mapa);
  assert.deepEqual(n, [{ de: 'ajedres', a: 'ajedres', tipo: 'respetar' }]);
  assert.equal(P.pulir('me gusta el ajedres', { memoria: anotar([], n[0]) }).texto, 'Me gusta el ajedres.');
});
test('memoria: al unir dos teléfonos gana lo más reciente, también los olvidos', () => {
  const a = [{ de: 'x', a: 'X', ts: 10 }], b = [{ de: 'x', a: '', ts: 20, borrado: true }, { de: 'y', a: 'Y', ts: Date.now() }];
  const u = fusionar(a, b); assert.equal(paresVivos(u).length, 1); assert.equal(paresVivos(u)[0].de, 'y');
});

test('preguntas: entiende lo que se pregunta', () => {
  assert.deepEqual(interpretar('¿Cómo se escribe zanahoria?'), { tipo: 'escribe', palabra: 'zanahoria', frase: '' });
  assert.deepEqual(interpretar('qué significa efímero'), { tipo: 'significado', palabra: 'efímero', frase: '' });
  assert.deepEqual(interpretar('sinónimos de contento en la frase estoy muy contento'), { tipo: 'sinonimos', palabra: 'contento', frase: 'estoy muy contento' });
  assert.deepEqual(interpretar('deletrea murciélago'), { tipo: 'deletrear', palabra: 'murciélago', frase: '' });
  assert.equal(interpretar('hola qué tal'), null);
});
test('preguntas: cómo se escribe, con y sin frase', () => {
  assert.match(responder(ctx, 'escribe', 'zanahoria').texto, /^Se escribe zanahoria, con zeta y con hache en medio\./);
  assert.match(responder(ctx, 'escribe', 'aber', 'aber si vienes mañana').texto, /^En esa frase se escribe a ver/);
  assert.match(responder(ctx, 'escribe', 'desidir').texto, /^Se escribe decidir/);
  assert.match(responder(ctx, 'tilde', 'camion').texto, /^Se escribe camión\. Lleva tilde: es aguda/);
});
test('preguntas: si no está segura, lo dice y no inventa', () => {
  assert.match(responder(ctx, 'escribe', 'zzyxqo').texto, /No conozco la palabra zzyxqo\. No estoy segura/);
  assert.match(responder(ctx, 'significado', 'zzyxqo').texto, /No conozco la palabra zzyxqo.*no quiero inventarlo/);
  assert.match(responder(ctx, 'sinonimos', 'zzyxqo').texto, /No conozco la palabra zzyxqo\. No tengo sinónimos/);
});
test('preguntas: significado y sinónimos', () => {
  assert.match(responder(ctx, 'significado', 'casas').texto, /^Casas es una forma de casa\. Casa: /);
  const s = responder(ctx, 'sinonimos', 'caminaban', 'los niños caminaban por la calle');
  assert.ok(s.opciones.length >= 2 && s.opciones.length <= 3, s.texto); assert.ok(s.opciones.every((o) => /aban$/.test(o)), 'sinónimos en la misma forma: ' + s.texto);
});

const HUELLA_LETRAS = 'e641542e570b7e7f';
test('deletreo: cada letra tiene siempre la misma pista', () => {
  // Esta huella no debe cambiar NUNCA: si cambia, alguien ha tocado las pistas.
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(LETRAS)).digest('hex').slice(0, 16), HUELLA_LETRAS);
  assert.equal(deletrear('sapo').texto, 'sapo: ese de sapo, a de árbol, pe de perro, o de oso.');
  assert.equal(LETRAS.s.join(' de '), 'ese de sapo');
  assert.equal(Object.keys(LETRAS).length, 27);
  assert.equal(new Set(Object.values(LETRAS).map((x) => x[1])).size, 27, 'ninguna pista repetida');
  for (const [l, [, pista]] of Object.entries(LETRAS)) assert.equal(pista.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace('n\u0303', 'ñ')[0] === l || (l === 'ñ' && pista[0] === 'ñ'), true, l + ' → ' + pista);
});

test('texto: sílabas y acento', () => {
  assert.equal(silabas('murciélago').join('-'), 'mur-cié-la-go'); assert.equal(silabas('guerra').join('-'), 'gue-rra'); assert.equal(silabas('día').join('-'), 'dí-a');
  assert.equal(tipoAcento('camión'), 'aguda'); assert.equal(tipoAcento('árbol'), 'llana'); assert.equal(tipoAcento('música'), 'esdrújula');
});
test('dudas típicas: las cinco, con reglas cortas', () => {
  assert.deepEqual(DUDAS.map((d) => d.titulo), ['Be o uve', 'Hache', 'Ge o jota', 'Elle o i griega', 'Tildes']);
  for (const d of DUDAS) for (const r of d.reglas) assert.ok(r.length < 260, r);
});
test('léxico: faltas conocidas no están como palabras válidas', () => {
  for (const w of ['habia', 'aver', 'llendo', 'iva', 'haver', 'estava', 'hiba', 'tí', 'fué', 'dió', 'vió', 'avisame', 'dimelo']) assert.equal(lex.existe(w), false, w);
  for (const w of ['había', 'yendo', 'iba', 'haber', 'estaba', 'ti', 'fue', 'dio', 'vio', 'avísame', 'dímelo', 'buenos', 'buena', 'rato', 'dejaste', 'vosotros', 'respecto', 'vámonos']) assert.equal(lex.existe(w), true, w);
});

test('capa propia: el contexto elige el sentido', async () => {
  const { sinonimos } = await import('../app/js/sinonimos.js');
  const { significado } = await import('../app/js/significado.js');
  const L = lexico();
  assert.deepEqual(sinonimos(L, 'quiero', 'te quiero mucho').opciones, ['amo', 'adoro', 'aprecio']);
  assert.deepEqual(sinonimos(L, 'quiero', 'quiero un café').opciones, ['deseo', 'anhelo']);
  assert.match(sinonimos(L, 'banco', 'me senté en el banco del parque').texto, /banca o asiento/);
  assert.match(sinonimos(L, 'banco').texto, /de dinero: entidad bancaria\. Para banco, asiento: banca o asiento/);
  assert.deepEqual(sinonimos(L, 'plata', 'no tengo plata').opciones, ['dinero', 'efectivo']);
  assert.deepEqual(sinonimos(L, 'dijo', 'me dijo que venía').opciones, ['expresó', 'comentó', 'contó']);
  assert.match(sinonimos(L, 'mesa').texto, /no tiene un sinónimo corriente/);
  assert.match(significado(L, 'banco', 'fui al banco a sacar dinero').texto, /^En esa frase, banco significa: Empresa que guarda dinero/);
  assert.match(significado(L, 'pana').texto, /amigo de confianza/);
  assert.match(significado(L, 'xyzabc').texto, /No conozco la palabra/);
});

test('capa propia: España y América por igual', async () => {
  const { sinonimos } = await import('../app/js/sinonimos.js');
  const { significado } = await import('../app/js/significado.js');
  const L = lexico();
  assert.deepEqual(sinonimos(L, 'móvil').opciones, ['celular', 'teléfono']);
  assert.deepEqual(sinonimos(L, 'celular').opciones.includes('móvil'), true);
  assert.deepEqual(sinonimos(L, 'gafas').opciones, ['lentes', 'anteojos']);
  assert.deepEqual(sinonimos(L, 'piso', 'he alquilado un piso').opciones, ['apartamento', 'departamento']);
  assert.deepEqual(sinonimos(L, 'piso', 'se cayó al piso').opciones, ['suelo']);
  assert.match(significado(L, 'ordenador').texto, /computadora/);
  assert.match(significado(L, 'chévere').texto, /muy bueno/);
});

test('asociar por sonido: lo mal oído o mal escrito lleva a la palabra real', async () => {
  const { entender, codigoSonido, parecidas } = await import('../app/js/sonido.js');
  const L = lexico(); const ctx = { lex: L, pulidor: new Pulidor(L) };
  assert.equal(codigoSonido('zanahoria'), codigoSonido('sanaoria'));
  assert.equal(codigoSonido('lluvia'), codigoSonido('yubia'));
  assert.equal(codigoSonido('queso'), codigoSonido('keso'));
  assert.equal(codigoSonido('gente'), codigoSonido('jente'));
  assert.equal(parecidas(L, 'sanaoria')[0].palabra, 'zanahoria');
  for (const [dicho, es] of [['mur ciego lago', 'murciélago'], ['ex ce lente', 'excelente'], ['res y lien cia', 'resiliencia'], ['elec tro domes tico', 'electrodoméstico'], ['ipopótamo', 'hipopótamo'], ['exelente', 'excelente'], ['desarroyo', 'desarrollo']])
    assert.equal(entender(L, dicho, null).palabra, es, dicho);
  // las frases de verdad no se tocan
  for (const f of ['te quiero mucho', 'buenos días', 'hasta luego', 'por favor', 'la casa azul']) assert.equal(entender(L, f, null).aviso, '', f);
  assert.match(responder(ctx, 'deletrear', 'mur ciego lago').texto, /^He oído mur ciego lago\. Entiendo murciélago\. murciélago: eme de mano/);
  assert.match(responder(ctx, 'deletrear', 'sanaoria').texto, /^Se escribe zanahoria\. zanahoria: zeta de zapato/);
  assert.match(responder(ctx, 'deletrear', 'a traves').texto, /^a través: /);
  assert.match(responder(ctx, 'significado', 'procastinar').texto, /^Lo correcto es procrastinar/);
  assert.match(responder(ctx, 'deletrear', 'zxqw').texto, /ni encuentro nada que suene parecido/);
  assert.match(responder(ctx, 'deletrear', 'casa').texto, /^casa: ce de casa/);
});

test('dictado: los trozos sin sentido se juntan en la palabra que suenan, y las frases normales no se tocan', () => {
  const P = new Pulidor(lexico());
  const dicta = (t) => P.pulir('', { palabras: t.split(' ').map((w) => ({ w, pausa: 100 })) }).texto;
  assert.equal(dicta('ayer vi un mur ciego lago en la cueva'), 'Ayer vi un murciélago en la cueva.');
  assert.equal(dicta('el servicio fue ex ce lente gracias'), 'El servicio fue excelente, gracias.');
  assert.equal(dicta('eso es in creí ble de verdad'), 'Eso es increíble de verdad.');
  assert.equal(dicta('me duele el es ter non'), 'Me duele el esternón.');
  assert.equal(dicta('la res está en el corral'), 'La res está en el corral.');
  assert.equal(dicta('voy a la casa de mi mamá'), 'Voy a la casa de mi mamá.');
  assert.equal(dicta('ya te lo dije no es así'), 'Ya te lo dije, no es así.');
});

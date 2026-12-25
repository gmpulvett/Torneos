// V93: Atrás abre el cuadro de las líneas, en la siguiente sin ver. Uso: servidor en 8123 y node pruebas/variantes/prueba_atras.js [iphone|android]
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const modo = process.argv[2] || 'iphone';
// Partida: 1.e4 con dos variantes (1.d4, 1.c4). Dentro de 1.d4, cuatro líneas para las negras; dentro de la primera (1...d5), dos más en la jugada 2.
const PGN = '[Event "Atras"]\n[White "Uno"]\n[Black "Dos"]\n[Result "*"]\n\n1. e4 (1. d4 d5 (1... Nf6 2. c4) (1... e6 2. c4) (1... g6 2. c4) 2. c4 (2. Nf3 Nf6) 2... e6) (1. c4 c5) 1... e5 2. Nf3 *\n';
let fallos = 0;
const ok = (c, t) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }), p = await ctx.newPage();
  await p.route(/lichess|githubusercontent/, (r) => r.abort()); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  await p.addInitScript(() => { window.dichos = []; document.addEventListener('DOMContentLoaded', () => { for (const id of ['aviso', 'avisoYa']) { const z = document.getElementById(id); if (z) new MutationObserver(() => { const t = z.textContent.replace(/\u200B/g, '').trim(); if (t) window.dichos.push(t); }).observe(z, { childList: true, subtree: true, characterData: true }); } }); });
  const z = (ms) => p.waitForTimeout(ms);
  const foco = () => p.evaluate(() => { const f = document.activeElement; const n = f.getAttribute('aria-label') || f.textContent; return (n === '\u200B' ? f.textContent : n).trim(); });
  const abierto = () => p.evaluate(() => document.querySelector('#dlg').open);
  const ops = () => p.evaluate(() => [...document.querySelectorAll('#dlg[open] .columna button')].map((b) => (b.getAttribute('aria-label') || b.textContent).replace(/^\S+ líneas\. /, '')).join(' | '));
  const barra = async (n, ms) => { await p.evaluate((x) => { const b = [...document.querySelectorAll('.navPartida button')].find((y) => y.querySelector('span').textContent === x); b.focus(); b.click(); }, n); await z(ms || 1000); };
  // Se pulsa lo que tiene el foco, como un doble toque del lector.
  const dobleToque = async () => { await p.evaluate(() => document.activeElement.click()); await z(1000); };
  const elige = async (t) => { await p.evaluate((x) => [...document.querySelectorAll('#dlg[open] .columna button')].find((b) => (b.getAttribute('aria-label') || b.textContent).replace(/^\S+ líneas\. /, '').startsWith(x)).click(), t); await z(1000); };
  const ultimo = () => p.evaluate(() => window.dichos[window.dichos.length - 1] || '');
  const estado = () => p.evaluate(() => document.querySelector('.estado').textContent.trim());
  const caer = async (re, t) => { const f = await foco(); ok(re.test(f), t + ' — foco: ' + f); };
  const abrir = async () => { await p.goto('http://localhost:8123/#/bases'); await p.reload(); await z(1200); await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /atras/i.test(b.textContent)).click()); await z(1000); await p.evaluate(() => document.querySelector('#vista .lista button').click()); await z(2000); };

  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'atr-')), 'atras.pgn'); fs.writeFileSync(f, PGN);
  await p.goto('http://localhost:8123/#/bases'); await z(1500);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /Añadir archivos PGN/.test(b.textContent)).click())]);
  await fc.setFiles(f); await z(1500); await p.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /Guardar aquí/.test(b.textContent)).click()); await z(1200);
  await abrir();

  console.log('--- Primer nivel, en orden');
  await barra('Siguiente'); await caer(/^Tres líneas\. Principal, Eva cuatro$/, 'Siguiente: en Principal, como siempre');
  ok(await ops() === 'Principal, Eva cuatro | David cuatro | César cuatro | Ignorar variantes', 'con Siguiente, el cuadro de siempre: ' + await ops());
  await elige('David cuatro'); await caer(/^Siguiente$/, 'elegida una línea, en Siguiente');
  await barra('Atrás'); await caer(/^Tres líneas\. César cuatro$/, 'de la primera subvariante, a la segunda');
  ok(await ops() === 'Principal, Eva cuatro | David cuatro, vista | César cuatro | Quedarme aquí | Ignorar variantes', 'cuadro: ' + await ops());
  await dobleToque(); await caer(/^Siguiente$/, 'elegida, en Siguiente'); ok(/César cuatro/.test(await ultimo()), 'dice la jugada: ' + await ultimo());
  await barra('Siguiente'); await barra('Siguiente'); await caer(/^Atrás$/, 'fin de la variante: en Atrás');
  await dobleToque(); await caer(/Principal, Eva cuatro$/, 'vistas las dos: en Principal');
  await dobleToque(); await caer(/^Siguiente$/, 'Principal: en Siguiente'); ok(/^1, Eva cuatro/.test(await ultimo()), 'sigue la partida: ' + await ultimo());
  await barra('Atrás'); ok(/^Línea principal/.test(await ultimo()) && !(await abierto()), 'en la principal, Atrás no abre nada');

  console.log('--- Primer nivel, empezando por la segunda');
  await abrir(); await barra('Siguiente'); await elige('César cuatro'); await barra('Atrás'); await caer(/David cuatro$/, 'de la segunda, a la primera');
  await dobleToque(); await barra('Atrás'); await caer(/Principal, Eva cuatro$/, 'y después, Principal');

  console.log('--- Cuadro interior de cuatro líneas, empezando por la segunda');
  await abrir(); await barra('Siguiente'); await elige('David cuatro'); await barra('Siguiente');
  ok(await ops() === 'David cinco | caballo Félix seis | Eva seis | Gustavo seis | Atrás un nivel | Ignorar variantes', 'interior, sin «Principal» y con «Atrás un nivel»: ' + await ops());
  await caer(/^Cuatro líneas\. David cinco$/, 'Siguiente: en la primera');
  await elige('caballo Félix seis'); await barra('Siguiente'); await barra('Siguiente'); await caer(/^Atrás$/, 'fin: en Atrás');
  await dobleToque(); await caer(/Eva seis$/, 'a la tercera'); await dobleToque(); await barra('Atrás'); await caer(/Gustavo seis$/, 'a la cuarta');
  await dobleToque(); await barra('Atrás'); await caer(/David cinco$/, 'y a la primera, que faltaba');
  await dobleToque(); await barra('Siguiente'); await caer(/^Dos líneas\. César cuatro$/, 'dentro de la primera, otro cuadro'); await dobleToque(); await barra('Siguiente');
  await barra('Atrás'); await caer(/^Dos líneas\. caballo Félix tres$/, 'desde la primera línea interior, Atrás abre su propio cuadro'); await dobleToque();
  await barra('Atrás'); await caer(/^Dos líneas\. Atrás un nivel$/, 'vistas las dos: en «Atrás un nivel»');
  ok(await ops() === 'César cuatro, vista | caballo Félix tres, vista | Atrás un nivel | Quedarme aquí | Ignorar variantes', 'cuadro: ' + await ops());
  await dobleToque(); await caer(/^Cuatro líneas\. Atrás un nivel$/, 'sube al de cuatro, también vistas todas');
  await dobleToque(); await caer(/^Tres líneas\. César cuatro$/, 'sube al primero, en la que falta'); ok(!/Atrás un nivel/.test(await ops()), 'en el primero no hay «Atrás un nivel»');

  console.log('--- Quedarme aquí, la X y la primera línea interior de cuatro');
  await elige('Quedarme aquí'); ok(!(await abierto()) && /Posición inicial/.test(await estado()) && /Posición inicial/.test(await ultimo()), 'se queda y lo dice: ' + await ultimo()); await caer(/^Siguiente$/, 'en Siguiente');
  await abrir(); await barra('Siguiente'); await elige('David cuatro'); await barra('Siguiente'); await elige('David cinco'); await barra('Atrás'); await caer(/caballo Félix seis$/, 'de la primera a la segunda; las marcas anteriores se borraron al salir');
  ok(await ops() === 'David cinco, vista | caballo Félix seis | Eva seis | Gustavo seis | Atrás un nivel | Quedarme aquí | Ignorar variantes', 'cuadro: ' + await ops());
  await p.evaluate(() => document.querySelector('#dlg .cabDialogo button[aria-label="Cerrar"]').click()); await z(1000); ok(/d4/.test(await estado()), 'con la X, en 1.d4: ' + await estado());
  await barra('Atrás'); await caer(/^Tres líneas\. César cuatro$/, 'Atrás desde el punto interior: al de fuera'); await elige('Quedarme aquí');

  console.log('--- Ignorar variantes y cuadro apagado');
  await barra('Siguiente'); await elige('David cuatro'); await barra('Atrás'); await elige('Ignorar variantes'); ok(/Eva cuatro/.test(await ultimo()), 'va por la principal: ' + await ultimo()); await caer(/^Siguiente$/, 'en Siguiente');
  await barra('Inicio'); await barra('Siguiente'); ok(!(await abierto()), 'ya no sale el cuadro');
  await p.evaluate(() => window.App.ponerAjuste('cuadroVar', false)); await abrir();
  await p.evaluate(() => [...document.querySelectorAll('.jugadas button')].find((b) => /Nf3|Cf3/.test(b.textContent)).click()); await z(900);
  await barra('Atrás'); ok(!(await abierto()), 'ajuste apagado: Atrás retrocede sin cuadro — ' + await estado()); await caer(/^Atrás$/, 'y se queda en Atrás');
  await p.evaluate(() => window.App.ponerAjuste('cuadroVar', true));
  console.log('Errores de página: ' + (err.join(' | ') || 'ninguno')); if (err.length) fallos++;
  console.log(fallos ? fallos + ' FALLOS' : 'Todo bien'); await nav.close();
})();

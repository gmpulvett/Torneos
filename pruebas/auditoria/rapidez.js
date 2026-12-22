// Rapidez con un teléfono lento simulado (procesador seis veces más lento): cuánto tarda cada cosa desde el toque hasta que la pantalla está lista.
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const path = require('path'), fs = require('fs');
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const cdp = await ctx.newCDPSession(p); const z = (ms) => p.waitForTimeout(ms);
  // Una base grande: 3000 partidas, y un libro de una sola partida con 1500 jugadas y comentarios.
  const D = path.join(__dirname, 'datos'), una = fs.readFileSync(path.join(D, 'origen.txt'), 'utf8'); let grande = ''; for (let i = 0; i < 10; i++) grande += una + '\n';
  fs.writeFileSync(path.join(D, 'tres_mil.pgn'), grande);
  const { Chess } = globalThis.ChessLib; const c = new Chess(); let mov = ''; let k = 0;
  for (let i = 0; i < 1500; i++) { const ms = c.moves(); if (!ms.length || c.isDraw()) { c.reset(); mov += ' *\n\n[Event "sigue"]\n\n'; continue; } const m = ms[(i * 7 + 3) % ms.length]; if (c.turn() === 'w') mov += c.moveNumber() + '. '; c.move(m); mov += m + (i % 4 === 0 ? ' {Comentario número ' + i + ' para medir la lectura de un libro largo.} ' : ' '); k++; }
  fs.writeFileSync(path.join(D, 'libro_largo.pgn'), '[Event "Libro largo"]\n[White "Capítulo único"]\n[Result "*"]\n\n' + mov.split('[Event "sigue"]')[0].trim() + '\n');
  await p.goto('http://localhost:8123/#/bases'); await z(1200);
  const pulsa = async (t, d) => p.evaluate(([t, d]) => { const caja = d ? document.querySelector(d) : (document.querySelector('dialog[open]#dlg') || document.body); const b = [...caja.querySelectorAll('button, a[href]')].find((x) => x.getClientRects().length && ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [t, d || '']);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), pulsa('Añadir un PGN de tus archivos')]); await fc.setFiles([path.join(D, 'tres_mil.pgn'), path.join(D, 'libro_largo.pgn')]); await z(900);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const medir = async (que, hacer, lista) => { const t0 = Date.now(); await hacer(); await p.waitForFunction(lista, null, { timeout: 60000, polling: 20 }); const ms = Date.now() - t0; console.log(String(ms).padStart(6) + ' ms  ' + que); await z(900); return ms; };
  await medir('importar 3020 partidas y un libro (dos archivos)', () => pulsa('Guardar aquí'), () => /Base de datos, tres mil/.test(document.querySelector('#vista').textContent + [...document.querySelectorAll('#vista [aria-label]')].map((x) => x.getAttribute('aria-label')).join(' ')));
  await medir('abrir la base de 3020 partidas', () => pulsa('Base de datos, tres mil'), () => document.querySelectorAll('.lista .tarjeta').length >= 50);
  await medir('buscar «Núñez, José 150» en la base', async () => { await p.fill('#buscaBase', 'José 150'); await pulsa('Buscar'); }, () => /de 3020/.test(document.querySelector('p.nota[role=status]').textContent));
  await medir('abrir una partida de la base', () => pulsa('Núñez, José 150'), () => !!document.querySelector('.navPartida') && document.querySelectorAll('#tablero button').length === 64);
  let tot = 0; for (let i = 0; i < 10; i++) tot += await (async () => { const t0 = Date.now(); const antes = await p.evaluate(() => document.querySelector('.estado span').textContent); await pulsa('Siguiente', '.navPartida'); await p.waitForFunction((a) => document.querySelector('.estado span').textContent !== a || !!document.querySelector('#dlg[open]'), antes, { polling: 10 }); if (await p.evaluate(() => document.querySelector('#dlg').open)) { await z(350); await pulsa('Principal'); await z(200); } return Date.now() - t0; })();
  console.log(String(Math.round(tot / 10)).padStart(6) + ' ms  pasar una jugada con Siguiente (media de 10)');
  await medir('abrir el menú principal', () => p.evaluate(() => document.querySelector('#btnMenu').click()), () => document.querySelector('#menu').open); await p.evaluate(() => document.querySelector('#menu').close());
  await medir('abrir el menú de la partida', () => p.evaluate(() => document.querySelector('#btnPartida').click()), () => document.querySelector('#dlg').open); await p.evaluate(() => document.querySelector('#dlg').close()); await z(300);
  await p.goto('http://localhost:8123/#/bases'); await z(2500);
  await pulsa('Base de datos, libro largo'); await z(3000);
  await medir('abrir un libro de ' + k + ' jugadas con 375 comentarios', () => pulsa('1. '), () => !!document.querySelector('.navPartida') && document.querySelectorAll('.jugadas button').length > 100);
  await medir('pasar una jugada en ese libro', () => pulsa('Siguiente', '.navPartida'), () => /1\. /.test(document.querySelector('.estado span').textContent));
  const toca = async (c) => p.evaluate((n) => { const b = [...document.querySelectorAll('#tablero button')].find((x) => (x.getAttribute('aria-label') || '').startsWith(n)); if (b) { b.focus(); b.click(); } return !!b; }, c);
  await medir('torneos: lista en juego', () => p.goto('http://localhost:8123/#/'), () => document.querySelectorAll('.lista .tarjeta').length >= 3);
  await medir('abrir un torneo', () => pulsa('Torneo de prueba', '.lista'), () => /Carlsen/.test(document.querySelector('#vista').textContent));
  await medir('abrir una partida en juego', () => pulsa('Carlsen', '.lista'), () => !!document.querySelector('.navPartida'));
  console.log('Errores de página: ' + (err.length ? err.join(' | ') : 'ninguno')); await nav.close();
})();

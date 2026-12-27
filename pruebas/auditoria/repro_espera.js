// Milisegundos entre que cambia el tablero y se dice la jugada, y ritmo entre jugadas (V103). node pruebas/auditoria/repro_espera.js iphone|android ; PUERTO=8124 para otra copia
const { chromium, devices } = require('playwright'), M = require('./mock.js'); const U = 'http://localhost:' + (process.env.PUERTO || 8123) + '/';
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const sonido of [false, true]) {
    const ctx = await nav.newContext({ ...devices[process.argv[2] === 'android' ? 'Pixel 7' : 'iPhone 13'], serviceWorkers: 'block' }), p = await ctx.newPage(); await M.instalar(p); p.on('pageerror', (e) => console.log('ERROR ' + e)); const z = (ms) => p.waitForTimeout(ms);
    await p.goto(U + '#/tablero'); await z(1300); await p.evaluate((s) => { App.ponerAjuste('sonido', s); App.ponerAjuste('velRepro', 2); }, sonido);
    await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => ((b.getAttribute('aria-label') || '') + b.textContent).includes('Partida nueva')).click()); await z(1800);
    for (const j of ['e2 e4', 'e7 e5', 'g1 f3', 'b8 c6', 'f1 b5', 'g8 f6', 'e1 g1']) for (const c of j.split(' ')) { await p.evaluate((c) => document.querySelector('[data-c="' + c + '"]').click(), c); await z(250); }
    const boton = (t) => p.evaluate((t) => [...document.querySelectorAll('.navPartida button')].find((b) => (b.getAttribute('aria-label') + b.textContent).includes(t)).click(), t);
    await boton('Inicio'); await z(1200);
    await p.evaluate(() => { window.R = []; let t = 0, u = 0; new MutationObserver((l) => { if (l.some((x) => x.target.id === 'avisoYa' && x.addedNodes.length)) R.push(Math.round(performance.now() - t) + ' ms «' + document.getElementById('avisoYa').textContent.replace(/\u200B/g, '') + '»'); }).observe(document.getElementById('avisoYa'), { childList: true });
      new MutationObserver(() => { const n = performance.now(); if (n - u > 60) { R.push('  tablero, ' + (t ? Math.round(n - t) + ' ms después' : 'primera')); t = n; } u = n; }).observe(document.getElementById('tablero'), { childList: true, subtree: true }); });
    await boton('Reproducir'); await z(15500); console.log('SONIDO ' + (sonido ? 'SÍ' : 'NO') + ', reproducción:\n' + (await p.evaluate(() => R.splice(0))).join(' | '));
    await boton('Inicio'); await z(1200); await p.evaluate(() => R.splice(0)); await boton('Siguiente'); await z(1500); console.log('a mano: ' + (await p.evaluate(() => R.splice(0))).join(' | ')); await ctx.close();
  }
  await nav.close();
})();

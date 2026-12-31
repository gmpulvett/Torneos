// Cuánto tardan en salir las primeras partidas al tocar un torneo de la lista, en juego y terminado (V105; Daniel: «tienen que cargarse instantáneamente, como siempre»).
// node primeras.js iphone|android. PUERTO=8124 para medir otra copia de la aplicación.
const { chromium, devices } = require('playwright'), falso = require('./lichess_falso.js'); const modo = process.argv[2] || 'iphone', U = 'http://localhost:' + (process.env.PUERTO || 8123) + '/';
(async () => {
  for (const [nombre, op] of [['fichas abiertas', {}], ['fichas cerradas, con copia', { fichas: 0, copias: true, indice: ['ENVIVOA1', 'ENVIVOB1'] }], ['fichas cerradas, sin copia', { fichas: 0, indice: ['ENVIVOA1', 'ENVIVOB1', 'FESTIVA1', 'FESTIVB1', 'FESTIVC1'] }]]) {
    const T = await falso(Object.assign({ demora: 120 }, op)), nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: T.args }), r = [];
    for (const [t, seccion] of [['ENVIVOA1', ''], ['FESTIVA1', 'Finalizados'], ['FESTIVB1', 0], ['FESTIVC1', 0]]) {
      const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block', ignoreHTTPSErrors: true }), p = await ctx.newPage(); await p.goto(U); await p.waitForTimeout(1800);
      if (seccion) { await p.evaluate((s) => [...document.querySelectorAll('.secciones button')].find((b) => b.textContent.includes(s)).click(), seccion); await p.waitForTimeout(900); }
      const ms = await p.evaluate(([t, tocar]) => new Promise((ok) => { const a = performance.now(); if (tocar) document.querySelector('[data-t="' + t + '"]').click(); else location.hash = '#/torneo/' + t;
        const i = setInterval(() => { const n = document.querySelectorAll('#vista .lista .tarjeta[data-id]').length, e = document.querySelector('#vista .error'); if (n || e || performance.now() - a > 12000) { clearInterval(i); ok(e ? 'aviso de ocupado' : n ? Math.round(performance.now() - a) + ' ms' : 'nada en 12 s'); } }, 10); }), [t, seccion !== 0]);
      r.push(t + ': ' + ms); await ctx.close();
    }
    console.log(nombre + ' -> ' + r.join(' | ')); await nav.close(); T.cerrar();
  }
  process.exit(0);
})();

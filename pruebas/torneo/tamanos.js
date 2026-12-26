// La pantalla de un torneo con grupos en muchos tamaños: nada se sale, ningún texto se corta y ningún botón pisa a otro. node pruebas/torneo/tamanos.js [carpeta de capturas].
const { chromium } = require('playwright'); const M = require('../auditoria/mock.js'); const FOTOS = process.argv[2];
const G = (n) => 'FIDE World Rapid & Blitz Championships 2026 | ' + n, L = ['Rapid | Open | Boards 1-30', 'Rapid | Open | Boards 31+', 'Rapid | Women', 'Blitz | Stage 1 | Open | Boards 1-30', 'Blitz | Stage 1 | Open | Boards 31+', 'Blitz | Stage 1 | Women', 'Blitz | Stage 2 | Open', 'Blitz | Stage 2 | Women'];
const OTROS = ['Open A', 'Open B (Elo < 2000)', 'Veteranos +65', 'Femenino', 'Sub-12 absoluto con un nombre largo de verdad', 'Sub-8'];
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); let mal = 0, n = 0;
  for (const caso of ['rapidas', 'blitz', 'otros']) for (const [w, h] of [[320, 568], [360, 740], [390, 844], [430, 932], [568, 320], [844, 390], [768, 1024], [1024, 768], [1366, 900]]) for (const letra of [17, 24]) for (const tema of ['claro', 'oscuro']) {
    if (letra === 24 && tema === 'oscuro') continue;
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: true }), p = await ctx.newPage(); await M.instalar(p);
    const ns = caso === 'otros' ? OTROS : L, k = caso === 'blitz' ? 3 : 0, tours = ns.map((x, i) => Object.assign({ id: 'GRUPOS0' + i, name: x, active: !(caso === 'blitz' && i < 3) }, i === k ? { live: true } : {}));
    await p.route(/lichess\.org\/api\/broadcast\/(GRUPOS|-\/-)/, (r) => { const u = r.request().url(), i = k, tour = { id: 'GRUPOS0' + i, name: G(ns[i]), info: { format: '13 rondas', tc: '15+10', location: 'Doha', website: 'https://example.org' }, dates: [Date.now()] }, rs = [{ id: 'RONDX001', name: 'Round 1', finished: true }, { id: 'RONDX002', name: 'Round 2', ongoing: true }];
      const o = u.includes('/-/-/') ? { tour, round: rs[u.endsWith('1') ? 0 : 1], games: Array.from({ length: 9 }, (_, j) => ({ id: 'JUEGO00' + j, fen: M.pos(['e4']).fen, lastMove: 'e2e4', status: '*', players: [{ name: 'Vachier-Lagrave, Maxime', title: 'GM', rating: 2719 }, { name: 'Praggnanandhaa, R', title: 'GM', rating: 2758 }] })) } : { tour, rounds: rs, group: { id: 'g', name: 'FIDE World Rapid & Blitz Championships 2026', tours }, defaultRoundId: 'RONDX002' };
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) }); });
    await p.goto('http://localhost:' + (process.env.PUERTO || 8123) + '/#/torneo/GRUPOS0' + k + '/RONDX001'); await p.waitForTimeout(900);
    await p.evaluate(([t, l]) => { document.documentElement.dataset.tema = t; if (l !== 17) document.body.style.fontSize = l + 'px', document.documentElement.style.fontSize = (l - 1) + 'px'; }, [tema, letra]); await p.waitForTimeout(150);
    const r = await p.evaluate(() => { const m = [], bs = [...document.querySelectorAll('#vista button')].filter((b) => b.offsetParent && !b.closest('.barraExportar')); for (const e of document.querySelectorAll('#vista *')) if (!e.closest('.lista') && e.getBoundingClientRect().right > innerWidth + 1) m.push('ancho ' + e.className); // las tarjetas, con la letra muy grande, ya se salían en la V96
      for (const b of bs) { if (b.scrollWidth > b.clientWidth + 1 && !b.closest('.lista')) m.push('cortado: ' + b.textContent); const c = b.getBoundingClientRect(); if (c.height < 44) m.push('bajo ' + c.height + ': ' + b.textContent); for (const o of bs) { const d = o.getBoundingClientRect(); if (o !== b && c.left < d.right - 1 && d.left < c.right - 1 && c.top < d.bottom - 1 && d.top < c.bottom - 1) m.push('pisa ' + b.textContent + ' / ' + o.textContent); } }
      const e = document.querySelector('.barraExportar button').getBoundingClientRect(); if (e.right > innerWidth || e.bottom > innerHeight || e.right < innerWidth - 40) m.push('exportar'); if (document.querySelectorAll('.losGrupos .activo').length !== 1) m.push('marca'); return m; });
    n++; if (r.length) { mal++; console.log('MAL', caso, w + 'x' + h, letra, tema, r.slice(0, 4)); }
    if (FOTOS) await p.screenshot({ path: `${FOTOS}/t_${caso}_${w}x${h}_${letra}_${tema}.png` }); await ctx.close();
  }
  console.log(n + ' pantallas, ' + mal + ' con fallos'); await nav.close(); process.exit(mal ? 1 : 0);
})();

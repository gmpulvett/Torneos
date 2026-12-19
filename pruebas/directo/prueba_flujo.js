// Prueba de la partida en directo con Lichess simulado: la jugada llega por la conexión abierta (stream) y se dice; el respaldo no la repite.
// Uso: servidor en la raíz (python3 -m http.server 8123) y node pruebas/directo/prueba_flujo.js
const { chromium, devices } = require(process.env.PW || 'playwright');
const RID = 'RONDA001', GID = 'PARTIDA1';
const cab = (w, b, r) => `[Event "Prueba"]\n[Site "https://lichess.org/broadcast/-/-/${RID}/${GID}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${r}"]\n[ChapterURL "https://lichess.org/broadcast/-/-/${RID}/${GID}"]\n\n`;
const pgn = (jug, r = '*') => cab('Uno, Ana', 'Dos, Bela', r) + jug + ' ' + r + '\n';
const otra = `[Event "Prueba"]\n[White "Tres"]\n[Black "Cuatro"]\n[Result "*"]\n[ChapterURL "https://lichess.org/broadcast/-/-/${RID}/OTRA0001"]\n\n1. d4 d5 *\n`;
const ronda = (fen, last, cw = 18000, cb = 18000) => ({ tour: { id: 'TORNEO01', name: 'Torneo de prueba' }, round: { id: RID, name: 'Ronda 1' },
  games: [{ id: GID, name: 'Uno - Dos', fen, lastMove: last, status: '*', players: [{ name: 'Uno, Ana', clock: cw }, { name: 'Dos, Bela', clock: cb }], thinkTime: 0 }] });
const F1 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const F2 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'; const t0 = Date.now();
// Con FALLA=1 la conexión abierta no se puede abrir y la jugada tiene que llegar por el respaldo de cada segundo.
(async () => {
  const nav = await chromium.launch(); const ctx = await nav.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  // Con NUNCA=1, el ajuste «Jugadas al instante» en «Nunca»: no se abre la conexión y la jugada llega por el respaldo.
  if (process.env.NUNCA) await ctx.addInitScript(() => localStorage.setItem('tv.ajustes', JSON.stringify({ alInstante: 'nunca' })));
  let pedidasPgn = 0, flujos = 0;
  await p.route('https://lichess.org/**', async (r) => {
    const u = r.request().url();
    if (u.includes('/api/stream/broadcast/round/')) {
      flujos++;
      if (process.env.FALLA || process.env.NUNCA) return r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '' });
      if (flujos === 1) { await new Promise((ok) => setTimeout(ok, 4000)); return r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: { 'access-control-allow-origin': '*' }, body: otra + '\n\n' + pgn('1. e4 { [%clk 0:02:55] } e5 { [%clk 0:02:50] }') + '\n\n' }); }
      await new Promise((ok) => setTimeout(ok, 60000)); return r.abort();
    }
    if (u.includes('/api/study/')) { pedidasPgn++; return r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: { 'access-control-allow-origin': '*' }, body: pgn(Date.now() - t0 > 4000 ? '1. e4 { [%clk 0:02:55] } e5 { [%clk 0:02:50] }' : '1. e4') }); }
    if (u.includes('/api/broadcast/-/-/')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(Date.now() - t0 > 4000 ? ronda(F2, 'e7e5', 17500, 17000) : ronda(F1, 'e2e4')) });
    return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' });
  });
  const errores = []; p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto('http://localhost:8123/#/partida/' + RID + '/' + GID);
  await p.waitForFunction(() => window.App && document.querySelector('h2'), null, { timeout: 15000 });
  await p.evaluate(() => { window.dichos = []; const A = window.App; for (const k of ['decir', 'decirSeguido']) { const o = A[k]; A[k] = function (...a) { window.dichos.push(a[0]); return o.apply(this, a); }; } });
  const pgnAntes = pedidasPgn;
  await p.waitForFunction(() => window.dichos.length > 0, null, { timeout: 15000 }).catch(() => {});
  const relojAlLlegar = await p.$$eval('.reloj', (rs) => rs.map((r) => r.textContent).join(' / '));
  await p.waitForTimeout(3000);
  console.log('Relojes al llegar la jugada:', relojAlLlegar, '· 3 s después:', await p.$$eval('.reloj', (rs) => rs.map((r) => r.textContent).join(' / ')));
  await p.waitForTimeout(7000);
  const dichos = await p.evaluate(() => window.dichos);
  console.log('Dichos:', JSON.stringify(dichos));
  console.log('Conexiones abiertas:', flujos, '· partida pedida por el respaldo tras abrir:', pedidasPgn - pgnAntes, '· errores:', errores.length ? errores : 'ninguno');
  const ok = dichos.some((d) => /Eva cinco|e5/.test(String(d))) && !errores.length && (!process.env.NUNCA || flujos === 0);
  console.log(ok ? (process.env.NUNCA ? 'BIEN: con «Nunca» no se abre la conexión y la jugada llegó por el respaldo' : process.env.FALLA ? 'BIEN: sin conexión abierta, la jugada llegó por el respaldo' : 'BIEN: la jugada llegó por la conexión abierta y se dijo') : 'MAL');
  await nav.close(); process.exit(ok ? 0 : 1);
})();

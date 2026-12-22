// Una retransmisión de ajedrez 960: la aplicación avisa y el PGN que se comparte o se guarda va entero.
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E; const path = require('path'), fs = require('fs');
const modo = process.argv[2] || 'iphone';
let fallos = 0; const ok = (c, t, extra) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c || extra == null ? '' : '  -> ' + JSON.stringify(extra).slice(0, 400))); if (!c) fallos++; };
const cab = `[Event "Freestyle"]\n[Variant "Chess960"]\n[SetUp "1"]\n[FEN "nrbqkbrn/pppppppp/8/8/8/8/PPPPPPPP/NRBQKBRN w KQkq - 0 1"]\n[White "Carlsen, Magnus"]\n[Black "Sethuraman, S.P."]\n[Result "*"]\n[ChapterURL "https://lichess.org/broadcast/-/-/${M.RID}/PARTIDA1"]\n\n`;
const A1 = '1. e4 e5 2. Ng3 Ng6 3. Bc4 Bc5 4. d3 d6 5. Be3 Be6 6. Qd2 Qd7 7. Nb3 Nb6 *', A2 = '1. e4 e5 2. Ng3 Ng6 3. Bc4 Bc5 4. d3 d6 5. Be3 Be6 6. Qd2 Qd7 7. Nb3 Nb6 8. O-O-O O-O 9. h4 *';
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block', acceptDownloads: true }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms); const dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const pulsa = async (texto, donde) => { const r = await p.evaluate(([t, d]) => { const caja = d ? document.querySelector(d) : (document.querySelector('dialog[open]#dlg') || document.body); const b = [...caja.querySelectorAll('button, a[href]')].find((x) => x.getClientRects().length && ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [texto, donde || '']); if (!r) console.log('     (no encontrado: ' + texto + ')'); await z(700); return r; };
  const G = E.partidas[0]; G.crudo = cab + A1; G.fen = 'nrbqkbr1/pppppppp/1n6/8/8/1N6/PPPPPPPP/1RBQKBRN w KQkq - 0 8'; G.last = 'a8b6';
  await p.goto('http://localhost:8123/#/partida/' + M.RID + '/PARTIDA1'); await z(2500);
  let d = await dichos(); ok(!d.length && await p.evaluate(() => !document.querySelector('#vista p.nota[role=status]:not([hidden])')), 'Antes del enroque: se abre normal, sin avisos', d);
  ok(/7\.\.\. Cb6/.test(await p.evaluate(() => document.querySelector('.estado span').textContent)), 'Posición actual');
  G.crudo = cab + A2; G.fen = 'x'; G.last = 'h2h4'; await z(3500);
  d = await dichos(); ok(d.some((x) => /ajedrez 960/.test(x)), 'Al llegar el enroque que no se puede leer: se dice por qué la partida deja de avanzar', d);
  ok(await p.evaluate(() => /ajedrez 960/.test((document.querySelector('#vista p.nota[role=status]:not([hidden])') || {}).textContent || '')), 'Y queda escrito encima del tablero');
  await z(3000); d = await dichos(); ok(!d.some((x) => /ajedrez 960/.test(x)), 'El aviso se dice una sola vez', d);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), (async () => { await p.click('#btnPartida'); await z(500); await pulsa('Compartir y exportar'); await pulsa('Compartir el PGN de esta partida'); await z(700); await pulsa('Descargar el archivo'); })()]);
  const f = path.join(__dirname, 'c960_' + modo + '.pgn'); await dl.saveAs(f); const t = fs.readFileSync(f, 'utf8');
  ok(/8\. O-O-O O-O 9\. h4/.test(t.replace(/\s+/g, ' ')) && /Chess960/.test(t), 'Compartir el PGN: sale la partida entera, con las jugadas que la aplicación no enseña', t.slice(-120));
  ok(!err.length, 'Sin errores de página', err);
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

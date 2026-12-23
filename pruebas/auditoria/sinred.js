// Sin internet y con Lichess caído: qué se dice, dónde queda el lector y qué sigue funcionando. Uso: node sinred.js iphone|android
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E;
const modo = process.argv[2] || 'iphone';
let fallos = 0; const ok = (c, t, extra) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c || extra == null ? '' : '  -> ' + JSON.stringify(extra).slice(0, 400))); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms); const dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const foco = () => p.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? (a.id ? '#' + a.id + ' ' : '') + (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 60) : 'NADA'; });
  const texto = () => p.evaluate(() => document.querySelector('#vista').textContent.replace(/\s+/g, ' ').trim().slice(0, 260));
  const pulsa = async (t, d) => { const r = await p.evaluate(([t, d]) => { const caja = d ? document.querySelector(d) : (document.querySelector('dialog[open]#dlg') || document.body); const b = [...caja.querySelectorAll('button, a[href]')].find((x) => x.getClientRects().length && ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [t, d || '']); if (!r) console.log('     (no encontrado: ' + t + ')'); await z(700); return r; };
  // Con conexión: se abre una partida terminada y otra en juego, para que queden en el portapapeles
  await p.goto('http://localhost:8123/#/partida/' + M.RID + '/PARTIDA2'); await z(1800);
  await p.goto('http://localhost:8123/#/partida/' + M.RID + '/PARTIDA1'); await z(1800); await dichos();
  // Se va la conexión con la partida en juego abierta
  E.cortar = true; await z(6000);
  let d = await dichos(); ok(!d.some((x) => /Conexión perdida/.test(x)), 'Un corte corto con la partida abierta no se dice (solo a los tres minutos)', d);
  ok(!err.length, 'Sin errores de página durante el corte', err);
  // Torneos sin conexión
  await p.goto('http://localhost:8123/#/'); await z(1500);
  let t = await texto(); ok(/No hay conexión con Lichess/.test(t) && /Sin internet puedes usar/.test(t), 'Torneos sin conexión: lo dice y recuerda lo que sí funciona', t);
  let f = await foco(); ok(f !== 'NADA', 'El lector no se queda perdido', f);
  // Un torneo sin conexión
  await p.goto('http://localhost:8123/#/torneo/OTRO0001'); await z(1500); t = await texto(); ok(/No hay conexión con Lichess/.test(t) && /Reintentar/.test(t), 'Abrir un torneo sin conexión: mensaje y botón Reintentar', t);
  f = await foco(); ok(/Reintentar|Torneo/.test(f), 'El lector queda en Reintentar o en el título', f);
  // Portapapeles: la partida vista se abre sin conexión
  await p.goto('http://localhost:8123/#/portapapeles'); await z(1200); await pulsa('Uno, Ana', '.lista'); await z(1500);
  t = await texto(); ok(/Uno/.test(t) && /Siguiente/.test(t) && !/Reintentar/.test(t) && !/Sin conexión/.test(t), 'Partida ya vista y terminada, sin conexión: se abre entera desde el portapapeles, sin avisos (V87)', t.slice(0, 120));
  { const t0 = Date.now(); await p.evaluate(() => { const b = [...document.querySelectorAll('.navPartida button')].find((x) => /Siguiente/.test(x.textContent)); b.focus(); b.click(); });
    await p.waitForFunction(() => window.dichos.some((x) => /1, David cuatro/.test(x)), null, { timeout: 8000, polling: 30 }).catch(() => {});
    d = await dichos(); ok(d.some((x) => /1, David cuatro/.test(x)), 'Y se pueden pasar sus jugadas', d); console.log('     primera jugada dicha a los ' + (Date.now() - t0) + ' ms de pulsar Siguiente (partida abierta desde el portapapeles)'); }
  // Lo que no necesita internet
  await p.goto('http://localhost:8123/#/tablero'); await z(900); await pulsa('Partida nueva'); await z(1200); ok(await p.evaluate(() => document.querySelectorAll('#tablero button').length === 64), 'Tablero de análisis sin conexión');
  await pulsa('Motor', '.navPartida'); await z(4000); ok(await p.evaluate(() => /Stockfish/.test(document.querySelector('.sugerida h2').textContent)), 'El motor arranca sin conexión', await p.evaluate(() => document.querySelector('.sugerida h2').textContent));
  await pulsa('Motor', '.navPartida');
  await p.goto('http://localhost:8123/#/clasificacion/' + M.TID); await z(900);
  // Vuelve la conexión
  E.cortar = false; await p.goto('http://localhost:8123/#/'); await z(1800); ok(/Torneo de prueba/.test(await texto()), 'Al volver la conexión, los torneos cargan');
  ok(!err.length, 'Sin errores de página', err);
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

// Lichess pide esperar (429) o se cae: lo visto sigue en pantalla con su hora y se pone al día solo (V87). node limite.js iphone|android [red]
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E;
const modo = process.argv[2] || 'iphone', corta = (si) => { if (process.argv[3] === 'red') E.cortar = si; else E.limite = si; };
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); p.on('pageerror', (e) => { if (/MutationObserver/.test(String(e))) return; // la página en blanco de la prueba
     mal++; console.log('ERROR ' + e); });
  // La espera de un minuto, en 5 segundos.
  await p.route('**/app.js*', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('+ 61000', '+ 5000') }); });
  const z = (ms) => p.waitForTimeout(ms), U = 'http://localhost:8123/';
  const ver = () => p.evaluate(() => ({ nota: [...document.querySelectorAll('#vista .nota')].filter((x) => !x.hidden).map((x) => x.textContent).join(' / '), n: document.querySelectorAll('#vista .tarjeta').length, err: !!document.querySelector('.error'), tab: !!document.querySelector('#tablero'), foco: (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').slice(0, 40) }));
  const ir = async (h) => { await p.goto('about:blank'); await p.goto(U + '#/' + h); await z(1300); };
  await ir(''); await ir('torneo/' + M.TID + '/' + M.RID); await z(1200); await ir('partida/' + M.RID + '/PARTIDA1'); await z(1500); await ir(''); await z(2000);
  corta(true);
  await ir(''); let v = await ver(); ok('lista de torneos conservada tras cerrar y abrir', v.n === 3 && /Sin conexión con Lichess/.test(v.nota) && !v.err, v);
  corta(false); await z(9500); v = await ver(); ok('la lista se pone al día sola, sin mover el foco', v.n === 3 && !/Sin conexión/.test(v.nota) && /Torneo de prueba/.test(v.foco), v);
  corta(true); await ir('torneo/' + M.TID + '/' + M.RID); v = await ver(); ok('torneo conservado', v.n === 3 && /Sin conexión con Lichess/.test(v.nota) && !v.err, v);
  corta(false); await z(17000); v = await ver(); ok('el torneo se pone al día', !/Sin conexión/.test(v.nota), v.nota);
  corta(true); await ir('partida/' + M.RID + '/PARTIDA1'); v = await ver(); ok('partida en juego conservada, con tablero', v.tab && /Sin conexión con Lichess/.test(v.nota) && !v.err, v);
  const rel = () => p.evaluate(() => document.querySelector('.marcador').textContent); const a = await rel(); await z(2500); ok('el reloj sigue corriendo desde la hora de los datos', a !== await rel(), a);
  E.partidas[0].sans.push('Nf3', 'Nc6'); corta(false); await z(9000); v = await ver();
  const d = await p.evaluate(() => window.dichos.slice(-4)); ok('la partida se pone al día y dice las jugadas', !/Sin conexión/.test(v.nota) && /caballo/i.test(d.join(' ')), d); const b = await rel(); await z(2200); ok('los relojes vuelven a andar', b !== await rel());
  // Sin nada guardado: mensaje claro y se carga solo.
  await p.evaluate(() => caches.delete('datos-1')); corta(true); await ir(''); v = await ver(); ok('sin nada guardado, se dice', /ocupado|conexión/.test(v.nota), v.nota);
  corta(false); await z(10000); v = await ver(); ok('y se carga sola', v.n === 3, v);
  E.pedidas.pgn = 0; await ir('partida/' + M.RID + '/PARTIDA1'); E.pedidas.pgn = 0; await z(10000); // Una por segundo, como siempre: Lichess la renueva cada dos y el teléfono no repite la petición antes, así que la mitad no salen a la red.
  ok('peticiones de la partida en 10 s: una por segundo', E.pedidas.pgn <= 11, E.pedidas.pgn);
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); await nav.close();
})();

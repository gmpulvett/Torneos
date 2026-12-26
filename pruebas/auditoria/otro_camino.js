// Lichess cierra solo las fichas de torneo y de ronda (redes de privacidad, V87): todo tiene que seguir en vivo por el PGN de la ronda, sin aviso. node otro_camino.js iphone|android
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E; const modo = process.argv[2] || 'iphone';
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); p.on('pageerror', (e) => { mal++; console.log('ERROR ' + e); });
  const z = (ms) => p.waitForTimeout(ms); E.limite = 'ficha';
  const lista = () => p.evaluate(() => ({ notas: [...document.querySelectorAll('#vista .nota')].filter((x) => !x.hidden).map((x) => x.textContent), t: [...document.querySelectorAll('#vista .tarjeta')].map((x) => x.getAttribute('aria-label')), minis: document.querySelectorAll('.miniTab').length, err: !!document.querySelector('.error') }));
  await p.goto('http://localhost:8123/'); await z(1500); await p.click('text=Torneo de prueba'); await z(1800);
  let v = await lista(); ok('el torneo se abre la primera vez, sin nada guardado', !v.err && v.t.length === 3 && v.minis === 3 && !/Sin conexión/.test(v.notas.join()), v);
  const cab = () => p.evaluate(() => { const b = [...document.querySelectorAll('.botonesRonda button')].find((x) => /rondas/.test(x.textContent)); return { rondas: !!b && !b.hidden && b.textContent, otros: [...document.querySelectorAll('.losGrupos button')].map((x) => x.getAttribute('aria-label')) }; });
  await z(1200); let c = await cab(); ok('las demás rondas y los demás grupos llegan después, por la lista general', c.rondas === 'Mostrar todas las rondas' && c.otros.join('|') === 'Abierto A, seleccionado|Abierto B', c);
  await p.click('text=Mostrar todas las rondas'); await z(500); const rs = await p.evaluate(() => [...document.querySelectorAll('#dlg button')].map((b) => b.getAttribute('aria-label') || b.textContent).filter((t) => /Ronda/.test(t))); ok('la ventana Rondas trae las dos', rs.length === 2, rs);
  await p.evaluate(() => document.querySelector('#dlg').close()); await z(300);
  E.partidas[1].res = '1-0'; await p.click('#vista .tarjeta >> nth=0'); await z(1800);
  const est = () => p.evaluate(() => ({ err: !!document.querySelector('.error'), tab: !!document.querySelector('#tablero'), marc: document.querySelector('.marcador').textContent, notas: [...document.querySelectorAll('#vista .nota')].filter((x) => !x.hidden).map((x) => x.textContent), d: window.dichos.slice(-5) }));
  v = await est(); ok('la partida se abre en vivo', v.tab && !/Sin conexión/.test(v.notas.join()), v); await z(2200); ok('el reloj corre', (await est()).marc !== v.marc, (await est()).marc);
  E.partidas[0].sans.push('Nf3', 'Nc6'); await z(4500); v = await est(); ok('las jugadas nuevas llegan', /caballo/.test(v.d.join(' ')), v.d);
  E.partidas[0].res = '1-0'; await z(5000); v = await est(); ok('el final también', /terminada/.test(v.d.join(' ')), v.d);
  // Con Lichess lento (el PGN de la ronda tarda), Volver enseña la lista en el acto con lo que se tenía y la pone al día después.
  E.lento = 2500; await z(16000); const t0 = Date.now(); await p.click('#btnAtras'); await p.waitForSelector('#vista .lista .tarjeta'); const tardo = Date.now() - t0; v = await lista();
  ok('Volver, a la lista de la ronda, sin esperar a la descarga', v.t.length === 3 && !v.err && tardo < 900, tardo + ' ms');
  E.partidas[2].res = '0-1'; await z(4500); v = await lista(); ok('y se pone al día sola', /Ganan negras/.test(v.t[2]), v.t[2]); E.lento = 0;
  // Las partidas van saliendo según llegan (como las manda Lichess de verdad, unas diez por segundo): con una ronda de 30, la lista sale con las primeras y luego se completa.
  await p.goto('http://localhost:8123/#/'); await z(900);
  await p.evaluate((base) => { window.App.pedirPoco = async (ruta, cb) => { let t = ''; for (let i = 1; i <= 30; i++) { const id = 'PARTID' + String(i).padStart(2, '0'); t += base.replace(/PARTIDA1/g, id).replace('Carlsen, Magnus', 'Blanco ' + i).replace('Sethuraman, S.P.', 'Negro ' + i).replace('[Round "1.1"]', '[Round "1.' + i + '"]').replace(/1-0/g, '*') + '\n\n'; cb(t); await new Promise((ok) => setTimeout(ok, 100)); } return t; }; }, M.pgnDe(E.partidas[0]));
  const t1 = Date.now(); await p.evaluate(() => { location.hash = '#/torneo/TORNEO01/RONDA000'; });
  await p.waitForFunction(() => document.querySelectorAll('#vista .lista .tarjeta').length >= 8, null, { timeout: 5000 }); const primeras = Date.now() - t1; v = await lista();
  ok('las primeras partidas salen en seguida', primeras < 1600 && v.t.length >= 8 && v.t.length < 30 && /Llegando las partidas/.test(v.notas.join()), primeras + ' ms, ' + v.t.length + ' partidas, ' + v.notas.slice(-1));
  const foco0 = await p.evaluate(() => document.activeElement.getAttribute('aria-label'));
  await p.waitForFunction(() => document.querySelectorAll('#vista .lista .tarjeta').length > 8, null, { timeout: 3000 }); v = await lista(); ok('la lista va creciendo', v.t.length > 8 && v.t.length < 30 && /Llegando/.test(v.notas.join()), v.t.length);
  await z(2200); v = await lista(); const foco1 = await p.evaluate(() => document.activeElement.getAttribute('aria-label'));
  ok('y la lista se completa sin mover al lector', v.t.length === 30 && /30 partidas/.test(v.notas.join()) && foco0 === foco1 && /Blanco 1,/.test(foco1 || ''), v.t.length + ', ' + v.notas.slice(-1) + ', foco: ' + foco1);
  await p.reload(); await z(900);
  // Buscar: Lichess cierra también la búsqueda; se busca en la lista general.
  await p.goto('http://localhost:8123/#/'); await z(900); await p.evaluate(() => [...document.querySelectorAll('.secciones button')].find((b) => b.textContent === 'Buscar').click()); await p.fill('#buscar', 'capablanca'); await z(2200);
  v = await lista(); ok('buscar con la búsqueda cerrada', v.t.length === 1 && /Capablanca/.test(v.t[0]) && /solo entre los torneos/.test(v.notas.join()), v);
  // Un torneo que no ha salido en ninguna lista (otro grupo): se abre con la lista general.
  await p.goto('http://localhost:8123/#/torneo/TORNEO02'); await z(1800); v = await lista(); ok('otro grupo, nunca visto', !v.err && v.t.length === 3, v.notas);
  // Descargas: abriendo cosas deprisa con Lichess lento, nunca más de dos a la vez.
  E.limite = false; E.lento = 1500; E.maxBajando = 0;
  for (const r of ['torneo/TORNEO01/RONDA001', 'torneo/TORNEO01/RONDA000', 'torneo/TORNEO02/RONDB001', 'torneo/TORNEO01/RONDA001', 'torneo/OTRO0001/RONDC001']) { await p.evaluate((h) => { location.hash = '#/' + h; }, r); await z(350); }
  await z(2500); v = await lista(); ok('nunca más de dos descargas a la vez', E.maxBajando <= 2 && !v.err, E.maxBajando);
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); await nav.close();
})();

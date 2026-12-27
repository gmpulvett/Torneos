// V101: Problema anterior sin contar dos veces, Cambiar ritmo solo con el reloj parado, Notación, y ajustes que no se pierden (memoria llena, borrado, actualización).
// node pruebas/auditoria/ajustes_v101.js iphone|android [capturas]
const { chromium, devices } = require('playwright'), M = require('./mock.js'); const fs = require('fs'), path = require('path');
const movil = process.argv[2] === 'android' ? 'Pixel 7' : 'iPhone 13', fotos = process.argv[3]; const U = 'http://localhost:' + (process.env.PUERTO || 8123) + '/';
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
const lista = fs.readFileSync(path.join(__dirname, '../../problemas/fork.txt'), 'utf8').split('\n').filter((f) => f[0] === '2').map((f) => f.split('|')[1].split(' '));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const nuevo = async () => { const ctx = await nav.newContext({ ...devices[movil], serviceWorkers: 'block' }), p = await ctx.newPage(); await M.instalar(p); p.on('pageerror', (e) => { mal++; console.log('ERROR ' + e); }); return [ctx, p]; };
  let [ctx, p] = await nuevo(); const z = (ms) => p.waitForTimeout(ms);
  const pulsa = (n) => p.evaluate((n) => { const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || x.textContent) === n && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'); if (!b) return false; b.focus(); b.click(); return true; }, n);
  const hay = (n) => p.evaluate((n) => [...document.querySelectorAll('button')].some((x) => x.textContent === n && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'), n);
  const aj = () => p.evaluate(() => JSON.parse(localStorage.getItem('tv.ajustes') || '{}')), vivo = (k) => p.evaluate((k) => window.App.aj[k], k);
  // ----- Problemas -----
  const num = () => p.evaluate(() => (/Problema (\d+)/.exec(document.querySelector('.estado').textContent) || [])[1]), m = () => p.evaluate(() => JSON.parse(localStorage.getItem('dc.problemas')).p['fork/2']);
  const cas = async (c) => { await p.evaluate((c) => document.querySelector('[data-c="' + c + '"]').click(), c); await z(200); };
  const resolver = async (i) => { const l = lista[i]; for (let k = 1; k < l.length; k += 2) { await cas(l[k].slice(0, 2)); await cas(l[k].slice(2, 4)); await z(1300); } };
  await p.goto(U + '#/problema/fork/2'); await z(1800);
  await pulsa('Problema anterior'); await z(300); ok('en el primero, Anterior no se mueve', await num() === '1');
  await pulsa('Siguiente problema'); await z(300); await pulsa('Siguiente problema'); await z(300); ok('saltados dos: el tercero', await num() === '3');
  await pulsa('Problema anterior'); await z(300); ok('Anterior: el segundo', await num() === '2'); ok('no se pierde por cuál se iba', (await m())[0] === 2, await m());
  if (fotos) await p.screenshot({ path: fotos + '/problema.png' });
  await resolver(1); await z(2500); ok('resuelto el saltado: cuenta uno y pasa al tercero', await num() === '3' && (await m())[1] + (await m())[2] === 1, await m());
  await pulsa('Problema anterior'); await z(300); await resolver(1); await z(2500); ok('resuelto otra vez: no cuenta de nuevo', (await m())[1] + (await m())[2] === 1, await m());
  await p.evaluate(() => { const h = JSON.parse(localStorage.getItem('dc.problemas')); h.p['fork/2'] = [2, 1, 1]; localStorage.setItem('dc.problemas', JSON.stringify(h)); }); await p.reload(); await z(1800);
  ok('lo hecho con la V100 se conserva', await num() === '3'); await pulsa('Problema anterior'); await z(300); await resolver(1); await z(2500); ok('y no se cuenta dos veces', (await m())[1] + (await m())[2] === 2, (await m()).slice(0, 3));
  await p.evaluate(() => { const h = JSON.parse(localStorage.getItem('dc.problemas')); h.p['fork/2'] = [199, 0, 0]; localStorage.setItem('dc.problemas', JSON.stringify(h)); }); await p.reload(); await z(1800);
  await pulsa('Siguiente problema'); await z(500); await pulsa('Volver al último problema'); await z(1500); ok('desde nivel terminado se vuelve al último', await num() === '200');
  // ----- Reloj -----
  await p.goto(U + '#/reloj'); await z(900); await pulsa('Preparar el reloj'); await z(900); ok('antes de empezar se puede cambiar el ritmo', await hay('Cambiar ritmo'));
  await p.click('.cara:not(.arriba)'); await z(1300); ok('en marcha no está', !(await hay('Cambiar ritmo')) && !(await p.getByRole('button', { name: 'Cambiar ritmo' }).count())); if (fotos) await p.screenshot({ path: fotos + '/reloj.png' });
  await pulsa('Pausa'); await z(200); ok('en pausa sí', await hay('Cambiar ritmo')); if (fotos) await p.screenshot({ path: fotos + '/pausa.png' });
  const t = await p.textContent('.cara:not(.arriba)'); await pulsa('Cambiar ritmo'); await z(600); ok('pregunta antes', await p.evaluate(() => !!document.querySelector('dialog[open]')));
  await pulsa('Cancelar'); await z(500); ok('al cancelar siguen los tiempos', await p.textContent('.cara:not(.arriba)') === t, t);
  await pulsa('Reanudar'); await z(300); ok('al reanudar desaparece', !(await hay('Cambiar ritmo'))); await pulsa('Pausa'); await z(200); await pulsa('Cambiar ritmo'); await z(600);
  await p.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent === 'Cambiar ritmo').click()); await z(600); ok('al aceptar, a elegir ritmo', await p.evaluate(() => !!document.querySelector('#ritmo')));
  // ----- Ajustes -----
  const pais = async () => { await p.goto(U + '#/ajustes/preferencias/pais'); await z(900); await p.evaluate(() => [...document.querySelectorAll('.opcionFila')].find((b) => b.textContent.startsWith('España')).click()); await z(500); };
  await pais(); const pv = (await aj()).pais; ok('España elegida', !!pv, pv); await p.goto(U); await p.reload(); await z(1500); ok('sigue al volver a abrir', await vivo('pais') === pv);
  await p.evaluate(() => localStorage.removeItem('tv.ajustes')); await p.reload(); await z(2000); ok('borrados los ajustes, vuelven de la copia', await vivo('pais') === pv && (await aj()).pais === pv);
  await p.evaluate(() => localStorage.setItem('tv.ajustes', '{roto')); await p.reload(); await z(2000); ok('estropeados, vuelven de la copia', await vivo('pais') === pv);
  await ctx.close(); [ctx, p] = await nuevo();
  // Memoria llena: el país no cabe. (Con la V100 se pierde al volver a abrir.)
  await p.goto(U); await z(1300); await p.evaluate(() => window.App.ponerAjuste('pais', '')); await p.evaluate(() => { let n = 1 << 20, i = 0; while (n) { try { localStorage.setItem('lleno' + i++, 'x'.repeat(n)); } catch (e) { n >>= 1; } } });
  await pais(); ok('con la memoria llena no se escribe', (await aj()).pais === ''); await p.goto(U); await p.reload(); await z(2000); ok('y aun así España sigue al volver a abrir', await vivo('pais') === pv, await vivo('pais'));
  await ctx.close(); [ctx, p] = await nuevo();
  // Quien viene de la V100
  await p.goto(U + 'pruebas/auditoria/LEEME.txt'); await p.evaluate((v) => localStorage.setItem('tv.ajustes', JSON.stringify({ tema: 'oscuro', pais: v, fonetico: false, tablero: 'verde', lineas: 3 })), pv);
  await p.goto(U); await z(2000); const a = await aj(); ok('actualización: todo igual', a.pais === pv && a.fonetico === false && a.tablero === 'verde' && a.lineas === 3 && a.tema === 'oscuro');
  await p.evaluate(() => localStorage.clear()); await p.reload(); await z(2000); ok('y ya tiene copia', await vivo('pais') === pv && await vivo('tablero') === 'verde');
  // Notación
  await p.evaluate(() => window.App.ponerAjuste('soloTablero', true)); await p.goto(U + '#/tablero'); await z(1200); await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => ((b.getAttribute('aria-label') || '') + b.textContent).includes('Partida nueva')).click()); await z(1800);
  await z(200); const N = p.getByRole('button', { name: 'Notación', exact: true, expanded: false }); ok('botón Notación, contraído', await N.count() === 1); if (fotos) await p.screenshot({ path: fotos + '/solo.png' }); await N.click(); await z(400); ok('y enseña las jugadas', !(await vivo('soloTablero')));
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); await nav.close();
})();

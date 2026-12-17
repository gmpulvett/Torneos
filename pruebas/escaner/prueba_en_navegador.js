// Prueba de principio a fin: la aplicación en un navegador con una cámara falsa que «ve» la partida simulada.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
(async () => {
  const esperado = JSON.parse(fs.readFileSync('sint/e2e.rgba.json')).san;
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + __dirname + '/sint/e2e.y4m', '--no-sandbox'] });
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['camera'] });
  const pag = await ctx.newPage(); const errores = [];
  pag.on('pageerror', (e) => errores.push('ERROR ' + e.message)); pag.on('console', (m) => { if (m.type() === 'error') errores.push('consola ' + m.text()); });
  await pag.goto('http://localhost:8765/#/escaner'); await pag.waitForTimeout(14000);   // la página se recarga sola una vez al tomar el mando sw.js
  await pag.goto('http://localhost:8765/#/tablero'); await pag.waitForTimeout(800); await pag.click('text=Escanear una partida con la cámara'); await pag.waitForSelector('#escActivar');
  // Todo lo que oiría el lector de pantalla
  await pag.evaluate(() => { window.__dicho = []; for (const id of ['aviso', 'avisoYa']) { let ult = ''; const n = document.getElementById(id); new MutationObserver(() => { const t = n.textContent.replace(/\u200B/g, '').trim(); if (t && t !== ult) window.__dicho.push((id === 'avisoYa' ? '[ya] ' : '') + t); ult = t; }).observe(n, { childList: true, subtree: true, characterData: true }); } });
  console.log('PORTADA:', (await pag.innerText('#vista')).replace(/\n+/g, ' | ').slice(0, 400));
  await pag.screenshot({ path: 'p1.png' });
  await pag.waitForTimeout(500); await pag.click('#escActivar');
  const t0 = Date.now();
  await pag.waitForSelector('#escDeshacer', { timeout: 30000 }); console.log('LISTO a los', ((Date.now() - t0) / 1000).toFixed(1), 's; foco en:', await pag.evaluate(() => document.activeElement.id));
  // esperar a que termine la partida (el vídeo dura unos 54 s de jugadas)
  let linea = '';
  for (let i = 0; i < 80; i++) { await pag.waitForTimeout(1000); linea = await pag.innerText('.escJugadas'); if (linea.split(/\s+/).filter((x) => !/^\d+[.…]$/.test(x)).length >= esperado.length) break; }
  await pag.screenshot({ path: 'p2.png' });
  console.log('SEGUIDOR:', await pag.evaluate(() => { const S = window.Escaner.seguidor, u = S.ultima; if (!u) return 'sin datos'; const cs = []; for (let k = 0; k < 64; k++) if (u.p[k] > 0.2) cs.push(k + ':' + u.d[k].toFixed(0) + '/' + u.p[k].toFixed(2) + '/e' + u.est[k]); return JSON.stringify({ fase: S.fase, ruido: +S.ruido.toFixed(2), dudas: S.dudas, quietos: S.quietos, fisico: S.fisico, cs, mejor: u.r.mejor && { c: +u.r.mejor.c.toFixed(2), j: u.r.mejor.cand.jugadas }, seg: u.r.segundo && { c: +u.r.segundo.c.toFixed(2), j: u.r.segundo.cand.jugadas }, lado: +S.lado.toFixed(1) }); }));
  const jug = linea.split(/\s+/).filter((x) => !/^\d+[.…]+$/.test(x));
  const es = (s) => s.replace(/N/g, 'C').replace(/B/g, 'A').replace(/R/g, 'T').replace(/Q/g, 'D').replace(/K/g, 'R');
  const esp = esperado.map((s) => s.replace(/K/g, '#').replace(/R/g, 'T').replace(/#/g, 'R').replace(/N/g, 'C').replace(/B/g, 'A').replace(/Q/g, 'D'));
  console.log('JUGADAS', jug.length, 'de', esp.length, JSON.stringify(jug) === JSON.stringify(esp) ? 'IGUALES' : 'DISTINTAS\n ' + jug.join(' ') + '\n ' + esp.join(' '));
  // Deshacer dos veces, borrar la deshecha, añadir a mano, corregir
  await pag.waitForTimeout(600); await pag.click('#escDeshacer'); await pag.waitForTimeout(700); await pag.click('#escDeshacer'); await pag.waitForTimeout(700);
  console.log('TRAS VOLVER 2:', await pag.innerText('.escJugadas'), '| botón borrar:', await pag.innerText('#escBorrar'), '| foco:', await pag.evaluate(() => document.activeElement.id));
  await pag.click('#escBorrar'); await pag.waitForTimeout(600); if (await pag.$('#dlg[open]')) { await pag.click('#dlg .columna button >> nth=0'); await pag.waitForTimeout(600); }
  console.log('TRAS BORRAR:', await pag.innerText('.escJugadas'), '| botón borrar ahora:', await pag.innerText('#escBorrar'));
  await pag.click('#escPosicion'); await pag.waitForTimeout(600);
  // añadir a mano otra jugada distinta → variante
  await pag.click('#escAnadir'); await pag.waitForSelector('#dlg[open]'); await pag.waitForTimeout(500);
  const ops = await pag.$$eval('#dlg .columna button', (bs) => bs.map((b) => b.textContent + ' = ' + (b.getAttribute('aria-label') || '')));
  console.log('A MANO, opciones:', ops.length, ops.slice(0, 4).join(' ; '));
  await pag.click('#dlg .columna button >> nth=0'); await pag.waitForTimeout(900);
  console.log('TRAS AÑADIR:', await pag.innerText('.escJugadas'));
  // terminar
  await pag.click('#escTerminar'); await pag.waitForSelector('#dlg[open]'); await pag.waitForTimeout(500); await pag.click('#dlg .columna button >> nth=0'); await pag.waitForSelector('#escBlancas');
  await pag.fill('#escBlancas', 'Pulvett, Daniel'); await pag.fill('#escNegras', 'Rival de prueba'); await pag.fill('#escEvento', 'Prueba del escáner'); await pag.selectOption('#escRes', '1-0');
  await pag.screenshot({ path: 'p3.png' });
  await pag.waitForTimeout(500); await pag.click('button[type=submit]'); await pag.waitForTimeout(2500);
  console.log('RUTA FINAL:', await pag.evaluate(() => location.hash), '| título:', await pag.innerText('#titulo'));
  await pag.screenshot({ path: 'p4.png' });
  const pgn = await pag.evaluate(() => { const b = JSON.parse(localStorage.getItem('dc.borradores') || '{}'); return Object.values(b).map((x) => x.pgn).join('\n---\n'); });
  fs.writeFileSync('e2e.pgn', pgn); console.log('PGN:\n' + pgn);
  console.log('DICHO:'); for (const d of await pag.evaluate(() => window.__dicho)) console.log('  ·', d);
  console.log('ERRORES:', errores.length, errores.slice(0, 5));
  await nav.close();
})().catch((e) => { console.error('FALLO', e); process.exit(1); });

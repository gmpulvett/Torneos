// El reconocedor de voz se descarga una vez y después funciona sin conexión. Uso: servidor en la raíz (python3 -m http.server 8123) y
//   NODE_PATH=/opt/npm-tools/node_modules node pruebas/dictado/prueba_sin_internet.js
const { chromium, devices } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8123/';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await nav.newContext({ ...devices['iPhone 13'], permissions: ['microphone'] });
  const pag = await ctx.newPage(); const errores = []; pag.on('pageerror', (e) => errores.push(String(e)));
  const estado = () => pag.evaluate(() => (document.querySelector('#dicEstado') || {}).textContent || '');
  const diario = () => pag.evaluate(() => JSON.parse(sessionStorage.getItem('dc.dicDiario') || '[]'));
  const arrancar = async () => { await pag.goto(URL0 + '#/dictar'); await pag.waitForSelector('#dicEmpezar', { timeout: 20000 }); await espera(1500); await pag.click('#dicEmpezar'); for (let i = 0; i < 60 && !/^Dictado en marcha/.test(await estado()); i++) await espera(500); return estado(); };
  let mal = 0; const ok = (c, t) => { if (!c) { mal++; console.log('MAL  ' + t); } };
  await pag.goto(URL0); await espera(13500);
  ok(/^Dictado en marcha/.test(await arrancar()), 'con conexión no arranca: ' + await estado());
  ok((await diario()).some((l) => /descargando el reconocedor/.test(l)), 'la primera vez no consta la descarga');
  ok(await pag.evaluate(() => self.crossOriginIsolated === true), 'la página no está aislada (el motor de ajedrez de varios hilos lo necesita)');
  await pag.click('#dicMicro'); await espera(800);
  // Sin conexión: se recarga la aplicación y el dictado arranca igual, sin descargar nada.
  await ctx.setOffline(true); await pag.evaluate(() => sessionStorage.removeItem('dc.dicDiario'));
  await pag.goto(URL0 + '#/tablero').catch(() => {}); await pag.reload().catch(() => {}); await espera(3000);
  const t0 = Date.now(); ok(/^Dictado en marcha/.test(await arrancar()), 'sin conexión no arranca: ' + await estado());
  const d = await diario(); ok(!d.some((l) => /descargando el reconocedor/.test(l)), 'sin conexión intenta descargar');
  console.log(d.filter((l) => /micrófono abierto|reconocedor listo|aviso|no se/.test(l)).join('\n'));
  ok(!errores.length, 'errores de la página: ' + errores.join(' | '));
  console.log(mal ? 'MAL: ' + mal + ' fallos' : 'BIEN: el dictado arranca sin conexión en ' + Math.round((Date.now() - t0) / 100) / 10 + ' s (con la espera de la pantalla)');
  await nav.close(); process.exit(mal ? 1 : 0);
})();

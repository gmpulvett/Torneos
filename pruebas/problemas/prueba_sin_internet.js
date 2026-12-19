// Con la aplicación instalada de verdad (con su sw.js): se entra en Problemas con internet, se corta la red, se recarga y se resuelve sin conexión.
// Uso: python3 -m http.server 8123 y node pruebas/problemas/prueba_sin_internet.js
const { chromium, devices } = require('playwright');
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices['iPhone 13'] }); const p = await ctx.newPage();
  await p.route(/lichess|githubusercontent/, (r) => r.abort()); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  await p.goto('http://localhost:8123/'); await z(14000);   // la página se recarga sola una vez al tomar el mando sw.js
  await p.goto('http://localhost:8123/#/problemas'); let b = null; for (let i = 0; i < 80 && !b; i++) { await z(500); b = await p.evaluate(() => localStorage.getItem('dc.probBajado')); }
  const almacenes = await p.evaluate(async () => { const r = {}; for (const k of await caches.keys()) r[k] = (await (await caches.open(k)).keys()).filter((x) => x.url.includes('/problemas/')).length; return r; });
  console.log('guardado: ' + b + '; archivos de problemas por almacén: ' + JSON.stringify(almacenes));
  await ctx.setOffline(true); await p.reload(); await z(2500);
  console.log('sin internet, lista: ' + await p.evaluate(() => document.querySelectorAll('#vista .lista button').length) + ' temas');
  await p.goto('http://localhost:8123/#/problema/pin/4'); await z(2500);
  console.log('sin internet, problema: ' + await p.evaluate(() => (document.querySelector('.estado .soloLector') || {}).textContent));
  console.log('Errores de página: ' + (err.length ? err.join(' | ') : 'ninguno'));
  await nav.close();
})();

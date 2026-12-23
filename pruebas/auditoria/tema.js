// Fondo al abrir (V87): claro para quien llega nuevo; quien ya la tenía conserva lo suyo; Android en oscuro empieza en oscuro. node tema.js
const { chromium, devices } = require('playwright'); const M = require('./mock.js');
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const caso = async (nombre, movil, esquema, antes, espera) => {
    const ctx = await nav.newContext({ ...devices[movil], colorScheme: esquema, serviceWorkers: 'block' }); const p = await ctx.newPage(); await M.instalar(p); p.on('pageerror', (e) => { mal++; console.log('ERROR ' + e); });
    if (antes) { await p.goto('http://localhost:8123/pruebas/auditoria/LEEME.txt'); await p.evaluate((a) => { for (const k in a) localStorage.setItem(k, a[k]); }, antes); }
    await p.goto('http://localhost:8123/'); await p.waitForTimeout(1300);
    const v = await p.evaluate(() => ({ tema: document.documentElement.dataset.tema || 'oscuro', guardado: (JSON.parse(localStorage.getItem('tv.ajustes') || '{}')).tema, fondo: getComputedStyle(document.body).backgroundColor }));
    ok(nombre, v.tema === espera && v.guardado === espera, v);
    // Una actualización después (otra carga): sigue igual.
    await p.reload(); await p.waitForTimeout(700); const v2 = await p.evaluate(() => document.documentElement.dataset.tema || 'oscuro'); ok('  y al volver a abrir', v2 === espera, v2);
    await ctx.close();
  };
  await caso('iPhone nuevo: claro', 'iPhone 13', 'light', null, 'claro');
  await caso('iPhone nuevo con el teléfono en oscuro: claro', 'iPhone 13', 'dark', null, 'claro');
  await caso('iPhone que ya la tenía, sin haber tocado ajustes: oscuro', 'iPhone 13', 'light', { 'dc.contado': '{"nuevo-instalada":1}' }, 'oscuro');
  await caso('ya la tenía y eligió claro: claro', 'iPhone 13', 'dark', { 'tv.ajustes': '{"tema":"claro","sonido":false}' }, 'claro');
  await caso('ya la tenía, con otros ajustes guardados: oscuro', 'iPhone 13', 'light', { 'tv.ajustes': '{"tema":"oscuro","fonetico":false}' }, 'oscuro');
  await caso('Android nuevo en claro: claro', 'Pixel 7', 'light', null, 'claro');
  await caso('Android nuevo en oscuro: oscuro', 'Pixel 7', 'dark', null, 'oscuro');
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); await nav.close();
})();

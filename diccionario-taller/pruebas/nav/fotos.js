const { chromium, devices } = require('playwright');
const D = '/tmp/claude-0/s/048779412180/scratchpad/';
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, serviceWorkers: 'block' }); const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:8123/Torneos/diccionario/'); await p.waitForFunction(() => window.__dp && window.__dp.E.listo && !!window.__dp.E.lex.t.defs && !!window.__dp.E.lex.t.sinos);
  await p.fill('#texto', 'hola juan como estas espero que bien'); await p.screenshot({ path: D + 'f1.png' });
  await p.click('#bPulir'); await p.waitForSelector('#resTexto'); await p.waitForTimeout(400); await p.screenshot({ path: D + 'f2.png', fullPage: true });
  await p.click('#btnCerrar'); await p.click('#bPreguntar'); await p.fill('#pPalabra', 'zanahoria'); await p.click('#pEscribe'); await p.waitForTimeout(400); await p.screenshot({ path: D + 'f3.png', fullPage: true });
  await p.click('#btnCerrar'); await p.click('#btnMenu'); await p.waitForTimeout(300); await p.screenshot({ path: D + 'f4.png' });
  await p.click('#mAjustes'); await p.waitForTimeout(300); await p.screenshot({ path: D + 'f5.png' });
  await nav.close();
})();

// Prueba de humo en navegador (iPhone simulado): carga, pulir, copiar, cambios.
const { chromium, devices } = require('playwright');
const URL0 = 'http://127.0.0.1:8123/Torneos/diccionario/?sinsw';
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[process.argv[2] === 'android' ? 'Pixel 7' : 'iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage(); const errores = [];
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); }); p.on('pageerror', (e) => errores.push('PAGEERROR ' + e.message));
  await p.goto(URL0); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 20000 });
  const arbol = async () => (await p.locator('body').ariaSnapshot());
  console.log('--- INICIO\n' + await arbol());
  await p.fill('#texto', 'hola juan como estas espero que bien haber si nos vemos mañana');
  await p.click('#bPulir'); await p.waitForSelector('#resTexto');
  await p.waitForTimeout(500);
  console.log('--- PULIDO\n' + await arbol());
  console.log('foco:', await p.evaluate(() => document.activeElement.id));
  await p.click('#bCopiar'); await p.waitForTimeout(400);
  console.log('portapapeles:', await p.evaluate(() => navigator.clipboard.readText()));
  console.log('aviso:', await p.evaluate(() => document.getElementById('avisoYa').textContent));
  for (let i = 0; i < 4; i++) { await p.click('#bDeNuevo'); await p.waitForTimeout(350); console.log('de nuevo:', await p.evaluate(() => document.getElementById('avisoYa').textContent)); }
  await p.click('#bDeshacer'); await p.waitForTimeout(350); console.log('deshacer:', await p.textContent('#resTexto'), '|', await p.textContent('#bDeshacer'), '|', await p.textContent('#hCambios'));
  console.log('errores:', errores);
  await p.screenshot({ path: '/tmp/claude-0/s/048779412180/scratchpad/pulido.png' });
  await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });

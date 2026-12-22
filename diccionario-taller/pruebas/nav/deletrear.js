// Preguntar sin escribir: se pulsa Deletrear con el campo vacío, se dice la palabra y se pulsa Parar.
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8123/Torneos/diccionario/?sinsw', S = '/tmp/claude-0/s/048779412180/scratchpad/sitio/';
let fallos = 0; const exige = (ok, que) => { console.log((ok ? '  bien: ' : '*** FALLO: ') + que); if (!ok) fallos++; };
(async () => {
  for (const [wav, espera] of [['pal-mur.wav', /murciélago: eme de mano/], ['pal-oto.wav', /no encuentro ninguna palabra que suene así\. Dila otra vez/]]) {
    const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=' + S + wav + '%noloop'] });
    const ctx = await nav.newContext({ ...devices['iPhone 13'], permissions: ['microphone'] }); const p = await ctx.newPage(); const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(BASE); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 20000 });
    await p.click('#bDictar'); await p.waitForFunction(() => window.__dp.E.vozLista, null, { timeout: 90000 }); await p.waitForTimeout(500);
    await p.click('#bPreguntar'); await p.waitForFunction(() => !!window.__dp.E.lex.t.fon, null, { timeout: 30000 });
    await p.click('#pDeletrear'); await p.waitForTimeout(700);
    exige((await p.textContent('#pDictar')) === 'Parar', 'con el campo vacío, Deletrear abre el micrófono');
    exige((await p.evaluate(() => document.activeElement.id)) === 'pDictar', 'el foco queda en Parar');
    await p.waitForTimeout(7000); await p.click('#pDictar'); await p.waitForTimeout(2500);
    const oido = await p.inputValue('#pPalabra'), r = await p.textContent('#pResp');
    console.log('     oído: ' + oido + '\n     respuesta: ' + r.slice(0, 150));
    exige(espera.test(r), 'deletrea la palabra dicha; y si no hay nada parecido, lo dice y no inventa');
    exige((await p.evaluate(() => document.activeElement.id)) === 'pResp', 'el foco va a la respuesta');
    exige(!errores.length, 'sin errores: ' + errores.join(' | ')); await nav.close();
  }
  console.log(fallos ? fallos + ' FALLOS' : 'DELETREAR POR VOZ: todo bien'); process.exit(fallos ? 1 : 0);
})();

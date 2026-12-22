// El botón Dictar de principio a fin, con un micrófono de pega que «dice» una grabación.
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8123/Torneos/diccionario/?sinsw', S = '/tmp/claude-0/s/048779412180/scratchpad/sitio/';
let fallos = 0; const exige = (ok, que) => { console.log((ok ? '  bien: ' : '*** FALLO: ') + que); if (!ok) fallos++; };
async function sesion(wav, disp, fn) {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=' + S + wav + '%noloop'] });
  const ctx = await nav.newContext({ ...devices[disp], permissions: ['microphone'] }); const p = await ctx.newPage(); const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.addInitScript(() => { window.avisos = []; document.addEventListener('DOMContentLoaded', () => { for (const id of ['aviso', 'avisoYa']) new MutationObserver(() => { const t = document.getElementById(id).textContent.replace(/\u200B/g, ''); if (t) window.avisos.push(t); }).observe(document.getElementById(id), { childList: true, subtree: true }); }); });
  await p.goto(BASE); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 20000 });
  await fn(p); exige(!errores.length, 'sin errores: ' + errores.join(' | ')); await nav.close();
}
(async () => {
  for (const disp of ['iPhone 13', 'Pixel 7']) {
    console.log(disp + ': dictar un mensaje');
    await sesion('corto.wav', disp, async (p) => {
      // primera vez: descarga el dictado sin abrir el micrófono y avisa
      await p.click('#bDictar'); await p.waitForFunction(() => window.avisos.some((x) => /Dictado listo/.test(x)), null, { timeout: 60000 });
      const av = await p.evaluate(() => window.avisos.splice(0)); console.log('     primera vez: ' + av.join(' | '));
      exige((await p.textContent('#bDictar')) === 'Dictar' && /Descargando el dictado/.test(av[0]), 'la primera vez descarga el dictado y avisa, sin abrir el micrófono');
      await p.click('#bDictar'); await p.waitForTimeout(600);
      exige((await p.textContent('#bDictar')) === 'Parar', 'el botón pasa a llamarse Parar');
      exige((await p.evaluate(() => window.avisos.length)) === 0, 'mientras se dicta, el lector no dice nada (no se cuela en el micrófono)');
      await p.waitForTimeout(11500);
      const visor = await p.textContent('.oyendo'); exige(visor.length > 10, 'se ve lo que va oyendo: ' + visor);
      exige((await p.evaluate(() => document.querySelector('.oyendo').getAttribute('aria-hidden'))) === 'true', 'lo que va oyendo no lo lee el lector');
      await p.click('#bDictar'); await p.waitForTimeout(2500);
      exige((await p.textContent('#bDictar')) === 'Dictar', 'el botón vuelve a llamarse Dictar');
      const t = await p.inputValue('#texto'); console.log('     texto: ' + t);
      exige(/^Hola, María\. ¿Cómo estás\? Te llamo esta noche, después de cenar\. Gracias\.$/.test(t), 'dictado puntuado solo, con «coma» dicha y sin el eco de «parar»');
      exige((await p.evaluate(() => window.avisos.join('|'))) === t, 'al parar, el lector dice el texto dictado, una sola vez');
      exige((await p.evaluate(() => document.activeElement.id)) === 'bDictar', 'el foco sigue en el botón');
      await p.click('#bPulir'); await p.waitForSelector('#resTexto'); exige((await p.textContent('#resTexto')) === t, 'pulir un dictado ya puntuado no lo cambia');
    });
    console.log(disp + ': dictar una pregunta');
    await sesion('pregunta.wav', disp, async (p) => {
      await p.click('#bPreguntar'); await p.waitForTimeout(400); await p.waitForFunction(() => !!window.__dp.E.lex.t.defs, null, { timeout: 20000 });
      await p.click('#pDictar'); await p.waitForFunction(() => window.avisos.some((x) => /Dictado listo/.test(x)), null, { timeout: 60000 }); await p.evaluate(() => window.avisos.splice(0));
      await p.click('#pDictar'); await p.waitForTimeout(6500); await p.click('#pDictar'); await p.waitForTimeout(2500);
      const r = await p.textContent('#pResp'); console.log('     respuesta: ' + r + ' | campo: ' + await p.inputValue('#pPalabra') + ' | avisos: ' + await p.evaluate(() => window.avisos.join(' | ')));
      exige(/^Generoso: /.test(r), 'la pregunta dictada se contesta sola'); exige((await p.evaluate(() => document.activeElement.id)) === 'pResp', 'el foco va a la respuesta, que el lector lee');
    });
  }
  console.log(fallos ? fallos + ' FALLOS' : 'DICTADO: todo bien'); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

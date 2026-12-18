// Prueba de principio a fin del dictado por voz con el reconocedor propio (voz.js): Chrome con un micrófono de pega que «dice» un archivo de sonido.
// Uso: en la raíz del repositorio, `python3 -m http.server 8123`; después
//   NODE_PATH=/opt/npm-tools/node_modules node pruebas/dictado/prueba_con_voz.js sonido.wav "e4 e5 Nf3 ..." [segundos de más]
// El sonido se fabrica con hacer_frases.js y hacer_audio.py. Dice cuántas jugadas se apuntaron bien y enseña el diario del dictado.
const { chromium, devices } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8123/';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const [wav, sans, extra] = process.argv.slice(2), quiere = sans.trim().split(/\s+/);
  const dura = require('fs').statSync(wav).size / 96000;
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=' + wav + '%noloop'] });
  const ctx = await nav.newContext({ ...devices['iPhone 13'], permissions: ['microphone'] });
  const pag = await ctx.newPage(); const errores = []; pag.on('pageerror', (e) => errores.push(String(e)));
  if (process.env.VER) pag.on('console', (m) => console.log('[consola]', m.text().slice(0, 200)));
  await pag.goto(URL0); await espera(13500);          // la página se recarga sola una vez al tomar el mando el service worker
  await pag.goto(URL0 + '#/dictar'); await pag.waitForSelector('#dicEmpezar', { timeout: 20000 });
  await espera(1500);                                  // una pantalla recién salida no atiende toques un instante
  await pag.click('#dicEmpezar');
  await espera((dura + (+extra || 4)) * 1000);
  const diario = await pag.evaluate(() => JSON.parse(sessionStorage.getItem('dc.dicDiario') || '[]'));
  await pag.click('#dicMicro', { timeout: 5000 }).catch(() => console.log('(el botón de dictar no está a la vista: ' + pag.url() + ')')); await espera(800);
  const hechas = await pag.evaluate(() => { const b = Object.values(JSON.parse(localStorage.getItem('dc.borradores') || '{}')); return b.length ? b[b.length - 1].pgn : ''; }).catch(() => '');
  const apuntadas = diario.filter((l) => / voz: /.test(l)).map((l) => l.split(' voz: ')[1]).join(' ').split(/\s+/).filter(Boolean);
  let iguales = 0; while (iguales < quiere.length && apuntadas[iguales] === quiere[iguales]) iguales++;
  if (process.env.DIARIO || iguales < quiere.length) console.log(diario.join('\n'));
  console.log((iguales === quiere.length && apuntadas.length === quiere.length ? 'BIEN' : 'MAL') + ': ' + iguales + ' de ' + quiere.length + ' jugadas seguidas bien; apuntadas ' + apuntadas.length + (errores.length ? '; errores de página: ' + errores.join(' | ') : ''));
  if (iguales < quiere.length) console.log('  primera diferencia: se esperaba ' + quiere[iguales] + ' y se apuntó ' + (apuntadas[iguales] || 'nada'));
  if (process.env.PGN) console.log(hechas);
  await nav.close(); process.exit(iguales === quiere.length && apuntadas.length === quiere.length ? 0 : 1);
})();

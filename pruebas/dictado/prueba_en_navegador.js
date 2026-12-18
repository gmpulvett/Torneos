// Prueba en navegador (Chrome, iPhone simulado) del dictado por voz con un reconocedor de pega, de la primera jugada tras arrancar el sonido y del foco al activar el motor.
// Uso: en la raíz del repositorio, `python3 -m http.server 8123` y después `NODE_PATH=/opt/npm-tools/node_modules node pruebas/dictado/prueba_en_navegador.js`
const { chromium, devices } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8123/';
let bien = 0, mal = 0;
const ok = (c, t) => { if (c) bien++; else { mal++; console.log('MAL  ' + t); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await nav.newContext({ ...devices['iPhone 13'] });
  const pag = await ctx.newPage();
  const errores = []; pag.on('pageerror', (e) => errores.push(String(e)));
  await pag.route(/lichess|githubusercontent/, (r) => r.abort());
  // Reconocedor de pega: la prueba le hace «oír» textos con window.oir(texto, firme, índice).
  await pag.addInitScript(() => {
    window.recs = [];
    window.SpeechRecognition = class { constructor() { window.recs.push(this); this.en = false; } start() { this.en = true; window.recActual = this; } stop() { this.en = false; setTimeout(() => this.onend && this.onend(), 10); } };
    window.oir = (texto, firme, i) => { const r = window.recActual; if (!r || !r.en || !r.onresult) return false; const res = []; res[i || 0] = Object.assign([{ transcript: texto }], { isFinal: !!firme }); r.onresult({ resultIndex: i || 0, results: res }); return true; };
  });
  await pag.goto(URL0 + '#/tablero'); await espera(14000);     // la página se recarga sola una vez al tomar el mando el service worker
  const estado = () => pag.evaluate(() => (document.querySelector('#dicEstado') || {}).textContent || '');
  const dichoYa = () => pag.evaluate(() => document.querySelector('#avisoYa').textContent.replace(/\u200B/g, ''));
  const pulsa = async (sel) => { await pag.evaluate((s) => document.querySelector(s).click(), sel); };

  // ----- Entrar desde Tablero de análisis -----
  const fila = pag.locator('button.tarjeta', { hasText: 'Dictar una partida por voz' });
  ok(await fila.count() === 1, 'no está la opción en Tablero de análisis'); await espera(600); await fila.click(); await espera(1500);
  // Portada corta: aviso de beta, una frase y dos botones. Las explicaciones, en «Cómo funciona».
  ok(await pag.evaluate(() => document.activeElement && document.activeElement.id) === 'dicEmpezar', 'el foco no va a Empezar a dictar');
  ok(await pag.evaluate(() => document.querySelector('.dictado').textContent.length) < 260, 'la portada tiene demasiado texto');
  ok(await pag.locator('#dicCampo').count() === 0, 'el campo de texto está a la vista');
  await pulsa('#dicAyuda'); await espera(500);
  ok(/auriculares/.test(await pag.evaluate(() => document.querySelector('#dlg').textContent)), 'Cómo funciona no trae las recomendaciones');
  await pag.locator('#dlg button[aria-label="Cerrar"]').first().click(); await espera(500);
  await pulsa('#dicEmpezar'); await espera(300);
  // Lo que se oye mientras suena el aviso «Dictando» no cuenta
  await pag.evaluate(() => window.oir('dictando di las jugadas', false, 0)); await espera(1700);
  ok(await pag.evaluate(() => document.querySelector('#dicMicro').textContent) === 'Dictado en curso. Pulsa para parar', 'el botón no dice Dictado en curso');
  ok(await pag.evaluate(() => document.activeElement && document.activeElement.id) === 'dicMicro', 'el foco no va al botón de dictar');
  ok(await pag.evaluate(() => { const t = document.querySelector('.escTablero'), b = document.querySelector('#dicMicro'); return !!(t.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'el botón no está debajo del tablero');
  // Texto que crece mientras se habla
  await pag.evaluate(() => window.oir('dictando di las jugadas Eva', false, 0)); await espera(600);
  ok(!/Eva cuatro/.test(await estado()), 'apunta con media jugada');
  await pag.evaluate(() => window.oir('dictando di las jugadas Eva cuatro', false, 0)); await espera(200);
  ok(!/1, Eva cuatro/.test(await estado()), 'apunta sin esperar a que el texto se asiente');
  await espera(500); ok(/^1, Eva cuatro\./.test(await estado()), 'no apunta Eva cuatro: ' + await estado());
  // El lector repite la jugada y el micrófono la oye: no cuenta. Luego la respuesta.
  await pag.evaluate(() => window.oir('dictando di las jugadas Eva cuatro 1 Eva cuatro', false, 0)); await espera(700);
  await pag.evaluate(() => window.oir('dictando di las jugadas Eva cuatro 1 Eva cuatro César cinco', false, 0)); await espera(700);
  ok(/^1, negras, César cinco\./.test(await estado()), 'tras el eco no apunta César cinco: ' + await estado());
  await pag.evaluate(() => window.oir('dictando di las jugadas Eva cuatro 1 Eva cuatro César cinco', true, 0)); await espera(300);
  ok(/César cinco/.test(await estado()), 'el texto firme repite o rompe algo: ' + await estado());
  // Trozo nuevo, firme, en ráfaga, con palabras mal oídas
  await pag.evaluate(() => window.oir(' caballos Félix 3 caballo sésar 6 al fil vela 5', true, 1)); await espera(300);
  ok(/2, caballo Félix tres\. 2, negras, caballo César seis\. 3, alfil Bela cinco\./.test(await estado()), 'ráfaga: ' + await estado());
  // Eco de un enroque: «enroque corto» dicho por el lector no enroca al otro bando
  await pag.evaluate(() => window.oir('Ana seis alfil Ana cuatro caballo Félix seis enroque corto', true, 2)); await espera(300);
  ok(/5, enroque corto\./.test(await estado()), 'enroque: ' + await estado());
  await pag.evaluate(() => window.oir('enroque corto', false, 3)); await espera(1500);
  ok(/5, enroque corto\.$/.test((await estado()).trim()), 'el eco del enroque se apuntó: ' + await estado());
  await espera(3500);
  // «enroque» a secas espera más (puede venir «largo»); una jugada ilegal se dice
  await pag.evaluate(() => window.oir('Eva seis', true, 4)); await espera(300);
  ok(/5, negras, Eva seis/.test(await estado()), 'Eva seis: ' + await estado());
  await pag.evaluate(() => window.oir('torre Ana ocho', true, 5)); await espera(300);
  ok(/No he entendido/.test(await estado()), 'jugada ilegal sin aviso: ' + await estado());
  // Órdenes de voz
  await pag.evaluate(() => window.oir('borrar', true, 6)); await espera(300);
  ok(/^Borrada Eva seis/.test(await estado()), 'borrar: ' + await estado());
  await pag.evaluate(() => window.oir('atrás', true, 7)); await espera(300);
  ok(/^Atrás\. Estás después de 4, negras, caballo Félix seis/.test(await estado()), 'atrás: ' + await estado());
  await pag.evaluate(() => window.oir('David tres', true, 8)); await espera(300);
  ok(/^Nueva variante\. 5, David tres/.test(await estado()), 'variante: ' + await estado());
  await pag.evaluate(() => window.oir('borrar', true, 9)); await espera(300);
  await pag.evaluate(() => window.oir('enroque corto', true, 10)); await espera(300);
  ok(/^5, enroque corto/.test(await estado()), 'volver a la línea: ' + await estado());
  // El teléfono corta el dictado: se vuelve a poner solo
  const antes = await pag.evaluate(() => window.recs.length);
  await pag.evaluate(() => { const r = window.recActual; r.en = false; r.onend(); }); await espera(900);
  ok(await pag.evaluate(() => window.recs.length) === antes + 1 && await pag.evaluate(() => window.recActual.en), 'no se reanuda solo');
  await pag.evaluate(() => window.oir('b5', true, 0)); await espera(300);
  ok(/5, negras, Bela cinco/.test(await estado()), 'tras reanudar: ' + await estado());
  // Parar, y el campo de texto (escrito y con espera)
  await pulsa('#dicMicro'); await espera(300);
  ok(await pag.evaluate(() => document.querySelector('#dicMicro').textContent) === 'Seguir dictando', 'no para');
  ok(!(await pag.evaluate(() => window.oir('Héctor tres', true, 0))) || !/Héctor/.test(await estado()), 'sigue apuntando parado');
  // Seguir y volver a parar; después, escribir desde Más opciones
  await pulsa('#dicMicro'); await espera(1800); await pag.evaluate(() => window.oir('Héctor tres', true, 0)); await espera(300);
  ok(/6, Héctor tres/.test(await estado()), 'no sigue dictando: ' + await estado());
  await pag.evaluate(() => window.oir('borrar', true, 1)); await espera(300); await pulsa('#dicMicro'); await espera(300);
  await pulsa('#dicMas'); await espera(500); await pag.locator('#dlg button', { hasText: 'Escribir las jugadas con el teclado' }).click(); await espera(500);
  await pag.fill('#dicCampo', 'Ab3 d6 c3'); await pag.dispatchEvent('#dicCampo', 'input'); await espera(1500);
  ok(/6, alfil Bela tres\. 6, negras, David seis\. 7, César tres\./.test(await estado()), 'campo: ' + await estado());
  ok(await pag.inputValue('#dicCampo') === '', 'el campo no se vacía');
  await pag.fill('#dicCampo', 'e6'); await pag.press('#dicCampo', 'Enter'); await espera(400);
  ok(/7, negras, Eva seis/.test(await estado()), 'campo con Intro: ' + await estado());
  await pag.locator('#dlg button[aria-label="Cerrar"]').first().click(); await espera(500);
  // Terminar y abrir la partida
  await pulsa('#dicTerminar'); await espera(900);
  await pag.locator('dialog button', { hasText: 'Terminar la partida' }).click(); await espera(900);
  await pag.fill('#dicBlancas', 'Prueba'); await pag.locator('form button[type=submit]').click(); await espera(2500);
  ok(/#\/nueva\/dic/.test(pag.url()), 'no abre la partida: ' + pag.url());
  ok(await pag.locator('nav.navPartida').count() === 1, 'no sale la barra de la partida');

  // ----- Primera jugada con el sonido arrancando: se dice la primera, no la segunda -----
  const navBtn = (n) => pag.locator('nav.navPartida button').nth(n);
  await navBtn(0).click(); await espera(900);                      // Inicio
  ok(await pag.evaluate(() => document.activeElement === document.querySelectorAll('nav.navPartida button')[2]), 'tras Inicio el foco no está en Siguiente');
  // Se frena el arranque del sonido, como en un iPhone: el reloj del sonido no avanza durante 1,5 s.
  await pag.evaluate(() => { const d = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime'); const t0 = performance.now(); Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { get() { return performance.now() - t0 < 1500 ? 0 : d.get.call(this); } }); });
  await navBtn(2).click(); await espera(250);
  await navBtn(2).click(); await navBtn(2).click();               // pulsaciones impacientes mientras arranca: no cuentan
  await espera(600); ok(!/Eva cuatro/.test(await dichoYa()), 'dice la jugada antes de que el sonido ande');
  await espera(1900);
  ok(/Eva cuatro/.test(await dichoYa()), 'no dice la primera jugada: «' + await dichoYa() + '»');
  await navBtn(2).click(); await espera(700);
  ok(/César cinco/.test(await dichoYa()), 'la segunda pulsación no dice la segunda jugada: «' + await dichoYa() + '»');
  await navBtn(2).click(); await espera(500);
  ok(/caballo Félix tres/.test(await dichoYa()), 'la tercera: «' + await dichoYa() + '»');

  // ----- Motor: al activarlo, el foco va al nombre del motor -----
  await navBtn(6).click(); await espera(6000);
  const foco = await pag.evaluate(() => { const a = document.activeElement; return a ? a.tagName + '|' + a.textContent : ''; });
  ok(/^H2\|/.test(foco), 'el foco no va al nombre del motor: ' + foco);
  console.log('   rótulo del motor: ' + foco);
  const sig = await pag.evaluate(() => { const h = document.querySelector('.sugerida h2'), b = document.querySelector('.sugerida .lineasMotor button:not([hidden])'); return !!(h && b && (h.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) && b.getAttribute('aria-label'); });
  ok(sig && /^uno|^1/i.test(sig), 'lo siguiente al nombre no es la línea uno: ' + sig);
  ok(!errores.length, 'errores de la página: ' + errores.join(' | '));
  console.log(bien + ' correctas, ' + mal + ' fallidas');
  await nav.close(); process.exit(mal ? 1 : 0);
})();

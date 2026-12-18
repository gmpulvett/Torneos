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
    window.SpeechRecognition = class { constructor() { window.recs.push(this); this.en = false; } start() { this.en = true; window.recActual = this; } stop() { this.en = false; setTimeout(() => this.onend && this.onend(), 10); } abort() { this.en = false; } };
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
  ok(await pag.evaluate(() => document.querySelector('.dictado').textContent.length) < 380, 'la portada tiene demasiado texto');
  ok(await pag.locator('#dicCampo').count() === 0, 'el campo de texto está a la vista');
  await pulsa('#dicAyuda'); await espera(500);
  ok(/auriculares/.test(await pag.evaluate(() => document.querySelector('#dlg').textContent)), 'Cómo funciona no trae las recomendaciones');
  await pag.locator('#dlg button[aria-label="Cerrar"]').first().click(); await espera(500);
  // Se escucha por turnos: se pulsa, se habla y, al callar, el micrófono se cierra solo y entonces se dice lo apuntado.
  const abierto = () => pag.evaluate(() => !!(window.recActual && window.recActual.en));
  const rotulo = () => pag.evaluate(() => document.querySelector('#dicMicro').textContent);
  await pulsa('#dicEmpezar'); await espera(300);
  ok(await abierto() && await rotulo() === 'Escuchando. Pulsa para parar', 'no se pone a escuchar');
  ok(await pag.evaluate(() => document.activeElement && document.activeElement.id) === 'dicMicro', 'el foco no va al botón de dictar');
  ok(await pag.evaluate(() => document.querySelector('#dicMicro').getAttribute('aria-label')) === 'Dictar', 'el botón cambia de nombre para el lector');
  ok(await pag.evaluate(() => { const t = document.querySelector('.escTablero'), b = document.querySelector('#dicMicro'); return !!(t.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'el botón no está debajo del tablero');
  // El lector lee el botón y el micrófono lo oye; luego la jugada, a trozos
  await pag.evaluate(() => window.oir('dictar botón', false, 0)); await espera(400);
  await pag.evaluate(() => window.oir('dictar botón Eva', false, 0)); await espera(400);
  await pag.evaluate(() => window.oir('dictar botón Eva cuatro', false, 0)); await espera(900);
  ok(await abierto() && !/1, Eva cuatro/.test(await estado()), 'apunta o cierra antes de que se calle');
  await espera(1000); ok(!(await abierto()), 'el micrófono no se cierra al callar');
  ok(!/1, Eva cuatro/.test(await dichoYa()), 'dice la jugada sin dar el respiro tras cerrar el micrófono');
  await espera(1000); ok(/^1, Eva cuatro\./.test(await estado()) && /1, Eva cuatro/.test(await dichoYa()), 'no apunta Eva cuatro: ' + await estado());
  ok(await rotulo() === 'Pulsa para dictar', 'rótulo tras el turno: ' + await rotulo());
  ok(await pag.evaluate(() => window.recs.length) === 1, 'vuelve a escuchar solo sin haberlo pedido');
  // Otro turno: ráfaga con palabras mal oídas, texto firme
  const turno = async (texto, firme) => { await pulsa('#dicMicro'); await espera(300); await pag.evaluate(([t, f]) => window.oir(t, f, 0), [texto, firme !== false]); await espera(firme === false ? 2700 : 1100); };
  await turno('César cinco caballos Félix 3 caballo sésar 6 al fil vela 5');
  ok(/1, negras, César cinco\. 2, caballo Félix tres\. 2, negras, caballo César seis\. 3, alfil Bela cinco\./.test(await estado()), 'ráfaga: ' + await estado());
  await turno('Ana seis alfil Ana cuatro caballo Félix seis enroque corto');
  ok(/5, enroque corto\./.test(await estado()), 'enroque: ' + await estado());
  // Nadie habla: se cierra solo a los 7 segundos y lo dice
  await pulsa('#dicMicro'); await espera(6000); ok(await abierto(), 'se cierra antes de tiempo');
  await espera(2200); ok(!(await abierto()) && /No he oído nada/.test(await estado()), 'sin voz no se cierra o no avisa: ' + await estado());
  // El teléfono cierra el reconocimiento por su cuenta con una jugada a medio confirmar
  await pulsa('#dicMicro'); await espera(300); await pag.evaluate(() => window.oir('Eva seis', false, 0)); await pag.evaluate(() => { const r = window.recActual; r.en = false; r.onend(); }); await espera(1100);
  ok(/5, negras, Eva seis/.test(await estado()), 'cierre del teléfono: ' + await estado());
  // Pulsar mientras escucha: se cierra y se apunta lo dicho
  await pulsa('#dicMicro'); await espera(300); await pag.evaluate(() => window.oir('David cuatro', false, 0)); await pulsa('#dicMicro'); await espera(1100);
  ok(!(await abierto()) && /6, David cuatro/.test(await estado()), 'parar con el botón: ' + await estado());
  await turno('torre Ana ocho'); ok(/No he entendido/.test(await estado()), 'jugada ilegal sin aviso: ' + await estado());
  // Órdenes de voz
  await turno('borrar'); ok(/^Borrada David cuatro/.test(await estado()), 'borrar: ' + await estado());
  await turno('borrar'); await turno('atrás');
  ok(/^Atrás\. Estás después de 4, negras, caballo Félix seis/.test(await estado()), 'atrás: ' + await estado());
  await turno('David tres'); ok(/^Nueva variante\. 5, David tres/.test(await estado()), 'variante: ' + await estado());
  await turno('borrar'); await turno('enroque corto'); ok(/^5, enroque corto/.test(await estado()), 'volver a la línea: ' + await estado());
  await turno('b5'); ok(/5, negras, Bela cinco/.test(await estado()), 'b5: ' + await estado());
  // Sin permiso: lo dice y no se queda escuchando
  await pulsa('#dicMicro'); await espera(300); await pag.evaluate(() => window.recActual.onerror({ error: 'not-allowed' })); await espera(1100);
  ok(!(await abierto()) && /No hay permiso/.test(await estado()), 'sin permiso: ' + await estado());
  // Dictado seguido (opción): tras repetir la jugada vuelve a escuchar solo; si no oye nada, se para
  await pulsa('#dicMas'); await espera(500); await pag.locator('#dlg button', { hasText: 'Volver a escuchar solo' }).click(); await espera(600);
  const n0 = await pag.evaluate(() => window.recs.length);
  await turno('Héctor tres'); ok(/6, Héctor tres/.test(await estado()), 'seguido, primera: ' + await estado());
  await espera(2500); ok(await abierto() && await pag.evaluate(() => window.recs.length) === n0 + 2, 'no vuelve a escuchar solo');
  await pag.evaluate(() => window.oir('borrar', true, 0)); await espera(1100); ok(/^Borrada Héctor tres/.test(await estado()), 'seguido, orden: ' + await estado());
  await espera(14000); ok(!(await abierto()) && /No he oído nada/.test(await estado()), 'el dictado seguido no se para');
  await espera(6000); ok(!(await abierto()), 'el dictado seguido vuelve a abrirse tras no oír nada');
  await pulsa('#dicMas'); await espera(500); await pag.locator('#dlg button', { hasText: 'Volver a escuchar solo' }).click(); await espera(600);
  // Escribir, desde Más opciones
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

  // ----- Menú de la partida: nada escrito como «[object …]» (pasaba con el botón de guardar) -----
  await pag.evaluate(() => document.querySelector('#btnPartida').click()); await espera(700);
  const menu = await pag.evaluate(() => document.querySelector('#dlg').textContent);
  ok(/Datos de la partida/.test(menu) && !/\[object/.test(menu), 'menú de la partida: ' + menu.slice(0, 300));
  await pag.locator('#dlg button[aria-label="Cerrar"]').first().click(); await espera(600);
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

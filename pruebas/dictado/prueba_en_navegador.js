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
  let pag = await ctx.newPage();
  const errores = []; pag.on('pageerror', (e) => errores.push(String(e)));
  await ctx.route(/lichess|githubusercontent/, (r) => r.abort());
  // Reconocedor de pega: la prueba le hace «oír» textos con window.oir(texto, firme, índice).
  await ctx.addInitScript(() => {
    window.recs = [];
    window.SpeechRecognition = class { constructor() { window.recs.push(this); this.en = false; } start() { if (window.negarReapertura && !window.conGesto) { setTimeout(() => this.onerror && this.onerror({ error: 'not-allowed' }), 30); return; } this.en = true; window.recActual = this; } stop() { this.en = false; setTimeout(() => this.onend && this.onend(), 10); } abort() { this.en = false; } };
    window.oir = (texto, firme, i) => { const r = window.recActual; if (!r || !r.en || !r.onresult) return false; const res = []; res[i || 0] = Object.assign([{ transcript: texto }], { isFinal: !!firme }); r.onresult({ resultIndex: i || 0, results: res }); return true; };
  });
  await pag.goto(URL0 + '#/tablero'); await espera(14000);
  await pag.evaluate(() => localStorage.setItem('dc.dicModo', 'turnos'));   // lo de iPhone (escucha larga desde el principio) va en la última parte de la prueba     // la página se recarga sola una vez al tomar el mando el service worker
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
  // Modo dictado: se pulsa una vez y queda en marcha hasta volver a pulsar. Por dentro, el micrófono se cierra para que el lector repita cada jugada y se vuelve a abrir solo.
  const abierto = () => pag.evaluate(() => !!(window.recActual && window.recActual.en));
  const rotulo = () => pag.evaluate(() => document.querySelector('#dicMicro').textContent);
  const cuantos = () => pag.evaluate(() => window.recs.length);
  const hastaAbierto = async () => { for (let i = 0; i < 80 && !(await abierto()); i++) await espera(100); return abierto(); };
  await pulsa('#dicEmpezar'); await espera(300);
  ok(await abierto() && await rotulo() === 'Dictado en curso. Pulsa para parar', 'no se pone a dictar: ' + await rotulo());
  ok(await pag.evaluate(() => document.activeElement && document.activeElement.id) === 'dicMicro', 'el foco no va al botón de dictar');
  ok(await pag.evaluate(() => document.querySelector('#dicMicro').getAttribute('aria-label')) === 'Dictar', 'el botón cambia de nombre para el lector');
  ok(await pag.evaluate(() => { const t = document.querySelector('.escTablero'), b = document.querySelector('#dicMicro'); return !!(t.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'el botón no está debajo del tablero');
  // Una jugada a trozos, con el lector leyendo el botón de fondo
  await pag.evaluate(() => window.oir('dictar botón', false, 0)); await espera(300);
  await pag.evaluate(() => window.oir('dictar botón Eva', false, 0)); await espera(300);
  await pag.evaluate(() => window.oir('dictar botón Eva cuatro', false, 0)); await espera(700);
  ok(await abierto() && !/1, Eva cuatro/.test(await estado()), 'apunta antes de la pausa');
  await espera(700); ok(!(await abierto()), 'el micrófono no se aparta para que hable el lector');
  await espera(800); ok(/^1, Eva cuatro\./.test(await estado()) && /1, Eva cuatro/.test(await dichoYa()), 'no apunta Eva cuatro: ' + await estado());
  ok(await rotulo() === 'Dictado en curso. Pulsa para parar', 'el modo se apaga tras una jugada');
  ok(await hastaAbierto(), 'no vuelve a escuchar solo tras la jugada');
  // El lector todavía está acabando de decir la jugada cuando se reabre el micrófono: su eco no cuenta ni provoca avisos
  await pag.evaluate(() => window.oir('Eva cuatro', true, 0)); await espera(1200);
  ok(/^1, Eva cuatro\./.test(await estado()) && await hastaAbierto(), 'el eco del lector cuenta como jugada o da aviso: ' + await estado());
  // Decir una jugada con el dictado en marcha (texto firme)
  const di = async (texto, firme) => { await hastaAbierto(); await espera(1500); await pag.evaluate(([t, f]) => window.oir(t, f, 0), [texto, firme !== false]); await espera(firme === false ? 2100 : 900); };
  await di('César cinco caballos Félix 3 caballo sésar 6 al fil vela 5');
  ok(/1, negras, César cinco\. 2, caballo Félix tres\. 2, negras, caballo César seis\. 3, alfil Bela cinco\./.test(await estado()), 'ráfaga: ' + await estado());
  await di('Ana seis alfil Ana cuatro caballo Félix seis enroque corto');
  ok(/5, enroque corto\./.test(await estado()), 'enroque: ' + await estado());
  // Mucho rato callado: el teléfono cierra la escucha varias veces y el dictado NO se apaga ni dice nada
  await hastaAbierto(); const antesSil = await estado(), n1 = await cuantos();
  for (let k = 0; k < 4; k++) { await hastaAbierto(); await espera(1200); await pag.evaluate(() => { const r = window.recActual; r.en = false; r.onend(); }); await espera(300); }
  ok(await hastaAbierto() && await cuantos() >= n1 + 4, 'callado, no se reabre');
  ok(await estado() === antesSil && await rotulo() === 'Dictado en curso. Pulsa para parar', 'callado, se apaga o avisa: ' + await estado());
  await di('Eva seis'); ok(/5, negras, Eva seis/.test(await estado()), 'tras el silencio: ' + await estado());
  await di('David cuatro', false); ok(/6, David cuatro/.test(await estado()), 'jugada sin texto firme: ' + await estado());
  await di('torre Ana ocho'); ok(/No he entendido/.test(await estado()) && await hastaAbierto(), 'jugada ilegal: ' + await estado());
  // Botones con el dictado en marcha: funcionan y el dictado sigue
  await hastaAbierto(); await pulsa('#dicBorrar'); await espera(600);
  ok(/^Borrada David cuatro/.test(await estado()) && !(await abierto()), 'borrar con el botón: ' + await estado());
  ok(await hastaAbierto() && await rotulo() === 'Dictado en curso. Pulsa para parar', 'tras el botón el dictado no sigue');
  await pulsa('#dicAtras'); await espera(600); ok(/^Atrás\. Estás después de 5, enroque corto/.test(await estado()), 'atrás con el botón: ' + await estado());
  await di('Bela cinco'); ok(/^Nueva variante\. 5, negras, Bela cinco/.test(await estado()), 'variante: ' + await estado());
  // Órdenes de voz
  await di('borrar'); ok(/^Borrada Bela cinco/.test(await estado()), 'borrar de voz: ' + await estado());
  await di('Eva seis'); await di('atrás'); ok(/^Atrás\./.test(await estado()), 'atrás de voz: ' + await estado());
  await di('b5'); ok(/5, negras, Bela cinco/.test(await estado()), 'b5: ' + await estado());
  // Parar con el botón, y seguir
  await hastaAbierto(); await pulsa('#dicMicro'); await espera(900);
  ok(!(await abierto()) && await rotulo() === 'Seguir dictando' && /^Dictado parado\. La última jugada es 5, negras, Bela cinco/.test(await estado()), 'parar: ' + await rotulo() + ' / ' + await estado());
  await espera(4000); ok(!(await abierto()), 'parado, vuelve a abrir el micrófono');
  await pulsa('#dicMicro'); await espera(300); ok(await abierto(), 'no sigue al volver a pulsar');
  await di('Héctor tres'); ok(/6, Héctor tres/.test(await estado()), 'tras seguir: ' + await estado());
  await di('borrar');
  // El teléfono no deja abrir el micrófono: se para y lo dice
  await hastaAbierto(); await espera(1800); await pag.evaluate(() => window.recActual.onerror({ error: 'not-allowed' })); await espera(1000);
  ok(!(await abierto()) && /no deja usar el micrófono/.test(await estado()) && await rotulo() === 'Seguir dictando', 'sin permiso: ' + await estado());
  // El micrófono que se cierra nada más abrirse, una y otra vez: se para y lo dice, no se queda en un bucle
  await pulsa('#dicMicro'); await espera(200);
  for (let k = 0; k < 6; k++) { if (await abierto()) await pag.evaluate(() => { const r = window.recActual; r.en = false; r.onend(); }); await espera(650); }
  await espera(900); ok(!(await abierto()) && /no deja mantener el micrófono abierto/.test(await estado()), 'bucle de cierres: ' + await estado());
  // Un teléfono que no deja reabrir el micrófono sin una pulsación: se pasa a una sola escucha larga y el dictado sigue en marcha
  const pulsaConGesto = async (sel) => { await pag.evaluate((x) => { window.conGesto = true; document.querySelector(x).click(); window.conGesto = false; }, sel); };
  await pag.evaluate(() => { window.negarReapertura = true; });
  await pulsaConGesto('#dicMicro'); await espera(300); ok(await abierto(), 'no arranca tras el bucle');
  await espera(1500); await pag.evaluate(() => window.oir('Héctor tres', true, 0)); await espera(4500);
  ok(/Pulsa Dictar otra vez para seguir/.test(await estado()) && await rotulo() === 'Seguir dictando', 'sin reapertura no avisa: ' + await estado());
  await pulsaConGesto('#dicMicro'); await espera(400);
  ok(await abierto() && await pag.evaluate(() => window.recActual.continuous === true), 'no pasa a escucha larga');
  await pag.evaluate(() => window.oir('Héctor', false, 0)); await espera(300); await pag.evaluate(() => window.oir('Héctor seis', false, 0)); await espera(900);
  ok(/6, negras, Héctor seis/.test(await estado()) && await abierto(), 'escucha larga, jugada al vuelo: ' + await estado());
  // el lector repite la jugada y el micrófono, que sigue abierto, lo oye: no cuenta ni da aviso
  await pag.evaluate(() => window.oir('Héctor seis', true, 0)); await pag.evaluate(() => window.oir('6 negras Héctor seis', true, 1)); await espera(700);
  ok(/6, negras, Héctor seis\.$/.test((await estado()).trim()), 'escucha larga, eco: ' + await estado());
  await espera(4000);
  await pag.evaluate(() => window.oir('David cuatro Gustavo seis', true, 2)); await espera(500);
  ok(/7, David cuatro\. 7, negras, Gustavo seis\./.test(await estado()) && await abierto(), 'escucha larga, ráfaga: ' + await estado());
  await pag.evaluate(() => window.oir('torre Ana ocho', true, 3)); await espera(500); ok(/No he entendido/.test(await estado()), 'escucha larga, ilegal: ' + await estado());
  await pag.evaluate(() => window.oir('no he entendido torre Ana ocho', true, 4)); await espera(500); ok(/^No he entendido «torre ana ocho»\.$/.test(await estado()), 'escucha larga, eco del aviso: ' + await estado());
  await pulsa('#dicBorrar'); await espera(500); ok(/^Borrada Gustavo seis/.test(await estado()) && await abierto(), 'escucha larga, botón: ' + await estado());
  await pulsa('#dicBorrar'); await espera(500); await pulsa('#dicBorrar'); await espera(500); await pulsa('#dicBorrar'); await espera(500);
  ok(/La última es 5, negras, Bela cinco/.test(await estado()), 'escucha larga, borrar tres: ' + await estado());
  await pag.evaluate(() => { window.negarReapertura = false; });
  // Escribir, desde Más opciones
  await pulsa('#dicMas'); await espera(500); ok(!(await abierto()) && await rotulo() === 'Seguir dictando', 'Más opciones no para el dictado');
  await pag.locator('#dlg button', { hasText: 'Escribir las jugadas con el teclado' }).click(); await espera(500);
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
  // ----- iPhone: escucha larga desde la primera pulsación, sin reabrir nunca el micrófono por su cuenta -----
  await pag.evaluate(() => localStorage.removeItem('dc.dicModo'));
  const viejo = pag; await viejo.close();
  pag = await ctx.newPage(); pag.on('pageerror', (e) => errores.push(String(e)));
  await pag.goto(URL0 + '#/dictar'); await espera(4000);
  await pulsa('#dicEmpezar'); await espera(400);
  const abierto2 = () => pag.evaluate(() => !!(window.recActual && window.recActual.en));
  ok(await abierto2() && await pag.evaluate(() => window.recActual.continuous === true), 'iPhone: no empieza en escucha larga');
  const nRec = await pag.evaluate(() => window.recs.length);
  await pag.evaluate(() => window.oir('Eva cuatro', false, 0)); await espera(800);
  ok(/^1, Eva cuatro/.test(await estado()) && await abierto2(), 'iPhone: primera jugada: ' + await estado());
  await pag.evaluate(() => window.oir('Eva cuatro', true, 0)); await pag.evaluate(() => window.oir(' uno Eva cuatro', true, 1)); await espera(4500);
  await pag.evaluate(() => window.oir(' Eva cinco', false, 2)); await espera(800);
  await pag.evaluate(() => window.oir(' Eva cinco caballo Félix tres', false, 2)); await espera(800);
  ok(/2, caballo Félix tres/.test(await estado()) && await abierto2(), 'iPhone: jugadas seguidas sin cerrar el micrófono: ' + await estado());
  ok(await pag.evaluate(() => window.recs.length) === nRec, 'iPhone: reabre el micrófono por su cuenta');
  await pulsa('#dicBorrar'); await espera(500); ok(/^Borrada caballo Félix tres/.test(await estado()) && await abierto2(), 'iPhone: borrar con el dictado en marcha: ' + await estado());
  // el teléfono corta la escucha: se para, lo dice y NO reabre
  await pag.evaluate(() => { const r = window.recActual; r.en = false; r.onend(); }); await espera(1200);
  ok(/El dictado se ha parado\. Pulsa Dictar para seguir/.test(await estado()) && await pag.evaluate(() => document.querySelector('#dicMicro').textContent) === 'Seguir dictando', 'iPhone: corte del teléfono: ' + await estado());
  await espera(3000); ok(await pag.evaluate(() => window.recs.length) === nRec && !(await abierto2()), 'iPhone: tras el corte reabre solo');
  await pulsa('#dicMicro'); await espera(400); await pag.evaluate(() => window.oir('caballo Félix tres', true, 0)); await espera(500);
  ok(/2, caballo Félix tres/.test(await estado()), 'iPhone: seguir tras el corte: ' + await estado());
  await pulsa('#dicMicro'); await espera(900); ok(!(await abierto2()) && /^Dictado parado/.test(await estado()), 'iPhone: parar: ' + await estado());
  ok(!errores.length, 'errores de la página: ' + errores.join(' | '));
  console.log(bien + ' correctas, ' + mal + ' fallidas');
  await nav.close(); process.exit(mal ? 1 : 0);
})();

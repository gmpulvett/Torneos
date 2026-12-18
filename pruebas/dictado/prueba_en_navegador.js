// Prueba en navegador (Chrome, iPhone simulado) de la PANTALLA del dictado por voz, con un reconocedor de pega (lo que «oye» lo decide la prueba), de la primera jugada
// tras arrancar el sonido y del foco al activar el motor. El reconocedor de verdad se prueba aparte, con sonido: prueba_con_voz.js.
// Uso: en la raíz del repositorio, `python3 -m http.server 8123` y después `NODE_PATH=/opt/npm-tools/node_modules node pruebas/dictado/prueba_en_navegador.js`
const { chromium, devices } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8123/';
let bien = 0, mal = 0;
const ok = (c, t) => { if (c) bien++; else { mal++; console.log('MAL  ' + t); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await nav.newContext({ ...devices['iPhone 13'] });
  let pag = await ctx.newPage();
  const errores = []; pag.on('pageerror', (e) => errores.push(String(e)));
  await ctx.route(/lichess|githubusercontent/, (r) => r.abort());
  // Reconocedor de pega en lugar de voz.js: la prueba le hace «oír» frases con window.oirVoz('eva cuatro'); una palabra con seguridad baja se escribe «eva(0.3)».
  await ctx.addInitScript(() => {
    const P = window.pega = { abierto: false, oyente: null, veces: 0, repasos: [], repaso: '', negar: '', descarga: false, tardaMotor: 0, t: 0, frases: null };
    const datosDe = (texto) => texto.trim().split(/\s+/).filter(Boolean).map((w) => { const m = /^(.*?)\((\d(?:\.\d+)?)\)$/.exec(w); P.t += 0.4; return { word: m ? m[1] : w, conf: m ? +m[2] : 1, start: P.t, end: P.t + 0.3 }; });
    const falsa = {
      disponible: () => true,
      preparar: (idioma, progreso) => new Promise((ok) => { if (P.descarga && progreso) { progreso(10e6, 40e6); setTimeout(() => progreso(22e6, 40e6), 200); setTimeout(() => progreso(40e6, 40e6), 400); } setTimeout(ok, P.descarga ? 700 : P.tardaMotor); }),
      abrirMicro: () => new Promise((ok, mal) => { P.veces++; if (P.negar) { const e = new Error('no'); e.name = P.negar; setTimeout(() => mal(e), 30); return; } P.abierto = true; setTimeout(() => ok({ frecuencia: 48000, via: 'pega', etiqueta: 'pega', estado: 'running' }), 30); }),
      escuchar: (frases, op) => { P.oyente = op; P.frases = frases; },
      repasar: (t0, t1, frases) => { P.repasos.push(frases.length); const t = P.repaso; P.repaso = ''; return new Promise((ok) => setTimeout(() => ok({ texto: t.replace(/\(\d(?:\.\d+)?\)/g, ''), palabras: datosDe(t), ms: 50 }), 50)); },
      dejarDeEscuchar: () => { P.oyente = null; }, cerrarMicro: () => { P.abierto = false; P.oyente = null; }, soltar: () => { P.abierto = false; P.oyente = null; },
      nivel: () => ({ pico: 0.5, trozos: 10, estado: 'running' }), abierto: () => P.abierto,
    };
    Object.defineProperty(window, 'Voz', { get: () => falsa, set: () => {} });
    window.oirVoz = (texto) => { if (!P.oyente) return false; P.t += 1.5; P.oyente.alFinal(texto.replace(/\(\d(?:\.\d+)?\)/g, ''), datosDe(texto)); return true; };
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
  ok(await pag.evaluate(() => document.querySelector('.dictado').textContent.length) < 420, 'la portada tiene demasiado texto');
  ok(await pag.locator('#dicCampo').count() === 0, 'el campo de texto está a la vista');
  await pulsa('#dicAyuda'); await espera(500);
  ok(/auriculares/.test(await pag.evaluate(() => document.querySelector('#dlg').textContent)), 'Cómo funciona no trae las recomendaciones');
  await pag.locator('#dlg button[aria-label="Cerrar"]').first().click(); await espera(500);

  const abierto = () => pag.evaluate(() => window.pega.abierto && !!window.pega.oyente);
  const rotulo = () => pag.evaluate(() => document.querySelector('#dicMicro').textContent);
  const EN_CURSO = 'Dictado en curso. Pulsa para parar';
  const di = async (texto, ms) => { ok(await pag.evaluate((t) => window.oirVoz(t), texto), 'no está escuchando al decir «' + texto + '»'); await espera(ms || 500); };

  // ----- Primera vez: se descarga el reconocedor y se va diciendo -----
  await pag.evaluate(() => { window.pega.descarga = true; });
  await pulsa('#dicEmpezar'); await espera(150);
  ok(/^Preparando el dictado/.test(await rotulo()), 'mientras prepara no lo dice el botón: ' + await rotulo());
  ok(await pag.evaluate(() => document.activeElement && document.activeElement.id) === 'dicMicro', 'el foco no va al botón de dictar');
  ok(await pag.evaluate(() => document.querySelector('#dicMicro').getAttribute('aria-label')) === 'Dictar', 'el botón cambia de nombre para el lector');
  ok(await pag.evaluate(() => { const t = document.querySelector('.escTablero'), b = document.querySelector('#dicMicro'); return !!(t.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'el botón no está debajo del tablero');
  await espera(250); ok(/^Descargando el reconocedor de voz: \d+ por ciento/.test(await estado()), 'no dice la descarga: ' + await estado());
  await espera(900);
  ok(await abierto() && await rotulo() === EN_CURSO && /^Dictado en marcha/.test(await estado()), 'no se pone a dictar: ' + await rotulo() + ' / ' + await estado());
  ok(await pag.evaluate(() => window.pega.frases.includes('caballo félix tres') && window.pega.frases.includes('enroque largo') && !window.pega.frases.includes('e cuatro') && window.pega.frases.includes('catorce')), 'las frases del reconocedor no son las del lenguaje fonético con relleno');
  await pag.evaluate(() => { window.pega.descarga = false; });

  // ----- Jugadas -----
  await di('eva cuatro'); ok(/^1, Eva cuatro\./.test(await estado()) && /1, Eva cuatro/.test(await dichoYa()), 'no apunta Eva cuatro: ' + await estado());
  ok(await abierto() && await rotulo() === EN_CURSO, 'el dictado se apaga tras una jugada');
  // El lector repite la jugada con su número delante y el micrófono lo oye: no cuenta
  await di('uno eva cuatro'); ok(/^1, Eva cuatro\./.test(await estado()), 'el eco del lector cuenta: ' + await estado());
  await di('eva cinco caballo félix tres caballo césar seis'); ok(/Eva cinco\. 2, caballo Félix tres\. caballo César seis\./.test(await estado()), 'varias seguidas: ' + await estado());
  // La misma frase dos veces seguidas es una jugada de verdad cuando no lleva nada delante (blancas toman en Eva cinco y negras retoman en Eva cinco)
  await di('caballo por eva cinco'); ok(/3, caballo por Eva cinco/.test(await estado()), 'captura: ' + await estado());
  await di('caballo por eva cinco'); ok(/^caballo por Eva cinco\./.test(await estado()), 'la recaptura con las mismas palabras se toma por eco: ' + await estado());
  // …pero con el número delante es el lector
  await di('tres caballo por eva cinco'); ok(/^caballo por Eva cinco\.$/.test((await estado()).trim()), 'eco con número: ' + await estado());
  await espera(4500);
  // Una jugada dicha despacio llega en dos frases: se juntan
  await di('alfil', 700); ok(/^caballo por Eva cinco\.$/.test((await estado()).trim()), 'media jugada da aviso antes de tiempo: ' + await estado());
  await di('césar cuatro'); ok(/4, alfil César cuatro/.test(await estado()), 'no junta las dos mitades: ' + await estado());
  // El eco del lector también puede llegar partido: el número en una frase y la jugada en la siguiente
  await di('cuatro', 300); await di('alfil césar cuatro'); ok(/^4, alfil César cuatro\.$/.test((await estado()).trim()), 'eco partido en dos frases: ' + await estado());
  await espera(4500);
  // Media jugada que no sigue: a los cuatro segundos lo dice
  await di('dama', 4600); ok(/No he entendido «dama»/.test(await estado()), 'media jugada sin acabar: ' + await estado());
  // Charla: dos o más palabras que no son de ajedrez no cuentan ni dan aviso
  const antesCharla = await estado();
  await di('bueno pues ahora eva cuatro luego'); await di('trece más veinte'); ok(await estado() === antesCharla, 'la charla cuenta o da aviso: ' + await estado());
  // Mucho rato callado: sigue en marcha sin decir nada
  await espera(6000); ok(await abierto() && await rotulo() === EN_CURSO && await estado() === antesCharla && await pag.evaluate(() => window.pega.veces) === 1, 'callado, se apaga, avisa o reabre el micrófono');
  // Repaso: lo que no da jugada se repasa contra las jugadas legales; si el repaso la da y casa con lo oído, se apunta
  let nRep = await pag.evaluate(() => window.pega.repasos.length);
  await pag.evaluate(() => { window.pega.repaso = 'dama eva siete'; }); await di('dama siete', 700);
  ok(/^dama Eva siete\./.test(await estado()) && await pag.evaluate(() => window.pega.repasos.length) === nRep + 1, 'el repaso no rescata la jugada: ' + await estado());
  // …pero no si contradice lo que se oyó claro (se oyó «tres», el repaso propone «seis»)
  await pag.evaluate(() => { window.pega.repaso = 'caballo césar seis'; }); await di('caballo tres', 4700);
  ok(/No he entendido «caballo tres»/.test(await estado()), 'el repaso cambia una palabra clara: ' + await estado());
  // …ni si el repaso no está seguro
  await pag.evaluate(() => { window.pega.repaso = 'caballo(0.4) césar tres'; }); await di('césar tres(0.3)', 700);
  ok(!/5, caballo César tres/.test(await estado()), 'vale un repaso poco seguro: ' + await estado());
  await espera(4500);
  await di('caballo césar tres'); ok(/5, caballo César tres/.test(await estado()), 'jugada normal tras los repasos: ' + await estado());
  // Jugada imposible: lo dice; a la segunda seguida recuerda cómo se dicen las columnas, una sola vez
  await di('torre ana ocho', 700); ok(/^No he entendido «torre ana ocho»\.$/.test(await estado()), 'jugada ilegal: ' + await estado());
  await di('torre ana siete', 700); ok(/No he entendido «torre ana siete»\. Di las columnas con su nombre/.test(await estado()), 'no da la pista a la segunda: ' + await estado());
  await di('torre ana seis', 700); ok(/^No he entendido «torre ana seis»\.$/.test(await estado()), 'repite la pista: ' + await estado());
  // Una palabra rara pegada a un peón: mejor no apuntar el peón
  await di('vale david seis', 700); ok(!/^David seis/.test(await estado()), 'apunta un peón tras una palabra no entendida: ' + await estado());
  await espera(4000);
  await di('cinco david seis'); ok(/^David seis\./.test(await estado()), 'peón, con su número de jugada delante: ' + await estado());
  await di('enroque corto'); ok(/6, enroque corto/.test(await estado()), 'enroque: ' + await estado());
  // Botones con el dictado en marcha: funcionan y el micrófono ni se cierra ni se reabre
  await pulsa('#dicBorrar'); await espera(500); ok(/^Borrada enroque corto/.test(await estado()) && await abierto(), 'borrar con el botón: ' + await estado());
  // El lector dice «Borrada enroque corto. La última es…» y el micrófono lo oye a trozos: ni se vuelve a apuntar la jugada borrada ni se cumple otra orden
  await di('borrar enroque corto'); await di('negras david seis'); ok(/^Borrada enroque corto/.test(await estado()), 'el eco de la respuesta a un botón cuenta: ' + await estado());
  // …pero otra jugada hecha con palabras sueltas de esa respuesta sí es una jugada (aquí «enroque corto» otra vez sería eco; «alfil David tres» no)
  await di('alfil david tres'); ok(/6, alfil David tres/.test(await estado()), 'jugada con palabras de la respuesta tomada por eco: ' + await estado());
  await pulsa('#dicBorrar'); await espera(500); await espera(6500); await di('enroque corto'); ok(/6, enroque corto/.test(await estado()), 'enroque de nuevo: ' + await estado());
  await pulsa('#dicBorrar'); await espera(500);
  await pulsa('#dicAtras'); await espera(500); ok(/^Atrás\. Estás después de 5, caballo César tres/.test(await estado()) && await abierto(), 'atrás con el botón: ' + await estado());
  await di('atrás'); ok(/^Atrás\. Estás después de 5, caballo César tres/.test(await estado()), 'el eco de «Atrás» vuelve a retroceder: ' + await estado());
  await espera(7000);
  await di('bela cinco'); ok(/^Nueva variante\. Bela cinco/.test(await estado()), 'variante: ' + await estado());
  // Órdenes de voz
  await di('borrar'); ok(/^Borrada Bela cinco/.test(await estado()), 'borrar de voz: ' + await estado());
  await di('david seis'); await di('atrás'); ok(/^Atrás\./.test(await estado()), 'atrás de voz: ' + await estado());
  await di('david seis'); ok(/^David seis\./.test(await estado()) && await pag.evaluate(() => window.pega.veces) === 1, 'tras las órdenes: ' + await estado());
  // Parar con el botón, y seguir
  await pulsa('#dicMicro'); await espera(900);
  ok(!(await abierto()) && await rotulo() === 'Seguir dictando' && /^Dictado parado\. La última jugada es 5, negras, David seis/.test(await estado()), 'parar: ' + await rotulo() + ' / ' + await estado());
  await espera(2500); ok(!(await abierto()), 'parado, vuelve a abrir el micrófono');
  await pulsa('#dicMicro'); await espera(500); ok(await abierto() && await rotulo() === EN_CURSO, 'no sigue al volver a pulsar');
  await di('enroque corto'); ok(/6, enroque corto/.test(await estado()), 'tras seguir: ' + await estado());
  // Una llamada u otra aplicación corta el micrófono: se para y lo dice; no reabre solo
  await pag.evaluate(() => window.pega.oyente.alCorte('prueba')); await espera(900);
  ok(!(await abierto()) && /El dictado se ha parado\. Pulsa Dictar para seguir/.test(await estado()) && await rotulo() === 'Seguir dictando', 'corte: ' + await estado());
  await espera(2500); ok(!(await abierto()) && await pag.evaluate(() => window.pega.veces) === 2, 'tras el corte reabre solo');
  // Sin permiso para el micrófono: lo dice
  await pag.evaluate(() => { window.pega.negar = 'NotAllowedError'; }); await pulsa('#dicMicro'); await espera(900);
  ok(!(await abierto()) && /no deja usar el micrófono/.test(await estado()) && await rotulo() === 'Seguir dictando', 'sin permiso: ' + await estado());
  await pag.evaluate(() => { window.pega.negar = ''; });
  // Cancelar mientras se prepara
  await pag.evaluate(() => { window.pega.tardaMotor = 1500; }); await pulsa('#dicMicro'); await espera(300); await pulsa('#dicMicro'); await espera(1800);
  ok(!(await abierto()) && /Dictado cancelado/.test(await estado()) && await rotulo() === 'Seguir dictando', 'cancelar mientras prepara: ' + await estado() + ' / ' + await rotulo());
  await pag.evaluate(() => { window.pega.tardaMotor = 0; });
  // Más opciones: para el dictado; no ofrece decir las columnas con letras (se confunden demasiado); escribir sí
  await pulsa('#dicMicro'); await espera(500); ok(await abierto(), 'no arranca tras cancelar');
  await di('alfil david siete'); ok(/^alfil David siete\./.test(await estado()), 'jugada tras cancelar: ' + await estado());
  await pulsa('#dicMas'); await espera(500); ok(!(await abierto()) && await rotulo() === 'Seguir dictando', 'Más opciones no para el dictado');
  ok(await pag.locator('#dlg button', { hasText: 'letras' }).count() === 0, 'se ofrece dictar con letras');
  await pag.locator('#dlg button', { hasText: 'Escribir las jugadas con el teclado' }).click(); await espera(500);
  await pag.fill('#dicCampo', 'Ab5 a6 Aa4'); await pag.dispatchEvent('#dicCampo', 'input'); await espera(1500);
  ok(/7, alfil Bela cinco\. Ana seis\. 8, alfil Ana cuatro\./.test(await estado()), 'campo: ' + await estado());
  ok(await pag.inputValue('#dicCampo') === '', 'el campo no se vacía');
  await pag.fill('#dicCampo', 'h6'); await pag.press('#dicCampo', 'Enter'); await espera(400);
  ok(/^Héctor seis\./.test(await estado()), 'campo con Intro: ' + await estado());
  await pag.locator('#dlg button[aria-label="Cerrar"]').first().click(); await espera(500);
  // Terminar y abrir la partida
  await pulsa('#dicTerminar'); await espera(900);
  await pag.locator('dialog button', { hasText: 'Terminar la partida' }).click(); await espera(900);
  await pag.fill('#dicBlancas', 'Prueba'); await pag.locator('form button[type=submit]').click(); await espera(2500);
  ok(/#\/nueva\/dic/.test(pag.url()), 'no abre la partida: ' + pag.url());
  ok(await pag.locator('nav.navPartida').count() === 1, 'no sale la barra de la partida');
  ok(await pag.evaluate(() => !window.pega.abierto), 'al salir de la pantalla el micrófono sigue abierto');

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
  ok(/Eva cinco/.test(await dichoYa()), 'la segunda pulsación no dice la segunda jugada: «' + await dichoYa() + '»');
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

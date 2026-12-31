// Buscar en mis bases (V95), de principio a fin, en todos los tableros. Uso: servidor en 8123 y NODE_PATH=/opt/npm-tools/node_modules node pruebas/buscar/pantallas.js [iphone|android] [sinobrero]
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'); const M = require('../auditoria/mock.js'), { Chess } = globalThis.ChessLib;
const modo = process.argv[2] || 'iphone', sinObrero = process.argv[3] === 'sinobrero', FOTOS = process.env.FOTOS || ''; let fallos = 0;
const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }), p = await ctx.newPage(); await ctx.grantPermissions(['camera', 'microphone']);
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => { if (!/MutationObserver/.test(String(e))) err.push(String(e)); });
  if (sinObrero) await p.addInitScript(() => { const W = window.Worker; window.Worker = function (u) { if (/busca/.test(u)) throw new Error('no'); return new W(u); }; });
  await p.addInitScript(() => {
    window.compartido = []; navigator.canShare = () => true; navigator.share = async (d) => { window.compartido.push({ claves: Object.keys(d), nombres: d.files.map((f) => f.name), textos: await Promise.all(d.files.map((f) => f.text())) }); };
    const P = window.pega = { oyente: null, abierto: false }; let t = 0;
    const falsa = { disponible: () => true, preparar: async () => {}, abrirMicro: async () => { P.abierto = true; return { frecuencia: 48000, via: 'pega', etiqueta: '', estado: 'running' }; }, microAbierto: () => P.abierto, datosMicro: () => ({ frecuencia: 48000, via: 'pega', etiqueta: '', estado: 'running' }),
      escuchar: (f, op) => { P.oyente = op; }, repasar: async () => ({ texto: '', palabras: [], ms: 1 }), dejarDeEscuchar: () => { P.oyente = null; }, cerrarMicro: () => { P.abierto = false; P.oyente = null; }, soltar: () => { P.abierto = false; P.oyente = null; }, nivel: () => ({ pico: 0.5, trozos: 10, estado: 'running' }) };
    Object.defineProperty(window, 'Voz', { get: () => falsa, set: () => {} });
    window.oir = (s) => { if (!P.oyente) return false; t += 2; P.oyente.alFinal(s, s.split(' ').map((w, i) => ({ word: w, conf: 1, start: t + i * 0.2, end: t + i * 0.2 + 0.1 }))); return true; };
  });
  const z = (ms) => p.waitForTimeout(ms), ir = async (r) => { await p.goto('http://localhost:8123/LICENCIAS.txt'); await p.evaluate(() => localStorage.removeItem('dc.borradores')); await p.goto('http://localhost:8123/#/' + r); await z(1300); };
  const foto = async (n) => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, modo + '_' + n + '.png') }); };
  const dlg = () => p.evaluate(() => { const d = document.querySelector('#dlg'); return d.open ? { t: d.querySelector('#dlgTitulo').textContent, bs: [...d.querySelectorAll('.caja button')].map((b) => b.getAttribute('aria-label') || b.textContent), foco: (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent) } : null; });
  const pulsa = async (t, ms) => { const r = await p.evaluate((x) => { const d = document.querySelector('#dlg'), caja = d.open ? d : document; const b = [...caja.querySelectorAll('button')].find((y) => y.getClientRects().length && ((y.getAttribute('aria-label') || '') === x || y.textContent.trim() === x)); if (!b) return false; b.focus(); b.click(); return true; }, t); if (!r) ok(false, 'botón: ' + t, await dlg()); await z(ms || 700); };
  const foco = () => p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.trim());
  const lista = () => p.evaluate(() => [...document.querySelectorAll('#vista .lista .tarjeta')].map((b) => b.getAttribute('aria-label')));
  const nota = () => p.evaluate(() => (document.querySelector('.cabPos .nota') || {}).textContent), ruta = () => p.evaluate(() => location.hash), dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const botones = () => p.evaluate(() => [...document.querySelectorAll('#vista .acciones button')].filter((b) => !b.hidden).map((b) => b.textContent));
  const jugada = () => p.evaluate(() => { const e = document.querySelector('.estado > span'); return e && e.textContent; }), pos = () => p.evaluate(() => [...document.querySelectorAll('#tablero button')].map((b) => b.dataset.c + (b.dataset.p || '')).sort().join());
  const buscar = async (t) => { await p.click('#btnPartida'); await z(500); await pulsa('Buscar en mis bases', 500); if (t) await pulsa(t, 1500); };
  const volver = async () => { await p.click('#btnAtras'); await z(1100); };

  // ----- Las bases -----
  // Caro del avance: 1.e4 c6 2.d4 d5 3.e5. En «Caro-Kann_clases», partidas 8, 15 y 25 a 27 de 30 (una por transposición, otra en una subvariante, otra en la introducción de otra variante).
  await ir('bases');
  const cab = (i, extra) => '[Event "Clase ' + i + '"]\n[White "Blancas ' + i + '"]\n[Black "Negras ' + i + '"]\n[Date "20' + String(10 + i % 15) + '.01.01"]\n[Result "1-0"]\n' + (extra || '') + '\n';
  const caro = []; for (let i = 1; i <= 30; i++) caro.push(cab(i) + '1. e4 c5 2. Nf3 d6 { otra cosa } 1-0');
  caro[7] = cab(8) + '1. e4 c6 2. d4 d5 3. e5 Bf5 { ¡El avance! } 4. h4 $1 (4. Nf3 e6 { [%cal Gf3g5] Normal }) h5 1-0'; caro[14] = cab(15) + '1. d4 d5 2. e4 c6 3. e5 c5 1-0';
  caro[24] = cab(25) + '1. e4 c5 (1... c6 2. d4 d5 3. Nc3 (3. e5 Bf5) dxe4) 2. Nf3 1-0'; caro[25] = cab(26) + '1. e4 c6 2. d4 d5 3. e5 Bf5 1-0'; caro[26] = cab(27) + '1. e4 c6 2. d4 d5 3. e5 e6 1-0';
  const grande = []; for (let i = 1; i <= 900; i++) grande.push(cab(i) + (i === 700 || i === 702 ? '1. e4 c6 2. d4 d5 3. e5 g6 1-0' : '1. d4 Nf6 2. c4 g6 1-0'));
  const ids = await p.evaluate(async ([caro, grande]) => {
    const bd = await new Promise((r) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => r(q.result); }), tx = bd.transaction(['nodos', 'partidas'], 'readwrite'), N = tx.objectStore('nodos'), P = tx.objectStore('partidas');
    const pon = (o) => new Promise((r) => { const q = N.add(Object.assign({ creado: 1766600000000, bytes: 1000 }, o)); q.onsuccess = () => r(q.result); });
    const base = async (padre, nombre, ps) => { const b = await pon({ padre, tipo: 'base', nombre }); ps.forEach((pgn, i) => { const t = (n) => (new RegExp('\\[' + n + ' "([^"]*)"').exec(pgn) || [])[1] || ''; P.add({ base: b, orden: i + 1, blancas: t('White'), negras: t('Black'), resultado: t('Result'), fecha: t('Date'), evento: t('Event'), eco: '', pgn }); }); return b; };
    const o = {}; o.ada = await pon({ padre: 0, tipo: 'carpeta', nombre: 'Biblioteca_adaptada' }); o.nor = await pon({ padre: 0, tipo: 'carpeta', nombre: 'Biblioteca normal' });
    o.grande = await base(o.ada, 'Muchas partidas', grande); o.caro = await base(o.ada, 'Caro-Kann_señor', caro); o.uno = await base(o.nor, 'Repertorio', [caro[7]]); o.dos = await base(o.ada, 'Repertorio', [caro[7]]); o.nada = await base(0, 'Sin ella', [caro[0]]); o.vacia = await base(0, 'Vacía', []);
    return new Promise((r) => { tx.oncomplete = () => r(o); });
  }, [caro, grande]);
  const entero = () => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => { const tx = q.result.transaction(['nodos', 'partidas']), a = tx.objectStore('nodos').getAll(), b = tx.objectStore('partidas').getAll(); tx.oncomplete = () => res(JSON.stringify([a.result, b.result])); }; }));
  const antes = await entero();

  // ----- Desde una partida propia: todas -----
  const caro8 = await p.evaluate((b) => new Promise((r) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => { const g = q.result.transaction('partidas').objectStore('partidas').index('base').getAllKeys(b); g.onsuccess = () => r(g.result[7]); }; }), ids.caro);
  await ir('juego/' + caro8); for (let i = 0; i < 5; i++) await pulsa('Siguiente', 350); const j0 = await jugada(), p0 = await pos(); ok(j0 === '3. e5', 'Partida propia: en la posición', j0);
  await p.click('#btnPartida'); await z(500); let d = await dlg(); ok(d && d.bs.includes('Buscar en mis bases'), 'Está en el menú de la partida', d); ok(await p.evaluate(() => ![...document.querySelectorAll('#vista button')].some((b) => /mis bases/.test(b.textContent))), 'Y no a la vista'); await foto('0menu');
  await pulsa('Buscar en mis bases', 500); d = await dlg(); ok(d && d.t === 'Buscar en mis bases' && d.bs.slice(2).join() === 'En todas,Elegir una base,Elegir una carpeta' && d.foco === 'En todas', 'Tres opciones: En todas, Elegir una base y Elegir una carpeta', d);
  await p.click('#dlg .conTexto'); await z(600); d = await dlg(); ok(d && d.t === 'Menú de la partida' && d.foco === 'Buscar en mis bases', 'Volver: al menú, sobre la misma opción', d); await pulsa('Buscar en mis bases', 500);
  await dichos(); await p.evaluate(() => { window.focos = []; }); await pulsa('En todas', 1500); await foto('1todas');
  let l = await lista(); ok(l.length === 4 && l[0] === 'Caro-Kann señor, 5 partidas' && l[1] === 'Muchas partidas, 2 partidas' && /^Repertorio, en Biblioteca/.test(l[2]) && l[2] !== l[3], 'Bases, de más a menos; las de igual nombre dicen su carpeta', l);
  ok(await foco() === l[0], 'El foco, en la primera', await foco()); ok(!(await dichos()).length, 'Sin lecturas de más', await dichos()); ok((await p.evaluate(() => window.focos)).filter((x) => /Caro-Kann señor/.test(x)).length === 1, 'El lector va directo, sin pasar por otro sitio', await p.evaluate(() => window.focos));
  ok(await nota() === 'La posición está en 4 bases.', 'Arriba, en cuántas bases', await nota());
  await pulsa(l[0], 1200); await foto('2filtrada'); l = await lista();
  ok(l.length === 5 && ['8', '15', '25', '26', '27'].every((n, i) => l[i].startsWith(n + '. ')), 'Al abrir una base, solo las que la tienen, en su orden y con su número: transposición y subvariante incluidas', l);
  ok(await foco() === l[0], 'El foco, en la primera partida', await foco()); ok(await nota() === 'La posición está en 5 partidas: 8, 15 y 25 a 27.', 'Arriba, en cuántas y cuáles', await nota());
  ok((await botones()).join() === 'Mostrar base completa,Compartir estas 5', 'Botones de la vista filtrada', await botones()); ok(!l.some((x) => /con la posición/.test(x)), 'Sin marca donde sobra');
  await pulsa('Mostrar base completa'); await foto('3completa'); l = await lista(); ok(l.length === 30 && l[0].startsWith('1. ') && l[29].startsWith('30. '), 'Base completa: todas, en su orden', l.length);
  ok(/^8\. .*con la posición/.test(await foco()), 'El foco, en la primera que la tiene', await foco()); ok(l.filter((x) => /con la posición/.test(x)).map((x) => parseInt(x)).join() === '8,15,25,26,27', 'Marcadas solo las que la tienen'); ok((await botones()).join() === 'Solo con la posición', 'El botón cambia de nombre y no se puede compartir', await botones());
  ok(await p.evaluate(() => { const r = document.activeElement.getBoundingClientRect(), b = document.querySelector('header.barra').getBoundingClientRect(); return r.top >= b.bottom - 1 && r.top < b.bottom + 40; }), 'A la vista, la primera que la tiene queda arriba del todo');
  await pulsa(l[14], 1300); ok(/juego/.test(await ruta()), 'Se abre una partida'); await volver(); ok(/^15\. /.test(await foco()) && (await lista()).length === 30, 'Volver: a la base completa, sobre la que se abrió', await foco());
  await pulsa('Solo con la posición'); ok((await lista()).length === 5 && /^8\. /.test(await foco()), 'Solo con la posición: vuelve a la anterior', await foco());
  await pulsa((await lista())[2], 1300); await volver(); ok(/^25\. /.test(await foco()) && (await lista()).length === 5, 'Volver de una partida: a la lista filtrada, sobre ella', await foco());

  // ----- Compartir -----
  await pulsa('Compartir estas 5'); await foto('4compartir'); d = await dlg(); ok(d && d.t === 'Compartir estas 5' && d.foco === 'Nombre: Caro-Kann_senor B12' && d.bs.join() === 'Cerrar,Compartir,Editar nombre,Cancelar', 'Nombre puesto: la base y el código ECO', d);
  await pulsa('Compartir', 900); let c = await p.evaluate(() => window.compartido); const esperado = [7, 14, 24, 25, 26].map((i) => caro[i]).join('\n\n') + '\n';
  ok(c.length === 1 && c[0].claves.join() === 'files' && c[0].nombres.join() === 'Caro-Kann_senor B12.pgn', 'Se comparte un solo archivo y nada más (ni título ni texto)', c[0] && [c[0].claves, c[0].nombres]); ok(c[0] && c[0].textos[0] === esperado, 'Dentro, las cinco partidas enteras, letra por letra', c[0] && c[0].textos[0].slice(0, 300));
  ok(await foco() === 'Compartir estas 5', 'Después, el foco vuelve al botón', await foco());
  await pulsa('Compartir estas 5'); await pulsa('Editar nombre', 400); ok(await p.evaluate(() => document.activeElement.id === 'campoTexto' && document.activeElement.value === ''), 'Editar nombre: lo borra y deja escribir'); await foto('5nombre'); await p.keyboard.type('Clase de Año ñu'); await p.keyboard.press('Enter'); await z(300); ok(await foco() === 'Compartir', 'Intro: a Compartir', await foco());
  await pulsa('Compartir', 900); c = await p.evaluate(() => window.compartido); ok(c.length === 2 && c[1].nombres[0] === 'Clase de Ano nu.pgn', 'Sale con el nombre escrito (sin tildes ni eñes)', c[1] && c[1].nombres);

  // ----- Volver, paso a paso, hasta el tablero -----
  await volver(); ok(await foco() === 'Caro-Kann señor, 5 partidas', 'Volver: a la lista de bases, sobre la que se abrió', await foco()); await volver();
  ok(await ruta() === '#/juego/' + caro8 && await jugada() === j0 && await pos() === p0, 'Volver: al mismo tablero y la misma posición', [await ruta(), await jugada()]);
  await buscar('En todas'); await pulsa((await lista())[0], 900); await pulsa((await lista())[0], 1300); ok(await ruta() === '#/juego/' + caro8 && await jugada() === 'Posición inicial', 'La misma partida, abierta desde los resultados'); await pulsa('Siguiente'); await volver(); await volver(); await volver();
  ok(await jugada() === j0, 'Y el tablero del que se vino sigue donde estaba', await jugada());
  await buscar('En todas'); await pulsa((await lista())[0], 900); await p.click('#btnCerrar'); await z(1100); ok(await jugada() === j0, 'La X: directa al tablero, en la misma posición', await jugada());
  await buscar('En todas'); await pulsa((await lista())[0], 900); await p.goBack(); await z(900); await p.goBack(); await z(1100); ok(await jugada() === j0, 'El gesto de atrás del teléfono, igual', await jugada());

  // ----- Elegir una base -----
  await buscar('Elegir una base'); d = await dlg(); ok(d && d.t === 'Elegir una base' && d.bs.includes('Carpeta: Biblioteca adaptada') && d.bs.includes('Base de datos: Sin ella'), 'Elegir una base: carpetas y bases', d);
  await pulsa('Cancelar'); ok(await jugada() === j0 && !(await dlg()), 'Cancelar: se sigue en el tablero'); await buscar('Elegir una base'); await pulsa('Carpeta: Biblioteca adaptada'); await pulsa('Base de datos: Muchas partidas', 1500);
  l = await lista(); ok(l.length === 2 && /^700\. /.test(l[0]) && await foco() === l[0], 'Base elegida: solo las que la tienen, foco en la primera', l); ok((await nota()) === 'La posición está en 2 partidas: 700 y 702.', 'Y arriba, cuáles', await nota());
  await pulsa('Mostrar base completa', 1200); ok(/^700\. .*con la posición/.test(await foco()), 'Base grande completa: foco en la primera que la tiene', await foco()); l = await lista(); ok(l.length === 200 && /^650\. /.test(l[0]), 'De una base grande salen las de alrededor', [l.length, l[0]]); await foto('6grande');
  await pulsa('Mostrar partidas anteriores (649)', 900); l = await lista(); ok(l.length === 400 && /^450\. /.test(l[0]) && /^649\. /.test(await foco()) && l.every((x, i) => x.startsWith((450 + i) + '. ')), 'Mostrar anteriores: seguidas y en orden', [l.length, l[0], await foco()]);
  await pulsa('Mostrar más partidas (51 restantes)', 900); l = await lista(); ok(l.length === 451 && /^850\. /.test(await foco()), 'Mostrar más, hasta la última', [l.length, await foco()]);
  await volver(); ok(await jugada() === j0, 'Volver: directo al tablero', await jugada());
  await buscar('Elegir una base'); await pulsa('Base de datos: Sin ella', 1300); ok(await foco() === 'Ninguna partida de esta base tiene la posición.' && (await botones()).join() === 'Mostrar base completa', 'Base sin la posición: se dice', [await foco(), await botones()]); await volver();
  await buscar('Elegir una base'); await pulsa('Base de datos: Vacía', 1300); ok(await foco() === 'La base está vacía.', 'Base vacía', await foco()); await volver();
  // Recarga del teléfono en medio
  await buscar('En todas'); await p.reload(); await z(1600); ok((await lista()).length === 4, 'Si el teléfono recarga la aplicación, los resultados siguen ahí'); await pulsa((await lista())[0], 1200); await pulsa('Compartir estas 5'); ok((await dlg()).foco === 'Nombre: Caro-Kann_senor B12', 'Y el código ECO, también', await dlg()); await pulsa('Cancelar'); await volver(); await volver(); ok(await ruta() === '#/juego/' + caro8, 'Y Volver lleva a la partida', await ruta());

  // ----- Con jugadas propias sin guardar -----
  await ir('juego/' + caro8); for (let i = 0; i < 4; i++) await pulsa('Siguiente', 350); await p.click('#tablero [data-c="b1"]'); await z(300); await p.click('#tablero [data-c="d2"]'); await z(900); const j1 = await jugada(); ok(/^3\. Cd2/.test(j1), 'Variante propia sin guardar', j1);
  await buscar('En todas'); ok(await foco() === 'Ninguna de tus bases tiene esta posición.' && !(await dlg()), 'Ninguna: se dice, y no pregunta si guardar', [await foco(), await dlg()]); await foto('7ninguna'); await volver(); ok(await jugada() === j1, 'Al volver, la variante sigue ahí, sin guardar nada', await jugada());
  await pulsa('Anterior'); await buscar('En todas'); await pulsa((await lista())[0], 900); await pulsa((await lista())[1], 1300); ok(/juego/.test(await ruta()) && !(await dlg()), 'Abrir una hallada tampoco pregunta');
  await pulsa('Siguiente'); await p.click('#tablero [data-c="g8"]'); await z(300); await p.click('#tablero [data-c="f6"]'); await z(900); await p.click('#btnAtras'); await z(800); d = await dlg(); ok(d && /Guardar la partida/.test(d.t), 'Con cambios en la hallada, al volver sí pregunta', d); await pulsa('Salir sin guardar', 1100); ok(/posicion/.test(await ruta()), 'Y vuelve a los resultados');
  await volver(); await volver(); ok(await jugada() === '2... d5', 'De vuelta en el tablero', await jugada()); await pulsa('Siguiente'); d = await dlg(); ok(d && /líneas/.test(d.t), 'Con su variante propia', d); await pulsa('Cerrar');
  await p.click('#btnAtras'); await z(700); d = await dlg(); ok(d && /Guardar la partida/.test(d.t), 'Al salir de verdad, pregunta como siempre', d); await pulsa('Salir sin guardar', 900);

  // ----- Tablero de análisis -----
  await ir('tablero'); await p.evaluate(() => [...document.querySelectorAll('.tarjeta')].find((b) => /Partida nueva/.test(b.textContent)).click()); await z(1200);
  for (const [a, b] of [['d2', 'd4'], ['d7', 'd5'], ['e2', 'e4'], ['c7', 'c6'], ['e4', 'e5']]) { await p.click('#tablero [data-c="' + a + '"]'); await z(150); await p.click('#tablero [data-c="' + b + '"]'); await z(450); }
  const pA = await pos(); await buscar('En todas'); ok((await lista())[0] === 'Caro-Kann señor, 5 partidas', 'Tablero de análisis: por otro orden de jugadas', await lista()); await volver(); ok(await pos() === pA && await jugada() === '3. e5', 'Y al volver, lo mismo', await jugada());

  // ----- Retransmisión en directo, con jugadas que llegan -----
  const G = M.E.partidas.find((g) => g.res === '*'); G.sans = ['e4', 'c6', 'd4', 'd5', 'e5']; await ir('partida/' + M.RID + '/' + G.id); await z(800); ok(await jugada() === '3. e5', 'Directo: en la última jugada', await jugada());
  await p.click('#btnPartida'); await z(500); await pulsa('Buscar en mis bases', 500); G.sans = G.sans.concat(['Bf5', 'Nf3']); await z(1500); await pulsa('Elegir una base', 900); await pulsa('Carpeta: Biblioteca adaptada', 900); await pulsa('Base de datos: Caro-Kann señor', 1500);
  ok((await nota()) === 'La posición está en 5 partidas: 8, 15 y 25 a 27.', 'Llegan jugadas mientras se elige: se busca la que se tenía delante', await nota()); await z(1500); await volver(); await z(600); ok(await jugada() === '3. e5', 'Al volver, en la misma posición aunque la partida haya seguido', await jugada());
  await pulsa('Final'); ok(await jugada() === '4. Cf3', 'Y la partida sigue al día', await jugada());

  // ----- Colocar las piezas -----
  await ir('editor/0'); ok(await p.evaluate(() => { const b = document.querySelector('#btnPartida'); return !b.hidden && b.getAttribute('aria-label') === 'Más opciones'; }), 'Colocar las piezas: menú Más opciones'); await dichos(); await p.click('#btnPartida'); await z(500); await pulsa('Buscar en mis bases', 600); ok(!(await dlg()) && /vacío/.test((await dichos()).join()), 'Tablero vacío: se dice');
  await pulsa('Poner la posición inicial'); for (const [pz, cs] of [['Borrador, deja la casilla vacía', ['e2', 'd2', 'c7', 'd7']], ['Peón blanco', ['d4', 'e5']], ['Peón negro', ['c6', 'd5']]]) { await pulsa(pz, 200); for (const x of cs) { await p.click('#tablero [data-c="' + x + '"]'); await z(120); } }
  await pulsa('Turno: juegan las blancas', 300); await foto('8colocar'); const pE = await pos(); await buscar('En todas'); ok((await lista())[0] === 'Caro-Kann señor, 5 partidas', 'Colocada a mano: la encuentra', await lista()); await pulsa((await lista())[0], 900); await pulsa('Compartir estas 5'); ok((await dlg()).foco === 'Nombre: Caro-Kann_senor B12', 'Colocada a mano: el código ECO sale igual', await dlg()); await pulsa('Cancelar'); await volver(); await volver(); ok(await pos() === pE, 'Al volver, las piezas siguen colocadas');

  // ----- Problemas -----
  await ir('problema/fork/2'); const f = fs.readFileSync(path.join(__dirname, '../../problemas/fork.txt'), 'utf8').split('\n').filter((x) => x[0] === '2')[0], jug = f.split('|')[1].trim().split(' ');
  if (jug.length > 3) { await p.click('#tablero [data-c="' + jug[1].slice(0, 2) + '"]'); await z(200); await p.click('#tablero [data-c="' + jug[1].slice(2, 4) + '"]'); await z(1800); }
  const pP = await pos(); await foto('9problema'); await buscar('En todas'); ok(await foco() === 'Ninguna de tus bases tiene esta posición.', 'Problemas: busca la posición', await foco()); await volver(); ok(await pos() === pP, 'Problemas: al volver, el mismo problema en la misma jugada');
  if (jug.length > 3) { await p.click('#tablero [data-c="' + jug[3].slice(0, 2) + '"]'); await z(200); await p.click('#tablero [data-c="' + jug[3].slice(2, 4) + '"]'); await z(1200); ok(/Correcto/.test((await dichos()).join()), 'Problemas: y se sigue resolviendo', await dichos()); }

  // ----- Dictar una partida -----
  await ir('dictar'); if (await dlg()) await pulsa('Cerrar'); await p.click('#dicEmpezar'); await z(900); await pulsa('Más opciones'); await pulsa('Escribir las jugadas con el teclado'); await p.fill('#dicCampo', 'e4 c6 d4 d5 e5'); await pulsa('Apuntar', 900); if (await dlg()) await pulsa('Cerrar');
  const mini = () => p.evaluate(() => [...document.querySelectorAll('.escTablero > div')].map((x) => x.dataset.p || '.').join('')), m0 = await mini(); await pulsa('Más opciones'); await foto('10dictado'); await pulsa('Buscar en mis bases', 500); await dichos(); await pulsa('En todas', 1500);
  ok((await lista())[0] === 'Caro-Kann señor, 5 partidas' && !(await dichos()).some((x) => /Portapapeles/.test(x)), 'Dictar partida: busca, sin avisos de más', [await lista(), await dichos()]); await volver(); ok(await mini() === m0 && await foco() === 'Seguir dictando' || /dictar/i.test(await foco()) && await mini() === m0, 'Dictar partida: al volver, la misma posición y el lector en el botón de dictar', await foco());
  await pulsa(await foco(), 4500); await p.evaluate(() => window.oir('alfil félix cinco')); await z(2500); ok(await mini() !== m0, 'Dictar partida: se sigue dictando');

  // ----- Dictar una posición -----
  await ir('editor/0/voz'); if (await dlg()) await pulsa('Cerrar'); await p.click('#pvEmpezar'); await z(900); for (const s of ['rey eva uno', 'negras', 'rey eva ocho']) { await p.evaluate((x) => window.oir(x), s); await z(900); }
  await p.click('#btnPartida'); await z(500); ok(!(await p.evaluate(() => !!window.pega.oyente)), 'Dictar posición: con el menú abierto no escucha'); await pulsa('Cerrar', 900); ok(await p.evaluate(() => !!window.pega.oyente), 'Dictar posición: al cerrarlo, sigue escuchando');
  await p.click('#btnPartida'); await z(500); await pulsa('Buscar en mis bases', 500); d = await dlg(); ok(d && d.t === 'Buscar en mis bases', 'Dictar posición: no pregunta quién juega', d); const pV = await pos(); await pulsa('En todas', 1500); ok(await foco() === 'Ninguna de tus bases tiene esta posición.', 'Dictar posición: busca', await foco()); await volver(); ok(await pos() === pV && !(await dlg()), 'Dictar posición: al volver, las mismas piezas');

  // ----- Escáner (cámara de pega: solo se comprueba que guarda y recupera la partida) -----
  await ir('escaner'); ok(await p.evaluate(() => document.querySelector('#btnPartida').hidden), 'Escáner: sin tablero todavía, sin menú');
  ok(!err.length, 'Sin errores en la página', err); ok(await entero() === antes, 'Las bases están exactamente igual que al empezar');
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('ROTO', e); process.exit(2); });

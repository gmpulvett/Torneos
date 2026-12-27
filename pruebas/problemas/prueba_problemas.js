// Recorre los problemas de principio a fin en un teléfono simulado: listas, descarga, jugada mala, pista, solución, jugadas buenas, paso al siguiente, memoria de lo hecho y uso sin internet.
// Uso: python3 -m http.server 8123 en la carpeta de la aplicación y node pruebas/problemas/prueba_problemas.js iphone|android
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path');
const raizApp = path.join(__dirname, '..', '..'), modo = process.argv[2] || 'iphone';
const Chess = new Function(fs.readFileSync(path.join(raizApp, 'lib/chess.js'), 'utf8') + '; return ChessLib;')().Chess;
const problemasDe = (t, n) => fs.readFileSync(path.join(raizApp, 'problemas', t + '.txt'), 'utf8').split('\n').filter((f) => f[0] === String(n)).map((f) => { const m = /^(\d) (\S+) (\d+) ([^|]+)\|(.+)$/.exec(f); return { id: m[2], nivel: +m[3], fen: m[4] + ' 0 1', jugadas: m[5].split('|')[0].split(' '), igualar: m[5].endsWith('|=') }; });
let bien = 0, mal = 0;
const cierto = (que, si, dato) => { if (si) bien++; else mal++; console.log((si ? 'bien  ' : 'FALLA ') + que + (dato != null ? ' → ' + String(dato).slice(0, 230) : '')); };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  let sinRed = false;
  await p.route(/lichess|githubusercontent/, (r) => r.abort());
  await p.route(/\/problemas\//, (r) => (sinRed ? r.abort() : r.continue()));
  const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  await p.addInitScript(() => {
    window.__dicho = [];
    const mirar = () => { for (const id of ['aviso', 'avisoYa']) { const e = document.getElementById(id); if (!e) return setTimeout(mirar, 20); new MutationObserver(() => { const t = e.textContent.replace(/\u200B/g, '').trim(); if (t) window.__dicho.push(t); }).observe(e, { childList: true, subtree: true }); } };
    document.addEventListener('DOMContentLoaded', mirar);
    document.addEventListener('focusin', (e) => { if (e.target.classList && e.target.classList.contains('estado')) window.__dicho.push('[foco] ' + e.target.querySelector('.soloLector').textContent); });
  });
  const oido = async () => { const d = await p.evaluate(() => window.__dicho.splice(0)); return d.join(' || '); };
  const foco = () => p.evaluate(() => { const f = document.activeElement; if (!f) return ''; const a = f.getAttribute('aria-label'); return f.tagName + ' «' + (a != null ? a : f.classList.contains('estado') ? f.querySelector('.soloLector').textContent : f.textContent).trim() + '»'; });
  const pulsar = async (texto, ms) => { const ok = await p.evaluate((t) => { const b = [...document.querySelectorAll('#vista button, #dlg button')].find((x) => ((x.getAttribute('aria-label') || '') + ' ' + x.textContent).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, texto); await z(ms || 900); return ok; };
  const casilla = async (c, ms) => { await p.evaluate((n) => { const b = document.querySelector('#tablero button[data-c="' + n + '"]'); b.focus(); b.click(); }, c); await z(ms || 350); };
  const jugar = async (u, ms) => { await casilla(u.slice(0, 2)); await casilla(u.slice(2, 4), 100); if (u[4]) await pulsar({ q: 'Dama', r: 'Torre', b: 'Alfil', n: 'Caballo' }[u[4]], 200); await z(ms || 1700); };
  const guardado = () => p.evaluate(() => JSON.parse(localStorage.getItem('dc.problemas') || 'null'));

  // Menú principal y lista de temas
  await p.goto('http://localhost:8123/#/tablero'); await z(900); await p.click('#btnMenu'); await z(500);
  cierto('el menú principal tiene «Problemas», detrás de Tablero de análisis', await p.evaluate(() => { const l = [...document.querySelectorAll('#menu nav a:not([hidden])')].map((a) => a.textContent.trim()); return l.indexOf('Problemas') === l.indexOf('Tablero de análisis') + 1; }));
  await p.evaluate(() => [...document.querySelectorAll('#menu nav a')].find((a) => a.textContent.trim() === 'Problemas').click()); await z(1500);
  const temas = await p.evaluate(() => [...document.querySelectorAll('#vista .lista button')].map((b) => b.getAttribute('aria-label')));
  cierto('salen los 74 temas, el primero «Cualquier tema, mezclados» y el segundo «Ataque doble»', temas.length === 74 && temas[0].startsWith('Cualquier tema, mezclados. 2000 problemas') && temas[1].startsWith('Ataque doble. 1000 problemas'), temas.length + ': ' + temas.slice(0, 3).join(' / '));
  cierto('el lector cae en el primer tema', (await foco()).includes('Cualquier tema, mezclados'), await foco());
  cierto('título de la pantalla', (await p.title()).startsWith('Problemas ·'), await p.title());
  // Descarga completa al teléfono
  let bajado = null; for (let i = 0; i < 60 && !bajado; i++) { await z(500); bajado = await p.evaluate(() => localStorage.getItem('dc.probBajado')); }
  const enAlmacen = await p.evaluate(async () => (await (await caches.open('problemas-1')).keys()).length);
  cierto('todos los temas quedan guardados en el teléfono', !!bajado && enAlmacen === 74, 'marca ' + bajado + ', archivos ' + enAlmacen + ', aviso: ' + await p.evaluate(() => document.querySelector('#vista p.nota').textContent));
  await oido();
  // Niveles
  await pulsar('Ataque doble.');
  const niveles = await p.evaluate(() => [...document.querySelectorAll('#vista .lista button')].map((b) => b.getAttribute('aria-label')));
  cierto('cinco niveles con su franja de puntos', niveles.length === 5 && niveles[0] === 'Los más fáciles. Hasta 1049 puntos de Lichess. 200 problemas.' && niveles[2] === 'Medio. De 1350 a 1649 puntos de Lichess. 200 problemas.' && niveles[4].startsWith('Los más difíciles. De 1950 puntos en adelante'), niveles.join(' / '));
  // Problema
  await pulsar('Medio.', 1400);
  const lista = problemasDe('fork', 2), P = lista[0], ch = new Chess(P.fen); const rival = ch.move({ from: P.jugadas[0].slice(0, 2), to: P.jugadas[0].slice(2, 4), promotion: P.jugadas[0][4] });
  const bando = ch.turn();
  let f = await foco();
  const otro = bando === 'w' ? 'negro' : 'blanco', mio = bando === 'w' ? 'blancas' : 'negras';
  cierto('al abrir, el lector va a la línea del problema: número, nivel, última jugada del otro bando por su color y «juegan y ganan»', f.startsWith('P «Problema 1, nivel ' + P.nivel + '. Última jugada del ' + otro + ': ') && f.endsWith('. Juegan ' + mio + ' y ganan.»'), f);
  cierto('no se dice nada más por el aviso al abrir', !(await oido()).replace(/\[foco\][^|]*/g, '').replace(/[| ]/g, ''), '');
  cierto('tablero con el bando que resuelve abajo', await p.evaluate((b) => document.querySelector('#tablero button').dataset.c === (b === 'w' ? 'a8' : 'h1'), bando));
  cierto('64 casillas con nombre y cinco botones abajo con nombre', await p.evaluate(() => [...document.querySelectorAll('#tablero button')].every((b) => b.getAttribute('aria-label')) && [...document.querySelectorAll('.navPartida button')].map((b) => b.getAttribute('aria-label')).join('|') === 'Pista|Ver la solución|Decir el problema otra vez|Problema anterior|Siguiente problema'));
  cierto('en pantalla, notación normal', /^Problema 1 de 200 · nivel \d+ · juegan (blancas|negras) y ganan$/.test(await p.evaluate(() => document.querySelector('.estado span').textContent)) && (await p.evaluate(() => document.querySelector('.detalleProblema').textContent)).includes(rival.san.replace(/[KQRBN]/g, (l) => ({ K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' }[l]))), await p.evaluate(() => document.querySelector('.detalleProblema').textContent));
  // Bandos y leer posición
  await pulsar('tu bando', 400); let o = await oido(); cierto('tocar tu bando dice solo tus piezas', /rey/i.test(o) && o.length > 20, o);
  await p.click('#btnLeer'); await z(400); o = await oido(); cierto('Leer posición dice las dos', /Blancas/i.test(o) && /Negras/i.test(o), o.slice(0, 120));
  // Jugada mala: una legal que no es la solución ni da mate
  const buena = P.jugadas[1], otra = ch.moves({ verbose: true }).find((m) => m.from + m.to !== buena.slice(0, 4) && !m.promotion && !m.san.includes('#'));
  await jugar(otra.from + otra.to, 700); o = await oido();
  cierto('jugada mala: se dice que no es y no se hace', o.includes('no es la jugada. Prueba otra.') && await p.evaluate((c) => !!document.querySelector('#tablero button[data-c="' + c + '"]').dataset.p, otra.from), o);
  await pulsar('Pista', 400); o = await oido(); cierto('pista: dice qué pieza mover', /^Pista: mueve (el|la) \S+ de /.test(o), o);
  await pulsar('Ver la solución', 400); o = await oido(); cierto('solución: dice las jugadas que faltan', o.startsWith('Solución: '), o);
  await pulsar('Decir el problema otra vez', 400); o = await oido(); cierto('repetir: vuelve a decir el problema', o.startsWith('Problema 1, nivel '), o);
  // Solución entera
  for (let i = 1; i < P.jugadas.length; i += 2) {
    await jugar(P.jugadas[i], i + 2 < P.jugadas.length ? 1600 : 4300); o = await oido(); f = await foco();
    if (i + 2 < P.jugadas.length) cierto('jugada buena ' + ((i + 1) / 2) + ': el rival responde y se dice de una vez por el aviso, sin mover el lector de la casilla', /\|\| Correcto\. El (negro|blanco) responde .+\. Te toca\.$/.test(o) && !o.includes('[foco]') && f.startsWith('BUTTON'), o);
    else cierto('última jugada: «Correcto. Resuelto…» (con ayuda, por la pista) y después, aparte, el problema siguiente', o.includes('Correcto. Resuelto, con ayuda o con algún fallo.') && o.includes('Problema 2, nivel ' + lista[1].nivel + '.') && !o.includes('fallo. Problema 2'), o + ' ## foco ' + f);
    if (i + 2 >= P.jugadas.length) cierto('al girarse el tablero para el problema siguiente, el lector sigue en una casilla', f.startsWith('BUTTON') && / (uno|dos|tres|cuatro|cinco|seis|siete|ocho), /.test(f), f);
    if (i === 1 && i + 2 < P.jugadas.length) { const resp = /El (?:negro|blanco) responde (.+)\. Te toca\./.exec(o); await pulsar('Decir el problema otra vez', 400); const r2 = await oido(); cierto('Repetir, a mitad del problema, dice la última respuesta del rival', !!resp && r2.includes('Última jugada del ' + otro + ': ' + resp[1] + '.'), r2); await p.evaluate(() => document.querySelector('#tablero button').focus()); }
  }
  let g = await guardado();
  cierto('queda apuntado: va por el segundo, uno resuelto con ayuda', g && JSON.stringify(g.p['fork/2']) === '[1,0,1,[0]]' && g.ult.join() === 'fork,2', JSON.stringify(g));
  // Segundo problema, limpio
  const P2 = lista[1]; await p.evaluate(() => document.querySelector('#tablero button').focus());
  for (let i = 1; i < P2.jugadas.length; i += 2) await jugar(P2.jugadas[i], i + 2 < P2.jugadas.length ? 1600 : 4300);
  o = await oido(); cierto('segundo problema resuelto a la primera y pasa al tercero', o.includes('Problema 3, nivel ' + lista[2].nivel + '.'), o.slice(-200));
  // Sin internet y volviendo a entrar: sigue por el tercero
  sinRed = true; await p.reload(); await z(1800); f = await foco();
  cierto('sin internet, al volver a entrar se sigue por el tercero', f.startsWith('P «Problema 3, nivel ' + lista[2].nivel), f);
  await p.goto('http://localhost:8123/#/problemas'); await z(1500);
  const arriba = await p.evaluate(() => [...document.querySelectorAll('#vista .lista button')].slice(0, 3).map((b) => b.getAttribute('aria-label')));
  cierto('la lista empieza por «Continuar» con el tema, el nivel y por dónde se va; y el tema dice lo resuelto', arriba[0] === 'Continuar: Ataque doble, medio. Problema 3 de 200.' && arriba[2] === 'Ataque doble. 2 resueltos de 1000.', arriba.join(' / '));
  cierto('el lector cae en Continuar', (await foco()).includes('Continuar: Ataque doble'), await foco());
  await pulsar('Continuar', 1400);
  // Saltar sin resolver
  await oido(); await pulsar('Siguiente problema', 600); o = await oido(); g = await guardado();
  cierto('Siguiente sin resolver: pasa al cuarto y no cuenta como resuelto', o.startsWith('Problema 4, nivel ') && JSON.stringify(g.p['fork/2']) === '[3,1,1,[0,1]]', o + ' ' + JSON.stringify(g.p));
  // Volver lleva a los niveles, con el lector en el nivel usado
  await p.click('#btnAtras'); await z(1200); f = await foco();
  cierto('Volver regresa a la lista de la que se vino, sobre Continuar', f.includes('Continuar: Ataque doble, medio. Problema 4 de 200.'), f);
  await pulsar('Ataque doble. 2 resueltos'); f = await foco();
  cierto('en los niveles, el lector cae en el nivel que se está usando', f.includes('Medio. De 1350 a 1649 puntos de Lichess. Vas por el problema 4 de 200.'), f);
  await pulsar('Medio.', 1400); await p.click('#btnAtras'); await z(1200); f = await foco();
  cierto('Volver desde el problema lleva a los niveles, sobre el mismo nivel', f.includes('Medio. De 1350 a 1649'), f);
  await p.click('#btnAtras'); await z(1200); f = await foco();
  cierto('y otro Volver, a los temas, sobre el tema del que se viene', f.includes('Ataque doble. 2 resueltos de 1000.'), f);
  // Sin paso automático
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('tv.ajustes') || '{}'); a.probAuto = false; localStorage.setItem('tv.ajustes', JSON.stringify(a)); });
  await p.goto('http://localhost:8123/#/problema/mateIn1/0'); await p.reload(); await z(1800);
  const M = problemasDe('mateIn1', 0)[0]; await oido(); await jugar(M.jugadas[1], 1500); o = await oido();
  cierto('con el paso automático desactivado, el problema resuelto se queda', o.includes('Problema resuelto a la primera.') && (await p.evaluate(() => document.querySelector('.estado span').textContent)).includes('resuelto'), o);
  await pulsar('Siguiente problema', 600); o = await oido(); cierto('y Siguiente trae el otro', o.startsWith('Problema 2, nivel '), o);
  // Otro mate distinto del de la solución también vale: se busca un problema de mate en una con dos mates
  const dos = problemasDe('mateIn1', 2).map((x, i) => { const c = new Chess(x.fen); c.move({ from: x.jugadas[0].slice(0, 2), to: x.jugadas[0].slice(2, 4), promotion: x.jugadas[0][4] }); const alt = c.moves({ verbose: true }).find((m) => m.san.includes('#') && m.from + m.to !== x.jugadas[1].slice(0, 4) && !m.promotion); return alt ? { i, alt } : null; }).find(Boolean);
  if (dos) {
    await p.evaluate((i) => { const h = JSON.parse(localStorage.getItem('dc.problemas')); h.p['mateIn1/2'] = [i, 0, 0]; localStorage.setItem('dc.problemas', JSON.stringify(h)); }, dos.i);
    await p.reload(); await z(800); await p.goto('http://localhost:8123/#/problema/mateIn1/2'); await z(1800); await oido(); await jugar(dos.alt.from + dos.alt.to, 1500); o = await oido();
    cierto('un mate distinto del de la solución también vale', o.includes('Problema resuelto a la primera.'), o);
  } else console.log('aviso: no hay problema con dos mates para probar');
  // Los problemas de igualar lo dicen
  await p.goto('http://localhost:8123/#/problema/equality/2'); await z(1800); f = await foco();
  cierto('un problema del tema «igualar» dice «juegan … e igualan»', /Juegan (blancas|negras) e igualan\.»$/.test(f), f);
  // Nivel terminado
  await p.evaluate(() => { const h = JSON.parse(localStorage.getItem('dc.problemas')); h.p['castling/1'] = [22, 20, 2]; localStorage.setItem('dc.problemas', JSON.stringify(h)); });
  await p.reload(); await z(800); await p.goto('http://localhost:8123/#/problema/castling/1'); await z(1800);
  const fin = await p.evaluate(() => document.querySelector('#vista p').textContent + ' ## ' + [...document.querySelectorAll('#vista .lista button')].map((b) => b.getAttribute('aria-label')).join(' / '));
  cierto('nivel terminado: se dice y se ofrece pasar a otro nivel, repetir o elegir otro tema', fin.startsWith('Has terminado los 22 problemas de este nivel. A la primera, 20; con ayuda o con algún fallo, 2.') && fin.includes('Pasar a: medio') && fin.includes('Empezar este nivel de nuevo') && fin.includes('Elegir otro tema'), fin);
  // Sin problemas guardados y sin internet
  await p.evaluate(async () => { await caches.delete('problemas-1'); localStorage.removeItem('dc.probBajado'); localStorage.removeItem('dc.probIndice'); });
  await p.goto('http://localhost:8123/#/problemas'); await p.reload(); await z(1800);
  cierto('sin nada guardado y sin internet: se explica con claridad', (await p.evaluate(() => document.querySelector('#vista').textContent)).includes('Los problemas se descargan la primera vez con internet'), await p.evaluate(() => document.querySelector('#vista').textContent));
  // Ajuste
  sinRed = false; await p.goto('http://localhost:8123/#/ajustes/problemas'); await z(1000);
  cierto('ajuste en Ajustes generales, Problemas', (await p.evaluate(() => [...document.querySelectorAll('#vista .lista button')].map((b) => b.getAttribute('aria-label')).join('|'))) === 'Pasar solo al problema siguiente al resolverlo, desactivado');
  console.log('Errores de página: ' + (err.length ? err.join(' | ') : 'ninguno')); if (err.length) mal++;
  console.log(modo + ': ' + bien + ' bien, ' + mal + ' con fallo');
  await nav.close(); process.exit(mal ? 1 : 0);
})();

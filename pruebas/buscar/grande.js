// Bases muy grandes (V95): 120.000 partidas en una base y 300 libros con variantes. Procesador seis veces más lento, como un teléfono modesto. Mide la búsqueda y si la pantalla se queda parada mientras tanto.
// Uso: node pruebas/buscar/grande.js [partidas]
const { chromium, devices } = require('playwright'); const M = require('../auditoria/mock.js'), { Chess } = globalThis.ChessLib; const CUANTAS = +process.argv[2] || 120000;
let fallos = 0; const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (x === undefined ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
// 400 partidas de aspecto real (aperturas corrientes y 40 jugadas), que se repiten con otra cabecera.
let s = 11; const az = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >>> 8) % n; };
const moldes = []; for (let i = 0; i < 400; i++) { const c = new Chess(); let t = ''; for (let k = 0; k < 80; k++) { const ms = c.moves(); if (!ms.length) break; const b = ms.filter((m) => /^(e4|d4|c4|Nf3|Nc3|e5|c5|e6|c6|d5|Nf6|Nc6|g3|g6|Bg2|Bg7|O-O|d3|d6|cxd4|Nxd4|exd5|cxd5)$/.test(m)), m = k < 16 && b.length ? b[az(b.length)] : ms[az(ms.length)]; t += (k % 2 ? '' : (k / 2 + 1) + '. ') + m + ' '; c.move(m); } moldes.push(t + '1-0'); }
const libros = moldes.slice(0, 60).map((t) => t.replace(/(\d+)\. (\S+) (\S+) /g, (x, n, a, b) => n + '. ' + a + ' { Un comentario de libro con sus explicaciones, de los que ocupan una línea entera o más de una. } ' + b + ' '));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), ctx = await nav.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }), p = await ctx.newPage(); await M.instalar(p); await p.addInitScript(M.ESPIA);
  const err = []; p.on('pageerror', (e) => err.push(String(e))); const z = (ms) => p.waitForTimeout(ms); await p.goto('http://localhost:8123/#/bases'); await z(1200);
  const mb = await p.evaluate(async ([moldes, libros, CUANTAS]) => {
    const bd = await new Promise((r) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => r(q.result); }); let letras = 0;
    const nodo = (nombre) => new Promise((r) => { const q = bd.transaction('nodos', 'readwrite').objectStore('nodos').add({ padre: 0, tipo: 'base', nombre, creado: 1, bytes: 1 }); q.onsuccess = () => r(q.result); });
    const mete = async (base, n, de) => { for (let i = 0; i < n; i += 4000) { const tx = bd.transaction('partidas', 'readwrite'), P = tx.objectStore('partidas'); for (let k = i; k < Math.min(n, i + 4000); k++) { const pgn = '[Event "Torneo ' + k + '"]\n[Site "Madrid"]\n[Date "2020.01.01"]\n[Round "1"]\n[White "Apellido, Nombre ' + k + '"]\n[Black "Otro, Jugador ' + k + '"]\n[Result "1-0"]\n[WhiteElo "2400"]\n[BlackElo "2400"]\n\n' + de[(k * 7) % de.length]; letras += pgn.length; P.add({ base, orden: k + 1, blancas: 'Apellido, Nombre ' + k, negras: 'Otro', resultado: '1-0', fecha: '2020.01.01', evento: 'Torneo ' + k, eco: '', pgn }); } await new Promise((r) => { tx.oncomplete = r; }); } };
    await mete(await nodo('Enorme'), CUANTAS, moldes); for (let l = 0; l < 300; l++) await mete(await nodo('Libro ' + l), 60, libros); return Math.round(letras / 1e6);
  }, [moldes, libros, CUANTAS]);
  console.log('Puestas ' + CUANTAS + ' partidas y 300 libros de 60 capítulos, ' + mb + ' megas de texto');
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const buscar = async (fen, base) => {
    const c = fen.split(' '), r = 'posicion/' + c[0].replace(/\//g, '-') + '.' + c[1] + (base ? '/' + base : '');
    return p.evaluate(async (r) => {
      let peor = 0, ult = performance.now(), sigue = true; (function late() { const t = performance.now(); peor = Math.max(peor, t - ult); ult = t; if (sigue) setTimeout(late, 0); })();
      document.querySelector('#vista').textContent = ''; const t0 = performance.now(); location.hash = '#/' + r; while (!document.querySelector('.cabPos')) await new Promise((k) => setTimeout(k, 10)); const ms = Math.round(performance.now() - t0); sigue = false; await new Promise((k) => setTimeout(k, 300));
      return { ms, peorParada: Math.round(peor), nota: document.querySelector('.cabPos .nota').textContent, lista: document.querySelectorAll('.lista .tarjeta').length };
    }, r);
  };
  const tras = (js) => { const c = new Chess(); js.split(' ').filter(Boolean).forEach((x) => c.move(x)); return c.fen(); }, en = (i, k) => tras(moldes[i].replace(/\d+\. /g, '').split(' ').slice(0, k).join(' '));
  let r = await buscar(en(3, 8)); ok(r.lista > 0 && r.peorParada < 400, 'Posición de apertura, en todas', r); r = await buscar(en(5, 40)); ok(r.lista > 0 && r.peorParada < 400, 'Posición de medio juego, en todas', r);
  r = await buscar('8/8/4k3/8/8/3K4/3P4/8 w - - 0 1'); ok(/Ninguna/.test(r.nota) && r.peorParada < 400, 'Un final que no está (la búsqueda más larga)', r); r = await buscar(en(3, 8), 2); ok(r.lista > 0 && r.peorParada < 400, 'Solo en un libro', r);
  r = await buscar(en(3, 8), 1); ok(r.lista > 0 && r.peorParada < 900, 'Al abrir la base enorme', r);
  await z(1000);  // la aplicación no atiende toques justo al salir una pantalla
  const t = await p.evaluate(async () => { const t0 = performance.now(); [...document.querySelectorAll('.acciones button')][0].click(); while (!/Solo con/.test(document.querySelector('.acciones button').textContent)) await new Promise((k) => setTimeout(k, 5)); return Math.round(performance.now() - t0); }); ok(t < 1500, 'Mostrar base completa, en la enorme, en ms', t);
  await p.evaluate(() => { location.hash = '#/posicion/8-8-8-8-3k4-8-3KP3-8.w'; }); await z(1200); await p.evaluate(() => { location.hash = '#/tablero'; }); await z(1500); ok(await p.evaluate(() => /Partida nueva/.test(document.querySelector('#vista').textContent)), 'Salir a mitad de la búsqueda: al momento'); ok(!err.length, 'Sin errores', err);
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('ROTO', e); process.exit(2); });

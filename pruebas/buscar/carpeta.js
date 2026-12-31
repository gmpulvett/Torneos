// Buscar una posición solo en una carpeta (V104). Uso: servidor en 8123 y NODE_PATH=/opt/npm-tools/node_modules node pruebas/buscar/carpeta.js [iphone|android] [sinobrero]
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
    o.grande = await base(o.ada, 'Muchas partidas', grande); o.caro = await base(o.ada, 'Caro-Kann_señor', caro); o.uno = await base(o.nor, 'Repertorio', [caro[7]]); o.dos = await base(o.ada, 'Repertorio', [caro[7]]); o.nada = await base(0, 'Sin ella', [caro[0]]); o.vacia = await base(0, 'Vacía', []); o.sub = await pon({ padre: o.nor, tipo: 'carpeta', nombre: 'Negras' }); o.sub2 = await pon({ padre: o.sub, tipo: 'carpeta', nombre: 'Caro_Kann' }); o.hondo = await base(o.sub2, 'Muy dentro', [caro[7], caro[0], caro[14], caro[26]]); o.hueca = await pon({ padre: 0, tipo: 'carpeta', nombre: 'Hueca' });
    return new Promise((r) => { tx.oncomplete = () => r(o); });
  }, [caro, grande]);
  const entero = () => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => { const tx = q.result.transaction(['nodos', 'partidas']), a = tx.objectStore('nodos').getAll(), b = tx.objectStore('partidas').getAll(); tx.oncomplete = () => res(JSON.stringify([a.result, b.result])); }; }));
  const antes = await entero();

  const llegar = async (b, n) => { const id = await p.evaluate(([b, n]) => new Promise((r) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => { const g = q.result.transaction('partidas').objectStore('partidas').index('base').getAllKeys(b); g.onsuccess = () => r(g.result[n]); }; }), [b, n]); await ir('juego/' + id); return id; };
  const j = await llegar(ids.caro, 7); for (let i = 0; i < 5; i++) await pulsa('Siguiente', 350); const j0 = await jugada(), p0 = await pos(); ok(j0 === '3. e5', 'En la posición', j0);
  // ----- Elegir la carpeta -----
  await buscar('Elegir una carpeta'); let d = await dlg(), l; await foto('c1elegir');
  ok(d && d.t === 'Elegir una carpeta' && d.bs.slice(-4).join() === 'Carpeta: Biblioteca normal,Carpeta: Biblioteca adaptada,Carpeta: Hueca,Cancelar', 'Arriba del todo: solo carpetas, en el mismo orden que en Mis bases de datos', d);
  await pulsa('Cancelar'); ok(!(await dlg()) && await jugada() === j0, 'Cancelar: se sigue en el tablero'); await buscar('Elegir una carpeta'); await pulsa('Carpeta: Biblioteca normal', 700); d = await dlg(); await foto('c2dentro');
  ok(d && d.bs.slice(-4).join() === 'Buscar en esta carpeta,Carpeta: Negras,Volver a la carpeta anterior,Cancelar', 'Dentro: primero buscar en ella', d); console.log('      foco:', d && d.foco);
  await pulsa('Volver a la carpeta anterior', 700); d = await dlg(); ok(d && d.bs.includes('Carpeta: Hueca'), 'Volver a la carpeta anterior', d); await pulsa('Carpeta: Biblioteca normal', 700);
  // ----- Buscar en ella, con las de dentro -----
  await dichos(); await pulsa('Buscar en esta carpeta', 1500); l = await lista(); await foto('c3resultados');
  ok(l.join(' | ') === 'Muy dentro, 3 partidas | Repertorio, 1 partida', 'Solo sus bases y las de sus subcarpetas, de más a menos', l); ok(await foco() === l[0], 'El foco, en la primera', await foco()); ok(!(await dichos()).length, 'Sin lecturas de más');
  ok(await nota() === 'La posición está en 2 bases de la carpeta Biblioteca normal.', 'Arriba, en cuántas y de qué carpeta', await nota()); ok(await ruta().then((r) => r.endsWith('/c' + ids.nor)), 'Ruta', await ruta());
  await pulsa(l[0], 1200); l = await lista(); ok(l.map((x) => parseInt(x)).join() === '1,3,4', 'Al abrir una, solo las que la tienen', l); ok((await botones()).join() === 'Mostrar base completa,Compartir estas 3', 'Los botones de siempre', await botones());
  await pulsa(l[1], 1300); ok(/juego/.test(await ruta()), 'Se abre una partida'); await volver(); ok(/^3\. /.test(await foco()), 'Volver: sobre ella', await foco()); await volver();
  ok(await foco() === 'Muy dentro, 3 partidas' && (await lista()).length === 2, 'Volver: a la lista de la carpeta', await foco()); await volver(); ok(await ruta() === '#/juego/' + j && await jugada() === j0 && await pos() === p0, 'Volver: al mismo tablero y la misma posición', [await ruta(), await jugada()]);
  // ----- Otra carpeta, subcarpeta, hueca y mezcla con las otras búsquedas -----
  await buscar('Elegir una carpeta'); await pulsa('Carpeta: Biblioteca adaptada', 700); await pulsa('Buscar en esta carpeta', 1500); l = await lista(); ok(l.join(' | ') === 'Caro-Kann señor, 5 partidas | Muchas partidas, 2 partidas | Repertorio, 1 partida', 'Otra carpeta: las suyas y ninguna más', l); await volver();
  await buscar('Elegir una carpeta'); await pulsa('Carpeta: Biblioteca normal', 600); await pulsa('Carpeta: Negras', 600); await pulsa('Buscar en esta carpeta', 1300); ok((await lista()).join() === 'Muy dentro, 3 partidas' && await nota() === 'La posición está en 1 base de la carpeta Negras.', 'Una subcarpeta', [await lista(), await nota()]); await volver();
  await buscar('Elegir una carpeta'); await pulsa('Carpeta: Hueca', 600); await pulsa('Buscar en esta carpeta', 1300); ok(await foco() === 'La carpeta Hueca no tiene ninguna base de datos.', 'Carpeta sin bases: se dice', await foco()); await volver();
  await buscar('En todas'); l = await lista(); ok(l.length === 5 && l[0] === 'Caro-Kann señor, 5 partidas' && await nota() === 'La posición está en 5 bases.', 'En todas sigue igual después', l); await volver();
  await buscar('Elegir una carpeta'); await pulsa('Carpeta: Biblioteca normal', 600); await pulsa('Buscar en esta carpeta', 1300); ok((await lista()).join(' | ') === 'Muy dentro, 3 partidas | Repertorio, 1 partida', 'Y la carpeta, después de En todas', await lista());
  await p.reload(); await z(1600); ok((await lista()).length === 2 && await nota() === 'La posición está en 2 bases de la carpeta Biblioteca normal.', 'Si el teléfono recarga la aplicación, sigue ahí', await lista()); await volver(); ok(/juego/.test(await ruta()), 'Y Volver lleva al tablero', await ruta());
  await ir('juego/' + j); await pulsa('Siguiente'); await pulsa('Siguiente'); await pulsa('Siguiente'); await p.click('#tablero [data-c="a7"]'); await z(300); await p.click('#tablero [data-c="a5"]'); await z(600); const jx = await jugada();
  await buscar('Elegir una carpeta'); await pulsa('Carpeta: Biblioteca normal', 600); await pulsa('Buscar en esta carpeta', 1300); ok(await foco() === 'Ninguna base de la carpeta Biblioteca normal tiene esta posición.' && !(await dlg()), 'Ninguna: se dice, sin preguntar por guardar', await foco()); await volver(); ok(await jugada() === jx, 'La variante sin guardar sigue ahí', [jx, await jugada()]);
  // ----- Una carpeta que ya no existe -----
  await ir((await p.evaluate(() => 'posicion/rnbqkbnr-pp2pppp-2p5-3pP3-3P4-8-PPP2PPP-RNBQKBNR.b')) + '/c9999'); await z(800); ok(!/c9999/.test(await ruta()) && (await lista()).length === 5, 'Carpeta borrada: resultados en todas', [await ruta(), await lista()]);
  ok(!err.length, 'Sin errores en la página', err); ok(await entero() === antes, 'Las bases están exactamente igual que al empezar');
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('ROTO', e); process.exit(2); });

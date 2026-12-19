// Android con TalkBack frente a iPhone con VoiceOver: qué se manda al lector en cada toque, con Lichess simulado.
// Uso: python3 -m http.server 8123 en la raíz y NODE_PATH=/opt/npm-tools/node_modules node pruebas/android/prueba_talkback.js [iphone|android|telefono]
// Escribe un diario de todo lo que entra en las dos zonas de avisos (o en la voz del teléfono), los nombres de los botones de pasar jugadas y dónde queda el foco.
// El diario de «iphone» tiene que salir IGUAL antes y después de cualquier cambio hecho para Android (comparar con diff).
const { chromium, devices } = require('playwright');
const modo = process.argv[2] || 'android';
const RID = 'RONDA001', GID = 'PARTIDA1';
const PGN = `[Event "Prueba"]\n[Site "https://lichess.org/broadcast/-/-/${RID}/${GID}"]\n[White "Uno, Ana"]\n[Black "Dos, Bela"]\n[Result "1-0"]\n[ChapterURL "https://lichess.org/broadcast/-/-/${RID}/${GID}"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. O-O 1-0\n`;
const RONDA = { tour: { id: 'TORNEO01', name: 'Torneo de prueba' }, round: { id: RID, name: 'Ronda 1' }, games: [{ id: GID, name: 'Uno - Dos', fen: 'r1bqkbnr/1pp2ppp/p1p5/4p3/4P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 1 5', lastMove: 'e1g1', status: '1-0', players: [{ name: 'Uno, Ana' }, { name: 'Dos, Bela' }] }] };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  if (modo === 'telefono') await ctx.addInitScript(() => localStorage.setItem('tv.ajustes', JSON.stringify({ vozAndroid: 'telefono' })));
  await ctx.addInitScript(() => {
    window.diario = []; const t0 = performance.now(); const hora = () => String(Math.round((performance.now() - t0) / 50) * 50).padStart(6);
    window.apunta = (x) => window.diario.push(x);
    // La voz del teléfono, de pega: se apunta lo que diría.
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { value: { speak: (u) => window.diario.push('VOZ DEL TELÉFONO (' + u.lang + ', ' + u.rate + '): ' + u.text), cancel: () => window.diario.push('voz del teléfono: cortar'), getVoices: () => [] } });
    document.addEventListener('DOMContentLoaded', () => {
      for (const id of ['aviso', 'avisoYa']) new MutationObserver(() => { const z = document.getElementById(id), t = z.textContent; window.diario.push(id + ': ' + (t ? JSON.stringify(t.replace(/\u200B/g, '')) + ' <' + [...z.children].map((c) => c.tagName).join(',') + '>' : '(vacía)')); }).observe(document.getElementById(id), { childList: true, subtree: true, characterData: true });
    });
  });
  await p.route('https://lichess.org/**', (r) => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*' };
    if (u.includes('/api/study/')) return r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: h, body: PGN });
    if (u.includes('.pgn')) return r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: h, body: PGN });
    if (u.includes('/api/broadcast/-/-/')) return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(RONDA) });
    return r.fulfill({ status: 404, headers: h, body: '' });
  });
  const errores = []; p.on('pageerror', (e) => errores.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  const estado = (que) => p.evaluate((q) => {
    const n = [...document.querySelectorAll('.navPartida button')].map((b) => JSON.stringify(b.getAttribute('aria-label')).replace(/\\u200b/gi, '<mudo>') + (b.hasAttribute('aria-roledescription') ? '*' : '')).join(' ');
    const f = document.activeElement; window.apunta('--- ' + q + ' | foco: ' + (f ? f.tagName + ' ' + JSON.stringify((f.getAttribute('aria-label') || f.textContent || '').replace(/\u200B/g, '<mudo>').slice(0, 40)) : 'nada') + ' | barra: ' + n);
  }, que);
  // El lector pulsa: foco en el botón y clic, como hace el doble toque.
  const pulsar = async (sel, nombre, espera) => { await p.evaluate((s) => { const b = typeof s === 'string' ? document.querySelector(s) : null; b.focus(); b.click(); }, sel); await z(espera || 1100); await estado('tras ' + nombre); };
  await p.goto('http://localhost:8123/#/partida/' + RID + '/' + GID);
  await p.waitForSelector('.navPartida', { timeout: 15000 }); await z(900); await estado('partida abierta');
  const B = (i) => '.navPartida button:nth-child(' + i + ')';
  await pulsar(B(3), 'Siguiente (1.ª vez)'); await pulsar(B(3), 'Siguiente (2.ª)'); await pulsar(B(3), 'Siguiente (3.ª)');
  await pulsar(B(2), 'Anterior'); await pulsar(B(4), 'Final'); await pulsar(B(4), 'Final otra vez'); await pulsar(B(1), 'Inicio'); await pulsar(B(3), 'Siguiente tras Inicio');
  await pulsar('#btnLeer', 'Leer posición'); await pulsar('.jug.blancas .quien', 'tocar al jugador de blancas'); await pulsar('.jug.negras .quien', 'tocar al jugador de negras');
  await pulsar('button.resumen', 'Resumen');
  await pulsar('.navPartida button:nth-child(7)', 'Motor', 2500);
  // Jugada a mano en el tablero: de g1 a f3 no vale aquí; se toca una casilla y otra.
  const cas = await p.evaluate(() => [...document.querySelectorAll('#tablero button')].map((b) => b.getAttribute('aria-label')).slice(0, 3).join(' | ')); await p.evaluate((c) => window.apunta('casillas: ' + c), cas);
  // Zonas de aviso: dónde están
  await p.evaluate(() => { for (const id of ['aviso', 'avisoYa']) { const e = document.getElementById(id), r = e.getBoundingClientRect(), s = getComputedStyle(e); window.apunta('zona ' + id + ': position ' + s.position + ', clip-path ' + s.clipPath + ', dentro de la pantalla: ' + (r.top >= 0 && r.top < innerHeight)); } window.apunta('html.android: ' + document.documentElement.classList.contains('android')); });
  // Botones sin nombre en las pantallas principales
  const sinNombre = [];
  for (const ruta of ['partida/' + RID + '/' + GID, '', 'bases', 'tablero', 'ajustes', 'ajustes/lectura', 'ajustes/tablero', 'tiempo', 'ayuda', 'acerca', 'portapapeles']) {
    await p.goto('http://localhost:8123/#/' + ruta); await z(900);
    const l = await p.evaluate(() => [...document.querySelectorAll('button, a[href], input, select, textarea')].filter((e) => e.getClientRects().length && !e.closest('[aria-hidden="true"]')).filter((e) => { const a = e.getAttribute('aria-label'); const t = (a != null ? a : (e.textContent || '') + (e.labels && e.labels[0] ? e.labels[0].textContent : '') + (e.placeholder || '')).replace(/[\u200B\s]/g, ''); return !t; }).map((e) => e.outerHTML.slice(0, 120)));
    for (const x of l) sinNombre.push(ruta + ': ' + x);
    if (ruta === 'ajustes/lectura') await p.evaluate(() => window.apunta('ajustes de lectura: ' + [...document.querySelectorAll('#vista button')].map((b) => b.getAttribute('aria-label') || b.textContent).join(' | ')));
    if (ruta === 'ajustes/lectura') console.log((await p.evaluate(() => window.diario)).join('\n'));
  }
  console.log('Botones sin nombre: ' + (sinNombre.length ? '\n' + sinNombre.join('\n') : 'ninguno'));
  console.log('Errores de página: ' + (errores.length ? errores.join(' | ') : 'ninguno'));
  await nav.close();
})();

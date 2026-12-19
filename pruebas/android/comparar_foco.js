// Recorre las pantallas que no necesitan Lichess, sus ventanas y el motor, y apunta dónde cae el foco, el nombre que oye el lector en cada botón y los que no tienen nombre.
// Uso: servidor en 8123 y node pruebas/android/comparar_foco.js iphone > a.txt ; node pruebas/android/comparar_foco.js android > b.txt ; diff a.txt b.txt (solo deben diferir los ajustes propios de Android).
const { chromium, devices } = require('playwright');
const modo = process.argv[2] || 'android';
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await p.route(/lichess|githubusercontent/, (r) => r.abort()); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  const foto = (que) => p.evaluate((q) => {
    const nom = (e) => { const a = e.getAttribute('aria-label'); return (a != null ? a : (e.textContent || '') + (e.placeholder || '')).replace(/\s+/g, ' ').trim(); };
    const f = document.activeElement, caja = document.querySelector('dialog[open]') || document.body;
    const todos = [...caja.querySelectorAll('button, a[href], input, select, textarea')].filter((e) => e.getClientRects().length && !e.closest('[aria-hidden="true"]'));
    const sin = todos.filter((e) => !nom(e).replace(/\u200B/g, ''));
    return q + '\n  foco: ' + (f ? f.tagName + ' «' + nom(f).slice(0, 60) + '»' : 'nada') + '\n  se oye: ' + todos.map((e) => nom(e).slice(0, 50)).join(' | ').slice(0, 1500) + '\n  sin nombre: ' + sin.length;
  }, que);
  const ver = async (ruta) => { await p.goto('http://localhost:8123/#/' + ruta); await z(1000); console.log(await foto('PANTALLA ' + (ruta || 'torneos'))); };
  for (const r of ['', 'bases', 'tablero', 'portapapeles', 'tiempo', 'reloj', 'crono', 'ajustes', 'ajustes/tablero', 'ajustes/motor', 'ajustes/directo', 'ajustes/preferencias', 'ayuda', 'acerca', 'novedades']) await ver(r);
  // Menú principal
  await p.goto('http://localhost:8123/#/tablero'); await z(900); await p.click('#btnMenu'); await z(500); console.log(await foto('MENÚ PRINCIPAL'));
  await p.evaluate(() => document.querySelector('#menu .fuera').click()); await z(400);
  // Partida nueva, jugadas a mano, motor, menú de la partida
  await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /Partida nueva/.test(b.textContent)).click()); await z(1200); console.log(await foto('PARTIDA NUEVA'));
  const tocar = async (c) => { await p.evaluate((n) => { const b = [...document.querySelectorAll('#tablero button')].find((x) => (x.getAttribute('aria-label') || '').startsWith(n)); b.focus(); b.click(); }, c); await z(700); };
  await tocar('Eva dos'); console.log(await foto('TRAS TOCAR Eva dos')); await tocar('Eva cuatro'); await z(600); console.log(await foto('TRAS JUGAR Eva cuatro'));
  await p.evaluate(() => { const b = document.querySelector('.navPartida button:nth-child(7)'); b.focus(); b.click(); }); await z(3500);
  console.log((await foto('MOTOR ACTIVADO')).replace(/profundidad \d+/g, 'profundidad N').replace(/[+-]?\d+[.,]\d+/g, 'V').replace(/(Uno|Dos)[^|]*/g, '$1 (línea del motor)'));
  console.log('  líneas del motor con nombre: ' + await p.evaluate(() => [...document.querySelectorAll('.partida button')].filter((b) => b.partes || b.querySelector('.cab')).filter((b) => !b.hidden).map((b) => !!(b.getAttribute('aria-label') || b.textContent).trim()).join(',')));
  await p.evaluate(() => { const b = document.querySelector('.navPartida button:nth-child(7)'); b.click(); }); await z(500);
  await p.click('#btnPartida'); await z(600); console.log(await foto('MENÚ DE LA PARTIDA'));
  console.log('Errores de página: ' + (err.length ? err.join(' | ') : 'ninguno'));
  await nav.close();
})();

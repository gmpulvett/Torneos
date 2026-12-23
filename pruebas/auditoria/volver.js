// Volver de otra aplicación a una partida en directo (V84). Uso: node volver.js iphone|android [flujo]
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E;
const modo = process.argv[2] || 'iphone'; E.flujo = process.argv[3] === 'flujo';
let fallos = 0; const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  await p.addInitScript(() => { window.oculta = false; Object.defineProperty(document, 'hidden', { get: () => window.oculta }); Object.defineProperty(document, 'visibilityState', { get: () => (window.oculta ? 'hidden' : 'visible') }); });
  const z = (ms) => p.waitForTimeout(ms), dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const ver = (si) => p.evaluate((s) => { window.oculta = !s; document.dispatchEvent(new Event('visibilitychange')); }, si);
  const pulsa = async (sel, t) => { await p.evaluate(([s, t]) => { const b = [...document.querySelectorAll(s)].find((x) => ((x.getAttribute('aria-label') || '') + ' ' + x.textContent).includes(t)); b.focus(); b.click(); }, [sel, t]); await z(700); };
  const llega = async (ms) => { if (E.enviarFlujo) E.enviarFlujo(); await z(ms || 4500); };
  const notacion = () => p.evaluate(() => document.querySelector('.jugadas').textContent), estado = () => p.evaluate(() => document.querySelector('.estado span[aria-hidden]').textContent);
  const G = E.partidas[0];
  await p.goto('http://localhost:8123/#/'); await z(1500); await pulsa('.lista .tarjeta', 'Torneo de prueba'); await z(900); await pulsa('.lista .tarjeta', 'Carlsen'); await z(1500);
  await pulsa('.navPartida button', 'Anterior'); await dichos(); const antes = await estado();
  await ver(false); G.sans.push('Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'); await z(1500); await ver(true); await llega();
  let d = await dichos(); ok(d.length === 0, 'Volver con seis jugadas nuevas, repasando: no se dice nada', d);
  ok(/Cf6/.test(await notacion()), 'Las seis jugadas están puestas', await notacion()); ok(await estado() === antes, 'El tablero no se mueve', await estado());
  await pulsa('.partida button', 'Resumen'); d = await dichos(); ok(d.some((x) => /La partida va por la 4 negras, caballo Félix seis/.test(x)), 'Resumen dice por dónde va', d); await z(12000); // que el lector acabe el Resumen
  G.sans.push('O-O'); await llega(); d = await dichos(); ok(d.some((x) => /5 blancas, enroque corto/.test(x)), 'La siguiente jugada, ya dentro, sí se dice', d);
  await ver(false); G.sans.push('Be7', 'Re1'); await z(1500); await ver(true); await llega(); d = await dichos(); ok(d.length === 0, 'Volver con dos jugadas nuevas: tampoco', d);
  await ver(false); await z(800); await ver(true); await llega(); await dichos(); G.sans.push('b5'); await llega(); d = await dichos(); ok(d.some((x) => /6 negras, Bela cinco/.test(x)), 'Volver sin nada nuevo no deja callada la siguiente', d);
  await pulsa('.navPartida button', 'Final'); await dichos(); await ver(false); G.sans.push('Bb3', 'd6'); await z(1500); await ver(true); await llega();
  d = await dichos(); ok(d.length === 0, 'Volver estando en la última: no se dice nada', d); ok(/7\.\.\. d6/.test(await estado()), 'El tablero está en la última jugada', await estado());
  G.sans.push('c3'); await llega(); d = await dichos(); ok(d.some((x) => /8, César tres/.test(x)) && /8\. c3/.test(await estado()), 'La siguiente se dice y el tablero la sigue', d);
  ok(!err.length, 'Sin errores', err); console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

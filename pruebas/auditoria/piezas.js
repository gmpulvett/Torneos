// El botón Piezas en todos los tableros (V85). Uso: node piezas.js iphone|android
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'); const M = require('./mock.js');
const modo = process.argv[2] || 'iphone'; let fallos = 0; const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  await p.addInitScript(() => {
    const P = window.pega = { oyente: null, abierto: false }; let t = 0;
    const falsa = { disponible: () => true, preparar: async () => {}, abrirMicro: async () => { P.abierto = true; return { frecuencia: 48000, via: 'pega', etiqueta: '', estado: 'running' }; }, microAbierto: () => P.abierto, datosMicro: () => ({ frecuencia: 48000, via: 'pega', etiqueta: '', estado: 'running' }),
      escuchar: (f, op) => { P.oyente = op; }, repasar: async () => ({ texto: '', palabras: [], ms: 1 }), dejarDeEscuchar: () => { P.oyente = null; }, cerrarMicro: () => { P.abierto = false; P.oyente = null; }, soltar: () => { P.abierto = false; P.oyente = null; }, nivel: () => ({ pico: 0.5, trozos: 10, estado: 'running' }) };
    Object.defineProperty(window, 'Voz', { get: () => falsa, set: () => {} });
    window.oir = (s) => { if (!P.oyente) return false; t += 2; P.oyente.alFinal(s, s.split(' ').map((w, i) => ({ word: w, conf: 1, start: t + i * 0.2, end: t + i * 0.2 + 0.1 }))); return true; };
  });
  const z = (ms) => p.waitForTimeout(ms), ir = async (r) => { await p.goto('http://localhost:8123/#/' + r); await p.reload(); await z(1500); };
  const ve = () => p.evaluate(() => { const b = document.querySelector('#btnPiezas'), r = b.getBoundingClientRect(); return !b.hidden && r.width > 30 && r.right <= innerWidth && b.previousElementSibling.id === 'btnLeer'; });
  const abre = async () => { await p.click('#btnPiezas'); await z(600); return p.evaluate(() => { const d = document.querySelector('#dlg'); return d.open ? { foco: document.activeElement.textContent, lis: [...d.querySelectorAll('.listaPiezas li')].map((x) => x.textContent), fin: (d.querySelector('.resumenPiezas') || {}).textContent } : null; }); };
  const cierra = async () => { await p.click('#dlg .cabDialogo button[aria-label="Cerrar"]'); await z(900); return p.evaluate(() => document.activeElement.id); };
  const enTablero = () => p.evaluate(() => document.querySelectorAll('#tablero svg').length), oye = () => p.evaluate(() => !!window.pega.oyente);
  const clic = async (s, ms) => { await p.evaluate((q) => { const b = document.querySelector(q); b.focus(); b.click(); }, s); await z(ms || 500); };
  // Problemas
  await ir('problema/fork/2'); ok(await ve(), 'Problemas: el botón está, a la derecha de Leer posición'); let v = await abre();
  ok(v && v.lis.length === await enTablero() && /^Juegan las/.test(v.foco) && /^Rey blanco, /.test(v.lis[0]), 'Problemas: lista completa y el lector en quién juega', v); ok(await cierra() === 'btnPiezas', 'Problemas: al cerrar, el lector vuelve al botón');
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO });
  // Resolverlo y abrir Piezas en los 2,5 segundos de antes del siguiente
  const f = fs.readFileSync(path.join(__dirname, '../../problemas/fork.txt'), 'utf8').split('\n').filter((x) => x[0] === '2')[0], jug = f.split('|')[1].trim().split(' ');
  const num = () => p.evaluate(() => /Problema (\d+)/.exec(document.querySelector('.estado').textContent)[1]);
  for (let i = 1; i < jug.length; i += 2) { await clic('#tablero [data-c="' + jug[i].slice(0, 2) + '"]', 200); await clic('#tablero [data-c="' + jug[i].slice(2, 4) + '"]', 60); if (i + 2 < jug.length) { v = await abre(); await z(900); v = await p.evaluate(() => { const d = document.querySelector('#dlg'); return d.open ? d.querySelectorAll('.listaPiezas li').length : -1; }); ok(v === await enTablero(), 'Problemas: abierto mientras contesta el otro bando, sale la posición ya al día', v); await cierra(); } }
  await z(500); await abre(); await z(3500); ok(await num() === '1', 'Problemas: con la lista abierta no pasa al siguiente', await num()); await cierra(); await z(900); ok(await num() === '2', 'Problemas: al cerrarla, pasa al siguiente', await num());
  // Colocar las piezas
  await ir('editor/0'); ok(await ve(), 'Colocar las piezas: el botón está'); v = await abre(); ok(v === null, 'Tablero vacío: no abre una lista vacía', v);
  await clic('#tablero [data-c="e1"]'); v = await abre(); ok(v && v.lis.join() === 'Rey blanco, Eva uno', 'Colocar las piezas: lista', v); await cierra();
  // Dictar posición
  await ir('editor/0/voz'); if (await p.evaluate(() => document.querySelector('#dlg').open)) await cierra();
  await clic('#pvEmpezar', 900); await p.evaluate(() => window.oir('rey eva uno')); await z(900); ok(await ve(), 'Dictar posición: el botón está'); v = await abre();
  ok(v && v.lis.length === 1 && !(await oye()), 'Dictar posición: lista, y mientras no escucha', [v, await oye()]); await cierra(); ok(await oye(), 'Dictar posición: al cerrar sigue escuchando');
  await p.evaluate(() => window.oir('dama david uno')); await z(900); ok(await enTablero() === 2, 'Dictar posición: se sigue dictando', await enTablero());
  // Dictar partida
  await ir('dictar'); if (await p.evaluate(() => document.querySelector('#dlg').open)) await cierra(); ok(!(await ve()), 'Dictar partida, portada sin tablero: no está');
  await clic('#dicEmpezar', 900); await p.evaluate(() => window.oir('eva cuatro')); await z(1200); ok(await ve(), 'Dictar partida: el botón está'); v = await abre();
  ok(v && v.lis.length === 32 && v.lis.includes('Peón blanco, Eva cuatro') && !(await oye()), 'Dictar partida: lista al día, y mientras no escucha', v); await cierra(); ok(await oye(), 'Dictar partida: al cerrar sigue escuchando');
  await p.evaluate(() => window.oir('eva cinco')); await z(1200); v = await abre(); ok(v && v.lis.includes('Peón negro, Eva cinco'), 'Dictar partida: se sigue dictando', v); await cierra();
  ok(!err.length, 'Sin errores', err); console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

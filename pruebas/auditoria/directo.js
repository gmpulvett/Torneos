// Partida en directo, de principio a fin, con Lichess de pega. Uso: node directo.js iphone|android [flujo]
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E;
const modo = process.argv[2] || 'iphone'; E.flujo = process.argv[3] === 'flujo';
let fallos = 0; const ok = (c, t, extra) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c || extra == null ? '' : '  -> ' + JSON.stringify(extra))); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  const dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const pulsa = async (sel, texto) => { const r = await p.evaluate(([s, t]) => { const b = [...document.querySelectorAll(s)].find((x) => !t || ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [sel, texto || '']); if (!r) console.log('     (no encontrado: ' + sel + ' ' + (texto || '') + ')'); await z(700); return r; };
  const foco = () => p.evaluate(() => { const a = document.activeElement; return a ? (a.id ? '#' + a.id + ' ' : '') + (a.getAttribute('aria-label') || a.textContent || '').replace(/\u200B/g, '').trim().slice(0, 60) : ''; });
  const notacion = () => p.evaluate(() => document.querySelector('.jugadas').textContent.replace(/\s+/g, ' ').trim());
  const estado = () => p.evaluate(() => document.querySelector('.estado span[aria-hidden]').textContent);
  const llega = async (ms) => { if (E.enviarFlujo) E.enviarFlujo(); await z(ms || 3200); };
  const G = E.partidas[0];

  await p.goto('http://localhost:8123/#/'); await z(1500);
  let f = await foco(); ok(/Torneo de prueba/.test(f), 'Torneos: el lector cae en el primer torneo, que es el que tiene partidas en vivo', f);
  const orden = await p.evaluate(() => [...document.querySelectorAll('.lista .tarjeta strong')].map((x) => x.textContent));
  ok(orden[0] === 'Torneo de prueba', 'Torneos en juego: el torneo en vivo va arriba', orden);
  const hora = await p.evaluate(() => document.querySelector('.lista .tarjeta').getAttribute('aria-label')); console.log('     tarjeta: ' + hora);
  await pulsa('.lista .tarjeta', 'Torneo de prueba'); await z(900);
  f = await foco(); ok(/Carlsen/.test(f), 'Torneo: el lector cae en la primera partida (mesa 1)', f);
  console.log('     partidas: ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.lista .tarjeta')].map((x) => x.getAttribute('aria-label')))));
  console.log('     dicho al entrar: ' + JSON.stringify(await dichos()));
  await pulsa('.lista .tarjeta', 'Carlsen'); await z(1500);
  f = await foco(); ok(/Inicio/.test(f), 'Partida en juego: el lector cae en Inicio', f);
  ok(/1\.\.\. e5/.test(await estado()), 'Se abre en la posición actual (1... e5)', await estado());
  ok((await dichos()).length === 0, 'Al abrir la partida no se dice nada');
  // Una jugada nueva
  G.sans.push('Nf3'); await llega();
  let d = await dichos(); ok(d.some((x) => /^· 2, caballo Félix tres\.$/.test(x)), 'Jugada nueva estando al final: se dice «2, caballo Félix tres.»', d);
  ok(/2\. Cf3/.test(await estado()), 'El tablero sigue la partida', await estado());
  // Tres de golpe
  G.sans.push('Nc6', 'Bb5', 'a6'); await llega();
  d = await dichos(); ok(d.some((x) => /caballo César seis\. 3, alfil Bela cinco\. Ana seis\./.test(x)), 'Tres jugadas de golpe: se dicen las tres, en orden, en un solo aviso', d);
  // Repasando: dos atrás; llega otra
  await pulsa('.navPartida button', 'Anterior'); await pulsa('.navPartida button', 'Anterior'); await dichos();
  const antes = await estado();
  G.sans.push('Ba4'); await llega();
  d = await dichos(); ok(d.some((x) => /4 blancas, alfil Ana cuatro\./.test(x)), 'Repasando: la jugada nueva se dice con número y bando', d);
  ok(await estado() === antes, 'Repasando: el tablero no se mueve', [antes, await estado()]);
  f = await foco(); ok(/^$|Anterior/.test(f), 'Repasando: el lector sigue en Anterior (mudo)', f);
  // Variante propia desde aquí (estamos tras 2... Cc6): 3. Ac4
  const toca = async (c) => { await p.evaluate((n) => { const b = [...document.querySelectorAll('#tablero button')].find((x) => (x.getAttribute('aria-label') || '').startsWith(n)); b.focus(); b.click(); }, c); await z(600); };
  await toca('Félix uno'); await toca('César cuatro'); await z(500); await dichos();
  ok(/3\. Ac4/.test(await estado()), 'Jugada propia hecha a mano', await estado());
  ok(await p.evaluate(() => !document.querySelector('.navPartida .variantes').hidden), 'Aparece el botón Atrás tras la primera jugada propia');
  G.sans.push('Nf6'); await llega();
  d = await dichos(); ok(d.some((x) => /4 negras, caballo Félix seis\./.test(x)), 'En mi variante: la jugada nueva se dice y no me mueve', d);
  ok(/3\. Ac4/.test(await estado()), 'Sigo en mi variante', await estado());
  // CORRECCIÓN del operador: 4... Cf6 era en realidad 4... b5
  G.sans.pop(); G.sans.push('b5'); await llega();
  d = await dichos(); ok(d.some((x) => /4 negras, Bela cinco\./.test(x)), 'Corrección de la retransmisión: se dice la jugada buena', d);
  let n = await notacion(); ok(!/Cf6/.test(n), 'Corrección: la jugada retirada no queda como variante fantasma', n);
  ok(/Ac4/.test(n), 'Corrección: mi variante sigue en su sitio', n);
  // V93: Atrás abre el cuadro también en una retransmisión, en la línea de la partida (la mía ya está vista).
  await pulsa('.navPartida button', 'Atrás'); await z(500);
  const cuad = await p.evaluate(() => [[...document.querySelectorAll('#dlg[open] .columna button')].map((b) => b.getAttribute('aria-label') || b.textContent).join(' | '), document.activeElement.getAttribute('aria-label')]);
  ok(/^Dos líneas\. Principal, .* \| .*alfil César cuatro, vista \| Quedarme aquí \| Ignorar variantes$/.test(cuad[0]) && /Principal/.test(cuad[1]), 'Atrás en una retransmisión: cuadro y foco en Principal', cuad);
  await p.evaluate(() => [...document.querySelectorAll('#dlg[open] .columna button')].find((b) => b.textContent === 'Quedarme aquí').click()); await z(900);
  // Final: voy al final y termina
  await pulsa('.navPartida button', 'Final'); await dichos();
  ok(/4\.\.\. b5/.test(await estado()), 'Final lleva a la posición real', await estado());
  // Segunda corrección estando al final: 4... b5 pasa a ser 4... Cf6 y además 5. O-O
  G.sans.pop(); G.sans.push('Nf6', 'O-O'); await llega();
  d = await dichos(); ok(d.some((x) => /caballo Félix seis\. 5, enroque corto\./.test(x)), 'Corrección estando al final: se dicen las jugadas buenas', d);
  n = await notacion(); ok(!/\.\.\. b5|\(/.test(n.replace('(3. Ac4)', '')), 'Corrección al final: sin variante fantasma', n);
  // Siguiente desde 3. Ab5 hacia atrás: en 2...Cc6 hay mi variante (cuadro); en 4.Aa4 no debe haber cuadro
  await pulsa('.navPartida button', 'Anterior'); await pulsa('.navPartida button', 'Anterior'); await dichos();
  await pulsa('.navPartida button', 'Siguiente'); 
  ok(!(await p.evaluate(() => document.querySelector('#dlg').open)), 'Siguiente tras una corrección no abre el cuadro de variantes'); await p.evaluate(() => { const d = document.querySelector('#dlg'); if (d.open) d.close(); });
  await pulsa('.navPartida button', 'Final'); await dichos();
  G.sans.push('Be7'); G.res = '1-0'; await llega(4500);
  d = await dichos(); ok(d.some((x) => /Partida terminada: ganan las blancas\./.test(x)), 'Fin de la partida: se dice el resultado', d);
  ok(d.some((x) => /alfil Eva siete/.test(x)), 'La última jugada también se dice', d);
  ok(!(await p.evaluate(() => !document.querySelector('.insignia[aria-hidden]') || !document.querySelector('.filaEstado .insignia').hidden)), 'Desaparece «En directo»');
  const r1 = await p.$$eval('.reloj', (rs) => rs.map((r) => r.textContent).join('/')); await z(2200); const r2 = await p.$$eval('.reloj', (rs) => rs.map((r) => r.textContent).join('/'));
  ok(r1 === r2, 'Partida terminada: los relojes ya no corren', [r1, r2]);
  n = await notacion(); const esperado = ['e4', 'e5', 'Cf3', 'Cc6', 'Ab5', 'a6', 'Aa4', 'Cf6', 'O-O', 'Ae7'];
  let i = -1; ok(esperado.every((s) => (i = n.indexOf(s, i + 1)) >= 0), 'No se ha saltado ninguna jugada de la partida', n);
  // Exportar: con mi variante pregunta; menú de la partida
  await pulsa('#btnPartida'); const menu = await p.evaluate(() => [...document.querySelectorAll('#dlg button')].map((b) => b.getAttribute('aria-label') || b.textContent)); console.log('     menú de la partida: ' + JSON.stringify(menu));
  await p.evaluate(() => document.querySelector('#dlg').close());
  console.log('     pedidas: ' + JSON.stringify(E.pedidas));
  ok(!err.length, 'Sin errores de página', err);
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

// Relojes de la partida en directo, al segundo y como en Lichess (V88; Daniel, 23/12/2026: «los tiempos no se mueven, se mueven a saltos»).
// Lichess de pega con relojes de verdad: cada jugada lleva su %clk, la ficha de la ronda dice cuánto lleva pensando el jugador (por segundos enteros, y repetida un segundo),
// el PGN de la partida se renueva cada dos segundos, y una y otro pueden ir atrasados. Uso: node relojes.js iphone|android
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E;
const modo = process.argv[2] || 'iphone';
let fallos = 0; const ok = (c, t, extra) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (extra == null ? '' : '  -> ' + JSON.stringify(extra))); if (!c) fallos++; };
const seg = (t) => { if (t == null) return null; const p = String(t).split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
const G = E.partidas[0], G3 = E.partidas[2], U = 'http://localhost:' + (process.env.PUERTO || 8123) + '/';
const copia = (g) => JSON.parse(JSON.stringify(g));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const err = [];
  async function pagina() {
    const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
    await M.instalar(p); await p.addInitScript(M.ESPIA); p.on('pageerror', (e) => err.push(String(e)));
    p.z = (ms) => p.waitForTimeout(ms);
    p.leer = () => p.evaluate(() => { const o = { t: Date.now() }; for (const [c, sel] of [['w', '.jug.blancas .reloj'], ['b', '.jug.negras .reloj']]) { const b = document.querySelector(sel); if (!b) return null; o[c] = b.hidden ? null : b.firstChild.textContent; o[c + 'Dicho'] = b.hidden ? null : b.getAttribute('aria-label'); if (!b.hidden && b.classList.contains('corre')) o.corre = c; } o.nota = [...document.querySelectorAll('#vista .nota')].filter((x) => !x.hidden).map((x) => x.textContent).join(' / '); return o; });
    p.pulsa = async (sel, texto) => { const r = await p.evaluate(([s, t]) => { const b = [...document.querySelectorAll(s)].find((x) => !t || ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [sel, texto || '']); if (!r) console.log('     (no encuentro ' + sel + ' ' + texto + ')'); };
    // Espera a que corra el reloj de un bando (la jugada ha llegado). Devuelve cuánto ha tardado.
    p.hastaQueCorra = async (c, tope) => { const t0 = Date.now(); for (;;) { const l = await p.leer(); if (l && l.corre === c) return Date.now() - t0; if (Date.now() - t0 > (tope || 8000)) return -1; await p.z(100); } };
    // Mira el reloj cuatro veces por segundo durante un rato: tiene que bajar de segundo en segundo, sin pararse y sin saltos, y decir lo mismo que enseña.
    p.vigila = async (ms, c) => {
      const ms0 = Date.now(), vs = []; while (Date.now() - ms0 < ms) { vs.push(await p.leer()); await p.z(250); }
      const ss = vs.map((v) => seg(v[c])); let parado = 0, maxParado = 0, salto = 0, sube = 0;
      for (let i = 1; i < ss.length; i++) { const d = ss[i - 1] - ss[i]; if (d === 0) parado += vs[i].t - vs[i - 1].t; else { maxParado = Math.max(maxParado, parado); parado = 0; } if (d > 1) salto = Math.max(salto, d); if (d < 0) sube = Math.max(sube, -d); }
      maxParado = Math.max(maxParado, parado);
      return { baja: ss[0] - ss[ss.length - 1], maxParado, salto, sube, otro: [...new Set(vs.map((v) => v[c === 'w' ? 'b' : 'w']))], corre: [...new Set(vs.map((v) => v.corre || '-'))], ultimo: vs[vs.length - 1], vs };
    };
    return p;
  }
  // Lo que marcaría Lichess para el que piensa en este instante.
  const real = (g, c, t) => { const par = c === 'w' ? 0 : 1; let k = null; for (let i = g.sans.length - 1; i >= 0; i--) if (i % 2 === par && g.tiempos[i] != null) { k = g.tiempos[i]; break; } return k - ((t || Date.now()) - g.movidaEn) / 1000; };
  const cerca = (l, c, g, menos, mas) => { const r = real(g, c, l.t), v = seg(l[c]); return v != null && v >= Math.floor(r - menos) && v <= Math.floor(r + mas); };
  const dif = (l, c, g) => Math.round((seg(l[c]) - real(g, c, l.t)) * 10) / 10;
  // Cuántos segundos va el nombre del reloj por detrás de lo que se ve (el reloj baja: el nombre, si va atrasado, dice más tiempo).
  const segDicho = (t) => { let s = 0; for (const [, n, u] of String(t || '').matchAll(/(\d+) (hora|minuto|segundo)/g)) s += +n * (u === 'hora' ? 3600 : u === 'minuto' ? 60 : 1); return s; };
  const atraso = (l, c) => (l[c] == null ? 0 : segDicho(l[c + 'Dicho']) - seg(l[c]));
  const dichoBien = (l) => ['w', 'b'].every((c) => { if (l[c] == null) return true; const s = seg(l[c]), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = []; if (h) p.push(h + (h === 1 ? ' hora' : ' horas')); if (m) p.push(m + (m === 1 ? ' minuto' : ' minutos')); if (x || !p.length) p.push(x + (x === 1 ? ' segundo' : ' segundos')); return l[c + 'Dicho'] === (c === 'w' ? 'Blancas: ' : 'Negras: ') + p.join(' '); });
  const empezar = (hace) => { E.limite = false; E.cortar = false; E.flujo = false; E.fichaDe = null; E.pgnDe = null; E.cachePgn = 2000; E.cacheFicha = 1000; E.guardados = {}; E.fichas = {};
    G.sans = ['e4', 'e5', 'Nf3']; G.tiempos = [300, 290, 280]; G.res = '*'; G.movidaEn = Date.now() - hace; G.centesimas = 0;
    G3.sans = ['d4', 'd5']; G3.tiempos = [600, 590]; G3.res = '*'; G3.movidaEn = Date.now() - hace; };
  const jugar = (g, san, reloj) => { g.sans.push(san); g.tiempos.push(reloj); g.movidaEn = Date.now(); };
  const abrir = async (p, esperaLista) => { await p.goto(U + '#/'); await p.z(1500); await p.pulsa('.lista .tarjeta', 'Torneo de prueba'); await p.z(esperaLista || 1100); await p.pulsa('.lista .tarjeta', 'Carlsen'); for (let i = 0; i < 60; i++) { await p.z(100); if (await p.leer()) break; } };

  // ---------- 1. Lo normal: Lichess da la ronda; sin conexión abierta, preguntando cada segundo ----------
  console.log('--- 1. Con la ronda de Lichess, preguntando cada segundo');
  empezar(12000); let p = await pagina(); await abrir(p); await p.z(300);
  let l = await p.leer(); ok(l.corre === 'b' && l.w === '4:40' && cerca(l, 'b', G, 1.2, 1.2), 'Al abrir: corre el reloj del que piensa, con lo que ya lleva pensando', [l.w, l.b, 'diferencia ' + dif(l, 'b', G) + ' s']);
  let v = await p.vigila(4200, 'b'); ok(v.baja >= 3 && v.baja <= 5 && v.maxParado < 1300 && !v.salto && !v.sube, 'Baja de segundo en segundo, sin pararse y sin saltos', { baja: v.baja, maxParado: v.maxParado, salto: v.salto });
  // V89: el nombre del reloj (lo que dice el lector) no cambia cada segundo. Se pone al día cuando llega el lector, mientras está encima y, en calma, cada 3 s como mucho.
  { const ns = new Set(v.vs.map((x) => x.bDicho)); ok(ns.size >= 1 && ns.size <= 3, 'En calma, el nombre del reloj cambia como mucho cada 3 s (antes, cada segundo)', [...ns]); }
  ok(v.vs.every((x) => atraso(x, 'b') >= 0 && atraso(x, 'b') <= 4), 'Y nunca va más de 4 s por detrás de lo que se ve', v.vs.map((x) => atraso(x, 'b')));
  jugar(G, 'Nc6', 275); let t = await p.hastaQueCorra('w'); await p.z(1900); l = await p.leer();
  ok(t >= 0 && l.b === '4:35' && cerca(l, 'w', G, 1.2, 1.2), 'Llega una jugada: el que ha movido se queda con su tiempo y corre el otro, al segundo de Lichess', [l.w, l.b, 'llegó en ' + t + ' ms', 'diferencia ' + dif(l, 'w', G) + ' s']);
  v = await p.vigila(3200, 'w'); ok(v.baja >= 2 && v.maxParado < 1300 && v.salto <= 1 && !v.sube && v.otro.join() === '4:35', 'Sigue bajando de segundo en segundo', { baja: v.baja, maxParado: v.maxParado, salto: v.salto, otro: v.otro });
  // La ficha de la ronda se queda una jugada atrás (Lichess lo hace durante un segundo; aquí, mucho más): no puede tocar los relojes.
  const vieja = copia(G); E.fichaDe = (g) => (g.id === G.id ? vieja : null);
  jugar(G, 'Bb5', 270); t = await p.hastaQueCorra('b'); v = await p.vigila(5200, 'b');
  ok(t >= 0 && v.corre.join() === 'b' && v.otro.join() === '4:30' && !v.sube && v.salto <= 1 && v.maxParado < 1300 && cerca(v.ultimo, 'b', G, 0.6, 3.6), 'Ficha de la ronda atrasada una jugada: los relojes siguen siendo los de la jugada de verdad', { corre: v.corre, blancas: v.otro, negras: v.ultimo.b, diferencia: dif(v.ultimo, 'b', G) });
  E.fichaDe = null; await p.z(11000); l = await p.leer(); ok(l.corre === 'b' && l.w === '4:30' && cerca(l, 'b', G, 1.2, 1.2), 'Cuando la ficha se pone al día, el reloj queda al segundo', [l.w, l.b, 'diferencia ' + dif(l, 'b', G) + ' s']);
  // Al revés: la ficha ya trae la jugada nueva y el PGN de la partida todavía no.
  const atras = copia(G); E.pgnDe = (g) => (g.id === G.id ? atras : null);
  jugar(G, 'a6', 268); v = await p.vigila(4000, 'b');
  ok(v.corre.join() === 'b' && v.otro.join() === '4:30' && !v.sube && v.salto <= 1, 'Ficha adelantada (la partida aún no trae la jugada): nada cambia de bando ni de tiempo', { corre: v.corre, blancas: v.otro });
  const tPgn = Date.now(); E.pgnDe = null; t = await p.hastaQueCorra('w'); l = await p.leer();
  ok(t >= 0 && l.b === '4:28' && cerca(l, 'w', G, 1.2, 1.2), 'Al llegar la jugada con retraso, el reloj cuenta desde que se hizo, no desde que llegó', [l.w, l.b, 'retraso de la partida ' + (tPgn - G.movidaEn + t) + ' ms', 'diferencia ' + dif(l, 'w', G) + ' s']);
  // Una posición que se repite (mismas piezas y mismo turno) no es el mismo momento: el reloj empieza de nuevo.
  await p.z(6000); G.sans.push('Ba4', 'Nf6', 'Bb5', 'Ng8', 'Ba4'); G.tiempos.push(262, 260, 258, 256, 254); G.movidaEn = Date.now();
  t = await p.hastaQueCorra('b'); await p.z(2200); l = await p.leer();
  ok(t >= 0 && l.w === '4:14' && cerca(l, 'b', G, 1.2, 1.2), 'Posición repetida y varias jugadas de golpe: el reloj cuenta desde la última', [l.w, l.b, 'diferencia ' + dif(l, 'b', G) + ' s']);
  // La última jugada llega sin su reloj y el reloj llega después, con la misma posición.
  G.sans.push('Nf6'); G.tiempos.push(null); G.movidaEn = Date.now(); t = await p.hastaQueCorra('w'); await p.z(1500); l = await p.leer();
  ok(t >= 0 && l.corre === 'w' && cerca(l, 'w', G, 1.2, 3.6), 'Jugada sin reloj: corre el otro bando', [l.w, l.b]);
  G.tiempos[G.tiempos.length - 1] = 249; await p.z(4500); l = await p.leer();
  ok(l.b === '4:09' && l.corre === 'w', 'El reloj que faltaba llega después: se pone sin esperar a otra jugada', [l.w, l.b]);
  // Lecturas largas (Resumen, Leer posición, un jugador): los relojes ya no se paran, ni a la vista ni para el lector (hasta la V87 se quedaban quietos hasta 40 segundos).
  await p.evaluate(() => { const b = document.querySelector('.resumen'); b.focus(); b.click(); }); await p.z(300);
  v = await p.vigila(3300, 'w'); const nombres = [...new Set(v.vs.map((x) => x.wDicho))];
  ok(v.baja >= 2 && v.maxParado < 1300, 'Tras pulsar Resumen, el tiempo a la vista sigue corriendo', { baja: v.baja, maxParado: v.maxParado });
  const mudo = await p.evaluate(() => document.querySelector('.resumen').getAttribute('aria-label')); ok(mudo !== 'Resumen', 'El botón Resumen sigue sin nombre mientras se lee, como antes', mudo);
  ok(nombres.length <= 2, 'Mientras se lee el resumen, el nombre del reloj no cambia sin parar (V89)', nombres);
  await p.evaluate(() => document.querySelector('.jug.blancas .quien').focus()); l = await p.leer(); ok(dichoBien(l), 'Y al ir al jugador o al reloj después de Resumen, dice el tiempo del instante', [l.w, l.wDicho]);
  await p.evaluate(() => document.querySelector('.resumen').focus());
  await p.evaluate(() => document.querySelector('.jug.blancas .reloj').focus()); v = await p.vigila(2300, 'w');
  ok(v.vs.every(dichoBien) && v.baja >= 1, 'Con el lector encima del reloj, sigue al segundo', [v.ultimo.w, v.ultimo.wDicho]);
  const nombre = await p.evaluate(() => document.querySelector('.resumen').getAttribute('aria-label')); ok(nombre === 'Resumen', 'Y el botón Resumen recupera su nombre al irse el lector', nombre);
  // Pasando jugadas (un toque por segundo), el nombre de los relojes no se toca ni una vez.
  { const cuenta = await p.evaluate(async () => { let n = 0; const o = new MutationObserver((ms) => { n += ms.length; }); for (const b of document.querySelectorAll('.reloj')) o.observe(b, { attributes: true, attributeFilter: ['aria-label'] });
      const pulsa = (t) => { const b = [...document.querySelectorAll('nav button')].find((x) => x.textContent.includes(t) || (x.getAttribute('aria-label') || '').includes(t)); b.focus(); b.click(); };
      for (const t of ['Anterior', 'Anterior', 'Siguiente', 'Siguiente']) { pulsa(t); await new Promise((r) => setTimeout(r, 900)); } o.disconnect(); return n; });
    ok(cuenta === 0, 'Pasando jugadas, el nombre de los relojes no cambia (nada que distraiga al lector de la jugada)', cuenta); }
  await p.evaluate(() => document.querySelector('.jug.negras .quien').focus()); l = await p.leer(); ok(dichoBien(l), 'Al llegar el lector al jugador, los dos relojes ya dicen el tiempo del instante', [l.b, l.bDicho]);
  await p.evaluate(() => document.querySelector('nav button').focus());
  const diario = await p.evaluate(() => window.App.informe().split('\n').filter((x) => /reloj:|lectura larga/.test(x)).slice(-40)); console.log('     informe: ' + JSON.stringify(diario.slice(0, 6)));
  ok(diario.some((x) => /reloj: ronda de Lichess/.test(x)) && diario.some((x) => /reloj: jugada recién llegada/.test(x)), 'El informe de fallos apunta de dónde sale el reloj');
  // Lo conservado se entrega en una copia: el objeto en uso no queda marcado como «de antes».
  const marca = await p.evaluate(async () => { const A = window.App, a = { games: [] }; A.anotarReciente('/api/broadcast/-/-/ZZZZZZZZ', a); const c = await A.conservado('/api/broadcast/-/-/ZZZZZZZZ'); return [c !== a, A.deAntes(a), A.deAntes(c) > 0, !!A.horaDe && A.horaDe(c) > 0]; });
  ok(marca[0] && marca[1] === 0 && marca[2] && marca[3], 'Lo conservado se da en una copia con su hora; el original no queda marcado', marca);
  await p.context().close();

  // ---------- 2. La ficha de la ronda tiene ya unos segundos cuando se abre la partida ----------
  console.log('--- 2. Partida abierta con la ronda pedida hace 11 segundos');
  empezar(30000); p = await pagina(); await abrir(p, 11000); await p.z(200); l = await p.leer();
  ok(l.corre === 'b' && cerca(l, 'b', G, 1.2, 1.2), 'El reloj cuenta también los segundos que tiene el dato', [l.w, l.b, 'diferencia ' + dif(l, 'b', G) + ' s']);
  await p.context().close();

  // ---------- 3. Con la conexión abierta ----------
  console.log('--- 3. Con la ronda de Lichess y la conexión abierta');
  empezar(9000); E.flujo = true; p = await pagina(); await abrir(p); await p.z(2500); l = await p.leer();
  ok(l.corre === 'b' && cerca(l, 'b', G, 1.2, 1.2), 'Al abrir: al segundo', [l.w, l.b, 'diferencia ' + dif(l, 'b', G) + ' s']);
  jugar(G, 'Nc6', 275); if (E.enviarFlujo) E.enviarFlujo(); t = await p.hastaQueCorra('w'); v = await p.vigila(4200, 'w');
  ok(t >= 0 && v.otro.join() === '4:35' && v.maxParado < 1300 && v.salto <= 1 && !v.sube && cerca(v.ultimo, 'w', G, 1.2, 1.2), 'Jugada por la conexión abierta: al segundo y sin saltos', { llego: t, baja: v.baja, salto: v.salto, diferencia: dif(v.ultimo, 'w', G) });
  await p.context().close();

  // ---------- 4. El otro camino: Lichess no da la ronda (429) ----------
  console.log('--- 4. Sin la ronda de Lichess (el otro camino), preguntando cada segundo');
  empezar(30000); E.limite = 'ficha'; p = await pagina(); await p.goto(U + '#/'); await p.z(1500); await p.pulsa('.lista .tarjeta', 'Torneo de prueba'); const tLista = Date.now();
  await p.z(36000); await p.pulsa('.lista .tarjeta', 'Carlsen'); for (let i = 0; i < 60; i++) { await p.z(100); if (await p.leer()) break; } await p.z(300); l = await p.leer();
  // Sin «lleva pensando», lo más que se puede saber es cuándo se vio la posición: aquí, al abrir el torneo.
  const visto = seg(l.b) - (290 - (l.t - tLista) / 1000);
  ok(l.corre === 'b' && !/Sin conexión/.test(l.nota) && Math.abs(visto) < 2.6, 'Tras 36 s en la lista: sin aviso de «sin conexión», y el reloj cuenta desde que se vio la posición', [l.w, l.b, l.nota, 'diferencia con lo visto ' + Math.round(visto * 10) / 10 + ' s']);
  v = await p.vigila(3200, 'b'); ok(v.baja >= 2 && v.maxParado < 1300 && !v.salto && !v.sube && v.vs.every((x) => atraso(x, 'b') >= 0 && atraso(x, 'b') <= 4), 'Baja de segundo en segundo', { baja: v.baja, maxParado: v.maxParado });
  jugar(G, 'Nc6', 275); t = await p.hastaQueCorra('w'); await p.z(1200); l = await p.leer();
  ok(t >= 0 && l.b === '4:35' && cerca(l, 'w', G, 0.6, 3.8), 'Jugada nueva sin la ronda: exacto desde que llega (lo que tarda en llegar, como mucho)', [l.w, l.b, 'llegó en ' + t + ' ms', 'diferencia ' + dif(l, 'w', G) + ' s']);
  v = await p.vigila(3200, 'w'); ok(v.baja >= 2 && v.maxParado < 1300 && !v.salto && !v.sube, 'Y sigue de segundo en segundo', { baja: v.baja, maxParado: v.maxParado });
  await p.context().close();

  // ---------- 5. El otro camino con la conexión abierta: al pasar a otra mesa, su reloj ya cuenta desde su última jugada ----------
  console.log('--- 5. Sin la ronda de Lichess, con la conexión abierta: otra mesa');
  empezar(30000); E.limite = 'ficha'; E.flujo = true; p = await pagina(); await abrir(p); await p.z(4500);
  jugar(G3, 'c4', 580); if (E.enviarFlujo) E.enviarFlujo(); await p.z(7000);
  await p.evaluate((h) => { location.hash = h; }, '#/partida/' + M.RID + '/PARTIDA3'); await p.z(1800); l = await p.leer();
  const d3 = l ? seg(l.b) - (590 - (l.t - G3.movidaEn) / 1000) : null;
  ok(l && l.corre === 'b' && l.w === '9:40' && d3 > -1.2 && d3 < 4.6, 'La otra mesa: su reloj cuenta desde que llegó su jugada, no desde que se abre', l && [l.w, l.b, 'diferencia ' + Math.round(d3 * 10) / 10 + ' s']);
  await p.context().close();

  // ---------- 6. El otro camino, entrando directamente en la partida (el teléfono ha vuelto a cargar la aplicación): la lista de la ronda llega poco a poco y esta partida aún no está ----------
  console.log('--- 6. Sin la ronda de Lichess: la partida se abre antes de que llegue en la lista de la ronda');
  empezar(20000); E.limite = 'ficha';
  const extras = []; for (let i = 0; i < 9; i++) extras.push({ id: 'EXTRA00' + i, mesa: 10 + i, w: { name: 'Blanco' + i + ', Ana', rating: 2000 }, b: { name: 'Negro' + i + ', Bela', rating: 2000 }, sans: ['d4', 'd5'], res: '*' });
  E.partidas.unshift(...extras);
  p = await pagina(); await p.goto(U + '#/acerca'); await p.z(1500);
  // Lichess manda el PGN de la ronda poco a poco: primero nueve partidas (y un trozo de la décima) y, cuatro segundos después, todas.
  await p.evaluate(() => { const A = window.App, antes = A.pedirPoco; A.pedirPoco = async (ruta, alLlegar) => { const todo = await antes(ruta, () => {}), partes = todo.split(/\n\n(?=\[Event)/); alLlegar(partes.slice(0, 9).join('\n\n') + '\n\n' + partes[9].slice(0, 60)); await new Promise((ok) => setTimeout(ok, 4000)); return todo; }; });
  await p.evaluate((h) => { location.hash = h; }, '#/partida/' + M.RID + '/PARTIDA1'); for (let i = 0; i < 60; i++) { await p.z(100); if (await p.leer()) break; } await p.z(700);
  l = await p.leer(); const titulo1 = await p.evaluate(() => document.querySelector('h1').textContent);
  ok(l && l.corre === 'b' && l.w === '4:40', 'La partida está en juego aunque todavía no haya llegado en la lista: su reloj corre', l && [l.w, l.b, titulo1]);
  jugar(G, 'Nc6', 275); t = await p.hastaQueCorra('w', 3600); l = await p.leer();
  ok(t >= 0 && l.b === '4:35', 'Y le llegan las jugadas, sin esperar a la lista', [l.w, l.b, 'llegó en ' + t + ' ms']);
  await p.z(4500); const titulo2 = await p.evaluate(() => document.querySelector('h1').textContent); v = await p.vigila(2200, 'w');
  ok(/Mesa 10 de 12/.test(titulo2) && v.baja >= 1 && v.maxParado < 1300, 'Al llegar la lista entera sale la mesa en el título, y el reloj sigue', [titulo1, titulo2, v.baja]);
  E.partidas.splice(0, 9); await p.context().close();

  ok(!err.length, 'Sin errores de página', err);
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

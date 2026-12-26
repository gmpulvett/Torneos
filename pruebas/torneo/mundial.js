// La pantalla de un torneo con grupos (V97): el Mundial de rápidas y blitz, con los nombres que le da Lichess. node pruebas/torneo/mundial.js iphone|android [carpeta de capturas]
// El estado lo cambia la prueba: rondas en juego, entre rondas, la ronda siguiente anunciada sin nombres, y los cambios de Rápidas a Blitz.
const { chromium, devices } = require('playwright'); const M = require('../auditoria/mock.js');
const modo = process.argv[2] || 'iphone', FOTOS = process.argv[3], PUERTO = process.env.PUERTO || 8123;
let fallos = 0; const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
const CONJUNTO = 'FIDE World Rapid & Blitz Championships 2026';
const T = [['RAPIDO01', 'Rapid | Open | Boards 1-30', 'rapid'], ['RAPIDO31', 'Rapid | Open | Boards 31+', 'rapid'], ['RAPIDOFE', 'Rapid | Women', 'rapid'],
  ['BLITZ101', 'Blitz | Stage 1 | Open | Boards 1-30', 'b1'], ['BLITZ131', 'Blitz | Stage 1 | Open | Boards 31+', 'b1'], ['BLITZ1FE', 'Blitz | Stage 1 | Women', 'b1'], ['BLITZ2OP', 'Blitz | Stage 2 | Open', 'b2'], ['BLITZ2FE', 'Blitz | Stage 2 | Women', 'b2']];
// S[bloque] = [rondas terminadas, hay una en juego]; de 5 rondas cada uno. sinNombres: la ronda siguiente está publicada sin emparejar.
const S = { rapid: [2, true], b1: [0, false], b2: [0, false], vivaVacia: false, unoSinNombre: false, corte: false }, pedidas = [];
const N = 5, rondas = (t) => Array.from({ length: N }, (_, i) => { const [k, v] = S[t[2]]; return Object.assign({ id: t[0].slice(0, 7).replace('O', 'o') + (i + 1), name: 'Round ' + (i + 1), slug: 'r', startsAt: Date.now() + (i - k) * 1800000 + 600000 }, i < k ? { finished: true } : i === k && v ? { ongoing: true } : {}); });
for (const t of T) t.r = (i) => rondas(t)[i].id;
{ const ids = T.flatMap((t) => rondas(t).map((r) => r.id)); if (new Set(ids).size !== ids.length) { T.forEach((t, k) => { t.pre = 'RND' + k + 'xx'; }); } }
const rondasDe = (t) => rondas(t).map((r, i) => Object.assign(r, { id: 'R' + T.indexOf(t) + 'ronda' + (i + 1) }));
const tour = (t) => ({ id: t[0], name: CONJUNTO + ' | ' + t[1], info: { format: '13 rondas, suizo', tc: '15 min + 10 s', location: 'Doha, Qatar', players: 'Carlsen, Caruana', website: 'https://example.org' }, dates: [Date.now() - 864e5, Date.now() + 2 * 864e5], tier: 5 });
const grupo = () => ({ id: 'GRUPO001', slug: 'g', name: CONJUNTO, tours: T.map((t) => Object.assign({ id: t[0], name: t[1], active: S[t[2]][0] < N }, S[t[2]][1] ? { live: true } : {})) });
const FEN = [M.pos(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6']), M.pos(['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4']), M.pos(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'])];
const NOMBRES = ['Carlsen, Magnus', 'Caruana, Fabiano', 'Nakamura, Hikaru', 'Firouzja, Alireza', 'Praggnanandhaa, R', 'Vachier-Lagrave, Maxime', 'Nepomniachtchi, Ian', 'Abdusattorov, Nodirbek'];
function partidas(t, i, viva, hecha) {
  const l = []; for (let k = 0; k < 12; k++) { const f = FEN[k % 3], nada = !viva && !hecha || (viva && S.vivaVacia), j = (x) => (nada ? { name: '?' } : { name: NOMBRES[(k + x + i) % 8], title: 'GM', rating: 2790 - k * 7 - x, fed: 'NOR' });
    l.push({ id: 'P' + T.indexOf(t) + i + 'jue' + String(k).padStart(2, '0'), name: 'x', fen: nada ? M.pos([]).fen : f.fen, lastMove: nada ? undefined : f.last, status: hecha ? ['1-0', '½-½', '0-1'][k % 3] : '*', players: [j(0), j(1)] }); }
  if (viva && S.unoSinNombre) l[1] = Object.assign({}, l[1], { lastMove: undefined, players: [{ name: '?' }, {}] });
  return l;
}
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => { if (p.url() !== 'about:blank' && !/MutationObserver/.test(String(e))) err.push(String(e)); });
  const CORS = { 'access-control-allow-origin': '*' };
  await p.route(/lichess\.org\/api\/broadcast/, async (r) => {
    const u = r.request().url(), js = (o) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(o) }); pedidas.push(u.replace('https://lichess.org', ''));
    if (S.corte && !/top$|\?nb/.test(u) && !/\.pgn/.test(u)) return r.fulfill({ status: 429, headers: CORS, body: '' });
    if (/\/top$/.test(u)) { const vivos = T.filter((t) => S[t[2]][1]), t = vivos[0] || T.find((x) => S[x[2]][0] < N) || T[0], rs = rondasDe(t), d = rs.find((x) => !x.finished) || rs[N - 1];
      // Lichess enlaza con la ronda siguiente desde una hora antes de que empiece.
      return js({ active: [Object.assign({ tour: tour(t), round: d, group: CONJUNTO })], upcoming: [], past: { currentPage: 1, currentPageResults: [], nextPage: null } }); }
    if (/\?nb=/.test(u)) return r.fulfill({ status: 200, contentType: 'application/x-ndjson', headers: CORS, body: T.map((t) => JSON.stringify({ tour: tour(t), rounds: rondasDe(t), group: CONJUNTO, defaultRoundId: rondasDe(t)[0].id })).join('\n') + '\n' });
    let m = /\/-\/-\/(\w+)$/.exec(u) || /round\/(\w+)\.pgn/.exec(u);
    if (m) { const t = T[+m[1][1]], i = +m[1].slice(-1) - 1, rs = rondasDe(t), x = rs[i], gs = partidas(t, i, !!x.ongoing, !!x.finished);
      if (/\.pgn/.test(u)) return r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: CORS, body: gs.map((g) => `[Event "${x.name}: a - b"]\n[Site "https://lichess.org/broadcast/-/-/${x.id}/${g.id}"]\n[White "${g.players[0].name || '?'}"]\n[Black "${g.players[1].name || '?'}"]\n[Result "${g.status.replace('½-½', '1/2-1/2')}"]\n[BroadcastName "${tour(t).name}"]\n\n${g.lastMove ? '1. e4 e5 ' : ''}${g.status.replace('½-½', '1/2-1/2')}\n`).join('\n') });
      return js({ tour: tour(t), round: x, games: gs, group: grupo() }); }
    m = /\/api\/broadcast\/(\w{8})$/.exec(u); const t = m && T.find((x) => x[0] === m[1]);
    if (t) return js({ tour: tour(t), rounds: rondasDe(t), group: grupo(), defaultRoundId: (rondasDe(t).find((x) => !x.finished) || rondasDe(t)[N - 1]).id });
    return r.fulfill({ status: 404, headers: CORS, body: '' });
  });
  const z = (ms) => p.waitForTimeout(ms), foto = async (n, todo) => { if (FOTOS) await p.screenshot({ path: FOTOS + '/' + modo + '_' + n + '.png', fullPage: !!todo }); };
  const pulsa = async (sel, t) => { const h = await p.evaluate(([s, t]) => { const b = [...document.querySelectorAll(s)].find((x) => !x.hidden && ((x.getAttribute('aria-label') || '') + ' ' + x.textContent).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [sel, t]); if (!h) ok(false, 'No está el botón ' + t); await z(900); };
  const ver = () => p.evaluate(() => { const v = document.querySelector('#vista'), n = (b) => b.getAttribute('aria-label') || b.textContent, vis = (e) => e && !e.hidden && e.offsetParent !== null;
    return { hash: location.hash, h2: (v.querySelector('h2') || {}).textContent, arriba: [...v.querySelectorAll('.losGrupos button')].map(n), otras: [...v.querySelectorAll('.otraModalidad')].map(n), ronda: (v.querySelector('.cabRonda') || {}).textContent, estado: [...v.querySelectorAll('p[role=status]')].map((x) => x.textContent).join('|'),
      botones: [...v.querySelectorAll('.botonesRonda button')].filter(vis).map(n), partidas: [...v.querySelectorAll('.lista .tarjeta')].map(n), minis: v.querySelectorAll('.miniTab').length, foco: document.activeElement ? n(document.activeElement).slice(0, 60) : '',
      orden: [...v.querySelectorAll('button')].filter(vis).map((b) => (b.closest('.lista') ? 'partida' : n(b))).filter((x, i, l) => x !== l[i - 1]), ancho: document.documentElement.scrollWidth <= innerWidth, boards: /Boards/i.test(document.body.innerText + [...document.querySelectorAll('[aria-label]')].map(n).join()) }; });
  const entrar = async (nueva) => { await p.goto('about:blank'); await p.goto('http://localhost:' + PUERTO + '/#/'); if (nueva) await p.evaluate(() => { localStorage.clear(); return caches.keys().then((k) => Promise.all(k.map((x) => caches.delete(x)))); }); await z(1500); await pulsa('.lista .tarjeta', 'FIDE'); await z(500); };
  const MESAS = ['Mesas 1 a 30, seleccionado', 'Mesas 31 en adelante', 'Femenino'], igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // --- Rápidas, ronda 3 en juego
  await p.goto('http://localhost:' + PUERTO + '/#/'); await z(1500); await foto('0_torneos'); let v = await ver(); ok(/Mesas 1 a 30/.test(v.partidas[0]) && !v.boards, 'La lista de torneos dice Mesas y no Boards', v.partidas);
  await entrar(); v = await ver(); await foto('1_rapidas_en_juego'); await foto('1_rapidas_entera', true);
  ok(v.ronda === 'Ronda 3' && /R0ronda3$/.test(v.hash), 'Al entrar: la ronda en juego', v); ok(igual(v.arriba, MESAS), 'Arriba, solo los grupos de las Rápidas, con el abierto seleccionado', v.arriba);
  ok(igual(v.otras, ['Blitz, aún sin empezar']), 'Debajo, un solo botón: Blitz, aún sin empezar', v.otras); ok(v.minis === 12, 'Tableros en las partidas', v.minis); ok(!v.boards, 'Ningún «Boards» en la pantalla');
  ok(/^Carlsen|^Firouzja|^Nakamura/.test(v.foco), 'El lector cae en la primera partida', v.foco);
  ok(igual(v.orden, [...MESAS, 'Blitz, aún sin empezar', 'Mostrar todas las rondas', 'Clasificación', 'partida', 'Información del torneo', 'Exportar PGN']), 'Orden del lector: grupos, ronda, partidas, información, exportar', v.orden); ok(v.ancho, 'Nada se sale de ancho');
  const barra = () => p.evaluate(() => { const b = document.querySelector('.barraExportar button').getBoundingClientRect(), c = document.querySelector('.barraExportar').getBoundingClientRect(), i = document.querySelector('.pieTorneo').getBoundingClientRect(); return { der: innerWidth - b.right, aba: innerHeight - b.bottom, alto: c.height, top: c.top, pie: i.bottom, y: scrollY }; });
  let b1 = await barra(); await p.evaluate(() => window.scrollTo(0, 1e6)); await z(300); let b2 = await barra(); await foto('2_final_de_la_lista');
  ok(b1.der < 24 && b1.aba < 24 && b1.top === b2.top && b2.y > 0, 'Exportar PGN, abajo a la derecha y fijo', [b1, b2]); ok(b2.pie <= b2.top, 'Al final de la lista no tapa nada', b2);
  const tapa = await p.evaluate(async () => { const m = []; document.activeElement.blur(); for (const t of document.querySelectorAll('.lista .tarjeta, .pieTorneo button')) { t.focus(); await new Promise((o) => setTimeout(o, 30)); const r = t.getBoundingClientRect(), b = document.querySelector('.barraExportar').getBoundingClientRect(), h = document.querySelector('.barra').getBoundingClientRect(); if (r.bottom > b.top + 1 || r.top < h.bottom - 1) m.push([r.top, r.bottom]); } return m; });
  ok(!tapa.length, 'Recorriendo partida a partida, ninguna queda bajo las barras', tapa);
  await pulsa('.barraExportar button', 'Exportar'); ok(await p.evaluate(() => /Esta ronda/.test(document.querySelector('#dlg').textContent) && /hasta esta ronda/.test(document.querySelector('#dlg').textContent)), 'Exportar PGN da las opciones'); await foto('3_exportar'); await p.keyboard.press('Escape'); await z(500);
  await p.evaluate(() => scrollTo(0, 0)); await pulsa('.otraModalidad', 'Blitz'); await foto('4_blitz_grupos'); let op = await p.evaluate(() => [...document.querySelectorAll('#dlg .columna button')].map((b) => b.getAttribute('aria-label') || b.textContent));
  ok(igual(op, ['Fase 1, Mesas 1 a 30', 'Fase 1, Mesas 31 en adelante', 'Fase 1, Femenino', 'Fase 2, Open', 'Fase 2, Femenino']), 'El botón Blitz enseña sus grupos', op);
  await pulsa('#dlg .columna button', 'Fase 1 · Femenino'); v = await ver(); await foto('5_blitz_sin_empezar'); ok(igual(v.arriba, ['Mesas 1 a 30', 'Mesas 31 en adelante', 'Femenino']) && igual(v.otras, ['Blitz, aún sin empezar. Fase 1, Femenino, seleccionado']), 'Dentro de un grupo de Blitz sin empezar: las Rápidas siguen arriba y el botón dice cuál está abierto', v);
  ok(!v.partidas.length && /Todavía no hay partidas/.test(v.estado), 'Una ronda sin nombres no enseña partidas', v);
  await pulsa('.losGrupos button', 'Femenino'); v = await ver(); ok(/R2ronda3/.test(v.hash) && v.arriba[2] === 'Femenino, seleccionado', 'Pasar a Femenino: su ronda en juego', v);
  // --- Ronda anterior y volver al directo
  await pulsa('.botonesRonda button', 'Mostrar todas'); await pulsa('#dlg button', 'Ronda 1'); v = await ver(); await foto('6_ronda_anterior'); ok(v.ronda === 'Ronda 1' && v.botones[0] === 'Volver al directo', 'En una ronda anterior: Volver al directo', v);
  await pulsa('.lista .tarjeta', 'contra'); await z(800); await pulsa('#btnAtras', 'Volver'); await z(600); v = await ver(); ok(v.ronda === 'Ronda 1', 'De una partida de la ronda 1 se vuelve a la ronda 1', v);
  await pulsa('.botonesRonda button', 'Volver al directo'); v = await ver(); ok(v.ronda === 'Ronda 3' && !v.botones.includes('Volver al directo'), 'Volver al directo lleva a la ronda en juego, y el botón desaparece', v);
  // --- Entre rondas: la 4 está anunciada, sin nombres
  S.rapid = [3, false]; await entrar(true); v = await ver(); await foto('7_entre_rondas'); ok(v.ronda === 'Ronda 3' && v.partidas.length === 12 && !v.botones.includes('Volver al directo'), 'Entre rondas: la última con partidas', v);
  ok(igual(v.arriba, MESAS) && igual(v.otras, ['Blitz, aún sin empezar']), 'Entre rondas, los grupos no cambian', v);
  await pulsa('.botonesRonda button', 'Mostrar todas'); await pulsa('#dlg button', 'Ronda 4'); v = await ver(); ok(!v.partidas.length && !/En juego/.test(await p.evaluate(() => document.querySelector('#vista').innerText)), 'La ronda 4, elegida a mano: ninguna partida sin nombres ni «En juego»', v);
  await pulsa('.botonesRonda button', 'Mostrar todas'); await pulsa('#dlg button', 'Ronda 3');
  // --- La 4 empieza mientras se mira la 3
  const f0 = (await ver()).foco; S.rapid = [3, true]; await z(46500); v = await ver(); ok(v.ronda === 'Ronda 3' && v.botones[0] === 'Volver al directo' && v.foco === f0, 'Empieza la 4 mientras se mira la 3: sale el botón y el lector no se mueve', [f0, v]);
  // --- En juego, pero sin nombres todavía
  S.vivaVacia = true; await entrar(true); v = await ver(); ok(v.ronda === 'Ronda 3' && v.partidas.length === 12, 'Ronda en juego sin nombres: se queda la última con partidas', v);
  S.vivaVacia = false; S.unoSinNombre = true; await entrar(true); v = await ver(); ok(v.partidas.length === 11 && /11 partidas/.test(v.estado) && v.partidas.every((x) => !/\?/.test(x)), 'Una mesa sin nombres no sale ni se cuenta', v);
  S.unoSinNombre = false; await z(16500); const o1 = (await ver()).partidas; await entrar(true); ok(igual(o1, (await ver()).partidas), 'Cuando le ponen los nombres entra en su sitio', o1);
  // --- Noche entre Rápidas y Blitz
  S.rapid = [5, false]; await entrar(true); await z(500); v = await ver(); ok(/^BLITZ/.test(v.hash.split('/')[2]) && /Rápidas|Mesas 1 a 30$/.test(v.arriba[0]) && igual(v.otras, ['Blitz, aún sin empezar. Fase 1, Mesas 1 a 30, seleccionado']), 'Rápidas terminadas y Blitz sin empezar: las Rápidas siguen arriba', v);
  // --- Empieza el Blitz
  S.b1 = [0, true]; await entrar(true); v = await ver(); await foto('8_blitz_en_juego'); ok(igual(v.otras, ['Rápidas, finalizado']) && v.arriba.length === 5 && v.arriba[0] === 'Blitz, fase 1, Mesas 1 a 30, seleccionado' && v.ronda === 'Ronda 1', 'Blitz en juego: arriba el Blitz y debajo Rápidas, finalizado', v);
  S.b1 = [2, false]; await entrar(true); await z(500); v = await ver(); ok(igual(v.otras, ['Rápidas, finalizado']) && v.ronda === 'Ronda 2', 'Entre rondas del Blitz: igual', v);
  await pulsa('.otraModalidad', 'Rápidas'); await pulsa('#dlg .columna button', 'Femenino'); await z(600); v = await ver(); await foto('9_rapidas_terminadas'); ok(igual(v.otras, ['Rápidas, finalizado. Femenino, seleccionado']) && v.arriba.length === 5 && v.ronda === 'Ronda 5', 'Dentro de las Rápidas terminadas', v);
  S.b1 = [5, false]; S.b2 = [1, true]; await entrar(true); v = await ver(); ok(/BLITZ2OP/.test(v.hash) && v.arriba[3] === 'Blitz, fase 2, Open, seleccionado' && v.ronda === 'Ronda 2', 'Fase 2 en juego', v);
  S.b2 = [5, false]; await p.goto('about:blank'); await p.goto('http://localhost:' + PUERTO + '/#/torneo/BLITZ2OP'); await z(1800); v = await ver(); ok(igual(v.otras, ['Rápidas, finalizado']) && v.ronda === 'Ronda 5', 'Todo terminado', v);
  // --- Lichess no da las fichas (relay privado o VPN)
  S.rapid = [3, false]; S.b1 = [0, false]; S.b2 = [0, false]; S.corte = true; await entrar(true); await z(2500); v = await ver(); ok(v.ronda === 'Ronda 3' && v.partidas.length === 12 && igual(v.arriba, MESAS) && igual(v.otras, ['Blitz, aún sin empezar']), 'Por el otro camino, entre rondas: lo mismo', v);
  S.rapid = [3, true]; await entrar(true); await z(2500); v = await ver(); ok(v.ronda === 'Ronda 4' && igual(v.arriba, MESAS), 'Por el otro camino, en juego: lo mismo', v);
  ok(!err.length, 'Sin errores de página', err); console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

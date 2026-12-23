// Lichess de pega para las pruebas de la auditoría. El estado lo cambia la prueba (no el reloj).
const fs = require('fs'), vm = require('vm'); const R = require('path').join(__dirname, '../../') + '/';
vm.runInThisContext(fs.readFileSync(R + 'lib/chess.js', 'utf8') + ';globalThis.ChessLib=ChessLib;');
const { Chess } = globalThis.ChessLib;
const TID = 'TORNEO01', RID = 'RONDA001', RID0 = 'RONDA000';
function pos(sans) { const c = new Chess(); let m = null; for (const s of sans) m = c.move(s); return { fen: c.fen(), last: m ? m.from + m.to + (m.promotion || '') : '' }; }
function pgnDe(g) {
  if (g.crudo) return g.crudo;
  let t = `[Event "Torneo de prueba"]\n[Site "https://lichess.org/broadcast/-/-/${RID}/${g.id}"]\n[Date "2026.12.22"]\n[Round "1.${g.mesa}"]\n[White "${g.w.name}"]\n[Black "${g.b.name}"]\n[Result "${g.res.replace('½-½', '1/2-1/2')}"]\n[WhiteElo "${g.w.rating}"]\n[BlackElo "${g.b.rating}"]\n[ECO "C60"]\n[Opening "Ruy Lopez"]\n[ChapterURL "https://lichess.org/broadcast/-/-/${RID}/${g.id}"]\n\n`;
  let clk = 5400; const p = [];
  // g.tiempos (prueba de relojes): el reloj, en segundos, que le queda a quien hace cada jugada; null = esa jugada llega sin reloj. Sin g.tiempos, 20 segundos menos por jugada.
  g.sans.forEach((s, i) => { if (i % 2 === 0) p.push((i / 2 + 1) + '.'); p.push(s); clk -= 20; const c = g.tiempos ? g.tiempos[i] : clk; if (c != null) p.push('{ [%clk ' + Math.floor(c / 3600) + ':' + String(Math.floor(c % 3600 / 60)).padStart(2, '0') + ':' + String(Math.round(c) % 60).padStart(2, '0') + '] }'); });
  return t + p.join(' ') + ' ' + g.res.replace('½-½', '1/2-1/2') + '\n';
}
// Los relojes y el «lleva pensando» que daría la ficha de Lichess para una partida con g.tiempos y g.movidaEn (cuándo se hizo la última jugada). Lichess cuenta por segundos enteros.
function relojesDeFicha(f) {
  if (!f.tiempos) return { clocks: f.res === '*' ? [500000, 480000] : [undefined, undefined], think: f.res === '*' ? 7 : undefined };
  const de = (par) => { for (let i = f.sans.length - 1; i >= 0; i--) if (i % 2 === par && f.tiempos[i] != null) return Math.round(f.tiempos[i] * 100) + (f.centesimas || 0); return undefined; };
  return { clocks: [de(0), de(1)], think: f.res === '*' && f.sans.length && f.movidaEn ? Math.floor(Date.now() / 1000) - Math.floor(f.movidaEn / 1000) : undefined };
}
const E = {
  flujo: false, cortar: false, pedidas: { pgn: 0, ronda: 0, top: 0, flujo: 0 }, enviarFlujo: null,
  partidas: [
    { id: 'PARTIDA1', mesa: 1, w: { name: 'Carlsen, Magnus', title: 'GM', rating: 2839, fed: 'NOR', fideId: 1503014 }, b: { name: 'Sethuraman, S.P.', title: 'GM', rating: 2600, fed: 'IND', fideId: 5021596 }, sans: ['e4', 'e5'], res: '*' },
    { id: 'PARTIDA2', mesa: 2, w: { name: 'Uno, Ana', title: 'FM', rating: 2301, fed: 'ESP' }, b: { name: 'Dos, Bela', title: 'WIM', rating: 2250, fed: 'VEN' }, sans: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'], res: '1-0' },
    { id: 'PARTIDA3', mesa: 3, w: { name: 'Tres, César', rating: 2100, fed: 'ARG' }, b: { name: 'Cuatro, David', rating: 2050, fed: 'MEX' }, sans: [], res: '*' },
  ],
};
const jugadorJson = (j, clock) => Object.assign({}, j, clock != null ? { clock } : {});
function rondaJson(rid) {
  const viva = rid === RID;
  return { tour: { id: TID, name: 'Torneo de prueba', info: { format: '9 rondas, suizo', tc: '90 min + 30 s', location: 'Madrid, Spain', players: 'Carlsen, Sethuraman', website: 'https://example.org' }, dates: [Date.UTC(2026, 11, 20, 15), Date.UTC(2026, 11, 28, 15)] },
    round: { id: rid, name: viva ? 'Round 2' : 'Round 1', slug: 'r', ongoing: viva && E.partidas.some((g) => g.res === '*'), finished: !viva || !E.partidas.some((g) => g.res === '*'), startsAt: Date.UTC(2026, 11, viva ? 22 : 21, 15, 0) },
    // E.fichaDe(g): lo que dice la ficha de una partida cuando va por detrás (o por delante) de su PGN, como pasa en Lichess durante un segundo.
    games: viva ? E.partidas.map((g0) => { const g = (E.fichaDe && E.fichaDe(g0)) || g0, p = g.fen ? { fen: g.fen, last: g.last } : pos(g.sans), k = relojesDeFicha(g); return { id: g.id, name: g.w.name + ' - ' + g.b.name, fen: p.fen, lastMove: p.last || undefined, status: g.res, thinkTime: k.think, players: [jugadorJson(g.w, k.clocks[0]), jugadorJson(g.b, k.clocks[1])] }; })
      : [{ id: 'VIEJA001', name: 'x', fen: pos(['e4']).fen, lastMove: 'e2e4', status: '½-½', players: [E.partidas[1].w, E.partidas[0].w] }] };
}
const torneoJson = () => ({ tour: rondaJson(RID).tour, rounds: [rondaJson(RID0).round, rondaJson(RID).round], defaultRoundId: RID });
const tarjeta = (id, name, extra) => Object.assign({ tour: { id, name, info: { location: 'Lima, Peru', tc: 'Rapid' }, dates: [Date.now() - 864e5, Date.now() + 864e5], createdAt: Date.now() - 2 * 864e5 }, round: { id: 'R' + id, name: 'Round 3', startsAt: Date.now() - 36e5, finished: true } }, extra);
const futuro = (id, name, dias) => { const f = Date.now() + dias * 864e5; return tarjeta(id, name, { tour: { id, name, info: { location: 'Doha, Qatar', tc: 'Rapid' }, dates: [f, f + 2 * 864e5] }, round: { id: 'R' + id, name: 'Round 1', startsAt: f, ongoing: false, finished: false } }); };
function topJson() {
  return { active: [tarjeta('SINVIVO1', 'Abierto sin partidas ahora'), { tour: torneoJson().tour, round: rondaJson(RID).round, roundToLink: rondaJson(RID).round }, tarjeta('ESPANA01', 'Liga de España', { tour: { id: 'ESPANA01', name: 'Liga de España', info: { location: 'Madrid, Spain', tc: 'Classical' }, dates: [Date.now() - 864e5] } }),
    futuro('PROX0002', 'Torneo que empieza en una semana', 7), futuro('PROX0001', 'Torneo que empieza mañana', 1)],
    upcoming: [], // Lichess la manda siempre vacía
    past: { currentPage: 1, currentPageResults: [tarjeta('PAS00001', 'Memorial terminado')], nextPage: null } };
}
const clasif = () => ({ hora: Date.now() - 6e5, jugadores: [
  { name: 'Carlsen, Magnus', title: 'GM', rating: 2839, fed: 'NOR', fideId: 1503014, score: 1.5, played: 2, rank: 1, ratingDiffs: { standard: 3 }, performances: { standard: { rating: 2900 } }, tiebreaks: [{ extendedCode: 'BH-C1', points: 3.5 }, { extendedCode: 'SB', points: 2.25 }] },
  { name: 'Sethuraman, S.P.', title: 'GM', rating: 2600, fed: 'IND', fideId: 5021596, score: 1, played: 2, rank: 2, ratingDiffs: { standard: -1 } },
  { name: 'Uno, Ana', title: 'FM', rating: 2301, fed: 'ESP', score: 0.5, played: 1, rank: 3, ratingDiffs: { standard: 0 } }] });
const CORS = { 'access-control-allow-origin': '*' };
async function instalar(p) {
  await p.route(/goatcounter/, (r) => r.abort());
  await p.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(clasif()) }));
  await p.route('https://lichess.org/**', async (r) => {
    const u = r.request().url();
    if (E.cortar) return r.abort();
    if (E.limite === true || (E.limite === 'ficha' && /\/api\/broadcast\/(-\/-\/|TORNEO|search)/.test(r.request().url()) && !/\.pgn$/.test(r.request().url()))) return r.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*' }, body: 'Too Many Requests' });
    const js = (o) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(o) });
    const tx = (t) => r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: CORS, body: t });
    if (u.includes('/api/stream/broadcast/round/')) { E.pedidas.flujo++; if (!E.flujo) return r.fulfill({ status: 500, headers: CORS, body: '' });
      // Playwright no deja ir mandando trozos: cada «conexión» entrega lo que haya y se cierra; la aplicación la reabre sola.
      await new Promise((ok) => { E.enviarFlujo = ok; setTimeout(ok, 1500); }); E.enviarFlujo = null;
      return tx(E.partidas.map(pgnDe).join('\n\n') + '\n\n'); }
    // E.cachePgn (ms): el navegador guarda dos segundos el PGN de cada partida (Lichess lo manda con max-age=2); aquí se imita devolviendo el mismo texto mientras dure.
    if (u.includes('/api/study/')) { E.pedidas.pgn++; const g = E.partidas.find((x) => u.includes(x.id)); if (!g) return r.fulfill({ status: 404, headers: CORS, body: '' });
      const c = E.cachePgn && E.guardados && E.guardados[g.id]; if (c && Date.now() - c.hora < E.cachePgn) return tx(c.texto);
      const texto = pgnDe((E.pgnDe && E.pgnDe(g)) || g); if (E.cachePgn) (E.guardados = E.guardados || {})[g.id] = { hora: Date.now(), texto }; return tx(texto); }
    // E.lento: lo que tarda de verdad Lichess en mandar el PGN de una ronda (unos 5 s por cada 50 partidas). Se cuenta cuántas descargas hay a la vez; la tercera se rechaza, como hace Lichess.
    if (u.includes('/api/broadcast/round/')) {
      E.bajando = (E.bajando || 0) + 1; E.maxBajando = Math.max(E.maxBajando || 0, E.bajando);
      try { if (E.bajando > 2) return r.fulfill({ status: 429, headers: CORS, body: '' }); if (E.lento) await new Promise((ok) => setTimeout(ok, E.lento)); return await tx(E.partidas.map(pgnDe).join('\n\n') + '\n'); } finally { E.bajando--; }
    }
    // E.cacheFicha (ms): Lichess repite la misma ficha de la ronda durante un segundo (medido el 23/12/2026).
    if (u.includes('/api/broadcast/-/-/')) { E.pedidas.ronda++; const rid = u.includes(RID0) ? RID0 : RID, c = E.cacheFicha && E.fichas && E.fichas[rid];
      if (c && Date.now() - c.hora < E.cacheFicha) return js(c.dato); const dato = rondaJson(rid); if (E.cacheFicha) (E.fichas = E.fichas || {})[rid] = { hora: Date.now(), dato }; return js(dato); }
    // La lista general (ndjson): el torneo de prueba con sus dos rondas y un hermano de grupo.
    if (/\/api\/broadcast\?/.test(u)) { E.pedidas.indice = (E.pedidas.indice || 0) + 1; const t = torneoJson();
      return r.fulfill({ status: 200, contentType: 'application/x-ndjson', headers: CORS, body: [{ tour: Object.assign({}, t.tour, { name: 'Festival de prueba | Abierto A' }), rounds: t.rounds, defaultRoundId: RID, group: 'Festival de prueba' },
        { tour: { id: 'TORNEO02', name: 'Festival de prueba | Abierto B', info: {} }, rounds: [{ id: 'RONDB001', name: 'Round 1', startsAt: Date.now() - 36e5, ongoing: true }], defaultRoundId: 'RONDB001', group: 'Festival de prueba' },
        { tour: { id: 'OTRO0001', name: 'Memorial Capablanca', info: {} }, rounds: [{ id: 'RONDC001', name: 'Round 1', startsAt: Date.now() - 36e5, finished: true }], defaultRoundId: 'RONDC001' }].map((x) => JSON.stringify(x)).join('\n') + '\n' }); }
    if (u.includes('/api/broadcast/top')) { E.pedidas.top++; return js(topJson()); }
    if (u.includes('/api/broadcast/search')) return js({ currentPage: 1, currentPageResults: [topJson().active[1], topJson().past.currentPageResults[0]], nextPage: null });
    if (u.includes('/api/broadcast/' + TID)) return js(torneoJson());
    if (u.includes('/api/fide/player/')) return js({ year: 1990, standard: 2839, rapid: 2820, blitz: 2880 });
    if (u.includes('/broadcast/') && u.endsWith('/players')) return r.fulfill({ status: 403, headers: {}, body: '' });
    return r.fulfill({ status: 404, headers: CORS, body: '' });
  });
}
// Escucha lo que se manda al lector (las dos zonas de aviso), la voz del teléfono y cada cambio de foco.
const ESPIA = () => {
  window.dichos = []; window.focos = []; window.voz = [];
  document.addEventListener('focusin', (e) => { const t = e.target; window.focos.push((t.id ? '#' + t.id : t.tagName) + ' «' + (t.getAttribute('aria-label') || t.textContent || '').replace(/\u200B/g, '').trim().slice(0, 50) + '»'); }, true);
  document.addEventListener('DOMContentLoaded', () => { for (const id of ['aviso', 'avisoYa']) { const z = document.getElementById(id); new MutationObserver(() => { const t = z.textContent.replace(/\u200B/g, '').trim(); if (t) window.dichos.push((id === 'avisoYa' ? '! ' : '· ') + t); }).observe(z, { childList: true, subtree: true, characterData: true }); } });
};
module.exports = { E, instalar, ESPIA, pos, pgnDe, TID, RID, RID0 };

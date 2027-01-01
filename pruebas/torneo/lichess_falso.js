// Un Lichess de pega servido por https de verdad (V105): manda los PGN poco a poco, diez partidas por segundo, admite dos descargas a la vez por red y limita las fichas como el de verdad.
// Un festival terminado con tres grupos (A y B, cerrados de diez jugadores a nueve rondas; Abierto, de T.mesas mesas) y otro torneo, en juego, también con dos grupos.
const https = require('https'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../lib/chess.js'), 'utf8') + ';globalThis.ChessLib=ChessLib;'); const { Chess } = globalThis.ChessLib;
const LINEAS = ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5', 'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6'].map((l) => l.split(' '));
const FIN = LINEAS.map((l) => { const c = new Chess(); let m; for (const s of l) m = c.move(s); return { fen: c.fen(), last: m.from + m.to }; });
/**
 * op: { fichas: cuántas fichas se dan antes de cerrarlas (Infinity, nunca se cierran), indice: ids que salen en la lista general, copias: si la rama «datos» tiene la copia de los torneos,
 *       mesas: del Abierto, sinFide(ronda, nombre): partidas en las que a un jugador le falta su número FIDE, porSegundo, caida: ids de ronda que fallan una vez }
 */
module.exports = async function (op) {
  const T = Object.assign({ fichas: Infinity, indice: [], copias: false, mesas: 40, porSegundo: 10, caida: new Set(), sinFide: () => false, pedidas: { ficha: 0, ficha429: 0, pgn: 0, pgn429: 0, copia: 0 }, bajando: 0 }, op), torneos = new Map(), rondas = new Map();
  const dia0 = Date.UTC(2026, 11, 26, 15), id = (p, n) => (p + String(n).padStart(8 - p.length, '0'));
  function crear(tid, grupo, corto, letra, jug, nr, vivo) {
    const js = Array.from({ length: jug }, (_, i) => ({ name: (jug === 10 ? 'Maestro' : 'Jugador') + letra + String.fromCharCode(65 + (i % 26)) + ', ' + corto.replace(/\W/g, '') + (i + 1), title: i % 3 ? 'IM' : 'GM', rating: 2550 - i, fed: 'ESP', fideId: 1000000 * (letra.charCodeAt(0) - 60) + i })), rs = [];
    for (let r = 1; r <= nr; r++) {
      const enJuego = vivo && r === nr, rid = id('R' + letra, r), l = js.slice(1), rot = l.slice(r - 1).concat(l.slice(0, r - 1)), orden = [js[0], ...rot], games = [];
      for (let m = 0; m < jug / 2; m++) { let a = orden[m], b = orden[jug - 1 - m]; if ((r + m) % 2) [a, b] = [b, a]; const k = (r * 7 + m) % 4;
        games.push({ id: id('G' + letra + String(r).padStart(2, '0'), m + 1), mesa: m + 1, w: a, b, k, res: enJuego ? '*' : ['1-0', '0-1', '½-½', '½-½'][k] }); }
      const ronda = { id: rid, tid, n: r, games, round: { id: rid, name: 'Ronda ' + r, slug: 'ronda-' + r, startsAt: dia0 + Math.floor(r / 2) * 864e5 + (r % 2) * 18e6, ongoing: !!enJuego, finished: !enJuego } };
      if (!enJuego) ronda.round.finishedAt = ronda.round.startsAt + 144e5; rs.push(ronda); rondas.set(rid, ronda);
    }
    torneos.set(tid, { tour: { id: tid, name: grupo + ' | ' + corto, slug: 'festival', info: { format: nr + ' rondas', tc: '90+30', location: 'Alcorcón' }, dates: [dia0, dia0 + 5 * 864e5], createdAt: dia0 - 864e5, tier: 3 }, corto, grupo, vivo: !!vivo, rs, js });
  }
  crear('FESTIVA1', 'V Festival de Navidad', 'Cerrado A (GM)', 'A', 10, 9); crear('FESTIVB1', 'V Festival de Navidad', 'Cerrado B (IM)', 'B', 10, 9); crear('FESTIVC1', 'V Festival de Navidad', 'Abierto', 'C', T.mesas * 2, 9);
  crear('ENVIVOA1', 'Torneo en curso', 'Grupo A', 'D', 10, 5, true); crear('ENVIVOB1', 'Torneo en curso', 'Grupo B', 'E', 10, 5, true);
  const grupoDe = (t) => { const h = [...torneos.values()].filter((x) => x.grupo === t.grupo); return { id: 'GRUPO001', slug: 'g', name: t.grupo, tours: h.map((x) => ({ id: x.tour.id, name: x.corto, active: x.vivo, live: x.vivo })) }; };
  const jug = (j, r) => { const x = Object.assign({}, j); if (T.sinFide(r.n, j.name)) delete x.fideId; return x; };
  const fichaT = (t) => ({ tour: t.tour, rounds: t.rs.map((r) => r.round), group: grupoDe(t), defaultRoundId: t.rs[t.rs.length - 1].id });
  const fichaR = (r) => ({ tour: torneos.get(r.tid).tour, round: r.round, games: r.games.map((g) => ({ id: g.id, name: g.w.name + ' - ' + g.b.name, fen: FIN[g.k].fen, lastMove: FIN[g.k].last, status: g.res, players: [jug(g.w, r), jug(g.b, r)] })), group: grupoDe(torneos.get(r.tid)) });
  function pgn(r, g) {
    const t = torneos.get(r.tid), u = 'https://lichess.org/broadcast/festival/ronda-' + r.n + '/' + r.id, d = new Date(r.round.startsAt).toISOString().slice(0, 10).replace(/-/g, '.'), res = g.res.replace('½-½', '1/2-1/2'), a = jug(g.w, r), b = jug(g.b, r);
    let m = '', s = 5400; LINEAS[g.k].forEach((x, i) => { s -= 15; m += (i % 2 ? '' : (i / 2 + 1) + '. ') + x + ' { [%clk 1:' + String(Math.floor((s - 3600) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + '] } '; });
    return '[Event "' + t.tour.name + '"]\n[Site "Alcorcón"]\n[Date "' + d + '"]\n[Round "' + r.n + '.' + g.mesa + '"]\n[White "' + a.name + '"]\n[Black "' + b.name + '"]\n[Result "' + res + '"]\n[WhiteElo "' + a.rating + '"]\n[WhiteTitle "' + a.title + '"]\n' + (a.fideId ? '[WhiteFideId "' + a.fideId + '"]\n' : '')
      + '[BlackElo "' + b.rating + '"]\n[BlackTitle "' + b.title + '"]\n' + (b.fideId ? '[BlackFideId "' + b.fideId + '"]\n' : '') + '[Variant "Standard"]\n[ECO "C84"]\n[Opening "?"]\n[BroadcastName "' + t.tour.name + '"]\n[BroadcastURL "' + u + '"]\n[GameURL "' + u + '/' + g.id + '"]\n\n' + m + res + '\n\n\n';
  }
  // En las listas, Lichess da del conjunto solo el nombre; qué grupos tiene viene únicamente en las fichas (comprobado con datos reales el 31/12/2026).
  const tarjeta = (t) => { const r = t.rs[t.rs.length - 1].round; return { tour: t.tour, round: r, group: t.grupo }; };
  const clasif = (t) => ({ hora: Date.now() - 6e5, jugadores: t.js.map((j, i) => Object.assign({}, j, { score: 9 - i * 0.5, played: t.rs.length, rank: i + 1 })) });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lichess-')); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=lichess.org', '-keyout', dir + '/k', '-out', dir + '/c'], { stdio: 'ignore' });
  const atender = async (q, r) => {
    const u = q.url, H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; let m;
    const js = (o, c) => { r.writeHead(c || 200, Object.assign({ 'content-type': 'application/json' }, H)); r.end(typeof o === 'string' ? o : JSON.stringify(o)); }, no = (c) => { r.writeHead(c, H); r.end('no'); };
    if (T.demora) await new Promise((ok) => setTimeout(ok, T.demora));
    if (q.headers.host.startsWith('raw.')) {
      if ((m = /\/datos\/c\/(\w+)\.json/.exec(u))) return torneos.has(m[1]) ? js(clasif(torneos.get(m[1]))) : no(404);
      if ((m = /\/datos\/t\/(\w+)\.json/.exec(u))) { T.pedidas.copia++; const t = torneos.get(m[1]); return T.copias && t ? js({ hora: Date.now() - 18e5, dato: fichaT(t) }) : no(404); }
      return no(404);
    }
    const ficha = (f) => { T.pedidas.ficha++; if (T.pedidas.ficha > T.fichas) { T.pedidas.ficha429++; return no(429); } return js(f()); };
    const bajar = async (l) => {
      T.pedidas.pgn++; if (T.bajando >= 2) { T.pedidas.pgn429++; return no(429); }
      T.bajando++; let fuera = false; r.on('close', () => { fuera = true; });
      try { r.writeHead(200, Object.assign({ 'content-type': 'application/x-chess-pgn' }, H)); for (const x of l) { if (fuera) break; r.write(x); await new Promise((ok) => setTimeout(ok, 1000 / T.porSegundo)); } r.end(); } finally { T.bajando--; }
    };
    if (T.enPagina2 && /top/.test(u)) { const dos = /page=2/.test(u); return js({ active: dos ? [] : [tarjeta(torneos.get('ENVIVOA1'))], upcoming: [], past: { currentPage: dos ? 2 : 1, currentPageResults: dos ? [tarjeta(torneos.get('FESTIVA1'))] : [], nextPage: dos ? null : 2 } }); }
    if (/^\/api\/broadcast\/top/.test(u)) return js({ active: [tarjeta(torneos.get('ENVIVOA1'))], upcoming: [], past: { currentPage: 1, currentPageResults: [tarjeta(torneos.get('FESTIVA1'))], nextPage: null } });
    if (/^\/api\/broadcast\?/.test(u)) { r.writeHead(200, Object.assign({ 'content-type': 'application/x-ndjson' }, H)); r.end(T.indice.map((x) => { const f = fichaT(torneos.get(x)); f.group = f.group.name; return JSON.stringify(f); }).join('\n') + '\n'); return; }
    if ((m = /^\/api\/broadcast\/round\/(\w{8})\.pgn/.exec(u))) { const x = rondas.get(m[1]); if (T.rota === m[1] || T.caida.delete(m[1])) return no(502); return x ? bajar(x.games.map((g) => pgn(x, g))) : no(404); }
    if ((m = /^\/api\/broadcast\/(\w{8})\.pgn/.exec(u))) { const t = torneos.get(m[1]); T.pedidas.entero = (T.pedidas.entero || 0) + 1; return t ? bajar(t.rs.flatMap((x) => x.games.map((g) => pgn(x, g)))) : no(404); }
    if ((m = /^\/api\/broadcast\/-\/-\/(\w{8})/.exec(u))) { const x = rondas.get(m[1]); if (T.rota === m[1] || T.caida.delete(m[1])) return no(502); return x ? ficha(() => fichaR(x)) : no(404); }
    if ((m = /^\/api\/broadcast\/(\w{8})$/.exec(u))) { const t = torneos.get(m[1]); return t ? ficha(() => fichaT(t)) : no(404); }
    if ((m = /^\/api\/study\/(\w{8})\/(\w{8})\.pgn/.exec(u))) { const x = rondas.get(m[1]), g = x && x.games.find((y) => y.id === m[2]); T.sueltas = (T.sueltas || 0) + 1; if (!g) return no(404); if (T.sueltasFallan) return no(502); r.writeHead(200, Object.assign({ 'content-type': 'application/x-chess-pgn' }, H)); return r.end(pgn(x, g)); }
    if ((m = /^\/broadcast\/(\w{8})\/players$/.exec(u))) { const t = torneos.get(m[1]); if (!T.sirveClasificacion) return no(403); (T.clasif = T.clasif || []).push(m[1]); return t ? js(clasif(t).jugadores) : no(404); }
    return no(404);
  };
  const srv = T.sinCifrar ? require('http').createServer(atender) : https.createServer({ key: fs.readFileSync(dir + '/k'), cert: fs.readFileSync(dir + '/c') }, atender);
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const puerto = srv.address().port;
  return Object.assign(T, { torneos, rondas, puerto, cerrar: () => { srv.closeAllConnections(); srv.close(); }, args: ['--no-proxy-server', '--host-resolver-rules=MAP lichess.org 127.0.0.1:' + puerto + ',MAP raw.githubusercontent.com 127.0.0.1:' + puerto] });
};

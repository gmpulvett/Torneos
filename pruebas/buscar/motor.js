// El buscador de posiciones contra nucleo.js (V95): en miles de partidas al azar, con variantes dentro de variantes, comentarios y rarezas, tienen que encontrar exactamente lo mismo.
// Uso: node pruebas/buscar/motor.js [partidas]
const fs = require('fs'), vm = require('vm'), path = require('path'), R = path.join(__dirname, '../../');
vm.runInThisContext(fs.readFileSync(R + 'lib/chess.js', 'utf8') + ';globalThis.ChessLib=ChessLib;'); globalThis.Nucleo = require(R + 'nucleo.js'); require(R + 'eco.js'); const B = require(R + 'busca.js'), N = B.N;
let s = 7; const az = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >>> 8) % n; };
let fallos = 0; const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
const CUANTAS = +process.argv[2] || 1500, RAROS = ['$1', '$14 $18', '!?', '{ un comentario (con parentesis) y ; punto }', '{[%cal Ge2e4]}', '+=', '; hasta el fin\n', 'e.p.', '{a}{b}'];
/** Una partida al azar desde una posición, escrita con variantes hasta tres niveles. */
function linea(ch, plies, hondo) {
  let t = '', forzar = true;
  for (let i = 0; i < plies; i++) {
    const ms = ch.moves(); if (!ms.length) break;
    // Al principio, jugadas corrientes para que las partidas se parezcan entre sí y haya transposiciones.
    const buenas = ms.filter((m) => /^(e4|d4|c4|Nf3|Nc3|e5|c5|e6|c6|d5|Nf6|Nc6|g3|g6|Bg2|Bg7|O-O|d3|d6)$/.test(m)), m = ch.history().length < 14 && buenas.length && az(8) ? buenas[az(buenas.length)] : ms[az(ms.length)];
    const num = ch.fen().split(' ')[5], w = ch.turn() === 'w', antes = ch.fen();
    t += (w ? num + (az(3) ? '. ' : '.') : forzar || !az(9) ? num + '...' + (az(2) ? ' ' : '') : '') + (az(40) ? m : m.replace(/O/g, '0')) + (az(12) ? '' : ['!', '?', '!!', '?!'][az(4)]) + ' '; forzar = false; ch.move(m);
    if (!az(7)) t += RAROS[az(RAROS.length)] + ' ';
    if (hondo < 3 && !az(hondo ? 9 : 6)) { const k = 1 + az(2); for (let q = 0; q < k; q++) { const otro = new N.Chess(antes); const x = linea(otro, 1 + az(10), hondo + 1); if (x) { t += '(' + (az(8) ? '' : '{ antes } ') + x.trim() + ') '; forzar = true; } } }
  }
  return t;
}
const FENS = ['r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 8', '8/P6k/8/8/8/8/p6K/8 w - - 0 1', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', '4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 0', '8/8/8/8/8/8/8/K1k5 x', 'n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1'];
const partidas = [], t0 = Date.now();
for (let i = 0; i < CUANTAS; i++) {
  const conF = !az(6), f = conF ? FENS[az(FENS.length)] : ''; let ch; try { ch = new N.Chess(f || undefined); } catch (e) { ch = new N.Chess(); }
  let cuerpo = linea(ch, 10 + az(60), 0); if (!az(25)) cuerpo += ' Qa9 1. e4 '; if (!az(40)) cuerpo += '( Ke1 Ke2) '; if (!az(60)) cuerpo = '(1. e4) ' + cuerpo; if (!az(60)) cuerpo += '{ sin cerrar';
  partidas.push('[Event "P ' + i + '"]\n[White "A \\"B\\""]\n[Black "C"]\n' + (f ? '[SetUp "1"]\n[FEN "' + f + '"]\n' : '') + (az(50) ? '' : '[Rara "a" b"]\n') + '\n' + cuerpo + '1-0');
}
const arboles = partidas.map((p) => N.leerPGN(p)), claves = arboles.map((a) => new Set([...a.arbol.porId.values()].map((n) => n.fen.split(' ', 2).join(' '))));
console.log('Preparadas ' + partidas.length + ' partidas en ' + (Date.now() - t0) + ' ms, ' + claves.reduce((x, c) => x + c.size, 0) + ' posiciones');
let mal = [], comprobadas = 0, halladas = 0, ms = 0;
for (let i = 0; i < 260; i++) {
  const k = az(partidas.length), ns = [...arboles[k].arbol.porId.values()], n = ns[i % 3 ? Math.min(ns.length - 1, az(24)) : az(ns.length)], O = B.objetivo(n.fen); if (!O) continue;
  const a = performance.now(), res = partidas.map((p) => B.enPartida(p, O)); ms += performance.now() - a;
  res.forEach((x, j) => { comprobadas++; if (x) halladas++; if (x !== claves[j].has(O.clave)) mal.push([n.fen, j, x]); });
}
ok(!mal.length, 'Igual que leer cada partida entera: ' + comprobadas + ' comprobaciones, ' + halladas + ' coincidencias, ' + Math.round(ms) + ' ms', mal.slice(0, 3).map((m) => [m[0], m[2], partidas[m[1]].slice(0, 700)]));
if (mal.length) console.log(mal.length + ' distintas');
// Casos a mano
const en = (pgn, fen) => { const O = B.objetivo(fen); return B.enPartida('[Event "x"]\n\n' + pgn, O); }, tras = (...j) => { const c = new N.Chess(); j.forEach((x) => c.move(x)); return c.fen(); };
ok(en('1. d4 Nf6 2. c4 e6 3. Nf3 d5 *', tras('Nf3', 'd5', 'd4', 'e6', 'c4', 'Nf6')), 'Transposición');
ok(en('1. e4 e5 (1... c5 2. Nf3 d6 (2... Nc6 3. d4 cxd4)) 2. Nf3 *', tras('e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4')), 'En una variante dentro de otra');
ok(!en('1. e4 e5 2. Nf3 *', tras('e4', 'e5', 'Nf3').replace(' b ', ' w ')), 'Mismas piezas, pero le toca al otro bando: no es la misma');
{ const f = tras('e4', 'e5', 'Nf3'); ok(en('1. e4 e5 2. Nf3 *', f.replace(' b ', ' x ')) && en('1. e4 e5 2. Nf3 *', f.replace(' b ', ' x ').replace(/ - - .*/, '')) && !en('1. e4 c5 2. Nf3 *', f.replace(' b ', ' x ')) && en('1. e4 e5 2. Nf3 Qa9 *', f.replace(' b ', ' x ')), 'Sin saber quién juega: vale con cualquiera'); ok(B.eco(tras('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6').replace(' w ', ' x '), [], '[Event "x"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 *') === 'C54', 'ECO: Italiana C54, dictada'); }
ok(!en('1. e4 e5 {en su lugar 1... c5} *', tras('e4', 'c5')), 'Lo escrito en un comentario no cuenta');
const eco = (...j) => { const c = new N.Chess(), f = [c.fen()]; j.forEach((x) => { c.move(x); f.push(c.fen()); }); return B.eco(c.fen(), f, ''); };
ok(eco('e4', 'c6', 'd4', 'd5', 'e5') === 'B12' && eco('e4', 'c5') === 'B20' && eco('e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5') === 'B94', 'ECO: avance de la Caro-Kann B12, Siciliana B20, Najdorf con alfil g5 B94', [eco('e4', 'c6', 'd4', 'd5', 'e5'), eco('e4', 'c5'), eco('e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5')]);
ok(eco('d4', 'd5', 'e4', 'c6', 'e5') === 'B12', 'ECO por otro orden de jugadas'); ok(eco() === '', 'La posición inicial no tiene código');
ok(B.eco(tras('e4', 'c6', 'd4', 'd5', 'e5', 'a5', 'a4', 'h5'), [], '[Event "x"]\n\n1. e4 c6 2. d4 d5 3. e5 a5 4. a4 h5 *') === 'B12', 'ECO de una posición colocada: por el camino de una partida hallada');
console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); process.exit(fallos ? 1 : 0);

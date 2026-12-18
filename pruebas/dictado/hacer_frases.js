// Saca, de unas partidas, lo que hay que decir para dictarlas (en fonético y en normal). Uso: node pruebas/dictado/hacer_frases.js > frases.json
const fs = require('fs'), vm = require('vm'), path = require('path');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../lib/chess.js'), 'utf8') + ';globalThis.ChessLib=ChessLib;');
const N = require('../../nucleo.js');
const PARTIDAS = {
  espanola: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6 cxb5 axb5 Nc3 Bb7 Bg5 b4 Nb1 h6 Bh4 c5 dxe5 Nxe4 Bxe7 Qxe7 exd6 Qf6 Nbd2 Nxd6 Nc4 Nxc4 Bxc4 Nb6 Ne5 Rae8 Bxf7+ Rxf7 Nxf7 Rxe1+ Qxe1 Kxf7',
  opera: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
  siciliana: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4 Ne2 Ne8 f4 a5 f5 a4 Nbd4 exd4 Nxd4 b3 Kb1 bxc2+ Nxc2 Bb3 axb3 axb3 Na3 Ne5 h4 Ra4',
  gambito: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5 Rc1 Be6 Qa4 c5 Qa3 Rc8 Bb5 a6 dxc5 bxc5 O-O Ra7 Be2 Nd7 Nd4 Qf8 Nxe6 fxe6 e4 d4 f4 Qe7 e5 Rb8',
  rarezas: 'e4 d5 e5 f5 exf6 Nxf6 d4 e5 dxe5 Ne4 Bd3 Bc5 Bxe4 dxe4 Qxd8+ Kxd8 Nc3 Bf5 Nge2 Nc6 Bg5+ Kc8 O-O-O h6 Bh4 g5 Bg3 h5 h4 g4 e6 Bxe6 Nxe4 Be7 N2c3 Rd8 Rxd8+ Kxd8 Rd1+ Kc8 a4 a5 b4 axb4 Nb5 b3 a5 bxc2 a6 cxd1=Q+ Kxd1 bxa6',
};
const sal = {};
for (const nombre in PARTIDAS) {
  const c = new N.Chess(), lista = [];
  for (const s of PARTIDAS[nombre].split(' ')) { const m = c.move(s); lista.push({ san: m.san, fonetico: N.decirJugada(m, true), normal: N.decirJugada(m, false) }); }
  sal[nombre] = lista;
}
process.stdout.write(JSON.stringify(sal, null, 1));

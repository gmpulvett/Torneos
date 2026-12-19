const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const Chess = new Function(fs.readFileSync(path.join(dir, 'lib/chess.js'), 'utf8') + '; return ChessLib;')().Chess;

let n = 0, mal = 0, mates = 0, ids = new Set();
for (const f of fs.readdirSync(path.join(dir, 'problemas'))) {
  if (!f.endsWith('.txt')) continue;
  let antes = [-1, -1];
  for (const fila of fs.readFileSync(path.join(dir, 'problemas', f), 'utf8').split('\n')) {
    if (!fila) continue;
    const m = /^(\d) (\S+) (\d+) ([^|]+)\|(.+)$/.exec(fila); if (!m) { mal++; console.log('formato', f, fila); continue; }
    n++; ids.add(m[2]);
    if (+m[1] < antes[0] || (+m[1] === antes[0] && +m[3] < antes[1])) { mal++; console.log('orden', f, fila); } antes = [+m[1], +m[3]];
    try {
      const ch = new Chess(m[4] + ' 0 1'), js = m[5].split('|')[0].split(' ');
      if (js.length % 2) throw new Error('impar');
      for (const u of js) { const r = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!r) throw new Error('ilegal ' + u); }
      if (ch.isCheckmate()) mates++;
    } catch (e) { mal++; if (mal < 15) console.log(f, m[2], e.message); }
  }
}
console.log('problemas', n, 'distintos', ids.size, 'con fallo', mal, 'acaban en mate', mates);

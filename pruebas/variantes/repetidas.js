// Jugadas repetidas en un libro (V99): una sola jugada, con todas las variantes y todos los textos en su orden. Sin pantalla.
// NODE_PATH con chess.js (o lib/chess.js) y: node pruebas/variantes/repetidas.js
const Module = require('module'), fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..', '..');
const caja = {}; new Function('window', fs.readFileSync(path.join(raiz, 'lib/chess.js'), 'utf8') + '\n;window.ChessLib = ChessLib;')(caja);
const antes = Module._load; Module._load = function (n) { return n === 'chess.js' ? caja.ChessLib : antes.apply(this, arguments); };
const N = require(path.join(raiz, 'nucleo.js'));
let mal = 0; const ok = (que, a, b) => { const bien = JSON.stringify(a) === JSON.stringify(b); if (!bien) mal++; console.log((bien ? 'BIEN  ' : 'MAL   ') + que + (bien ? '' : '\n   sale  ' + JSON.stringify(a) + '\n   debía ' + JSON.stringify(b))); };
const leer = (t) => N.leerPGN('[Event "x"]\n\n' + t + ' *');
const ir = (l, c) => c.split(' ').filter(Boolean).reduce((n, s) => n.hijos.find((h) => h.san === s), l.arbol.raiz);
const de = (l, c) => { const n = ir(l, c); return [n.antes || '', n.coment, n.hijos.map((h) => h.san).join(' ')]; };

let l = leer('1. e4 {La idea de este curso es una.} e5 (1... c5 {Uno.} 2. Nf3) (1... c5 {Dos.} 2. Nc3) (1... c5 {Tres.} 2. d4)');
ok('textos de detrás, en orden y en párrafos', de(l, 'e4 c5'), ['', 'Uno.\nDos.\nTres.', 'Nf3 Nc3 d4']);
ok('una sola jugada', de(l, 'e4')[2], 'e5 c5');
l = leer('1. e4 e5 ({Delante uno.} 1... c5 {Uno.} 2. Nf3) ({Delante dos.} 1... c5 {Dos.} 2. Nc3) ({Delante tres.} 1... c5 2. d4)');
ok('cada texto de delante, con el de detrás de su copia', de(l, 'e4 c5'), ['Delante uno.', 'Uno.\nDelante dos. Dos.\nDelante tres.', 'Nf3 Nc3 d4']);
l = leer('1. e4 {Primera explicación.} ({Toda la premisa de} 1. e4 c6 {se basa en la lógica de siempre.}) ({Me gusta} 1. e4 {, por su sencillez.}) 1... e5');
ok('la frase partida viaja con su continuación', [de(l, 'e4'), de(l, 'e4 c6')], [['', 'Primera explicación.\nMe gusta 1.e4, por su sencillez.', 'c6 e5'], ['Toda la premisa de 1.e4', 'se basa en la lógica de siempre.', '']]);
l = leer('1. e4 {Texto entero. Las negras responden} e5 {y ya está.} (1... c5) 2. Nf3 (2. Nf3 {Otro texto.} Nc6) Nf6');
ok('sin segundo texto no se toca nada', de(l, 'e4'), ['', 'Texto entero. Las negras responden', 'e5 c5']);
l = leer('1. e4 e5 (1... c5 {Primera frase. Ahora sigue} 2. Nf3 {con fuerza.}) (1... c5 {Otro texto.} 2. Nc3)');
ok('los párrafos nuevos no parten la frase que ya había', [de(l, 'e4 c5'), de(l, 'e4 c5 Nf3')], [['', 'Primera frase.\nOtro texto.', 'Nf3 Nc3'], ['Ahora sigue', 'con fuerza.', '']]);
l = leer('1. e4 e5 (1... c5 {Uno.}) (1... c5 {Uno.} 2. Nc3) ({Solo un texto, sin jugadas.})');
ok('el mismo texto no se repite; una variante sin jugadas conserva el suyo', [de(l, 'e4 c5'), de(l, 'e4 e5')], [['', 'Uno.', 'Nc3'], ['', 'Solo un texto, sin jugadas.', '']]);
l = leer('1. -- {A.} (1. -- {B.}) (1. -- {C.})'); ok('jugadas nulas de Everyman', ir(l, '--').coment, 'A.\nB.\nC.');
l = leer('1. e4 {tras Eva cuatro y César cinco} e5 {.} (1... e5 {Uno.}) ({La mejor es} 1... e5 {, sin duda.})');
ok('en un libro en fonético, la jugada escrita también', ir(l, 'e4 e5').coment.split('\n').pop(), 'La mejor es 1 Eva cinco, sin duda.');
l = leer('1. e4 e5 ({[%cal Ge2e4] A.} 1... c5 {[%csl Rc5] Uno.}) ({[%cal Gd2d4] B.} 1... c5 $1 {Dos.})');
ok('flechas y valoraciones de todas las copias', [ir(l, 'e4 c5').grafAntes, ir(l, 'e4 c5').graf, ir(l, 'e4 c5').nags], ['[%cal Ge2e4] [%cal Gd2d4]', '[%csl Rc5]', [1]]);
l = leer('1. e4 e5 ({Delante uno.} 1... c5 {Uno.} 2. Nf3) ({Delante dos.} 1... c5 {Dos.} 2. Nc3)');
const pgn = N.escribirPGN(l.arbol, l.tags, { mios: true }), v = N.leerPGN(pgn);
ok('guardar y volver a abrir conserva textos y párrafos', de(v, 'e4 c5'), de(l, 'e4 c5')); ok('sin saltos raros en el archivo', /\{[^}]*\n[^}]*\}/.test(pgn), false);
console.log(mal ? mal + ' FALLOS' : 'TODO BIEN'); process.exit(mal ? 1 : 0);

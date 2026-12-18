// Prueba sin pantalla de dictado.js: textos dictados o escritos -> jugadas. Uso: node pruebas/dictado/prueba_entender.js
const fs = require('fs'), vm = require('vm'), path = require('path');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../lib/chess.js'), 'utf8') + ';globalThis.ChessLib=ChessLib;');
const D = require('../../dictado.js'), N = require('../../nucleo.js');
const INI = N.FEN_INICIAL;
let bien = 0, mal = 0;
function san(fen, texto, op) { const r = D.entender(fen, texto, op); return { s: r.jugadas.map((x) => x.jugada.san).join(' '), r }; }
function caso(nombre, fen, texto, espera, op) {
  const { s, r } = san(fen, texto, op);
  if (s === espera) bien++; else { mal++; console.log('MAL  ' + nombre + ': «' + texto + '» -> «' + s + '», se esperaba «' + espera + '»', r.duda, r.sobra); }
  return r;
}
function fenTras(jugadas) { const c = new N.Chess(); for (const j of jugadas.split(' ').filter(Boolean)) c.move(j); return c.fen(); }

// Fonético, de una en una y en ráfaga
caso('peón', INI, 'Eva cuatro', 'e4');
caso('ráfaga de Daniel', INI, 'Eva cuatro, César cinco, caballo César tres, caballo César seis, Félix cuatro, Gustavo seis, caballo Félix tres, alfil Gustavo siete, alfil Bela cinco, caballo David cuatro, enroque corto', 'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bb5 Nd4 O-O');
caso('con cifras', INI, 'Eva 4 César 5 caballo Félix 3', 'e4 c5 Nf3');
caso('pegado', INI, 'E4 C5 caballo F3', 'e4 c5 Nf3');
caso('letras normales', INI, 'e cuatro, ce cinco, caballo efe tres, de seis', 'e4 c5 Nf3 d6');
caso('de cuatro', INI, 'de cuatro de cinco ce cuatro', 'd4 d5 c4');
caso('a cuatro', INI, 'a cuatro', 'a4');
caso('hache tres', INI, 'hache tres', 'h3');
// Mal oído
caso('vela', INI, 'vela cuatro', 'b4');
caso('bella', INI, 'bella tres', 'b3');
caso('feliz', INI, 'Feliz cuatro', 'f4');
caso('al fil', fenTras('e4 e5'), 'al fil César cuatro', 'Bc4');
caso('alfin', fenTras('e4 e5'), 'alfin César cuatro', 'Bc4');
caso('caballos', INI, 'caballos Félix tres', 'Nf3');
caso('cabayo', INI, 'cabayo Félix tres', 'Nf3');
caso('éctor', INI, 'éctor cuatro', 'h4');
caso('sésar', INI, 'sésar cuatro', 'c4');
// Como lo escribe el dictado de un teléfono
caso('eba', INI, 'eba cuatro', 'e4');
caso('Eva4 pegado', INI, 'Eva4 César5 caballo F3', 'e4 c5 Nf3');
caso('cabello', INI, 'cabello Félix tres', 'Nf3');
caso('cesa', INI, 'cesa cuatro', 'c4');
caso('al filo', fenTras('e4 e5'), 'al filo César cuatro', 'Bc4');
caso('el fil', fenTras('e4 e5'), 'el fil César cuatro', 'Bc4');
caso('rei', fenTras('e4 e5'), 'rei Eva dos', 'Ke2');
caso('el roque', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'el roque corto', 'O-O');
caso('en rock largo', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'en rock largo', 'O-O-O');
caso('enrroque', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'enrroque corto', 'O-O');
caso('mayúsculas del teléfono', INI, 'E4. C5. Caballo F3. D6. D4.', 'e4 c5 Nf3 d6 d4');
caso('con puntos y comas', INI, 'Eva cuatro. César cinco, caballo Félix tres.', 'e4 c5 Nf3');
caso('Alfil C4', fenTras('e4 e5'), 'Alfil C4', 'Bc4');
caso('Dama H5', fenTras('e4 e5'), 'Dama H5', 'Qh5');
caso('Torre A3', fenTras('a4 a5'), 'Torre A3', 'Ra3');
caso('Cf3 no se separa', INI, 'Cf3', 'Nf3');
// Una palabra rara delante de un peón: no se apunta el peón (podía ser la pieza)
{ const r = caso('rara + peón', fenTras('e4 e5'), 'alfombra César cuatro', ''); if (!r.duda) { mal++; console.log('MAL  falta la duda'); } else bien++; }
caso('rara + pieza', INI, 'pues caballo Félix tres', 'Nf3');
// Capturas
const esc = fenTras('e4 d5');
caso('peón toma', esc, 'Eva por David cinco', 'exd5');
caso('peón toma corto', esc, 'Eva por David', 'exd5');
caso('peón toma notación', esc, 'exd5', 'exd5');
caso('peón toma notación sin x', esc, 'ed5', 'exd5');
caso('pieza toma', fenTras('e4 d5 exd5'), 'dama por David cinco', 'Qxd5');
caso('toma sin decir por', fenTras('e4 d5 exd5'), 'dama David cinco', 'Qxd5');
caso('por sin captura', INI, 'caballo por Félix tres', '');
// De dónde sale
const dosCab = fenTras('Nf3 Nf6 d3 d6');   // caballos en b1 y f3: los dos van a d2
caso('ambigua', dosCab, 'caballo David dos', '');
caso('de columna', dosCab, 'caballo de Bela a David dos', 'Nbd2');
caso('de columna sin a', dosCab, 'caballo Bela David dos', 'Nbd2');
caso('de casilla', dosCab, 'caballo Bela uno a David dos', 'Nbd2');
caso('de Félix', dosCab, 'caballo de Félix a David dos', 'Nfd2');
caso('notación Cbd2', dosCab, 'Cbd2', 'Nbd2');
const torres = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
const dosTorres = '4k3/8/8/8/8/8/4K3/R6R w - - 0 1';
caso('torre de Ana', dosTorres, 'torre de Ana a David uno', 'Rad1');
caso('torre de Héctor', dosTorres, 'torre Héctor David uno', 'Rhd1');
caso('torre a David uno ambigua', dosTorres, 'torre a David uno', '');
caso('torre a Ana tres (columna a)', dosTorres, 'torre a tres', 'Ra3');
caso('Tad1', dosTorres, 'Tad1', 'Rad1');
caso('enroque largo', torres, 'enroque largo', 'O-O-O');
caso('enroque corto', torres, 'enroque corto', 'O-O');
caso('enroque a secas, dos posibles', torres, 'enroque', '');
caso('O-O-O', torres, 'O-O-O', 'O-O-O');
caso('0-0', torres, '0-0', 'O-O');
caso('en roque', torres, 'en roque corto', 'O-O');
const filas = '4k3/8/8/R7/8/8/8/R3K3 w - - 0 1';
caso('fila', filas, 'torre de la fila uno a Ana tres', 'R1a3');
caso('fila cinco', filas, 'torre de la fila cinco a Ana tres', 'R5a3');
caso('T5a3', filas, 'T5a3', 'R5a3');
// Coronación
const cor = '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1';
caso('corona dama', cor, 'Eva ocho corona dama', 'e8=Q');
caso('corona caballo', cor, 'Eva ocho, corona caballo', 'e8=N+');
caso('pieza a secas', cor, 'Eva ocho torre', 'e8=R');
caso('sin pieza: dama', cor, 'Eva ocho', 'e8=Q');
caso('e8=D', cor, 'e8=D', 'e8=Q');
{ const r = D.entender(cor, 'Eva ocho'); if (r.jugadas[0] && r.jugadas[0].lenta) bien++; else { mal++; console.log('MAL  coronar sin pieza debe ser lenta'); } }
// Al paso
caso('al paso', fenTras('e4 a6 e5 d5'), 'Eva por David seis al paso', 'exd6');
// Jaque y mate dichos
caso('mate del pastor', fenTras('e4 e5 Bc4 Nc6 Qh5 Nf6'), 'dama por Félix siete jaque mate', 'Qxf7#');
// Notación escrita
caso('escrita', INI, '1. e4 c5 2. Cf3 d6 3. d4 cxd4 4. Cxd4 Cf6 5. Cc3 a6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6');
caso('escrita pegada', INI, '1.e4 e5 2.Cf3 Cc6 3.Ab5 a6', 'e4 e5 Nf3 Nc6 Bb5 a6');
caso('cd4 ambigua: peón', fenTras('e4 c5 Nf3 d6 d4'), 'cd4', 'cxd4');
caso('cd4 ambigua: caballo', fenTras('e4 c5 Nf3 d6 d4 cxd4'), 'cd4', 'Nxd4');
caso('minúsculas', INI, 'e4 e5 cf3 cc6 ab5', 'e4 e5 Nf3 Nc6 Bb5');
caso('MAYÚSCULAS', INI, 'E4 E5 CF3 CC6 AB5', 'e4 e5 Nf3 Nc6 Bb5');
// Eco del lector dentro del mismo texto: lo ilegal se salta y se sigue
caso('eco en medio', INI, 'Eva cuatro 1 Eva cuatro César cinco', 'e4 c5');
caso('eco con negras', INI, 'Eva cuatro uno negras Eva cuatro César cinco 2 caballo Félix tres', 'e4 c5 Nf3');
// Texto que crece: se sigue desde la ficha en la que se quedó
{ const a = D.entender(INI, 'Eva cuatro'); const b = D.entender(fenTras('e4'), 'Eva cuatro César cinco', { desde: a.jugadas[0].fin }); if (b.jugadas.map((x) => x.jugada.san).join(' ') === 'c5') bien++; else { mal++; console.log('MAL  texto que crece', b); } }
// Órdenes
for (const [t, o] of [['atrás', 'atras'], ['borrar', 'borrar'], ['Borra.', 'borrar'], ['volver', 'atras']]) { const r = D.entender(INI, t); if (r.orden === o && !r.jugadas.length) bien++; else { mal++; console.log('MAL  orden', t, r); } }
{ const r = D.entender(INI, 'Eva cuatro atrás'); if (!r.orden && r.jugadas.length === 1) bien++; else { mal++; console.log('MAL  orden mezclada con jugada', r); } }
// Nada que entender
caso('charla', INI, 'hola qué tal estás', '');
caso('ilegal', INI, 'Eva cinco', '');
caso('ilegal pieza', INI, 'alfil César cuatro', '');

// Partidas enteras: se dicta cada jugada tal como la dice la aplicación (fonético y normal) y tiene que salir la misma. De una en una y en ráfagas de 6.
// Partidas al azar (siempre las mismas): salen jugadas de todo tipo, con dos piezas iguales que van a la misma casilla, coronaciones, al paso y enroques.
function azarDe(semilla) { let a = semilla >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PARTIDAS = [];
for (let k = 0; k < 40; k++) { const az = azarDe(100 + k), c = new N.Chess(), l = []; while (!c.isGameOver() && l.length < 160) { const ms = c.moves(); const m = ms[Math.floor(az() * ms.length)]; c.move(m); l.push(m); } PARTIDAS.push(l.join(' ')); }
PARTIDAS.push('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6 cxb5 axb5 Nc3 Bb7 Bg5 b4 Nb1 h6 Bh4 c5 dxe5 Nxe4 Bxe7 Qxe7 exd6 Qf6 Nbd2 Nxd6 Nc4 Nxc4 Bxc4 Nb6 Ne5 Rae8 Bxf7+ Rxf7 Nxf7 Rxe1+ Qxe1 Kxf7');
for (const fon of [true, false]) for (const pgn of PARTIDAS) {
  const sans = pgn.split(' ');
  // de una en una
  let c = new N.Chess(), fallos = 0;
  for (const s of sans) {
    const fen = c.fen(), m = new N.Chess(fen).move(s), dicho = N.decirJugada(m, fon), r = D.entender(fen, dicho);
    if (r.jugadas.length !== 1 || r.jugadas[0].jugada.san !== m.san) { fallos++; console.log('MAL  ' + (fon ? 'fonético' : 'normal') + ' «' + dicho + '» (' + s + ') -> ' + r.jugadas.map((x) => x.jugada.san).join(' ') + ' ' + r.duda); }
    c.move(s);
  }
  // en ráfagas de seis
  c = new N.Chess();
  for (let i = 0; i < sans.length; i += 6) {
    const fen = c.fen(), trozo = sans.slice(i, i + 6), dichos = [];
    for (const s of trozo) { dichos.push(N.decirJugada(new N.Chess(c.fen()).move(s), fon)); c.move(s); }
    const r = D.entender(fen, dichos.join(' '));
    const sale = r.jugadas.map((x) => x.jugada.san.replace(/[+#]/g, '')).join(' '), debe = trozo.map((s) => s.replace(/[+#]/g, '')).join(' ');
    if (sale !== debe) { fallos++; console.log('MAL  ráfaga ' + (fon ? 'fonética' : 'normal') + ' «' + dichos.join(' ') + '» -> ' + sale); }
  }
  if (fallos) mal += fallos; else bien++;
}
console.log(bien + ' correctas, ' + mal + ' fallidas'); process.exit(mal ? 1 : 0);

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
for (const [t, o] of [['atrás', 'atras'], ['borrar', 'borrar'], ['Borra.', 'borrar'], ['volver atrás', 'atras'], ['borrar la jugada', 'borrar'], ['volver', null], ['volver la jugada', null]]) { const r = D.entender(INI, t); if (r.orden === o && !r.jugadas.length) bien++; else { mal++; console.log('MAL  orden', t, r); } }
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

// ----- Reconocedor propio (versión 33): frases a medias, limpieza, gramática, repaso -----
const vale = (c, t) => { if (c) bien++; else { mal++; console.log('MAL  ' + t); } };
const oye = (fen, t, sin, modo) => { const r = D.oir(fen, t, 'es', sin, modo || 'fonetico'); return { s: r.jugadas.map((x) => x.san).join(' '), p: r.pendiente, a: r.aviso, o: r.orden }; };
{
  let r = oye(INI, 'eva cuatro'); vale(r.s === 'e4' && !r.p && !r.a, 'oir: jugada entera');
  r = oye(INI, 'caballo'); vale(!r.s && r.p && r.p.texto === 'caballo' && !r.p.lenta && !r.a, 'oir: media jugada espera');
  r = oye(INI, 'caballo félix tres'); vale(r.s === 'Nf3', 'oir: las dos mitades juntas');
  r = oye(INI, 'eva cuatro caballo'); vale(r.s === 'e4' && r.p && r.p.texto === 'caballo', 'oir: jugada y media');
  r = oye(INI, 'caballo félix siete'); vale(!r.s && !r.p && /No he entendido «caballo felix siete»/.test(r.a), 'oir: jugada imposible, aviso ya: ' + r.a);
  r = oye(INI, '[unk] eva cuatro'); vale(!r.s && /No te he entendido bien/.test(r.a), 'oir: ruido pegado a un peón: ' + r.a);
  r = oye(INI, '[unk] caballo félix tres'); vale(r.s === 'Nf3', 'oir: ruido delante de una pieza');
  r = oye(INI, 'a cuatro'); vale(!r.s, 'oir: en fonético «a cuatro» no es Ana cuatro: ' + r.s);
  r = oye(INI, 'a cuatro', false, 'normal'); vale(r.s === 'a4', 'oir: con letras «a cuatro» sí');
  r = oye(INI, 'caballo de bela a césar tres'); vale(r.s === 'Nc3', 'oir: de… a… en fonético: ' + r.s);
  const DOS = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  r = oye(DOS, 'enroque'); vale(!r.s && r.p && /di cuál/.test(r.p.aviso), 'oir: enroque sin lado espera');
  r = oye(DOS, 'enroque largo'); vale(r.s === 'O-O-O', 'oir: enroque largo');
  const COR = '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1';
  r = oye(COR, 'eva ocho'); vale(!r.s && r.p && r.p.lenta && r.p.texto === 'eva ocho', 'oir: coronación espera la pieza');
  r = oye(COR, 'eva ocho', true); vale(/^e8=Q/.test(r.s), 'oir: coronación sin espera: dama');
  r = oye(COR, 'eva ocho caballo'); vale(/^e8=N/.test(r.s), 'oir: coronación con pieza');
  // De viva voz, lo que no se entiende corta la frase: las jugadas de detrás ya no se apuntan
  r = oye(INI, 'eva cuatro torre ana ocho eva cinco'); vale(r.s === 'e4' && /torre ana ocho eva cinco/.test(r.a), 'oir: corta en lo que no entiende: ' + r.s + ' / ' + r.a);
  r = oye(INI, 'eva cuatro eva cinco [unk] caballo félix tres'); vale(r.s === 'e4 e5' && /caballo felix tres/.test(r.a), 'oir: corta en el ruido de en medio: ' + r.s);
  const P11 = 'r2q1rk1/1p1nbppp/p2pbn2/4p3/4P1P1/1NN1BP2/PPPQ3P/2KR1B1R b - - 0 11';
  r = oye(P11, 'vela cinco gustavo cinco'); vale(r.s === 'b5 g5', 'oir: «vela» es Bela: ' + r.s);
  r = oye(P11, 'dama cinco gustavo cinco'); vale(!r.s, 'oir: una jugada mal oída no deja apuntar la siguiente a quien no le toca: ' + r.s);
  r = oye(P11, 'bela cinco gustavo cinco bela cuatro'); vale(r.s === 'b5 g5 b4', 'oir: tres seguidas');
  r = oye(P11, 'de la cinco gustavo cinco de la cuatro'); vale(r.s === 'b5 g5 b4', 'oir: «de la cinco» es «Bela cinco»: ' + r.s);
  r = oye(INI, 'caballo de la fila uno a césar tres'); vale(!r.s || r.s === 'Nc3', 'oir: «de la fila» sigue siendo la fila');
  // Números de jugada leídos de la planilla
  r = oye(INI, 'uno eva cuatro eva cinco dos caballo félix tres'); vale(r.s === 'e4 e5 Nf3', 'oir: con números de jugada: ' + r.s);
  r = oye(P11, 'once bela cinco doce gustavo cinco'); vale(r.s === 'b5 g5', 'oir: números de jugada altos: ' + r.s);
  r = oye(INI, 'treinta y uno eva cuatro'); vale(r.s === 'e4', 'oir: «treinta y uno» delante');
  r = oye(INI, 'volver atrás'); vale(r.o === 'atras', 'oir: volver atrás'); r = oye(INI, 'borrar la jugada'); vale(r.o === 'borrar', 'oir: borrar la jugada');
  // limpiar: charla, ruidos y palabras poco seguras
  const P = (t) => { let x = 0; return t.split(' ').map((w) => { const m = /^(.*?)\((.*)\)$/.exec(w), sep = /^_/.test(w) ? 1 : 0; x += 0.4 + sep; return { word: (m ? m[1] : w).replace(/^_/, ''), conf: m ? +m[2] : 1, start: x, end: x + 0.38 }; }); };
  const lim = (t) => D.limpiar('', P(t), null, 'es', 'fonetico');
  vale(lim('eva cuatro') === 'eva cuatro', 'limpiar: jugada');
  vale(lim('bueno pues eva cuatro') === '', 'limpiar: dos palabras ajenas, no cuenta');
  vale(lim('espera un momento que me llaman') === '', 'limpiar: charla');
  vale(lim('vale torre por david siete') === '[unk] torre por david siete', 'limpiar: una palabra ajena pegada queda como ruido: ' + lim('vale torre por david siete'));
  vale(lim('vale _torre por david siete') === 'torre por david siete', 'limpiar: una palabra ajena suelta se quita');
  vale(lim('trece torre por david siete') === 'trece torre por david siete' && lim('trece') === '' && lim('treinta y uno') !== '' && lim('trece vale veinte') === '', 'limpiar: los números de jugada pasan, pero solos no son nada');
  vale(lim('eva cuatro(0.3)') === 'eva', 'limpiar: palabra poco segura');
  vale(lim('[unk]') === '' && lim('vale') === '', 'limpiar: solo ruido');
  // gramática: frases con forma de jugada, sin letras en fonético, con relleno que no se parece a las órdenes
  const gf = D.gramatica('es', 'fonetico'), gn = D.gramatica('es', 'normal');
  vale(gf.includes('caballo félix tres') && gf.includes('eva por david') && gf.includes('enroque largo') && gf.includes('volver atrás') && gf.includes('eva ocho corona dama'), 'gramática: frases de jugada');
  vale(!gf.includes('e cuatro') && !gf.includes('caballo efe tres') && gn.includes('caballo efe tres') && !gn.includes('caballo félix tres'), 'gramática: cada lenguaje por su lado');
  vale(gf.includes('trece') && gf.includes('catorce') && gf.includes('espera') && !gf.includes('detrás') && !gf.includes('caballos') && !gn.includes('que') && !gn.includes('se'), 'gramática: relleno podado');
  // frases legales: cada jugada legal tiene frase y cada frase se entiende como su jugada
  let malas = 0, total = 0;
  for (let k = 0; k < 6; k++) { const az = azarDe(900 + k), c = new N.Chess(); let n = 0; while (!c.isGameOver() && n < 90) { const fen = c.fen(); if (n % 6 === 0) for (const modo of ['fonetico', 'normal']) { const vistas = new Set(); for (const f of D.frasesLegales(fen, 'es', modo)) { total++; const x = D.oir(fen, f, 'es', true, modo); if (x.jugadas.length !== 1 || x.aviso) malas++; else vistas.add(x.jugadas[0].san); } for (const m of new N.Chess(fen).moves()) if (!vistas.has(m)) malas++; } const ms = c.moves(); c.move(ms[Math.floor(az() * ms.length)]); n++; } }
  vale(malas === 0 && total > 3000, 'frases legales: ' + malas + ' fallos en ' + total + ' frases');
  // repaso: solo vale si no contradice lo oído claro
  const j = (san) => new N.Chess(INI).move(san);
  vale(D.casaElRepaso(P('cuatro'), P('eva cuatro'), 'es', null, j('e4')), 'repaso: añade la palabra que faltaba');
  vale(!D.casaElRepaso(P('caballo félix seis'), P('caballo félix tres'), 'es', null, j('Nf3')), 'repaso: no cambia un número claro');
  vale(D.casaElRepaso(P('caballo félix seis(0.4)'), P('caballo félix tres'), 'es', null, j('Nf3')), 'repaso: cambia un número dudoso');
  vale(!D.casaElRepaso(P('cuatro'), P('eva(0.4) cuatro'), 'es', null, j('e4')), 'repaso: no vale si él tampoco está seguro');
  vale(!D.casaElRepaso(P('caballo por félix tres'), P('caballo félix tres'), 'es', null, j('Nf3')), 'repaso: «por» claro pide captura');
}
console.log(bien + ' correctas, ' + mal + ' fallidas'); process.exit(mal ? 1 : 0);

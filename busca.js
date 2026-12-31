// Buscar una posición en las bases del usuario (V95; Daniel, 25/12/2026). Corre aparte, en un trabajador (Worker), para que la pantalla no se quede parada; solo LEE el almacén.
// Una partida tiene la posición si aparece en la línea principal o en cualquier subvariante, llegue por el orden de jugadas que llegue: mismas piezas en las mismas casillas y
// el mismo bando para jugar. Los enroques que queden y la captura al paso no cuentan: muchas posiciones pegadas o colocadas a mano no los traen bien.
//
// Cómo es rápido con bases grandes: las jugadas se siguen aquí con un tablero mínimo (nucleo.js comprueba cada jugada con todas las reglas y es unas cien veces más lento), y una línea
// se deja en cuanto ya no puede llegar a la posición (le faltan piezas o peones que la posición tiene: ni las piezas ni los peones vuelven). Si en una partida hay algo que este tablero
// mínimo no entiende a la primera, esa partida se lee entera con nucleo.js: lo encontrado es siempre lo mismo que se ve al abrirla.
(function (root) {
  'use strict';
  const enTrabajador = typeof window === 'undefined' && typeof importScripts === 'function';
  if (enTrabajador) { const v = root.location.search; importScripts('lib/chess.js' + v, 'nucleo.js' + v, 'eco.js' + v); }
  const N = root.Nucleo || require('./nucleo.js');

  // ---------- Tablero mínimo ----------
  // Casillas 0 (a1) a 63 (h8). Piezas: 1 peón, 2 caballo, 3 alfil, 4 torre, 5 dama, 6 rey; las negras, con 8 más.
  const TIPO = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
  // Dos números de 32 bits por pieza y casilla, siempre los mismos: identifican la posición (y son la clave de la tabla de códigos ECO, eco.js).
  const Z1 = new Int32Array(1024), Z2 = new Int32Array(1024);
  { let s = 0x2545F491; const azar = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s | 0; }; for (let i = 0; i < 1024; i++) { Z1[i] = azar(); Z2[i] = azar(); } }
  const NEGRAS1 = 0x5bd1e995 | 0, NEGRAS2 = 0x1b873593 | 0;
  const SALTOS = [], VECINAS = [], RAYOS = [];
  for (let c = 0; c < 64; c++) {
    const x = c & 7, y = c >> 3, van = (ds) => ds.map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && a < 8 && b >= 0 && b < 8).map(([a, b]) => b * 8 + a);
    SALTOS.push(van([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]));
    VECINAS.push(van([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]));
    // Primero los cuatro rectos y luego los cuatro diagonales.
    RAYOS.push([[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => { const l = []; let i = x + a, j = y + b; while (i >= 0 && i < 8 && j >= 0 && j < 8) { l.push(j * 8 + i); i += a; j += b; } return l; }));
  }
  // Lo que acompaña al tablero: turno (0 blancas, 8 negras), enroques (1 K, 2 Q, 4 k, 8 q), casilla al paso, los dos números, dónde están los reyes, cuántas piezas y peones tiene cada bando y si la línea está muerta.
  const TURNO = 0, ENR = 1, PASO = 2, H1 = 3, H2 = 4, REYB = 5, REYN = 6, PB = 7, PN = 8, NB = 9, NN = 10, MUERTA = 11, DATOS = 12;
  const nuevo = () => ({ t: new Int8Array(64), d: new Int32Array(DATOS) });
  const copiar = (de, a) => { a.t.set(de.t); a.d.set(de.d); };

  /** Un FEN en el tablero mínimo. null si no es una posición corriente (entonces decide nucleo.js). */
  function deFen(fen) {
    const p = String(fen).trim().split(/\s+/), filas = (p[0] || '').split('/'), T = nuevo(), t = T.t, d = T.d; if (filas.length !== 8) return null;
    d[REYB] = d[REYN] = -1;
    for (let f = 0; f < 8; f++) {
      let c = 0;
      for (const ch of filas[f]) {
        if (ch >= '1' && ch <= '8') { c += +ch; continue; }
        const tipo = TIPO[ch.toLowerCase()]; if (!tipo || c > 7) return null;
        const neg = ch === ch.toLowerCase(), cas = (7 - f) * 8 + c; t[cas] = tipo + (neg ? 8 : 0);
        if (tipo === 6) { if (d[neg ? REYN : REYB] >= 0) return null; d[neg ? REYN : REYB] = cas; }
        if (tipo === 1) { if (f === 0 || f === 7) return null; d[neg ? PN : PB]++; }
        d[neg ? NN : NB]++; c++;
      }
      if (c !== 8) return null;
    }
    if (d[REYB] < 0 || d[REYN] < 0 || !/^[wb]$/.test(p[1] || '')) return null;
    d[TURNO] = p[1] === 'b' ? 8 : 0;
    for (const e of p[2] || '-') d[ENR] |= { K: 1, Q: 2, k: 4, q: 8 }[e] || 0;
    d[PASO] = (d[TURNO] ? /^[a-h]3$/ : /^[a-h]6$/).test(p[3] || '') ? 'abcdefgh'.indexOf(p[3][0]) + 8 * (p[3][1] - 1) : -1;
    if (d[PASO] >= 0 && (t[d[PASO]] || t[d[PASO] + (d[TURNO] ? 8 : -8)] !== (d[TURNO] ? 1 : 9))) d[PASO] = -1;
    for (let c = 0; c < 64; c++) if (t[c]) { d[H1] ^= Z1[t[c] * 64 + c]; d[H2] ^= Z2[t[c] * 64 + c]; }
    if (d[TURNO]) { d[H1] ^= NEGRAS1; d[H2] ^= NEGRAS2; }
    return T;
  }
  /** ¿Está atacada una casilla por el bando «de» (0 o 8)? */
  function atacada(t, c, de) {
    let l = SALTOS[c]; for (let i = 0; i < l.length; i++) if (t[l[i]] === 2 + de) return true;
    l = VECINAS[c]; for (let i = 0; i < l.length; i++) if (t[l[i]] === 6 + de) return true;
    // Un peón blanco ataca hacia arriba: desde c se mira hacia abajo; uno negro, al revés.
    const x = c & 7, a = de ? c + 8 : c - 8; if (a >= 0 && a < 64) { if (x > 0 && t[a - 1] === 1 + de) return true; if (x < 7 && t[a + 1] === 1 + de) return true; }
    const r = RAYOS[c];
    for (let k = 0; k < 8; k++) { const lin = r[k], otra = (k < 4 ? 4 : 3) + de; for (let i = 0; i < lin.length; i++) { const p = t[lin[i]]; if (!p) continue; if (p === otra || p === 5 + de) return true; break; } }
    return false;
  }
  const QUITA = new Int8Array(64); QUITA[0] = 2; QUITA[7] = 1; QUITA[4] = 3; QUITA[56] = 8; QUITA[63] = 4; QUITA[60] = 12;
  /** Mueve sin preguntar. Devuelve false (y lo deja como estaba) si el propio rey queda en jaque. */
  function mover(T, de, a, corona) {
    const t = T.t, d = T.d, yo = d[TURNO], p = t[de], tipo = p & 7; let cap = t[a], casCap = a;
    if (tipo === 1 && a === d[PASO] && !cap && (de & 7) !== (a & 7)) { casCap = a + (yo ? 8 : -8); cap = t[casCap]; }
    const q = corona ? corona + yo : p;
    if (cap) t[casCap] = 0; t[de] = 0; t[a] = q;
    const rey = yo ? REYN : REYB; if (tipo === 6) d[rey] = a;
    if (atacada(t, d[rey], yo ^ 8)) { t[a] = 0; t[de] = p; if (cap) t[casCap] = cap; if (tipo === 6) d[rey] = de; return false; }
    let h1 = d[H1] ^ Z1[p * 64 + de] ^ Z1[q * 64 + a] ^ NEGRAS1, h2 = d[H2] ^ Z2[p * 64 + de] ^ Z2[q * 64 + a] ^ NEGRAS2;
    if (cap) { h1 ^= Z1[cap * 64 + casCap]; h2 ^= Z2[cap * 64 + casCap]; d[yo ? NB : NN]--; if ((cap & 7) === 1) d[yo ? PB : PN]--; }
    if (corona) d[yo ? PN : PB]--;
    d[H1] = h1; d[H2] = h2; d[ENR] &= ~(QUITA[de] | QUITA[a]);
    d[PASO] = tipo === 1 && (a - de === 16 || de - a === 16) ? (a + de) >> 1 : -1; d[TURNO] = yo ^ 8;
    return true;
  }
  function enrocar(T, largo) {
    const t = T.t, d = T.d, yo = d[TURNO], f = yo ? 56 : 0, otro = yo ^ 8;
    if (!(d[ENR] & ((largo ? 2 : 1) << (yo ? 2 : 0))) || t[f + 4] !== 6 + yo || t[f + (largo ? 0 : 7)] !== 4 + yo) return false;
    if (largo ? t[f + 1] || t[f + 2] || t[f + 3] : t[f + 5] || t[f + 6]) return false;
    const pasa = f + (largo ? 3 : 5), llega = f + (largo ? 2 : 6), torre = f + (largo ? 0 : 7);
    if (atacada(t, f + 4, otro) || atacada(t, pasa, otro) || atacada(t, llega, otro)) return false;
    t[f + 4] = 0; t[torre] = 0; t[llega] = 6 + yo; t[pasa] = 4 + yo; d[yo ? REYN : REYB] = llega;
    const k = (6 + yo) * 64, r = (4 + yo) * 64;
    d[H1] ^= Z1[k + f + 4] ^ Z1[k + llega] ^ Z1[r + torre] ^ Z1[r + pasa] ^ NEGRAS1; d[H2] ^= Z2[k + f + 4] ^ Z2[k + llega] ^ Z2[r + torre] ^ Z2[r + pasa] ^ NEGRAS2;
    d[ENR] &= yo ? 3 : 12; d[PASO] = -1; d[TURNO] = otro; return true;
  }
  const PIEZA = { 78: 2, 66: 3, 82: 4, 81: 5, 75: 6 }, CORONA = { Q: 5, R: 4, B: 3, N: 2 };
  /** Hace una jugada escrita como en un PGN. false: no la entiende o no es legal (decide nucleo.js). */
  function jugar(T, tok) {
    if (tok === '--') { const d = T.d, yo = d[TURNO]; if (atacada(T.t, d[yo ? REYN : REYB], yo ^ 8)) return false; d[TURNO] = yo ^ 8; d[PASO] = -1; d[H1] ^= NEGRAS1; d[H2] ^= NEGRAS2; return true; }
    let n = tok.length; while (n && (tok[n - 1] === '+' || tok[n - 1] === '#')) n--;
    if (tok.charCodeAt(0) === 79) { const s = tok.slice(0, n); return s === 'O-O' ? enrocar(T, false) : s === 'O-O-O' ? enrocar(T, true) : false; }
    const tipo = PIEZA[tok.charCodeAt(0)] || 1; let i = tipo === 1 ? 0 : 1, corona = 0;
    if (tipo === 1 && CORONA[tok[n - 1]]) { corona = CORONA[tok[n - 1]]; n--; if (tok[n - 1] === '=') n--; }
    const cx = tok.charCodeAt(n - 2) - 97, cy = tok.charCodeAt(n - 1) - 49; if (n - 2 < i || !(cx >= 0 && cx < 8 && cy >= 0 && cy < 8)) return false;
    let dx = -1, dy = -1;
    for (; i < n - 2; i++) { const k = tok.charCodeAt(i); if (k === 120) continue; if (k >= 97 && k <= 104 && dx < 0) dx = k - 97; else if (k >= 49 && k <= 56 && dy < 0) dy = k - 49; else return false; }
    const t = T.t, d = T.d, yo = d[TURNO], a = cy * 8 + cx, en = t[a]; if (en && (en & 8) === yo || (en & 7) === 6) return false;
    if (tipo === 1) {
      if (dy >= 0) return false;
      const paso = yo ? -8 : 8, ultima = yo ? 0 : 7; if ((cy === ultima) !== !!corona) return false;
      let de;
      if (dx >= 0 && dx !== cx) { if ((dx - cx !== 1 && cx - dx !== 1) || (!en && a !== d[PASO])) return false; de = a - paso + dx - cx; }
      else { if (en) return false; de = a - paso; if (de >= 0 && de < 64 && !t[de] && cy === (yo ? 4 : 3)) de -= paso; }
      return de >= 0 && de < 64 && t[de] === 1 + yo && mover(T, de, a, corona);
    }
    const p = tipo + yo, vale = (c) => t[c] === p && (dx < 0 || (c & 7) === dx) && (dy < 0 || c >> 3 === dy); let una = -1, dos = -1, mas = false;
    const mira = (c) => { if (vale(c)) { if (una < 0) una = c; else if (dos < 0) dos = c; else mas = true; } };
    if (tipo === 2) { const l = SALTOS[a]; for (let k = 0; k < l.length; k++) mira(l[k]); }
    else if (tipo === 6) { const l = VECINAS[a]; for (let k = 0; k < l.length; k++) mira(l[k]); }
    else { const r = RAYOS[a]; for (let k = tipo === 3 ? 4 : 0; k < (tipo === 4 ? 4 : 8); k++) { const lin = r[k]; for (let j = 0; j < lin.length; j++) if (t[lin[j]]) { mira(lin[j]); break; } } }
    if (una < 0 || mas) return false;
    if (dos < 0) return mover(T, una, a, 0);
    // Dos piezas que llegan: vale la única que no deja al rey en jaque. Si valen las dos, la jugada está mal escrita y decide nucleo.js.
    if (!mover(PRUEBA(T), dos, a, 0)) return mover(T, una, a, 0);
    if (!mover(PRUEBA(T), una, a, 0)) return mover(T, dos, a, 0);
    return false;
  }
  const sitio = nuevo(), PRUEBA = (T) => { copiar(T, sitio); return sitio; };

  // ---------- La posición que se busca ----------
  function objetivo(fen) {
    // Turno «x»: una posición de la que no se sabe quién juega (la que se está dictando). Vale con cualquiera de los dos.
    const p = String(fen).trim().split(/\s+/), ambos = p[1] === 'x'; if (ambos) p[1] = 'w';
    const T = deFen(p.join(' ')); if (!T) return null;
    const casa = []; for (let x = 0; x < 8; x++) { if (T.t[8 + x] === 1) casa.push(8 + x, 1); if (T.t[48 + x] === 9) casa.push(48 + x, 9); }
    return { T, h1: T.d[H1], h2: T.d[H2], casa, ambos, clave: p.slice(0, 2).join(' '), clave2: p[0] + (ambos ? ' b' : ' ' + p[1]) };
  }
  const es = (T, O) => { if ((T.d[H1] !== O.h1 || T.d[H2] !== O.h2) && !(O.ambos && T.d[H1] === (O.h1 ^ NEGRAS1) && T.d[H2] === (O.h2 ^ NEGRAS2))) return false; for (let c = 0; c < 64; c++) if (T.t[c] !== O.T.t[c]) return false; return true; };
  /** ¿Es ya imposible llegar a la posición desde aquí? Las piezas y los peones que faltan no vuelven, ni un peón regresa a su casilla de salida. */
  function perdida(T, O) {
    const d = T.d, o = O.T.d; if (d[NB] < o[NB] || d[NN] < o[NN] || d[PB] < o[PB] || d[PN] < o[PN]) return true;
    const c = O.casa, t = T.t; for (let i = 0; i < c.length; i += 2) if (t[c[i]] !== c[i + 1]) return true;
    return false;
  }

  const INICIAL = deFen(N.FEN_INICIAL), pilaT = [], pilaA = [];
  const SIGNOS = new Set(['=', '∞', '+=', '+/=', '⩲', '=+', '=/+', '⩱', '+/-', '±', '-/+', '∓', '+-', '-+']);
  const RESULTADO = /^(1-0|0-1|1\/2-1\/2|\*|½-½)$/, ADORNO = /^(e\.?p\.?|\+{1,2}|#)$/i;
  const suya = (fen, O) => { const k = fen.split(' ', 2).join(' '); return k === O.clave || k === O.clave2; };
  /** Con nucleo.js, tal como se vería al abrirla. */
  function despacio(pgn, O) { for (const n of N.leerPGN(pgn).arbol.porId.values()) if (suya(n.fen, O)) return true; return false; }
  /** Desde dentro de un paréntesis, dónde sigue el texto cuando se cierra. n si no se cierra. */
  function trasParentesis(pgn, i) {
    const n = pgn.length; let dentro = 1;
    while (i < n) {
      const q = pgn.charCodeAt(i);
      if (q === 123) { const f = pgn.indexOf('}', i); if (f < 0) return n; i = f + 1; continue; }
      if (q === 59) { const f = pgn.indexOf('\n', i); if (f < 0) return n; i = f + 1; continue; }
      i++; if (q === 40) dentro++; else if (q === 41 && !--dentro) return i;
    }
    return n;
  }
  const ETIQUETA = /^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/;
  /** ¿Está la posición en esta partida? Recorre el texto igual que nucleo.js leerPGN, sin guardar nada. */
  function enPartida(pgn, O) {
    const n = pgn.length; let i = 0, fen = '', conFen = true;
    for (;;) {
      while (i < n && pgn.charCodeAt(i) <= 32) i++;
      if (pgn.charCodeAt(i) !== 91) break;
      let fin = pgn.indexOf('\n', i); if (fin < 0) fin = n;
      const m = ETIQUETA.exec(pgn.slice(i, fin)); if (!m) return despacio(pgn, O);
      if (m[1] === 'FEN') fen = m[2]; else if (m[1] === 'SetUp' && m[2] === '0') conFen = false;
      i = fin + 1;
    }
    // Un tablero por cada paréntesis abierto: cómo está la línea ahora (T) y cómo estaba antes de su última jugada (A), que es de donde sale una variante.
    const nivel = (k) => { if (!pilaT[k]) { pilaT[k] = nuevo(); pilaA[k] = nuevo(); } };
    nivel(0); let hondo = 0, T = pilaT[0], A = pilaA[0], hay = false;
    if (fen && conFen) { const s = deFen(fen); if (!s || atacada(s.t, s.d[s.d[TURNO] ? REYB : REYN], s.d[TURNO])) return despacio(pgn, O); copiar(s, T); } else copiar(INICIAL, T);
    if (es(T, O)) return true;
    if (perdida(T, O)) return false;
    while (i < n) {
      const k = pgn.charCodeAt(i);
      if (k <= 32 || k === 160) { i++; continue; }
      if (k === 123) { const f = pgn.indexOf('}', i); if (f < 0) return false; i = f + 1; continue; }
      if (k === 59) { const f = pgn.indexOf('\n', i); if (f < 0) return false; i = f + 1; continue; }
      if (k === 40) {
        i++;
        if (!hay && hondo) return despacio(pgn, O);   // Una variante dentro de otra, antes de su primera jugada: rarísimo.
        if (!hay || A.d[MUERTA]) { i = trasParentesis(pgn, i); continue; }
        hondo++; nivel(hondo); copiar(A, pilaT[hondo]); T = pilaT[hondo]; A = pilaA[hondo]; hay = false; continue;
      }
      if (k === 41) { i++; if (hondo) { hondo--; T = pilaT[hondo]; A = pilaA[hondo]; hay = true; } continue; }
      if (k === 125) { i++; continue; }
      let j = i + 1; while (j < n) { const q = pgn.charCodeAt(j); if (q <= 32 || q === 160 || q === 123 || q === 125 || q === 40 || q === 41) break; j++; }
      let tok = pgn.slice(i, j); i = j;
      if (k === 36) continue;
      if (k >= 48 && k <= 57) {
        if (RESULTADO.test(tok)) continue;
        let z = 0; while (z < tok.length && tok.charCodeAt(z) >= 48 && tok.charCodeAt(z) <= 57) z++;
        if (tok[z] === '.') { while (tok[z] === '.') z++; tok = tok.slice(z); if (!tok) continue; }
      }
      let z = tok.length; while (z && (tok[z - 1] === '!' || tok[z - 1] === '?')) z--; if (z < tok.length) tok = tok.slice(0, z);
      if (!tok || tok === '*' || tok === '½-½' || /^\.+$/.test(tok)) continue;
      if (tok.startsWith('0-0')) tok = tok.replace(/0/g, 'O');
      if (tok === 'Z0' || tok === '0000' || tok === '@@@@') tok = '--';
      if (SIGNOS.has(tok) || ADORNO.test(tok)) continue;
      // Una jugada más en una línea que ya no puede llegar: tampoco pueden las variantes que salgan de aquí en adelante. En la línea principal se acaba la partida; en una variante, la variante.
      if (T.d[MUERTA]) { if (!hondo) return false; i = trasParentesis(pgn, i); hondo--; T = pilaT[hondo]; A = pilaA[hondo]; hay = true; continue; }
      copiar(T, A); hay = true;
      if (!jugar(T, tok)) return despacio(pgn, O);
      if (es(T, O)) return true;
      if (perdida(T, O)) T.d[MUERTA] = 1;
    }
    return false;
  }

  // ---------- Código ECO ----------
  // eco.js trae las posiciones de las aperturas con su código. El de una posición es el de la última de esas posiciones por la que ha pasado la partida.
  let tabla = null;
  const claveDe = (T) => (T.d[H1] >>> 0).toString(36) + '.' + (T.d[H2] >>> 0).toString(36);
  function ecoDe(fens) {
    if (!tabla) { tabla = new Map(); for (const fila of (root.ECO_POSICIONES || '').split('\n')) { const p = fila.split(' '); for (const x of p.slice(1)) if (!tabla.has(x)) tabla.set(x, p[0]); } }
    for (let i = fens.length - 1; i >= 0; i--) { const T = deFen(fens[i]), e = T && tabla.get(claveDe(T)); if (e) return e; }
    return '';
  }
  /** Las posiciones por las que pasa una partida hasta llegar a la buscada. */
  function caminoEn(pgn, O) { for (const n of N.leerPGN(pgn).arbol.porId.values()) if (suya(n.fen, O)) return [n.fen].concat(N.camino(n).map((x) => x.padre.fen).reverse()).reverse(); return []; }
  /** fens: por dónde se llegó en el tablero; si no se sabe (una posición colocada), se mira en una de las partidas halladas. */
  function eco(fen, fens, pgn) { const e = ecoDe(fens && fens.length ? fens : [fen]); if (e || !pgn) return e; const O = objetivo(fen); return O ? ecoDe(caminoEn(pgn, O)) : ''; }

  // ---------- Recorrer el almacén ----------
  const pet = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  let bd = null;
  async function almacen() {
    if (!bd) { bd = await new Promise((ok, mal) => { const p = indexedDB.open('torneos-bases'); p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error); }); bd.onversionchange = () => { bd.close(); bd = null; }; bd.onclose = () => { bd = null; }; }
    return bd.transaction('partidas', 'readonly').objectStore('partidas');
  }
  /** Los números de una base en tramos seguidos, para leer de golpe muchas partidas: [[primero, último, cuántas]]. */
  function tramos(ks) { const l = []; for (const k of ks) { const u = l[l.length - 1]; if (u && k - u[1] < 40) { u[1] = k; u[2]++; } else l.push([k, k, 1]); } return l; }
  /**
   * op: { fen, base (0: todas), bases (si viene, solo en esas) }. alPaso(hechas, total) se llama a menudo; vale() dice si la búsqueda sigue interesando. Devuelve [[base, [números de partida]]], o null si se dejó.
   * Se lee por tandas de unos pocos megas: una base enorme nunca está entera en la memoria.
   */
  async function buscar(op, alPaso, vale) {
    const O = objetivo(op.fen); if (!O) return [];
    let ks = op.base ? await pet((await almacen()).index('base').getAllKeys(op.base)) : null; const solo = op.bases ? new Set(op.bases) : null;
    if (solo) { ks = []; for (const b of solo) { for (const k of await pet((await almacen()).index('base').getAllKeys(b))) ks.push(k); if (!vale()) return null; } ks.sort((x, y) => x - y); }
    const total = ks ? ks.length : await pet((await almacen()).count());
    const halladas = new Map(); let hechas = 0, tanda = 200, corte = performance.now();
    for (const [de, a] of ks ? tramos(ks) : [[-Infinity, Infinity]]) {
      let desde = de;
      for (;;) {
        const lista = await pet((await almacen()).getAll(a === Infinity ? IDBKeyRange.lowerBound(desde, desde !== -Infinity) : IDBKeyRange.bound(desde, a, desde !== de), tanda));
        if (!vale()) return null;
        if (!lista.length) break;
        let letras = 0;
        for (const p of lista) {
          if ((op.base && p.base !== op.base) || (solo && !solo.has(p.base))) continue;
          letras += p.pgn.length; hechas++;
          if (enPartida(p.pgn, O)) { const h = halladas.get(p.base); if (h) h.push(p.id); else halladas.set(p.base, [p.id]); }
          // Sin trabajador (teléfonos muy antiguos) esto corre en la propia pantalla: se le deja respirar muy a menudo.
          if (!enTrabajador && performance.now() - corte > 12) { await new Promise((ok) => setTimeout(ok, 0)); if (!vale()) return null; corte = performance.now(); }
        }
        alPaso(hechas, total);
        desde = lista[lista.length - 1].id; if (lista.length < tanda) break;
        // Unos tres megas por tanda.
        tanda = Math.max(20, Math.min(4000, Math.round(tanda * Math.min(4, 3e6 / (letras + 1)))));
      }
    }
    return [...halladas];
  }

  root.BuscaPos = { objetivo, enPartida, despacio, deFen, claveDe, eco, buscar, N };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BuscaPos;
  if (enTrabajador) {
    // Solo interesa la última búsqueda pedida: las anteriores se dejan.
    let turno = 0;
    root.onmessage = async (e) => {
      const m = e.data;
      if (m.deja) { if (m.deja === turno) turno = 0; return; }
      try {
        if (m.eco) { root.postMessage({ n: m.n, res: eco(m.fen, m.fens, m.pgn) }); return; }
        turno = m.n; let dicho = 0;
        const res = await buscar(m, (hechas, total) => { const t = performance.now(); if (t - dicho > 200) { dicho = t; root.postMessage({ n: m.n, hechas, total }); } }, () => turno === m.n);
        root.postMessage({ n: m.n, res });
      } catch (x) { root.postMessage({ n: m.n, error: String((x && x.message) || x) }); }
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);

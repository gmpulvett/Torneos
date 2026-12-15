// Núcleo: lectura fonética, árbol de la partida y PGN. Sin pantalla: se prueba aparte.
(function (root) {
  'use strict';
  const Chess = root.ChessLib ? root.ChessLib.Chess : require('chess.js').Chess;
  const FEN_INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // ---------- Lectura ----------
  const COL = { a: 'Ana', b: 'Bela', c: 'César', d: 'David', e: 'Eva', f: 'Félix', g: 'Gustavo', h: 'Héctor' };
  const NUM = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'];
  const PIEZA = { k: 'rey', q: 'dama', r: 'torre', b: 'alfil', n: 'caballo', p: 'peón' };
  const PLURAL = { k: 'reyes', q: 'damas', r: 'torres', b: 'alfiles', n: 'caballos', p: 'peones' };
  const LETRA_ES = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };

  function casilla(c, fon) { return fon ? COL[c[0]] + ' ' + NUM[+c[1]] : c[0] + ' ' + c[1]; }
  function columna(l, fon) { return fon ? COL[l] : l; }

  /** La jugada dicha con palabras. j: { san, piece, from, to, captured, promotion, flags }. */
  function decirJugada(j, fon) {
    const san = j.san;
    let cola = '';
    if (san.endsWith('#')) cola = ', jaque mate'; else if (san.endsWith('+')) cola = ', jaque';
    if (san.startsWith('O-O-O')) return 'enroque largo' + cola;
    if (san.startsWith('O-O')) return 'enroque corto' + cola;
    const toma = !!j.captured || san.includes('x');
    let t;
    if (j.piece === 'p') {
      t = toma ? columna(j.from[0], fon) + ' por ' + casilla(j.to, fon) : casilla(j.to, fon);
      if (j.flags && j.flags.includes('e')) t += ' al paso';
      if (j.promotion) t += ', corona ' + PIEZA[j.promotion];
    } else {
      const m = /^[KQRBN]([a-h]?[1-8]?)x?[a-h][1-8]/.exec(san);
      const dis = m ? m[1] : '';
      if (dis) {
        const de = dis.length === 2 ? casilla(dis, fon) : /[a-h]/.test(dis) ? columna(dis, fon) : 'la fila ' + NUM[+dis];
        t = PIEZA[j.piece] + ' de ' + de + (toma ? ' por ' : ' a ') + casilla(j.to, fon);
      } else t = PIEZA[j.piece] + (toma ? ' por ' : ' ') + casilla(j.to, fon);
    }
    return t + cola;
  }

  /** Número y bando: «12, blancas». */
  function decirTurno(nodo) { return nodo.num + ', ' + (nodo.color === 'w' ? 'blancas' : 'negras'); }

  /** La jugada como se ve en pantalla, en notación española. */
  function sanVisible(san) { return san.replace(/[KQRBN]/g, (l) => LETRA_ES[l]); }

  function piezasDe(fen) {
    const filas = fen.split(' ')[0].split('/'), lista = [];
    for (let f = 0; f < 8; f++) {
      let c = 0;
      for (const ch of filas[f]) {
        if (/\d/.test(ch)) { c += +ch; continue; }
        lista.push({ casilla: 'abcdefgh'[c] + (8 - f), tipo: ch.toLowerCase(), color: ch === ch.toLowerCase() ? 'b' : 'w' });
        c++;
      }
    }
    return lista;
  }

  /** Dónde está cada pieza: blancas primero, rey primero, peones de izquierda a derecha. */
  function describirPosicion(fen, fon) {
    const todas = piezasDe(fen), partes = [];
    for (const color of ['w', 'b']) {
      const frases = [];
      for (const tipo of ['k', 'q', 'r', 'b', 'n', 'p']) {
        const cs = todas.filter((p) => p.color === color && p.tipo === tipo).map((p) => p.casilla)
          .sort((x, y) => (x[0] === y[0] ? x[1] - y[1] : x[0] < y[0] ? -1 : 1));
        if (!cs.length) continue;
        const dichas = cs.map((c) => casilla(c, fon));
        const lista = dichas.length > 1 ? dichas.slice(0, -1).join(', ') + ' y ' + dichas[dichas.length - 1] : dichas[0];
        const nombre = cs.length > 1 ? PLURAL[tipo] : PIEZA[tipo];
        frases.push(nombre[0].toUpperCase() + nombre.slice(1) + ' ' + lista);
      }
      partes.push((color === 'w' ? 'Blancas: ' : 'Negras: ') + frases.join('. ') + '.');
    }
    partes.push(fen.split(' ')[1] === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.');
    return partes.join(' ');
  }

  function nombrePieza(p) { return PIEZA[p.tipo] + (p.color === 'w' ? (p.tipo === 'q' || p.tipo === 'r' ? ' blanca' : ' blanco') : (p.tipo === 'q' || p.tipo === 'r' ? ' negra' : ' negro')); }

  // ---------- Árbol ----------
  function nuevoArbol(fen) {
    const raiz = { id: 0, san: null, fen: fen || FEN_INICIAL, padre: null, hijos: [], ply: 0, coment: '' };
    return { raiz, sig: 1, porId: new Map([[0, raiz]]) };
  }

  /** Añade una jugada bajo «padre» (o devuelve la que ya estaba). jugada: SAN o { from, to, promotion }. */
  function agregar(arbol, padre, jugada, marcas) {
    const ch = new Chess(padre.fen);
    let m;
    try { m = ch.move(jugada, { strict: false }); } catch (e) { return null; }
    if (!m) return null;
    let h = padre.hijos.find((x) => x.san === m.san);
    if (!h) {
      const ply = padre.ply + 1, partesFen = padre.fen.split(' ');
      const num = +partesFen[5] || 1;
      h = {
        id: arbol.sig++, san: m.san, fen: ch.fen(), padre, hijos: [], ply,
        color: m.color, num, from: m.from, to: m.to, piece: m.piece, captured: m.captured,
        promotion: m.promotion, flags: m.flags, oficial: false, mio: false, clk: null, coment: '', antes: '', nags: [],
      };
      arbol.porId.set(h.id, h);
      padre.hijos.push(h);
    }
    if (marcas) { if (marcas.oficial) h.oficial = true; if (marcas.mio && !h.oficial) h.mio = true; }
    return h;
  }

  function borrarRama(arbol, nodo) {
    if (!nodo.padre) return null;
    const p = nodo.padre;
    p.hijos = p.hijos.filter((x) => x !== nodo);
    (function quitar(n) { arbol.porId.delete(n.id); n.hijos.forEach(quitar); })(nodo);
    return p;
  }

  /** El hijo que sigue la partida: el oficial si lo hay; si no, el primero. */
  function siguiente(nodo) { return nodo.hijos.find((h) => h.oficial) || nodo.hijos[0] || null; }
  function ultimoOficial(arbol) { let n = arbol.raiz, h; while ((h = n.hijos.find((x) => x.oficial))) n = h; return n; }
  function finalDeLinea(nodo) { let n = nodo, h; while ((h = siguiente(n))) n = h; return n; }
  function camino(nodo) { const c = []; for (let n = nodo; n.padre; n = n.padre) c.unshift(n); return c; }
  function tieneMias(arbol) { for (const n of arbol.porId.values()) if (n.mio) return true; return false; }

  // ---------- Valoraciones ----------
  const SIGNO_A_NAG = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 };
  // número: [signo en pantalla, cómo se dice, grupo: 'j' de la jugada o 'p' de la posición]
  const NAGS = {
    1: ['!', 'buena jugada', 'j'], 2: ['?', 'mala jugada', 'j'], 3: ['!!', 'jugada excelente', 'j'], 4: ['??', 'error grave', 'j'],
    5: ['!?', 'jugada interesante', 'j'], 6: ['?!', 'jugada dudosa', 'j'], 7: ['□', 'jugada única', 'j'],
    10: ['=', 'igualdad', 'p'], 13: ['∞', 'posición incierta', 'p'], 14: ['⩲', 'ligera ventaja de las blancas', 'p'],
    15: ['⩱', 'ligera ventaja de las negras', 'p'], 16: ['±', 'ventaja de las blancas', 'p'], 17: ['∓', 'ventaja de las negras', 'p'],
    18: ['+-', 'ventaja decisiva de las blancas', 'p'], 19: ['-+', 'ventaja decisiva de las negras', 'p'],
    22: ['⨀', 'zugzwang', 'p'], 32: ['⟳', 'ventaja de desarrollo', 'p'], 36: ['↑', 'con iniciativa', 'p'], 40: ['→', 'con ataque', 'p'],
    44: ['=∞', 'con compensación', 'p'], 132: ['⇆', 'con contrajuego', 'p'], 138: ['⊕', 'apuro de tiempo', 'p'], 146: ['N', 'novedad', 'j'],
  };
  function signosVisibles(nodo) { return (nodo.nags || []).map((g) => (NAGS[g] ? NAGS[g][0] : '')).join(''); }
  function signosDichos(nodo) { return (nodo.nags || []).map((g) => (NAGS[g] ? NAGS[g][1] : '')).filter(Boolean).join(', '); }
  /** Pone o quita una valoración. Las del mismo grupo (jugada o posición) se sustituyen entre sí. */
  function ponerNag(nodo, g) {
    if (nodo.nags.includes(g)) { nodo.nags = nodo.nags.filter((x) => x !== g); return false; }
    const grupo = NAGS[g][2];
    nodo.nags = nodo.nags.filter((x) => !NAGS[x] || NAGS[x][2] !== grupo).concat(g).sort((a, b) => a - b);
    return true;
  }
  /** Sube una variante a línea principal dentro de su bifurcación. No pasa por encima de la jugada real de una retransmisión. */
  function promover(nodo) {
    const p = nodo.padre; if (!p || p.hijos[0] === nodo) return false;
    if (p.hijos.some((h) => h.oficial && h !== nodo)) return false;
    p.hijos = [nodo].concat(p.hijos.filter((h) => h !== nodo)); return true;
  }

  // ---------- PGN ----------
  function leerEtiquetas(texto) {
    const tags = {}; let m; const re = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm;
    while ((m = re.exec(texto))) tags[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    return tags;
  }

  function relojASegundos(t) { const p = t.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0]; }
  function segundosAReloj(s) {
    s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0');
  }

  /** Lee una partida PGN (con variantes y comentarios) y la devuelve como árbol. */
  function leerPGN(texto) {
    const tags = leerEtiquetas(texto);
    const cuerpo = texto.replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\]\s*$/gm, '');
    const arbol = nuevoArbol(tags.FEN && tags.SetUp !== '0' ? tags.FEN : FEN_INICIAL);
    let actual = arbol.raiz; const pila = []; let saltar = 0, i = 0, inicio = true, previo = ''; const n = cuerpo.length, errores = [];
    while (i < n) {
      const c = cuerpo[i];
      if (c === '{') {
        const fin = cuerpo.indexOf('}', i); const com = cuerpo.slice(i + 1, fin < 0 ? n : fin); i = fin < 0 ? n : fin + 1;
        if (saltar) continue;
        const clk = /\[%clk\s+([\d:.]+)\]/.exec(com);
        if (clk && actual.padre) actual.clk = relojASegundos(clk[1]);
        const limpio = com.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
        if (!limpio) continue;
        // Al empezar una variante, el comentario va delante de su primera jugada; al empezar la partida, es la introducción.
        if (inicio && pila.length) previo = previo ? previo + ' ' + limpio : limpio;
        else actual.coment = actual.coment ? actual.coment + ' ' + limpio : limpio;
        continue;
      }
      if (c === ';') { const fin = cuerpo.indexOf('\n', i); i = fin < 0 ? n : fin + 1; continue; }
      if (c === '(') { i++; if (saltar || !actual.padre) { saltar++; continue; } pila.push(actual); actual = actual.padre; inicio = true; previo = ''; continue; }
      if (c === ')') { i++; if (saltar) { saltar--; continue; } if (pila.length) actual = pila.pop(); inicio = false; continue; }
      if (/\s/.test(c)) { i++; continue; }
      let j = i; while (j < n && !/[\s{}()]/.test(cuerpo[j])) j++;
      let tok = cuerpo.slice(i, j); i = j;
      if (saltar) continue;
      if (/^(1-0|0-1|1\/2-1\/2|\*|½-½)$/.test(tok)) continue;
      if (tok[0] === '$') { const g = parseInt(tok.slice(1), 10); if (actual.padre && g > 0 && !actual.nags.includes(g)) actual.nags.push(g); continue; }
      tok = tok.replace(/^\d+\.+/, '');
      const signo = /[!?]+$/.exec(tok); if (signo) tok = tok.slice(0, signo.index);
      if (!tok || /^\.+$/.test(tok)) continue;
      if (/^0-0/.test(tok)) tok = tok.replace(/0/g, 'O');
      const h = agregar(arbol, actual, tok);
      if (!h) {
        // Jugada ilegal: en la línea principal se deja de leer; en una variante se salta lo que queda de ella.
        errores.push(tok);
        if (!pila.length) break;
        actual = pila.pop(); saltar = 1; continue;
      }
      if (signo && SIGNO_A_NAG[signo[0]] && !h.nags.includes(SIGNO_A_NAG[signo[0]])) h.nags.push(SIGNO_A_NAG[signo[0]]);
      if (previo) { if (!h.antes) h.antes = previo; previo = ''; }
      inicio = false;
      actual = h;
    }
    return { tags, arbol, errores };
  }

  /** Copia en «dst» las ramas de «src» que falten. */
  function fusionar(arbol, src, dst, marcas) {
    for (const c of src.hijos) {
      const h = agregar(arbol, dst, c.san, marcas);
      if (!h) continue;
      if (c.coment && !h.coment) h.coment = c.coment;
      if (c.antes && !h.antes) h.antes = c.antes;
      if (c.nags.length && !h.nags.length) h.nags = c.nags.slice();
      if (c.clk != null && h.clk == null) h.clk = c.clk;
      fusionar(arbol, c, h, marcas);
    }
  }

  /**
   * Pone al día la línea oficial con el PGN recién llegado. Lo que el usuario movió por su cuenta se queda
   * como variante. Devuelve la última jugada oficial y las que son nuevas.
   */
  function sincronizarOficial(arbol, pgn) {
    const leido = leerPGN(pgn), antes = new Set();
    for (const x of arbol.porId.values()) if (x.oficial) { antes.add(x.id); x.oficial = false; }
    let n = arbol.raiz, t = leido.arbol.raiz; const nuevas = [];
    if (t.fen !== n.fen && arbol.porId.size === 1) n.fen = t.fen;
    while (t.hijos[0]) {
      const tp = t; t = t.hijos[0];
      const h = agregar(arbol, n, t.san);
      if (!h) break;
      h.oficial = true; h.mio = false;
      if (t.clk != null) h.clk = t.clk;
      if (t.coment) h.coment = t.coment;
      n.hijos = [h].concat(n.hijos.filter((x) => x !== h));
      if (!antes.has(h.id)) nuevas.push(h);
      for (const lateral of tp.hijos.slice(1)) { const r = agregar(arbol, n, lateral.san); if (r) fusionar(arbol, lateral, r); }
      n = h;
    }
    return { tags: leido.tags, ultimo: n, nuevas, errores: leido.errores };
  }

  const ORDEN_TAGS = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];

  /** Escribe la partida. analisis: con variantes y comentarios. tiempos: con los relojes. */
  function escribirPGN(arbol, tags, op) {
    op = op || {};
    const t = Object.assign({ Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?', Result: '*' }, tags);
    if (arbol.raiz.fen !== FEN_INICIAL) { t.SetUp = '1'; t.FEN = arbol.raiz.fen; }
    const claves = ORDEN_TAGS.concat(Object.keys(t).filter((k) => !ORDEN_TAGS.includes(k)));
    const cab = claves.map((k) => '[' + k + ' "' + String(t[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]').join('\n');
    const piezas = [];
    const hayOficial = arbol.raiz.hijos.some((h) => h.oficial);
    const sig = (x) => (op.analisis || !hayOficial ? siguiente(x) : x.hijos.find((h) => h.oficial) || null);
    function comentario(nodo) {
      const p = [];
      if (op.tiempos && nodo.clk != null) p.push('[%clk ' + segundosAReloj(nodo.clk) + ']');
      if (op.analisis && nodo.coment) p.push(nodo.coment.replace(/[{}]/g, ''));
      return p.length ? '{ ' + p.join(' ') + ' }' : '';
    }
    function linea(nodo, forzarNumero) {
      let n = nodo, forzar = forzarNumero;
      while (n) {
        if (op.analisis && n.antes) { piezas.push('{ ' + n.antes.replace(/[{}]/g, '') + ' }'); forzar = true; }
        if (n.color === 'w') piezas.push(n.num + '.'); else if (forzar) piezas.push(n.num + '...');
        piezas.push(n.san);
        if (op.analisis) for (const g of n.nags) piezas.push('$' + g);
        const com = comentario(n); if (com) piezas.push(com);
        forzar = !!com;
        if (op.analisis && n === siguiente(n.padre)) {
          for (const v of n.padre.hijos) if (v !== n) { piezas.push('('); linea(v, true); piezas.push(')'); forzar = true; }
        }
        n = sig(n);
      }
    }
    const primero = sig(arbol.raiz);
    if (op.analisis && arbol.raiz.coment) piezas.push('{ ' + arbol.raiz.coment.replace(/[{}]/g, '') + ' }');
    if (primero) linea(primero, true);
    piezas.push(t.Result);
    const filas = []; let fila = '';
    for (const p of piezas) { if (fila && (fila + ' ' + p).length > 80) { filas.push(fila); fila = p; } else fila = fila ? fila + ' ' + p : p; }
    if (fila) filas.push(fila);
    return cab + '\n\n' + filas.join('\n').replace(/\( /g, '(').replace(/ \)/g, ')') + '\n';
  }

  /** Quita de un PGN los relojes y las valoraciones de Lichess. */
  function quitarTiempos(pgn) {
    return pgn.replace(/\[%(clk|eval|emt)\s+[^\]]*\]/g, '').replace(/\{\s*\}/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ \n/g, '\n');
  }

  /** Parte un archivo PGN en partidas sueltas, en el mismo orden en que vienen. */
  function partirPGN(texto) {
    const t = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), partes = [];
    const re = /^\[Event\s+"/gm; let m, ant = -1;
    while ((m = re.exec(t))) { if (ant >= 0) partes.push(t.slice(ant, m.index).trim()); ant = m.index; }
    if (ant >= 0) partes.push(t.slice(ant).trim()); else if (t.trim()) partes.push(t.trim());
    return partes;
  }
  /** Lee los bytes de un archivo: UTF-8 si lo es; si no, Windows-1252 (el de ChessBase). */
  function leerTexto(bytes) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  /** Nombre de archivo sin tildes, eñes ni signos raros. */
  function nombreDeArchivo(texto) {
    return (texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ñ/gi, 'n').replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'partida') + '.pgn';
  }

  const api = {
    FEN_INICIAL, COL, NUM, PIEZA, casilla, decirJugada, decirTurno, sanVisible, piezasDe, describirPosicion, nombrePieza,
    NAGS, signosVisibles, signosDichos, ponerNag, promover, partirPGN, leerTexto,
    nuevoArbol, agregar, borrarRama, siguiente, ultimoOficial, finalDeLinea, camino, tieneMias,
    leerEtiquetas, leerPGN, fusionar, sincronizarOficial, escribirPGN, quitarTiempos, nombreDeArchivo,
    relojASegundos, segundosAReloj, Chess,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Nucleo = api;
})(typeof window !== 'undefined' ? window : globalThis);

// Núcleo: lectura fonética, árbol de la partida y PGN. Sin pantalla: se prueba aparte.
(function (root) {
  'use strict';
  const Chess = root.ChessLib ? root.ChessLib.Chess : require('chess.js').Chess;
  const FEN_INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // ---------- Lectura ----------
  const COL = { a: 'Ana', b: 'Bela', c: 'César', d: 'David', e: 'Eva', f: 'Félix', g: 'Gustavo', h: 'Héctor' };
  const NUM = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'];
  const PIEZA = { k: 'rey', q: 'dama', r: 'torre', b: 'alfil', n: 'caballo', p: 'peón' };
  const LETRA_ES = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };

  function casilla(c, fon) { return fon ? COL[c[0]] + ' ' + NUM[+c[1]] : c[0] + ' ' + c[1]; }
  function columna(l, fon) { return fon ? COL[l] : l; }

  /** La jugada dicha con palabras. j: { san, piece, from, to, captured, promotion, flags }. */
  function decirJugada(j, fon) {
    const san = j.san;
    // La jugada nula de los libros («--»: el bando pasa, para enseñar una amenaza). Antes se decía como una jugada de rey inventada.
    if (san === '--') return 'jugada nula';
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

  /** Solo el número de la jugada: por el número ya se sabe quién mueve. */
  function decirTurno(nodo) { return String(nodo.num); }
  /** Como se dice una jugada al pasarla: el número solo delante de la de las blancas («uno, Eva cuatro»; «César cinco»). */
  function decirConNumero(nodo, fon) { return (nodo.color === 'w' ? nodo.num + ', ' : '') + decirJugada(nodo, fon); }
  /** Valoración de Lichess de una jugada («0.35», «-1.2», «#5», «#-3»), como se ve y como se dice. */
  function evalVisible(ev) { if (ev == null) return ''; if (ev[0] === '#') return (ev[1] === '-' ? '-M' : 'M') + ev.replace(/[#-]/g, ''); const v = parseFloat(ev); return (v > 0 ? '+' : '') + v.toFixed(2); }
  function evalDicha(ev) {
    if (ev == null) return '';
    if (ev[0] === '#') return 'mate en ' + ev.replace(/[#-]/g, '') + (ev[1] === '-' ? ' para las negras' : ' para las blancas');
    const v = parseFloat(ev); return (v >= 0 ? 'más ' : 'menos ') + Math.abs(v).toFixed(2).replace('.', ' coma ');
  }
  /** Convierte la línea de un motor (e2e4 e7e5…) en jugadas listas para verse y decirse. Como mucho «tope» jugadas. */
  function lineaDeMotor(fen, pv, tope) {
    const ch = new Chess(fen), lista = [];
    for (const u of pv.slice(0, tope)) {
      const num = +ch.fen().split(' ')[5] || 1; let m;
      try { m = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { break; }
      if (!m) break;
      lista.push({ san: m.san, color: m.color, num, from: m.from, to: m.to, piece: m.piece, captured: m.captured, promotion: m.promotion, flags: m.flags });
    }
    return lista;
  }
  /** «1. e4 e5 2. Cf3» a partir de una lista de jugadas seguidas. */
  function textoDeLinea(lista) { return lista.map((m, i) => (m.color === 'w' ? m.num + '. ' : i === 0 ? m.num + '... ' : '') + sanVisible(m.san)).join(' '); }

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
  /** solo: 'w' o 'b', para describir un único bando. */
  function describirPosicion(fen, fon, solo) {
    const todas = piezasDe(fen), partes = [];
    for (const color of solo ? [solo] : ['w', 'b']) {
      const frases = [];
      for (const tipo of ['k', 'q', 'r', 'b', 'n', 'p']) {
        const cs = todas.filter((p) => p.color === color && p.tipo === tipo).map((p) => p.casilla)
          .sort((x, y) => (x[0] === y[0] ? x[1] - y[1] : x[0] < y[0] ? -1 : 1));
        if (!cs.length) continue;
        // Cada pieza con su casilla, sin agrupar: «torre César dos, torre César seis».
        for (const c of cs) frases.push(PIEZA[tipo] + ' ' + casilla(c, fon));
      }
      partes.push((color === 'w' ? 'Blancas: ' : 'Negras: ') + frases.join(', ') + '.');
    }
    if (!solo) partes.push(fen.split(' ')[1] === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.');
    return partes.join(' ');
  }

  /**
   * Material y desequilibrios en UNA sola línea (Daniel, 20/12/2026, V54), al pie de la ventana «Piezas»: primero «Alfiles de distinto color»,
   * después todo lo de las blancas y luego todo lo de las negras. Alfil y caballo valen lo mismo (piezas menores): alfil contra caballo no se dice.
   *  - Material: «un peón de más», «una pieza de más», «calidad de ventaja» (torre contra pieza menor), «calidad y dos peones de ventaja»,
   *    «calidad de ventaja a cambio de un peón»; desequilibrios: «dama a cambio de dos torres», «dos piezas a cambio de torre y peón»
   *    (abre la frase el bando con la pieza de más valor). Nunca la palabra «por».
   *  - Pareja de alfiles: solo si el otro bando no la tiene. Pareja de caballos: solo contra pareja de alfiles y si ese bando no tiene alfiles.
   *  - Peones pasados con su casilla, en el lenguaje elegido. Si no hay nada: «Material igualado.»
   */
  const CUANTOS = ['', '', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
  const CLASES = ['q', 'r', 'm', 'p'], VALOR = { q: 9, r: 5, m: 3, p: 1 };
  const NOMBRE = { q: ['dama', 'damas', 'una dama'], r: ['torre', 'torres', 'una torre'], m: ['pieza', 'piezas', 'una pieza'], p: ['peón', 'peones', 'un peón'] };
  const yLista = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1] : xs[0]);
  // conArticulo: «un peón», «una pieza»; sin él: «peón», «pieza». Varios: «dos peones».
  const cosas = (xs, conArticulo) => yLista(xs.map(([k, n]) => (n === 1 ? NOMBRE[k][conArticulo ? 2 : 0] : (CUANTOS[n] || n) + ' ' + NOMBRE[k][1])));
  function balanceDicho(fen, fon) {
    const todas = piezasDe(fen), t = { w: { q: 0, r: 0, m: 0, p: 0, b: 0, n: 0 }, b: { q: 0, r: 0, m: 0, p: 0, b: 0, n: 0 } };
    for (const p of todas) { const x = t[p.color]; if (p.tipo === 'b' || p.tipo === 'n') { x.m++; x[p.tipo]++; } else if (x[p.tipo] != null) x[p.tipo]++; }
    const sobra = (c, o) => CLASES.map((k) => [k, t[c][k] - t[o][k]]).filter(([, d]) => d > 0);
    const sw = sobra('w', 'b'), sb = sobra('b', 'w');
    const frases = { w: [], b: [] };
    // ----- Material -----
    if (sw.length || sb.length) {
      if (!sw.length || !sb.length) frases[sw.length ? 'w' : 'b'].push(cosas(sw.length ? sw : sb, true) + ' de más');
      else {
        const de = (xs, k) => (xs.find((x) => x[0] === k) || [k, 0])[1];
        const calidad = (a, o) => de(a, 'r') === 1 && de(o, 'm') === 1 && !de(a, 'q') && !de(o, 'q') && !de(a, 'm') && !de(o, 'r');
        const lado = calidad(sw, sb) ? 'w' : calidad(sb, sw) ? 'b' : null;
        if (lado) {
          const mios = lado === 'w' ? sw : sb, suyos = lado === 'w' ? sb : sw, pm = de(mios, 'p'), ps = de(suyos, 'p');
          frases[lado].push(pm ? 'calidad y ' + cosas([['p', pm]], true) + ' de ventaja' : ps ? 'calidad de ventaja a cambio de ' + cosas([['p', ps]], true) : 'calidad de ventaja');
        } else {
          // Abre la frase quien tiene de más la pieza de mayor valor.
          const mayor = (xs) => Math.max(...xs.map(([k]) => VALOR[k]));
          const lider = mayor(sw) >= mayor(sb) ? 'w' : 'b';
          frases[lider].push(cosas(lider === 'w' ? sw : sb, false) + ' a cambio de ' + cosas(lider === 'w' ? sb : sw, false));
        }
      }
    }
    // ----- Alfiles y caballos -----
    const col = (c) => 'abcdefgh'.indexOf(c[0]), fila = (c) => +c[1];
    const alfiles = (color) => todas.filter((p) => p.color === color && p.tipo === 'b').map((p) => (col(p.casilla) + fila(p.casilla)) % 2);
    const pareja = (color) => { const a = alfiles(color); return a.includes(0) && a.includes(1); };
    const pw = pareja('w'), pb = pareja('b');
    if (pw && !pb) { frases.w.push('pareja de alfiles'); if (t.b.n >= 2 && !t.b.b) frases.b.push('pareja de caballos'); }
    if (pb && !pw) { frases.b.push('pareja de alfiles'); if (t.w.n >= 2 && !t.w.b) frases.w.push('pareja de caballos'); }
    const aw = alfiles('w'), ab = alfiles('b'), distintos = aw.length === 1 && ab.length === 1 && aw[0] !== ab[0];
    // ----- Peones pasados -----
    for (const color of ['w', 'b']) {
      const mios = todas.filter((p) => p.color === color && p.tipo === 'p'), suyos = todas.filter((p) => p.color !== color && p.tipo === 'p');
      const pasados = mios.filter((p) => !suyos.some((q) => Math.abs(col(q.casilla) - col(p.casilla)) <= 1 && (color === 'w' ? fila(q.casilla) > fila(p.casilla) : fila(q.casilla) < fila(p.casilla))))
        .sort((x, y) => col(x.casilla) - col(y.casilla)).map((p) => casilla(p.casilla, fon));
      if (pasados.length) frases[color].push((pasados.length > 1 ? 'peones pasados en ' : 'peón pasado en ') + yLista(pasados));
    }
    const partes = [];
    if (distintos) partes.push('Alfiles de distinto color.');
    if (frases.w.length) partes.push('Blancas, ' + yLista(frases.w) + '.');
    if (frases.b.length) partes.push('Negras, ' + yLista(frases.b) + '.');
    return partes.length ? partes.join(' ') : 'Material igualado.';
  }

  function nombrePieza(p) { return PIEZA[p.tipo] + (p.color === 'w' ? (p.tipo === 'q' || p.tipo === 'r' ? ' blanca' : ' blanco') : (p.tipo === 'q' || p.tipo === 'r' ? ' negra' : ' negro')); }

  // ---------- Árbol ----------
  function nuevoArbol(fen) {
    const raiz = { id: 0, san: null, fen: fen || FEN_INICIAL, padre: null, hijos: [], ply: 0, coment: '', comLi: '', graf: '' };
    return { raiz, sig: 1, porId: new Map([[0, raiz]]) };
  }

  /**
   * Qué resulta de hacer una jugada en una posición. Es lo más caro de toda la aplicación (comprobar la jugada con las reglas),
   * así que cada pareja de posición y jugada se calcula una sola vez: al volver a leer la misma partida (cada jugada nueva de una
   * retransmisión trae la partida entera) no se repite nada.
   */
  const hechas = new Map();
  function mover(fen, jugada) {
    const clave = typeof jugada === 'string' ? fen + '|' + jugada : null;
    if (clave) { const g = hechas.get(clave); if (g !== undefined) return g; }
    let r = null;
    try {
      const ch = new Chess(fen), m = ch.move(jugada, { strict: false });
      if (m) r = { san: m.san, fen: ch.fen(), color: m.color, from: m.from, to: m.to, piece: m.piece, captured: m.captured, promotion: m.promotion, flags: m.flags };
    } catch (e) { r = null; }
    if (hechas.size > 40000) hechas.clear();
    if (clave) hechas.set(clave, r);
    if (r) hechas.set(fen + '|' + r.san, r);
    return r;
  }

  /** Añade una jugada bajo «padre» (o devuelve la que ya estaba). jugada: SAN o { from, to, promotion }. */
  function agregar(arbol, padre, jugada, marcas) {
    let h = typeof jugada === 'string' ? padre.hijos.find((x) => x.san === jugada) : null;
    if (!h) {
      const m = mover(padre.fen, jugada);
      if (!m) return null;
      h = padre.hijos.find((x) => x.san === m.san);
      if (!h) {
        h = {
          id: arbol.sig++, san: m.san, fen: m.fen, padre, hijos: [], ply: padre.ply + 1,
          color: m.color, num: +padre.fen.split(' ')[5] || 1, from: m.from, to: m.to, piece: m.piece, captured: m.captured,
          promotion: m.promotion, flags: m.flags, oficial: false, mio: false, deLichess: false, clk: null, ev: null, coment: '', comLi: '', antes: '', nags: [], graf: '', grafAntes: '',
        };
        arbol.porId.set(h.id, h);
        padre.hijos.push(h);
      }
    }
    if (marcas) { if (marcas.oficial) h.oficial = true; if (marcas.mio && !h.oficial) h.mio = true; if (marcas.deLichess && !h.oficial && !h.mio) h.deLichess = true; }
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
  /** ¿Hay algo del usuario? Variantes que ha movido, comentarios o valoraciones que ha puesto. */
  function tieneMias(arbol) { for (const n of arbol.porId.values()) if (n.mio || n.coment || n.antes || n.graf || n.grafAntes || (n.nags && n.nags.length) || (n.padre && !n.oficial && !n.deLichess && n !== siguiente(n.padre))) return true; return false; }
  /** ¿Hay análisis de Lichess? Sus variantes, sus comentarios o sus valoraciones. */
  function tieneLichess(arbol) { for (const n of arbol.porId.values()) if (n.deLichess || n.comLi || n.ev != null) return true; return false; }
  function tieneTiempos(arbol) { for (const n of arbol.porId.values()) if (n.clk != null) return true; return false; }

  // ---------- Valoraciones ----------
  const SIGNO_A_NAG = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 };
  // Valoraciones de la posición escritas con signos en vez de con su número ($14…).
  const SIGNO_SUELTO = { '=': 10, '∞': 13, '+=': 14, '+/=': 14, '⩲': 14, '=+': 15, '=/+': 15, '⩱': 15, '+/-': 16, '±': 16, '-/+': 17, '∓': 17, '+-': 18, '-+': 19 };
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

  /**
   * La posición de salida de una partida que no empieza en la inicial (etiqueta FEN). Muchos programas la escriben con descuidos que las reglas no admiten
   * (número de jugada 0, una captura al paso o unos enroques imposibles, datos que faltan): se arregla lo que no cambia la posición. Si aun así no vale
   * (dos reyes de un color, peones en la primera fila…), se deja como venía para poder verla, sin jugadas; y si ni siquiera se puede dibujar, la inicial.
   */
  function fenDeSalida(texto) {
    const vale = (f) => { try { new Chess(f); return true; } catch (e) { return false; } };
    if (vale(texto)) return { fen: texto, bien: true };
    const p = String(texto).trim().split(/\s+/);
    const q = [p[0], /^[wb]$/.test(p[1]) ? p[1] : 'w', p[2] || '-', p[3] || '-', /^\d+$/.test(p[4]) ? p[4] : '0', /^[1-9]\d*$/.test(p[5]) ? p[5] : '1'];
    if (vale(q.join(' '))) return { fen: q.join(' '), bien: true };
    q[3] = '-'; if (vale(q.join(' '))) return { fen: q.join(' '), bien: true };
    q[2] = '-'; if (vale(q.join(' '))) return { fen: q.join(' '), bien: true };
    const dibujable = p[0].split('/').length === 8 && p[0].split('/').every((f) => [...f].reduce((s, c) => s + (/\d/.test(c) ? +c : 1), 0) === 8);
    return { fen: dibujable ? texto : FEN_INICIAL, bien: false };
  }

  /**
   * Jugadas repetidas (V99; Daniel, 26/12/2026). Muchos libros escriben cinco veces la misma jugada para colgar de ella cinco textos o cinco variantes. Aquí sale una sola vez,
   * con todas las continuaciones y todos los textos, cada uno en su párrafo («\n») y en el orden del libro. El texto de delante y el de detrás de una misma copia van juntos,
   * con la jugada escrita en medio si la frase la necesita. Una frase que se queda a medias («Toda la premisa de» 1.e4 c6 «se basa en…») no se suelta entre los párrafos:
   * viaja hasta su continuación. Los nodos por los que solo se pasa una vez no pasan por aquí: se leen como siempre.
   */
  const PARRAFO = ' \u00a0 ';   // Cómo se guarda un salto de párrafo dentro de un comentario PGN: ningún programa lo enseña ni lo lee.
  /** Parte un texto en lo que ya está dicho y la frase que se queda a medias, a la espera de la jugada siguiente. */
  function frasePendiente(t) {
    if (!t || /[.!?…)\]][»”"'’)\]]*$/.test(t)) return [t, ''];
    const re = /(?:[a-záéíóúüñ]{3,}|[a-h][1-8]|[)»”"])[.!?…]+[)»”"]*\s+(?=[¿¡«“"(]*[A-ZÁÉÍÓÚÑ])/g; let m, k = 0;
    while ((m = re.exec(t))) k = re.lastIndex;
    return [t.slice(0, k).trim(), t.slice(k).trim()];
  }
  const pegar = (a, b) => (!a ? b : !b ? a : a + (/^[,.;:)!?…]/.test(b) ? '' : ' ') + b);
  /** Junta los textos de las jugadas repetidas mientras se lee una partida. */
  function juntador(cuerpo) {
    const ya = new Set(), seguida = new Map();
    let estilo = null, texto = '', sinJugadas = '', conNumero = true;
    /** Cómo escribe el libro sus jugadas: en fonético, con letras inglesas o con las españolas. */
    function comoEscribe() {
      const t = (cuerpo.match(/\{[^}]*\}/g) || []).join(' '), n = (re) => (t.match(re) || []).length;
      if (n(/(?:Ana|Bela|César|David|Eva|Félix|Gustavo|Héctor) (?:uno|dos|tres|cuatro|cinco|seis|siete|ocho)/g) > n(/[a-h][1-8]/g)) return 'fonetico';
      return n(/(?:^|[^A-Za-z])[NQKB]x?[a-h]?[1-8]?x?[a-h][1-8]/g) > n(/(?:^|[^A-Za-z])[CDTA]x?[a-h]?[1-8]?x?[a-h][1-8]/g) ? 'ingles' : 'espanol';
    }
    function escrita(h) {
      if (h.san.startsWith('--')) return '';
      if (!estilo) estilo = comoEscribe();
      const num = h.color === 'w' ? h.num + (estilo === 'fonetico' ? ' ' : '.') : !conNumero ? '' : h.num + (estilo === 'fonetico' ? ' ' : '...');
      conNumero = false;
      return num + (estilo === 'fonetico' ? decirJugada(h, true) : estilo === 'ingles' ? h.san : sanVisible(h.san));
    }
    function dejar(nodo, parrafo) {
      if (!parrafo) return;
      // Si el texto que ya tenía acaba a medias y sigue en la jugada que venía pegada a él, esa frase se va delante de esa jugada: si no, los párrafos nuevos la partirían.
      const sig = seguida.get(nodo);
      if (!ya.has(nodo) && nodo.coment && sig && !sig.antes) { const [hecho, cola] = frasePendiente(nodo.coment); if (cola) { nodo.coment = hecho; sig.antes = cola; } }
      ya.add(nodo);
      if (nodo.antes === parrafo || nodo.coment.split('\n').includes(parrafo)) return;   // El mismo texto, letra por letra, no se dice dos veces.
      nodo.coment = nodo.coment ? nodo.coment + '\n' + parrafo : parrafo;
    }
    return {
      juntas: (n) => ya.has(n),
      pegada(n, h) { if (!seguida.has(n)) seguida.set(n, h); },
      /** Se llega a una jugada que ya estaba. previo: el texto que traía delante. Si la jugada no tenía ningún texto, no hay nada que juntar: se lee como si fuera nueva (false). */
      llegar(h, previo) {
        const t = pegar(texto, previo);
        if (!h.antes && !h.coment) { if (t) h.antes = t === texto ? this.sacar() : t; texto = ''; conNumero = true; return false; }
        const aMedias = !!frasePendiente(t)[1];
        if (aMedias && t !== texto) sinJugadas = t;
        texto = aMedias ? pegar(t, escrita(h)) : t; if (!aMedias) conNumero = true;
        return true;
      },
      comentario(h, t) {
        if (!texto && /^[a-záéíóúüñ,.;:)]/.test(t) && (h.coment || ya.has(h))) { conNumero = true; texto = escrita(h); }
        texto = pegar(texto, t); sinJugadas = ''; conNumero = true;
      },
      /** Se sigue jugando desde una jugada repetida: lo dicho se queda en ella; la frase a medias viaja con la jugada siguiente. */
      seguir(nodo) { const [hecho, cola] = frasePendiente(texto); dejar(nodo, hecho); texto = cola; sinJugadas = sinJugadas ? frasePendiente(sinJugadas)[1] : cola; if (!cola) conNumero = true; },
      /** Se acaba la copia: todo se queda en la jugada en la que está. */
      soltar(nodo) { dejar(nodo, texto); texto = ''; sinJugadas = ''; conNumero = true; },
      /** La copia se separa de lo que ya había: la frase a medias presenta la primera jugada nueva (tras «Por ejemplo:» sobran las jugadas ya sabidas). */
      sacar() { const t = /:$/.test(sinJugadas) ? sinJugadas : texto; texto = ''; sinJugadas = ''; conNumero = true; return t; },
      suelto: dejar,
    };
  }

  /** Lee una partida PGN (con variantes y comentarios) y la devuelve como árbol. */
  function leerPGN(texto) {
    const tags = leerEtiquetas(texto);
    const cuerpo = texto.replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\]\s*$/gm, '');
    // Una posición de salida que no vale (mal escrita, o de una modalidad que no es el ajedrez normal) dejaba la partida sin poder abrirse: se avisa como una jugada ilegal más (V81).
    const errores = []; let fen0 = FEN_INICIAL;
    if (tags.FEN && tags.SetUp !== '0') { const f = fenDeSalida(tags.FEN); fen0 = f.fen; if (!f.bien) errores.push('posición de salida'); }
    const arbol = nuevoArbol(fen0);
    if (errores.length) return { tags, arbol, errores };
    let actual = arbol.raiz; const pila = []; let saltar = 0, i = 0, inicio = true, previo = '', previoG = ''; const n = cuerpo.length;
    // repetida: se está en una jugada a la que se ha llegado otra vez. reciente: la jugada cuyo texto se acaba de leer, sin nada en medio.
    const J = juntador(cuerpo); let repetida = false, reciente = null;
    while (i < n) {
      const c = cuerpo[i];
      if (c === '{') {
        const fin = cuerpo.indexOf('}', i); const com = cuerpo.slice(i + 1, fin < 0 ? n : fin); i = fin < 0 ? n : fin + 1;
        if (saltar) continue;
        const clk = /\[%clk\s+([\d:.]+)\]/.exec(com);
        if (clk && actual.padre) actual.clk = relojASegundos(clk[1]);
        const ev = /\[%eval\s+(#?-?[\d.]+)/.exec(com);
        if (ev && actual.padre) actual.ev = ev[1];
        // Flechas y casillas de colores de ChessBase y Lichess ([%cal …], [%csl …]) y cualquier otra marca que no sea el reloj ni la valoración:
        // no se enseñan, pero se conservan tal cual para que no se pierdan al guardar la partida (V81).
        const graf = (com.match(/\[%(?!clk\b|eval\b)[^\]]*\]/g) || []).join(' ').replace(/[{}]/g, '');
        if (graf) { if (inicio && pila.length) previoG = previoG ? previoG + ' ' + graf : graf; else actual.graf = actual.graf ? actual.graf + ' ' + graf : graf; }
        const limpio = com.replace(/\[%[^\]]*\]/g, '').split(PARRAFO).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
        if (!limpio) continue;
        // Al empezar una variante, el comentario va delante de su primera jugada; al empezar la partida, es la introducción.
        if (inicio && pila.length) previo = previo ? previo + ' ' + limpio : limpio;
        else if (repetida && actual.padre) J.comentario(actual, limpio);
        else { actual.coment = actual.coment ? actual.coment + (J.juntas(actual) ? '\n' : ' ') + limpio : limpio; reciente = actual; }
        continue;
      }
      if (c === ';') { const fin = cuerpo.indexOf('\n', i); i = fin < 0 ? n : fin + 1; continue; }
      if (c === '(') { i++; if (saltar || !actual.padre) { saltar++; continue; }
        if (inicio && previo && pila.length) J.suelto(pila[pila.length - 1][0], previo); else if (repetida) J.soltar(actual);
        pila.push([actual, repetida]); actual = actual.padre; repetida = false; reciente = null; inicio = true; previo = ''; previoG = ''; continue; }
      if (c === ')') { i++; if (saltar) { saltar--; continue; }
        if (repetida) J.soltar(actual);
        const solo = inicio ? previo : ''; previo = ''; previoG = ''; reciente = null;
        if (pila.length) { [actual, repetida] = pila.pop(); if (solo) J.suelto(actual, solo); }   // Una variante que solo trae texto, sin jugadas.
        inicio = false; continue; }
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
      // Lo que algunos programas escriben entre las jugadas y no es una jugada (V81): antes cortaba la lectura de la partida en ese punto.
      // La jugada nula de ChessBase («Z0») es «--». Las valoraciones escritas con signos pasan a ser la valoración de la jugada anterior. «e.p.» y los jaques sueltos se saltan.
      if (/^(Z0|0000|@@@@)$/.test(tok)) tok = '--';
      if (Object.prototype.hasOwnProperty.call(SIGNO_SUELTO, tok)) { const g = SIGNO_SUELTO[tok]; if (actual.padre && !actual.nags.includes(g)) actual.nags.push(g); continue; }
      if (/^(e\.?p\.?|\+{1,2}|#)$/i.test(tok)) continue;
      if (repetida) J.seguir(actual);
      const cuantas = arbol.sig, h = agregar(arbol, actual, tok);
      if (!h) {
        // Jugada ilegal: en la línea principal se deja de leer; en una variante se salta lo que queda de ella.
        errores.push(tok);
        if (repetida) J.soltar(actual); else if (previo && pila.length) J.suelto(pila[pila.length - 1][0], previo);
        previo = ''; previoG = ''; reciente = null;
        if (!pila.length) { repetida = false; break; }
        [actual, repetida] = pila.pop(); saltar = 1; continue;
      }
      if (signo && SIGNO_A_NAG[signo[0]] && !h.nags.includes(SIGNO_A_NAG[signo[0]])) h.nags.push(SIGNO_A_NAG[signo[0]]);
      if (reciente === actual) J.pegada(actual, h);
      if (arbol.sig === cuantas) repetida = J.llegar(h, previo);
      else { const t = repetida ? J.sacar() : previo; if (t) h.antes = t; repetida = false; }
      previo = ''; reciente = null;
      if (previoG) { if (!h.grafAntes) h.grafAntes = previoG; else if (!h.grafAntes.includes(previoG)) h.grafAntes += ' ' + previoG; previoG = ''; }
      inicio = false;
      actual = h;
    }
    if (repetida) J.soltar(actual);
    return { tags, arbol, errores };
  }

  /** Copia en «dst» las ramas de «src» que falten. */
  function fusionar(arbol, src, dst, marcas) {
    for (const c of src.hijos) {
      const h = agregar(arbol, dst, c.san, marcas);
      if (!h) continue;
      if (marcas && marcas.deLichess) { const t = [c.antes, c.coment].filter(Boolean).join(' '); if (t && !h.comLi) h.comLi = t; if (c.ev != null) h.ev = c.ev; fusionar(arbol, c, h, marcas); continue; }
      if (c.coment && !h.coment) h.coment = c.coment;
      if (c.antes && !h.antes) h.antes = c.antes;
      if (c.graf && !h.graf) h.graf = c.graf;
      if (c.grafAntes && !h.grafAntes) h.grafAntes = c.grafAntes;
      if (c.nags.length && !h.nags.length) h.nags = c.nags.slice();
      if (c.clk != null && h.clk == null) h.clk = c.clk;
      fusionar(arbol, c, h, marcas);
    }
  }

  /**
   * Pone al día la línea oficial con el PGN recién llegado. Lo que el usuario movió por su cuenta se queda
   * como variante. Devuelve la última jugada oficial y las que son nuevas.
   */
  function sincronizarOficial(arbol, pgn, op) {
    op = op || {};
    const leido = leerPGN(pgn), antes = new Set();
    for (const x of arbol.porId.values()) if (x.oficial) { antes.add(x.id); x.oficial = false; }
    let n = arbol.raiz, t = leido.arbol.raiz; const nuevas = [];
    if (t.fen !== n.fen && arbol.porId.size === 1) n.fen = t.fen;
    if (op.propio && t.coment) n.coment = t.coment;
    if (op.propio && t.graf) n.graf = t.graf;
    while (t.hijos[0]) {
      const tp = t; t = t.hijos[0];
      const h = agregar(arbol, n, t.san);
      if (!h) break;
      h.oficial = true; h.mio = false;
      if (t.clk != null) h.clk = t.clk;
      if (t.ev != null && (op.propio || op.lichess || op.valoraciones)) h.ev = t.ev;
      // Lo que no es la partida misma. De una retransmisión es el análisis de Lichess y solo entra si se pide; de un análisis guardado, es del usuario.
      if (op.propio) { if (t.coment) h.coment = t.coment; if (t.antes) h.antes = t.antes; if (t.nags.length) h.nags = t.nags.slice(); if (t.graf) h.graf = t.graf; if (t.grafAntes) h.grafAntes = t.grafAntes; }
      else if (op.lichess && t.coment) h.comLi = t.coment;
      n.hijos = [h].concat(n.hijos.filter((x) => x !== h));
      if (!antes.has(h.id)) nuevas.push(h);
      if (op.propio || op.lichess) for (const lateral of tp.hijos.slice(1)) {
        const marcas = op.propio ? { mio: true } : { deLichess: true }, r = agregar(arbol, n, lateral.san, marcas);
        if (r) { if (!op.propio) { if (lateral.coment) r.comLi = lateral.coment; if (lateral.ev != null) r.ev = lateral.ev; } else { if (lateral.coment) r.coment = lateral.coment; if (lateral.antes) r.antes = lateral.antes; if (lateral.nags.length) r.nags = lateral.nags.slice(); if (lateral.graf) r.graf = lateral.graf; if (lateral.grafAntes) r.grafAntes = lateral.grafAntes; } fusionar(arbol, lateral, r, marcas); }
      }
      n = h;
    }
    // Jugadas que eran de la partida y ya no lo son: el operador de la retransmisión ha corregido una jugada mal transmitida (V81). Antes se quedaban para siempre
    // como una variante que nadie había puesto (y Siguiente abría el cuadro de variantes). Se quitan, salvo que el usuario haya añadido algo suyo en ellas o detrás de ellas.
    const algoMio = (x) => x.mio || !!x.coment || !!x.antes || (x.nags && x.nags.length > 0) || x.hijos.some(algoMio);
    let quitadas = 0;
    for (const id of antes) { const x = arbol.porId.get(id); if (x && !x.oficial && x.padre && !algoMio(x)) { borrarRama(arbol, x); quitadas++; } }
    return { tags: leido.tags, ultimo: n, nuevas, errores: leido.errores, quitadas };
  }

  const ORDEN_TAGS = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];

  /**
   * Escribe la partida. Lo que se incluye, cada cosa por separado:
   *   mios: variantes, comentarios y valoraciones del usuario. lichess: variantes, comentarios y valoraciones de Lichess. tiempos: los relojes.
   *   analisis: atajo para mios y lichess a la vez.
   */
  function escribirPGN(arbol, tags, op) {
    op = Object.assign({}, op || {});
    if (op.analisis) { op.mios = true; op.lichess = true; }
    const t = Object.assign({ Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?', Result: '*' }, tags);
    if (arbol.raiz.fen !== FEN_INICIAL) { t.SetUp = '1'; t.FEN = arbol.raiz.fen; }
    const claves = ORDEN_TAGS.concat(Object.keys(t).filter((k) => !ORDEN_TAGS.includes(k)));
    const cab = claves.map((k) => '[' + k + ' "' + String(t[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]').join('\n');
    const piezas = [];
    // Cada jugada es de la partida, de Lichess o del usuario (en una base propia, todo es del usuario).
    const entra = (x) => x.oficial || (x.deLichess && !x.mio ? !!op.lichess : !!op.mios);
    const hayOficial = arbol.raiz.hijos.some((h) => h.oficial);
    // En una base propia la línea principal es siempre la primera; en una retransmisión, la partida y, si se piden, las jugadas añadidas al final.
    const sig = (x) => x.hijos.find((h) => h.oficial) || (hayOficial ? x.hijos.find(entra) : x.hijos[0]) || null;
    const limpio = (c) => c.replace(/[{}]/g, '').split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join(PARRAFO);
    function comentario(nodo) {
      const p = [];
      if (op.lichess && nodo.ev != null) p.push('[%eval ' + nodo.ev + ']');
      if (op.tiempos && nodo.clk != null) p.push('[%clk ' + segundosAReloj(nodo.clk) + ']');
      if (op.mios && nodo.graf) p.push(limpio(nodo.graf));
      if (op.lichess && nodo.comLi) p.push(limpio(nodo.comLi));
      if (op.mios && nodo.coment) p.push(limpio(nodo.coment));
      return p.length ? '{ ' + p.join(' ') + ' }' : '';
    }
    function linea(nodo, forzarNumero) {
      let n = nodo, forzar = forzarNumero;
      while (n) {
        if (op.mios && (n.antes || n.grafAntes)) { piezas.push('{ ' + [n.grafAntes, n.antes].filter(Boolean).map(limpio).join(' ') + ' }'); forzar = true; }
        if (n.color === 'w') piezas.push(n.num + '.'); else if (forzar) piezas.push(n.num + '...');
        piezas.push(n.san);
        if (op.mios) for (const g of n.nags) piezas.push('$' + g);
        const com = comentario(n); if (com) piezas.push(com);
        forzar = !!com;
        if (n === sig(n.padre)) {
          for (const v of n.padre.hijos) if (v !== n && entra(v)) { piezas.push('('); linea(v, true); piezas.push(')'); forzar = true; }
        }
        n = sig(n);
      }
    }
    const primero = sig(arbol.raiz);
    const intro = [op.mios && arbol.raiz.graf ? limpio(arbol.raiz.graf) : '', op.lichess && arbol.raiz.comLi ? limpio(arbol.raiz.comLi) : '', op.mios && arbol.raiz.coment ? limpio(arbol.raiz.coment) : ''].filter(Boolean).join(' ');
    if (intro) piezas.push('{ ' + intro + ' }');
    if (primero) linea(primero, true);
    piezas.push(t.Result);
    const filas = []; let fila = '';
    for (const p of piezas) { if (fila && (fila + ' ' + p).length > 80) { filas.push(fila); fila = p; } else fila = fila ? fila + ' ' + p : p; }
    if (fila) filas.push(fila);
    return cab + '\n\n' + filas.join('\n').replace(/\( /g, '(').replace(/ \)/g, ')') + '\n';
  }

  /**
   * Recorre el texto de uno o muchos PGN sin interpretar las jugadas (sirve para rondas y torneos enteros).
   * Devuelve qué trae (tiempos, análisis) y el texto dejando solo lo pedido: op.tiempos, op.analisis.
   * Las cabeceras no se tocan. Todo comentario queda cerrado con su llave.
   */
  function filtrarPGN(texto, op) {
    op = op || {};
    const hay = { tiempos: false, analisis: false }, salida = [];
    let cuerpo = [];
    function volcar() {
      if (!cuerpo.length) return;
      const t = cuerpo.join('\n'), n = t.length; cuerpo = [];
      let i = 0, hondo = 0, r = '';
      while (i < n) {
        const c = t[i];
        if (c === '{') {
          let fin = t.indexOf('}', i); if (fin < 0) fin = n;
          const com = t.slice(i + 1, fin); i = fin + 1;
          const clk = /\[%clk\s+[^\]]*\]/.exec(com), ev = /\[%eval\s+[^\]]*\]/.exec(com), resto = com.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
          if (clk) hay.tiempos = true; if (ev || resto) hay.analisis = true;
          if (hondo && !op.analisis) continue;
          const p = [];
          if (op.analisis && ev) p.push(ev[0]); if (op.tiempos && clk) p.push(clk[0]); if (op.analisis && resto) p.push(resto);
          if (p.length) r += '{ ' + p.join(' ') + ' }';
          continue;
        }
        if (c === '(') { hay.analisis = true; hondo++; i++; if (op.analisis) r += c; continue; }
        if (c === ')') { if (hondo) hondo--; i++; if (op.analisis) r += c; continue; }
        if (hondo && !op.analisis) { i++; continue; }
        if (c === '$') { let j = i + 1; while (j < n && /\d/.test(t[j])) j++; hay.analisis = true; if (op.analisis) r += t.slice(i, j); i = j; continue; }
        r += c; i++;
      }
      // Sin variantes, los «12...» que quedan sueltos tras quitar un comentario sobran; se dejan los espacios limpios.
      if (!op.analisis) r = r.replace(/(\s)\d+\.\.\.\s+/g, '$1');
      const palabras = r.split(/\s+/).filter(Boolean), filas = []; let fila = '';
      // Los comentarios se reparten por palabras: cada fila queda por debajo de 80 letras.
      for (const p of palabras) { if (fila && (fila + ' ' + p).length > 80) { filas.push(fila); fila = p; } else fila = fila ? fila + ' ' + p : p; }
      if (fila) filas.push(fila);
      salida.push(filas.join('\n'), '');
    }
    for (const fila of texto.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')) {
      if (/^\[\w+\s+"/.test(fila)) { if (cuerpo.length) volcar(); salida.push(fila); }
      else if (!fila.trim()) { if (cuerpo.length) cuerpo.push(''); else if (salida.length && salida[salida.length - 1] !== '') salida.push(''); }
      else cuerpo.push(fila);
    }
    volcar();
    return { hay, texto: salida.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n' };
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
    FEN_INICIAL, COL, NUM, PIEZA, casilla, decirJugada, decirTurno, decirConNumero, evalVisible, evalDicha, lineaDeMotor, textoDeLinea, tieneLichess, tieneTiempos, filtrarPGN, sanVisible, piezasDe, describirPosicion, nombrePieza, balanceDicho,
    NAGS, signosVisibles, signosDichos, ponerNag, promover, partirPGN, leerTexto,
    nuevoArbol, agregar, borrarRama, siguiente, ultimoOficial, finalDeLinea, camino, tieneMias,
    leerEtiquetas, leerPGN, fusionar, sincronizarOficial, escribirPGN, quitarTiempos, nombreDeArchivo,
    relojASegundos, segundosAReloj, Chess,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Nucleo = api;
})(typeof window !== 'undefined' ? window : globalThis);

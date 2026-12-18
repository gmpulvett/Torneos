// Dictar una partida por voz: se dicen las jugadas, en lenguaje fonético («caballo Félix tres») o normal («caballo efe tres», «Cf3»), y la aplicación las apunta.
// Dos partes. Arriba, sin pantalla (se prueba aparte): entender un texto como jugadas legales de una posición. Abajo, la pantalla.
// Cada idioma es una tabla de palabras (IDIOMAS): para añadir otro basta con otra tabla; lo demás no cambia. Solo se carga al entrar en esta pantalla.
(function (root) {
  'use strict';
  const N = root.Nucleo || (root.App && root.App.N) || require('./nucleo.js');

  // ---------- Idiomas ----------
  // Todo en minúsculas y sin tildes. columnas: los nombres del alfabeto fonético y los de las letras. letras: inicial de cada pieza al escribir («Cf3»).
  const IDIOMAS = {
    es: {
      voz: 'es-ES',
      piezas: { rey: 'k', dama: 'q', reina: 'q', torre: 'r', alfil: 'b', caballo: 'n', peon: 'p', damas: 'q', torres: 'r', alfiles: 'b', caballos: 'n', peones: 'p' },
      letras: { r: 'k', d: 'q', t: 'r', a: 'b', c: 'n', k: 'k', q: 'q', n: 'n' },
      columnas: { ana: 'a', bela: 'b', vela: 'b', bella: 'b', cesar: 'c', david: 'd', eva: 'e', felix: 'f', feliz: 'f', gustavo: 'g', hector: 'h', be: 'b', ce: 'c', efe: 'f', ge: 'g', hache: 'h' },
      // Letras sueltas que además son palabras corrientes: solo cuentan como columna si detrás viene un número («a cuatro», «de cinco»).
      dudosas: { a: 'a', de: 'd', e: 'e' },
      numeros: { uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 },
      por: ['por', 'captura', 'toma', 'come', 'x'],
      enroque: ['enroque', 'enroca', 'enrocar', 'enroco', 'roque'], corto: ['corto', 'corta'], largo: ['largo', 'larga'],
      corona: ['corona', 'coronando', 'promociona', 'promocion', 'igual'],
      sobran: ['jaque', 'mate', 'mas', 'la', 'el', 'al', 'del', 'en', 'columna', 'fila', 'paso', 'y', 'con', 'juega', 'jugada', 'blancas', 'negras', 'numero', 'casilla', 'curso', 'dictar', 'dictando', 'dictado', 'boton', 'escuchando', 'pulsa', 'para', 'parar'],
      juntar: [[/\b(al|el|a)\s+f(ilo|il|in|i)\b/g, 'alfil'], [/\b(en|el|un)\s+r+o(que|ck|c|k)\b/g, 'enroque'], [/\benrr+oque\b/g, 'enroque'], [/\bcaba\s+(yo|llo)\b/g, 'caballo'], [/\bpe\s+on\b/g, 'peon']],
      atras: ['atras', 'vuelve', 'volver'], borrar: ['borrar', 'borra', 'borrala'],
    },
  };

  const llano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Cómo suena una palabra, más o menos: para reconocer «vela» o «bella» como «Bela» sin una lista de fallos. */
  function suena(w) {
    return llano(w).replace(/ch/g, '1').replace(/h/g, '').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/qu/g, 'k').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
      .replace(/[zx]/g, 's').replace(/y$/, 'i').replace(/(.)\1+/g, '$1');
  }
  function distancia(a, b) {
    const f = []; for (let j = 0; j <= b.length; j++) f[j] = j;
    for (let i = 1; i <= a.length; i++) { let ant = f[0]; f[0] = i; for (let j = 1; j <= b.length; j++) { const t = f[j]; f[j] = Math.min(f[j] + 1, f[j - 1] + 1, ant + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = t; } }
    return f[b.length];
  }

  const tablas = new Map();
  /** Diccionario de un idioma: palabra -> ficha. Y las mismas por cómo suenan, para las parecidas. */
  function tablaDe(cod) {
    if (tablas.has(cod)) return tablas.get(cod);
    const I = IDIOMAS[cod] || IDIOMAS.es, d = new Map();
    const pon = (w, f) => { if (!d.has(w)) d.set(w, f); };
    for (const w in I.piezas) pon(w, { t: 'P', v: I.piezas[w] });
    for (const w in I.columnas) pon(w, { t: 'F', v: I.columnas[w] });
    for (const w in I.numeros) pon(w, { t: 'R', v: I.numeros[w] });
    for (const w of I.por) pon(w, { t: 'X' });
    for (const w of I.enroque) pon(w, { t: 'ENR' });
    for (const w of I.corto) pon(w, { t: 'CORTO' });
    for (const w of I.largo) pon(w, { t: 'LARGO' });
    for (const w of I.corona) pon(w, { t: 'CORONA' });
    for (const w of I.atras) pon(w, { t: 'CMD', v: 'atras' });
    for (const w of I.borrar) pon(w, { t: 'CMD', v: 'borrar' });
    for (const w of I.sobran) pon(w, { t: 'IGN' });
    const son = [], igual = new Map(); for (const [w, f] of d) if (f.t !== 'IGN') { if (w.length >= 4) son.push([suena(w), f]); if (w.length >= 3 && !igual.has(suena(w))) igual.set(suena(w), f); }
    const T = { I, d, son, igual }; tablas.set(cod, T); return T;
  }

  /** Una palabra escrita como en la notación: «e4», «Cf3», «exd5», «Tad1», «e8=D», «O-O». Devuelve sus fichas, o null. */
  function notacion(w, I) {
    const s = w.replace(/[+#!?]+$/g, '');
    if (/^(o-o-o|0-0-0)$/i.test(s)) return [{ t: 'ENR' }, { t: 'LARGO' }];
    if (/^(o-o|0-0)$/i.test(s)) return [{ t: 'ENR' }, { t: 'CORTO' }];
    if (/^[1-8]$/.test(s)) return [{ t: 'R', v: +s }];
    const m = /^([A-Za-z]?)([a-hA-H]?)([1-8]?)([xX:]?)([a-hA-H])([1-8])(?:=?([A-Za-z]))?$/.exec(s);
    if (!m) return null;
    const fichas = (pieza, col) => {
      const l = [];
      if (pieza) l.push({ t: 'P', v: pieza });
      if (col) l.push({ t: 'F', v: col.toLowerCase() });
      if (m[3]) l.push({ t: 'R', v: +m[3], origen: true });
      if (m[4]) l.push({ t: 'X' });
      l.push({ t: 'F', v: m[5].toLowerCase() }, { t: 'R', v: +m[6] });
      if (m[7]) { const p = I.letras[m[7].toLowerCase()]; if (!p) return null; l.push({ t: 'CORONA' }, { t: 'P', v: p }); }
      return l;
    };
    const a = m[1], b = m[2];
    if (!a) return fichas(null, b);
    const pieza = I.letras[a.toLowerCase()], esCol = /[a-h]/i.test(a);
    // «Cf3» (mayúscula y luego minúscula) es pieza seguro. «cd4» o «CD4» puede ser el caballo a d4 o el peón de c que toma en d4: decide la posición.
    const claro = a === a.toUpperCase() && (b + m[5]) === (b + m[5]).toLowerCase() && s !== s.toUpperCase();
    if (pieza && (claro || !esCol)) return fichas(pieza, b);
    if (esCol && !b) { const peon = fichas(null, a); return pieza ? [{ t: 'AMB', alts: [fichas(pieza, ''), peon] }] : peon; }
    return pieza ? fichas(pieza, b) : null;
  }

  /** El texto, hecho fichas: pieza (P), columna (F), número (R), por (X), enroque, corona, orden, relleno (IGN) y lo que no se entiende (?). */
  function fichasDe(texto, cod) {
    const T = tablaDe(cod), I = T.I;
    let t = String(texto || '').replace(/[“”«»"']/g, ' ').replace(/(^|\s)\d+\.+\s*/g, ' ').replace(/[,;.¿?¡!()]+(\s|$)/g, ' ');
    let ll = ' ' + llano(t) + ' ';
    for (const [de, a] of I.juntar) ll = ll.replace(de, a);
    // Se trabaja con las palabras tal como llegaron (por las mayúsculas de «Cf3») emparejadas con su forma llana; si al juntar cambió el número de palabras, solo con la llana.
    const pegada = (x) => x.replace(/(^|\s)([^\s\d]{3,})([1-8])(?=\s|$)/g, (todo, a, b, c) => (notacion(b + c, I) ? todo : a + b + ' ' + c));
    t = pegada(t); ll = pegada(ll);
    const crudas = t.trim().split(/\s+/).filter(Boolean), llanas = ll.trim().split(/\s+/).filter(Boolean);
    const pares = crudas.length === llanas.length ? crudas.map((c, i) => [c, llanas[i]]) : llanas.map((x) => [x, x]);
    const fs = [];
    for (let i = 0; i < pares.length; i++) {
      const [cruda, w] = pares[i], sig = pares[i + 1] ? pares[i + 1][1] : '';
      const sigNum = /^[1-8]$/.test(sig) || (T.d.get(sig) || {}).t === 'R';
      if (I.dudosas[w]) {
        // Es columna si detrás viene un número («a cuatro»), un «por» («a por b cuatro») o si va detrás de un «de» que no lo era («torre de a a d uno»).
        const ant = i > 0 ? pares[i - 1][1] : '', trasDe = I.dudosas[ant] && fs.length && fs[fs.length - 1].t === 'IGN' && ant !== w;
        const esCol = sigNum || I.por.includes(sig) || trasDe;
        fs.push(esCol ? { t: 'F', v: I.dudosas[w], w } : { t: 'IGN', w }); continue;
      }
      if (/^[a-h]$/.test(w)) { fs.push({ t: 'F', v: w, w }); continue; }
      const f = T.d.get(w); if (f) { fs.push(Object.assign({ w }, f)); continue; }
      const n = notacion(cruda, I); if (n) { for (const x of n) fs.push(Object.assign({ w: cruda }, x)); continue; }
      if (/^\d+$/.test(w)) { fs.push({ t: 'IGN', w }); continue; }
      // Palabra que no es del vocabulario: la que suena casi igual, si hay una sola y la palabra no es muy corta.
      const s = suena(w), tope = s.length >= 7 ? 2 : 1; let mejor = null, d1 = 9, empate = false;
      if (w.length >= 3 && T.igual.has(s)) { fs.push(Object.assign({ w, parecida: true }, T.igual.get(s))); continue; }
      if (s.length >= 4) for (const [k, fk] of T.son) { const d = distancia(s, k); if (d < d1) { d1 = d; mejor = fk; empate = false; } else if (d === d1 && fk.v !== mejor.v) empate = true; }
      if (mejor && d1 <= tope && !empate) fs.push(Object.assign({ w, parecida: true }, mejor)); else fs.push({ t: '?', w });
    }
    return fs;
  }

  /** Las jugadas legales que casan con una descripción. */
  function casan(legales, d) {
    return legales.filter((m) => {
      if (d.enroque) return d.enroque === 'k' ? m.flags.includes('k') : d.enroque === 'q' ? m.flags.includes('q') : m.flags.includes('k') || m.flags.includes('q');
      if (m.flags.includes('k') || m.flags.includes('q')) return false;
      if (m.piece !== d.pieza) return false;
      if (d.a.length === 2 ? m.to !== d.a : m.to[0] !== d.a) return false;
      if (d.deCol && m.from[0] !== d.deCol) return false;
      if (d.deFila && +m.from[1] !== d.deFila) return false;
      if (d.toma && !(m.captured || m.flags.includes('e'))) return false;
      if (m.promotion && m.promotion !== (d.corona || 'q')) return false;
      if (d.corona && !m.promotion) return false;
      return true;
    });
  }

  /**
   * Intenta leer UNA jugada que empiece en la ficha i. Devuelve { jugada, fin, lenta } (fin: primera ficha que ya no es suya),
   * { duda, fin } si lo dicho vale para varias jugadas, o null si ahí no empieza ninguna jugada legal.
   * lenta: lo dicho puede seguir («Eva ocho… caballo», «enroque… largo», «Eva por David… cinco»): conviene esperar un poco más antes de darla por buena.
   */
  function unaJugada(fs, i, legales) {
    const f0 = fs[i];
    if (f0.t === 'AMB') {
      for (const alt of f0.alts) { const r = unaJugada(alt.concat(fs.slice(i + 1)), 0, legales); if (r && r.jugada) return Object.assign(r, { fin: i + 1 + Math.max(0, r.fin - alt.length) }); }
      return null;
    }
    const salta = (j) => { while (j < fs.length && fs[j].t === 'IGN') j++; return j; };
    if (f0.t === 'ENR') {
      let j = salta(i + 1), lado = '';
      if (j < fs.length && (fs[j].t === 'CORTO' || fs[j].t === 'LARGO')) { lado = fs[j].t === 'CORTO' ? 'k' : 'q'; j++; } else j = i + 1;
      const c = casan(legales, { enroque: lado || 'x' });
      if (c.length === 1) return { jugada: c[0], fin: j, lenta: !lado };
      return c.length ? { duda: 'Hay enroque corto y enroque largo: di cuál.', fin: j } : null;
    }
    const d = { pieza: 'p' }; let j = i, hayPieza = false;
    if (f0.t === 'P') { d.pieza = f0.v; hayPieza = true; j = salta(i + 1); }
    let duda = null;
    // Se van leyendo columnas, números y «por» hasta completar una casilla de llegada que dé una jugada legal. Lo anterior a ella dice de dónde sale la pieza.
    for (let pasos = 0; j < fs.length && pasos < 8; pasos++) {
      const f = fs[j];
      if (f.t === 'X') { d.toma = true; j = salta(j + 1); continue; }
      if (f.t === 'R') { d.deFila = f.v; j = salta(j + 1); continue; }
      if (f.t !== 'F') break;
      const k = salta(j + 1), conNum = k < fs.length && fs[k].t === 'R' && !fs[k].origen;
      if (conNum) {
        const casilla = f.v + fs[k].v; let fin = k + 1;
        const base = Object.assign({}, d, { a: casilla });
        // ¿Viene detrás la pieza en la que corona? («corona dama», «igual caballo» o la pieza a secas)
        let z = salta(fin), corona = null, finCorona = fin;
        if (base.pieza === 'p' && (casilla[1] === '8' || casilla[1] === '1')) {
          if (z < fs.length && fs[z].t === 'CORONA') z = salta(z + 1);
          if (z < fs.length && fs[z].t === 'P' && fs[z].v !== 'p' && fs[z].v !== 'k') { corona = fs[z].v; finCorona = z + 1; }
        }
        const c = casan(legales, Object.assign({}, base, corona ? { corona } : null));
        if (c.length === 1) {
          // «al paso», «jaque» y «mate» que vengan detrás son de esta jugada.
          let f2 = corona ? finCorona : fin; f2 = salta(f2);
          return { jugada: c[0], fin: corona ? Math.max(finCorona, f2) : f2, lenta: !!c[0].promotion && !corona };
        }
        if (c.length > 1 && !duda) duda = { duda: 'Hay ' + c.length + ' jugadas que valen para eso. Di de qué columna sale la pieza.', fin };
        // No es la llegada: era la casilla de salida («caballo Bela uno a David dos»).
        d.deCol = f.v; d.deFila = fs[k].v; j = salta(k + 1); continue;
      }
      // Columna sin número. Peón que toma, dicho corto («Eva por David»): vale si detrás no hay más de esta jugada.
      if (d.pieza === 'p' && !hayPieza && d.deCol && d.toma && (k >= fs.length || fs[k].t !== 'R')) {
        const c = casan(legales, Object.assign({}, d, { a: f.v }));
        if (c.length === 1) return { jugada: c[0], fin: k, lenta: true };
        if (c.length > 1 && !duda) duda = { duda: 'Hay ' + c.length + ' capturas posibles. Di la casilla entera.', fin: k };
      }
      d.deCol = f.v; delete d.deFila; j = k;
    }
    return duda;
  }

  /**
   * Entiende un texto como jugadas seguidas a partir de una posición.
   * op.desde: ficha por la que empezar (para un texto que va creciendo). op.idioma. op.ecos: jugadas que acaba de decir el lector (no se apuntan si se oyen).
   * Devuelve { jugadas: [{ jugada, fin, lenta }], orden, sobra, duda, fichas, fin }.
   */
  function entender(fen, texto, op) {
    op = op || {};
    const fs = fichasDe(texto, op.idioma || 'es'), R = { jugadas: [], orden: null, sobra: [], duda: '', fichas: fs.length, fin: op.desde || 0 };
    const utiles = fs.slice(op.desde || 0).filter((f) => f.t !== 'IGN');
    if (utiles.length && utiles.every((f) => f.t === 'CMD') ) { R.orden = utiles[utiles.length - 1].v; R.fin = fs.length; return R; }
    let ch; try { ch = new N.Chess(fen); } catch (e) { return R; }
    let i = op.desde || 0, raras = [];
    while (i < fs.length) {
      const f = fs[i];
      if (f.t === 'IGN' || f.t === 'CMD') { i++; continue; }
      if (f.t === '?') { raras.push(f.w); R.sobra.push(f.w); i++; continue; }
      const legales = ch.moves({ verbose: true });
      const r = unaJugada(fs, i, legales);
      if (r && r.jugada) {
        // Una palabra que no se entendió justo antes de una jugada de peón puede ser la pieza mal oída: mejor no apuntar un peón por error.
        if (raras.length && r.jugada.piece === 'p' && fs[i].t !== 'P') { R.duda = 'No he entendido «' + raras.join(' ') + '».'; break; }
        raras = [];
        ch.move({ from: r.jugada.from, to: r.jugada.to, promotion: r.jugada.promotion });
        R.jugadas.push({ jugada: r.jugada, fin: r.fin, lenta: !!r.lenta }); i = r.fin; R.fin = i;
        continue;
      }
      if (r && r.duda && !R.duda) R.duda = r.duda;
      R.sobra.push(f.w || f.t); raras = []; i++;
      // Una pieza que no da jugada legal se lleva consigo su casilla: si no, «alfil César cuatro» acabaría apuntando el peón a César cuatro.
      if (f.t === 'P') {
        while (i < fs.length && (fs[i].t === 'IGN' || fs[i].t === 'X')) i++;
        if (i < fs.length && fs[i].t === 'R') { R.sobra.push(fs[i].w); i++; }
        if (i < fs.length && fs[i].t === 'F') { R.sobra.push(fs[i].w); i++; if (i < fs.length && fs[i].t === 'R') { R.sobra.push(fs[i].w); i++; } }
      }
    }
    return R;
  }

  const Dictado = { IDIOMAS, entender, fichasDe, suena };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Dictado; return; }
  root.Dictado = Dictado;

  // =====================================================================================================================
  // La pantalla
  // =====================================================================================================================
  const A = root.App, el = A.el, aj = A.aj;
  const Rec = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /** La jugada tal como se dice, con su número delante siempre. */
  function dicha(n) { return n.num + (n.color === 'b' ? ', negras, ' : ', ') + N.decirJugada(n, aj.fonetico); }

  function tableroPequeno() {
    const caja = el('div', { class: 'escTablero', 'aria-hidden': 'true' }), cs = [];
    for (let f = 7; f >= 0; f--) for (let c = 0; c < 8; c++) { const d = el('div', { class: (f + c) % 2 ? 'cl' : 'os' }); cs[f * 8 + c] = d; caja.append(d); }
    return {
      caja,
      pintar(fen, ultima) {
        const mapa = {}; for (const p of N.piezasDe(fen)) mapa[p.casilla] = p.color + p.tipo;
        for (let k = 0; k < 64; k++) {
          const nombre = 'abcdefgh'[k & 7] + ((k >> 3) + 1), cod = mapa[nombre] || '';
          if (cs[k].dataset.p !== cod) { cs[k].dataset.p = cod; cs[k].innerHTML = cod ? '<svg viewBox="0 0 45 45">' + root.PIEZAS[cod] + '</svg>' : ''; }
          cs[k].classList.toggle('ult', !!ultima && (ultima.from === nombre || ultima.to === nombre));
        }
      },
    };
  }

  Dictado.abrir = async function () {
    A.titulo('Dictar partida (beta)', 'Dictar partida');
    const idioma = 'es';
    let arbol = N.nuevoArbol(), nodo = arbol.raiz, rec = null, escuchando = false, vivo = true, terminada = false, vela = null;
    let relojCampo = null;
    const rutaBorrador = 'nueva/dic' + Date.now().toString(36);
    const ecos = [];                // lo que acaba de decir el lector: si el micrófono lo oye, no es una jugada nueva
    const porTrozo = new Map();     // de cada trozo que va reconociendo el teléfono: hasta qué ficha está ya atendido

    const estado = el('p', { class: 'escEstado', id: 'dicEstado', tabindex: '-1', text: '' });
    const mini = tableroPequeno();
    const lineaJugadas = el('p', { class: 'escJugadas nota', 'aria-hidden': 'true' });
    const oido = el('p', { class: 'nota dicOido', 'aria-hidden': 'true' });
    const bMicro = el('button', { type: 'button', class: 'destacado', id: 'dicMicro', text: 'Empezar a dictar', onclick: alternar });
    let dictadoAlgo = false;
    const campo = el('input', { id: 'dicCampo', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
    const bAtras = el('button', { type: 'button', id: 'dicAtras', text: 'Volver una jugada atrás', onclick: () => conPausa(() => atras()) });
    const bBorrar = el('button', { type: 'button', id: 'dicBorrar', text: 'Borrar la última jugada', onclick: () => conPausa(() => borrar()) });

    // Diario de la sesión: lo que entendió el teléfono y lo que se apuntó. No sale del móvil si no se comparte a mano.
    const diario = (() => { try { return JSON.parse(sessionStorage.getItem('dc.dicDiario') || '[]'); } catch (e) { return []; } })();
    const t0 = performance.now();
    function apunta(t) { diario.push(((performance.now() - t0) / 1000).toFixed(1) + ' ' + t); if (diario.length > 500) diario.splice(0, diario.length - 500); try { sessionStorage.setItem('dc.dicDiario', JSON.stringify(diario)); } catch (e) { /* sin sitio */ } }
    async function compartirInforme() {
      const t = 'Informe del dictado de Ajedrez en vivo (beta)\n' + new Date().toLocaleString('es') + '\n' + navigator.userAgent + '\nReconocedor de voz en la página: ' + (Rec ? 'sí' : 'no') + '\n' + diario.join('\n');
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); A.decir('Informe copiado. Pégalo en un mensaje.', { ya: true }); } catch (e) { A.ventana('Informe del dictado', [el('p', { class: 'nota', text: 'Copia este texto y envíalo.' }), el('textarea', { text: t, readonly: '' })]); }
    }

    let ultimoAviso = '', ultimoAvisoEn = 0;
    function decir(t, ya) { estado.textContent = t; ultimoAviso = t; ultimoAvisoEn = performance.now(); A.decir(t, ya ? { ya: true } : undefined); }
    function eco(n) { ecos.push({ pieza: n.piece, a: n.to, enroque: /^O-O/.test(n.san) ? n.san.replace(/[+#]/g, '') : '', hasta: performance.now() + 1200 + N.decirJugada(n, aj.fonetico).length * 80 }); if (ecos.length > 12) ecos.shift(); }
    function esEco(m) { const ahora = performance.now(); return ecos.some((e) => ahora < e.hasta && (e.enroque ? e.enroque === m.san.replace(/[+#]/g, '') : e.pieza === m.piece && e.a === m.to)); }

    function pintar() {
      mini.pintar(nodo.fen, nodo.padre ? nodo : null);
      const c = N.camino(nodo); lineaJugadas.textContent = c.length ? N.textoDeLinea(c.slice(-12)) : 'Sin jugadas todavía.';
      bAtras.disabled = !nodo.padre; bBorrar.disabled = !nodo.padre;
      bBorrar.textContent = nodo.padre ? 'Borrar la jugada ' + N.sanVisible(nodo.san) : 'Borrar la última jugada';
      bBorrar.setAttribute('aria-label', nodo.padre ? 'Borrar la jugada ' + N.decirJugada(nodo, aj.fonetico) : 'Borrar la última jugada');
    }

    /** Apunta jugadas ya entendidas (objetos de jugada legal, en orden). Dice cada una, para confirmar. */
    function apuntar(lista, origen) {
      const dichas = [];
      for (const m of lista) {
        const variante = nodo.hijos.length > 0 && !nodo.hijos.some((x) => x.from === m.from && x.to === m.to && (x.promotion || '') === (m.promotion || ''));
        const h = N.agregar(arbol, nodo, { from: m.from, to: m.to, promotion: m.promotion }, { mio: true });
        if (!h) break;
        nodo = h; eco(h); dichas.push((variante ? 'Nueva variante. ' : '') + dicha(h));
      }
      if (!dichas.length) return;
      apunta(origen + ': ' + lista.map((m) => m.san).join(' '));
      pintar(); guardarBorrador();
      let t = dichas.join('. ') + '.';
      const fin = new N.Chess(nodo.fen);
      if (fin.isCheckmate()) t += ' Jaque mate. Cuando quieras, pulsa Partida completada.';
      else if (fin.isStalemate()) t += ' Rey ahogado: tablas. Cuando quieras, pulsa Partida completada.';
      estado.textContent = t; ultimoAviso = t; ultimoAvisoEn = performance.now(); A.decir(t, { ya: true, espera: 120 });
    }
    function atras(deVoz) {
      if (!nodo.padre) { decir('Estás en la posición inicial.', true); return; }
      nodo = nodo.padre; pintar(); apunta('atras' + (deVoz ? ' (voz)' : ''));
      decir('Atrás. ' + (nodo.padre ? 'Estás después de ' + dicha(nodo) + '.' : 'Posición inicial.') + ' La jugada no se ha borrado.', true);
    }
    function borrar(deVoz) {
      if (!nodo.padre) { decir('No hay ninguna jugada que borrar.', true); return; }
      const mala = nodo, texto = N.decirJugada(mala, aj.fonetico); nodo = N.borrarRama(arbol, mala) || arbol.raiz;
      if (!arbol.porId.has(nodo.id)) nodo = arbol.raiz;
      pintar(); guardarBorrador(); apunta('borrada ' + mala.san + (deVoz ? ' (voz)' : ''));
      decir('Borrada ' + texto + '. ' + (nodo.padre ? 'La última es ' + dicha(nodo) + '.' : 'No queda ninguna jugada.'), true);
    }

    // ----- Texto que llega (del micrófono o del campo) -----
    /** Un trozo de lo que va reconociendo el teléfono. El texto crece mientras se habla: se atiende desde donde se quedó. */
    function trozo(clave, texto, firme) {
      let s = porTrozo.get(clave); if (!s) { s = { hecho: 0, reloj: null, visto: '' }; porTrozo.set(clave, s); }
      oido.textContent = texto ? 'Oído: ' + texto : '';
      const r = entender(nodo.fen, texto, { idioma, desde: Math.min(s.hecho, 400) });
      clearTimeout(s.reloj); s.reloj = null;
      if (r.orden) { if (firme) { s.hecho = r.fichas; apunta('orden «' + texto + '»'); if (r.orden === 'atras') atras(true); else borrar(true); } return; }
      if (!r.jugadas.length) {
        if (firme && (r.duda || r.sobra.length)) { s.hecho = r.fichas; apunta('no entendido «' + texto + '»' + (r.duda ? ' (' + r.duda + ')' : '')); decir(r.duda || 'No he entendido «' + r.sobra.join(' ') + '».', true); }
        return;
      }
      const jugar = () => {
        s.reloj = null; if (!vivo) return;
        const buenas = [];
        for (const x of r.jugadas) { if (!buenas.length && esEco(x.jugada)) { apunta('eco del lector, no se apunta: ' + x.jugada.san); s.hecho = x.fin; return; } buenas.push(x.jugada); s.hecho = x.fin; }
        apuntar(buenas, firme ? 'voz' : 'voz (al vuelo)');
        if (firme && r.duda) decir(estado.textContent + ' ' + r.duda);
      };
      // Mientras se sigue hablando el texto puede cambiar: se espera a que lleve un momento igual. Lo que puede continuar («enroque…», «Eva ocho…»), algo más.
      const ultima = r.jugadas[r.jugadas.length - 1], marca = r.jugadas.map((x) => x.jugada.san).join(' ') + '|' + ultima.fin;
      if (firme) jugar(); else { s.visto = marca; s.reloj = setTimeout(() => { if (s.visto === marca) jugar(); }, ultima.lenta ? 1300 : 450); }
    }

    // ----- Micrófono -----
    // MODO DICTADO (pedido de Daniel, 18/12/2026, 13:18): se pulsa el botón una vez y el dictado queda en marcha hasta que se vuelve a pulsar. No se apaga por estar callado.
    // Por dentro va por turnos, porque en el iPhone el lector de pantalla calla mientras el micrófono está abierto (prueba de Daniel con la V28: el teléfono quedó mudo):
    // el micrófono escucha; cuando oye algo, se cierra lo justo para apuntarlo y para que el lector lo repita, y se vuelve a abrir solo. Si nadie habla, se reabre sin decir nada.
    // Los demás botones (atrás, borrar…) funcionan con el dictado en marcha: el micrófono se aparta mientras el lector contesta y luego sigue.
    const TRAS_HABLAR = 1100, TOPE = 60000, RESPIRO = 650;
    let modo = false, turno = 0, relojSilencio = null, relojTope = null, textoOido = '', sesionCambiada = false, relojReabrir = null;
    let abiertoEn = 0, primeraPalabraEn = 0, fallosSeguidos = 0;
    // ESCUCHA LARGA: una sola escucha por pulsación; el micrófono no se cierra entre jugadas ni se reabre solo.
    // En iPhone y iPad es la única forma (informe de Daniel con la V31, 18/12/2026, 16:36): tras cada pulsación se oyó bien la primera jugada («Eva cuatro», «David cuatro»), pero el micrófono
    // reabierto sin pulsación ya no oyó nada más, y sin dar ningún error. Así que en Apple no se reabre nunca: si el teléfono corta la escucha, el dictado se para y lo dice.
    // En los demás teléfonos se va por turnos (el micrófono se aparta mientras el lector repite la jugada) y solo se pasa a escucha larga si el teléfono no deja reabrir.
    // Para probar: localStorage dc.dicModo = «turnos» o «larga» fuerza una u otra.
    const forzado = (() => { try { return localStorage.getItem('dc.dicModo') || ''; } catch (e) { return ''; } })();
    const soloConPulsacion = forzado ? forzado === 'larga' : !!(root.Sonido && root.Sonido.esApple);
    let escuchaLarga = soloConPulsacion, deReapertura = false;
    function pintarMicro() {
      // Un solo botón, siempre en el mismo sitio, debajo del tablero. Para el lector se llama siempre igual («Dictar»): si cambiara de nombre con el micrófono abierto, el lector lo leería y el micrófono lo oiría.
      bMicro.textContent = modo ? 'Dictado en curso. Pulsa para parar' : dictadoAlgo ? 'Seguir dictando' : 'Empezar a dictar';
      bMicro.setAttribute('aria-label', 'Dictar');
      bMicro.classList.toggle('activo', modo);
    }
    async function pedirVela() { try { if (navigator.wakeLock && !vela && document.visibilityState === 'visible') { vela = await navigator.wakeLock.request('screen'); vela.addEventListener('release', () => { vela = null; }); } } catch (e) { vela = null; } }
    function soltarVela() { if (vela) { try { vela.release(); } catch (e) { /* nada */ } vela = null; } }
    /** Cuánto tarda el lector en decir un texto, más o menos. */
    const duraDecir = (t) => 500 + String(t || '').length * 70;
    /** ¿Lo oído es el propio lector repitiendo el último aviso? Solo si llegó nada más abrir el micrófono y todas sus palabras estaban en ese aviso. */
    function esEcoDelAviso(t) {
      if (!ultimoAviso || !primeraPalabraEn || primeraPalabraEn - abiertoEn > 1300) return false;
      return todoDicho(t);
    }
    /** ¿Todas las palabras oídas estaban en lo último que dijo la aplicación? */
    function todoDicho(t) { const dichas = new Set(suenaPalabras(ultimoAviso)), oidas = suenaPalabras(t); return oidas.length > 0 && oidas.every((w) => dichas.has(w)); }
    const suenaPalabras = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean)
      .map((w) => ({ 1: 'uno', 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho' }[w] || w));
    /** Cierra el micrófono del todo. Devuelve lo que se había oído. */
    function cerrarMicro() {
      clearTimeout(relojSilencio); clearTimeout(relojTope); clearTimeout(relojReabrir); relojSilencio = relojTope = relojReabrir = null;
      const r = rec, t = textoOido; rec = null; textoOido = ''; escuchando = false; turno++;
      if (r) {
        r.onresult = r.onerror = r.onend = null;
        try { r.stop(); } catch (e) { /* ya parado */ }
        // Por si «parar» no basta para soltar el micrófono.
        setTimeout(() => { try { r.abort(); } catch (e) { /* ya cerrado */ } }, 400);
      }
      return t;
    }
    /** Con el dictado en marcha, vuelve a abrir el micrófono dentro de un rato (lo que tarde el lector en decir lo suyo). */
    function reabrir(dentroDe) {
      clearTimeout(relojReabrir); relojReabrir = null;
      if (!modo || !vivo) return;
      relojReabrir = setTimeout(() => { relojReabrir = null; if (modo && vivo && !escuchando && !A.conVentana()) escuchar(true); }, dentroDe);
    }
    /** Apaga el modo dictado (botón, error que no tiene arreglo, salir de la pantalla). */
    function apagarModo(aviso) {
      const estaba = modo; modo = false; cerrarMicro(); soltarVela(); pintarMicro();
      if (estaba) { apunta('dictado parado' + (aviso ? ': ' + aviso : '')); if (A.vibrar) A.vibrar(); }
      if (aviso) setTimeout(() => { if (vivo) decir(aviso, true); }, RESPIRO);
    }
    /** Fin de un turno de escucha: el micrófono se cierra; si se oyó algo, se apunta y se dice; y, con el dictado en marcha, se vuelve a abrir. */
    function terminarTurno(motivo) {
      const eco = esEcoDelAviso(textoOido), t = cerrarMicro().trim(), duro = performance.now() - abiertoEn;
      if (t) apunta('oído (' + motivo + '): «' + t + '»' + (eco ? ' — eco del lector, no cuenta' : ''));
      // El teléfono que cierra el micrófono nada más abrirlo, una y otra vez, no deja dictar seguido: se para y se dice.
      if (!t && duro < 900) { if (++fallosSeguidos >= 5) { apunta('el micrófono se cierra solo ' + fallosSeguidos + ' veces seguidas (' + motivo + ')'); apagarModo('El dictado se ha parado: el teléfono no deja mantener el micrófono abierto. Pulsa Dictar para seguir.'); return; } } else fallosSeguidos = 0;
      if (!t || eco) { reabrir(t ? 150 : duro < 900 ? 500 : 120); return; }
      setTimeout(() => {
        if (!vivo) return;
        trozo('turno' + turno, t, true);
        reabrir(duraDecir(estado.textContent));
      }, RESPIRO);
    }
    function escuchar(reapertura) {
      clearTimeout(relojReabrir); relojReabrir = null; if (!escuchaLarga) ecos.length = 0; deReapertura = !!reapertura;
      // El sonido de las piezas pone el teléfono en modo «solo reproducir», que no deja grabar: mientras se dicta se le deja elegir al teléfono.
      try { if (navigator.audioSession && navigator.audioSession.type === 'playback') { navigator.audioSession.type = 'auto'; sesionCambiada = true; } } catch (e) { /* como esté */ }
      let mio;
      try {
        mio = rec = new Rec(); rec.lang = IDIOMAS[idioma].voz; rec.continuous = escuchaLarga; rec.interimResults = true; rec.maxAlternatives = 1;
      } catch (e) { rec = null; apunta('no se crea el reconocedor: ' + (e && e.message)); apagarModo('No se ha podido poner en marcha el dictado. En Más opciones puedes escribir las jugadas.'); return; }
      const miTurno = ++turno; textoOido = ''; escuchando = true; abiertoEn = performance.now(); primeraPalabraEn = 0;
      const vale = () => rec === mio && turno === miTurno, serie = 'larga' + miTurno;
      /** El teléfono no deja abrir el micrófono sin una pulsación: desde ahora, una sola escucha larga por pulsación. */
      const sinReabrir = (que) => {
        if (!deReapertura || escuchaLarga || performance.now() - abiertoEn > 1500) return false;
        escuchaLarga = true; apunta('el teléfono no deja reabrir el micrófono solo (' + que + '): se pasa a escucha larga');
        apagarModo('Pulsa Dictar otra vez para seguir.'); return true;
      };
      rec.onresult = (ev) => {
        if (!vale()) return;
        fallosSeguidos = 0;
        if (escuchaLarga) {
          // Escucha larga: el micrófono no se cierra. Cada trozo crece mientras se habla y se atiende desde donde se quedó; lo que repite el lector no cuenta.
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const x = ev.results[i], t = x[0].transcript, c = serie + ':' + i;
            let st = porTrozo.get(c); if (!st) { st = { hecho: 0, reloj: null, visto: '', nace: performance.now() }; porTrozo.set(c, st); }
            if (ultimoAviso && st.nace - ultimoAvisoEn < duraDecir(ultimoAviso) + 1500 && todoDicho(t)) { if (x.isFinal) apunta('eco del lector, no cuenta: «' + t.trim() + '»'); continue; }
            if (x.isFinal) apunta('oído: «' + t.trim() + '»');
            trozo(c, t, x.isFinal);
          }
          return;
        }
        let t = '', firme = true; for (let i = 0; i < ev.results.length; i++) { t += ev.results[i][0].transcript + ' '; if (!ev.results[i].isFinal) firme = false; }
        if (!primeraPalabraEn && t.trim()) primeraPalabraEn = performance.now();
        textoOido = t; oido.textContent = 'Oído: ' + t.trim();
        clearTimeout(relojSilencio);
        if (firme) terminarTurno('texto firme'); else relojSilencio = setTimeout(() => { if (vale()) terminarTurno('pausa al hablar'); }, TRAS_HABLAR);
      };
      rec.onerror = (ev) => {
        if (!vale()) return;
        const e = ev.error; if (e !== 'no-speech' && e !== 'aborted') apunta('error del reconocedor: ' + e);
        if ((e === 'not-allowed' || e === 'service-not-allowed') && sinReabrir(e)) return;
        if ((e === 'not-allowed' || e === 'service-not-allowed') && escuchaLarga && deReapertura) { apagarModo('El dictado se ha parado. Pulsa Dictar para seguir.'); return; }
        if (e === 'not-allowed' || e === 'service-not-allowed') apagarModo('El teléfono no deja usar el micrófono. Pulsa Dictar otra vez; si no va, dale permiso al micrófono y al reconocimiento de voz en los ajustes del teléfono.');
        else if (e === 'network') apagarModo('El dictado del teléfono necesita conexión y ahora no responde. En Más opciones puedes escribir las jugadas.');
        else if (e === 'language-not-supported') apagarModo('El dictado de este teléfono no tiene este idioma.');
      };
      // El teléfono cierra la escucha él solo cada poco (al callar): se vuelve a abrir, sin decir nada.
      rec.onend = () => {
        if (!vale()) return;
        if (!escuchaLarga) { terminarTurno('lo cierra el teléfono'); return; }
        // Escucha larga que el teléfono ha cerrado: se intenta abrir otra; si no deja, se para y se dice.
        const duro = performance.now() - abiertoEn; cerrarMicro(); apunta('el teléfono cierra la escucha larga a los ' + Math.round(duro / 1000) + ' s');
        if (soloConPulsacion || (duro < 900 && ++fallosSeguidos >= 3)) { apagarModo('El dictado se ha parado. Pulsa Dictar para seguir.'); return; }
        reabrir(200);
      };
      // Para el informe: cuánto tarda el teléfono en empezar a escuchar de verdad (si es mucho, se pierde la primera palabra).
      if (!deReapertura || escuchaLarga) rec.onaudiostart = () => { if (vale()) apunta('micrófono listo a los ' + Math.round(performance.now() - abiertoEn) + ' ms'); };
      if (!escuchaLarga) relojTope = setTimeout(() => { if (vale()) terminarTurno('renovar la escucha'); }, TOPE);
      try { rec.start(); } catch (e) {
        apunta('no arranca: ' + (e && e.message));
        if (sinReabrir('no arranca')) return;
        apagarModo(escuchaLarga && deReapertura ? 'El dictado se ha parado. Pulsa Dictar para seguir.' : 'No se ha podido poner en marcha el dictado. Pulsa Dictar para probar otra vez.');
      }
    }
    function parar() { apagarModo(''); for (const s of porTrozo.values()) clearTimeout(s.reloj); porTrozo.clear(); }
    function alternar() {
      if (modo) { apagarModo('Dictado parado.' + (nodo.padre ? ' La última jugada es ' + dicha(nodo) + '.' : '')); return; }
      if (!Rec) { apunta('sin reconocedor de voz en la página'); decir('Este teléfono no deja usar el dictado por voz desde la aplicación. En Más opciones puedes escribir las jugadas.', true); return; }
      modo = true; dictadoAlgo = true; fallosSeguidos = 0; ultimoAviso = ''; pintarMicro(); pedirVela(); if (A.vibrar) A.vibrar();
      apunta('dictado en marcha'); estado.textContent = 'Dictado en curso. Di las jugadas.';
      escuchar();
    }
    /** Un botón pulsado con el dictado en marcha: el micrófono se aparta mientras el lector contesta y después sigue escuchando. */
    function conPausa(hacer) {
      if (!modo || escuchaLarga) { hacer(); return; }
      cerrarMicro(); apunta('botón con el dictado en marcha');
      setTimeout(() => { if (!vivo) return; hacer(); reabrir(duraDecir(estado.textContent)); }, 250);
    }
    const alVolver = () => { if (document.visibilityState !== 'visible' && modo) { apagarModo(''); apunta('dictado parado al salir de la aplicación'); estado.textContent = 'Dictado parado.'; } };
    document.addEventListener('visibilitychange', alVolver);

    // ----- Campo de texto: escribir, o dictar con el micrófono del teclado -----
    let serieCampo = 0;
    function leerCampo(firme) {
      clearTimeout(relojCampo); relojCampo = null;
      const t = campo.value; if (!t.trim()) return;
      const r = entender(nodo.fen, t, { idioma });
      if (r.orden) { if (!firme) return; campo.value = ''; if (r.orden === 'atras') atras(true); else borrar(true); return; }
      if (r.jugadas.length) {
        apunta('campo «' + t.trim() + '»'); campo.value = ''; serieCampo++;
        apuntar(r.jugadas.map((x) => x.jugada), 'campo');
        if (r.duda) decir(estado.textContent + ' ' + r.duda);
      } else if (firme) { apunta('campo, no entendido «' + t.trim() + '»'); decir(r.duda || 'No he entendido «' + t.trim() + '».', true); }
    }
    campo.addEventListener('input', () => { clearTimeout(relojCampo); relojCampo = setTimeout(() => leerCampo(false), 1100); });

    // ----- Elegir la jugada de una lista (por si la voz no acierta con una) -----
    async function anadir() {
      let legales; try { legales = new N.Chess(nodo.fen).moves({ verbose: true }); } catch (e) { legales = []; }
      if (!legales.length) { decir('En esta posición no hay jugadas posibles.', true); return; }
      const orden = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
      legales.sort((x, y) => orden[x.piece] - orden[y.piece] || (x.san < y.san ? -1 : 1));
      const m = await A.elegir('Añadir una jugada', legales.map((x) => ({ texto: N.sanVisible(x.san), dicho: N.decirJugada(x, aj.fonetico), valor: x })), 'Elige la jugada.');
      if (m) apuntar([m], 'lista');
    }
    function ayuda() {
      A.ventana('Cómo funciona', [
        el('p', { class: 'nota', text: 'Función en fase beta: está en pruebas y puede fallar.' }),
        el('h3', { text: 'Qué hace' }),
        el('p', { text: 'Dices las jugadas de una partida, desde la posición inicial, y la aplicación las apunta. Repite cada jugada que apunta, con su número. Al terminar puedes poner los nombres y el resultado, repasarla, anotarla y guardarla en tus bases de datos.' }),
        el('h3', { text: 'Recomendaciones' }),
        el('ul', { class: 'escLista' },
          el('li', { text: 'Mejor con auriculares, sobre todo en iPhone: así se oye al lector repetir cada jugada.' }),
          el('li', { text: 'Vale el lenguaje fonético y el normal. Es preferible el fonético: se entiende mejor.' }),
          el('li', { text: 'Habla pausado y claro, dejando un momento entre jugada y jugada.' }),
          el('li', { text: 'Busca un sitio sin ruido.' })),
        el('h3', { text: 'El botón de dictar' }),
        el('p', { text: 'Está siempre debajo del tablero. Púlsalo una vez y el dictado queda en marcha: di las jugadas, una a una o varias seguidas, con las pausas que quieras. No se apaga aunque estés un rato callado. Para parar, vuelve a pulsarlo; para seguir, otra vez.' }),
        el('p', { text: 'Después de cada jugada, la aplicación la repite con su número.' }),
        el('p', { text: 'Con el dictado en marcha puedes pulsar «Volver una jugada atrás» y «Borrar la jugada»: el dictado sigue después. «Partida completada» y «Más opciones» paran el dictado.' }),
        el('p', { text: 'En iPhone y iPad, mientras el dictado está en marcha, el lector de pantalla suena muy bajo o calla si no llevas auriculares: las jugadas se apuntan igual. Con auriculares se oye cada jugada repetida. Para volver a oír al lector, para el dictado con el botón grande de debajo del tablero.' }),
        el('p', { text: 'Si el teléfono corta el dictado por su cuenta, la aplicación lo dice: pulsa el botón para seguir.' }),
        el('p', { text: 'La primera vez, el teléfono pide permiso para usar el micrófono y el reconocimiento de voz. Es un aviso del propio teléfono y solo sale una vez.' }),
        el('h3', { text: 'Cómo se dicen las jugadas' }),
        el('p', { text: 'En lenguaje fonético las columnas son Ana, Bela, César, David, Eva, Félix, Gustavo y Héctor. Ejemplos: «Eva cuatro», «caballo Félix tres», «alfil por César seis», «Eva por David cinco», «enroque corto», «enroque largo», «Eva ocho, corona dama».' }),
        el('p', { text: 'En lenguaje normal se dice la letra de la columna: «e cuatro», «caballo efe tres», «alfil por ce seis», «de cinco».' }),
        el('p', { text: 'Si dos piezas iguales pueden ir a la misma casilla, di de dónde sale: «caballo de Bela a David dos», «torre de Ana a David uno».' }),
        el('h3', { text: 'Corregir' }),
        el('p', { text: 'Di «atrás», o pulsa «Volver una jugada atrás», para retroceder una jugada sin borrarla; si después dices otra jugada, queda como variante. Di «borrar», o pulsa «Borrar la jugada», para quitar la última.' }),
        el('p', { text: 'Si una jugada no hay forma de que la entienda, en «Más opciones» puedes añadirla a mano, eligiéndola de una lista, o escribirla con el teclado («e4», «Cf3»).' }),
        el('h3', { text: 'Terminar' }),
        el('p', { text: 'La partida solo se termina con el botón «Partida completada», nunca con la voz. Si sales sin terminar, la partida queda en el Portapapeles.' }),
        el('p', { class: 'nota', text: 'El dictado lo hace el propio teléfono. Según el modelo, la voz puede enviarse a los servidores de Apple o de Google para reconocerla, igual que al dictar un mensaje.' })]);
    }
    // ----- Más opciones: lo que se usa poco -----
    function escribir() {
      campo.value = '';
      A.ventana('Escribir las jugadas', [el('form', { class: 'columna', onsubmit: (ev) => { ev.preventDefault(); leerCampo(true); } },
        el('label', { for: 'dicCampo', text: 'Jugadas, una o varias. Por ejemplo: e4 c5 Cf3' }), campo,
        el('button', { type: 'submit', class: 'destacado', text: 'Apuntar' }))], null, 'texto');
      campo.focus();
    }
    async function masOpciones() {
      // Las ventanas necesitan al lector: el dictado se para; después se sigue con el botón Dictar.
      if (modo) apagarModo('');
      const que = await A.elegir('Más opciones', [
        { texto: 'Añadir una jugada a mano', valor: 'lista' },
        { texto: 'Escribir las jugadas con el teclado', valor: 'escribir' },
        { texto: 'Cómo funciona', valor: 'ayuda' },
        diario.length ? { texto: 'Compartir el informe de la prueba', valor: 'informe' } : null]);
      if (que === 'lista') anadir(); else if (que === 'escribir') escribir(); else if (que === 'ayuda') ayuda(); else if (que === 'informe') compartirInforme();
    }

    // ----- Terminar: datos de la partida -----
    const dos = (n) => String(n).padStart(2, '0');
    function etiquetasDe() {
      const v = (id) => { const c = A.$('#' + id); return c ? c.value.trim() : ''; }, hoy = new Date();
      const f = v('dicFecha'), fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) ? f.replace(/-/g, '.') : hoy.getFullYear() + '.' + dos(hoy.getMonth() + 1) + '.' + dos(hoy.getDate());
      return { Event: v('dicEvento') || '?', Site: '?', Date: fecha, Round: '?', White: v('dicBlancas') || '?', Black: v('dicNegras') || '?', Result: v('dicRes') || '*' };
    }
    /** La partida, tal como va, queda como partida sin guardar y en el Portapapeles: si se cierra la aplicación, no se pierde. */
    function guardarBorrador() {
      if (!arbol.raiz.hijos.length) { A.borradores.quitar(rutaBorrador); return null; }
      const tags = etiquetasDe(), pgn = N.escribirPGN(arbol, tags, { mios: true });
      const titulo = tags.White !== '?' || tags.Black !== '?' ? (tags.White === '?' ? 'Blancas' : tags.White) + ' contra ' + (tags.Black === '?' ? 'negras' : tags.Black) : 'Partida dictada';
      A.borradores.poner(rutaBorrador, { titulo, base: 0, sucia: true, pgn });
      A.portapapeles.abrir({ ruta: rutaBorrador, titulo, origen: 'Dictado por voz', pgn });
      return rutaBorrador;
    }
    async function terminar() {
      if (modo) apagarModo('');
      if (!arbol.raiz.hijos.length) { decir('Todavía no hay ninguna jugada apuntada.', true); return; }
      if (!(await A.confirmar('Partida completada', 'Se para el dictado y se pasa a los datos de la partida. Tiene ' + Math.ceil(N.finalDeLinea(arbol.raiz).ply / 2) + ' jugadas.', 'Terminar la partida'))) return;
      parar(); guardarBorrador();
      const hoy = new Date();
      const cajon = (id, rotulo, valor, tipo) => { const c = el('input', { id, type: tipo || 'text', autocomplete: 'off' }); c.value = valor || ''; return [el('label', { for: id, text: rotulo }), c]; };
      const res = el('select', { id: 'dicRes' },
        el('option', { value: '*', text: 'Sin resultado' }), el('option', { value: '1-0', text: 'Ganan las blancas' }),
        el('option', { value: '0-1', text: 'Ganan las negras' }), el('option', { value: '1/2-1/2', text: 'Tablas' }));
      const fin = new N.Chess(N.finalDeLinea(arbol.raiz).fen);
      if (fin.isCheckmate()) res.value = fin.turn() === 'w' ? '0-1' : '1-0'; else if (fin.isStalemate() || fin.isInsufficientMaterial()) res.value = '1/2-1/2';
      A.titulo('Datos de la partida');
      zona.replaceChildren(
        el('p', { text: 'Partida apuntada. Escribe los datos que quieras; todos se pueden dejar en blanco.' }),
        el('form', { class: 'columna', onsubmit: (ev) => { ev.preventDefault(); const ruta = guardarBorrador(); if (ruta) { terminada = true; A.reemplazar(ruta); } } },
          cajon('dicBlancas', 'Blancas'), cajon('dicNegras', 'Negras'), cajon('dicEvento', 'Torneo o motivo'),
          cajon('dicFecha', 'Fecha', hoy.getFullYear() + '-' + dos(hoy.getMonth() + 1) + '-' + dos(hoy.getDate()), 'date'),
          el('label', { for: 'dicRes', text: 'Resultado' }), res,
          el('button', { type: 'submit', class: 'destacado', text: 'Abrir la partida para repasarla y guardarla' })),
        el('p', { class: 'nota', text: 'En la pantalla siguiente puedes repasar las jugadas, anotarlas, guardar la partida en tus bases de datos o compartirla.' }));
      A.decir('Partida apuntada. Ahora puedes escribir los datos.', { ya: true });
      const b = A.$('#dicBlancas'); if (b) b.focus({ preventScroll: true });
    }

    // ----- Las dos pantallas -----
    // Primero una portada corta, como la del escáner: qué es, que está en pruebas, y dos botones. Las explicaciones largas están en «Cómo funciona».
    const zona = el('div', { class: 'escaner dictado' });
    function portada() {
      zona.replaceChildren(
        el('p', { class: 'nota', text: 'Función en fase beta: está en pruebas y puede fallar.' }),
        el('p', { text: 'Di las jugadas de una partida y la aplicación las apunta. Vale el lenguaje fonético y el normal.' }),
        el('p', { class: 'nota', text: 'La primera vez, el teléfono pide permiso para usar el micrófono y el reconocimiento de voz.' }),
        el('div', { class: 'columna' },
          el('button', { type: 'button', class: 'destacado', id: 'dicEmpezar', text: 'Empezar a dictar', onclick: () => { pantallaDeDictado(); bMicro.focus({ preventScroll: true }); alternar(); } }),
          el('button', { type: 'button', id: 'dicAyuda', text: 'Cómo funciona', onclick: ayuda })));
    }
    function pantallaDeDictado() {
      zona.replaceChildren(
        estado,
        el('div', { class: 'escArriba' }, mini.caja), lineaJugadas,
        bMicro, oido,
        el('div', { class: 'columna' }, bAtras, bBorrar,
          el('button', { type: 'button', id: 'dicTerminar', class: 'destacado', text: 'Partida completada', onclick: terminar }),
          el('button', { type: 'button', id: 'dicMas', text: 'Más opciones', onclick: masOpciones })));
      pintar(); pintarMicro();
    }
    portada(); A.poner(zona); apunta('--- pantalla de dictado abierta; reconocedor: ' + (Rec ? 'sí' : 'no') + '; ' + (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches ? 'icono' : 'navegador'));
    return function salir() {
      vivo = false; parar(); clearTimeout(relojCampo);
      try { if (sesionCambiada && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* como esté */ } document.removeEventListener('visibilitychange', alVolver);
      if (!terminada && arbol.raiz.hijos.length && guardarBorrador()) A.decir('La partida dictada queda en el Portapapeles.', { espera: 900 });
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);

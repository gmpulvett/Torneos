// El visor: tablero accesible, jugadas, variantes propias, anotaciones, motor y reproducción.
// Lo usan las retransmisiones de Lichess y las bases propias.
(function () {
  'use strict';
  const A = window.App, N = A.N, el = A.el, aj = A.aj;
  const SVG = 'http://www.w3.org/2000/svg';

  /**
   * cfg: { arbol, tags, nodo, jugadores: { w, b } con { nombre, titulo, elo, fed },
   *        relojes(nodo) -> { w, b, corre } | null, enVivo() -> bool, alEditar(), compartir(), extras: [botones] }
   */
  A.visor = function (cfg) {
    const P = { arbol: cfg.arbol, nodo: cfg.nodo || cfg.arbol.raiz, orient: 'w', sel: null, destinos: [], repro: null, lineas: [], motor: false, botones: new Map(), cas: {} };

    // ----- Estructura -----
    const jArriba = el('div', { class: 'jugador' }), jAbajo = el('div', { class: 'jugador' });
    const barra = el('div', { class: 'barraVal', 'aria-hidden': 'true', hidden: true }, el('i'));
    const tab = el('div', { id: 'tablero', role: 'group', 'aria-label': 'Tablero' });
    const zona = el('div', { class: 'zona' }, jArriba, el('div', { class: 'filaTablero' }, barra, tab), jAbajo);
    const estado = el('p', { class: 'estado' });
    const comentario = el('p', { class: 'comentario', hidden: true });
    const bInicio = el('button', { type: 'button', text: 'Inicio', onclick: () => irA(P.arbol.raiz) });
    const bAnt = el('button', { type: 'button', text: 'Anterior', onclick: () => { if (P.nodo.padre) irA(P.nodo.padre); else A.decir('Es la posición inicial.'); } });
    const bSig = el('button', { type: 'button', text: 'Siguiente', onclick: () => { const s = N.siguiente(P.nodo); if (s) irA(s, { adelante: true }); else A.decir('Es la última jugada.'); } });
    const bFin = el('button', { type: 'button', text: 'Final', onclick: () => { const u = N.ultimoOficial(P.arbol); irA(u !== P.arbol.raiz && enLineaOficial(P.nodo) ? u : N.finalDeLinea(P.nodo)); } });
    const continuaciones = el('div', { class: 'fila', hidden: true });
    const bRepro = el('button', { type: 'button', class: 'repro', text: 'Reproducir la partida', onclick: alternarRepro });
    const bGirar = el('button', { type: 'button', text: 'Girar tablero', onclick: () => { P.orient = P.orient === 'w' ? 'b' : 'w'; crearCasillas(); pintar(); A.decir(P.orient === 'w' ? 'Blancas abajo.' : 'Negras abajo.'); } });
    const bMotor = el('button', { type: 'button', text: A.conEstado('Motor', false), onclick: alternarMotor });
    const bAnotar = el('button', { type: 'button', text: 'Anotar', onclick: anotar });
    const bCompartir = el('button', { type: 'button', text: 'Compartir PGN', onclick: () => cfg.compartir && cfg.compartir() });
    const acciones = el('div', { class: 'acciones' }, bMotor, bGirar, bAnotar, bCompartir, cfg.extras || []);
    const jugadas = el('div', { class: 'jugadas' });
    // Motor: una línea con su nombre y un botón por cada jugada que propone (doble toque: la juega en el tablero).
    const motorInfo = el('p', { class: 'nota' });
    const NUMEROS = ['Uno', 'Dos', 'Tres', 'Cuatro'];
    const bLineas = NUMEROS.map((x, i) => el('button', { type: 'button', hidden: true, onclick: () => jugarSugerida(i) }));
    const sugerida = el('section', { class: 'sugerida', 'aria-label': 'Jugadas del motor', hidden: true }, motorInfo, el('div', { class: 'lineasMotor' }, bLineas));
    const panel = el('div', { class: 'panel' }, estado, comentario,
      el('div', { class: 'nav' }, bInicio, bAnt, bSig, bFin), bRepro,
      continuaciones, acciones, el('h2', { text: 'Jugadas' }), jugadas, sugerida);
    const raiz = el('section', { class: 'partida', 'aria-label': 'Partida' }, zona, panel);

    function enLineaOficial(n) { return !n.padre || n.oficial; }

    // ----- Tablero -----
    function crearCasillas() {
      tab.replaceChildren(); P.cas = {};
      const filas = P.orient === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
      const cols = P.orient === 'w' ? 'abcdefgh' : 'hgfedcba';
      filas.forEach((f, i) => {
        [...cols].forEach((c, j) => {
          const nombre = c + f, oscura = ('abcdefgh'.indexOf(c) + f) % 2 === 1;
          const b = el('button', { type: 'button', class: oscura ? 'o' : '', 'data-c': nombre, onclick: () => tocar(nombre) });
          if (aj.coords && j === 0) b.append(el('span', { class: 'coord n', 'aria-hidden': 'true', text: f }));
          if (aj.coords && i === 7) b.append(el('span', { class: 'coord l', 'aria-hidden': 'true', text: c }));
          P.cas[nombre] = b; tab.append(b);
        });
      });
      const s = document.createElementNS(SVG, 'svg'); s.id = 'flechas'; s.setAttribute('viewBox', '0 0 8 8'); s.setAttribute('aria-hidden', 'true');
      tab.append(s); zona.classList.toggle('girado', P.orient === 'b');
    }
    function pintarTablero() {
      const mapa = {}; for (const p of N.piezasDe(P.nodo.fen)) mapa[p.casilla] = p;
      for (const c in P.cas) {
        const b = P.cas[c], p = mapa[c], cod = p ? p.color + p.tipo : '';
        if (b.dataset.p !== cod) {
          const viejo = b.querySelector('svg'); if (viejo) viejo.remove();
          if (cod) b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 45 45" aria-hidden="true">' + window.PIEZAS[cod] + '</svg>');
          b.dataset.p = cod;
        }
        const elegida = P.sel === c;
        b.setAttribute('aria-label', N.casilla(c, aj.fonetico) + ', ' + (p ? N.nombrePieza(p) : 'vacía') + (elegida ? ', seleccionada' : ''));
        b.classList.toggle('ultima', !!P.nodo.padre && (P.nodo.from === c || P.nodo.to === c));
        b.classList.toggle('elegida', elegida);
        b.classList.toggle('destino', P.destinos.includes(c));
      }
    }
    async function tocar(c) {
      window.Sonido.despertar();
      const ch = new N.Chess(P.nodo.fen), pieza = ch.get(c);
      if (P.sel) {
        if (P.sel === c) { P.sel = null; P.destinos = []; pintarTablero(); A.decir('Selección quitada.'); return; }
        const posibles = ch.moves({ square: P.sel, verbose: true }).filter((m) => m.to === c);
        if (posibles.length) {
          let prom;
          if (posibles[0].promotion) {
            prom = await A.elegir('Coronar', [{ texto: 'Dama', valor: 'q' }, { texto: 'Torre', valor: 'r' }, { texto: 'Alfil', valor: 'b' }, { texto: 'Caballo', valor: 'n' }]);
            if (!prom) return;
          }
          const h = N.agregar(P.arbol, P.nodo, { from: P.sel, to: c, promotion: prom }, { mio: true });
          if (h) { detenerRepro(); reconstruir(); irA(h, { adelante: true }); if (cfg.alEditar) cfg.alEditar(); P.cas[c].focus(); }
          return;
        }
        if (!pieza || pieza.color !== ch.turn()) { A.decir('Jugada ilegal.'); return; }
      }
      if (!pieza) return;
      if (pieza.color !== ch.turn()) { A.decir(ch.turn() === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.'); return; }
      const ms = ch.moves({ square: c, verbose: true });
      if (!ms.length) { A.decir('Esa pieza no tiene jugadas.'); return; }
      P.sel = c; P.destinos = ms.map((m) => m.to); pintarTablero();
      const cuantas = new Set(P.destinos).size;
      A.decir('Selección: ' + N.PIEZA[pieza.type] + ' de ' + N.casilla(c, aj.fonetico) + '. ' + (cuantas === 1 ? 'Una jugada posible.' : cuantas + ' jugadas posibles.'));
    }

    // ----- Jugadores y relojes -----
    function pintarJugadores() {
      const r = cfg.relojes ? cfg.relojes(P.nodo) : null;
      const poner = (caja, color) => {
        const j = (cfg.jugadores && cfg.jugadores[color]) || {};
        const nombre = el('span', { class: 'nombre' }, j.titulo ? el('small', { text: j.titulo + ' ' }) : null, j.nombre || (color === 'w' ? 'Blancas' : 'Negras'),
          j.elo ? el('small', { text: ' ' + j.elo }) : null, j.fed ? el('small', { text: ' ' + j.fed }) : null);
        const t = r && r[color] != null ? el('span', { class: 'reloj' + (r.corre === color ? ' corre' : ''), text: A.reloj(r[color]), 'aria-label': 'Reloj: ' + A.relojDicho(r[color]) }) : null;
        caja.replaceChildren(...[nombre, t].filter(Boolean));
      };
      poner(jArriba, P.orient === 'w' ? 'b' : 'w'); poner(jAbajo, P.orient);
    }

    // ----- Textos -----
    function textoDe(n) {
      if (!n.padre) return 'Posición inicial.' + (aj.leerComentarios && n.coment ? ' ' + n.coment : '');
      const p = [];
      if (aj.leerComentarios && n.antes) p.push(n.antes + '.');
      let j = N.decirTurno(n) + ', ' + N.decirJugada(n, aj.fonetico);
      const s = N.signosDichos(n); if (s) j += ', ' + s;
      p.push(j + '.');
      if (aj.leerComentarios && n.coment) p.push(/[.!?…]$/.test(n.coment) ? n.coment : n.coment + '.');
      if (n.hijos.length > 1) p.push(n.hijos.length + ' continuaciones.');
      return p.join(' ');
    }
    function visible(n, completo) { return (n.color === 'w' ? n.num + '. ' : completo ? n.num + '... ' : '') + N.sanVisible(n.san) + N.signosVisibles(n); }
    function pintarEstado() {
      const n = P.nodo, vivo = cfg.enVivo && cfg.enVivo();
      let t = n.padre ? visible(n, true) : 'Posición inicial';
      const res = cfg.tags && cfg.tags.Result;
      if (vivo) t += n === N.ultimoOficial(P.arbol) ? ' · En directo' : ' · La partida sigue en juego';
      else if (res && res !== '*' && !N.siguiente(n)) t += ' · ' + res.replace('1/2-1/2', '½-½');
      estado.textContent = t;
      const c = [n.antes, n.coment].filter(Boolean).join(' — ');
      comentario.hidden = !c; comentario.textContent = c;
      bAnt.disabled = !n.padre; bInicio.disabled = !n.padre; bSig.disabled = !N.siguiente(n);
      continuaciones.hidden = n.hijos.length < 2;
      if (n.hijos.length > 1) continuaciones.replaceChildren(el('span', { class: 'nota', text: 'Continuaciones:' }),
        n.hijos.map((h) => el('button', { type: 'button', text: N.sanVisible(h.san) + (h.oficial ? ' (partida)' : ''), 'aria-label': N.decirJugada(h, aj.fonetico) + (h.oficial ? ', la de la partida' : ''), onclick: () => irA(h, { adelante: true }) })));
    }

    // ----- Lista de jugadas -----
    function reconstruir() {
      jugadas.replaceChildren(); P.botones.clear();
      if (P.arbol.raiz.coment) jugadas.append(el('span', { class: 'com', text: P.arbol.raiz.coment + ' ' }));
      const primero = N.siguiente(P.arbol.raiz);
      if (!primero) { jugadas.append(el('span', { class: 'nota', text: 'Todavía no hay jugadas.' })); return; }
      (function linea(cont, nodo, forzar) {
        let n = nodo, f = forzar;
        while (n) {
          if (n.antes) { cont.append(el('span', { class: 'com', text: n.antes + ' ' })); f = true; }
          const actual = n;
          const b = el('button', { type: 'button', class: n.mio ? 'mia' : '', text: visible(n, f), 'aria-label': N.decirTurno(n) + ', ' + N.decirJugada(n, aj.fonetico) + (N.signosDichos(n) ? ', ' + N.signosDichos(n) : ''), onclick: () => irA(actual) });
          P.botones.set(n.id, b); cont.append(b, ' '); f = false;
          if (n.coment) { cont.append(el('span', { class: 'com', text: n.coment + ' ' })); f = true; }
          if (n === N.siguiente(n.padre)) for (const v of n.padre.hijos) if (v !== n) {
            const s = el('span', { class: 'var' }, '('); linea(s, v, true); if (s.lastChild.nodeType === 3) s.lastChild.remove(); s.append(') '); cont.append(s); f = true;
          }
          n = N.siguiente(n);
        }
      })(jugadas, primero, true);
      marcarActual();
    }
    function marcarActual() {
      for (const [id, b] of P.botones) b.classList.toggle('actual', id === P.nodo.id);
    }

    function pintar() { pintarTablero(); pintarJugadores(); pintarEstado(); marcarActual(); pintarMotor(); }

    function irA(nodo, op) {
      op = op || {};
      P.nodo = nodo; P.sel = null; P.destinos = [];
      if (!P.arbol.porId.has(nodo.id)) P.nodo = P.arbol.raiz;
      P.lineas = []; pintar();
      // Suena siempre que se pasa a una jugada: hacia delante, hacia atrás o tocándola en la lista.
      if (aj.sonido && !op.callado && P.nodo.padre) window.Sonido.pieza(P.nodo.san.startsWith('O-O') ? 'enroque' : P.nodo.captured ? 'captura' : 'jugada');
      if (!op.callado) A.decir((op.prefijo || '') + textoDe(P.nodo));
      if (P.motor) window.Motor.analizar(P.nodo.fen);
    }

    // ----- Reproducción -----
    function detenerRepro() { if (P.repro) { clearInterval(P.repro); P.repro = null; bRepro.classList.remove('activo'); bRepro.textContent = 'Reproducir la partida'; } }
    function alternarRepro() {
      if (P.repro) { detenerRepro(); A.decir('Reproducción en pausa.'); return; }
      if (!N.siguiente(P.nodo)) { A.decir('Es la última jugada.'); return; }
      bRepro.classList.add('activo'); bRepro.textContent = 'Pausar la reproducción';
      const paso = () => { const s = N.siguiente(P.nodo); if (s) irA(s, { adelante: true }); if (!s || !N.siguiente(s)) detenerRepro(); };
      P.repro = setInterval(paso, aj.velRepro * 1000);
    }

    // ----- Motor -----
    let ultimaPintura = 0, pinturaPendiente = null;
    function alternarMotor() {
      if (P.motor) { P.motor = false; window.Motor.apagar(); P.lineas = []; pintarMotor(); A.decir('Motor desactivado.'); }
      else {
        P.motor = true;
        let dicho = false;
        window.Motor.encender((ls, fen) => {
          if (fen !== P.nodo.fen) return; P.lineas = ls;
          const falta = 700 - (Date.now() - ultimaPintura);
          if (falta <= 0) { ultimaPintura = Date.now(); pintarMotor(); }
          else if (!pinturaPendiente) pinturaPendiente = setTimeout(() => { pinturaPendiente = null; ultimaPintura = Date.now(); pintarMotor(); }, falta);
        }, () => { P.motor = false; pintarMotor(); A.decir('El motor no ha podido arrancar en este dispositivo.'); },
        (nombre) => { pintarMotor(); if (!dicho) { dicho = true; A.decir('Motor activado: ' + nombre + '. Sus jugadas están al final de la pantalla.'); } });
        window.Motor.analizar(P.nodo.fen); pintarMotor();
      }
    }
    // Con la pantalla apagada o la aplicación en segundo plano el motor descansa, para no gastar batería.
    const alOcultar = () => { if (!P.motor) return; if (document.hidden) window.Motor.descansar(); else window.Motor.analizar(P.nodo.fen); };
    document.addEventListener('visibilitychange', alOcultar);
    function jugadaDeLinea(l) { try { const u = l.pv[0]; return new N.Chess(P.nodo.fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { return null; } }
    function valorDicho(l) {
      if (l.mate != null) return 'mate en ' + Math.abs(l.mate) + (l.mate > 0 ? ' para las blancas' : ' para las negras');
      return (l.cp >= 0 ? 'más ' : 'menos ') + Math.abs(l.cp / 100).toFixed(2).replace('.', ' coma ');
    }
    function pintarMotor() {
      bMotor.textContent = A.conEstado('Motor', P.motor); bMotor.classList.toggle('activo', P.motor);
      zona.classList.toggle('conBarra', P.motor); barra.hidden = !P.motor; sugerida.hidden = !P.motor;
      const fl = tab.querySelector('#flechas'); if (fl) fl.replaceChildren();
      if (!P.motor) return;
      const ls = P.lineas.filter((l) => l.fen === P.nodo.fen), l1 = ls[0], nombre = window.Motor.nombre() || 'Motor';
      barra.firstChild.style.height = Math.round(window.Motor.barra(l1) * 100) + '%';
      motorInfo.textContent = nombre + (l1 ? ' · profundidad ' + l1.prof : ' · calculando…');
      let vistas = 0;
      bLineas.forEach((b, i) => {
        const l = i < aj.lineas ? ls[i] : null, m = l && jugadaDeLinea(l);
        b.hidden = !m; if (!m) return; vistas++;
        b.replaceChildren(el('b', { text: (i + 1) + ' ' }), N.sanVisible(m.san), el('span', { class: 'val', text: window.Motor.texto(l) }));
        b.setAttribute('aria-label', NUMEROS[i] + ', ' + N.decirJugada(m, aj.fonetico) + ', ' + valorDicho(l));
        if (aj.flechas && i < 2 && fl) flecha(fl, m.from, m.to, i === 0 ? '#2FB866' : '#E9C33B');
      });
      sugerida.classList.toggle('una', vistas < 2);
    }
    function centro(c) { const x = 'abcdefgh'.indexOf(c[0]), y = 8 - +c[1]; return P.orient === 'w' ? [x + 0.5, y + 0.5] : [7.5 - x, 7.5 - y]; }
    function flecha(svg, de, a, color) {
      const [x1, y1] = centro(de), [x2, y2] = centro(a), ang = Math.atan2(y2 - y1, x2 - x1), fx = x2 - Math.cos(ang) * 0.3, fy = y2 - Math.sin(ang) * 0.3;
      const l = document.createElementNS(SVG, 'line'); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', fx); l.setAttribute('y2', fy);
      l.setAttribute('stroke', color); l.setAttribute('stroke-width', '0.17'); l.setAttribute('stroke-linecap', 'round'); l.setAttribute('opacity', '0.85');
      const p = document.createElementNS(SVG, 'polygon'), w = 0.26;
      p.setAttribute('points', [[x2, y2], [fx - Math.sin(ang) * w, fy + Math.cos(ang) * w], [fx + Math.sin(ang) * w, fy - Math.cos(ang) * w]].map((q) => q.join(',')).join(' '));
      p.setAttribute('fill', color); p.setAttribute('opacity', '0.9'); svg.append(l, p);
    }
    function jugarSugerida(i) {
      const l = P.lineas.filter((x) => x.fen === P.nodo.fen)[i], m = l && jugadaDeLinea(l); if (!m) return;
      const h = N.agregar(P.arbol, P.nodo, m.san, { mio: true });
      if (h) { reconstruir(); irA(h, { adelante: true }); if (cfg.alEditar) cfg.alEditar(); }
    }

    // ----- Anotar -----
    async function anotar() {
      const n = P.nodo, ops = [];
      if (!n.padre) ops.push({ texto: 'Comentario de introducción', valor: 'intro' });
      else {
        ops.push({ texto: 'Comentario después de la jugada', valor: 'despues' }, { texto: 'Comentario antes de la jugada', valor: 'antes' },
          { texto: 'Valoración de la jugada', valor: 'nagJ' }, { texto: 'Valoración de la posición', valor: 'nagP' });
        if (n.padre.hijos[0] !== n && !n.padre.hijos.some((h) => h.oficial)) ops.push({ texto: 'Subir esta variante a línea principal', valor: 'subir' });
        if (!n.oficial) ops.push({ texto: 'Borrar esta jugada y lo que sigue', valor: 'borrar', clase: 'peligro' });
      }
      const que = await A.elegir('Anotar' + (n.padre ? ': ' + visible(n, true) : ''), ops);
      if (!que) return;
      if (que === 'intro' || que === 'despues' || que === 'antes') {
        const campo = que === 'antes' ? 'antes' : 'coment';
        const t = await A.pedirTexto(que === 'antes' ? 'Comentario antes de la jugada' : que === 'intro' ? 'Comentario de introducción' : 'Comentario después de la jugada', 'Texto del comentario (vacío para quitarlo)', n[campo], true);
        if (t == null) return;
        n[campo] = t.replace(/[{}]/g, ''); A.decir(t ? 'Comentario guardado.' : 'Comentario quitado.');
      } else if (que === 'nagJ' || que === 'nagP') {
        const grupo = que === 'nagJ' ? 'j' : 'p';
        const lista = Object.keys(N.NAGS).map(Number).filter((g) => N.NAGS[g][2] === grupo)
          .map((g) => ({ texto: N.NAGS[g][0] + '  ' + N.NAGS[g][1], dicho: N.NAGS[g][1], valor: g, marcada: n.nags.includes(g) }));
        const g = await A.elegir(que === 'nagJ' ? 'Valoración de la jugada' : 'Valoración de la posición', lista, 'Elige la que ya está marcada para quitarla.');
        if (g == null) return;
        A.decir(N.ponerNag(n, g) ? 'Puesto: ' + N.NAGS[g][1] + '.' : 'Quitado: ' + N.NAGS[g][1] + '.');
      } else if (que === 'subir') {
        if (N.promover(n)) A.decir('Variante subida a línea principal.');
      } else if (que === 'borrar') {
        if (!(await A.confirmar('Borrar', 'Se borra ' + visible(n, true) + ' y todo lo que sigue. No se puede deshacer.', 'Borrar'))) return;
        const p = N.borrarRama(P.arbol, n); reconstruir(); irA(p, { callado: true }); A.decir('Borrado.');
        if (cfg.alEditar) cfg.alEditar(); return;
      }
      reconstruir(); pintar(); if (cfg.alEditar) cfg.alEditar();
    }

    // ----- Arranque -----
    crearCasillas(); reconstruir(); pintar();
    A.btnLeer.hidden = false; A.$('#btnMenu').hidden = true; // en la partida, arriba solo quedan Volver y Leer posición
    A.btnLeer.onclick = () => A.decir(N.describirPosicion(P.nodo.fen, aj.fonetico));
    const tic = setInterval(() => { if (cfg.enVivo && cfg.enVivo() && !document.hidden) pintarJugadores(); }, 1000);

    return {
      raiz, P, irA, reconstruir, pintar, pintarJugadores,
      destruir() { document.removeEventListener('visibilitychange', alOcultar); clearInterval(tic); detenerRepro(); clearTimeout(pinturaPendiente); window.Motor.apagar(); },
    };
  };
})();

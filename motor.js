// Motor de análisis: Stockfish dentro del navegador, en segundo plano. Apagado hasta que se pide.
(function () {
  'use strict';
  let w = null, listo = false, fenActual = null, alCambiar = null, lineas = {}, pendiente = null, calculando = false, esperandoParada = false;
  const op = { multipv: 2, profundidad: 22 };

  function enviar(t) { if (w) w.postMessage(t); }

  function alMensaje(e) {
    const l = typeof e.data === 'string' ? e.data : '';
    if (l === 'uciok') { enviar('setoption name MultiPV value ' + op.multipv); enviar('isready'); return; }
    if (l === 'readyok') { listo = true; if (pendiente) { const f = pendiente; pendiente = null; lanzar(f); } return; }
    if (l.startsWith('bestmove')) {
      calculando = false;
      if (esperandoParada) { esperandoParada = false; if (pendiente) { const f = pendiente; pendiente = null; lanzar(f); } }
      return;
    }
    if (!l.startsWith('info ') || esperandoParada || !l.includes(' pv ')) return;
    const m = /depth (\d+).*?multipv (\d+).*?score (cp|mate) (-?\d+)(?: (upperbound|lowerbound))?.* pv (.+)$/.exec(l);
    if (!m || m[5]) return;
    const negras = fenActual.split(' ')[1] === 'b', v = +m[4] * (negras ? -1 : 1);
    lineas[m[2]] = { prof: +m[1], n: +m[2], mate: m[3] === 'mate' ? v : null, cp: m[3] === 'cp' ? v : null, pv: m[6].trim().split(/\s+/), fen: fenActual };
    if (alCambiar) alCambiar(Object.keys(lineas).sort().map((k) => lineas[k]), fenActual);
  }

  function lanzar(fen) {
    fenActual = fen; lineas = {}; calculando = true;
    enviar('setoption name MultiPV value ' + op.multipv); enviar('position fen ' + fen); enviar('go depth ' + op.profundidad);
  }

  window.Motor = {
    activo() { return !!w; },
    /** Arranca el motor. aviso(lineas, fen) se llama cada vez que el análisis avanza. */
    encender(aviso, alFallar) {
      alCambiar = aviso;
      if (w) return;
      try {
        w = new Worker('motor/stockfish-17.1-lite-single-03e3232.js');
        w.onmessage = alMensaje;
        w.onerror = function () { window.Motor.apagar(); if (alFallar) alFallar(); };
        enviar('uci');
      } catch (e) { w = null; if (alFallar) alFallar(); }
    },
    apagar() { if (w) { try { w.terminate(); } catch (e) { /* ya parado */ } } w = null; listo = false; calculando = false; esperandoParada = false; pendiente = null; lineas = {}; },
    ajustar(o) { Object.assign(op, o); if (w && fenActual) this.analizar(fenActual); },
    /** Analiza esta posición (deja la anterior). */
    analizar(fen) {
      if (!w) return;
      if (!listo) { pendiente = fen; return; }
      if (calculando) { pendiente = fen; if (!esperandoParada) { esperandoParada = true; enviar('stop'); } return; }
      lanzar(fen);
    },
    /** «+0.35», «-1.20», «M5», «-M3», siempre desde el punto de vista de las blancas. */
    texto(l) { if (!l) return ''; if (l.mate != null) return (l.mate < 0 ? '-M' : 'M') + Math.abs(l.mate); const v = l.cp / 100; return (v > 0 ? '+' : '') + v.toFixed(2); },
    /** De 0 (ganan negras) a 1 (ganan blancas), para la barra. */
    barra(l) { if (!l) return 0.5; if (l.mate != null) return l.mate > 0 ? 1 : 0; return 1 / (1 + Math.exp(-l.cp / 250)); },
  };
})();

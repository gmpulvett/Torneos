// Motor de análisis: Stockfish dentro del navegador, en segundo plano. Apagado hasta que se pide.
// Analiza sin tope de profundidad: cuanto más tiempo se deja, más profundiza.
// Dos versiones del mismo motor: la de varios hilos (usa varios núcleos del procesador) y la de un solo hilo.
// La de varios hilos solo puede arrancar con la página «aislada» (crossOriginIsolated), cosa que consigue sw.js; si no lo está, o si falla, se usa la de un hilo.
(function () {
  'use strict';
  const CON_HILOS = 'motor/stockfish-19-lite.js', SIN_HILOS = 'motor/stockfish-19-lite-single.js';
  let w = null, listo = false, fenActual = null, alCambiar = null, alNombre = null, alFallo = null, lineas = {}, pendiente = null, calculando = false, esperandoParada = false;
  let nombre = '', hashPuesto = 0, hilosPuestos = 1, conHilos = false, hilosFallan = false, relojArranque = null;
  const op = { multipv: 2, hash: 16, hilos: 1 };

  function puedeHilos() { return !hilosFallan && self.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined' && typeof Atomics !== 'undefined'; }
  /** Cuántos hilos se pueden elegir en este dispositivo ahora mismo (1: no se puede elegir). */
  function maxHilos() { return puedeHilos() ? Math.max(1, Math.min(navigator.hardwareConcurrency || 1, 16)) : 1; }

  function enviar(t) { if (w) w.postMessage(t); }
  function seguir() { if (pendiente) { const f = pendiente; pendiente = null; lanzar(f); } }

  function alMensaje(e) {
    const l = typeof e.data === 'string' ? e.data : '';
    if (l.startsWith('id name ')) { nombre = l.slice(8).replace(/\s*WASM.*$/i, '').replace(/\s+Lite\b/i, '').trim(); if (alNombre) alNombre(nombre); return; }
    if (l === 'uciok') { enviar('isready'); return; }
    if (l === 'readyok') { clearTimeout(relojArranque); relojArranque = null; listo = true; seguir(); return; }
    if (l.startsWith('bestmove')) { calculando = false; if (esperandoParada) { esperandoParada = false; seguir(); } return; }
    if (!l.startsWith('info ') || esperandoParada || !l.includes(' pv ')) return;
    const m = /depth (\d+).*?multipv (\d+).*?score (cp|mate) (-?\d+)(?: (upperbound|lowerbound))?.* pv (.+)$/.exec(l);
    if (!m || m[5]) return;
    const negras = fenActual.split(' ')[1] === 'b', v = +m[4] * (negras ? -1 : 1);
    lineas[m[2]] = { prof: +m[1], n: +m[2], mate: m[3] === 'mate' ? v : null, cp: m[3] === 'cp' ? v : null, pv: m[6].trim().split(/\s+/), fen: fenActual };
    if (alCambiar) alCambiar(Object.keys(lineas).sort((a, b) => a - b).map((k) => lineas[k]), fenActual);
  }

  // Solo se llama con el motor parado: ni la memoria ni los hilos se pueden cambiar mientras calcula.
  function lanzar(fen) {
    fenActual = fen; lineas = {}; calculando = true;
    const hilos = conHilos ? Math.max(1, Math.min(op.hilos, maxHilos())) : 1;
    if (conHilos && hilosPuestos !== hilos) { enviar('setoption name Threads value ' + hilos); hilosPuestos = hilos; }
    if (hashPuesto !== op.hash) { enviar('setoption name Hash value ' + op.hash); hashPuesto = op.hash; }
    enviar('setoption name MultiPV value ' + op.multipv); enviar('position fen ' + fen); enviar('go infinite');
  }

  function crear(variosHilos) {
    conHilos = variosHilos; listo = false; calculando = false; esperandoParada = false; hashPuesto = 0; hilosPuestos = 1; nombre = '';
    w = new Worker(variosHilos ? CON_HILOS : SIN_HILOS);
    w.onmessage = alMensaje;
    w.onerror = fallo;
    // Si la versión de varios hilos no contesta (hay teléfonos que no le dan la memoria que pide), se pasa a la de un hilo.
    clearTimeout(relojArranque); relojArranque = variosHilos ? setTimeout(() => { if (!listo) fallo(); }, 12000) : null;
    enviar('uci');
  }
  /** El motor se ha roto. Si era el de varios hilos, se sigue con el de un hilo en la misma posición; si era el de un hilo, se apaga y se avisa. */
  function fallo() {
    const eraConHilos = conHilos, fen = pendiente || fenActual, avisar = alFallo;
    clearTimeout(relojArranque); relojArranque = null;
    if (w) { try { w.terminate(); } catch (e) { /* ya parado */ } } w = null;
    if (eraConHilos) {
      hilosFallan = true;
      try { crear(false); pendiente = fen; return; } catch (e) { /* tampoco el de un hilo */ }
    }
    window.Motor.apagar(); if (avisar) avisar();
  }

  window.Motor = {
    activo() { return !!w; },
    nombre() { return nombre; },
    maxHilos,
    /** Hilos con los que está calculando de verdad. */
    hilos() { return w && conHilos ? hilosPuestos : 1; },
    /** Arranca el motor. aviso(lineas, fen) cada vez que el análisis avanza; conNombre(nombre) cuando el motor dice cómo se llama. */
    encender(aviso, alFallar, conNombre) {
      alCambiar = aviso; alNombre = conNombre || null; alFallo = alFallar || null;
      if (w) { if (nombre && alNombre) alNombre(nombre); return; }
      try { crear(puedeHilos()); }
      catch (e) {
        // Sin la versión de varios hilos, la de uno.
        if (conHilos) { hilosFallan = true; try { crear(false); return; } catch (e2) { /* nada */ } }
        w = null; if (alFallar) alFallar();
      }
    },
    apagar() { clearTimeout(relojArranque); relojArranque = null; if (w) { try { w.terminate(); } catch (e) { /* ya parado */ } } w = null; listo = false; calculando = false; esperandoParada = false; pendiente = null; lineas = {}; hashPuesto = 0; hilosPuestos = 1; fenActual = null; },
    ajustar(o) { Object.assign(op, o); if (w && fenActual) this.analizar(fenActual); },
    /** Analiza esta posición (deja la anterior). */
    analizar(fen) {
      if (!w) return;
      if (!listo) { pendiente = fen; return; }
      if (calculando) { pendiente = fen; if (!esperandoParada) { esperandoParada = true; enviar('stop'); } return; }
      lanzar(fen);
    },
    /** Deja de calcular sin apagar el motor (pantalla apagada o aplicación en segundo plano). */
    descansar() { pendiente = null; if (w && calculando && !esperandoParada) { esperandoParada = true; enviar('stop'); } },
    /** «+0.35», «-1.20», «M5», «-M3», siempre desde el punto de vista de las blancas. */
    texto(l) { if (!l) return ''; if (l.mate != null) return (l.mate < 0 ? '-M' : 'M') + Math.abs(l.mate); const v = l.cp / 100; return (v > 0 ? '+' : '') + v.toFixed(2); },
    /** De 0 (ganan negras) a 1 (ganan blancas), para la barra. */
    barra(l) { if (!l) return 0.5; if (l.mate != null) return l.mate > 0 ? 1 : 0; return 1 / (1 + Math.exp(-l.cp / 250)); },
  };
})();

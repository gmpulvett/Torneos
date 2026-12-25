// Escáner de partidas: la cámara mira un tablero de verdad y la aplicación va apuntando las jugadas.
// La parte que mira la imagen está en vision.js; aquí está la pantalla: la guía hablada para colocar el móvil, el aviso de cada jugada,
// volver atrás, las variantes, corregir a mano y, al terminar, los datos de la partida. Solo se carga al entrar en esta pantalla.
(function () {
  'use strict';
  const A = window.App, N = A.N, V = window.Vision, el = A.el, aj = A.aj;
  const ANCHO = 320;            // lado corto de la imagen con la que se trabaja: de sobra para ver las casillas y ligera para un móvil
  const CADA = 170;             // milisegundos entre una imagen y la siguiente

  const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /** La jugada tal como se dice, con su número delante siempre («3, caballo Félix tres» o «3, negras, caballo Félix seis»). */
  function dicha(n) { return n.num + (n.color === 'b' ? ', negras, ' : ', ') + N.decirJugada(n, aj.fonetico); }

  // ---------- Lo que se dice para colocar el móvil ----------
  const POR = { izquierda: 'por la izquierda', derecha: 'por la derecha', arriba: 'por arriba', abajo: 'por abajo' };
  const HACIA = {
    izquierda: 'Mueve el móvil un poco a la izquierda.', derecha: 'Mueve el móvil un poco a la derecha.',
    arriba: 'Sube un poco el móvil o inclínalo hacia arriba.', abajo: 'Baja un poco el móvil o inclínalo hacia abajo.',
  };
  function textoDeGuia(e) {
    if (e.que === 'nada') return 'No veo el tablero. Apunta la cámara hacia él.';
    if (e.que === 'cerca') return 'El tablero no cabe en la imagen. Aleja el móvil.';
    if (e.que === 'lejos') return 'Veo el tablero, pero muy pequeño. Acerca el móvil.';
    if (e.que === 'lado') {
      const l = e.lados;
      return 'El tablero se corta ' + l.map((x) => POR[x]).join(' y ') + '. ' + (l.length > 1 ? 'Aleja un poco el móvil.' : HACIA[l[0]]);
    }
    return 'Veo el tablero entero. No muevas el móvil.';
  }

  // ---------- Tablero pequeño, solo para la vista ----------
  function tableroPequeno() {
    const caja = el('div', { class: 'escTablero', 'aria-hidden': 'true' }), cs = [];
    for (let f = 7; f >= 0; f--) for (let c = 0; c < 8; c++) { const d = el('div', { class: (f + c) % 2 ? 'cl' : 'os' }); cs[f * 8 + c] = d; caja.append(d); }
    return {
      caja,
      pintar(fen, ultima) {
        const mapa = {}; for (const p of N.piezasDe(fen)) mapa[p.casilla] = p.color + p.tipo;
        for (let k = 0; k < 64; k++) {
          const nombre = 'abcdefgh'[k & 7] + ((k >> 3) + 1), cod = mapa[nombre] || '';
          if (cs[k].dataset.p !== cod) { cs[k].dataset.p = cod; cs[k].innerHTML = cod ? '<svg viewBox="0 0 45 45">' + window.PIEZAS[cod] + '</svg>' : ''; }
          cs[k].classList.toggle('ult', !!ultima && (ultima.from === nombre || ultima.to === nombre));
        }
      },
    };
  }

  // ---------- La pantalla ----------
  // La partida tal como se dejó al ir a buscar su posición en las bases (V95): al volver se enciende otra vez la cámara y se sigue con ella.
  let aparte = null;
  async function abrir(args, sigue) {
    const seguir = A.volviendo ? aparte : null; aparte = null; let aBuscar = false;
    A.titulo('Escanear partida (beta)', 'Escanear partida');
    let flujo = null, video = null, reloj = null, vela = null, vivo = true, trabajando = false;
    let arbol = N.nuevoArbol(), nodo = arbol.raiz, deshecha = null, seg = null;
    let ultimoDicho = '', ultimaVez = 0, ultimaGuia = '', malInicio = 0, rutaBorrador = '', terminada = false, ultimoApunte = '';
    const lienzo = document.createElement('canvas'), ctx = lienzo.getContext('2d', { willReadFrequently: true });

    const estado = el('p', { class: 'escEstado', id: 'escEstado', tabindex: '-1', text: '' });
    const mini = tableroPequeno();
    const lineaJugadas = el('p', { class: 'escJugadas nota', 'aria-hidden': 'true' });
    const zona = el('div', { class: 'escaner' });

    // Diario de la sesión, para poder contar qué ha pasado cuando algo falla. No sale del móvil si no se comparte a mano.
    const diario = (() => { try { return JSON.parse(sessionStorage.getItem('dc.escDiario') || '[]'); } catch (e) { return []; } })();
    let t0 = performance.now();
    function apunta(t) { diario.push(((performance.now() - t0) / 1000).toFixed(1) + ' ' + t); if (diario.length > 600) diario.splice(0, diario.length - 600); try { sessionStorage.setItem('dc.escDiario', JSON.stringify(diario)); } catch (e) { /* sin sitio */ } }
    async function compartirInforme() {
      const t = 'Informe del escáner de Ajedrez en vivo (beta)\n' + new Date().toLocaleString('es') + '\n' + navigator.userAgent + '\n' + diario.join('\n');
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); A.decir('Informe copiado. Pégalo en un mensaje.', { ya: true }); } catch (e) { A.ventana('Informe del escáner', [el('p', { class: 'nota', text: 'Copia este texto y envíalo.' }), el('textarea', { text: t, readonly: '' })]); }
    }
    /** Dice algo y lo deja escrito. «ya»: pasa por delante de lo que estuviera pendiente (respuesta a un botón). */
    function decir(t, ya) { estado.textContent = t; ultimoDicho = t; ultimaVez = performance.now(); A.decir(t, ya ? { ya: true } : undefined); }
    /** Una indicación de colocación: solo cuando cambia, o cada cinco segundos si sigue igual. */
    function indicar(t) {
      const ahora = performance.now();
      if (t === ultimaGuia && ahora - ultimaVez < 5000) return;
      if (t !== ultimaGuia && ahora - ultimaVez < 1400) { estado.textContent = t; return; }   // no atropellar al lector
      ultimaGuia = t; decir(t);
    }

    function apagar() {
      clearTimeout(reloj); reloj = null;
      if (flujo) { for (const t of flujo.getTracks()) t.stop(); flujo = null; }
      if (video) { video.srcObject = null; }
      if (vela) { try { vela.release(); } catch (e) { /* nada */ } vela = null; }
    }
    async function pedirVela() { try { if (navigator.wakeLock && !vela && document.visibilityState === 'visible') { vela = await navigator.wakeLock.request('screen'); vela.addEventListener('release', () => { vela = null; }); } } catch (e) { vela = null; } }
    const alVolver = () => { if (flujo && document.visibilityState === 'visible') pedirVela(); };
    document.addEventListener('visibilitychange', alVolver);

    // ----- Primera pantalla: qué es y qué hace falta -----
    function portada(mensaje) {
      apagar(); montada = false; A.btnPiezas.hidden = true; A.btnPartida.hidden = true;
      zona.replaceChildren(...[
        mensaje ? el('p', { class: 'error', role: 'alert', text: mensaje }) : null,
        el('p', { class: 'nota', text: 'Función en fase beta: está en pruebas y puede fallar.' }),
        el('p', { text: 'La cámara mira un tablero de verdad y la aplicación apunta la partida mientras se juega. Sirve cualquier tablero, también los adaptados, y cualquier color de casillas y de piezas.' }),
        el('h2', { text: 'Antes de empezar' }),
        el('ul', { class: 'escLista' },
          el('li', { text: 'El tablero tiene que estar quieto, sobre una mesa.' }),
          el('li', { text: 'El móvil también tiene que estar quieto: en un soporte, apoyado en algo o sujeto por otra persona. Con el móvil en la mano mientras se mueven las piezas no funciona.' }),
          el('li', { text: 'El tablero entero tiene que caber en la imagen. Mejor desde arriba o desde un lado, un poco en alto.' }),
          el('li', { text: 'Las piezas, en la posición inicial.' })),
        el('p', { class: 'nota', text: 'Al activar la cámara, la aplicación te dice con la voz hacia dónde mover el móvil hasta que vea el tablero entero.' }),
        el('div', { class: 'columna' },
          el('button', { type: 'button', class: 'destacado', id: 'escActivar', text: 'Activar la cámara', onclick: activar }),
          el('button', { type: 'button', text: 'Cómo funciona', onclick: ayuda }))].filter(Boolean));
    }
    function ayuda() {
      A.ventana('Cómo funciona', [
        el('p', { text: 'Cuando la aplicación dice «Ya puedes empezar», juega con normalidad. Después de cada jugada, aparta la mano del tablero: la aplicación dice la jugada que ha visto.' }),
        el('p', { text: 'No hace falta decir qué color llevas: son blancas quien mueve primero.' }),
        el('p', { text: 'Si se hacen dos jugadas muy seguidas, las apunta las dos. Si no reconoce una jugada, avisa, y puedes ponerla tú con «Añadir una jugada a mano».' }),
        el('p', { text: 'Para probar otra jugada, vuelve a poner la pieza donde estaba o pulsa «Volver una jugada atrás»: no se borra nada. Si desde ahí se juega otra cosa, la aplicación dice «Nueva variante» y la línea anterior se conserva.' }),
        el('p', { text: 'Si una jugada sobra, «Borrar la jugada» la quita de verdad.' }),
        el('p', { text: 'La partida solo se termina con el botón «Partida completada». Después puedes escribir los nombres y el resultado, anotarla y guardarla en tus bases de datos.' }),
        el('p', { class: 'nota', text: 'La imagen de la cámara no sale del móvil: no se graba ni se envía a ningún sitio.' })]);
    }

    // ----- Cámara -----
    async function activar(antes) {
      antes = antes && antes.seg ? antes : null;
      if (window.Sonido) window.Sonido.despertar();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { portada('Este navegador no deja usar la cámara desde aquí.'); return; }
      estado.textContent = 'Activando la cámara…';
      video = el('video', { class: 'escVideo', 'aria-hidden': 'true', tabindex: '-1' });
      video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
      try {
        // 4:3 (V85): con el móvil en vertical la imagen es más ancha que en 16:9 y llena la pantalla de lado a lado, como un tablero.
        flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } });
      } catch (e) {
        if (!vivo) return;
        portada(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'No hay permiso para usar la cámara. Dáselo en los ajustes del navegador y vuelve a intentarlo.'
          : e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'No encuentro ninguna cámara en este dispositivo.' : 'No se ha podido abrir la cámara.');
        A.decir('No se ha podido abrir la cámara.', { ya: true });
        return;
      }
      if (!vivo) { apagar(); return; }
      video.addEventListener('resize', medir); video.addEventListener('loadedmetadata', medir);
      video.srcObject = flujo;
      try { await video.play(); } catch (e) { /* en algunos navegadores arranca solo */ }
      pedirVela();
      seg = antes ? antes.seg : V.Seguidor({});
      diario.length = 0; t0 = performance.now(); apunta('cámara ' + video.videoWidth + 'x' + video.videoHeight);
      window.Escaner.seguidor = seg;   // a la vista, para las pruebas y para averiguar qué ha pasado cuando algo falla
      seg.candidatas = (hondo) => V.candidatas(N.Chess, nodo.fen, seg.fisico, nodo.padre ? nodo.padre.fen : null, hondo);
      if (antes) {
        arbol = antes.arbol; nodo = antes.nodo; deshecha = antes.deshecha; malInicio = 0; ultimaGuia = ''; rutaBorrador = antes.rutaBorrador;
        recolocar(); const r = A.$('#escRepetir'); if (r) r.focus({ preventScroll: true }); reloj = setTimeout(paso, 600); return;
      }
      arbol = N.nuevoArbol(); nodo = arbol.raiz; deshecha = null; malInicio = 0; ultimaGuia = ''; rutaBorrador = 'nueva/esc' + Date.now().toString(36);
      pantallaDeCamara();
      decir('Cámara activada. Apunta al tablero.', true);
      const r = A.$('#escRepetir'); if (r) r.focus({ preventScroll: true });
      reloj = setTimeout(paso, 600);
    }

    // La pantalla de la cámara se monta una sola vez (mover el vídeo de sitio lo pararía en iPhone); después solo cambian los botones.
    const botones = el('div', { class: 'botonesEsc' });
    const arriba = el('div', { class: 'escArriba coloca' });
    const medir = () => { if (video && video.videoWidth) zona.style.setProperty('--razon', (video.videoWidth / video.videoHeight).toFixed(4)); };
    let montada = false;
    function pantallaDeCamara() {
      if (!montada) { arriba.replaceChildren(video, el('div', { class: 'escLado', 'aria-hidden': 'true' }, mini.caja, lineaJugadas)); zona.replaceChildren(arriba, estado, botones); montada = true; }
      const jugando = seg && seg.fase === 'jugar', buscando = seg && seg.fase !== 'jugar' && seg.guardado;
      A.btnPiezas.hidden = !jugando; A.btnPiezas.onclick = () => A.verPiezas(nodo.fen);   // V85
      A.Bases.menuDeTablero(() => { const n = nodo; return { fen: n.fen, fens: [arbol.raiz.fen].concat(N.camino(n).map((x) => x.fen)), alIr: () => { aparte = { arbol, nodo: n, deshecha, seg, rutaBorrador }; aBuscar = true; } }; });
      A.btnPartida.hidden = !jugando;
      medir(); arriba.className = 'escArriba ' + (jugando ? 'juega' : 'coloca');   // solo cambia el tamaño: el vídeo no se mueve de sitio
      const b = (id, texto, accion, clase, dicho) => el('button', { type: 'button', id, class: clase || null, text: texto, 'aria-label': dicho || null, onclick: accion });
      botones.replaceChildren(...(jugando ? [
        b('escDeshacer', 'Volver una jugada atrás', atras),
        aBorrar() ? b('escBorrar', 'Borrar la jugada ' + N.sanVisible(aBorrar().san), borrar, null, 'Borrar la jugada ' + N.decirJugada(aBorrar(), aj.fonetico)) : null,
        b('escPosicion', 'Decir dónde estamos', dondeEstamos),
        b('escAnadir', 'Añadir una jugada a mano', () => aMano(false)),
        nodo.padre ? b('escCorregir', 'Corregir la última jugada', () => aMano(true)) : null,
        b('escTerminar', 'Partida completada', terminar, 'destacado'),
        b('escRecolocar', 'Volver a colocar el móvil', recolocar),
      ] : [
        b('escRepetir', 'Repetir la indicación', () => decir(ultimoDicho || 'Apunta la cámara al tablero.', true)),
        !buscando && malInicio >= 12 ? b('escForzar', 'Empezar de todos modos', () => { seg.forzar = true; decir('De acuerdo. Empiezo con el tablero como está.', true); }) : null,
        buscando ? b('escTerminar', 'Partida completada', terminar, 'destacado') : null,
        b('escParar', buscando ? 'Dejar la partida y apagar la cámara' : 'Apagar la cámara', salirDeCamara),
      ]).filter(Boolean));
      pintar();
    }
    async function salirDeCamara() {
      if (arbol.raiz.hijos.length && !(await A.confirmar('Apagar la cámara', 'La partida apuntada hasta ahora queda guardada en el Portapapeles.', 'Apagar la cámara'))) return;
      guardarBorrador(); portada(); A.decir('Cámara apagada.', { ya: true });
    }
    function pintar() {
      mini.pintar(nodo.fen, nodo.padre ? nodo : null);
      const c = N.camino(nodo); let t = '';
      for (const n of c) t += (n.color === 'w' ? n.num + '. ' : c[0] === n ? n.num + '… ' : '') + N.sanVisible(n.san) + ' ';
      lineaJugadas.textContent = t.trim() || 'Todavía no hay jugadas.'; lineaJugadas.scrollTop = lineaJugadas.scrollHeight;
    }

    // ----- Una imagen de la cámara -----
    function paso() {
      reloj = null; if (!vivo || !flujo) return;
      const t0 = performance.now();
      if (!trabajando && video.videoWidth && document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) {
        trabajando = true;
        try {
          const esc = ANCHO / Math.min(video.videoWidth, video.videoHeight), w = Math.round(video.videoWidth * esc), h = Math.round(video.videoHeight * esc);
          if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
          ctx.drawImage(video, 0, 0, w, h);
          atender(seg.cuadro(ctx.getImageData(0, 0, w, h).data, w, h));
        } catch (e) { /* una imagen mala no para nada */ }
        trabajando = false;
      }
      reloj = setTimeout(paso, Math.max(30, CADA - (performance.now() - t0)));
    }

    function atender(e) {
      if (!e || !e.tipo) return;
      { const k = e.tipo + (e.que ? ':' + e.que : '') + (e.lados ? ':' + e.lados.join('+') : ''); if (e.tipo !== 'cambio' && k !== ultimoApunte) { ultimoApunte = k; apunta(k + (e.tipo === 'listo' || e.tipo === 'recolocado' ? ' lado ' + seg.lado.toFixed(0) : '') + (e.tipo === 'duda' ? ' total ' + (e.total || 0).toFixed(1) + ' ruido ' + seg.ruido.toFixed(1) : '') + (e.tipo === 'inicioMal' ? ' fallos ' + e.fallos : '')); } }
      if (e.tipo === 'guia') { if (seg.fase !== 'jugar') indicar(e.que === 'entero' && seg.guardado ? 'Veo el tablero entero. No muevas el móvil.' : textoDeGuia(e)); return; }
      if (e.tipo === 'inicioMal') {
        malInicio++;
        if (malInicio === 12) pantallaDeCamara();
        if (malInicio % 28 === 4) {
          if (window.Sonido && malInicio === 4) window.Sonido.bandera();
          decir('Veo el tablero, pero no reconozco la posición inicial: puede que falte una pieza o que haya alguna fuera de su sitio. Revisa las piezas.' + (malInicio >= 12 ? ' Si están bien, pulsa Empezar de todos modos.' : ''));
        }
        return;
      }
      if (e.tipo === 'listo') {
        if (window.Sonido) window.Sonido.inicio();
        malInicio = 0; pantallaDeCamara();
        // El lector se lleva al aviso: así lo dice una sola vez y, desde ahí, los botones de la partida quedan justo debajo.
        estado.textContent = 'Perfecto. Tablero centrado y posición inicial comprobada. Ya puedes empezar a jugar.'; ultimoDicho = estado.textContent; ultimaVez = performance.now();
        estado.focus({ preventScroll: true });
        return;
      }
      if (e.tipo === 'perdido') { if (window.Sonido) window.Sonido.bandera(); ultimaGuia = ''; pantallaDeCamara(); decir('He dejado de ver el tablero. La partida sigue apuntada. Coloca el móvil; te voy diciendo.'); return; }
      if (e.tipo === 'noCasa') { if (e.veces % 20 === 1) decir('Veo un tablero, pero las piezas no están como en la partida apuntada. Déjalas como estaban.'); return; }
      if (e.tipo === 'recolocado') {
        if (window.Sonido) window.Sonido.inicio();
        pantallaDeCamara();
        if (e.dudosa) { decir('Vuelvo a ver el tablero, pero las piezas no están como las tenía apuntadas. ' + lugar() + ' Compruébalo y, si falta alguna jugada, ponla con Añadir una jugada a mano.'); return; }
        decir('Perfecto. Vuelvo a ver el tablero. ' + (e.cand ? '' : lugar() + ' ') + 'Puedes seguir.');
        // Lo que se haya jugado mientras no se veía se apunta ahora.
        if (e.cand) atender({ tipo: 'cambio', cand: e.cand });
        return;
      }
      if (e.tipo === 'tomado') { decir('Tablero tomado. Puedes seguir.'); return; }
      if (e.tipo === 'duda') { if (window.Sonido) window.Sonido.bandera(); decir('No reconozco lo que ha pasado en el tablero. Comprueba las piezas o usa Añadir una jugada a mano.'); return; }
      if (e.tipo === 'cambio') {
        const c = e.cand;
        if (c.colocada) { apunta('colocada'); decir('Tablero colocado. ' + lugar() + ' Puedes seguir.'); pintar(); return; }
        if (c.atras) {
          const quitada = nodo; deshecha = quitada; nodo = nodo.padre; apunta('atrás (piezas) ' + quitada.san);
          pantallaDeCamara(); decir('Atrás. ' + lugar());
          return;
        }
        const nuevas = [];
        for (const j of c.jugadas) {
          const h = N.agregar(arbol, nodo, j, { mio: true }); if (!h) break;
          if (h.padre.hijos.length > 1 && h.padre.hijos[0] !== h) h.variante = true;
          nodo = h; nuevas.push(h);
        }
        if (!nuevas.length) return;
        deshecha = null; apunta('jugada ' + nuevas.map((n) => n.san).join(' ') + ' coste ' + (e.coste == null ? '-' : e.coste.toFixed(2)) + ' ruido ' + seg.ruido.toFixed(1) + (c.ambigua ? ' dudosa' : '') + (nuevas[0].variante ? ' variante' : ''));
        if (window.Sonido) window.Sonido.pieza(nuevas[nuevas.length - 1].piece);
        const era = nuevas[0].variante ? 'Nueva variante. ' : '';
        if (nuevas.length === 1) A.decirSeguido(era + dicha(nuevas[0]) + '.');
        else A.decirSeguido(era + (nuevas.length === 2 ? 'Dos' : 'Tres') + ' jugadas seguidas: ' + nuevas.map(dicha).join('; ') + '.' + (c.ambigua ? ' Puede que alguna de en medio no sea exacta: revísalas después.' : ''));
        estado.textContent = nuevas.map((n) => n.num + (n.color === 'w' ? '. ' : '… ') + N.sanVisible(n.san)).join('  ');
        pantallaDeCamara(); guardarBorrador();
        const fin = new N.Chess(nodo.fen);
        if (fin.isCheckmate()) A.decirSeguido('Jaque mate. Cuando quieras, pulsa Partida completada.');
        else if (fin.isStalemate()) A.decirSeguido('Rey ahogado: tablas. Cuando quieras, pulsa Partida completada.');
      }
    }

    /** Dónde está la partida, en una frase. */
    function lugar() {
      if (!nodo.padre) return 'Estás en la posición inicial.';
      return 'Estás después de la jugada ' + dicha(nodo) + '. Juegan las ' + (nodo.color === 'w' ? 'negras' : 'blancas') + '.';
    }
    function dondeEstamos() { decir(lugar() + ' ' + N.describirPosicion(nodo.fen, aj.fonetico), true); }

    // ----- Volver atrás, borrar y corregir -----
    /** Volver una jugada atrás: no borra nada. Si desde ahí se juega otra cosa, queda como variante. */
    function atras() {
      if (!nodo.padre) { decir('Estás en la posición inicial.', true); return; }
      const dejada = nodo; deshecha = dejada; nodo = nodo.padre; apunta('atrás (botón) ' + dejada.san);
      pantallaDeCamara();
      decir('Atrás. ' + lugar() + ' Pon las piezas como estaban.', true);
      const b = A.$('#escDeshacer'); if (b) b.focus({ preventScroll: true });
    }
    /** La jugada que borraría el botón: la que se acaba de dejar atrás o, si no se ha vuelto atrás, la última. */
    function aBorrar() { return deshecha && deshecha.padre === nodo ? deshecha : nodo.padre ? nodo : null; }
    async function borrar() {
      const j = aBorrar(); if (!j) return;
      const t = N.decirJugada(j, aj.fonetico);
      // Borrar una jugada que tiene más jugadas detrás se lleva también esas: se pregunta antes.
      if (j.hijos.length && !(await A.confirmar('Borrar la jugada', 'Se borra ' + N.sanVisible(j.san) + ' y todo lo que venía detrás de ella.', 'Borrar'))) return;
      if (j === nodo) nodo = j.padre;
      N.borrarRama(arbol, j); deshecha = null; apunta('borrada ' + j.san);
      pantallaDeCamara(); guardarBorrador();
      decir('Borrada: ' + t + '. ' + lugar() + ' Pon las piezas como estaban.', true);
      const b = A.$('#escDeshacer'); if (b) b.focus({ preventScroll: true });
    }
    /** Poner una jugada con el dedo: detrás de la última (añadir) o en su lugar (corregir). La cámara toma el tablero tal como esté como bueno. */
    async function aMano(corregir) {
      const base = corregir ? nodo.padre : nodo; if (!base) return;
      let legales; try { legales = new N.Chess(base.fen).moves({ verbose: true }); } catch (e) { legales = []; }
      if (!legales.length) { decir('En esta posición no hay jugadas posibles.', true); return; }
      const orden = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
      legales.sort((x, y) => orden[x.piece] - orden[y.piece] || (x.san < y.san ? -1 : 1));
      const elegida = await A.elegir(corregir ? 'Corregir la última jugada' : 'Añadir una jugada', legales.map((m) => ({ texto: N.sanVisible(m.san), dicho: N.decirJugada(m, aj.fonetico), valor: m })),
        corregir ? 'Elige la jugada que se hizo de verdad en lugar de ' + N.sanVisible(nodo.san) + '.' : 'Elige la jugada que se ha hecho en el tablero.');
      if (!elegida) return;
      if (corregir) { const mala = nodo; nodo = base; N.borrarRama(arbol, mala); }
      const h = N.agregar(arbol, nodo, { from: elegida.from, to: elegida.to, promotion: elegida.promotion }, { mio: true });
      if (!h) return;
      nodo = h; deshecha = null; apunta((corregir ? 'corregida a mano ' : 'añadida a mano ') + h.san);
      seg.tomarComoBueno(nodo.fen);
      pantallaDeCamara(); decir((corregir ? 'Corregida. ' : 'Añadida. ') + dicha(h) + '. Deja el tablero como está en esa posición y aparta la mano.', true);
      const b = A.$('#escAnadir'); if (b) b.focus({ preventScroll: true });
    }
    function recolocar() {
      seg.recolocar(); ultimaGuia = ''; pantallaDeCamara();
      decir('De acuerdo. Coloca el móvil; te voy diciendo. La partida sigue apuntada: deja las piezas como están.', true);
    }

    // ----- Terminar: datos de la partida -----
    async function terminar() {
      if (!arbol.raiz.hijos.length) { decir('Todavía no hay ninguna jugada apuntada.', true); return; }
      if (!(await A.confirmar('Partida completada', 'Se apaga la cámara y se pasa a los datos de la partida. Tiene ' + Math.ceil(N.finalDeLinea(arbol.raiz).ply / 2) + ' jugadas.', 'Terminar la partida'))) return;
      apagar(); montada = false; guardarBorrador();
      const hoy = new Date(), dos = (n) => String(n).padStart(2, '0');
      const campo = (id, rotulo, valor, tipo) => { const c = el('input', { id, type: tipo || 'text', autocomplete: 'off' }); c.value = valor || ''; return [el('label', { for: id, text: rotulo }), c]; };
      const res = el('select', { id: 'escRes' },
        el('option', { value: '*', text: 'Sin resultado' }), el('option', { value: '1-0', text: 'Ganan las blancas' }),
        el('option', { value: '0-1', text: 'Ganan las negras' }), el('option', { value: '1/2-1/2', text: 'Tablas' }));
      const fin = new N.Chess(N.finalDeLinea(arbol.raiz).fen);
      if (fin.isCheckmate()) res.value = fin.turn() === 'w' ? '0-1' : '1-0'; else if (fin.isStalemate() || fin.isInsufficientMaterial()) res.value = '1/2-1/2';
      A.titulo('Datos de la partida'); A.btnPiezas.hidden = true; A.btnPartida.hidden = true;
      zona.replaceChildren(
        el('p', { text: 'Partida apuntada. Escribe los datos que quieras; todos se pueden dejar en blanco.' }),
        el('form', { class: 'columna', onsubmit: (ev) => { ev.preventDefault(); abrirPartida(); } },
          campo('escBlancas', 'Blancas'), campo('escNegras', 'Negras'), campo('escEvento', 'Torneo o motivo'),
          campo('escFecha', 'Fecha', hoy.getFullYear() + '-' + dos(hoy.getMonth() + 1) + '-' + dos(hoy.getDate()), 'date'),
          el('label', { for: 'escRes', text: 'Resultado' }), res,
          el('button', { type: 'submit', class: 'destacado', text: 'Abrir la partida para repasarla y guardarla' })),
        el('p', { class: 'nota', text: 'En la pantalla siguiente puedes repasar las jugadas, anotarlas, guardar la partida en tus bases de datos o compartirla.' }));
      A.decir('Partida apuntada. Ahora puedes escribir los datos.', { ya: true });
      const b = A.$('#escBlancas'); if (b) b.focus({ preventScroll: true });
    }
    function etiquetasDe() {
      const v = (id) => { const c = A.$('#' + id); return c ? c.value.trim() : ''; }, hoy = new Date(), dos = (n) => String(n).padStart(2, '0');
      const f = v('escFecha'), fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) ? f.replace(/-/g, '.') : hoy.getFullYear() + '.' + dos(hoy.getMonth() + 1) + '.' + dos(hoy.getDate());
      return { Event: v('escEvento') || '?', Site: '?', Date: fecha, Round: '?', White: v('escBlancas') || '?', Black: v('escNegras') || '?', Result: v('escRes') || '*' };
    }
    /** La partida, tal como va, queda apuntada como partida sin guardar y en el Portapapeles: si se cierra la aplicación, no se pierde. */
    function guardarBorrador() {
      if (!arbol.raiz.hijos.length || !rutaBorrador) return null;
      const tags = etiquetasDe(), pgn = N.escribirPGN(arbol, tags, { mios: true });
      const titulo = tags.White !== '?' || tags.Black !== '?' ? (tags.White === '?' ? 'Blancas' : tags.White) + ' contra ' + (tags.Black === '?' ? 'negras' : tags.Black) : 'Partida escaneada';
      A.borradores.poner(rutaBorrador, { titulo, base: 0, sucia: true, pgn });
      A.portapapeles.abrir({ ruta: rutaBorrador, titulo, origen: 'Escáner de partidas', pgn });
      return rutaBorrador;
    }
    function abrirPartida() {
      const ruta = guardarBorrador(); if (!ruta) return;
      terminada = true; A.reemplazar(ruta);
    }

    // ----- Arranque y salida -----
    // Siempre en claro, tenga la persona el fondo que tenga (Daniel, 23/12/2026). Al salir vuelve el suyo.
    A.fondoClaro(true);
    A.poner(zona);
    portada(); if (seguir) activar(seguir);
    return function salir() {
      vivo = false; A.fondoClaro(false);
      if (!terminada && arbol.raiz.hijos.length && guardarBorrador() && !aBuscar) A.decir('La partida escaneada queda en el Portapapeles.', { espera: 900 });
      apagar(); document.removeEventListener('visibilitychange', alVolver);
    };
  }

  window.Escaner = { abrir, textoDeGuia };
})();

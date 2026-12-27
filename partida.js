// El visor: tablero accesible, jugadas, variantes propias, anotaciones, motor y reproducción.
// Lo usan las retransmisiones de Lichess y las bases propias.
(function () {
  'use strict';
  const A = window.App, N = A.N, el = A.el, aj = A.aj;
  const SVG = 'http://www.w3.org/2000/svg';
  // Con el dedo (móvil o tableta) el lector de pantalla sigue al foco; con teclado y ratón, no hace falta moverlo.
  const conDedo = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  // Con ratón (ordenador) la notación va en un recuadro con desplazamiento propio; con el dedo, entera en la página.
  const conRecuadro = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  // ----- Imagen de la posición, para compartirla: solo el tablero, las piezas y las letras y números de las casillas -----
  const figuras = { clave: '', img: {}, lista: null };
  const colorDe = (nombre) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
  function prepararFiguras() {
    const col = { pb: colorDe('--pb') || '#FFFFFF', pn: colorDe('--pn') || '#000000', pd: colorDe('--pd') || '#ECECEC' }, clave = col.pb + col.pn + col.pd;
    if (figuras.clave === clave && figuras.lista) return figuras.lista;
    figuras.clave = clave; figuras.img = {};
    const img = figuras.img;
    figuras.lista = Promise.all(Object.keys(window.PIEZAS).map((cod) => new Promise((ok) => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" width="270" height="270">' + window.PIEZAS[cod].replace(/var\(--(p[bnd])\)/g, (t, k) => col[k]) + '</svg>';
      const im = new Image(); im.onload = () => { img[cod] = im; ok(); }; im.onerror = () => ok();
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    })));
    return figuras.lista;
  }
  function figurasListas() { return !!figuras.lista && Object.keys(window.PIEZAS).every((c) => figuras.img[c]); }
  /** Devuelve un archivo PNG con la posición, vista desde el bando que está abajo en el tablero. Sin marcas de última jugada ni flechas. */
  function imagenDePosicion(fen, orient) {
    const L = 1080, c = L / 8, lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = L;
    const g = lienzo.getContext('2d'), clara = colorDe('--clara') || '#C9A06A', oscura = colorDe('--oscura') || '#7A5236', mapa = {};
    for (const p of N.piezasDe(fen)) mapa[p.casilla] = p.color + p.tipo;
    g.font = '700 ' + Math.round(c * 0.2) + 'px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const col = (orient === 'w' ? 'abcdefgh' : 'hgfedcba')[j], fila = orient === 'w' ? 8 - i : i + 1, osc = ('abcdefgh'.indexOf(col) + fila) % 2 === 1;
      g.fillStyle = osc ? oscura : clara; g.fillRect(j * c, i * c, c, c);
      g.fillStyle = osc ? clara : oscura;
      if (j === 0) { g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(String(fila), c * 0.06, i * c + c * 0.07); }
      if (i === 7) { g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(col, (j + 1) * c - c * 0.06, L - c * 0.08); }
      const cod = mapa[col + fila];
      if (cod) { if (!figuras.img[cod]) throw new Error('figura'); g.drawImage(figuras.img[cod], j * c + c * 0.03, i * c + c * 0.03, c * 0.94, c * 0.94); }
    }
    const datos = atob(lienzo.toDataURL('image/png').split(',')[1]), bytes = new Uint8Array(datos.length);
    for (let k = 0; k < datos.length; k++) bytes[k] = datos.charCodeAt(k);
    return new File([bytes], 'posicion.png', { type: 'image/png' });
  }
  function copiarTexto(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise((ok, mal) => {
      const a = el('textarea', { 'aria-hidden': 'true', style: 'position:fixed;opacity:0' }); a.value = t; document.body.append(a); a.select();
      let bien = false; try { bien = document.execCommand('copy'); } catch (e) { bien = false; } a.remove(); (bien ? ok : mal)();
    });
  }

  /**
   * cfg: { arbol, tags, nodo, jugadores: { w, b } con { nombre, titulo, elo, fed },
   *        relojes(nodo) -> { w, b, corre } | null, enVivo() -> bool, alEditar(), propia (partida de una base del usuario),
   *        vecinas() -> { pos, total, rotulo, de, ir(delta) } | null (las otras partidas de la ronda o de la base),
   *        exportar(), exportarMas() (opcional), guardar() (opcional), datos() -> [[nombre, valor]], menu() -> [{ texto, accion, clase, desactivado }] }
   */
  /**
   * Dónde se estaba en cada partida al dejar su pantalla (las jugadas desde el principio). Al volver a ella (Volver, la X) se sigue en esa misma jugada,
   * por ejemplo tras mirar Ajustes, Ayuda o Información desde el menú (Daniel, 20/12/2026). Solo en memoria, mientras la aplicación está abierta.
   */
  // Se apunta también a qué profundidad del historial estaba (V95): al buscar una posición se puede abrir, entre las halladas, la misma partida de la que se viene.
  const sitios = new Map();
  // Partidas que se dejaron para buscar su posición. Al volver a una en directo se pide otra vez a Lichess en lugar de usar la copia reciente (vistas.js): si se abriera con la copia, las jugadas
  // hechas mientras tanto llegarían después, como nuevas, y el tablero se iría con ellas de la posición en la que se estaba.
  const porBuscar = new Set(); A.vuelveDeBuscar = () => A.volviendo && porBuscar.delete(A.rutaActual() + '|' + A.hondo);
  const caminoDe = (n) => { const c = []; for (let x = n; x && x.padre; x = x.padre) c.unshift(x.san); return c; };
  const nodoDe = (arbol, c) => { let x = arbol.raiz; for (const san of c) { x = x.hijos.find((h) => h.san === san); if (!x) return null; } return x; };
  /**
   * Botón «Piezas», justo a la derecha de «Leer posición» (Daniel, 20/12/2026): una ventana con una pieza por línea,
   * para recorrerlas deslizando: blancas primero (rey, dama, torres, alfiles, caballos, peones) y después las negras. Solo para leer: las líneas no se pulsan.
   * Arriba, quién juega (el lector empieza ahí); después las piezas; abajo del todo, el material (Daniel, 20/12/2026).
   * V85 (Daniel, 23/12/2026): el botón está en todos los tableros (partidas, problemas, colocar las piezas, dictados y escáner). alCerrar: lo que hace esa pantalla al cerrarse la ventana.
   */
  A.verPiezas = function (fen, alCerrar) {
    const aj = A.aj, todas = N.piezasDe(fen), filas = [];
    for (const color of ['w', 'b']) for (const tipo of ['k', 'q', 'r', 'b', 'n', 'p'])
      for (const pz of todas.filter((x) => x.color === color && x.tipo === tipo).sort((x, y) => (x.casilla[0] === y.casilla[0] ? x.casilla[1] - y.casilla[1] : x.casilla[0] < y.casilla[0] ? -1 : 1)))
        filas.push(el('li', { text: N.nombrePieza(pz).replace(/^./, (c) => c.toUpperCase()) + ', ' + N.casilla(pz.casilla, aj.fonetico) }));
    const turno = el('p', { class: 'turnoPiezas', tabindex: '-1', text: fen.split(' ')[1] === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.' });
    // Abajo del todo, una sola línea con el material y los desequilibrios (V54).
    const balance = el('p', { class: 'resumenPiezas', text: N.balanceDicho(fen, aj.fonetico) });
    A.ventana('Piezas', [turno, el('ul', { class: 'listaPiezas' }, filas), balance], alCerrar || null, 'datos');
    turno.focus();
  };
  A.visor = function (cfg) {
    const miRuta = A.rutaActual(), miSitio = miRuta + '|' + A.hondo, sitio = sitios.get(miSitio) || sitios.get(miRuta), vuelta = A.volviendo && sitio ? nodoDe(cfg.arbol, sitio) : null;
    const P = { arbol: cfg.arbol, nodo: vuelta || cfg.nodo || cfg.arbol.raiz, orient: cfg.orient === 'b' ? 'b' : 'w', sel: null, destinos: [], repro: null, lineas: [], motor: false, botones: new Map(), cas: {}, vistas: new Set() };
    const vivo = () => !!(cfg.enVivo && cfg.enVivo());
    /**
     * Leer posición, Resumen y tocar a un jugador (Daniel, 20/12/2026: tardaba, empezaba, y el nombre del botón se volvía a leer y la cortaba).
     * Iban por el aviso «tranquilo», que VoiceOver deja para después de lo que esté diciendo y que en iPhone puede hacerle repetir el botón.
     * Ahora van por el aviso que corta, como las jugadas: se oyen al momento, enteras, y nada las pisa salvo otro toque.
     */
    const LECTURA = { ya: true, espera: 250 };
    /**
     * Lecturas largas pedidas con un toque (Leer posición, Resumen, un jugador). Daniel, 20/12/2026, partida en directo con VoiceOver: la posición se cortaba a las cinco piezas,
     * tenía pausas raras entre piezas y al empezar se colaba un trozo del nombre del botón. Dos medidas:
     *  - (V49 a V87) Mientras se leía, los relojes no se repintaban, por si eran ellos los que trababan a VoiceOver. QUITADO en la V88 (Daniel, 23/12/2026: «los tiempos no se mueven,
     *    se mueven a saltos»): la pausa duraba lo calculado para una voz lenta (hasta 40 segundos) y, al ir al reloj después de pulsar Resumen, se veía y se oía el tiempo de cuando se pulsó.
     *    Los relojes no eran la causa de aquellos cortes: Daniel contó que antes de la V41 «Leer posición» iba perfecta en directo, con los relojes cambiando cada segundo, y la V50 encontró
     *    el motivo (el teléfono soltaba el sonido de la aplicación unos segundos después de cada golpe de pieza). Ahora los relojes van siempre al segundo, a la vista y para el lector.
     *    P.lecturaHasta solo dice hasta cuándo se queda sin nombre el botón pulsado. SIN COMPROBAR con VoiceOver real; si volvieran las pausas raras al leer, lo que hay que recuperar
     *    es la pausa del nombre de los relojes (aria-label) mientras dura la lectura, no la del tiempo a la vista.
     *  - El botón pulsado se queda sin nombre mientras se lee, como Siguiente: VoiceOver ya no tiene qué volver a decir. Lo recupera al salir de él o al terminar la lectura.
     */
    const MUDO_L = '\u200B';
    function leerLargo(texto, boton) {
      const dura = Math.min(40000, 1000 + texto.length * 110);
      P.lecturaHasta = performance.now() + 250 + dura;
      if (boton && boton.getAttribute('aria-label') !== MUDO_L) {
        const nombre = boton.getAttribute('aria-label');
        boton.setAttribute('aria-label', MUDO_L); boton.setAttribute('aria-roledescription', MUDO_L);
        let reloj = null;
        const devolver = () => { clearTimeout(reloj); boton.removeEventListener('blur', devolver); if (boton.getAttribute('aria-label') === MUDO_L) { boton.setAttribute('aria-label', nombre); boton.removeAttribute('aria-roledescription'); } };
        const mirar = () => { if (performance.now() < (P.lecturaHasta || 0)) reloj = setTimeout(mirar, 1000); else devolver(); };
        boton.addEventListener('blur', devolver); reloj = setTimeout(mirar, 1000);
        P.devolverNombres = (P.devolverNombres || []).concat(devolver);
      }
      A.decir(texto, LECTURA);
    }

    // ----- Barra de moverse por la partida -----
    // Va fija abajo y nunca cambia: ni de sitio, ni de nombres, ni de estado.
    // Así el lector de pantalla no tiene motivo para volver a decir el nombre del botón cada vez que se pasa una jugada.
    const boton = (dibujo, texto, dicho, accion) => el('button', { type: 'button', 'aria-label': dicho, onclick: accion }, A.icono(dibujo), el('span', { 'aria-hidden': 'true', text: texto }));
    /**
     * Botón que se pulsa muchas veces seguidas (Siguiente, Anterior, Inicio, Final).
     * El lector dice su nombre al llegar a él. Desde la primera pulsación se queda sin nombre y sin la palabra «botón»:
     * así, si el lector lo vuelve a leer (al tocarlo otra vez con el dedo, o porque la pantalla ha cambiado), no hay nada que decir
     * y solo se oyen la pieza y la jugada. Recupera el nombre al salir de él, o a los ocho segundos de no pulsarlo.
     */
    // Carácter sin anchura: el lector no tiene nada que pronunciar. Con el espacio duro (U+00A0) VoiceOver llegaba a decir «espacio».
    const MUDO = '\u200B', mudos = [];
    function botonMudo(dibujo, texto, accion) {
      // En la primera pulsación el botón acaba de quedarse sin nombre y el lector lo repasa un instante: la jugada se dice un poco después, para que no se la coma.
      // Mientras el sonido arranca por primera vez (iPhone), la jugada que se acaba de pedir todavía no se ha dicho: otra pulsación la pisaría y se oiría solo la segunda.
      // Android: el botón conserva siempre su nombre. TalkBack no lo repite al pulsar (nada cambia en él) y, al tocarlo con el dedo, dice cuál es; sin nombre diría «sin etiqueta».
      // Ajuste de Android «Callar el nombre de Siguiente y Anterior después de pulsarlos» (activado de fábrica): se quedan mudos igual que en iPhone; desactivado, conservan siempre el nombre.
      const b = boton(dibujo, texto, texto, A.esAndroid && !aj.mudosAndroid ? () => { P.esperaExtra = 0; accion(); } : () => { if (P.arrancando) { A.apuntar('toque ignorado: el sonido está arrancando'); return; } P.esperaExtra = b.getAttribute('aria-label') === MUDO ? 0 : 450; callar(); accion(); P.esperaExtra = 0; });
      let vuelve = null;
      function hablar() { clearTimeout(vuelve); vuelve = null; if (b.getAttribute('aria-label') !== texto) { b.setAttribute('aria-label', texto); b.removeAttribute('aria-roledescription'); } }
      function callar() {
        for (const otro of mudos) if (otro !== hablar) otro();
        if (b.getAttribute('aria-label') !== MUDO) { b.setAttribute('aria-label', MUDO); b.setAttribute('aria-roledescription', MUDO); }
        // A los ocho segundos recupera el nombre, pero nunca mientras el lector puede estar diciendo todavía la jugada o su comentario:
        // al cambiar el nombre del botón en el que está, VoiceOver lo anuncia y corta lo que decía (Daniel, 19/12/2026: se cortaban los comentarios largos).
        const tardio = () => { if (performance.now() < (P.hablaHasta || 0)) vuelve = setTimeout(tardio, 1000); else hablar(); };
        clearTimeout(vuelve); vuelve = setTimeout(tardio, 8000);
      }
      b.addEventListener('blur', hablar); mudos.push(hablar);
      return b;
    }
    // Al llevar el lector a cualquier otra cosa de la pantalla, los botones recuperan su nombre.
    const alEnfocarOtro = (e) => { if (!nav.contains(e.target)) for (const h of mudos) h(); };
    document.addEventListener('focusin', alEnfocarOtro);
    const bInicio = botonMudo('inicio', 'Inicio', () => {
      if (P.nodo.padre) irA(P.arbol.raiz); else A.decir('Es la posición inicial.');
      // Desde el principio, lo que sigue es pasar jugadas: el lector se coloca ya en Siguiente, sin tener que buscarlo.
      if (conDedo) bSig.focus({ preventScroll: true });
    });
    const bAnt = botonMudo('anterior', 'Anterior', () => { if (P.nodo.padre) irA(P.nodo.padre); else A.decir('Es la posición inicial.'); });
    const bSig = botonMudo('siguiente', 'Siguiente', () => adelante());
    // «Final» lleva siempre a donde va la partida: en una partida en juego, a la posición actual.
    const bFin = botonMudo('final', 'Final', () => {
      const u = N.ultimoOficial(P.arbol), f = vivo() || (u !== P.arbol.raiz && enLineaOficial(P.nodo)) ? u : N.finalDeLinea(P.nodo);
      // En directo y ya en la última jugada: se aprovecha el toque para dejar el sonido listo para las jugadas que lleguen.
      if (f !== P.nodo) irA(f); else { if (vivo() && aj.sonido) window.Sonido.despertar(); A.decir(ultimaDicha()); }
    });
    /**
     * Botón «Atrás»: volver a las variantes (pedido de Daniel, 19/12/2026; nombre elegido por él), como en su programa del ordenador: desde dentro de una variante, un toque lleva a la jugada
     * en la que empieza, donde están la línea principal y las variantes, y abre ahí el cuadro para elegir (V93, 25/12/2026: ver volverAVariantes). Si esa variante estaba dentro de otra,
     * «Atrás un nivel», en el cuadro, lleva al punto de la de fuera, y así hasta la línea principal.
     * En las bases propias está siempre en la barra. En una partida de torneo aparece en cuanto el usuario mete su primera jugada (sin quitarle el sitio al lector).
     */
    const bVariantes = boton('variantes', 'Atrás', 'Atrás', volverAVariantes);
    bVariantes.classList.add('variantes');
    const bRepro = boton('reproducir', 'Reproducir', 'Reproducir la partida', alternarRepro);
    const bMotor = boton('motor', 'Motor', A.conEstado('Motor', false), alternarMotor);
    const bGirar = boton('girar', 'Girar', 'Girar el tablero', () => girar());
    // Los dos que más se usan (Anterior y Siguiente) son los más anchos y llevan color; los demás, más estrechos.
    bAnt.classList.add('paso'); bSig.classList.add('paso');
    const nav = el('nav', { class: 'navPartida', 'aria-label': 'Moverse por la partida' }, bInicio, bAnt, bSig, bVariantes, bFin, bRepro, bGirar, bMotor);
    /** El botón de las variantes: siempre en las bases propias; en las partidas de torneos, solo si el usuario ha metido alguna jugada suya. */
    function verVariantes() {
      let ver = !!cfg.propia;
      if (!ver) for (const n of P.arbol.porId.values()) if (n.mio) { ver = true; break; }
      if (bVariantes.hidden === ver) bVariantes.hidden = !ver;
      if (nav.classList.contains('conVar') !== ver) nav.classList.toggle('conVar', ver);
    }

    // ----- Pasar a otra partida de la ronda o de la base, sin salir -----
    function otraPartida(d) {
      const v = cfg.vecinas(); if (!v) return;
      if (d < 0 && v.pos <= 0) { A.decir('Es la primera partida ' + v.de + '.'); return; }
      if (d > 0 && v.pos >= v.total - 1) { A.decir('Es la última partida ' + v.de + '.'); return; }
      A.focoSel = d < 0 ? '#bPartidaAnt' : '#bPartidaSig'; v.ir(d);
    }
    // Los dos botones están arriba, a los lados del título («Mesa 2 de 12»): flecha hacia arriba, la anterior; hacia abajo, la siguiente, como en la lista.

    // ----- Jugadores y relojes: blancas a la izquierda, negras a la derecha, encima del tablero -----
    // Cada jugador son dos paradas del lector: quién es (con cada dato dicho con su nombre) y su reloj.
    function cajaJugador(color) {
      const j = (cfg.jugadores && cfg.jugadores[color]) || {}, bando = color === 'w' ? 'Blancas' : 'Negras';
      const nombre = j.nombre && j.nombre !== '?' ? j.nombre : bando, coma = nombre.indexOf(',');
      // «Apellidos, Nombre»: los apellidos arriba y el nombre debajo, para que no se corte ninguno.
      const apellidos = coma > 0 ? nombre.slice(0, coma).trim() : nombre, dePila = coma > 0 ? nombre.slice(coma + 1).trim() : '';
      const cortos = [j.titulo, j.elo, j.fed].filter((x) => x && x !== '?');
      const dicho = [nombre === bando ? bando : bando + ': ' + A.nombreDicho(nombre), j.titulo && j.titulo !== '?' ? A.tituloDicho(j.titulo) : '', j.elo && j.elo !== '?' ? 'Elo ' + j.elo : '', j.fed ? A.paisDicho(j.fed) : ''].filter(Boolean).join('. ') + '.';
      const reloj = el('button', { type: 'button', class: 'reloj', hidden: true, onclick: () => {
        const r = cfg.relojes ? cfg.relojes(P.nodo) : null;
        if (r && r[color] != null) A.decir(bando + ': ' + A.relojDicho(r[color]) + '.');
      } }, el('span', { 'aria-hidden': 'true' }));
      const caja = el('div', { class: 'jug ' + (color === 'w' ? 'blancas' : 'negras') },
        // Al tocar al jugador se oyen las piezas de su bando: las blancas a la izquierda y las negras a la derecha.
        el('button', { type: 'button', class: 'quien', 'aria-label': dicho, onclick: (e) => leerLargo(N.describirPosicion(P.nodo.fen, aj.fonetico, color), e.currentTarget) }, el('span', { class: 'ficha', 'aria-hidden': 'true' }), el('span', { class: 'nombre', 'aria-hidden': 'true', text: apellidos }),
          dePila ? el('span', { class: 'datos pila', 'aria-hidden': 'true', text: dePila }) : null,
          cortos.length ? el('span', { class: 'datos', 'aria-hidden': 'true', text: cortos.join(' · ') }) : null), reloj);
      return { caja, reloj, rotulo: bando };
    }
    const J = { w: cajaJugador('w'), b: cajaJugador('b') };
    const marcador = el('div', { class: 'marcador', role: 'group', 'aria-label': 'Jugadores' }, J.w.caja, J.b.caja);
    /**
     * V89 (Daniel, 24/12/2026: «se mueve una pieza y el lector me la lee cinco segundos después, a veces al momento; se queda como pillada»).
     * Medido en simulación con el procesador seis veces más lento: la aplicación no se para (ninguna tarea larga). Lo que sí hace desde la V88 es cambiar el nombre de los relojes
     * (aria-label) cada segundo y en cada jugada que se pasa, y cada cambio de nombre es un aviso al lector de pantalla, que tiene que atenderlo mientras intenta decir la jugada.
     * Ahora el tiempo A LA VISTA sigue al segundo (ese texto está oculto para el lector: no le avisa de nada), y el NOMBRE del reloj solo se pone al día:
     *  - cuando el lector llega a cualquier cosa de la pantalla que no sea la barra de jugadas (al deslizar hacia el reloj, ya está al día una parada antes) y al llegar al propio reloj;
     *  - cada segundo mientras el lector está parado encima de un reloj;
     *  - con la pantalla en calma (2,5 s sin tocar nada y sin nada que decir), cada 3 segundos como mucho: quien pone el dedo directamente en el reloj oye un tiempo de hace 3 s como mucho.
     * Mientras se pasan jugadas o se está diciendo algo, el nombre no se toca. Con dos toques en el reloj se dice el tiempo exacto, como siempre.
     * SIN COMPROBAR con VoiceOver real que esta sea la causa del retraso: es lo único que cambia de nombre sin parar en esa pantalla.
     */
    let ultAccion = 0, ultNombre = 0;
    const accion = () => { ultAccion = performance.now(); };
    const alLlegarLector = (e) => { accion(); if (e.target && !nav.contains(e.target) && raiz.isConnected) pintarRelojes(true); };
    function pintarRelojes(conNombre) {
      const r = cfg.relojes ? cfg.relojes(P.nodo) : null, ahora = performance.now(), a = document.activeElement;
      const nombrar = conNombre === true || a === J.w.reloj || a === J.b.reloj || (ahora - ultAccion > 2500 && ahora - ultNombre > 3000 && !A.hablando());
      if (nombrar) ultNombre = ahora;
      for (const c of ['w', 'b']) {
        const b = J[c].reloj, hay = !!(r && r[c] != null);
        if (b.hidden === hay) b.hidden = !hay;
        if (!hay) continue;
        // Lo que se dice: «Blancas: 34 minutos 12 segundos». Nada más: ni «reloj de las» ni «corriendo».
        // El nombre va siempre al segundo, también con el lector parado encima y también mientras lee algo largo (V88): al pasar por el reloj dice el tiempo de ese instante.
        const corre = r.corre === c, cara = A.reloj(r[c]), dicho = J[c].rotulo + ': ' + A.relojDicho(r[c]), letra = b.firstChild.firstChild;
        // El tiempo a la vista se cambia en el mismo trozo de texto, sin quitar ni poner nada en la página (V88): es lo que menos puede molestar a un lector que está hablando.
        if (letra && letra.nodeType === 3) { if (letra.data !== cara) letra.data = cara; } else if (b.firstChild.textContent !== cara) b.firstChild.textContent = cara;
        if ((nombrar || !b.hasAttribute('aria-label')) && b.getAttribute('aria-label') !== dicho) b.setAttribute('aria-label', dicho);
        if (b.classList.contains('corre') !== corre) b.classList.toggle('corre', corre);
      }
    }

    // ----- Tablero y panel -----
    const barra = el('div', { class: 'barraVal', 'aria-hidden': 'true', hidden: true }, el('i'));
    const tab = el('div', { id: 'tablero', role: 'group', 'aria-label': 'Tablero' });
    const zona = el('div', { class: 'zona' }, el('div', { class: 'filaTablero' }, barra, tab));
    const raiz = el('section', { class: 'partida', 'aria-label': 'Partida' });
    // La jugada en la que se está: lo que se ve y, aparte, lo que dice el lector.
    const estadoVisto = el('span', { 'aria-hidden': 'true' }), estadoDicho = el('span', { class: 'soloLector' });
    const estado = el('p', { class: 'estado', tabindex: '-1' }, estadoVisto, estadoDicho);
    /** Todo lo que importa de la posición en la que se está, de una vez: la jugada, a quién le toca, los relojes y, con el motor activado, su valoración y su jugada. */
    function resumen() {
      const n = P.nodo, u = N.ultimoOficial(P.arbol), fin = finDicho(n);
      // Repasando una partida en juego, se dice dónde se está y, después, por dónde va la partida de verdad: el número, quién ha movido y la jugada.
      const detras = vivo() && u.padre && u !== n;
      // En la última jugada de una partida terminada, «fin» ya dice «Última jugada, ganan blancas»: no se dice «Última jugada» dos veces (V81).
      const p = [!n.padre ? 'Posición inicial.' : detras ? 'Estás en la ' + conBando(n) : (fin ? '' : 'Última jugada: ') + N.decirConNumero(n, aj.fonetico) + '.'];
      p.push(fin || (n.fen.split(' ')[1] === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.'));
      if (detras) p.push('La partida va por la ' + conBando(u));
      const r = cfg.relojes ? cfg.relojes(n) : null;
      for (const c of ['w', 'b']) if (r && r[c] != null) p.push(J[c].rotulo + ': ' + A.relojDicho(r[c]) + '.');
      if (P.motor) {
        const l = P.lineas.filter((x) => x.fen === n.fen)[0], m = l && N.lineaDeMotor(n.fen, l.pv, 1)[0];
        p.push(m ? 'Motor: ' + valorDicho(l) + ', ' + N.decirJugada(m, aj.fonetico) + '.' : 'El motor está calculando.');
      }
      leerLargo(p.join(' '), bResumen);
      // V79: lo mismo, a la vista y en notación normal, para quien no usa lector. Los relojes ya se ven encima del tablero.
      const v = [n.padre ? visible(n, true) : 'Posición inicial'];
      v.push(fin ? resultadoFinal().replace('1/2-1/2', '½-½') : n.fen.split(' ')[1] === 'w' ? 'Juegan blancas' : 'Juegan negras');
      if (detras) v.push('La partida va por ' + visible(u, true));
      if (P.motor) {
        const l = P.lineas.filter((x) => x.fen === n.fen)[0], m = l && N.lineaDeMotor(n.fen, l.pv, 1)[0];
        if (m) v.push('Motor: ' + N.sanVisible(m.san));
      }
      verResumen(v);
    }
    /**
     * Tarjeta del resumen (V79, Daniel, 22/12/2026): sale unos segundos encima de lo que hay bajo la jugada, sin mover nada de sitio.
     * El lector no la ve (aria-hidden) y no recoge toques (pointer-events: none): el doble toque de VoiceOver cae siempre en lo de debajo.
     */
    let relojTarjeta = null;
    function quitarResumen() { clearTimeout(relojTarjeta); tarjetaResumen.hidden = true; }
    function verResumen(partes) {
      clearTimeout(relojTarjeta);
      tarjetaResumen.replaceChildren(...partes.map((t, i) => el(i ? 'span' : 'strong', { text: t }))); tarjetaResumen.hidden = false;
      relojTarjeta = setTimeout(quitarResumen, 6000);
    }
    const tarjetaResumen = el('div', { class: 'tarjetaResumen', 'aria-hidden': 'true', hidden: true });
    // El nombre va en aria-label: así leerLargo lo devuelve tal cual (sin él, tras la primera lectura el botón se quedaba llamando «null»).
    const bResumen = el('button', { type: 'button', class: 'resumen', 'aria-label': 'Resumen', onclick: resumen });
    bResumen.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/></svg>');
    const enDirecto = el('span', { class: 'insignia', 'aria-hidden': 'true', hidden: true, text: 'En directo' });
    const bNotacion = el('button', { type: 'button', class: 'soloEnSolo destacado', 'aria-expanded': 'false', text: 'Notación', onclick: alternarSolo });
    const comentario = el('p', { class: 'comentario', hidden: true });
    const continuaciones = el('div', { class: 'fila continuaciones', hidden: true });
    const jugadas = el('div', { class: 'jugadas' });
    // Motor: una línea con su nombre y un botón por cada jugada que propone (doble toque: la juega en el tablero).
    // El motor está siempre en el mismo sitio, justo debajo del tablero y de la línea de la jugada, y no cambia de tamaño:
    // sus botones no aparecen ni desaparecen al pasar jugadas (mientras calcula dicen «calculando»), y solo se les cambia el texto.
    // Así el dedo los encuentra siempre en el mismo punto de la pantalla. Su título es un encabezado: se llega también con el rotor.
    const motorInfo = el('h2', { class: 'nota', tabindex: '-1', text: 'Calculando…' });
    const NUMEROS = ['Uno', 'Dos', 'Tres', 'Cuatro'];
    const bLineas = NUMEROS.map((x, i) => {
      const san = el('strong'), val = el('span', { class: 'val' }), sigue = el('span', { class: 'sigue' });
      const b = el('button', { type: 'button', hidden: true, onclick: () => jugarSugerida(i) }, el('span', { class: 'cab' }, el('b', { text: i + 1 }), san, val), sigue);
      b.partes = { san, val, sigue }; return b;
    });
    const sugerida = el('section', { class: 'sugerida', hidden: true }, motorInfo, el('div', { class: 'lineasMotor' }, bLineas));
    const notacion = el('div', { class: 'notacion' }, el('h2', { text: 'Jugadas' }), jugadas);
    const panel = el('div', { class: 'panel' }, el('div', { class: 'filaEstado' }, estado, enDirecto, bResumen, tarjetaResumen), sugerida, bNotacion, comentario, continuaciones, notacion);
    // El orden es el que recorre el lector al deslizar el dedo: jugadores, tablero, barra de moverse y, justo después del botón Motor, la jugada, las líneas del motor y la notación.
    raiz.append(marcador, zona, nav, panel);

    function enLineaOficial(n) { return !n.padre || n.oficial; }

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
      tab.append(s); raiz.classList.toggle('girado', P.orient === 'b');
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
        const elegida = P.sel === c, dicho = N.casilla(c, aj.fonetico) + ', ' + (p ? N.nombrePieza(p) : 'vacía') + (elegida ? ', seleccionada' : '');
        if (b.getAttribute('aria-label') !== dicho) b.setAttribute('aria-label', dicho);
        b.classList.toggle('ultima', !!P.nodo.padre && P.nodo.san !== '--' && (P.nodo.from === c || P.nodo.to === c));
        b.classList.toggle('elegida', elegida);
        b.classList.toggle('destino', aj.destinos && P.destinos.includes(c));
      }
    }
    async function tocar(c) {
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
          if (h) { detenerRepro(); insertar(h); verVariantes(); irA(h, { adelante: true, aMano: true }); if (cfg.alEditar) cfg.alEditar(); }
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
    function girar() { P.orient = P.orient === 'w' ? 'b' : 'w'; crearCasillas(); pintar(); A.decir(P.orient === 'w' ? 'Blancas abajo.' : 'Negras abajo.'); }
    function alternarSolo() {
      A.ponerAjuste('soloTablero', !aj.soloTablero); raiz.classList.toggle('solo', aj.soloTablero);
      A.decir(aj.soloTablero ? 'Solo el tablero. La notación está oculta.' : 'Notación a la vista.');
      if (!aj.soloTablero && document.activeElement === document.body) A.$('#titulo').focus({ preventScroll: true });
    }

    // ----- Textos -----
    // Un comentario puede traer varios párrafos (V99): cada uno acaba en su punto, para que el lector pare entre uno y otro.
    const conPunto = (t) => t.split('\n').filter((x) => x.trim()).map((x) => (/[.!?…]$/.test(x) ? x : x + '.')).join(' ');
    const resultadoFinal = () => { const r = cfg.tags && cfg.tags.Result; return !vivo() && r && r !== '*' ? r : ''; };
    /**
     * En la última jugada de una partida terminada se dice cómo acabó, pegado a la jugada: «alfil Félix cinco. Última jugada, ganan negras.»
     * Solo en la línea de la partida: el final de una variante no es el final de la partida.
     */
    const FINALES = { '1-0': 'ganan blancas', '0-1': 'ganan negras', '1/2-1/2': 'tablas', '½-½': 'tablas' };
    function finDicho(n) {
      const r = FINALES[resultadoFinal()];
      if (!r || !n.padre || N.siguiente(n)) return '';
      for (let x = n; x.padre; x = x.padre) if (N.siguiente(x.padre) !== x) return '';
      return 'Última jugada, ' + r + '.';
    }
    const ultimaDicha = () => finDicho(P.nodo) || 'Es la última jugada.';
    /** «42 blancas, torre Eva cinco.» Para hablar de una jugada que no es la que se tiene delante: con su número y su bando, sea de quien sea. */
    const conBando = (n) => n.num + (n.color === 'w' ? ' blancas, ' : ' negras, ') + N.decirJugada(n, aj.fonetico) + '.';
    /** Lo que dice el lector al pasar a una jugada: el número solo en la de las blancas. */
    function textoDe(n) {
      if (!n.padre) return 'Posición inicial.' + (aj.leerComentarios && n.coment ? ' ' + conPunto(n.coment) : '') + '';
      const p = [];
      if (aj.leerComentarios && n.antes) p.push(conPunto(n.antes));
      let j = N.decirConNumero(n, aj.fonetico);
      const s = N.signosDichos(n); if (s) j += ', ' + s;
      if (aj.verEvals && n.ev != null) j += ', ' + N.evalDicha(n.ev);
      p.push(j + '.');
      // Sin «N continuaciones» (Daniel, 19/12/2026, 22:35): al pulsar Siguiente ya sale el cuadro; el aviso antes sobraba.
      const c = comentDe(n);
      return p.join(' ') + (c ? ' ' + c : '');
    }
    /** El comentario escrito detrás de la jugada, para decirlo aparte, tras una pausa. */
    function comentDe(n) {
      if (!aj.leerComentarios || !n.padre) return '';
      return [n.comLi, n.coment].filter(Boolean).map(conPunto).join(' ');
    }
    /** La jugada sin su comentario de detrás (el de antes de la jugada sí va delante, pegado: es lo que la presenta). */
    function jugadaDe(n) {
      if (!n.padre) return textoDe(n);
      const c = comentDe(n), t = textoDe(n);
      return c ? t.slice(0, t.length - c.length - 1) : t;
    }
    function visible(n, completo) { return (n.color === 'w' ? n.num + '. ' : completo ? n.num + '... ' : '') + N.sanVisible(n.san) + N.signosVisibles(n); }
    function pintarEstado() {
      const n = P.nodo, res = resultadoFinal(), alFinal = !N.siguiente(n);
      let t = n.padre ? visible(n, true) : 'Posición inicial';
      if (aj.verEvals && n.ev != null) t += '  ' + N.evalVisible(n.ev);
      if (res && alFinal) t += ' · ' + res.replace('1/2-1/2', '½-½');
      // Junto a la jugada no se dice «en directo»: no es un dato de la jugada. Que la partida está en juego se dice al abrirla.
      const fin = finDicho(n), d = textoDe(n) + (fin ? ' ' + fin : '');
      if (estadoVisto.textContent !== t) { estadoVisto.textContent = t; quitarResumen(); }
      if (estadoDicho.textContent !== d) estadoDicho.textContent = d;
      if (enDirecto.hidden === vivo()) enDirecto.hidden = !vivo();
      const c = [n.antes, n.comLi, n.coment].filter(Boolean).join(' — ');
      comentario.hidden = !c; if (comentario.textContent !== c) comentario.textContent = c;
      continuaciones.hidden = n.hijos.length < 2;
      if (n.hijos.length > 1) continuaciones.replaceChildren(el('span', { class: 'nota', text: 'Continuaciones:' }),
        ...n.hijos.map((h) => el('button', { type: 'button', text: N.sanVisible(h.san) + (h.oficial ? ' (partida)' : ''), 'aria-label': N.decirJugada(h, aj.fonetico) + (h.oficial ? ', la de la partida' : ''), onclick: () => irA(h, { adelante: true }) })));
      else if (continuaciones.firstChild) continuaciones.replaceChildren();
    }

    // ----- Lista de jugadas -----
    function botonDeJugada(n, completo) {
      const signos = N.signosDichos(n);
      const b = el('button', { type: 'button', class: n.mio ? 'mia' : '', text: visible(n, completo), 'aria-label': N.decirConNumero(n, aj.fonetico) + (signos ? ', ' + signos : '') + (aj.verEvals && n.ev != null ? ', ' + N.evalDicha(n.ev) : ''), onclick: () => irA(n) });
      P.botones.set(n.id, b); return b;
    }
    /** Escribe una línea de jugadas dentro de «cont», con sus comentarios y, detrás de cada jugada, sus variantes entre paréntesis. */
    function linea(cont, nodo, forzar) {
      let n = nodo, f = forzar;
      while (n) {
        if (n.antes) { cont.append(el('span', { class: 'com', text: n.antes + ' ' })); f = true; }
        cont.append(botonDeJugada(n, f), ' '); f = false;
        if (aj.verEvals && n.ev != null) cont.append(el('span', { class: 'ev', 'aria-hidden': 'true', text: N.evalVisible(n.ev) + ' ' }));
        const com = [n.comLi, n.coment].filter(Boolean).join(' ');
        if (com) { cont.append(el('span', { class: 'com', text: com + ' ' })); f = true; }
        if (n === N.siguiente(n.padre)) for (const v of n.padre.hijos) if (v !== n) { cont.append(variante(v)); f = true; }
        n = N.siguiente(n);
      }
    }
    function variante(v) { const s = el('span', { class: 'var' }, '('); linea(s, v, true); if (s.lastChild.nodeType === 3) s.lastChild.remove(); s.append(') '); return s; }
    /**
     * Una jugada que se acaba de hacer en el tablero: se añade en su sitio sin rehacer la notación. En un libro con cientos de jugadas, rehacerla entera
     * hacía esperar y dejaba al lector sin el sitio en el que estaba.
     */
    function insertar(h) {
      if (P.botones.has(h.id)) return;
      const p = h.padre, bp = P.botones.get(p.id), prin = N.siguiente(p);
      if (h.hijos.length || h.antes || h.coment || h.comLi) { reconstruir(); return; }
      if (h === prin && p.hijos.length === 1 && bp) {
        // Sigue al final de una línea: va detrás de lo último de esa línea (y, si es una variante, dentro de su paréntesis).
        const cont = bp.parentNode, cierre = cont === jugadas ? null : cont.lastChild;
        let previo = cierre ? cierre.previousSibling : cont.lastChild; while (previo && previo.nodeType === 3 && !previo.data.trim()) previo = previo.previousSibling;
        const b = botonDeJugada(h, !previo || previo.nodeName !== 'BUTTON');
        if (cierre) { cont.insertBefore(document.createTextNode(' '), cierre); cont.insertBefore(b, cierre); } else cont.append(b, ' ');
        return;
      }
      const bm = h !== prin && P.botones.get(prin.id);
      if (!bm) { reconstruir(); return; }
      // Variante nueva: detrás de la jugada principal, de sus comentarios y de las variantes que ya tenía.
      let x = bm.nextSibling; while (x && (x.nodeType === 3 ? !x.data.trim() : x.nodeName === 'SPAN' && !(x.classList.contains('com') && N.siguiente(prin) && N.siguiente(prin).antes && x.nextSibling === P.botones.get(N.siguiente(prin).id)))) x = x.nextSibling;
      const ant = x ? x.previousSibling : bm.parentNode.lastChild; if (ant.nodeName === 'BUTTON') bm.parentNode.insertBefore(document.createTextNode(' '), x);
      bm.parentNode.insertBefore(variante(h), x);
      // La jugada principal que sigue, si es de negras, lleva ahora su número delante.
      const s = N.siguiente(prin), bs = s && P.botones.get(s.id); if (bs && bs.textContent !== visible(s, true)) bs.textContent = visible(s, true);
    }
    function reconstruir() {
      jugadas.replaceChildren(); P.botones.clear(); P.marcado = null;
      verVariantes();
      const intro = [P.arbol.raiz.comLi, P.arbol.raiz.coment].filter(Boolean).join(' ');
      if (intro) jugadas.append(el('span', { class: 'com', text: intro + ' ' }));
      const primero = N.siguiente(P.arbol.raiz);
      if (!primero) { jugadas.append(el('span', { class: 'nota', text: 'Todavía no hay jugadas.' })); return; }
      linea(jugadas, primero, true);
      marcarActual();
    }
    /**
     * Jugadas nuevas de una partida en directo. Lo normal es que vayan una detrás de otra al final de la partida: entonces solo se añaden sus botones
     * y no se toca nada más de la pantalla. Rehacer la lista entera en cada jugada dejaba al lector de pantalla sin el sitio en el que estaba.
     */
    function anadir(nuevas) {
      const simple = nuevas.length > 0 && nuevas.every((n, i) => n.padre && n.padre.hijos.length === 1 && !n.hijos.length === (i === nuevas.length - 1) && !n.antes && !n.comLi && !n.coment && n.ev == null
        && (i === 0 ? P.botones.has(n.padre.id) && P.botones.get(n.padre.id).parentNode === jugadas && !n.padre.comLi && !n.padre.coment : n.padre === nuevas[i - 1]));
      if (!simple) { reconstruir(); return; }
      // La última jugada que había tiene que ser lo último de la lista (sin variantes ni comentarios detrás).
      const ultimo = P.botones.get(nuevas[0].padre.id); let cola = ultimo.nextSibling;
      while (cola && cola.nodeType === 3) cola = cola.nextSibling;
      if (cola) { reconstruir(); return; }
      for (const n of nuevas) jugadas.append(botonDeJugada(n, false), ' ');
    }
    function marcarActual() {
      const b = P.botones.get(P.nodo.id) || null;
      if (P.marcado !== b) { if (P.marcado) P.marcado.classList.remove('actual'); if (b) b.classList.add('actual'); P.marcado = b; }
      // Solo donde la notación tiene su propio recuadro con desplazamiento (ordenador): la jugada actual se mantiene a la vista dentro de él.
      // En el móvil la notación va entera en la página y no se mueve sola: mover la pantalla por debajo del lector lo descoloca.
      if (!conRecuadro) return;
      if (b && jugadas.scrollHeight > jugadas.clientHeight) jugadas.scrollTop = Math.max(0, b.offsetTop - jugadas.clientHeight / 2);
      else if (!b) jugadas.scrollTop = 0;
    }

    function pintar() { pintarTablero(); pintarRelojes(); pintarEstado(); marcarActual(); pintarMotor(); }

    /**
     * Pasa a una jugada. El orden importa para el oído: primero el golpe de la pieza, solo; cuando ha terminado, la voz.
     * Si suenan a la vez, el teléfono baja el golpe hasta no oírse y la voz arranca entrecortada.
     * La jugada se dice cortando lo que el lector estuviera diciendo: nada debe tapar la jugada.
     */
    function irA(nodo, op) {
      op = op || {};
      clearTimeout(P.relojComent); P.relojComent = null;
      // Pasar a otra jugada acaba la lectura larga que hubiera: los relojes vuelven a moverse.
      P.lecturaHasta = 0;
      // Cualquier otra forma de moverse (Siguiente, Anterior, el tablero, el motor…) para la reproducción automática.
      if (!op.repro && P.repro) detenerRepro();
      P.nodo = nodo; P.sel = null; P.destinos = [];
      if (!P.arbol.porId.has(nodo.id)) P.nodo = P.arbol.raiz;
      P.lineas = [];
      if (!op.repro && P.nodo.padre && P.nodo.padre.hijos.length > 1) P.vistas.add(P.nodo.id);
      let espera = 80;
      if (!op.callado && P.nodo.padre) {
        if (aj.sonido) { const t0 = performance.now(); if (!op.directo) window.Sonido.despertar(); if (performance.now() - t0 > 5) A.apuntar('sonido en marcha: ' + Math.round(performance.now() - t0) + ' ms'); const tipo = P.nodo.san.startsWith('O-O') ? 'enroque' : P.nodo.captured ? 'captura' : 'jugada'; window.Sonido.pieza(tipo); espera = tipo === 'enroque' ? 400 : 250; }
        // Reproducción automática sin sonido de piezas (V103): la misma espera que con él. A los 80 ms VoiceOver se comía el principio de algunas jugadas («catorce»; Daniel, 27/12/2026).
        else if (op.repro) espera = 250;
        A.vibrar();
      }
      pintar();
      if (!op.callado) {
        // Jugada hecha a mano en el tablero: el lector está sobre la casilla de llegada, que acaba de cambiar, y la volvería a leer.
        // Se le lleva a la línea de la jugada, que dice justo eso y nada más.
        if (op.aMano && conDedo) setTimeout(() => { if (estado.isConnected) estado.focus({ preventScroll: true }); }, espera);
        // Jugadas que llegan en directo: todas, en fila, sin cortar la anterior.
        else if (op.directo) A.decirSeguido(op.directo, espera);
        // Reproducción automática con la voz del teléfono: la jugada la dice esa voz (alternarRepro), no el lector.
        else if (op.repro && P.conVoz) { /* nada */ }
        else {
          // La jugada y su comentario van por separado: primero la jugada; el comentario, después y con una pausa, para que no se oigan pegados (Daniel, 19/12/2026).
          const fin = finDicho(P.nodo), coment = comentDe(P.nodo), texto = (op.prefijo || '') + jugadaDe(P.nodo) + (fin ? ' ' + fin : ''), extra = P.esperaExtra || 0;
          // Hasta cuándo puede estar hablando el lector, contando voces lentas (170 ms por letra) y un margen.
          P.hablaHasta = performance.now() + espera + extra + PAUSA_COMENT + (texto.length + coment.length) * 170 + 1500;
          const conComent = (t0) => { if (coment) { const dicho = P.nodo; P.relojComent = setTimeout(() => { if (P.nodo === dicho && nav.isConnected) A.decir(coment, { cola: true }); }, t0 + PAUSA_COMENT); } };
          // Si este toque acaba de poner en marcha el sonido, la jugada se dice cuando el sonido ya anda: antes, el iPhone se la comía.
          // En Android el sonido arranca al instante y no se come nada: no se espera (si el sistema no lo dejara arrancar, esa espera retrasaría tres segundos cada jugada).
          const arr = !A.esAndroid && aj.sonido && P.nodo.padre && window.Sonido.arranque ? window.Sonido.arranque() : null;
          if (arr) {
            const dicho = P.nodo, vez = (P.arrancando = (P.arrancando || 0) + 1);
            arr.then((ms) => {
              if (P.arrancando !== vez) return;
              P.arrancando = 0; A.apuntar('sonido arrancado en ' + ms + ' ms; la jugada se dice despues');
              // V53 (Daniel, 20/12/2026): un toque que llega mientras arranca el sonido se ignora. Antes (V47) se guardaba y se hacía después:
              // VoiceOver repetía el toque mientras el iPhone se quedaba parado al arrancar el sonido, y se hacían dos jugadas de golpe;
              // además la pulsación hecha por la aplicación dejaba a veces la pantalla sin nada que tocar.
              // Al arrancar, el iPhone cambia su modo de sonido y VoiceOver vuelve a anunciar el botón en el que está (Daniel oyó «web») y se comía la primera jugada.
              // Se deja pasar ese anuncio antes de decirla. Solo pasa con la primera jugada después de abrir la aplicación o de volver a ella.
              const t = Math.max(650, espera + extra - ms);
              if (P.nodo === dicho && nav.isConnected) { A.decir(texto, { ya: true, espera: t }); conComent(t); }
            });
          } else { A.decir(texto, { ya: true, espera: espera + extra }); conComent(espera + extra); }
        }
      }
      if (P.motor) window.Motor.analizar(P.nodo.fen);
    }

    // ----- Siguiente jugada y cuadro de variantes -----
    // Lo que pasa entre que se manda la jugada al lector y se manda su comentario. El lector termina antes la jugada y deja el comentario en espera
    // (va por el aviso tranquilo, que no corta); si ya ha terminado, el silencio es esta pausa.
    const PAUSA_COMENT = 500;
    const ORDINALES = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
    /** Unas pocas jugadas de una línea, como se ven, para reconocerla en el cuadro. */
    function arranque(h) { const l = []; for (let n = h; n && l.length < 4; n = N.siguiente(n)) l.push(n); return N.textoDeLinea(l); }
    const CUANTAS = ['', 'Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'];
    async function adelante() {
      const principal = N.siguiente(P.nodo);
      if (!principal) {
        // Al final de una variante (Daniel, 19/12/2026): el lector pasa al botón Atrás, para volver con un toque al punto de las variantes.
        if (enVariante(P.nodo) && !bVariantes.hidden) { bVariantes.focus({ preventScroll: true }); A.decir('Fin de la variante.', { espera: 700 }); return; }
        A.decir(ultimaDicha()); return;
      }
      if (conCuadro(P.nodo)) { cuadroDeLineas(P.nodo, null); return; }
      irA(principal, { adelante: true });
    }
    /**
     * ¿Empieza aquí una variante? Sí, si la jugada no es la que sigue por la línea de su jugada anterior.
     * En una partida de torneo, además, toda jugada que no es de la partida y sale de la partida es ya análisis del usuario (aunque todavía no haya jugada oficial detrás).
     */
    function empiezaVariante(x) {
      if (!x.padre) return false;
      if (x !== N.siguiente(x.padre)) return true;
      return !cfg.propia && !x.oficial && enLineaOficial(x.padre);
    }
    function enVariante(n) { for (let x = n; x.padre; x = x.padre) if (empiezaVariante(x)) return true; return false; }
    /** ¿Sale aquí el cuadro para elegir línea? No, con una sola línea, con el ajuste apagado o después de «Ignorar variantes». */
    const conCuadro = (n) => aj.cuadroVar && !P.soloPrincipal && n.hijos.length > 1;
    /**
     * El punto de las variantes que queda justo por detrás de una jugada: { punto, linea }, la jugada de la que salen las líneas y la línea por la que se iba. Nada, en la línea principal.
     * Con el cuadro, dentro de una variante cuenta también el punto en el que se siguió por la primera línea (Daniel, 25/12/2026: esa primera línea es una variante más).
     */
    function puntoAnterior(n) {
      if (!enVariante(n)) return null;
      let x = n;
      while (!empiezaVariante(x) && !(conCuadro(x.padre) && enVariante(x.padre))) x = x.padre;
      return { punto: x.padre, linea: x };
    }
    /**
     * Cuadro para elegir la línea (Daniel, 19/12/2026). Al abrirse dice cuántas líneas hay («Tres líneas»). «Principal» es solo la línea principal de la partida; las demás, solo su jugada, sin número.
     * Las líneas en las que ya se ha entrado dicen «vista» hasta salir de la partida. Abajo del todo, «Ignorar variantes»: desde ahí Siguiente va solo por la primera línea, sin cuadro, hasta salir.
     * «Atrás un nivel» sale solo si hay otro nivel por detrás.
     * desde: la línea de la que se vuelve con Atrás (Daniel, 25/12/2026). El lector cae en la siguiente línea sin ver y, si no quedan por debajo, en la primera sin ver desde arriba.
     *   La principal de la partida va siempre la última. Vistas todas, en «Atrás un nivel». Con Siguiente (sin desde), en la primera línea, como siempre.
     */
    async function cuadroDeLineas(punto, desde) {
      detenerRepro();
      const primera = N.siguiente(punto), orden = [primera].concat(punto.hijos.filter((h) => h !== primera)), k = orden.length;
      const titulo = (CUANTAS[k] || k) + ' líneas', esPrincipal = (h) => !enVariante(h);
      const ops = orden.map((x) => {
        const pr = esPrincipal(x), vista = P.vistas.has(x.id);
        return { texto: (pr ? 'Principal:  ' : '') + arranque(x) + (vista ? '  (vista)' : ''), dicho: (pr ? 'Principal, ' : '') + N.decirJugada(x, aj.fonetico) + (vista ? ', vista' : ''), valor: x };
      });
      if (enVariante(punto)) ops.push({ texto: 'Atrás un nivel', valor: 'subir' });
      if (desde) ops.push({ texto: 'Quedarme aquí', valor: 'quedar' });
      ops.push({ texto: 'Ignorar variantes', valor: 'ignorar' });
      let cae = 0;
      if (desde) {
        const d = orden.indexOf(desde), giro = orden.slice(d + 1).concat(orden.slice(0, d + 1));
        const h = giro.find((x) => !esPrincipal(x) && !P.vistas.has(x.id)) || orden.find(esPrincipal);
        cae = h ? orden.indexOf(h) : k;
        // El lector espera ya en Siguiente: al cerrarse el cuadro vuelve ahí, sin pasar antes por Atrás.
        bSig.focus({ preventScroll: true });
      }
      const espera = A.elegir(titulo, ops);
      // La primera vez se dice antes cuántas líneas hay. Al salir de esa opción y volver, ya solo la opción.
      const b1 = document.querySelectorAll('#dlg .columna button')[cae];
      if (b1) {
        const solo = b1.getAttribute('aria-label') || b1.textContent; b1.setAttribute('aria-label', titulo + '. ' + solo);
        if (document.activeElement !== b1) b1.focus();
        b1.addEventListener('blur', () => b1.setAttribute('aria-label', solo), { once: true });
      }
      let h = await espera;
      if (!nav.isConnected) return;
      if (h === 'subir') { volverAVariantes(); return; }
      if (h === 'ignorar') { P.soloPrincipal = true; h = primera; pintarEstado(); }
      if (h && h.padre && P.arbol.porId.has(h.id)) { bSig.focus({ preventScroll: true }); irA(h, { adelante: true }); return; }
      // «Quedarme aquí» (o la X): en la jugada de la que salen las líneas. Se dice cuál es, cuando el lector ya ha vuelto a Siguiente.
      if (desde && P.nodo === punto) A.decir(jugadaDe(punto), { espera: 700 });
    }
    /**
     * Atrás (Daniel, 25/12/2026): desde dentro de una variante se abre directamente el cuadro de las líneas de esa jugada, sin tener que pulsar Siguiente.
     * Sin cuadro (una sola línea, ajuste apagado o «Ignorar variantes»), como antes: a la jugada de la que sale la variante, y el lector se queda en Atrás.
     */
    function volverAVariantes() {
      detenerRepro();
      const v = puntoAnterior(P.nodo);
      if (!v) { A.decir('Línea principal.'); return; }
      P.vistas.add(v.linea.id);
      if (!conCuadro(v.punto)) { bVariantes.focus({ preventScroll: true }); irA(v.punto); return; }
      irA(v.punto, { callado: true });
      cuadroDeLineas(v.punto, v.linea);
    }

    // ----- Reproducción automática -----
    function pintarRepro() {
      const si = !!P.repro, dicho = si ? 'Pausar la reproducción' : 'Reproducir la partida';
      bRepro.classList.toggle('activo', si); bRepro.setAttribute('aria-label', dicho);
      bRepro.replaceChildren(A.icono(si ? 'pausa' : 'reproducir'), el('span', { 'aria-hidden': 'true', text: si ? 'Pausar' : 'Reproducir' }));
    }
    /**
     * Reproducción automática (Daniel, 19/12/2026, 22:38 y 22:48). Una página web no puede saber cuándo VoiceOver o TalkBack terminan de hablar:
     * por eso, mientras se reproduce, las jugadas y los comentarios los dice la voz del teléfono (speechSynthesis), que sí avisa al terminar.
     * Así, con cualquier voz y cualquier velocidad: jugada sin comentario, la siguiente llega al ritmo elegido (o al acabar de decirla, si tarda más);
     * con comentario, se dice entero y medio segundo después llega la siguiente. Voz y velocidad se eligen en Ajustes, Lectura.
     * Sin voz del teléfono (muy raro), se calcula por la longitud del texto, como antes.
     */
    const VOZ = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
    let turnoRepro = 0;
    function detenerRepro() {
      turnoRepro++;
      if (P.conVoz) { try { window.speechSynthesis.cancel(); } catch (e) { /* nada */ } }
      if (P.repro) { clearTimeout(P.repro); P.repro = null; P.conVoz = false; pintarRepro(); }
    }
    /** Un texto largo, en trozos por frases (de unas 220 letras como mucho): algunos teléfonos cortan la voz en las frases muy largas. */
    function trozos(texto) {
      const fr = String(texto).match(/[^.!?;:]+[.!?;:]*\s*/g) || [texto], out = [];
      for (const f of fr) {
        if (out.length && (out[out.length - 1] + f).length <= 220) out[out.length - 1] += f;
        else if (f.length <= 220) out.push(f);
        else for (let k = 0; k < f.length; ) { let c = f.lastIndexOf(' ', k + 220); if (c <= k) c = k + 220; out.push(f.slice(k, c)); k = c; }
      }
      return out.map((x) => x.trim()).filter(Boolean);
    }
    /** Dice un texto con la voz del teléfono, entero aunque tenga mil palabras, y avisa al terminar el último trozo. */
    function hablarRepro(texto, alAcabar) {
      const vez = turnoRepro, partes = trozos(texto);
      const siguiente = (k) => {
        if (vez !== turnoRepro || !P.repro) return;
        if (k >= partes.length) { alAcabar(); return; }
        let hecho = false, guarda = null;
        const fin = () => { if (hecho) return; hecho = true; clearTimeout(guarda); siguiente(k + 1); };
        try {
          const u = new SpeechSynthesisUtterance(partes[k]), v = A.vozElegida();
          if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-ES';
          u.rate = aj.velRepVoz || 1; u.onend = fin; u.onerror = fin;
          window.speechSynthesis.speak(u);
          // Por si el teléfono no avisara del final de un trozo (pasa a veces): se sigue igual, con mucho margen.
          guarda = setTimeout(fin, 4000 + partes[k].length * 250 / (aj.velRepVoz || 1));
        } catch (e) { fin(); }
      };
      siguiente(0);
    }
    const HABLA = 72;
    function esperaRepro(n) {
      const ritmo = aj.velRepro * 1000, c = comentDe(n), antes = aj.leerComentarios && n.antes;
      if (!c && !antes) return ritmo;
      const jugada = 250 + jugadaDe(n).length * HABLA;
      const fin = c ? Math.max(250 + 80 + PAUSA_COMENT, jugada) + c.length * HABLA : jugada;
      return Math.max(ritmo, fin + 500);
    }
    /**
     * La primera vez que se reproduce una partida con comentarios (Daniel, 19/12/2026, 22:49): no se reproduce; se abre, obligatoria, la elección de la voz
     * y de su velocidad, con su explicación. Después nunca más: se cambia en Ajustes generales, Lectura. Devuelve true si ya está todo elegido.
     */
    async function elegirVozPrimeraVez() {
      const v = await A.elegir('Voz de la reproducción', A.opsVozRepro().map(([valor, texto]) => ({ texto, valor, marcada: aj.vozRepro === valor })),
        'En las partidas con comentarios, durante la reproducción automática las jugadas y los comentarios los dice la voz del teléfono: así cada comentario se oye entero, a cualquier velocidad, y medio segundo después llega la jugada siguiente. Elige la voz y después su velocidad. Si eliges la misma voz y una velocidad parecida a las de tu lector de pantalla, se oirá igual. Solo se pregunta esta vez; para cambiarlo, Ajustes generales, Lectura.');
      if (v == null) return false;
      A.ponerAjuste('vozRepro', v);
      const r = await A.elegir('Velocidad de la voz', A.OPS_VEL_REPRO.map(([valor, texto]) => ({ texto, valor, marcada: aj.velRepVoz === valor })));
      if (r == null) return false;
      A.ponerAjuste('velRepVoz', r); A.ponerAjuste('vozReproElegida', true);
      // Una muestra con la voz elegida, y el lector vuelve a Reproducir.
      try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance('Listo. Así sonarán las jugadas y los comentarios. Pulsa Reproducir para empezar.'), vz = A.vozElegida(); if (vz) { u.voice = vz; u.lang = vz.lang; } else u.lang = 'es-ES'; u.rate = aj.velRepVoz; window.speechSynthesis.speak(u); } catch (e) { /* nada */ }
      bRepro.focus({ preventScroll: true });
      return true;
    }
    const conComentarios = () => { for (const n of P.arbol.porId.values()) if (n.coment || n.antes || n.comLi) return true; return false; };
    function alternarRepro() {
      if (P.repro) { detenerRepro(); A.decir('Reproducción en pausa.'); return; }
      if (!N.siguiente(P.nodo)) { A.decir(ultimaDicha()); return; }
      // Las voces se piden ahora, no al abrir la aplicación; algunos teléfonos tardan un momento en darlas.
      if (VOZ && !aj.vozReproElegida && conComentarios()) { if (A.vocesEnEspanol().length) elegirVozPrimeraVez(); else setTimeout(elegirVozPrimeraVez, 700); return; }
      const ritmo = aj.velRepro * 1000;
      // La voz del teléfono solo en partidas con al menos un comentario (Daniel, 19/12/2026, 23:16). Sin comentarios, el lector de siempre al ritmo elegido.
      P.conVoz = VOZ && conComentarios();
      if (P.conVoz) {
        // El iPhone solo deja hablar a la página si empieza con un toque: se le da una palabra vacía ahora, con el toque de Reproducir.
        try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); } catch (e) { P.conVoz = false; }
      }
      const vez = ++turnoRepro;
      const paso = () => {
        if (vez !== turnoRepro || !P.repro) return;
        const s = N.siguiente(P.nodo);
        if (!s) { detenerRepro(); return; }
        irA(s, { adelante: true, repro: true });
        const ultima = !N.siguiente(s);
        if (!P.conVoz) { if (ultima) detenerRepro(); else P.repro = setTimeout(paso, esperaRepro(s)); return; }
        const t0 = performance.now(), fin = finDicho(s), jugada = jugadaDe(s) + (fin ? ' ' + fin : ''), c = comentDe(s);
        const seguir = (ms) => { if (ultima) { P.repro = setTimeout(detenerRepro, ms); } else P.repro = setTimeout(paso, ms); };
        // Primero el golpe de la pieza; la voz, un instante después.
        P.repro = setTimeout(() => hablarRepro(jugada, () => {
          if (c) P.repro = setTimeout(() => hablarRepro(c, () => seguir(PAUSA_COMENT)), PAUSA_COMENT);
          else seguir(Math.max(150, ritmo - (performance.now() - t0)));
        }), 250);
      };
      P.repro = setTimeout(paso, P.nodo.padre && !P.conVoz ? esperaRepro(P.nodo) : Math.min(ritmo, 600)); pintarRepro();
    }

    // ----- Flechas -----
    function centro(c) { const x = 'abcdefgh'.indexOf(c[0]), y = 8 - +c[1]; return P.orient === 'w' ? [x + 0.5, y + 0.5] : [7.5 - x, 7.5 - y]; }
    function flecha(svg, de, a, color, grosor, punta, opacidad) {
      const [x1, y1] = centro(de), [x2, y2] = centro(a), ang = Math.atan2(y2 - y1, x2 - x1), largo = punta * 1.15, fx = x2 - Math.cos(ang) * largo, fy = y2 - Math.sin(ang) * largo;
      const l = document.createElementNS(SVG, 'line'); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', fx); l.setAttribute('y2', fy);
      l.setAttribute('stroke', color); l.setAttribute('stroke-width', grosor); l.setAttribute('stroke-linecap', 'round'); l.setAttribute('opacity', opacidad);
      const p = document.createElementNS(SVG, 'polygon');
      p.setAttribute('points', [[x2, y2], [fx - Math.sin(ang) * punta, fy + Math.cos(ang) * punta], [fx + Math.sin(ang) * punta, fy - Math.cos(ang) * punta]].map((q) => q.join(',')).join(' '));
      p.setAttribute('fill', color); p.setAttribute('opacity', opacidad); svg.append(l, p);
    }
    /** La última jugada lleva siempre una línea amarilla fina, de la casilla de salida a la de llegada. Las del motor, las dos en verde. */
    function pintarFlechas(sugeridas) {
      const fl = tab.querySelector('#flechas'); if (!fl) return;
      const hayUltima = !!P.nodo.padre && P.nodo.san !== '--', clave = P.orient + '|' + (hayUltima ? P.nodo.from + P.nodo.to : '') + '|' + sugeridas.map((m) => m.from + m.to).join(',');
      if (fl.dataset.clave === clave) return;
      fl.dataset.clave = clave; fl.replaceChildren();
      if (hayUltima) flecha(fl, P.nodo.from, P.nodo.to, '#FFD21F', '0.07', 0.13, '0.95');
      for (const m of sugeridas) flecha(fl, m.from, m.to, '#2FB866', '0.17', 0.26, '0.85');
    }

    // ----- Motor -----
    let ultimaPintura = 0, pinturaPendiente = null;
    function alternarMotor() {
      if (P.motor) { P.motor = false; window.Motor.apagar(); P.lineas = []; pintarMotor(); sitioDelMotor(); A.decir('Motor desactivado.'); }
      else {
        P.motor = true;
        let dicho = false;
        window.Motor.encender((ls, fen) => {
          if (fen !== P.nodo.fen) return; P.lineas = ls;
          if (A.conVentana()) return;
          const falta = 700 - (Date.now() - ultimaPintura);
          if (falta <= 0) { ultimaPintura = Date.now(); pintarMotor(); }
          else if (!pinturaPendiente) pinturaPendiente = setTimeout(() => { pinturaPendiente = null; ultimaPintura = Date.now(); pintarMotor(); }, falta);
        }, () => { P.motor = false; pintarMotor(); sitioDelMotor(); A.decir('El motor no ha podido arrancar en este dispositivo.'); },
        (nombre) => {
          pintarMotor(); if (dicho) return; dicho = true;
          // Al activarlo, el lector va al nombre del motor (pedido de Daniel, 18/12/2026): un gesto a la derecha y está en la línea uno, otro y en la dos; a la izquierda, de vuelta al nombre.
          // El propio lector dice el nombre al llegar; solo se lleva si sigue en el botón Motor (si el motor tardó en cargar y ya está en otra cosa, no se le mueve).
          const a = document.activeElement;
          if (P.motor && !A.conVentana() && (a === bMotor || !a || a === document.body)) motorInfo.focus({ preventScroll: true });
          else A.decir('Motor activado: ' + nombre + '.');
        });
        window.Motor.analizar(P.nodo.fen); pintarMotor(); sitioDelMotor();
        // Con el dedo, la página vuelve arriba: el motor queda a la vista entre el tablero y la barra de abajo, en su sitio de siempre.
        if (conDedo) window.scrollTo(0, 0);
      }
    }
    /** Dice a los estilos cuánto ocupa el recuadro del motor, para que el tablero le deje sitio (en vertical). Su alto no cambia mientras está activado. */
    // V76 (Daniel, 21/12/2026: «el tablero se hunde» con el motor): después de colocarlo se mide el hueco que queda entre el motor y la barra de abajo
    // y se le da al tablero (o se le quita, si el motor quedaba tapado). Una sola corrección por llamada, sin bucles. Solo cambia lo que se ve.
    function sitioDelMotor() {
      if (!P.motor) { raiz.style.setProperty('--motor', '0px'); return; }
      const base = sugerida.offsetHeight + 10; raiz.style.setProperty('--motor', base + 'px');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!P.motor || !raiz.isConnected || window.scrollY > 2) return;
        const hueco = Math.round(nav.getBoundingClientRect().top - sugerida.getBoundingClientRect().bottom - 8);
        if (Math.abs(hueco) >= 3) raiz.style.setProperty('--motor', Math.max(0, base - hueco) + 'px');
      }));
    }
    let relojGiro = null;
    const alGirar = () => { if (!raiz.isConnected) { window.removeEventListener('resize', alGirar); return; } clearTimeout(relojGiro); relojGiro = setTimeout(sitioDelMotor, 250); };
    window.addEventListener('resize', alGirar);
    // Con la pantalla apagada o la aplicación en segundo plano el motor descansa, para no gastar batería.
    const alOcultar = () => { if (!P.motor) return; if (document.hidden) window.Motor.descansar(); else window.Motor.analizar(P.nodo.fen); };
    document.addEventListener('visibilitychange', alOcultar);
    document.addEventListener('focusin', alLlegarLector); document.addEventListener('pointerdown', accion, { capture: true, passive: true }); document.addEventListener('click', accion, true);
    function valorDicho(l) {
      if (l.mate != null) return 'mate en ' + Math.abs(l.mate) + (l.mate > 0 ? ' para las blancas' : ' para las negras');
      return (l.cp >= 0 ? 'más ' : 'menos ') + Math.abs(l.cp / 100).toFixed(2).replace('.', ' coma ');
    }
    const sinJugadas = { fen: '', si: false };
    function pintarMotor() {
      const dichoMotor = A.conEstado('Motor', P.motor), poner = (e, t) => { if (e.textContent !== t) e.textContent = t; };
      if (bMotor.getAttribute('aria-label') !== dichoMotor) bMotor.setAttribute('aria-label', dichoMotor);
      bMotor.classList.toggle('activo', P.motor);
      raiz.classList.toggle('conBarra', P.motor);
      if (barra.hidden === P.motor) barra.hidden = !P.motor;
      if (sugerida.hidden === P.motor) sugerida.hidden = !P.motor;
      const sugeridas = [];
      if (P.motor) {
        const ls = P.lineas.filter((l) => l.fen === P.nodo.fen), l1 = ls[0], nombre = window.Motor.nombre();
        barra.firstChild.style.height = Math.round(window.Motor.barra(l1) * 100) + '%';
        if (sinJugadas.fen !== P.nodo.fen) { sinJugadas.fen = P.nodo.fen; sinJugadas.si = new N.Chess(P.nodo.fen).moves().length === 0; }
        // Solo el nombre del motor y la profundidad: sin la palabra «Motor» delante (el botón de abajo ya dice si está activado).
        const marcha = sinJugadas.si ? '' : l1 ? 'profundidad ' + l1.prof : 'calculando…';
        poner(motorInfo, [nombre, marcha].filter(Boolean).join(' · ') || 'Calculando…');
        bLineas.forEach((b, i) => {
          // Tantos botones como líneas elegidas en Ajustes, siempre a la vista con el motor activado.
          const ver = i < aj.lineas;
          if (b.hidden === ver) b.hidden = !ver;
          if (!ver) return;
          // En pantalla, la línea entera que quepa. Al oído, las jugadas completas elegidas en Ajustes: seis son seis de cada bando.
          const l = ls[i] || null, todas = l ? N.lineaDeMotor(P.nodo.fen, l.pv, 24) : [], js = todas.slice(0, aj.largoLinea * 2), m = js[0];
          let dicho, san, val = '', resto = '';
          if (m) {
            // La línea se dice seguida: número, jugada, valoración y las jugadas que vienen después. Sin la palabra «sigue».
            dicho = NUMEROS[i] + ', ' + N.decirJugada(m, aj.fonetico) + ', ' + valorDicho(l) + (js.length > 1 ? ', ' + js.slice(1).map((x) => N.decirJugada(x, aj.fonetico)).join(', ') : '') + '.';
            san = N.sanVisible(m.san); val = window.Motor.texto(l); resto = todas.length > 1 ? N.textoDeLinea(todas.slice(1)) : '';
            if (aj.flechas && i < 2) sugeridas.push(m);
          } else {
            // Sin línea todavía: calculando. Si la primera ya va por cierta profundidad y esta no llega, es que no hay otra jugada legal.
            san = sinJugadas.si ? 'No hay jugadas' : l1 && l1.prof >= 4 ? 'No hay otra jugada' : 'Calculando…';
            dicho = NUMEROS[i] + ', ' + san.replace('…', '').toLowerCase() + '.';
          }
          if (b.getAttribute('aria-label') !== dicho) b.setAttribute('aria-label', dicho);
          poner(b.partes.san, san); poner(b.partes.val, val); poner(b.partes.sigue, resto);
        });
      }
      pintarFlechas(sugeridas);
    }
    function jugarSugerida(i) {
      const l = P.lineas.filter((x) => x.fen === P.nodo.fen)[i], m = l && N.lineaDeMotor(P.nodo.fen, l.pv, 1)[0]; if (!m) return;
      const h = N.agregar(P.arbol, P.nodo, m.san, { mio: true });
      if (h) { insertar(h); verVariantes(); irA(h, { adelante: true }); if (cfg.alEditar) cfg.alEditar(); }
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

    // ----- Compartir la posición que se está viendo -----
    function copiarFen() { copiarTexto(P.nodo.fen).then(() => A.decir('Posición copiada en FEN.'), () => A.decir('No se pudo copiar.')); }
    async function compartirFen() {
      // Se comparte solo el texto del FEN, sin título ni nada más.
      if (navigator.share) { try { await navigator.share({ text: P.nodo.fen }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      copiarFen();
    }
    async function compartirImagen() {
      // Con las piezas ya preparadas no hay ninguna espera entre el toque y el menú de compartir del teléfono (el teléfono lo exige así).
      if (!figurasListas()) await prepararFiguras();
      let archivo = null;
      try { archivo = imagenDePosicion(P.nodo.fen, P.orient); } catch (e) { archivo = null; }
      if (!archivo) { A.decir('No se ha podido crear la imagen.'); return; }
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [archivo] })) {
        // Solo la imagen: sin título ni texto, para que no llegue nada más que el tablero.
        try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
        const cerrar = A.ventana('Compartir la posición', [el('p', { class: 'nota', text: 'Imagen lista.' }),
          el('div', { class: 'columna' }, el('button', { type: 'button', class: 'destacado', text: 'Compartir la imagen', onclick: () => { navigator.share({ files: [archivo] }).then(cerrar, () => {}); } }))]);
        return;
      }
      // Sin menú de compartir (un ordenador): la imagen se descarga.
      const url = URL.createObjectURL(archivo), a = el('a', { href: url, download: archivo.name }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 20000); A.decir('Imagen descargada.');
    }

    // ----- Buscar en mis bases la posición que se está viendo (V95) -----
    /** Es la posición del momento en que se pulsa: si la partida está en directo y llegan jugadas, ni la búsqueda ni el sitio al que se vuelve cambian. */
    function buscarEnBases() {
      const n = P.nodo;
      A.Bases.buscarPosicion({ fen: n.fen, fens: [P.arbol.raiz.fen].concat(N.camino(n).map((x) => x.fen)), alIr: () => { P.buscado = n; }, volver: () => { if (raiz.isConnected) abrirMenu('Buscar en mis bases'); } });
    }

    // ----- Menú de la partida (arriba a la derecha) -----
    /** Lo que hace una ventana abierta desde el menú de la partida al cerrarse con Volver: regresar a ese menú, sobre la misma opción. Con la X se cierra todo. */
    const volverAlMenu = (opcion) => (todo) => { if (!todo) setTimeout(() => { if (raiz.isConnected && !document.querySelector('#dlg[open]')) abrirMenu(opcion); }, 0); };
    function verDatos() {
      // Se abre desde el menú de la partida y, al salir, se vuelve a ese menú, sobre la misma opción.
      const fila = ([k, v]) => el('p', null, el('span', { class: 'nota', text: k + ': ' }), v);
      const vale = (x) => x && x[1] != null && x[1] !== '';
      let d = cfg.datos ? cfg.datos() : [];
      // Lista simple (bases propias) o por apartados (retransmisiones): Blancas, Negras, Partida y Torneo.
      if (d.length && !d[0].titulo) d = [{ titulo: '', filas: d }];
      const cajas = d.map((ap) => ({ ap, caja: el('div', { class: 'columna' }, ap.filas.filter(vale).map(fila)) })).filter((x) => x.caja.firstChild || x.ap.fide);
      A.ventana('Datos de la partida', cajas.length ? cajas.map((x) => [x.ap.titulo ? el('h3', { text: x.ap.titulo }) : null, x.caja]) : [el('p', { class: 'nota', text: 'Esta partida no trae más datos.' })], volverAlMenu('Datos de la partida'), 'datos', 'Volver al menú de la partida');
      // La ficha de la FIDE llega después y se añade en silencio a su jugador.
      for (const x of cajas) if (x.ap.fide && cfg.datosFide) cfg.datosFide(x.ap.fide).then((fs) => { if (x.caja.isConnected) x.caja.append(...fs.filter(vale).map((f) => fila([f[0], String(f[1])]))); }).catch(() => {});
    }
    function abrirMenu(enfocar) {
      // Las piezas de la imagen para compartir se preparan al abrir este menú, no al abrir la partida.
      setTimeout(prepararFiguras, 300);
      const cerrarY = (f) => () => { A.cerrarVentana(true); f(); };
      const orden = (texto, f, clase, apagado) => el('button', { type: 'button', class: clase || '', text: texto, disabled: !!apagado, onclick: cerrarY(f) });
      // Ajuste rápido: un solo botón que dice su estado y lo cambia con un toque, sin cerrar el menú.
      const rapido = (k, t, despues) => {
        const b = el('button', { type: 'button' }), pinta = () => { b.textContent = A.conEstado(t, aj[k]); };
        b.addEventListener('click', () => { A.ponerAjuste(k, !aj[k]); pinta(); A.decir(aj[k] ? 'Activado.' : 'Desactivado.'); if (despues) despues(); });
        pinta(); return b;
      };
      // flat(Infinity): «guardar» trae una lista dentro de otra; con un solo nivel, el botón de dentro salía escrito como «[object HTMLButtonElement]».
      const columna = (...bs) => el('div', { class: 'columna' }, bs.flat(Infinity).filter(Boolean));
      const lista = (xs) => (xs || []).filter(Boolean).map((x) => orden(x.texto, x.accion, x.clase, x.desactivado));
      // Un apartado del menú: se abre en el mismo sitio, con Volver (al menú) y la X (cerrar todo).
      const apartado = (nombre, hacer) => el('button', { type: 'button', class: 'abre', text: nombre, onclick: () => { A.cerrarVentana(true); A.ventana(nombre, hacer(), volverAlMenu(nombre), 'hoja', 'Volver al menú de la partida'); } });
      const guardar = [cfg.guardar ? orden('Guardar en mis bases de datos', cfg.guardar) : null, lista(cfg.guardados && cfg.guardados())];
      A.ventana('Menú de la partida', columna(
        orden('Datos de la partida', verDatos),
        cfg.clasificacion ? orden('Clasificación del torneo', cfg.clasificacion) : null,
        orden('Anotar esta jugada', anotar),
        orden('Buscar en mis bases', buscarEnBases),
        guardar,
        apartado('Compartir y exportar', () => columna(orden('Compartir el PGN de esta partida', () => cfg.exportar && cfg.exportar()), cfg.exportarMas ? orden('Exportar la ronda o el torneo', cfg.exportarMas) : null,
          orden('Compartir esta posición como imagen', compartirImagen), orden('Compartir esta posición en FEN', compartirFen), orden('Copiar esta posición en FEN', copiarFen))),
        apartado('Tablero y ajustes', () => columna(orden(aj.soloTablero ? 'Mostrar la notación' : 'Ver solo el tablero', alternarSolo),
          rapido('sonido', 'Sonido de la pieza al caer'), window.Sonido && window.Sonido.esApple ? rapido('sonarEnSilencio', 'Sonar aunque el iPhone esté en silencio', () => A.decir((aj.sonarEnSilencio ? 'Activado' : 'Desactivado') + '. Se aplica la próxima vez que cierres y abras la aplicación.')) : null, rapido('vibracion', 'Vibración al mover la pieza'),
          rapido('fonetico', 'Lenguaje fonético al leer las jugadas', () => { reconstruir(); pintar(); }),
          cfg.propia ? rapido('leerComentarios', 'Leer los comentarios de la partida', pintar) : null,
          rapido('cuadroVar', 'Cuadro para elegir la variante'),
          orden('Todos los ajustes', () => A.ir('ajustes')))),
        lista(cfg.menu && cfg.menu())), null, 'hoja');
      if (typeof enfocar === 'string') { const b = [...document.querySelectorAll('#dlg button')].find((x) => x.textContent === enfocar); if (b) b.focus(); }
    }

    // ----- Arranque -----
    raiz.classList.toggle('solo', aj.soloTablero);
    crearCasillas(); reconstruir(); pintar();
    A.btnLeer.hidden = false; A.btnPartida.hidden = false;
    A.btnPiezas.hidden = false; A.btnPiezas.onclick = () => A.verPiezas(P.nodo.fen);
    // Los botones de mesa anterior y siguiente. Se puede volver a llamar si la lista de la ronda llega después que la partida (V88).
    const ponerVecinas = () => { const x = cfg.vecinas ? cfg.vecinas() : null; if (x && x.total > 1) { A.btnPAnt.hidden = false; A.btnPSig.hidden = false; A.btnPAnt.onclick = () => otraPartida(-1); A.btnPSig.onclick = () => otraPartida(1); } };
    ponerVecinas();
    A.btnLeer.onclick = () => leerLargo(N.describirPosicion(P.nodo.fen, aj.fonetico), A.btnLeer);
    A.btnPartida.onclick = abrirMenu;
    document.documentElement.classList.add('enPartida');
    // Dónde se coloca el lector al abrir una partida: si está al principio, en Siguiente, para pasar jugadas; si está en juego, en Inicio, porque las jugadas nuevas se leen solas
    // y lo que se puede querer es ir al comienzo. Al pasar de una mesa a otra se queda en el botón de mesa. Sin jugadas, en el título.
    if (!A.focoSel && N.siguiente(P.arbol.raiz)) A.foco = P.nodo.padre ? bInicio : bSig;
    // Una partida sin jugadas es para mover: el lector va al tablero.
    else if (!A.focoSel) A.foco = raiz.querySelector('#tablero button');
    // V77: el sonido se pone en marcha al tocar la partida en la lista (vistas.js y bases.js), no con el primer Siguiente: en el iPhone ese arranque
    // saca a VoiceOver de su sitio («web»). Cuando termina de arrancar, el lector se vuelve a colocar donde se puso al abrir, si sigue ahí o se perdió.
    {
      const destino = A.foco || null, arr = aj.sonido && window.Sonido.arranque ? window.Sonido.arranque() : null;
      if (arr && destino) arr.then((ms) => {
        if (!raiz.isConnected || A.conVentana()) return;
        const a = document.activeElement;
        if (a === document.body || a === destino || !a) { A.apuntar('sonido arrancado al abrir en ' + ms + ' ms; lector a su sitio'); destino.blur(); destino.focus({ preventScroll: true }); }
      });
    }
    // Cuatro miradas por segundo: el reloj cambia en cuanto cambia el segundo, sin saltos ni segundos repetidos.
    const tic = setInterval(() => { if (vivo() && !document.hidden && !A.conVentana()) pintarRelojes(); }, 250);

    return {
      raiz, P, irA, textoDe, conBando, insertar, reconstruir, anadir, pintar, pintarEstado, ponerVecinas,
      destruir() { const c = caminoDe(P.buscado || P.nodo); sitios.set(miRuta, c); sitios.set(miSitio, c); if (P.buscado) porBuscar.add(miSitio); for (const f of P.devolverNombres || []) f(); document.documentElement.classList.remove('enPartida'); document.removeEventListener('focusin', alEnfocarOtro); document.removeEventListener('visibilitychange', alOcultar); document.removeEventListener('focusin', alLlegarLector); document.removeEventListener('pointerdown', accion, { capture: true }); document.removeEventListener('click', accion, true); clearInterval(tic); detenerRepro(); clearTimeout(pinturaPendiente); window.Motor.apagar(); },
    };
  };
})();

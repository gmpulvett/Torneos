// Problemas de Lichess: por tema y por nivel, guardados en el teléfono. Sin cuenta y sin internet (salvo la primera descarga).
// Los problemas salen de la colección pública de Lichess (database.lichess.org, de uso libre, CC0); los prepara tareas/problemas.py y están en la carpeta «problemas».
// Los temas y los niveles van en el mismo orden y con los mismos nombres que en el programa del ordenador. Además van los 13 temas más nuevos de Lichess, que el programa todavía no tiene,
// cada uno junto a los de su clase (pedido de Daniel, 19/12/2026) y con el nombre que les da Lichess en español.
(function () {
  'use strict';
  const A = window.App, N = A.N, el = A.el, aj = A.aj;
  const TEMAS = [['mix', 'Cualquier tema, mezclados'], ['fork', 'Ataque doble'], ['pin', 'Clavada'], ['skewer', 'Enfilada'], ['discoveredAttack', 'Ataque a la descubierta'], ['discoveredCheck', 'Jaque a la descubierta'], ['doubleCheck', 'Jaque doble'],
    ['deflection', 'Desviación'], ['attraction', 'Atracción'], ['capturingDefender', 'Eliminación del defensor'], ['interference', 'Interferencia'], ['clearance', 'Despeje'], ['intermezzo', 'Jugada intermedia'],
    ['xRayAttack', 'Rayos X'], ['collinearMove', 'Movimiento colineal'], ['sacrifice', 'Sacrificio'], ['quietMove', 'Jugada tranquila'], ['defensiveMove', 'Jugada defensiva'], ['hangingPiece', 'Pieza colgada'], ['trappedPiece', 'Pieza atrapada'],
    ['zugzwang', 'Zugzwang'], ['exposedKing', 'Rey expuesto'], ['kingsideAttack', 'Ataque en el flanco de rey'], ['queensideAttack', 'Ataque en el flanco de dama'], ['attackingF2F7', 'Ataque a f2 o f7'],
    ['advancedPawn', 'Peón avanzado'], ['promotion', 'Coronación'], ['underPromotion', 'Coronación menor'], ['enPassant', 'Captura al paso'], ['castling', 'Enroque'], ['mate', 'Mate'], ['mateIn1', 'Mate en una'],
    ['mateIn2', 'Mate en dos'], ['mateIn3', 'Mate en tres'], ['mateIn4', 'Mate en cuatro'], ['mateIn5', 'Mate en cinco o más'], ['backRankMate', 'Mate del pasillo'], ['smotheredMate', 'Mate de la coz'],
    ['anastasiaMate', 'Mate de Anastasia'], ['arabianMate', 'Mate árabe'], ['bodenMate', 'Mate de Boden'], ['doubleBishopMate', 'Mate de los dos alfiles'], ['dovetailMate', 'Mate de cola de milano'],
    ['hookMate', 'Mate del gancho'], ['operaMate', 'Mate de la ópera'], ['pillsburysMate', 'Mate de Pillsbury'], ['morphysMate', 'Mate de Morphy'], ['epauletteMate', 'Mate de las hombreras'],
    ['cornerMate', 'Mate de la esquina'], ['swallowstailMate', 'Mate de cola de golondrina'], ['triangleMate', 'Mate del triángulo'], ['blindSwineMate', 'Mate del cerdo ciego'],
    ['killBoxMate', 'Mate del recuadro mortal'], ['vukovicMate', 'Mate de Vukovic'], ['balestraMate', 'Mate de alfil y dama'], ['opening', 'Apertura'], ['middlegame', 'Medio juego'], ['endgame', 'Final'], ['pawnEndgame', 'Final de peones'], ['rookEndgame', 'Final de torres'],
    ['bishopEndgame', 'Final de alfiles'], ['knightEndgame', 'Final de caballos'], ['queenEndgame', 'Final de damas'], ['queenRookEndgame', 'Final de dama y torre'], ['oneMove', 'De una sola jugada'],
    ['short', 'Cortos, de dos jugadas'], ['long', 'Largos, de tres jugadas'], ['veryLong', 'Muy largos, de cuatro jugadas o más'], ['advantage', 'Conseguir ventaja'], ['crushing', 'Conseguir ventaja decisiva'],
    ['equality', 'Igualar una posición inferior'], ['master', 'De partidas de maestros'], ['masterVsMaster', 'De partidas entre maestros'], ['superGM', 'De partidas de supergrandes maestros']];
  const NIVELES = ['Los más fáciles', 'Fáciles', 'Medio', 'Difíciles', 'Los más difíciles'];
  const nombreTema = (t) => (TEMAS.find((x) => x[0] === t) || [])[1] || '';
  const ALMACEN = 'problemas-1';

  // ---------- Lo que se lleva hecho: solo en este dispositivo ----------
  // p['tema/nivel'] = [por cuál se va, resueltos a la primera, resueltos con ayuda o con fallos, cuáles están ya contados (V101)]. ult: el último tema y nivel.
  const hecho = A.leer('dc.problemas', { p: {}, ult: null });
  if (!hecho.p || typeof hecho.p !== 'object') hecho.p = {};
  const marca = (t, n) => hecho.p[t + '/' + n] || [0, 0, 0];
  function apuntar(t, n, cambio) { const m = marca(t, n).slice(); cambio(m); hecho.p[t + '/' + n] = m; hecho.ult = [t, n]; A.guardar('dc.problemas', hecho); }
  /** Cuenta un problema resuelto una sola vez, aunque se vuelva a él con Anterior. */
  function contarResuelto(m, i, limpio) {
    // Lo de antes de la V101 no dice cuáles: si no se saltó ninguno, son todos los anteriores.
    if (!Array.isArray(m[3])) m[3] = m[1] + m[2] >= m[0] ? Array.from({ length: m[0] }, (x, j) => j) : [];
    m[0] = Math.max(m[0], i + 1);
    if (m[3].includes(i)) return;
    m[3] = m[3].concat(i); m[limpio ? 1 : 2]++;
  }
  const resueltos = (t, n) => { const m = marca(t, n); return m[1] + m[2]; };

  // ---------- Los problemas ----------
  let indice = null;
  /** La lista de lo que hay (cuántos problemas por tema y nivel). Se guarda para cuando no hay internet. */
  async function traerIndice() {
    if (indice) return indice;
    try { const r = await fetch('problemas/indice.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); indice = await r.json(); A.guardar('dc.probIndice', indice); }
    catch (e) { indice = A.leer('dc.probIndice', null); }
    if (!indice || !indice.temas) { indice = null; throw new Error('Los problemas se descargan la primera vez con internet. Comprueba la conexión y vuelve a entrar.'); }
    return indice;
  }
  const cuantos = (t, n) => ((indice && indice.temas[t]) || [])[n] || 0;
  const direccion = (t) => 'problemas/' + t + '.txt?d=' + encodeURIComponent(indice.hecho || '');
  const dePagina = (u) => new URL(u, location.href).href;
  async function almacen() { try { return window.caches ? await caches.open(ALMACEN) : null; } catch (e) { return null; } }
  /** El archivo de un tema: de lo guardado en el teléfono; si no está, de internet, y se guarda. */
  async function traerTexto(t) {
    const c = await almacen(), u = dePagina(direccion(t));
    const g = c && await c.match(u); if (g) return g.text();
    const r = await fetch(u); if (!r.ok) throw new Error('descarga');
    if (c) { try { await c.put(u, r.clone()); } catch (e) { /* sin sitio: se usa sin guardar */ } }
    return r.text();
  }
  const temasLeidos = new Map();
  async function traerTema(t) {
    if (temasLeidos.has(t)) return temasLeidos.get(t);
    let texto;
    try { texto = await traerTexto(t); } catch (e) { throw new Error('Este tema todavía no está guardado en el teléfono y no hay conexión para descargarlo.'); }
    const porNivel = [[], [], [], [], []];
    for (const fila of texto.split('\n')) {
      const m = /^(\d) (\S+) (\d+) ([^|]+)\|(.+)$/.exec(fila); if (!m) continue;
      const cola = m[5].trim().split('|');
      porNivel[+m[1]].push({ id: m[2], nivel: +m[3], fen: m[4] + ' 0 1', jugadas: cola[0].trim().split(' '), igualar: cola[1] === '=' });
    }
    if (temasLeidos.size > 3) temasLeidos.delete(temasLeidos.keys().next().value);
    temasLeidos.set(t, porNivel); return porNivel;
  }
  /**
   * Trae todos los temas que falten, de cuatro en cuatro, para que los problemas funcionen sin internet. Se hace una vez; si se corta, sigue la próxima vez que se entre.
   * avisar(hechos, total) se llama según avanza.
   */
  let bajando = null;
  function bajarTodo(avisar) {
    if (bajando) { bajando.avisos.push(avisar); return bajando.promesa; }
    const avisos = [avisar], lista = TEMAS.map((x) => x[0]).filter((t) => (indice.temas[t] || []).some((k) => k > 0));
    const promesa = (async () => {
      const c = await almacen(); if (!c) return false;
      let van = 0, fallos = 0; const cola = lista.slice();
      const uno = async () => {
        for (let t = cola.shift(); t; t = cola.shift()) {
          try { await traerTexto(t); } catch (e) { fallos++; }
          van++; for (const f of avisos) { try { f(van, lista.length); } catch (e) { /* la pantalla ya no está */ } }
        }
      };
      await Promise.all([uno(), uno(), uno(), uno()]);
      if (!fallos) {
        A.guardar('dc.probBajado', indice.hecho || '1');
        // Lo de una colección anterior ya no hace falta.
        try { const vale = new Set(lista.map((t) => dePagina(direccion(t)))); for (const k of await c.keys()) if (!vale.has(k.url)) await c.delete(k); } catch (e) { /* nada */ }
      }
      return !fallos;
    })().finally(() => { bajando = null; });
    bajando = { promesa, avisos }; return promesa;
  }
  const todoBajado = () => !!indice && A.leer('dc.probBajado', '') === (indice.hecho || '1');

  // ---------- Listas: temas y niveles ----------
  const fila = (titulo, sub, dicho, accion, mas) => el('li', null, el('button', Object.assign({ type: 'button', class: 'tarjeta', 'aria-label': dicho, onclick: accion }, mas || {}),
    el('strong', { text: titulo }), sub ? el('span', { class: 'sub', 'aria-hidden': 'true', text: sub }) : null));
  function rango(n) {
    const c = (indice && indice.cortes) || [1050, 1350, 1650, 1950];
    return n === 0 ? 'Hasta ' + (c[0] - 1) + ' puntos' : n === 4 ? 'De ' + c[3] + ' puntos en adelante' : 'De ' + c[n - 1] + ' a ' + (c[n] - 1) + ' puntos';
  }
  function fallo(texto) { A.poner(el('p', { class: 'error', role: 'alert', text: texto }), el('button', { type: 'button', text: 'Reintentar', onclick: () => A.otraVez() })); }
  let ultimoTema = '';
  async function listas(args, sigue) {
    const tema = args[0] && nombreTema(args[0]) ? args[0] : '';
    A.titulo(tema ? nombreTema(tema) : 'Problemas');
    A.cargando('Preparando los problemas');
    try { await traerIndice(); } catch (e) { if (sigue()) fallo(e.message); return; }
    if (!sigue()) return;
    if (tema) {
      // Niveles del tema. El nivel de cada problema es su puntuación en Lichess.
      A.arriba = 'problemas';
      const m = hecho.ult && hecho.ult[0] === tema ? hecho.ult[1] : -1;
      A.poner(el('ul', { class: 'lista' }, NIVELES.map((nombre, n) => {
        const k = cuantos(tema, n), va = Math.min(marca(tema, n)[0], k);
        if (!k) return fila(nombre, rango(n) + ' · sin problemas en este tema', nombre + '. No hay problemas de este nivel en este tema.', () => A.decir('No hay problemas de este nivel en este tema.'), { 'data-n': n });
        const donde = va >= k ? 'terminado, ' + k + ' de ' + k : va ? 'vas por el ' + (va + 1) + ' de ' + k : k + ' problemas';
        return fila(nombre, rango(n) + ' · ' + donde, nombre + '. ' + rango(n) + ' de Lichess. ' + (va >= k ? 'Terminado: ' + k + ' de ' + k + '.' : va ? 'Vas por el problema ' + (va + 1) + ' de ' + k + '.' : k + ' problemas.'),
          () => A.ir('problema/' + tema + '/' + n), { 'data-n': n });
      })));
      A.foco = m >= 0 ? A.vista.querySelector('[data-n="' + m + '"]') : null;
      return;
    }
    const estado = el('p', { class: 'nota', hidden: true });
    const filas = [];
    if (hecho.ult && nombreTema(hecho.ult[0]) && cuantos(hecho.ult[0], hecho.ult[1])) {
      const [t, n] = hecho.ult, k = cuantos(t, n), va = Math.min(marca(t, n)[0], k);
      filas.push(fila('Continuar: ' + nombreTema(t), NIVELES[n] + (va < k ? ' · problema ' + (va + 1) + ' de ' + k : ' · terminado'),
        'Continuar: ' + nombreTema(t) + ', ' + NIVELES[n].toLowerCase() + (va < k ? '. Problema ' + (va + 1) + ' de ' + k + '.' : '. Terminado.'), () => A.ir('problema/' + t + '/' + n), { 'data-t': '' }));
    }
    for (const [t, nombre] of TEMAS) {
      const total = (indice.temas[t] || []).reduce((a, b) => a + b, 0); if (!total) continue;
      const r = [0, 1, 2, 3, 4].reduce((a, n) => a + resueltos(t, n), 0);
      filas.push(fila(nombre, r ? r + (r === 1 ? ' resuelto de ' : ' resueltos de ') + total : total + ' problemas', nombre + '. ' + (r ? r + (r === 1 ? ' resuelto de ' : ' resueltos de ') + total : total + ' problemas') + '.',
        () => { ultimoTema = t; A.ir('problemas/' + t); }, { 'data-t': t }));
    }
    A.poner(estado, el('ul', { class: 'lista' }, filas));
    A.foco = A.volviendo && ultimoTema ? A.vista.querySelector('[data-t="' + ultimoTema + '"]') : null;
    // La primera vez se guardan todos en el teléfono, sin esperar a nadie: la lista ya se puede usar mientras tanto.
    if (!todoBajado() && navigator.onLine !== false) {
      estado.hidden = false; estado.textContent = 'Guardando los problemas en el teléfono para usarlos sin internet…';
      bajarTodo((van, total) => { if (estado.isConnected) estado.textContent = 'Guardando los problemas en el teléfono: ' + Math.round(van * 100 / total) + ' por ciento.'; })
        .then((bien) => {
          if (!estado.isConnected) return;
          estado.textContent = bien ? 'Problemas guardados en el teléfono: ya funcionan sin internet.' : 'No se han podido guardar todos los problemas. Se volverá a intentar la próxima vez que entres con internet.';
          if (bien && !A.conVentana()) A.decir('Problemas guardados en el teléfono.');
        });
    }
  }

  // ---------- Un problema ----------
  const TRAZOS = {
    pista: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.600.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0012 3z',
    solucion: 'M2.500 12s3.500-6.500 9.500-6.500 9.500 6.500 9.500 6.500-3.500 6.500-9.500 6.500S2.500 12 2.500 12zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z',
    repetir: 'M4 10v4h3l5 4V6L7 10H4zM16 9a4 4 0 010 6M18.500 6.500a8 8 0 010 11',
    siguiente: 'M6 5l7 7-7 7M17 5v14',
    anterior: 'M18 5l-7 7 7 7M7 5v14',
  };
  function dibujo(nombre) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', TRAZOS[nombre]); s.append(p); return s;
  }
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  /** Prepara un problema: la posición que da Lichess es la de antes de la última jugada del rival. null si algo no cuadra. */
  function preparar(p) {
    try {
      const ch = new N.Chess(p.fen), u = p.jugadas[0];
      const rival = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!rival) return null;
      return { ch, rival, solucion: p.jugadas.slice(1), paso: 0, bando: ch.turn(), id: p.id, nivel: p.nivel, igualar: !!p.igualar };
    } catch (e) { return null; }
  }

  // El problema tal como se dejó al ir a buscar su posición en las bases (V95): al volver sigue en la misma jugada.
  let aparte = null;
  // Desde la pantalla de nivel terminado se puede volver al último problema: el número en el que hay que abrir, una sola vez.
  let abrirEn = null;
  async function problema(args, sigue) {
    const seguir = A.volviendo && aparte && aparte.ruta === A.rutaActual() ? aparte : null; aparte = null;
    const tema = args[0], n = +args[1], desde = abrirEn; abrirEn = null;
    if (!nombreTema(tema) || !(n >= 0 && n <= 4)) { A.reemplazar('problemas'); return; }
    A.arriba = 'problemas/' + tema;
    A.titulo(nombreTema(tema) + ', ' + NIVELES[n].toLowerCase(), NIVELES[n]);
    A.cargando('Preparando el problema');
    let lista;
    try { await traerIndice(); lista = (await traerTema(tema))[n]; } catch (e) { if (sigue()) fallo(e.message); return; }
    if (!sigue()) return;
    let vivo = true, S = null, sel = null, destinos = [], ocupado = false, conAyuda = false, resuelto = false, cas = {}, orient = 'w', ultima = null, vez = 0;

    // ----- Pantalla: los dos bandos arriba, el tablero, la línea de lo que pasa y la barra de abajo. Mismo orden que en una partida. -----
    const bando = (color) => {
      const nombre = color === 'w' ? 'Blancas' : 'Negras', quien = el('span', { class: 'datos', 'aria-hidden': 'true' });
      const b = el('button', { type: 'button', class: 'quien', onclick: () => { if (S) A.decir(N.describirPosicion(S.ch.fen(), aj.fonetico, color)); } },
        el('span', { class: 'ficha', 'aria-hidden': 'true' }), el('span', { class: 'nombre', 'aria-hidden': 'true', text: nombre }), quien);
      return { caja: el('div', { class: 'jug ' + (color === 'w' ? 'blancas' : 'negras') }, b), poner(tuyo) { quien.textContent = tuyo ? 'Tú' : 'Rival'; b.setAttribute('aria-label', nombre + (tuyo ? ', tu bando' : ', el rival')); } };
    };
    const J = { w: bando('w'), b: bando('b') };
    const tab = el('div', { id: 'tablero', role: 'group', 'aria-label': 'Tablero' });
    const visto = el('span', { 'aria-hidden': 'true' }), dicho = el('span', { class: 'soloLector' });
    const estado = el('p', { class: 'estado', tabindex: '-1' }, visto, dicho);
    const detalle = el('p', { class: 'nota detalleProblema', 'aria-hidden': 'true' });
    const boton = (d, texto, nombre, accion) => el('button', { type: 'button', 'aria-label': nombre, onclick: accion }, dibujo(d), el('span', { 'aria-hidden': 'true', text: texto }));
    const bPista = boton('pista', 'Pista', 'Pista', pista), bSol = boton('solucion', 'Solución', 'Ver la solución', solucion);
    const bRep = boton('repetir', 'Repetir', 'Decir el problema otra vez', () => { if (S) A.decir(resuelto ? 'Problema resuelto. ' + enunciado() : enunciado(), { ya: true }); });
    const bSig = boton('siguiente', 'Siguiente', 'Siguiente problema', () => pasar());
    const bAnt = boton('anterior', 'Anterior', 'Problema anterior', anterior);
    bAnt.classList.add('paso'); bSig.classList.add('paso');
    const nav = el('nav', { class: 'navPartida cinco', 'aria-label': 'Problema' }, bPista, bSol, bRep, bAnt, bSig);
    const raiz = el('section', { class: 'partida problema', 'aria-label': 'Problema' },
      el('div', { class: 'marcador', role: 'group', 'aria-label': 'Bandos' }, J.w.caja, J.b.caja),
      el('div', { class: 'zona' }, el('div', { class: 'filaTablero' }, tab)), nav, el('div', { class: 'panel' }, estado, detalle));

    function crearCasillas() {
      // Si el lector estaba en una casilla, al rehacer el tablero (se gira cuando el problema siguiente es del otro bando) se queda en la casilla del mismo sitio de la pantalla.
      const sitio = [...tab.children].indexOf(document.activeElement);
      tab.replaceChildren(); cas = {};
      const filas = orient === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8], cols = orient === 'w' ? 'abcdefgh' : 'hgfedcba';
      filas.forEach((f, i) => [...cols].forEach((c, j) => {
        const nombre = c + f, oscura = ('abcdefgh'.indexOf(c) + f) % 2 === 1;
        const b = el('button', { type: 'button', class: oscura ? 'o' : '', 'data-c': nombre, onclick: () => tocar(nombre) });
        if (aj.coords && j === 0) b.append(el('span', { class: 'coord n', 'aria-hidden': 'true', text: f }));
        if (aj.coords && i === 7) b.append(el('span', { class: 'coord l', 'aria-hidden': 'true', text: c }));
        cas[nombre] = b; tab.append(b);
      }));
      raiz.classList.toggle('girado', orient === 'b');
      if (sitio >= 0 && tab.children[sitio]) tab.children[sitio].focus({ preventScroll: true });
    }
    function pintar() {
      const mapa = {}; for (const p of N.piezasDe(S.ch.fen())) mapa[p.casilla] = p;
      for (const c in cas) {
        const b = cas[c], p = mapa[c], cod = p ? p.color + p.tipo : '';
        if (b.dataset.p !== cod) {
          const viejo = b.querySelector('svg'); if (viejo) viejo.remove();
          if (cod) b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 45 45" aria-hidden="true">' + window.PIEZAS[cod] + '</svg>');
          b.dataset.p = cod;
        }
        const elegida = sel === c, d = N.casilla(c, aj.fonetico) + ', ' + (p ? N.nombrePieza(p) : 'vacía') + (elegida ? ', seleccionada' : '');
        if (b.getAttribute('aria-label') !== d) b.setAttribute('aria-label', d);
        b.classList.toggle('ultima', !!ultima && (ultima.from === c || ultima.to === c));
        b.classList.toggle('elegida', elegida);
        b.classList.toggle('destino', aj.destinos && destinos.includes(c));
      }
    }
    const juegan = () => (S.bando === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.');
    /** Lo que se dice al abrir el problema: como en el programa del ordenador, el nivel, quién juega y la última jugada del rival. */
    // Al otro bando se le llama por su color («el negro responde…», «última jugada del negro»), no «el rival» (Daniel, 19/12/2026).
    const elOtro = () => (S.bando === 'w' ? 'negro' : 'blanco');
    /** «Juegan blancas y ganan.» Los pocos problemas que son de salvar una posición inferior (tema de Lichess «igualar») lo dicen: «Juegan blancas e igualan.» */
    const objetivo = () => 'Juegan ' + (S.bando === 'w' ? 'blancas' : 'negras') + (S.igualar ? ' e igualan.' : ' y ganan.');
    const enunciado = () => 'Problema ' + (S.numero + 1) + ', nivel ' + S.nivel + '. Última jugada del ' + elOtro() + ': ' + N.decirJugada(S.rivalUlt, aj.fonetico) + '.' + (resuelto ? '' : ' ' + objetivo());
    const cabecera = () => 'Problema ' + (S.numero + 1) + ' de ' + lista.length + ' · nivel ' + S.nivel + ' · ' + (S.bando === 'w' ? 'juegan blancas' : 'juegan negras') + (S.igualar ? ' e igualan' : ' y ganan');
    function suena(m) {
      if (aj.sonido) { window.Sonido.despertar(); window.Sonido.pieza(m.san.startsWith('O-O') ? 'enroque' : m.captured ? 'captura' : 'jugada'); }
      A.vibrar();
    }
    /** En el iPhone, la primera vez que arranca el sonido se come lo que el lector iba a decir: se espera a que ande. */
    async function sonidoFirme() { const p = !A.esAndroid && aj.sonido && window.Sonido.arranque ? window.Sonido.arranque() : null; if (p) await p; }
    /**
     * Dice lo que ha pasado, siempre por el aviso del lector, que es por donde se dicen las jugadas en toda la aplicación.
     * (La V38 llevaba el lector a la línea del problema para que la leyera él: con VoiceOver real no decía nada y la respuesta del rival se quedaba sin oír. Daniel, 19/12/2026.)
     * Tras una jugada hecha con el dedo se espera un instante: el lector está sobre la casilla de llegada, que acaba de cambiar, y lo dicho antes de tiempo se lo comería.
     */
    function contar(loDicho, loVisto, aMano) {
      dicho.textContent = loDicho; detalle.textContent = loVisto || '';
      A.decir(loDicho, { ya: true, espera: aMano ? 350 : 80 });
    }

    function poner(i, prefijo, aMano, atras) {
      // Un problema que no se pueda preparar se salta, sin contarlo.
      let p = null; while (i >= 0 && i < lista.length && !(p = preparar(lista[i]))) i += atras ? -1 : 1;
      if (atras && !p) { A.decir('Este es el primer problema.'); return; }
      // Al volver a uno anterior no se pierde por cuál se iba.
      apuntar(tema, n, (m) => { m[0] = Math.max(m[0], i); });
      if (!p) { terminado(); return; }
      S = p; S.numero = i; S.rival0 = p.rival; S.rivalUlt = p.rival; sel = null; destinos = []; conAyuda = false; resuelto = false; ocupado = false; ultima = p.rival; vez++;
      if (orient !== S.bando || !tab.firstChild) { orient = S.bando; crearCasillas(); }
      J.w.poner(S.bando === 'w'); J.b.poner(S.bando === 'b');
      visto.textContent = cabecera(); bSig.classList.remove('activo');
      pintar();
      const texto = (prefijo ? prefijo + ' ' : '') + enunciado();
      const ultimaVista = 'Última jugada del ' + elOtro() + ': ' + N.sanVisible(S.rival0.san);
      if (prefijo != null) contar(texto, ultimaVista, aMano);
      else { dicho.textContent = texto; detalle.textContent = ultimaVista; }
    }
    function terminado() {
      S = null; document.documentElement.classList.remove('enPartida'); A.btnLeer.hidden = true; A.btnPiezas.hidden = true; A.btnPartida.hidden = true;
      const mas = [n + 1, n + 2, n + 3, n + 4, n - 1, n - 2, n - 3, n - 4].find((x) => x >= 0 && x <= 4 && cuantos(tema, x) && marca(tema, x)[0] < cuantos(tema, x));
      const m = marca(tema, n);
      const titulo = el('p', { tabindex: '-1', text: 'Has terminado los ' + lista.length + ' problemas de este nivel. A la primera, ' + m[1] + '; con ayuda o con algún fallo, ' + m[2] + '.' });
      A.poner(titulo, el('ul', { class: 'lista' },
        mas != null ? fila('Pasar a: ' + NIVELES[mas], rango(mas), 'Pasar a: ' + NIVELES[mas].toLowerCase() + '. ' + rango(mas) + '.', () => A.reemplazar('problema/' + tema + '/' + mas)) : null,
        fila('Volver al último problema', '', 'Volver al último problema', () => { abrirEn = lista.length - 1; A.otraVez(); }),
        fila('Empezar este nivel de nuevo', '', 'Empezar este nivel de nuevo', () => { apuntar(tema, n, (x) => { x[0] = 0; x[3] = []; }); A.otraVez(); }),
        fila('Elegir otro tema', '', 'Elegir otro tema', () => A.reemplazar('problemas'))));
      titulo.focus({ preventScroll: true });
    }
    /** Pasa al problema siguiente. Si el actual no estaba resuelto, se deja sin contar. */
    function pasar(prefijo, aMano) { if (!S) return; poner(S.numero + 1, prefijo == null ? '' : prefijo, aMano); }

    /** Vuelve al problema anterior, resuelto o no, para hacerlo desde el principio. */
    function anterior() { if (S) poner(S.numero - 1, '', false, true); }

    async function tocar(c) {
      if (!S || ocupado) return;
      if (resuelto) { A.decir('Problema resuelto. Pulsa Siguiente para pasar a otro.'); return; }
      const ch = S.ch, pieza = ch.get(c);
      if (sel) {
        if (sel === c) { sel = null; destinos = []; pintar(); A.decir('Selección quitada.'); return; }
        const posibles = ch.moves({ square: sel, verbose: true }).filter((m) => m.to === c);
        if (posibles.length) {
          let prom;
          if (posibles[0].promotion) {
            prom = await A.elegir('Coronar', [{ texto: 'Dama', valor: 'q' }, { texto: 'Torre', valor: 'r' }, { texto: 'Alfil', valor: 'b' }, { texto: 'Caballo', valor: 'n' }]);
            if (!prom || !vivo) return;
          }
          const de = sel; sel = null; destinos = [];
          intentar(de, c, prom); return;
        }
        if (!pieza || pieza.color !== ch.turn()) { A.decir('Jugada ilegal.'); return; }
      }
      if (!pieza) return;
      if (pieza.color !== ch.turn()) { A.decir('Esa pieza es del ' + elOtro() + '. ' + juegan()); return; }
      const ms = ch.moves({ square: c, verbose: true });
      if (!ms.length) { A.decir('Esa pieza no tiene jugadas.'); return; }
      sel = c; destinos = ms.map((m) => m.to); pintar();
      const k = new Set(destinos).size;
      A.decir('Selección: ' + N.PIEZA[pieza.type] + ' de ' + N.casilla(c, aj.fonetico) + '. ' + (k === 1 ? 'Una jugada posible.' : k + ' jugadas posibles.'));
    }
    async function intentar(de, a, prom) {
      const ch = S.ch, buena = S.solucion[S.paso], esta = vez;
      let m; try { m = ch.move({ from: de, to: a, promotion: prom }); } catch (e) { m = null; }
      if (!m) { pintar(); A.decir('Jugada ilegal.'); return; }
      // Vale la jugada de la solución y también cualquier otra que dé mate, como en Lichess.
      if (de + a + (prom || '') !== buena && !ch.isCheckmate()) {
        ch.undo(); conAyuda = true; pintar();
        A.decir(N.decirJugada(m, aj.fonetico) + ': no es la jugada. Prueba otra.', { ya: true });
        detalle.textContent = N.sanVisible(m.san) + ': no es la jugada.';
        return;
      }
      ocupado = true; ultima = m; S.paso++; suena(m); pintar();
      const fin = ch.isCheckmate() || S.paso >= S.solucion.length;
      if (fin) {
        resuelto = true;
        const limpio = !conAyuda, frase = limpio ? 'Resuelto a la primera.' : 'Resuelto, con ayuda o con algún fallo.';
        apuntar(tema, n, (x) => contarResuelto(x, S.numero, limpio));
        await Promise.all([espera(300), sonidoFirme()]); if (!vivo || esta !== vez) return;
        // Con VoiceOver no se notaba el acierto: el tablero cambiaba (y a veces se giraba) a la vez que se decía, y el lector se comía el aviso (José Luis, 21/12/2026).
        // Ahora: sonido de acierto y vibración; primero solo «Correcto…» y, dos segundos y medio después, el problema siguiente.
        if (aj.sonido && window.Sonido.acierto) window.Sonido.acierto(); A.vibrar();
        if (aj.probAuto) {
          contar('Correcto. ' + frase, 'Correcto. ' + frase, true);
          await espera(2500);
          // Con la ventana Piezas abierta no se pasa al siguiente: se espera a que se cierre.
          while (vivo && esta === vez && A.conVentana()) await espera(200);
          if (!vivo || esta !== vez) return;
          ocupado = false; pasar('', false); return;
        }
        ocupado = false;
        { visto.textContent = 'Problema ' + (S.numero + 1) + ' de ' + lista.length + ' · resuelto'; bSig.classList.add('activo'); contar('Correcto. Problema resuelto' + (limpio ? ' a la primera.' : ', con ayuda o con algún fallo.'), N.sanVisible(m.san), true); }
        return;
      }
      // Responde el rival, solo, y se dice todo de una vez cuando las dos jugadas ya están en el tablero.
      await Promise.all([espera(550), sonidoFirme()]); if (!vivo || esta !== vez) return;
      const u = S.solucion[S.paso]; let r = null;
      try { r = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { r = null; }
      if (!r) { ocupado = false; pasar('Este problema tiene un fallo y se salta.', true); return; }
      S.paso++; ultima = r; S.rivalUlt = r; suena(r); pintar();
      await espera(r.san.startsWith('O-O') ? 400 : 250); if (!vivo || esta !== vez) return;
      ocupado = false;
      contar('Correcto. El ' + elOtro() + ' responde ' + N.decirJugada(r, aj.fonetico) + '. Te toca.', 'Correcto. El ' + elOtro() + ' responde ' + N.sanVisible(r.san) + '.', true);
    }
    function pista() {
      if (!S || ocupado) return;
      if (resuelto) { A.decir('Problema resuelto.'); return; }
      const u = S.solucion[S.paso], p = S.ch.get(u.slice(0, 2)); conAyuda = true;
      A.decir('Pista: mueve ' + (p.type === 'q' || p.type === 'r' ? 'la ' : 'el ') + N.PIEZA[p.type] + ' de ' + N.casilla(u.slice(0, 2), aj.fonetico) + '.', { ya: true });
      detalle.textContent = 'Pista: mueve ' + (p.type === 'q' || p.type === 'r' ? 'la ' : 'el ') + N.PIEZA[p.type] + ' de ' + u.slice(0, 2) + '.';
    }
    function solucion() {
      if (!S || ocupado) return;
      const resto = S.solucion.slice(S.paso); if (resuelto || !resto.length) { A.decir('Problema resuelto.'); return; }
      conAyuda = true;
      const l = N.lineaDeMotor(S.ch.fen(), resto, 40);
      A.decir('Solución: ' + l.map((x, i) => (i % 2 ? elOtro() + ', ' : '') + N.decirJugada(x, aj.fonetico)).join('; ') + '.', { ya: true });
      detalle.textContent = 'Solución: ' + l.map((x) => N.sanVisible(x.san)).join(' ');
    }

    document.documentElement.classList.add('enPartida');
    A.poner(raiz);
    A.btnLeer.hidden = false; A.btnLeer.onclick = () => { if (S) A.decir(N.describirPosicion(S.ch.fen(), aj.fonetico)); };
    // Piezas (V85). Si se pulsa mientras contesta el otro bando, se espera a que la jugada esté en el tablero.
    A.btnPiezas.hidden = false; A.btnPiezas.onclick = async () => { const esta = vez; while (vivo && ocupado && !resuelto) await espera(80); if (S && vivo && esta === vez && !A.conVentana()) A.verPiezas(S.ch.fen()); };
    A.Bases.menuDeTablero(async () => {
      const esta = vez; while (vivo && ocupado && !resuelto) await espera(80);
      if (!S || !vivo || esta !== vez || A.conVentana()) return null;
      const foto = { ruta: A.rutaActual(), S, conAyuda, resuelto, ultima, detalle: detalle.textContent, visto: visto.textContent, dicho: dicho.textContent };
      return { fen: S.ch.fen(), alIr: () => { aparte = foto; } };
    });
    if (seguir) {
      S = seguir.S; conAyuda = seguir.conAyuda; resuelto = seguir.resuelto; ultima = seguir.ultima; vez++; orient = S.bando; crearCasillas(); J.w.poner(S.bando === 'w'); J.b.poner(S.bando === 'b');
      visto.textContent = seguir.visto; detalle.textContent = seguir.detalle; dicho.textContent = seguir.dicho; bSig.classList.toggle('activo', resuelto); pintar();
    } else poner(desde != null ? desde : Math.min(marca(tema, n)[0], lista.length), null);
    // Al abrir, el lector va a la línea del problema, que dice el nivel, quién juega y la última jugada del rival.
    if (S) A.foco = estado;
    return () => { vivo = false; document.documentElement.classList.remove('enPartida'); };
  }

  window.Problemas = { listas, problema, TEMAS, NIVELES };
})();

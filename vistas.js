// Pantallas: torneos de Lichess, partida retransmitida, mis análisis, reloj, cronómetro, ajustes y páginas de texto.
(function () {
  'use strict';
  const A = window.App, N = A.N, el = A.el, aj = A.aj, R = A.rutas;

  // Código FIDE, nombre y cómo aparece el país en el «lugar» de los torneos de Lichess (en inglés).
  const PAISES = [['ARG', 'Argentina', 'argentina'], ['BOL', 'Bolivia', 'bolivia'], ['BRA', 'Brasil', 'brazil'], ['CHI', 'Chile', 'chile'], ['COL', 'Colombia', 'colombia'],
    ['CRC', 'Costa Rica', 'costa rica'], ['CUB', 'Cuba', 'cuba'], ['ECU', 'Ecuador', 'ecuador'], ['ESA', 'El Salvador', 'el salvador'], ['ESP', 'España', 'spain'],
    ['USA', 'Estados Unidos', 'usa|united states'], ['FRA', 'Francia', 'france'], ['GER', 'Alemania', 'germany'], ['GUA', 'Guatemala', 'guatemala'], ['HON', 'Honduras', 'honduras'],
    ['IND', 'India', 'india'], ['ENG', 'Inglaterra', 'england|united kingdom'], ['ITA', 'Italia', 'italy'], ['MEX', 'México', 'mexico'], ['NCA', 'Nicaragua', 'nicaragua'],
    ['NED', 'Países Bajos', 'netherlands'], ['PAN', 'Panamá', 'panama'], ['PAR', 'Paraguay', 'paraguay'], ['PER', 'Perú', 'peru'], ['POR', 'Portugal', 'portugal'],
    ['PUR', 'Puerto Rico', 'puerto rico'], ['DOM', 'República Dominicana', 'dominican'], ['URU', 'Uruguay', 'uruguay'], ['VEN', 'Venezuela', 'venezuela']];

  /** Lo del país de preferencia sube, pero a partir del tercer puesto: los dos primeros se respetan. */
  function conPrioridad(lista, esDelPais) {
    if (!aj.pais) return lista;
    const cabeza = lista.slice(0, 2), resto = lista.slice(2);
    return cabeza.concat(resto.filter(esDelPais), resto.filter((x) => !esDelPais(x)));
  }
  function torneoDelPais(t) {
    const p = PAISES.find((x) => x[0] === aj.pais), lugar = ((t.tour.info && t.tour.info.location) || '').toLowerCase();
    return !!p && p[2].split('|').some((n) => lugar.includes(n));
  }

  // ---------- Torneos ----------
  let top = null, topHora = 0, pestana = 'juego';
  async function cargarTop() {
    if (top && Date.now() - topHora < 30000) return top;
    top = await A.pedir('/api/broadcast/top', 'json'); topHora = Date.now(); return top;
  }
  function estadoDeRonda(r) {
    if (!r) return ['', ''];
    const n = A.nombreRonda(r.name);
    if (r.ongoing) return ['Partidas en vivo', n + ', con partidas en vivo'];
    if (r.finished) return ['', n + ', terminada'];
    if (r.startsAt && r.startsAt > Date.now()) return ['', n + ', empieza el ' + A.fechaYHora(r.startsAt)];
    return ['', n + ', pendiente de empezar'];
  }
  function tarjetaTorneo(t) {
    const r = t.round, abrir = r && !r.ongoing && t.roundToLink ? t.roundToLink : r, [insignia, frase] = estadoDeRonda(r);
    const info = t.tour.info || {}, detalle = [info.location, info.tc].filter(Boolean).join(' · ');
    return el('li', null, el('button', {
      type: 'button', class: 'tarjeta' + (insignia ? ' viva' : ''), onclick: () => A.ir('torneo/' + t.tour.id + (abrir ? '/' + abrir.id : '')),
      'aria-label': t.tour.name + '. ' + frase + (detalle ? '. ' + detalle : ''),
    }, insignia ? el('span', { class: 'insignia', text: insignia }) : null, el('strong', { text: t.tour.name }),
    el('span', { class: 'sub', text: frase }), detalle ? el('span', { class: 'sub', text: detalle }) : null));
  }
  function nombreCorto(j) { return (j.title ? j.title + ' ' : '') + j.name + (j.rating ? ' (' + j.rating + ')' : ''); }
  const RESULTADO = { '1-0': 'ganan blancas', '0-1': 'ganan negras', '½-½': 'tablas', '1/2-1/2': 'tablas' };
  /** Estado de una partida de la lista: «en juego» o el resultado, directamente. */
  function estadoDePartida(g) { return g.status === '*' ? 'en juego' : RESULTADO[g.status] || 'sin empezar'; }
  function tarjetaPartida(g, rid) {
    const b = g.players || [], w = b[0] || { name: 'Blancas' }, n = b[1] || { name: 'Negras' };
    const boton = el('button', { type: 'button', class: 'tarjeta', 'data-id': g.id, onclick: () => A.ir('partida/' + rid + '/' + g.id) });
    pintarTarjetaPartida(boton, g, w, n);
    return el('li', null, boton);
  }
  function pintarTarjetaPartida(boton, g, w, n) {
    const vivo = g.status === '*', estado = estadoDePartida(g);
    const dicho = w.name + (w.rating ? ', ' + w.rating : '') + ', contra ' + n.name + (n.rating ? ', ' + n.rating : '') + '. ' + estado[0].toUpperCase() + estado.slice(1) + '.';
    if (boton.getAttribute('aria-label') === dicho) return;
    boton.setAttribute('aria-label', dicho); boton.classList.toggle('viva', vivo);
    boton.replaceChildren(el('strong', { text: nombreCorto(w) + ' – ' + nombreCorto(n) }),
      el('span', { class: vivo ? 'insignia' : 'sub', text: vivo ? 'En juego' : g.status && RESULTADO[g.status] ? g.status + ' · ' + estado : estado }));
  }

  R.inicio = async function (args, sigue) {
    A.titulo('Torneos');
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' }), mas = el('div');
    // Las secciones, de izquierda a derecha. Las partidas se ven al entrar en un torneo.
    const nombres = [['juego', 'Torneos en juego'], ['fin', 'Finalizados'], ['prox', 'Próximos torneos']];
    if (!nombres.some((x) => x[0] === pestana)) pestana = 'juego';
    const marcar = (k) => botones.forEach((b, i) => { const si = nombres[i][0] === k; b.classList.toggle('activo', si); b.setAttribute('aria-label', nombres[i][1] + (si ? ', sección abierta' : '')); });
    const CORTO = { juego: 'En juego', fin: 'Finalizados', prox: 'Próximos' };
    const botones = nombres.map(([k]) => el('button', { type: 'button', text: CORTO[k], onclick: () => { pestana = k; marcar(k); mostrar(true); } }));
    marcar(pestana);
    const campo = el('input', { type: 'search', id: 'buscar', placeholder: 'Buscar un torneo por su nombre', 'aria-label': 'Buscar un torneo por su nombre', autocomplete: 'off', enterkeyhint: 'search' });
    const form = el('form', { role: 'search', class: 'buscador', onsubmit: (e) => { e.preventDefault(); buscar(campo.value.trim()); } }, campo, el('button', { type: 'submit', text: 'Buscar' }));
    A.poner(el('div', { class: 'secciones' }, botones), form, nota, lista, mas);
    let pedido = 0;

    async function mostrar(avisar) {
      const p = ++pedido, vale = () => sigue() && p === pedido;
      lista.replaceChildren(); mas.replaceChildren(); nota.textContent = 'Cargando…';
      try {
        const t = await cargarTop(); if (!vale()) return;
        const items = pestana === 'juego' ? conPrioridad(t.active || [], torneoDelPais) : pestana === 'fin' ? t.past.currentPageResults : t.upcoming || [];
        lista.replaceChildren(...items.map(tarjetaTorneo));
        const vivos = items.filter((x) => x.round && x.round.ongoing).length;
        const frase = !items.length ? (pestana === 'prox' ? 'Lichess no anuncia ahora ningún torneo próximo.' : 'No hay torneos en esta sección.')
          : items.length + (items.length === 1 ? ' torneo' : ' torneos') + (pestana === 'juego' ? ', ' + vivos + ' con partidas en vivo ahora.' : '.');
        nota.textContent = frase; if (avisar) A.decir(frase);
        if (pestana === 'fin' && t.past.nextPage) ponerMas(t.past.nextPage);
      } catch (e) { if (vale()) nota.textContent = A.mensajeDeError(e); }
    }
    function ponerMas(pagina) {
      mas.replaceChildren(el('button', { type: 'button', text: 'Cargar más torneos finalizados', onclick: async (ev) => {
        ev.target.disabled = true;
        try {
          const r = await A.pedir('/api/broadcast/top?page=' + pagina, 'json'); if (!sigue()) return;
          const nuevos = r.past.currentPageResults.map(tarjetaTorneo); lista.append(...nuevos);
          A.decir('Añadidos ' + nuevos.length + ' torneos.'); if (nuevos[0]) nuevos[0].firstChild.focus();
          if (r.past.nextPage) ponerMas(r.past.nextPage); else mas.replaceChildren();
        } catch (e) { ev.target.disabled = false; A.decir(A.mensajeDeError(e)); }
      } }));
    }
    async function buscar(q) {
      if (!q) { marcar(pestana); mostrar(true); return; }
      const p = ++pedido; lista.replaceChildren(); mas.replaceChildren(); nota.textContent = 'Buscando…';
      marcar(null);
      try {
        const r = await A.pedir('/api/broadcast/search?q=' + encodeURIComponent(q), 'json'); if (!sigue() || p !== pedido) return;
        const items = (r.currentPageResults || []).filter((x) => x && x.tour);
        lista.replaceChildren(...items.map(tarjetaTorneo));
        nota.textContent = items.length ? items.length + (items.length === 1 ? ' torneo encontrado.' : ' torneos encontrados.') : 'No hay torneos con ese nombre.';
        A.decir(nota.textContent);
      } catch (e) { nota.textContent = A.mensajeDeError(e); }
    }
    await mostrar(false);
  };

  R.torneo = async function (args, sigue) {
    A.titulo('Torneo'); A.cargando('Cargando torneo…');
    const d = await A.pedir('/api/broadcast/' + args[0], 'json'); if (!sigue()) return;
    const rondas = d.rounds || [], rid = args[1] || d.defaultRoundId || (rondas[0] && rondas[0].id);
    if (!rid) { A.poner(el('h2', { text: d.tour.name }), el('p', { class: 'nota', text: 'Este torneo todavía no tiene rondas.' })); return; }
    let rd = await A.pedir('/api/broadcast/-/-/' + rid, 'json'); if (!sigue()) return;
    const info = d.tour.info || {}, filas = [];
    for (const [k, t] of [['format', 'Formato'], ['tc', 'Ritmo'], ['location', 'Lugar'], ['players', 'Destacados']]) if (info[k]) filas.push(el('dt', { text: t }), el('dd', { text: info[k] }));
    if (d.tour.dates && d.tour.dates.length) filas.push(el('dt', { text: 'Fechas' }), el('dd', { text: d.tour.dates.map(A.soloFecha).join(' a ') }));
    const sel = el('select', { id: 'ronda', onchange: () => A.reemplazar('torneo/' + d.tour.id + '/' + sel.value) },
      rondas.map((r) => el('option', { value: r.id, text: A.nombreRonda(r.name) + (r.ongoing ? ' (en directo)' : r.finished ? '' : ' (pendiente)') })));
    sel.value = rid;
    const estado = el('p', { class: 'nota', role: 'status' }), lista = el('ul', { class: 'lista' });
    const otros = d.group && d.group.tours ? d.group.tours.filter((t) => t.id !== d.tour.id) : [];
    function pintarLista(primera) {
      const games = rd.games || [];
      estado.textContent = estadoDeRonda(rd.round)[1] + '. ' + (games.length ? games.length + ' partidas.' : 'Todavía no hay partidas.');
      if (primera) { lista.replaceChildren(...games.map((g) => tarjetaPartida(g, rid))); return; }
      for (const g of games) { const b = lista.querySelector('[data-id="' + g.id + '"]'); if (b) pintarTarjetaPartida(b, g, g.players[0] || { name: 'Blancas' }, g.players[1] || { name: 'Negras' }); else lista.append(tarjetaPartida(g, rid)); }
    }
    async function bajar() {
      const i = rondas.findIndex((r) => r.id === rid), que = await A.elegir('Descargar PGN', [
        { texto: 'Esta ronda', valor: 'ronda' }, { texto: 'El torneo hasta esta ronda', valor: 'hasta' }, { texto: 'El torneo completo', valor: 'todo' }]);
      if (!que) return;
      const rondaAct = rondas[i] || rd.round;
      A.compartir({
        titulo: 'Descargar PGN',
        nombre: N.nombreDeArchivo(d.tour.name + (que === 'ronda' ? ' ' + A.nombreRonda(rondaAct.name) : que === 'hasta' ? ' hasta ' + A.nombreRonda(rondaAct.name) : '')),
        generar: async (op) => {
          let texto;
          if (que === 'ronda') texto = await A.pedir('/api/broadcast/round/' + rid + '.pgn', 'pgn');
          else if (que === 'todo') texto = await A.pedir('/api/broadcast/' + d.tour.id + '.pgn', 'pgn');
          else {
            const partes = [];
            for (const r of rondas.slice(0, i + 1)) { partes.push((await A.pedir('/api/broadcast/round/' + r.id + '.pgn', 'pgn')).trim()); await new Promise((ok) => setTimeout(ok, 500)); }
            texto = partes.filter(Boolean).join('\n\n') + '\n';
          }
          return op.tiempos ? texto : N.quitarTiempos(texto);
        },
      });
    }
    A.poner(el('h2', { text: d.tour.name }),
      filas.length ? el('dl', { class: 'datos' }, filas) : null,
      otros.length ? el('div', { class: 'fila fija' }, el('span', { class: 'nota', text: 'Otros grupos:' }), otros.map((t) => el('button', { type: 'button', text: t.name, onclick: () => A.ir('torneo/' + t.id) }))) : null,
      el('div', { class: 'fila' }, el('div', null, el('label', { for: 'ronda', text: 'Ronda' }), sel),
        el('button', { type: 'button', text: 'Descargar PGN', style: 'align-self:end;flex:0 0 auto', onclick: bajar })),
      el('h3', { text: 'Partidas' }), estado, lista);
    pintarLista(true);
    const t = setInterval(async () => {
      if (document.hidden || !(rd.round && (rd.round.ongoing || (!rd.round.finished && rd.round.startsAt && rd.round.startsAt < Date.now() + 600000)))) return;
      try { const n = await A.pedir('/api/broadcast/-/-/' + rid, 'json'); if (sigue()) { rd = n; pintarLista(false); } } catch (e) { /* se reintenta en la próxima vuelta */ }
    }, 15000);
    return () => clearInterval(t);
  };

  // ---------- Partida retransmitida ----------
  function analisisGuardados() { return A.leer('tv.analisis', {}); }
  R.partida = async function (args, sigue) {
    const rid = args[0], gid = args[1], clave = rid + '/' + gid;
    A.titulo('Partida'); A.cargando('Cargando partida…');
    const guardado = analisisGuardados()[clave];
    let rd = null, pgn = null, sinRed = false;
    try { [rd, pgn] = await Promise.all([A.pedir('/api/broadcast/-/-/' + rid, 'json'), A.pedir('/api/study/' + rid + '/' + gid + '.pgn', 'pgn')]); }
    catch (e) { if (!guardado) throw e; sinRed = true; }
    if (!sigue()) return;
    const arbol = N.nuevoArbol();
    const L = { g: rd ? (rd.games || []).find((x) => x.id === gid) || null : null, llegada: Date.now(), tags: {}, vivo: false };
    let s = N.sincronizarOficial(arbol, sinRed ? guardado.pgn : pgn); L.tags = s.tags;
    if (guardado && !sinRed) { const g = N.leerPGN(guardado.pgn); N.fusionar(arbol, g.arbol.raiz, arbol.raiz, { mio: true }); }
    L.vivo = !sinRed && !!L.g && L.g.status === '*';
    const tituloPartida = (L.tags.White || 'Blancas') + ' – ' + (L.tags.Black || 'Negras');
    const jug = (i, c) => { const p = L.g && L.g.players && L.g.players[i]; return p ? { nombre: p.name, titulo: p.title, elo: p.rating, fed: p.fed } : { nombre: L.tags[c], titulo: L.tags[c + 'Title'], elo: L.tags[c + 'Elo'] }; };
    let relojGuardar = null;
    const cfg = {
      arbol, tags: L.tags, nodo: L.vivo ? s.ultimo : arbol.raiz, jugadores: { w: jug(0, 'White'), b: jug(1, 'Black') },
      enVivo: () => L.vivo,
      relojes(nodo) {
        const r = { w: null, b: null, corre: null };
        if (L.vivo && nodo === N.ultimoOficial(arbol) && L.g && L.g.players) {
          const turno = nodo.fen.split(' ')[1], gastado = (L.g.thinkTime || 0) + (Date.now() - L.llegada) / 1000;
          ['w', 'b'].forEach((c, i) => { const k = L.g.players[i].clock; if (k != null) r[c] = k / 100 - (c === turno && nodo.padre ? gastado : 0); });
          r.corre = nodo.padre ? turno : null; return r;
        }
        for (let n = nodo; n.padre && (r.w == null || r.b == null); n = n.padre) if (n.clk != null && r[n.color] == null) r[n.color] = n.clk;
        return r.w == null && r.b == null ? null : r;
      },
      alEditar() {
        clearTimeout(relojGuardar);
        relojGuardar = setTimeout(() => {
          const todos = analisisGuardados();
          todos[clave] = { titulo: tituloPartida, torneo: (rd && rd.tour && rd.tour.name) || (guardado && guardado.torneo) || '', fecha: Date.now(), pgn: N.escribirPGN(arbol, L.tags, { analisis: true, tiempos: true }) };
          if (!A.guardar('tv.analisis', todos)) A.decir('No queda sitio en el dispositivo para guardar este análisis.');
        }, 600);
      },
      compartir() {
        A.compartir({ titulo: 'Compartir PGN', conAnalisis: true, nombre: N.nombreDeArchivo(tituloPartida),
          generar: async (op) => N.escribirPGN(arbol, L.tags, op) });
      },
    };
    const v = A.visor(cfg);
    A.poner(sinRed ? el('p', { class: 'nota', role: 'status', text: 'Sin conexión: se muestra lo que tenías guardado de esta partida.' }) : null,
      el('h2', { class: 'soloLector', text: tituloPartida + (L.vivo ? ', en directo' : '') }), v.raiz);
    A.titulo(tituloPartida);
    A.decir(L.vivo ? 'Partida en juego. ' + (s.ultimo.padre ? 'Última jugada: ' + N.decirTurno(s.ultimo) + ', ' + N.decirJugada(s.ultimo, aj.fonetico) + '.' : 'Todavía no hay jugadas.')
      : 'Partida terminada, ' + A.resultadoDicho(L.tags.Result) + '. Posición inicial.');

    let ocupado = false;
    const sondeo = setInterval(async () => {
      if (!L.vivo || ocupado || document.hidden) return;
      ocupado = true;
      try {
        const n = await A.pedir('/api/broadcast/-/-/' + rid, 'json'); if (!sigue()) return;
        const g2 = (n.games || []).find((x) => x.id === gid); if (!g2) return;
        const cambio = !L.g || g2.fen !== L.g.fen || g2.lastMove !== L.g.lastMove || g2.status !== L.g.status;
        L.g = g2; L.llegada = Date.now();
        if (cambio) {
          const texto = await A.pedir('/api/study/' + rid + '/' + gid + '.pgn', 'pgn'); if (!sigue()) return;
          const estabaAlFinal = v.P.nodo === N.ultimoOficial(arbol);
          s = N.sincronizarOficial(arbol, texto); Object.assign(L.tags, s.tags);
          v.reconstruir();
          if (s.nuevas.length) {
            if (aj.irReal || estabaAlFinal) v.irA(s.ultimo, { adelante: true, prefijo: 'Jugada nueva: ' });
            else { if (aj.sonido) window.Sonido.pieza('jugada'); A.decir('Jugada nueva en la partida: ' + N.decirTurno(s.ultimo) + ', ' + N.decirJugada(s.ultimo, aj.fonetico) + '.'); }
          }
          if (g2.status !== '*') { L.vivo = false; L.tags.Result = g2.status.replace('½-½', '1/2-1/2'); setTimeout(() => A.decir('Partida terminada: ' + A.resultadoDicho(g2.status) + '.'), 2500); }
          v.pintar();
        }
      } catch (e) { /* se reintenta en la próxima vuelta */ } finally { ocupado = false; }
    }, 5000);
    return () => { clearInterval(sondeo); clearTimeout(relojGuardar); v.destruir(); };
  };

  R.analisis = async function () {
    A.titulo('Mis análisis');
    const pintar = () => {
      const todos = analisisGuardados(), claves = Object.keys(todos).sort((a, b) => todos[b].fecha - todos[a].fecha);
      A.poner(el('p', { class: 'nota', text: claves.length ? 'Partidas de torneos en las que has movido variantes o escrito comentarios. Se guardan solas en este dispositivo.' : 'Aquí aparecerán las partidas de torneos en las que muevas variantes o escribas comentarios.' }),
        el('ul', { class: 'lista' }, claves.map((k) => el('li', { class: 'conAcciones' },
          el('button', { type: 'button', class: 'tarjeta', onclick: () => A.ir('partida/' + k) }, el('strong', { text: todos[k].titulo }), el('span', { class: 'sub', text: [todos[k].torneo, A.soloFecha(todos[k].fecha)].filter(Boolean).join(' · ') })),
          el('button', { type: 'button', class: 'peligro', text: 'Borrar', 'aria-label': 'Borrar el análisis de ' + todos[k].titulo, onclick: async () => {
            if (!(await A.confirmar('Borrar análisis', 'Se borra tu análisis de ' + todos[k].titulo + '.', 'Borrar'))) return;
            const t = analisisGuardados(); delete t[k]; A.guardar('tv.analisis', t); pintar(); A.decir('Borrado.');
          } })))));
    };
    pintar();
  };

  // ---------- Reloj de ajedrez ----------
  const RITMOS = [['1 + 0', 1, 0], ['3 + 0', 3, 0], ['3 + 2', 3, 2], ['5 + 0', 5, 0], ['5 + 3', 5, 3], ['10 + 0', 10, 0], ['10 + 5', 10, 5], ['15 + 5', 15, 5], ['15 + 10', 15, 10],
    ['30 + 30', 30, 30], ['90 + 30', 90, 30], ['90 minutos para 40 jugadas, más 30 minutos, con 30 segundos por jugada', 90, 30, 40, 30]];
  let bloqueo = null;
  async function pantallaDespierta(si) {
    try { if (si && navigator.wakeLock) bloqueo = await navigator.wakeLock.request('screen'); else if (!si && bloqueo) { await bloqueo.release(); bloqueo = null; } } catch (e) { /* sin bloqueo de pantalla */ }
  }
  function caraDeReloj(ms) { const s = ms / 1000; return s < 10 && s > 0 ? s.toFixed(1).replace('.', ',') : A.reloj(Math.ceil(s)); }

  R.reloj = async function () {
    A.titulo('Reloj de ajedrez');
    let cfg = A.leer('tv.reloj', { i: 4, min: 5, inc: 3, jug: 0, mas: 0 }), tic = null;
    function configurar() {
      clearInterval(tic); pantallaDespierta(false);
      const sel = el('select', { id: 'ritmo' }, RITMOS.map((r, i) => el('option', { value: i, text: r[0] })), el('option', { value: -1, text: 'Personalizado' }));
      sel.value = cfg.i;
      const num = (id, t, v, max) => el('div', { class: 'ajuste' }, el('label', { for: id, text: t }), el('input', { id, type: 'number', inputmode: 'numeric', min: 0, max, value: v }));
      const propio = el('div', { class: 'bloque', hidden: cfg.i !== -1 }, num('rMin', 'Minutos por jugador', cfg.min, 600), num('rInc', 'Segundos añadidos por jugada', cfg.inc, 180),
        num('rJug', 'Jugadas del primer control (0 si no hay)', cfg.jug, 200), num('rMas', 'Minutos añadidos tras ese control', cfg.mas, 600));
      sel.addEventListener('change', () => { propio.hidden = sel.value !== '-1'; });
      A.poner(el('div', null, el('label', { for: 'ritmo', text: 'Ritmo de juego' }), sel), propio,
        el('button', { type: 'button', class: 'destacado', text: 'Preparar el reloj', onclick: () => {
          const i = +sel.value, v = (id) => Math.max(0, +A.$('#' + id).value || 0);
          cfg = i === -1 ? { i, min: Math.max(v('rMin'), 0.1), inc: v('rInc'), jug: v('rJug'), mas: v('rMas') } : { i, min: RITMOS[i][1], inc: RITMOS[i][2], jug: RITMOS[i][3] || 0, mas: RITMOS[i][4] || 0 };
          A.guardar('tv.reloj', cfg); jugar();
        } }),
        el('p', { class: 'nota', text: 'El reloj no habla: suena una vez al empezar y otra cuando a alguien se le acaba el tiempo. Para saber el tiempo, toca cada reloj con el lector de pantalla.' }));
    }
    function jugar() {
      const t = { w: cfg.min * 60000, b: cfg.min * 60000 }, mov = { w: 0, b: 0 };
      let turno = null, pausa = false, caido = null, antes = 0;
      const cara = (c) => el('button', { type: 'button', class: 'cara' + (c === 'b' ? ' arriba' : ''), onclick: () => pulsar(c) });
      const cw = cara('w'), cb = cara('b');
      const bPausa = el('button', { type: 'button', text: 'Pausa', disabled: true, onclick: () => { pausa = !pausa; antes = performance.now(); bPausa.textContent = pausa ? 'Reanudar' : 'Pausa'; pintar(); A.decir(pausa ? 'Reloj en pausa.' : 'Reloj en marcha.'); } });
      A.poner(el('div', { class: 'relojes' }, cb, el('div', { class: 'fila' }, bPausa,
        el('button', { type: 'button', text: 'Reiniciar', onclick: jugar }), el('button', { type: 'button', text: 'Cambiar ritmo', onclick: configurar })), cw));
      function pintar() {
        for (const [c, b, nombre] of [['w', cw, 'Blancas'], ['b', cb, 'Negras']]) {
          b.replaceChildren(el('span', null, caraDeReloj(t[c]), el('small', { text: nombre })));
          b.classList.toggle('turno', turno === c && !pausa && !caido); b.classList.toggle('caida', caido === c);
          b.setAttribute('aria-label', 'Reloj de las ' + nombre.toLowerCase() + ': ' + A.relojDicho(t[c] / 1000) +
            (caido === c ? '. Tiempo agotado.' : turno === c ? (pausa ? ', en pausa.' : ', en marcha. Toca al terminar la jugada.') : turno ? '.' : '. Toca cualquiera de los dos relojes para empezar; corren las blancas.'));
        }
      }
      function pulsar(c) {
        if (caido || pausa) return;
        if (!turno) { turno = 'w'; antes = performance.now(); bPausa.disabled = false; window.Sonido.inicio(); pantallaDespierta(true); pintar(); return; }
        if (c !== turno) return;
        t[c] += cfg.inc * 1000; mov[c]++;
        if (cfg.jug && mov[c] === cfg.jug) t[c] += cfg.mas * 60000;
        turno = c === 'w' ? 'b' : 'w'; antes = performance.now(); pintar();
      }
      clearInterval(tic);
      tic = setInterval(() => {
        if (!turno || pausa || caido) return;
        const ahora = performance.now(); t[turno] -= ahora - antes; antes = ahora;
        if (t[turno] <= 0) { t[turno] = 0; caido = turno; window.Sonido.bandera(); bPausa.disabled = true; pantallaDespierta(false); }
        pintar();
      }, 100);
      pintar(); cw.focus();
    }
    configurar();
    return () => { clearInterval(tic); pantallaDespierta(false); };
  };

  // ---------- Cronómetro de posiciones ----------
  R.crono = async function () {
    A.titulo('Cronómetro de posiciones');
    let total = A.leer('tv.crono', 5) * 60000, queda = total, corre = false, antes = 0, dichos = new Set();
    const cara = el('p', { class: 'granTiempo', 'aria-hidden': 'true' });
    const bLeer = el('button', { type: 'button', text: 'Decir el tiempo que queda', onclick: () => A.decir('Quedan ' + A.relojDicho(Math.ceil(queda / 1000)) + '.') });
    const bIr = el('button', { type: 'button', class: 'destacado', text: 'Empezar', onclick: () => {
      if (queda <= 0) return;
      corre = !corre; antes = performance.now(); pantallaDespierta(corre);
      if (corre && queda === total) window.Sonido.inicio();
      pintar(); A.decir(corre ? 'En marcha: ' + A.relojDicho(Math.ceil(queda / 1000)) + '.' : 'En pausa.');
    } });
    function poner(min) { total = min * 60000; queda = total; corre = false; dichos = new Set(); A.guardar('tv.crono', min); pantallaDespierta(false); pintar(); A.decir('Cronómetro en ' + A.relojDicho(min * 60) + '.'); }
    function pintar() { cara.textContent = A.reloj(Math.ceil(queda / 1000)); bIr.textContent = corre ? 'Pausa' : queda < total && queda > 0 ? 'Seguir' : 'Empezar'; bIr.disabled = queda <= 0; }
    const propio = el('input', { id: 'cMin', type: 'number', inputmode: 'numeric', min: 1, max: 600, value: Math.round(total / 60000) });
    A.poner(cara, el('div', { class: 'fila' }, bIr, el('button', { type: 'button', text: 'Reiniciar', onclick: () => poner(total / 60000) })), bLeer,
      el('h2', { text: 'Tiempo' }), el('div', { class: 'pestanas', role: 'group', 'aria-label': 'Minutos' }, [1, 3, 5, 10, 15, 20, 30].map((m) => el('button', { type: 'button', text: m + ' min', 'aria-label': m + (m === 1 ? ' minuto' : ' minutos'), onclick: () => poner(m) }))),
      el('form', { class: 'ajuste', onsubmit: (e) => { e.preventDefault(); const m = +propio.value; if (m > 0) poner(m); } }, el('label', { for: 'cMin', text: 'Otros minutos' }), propio, el('button', { type: 'submit', text: 'Poner' })),
      el('p', { class: 'nota', text: 'Avisa a mitad del tiempo, cuando queda un minuto, 30 segundos y 10 segundos, y suena al terminar.' }));
    pintar();
    const tic = setInterval(() => {
      if (!corre) return;
      const ahora = performance.now(); queda -= ahora - antes; antes = ahora;
      const s = queda / 1000, avisos = [[total / 2000, 'Mitad del tiempo.'], [60, 'Queda un minuto.'], [30, 'Quedan 30 segundos.'], [10, 'Quedan 10 segundos.']];
      for (const [limite, texto] of avisos) if (limite < total / 1000 && s <= limite && !dichos.has(texto)) { dichos.add(texto); if (s > limite - 3) A.decir(texto); }
      if (queda <= 0) { queda = 0; corre = false; window.Sonido.fin(); pantallaDespierta(false); A.decir('Tiempo.'); }
      pintar();
    }, 200);
    return () => { clearInterval(tic); pantallaDespierta(false); };
  };

  // ---------- Ajustes generales ----------
  // Un apartado por pantalla. Dos clases de ajuste: de activar y desactivar (un toque lo cambia)
  // y de elegir una opción entre varias (se entra y se marca una; las demás quedan sin marcar).
  const TABLEROS = { madera: ['#C9A06A', '#66422A'], azul: ['#8EA4BD', '#274F80'], verde: ['#EEEED2', '#769656'], gris: ['#DADADA', '#6E6E6E'] };
  const APARTADOS = [
    ['tablero', 'Tablero', [
      { k: 'tablero', t: 'Tipo de tablero', ops: [['madera', 'Madera'], ['azul', 'Azul de medianoche'], ['verde', 'Verde clásico'], ['gris', 'Gris']] },
      { k: 'tamTab', t: 'Tamaño del tablero', ops: [['max', 'Máximo'], ['grande', 'Grande'], ['mediano', 'Mediano'], ['pequeno', 'Pequeño']] },
      { k: 'coords', t: 'Letras y números en el borde del tablero' },
      { k: 'sonido', t: 'Sonido de la pieza al caer' }]],
    ['lectura', 'Lectura', [
      { k: 'fonetico', t: 'Lenguaje con el que se lee la jugada', ops: [[false, 'Lenguaje normal'], [true, 'Lenguaje fonético']] },
      { k: 'leerComentarios', t: 'Leer los comentarios al pasar las jugadas' }]],
    ['motor', 'Motor', [
      { k: 'lineas', t: 'Jugadas que muestra el motor', ops: [[1, 'Una jugada'], [2, 'Dos jugadas'], [3, 'Tres jugadas'], [4, 'Cuatro jugadas']] },
      { k: 'hash', t: 'Memoria del motor', ops: [[16, '16 megas'], [32, '32 megas'], [64, '64 megas']] },
      { k: 'flechas', t: 'Flecha verde para la primera jugada del motor y amarilla para la segunda' }],
    'El motor es Stockfish 17.1. Se activa con el botón Motor de cada partida y siempre empieza desactivado. No tiene tope de profundidad: cuanto más tiempo lo dejes en una posición, más profundiza.'],
    ['preferencias', 'Preferencias', [
      { k: 'tema', t: 'Fondo de la aplicación', ops: [['oscuro', 'Oscuro'], ['claro', 'Claro']] },
      { k: 'pais', t: 'País de preferencia', ops: [['', 'Ninguno']].concat(PAISES.map((p) => [p[0], p[1]])) },
      { k: 'velRepro', t: 'Velocidad de reproducción', ops: [[1, 'Una jugada cada segundo'], [2, 'Una jugada cada 2 segundos'], [3, 'Una jugada cada 3 segundos'], [5, 'Una jugada cada 5 segundos'], [8, 'Una jugada cada 8 segundos']] },
      { k: 'irReal', t: 'En directo, ir a la posición real cuando llega una jugada' }]],
    ['compartir', 'Compartir', [
      { k: 'compPreguntar', t: 'Preguntar cada vez con qué se comparte' },
      { k: 'compAnalisis', t: 'Compartir con mis análisis' },
      { k: 'compTiempos', t: 'Compartir con los tiempos del reloj' }]],
  ];
  const nombreDeOpcion = (a) => { const o = a.ops.find((x) => x[0] === aj[a.k]); return o ? o[1] : ''; };
  let ultimoAjuste = '';

  R.ajustes = async function (args) {
    const ap = APARTADOS.find((x) => x[0] === args[0]);
    if (!ap) {
      A.titulo('Ajustes generales');
      const filas = APARTADOS.map(([clave, nombre, lista]) => el('li', null, el('button', { type: 'button', class: 'tarjeta', 'data-k': clave, 'aria-label': 'Ajustes de ' + nombre.toLowerCase(), onclick: () => { ultimoAjuste = clave; A.ir('ajustes/' + clave); } },
        el('strong', { text: nombre }), el('span', { class: 'sub', 'aria-hidden': 'true', text: lista.map((x) => x.t.split(/[:,]/)[0]).join(' · ') }))));
      A.poner(el('ul', { class: 'lista' }, filas));
      A.foco = A.vista.querySelector('[data-k="' + ultimoAjuste + '"]');
      return;
    }
    const [clave, nombre, lista, nota] = ap, a = lista.find((x) => x.k === args[1] && x.ops);
    if (!a) {
      A.titulo('Ajustes de ' + nombre.toLowerCase());
      const filas = lista.map((x) => {
        const b = el('button', { type: 'button', class: 'tarjeta ajusteFila', 'data-k': x.k });
        const pintar = () => {
          if (x.ops) { b.replaceChildren(el('strong', { text: x.t }), el('span', { class: 'valor', text: nombreDeOpcion(x) })); b.setAttribute('aria-label', x.t + ': ' + nombreDeOpcion(x)); }
          else { b.replaceChildren(el('strong', { text: x.t }), el('span', { class: 'valor' + (aj[x.k] ? ' si' : ''), text: aj[x.k] ? 'Activado' : 'Desactivado' })); b.setAttribute('aria-label', A.conEstado(x.t, aj[x.k])); }
        };
        b.addEventListener('click', () => {
          ultimoAjuste = x.k;
          if (x.ops) { A.ir('ajustes/' + clave + '/' + x.k); return; }
          A.ponerAjuste(x.k, !aj[x.k]); pintar(); A.decir(aj[x.k] ? 'Activado.' : 'Desactivado.');
        });
        pintar(); return el('li', null, b);
      });
      A.poner(nota ? el('p', { class: 'nota', text: nota }) : null, el('ul', { class: 'lista' }, filas));
      A.foco = A.vista.querySelector('[data-k="' + ultimoAjuste + '"]');
      return;
    }
    // Lista de opciones: una sola queda marcada.
    A.titulo(a.t);
    const botones = a.ops.map(([v, n]) => {
      const col = a.k === 'tablero' ? TABLEROS[v] : null;
      return el('button', { type: 'button', class: 'tarjeta opcionFila', onclick: () => {
        if (aj[a.k] === v) return;
        A.ponerAjuste(a.k, v); pintar(); A.decir(A.conMarca(n, true) + '.');
      } }, col ? el('span', { class: 'm', 'aria-hidden': 'true', style: '--a:' + col[0] + ';--b:' + col[1] }) : null, el('strong', { text: n }), el('span', { class: 'marca', 'aria-hidden': 'true', text: '✓' }));
    });
    function pintar() { a.ops.forEach(([v, n], i) => { const si = aj[a.k] === v; botones[i].classList.toggle('activo', si); botones[i].setAttribute('aria-label', A.conMarca(n, si)); }); }
    pintar();
    A.poner(a.k === 'tamTab' ? el('p', { class: 'nota', text: 'Máximo ocupa todo el ancho de la pantalla. Los demás tamaños dejan más sitio a las jugadas.' }) : null,
      el('ul', { class: 'lista' }, botones.map((b) => el('li', null, b))));
    A.foco = botones[a.ops.findIndex((x) => x[0] === aj[a.k])] || null;
  };

  // ---------- Páginas de texto ----------
  let contenido = null;
  async function cargarContenido() { if (!contenido) { try { contenido = await (await fetch('contenido.json', { cache: 'no-cache' })).json(); } catch (e) { contenido = {}; } } return contenido; }
  // La sección de clases solo aparece en el menú cuando tiene contenido.
  function hayClases(c) { return !!(c && c.clases && c.clases.profesores && c.clases.profesores.length); }
  cargarContenido().then((c) => { const e = A.$('#enlaceClases'); if (e) e.hidden = !hayClases(c); });
  R.novedades = async function (args, sigue) {
    A.titulo('Novedades'); const c = await cargarContenido(); if (!sigue()) return;
    const n = c.novedades || [];
    A.poner(n.length ? n.map((x) => el('article', { class: 'bloque' }, el('h2', { text: x.titulo }), el('p', { class: 'nota', text: x.fecha ? A.soloFecha(Date.parse(x.fecha)) : '' }), el('p', { text: x.texto }))) : el('p', { class: 'nota', text: 'Todavía no hay novedades.' }));
  };
  R.clases = async function (args, sigue) {
    A.titulo('Clases'); const c = await cargarContenido(); if (!sigue()) return;
    if (!hayClases(c)) { A.reemplazar(''); return; }
    const k = c.clases || {};
    A.poner(el('p', { text: k.texto || 'Esta sección está en preparación.' }),
      (k.profesores || []).map((p) => el('article', { class: 'bloque' }, el('h2', { text: p.nombre }), p.texto ? el('p', { text: p.texto }) : null,
        p.enlace && /^https:\/\//.test(p.enlace) ? el('a', { href: p.enlace, target: '_blank', rel: 'noopener', text: p.textoEnlace || 'Más información' }) : null)));
  };
  R.acerca = async function (args, sigue) {
    A.titulo('Acerca de'); const c = await cargarContenido(); if (!sigue()) return;
    const d = c.desarrollador || {};
    A.poner(
      el('section', { class: 'bloque' }, el('h2', { text: 'Torneos en vivo' }), el('p', { text: 'Aplicación gratuita para seguir torneos de ajedrez, pensada para usarse con lector de pantalla y también sin él.' }),
        d.correo ? el('p', null, 'Desarrollador. Contacto: ', el('a', { href: 'mailto:' + d.correo, text: d.correo })) : null,
        d.apoyo && /^https:\/\//.test(d.apoyo) ? el('p', null, el('a', { href: d.apoyo, target: '_blank', rel: 'noopener', text: 'Apoyar el proyecto' })) : null),
      el('section', { class: 'bloque' }, el('h2', { text: 'Datos y licencias' }),
        el('p', { text: 'Las retransmisiones vienen de Lichess, que publica sus datos de forma abierta.' }),
        el('p', null, 'El motor de análisis es Stockfish, software libre con licencia GPL versión 3. Su código fuente está en ', el('a', { href: 'https://github.com/nmrugg/stockfish.js', target: '_blank', rel: 'noopener', text: 'github.com/nmrugg/stockfish.js' }), '.'),
        el('p', { text: 'Las reglas del juego usan chess.js, de Jeff Hlywa, con licencia BSD. Las piezas son el juego «cburnett», de Colin M. L. Burnett, con licencia libre.' })));
  };
})();

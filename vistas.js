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
  const enVivo = (t) => !!(t.round && t.round.ongoing);
  // ---------- Filtros de la búsqueda de torneos ----------
  const FILTROS = [
    ['estado', 'Estado', [['', 'Todos'], ['juego', 'En juego'], ['fin', 'Finalizados'], ['prox', 'Próximos']]],
    ['tipo', 'Tipo', [['', 'Todos'], ['individual', 'Individual'], ['equipos', 'Por equipos']]],
    ['ritmo', 'Ritmo', [['', 'Todos'], ['standard', 'Clásicas'], ['rapid', 'Rápidas'], ['blitz', 'Blitz']]]];
  const filtros = (() => { try { return Object.assign({ estado: '', tipo: '', ritmo: '' }, JSON.parse(localStorage.getItem('tv.filtrosTorneos') || '{}')); } catch (e) { return { estado: '', tipo: '', ritmo: '' }; } })();
  const guardarFiltros = () => { try { localStorage.setItem('tv.filtrosTorneos', JSON.stringify(filtros)); } catch (e) { /* solo para esta vez */ } };
  const resumenFiltros = () => FILTROS.filter(([k]) => filtros[k]).map(([k, , ops]) => ops.find((o) => o[0] === filtros[k])[1].toLowerCase()).join(', ');
  const DIA = 86400000;
  /** 'juego', 'prox' o 'fin', por las fechas del torneo y su ronda. */
  function estadoDeTorneo(t) {
    const d = t.tour.dates || [], ini = d[0], fin = d[1] || d[0], ahora = Date.now(), r = t.round;
    if (enVivo(t)) return 'juego';
    if (ini && ini > ahora) return 'prox';
    if (fin && fin + DIA < ahora) return 'fin';
    if (ini) return 'juego';
    if (r && r.finished) return 'fin';
    if (r && r.startsAt && r.startsAt > ahora) return 'prox';
    return 'juego';
  }
  /** Los ritmos del torneo: el de la FIDE si lo pone el organizador; si no, lo que diga el texto («Rapid & Blitz» son dos). */
  function ritmosDe(t) {
    const info = t.tour.info || {}, f = info.fideTC, txt = String(info.tc || '').toLowerCase(), r = [];
    if (f) r.push(f);
    if (/classic|standard|cl[aá]sic/.test(txt)) r.push('standard');
    if (/rapid|r[aá]pid/.test(txt)) r.push('rapid');
    if (/blitz/.test(txt)) r.push('blitz');
    return r;
  }
  function pasaFiltros(t) {
    if (filtros.estado && estadoDeTorneo(t) !== filtros.estado) return false;
    if (filtros.tipo && (t.tour.teamTable ? 'equipos' : 'individual') !== filtros.tipo) return false;
    if (filtros.ritmo && !ritmosDe(t).includes(filtros.ritmo)) return false;
    return true;
  }
  function ordenarBusqueda(l) {
    const ini = (t) => (t.tour.dates && t.tour.dates[0]) || (t.round && t.round.startsAt) || t.tour.createdAt || 0;
    const grupo = (t) => { const e = estadoDeTorneo(t); return e === 'juego' ? (enVivo(t) ? 0 : 1) : e === 'prox' ? 2 : 3; };
    return l.slice().sort((a, b) => grupo(a) - grupo(b) || (grupo(a) === 2 ? ini(a) - ini(b) : ini(b) - ini(a)));
  }
  /**
   * Torneos en juego: los que tienen partidas en vivo ahora, siempre arriba. Dentro de cada grupo se respeta el orden de importancia
   * que da Lichess (el de los torneos más fuertes primero) y, pasados los dos primeros, suben los del país de preferencia.
   */
  function ordenEnJuego(lista) {
    const vivos = lista.filter(enVivo), resto = lista.filter((t) => !enVivo(t));
    if (!vivos.length) return conPrioridad(resto, torneoDelPais);
    return conPrioridad(vivos, torneoDelPais).concat(aj.pais ? resto.filter(torneoDelPais).concat(resto.filter((t) => !torneoDelPais(t))) : resto);
  }
  function torneoDelPais(t) {
    const p = PAISES.find((x) => x[0] === aj.pais), lugar = ((t.tour.info && t.tour.info.location) || '').toLowerCase();
    return !!p && p[2].split('|').some((n) => lugar.includes(n));
  }

  /** Los que aún no han empezado, el más cercano primero. */
  function proximos(lista) {
    const ini = (t) => (t.tour.dates && t.tour.dates[0]) || (t.round && t.round.startsAt) || Infinity;
    return lista.filter((t) => estadoDeTorneo(t) === 'prox').sort((a, b) => ini(a) - ini(b) || 0);
  }
  // Lichess solo da cinco páginas de torneos terminados, aunque siga anunciando una más: pedir la sexta da error (V86).
  const paginaSiguiente = (past) => (past && past.nextPage && past.nextPage <= 5 ? past.nextPage : null);

  // ---------- Torneos ----------
  let top = null, topHora = 0, pestana = 'juego';
  // Lo último que se abrió, para caer encima de ello al volver atrás, y los nombres ya vistos, para decirlos sin esperar a la red.
  let ultimoTorneo = null, ultimaPartida = null, ultimoConjunto = ''; const nombresDeTorneo = new Map();
  const tarjetasDe = (t) => (t ? (t.active || []).concat((t.past && t.past.currentPageResults) || []) : []);
  // Los grupos de cada torneo y a qué torneo pertenece cada ronda, según se van viendo (V105): si Lichess no da la ficha de otro grupo, con esto se sabe cómo se llama y cuáles son sus hermanos.
  const gruposVistos = new Map(), rondasSabidas = new Map();
  function recordarGrupo(g) {
    if (!g || !Array.isArray(g.tours) || g.tours.length < 2) return;
    for (const t of g.tours) { const v = gruposVistos.get(t.id); if (v && v.tours.length > g.tours.length) continue; gruposVistos.delete(t.id); gruposVistos.set(t.id, g); if (gruposVistos.size > 800) gruposVistos.delete(gruposVistos.keys().next().value); }
  }
  function recordarTorneo(d) {
    if (!d || !d.tour) return; recordarGrupo(d.group);
    for (const r of d.rounds || []) { rondasSabidas.delete(r.id); rondasSabidas.set(r.id, { tour: d.tour, round: r }); if (rondasSabidas.size > 2000) rondasSabidas.delete(rondasSabidas.keys().next().value); }
  }
  async function cargarTop() {
    if (top && Date.now() - topHora < 30000) return top;
    top = await A.pedirReciente('/api/broadcast/top', 'json', 30000); topHora = A.deAntes(top) ? 0 : Date.now(); for (const t of tarjetasDe(top)) recordarGrupo(t.group); return top;
  }
  function estadoDeRonda(r) {
    if (!r) return ['', ''];
    const n = A.nombreRonda(r.name);
    if (r.ongoing) return ['Partidas en vivo', n + ', con partidas en vivo'];
    if (r.finished) return ['', n + ', terminada'];
    if (r.startsAt && r.startsAt > Date.now()) return ['', n + ', empieza el ' + A.fechaYHora(r.startsAt)];
    return ['', n + ', pendiente de empezar'];
  }
  const torneosVistos = new Map();
  // ---------- Grupos y ronda que se abre (V97; Daniel, 26/12/2026) ----------
  /** «Mesas» en lugar de «Boards» en los nombres que manda Lichess. */
  function nombreTorneo(n) {
    return String(n || '').replace(/\bBoards?\s+(\d+)\s*[-–—]\s*(\d+)/gi, 'Mesas $1 a $2').replace(/\bBoards?\s+(\d+)\s*\+/gi, 'Mesas $1 en adelante').replace(/\bBoards\b/gi, 'Mesas').replace(/\bBoard(?=\s+\d)/gi, 'Mesa');
  }
  const MODALIDADES = [['Rápidas', 'rapid|r[aá]pidas?'], ['Blitz', 'blitz'], ['Clásicas', 'classical|standard|cl[aá]sicas?']];
  /** El nombre de un grupo por partes. En el Mundial son «Rapid | Open | Boards 1-30», «Blitz | Stage 1 | Women»… Lo que no se reconoce queda como lo manda Lichess. */
  function partesDeGrupo(nombre) {
    // «Rapid & Blitz» junto no es una modalidad: son las dos.
    let n = nombreTorneo(nombre); const solo = n.replace(/rapid\s*(&|and|y|\+|\/)\s*blitz/gi, ''), hay = MODALIDADES.filter(([, r]) => new RegExp('(^|[^\\p{L}])(' + r + ')(?![\\p{L}])', 'iu').test(solo));
    const sola = MODALIDADES.find(([, r]) => n.split('|').some((x) => new RegExp('^\\s*(' + r + ')\\s*$', 'i').test(x)));
    const m = sola || (hay.length === 1 && solo === n ? hay[0] : null); let fase = '';
    if (sola) n = n.split('|').filter((x) => !new RegExp('^\\s*(' + sola[1] + ')\\s*$', 'i').test(x)).join('|');
    else if (m) n = n.replace(new RegExp('(^|[^\\p{L}])(' + m[1] + ')(?![\\p{L}])', 'iu'), '$1');
    let ps = n.split('|').map((x) => x.replace(/^[\s:,·–—-]+|[\s:,·–—-]+$/g, '')).filter(Boolean);
    ps = ps.filter((x) => { const f = /^(?:stage|phase)\s+(\d+)$/i.exec(x); if (f) fase = 'Fase ' + f[1]; return !f; }).map((x) => (/^women$/i.test(x) ? 'Femenino' : x));
    // «Open | Mesas 1 a 30»: con las mesas basta.
    if (ps.some((x) => /^Mesas/.test(x))) ps = ps.filter((x) => !/^open$/i.test(x));
    return { mod: m ? m[0] : '', fase, etiqueta: ps.join(' · ') || fase || (m ? m[0] : nombreTorneo(nombre)) };
  }
  /** Una partida sin los nombres de los jugadores (la ronda está anunciada, pero sin emparejar) no se enseña. */
  const conNombre = (j) => !!(j && j.name && !/^[\s?.–-]*$/.test(j.name));
  function conNombres(g) { const p = g.players || [], a = conNombre(p[0]), b = conNombre(p[1]); return a && b ? true : (a || b) && !!g.lastMove; }
  /** Por orden: las rondas en juego (la última primero) y después las terminadas (la última primero). Las que no han empezado no están. */
  const rondasConJuego = (rs) => rs.filter((r) => r.ongoing).reverse().concat(rs.filter((r) => r.finished && !r.ongoing).reverse());
  const rondaViva = (rs) => rs.filter((r) => r.ongoing).pop() || null;
  /** La ronda que casi seguro se va a abrir, por lo que dice la lista de torneos: se pide a la vez que el torneo, para no esperar dos veces. */
  function pistaDeRonda(id) { const t = torneosVistos.get(id), l = t ? [t.round, t.roundToLink].filter(Boolean) : [], r = l.find((x) => x.ongoing) || l.find((x) => x.finished); return r ? r.id : null; }
  // Los grupos de los que ya se sabe que han empezado: eso no cambia, y se recuerda mientras la aplicación está abierta.
  const empezados = new Set();
  const apuntarEmpezado = (id, rs) => { if ((rs || []).some((r) => r.ongoing || r.finished)) empezados.add(id); };
  /**
   * Los grupos de un torneo repartidos por modalidades: arriba, la que se juega; las demás, cada una en un botón con su estado.
   * Se juega la que tiene partidas en vivo; entre rondas, la última que ha empezado (así el Blitz no sube hasta que empieza de verdad). Sin modalidades en los nombres, todos arriba.
   */
  function repartirGrupos(tours, id, rondas) {
    const gs = tours.map((t) => Object.assign({ t }, partesDeGrupo(t.name))), mods = [];
    for (const g of gs) if (g.mod) { let m = mods.find((x) => x.mod === g.mod); if (!m) mods.push(m = { mod: g.mod, gs: [] }); m.gs.push(g); }
    if (mods.length < 2) return { arriba: gs, otras: [], mods: mods.length };
    const viva = (g) => (g.t.id === id ? rondas.some((r) => r.ongoing) : !!g.t.live), queda = (g) => (g.t.id === id && rondas.length ? rondas.some((r) => !r.finished) || !!g.t.active : g.t.active !== false);
    const mia = mods.findIndex((m) => m.gs.some((g) => g.t.id === id));
    mods.forEach((m, i) => {
      m.viva = m.gs.some(viva); m.queda = m.gs.some(queda); m.empezada = m.viva || m.gs.some((g) => empezados.has(g.t.id));
      // Mientras no se sabe seguro: si no le queda nada y va antes de la que se está mirando, es que ya se jugó.
      if (!m.empezada && !m.queda && i < mia) m.empezada = true;
    });
    const vivas = mods.filter((m) => m.viva), suya = mods.filter((m) => m.empezada && m.queda).pop() || mods.filter((m) => m.empezada).pop() || mods[0];
    const ahora = vivas.length ? vivas : [suya];
    return { arriba: gs.filter((g) => !g.mod || ahora.some((m) => m.mod === g.mod)), mods: ahora.length + (gs.some((g) => !g.mod) ? 1 : 0),
      otras: mods.filter((m) => !ahora.includes(m)).map((m) => ({ mod: m.mod, gs: m.gs, estado: !m.empezada ? 'aún sin empezar' : m.queda ? 'en curso' : 'finalizado' })), dudosas: mods.filter((m) => !m.viva && !m.gs.some((g) => empezados.has(g.t.id))) };
  }
  function tarjetaTorneo(t) {
    // Cada torneo que sale en una lista se recuerda: si Lichess no da su ficha, con esto se puede abrir (V87).
    recordarGrupo(t.group); torneosVistos.delete(t.tour.id); torneosVistos.set(t.tour.id, t); if (torneosVistos.size > 400) torneosVistos.delete(torneosVistos.keys().next().value);
    const [insignia, frase] = estadoDeRonda(t.round), nombre = nombreTorneo(t.tour.name);
    const info = t.tour.info || {}, detalle = [info.location, info.tc].filter(Boolean).join(' · ');
    return el('li', null, el('button', {
      type: 'button', class: 'tarjeta' + (insignia ? ' viva' : ''), 'data-t': t.tour.id,
      onclick: () => { ultimoTorneo = t.tour.id; nombresDeTorneo.set(t.tour.id, nombre); A.ir('torneo/' + t.tour.id); },
      'aria-label': nombre + '. ' + frase + (detalle ? '. ' + detalle : ''),
    }, insignia ? el('span', { class: 'insignia', text: insignia }) : null, el('strong', { text: nombre }),
    el('span', { class: 'sub', text: frase }), detalle ? el('span', { class: 'sub', text: detalle }) : null));
  }
  function nombreCorto(j) { return (j.title ? j.title + ' ' : '') + A.nombreDicho(j.name) + (j.rating ? ' (' + j.rating + ')' : ''); }
  const RESULTADO = { '1-0': 'ganan blancas', '0-1': 'ganan negras', '½-½': 'tablas', '1/2-1/2': 'tablas' };
  /** Estado de una partida de la lista: «en juego» o el resultado, directamente. */
  /** Una partida en la que todavía no ha movido nadie, aunque la ronda (o su reloj) ya esté en marcha (V98; Daniel, 26/12/2026). Si no se puede saber, no se dice. */
  function sinMover(g) {
    if (g.status !== '*' || g.lastMove || g.sinLeer) return false;
    const f = String(g.fen || '').split(' '); return !f[0] || f[0] === N.FEN_INICIAL.split(' ')[0] || (f[1] === 'w' && f[5] === '1');
  }
  function estadoDePartida(g) { return sinMover(g) ? 'sin empezar' : g.status === '*' ? 'en juego' : RESULTADO[g.status] || 'sin empezar'; }
  /** V77: el sonido arranca al tocar una partida de la lista, mientras se abre, y no con el primer Siguiente (en el iPhone ese arranque despista a VoiceOver). */
  function despertarSonido() { if (aj.sonido && window.Sonido) { const t0 = performance.now(); window.Sonido.despertar(); A.apuntar('sonido despertado al abrir la partida: ' + Math.round(performance.now() - t0) + ' ms'); } }
  A.despertarSonido = despertarSonido; A.miniTablero = (fen) => miniTablero(fen);
  // ---------- Tablerito de cada partida en la lista de la ronda (Daniel, 21/12/2026) ----------
  // Solo para la vista: el lector no lo ve (aria-hidden) y la lista se oye igual que antes. Las piezas se dibujan una vez (symbol) y cada tablero las reutiliza (use),
  // para que una ronda de cien tableros no pese.
  const SVG = 'http://www.w3.org/2000/svg';
  function simbolos() {
    if (document.getElementById('miniPiezas')) return;
    const s = document.createElementNS(SVG, 'svg'); s.id = 'miniPiezas'; s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    s.innerHTML = '<defs>' + Object.keys(window.PIEZAS).map((k) => '<symbol id="mp-' + k + '" viewBox="0 0 45 45">' + window.PIEZAS[k] + '</symbol>').join('') + '</defs>';
    document.body.append(s);
  }
  function miniTablero(fen, ultima) {
    simbolos();
    const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 8 8'); s.setAttribute('class', 'miniTab'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    let h = '<rect width="8" height="8" class="mtC"/>';
    for (let f = 0; f < 8; f++) for (let c = 0; c < 8; c++) if ((f + c) % 2) h += '<rect x="' + c + '" y="' + f + '" width="1" height="1" class="mtO"/>';
    const u = String(ultima || '');
    if (/^[a-h][1-8][a-h][1-8]/.test(u)) for (const q of [u.slice(0, 2), u.slice(2, 4)]) h += '<rect x="' + 'abcdefgh'.indexOf(q[0]) + '" y="' + (8 - +q[1]) + '" width="1" height="1" class="mtU"/>';
    const filas = String(fen || N.FEN_INICIAL).split(' ')[0].split('/');
    filas.forEach((fila, y) => { let x = 0; for (const ch of fila) { if (/\d/.test(ch)) { x += +ch; continue; } if (!/[prnbqk]/i.test(ch)) continue; const k = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); h += '<use href="#mp-' + k + '" x="' + x + '" y="' + y + '" width="1" height="1"/>'; x++; } });
    s.innerHTML = h; return s;
  }
  function tarjetaPartida(g, rid, conTab) {
    const b = g.players || [], w = b[0] || { name: 'Blancas' }, n = b[1] || { name: 'Negras' };
    const boton = el('button', { type: 'button', class: 'tarjeta' + (conTab ? ' conMini' : ''), 'data-id': g.id, onclick: () => { ultimaPartida = g.id; despertarSonido(); A.ir('partida/' + rid + '/' + g.id); } });
    pintarTarjetaPartida(boton, g, w, n);
    return el('li', null, boton);
  }
  function pintarTarjetaPartida(boton, g, w, n) {
    const clave = (g.fen || '') + '|' + (g.lastMove || '');
    if (boton.classList.contains('conMini') && boton.dataset.pos !== clave) {
      boton.dataset.pos = clave; const viejo = boton.querySelector('.miniTab'), nuevo = miniTablero(g.fen, g.lastMove);
      if (viejo) viejo.replaceWith(nuevo); else boton.prepend(nuevo);
    }
    const vivo = g.status === '*' && !sinMover(g), estado = estadoDePartida(g);
    const dicho = A.nombreDicho(w.name) + (w.rating ? ', ' + w.rating : '') + ', contra ' + A.nombreDicho(n.name) + (n.rating ? ', ' + n.rating : '') + '. ' + estado[0].toUpperCase() + estado.slice(1) + '.';
    if (boton.getAttribute('aria-label') === dicho) return;
    boton.setAttribute('aria-label', dicho); boton.classList.toggle('viva', vivo);
    let txt = boton.querySelector('.mtTexto'); if (!txt) { txt = el('span', { class: 'mtTexto' }); boton.append(txt); }
    // Un jugador por línea, con un círculo de su color, el título, el nombre y el Elo; si la partida terminó, sus puntos a la derecha.
    const pts = (i) => { const r = String(g.status || ''); if (!RESULTADO[r]) return ''; if (r[0] === '1' && r[1] === '-') return i ? '0' : '1'; if (r[0] === '0') return i ? '1' : '0'; return '½'; };
    const fila = (j, i) => el('span', { class: 'mtJug' }, el('span', { class: 'mtDisco ' + (i ? 'n' : 'b') }),
      el('span', { class: 'mtNomCaja' }, el('span', { class: 'mtNom' }, j.title ? el('b', { class: 'mtTit', text: j.title }) : null, A.nombreDicho(j.name)),
        j.rating ? el('span', { class: 'mtElo', text: String(j.rating) }) : null), pts(i) ? el('span', { class: 'mtPts', text: pts(i) }) : null);
    txt.replaceChildren(fila(w, 0), fila(n, 1),
      el('span', { class: vivo ? 'insignia' : 'sub', text: vivo ? 'En juego' : g.status && RESULTADO[g.status] ? estado[0].toUpperCase() + estado.slice(1) : estado[0].toUpperCase() + estado.slice(1) }));
  }

  R.inicio = async function (args, sigue) {
    A.titulo('Torneos');
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' }), mas = el('div'), cab = el('h2', { class: 'cabSeccion' });
    // Las secciones, de izquierda a derecha. Las partidas se ven al entrar en un torneo.
    const nombres = [['juego', 'En juego', 'Torneos en juego'], ['fin', 'Finalizados', 'Torneos finalizados'], ['prox', 'Próximos', 'Próximos torneos'], ['buscar', 'Buscar', 'Buscar un torneo']];
    if (!nombres.some((x) => x[0] === pestana)) pestana = 'juego';
    const marcar = () => botones.forEach((b, i) => { const si = nombres[i][0] === pestana; b.classList.toggle('activo', si); b.setAttribute('aria-label', nombres[i][2] + (si ? ', sección abierta' : '')); });
    const botones = nombres.map(([k, corto]) => el('button', { type: 'button', text: corto, onclick: () => { pestana = k; marcar(); mostrar(true); } }));
    const campo = el('input', { type: 'search', id: 'buscar', placeholder: 'Nombre del torneo', 'aria-label': 'Nombre del torneo', autocomplete: 'off', enterkeyhint: 'search' });
    // Buscar mientras se escribe (desde tres letras, tras medio segundo sin escribir) y filtros (José Luis, 21/12/2026). Con los filtros en «Todos» todo es como antes.
    let relojTecleo = null, ultimaBusqueda = null;
    campo.addEventListener('input', () => {
      clearTimeout(relojTecleo); const q = campo.value.trim();
      if (q.length >= 3) relojTecleo = setTimeout(() => { if (campo.value.trim() === q && q !== ultimaBusqueda) buscar(q); }, 600);
    });
    const bFiltros = el('button', { type: 'button', onclick: () => abrirFiltros() });
    const pintarFiltros = () => { const r = resumenFiltros(); bFiltros.textContent = 'Filtros: ' + (r || 'todos'); };
    const form = el('form', { role: 'search', class: 'buscador', hidden: true, onsubmit: (e) => { e.preventDefault(); clearTimeout(relojTecleo); buscar(campo.value.trim(), true); } },
      campo, el('button', { type: 'submit', class: 'destacado', text: 'Buscar' }), bFiltros);
    pintarFiltros();
    function abrirFiltros() {
      const grupos = FILTROS.map(([k, titulo, ops]) => {
        titulo = { estado: 'Estado del torneo', tipo: 'Tipo de torneo', ritmo: 'Ritmo de juego' }[k] || titulo;
        const bs = ops.map(([v, t]) => el('button', { type: 'button', onclick: () => { filtros[k] = v; guardarFiltros(); pintarV(); A.decir(t + ', verificado.', { ya: true }); } }));
        return { k, ops, bs, caja: el('div', { class: 'columna', role: 'group', 'aria-label': titulo }, el('h3', { text: titulo }), bs) };
      });
      function pintarV() { for (const g of grupos) g.bs.forEach((b, i) => { const si = (filtros[g.k] || '') === g.ops[i][0]; b.textContent = g.ops[i][1]; b.setAttribute('aria-label', A.conMarca(g.ops[i][1], si)); b.classList.toggle('activo', si); }); }
      pintarV();
      A.ventana('Filtros', [el('p', { class: 'nota', text: 'Elige qué torneos quieres ver y pulsa Aceptar. «Todos» quiere decir sin filtro.' }), grupos.map((g) => g.caja),
        el('button', { type: 'button', text: 'Quitar los filtros', onclick: () => { for (const k in filtros) filtros[k] = ''; guardarFiltros(); pintarV(); A.decir('Filtros quitados.', { ya: true }); } }),
        el('button', { type: 'button', class: 'destacado', text: 'Aceptar', onclick: () => A.cerrarVentana() })],
      () => {
        pintarFiltros(); const q = campo.value.trim();
        // Al cerrar se busca otra vez con lo que haya escrito (o sin nombre, solo con los filtros).
        if (q.length >= 3 || (!q && (resumenFiltros() || ultimaBusqueda != null))) buscar(q, !!resumenFiltros()); else bFiltros.focus({ preventScroll: true });
      });
    }
    A.poner(el('div', { class: 'secciones' }, botones), cab, form, nota, lista, mas);
    let pedido = 0;

    async function mostrar(avisar) {
      const p = ++pedido, vale = () => sigue() && p === pedido;
      cab.textContent = nombres.find((x) => x[0] === pestana)[2];
      lista.replaceChildren(); mas.replaceChildren(); form.hidden = pestana !== 'buscar';
      if (pestana === 'buscar') { ultimaBusqueda = null; nota.textContent = 'Escribe el nombre, o parte del nombre: a partir de tres letras se busca solo. También puedes elegir filtros.'; if (avisar) A.decir(nota.textContent); return; }
      nota.textContent = 'Cargando…';
      try {
        const t = await cargarTop(); A.apuntar('torneos recibidos'); await A.libre(); if (!vale()) return;
        // Lichess ya no llena la lista de próximos («upcoming», siempre vacía): los que aún no han empezado vienen mezclados con los activos (V86).
        const activos = t.active || [], items = pestana === 'juego' ? ordenEnJuego(activos.filter((x) => estadoDeTorneo(x) !== 'prox')) : pestana === 'fin' ? t.past.currentPageResults : proximos(activos.concat(t.upcoming || []));
        lista.replaceChildren(...items.map(tarjetaTorneo));
        const vivos = items.filter(enVivo).length;
        const frase = !items.length ? (pestana === 'prox' ? 'Lichess no anuncia ahora ningún torneo próximo.' : 'No hay torneos en esta sección.')
          : items.length + (items.length === 1 ? ' torneo' : ' torneos') + (pestana === 'juego' ? ', ' + (vivos ? vivos + ' con partidas en vivo ahora; son los primeros de la lista.' : 'ninguno con partidas en vivo ahora.') : '.');
        const hora = A.deAntes(t);
        nota.textContent = (hora ? A.avisoDeAntes(hora) + ' ' : '') + frase; if (avisar) A.decir(nota.textContent);
        if (hora) ponerAlDia(p);
        if (pestana === 'fin' && paginaSiguiente(t.past)) ponerMas(paginaSiguiente(t.past));
      } catch (e) { if (vale()) { ponerAlDia(p); nota.textContent = A.mensajeDeError(e) + (e && e.tipo === 'red' ? ' Sin internet puedes usar tus bases de datos, el tablero de análisis, el motor y el reloj.' : ''); } }
    }
    /** La lista es de antes: se vuelve a pedir hasta que Lichess conteste, y entonces se cambia sin mover al lector del torneo en el que está. */
    function ponerAlDia(p) {
      setTimeout(async () => {
        if (!sigue() || p !== pedido) return;
        if (document.hidden || A.conVentana()) { ponerAlDia(p); return; }
        const t = await cargarTop().catch(() => null); if (!sigue() || p !== pedido) return;
        if (!t || A.deAntes(t)) { ponerAlDia(p); return; }
        const f = document.activeElement, id = f && lista.contains(f) ? f.dataset.t : null;
        await mostrar(false);
        if (id && sigue()) { const x = lista.querySelector('[data-t="' + id + '"]') || lista.querySelector('.tarjeta'); if (x) x.focus({ preventScroll: true }); }
      }, Math.max(8000, A.faltaEspera()));
    }
    function ponerMas(pagina) {
      mas.replaceChildren(el('button', { type: 'button', text: 'Cargar más torneos finalizados', onclick: async (ev) => {
        ev.target.disabled = true;
        try {
          const r = await A.pedir('/api/broadcast/top?page=' + pagina, 'json'); if (!sigue()) return;
          const nuevos = r.past.currentPageResults.map(tarjetaTorneo); lista.append(...nuevos);
          A.decir('Añadidos ' + nuevos.length + ' torneos.'); if (nuevos[0]) nuevos[0].firstChild.focus();
          if (paginaSiguiente(r.past)) ponerMas(paginaSiguiente(r.past)); else mas.replaceChildren();
        } catch (e) { ev.target.disabled = false; A.decir(A.mensajeDeError(e)); }
      } }));
    }
    /**
     * Busca por nombre (Lichess) o, sin nombre, entre todos los torneos que ofrece Lichess ahora; después aplica los filtros y ordena:
     * en juego (los que tienen partidas en vivo primero), próximos (el más cercano primero) y finalizados (del más reciente al más antiguo).
     */
    let siguiente = null;
    async function buscar(q, pulsado) {
      const conFiltros = !!resumenFiltros();
      if (!q && !conFiltros) { if (pulsado) A.decir('Escribe el nombre del torneo o elige algún filtro.'); return; }
      const p = ++pedido; ultimaBusqueda = q; lista.replaceChildren(); mas.replaceChildren(); nota.textContent = 'Buscando…'; siguiente = null;
      try {
        let items = [];
        if (q) {
          let pagina = 1;
          for (let i = 0; i < (conFiltros ? 4 : 2) && pagina; i++) {
            const r = await A.pedir('/api/broadcast/search?q=' + encodeURIComponent(q) + '&page=' + pagina, 'json'); if (!sigue() || p !== pedido) return;
            items = items.concat((r.currentPageResults || []).filter((x) => x && x.tour)); pagina = r.nextPage || null;
          }
          siguiente = pagina ? { q, pagina } : null;
        } else {
          const t = await cargarTop(); if (!sigue() || p !== pedido) return;
          items = (t.active || []).concat(t.upcoming || [], (t.past && t.past.currentPageResults) || []);
          siguiente = paginaSiguiente(t.past) ? { q: '', pagina: paginaSiguiente(t.past) } : null;
        }
        poner(items, p, true);
      } catch (e) {
        if (!sigue() || p !== pedido) return;
        // La búsqueda de Lichess tiene el mismo límite que las fichas (V87): si la cierra, se busca por el nombre entre los torneos de la lista general.
        if (q && e && e.tipo === 'espera') {
          try {
            const m = await cargarIndice().fin; if (!sigue() || p !== pedido) return;
            const llano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), palabras = llano(q).split(/\s+/).filter(Boolean);
            const items = [...m.values()].filter((x) => palabras.every((w) => llano(x.tour.name).includes(w)))
              .map((x) => { const rs = x.rounds || []; return { tour: x.tour, round: rs.find((r) => r.ongoing) || rs.find((r) => !r.finished) || rs[rs.length - 1], group: x.group }; }).filter((x) => x.round);
            siguiente = null; poner(items, p, true);
            nota.textContent += ' Lichess está ocupado ahora mismo: se ha buscado solo entre los torneos en marcha y los más recientes.'; A.decir(nota.textContent);
            return;
          } catch (e2) { if (!sigue() || p !== pedido) return; }
        }
        nota.textContent = A.mensajeDeError(e); A.decir(nota.textContent);
      }
    }
    let vistos = [];
    function poner(items, p, nueva) {
      if (nueva) vistos = [];
      const ids = new Set(vistos.map((x) => x.tour.id));
      for (const x of items) if (!ids.has(x.tour.id)) { ids.add(x.tour.id); vistos.push(x); }
      const buenos = ordenarBusqueda(vistos.filter(pasaFiltros)), antes = lista.children.length;
      lista.replaceChildren(...buenos.map(tarjetaTorneo));
      const r = resumenFiltros(), k = buenos.length;
      nota.textContent = (k ? k + (k === 1 ? ' torneo encontrado' : ' torneos encontrados') : 'No hay torneos' + (ultimaBusqueda ? ' con ese nombre' : '')) + (r ? ': ' + r : '') + '.';
      if (nueva) A.decir(nota.textContent);
      else { A.decir(k > antes ? 'Añadidos ' + (k - antes) + ' torneos.' : 'No hay más torneos con estos filtros.'); const n = lista.children[antes]; if (n) n.firstChild.focus(); }
      mas.replaceChildren(siguiente ? el('button', { type: 'button', text: 'Cargar más', onclick: async (ev) => {
        ev.target.disabled = true; const s0 = siguiente, p2 = ++pedido;
        try {
          const r2 = await A.pedir(s0.q ? '/api/broadcast/search?q=' + encodeURIComponent(s0.q) + '&page=' + s0.pagina : '/api/broadcast/top?page=' + s0.pagina, 'json'); if (!sigue() || p2 !== pedido) return;
          const nuevos = s0.q ? (r2.currentPageResults || []) : ((r2.past && r2.past.currentPageResults) || []);
          const prox = s0.q ? r2.nextPage : paginaSiguiente(r2.past); siguiente = prox ? { q: s0.q, pagina: prox } : null;
          poner(nuevos.filter((x) => x && x.tour), p2, false);
        } catch (e) { ev.target.disabled = false; A.decir(A.mensajeDeError(e)); }
      } }) : null);
    }
    marcar();
    await mostrar(false);
    // Al volver de un torneo, el lector cae sobre ese torneo, no al principio de la pantalla.
    if (ultimoTorneo) { A.foco = lista.querySelector('[data-t="' + ultimoTorneo + '"]'); ultimoTorneo = null; }
  };

  // ---------- Exportar una ronda o un torneo ----------
  /** Cuándo se jugó o se juega una ronda, dicho en una frase corta. */
  function fechaDeRonda(r) {
    if (r.ongoing) return 'en juego ahora';
    if (r.finished) return r.startsAt ? 'jugada el ' + A.soloFecha(r.startsAt) : 'terminada';
    return r.startsAt ? 'empieza el ' + A.fechaYHora(r.startsAt) : 'pendiente de empezar';
  }
  /** que: 'ronda', 'hasta' (el torneo hasta esa ronda) o 'todo'. Pide las partidas a Lichess y pregunta solo por lo que traen. */
  function exportarDeTorneo(tour, rondas, rid, que) {
    const i = rondas.findIndex((r) => r.id === rid), ronda = rondas[i] || { name: 'ronda' };
    A.exportar({
      titulo: 'Exportar PGN', varias: true,
      nombre: N.nombreDeArchivo(nombreTorneo(tour.name) + (que === 'ronda' ? ' ' + A.nombreRonda(ronda.name) : que === 'hasta' ? ' hasta ' + A.nombreRonda(ronda.name) : '')),
      preparar: async () => {
        let texto;
        if (que === 'ronda') texto = await A.pedir('/api/broadcast/round/' + rid + '.pgn', 'pgn');
        else if (que === 'todo') texto = await A.pedirPoco('/api/broadcast/' + tour.id + '.pgn', () => {});
        else {
          const partes = [];
          for (const r of rondas.slice(0, i + 1)) { partes.push((await A.pedir('/api/broadcast/round/' + r.id + '.pgn', 'pgn')).trim()); await new Promise((ok) => setTimeout(ok, 500)); }
          texto = partes.filter(Boolean).join('\n\n') + '\n';
        }
        const hay = N.filtrarPGN(texto, {}).hay;
        return { hay: { lichess: hay.analisis, tiempos: hay.tiempos }, generar: (op) => N.filtrarPGN(texto, { analisis: op.lichess, tiempos: op.tiempos }).texto };
      },
    });
  }
  const torneoTerminado = (rondas) => rondas.length > 0 && rondas.every((r) => r.finished);

  R.torneo = async function (args, sigue) {
    A.titulo(nombresDeTorneo.get(args[0]) || 'Torneo'); A.cargando('Cargando torneo…');
    // El torneo y su ronda se piden a la vez, no uno detrás de otro; y si se acaban de ver, no se vuelven a pedir.
    const rutaRonda = (id) => '/api/broadcast/-/-/' + id, pista = args[1] || pistaDeRonda(args[0]);
    const pTorneo = A.pedirReciente('/api/broadcast/' + args[0], 'json', args[1] ? 60000 : 20000), pRonda = pista ? A.pedirReciente(rutaRonda(pista), 'json', 8000) : null;
    if (pRonda) pRonda.catch(() => {});
    const d = await pTorneo; if (!sigue()) return; recordarTorneo(d);
    let rondas = d.rounds || [], rid = args[1] || null, rd = null, vacia = null;
    A.titulo(nombreTorneo(d.tour.name)); nombresDeTorneo.set(d.tour.id, nombreTorneo(d.tour.name));
    const traer1 = (id) => (id === pista && pRonda ? pRonda : A.pedirReciente(rutaRonda(id), 'json', 8000));
    if (!rid) {
      // Al entrar (V97): la ronda en juego; entre rondas, la última con partidas. La siguiente, solo cuando empieza, aunque Lichess ya la dé como la actual una hora antes.
      let cs = rondasConJuego(rondas);
      // Por el otro camino puede saberse solo de la ronda que viene: se espera a tenerlas todas.
      if (!cs.length && d.incompleta) { const x = await A.torneoComoSea(args[0]).catch(() => null); if (!sigue()) return; if (x && x.rounds.length) { rondas = x.rounds; cs = rondasConJuego(rondas); } }
      let primera = null;
      for (const c of cs.slice(0, 3)) {
        const r = await traer1(c.id); if (!sigue()) return;
        if (r.parcial || (r.games || []).some(conNombres)) { rid = c.id; rd = r; break; }
        if (!primera) primera = [c.id, r]; if (c.ongoing && !vacia) vacia = c.id;
      }
      if (!rid && primera) { [rid, rd] = primera; vacia = null; }
      if (!rid) { const r = rondas.find((x) => !x.finished) || rondas[0]; rid = r ? r.id : d.defaultRoundId || null; }
      // La dirección se queda con la ronda abierta: al volver de una partida se cae en la misma lista, aunque mientras tanto haya empezado otra.
      if (rid) A.fijarRuta('torneo/' + args[0] + '/' + rid);
    }
    if (rid && !rd) rd = await traer1(rid);
    await A.libre(); if (!sigue()) return;
    const info = d.tour.info || {};
    // Los datos del torneo, en una sola frase: una parada del lector en vez de ocho.
    const resumen = [info.format, info.tc, info.location, d.tour.dates && d.tour.dates.length ? d.tour.dates.map(A.soloFecha).join(' a ') : ''].filter(Boolean).join(' · ');
    const pos = () => rondas.findIndex((r) => r.id === rid), esta = rondas[pos()] || (rd && rd.round) || { name: '' };
    const cabRonda = el('h3', { class: 'cabRonda', text: A.nombreRonda(esta.name) });
    const estado = el('p', { class: 'nota', role: 'status' }), lista = el('ul', { class: 'lista conBarra' }), parado = el('p', { class: 'nota', hidden: true });
    let deAntes = rd ? A.deAntes(rd) : 0; if (deAntes) { parado.textContent = A.avisoDeAntes(deAntes); parado.hidden = false; }
    function pintarLista(primera) {
      const games = (rd.games || []).filter(conNombres), sinPartidas = !games.length && !rd.parcial;
      // Solo se toca si cambia: si no, el lector lo repetiría en cada actualización.
      const frase = (sinPartidas && rd.round.ongoing ? A.nombreRonda(rd.round.name) : estadoDeRonda(rd.round)[1]) + '. ' + (rd.parcial ? 'Llegando las partidas…' : games.length ? games.length + (games.length === 1 ? ' partida.' : ' partidas.') : 'Todavía no hay partidas.');
      if (estado.textContent !== frase) estado.textContent = frase;
      // Las mesas, en el mismo orden que en la página de Lichess: la primera arriba.
      // Tableritos solo en una ronda con alguna partida en juego (Daniel, 21/12/2026). Si empieza una mientras se mira, la lista se rehace con ellos;
      // si termina la última, se quedan hasta salir, para que la pantalla no salte.
      const conTab = games.some((g) => g.status === '*');
      if (primera || (conTab && !lista.querySelector('.conMini') && games.length)) {
        const enfocada = !primera && document.activeElement && lista.contains(document.activeElement) ? document.activeElement.dataset.id : null;
        lista.replaceChildren(...games.map((g) => tarjetaPartida(g, rid, conTab)));
        if (enfocada) { const x = lista.querySelector('[data-id="' + enfocada + '"]'); if (x) x.focus({ preventScroll: true }); }
        return;
      }
      const tabs = !!lista.querySelector('.conMini');
      // Las que aparecen después (a una mesa le ponen los nombres más tarde) entran en su sitio, sin mover las demás.
      games.forEach((g, i) => { const b = lista.querySelector('[data-id="' + g.id + '"]'); if (b) pintarTarjetaPartida(b, g, g.players[0] || { name: 'Blancas' }, g.players[1] || { name: 'Negras' }); else lista.insertBefore(tarjetaPartida(g, rid, tabs), lista.children[i] || null); });
    }
    async function verRondas() {
      const r = await A.elegir('Rondas', rondas.map((x) => ({ texto: A.nombreRonda(x.name) + ' · ' + fechaDeRonda(x), dicho: A.nombreRonda(x.name) + ', ' + fechaDeRonda(x), valor: x.id, marcada: x.id === rid })));
      if (r && r !== rid) A.reemplazar('torneo/' + d.tour.id + '/' + r);
    }
    async function exportar() {
      const que = await A.elegir('Exportar PGN', [{ texto: 'Esta ronda', valor: 'ronda' }, pos() > 0 ? { texto: 'El torneo hasta esta ronda', valor: 'hasta' } : null,
        torneoTerminado(rondas) ? { texto: 'El torneo completo', valor: 'todo' } : null]);
      if (que) exportarDeTorneo(d.tour, rondas, rid, que);
    }
    // Las rondas y los demás grupos pueden llegar después (V87): cuando Lichess no da la ficha del torneo, se abre con lo que se sabe y se completa con la lista general.
    const bRondas = el('button', { type: 'button', text: 'Mostrar todas las rondas', hidden: true, onclick: verRondas });
    const bDirecto = el('button', { type: 'button', class: 'destacado entero', text: 'Volver al directo', hidden: true, onclick: () => { const v = rondaViva(rondas); if (v) A.reemplazar('torneo/' + d.tour.id + '/' + v.id); } });
    const cajaGrupos = el('div', { class: 'grupos', hidden: true }); let grupos = null, firmaGrupos = '';
    /** Los botones de la ronda: «Volver al directo» solo está si hay una ronda en juego y no es la que se ve. */
    function pintarRondas() {
      if (rd && rd.round && !rd.parcial) rondas = rondas.map((r) => (r.id === rid ? Object.assign({}, r, { ongoing: !!rd.round.ongoing, finished: !!rd.round.finished }) : r));
      const v = rondaViva(rondas), directo = !!v && v.id !== rid && v.id !== vacia;
      bRondas.hidden = rondas.length <= 1;
      if (!directo && document.activeElement === bDirecto) (bRondas.hidden ? bClasif : bRondas).focus({ preventScroll: true });
      bDirecto.hidden = !directo;
    }
    const partida1 = (g, fase) => (fase && g.fase && g.etiqueta !== g.fase ? g.fase + ' · ' : '') + g.etiqueta;
    /** Los grupos: los de la modalidad que se juega, a la vista, con el abierto marcado; cada una de las demás modalidades, en un botón que los enseña. */
    function pintarGrupos() {
      if (!grupos || grupos.length < 2) return;
      const { arriba, otras, mods, dudosas } = repartirGrupos(grupos, d.tour.id, rondas), filas = [];
      for (const g of arriba) { const titulo = [g.mod && (mods > 1 || otras.length || g.fase) ? g.mod : '', g.fase && g.etiqueta !== g.fase ? g.fase.toLowerCase() : ''].filter(Boolean).join(', '); let f = filas.find((x) => x.titulo === titulo); if (!f) filas.push(f = { titulo, gs: [] }); f.gs.push(g); }
      const firma = JSON.stringify([filas.map((f) => [f.titulo, f.gs.map((g) => g.t.id + g.etiqueta)]), otras.map((o) => [o.mod, o.estado])]);
      if (firma !== firmaGrupos) {
        firmaGrupos = firma;
        const enfocado = cajaGrupos.contains(document.activeElement) ? document.activeElement.dataset.g : null, varias = filas.length > 1;
        cajaGrupos.replaceChildren(...filas.map((f) => {
          // Dos etiquetas iguales no dirían nada: en ese caso, el nombre entero.
          const nombre = (g) => (f.gs.some((x) => x !== g && x.etiqueta === g.etiqueta) ? nombreTorneo(g.t.name) : g.etiqueta), largo = Math.max(...f.gs.map((g) => nombre(g).length));
          return el('div', { class: 'filaGrupos', role: 'group', 'aria-label': f.titulo || 'Grupos' }, f.titulo ? el('p', { class: 'tituloGrupos', 'aria-hidden': 'true', text: f.titulo }) : null,
            el('div', { class: 'losGrupos' + (f.gs.length <= 3 && largo <= 24 ? ' de' + f.gs.length : '') }, f.gs.map((g) => {
              const si = g.t.id === d.tour.id, dicho = (varias && f.titulo ? f.titulo + ', ' : '') + nombre(g).replace(/ · /g, ', ');
              return el('button', { type: 'button', class: si ? 'activo' : '', 'data-g': g.t.id, text: nombre(g), 'aria-label': dicho + (si ? ', seleccionado' : ''), onclick: () => { if (!si) A.ir('torneo/' + g.t.id); } });
            })));
        }), ...otras.map((o) => {
          const texto = o.mod + ', ' + o.estado, mio = o.gs.find((g) => g.t.id === d.tour.id), suyo = mio ? partida1(mio, true) : '';
          return el('button', { type: 'button', class: 'otraModalidad' + (mio ? ' activo' : ''), 'data-g': 'otra-' + o.mod, 'aria-label': texto + (mio ? '. ' + suyo.replace(/ · /g, ', ') + ', seleccionado' : ''), onclick: async () => {
            const r = await A.elegir(texto, o.gs.map((g) => { const si = g.t.id === d.tour.id, n = partida1(g, true); return { texto: n, dicho: n.replace(/ · /g, ', ') + (si ? ', seleccionado' : ''), clase: si ? 'activo' : '', valor: g.t.id }; }));
            if (r && r !== d.tour.id) A.ir('torneo/' + r);
          } }, el('span', { text: texto }), mio ? el('span', { class: 'suGrupo', text: suyo }) : null);
        }));
        cajaGrupos.hidden = false;
        if (enfocado) { const b = [...cajaGrupos.querySelectorAll('button')].find((y) => y.dataset.g === enfocado) || cajaGrupos.querySelector('button.activo'); if (b) b.focus({ preventScroll: true }); }
      }
      // De la modalidad que no se está mirando, Lichess solo dice si tiene partidas en vivo o pendientes: si ha empezado o no, se mira una vez en su ficha.
      for (const m of dudosas || []) { const g = m.gs[0]; if (g.t.id === d.tour.id || mirados.has(g.t.id) || A.fichasCerradas()) continue; mirados.add(g.t.id);
        A.pedirReciente('/api/broadcast/' + g.t.id, 'json', 300000).then((x) => { apuntarEmpezado(g.t.id, x.rounds); return A.libre(); }).then(() => { if (sigue()) pintarGrupos(); }, () => {}); }
    }
    const mirados = new Set();
    /** Lo último que se sabe del torneo: sus rondas y sus grupos. */
    function ponerEntero(x) {
      recordarTorneo(x);
      if (x.rounds && x.rounds.length >= rondas.length) rondas = x.rounds;
      const ts = x.group && x.group.tours; if (ts && ts.length > 1 && (!grupos || ts.length >= grupos.length)) { grupos = ts; for (const t of ts) if (t.empezado) empezados.add(t.id); }
      apuntarEmpezado(d.tour.id, rondas); pintarRondas(); pintarGrupos();
    }
    // La última de la fila: queda justo encima de la primera partida, a un deslizamiento de donde se coloca el lector al entrar.
    const bClasif = el('button', { type: 'button', class: 'ambar', text: 'Clasificación', onclick: () => { ultimaPosicion = null; A.ir('clasificacion/' + d.tour.id); } });
    ponerEntero(d);
    if (d.incompleta) A.torneoComoSea(d.tour.id, (x) => { if (sigue()) A.libre().then(() => { if (sigue()) ponerEntero(x); }); }).catch(() => {});
    const conjunto = grupos && d.group && d.group.name ? nombreTorneo(d.group.name) : '', cabeza = el('h2', { text: conjunto || nombreTorneo(d.tour.name) });
    if (!rid) { A.poner(cabeza, cajaGrupos, el('p', { class: 'nota', text: 'Este torneo todavía no tiene rondas.' })); return; }
    // Orden (Daniel, 26/12/2026): grupos, ronda con sus botones, partidas y, al final, los datos del torneo. Exportar, en una barra propia abajo: las partidas nunca quedan debajo del botón.
    A.poner(cabeza, cajaGrupos, cabRonda, parado, estado,
      el('div', { class: 'fila botonesRonda' }, bDirecto, bRondas, bClasif),
      lista,
      resumen || hayInfo(info) ? el('div', { class: 'pieTorneo' }, resumen ? el('p', { class: 'nota', text: resumen }) : null,
        hayInfo(info) ? el('button', { type: 'button', text: 'Información del torneo', onclick: () => verInfo(d.tour) }) : null) : null,
      el('div', { class: 'huecoExportar' }, el('div', { class: 'barraExportar' }, el('button', { type: 'button', text: 'Exportar PGN', onclick: exportar }))));
    pintarLista(true);
    // Al volver de una partida, el lector cae sobre esa partida. Al entrar, se dice ya qué hay, sin tener que buscarlo.
    const vuelta = ultimaPartida && lista.querySelector('[data-id="' + ultimaPartida + '"]'); ultimaPartida = null;
    if (vuelta) A.foco = vuelta; else A.decir((conjunto && conjunto === ultimoConjunto ? partida1(partesDeGrupo(grupos.find((g) => g.id === d.tour.id).name), true).replace(/ · /g, ', ') : nombreTorneo(d.tour.name)) + '. ' + (deAntes ? parado.textContent + ' ' : '') + estado.textContent);
    ultimoConjunto = conjunto;
    if (!deAntes) traerRonda(rid, rd.games);
    let vez = 0, refrescando = false;
    const refrescar = async () => {
      if (refrescando) return; refrescando = true;
      // Por el otro camino se espera a tener la ronda entera, para que la lista no baile.
      try { const n = await A.pedir(rutaRonda(rid), 'json').catch(async (e) => { let x = e.tipo === 'espera' ? await A.alterna(rutaRonda(rid), true).catch(() => null) : null; if (x && x.entera) x = await x.entera.catch(() => null); if (x) return x; throw e; }); A.anotarReciente(rutaRonda(rid), n); await A.libre(); if (sigue()) { rd = n; deAntes = 0; parado.hidden = true; pintarLista(false); pintarRondas(); pintarGrupos(); traerRonda(rid, rd.games); } } catch (e) { /* se reintenta en la próxima vuelta */ } finally { refrescando = false; }
    };
    // Si lo que se ve no es la ronda en juego, se mira de vez en cuando si ha empezado otra (o la otra modalidad): sale «Volver al directo» y nada más se mueve.
    let vezTorneo = 0, mirando = false;
    async function mirarTorneo() {
      if (mirando || (rd.round && rd.round.ongoing && !vacia) || (rondas.length && rondas.every((r) => r.finished) && !(grupos || []).some((g) => g.active || g.live)) || ++vezTorneo % 3) return;
      mirando = true;
      try {
        const ruta = '/api/broadcast/' + d.tour.id, n = await A.pedir(ruta, 'json').then((x) => { A.anotarReciente(ruta, x); return x; }, (e) => { if (e.tipo !== 'espera') throw e; return A.torneoEntero(d.tour.id); });
        if (vacia && n) { const x = await A.pedirReciente(rutaRonda(vacia), 'json', 8000).catch(() => null); if (x && (x.games || []).some(conNombres)) vacia = null; }
        await A.libre(); if (n && sigue()) ponerEntero(n);
      } catch (e) { /* se vuelve a mirar después */ } finally { mirando = false; }
    }
    const t = setInterval(() => {
      if (!document.hidden && !A.conVentana()) mirarTorneo();
      if (document.hidden || A.conVentana() || !(deAntes || rd.round && (rd.round.ongoing || (!rd.round.finished && rd.round.startsAt && rd.round.startsAt < Date.now() + 600000)))) return;
      // Por el otro camino se pide la mitad de veces (la cuarta parte en rondas grandes): trae las partidas enteras.
      if (rd.porPgn && ++vez % ((rd.games || []).length > 80 ? 4 : 2)) return;
      refrescar();
    }, 15000);
    // Han salido las primeras partidas mientras llega el resto (V87): al completarse, la lista crece sin mover al lector.
    if (rd.parcial && rd.entera) rd.alCrecer = () => { if (sigue() && !A.conVentana()) pintarLista(false); };
    if (rd.parcial && rd.entera) rd.entera.then((n) => { if (!n || !sigue()) return; rd = n; A.anotarReciente(rutaRonda(rid), n); return A.libre().then(() => { if (sigue()) { pintarLista(false); pintarRondas(); pintarGrupos(); } }); }, () => {});
    // La ronda armada por el otro camino puede tener ya un rato: se ha enseñado en el acto y se pone al día ahora mismo, sin mover al lector.
    if (rd.porPgn && Date.now() - (rd.hora || 0) > 15000 && !(rd.round && rd.round.finished)) refrescar();
    return () => clearInterval(t);
  };

  // ---------- Información del torneo ----------
  const ENLACES = [['website', 'Página oficial del torneo'], ['standings', 'Clasificación oficial del torneo'], ['regulations', 'Reglamento']];
  const esEnlace = (u) => /^https?:\/\//.test(u || '');
  const hayInfo = (info) => !!(info.players || ENLACES.some(([k]) => esEnlace(info[k])));
  function verInfo(tour) {
    const info = tour.info || {}, fila = (k, t) => (t ? el('p', null, el('span', { class: 'nota', text: k + ': ' }), t) : null);
    A.ventana('Información del torneo', [el('div', { class: 'columna' }, fila('Jugadores destacados', info.players), fila('Formato', info.format), fila('Ritmo de juego', info.tc), fila('Lugar', info.location),
      ENLACES.filter(([k]) => esEnlace(info[k])).map(([k, t]) => el('a', { class: 'enlaceFila', href: info[k], target: '_blank', rel: 'noopener', text: t })))], null, 'datos');
  }

  // ---------- Clasificación ----------
  /**
   * La clasificación es la que calcula y publica Lichess (puestos, puntos, desempates, variación de Elo y rendimiento): aquí no se calcula nada.
   * Lichess no deja que otra web la lea directamente desde el navegador (solo lo permite con lo que cuelga de /api), así que una tarea automática del propio
   * repositorio (.github/workflows/clasificaciones.yml) la copia tal cual, cada pocos minutos, a la rama «datos». Primero se prueba con Lichess, por si algún día lo permite.
   */
  const COPIAS = 'https://raw.githubusercontent.com/gmpulvett/Torneos/datos/c/';
  let lichessDirecto = true, ultimaPosicion = null;
  const tablas = new Map();
  async function traer(url, ms) {
    const corte = new AbortController(), tope = setTimeout(() => corte.abort(), ms);
    try { const r = await fetch(url, { signal: corte.signal, headers: { Accept: 'application/json' }, cache: 'no-cache' }); if (r.status === 404) return null; if (!r.ok) throw new A.ErrorDeDatos('servidor'); return await r.json(); }
    catch (e) { throw e instanceof A.ErrorDeDatos ? e : new A.ErrorDeDatos('red'); } finally { clearTimeout(tope); }
  }
  /** { hora, jugadores, equipos } o null si de ese torneo no hay clasificación. */
  async function tablaDe(id) {
    const t = tablas.get(id); if (t && Date.now() - t.pedida < 60000) return t;
    let r = null;
    if (lichessDirecto) {
      try { const js = await traer('https://lichess.org/broadcast/' + id + '/players', 6000); if (Array.isArray(js)) r = { hora: Date.now(), jugadores: js }; } catch (e) { lichessDirecto = false; }
    }
    if (!r) { try { r = await traer(COPIAS + id + '.json', 12000); } catch (e) { if (t) return t; throw e; } }
    if (!r || !Array.isArray(r.jugadores)) return null;
    r.pedida = Date.now(); tablas.set(id, r); if (tablas.size > 10) tablas.delete(tablas.keys().next().value);
    return r;
  }
  const idDe = (j) => String(j.fideId || j.name);
  const num = (x) => String(x).replace('.', ',');
  /** «5 puntos y medio», «medio punto», «1 punto». */
  function puntosDichos(x, uno, varios) {
    uno = uno || 'punto'; varios = varios || 'puntos';
    const e = Math.floor(x), f = x - e;
    if (f === 0.5) return e ? e + ' ' + (e === 1 ? uno : varios) + ' y medio' : 'medio ' + uno;
    return f ? e + ' coma ' + String(x).split('.')[1] + ' ' + varios : x + ' ' + (x === 1 ? uno : varios);
  }
  const puntosVistos = (x) => (x % 1 === 0.5 ? (x > 1 ? Math.floor(x) : '') + '½' : num(x));
  const TIPOS_FIDE = [['standard', 'clásico'], ['rapid', 'rápido'], ['blitz', 'blitz']];
  /** Elo ganado o perdido en el torneo, uno por ritmo de juego (casi siempre hay uno solo). */
  function eloDicho(j) {
    const rs = TIPOS_FIDE.filter(([k]) => j.ratingDiffs && j.ratingDiffs[k] != null);
    return rs.map(([k, n]) => { const d = j.ratingDiffs[k], q = rs.length > 1 ? ' en ' + n : ''; return d === 0 ? 'ni gana ni pierde Elo' + q : (d > 0 ? 'gana ' : 'pierde ') + Math.abs(d) + (Math.abs(d) === 1 ? ' punto' : ' puntos') + ' de Elo' + q; }).join(', ');
  }
  // Los desempates vienen en inglés, con unas siglas a las que se añade una variante (C1: sin el peor resultado; M1: sin el mejor ni el peor).
  const DESEMPATES = { AOB: 'Media del Buchholz de los rivales', APPO: 'Media del rendimiento perfecto de los rivales', APRO: 'Media del rendimiento de los rivales', ARO: 'Elo medio de los rivales', BH: 'Buchholz', BPG: 'Partidas con negras',
    BWG: 'Victorias con negras', DE: 'Enfrentamiento directo', FB: 'Buchholz previo', KS: 'Koya', PS: 'Puntuación progresiva', PTP: 'Rendimiento perfecto', SB: 'Sonneborn-Berger', TPR: 'Rendimiento', WON: 'Partidas ganadas', WIN: 'Victorias' };
  function desempate(t) {
    const p = String(t.extendedCode || '').split('-'), base = DESEMPATES[p[0]]; if (!base) return String(t.description || t.extendedCode || 'Desempate');
    const x = p[1] || '', c = /^C(\d)$/.exec(x), m = /^M(\d)$/.exec(x);
    return base + (c ? (c[1] === '1' ? ' sin el peor resultado' : ' sin los ' + c[1] + ' peores resultados') : m ? (m[1] === '1' ? ' sin el mejor ni el peor resultado' : ' sin los ' + m[1] + ' mejores ni los ' + m[1] + ' peores') : x ? ' (' + x + ')' : '');
  }
  const mayus1 = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const partidasDichas = (n) => n + (n === 1 ? ' partida' : ' partidas');
  // ---------- Partidas de un jugador (V105) ----------
  // De cada ronda basta saber quién jugó con quién y cómo quedó. Las terminadas se guardan en el teléfono: no se vuelven a pedir en dos días.
  const RONDAS = 'rondas-1', resumenes = new Map(), claveResumen = (rid) => 'ronda/' + rid;
  const terminada = (x) => x.length > 0 && x.every((g) => RESULTADO[g.status]);
  async function resumenGuardado(rid) {
    let x = resumenes.get(rid); if (x) return x;
    if (window.caches) { try { const r = await (await caches.open(RONDAS)).match(claveResumen(rid)); x = r && await r.json(); } catch (e) { x = null; } }
    if (!x || !Array.isArray(x.games) || Date.now() - x.hora > 2 * 864e5) return null;
    resumenes.set(rid, x); return x;
  }
  /** Se queda con lo justo de cada partida. acabada: la ronda ha terminado; solo entonces se guarda, y solo si todas tienen resultado. */
  function guardarResumen(rid, games, acabada) {
    const j = (p) => (p ? { name: p.name, title: p.title, rating: p.rating, fideId: p.fideId } : { name: '' });
    const x = { hora: Date.now(), games: games.map((g) => ({ id: g.id, status: g.status, fen: g.status === '*' ? g.fen : undefined, lastMove: g.status === '*' ? g.lastMove : undefined, sinLeer: g.sinLeer, players: [j(g.players && g.players[0]), j(g.players && g.players[1])] })) };
    if (!acabada || !terminada(x.games)) return x;
    resumenes.set(rid, x); if (resumenes.size > 300) resumenes.delete(resumenes.keys().next().value);
    if (window.caches) (async () => { try { const c = await caches.open(RONDAS); await c.put(claveResumen(rid), new Response(JSON.stringify(x))); const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - 300))) await c.delete(k); } catch (e) { /* sin sitio: queda en memoria */ } })();
    return x;
  }
  /** Las partidas de una ronda por lo que dicen sus cabeceras, sin leer las jugadas: es inmediato aunque sean cientos. */
  function juegosDeCabeceras(partes) {
    const dato = (x) => (x && !/^[?-]*$/.test(x) ? x : undefined), games = [];
    for (const { pgn, tags: t } of partes) {
      const id = idDePartida(t); if (!id || games.some((g) => g.id === id)) continue;
      const j = (c) => ({ name: t[c] || '', title: dato(t[c + 'Title']), rating: +t[c + 'Elo'] || undefined, fideId: +t[c + 'FideId'] || undefined });
      games.push({ id, status: (t.Result || '*').replace('1/2-1/2', '½-½'), sinLeer: /(^|\n)\s*1\.\s*[a-hKQRBNO]/.test(pgn), players: [j('White'), j('Black')] });
    }
    return games;
  }
  /**
   * El resumen de una ronda, entero o nada: lo guardado; la ficha de Lichess; y, si Lichess tiene cerradas las fichas o falla, el PGN de la ronda, que va por otra puerta.
   * Antes, con las fichas cerradas, se daba por buena una ronda a medio llegar o ni se pedía: por eso salían una o dos partidas de nueve.
   */
  async function resumenDeRonda(r, vale) {
    const acabada = !!r.finished && !r.ongoing, ruta = '/api/broadcast/-/-/' + r.id;
    if (acabada) { const x = await resumenGuardado(r.id); if (x) return x; }
    if (A.tieneReciente(ruta, acabada ? 600000 : 15000)) {
      let rd = await A.pedirReciente(ruta, 'json', acabada ? 600000 : 15000).catch(() => null); if (rd && rd.parcial) rd = rd.entera ? await rd.entera.catch(() => null) : null;
      if (rd && rd.games && !rd.parcial && !A.deAntes(rd)) return guardarResumen(r.id, rd.games, acabada);
    }
    let fallo = null;
    if (!A.fichasCerradas()) { try { const rd = await A.pedir(ruta, 'json'); A.anotarReciente(ruta, rd); return guardarResumen(r.id, rd.games || [], acabada); } catch (e) { fallo = e; if (e && e.tipo === 'noExiste') return { games: [] }; } }
    if (!vale()) throw new A.ErrorDeDatos('dejado');
    if (!fallo || fallo.tipo !== 'red') {
      let partes = acabada ? partesAcabadas(r.id) : null;
      if (!partes) { partes = partesDe(await A.pedirPoco('/api/broadcast/round/' + r.id + '.pgn', () => {}, vale)); if (partes.length) apuntarPartes(r.id, partes); }
      return guardarResumen(r.id, juegosDeCabeceras(partes), acabada);
    }
    // Sin internet: lo último que se vio de esa ronda, si ya estaba terminada.
    const v = await A.conservado(ruta); if (v && acabada && terminada(v.games || [])) return guardarResumen(r.id, v.games, false);
    throw fallo;
  }
  const llano = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  /**
   * Todas las partidas de un jugador en un torneo, de la primera ronda a la última (Daniel, 19/12/2026). alLlegar(lista) se llama según aparecen.
   * La lista lleva .faltan: de cuántas rondas no se ha podido saber nada después de intentarlo tres veces.
   */
  async function partidasDe(tid, j, sigue, alLlegar) {
    let d = await A.pedirReciente('/api/broadcast/' + tid, 'json', 60000);
    if (d.incompleta) d = (await A.torneoComoSea(tid).catch(() => null)) || d;
    if (!sigue()) return []; recordarTorneo(d);
    // El número FIDE manda si está en los dos sitios. En algunas rondas falta: entonces vale el nombre, sin mirar tildes, comas ni mayúsculas.
    const suNombre = llano(j.name), es = (p) => !!p && (j.fideId && p.fideId ? String(p.fideId) === String(j.fideId) : !!suNombre && llano(p.name) === suNombre);
    const numRonda = (r) => { const m = /(\d+)/.exec(r.name || ''); return m ? +m[1] : Infinity; };
    const ordenar = (rs) => {
      const l = (rs || []).map((r, k) => ({ r, k })).filter(({ r }) => r.ongoing || r.finished);
      // «Ronda 1», «Ronda 2»… van por su número, aunque una se jugara otro día (V106; Daniel, 1/1/2027: por orden de ronda, no por fecha). Con otros nombres (desempates, semifinales), por la hora.
      const ns = l.map(({ r }) => (/^(?:round|ronda)\s*\d+$/i.test(String(r.name || '').trim()) ? numRonda(r) : 0)); if (ns.every(Boolean) && new Set(ns).size === ns.length) return l.sort((a, b) => numRonda(a.r) - numRonda(b.r)).map(({ r }) => r);
      return l.sort((a, b) => (a.r.startsAt && b.r.startsAt && a.r.startsAt !== b.r.startsAt ? a.r.startsAt - b.r.startsAt : numRonda(a.r) !== numRonda(b.r) ? numRonda(a.r) - numRonda(b.r) : a.k - b.k)).map(({ r }) => r);
    };
    let rondas = ordenar(d.rounds); const suyas = new Map();
    const lista = () => { const l = []; for (const r of rondas) for (const x of suyas.get(r.id) || []) l.push(x); return l; };
    const contar = () => { if (alLlegar && sigue()) alLlegar(lista()); };
    async function mirar(rs) {
      const cola = rs.slice(); let fallo = null;
      const uno = async () => {
        while (cola.length && sigue()) {
          const r = cola.shift();
          try {
            const x = await resumenDeRonda(r, sigue), l = [];
            for (const g of x.games) { const i = g.players.findIndex(es); if (i >= 0) l.push({ r, g, i, rival: g.players[1 - i] && g.players[1 - i].name ? g.players[1 - i] : { name: 'rival sin anunciar' } }); }
            suyas.set(r.id, l); if (l.length) contar();
          } catch (e) { if (e && e.tipo === 'dejado') return; fallo = e; }
        }
      };
      await Promise.all([uno(), uno()]); return fallo;
    }
    async function todas() {
      for (const pausa of [0, 2500, 9000]) {
        const faltan = rondas.filter((r) => !suyas.has(r.id)); if (!faltan.length || !sigue()) return;
        if (pausa) { if (navigator.onLine === false) return; await new Promise((ok) => setTimeout(ok, pausa)); if (!sigue()) return; }
        await mirar(faltan);
      }
    }
    await todas();
    // Lichess dice cuántas ha jugado. Si salen menos y las rondas no venían de su ficha, puede faltar alguna ronda: se saca la lista de sus propias partidas.
    if (sigue() && lista().length < (j.played || 0) && rondas.every((r) => suyas.has(r.id)) && (d.incompleta || d.deCopia || A.deAntes(d))) {
      const x = await torneoPorPgn(tid).catch(() => null); if (x && sigue() && x.rounds.length > rondas.length) { rondas = ordenar(x.rounds); await todas(); }
    }
    const salen = lista(); salen.faltan = rondas.filter((r) => !suyas.has(r.id)).length; return salen;
  }
  /** El PGN de una partida: el que ya se tenga, si ha terminado; si no, el de Lichess en este momento. Si Lichess no da la partida suelta, se saca del PGN de su ronda. */
  async function pgnDePartida(r, g) {
    const de = (l) => (l || []).find((x) => idDePartida(x.tags) === g.id), ya = RESULTADO[g.status] && de(partesAcabadas(r.id)); if (ya) return ya.pgn;
    for (const pausa of [0, 1500]) {
      if (pausa) await new Promise((ok) => setTimeout(ok, pausa));
      try { const t = await A.pedir('/api/study/' + r.id + '/' + g.id + '.pgn', 'pgn'); if (/\[White /.test(t)) return t; } catch (e) { if (e && e.tipo === 'noExiste') break; }
    }
    const l = partesDe(await A.pedirPoco('/api/broadcast/round/' + r.id + '.pgn', () => {})); if (l.length) apuntarPartes(r.id, l);
    const x = de(l); if (!x) throw new A.ErrorDeDatos('servidor'); return x.pgn;
  }
  /** Todas las partidas de un jugador en un solo PGN, de la primera ronda a la última (V106). buscadas(): la búsqueda de sus partidas, que puede estar todavía en marcha; otraVez(): la repite. */
  function exportarDeJugador(j, torneo, buscadas, otraVez) {
    const cfg = { titulo: 'Exportar sus partidas', varias: true, nombre: '', preparar: async () => {
      let ps = await buscadas(); if (ps.faltan) ps = await otraVez();
      const textos = new Array(ps.length); let k = 0, fallidas = 0;
      const uno = async () => { while (k < ps.length) { const i = k++; try { textos[i] = (await pgnDePartida(ps[i].r, ps[i].g)).trim(); } catch (e) { fallidas++; } } };
      await Promise.all([uno(), uno(), uno()]);
      const hechas = textos.filter(Boolean); if (!hechas.length) throw new A.ErrorDeDatos('servidor');
      const texto = hechas.join('\n\n') + '\n', hay = N.filtrarPGN(texto, {}).hay, t = torneo || nombreTorneo(N.leerEtiquetas(hechas[0]).BroadcastName || N.leerEtiquetas(hechas[0]).Event || '');
      cfg.nombre = N.nombreDeArchivo(j.name + ' ' + t);
      const falta = [fallidas ? partidasDichas(fallidas) : '', ps.faltan ? 'las partidas de ' + (ps.faltan === 1 ? 'una ronda' : ps.faltan + ' rondas') : ''].filter(Boolean).join(' y ');
      return { falta: falta ? 'No se han podido traer ' + falta : '', hay: { lichess: hay.analisis, tiempos: hay.tiempos }, generar: (op) => N.filtrarPGN(texto, { analisis: op.lichess, tiempos: op.tiempos }).texto };
    } };
    A.exportar(cfg);
  }
  function estadoPara(g, i) { if (g.status === '*') return estadoDePartida(g); const r = RESULTADO[g.status]; return !r ? 'sin empezar' : r === 'tablas' ? r : (g.status === '1-0') === (i === 0) ? 'ganada' : 'perdida'; }

  R.clasificacion = async function (args, sigue) {
    const tid = args[0], uno = args[1], nombre = nombresDeTorneo.get(tid);
    A.titulo(uno ? 'Jugador' : 'Clasificación'); A.cargando('Cargando la clasificación…');
    const t = await tablaDe(tid); await A.libre(); if (!sigue()) return;
    const enLichess = () => el('a', { class: 'enlaceFila', href: 'https://lichess.org/broadcast/-/' + encodeURIComponent(tid) + '#players', target: '_blank', rel: 'noopener', text: 'Abrir la clasificación en Lichess' });
    if (!t || !t.jugadores.length) {
      A.poner(nombre ? el('h2', { text: nombre }) : null, el('p', { class: 'nota', role: 'status', text: t ? 'Lichess todavía no tiene jugadores en este torneo.' : 'La clasificación de este torneo no está disponible en la aplicación. Puedes verla en la página de Lichess.' }), enLichess());
      return;
    }
    // Sin puntos (no ha terminado ninguna partida, o el torneo no los publica) el orden de Lichess no es una clasificación: se da como lista de jugadores.
    const conPuntos = t.jugadores.some((j) => j.score != null);
    const datosDe = (j) => {
      const puesto = conPuntos && j.rank ? j.rank : null;
      return { puesto, puntos: conPuntos ? puntosDichos(j.score || 0) : '', jugadas: partidasDichas(j.played || 0), elo: eloDicho(j) };
    };

    if (uno) {
      const j = t.jugadores.find((x) => idDe(x) === uno); if (!j) { A.reemplazar('clasificacion/' + tid); return; }
      ultimaPosicion = uno; A.titulo(j.name);
      const x = datosDe(j), rend = TIPOS_FIDE.filter(([k]) => j.performances && j.performances[k]);
      // Lo que se pregunta siempre, en una sola frase y lo primero que se oye: puesto, puntos y Elo.
      const frase = mayus1([x.puesto ? 'puesto ' + x.puesto + ' de ' + t.jugadores.length : '', x.puntos ? x.puntos + ' en ' + x.jugadas : x.jugadas, x.elo].filter(Boolean).join('. ').replace(/\. (\S)/g, (q, c) => '. ' + c.toUpperCase())) + '.';
      const resumen = el('p', { class: 'estado', tabindex: '-1', text: A.nombreDicho(j.name) + '. ' + frase });
      const fila = (k, v) => (v ? el('p', null, el('span', { class: 'nota', text: k + ': ' }), String(v)) : null);
      const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status', text: 'Buscando sus partidas…' }); let busqueda = null;
      const bExportar = el('button', { type: 'button', class: 'ambar', text: 'Exportar sus partidas', onclick: () => exportarDeJugador(j, nombresDeTorneo.get(tid) || '', () => busqueda, () => { bOtra.hidden = true; buscar(); return busqueda; }) });
      A.poner(resumen, el('section', { class: 'bloque datosJugador' },
        fila('Título', j.title ? mayus1(A.tituloDicho(j.title)) : ''), fila('Elo', j.rating), fila('País', j.fed ? A.paisDicho(j.fed) : ''), fila('Equipo', j.team),
        rend.map(([k, n]) => fila('Rendimiento' + (rend.length > 1 ? ' en ' + n : ''), j.performances[k].rating + (j.performances[k].isUncertain ? ' (provisional)' : ''))),
        conPuntos ? (j.tiebreaks || []).map((d) => fila(desempate(d), num(d.points))) : null),
      el('h2', { text: 'Sus partidas' }), nota,
      // Justo encima de la primera partida y desde el principio, para que nada se mueva cuando llegan (Daniel, 1/1/2027).
      el('div', { class: 'fila' }, bExportar), lista);
      A.foco = resumen;
      // Las partidas se añaden según llegan, cada una en su sitio, sin avisar ni mover el sitio del lector.
      const bOtra = el('button', { type: 'button', text: 'Buscar las que faltan', hidden: true, onclick: () => { nota.textContent = 'Buscando sus partidas…'; resumen.focus({ preventScroll: true }); bOtra.hidden = true; buscar(); } });
      lista.after(bOtra);
      const pintarSuyas = (ps) => ps.forEach(({ r, g, i, rival }, k) => {
        const clave = r.id + '/' + g.id; if ([...lista.children].some((x) => x.dataset.k === clave)) return;
        const ronda = A.nombreRonda(r.name), est = estadoPara(g, i), color = i === 0 ? 'con blancas' : 'con negras';
        lista.insertBefore(el('li', { 'data-k': clave }, el('button', { type: 'button', class: 'tarjeta' + (g.status === '*' ? ' viva' : ''), 'aria-label': ronda + ', ' + color + ' contra ' + A.nombreDicho(rival.name) + (rival.rating ? ', ' + rival.rating : '') + '. ' + mayus1(est) + '.', onclick: () => { despertarSonido(); A.ir('partida/' + r.id + '/' + g.id); } },
          el('strong', { text: nombreCorto(rival) }), el('span', { class: 'sub', text: ronda + ' · ' + color + ' · ' + est }))), lista.children[k] || null);
      });
      function buscar() {
        busqueda = partidasDe(tid, j, sigue, pintarSuyas);
        busqueda.then(async (ps) => {
          await A.libre(); if (!sigue()) return;
          pintarSuyas(ps); bOtra.hidden = !ps.faltan;
          // Sin ninguna partida no hay nada que exportar.
          if (!ps.length) { if (document.activeElement === bExportar) resumen.focus({ preventScroll: true }); bExportar.parentNode.hidden = true; } else bExportar.parentNode.hidden = false;
          nota.textContent = ((ps.length ? partidasDichas(ps.length) + '.' : ps.faltan ? '' : 'Todavía no ha jugado ninguna partida.') + (ps.faltan ? ' No se han podido traer las partidas de ' + (ps.faltan === 1 ? 'una ronda' : ps.faltan + ' rondas') + '.' : '')).trim();
        }, (e) => { if (sigue()) { nota.textContent = A.mensajeDeError(e); bOtra.hidden = false; } });
      }
      buscar();
      return;
    }

    const lista = el('ul', { class: 'lista posiciones' }), equipos = Array.isArray(t.equipos) && t.equipos.length ? t.equipos : null;
    const tarjeta = (j) => {
      const x = datosDe(j), id = idDe(j);
      // En la lista: puesto, título, nombre, Elo, país y puntos (Daniel, 19/12/2026). El Elo ganado, los desempates y las partidas, al tocar al jugador.
      const quien = [(x.puesto ? x.puesto + ', ' : '') + (j.title ? A.tituloDicho(j.title) + ' ' : '') + A.nombreDicho(j.name), j.rating ? 'Elo ' + j.rating : '', j.fed ? A.paisDicho(j.fed) : ''].filter(Boolean).join(', ');
      return el('li', null, el('button', { type: 'button', class: 'tarjeta puesto', 'data-p': id, onclick: () => A.ir('clasificacion/' + tid + '/' + encodeURIComponent(id)),
        'aria-label': quien + '.' + (x.puntos ? ' ' + mayus1(x.puntos) + ' en ' + x.jugadas + '.' : '') },
      el('span', { class: 'num', text: x.puesto || '' }), el('strong', { text: nombreCorto(j) }), el('span', { class: 'pts', text: conPuntos ? puntosVistos(j.score || 0) : '' }),
      el('span', { class: 'sub', text: [A.paisDicho(j.fed), partidasDichas(j.played || 0)].filter(Boolean).join(' · ') })));
    };
    const verEquipo = async (q) => {
      const d = await A.pedirReciente('/api/broadcast/' + tid, 'json', 60000).catch(() => null), ronda = (id) => { const r = d && (d.rounds || []).find((y) => y.id === id); return r ? A.nombreRonda(r.name) + ', ' : ''; };
      if (!sigue()) return;
      A.ventana(q.name, [el('p', { text: puntosDichos(q.mp) + ' de encuentro y ' + puntosDichos(q.gp) + ' de tablero.' + (q.averageRating ? ' Elo medio: ' + q.averageRating + '.' : '') }), el('h3', { text: 'Encuentros' }),
        el('div', { class: 'columna' }, (q.matches || []).map((m) => el('p', { text: ronda(m.roundId) + 'contra ' + m.opponent + ': ' + (m.points === '1' ? 'ganado' : m.points === '0' ? 'perdido' : m.points ? 'empatado' : 'sin terminar') + (m.gp != null ? ', ' + puntosDichos(m.gp) : '') + '.' }))),
        el('h3', { text: 'Jugadores' }), el('div', { class: 'columna' }, (q.players || []).map((j) => el('p', { text: A.nombreDicho(j.name) + (j.rating ? ', ' + j.rating : '') + (j.score != null ? ': ' + puntosDichos(j.score) + ' en ' + partidasDichas(j.played || 0) : '') + '.' })))], null, 'datos');
    };
    const tarjetaEquipo = (q, i) => el('li', null, el('button', { type: 'button', class: 'tarjeta puesto', onclick: () => verEquipo(q), 'aria-label': (i + 1) + ', ' + q.name + '. ' + puntosDichos(q.mp) + ' de encuentro, ' + puntosDichos(q.gp) + ' de tablero.' },
      el('span', { class: 'num', text: i + 1 }), el('strong', { text: q.name }), el('span', { class: 'pts', text: puntosVistos(q.mp) }), el('span', { class: 'sub', text: num(q.gp) + ' puntos de tablero' })));
    let ver = 'jugadores';
    const cab = el('h2', { class: 'cabSeccion' });
    const pintar = () => { cab.textContent = ver === 'equipos' ? 'Clasificación por equipos' : conPuntos ? 'Clasificación' : 'Jugadores'; lista.replaceChildren(...(ver === 'equipos' ? equipos.map(tarjetaEquipo) : t.jugadores.map(tarjeta))); };
    const bs = [['jugadores', 'Jugadores'], ['equipos', 'Equipos']].map(([k, n]) => el('button', { type: 'button', text: n, onclick: () => { ver = k; marcar(); pintar(); A.decir(cab.textContent + '.'); } }));
    const marcar = () => bs.forEach((b, i) => { const si = ver === ['jugadores', 'equipos'][i]; b.classList.toggle('activo', si); b.setAttribute('aria-label', b.textContent + (si ? ', sección abierta' : '')); });
    marcar(); pintar();
    if (!conPuntos) A.titulo('Jugadores');
    A.poner(nombre ? el('p', { class: 'nota', text: nombre }) : null, equipos ? el('div', { class: 'secciones' }, bs) : null, cab,
      el('p', { class: 'nota', text: (conPuntos ? 'Calculada por Lichess; puede variar respecto a la oficial. ' : 'Todavía no hay puntos. ') + 'Datos del ' + A.fechaYHora(t.hora) + '.' }), lista, enLichess());
    if (ultimaPosicion) { A.foco = [...lista.querySelectorAll('[data-p]')].find((b) => b.dataset.p === ultimaPosicion) || null; ultimaPosicion = null; }
  };

  // ---------- Partidas de la ronda ya traídas ----------
  /**
   * El PGN de la ronda entera se trae una vez, en segundo plano, cuando ya se ve la lista de partidas. Con él, una partida TERMINADA se abre al instante,
   * sin esperar a Lichess. Las partidas en juego no lo usan nunca: esas se piden siempre en el momento, para que la posición sea la real.
   * Solo se usa una partida de aquí si se reconoce sin duda (por su dirección de Lichess o, si no la trae, por sus dos jugadores, únicos en la ronda)
   * y su resultado es el mismo que da Lichess en la lista.
   */
  const rondasTraidas = new Map();
  // Mientras llega la copia nueva de la ronda vale la anterior.
  function traerRonda(rid, games) {
    // Con partidas en juego y una ronda de tamaño normal se renueva más a menudo, para poder abrirlas también al instante.
    const r0 = rondasTraidas.get(rid), gs = games || [], vivas = gs.length <= 80 && gs.some((g) => g.status === '*');
    if ((r0 && Date.now() - r0.hora < (vivas ? 60000 : 120000)) || !gs.some((g) => RESULTADO[g.status] || g.status === '*') || gs.length > 250) return;
    const r = { hora: Date.now(), partes: r0 ? r0.partes : null };
    rondasTraidas.set(rid, r);
    if (rondasTraidas.size > 6) rondasTraidas.delete(rondasTraidas.keys().next().value);
    A.pedir('/api/broadcast/round/' + rid + '.pgn', 'pgn', { fondo: true }).then((texto) => { r.partes = N.partirPGN(texto).map((x) => ({ pgn: x, tags: N.leerEtiquetas(x) })); }, () => { if (!r0) rondasTraidas.delete(rid); else rondasTraidas.set(rid, r0); });
  }
  /**
   * Una partida EN JUEGO abierta al instante con la copia de la ronda, pero solo si su posición es exactamente la que Lichess acaba de dar en la lista
   * (o le falta justo la última jugada, que también viene en la lista). Si no coincide, se pide a Lichess como siempre.
   */
  function partidaVivaTraida(rid, g) {
    if (!g || g.status !== '*' || !g.fen || aj.lichess || aj.verEvals) return null;
    const p = reconocer(rid, g); if (!p) return null;
    const igual = (fen) => fen.split(' ').slice(0, 2).join(' ') === String(g.fen).split(' ').slice(0, 2).join(' ');
    try {
      const l = N.leerPGN(p.pgn); if (l.errores.length) return null;
      const fin = N.finalDeLinea(l.arbol.raiz); if (igual(fin.fen)) return p.pgn;
      const u = String(g.lastMove || ''); if (u.length < 4) return null;
      const n = N.agregar(l.arbol, fin, { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }, {});
      return n && igual(n.fen) ? N.escribirPGN(l.arbol, l.tags, { mios: true, tiempos: true }) : null;
    } catch (e) { return null; }
  }
  // ---------- La ficha de la ronda y del torneo, por otro camino (V87) ----------
  const idDePartida = (t) => [t.GameURL, t.ChapterURL, t.Site].map((u) => (/\/(\w{8})$/.exec(u || '') || [])[1]).find(Boolean);
  // Cuando Lichess no da la ficha de la ronda (espera), se arma con el PGN de la ronda, que va por otra puerta: mismas partidas, jugadores, resultados, posiciones y relojes.
  const posiciones = new Map(), vistas = new Map();
  /**
   * Cuándo vio la aplicación por primera vez la posición en la que está una partida (V88). Es lo que hace correr su reloj cuando Lichess no dice cuánto lleva pensando el jugador:
   * exacto si la jugada llegó estando delante (en la lista de la ronda, en la partida o por la conexión abierta), y lo más que se puede saber si ya estaba hecha.
   * Va por la posición, no por el texto del PGN: el mismo momento de la partida llega escrito de varias maneras según por dónde venga.
   */
  function vistaDesde(id, fen, ultima, cuando) {
    // De cada partida se guardan sus últimas posiciones, no solo una: una copia de la ronda que va unas jugadas por detrás no borra lo que ya se sabía de la posición de verdad.
    const k = fen + '|' + (ultima || ''); let m = vistas.get(id);
    if (!m) { m = new Map(); vistas.set(id, m); if (vistas.size > 600) vistas.delete(vistas.keys().next().value); }
    if (m.has(k)) return m.get(k);
    const desde = cuando || Date.now(); m.set(k, desde); if (m.size > 6) m.delete(m.keys().next().value);
    return desde;
  }
  async function posicionDe(id, pgn, cuando) {
    const g = posiciones.get(id); if (g && g.pgn === pgn) return g.x;
    // desde: cuándo se vio por primera vez esta posición. El PGN no dice cuánto lleva pensando el jugador; es lo más que se puede saber (exacto si la jugada llegó estando delante).
    const ahora = cuando || Date.now(); let x = { desde: ahora };
    try {
      const l = N.leerPGN(pgn), fin = N.finalDeLinea(l.arbol.raiz), clk = { w: null, b: null };
      for (let n = fin; n && n.padre && (clk.w == null || clk.b == null); n = n.padre) if (n.clk != null && clk[n.color] == null) clk[n.color] = n.clk;
      const ultima = fin.padre ? (fin.from || '') + (fin.to || '') + (fin.promotion || '') : undefined;
      x = { fen: fin.fen, lastMove: ultima, clk, empezada: !!fin.padre, desde: vistaDesde(id, fin.fen, ultima, ahora) };
    } catch (e) { /* una partida que no se puede leer: sin tablerito */ }
    posiciones.set(id, { pgn, x }); if (posiciones.size > 400) posiciones.delete(posiciones.keys().next().value);
    return x;
  }
  /** Lo que se sepa del torneo y de la ronda: por la lista de torneos o por lo visto antes. */
  async function sabidoDeRonda(rid) {
    const antes = await A.conservado('/api/broadcast/-/-/' + rid); if (antes && antes.tour && antes.round) return { tour: antes.tour, round: antes.round, games: antes.games || [] };
    const t = await cargarTop().catch(() => null), l = t ? (t.active || []).concat((t.past && t.past.currentPageResults) || []) : [];
    for (const x of l) for (const r of [x.round, x.roundToLink]) if (r && r.id === rid) return { tour: x.tour, round: r, games: [] };
    const s = rondasSabidas.get(rid); return s ? { tour: s.tour, round: s.round, games: [] } : null;
  }
  // La última ronda armada así, por ronda: volver a la lista o abrir una partida no espera a otra descarga (el PGN de una ronda tarda); se enseña esa y se pone al día en seguida.
  const ultimasPorPgn = new Map();
  /** Arma la ficha de una ronda con las partidas de su PGN. parcial: todavía no han llegado todas. */
  async function armarRonda(rid, partes, parcial) {
    const s = await sabidoDeRonda(rid), dato = (x) => (x && !/^[?-]*$/.test(x) ? x : undefined), games = [];
    let t0 = performance.now();
    for (const { pgn, tags: t } of partes) {
      const id = idDePartida(t); if (!id || games.some((g) => g.id === id)) continue;
      const p = await posicionDe(id, pgn), vieja = s && s.games.find((g) => g.id === id);
      const jug = (c, i) => Object.assign({}, vieja && vieja.players && vieja.players[i] && vieja.players[i].name === t[c] ? vieja.players[i] : {}, { name: t[c] || '?', title: dato(t[c + 'Title']), rating: +t[c + 'Elo'] || undefined, fideId: +t[c + 'FideId'] || undefined, clock: undefined },
        dato(t[c + 'Team']) ? { team: t[c + 'Team'] } : {}, p.clk && p.clk[c === 'White' ? 'w' : 'b'] != null ? { clock: Math.round(p.clk[c === 'White' ? 'w' : 'b'] * 100) } : {});
      games.push({ id, name: (t.White || '?') + ' - ' + (t.Black || '?'), fen: p.fen, lastMove: p.lastMove, sinLeer: !p.fen, visto: p.desde, status: (t.Result || '*').replace('1/2-1/2', '½-½'), players: [jug('White', 0), jug('Black', 1)] });
      if (performance.now() - t0 > 40) { await new Promise((ok) => setTimeout(ok, 0)); t0 = performance.now(); }
    }
    if (!games.length) return null;
    const vivas = games.some((g) => g.status === '*'), movidas = games.some((g) => g.lastMove), t1 = partes[0].tags;
    // Sin ficha, el nombre de la ronda es el principio de «Event» («Round 8: Blancas - Negras»).
    const base = s ? s.round : { id: rid, name: (/^(.{1,40}?):\s/.exec(t1.Event || '') || [])[1] || (t1.Round ? 'Round ' + String(t1.Round).split('.')[0] : 'Ronda') };
    // Con solo las primeras partidas no se puede decir que la ronda haya terminado: se deja lo que se sabía.
    return { tour: s ? s.tour : { id: '', name: t1.BroadcastName || t1.Event || 'Torneo' }, round: Object.assign({}, base, parcial && !vivas ? {} : { ongoing: vivas && (movidas || !!base.ongoing), finished: !vivas }),
      games, porPgn: true, hora: Date.now(), parcial: !!parcial };
  }
  const partesDe = (texto) => N.partirPGN(texto).map((x) => ({ pgn: x, tags: N.leerEtiquetas(x) }));
  function apuntarPartes(rid, partes) { rondasTraidas.delete(rid); rondasTraidas.set(rid, { hora: Date.now(), partes }); if (rondasTraidas.size > 6) rondasTraidas.delete(rondasTraidas.keys().next().value); }
  // Las rondas sacadas del PGN de un torneo entero (V105): están completas y no hace falta volver a bajarlas.
  const partesDelTorneo = new Map();
  /** Las partidas de una ronda ya terminada, si se han bajado hace poco y todas tienen resultado. */
  function partesAcabadas(rid) {
    const t = rondasTraidas.get(rid), l = partesDelTorneo.get(rid) || (t && t.partes && Date.now() - t.hora < 600000 ? t.partes : null);
    return l && l.length && l.every((x) => RESULTADO[x.tags.Result]) ? l : null;
  }
  /** La copia de la ficha del torneo (sus rondas y sus grupos) que guarda la tarea automática del repositorio, con lo que diga la lista de torneos puesto al día. null si no la hay (V105). */
  async function copiaDe(id) {
    const c = await traer(COPIAS.replace(/c\/$/, 't/') + id + '.json', 5000).catch(() => null), x = c && c.dato; if (!x || !x.tour || !(x.rounds || []).length) return null;
    const v = tarjetasDe(await cargarTop().catch(() => null)).find((y) => y.tour.id === id), nuevas = v ? [v.round, v.roundToLink].filter((r, i, s) => r && s.findIndex((k) => k && k.id === r.id) === i) : [];
    const d = Object.assign({}, x, { rounds: rondasAlDia(x.rounds, nuevas), group: x.group && x.group.tours && x.group.tours.length > 1 ? x.group : gruposVistos.get(id), hora: c.hora, deCopia: true }); recordarTorneo(d); return d;
  }
  const porPgn = new Map();
  /**
   * El torneo sacado de sus propias partidas (V105): el PGN del torneo entero dice de qué ronda es cada una. Es el último recurso, cuando Lichess no da la ficha y el torneo no está
   * ni en la copia ni en la lista general: siempre está, pero en un abierto grande tarda (diez partidas por segundo). pronto: si tarda más de seis segundos, se da con las rondas que haya («incompleta»).
   */
  function torneoPorPgn(id, pronto) {
    let e = porPgn.get(id);
    if (!e) {
      const rs = new Map(); let hechas = 0, nombre = '', armado = 0;
      e = { alTener: [], hecho: null };
      const armar = (texto, todo) => {
        const l = N.partirPGN(texto); if (!todo) l.pop();
        for (; hechas < l.length; hechas++) {
          const t = N.leerEtiquetas(l[hechas]), m = /\/broadcast\/[^/]+\/([^/]+)\/(\w{8})(?:\/\w{8})?$/.exec(t.BroadcastURL || t.GameURL || ''); if (!m) continue; nombre = t.BroadcastName || nombre;
          if (!rs.has(m[2])) rs.set(m[2], { slug: m[1], partes: [] }); rs.get(m[2]).partes.push({ pgn: l[hechas], tags: t });
        }
        const ids = [...rs.keys()], ficha = (rid, i) => {
          const { slug, partes } = rs.get(rid), t = partes[0].tags, f = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(t.UTCDate || t.Date || ''), quedan = partes.some((x) => !RESULTADO[x.tags.Result]), n = String(t.Round || '').split('.')[0];
          // Una partida sin resultado en una ronda que no es la última es una que nadie cerró, no una en juego.
          const viva = todo && quedan && i === ids.length - 1 && !(f && Date.now() - Date.UTC(+f[1], f[2] - 1, +f[3]) > 2 * 864e5), nom = slug && slug !== '-' ? slug.replace(/-/g, ' ') : /^\d+$/.test(n) ? 'Ronda ' + n : 'Ronda ' + (i + 1);
          return { id: rid, name: nom.charAt(0).toUpperCase() + nom.slice(1), slug, startsAt: f ? Date.UTC(+f[1], f[2] - 1, +f[3], 12) : undefined, ongoing: viva, finished: !viva };
        };
        // La última puede estar a medias mientras se baja.
        const rounds = ids.map(ficha).slice(0, todo ? undefined : -1); if (!rounds.length) return null;
        for (const r of rounds) { const p = rs.get(r.id).partes; if (r.finished && !partesDelTorneo.has(r.id)) { partesDelTorneo.set(r.id, p); guardarResumen(r.id, juegosDeCabeceras(p), true); } }
        while (partesDelTorneo.size > 60) partesDelTorneo.delete(partesDelTorneo.keys().next().value);
        const v = [...torneosVistos.values()].find((x) => x.tour.id === id);
        const d = { tour: v ? v.tour : { id, name: nombre || nombresDeTorneo.get(id) || 'Torneo', info: {} }, rounds, defaultRoundId: rounds[rounds.length - 1].id, group: gruposVistos.get(id), hora: Date.now(), porPgn: true }; recordarTorneo(d); return d;
      };
      e.fin = A.pedirPoco('/api/broadcast/' + id + '.pgn', (t) => { const h = performance.now(); if (h - armado < 1500 || !e.alTener.length) return; armado = h; const d = armar(t, false); if (d) e.alTener.splice(0).forEach((f) => f(Object.assign(d, { incompleta: true }))); })
        .then((t) => { const d = armar(t, true); if (d) A.anotarReciente('/api/broadcast/' + id, d); return d; });
      porPgn.set(id, e); const quitar = () => { if (porPgn.get(id) === e) porPgn.delete(id); }; e.fin.then(quitar, quitar);
    }
    return pronto ? Promise.race([e.fin, new Promise((ok) => setTimeout(() => e.alTener.push(ok), 6000))]) : e.fin;
  }
  /**
   * El torneo con todas sus rondas, venga de donde venga (V105): la copia, la lista general de Lichess y, si no está en ninguna, sus propias partidas. aplicar(d): cada vez que se sabe más.
   * null solo si no hay manera.
   */
  A.torneoComoSea = async function (id, aplicar) {
    const c = await copiaDe(id); if (c) { if (aplicar) aplicar(c); if (c.rounds.every((r) => r.finished)) { A.anotarReciente('/api/broadcast/' + id, c); return c; } }
    const x = await A.torneoEntero(id, aplicar).catch(() => null); if (x && x.rounds.length) return x;
    if (c) return c;
    const p = await torneoPorPgn(id).catch(() => null); if (p && aplicar) aplicar(p); return p;
  };
  /**
   * La ronda, por su PGN. Lichess lo manda poco a poco (unas diez partidas por segundo, medido el 23/12/2026): la promesa se cumple con las primeras partidas (res.parcial)
   * en cuanto hay ocho o pasa un segundo, y res.entera se cumple con todas. Entonces el mismo objeto queda completo, para quien ya lo tenga en la pantalla.
   */
  function rondaPorPgn(rid) {
    return new Promise((ok, mal) => {
      let dado = null, armando = false, t0 = 0, ultimo = 0;
      const entera = (async () => {
        // Una ronda terminada que se acaba de bajar (con el torneo entero, o al buscar las partidas de un jugador) no se vuelve a pedir: primero salen ocho partidas y después todas (V105).
        const ya = partesAcabadas(rid);
        if (ya) {
          const dar = async () => { const res = await armarRonda(rid, ya, false); if (!res) return null; ultimasPorPgn.delete(rid); ultimasPorPgn.set(rid, dado ? Object.assign(dado, res) : res); const fin = ultimasPorPgn.get(rid); delete fin.entera; delete fin.alCrecer; return fin; };
          if (ya.length > 16) { const p = await armarRonda(rid, ya.slice(0, 8), true); if (p) { dado = p; p.entera = entera; ok(p); } }
          return dar();
        }
        const texto = await A.pedirPoco('/api/broadcast/round/' + rid + '.pgn', (t) => {
          const ahora = performance.now(); if (!t0) t0 = ahora;
          // Después de las primeras, la lista crece cada segundo y medio (res.alCrecer avisa a la pantalla).
          if (armando || (dado && ahora - ultimo < 1500)) return;
          // La última puede estar a medias: no se cuenta.
          const l = N.partirPGN(t).slice(0, -1);
          if (dado ? l.length <= dado.games.length : l.length < 8 && !(l.length && ahora - t0 > 1000)) return;
          armando = true; ultimo = ahora;
          armarRonda(rid, l.map((x) => ({ pgn: x, tags: N.leerEtiquetas(x) })), true).then((res) => {
            armando = false; if (!res) return;
            if (!dado) { dado = res; res.entera = entera; ok(res); }
            else if (dado.parcial) { const avisar = dado.alCrecer; Object.assign(dado, res, { entera, alCrecer: avisar }); if (avisar) avisar(); }
          }, () => { armando = false; });
        });
        const partes = partesDe(texto); if (!partes.length) return null;
        rondasTraidas.set(rid, { hora: Date.now(), partes }); if (rondasTraidas.size > 6) rondasTraidas.delete(rondasTraidas.keys().next().value);
        const res = await armarRonda(rid, partes, false); if (!res) return null;
        const fin = dado ? Object.assign(dado, res) : res; delete fin.entera; delete fin.alCrecer;
        ultimasPorPgn.delete(rid); ultimasPorPgn.set(rid, fin); if (ultimasPorPgn.size > 8) ultimasPorPgn.delete(ultimasPorPgn.keys().next().value);
        return fin;
      })();
      entera.then((res) => { if (!dado) { dado = res || {}; ok(res); } }, (e) => { if (!dado) mal(e); });
    });
  }
  // ---------- La lista general de torneos de Lichess (V87) ----------
  // Solo se usa cuando Lichess no da la ficha de un torneo: trae los torneos en marcha, cada uno con todas sus rondas y el nombre de su grupo (unos 300 KB; llega poco a poco,
  // de 3 a 8 segundos, medido el 23/12/2026). Se guarda cinco minutos. Cuenta como una descarga.
  let indice = null;
  function cargarIndice() {
    if (indice && Date.now() - indice.hora < 300000) return indice;
    const ix = { hora: Date.now(), mapa: new Map(), fin: null };
    ix.fin = A.conTurno(false, async () => {
      const corte = new AbortController(), tope = setTimeout(() => corte.abort(), 25000);
      try {
        const r = await fetch('https://lichess.org/api/broadcast?nb=100', { signal: corte.signal, headers: { Accept: 'application/x-ndjson' } });
        if (!r.ok) throw new A.ErrorDeDatos(r.status === 429 ? 'espera' : 'servidor');
        const poner = (l) => { if (!l.trim()) return; try { const d = JSON.parse(l); if (d && d.tour && d.tour.id) ix.mapa.set(d.tour.id, d); } catch (e) { /* una línea a medias */ } };
        if (r.body && r.body.getReader && window.TextDecoder) {
          const lector = r.body.getReader(), dec = new TextDecoder(); let buf = '';
          for (;;) { const { value, done } = await lector.read(); if (done) break; buf += dec.decode(value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(poner); }
          poner(buf);
        } else (await r.text()).split('\n').forEach(poner);
        A.apuntar('lista general de torneos: ' + ix.mapa.size);
        return ix.mapa;
      } catch (e) { throw e instanceof A.ErrorDeDatos ? e : new A.ErrorDeDatos('red'); } finally { clearTimeout(tope); }
    });
    ix.fin.catch(() => { if (indice === ix) indice = null; });
    indice = ix; return ix;
  }
  function torneoDelIndice(ix, id) {
    const x = ix.mapa.get(id); if (!x) return null;
    const g = typeof x.group === 'string' ? x.group : '', hermanos = g ? [...ix.mapa.values()].filter((y) => y.group === g) : [];
    // En la ficha, Lichess da a cada grupo su nombre corto («Open A»): es el nombre del torneo sin el del conjunto.
    const corto = (n) => (n.startsWith(g) ? n.slice(g.length).replace(/^[\s|:,·\-–—]+/, '') : '') || n;
    return { tour: x.tour, rounds: x.rounds || [], defaultRoundId: x.defaultRoundId, group: hermanos.length > 1 ? { name: g, tours: hermanos.map((y) => { const rs = y.rounds || []; return { id: y.tour.id, name: corto(y.tour.name), active: rs.some((r) => !r.finished), live: rs.some((r) => r.ongoing), empezado: rs.some((r) => r.ongoing || r.finished) }; }) } : undefined };
  }
  /**
   * El torneo entero (todas sus rondas y los demás grupos), sacado de la lista general. aplicar(d) se llama en cuanto llega el torneo y otra vez si después llegan más grupos.
   * Devuelve una promesa con lo último, o con null si el torneo no está en la lista.
   */
  A.torneoEntero = function (id, aplicar) {
    const ix = cargarIndice(); let dado = '';
    const mirar = () => { const d = torneoDelIndice(ix, id); if (!d) return null; const firma = d.rounds.length + '|' + (d.group ? d.group.tours.length : 0); if (firma !== dado) { dado = firma; if (aplicar) aplicar(d); } return d; };
    const t = aplicar ? setInterval(mirar, 500) : 0;
    return ix.fin.then(() => {}, () => {}).then(() => { clearInterval(t); const d = mirar(); if (d) A.anotarReciente('/api/broadcast/' + id, d); return d; });
  };
  /** Las rondas que se tenían, con las que acaban de llegar puestas al día. La primera de las nuevas es la que Lichess da como actual (la primera sin terminar): las anteriores han terminado. */
  function rondasAlDia(viejas, nuevas) {
    const l = viejas.map((r) => nuevas.find((n) => n.id === r.id) || r);
    for (const n of nuevas) if (!l.some((r) => r.id === n.id)) l.push(n);
    const k = nuevas[0] ? l.findIndex((r) => r.id === nuevas[0].id) : -1;
    return l.map((r, i) => (i < k && !nuevas.some((n) => n.id === r.id) && (r.ongoing || !r.finished) ? Object.assign({}, r, { ongoing: false, finished: true }) : r));
  }
  const enMarcha = new Map();
  /** nueva: no vale la última ronda armada; se descarga otra vez. */
  A.alterna = async function (ruta, nueva) {
    const m = /^\/api\/broadcast\/-\/-\/(\w+)$/.exec(ruta), t = /^\/api\/broadcast\/(\w{8})$/.exec(ruta);
    if (m && !nueva) { const u = ultimasPorPgn.get(m[1]); if (u && Date.now() - u.hora < 600000) return u; }
    if (m) {
      // Una sola descarga por ronda a la vez: quien llegue mientras tanto recibe la misma.
      if (!enMarcha.has(m[1])) { const p = rondaPorPgn(m[1]), quitar = () => { if (enMarcha.get(m[1]) === p) enMarcha.delete(m[1]); }; enMarcha.set(m[1], p); p.then((res) => (res && res.entera ? res.entera : null)).then(quitar, quitar); }
      return enMarcha.get(m[1]);
    }
    if (!t) return null;
    // El torneo: lo que se vio de él en una lista (su ronda actual) y, si se abrió antes, sus rondas de entonces. Sale al instante; «incompleta» pide completarlo con la lista general.
    const id = t[1], top = await cargarTop().catch(() => null), l = top ? (top.active || []).concat((top.past && top.past.currentPageResults) || []) : [];
    const x = l.find((y) => y.tour.id === id) || torneosVistos.get(id), nuevas = x ? [x.round, x.roundToLink].filter((r, i, s) => r && s.findIndex((k) => k && k.id === r.id) === i) : [];
    const antes = await A.conservado(ruta), group = (antes && antes.group) || gruposVistos.get(id);
    if (antes && (antes.rounds || []).length) return Object.assign({}, antes, x ? { tour: x.tour } : {}, { group, rounds: rondasAlDia(antes.rounds, nuevas), incompleta: Date.now() - (A.deAntes(antes) || 0) > 600000 });
    if (x && nuevas.length) return { tour: x.tour, rounds: nuevas.slice().sort((a, b) => (a.startsAt || 0) - (b.startsAt || 0)), defaultRoundId: (x.roundToLink || x.round).id, group, incompleta: true };
    // Un grupo que no sale en la lista (Lichess solo enseña uno de cada torneo; V105): la copia, la lista general o, si no está en ninguna, sus propias partidas.
    const c = await copiaDe(id); if (c) return c.rounds.every((r) => r.finished) ? c : Object.assign({}, c, { incompleta: true });
    return (await A.torneoPronto(id)) || torneoPorPgn(id, true);
  };
  /** El torneo, en cuanto llega su línea de la lista general, sin esperar al resto («incompleta»: pueden faltar grupos). null si no está en la lista. */
  A.torneoPronto = function (id) {
    const ix = cargarIndice();
    return new Promise((ok) => {
      let dado = false, t = 0;
      const mirar = (acabada) => { if (dado) return; const d = torneoDelIndice(ix, id); if (d || acabada) { dado = true; clearInterval(t); ok(d ? Object.assign(d, { incompleta: !acabada }) : null); } };
      t = setInterval(() => mirar(false), 150);
      ix.fin.then(() => {}, () => {}).then(() => mirar(true));
      mirar(false);
    });
  };
  function partidaTraida(rid, g) {
    if (!g || !RESULTADO[g.status]) return null;
    const p = reconocer(rid, g);
    return p && (p.tags.Result || '').replace('1/2-1/2', '½-½') === g.status.replace('1/2-1/2', '½-½') ? p.pgn : null;
  }
  function reconocer(rid, g) {
    const r = rondasTraidas.get(rid);
    if (!r || !r.partes) return null;
    const fin = '/' + g.id;
    let c = r.partes.filter((x) => [x.tags.GameURL, x.tags.ChapterURL, x.tags.Site].some((u) => u && u.endsWith(fin)));
    if (c.length !== 1) {
      const w = g.players && g.players[0] && g.players[0].name, n = g.players && g.players[1] && g.players[1].name;
      c = w && n ? r.partes.filter((x) => x.tags.White === w && x.tags.Black === n) : [];
    }
    return c.length === 1 ? c[0] : null;
  }

  // ---------- Partida retransmitida ----------
  R.partida = async function (args, sigue) {
    const rid = args[0], gid = args[1], clave = rid + '/' + gid;
    A.titulo('Partida'); A.cargando('Cargando partida…');
    // Lo que quedó sin guardar (si el teléfono cerró la aplicación o se fue a Ajustes) se recupera.
    const ruta = 'partida/' + clave, borrador = A.borradores.leer(ruta), vista = A.portapapeles.todas().find((x) => x.ruta === ruta && x.pgn), guardado = borrador || vista;
    let rd = null, pgn = null, sinRed = false, deAntes = 0, deCopia = false;
    const rutaRonda = '/api/broadcast/-/-/' + rid, rutaPgn = '/api/study/' + rid + '/' + gid + '.pgn';
    ultimaPartida = gid; const deBuscar = A.vuelveDeBuscar();
    try {
      // Si la lista de la ronda se acaba de ver y la partida ya terminó y está traída, no se pide nada: se abre al instante.
      if (!deBuscar && A.tieneReciente(rutaRonda, 20000)) {
        rd = await A.pedirReciente(rutaRonda, 'json', 20000);
        const g0 = (rd.games || []).find((x) => x.id === gid);
        pgn = partidaTraida(rid, g0) || partidaVivaTraida(rid, g0) || await A.pedir(rutaPgn, 'pgn');
      } else [rd, pgn] = await Promise.all([A.pedirReciente(rutaRonda, 'json', deBuscar ? 0 : 20000), A.pedir(rutaPgn, 'pgn')]);
      { const g0 = rd && (rd.games || []).find((x) => x.id === gid); deAntes = g0 && RESULTADO[g0.status] ? 0 : A.deAntes(rd); }
    } catch (e) {
      // Lichess no contesta (V87): la partida sale como estaba, con la ronda que se tenía, y se pone al día sola en cuanto vuelva.
      const pasa = e && ['red', 'espera', 'servidor'].includes(e.tipo), rd1 = pasa ? rd || await A.pedirReciente(rutaRonda, 'json', 20000).catch(() => null) : null;
      const g1 = rd1 && (rd1.games || []).find((x) => x.id === gid), p1 = g1 && reconocer(rid, g1), copia = (vista && vista.pgn) || (p1 && p1.pgn);
      if (g1 && copia) {
        // Si la copia es la partida entera (ya tiene su resultado), no falta nada y no se avisa de nada. Si no, se enseña hasta donde llega, se avisa y se sigue preguntando:
        // aunque la lista que se tenía la dé por terminada, aquí cuenta como en juego hasta que llegue el final.
        const entera = /\[Result "(1-0|0-1|1\/2-1\/2)"\]/.test(copia);
        rd = entera || g1.status === '*' ? rd1 : Object.assign({}, rd1, { games: rd1.games.map((x) => (x === g1 ? Object.assign({}, x, { status: '*' }) : x)) });
        pgn = copia; deCopia = true; deAntes = entera ? 0 : A.deAntes(rd1) || Date.now();
      }
      else if (guardado) { sinRed = true; if (e && e.tipo === 'espera') setTimeout(() => { if (sigue() && !vig.sucia() && !A.conVentana()) A.otraVez(); }, A.faltaEspera()); }
      else throw e;
    }
    await A.libre(); if (!sigue()) return;
    const arbol = N.nuevoArbol();
    const L = { g: rd ? (rd.games || []).find((x) => x.id === gid) || null : null, llegada: Date.now(), tags: {}, vivo: false };
    // El análisis de Lichess (variantes, comentarios y valoraciones) solo entra si se ha pedido en Ajustes.
    const opSinc = () => (sinRed ? { propio: true } : { lichess: aj.lichess, valoraciones: aj.verEvals });
    let s = N.sincronizarOficial(arbol, sinRed ? guardado.pgn : pgn, opSinc()); L.tags = s.tags;
    // La ronda armada con su PGN llega poco a poco (V87) y esta partida puede no haber llegado todavía en la lista: pasa al volver a la aplicación estando en una partida, cuando el
    // teléfono la carga de nuevo y Lichess no da la ficha. En la V87 se abría entonces como si no estuviera en juego: sin reloj que corriera y sin jugadas nuevas, parada hasta volver a entrar.
    // Ahora manda la propia partida (V88): si su PGN, recién pedido, dice que sigue en juego, está en juego; la lista completa pone después la mesa y lo demás.
    const listaEntera = !sinRed && rd && rd.parcial && rd.entera ? rd.entera : null;
    if (listaEntera && !deCopia && !L.g && (L.tags.Result || '*') === '*') {
      const dato = (x) => (x && !/^[?-]*$/.test(x) ? x : undefined);
      L.g = { id: gid, name: (L.tags.White || '?') + ' - ' + (L.tags.Black || '?'), status: '*', players: ['White', 'Black'].map((c) => ({ name: L.tags[c] || '?', title: dato(L.tags[c + 'Title']), rating: +L.tags[c + 'Elo'] || undefined, fideId: +L.tags[c + 'FideId'] || undefined })) };
    }
    // Lo último que mandó Lichess, tal cual: si la aplicación no puede leer la partida entera (ajedrez 960, una jugada rara), es lo que se comparte y se guarda, completo.
    let crudo = sinRed ? '' : pgn, avisado = false;
    const avisoLectura = el('p', { class: 'nota', role: 'status', hidden: true });
    /** Una partida que la aplicación no puede leer entera se queda parada sin motivo aparente: se dice por qué, una vez, y queda escrito encima del tablero (V81). */
    function mirarErrores() {
      if (sinRed || !s.errores || !s.errores.length) return;
      const t = /960|freestyle|fischer/i.test(L.tags.Variant || '') ? 'Esta partida es de ajedrez 960, o Freestyle: las piezas empiezan en otras casillas. La aplicación solo puede seguirla hasta el primer enroque.'
        : 'Aviso: en esta partida hay una jugada que la aplicación no puede leer. Se muestra hasta ahí.';
      if (avisoLectura.textContent !== t) avisoLectura.textContent = t; avisoLectura.hidden = false;
      if (!avisado) { avisado = true; A.decirSeguido(t, 900, true); }
    }
    if (borrador && !sinRed) { const g = N.leerPGN(borrador.pgn); N.fusionar(arbol, g.arbol.raiz, arbol.raiz, { mio: true }); if (g.arbol.raiz.coment && !arbol.raiz.coment) arbol.raiz.coment = g.arbol.raiz.coment; }
    L.vivo = !sinRed && !!L.g && L.g.status === '*';
    const enJuegoSinRed = sinRed && (!L.tags.Result || L.tags.Result === '*');
    /**
     * Relojes como en Lichess (V88; Daniel, 23/12/2026: «que el tiempo se mueva en tiempo real, exacto, tal cual como se mueve el Lichess»).
     * Cada bando tiene el tiempo que le quedaba al hacer su última jugada (el %clk de la partida y, si Lichess da la ronda, el suyo, que trae centésimas),
     * y el del que piensa baja desde el instante en que movió el otro (T.desde). Ese instante se sabe de tres maneras:
     *  - la jugada ha llegado estando delante: es el momento en que llegó (lo que hace Lichess en su página);
     *  - la ronda de Lichess dice cuánto lleva pensando (thinkTime, en segundos enteros): la hora a la que llegó ese dato menos ese tiempo (lo que hace Lichess al abrir su página);
     *  - sin la ronda (el otro camino), cuándo vio la aplicación esa posición por primera vez: lo más que se puede saber, y exacto desde la jugada siguiente.
     * Con la misma posición, un dato nuevo solo puede adelantar ese instante; si el que hay es firme (una jugada vista llegar o un dato de la ronda), solo si lo adelanta más de un segundo,
     * que es lo que puede fallar thinkTime: el reloj ni vuelve atrás ni baila. Un dato de la ronda que no es de la posición del tablero (Lichess contesta a veces con un segundo
     * de retraso, o con la jugada que la partida todavía no ha traído) no toca los relojes: antes los ponía con los tiempos y el turno de otra jugada.
     * Antes de la V88 todo esto iba en un solo instante (L.cae) que cada dato pisaba entero, y con datos conservados contaba desde la hora de esos datos: el reloj podía quedarse parado.
     */
    // La misma posición: mismas piezas, mismo turno y mismo número de jugada (una posición que se repite, con las mismas piezas, no es el mismo momento de la partida).
    // Si a alguna de las dos le falta el número de jugada, bastan las piezas y el turno.
    const posDe = (fen) => { const p = String(fen || '').split(' '); return p[0] + ' ' + (p[1] || '') + ' ' + (p[5] || ''); };
    const esLaPos = (fen) => { const a = posDe(fen).split(' '), b = T.pos.split(' '); return !!a[0] && a[0] === b[0] && a[1] === b[1] && (!a[2] || !b[2] || a[2] === b[2]); };
    const uciDe = (n) => (n.padre ? (n.from || '') + (n.to || '') + (n.promotion || '') : '');
    const T = { pos: '', arbol: { w: null, b: null }, ronda: null, desde: 0, firme: false, fuente: '' };
    const delArbol = () => { const ult = N.ultimoOficial(arbol), de = (c) => { for (let n = ult; n.padre; n = n.padre) if (n.color === c && n.clk != null) return n.clk; return null; }; return { w: de('w'), b: de('b') }; };
    const tiempoDe = (c) => (T.ronda && T.ronda[c] != null ? T.ronda[c] : T.arbol[c]);
    // Queda apuntado en el informe de fallos de dónde sale el reloj en cada momento.
    const apuntarReloj = () => A.apuntar('reloj: ' + T.fuente + (T.desde ? ', piensa desde hace ' + Math.round((Date.now() - T.desde) / 100) / 10 + ' s' : ', parado') + (T.firme ? '' : ' (sin confirmar)'));
    function proponer(desde, fuente, firme) {
      if (!desde || (T.desde && desde >= T.desde - (T.firme ? 1000 : 0))) return;
      T.desde = desde; T.fuente = fuente; if (firme) T.firme = true; apuntarReloj();
    }
    /** Tras cada cambio de la partida: los tiempos salen del árbol y, si la posición es otra, el reloj del que piensa arranca en «desde». Devuelve si la posición es otra. */
    function relojAlDia(desde, fuente, firme) {
      const pos = posDe(N.ultimoOficial(arbol).fen), c = delArbol();
      if (pos !== T.pos) { T.pos = pos; T.arbol = c; T.ronda = null; T.desde = desde || 0; T.firme = !!firme; T.fuente = fuente; apuntarReloj(); return true; }
      if (c.w !== T.arbol.w || c.b !== T.arbol.b) { T.arbol = c; T.ronda = null; }
      return false;
    }
    /** Lo que dice la ronda de esta partida (la de Lichess, o la armada con su PGN), llegado a la hora «hora». Devuelve si era de la posición del tablero. */
    function relojDeRonda(g, hora, porPgn, viejo) {
      if (!g || g.status !== '*' || !esLaPos(g.fen)) return false;
      const seg = (x) => (x && x.clock != null ? x.clock / 100 : null), ps = g.players || [];
      // La ronda armada con el PGN no trae nada que no esté ya en la partida, salvo cuándo se vio la posición.
      if (!porPgn) T.ronda = { w: seg(ps[0]), b: seg(ps[1]) };
      const desde = porPgn ? g.visto || 0 : g.thinkTime != null ? hora - g.thinkTime * 1000 : 0;
      // Con datos de antes (Lichess no contesta ahora): si con esa cuenta ya no le quedaría tiempo, es que ha movido. El reloj se queda quieto hasta que llegue la partida.
      if (viejo && desde) { const q = tiempoDe(T.pos.split(' ')[1]); if (q == null || desde + q * 1000 <= Date.now()) { if (T.desde) { T.desde = 0; T.fuente = 'datos de antes, sin tiempo'; apuntarReloj(); } return true; } }
      proponer(desde, porPgn ? 'posición vista en la lista' : 'ronda de Lichess, lleva ' + g.thinkTime + ' s', !porPgn);
      // Con un dato de Lichess para esta posición, lo que haya queda confirmado: los siguientes solo lo mueven si se apartan más de un segundo.
      if (!porPgn && desde && T.desde) T.firme = true;
      return true;
    }
    if (L.vivo) {
      const ult = N.ultimoOficial(arbol);
      // Con la partida recién pedida, el punto de partida es cuándo se vio esta posición (ahora mismo, si es la primera vez); con una copia de antes, nada hasta saber más.
      relojAlDia(deCopia ? 0 : vistaDesde(gid, ult.fen, uciDe(ult)), deCopia ? 'copia de la partida' : 'posición vista al abrir', false);
      relojDeRonda(L.g, (rd && A.horaDe(rd)) || deAntes || Date.now(), !!(rd && rd.porPgn), !!deAntes);
    }
    const tituloPartida = (L.tags.White || 'Blancas') + ' – ' + (L.tags.Black || 'Negras');
    // Al portapapeles va también la partida tal como está, para poder volver a ella sin internet, al menos hasta la jugada que se había visto.
    const pgnOficial = () => N.escribirPGN(arbol, L.tags, { tiempos: true });
    if (sinRed) A.portapapeles.abrir({ ruta, titulo: tituloPartida });
    else A.portapapeles.abrir({ ruta, titulo: tituloPartida, origen: [(rd && rd.tour && nombreTorneo(rd.tour.name)) || 'Torneo', rd && rd.round ? A.nombreRonda(rd.round.name) : ''].filter(Boolean).join(', '), estado: L.g ? L.g.status : L.tags.Result || '', pgn: pgnOficial() });
    const mesas = () => ((!sinRed && rd && rd.games) || []).filter((x) => x.id === gid || conNombres(x)), mesa = () => mesas().findIndex((x) => x.id === gid);
    const jug = (i, c) => { const p = L.g && L.g.players && L.g.players[i]; return p ? { nombre: p.name, titulo: p.title, elo: p.rating, fed: p.fed } : { nombre: L.tags[c], titulo: L.tags[c + 'Title'], elo: L.tags[c + 'Elo'] }; };
    const fichaAnalisis = () => ({ titulo: tituloPartida, torneo: (rd && rd.tour && nombreTorneo(rd.tour.name)) || (guardado && guardado.torneo) || '', fecha: Date.now(), pgn: N.escribirPGN(arbol, L.tags, { mios: true, tiempos: true }) });
    const entera = () => !(s.errores && s.errores.length && crudo && !N.tieneMias(arbol));
    const enBases = () => A.Bases.guardar(entera() ? N.escribirPGN(arbol, L.tags, { mios: true, lichess: true, tiempos: true }) : crudo.trim(), tituloPartida, (rd && rd.tour && nombreTorneo(rd.tour.name)) || '');
    const vig = A.vigilar({
      ruta, sucia: !!borrador, dato: fichaAnalisis, titulo: () => 'Has añadido jugadas o comentarios a ' + tituloPartida + '.',
      opciones: () => [{ texto: 'Guardar en mis bases de datos', valor: 'bases' }],
      guardar: () => enBases(),
    });
    const cfg = {
      arbol, tags: L.tags, nodo: L.vivo || enJuegoSinRed ? s.ultimo : arbol.raiz, jugadores: { w: jug(0, 'White'), b: jug(1, 'Black') },
      enVivo: () => L.vivo,
      relojes(nodo) {
        const r = { w: null, b: null, corre: null };
        if (L.vivo && T.pos && nodo === N.ultimoOficial(arbol) && T.pos === posDe(nodo.fen)) {
          const turno = nodo.fen.split(' ')[1];
          r.w = tiempoDe('w'); r.b = tiempoDe('b');
          // El reloj del que piensa baja segundo a segundo desde el instante en que movió el otro (T.desde), que no se mueve entre una actualización y otra.
          if (nodo.padre && r[turno] != null && T.desde) { r[turno] = Math.max(0, r[turno] - (Date.now() - T.desde) / 1000); r.corre = turno; }
          return r;
        }
        for (let n = nodo; n.padre && (r.w == null || r.b == null); n = n.padre) if (n.clk != null && r[n.color] == null) r[n.color] = n.clk;
        return r.w == null && r.b == null ? null : r;
      },
      alEditar: vig.tocar,
      // Las otras mesas de la ronda, para pasar de una partida a otra sin salir.
      vecinas() { const gs = mesas(), k = mesa(); return k < 0 ? null : { pos: k, total: gs.length, de: 'de la ronda', ir: (d) => A.reemplazar('partida/' + rid + '/' + gs[k + d].id) }; },
      exportar() {
        A.exportar({ titulo: 'Compartir la partida', nombre: N.nombreDeArchivo(tituloPartida), preparar: async () => {
          if (!entera()) { const h = N.filtrarPGN(crudo, {}).hay; return { hay: { lichess: h.analisis, tiempos: h.tiempos }, generar: (op) => N.filtrarPGN(crudo, { analisis: op.lichess, tiempos: op.tiempos }).texto }; }
          return { hay: { mios: N.tieneMias(arbol), lichess: N.tieneLichess(arbol), tiempos: N.tieneTiempos(arbol) }, generar: (op) => N.escribirPGN(arbol, L.tags, op) };
        } });
      },
      exportarMas: sinRed || !rd || !rd.tour || !rd.tour.id ? null : async () => {
        if (!rondas) { try { let d = await A.pedirReciente('/api/broadcast/' + rd.tour.id, 'json', 60000); if (d.incompleta) d = (await A.torneoComoSea(rd.tour.id).catch(() => null)) || d; rondas = d.rounds || []; } catch (e) { A.decir(A.mensajeDeError(e)); return; } if (!sigue()) return; }
        const i = rondas.findIndex((r) => r.id === rid);
        const que = await A.elegir('Exportar PGN', [{ texto: 'Toda la ronda', valor: 'ronda' },
          i > 0 ? { texto: 'El torneo hasta esta ronda', valor: 'hasta' } : null, torneoTerminado(rondas) ? { texto: 'El torneo completo', valor: 'todo' } : null]);
        if (que) exportarDeTorneo(rd.tour, rondas, rid, que);
      },
      clasificacion: sinRed || !rd || !rd.tour || !rd.tour.id ? null : () => A.ir('clasificacion/' + rd.tour.id),
      guardar: () => (vig.sucia() ? vig.guardar('bases') : enBases()),
      // Todo lo que Lichess da de la partida, de cada jugador y del torneo. Solo datos reales: lo que no viene, no sale.
      datos() {
        const t = L.tags, limpio = (x) => (x != null && !/^\?*$/.test(String(x).trim()) && String(x).trim() !== '-' ? String(x).trim() : '');
        const info = (rd && rd.tour && rd.tour.info) || {}, gs = mesas(), k = mesa(), rel = cfg.relojes(v.P.nodo);
        const mayus = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : '');
        const jugador = (i, c, bando) => {
          const p = (L.g && L.g.players && L.g.players[i]) || {}, titulo = limpio(p.title || t[c + 'Title']), fed = limpio(p.fed || t[c + 'Fed']);
          return { titulo: bando, fide: limpio(p.fideId || t[c + 'FideId']), filas: [['Nombre', A.nombreDicho(limpio(p.name || t[c]))], ['Título', titulo ? mayus(A.tituloDicho(titulo)) + ' (' + titulo + ')' : ''],
            ['Elo en este torneo', limpio(p.rating || t[c + 'Elo'])], ['País', fed ? A.paisDicho(fed) + ' (' + fed + ')' : ''], ['Equipo', limpio(p.team || t[c + 'Team'])],
            ['Tiempo en el reloj', rel && rel[c === 'White' ? 'w' : 'b'] != null ? A.relojDicho(rel[c === 'White' ? 'w' : 'b']) : ''], ['Número FIDE', limpio(p.fideId || t[c + 'FideId'])]] };
        };
        const ultima = N.ultimoOficial(arbol), eco = limpio(t.ECO), apertura = window.Aperturas.nombre(eco, limpio(t.Opening));
        const enlace = (url, texto) => (limpio(url) && /^https?:\/\//.test(url) ? el('a', { href: url, target: '_blank', rel: 'noopener', text: texto }) : '');
        return [jugador(0, 'White', 'Blancas'), jugador(1, 'Black', 'Negras'),
          { titulo: 'Partida', filas: [['Resultado', L.vivo ? (N.ultimoOficial(arbol).padre || (s.errores && s.errores.length) ? 'en juego' : 'sin empezar') : A.resultadoDicho(t.Result)], ['Cómo terminó', limpio(t.Termination)],
            ['Mesa', k >= 0 ? (k + 1) + ' de ' + gs.length : limpio(t.Board)], ['Jugadas hechas', ultima.padre ? String(ultima.num) : ''],
            ['Apertura', [eco, apertura].filter(Boolean).join(' · ')], ['Fecha', limpio((t.Date || '').replace(/\.\?\?/g, '')).split('.').reverse().join('/')]] },
          { titulo: 'Torneo', filas: [['Nombre', (rd && rd.tour && nombreTorneo(rd.tour.name)) || limpio(t.Event)], ['Lugar', limpio(info.location) || limpio(t.Site)], ['Ritmo de juego', limpio(info.tc) || limpio(t.TimeControl)],
            ['Formato', limpio(info.format)], ['Jugadores destacados', limpio(info.players)],
            ['Fechas', rd && rd.tour && rd.tour.dates && rd.tour.dates.length ? rd.tour.dates.map(A.soloFecha).join(' a ') : ''],
            ['Ronda', rd && rd.round ? A.nombreRonda(rd.round.name) : limpio(t.Round)], ['Comienzo de la ronda', rd && rd.round && rd.round.startsAt ? A.fechaYHora(rd.round.startsAt) + ' (tu hora)' : ''],
            ['Clasificación oficial', enlace(info.standings, 'Abrir la clasificación oficial')], ['Página del torneo', enlace(info.website, 'Abrir la página oficial del torneo')]] }];
      },
      // La ficha de la FIDE de cada jugador (año de nacimiento y sus tres Elos), cuando Lichess tiene su número FIDE.
      async datosFide(id) {
        const f = await A.pedir('/api/fide/player/' + encodeURIComponent(id), 'json');
        return [['Año de nacimiento', f.year], ['Elo FIDE clásico', f.standard], ['Elo FIDE rápido', f.rapid], ['Elo FIDE blitz', f.blitz]];
      },
    };
    let rondas = null;
    const v = A.visor(cfg);
    const parado = el('p', { class: 'nota', hidden: !deAntes, text: deAntes ? A.avisoDeAntes(deAntes) : '' });
    // «Volver» lleva siempre a la lista de partidas de esta ronda, también si el teléfono ha vuelto a cargar la aplicación estando en la partida.
    if (!sinRed && rd && rd.tour && rd.tour.id) { A.arriba = 'torneo/' + rd.tour.id + '/' + rid; nombresDeTorneo.set(rd.tour.id, nombreTorneo(rd.tour.name)); traerRonda(rid, rd.games); }
    A.poner(sinRed ? el('p', { class: 'nota', role: 'status', text: 'Sin conexión: se muestra la partida hasta donde la habías visto.' }) : null,
      parado, avisoLectura, v.raiz);
    mirarErrores();
    // Arriba solo cabe algo corto: la mesa. Los nombres enteros van en el marcador, encima del tablero.
    const ponerTitulo = () => A.titulo(tituloPartida, mesa() >= 0 && !(rd && rd.parcial) ? 'Mesa ' + (mesa() + 1) + ' de ' + mesas().length : 'Partida');
    ponerTitulo();
    // Al abrir no se leen los jugadores ni el resultado (Daniel, 19/12/2026: ya los ha oído en la lista). Partida terminada: nada, el lector va directo a Siguiente.
    // Tampoco la última jugada (Daniel, 19/12/2026, 22:11): se pide con Resumen, y la flecha amarilla fina la marca en el tablero. Sin conexión, lo dice el aviso de arriba.

    let ocupado = false, cerrado = false;
    // Cortes cortos son normales y no se dicen. Solo si Lichess lleva 3 minutos seguidos sin contestar se dice «Conexión perdida», y se repite cada 3 minutos
    // mientras siga así; que no haya jugada nueva (un jugador pensando) no cuenta (Daniel, 19/12/2026). «Conexión recuperada» solo si antes se dijo el corte.
    const CORTE = 180000;
    let caidaDesde = 0, avisadoEn = 0, ultimoIntento = 0;
    const sinLinea = () => {
      const ahora = Date.now();
      // Si la aplicación estuvo en segundo plano o dormida, el tiempo de corte empieza de nuevo.
      if (!caidaDesde || ahora - ultimoIntento > 30000) { caidaDesde = ahora; avisadoEn = 0; }
      ultimoIntento = ahora;
      if (ahora - caidaDesde >= CORTE && (!avisadoEn || ahora - avisadoEn >= CORTE)) { avisadoEn = ahora; A.decirSeguido('Conexión perdida.'); }
    };
    const conLinea = () => { if (deAntes) { deAntes = 0; parado.hidden = true; } if (avisadoEn) A.decirSeguido('Conexión recuperada.'); caidaDesde = 0; avisadoEn = 0; ultimoIntento = Date.now(); };
    const tablero = (fen) => String(fen || '').split(' ').slice(0, 2).join(' ');

    /** Pone en la partida el PGN que acaba de llegar (por la conexión abierta o preguntando) y dice lo nuevo. estado: «*», «1-0», «0-1» o «½-½». */
    let ultimoTexto = '';
    // Al volver de otra aplicación con jugadas nuevas, el tablero va a la última de la partida, también si se estaba repasando, y se dice solo «Jugada 24» (Daniel, 23/12/2026):
    // el aviso largo lo cortaba VoiceOver diciendo «web» al colocarse otra vez en la página. Únicamente si se está en una variante propia no se mueve nada ni se dice nada.
    // Dura hasta ponerse al día y, como poco, tres segundos.
    let volviendo = false, volvioEn = -1e9;
    const enSilencio = () => volviendo || performance.now() - volvioEn < 3000;
    const aplicar = (texto, estado, alInstante) => {
      const callar = enSilencio(), primera = volviendo; volviendo = false;
      // El mismo texto otra vez no trae nada nuevo, salvo que la ronda diga ya que la partida ha terminado y aquí siga «en juego» (V81).
      if (texto === ultimoTexto && !(estado !== '*' && L.vivo)) return; ultimoTexto = texto; crudo = texto;
      const linea = () => { const ids = []; for (let x = N.ultimoOficial(arbol); x.padre; x = x.padre) ids.push(x.id); return ids.reverse().join(','); };
      const estabaAlFinal = v.P.nodo === N.ultimoOficial(arbol), antes = linea();
      s = N.sincronizarOficial(arbol, texto, opSinc()); Object.assign(L.tags, s.tags);
      // Si el operador ha corregido una jugada y se estaba justo en la que ha quitado, se pasa en silencio a la última anterior que sigue en la partida (V81).
      if (s.quitadas && !arbol.porId.has(v.P.nodo.id)) { let x = v.P.nodo; while (x && !arbol.porId.has(x.id)) x = x.padre; v.P.nodo = x || arbol.raiz; }
      mirarErrores();
      // Lo normal: la partida sigue igual y trae jugadas nuevas al final. Entonces solo se añaden, sin tocar el resto de la pantalla.
      const soloCrece = !aj.lichess && !aj.verEvals && linea() === [antes].concat(s.nuevas.map((x) => x.id)).filter((x) => x !== '').join(',');
      if (soloCrece) { if (s.nuevas.length) v.anadir(s.nuevas); } else v.reconstruir();
      const termina = estado !== '*';
      // Relojes al segundo (Daniel, 19/12/2026): con cada jugada nueva, los dos relojes se ponen en el acto con los tiempos que trae la propia partida (%clk),
      // sin esperar a la ronda; el del que piensa empieza a bajar desde ese momento. En cuanto llega la ronda, manda la de Lichess (trae además cuánto lleva pensando).
      if (!termina) {
        // La jugada acaba de llegar: el reloj del que piensa arranca en este instante. Si han llegado varias de golpe, o al volver a la aplicación, no se sabe cuándo se hizo la última:
        // vale mientras la ronda de Lichess no diga cuánto lleva pensando. Si la ronda ya había llegado con esta jugada antes que la partida, se le hace caso ahora.
        const ult = N.ultimoOficial(arbol), ahora = Date.now();
        // Firme solo si ha llegado por la conexión abierta, que la trae en el acto: preguntando, llega de uno a tres segundos después de hacerse (medido el 23/12/2026) y la ronda lo afina.
        if (relojAlDia(vistaDesde(gid, ult.fen, uciDe(ult), ahora), s.nuevas.length ? 'jugada recién llegada' + (alInstante ? ' por la conexión abierta' : '') : 'la partida ha cambiado', !!alInstante && s.nuevas.length === 1 && !callar)
          && L.pend && ahora - L.pend.hora < 20000 && relojDeRonda(L.pend.g, L.pend.hora)) L.pend = null;
      }
      if (!termina) A.portapapeles.cambiar(ruta, { pgn: pgnOficial() });
      if (termina) { L.vivo = false; L.tags.Result = estado.replace('½-½', '1/2-1/2'); A.portapapeles.cambiar(ruta, { estado, pgn: pgnOficial() }); }
      // En la última jugada, el tablero sigue la partida y la jugada nueva se dice. Repasando jugadas no se mueve nada: solo se oye cuál ha sido, con su número y su bando
      // («42 blancas, torre Eva cinco»), en un aviso tranquilo que espera a que el lector termine (Daniel, 17/12/2026). «Final» lleva a ella.
      const enLaPartida = () => { for (let x = s.ultimo; x; x = x.padre) if (x === v.P.nodo) return true; return false; };
      if (s.nuevas.length && (estabaAlFinal || (primera && enLaPartida()))) {
        // Puede llegar más de una jugada a la vez: se dicen todas. Solo si son muchas (la aplicación ha estado en segundo plano) se dice cuántas y la última.
        const todas = s.nuevas, dicho = todas.length > 10 ? todas.length + ' jugadas nuevas. Última: ' + v.textoDe(s.ultimo) : todas.map((x) => v.textoDe(x)).join(' ');
        // Recién vuelto a la aplicación: sin golpe de pieza (arrancar el sonido descoloca a VoiceOver) y con un aviso muy corto.
        if (callar) { v.irA(s.ultimo, { callado: true }); A.decirSeguido('Jugada ' + s.ultimo.num, 80, true); }
        else v.irA(s.ultimo, { adelante: true, directo: dicho });
      }
      else {
        if (!soloCrece || termina) v.pintar();
        // Corrección que solo quita la última jugada, estando en ella: el tablero ha vuelto atrás y hay que decirlo.
        if (s.quitadas && estabaAlFinal && !s.nuevas.length && s.ultimo.padre) A.decirSeguido('La partida vuelve a la ' + v.conBando(s.ultimo), 80, true);
        if (callar) { /* recién vuelto a la aplicación y en una variante propia: nada */ }
        else if (s.nuevas.length > 4) A.decirSeguido('La partida va por la ' + v.conBando(s.ultimo), 80, true); else for (const x of s.nuevas) A.decirSeguido(v.conBando(x), 80, true);
      }
      if (termina) setTimeout(() => { if (sigue()) A.decirSeguido('Partida terminada: ' + A.resultadoDicho(estado) + '.'); }, 400);
    };

    // La ronda (relojes, estado de la partida): cada 5 s con la conexión abierta, cada 10 s sin ella, y siempre justo después de cada jugada nueva.
    const mirar = async () => {
      if (!L.vivo || ocupado || document.hidden || A.conVentana()) return;
      ocupado = true;
      try {
        const n = await A.pedir(rutaRonda, 'json'), hora = A.horaDe(n) || Date.now(); await A.libre(); if (!sigue()) return;
        conLinea();
        A.anotarReciente(rutaRonda, n); rd.games = n.games || rd.games;
        const g2 = (n.games || []).find((x) => x.id === gid); if (!g2) return;
        const cambio = !L.g || g2.fen !== L.g.fen || g2.lastMove !== L.g.lastMove || g2.status !== L.g.status;
        // Si este dato no es de la posición del tablero, se guarda: puede ser de la jugada que la partida está a punto de traer (aplicar).
        L.g = g2; L.llegada = hora; L.pend = relojDeRonda(g2, hora) ? null : { g: g2, hora };
        // Si la jugada ya llegó por la conexión abierta, no hace falta pedir la partida otra vez.
        const yaEsta = g2.status === '*' && g2.fen && tablero(N.ultimoOficial(arbol).fen) === tablero(g2.fen);
        if (yaEsta) volviendo = false;
        if (cambio && !yaEsta) { const texto = await A.pedir(rutaPgn, 'pgn'); await A.libre(); if (!sigue()) return; aplicar(texto, g2.status); }
      } catch (e) { if (sigue() && !document.hidden && !flujoVivo) sinLinea(); /* se reintenta en la próxima vuelta */ } finally { ocupado = false; }
    };

    /**
     * Conexión abierta con Lichess (/api/stream/broadcast/round/RONDA.pgn): Lichess manda el PGN de cada partida de la ronda en cuanto cambia, sin esperar a que se le pregunte.
     * Es lo más rápido que hay. Al abrirla manda todas las partidas; después, cada partida que cambia. Solo se mira la nuestra.
     * Si se corta, se vuelve a abrir sola; si no se puede abrir (tres intentos seguidos sin ningún dato), queda solo el respaldo de cada segundo.
     */
    let flujo = null, flujoVivo = false, espera = 2000, fallosFlujo = 0, pendiente = null, pendienteAlInstante = false, relojFlujo = 0, relojFlujo2 = 0;
    const completa = (p) => /\]\s*\r?\n\r?\n[\s\S]*(?:^|\s)(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(p);
    const esLaNuestra = (p) => {
      if (!p.includes(gid) && !(L.tags.White && p.includes(L.tags.White))) return false;
      const t = N.leerEtiquetas(p), fin = '/' + gid;
      if ([t.GameURL, t.ChapterURL, t.Site].some((u) => u && u.endsWith(fin))) return true;
      return ![t.GameURL, t.ChapterURL].some(Boolean) && !!t.White && t.White === L.tags.White && t.Black === L.tags.Black;
    };
    const atender = () => {
      if (!pendiente || cerrado || !sigue()) return;
      // Mientras hay una ventana abierta o se está poniendo otra jugada, se espera un momento; se queda la última que haya llegado.
      if (ocupado || A.conVentana() || !L.vivo) { if (L.vivo) setTimeout(atender, 150); return; }
      const p = pendiente, alInstante = pendienteAlInstante; pendiente = null; ocupado = true;
      try {
        const r = (N.leerEtiquetas(p).Result || '*').replace('1/2-1/2', '½-½');
        aplicar(p, r === '1-0' || r === '0-1' || r === '½-½' ? r : '*', alInstante); conLinea();
      } catch (e) { /* un PGN raro: lo arregla el respaldo */ } finally { ocupado = false; }
      // Los relojes vienen con la ronda: se piden en seguida, sin pedir la partida otra vez.
      clearTimeout(relojFlujo); clearTimeout(relojFlujo2); relojFlujo = setTimeout(mirar, 250); relojFlujo2 = setTimeout(mirar, 1500);
    };
    // Sin la ronda de Lichess (el otro camino), la conexión abierta dice al menos cuándo mueve cada partida de la ronda (V88): al pasar a otra mesa, su reloj sale ya exacto.
    // Poco a poco, para no parar el teléfono cuando llegan todas a la vez.
    const otras = []; let apuntando = false;
    const apuntarOtras = async () => {
      if (apuntando) return; apuntando = true;
      try {
        while (otras.length && !cerrado) {
          const o = otras.shift(), t = N.leerEtiquetas(o.p), id = [t.GameURL, t.ChapterURL, t.Site].map((u) => (/\/(\w{8})$/.exec(u || '') || [])[1]).find(Boolean);
          if (id) await posicionDe(id, o.p, o.hora);
          await new Promise((ok) => setTimeout(ok, 30));
        }
      } finally { apuntando = false; otras.length = 0; }
    };
    const abrirFlujo = async () => {
      if (flujo || cerrado || !L.vivo || !sigue() || document.hidden || fallosFlujo >= 3 || !window.ReadableStream || !window.TextDecoder) return;
      // Ajustes generales, Partidas en directo (Daniel, 19/12/2026): de fábrica, al instante solo en rondas de hasta 30 tableros; en las grandes gasta demasiados datos.
      if (aj.alInstante === 'nunca' || (aj.alInstante !== 'siempre' && ((rd && rd.games) || []).length > 30)) return;
      // Con la lista de la ronda a medio llegar todavía no se sabe cuántos tableros tiene: se espera a tenerla entera (V88).
      if (aj.alInstante !== 'siempre' && rd && rd.parcial) return;
      const corte = new AbortController(); flujo = corte;
      // Lo primero que manda la conexión al abrirse son todas las partidas tal como están (en uno o dos segundos): eso no es una jugada recién hecha.
      let vigia = 0, datos = false, desdeDatos = 0;
      // Lichess manda un espacio cada minuto aunque no pase nada: si en 90 segundos no llega nada, la conexión está muerta y se abre otra.
      const rearmar = () => { clearTimeout(vigia); vigia = setTimeout(() => corte.abort(), 90000); };
      try {
        rearmar();
        const r = await fetch('https://lichess.org/api/stream/broadcast/round/' + encodeURIComponent(rid) + '.pgn', { signal: corte.signal, headers: { Accept: 'application/x-chess-pgn' } });
        if (!r.ok || !r.body) throw new Error('flujo ' + r.status);
        const lector = r.body.getReader(), dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await lector.read(); if (done) break;
          rearmar();
          if (!datos) { datos = true; desdeDatos = Date.now(); flujoVivo = true; fallosFlujo = 0; espera = 2000; }
          buf += dec.decode(value, { stream: true });
          const partes = buf.split(/\r?\n\r?\n(?=\[)/);
          buf = partes.pop();
          if (completa(buf)) { partes.push(buf); buf = ''; }
          // Si el bloque crece sin cerrarse (algo raro), se tira para no llenar la memoria.
          if (buf.length > 2e6) buf = '';
          for (const p of partes) { if (esLaNuestra(p)) { pendiente = p; pendienteAlInstante = Date.now() - desdeDatos > 3000; } else if (A.fichasCerradas()) otras.push({ p, hora: Date.now() }); }
          if (pendiente) atender();
          if (otras.length) apuntarOtras();
        }
      } catch (e) { /* se corta, no hay conexión o Lichess no la da: se reintenta abajo */ }
      finally { clearTimeout(vigia); if (flujo === corte) flujo = null; flujoVivo = false; }
      if (!datos) fallosFlujo++;
      if (!cerrado && sigue() && L.vivo && !document.hidden) { setTimeout(abrirFlujo, espera); espera = Math.min(espera * 2, 30000); }
    };
    const cerrarFlujo = () => { if (flujo) { const f = flujo; flujo = null; f.abort(); } };

    // Abierta sin conexión: en cuanto vuelve, se pone al día sola, si no se ha añadido nada propio.
    if (sinRed) window.addEventListener('online', () => { if (sigue() && !vig.sucia()) A.otraVez(); }, { once: true });
    /**
     * Sin conexión abierta: cada segundo (cada cuatro si Lichess ha pedido esperar hace poco, V87; Lichess la renueva cada dos y el teléfono no repite la petición antes) se pide SOLO esta partida (unos pocos kilobytes), no la ronda entera, para que el gasto de datos no crezca con el número de tableros.
     * Si ha cambiado, se pone y se dice al momento; la ronda (relojes y estado) se pide justo después de cada jugada y, si no, cada 10 segundos.
     */
    const mirarPgn = async () => {
      if (!L.vivo || ocupado || document.hidden || A.conVentana()) return;
      try {
        const texto = await A.pedir(rutaPgn, 'pgn'); if (!sigue()) return;
        conLinea();
        if (texto !== ultimoTexto) { pendiente = texto; pendienteAlInstante = false; atender(); }
      } catch (e) { if (sigue() && !document.hidden) sinLinea(); }
    };
    let sondeo = 0, vueltas = 0;
    const vuelta = () => { sondeo = setTimeout(async () => { if (flujoVivo) await mirar(); else { vueltas++; await mirarPgn(); if (vueltas % (A.conCalma() ? 3 : 10) === 0) await mirar(); } if (!cerrado) vuelta(); }, flujoVivo ? 5000 : A.conCalma() ? 4000 : 1000); };
    if (L.vivo) { abrirFlujo(); vuelta(); }
    // Cuando termina de llegar la lista de la ronda (es el mismo objeto, ya completo): la mesa en el título, la partida tal como viene en la lista y, si la ronda es de las pequeñas, la conexión abierta.
    if (listaEntera) listaEntera.then(() => {
      if (cerrado || !sigue()) return;
      const g = (rd.games || []).find((x) => x.id === gid); if (g && L.vivo) L.g = g;
      ponerTitulo(); v.ponerVecinas(); if (L.vivo) abrirFlujo();
    }, () => {});
    // Si al abrir no se sabe con certeza cuánto lleva pensando el jugador (la ronda que se tenía iba una jugada por detrás, o no había ronda), se pregunta ya, sin esperar a la vuelta que toque.
    if (L.vivo && !T.firme) setTimeout(() => { if (!cerrado && sigue() && !T.firme) mirar(); }, 300);
    // En segundo plano el teléfono corta la conexión de todos modos: se cierra y, al volver, se abre otra y se pregunta en el acto.
    const alVolver = () => { if (document.hidden) cerrarFlujo(); else { volviendo = true; volvioEn = performance.now(); abrirFlujo(); mirar(); } }; document.addEventListener('visibilitychange', alVolver);
    return () => { cerrado = true; clearTimeout(sondeo); clearTimeout(relojFlujo); clearTimeout(relojFlujo2); cerrarFlujo(); document.removeEventListener('visibilitychange', alVolver); vig.soltar(); v.destruir(); };
  };


  // ---------- Portapapeles ----------
  const fDia = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });
  function cuando(ms) {
    const d = new Date(ms), h = new Date(), dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((dia(h) - dia(d)) / 864e5);
    return (n === 0 ? 'hoy' : n === 1 ? 'ayer' : fDia.format(d)) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  let ultimaPorta = null;
  R.portapapeles = async function (args, sigue) {
    const volviendo = A.volviendo;
    A.titulo('Portapapeles');
    const l = await A.Bases.comprobar(A.portapapeles.todas()); if (!sigue()) return;
    A.portapapeles.poner(l);
    const tarjeta = (x) => {
      const b = el('button', { type: 'button', class: 'tarjeta', 'data-r': x.ruta, onclick: () => { ultimaPorta = x.ruta; despertarSonido(); A.ir(A.Bases.reabrir(x)); } }); b.pintar = () => {
        const vivo = x.ruta.startsWith('partida/') && x.estado === '*', res = RESULTADO[x.estado] || '';
        b.classList.toggle('viva', vivo);
        b.setAttribute('aria-label', [x.titulo.replace(' – ', ' contra '), vivo ? 'En juego' : res, x.origen, cuando(x.hora)].filter(Boolean).map((t) => t[0].toUpperCase() + t.slice(1)).join('. ') + '.');
        b.replaceChildren(el('strong', { text: x.titulo }), vivo ? el('span', { class: 'insignia', text: 'En juego' }) : '', el('span', { class: 'sub', text: [res, x.origen, cuando(x.hora)].filter(Boolean).join(' · ') }));
      }; b.pintar(); return b;
    };
    const botones = l.map(tarjeta), dura = aj.portaDias ? 'durante ' + aj.portaDias + ' días' : 'hasta que las borres';
    A.poner(el('p', { class: 'nota', text: l.length ? 'Las últimas partidas que has abierto, la más reciente arriba. Se guardan las últimas ' + aj.portaMax + ', ' + dura + '.' : 'Aquí irán saliendo las partidas que abras: de torneos, de tus bases de datos o del tablero de análisis.' }),
      el('ul', { class: 'lista' }, botones.map((b) => el('li', null, b))),
      l.length ? el('button', { type: 'button', class: 'peligro', text: 'Vaciar el portapapeles', onclick: async () => {
        if (!(await A.confirmar('Vaciar el portapapeles', 'Se borra esta lista. Las partidas guardadas en tus bases de datos no se tocan.', 'Vaciar'))) return;
        A.portapapeles.poner([]); await R.portapapeles([], sigue); A.$('#titulo').focus(); A.decir('Portapapeles vacío.');
      } }) : null);
    if (volviendo && ultimaPorta) A.foco = botones.find((b) => b.dataset.r === ultimaPorta) || null;
    // Las que estaban en juego pueden haber terminado: se pregunta a Lichess, por rondas, y se corrige el dato sin mover nada.
    const rondas = [...new Set(l.filter((x) => x.ruta.startsWith('partida/') && x.estado === '*').map((x) => x.ruta.split('/')[1]))].slice(0, 6);
    (async () => {
      for (const rid of rondas) {
        let d; try { d = await A.pedirReciente('/api/broadcast/-/-/' + rid, 'json', 8000); } catch (e) { return; }
        if (!sigue() || A.deAntes(d)) return;
        l.forEach((x, i) => { const p = x.ruta.split('/'); if (p[0] !== 'partida' || p[1] !== rid) return; const g = (d.games || []).find((y) => y.id === p[2]); if (g && g.status !== x.estado) { x.estado = g.status; A.portapapeles.cambiar(x.ruta, { estado: g.status }); botones[i].pintar(); } });
      }
    })();
  };

  // ---------- Reloj y cronómetro ----------
  R.tiempo = async function () {
    A.titulo('Reloj y cronómetro');
    const fila = (titulo, sub, ruta) => el('li', null, el('button', { type: 'button', class: 'tarjeta', onclick: () => A.ir(ruta) }, el('strong', { text: titulo }), el('span', { class: 'sub', 'aria-hidden': 'true', text: sub })));
    A.poner(el('ul', { class: 'lista' }, fila('Reloj de ajedrez', 'Para jugar una partida', 'reloj'), fila('Cronómetro de posiciones', 'Para resolver ejercicios con tiempo', 'crono')));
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
        el('p', { class: 'nota', text: 'Para oír el tiempo, toca un reloj con el lector de pantalla. Suena al empezar, al pulsarlo y al acabarse el tiempo.' }));
    }
    function jugar() {
      const t = { w: cfg.min * 60000, b: cfg.min * 60000 }, mov = { w: 0, b: 0 };
      let turno = null, pausa = false, caido = null, antes = 0;
      const cara = (c) => el('button', { type: 'button', class: 'cara' + (c === 'b' ? ' arriba' : ''), onclick: () => pulsar(c) });
      const cw = cara('w'), cb = cara('b');
      const bPausa = el('button', { type: 'button', text: 'Pausa', disabled: true, onclick: () => { pausa = !pausa; antes = performance.now(); bPausa.textContent = pausa ? 'Reanudar' : 'Pausa'; pintar(); A.decir(pausa ? 'Reloj en pausa.' : 'Reloj en marcha.'); } });
      // Solo se puede pulsar con el reloj parado: en marcha, un toque sin querer al lado del reloj borraba los tiempos (José Luis, 27/12/2026). Guarda su hueco para que los demás no se muevan.
      const bRitmo = el('button', { type: 'button', text: 'Cambiar ritmo', onclick: async () => {
        if (turno && !caido) {
          if (!pausa) return;
          if (!(await A.confirmar('Cambiar ritmo', 'La partida está en pausa. Si cambias el ritmo, se pierden los tiempos.', 'Cambiar ritmo'))) return;
        }
        configurar();
      } });
      A.poner(el('div', { class: 'relojes' }, cb, el('div', { class: 'fila' }, bPausa,
        el('button', { type: 'button', text: 'Reiniciar', onclick: jugar }), bRitmo), cw));
      function pintar() {
        bRitmo.style.visibility = turno && !pausa && !caido ? 'hidden' : '';
        for (const [c, b, nombre] of [['w', cw, 'Blancas'], ['b', cb, 'Negras']]) {
          b.replaceChildren(el('span', null, caraDeReloj(t[c]), el('small', { text: nombre })));
          b.classList.toggle('turno', turno === c && !pausa && !caido); b.classList.toggle('caida', caido === c);
          b.setAttribute('aria-label', 'Reloj de las ' + nombre.toLowerCase() + ': ' + A.relojDicho(t[c] / 1000) +
            (caido === c ? '. Tiempo agotado.' : turno === c ? (pausa ? ', en pausa.' : ', en marcha.') : turno ? '.' : '. Toca cualquiera de los dos relojes para empezar; corren las blancas.'));
        }
      }
      function pulsar(c) {
        if (caido || pausa) return;
        if (!turno) { turno = 'w'; antes = performance.now(); bPausa.disabled = false; window.Sonido.inicio(); pantallaDespierta(true); pintar(); return; }
        if (c !== turno) return;
        // Suena el pulsador, como en un reloj de verdad (amigo de Daniel, 21/12/2026), y vibra.
        if (window.Sonido.pulsador) window.Sonido.pulsador(); window.Sonido.vibrar();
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
  const TABLEROS = { madera: ['#C9A06A', '#7A5236'], azul: ['#8EA4BD', '#274F80'], verde: ['#EEEED2', '#769656'], gris: ['#DADADA', '#6E6E6E'],
    marron: ['#F0D9B5', '#B58863'], azulclaro: ['#DEE3E6', '#8CA2AD'], verdesuave: ['#FFFFDD', '#86A666'], morado: ['#E9E0F0', '#8E73A8'] };
  const ESTADO_SONIDO = { running: 'en marcha', suspended: 'detenido por el sistema', interrupted: 'interrumpido por el sistema', closed: 'cerrado', sin: 'este navegador no deja sonar' };
  function probarSonido() {
    window.Sonido.despertar(); window.Sonido.pieza('jugada'); window.Sonido.vibrar();
    // Se dice un poco después, para que la voz no tape el golpe.
    setTimeout(() => A.decir('Ha sonado una pieza. Estado del sonido: ' + (ESTADO_SONIDO[window.Sonido.estado()] || window.Sonido.estado()) + (window.Sonido.rehechos() ? ', rehecho ' + window.Sonido.rehechos() + (window.Sonido.rehechos() === 1 ? ' vez' : ' veces') : '') + '.'), 900);
  }
  // Hilos: los núcleos del procesador que usa el motor. Solo se ofrecen si este dispositivo y este navegador dejan usarlos ahora mismo.
  const HILOS_MAX = window.Motor.maxHilos();
  const NOTA_HILOS = HILOS_MAX > 1 ? 'Los hilos son los núcleos del procesador que usa el motor: con más hilos calcula más deprisa y gasta más batería. Este dispositivo deja usar hasta ' + HILOS_MAX + '.'
    : window.crossOriginIsolated === false && 'serviceWorker' in navigator ? 'Para poder elegir los hilos del motor, cierra la aplicación del todo y vuelve a abrirla.' : 'En este dispositivo el motor trabaja con un solo hilo.';
  function probarVozRepro() {
    if (!('speechSynthesis' in window)) { A.decir('Este teléfono no tiene voz para la reproducción.'); return; }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance('Prueba de la voz de la reproducción: 1, ' + N.decirJugada({ san: 'e4', piece: 'p', from: 'e2', to: 'e4', color: 'w', flags: 'b' }, aj.fonetico) + '. Un peón al centro.'), v = A.vozElegida();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-ES';
      u.rate = aj.velRepVoz || 1; window.speechSynthesis.speak(u);
    } catch (e) { A.decir('No se ha podido probar la voz.'); }
  }
  const APARTADOS = [
    ['tablero', 'Tablero', [
      { k: 'tablero', t: 'Tipo de tablero', ops: [['madera', 'Madera'], ['marron', 'Marrón clásico'], ['verde', 'Verde clásico'], ['azulclaro', 'Azul claro'], ['verdesuave', 'Verde suave'], ['morado', 'Morado'], ['gris', 'Gris'], ['azul', 'Azul de medianoche']] },
      { k: 'tamTab', t: 'Tamaño del tablero', ops: [['max', 'Máximo'], ['grande', 'Grande'], ['mediano', 'Mediano'], ['pequeno', 'Pequeño']] },
      { k: 'coords', t: 'Letras y números en el borde' },
      { k: 'destinos', t: 'Mostrar a dónde puede ir la pieza que tocas' },
      { k: 'sonido', t: 'Sonido de la pieza al caer' },
      window.Sonido && window.Sonido.esApple ? { k: 'sonarEnSilencio', t: 'Sonar aunque el iPhone esté en silencio', alCambiar: () => A.decir('Se aplica la próxima vez que abras la aplicación.', { espera: 1200 }) } : null,
      { k: 'vibracion', t: 'Vibración al mover la pieza' },
      { t: 'Probar el sonido de la pieza', accion: probarSonido }].filter(Boolean),
      !(window.Sonido && window.Sonido.esApple) ? undefined : 'Si notas que el volumen del iPhone o de la voz cambia solo al usar la aplicación, desactiva «Sonar aunque el iPhone esté en silencio» y vuelve a abrirla. A cambio, las piezas no sonarán con el interruptor lateral en silencio.'],
    ['lectura', 'Lectura', [
      { k: 'fonetico', t: 'Lenguaje con el que se lee la jugada', ops: [[false, 'Lenguaje normal'], [true, 'Lenguaje fonético']] },
      { k: 'leerComentarios', t: 'Leer los comentarios de la partida' },
      { k: 'cuadroVar', t: 'Cuadro para elegir la variante' },
      // Solo en Android. En iPhone y iPad estas tres líneas no existen.
      A.esAndroid ? { k: 'vozAndroid', t: 'Quién dice las jugadas y los avisos', alElegir: () => A.callarTelefono(), ops: [
        ['lector', 'El lector de pantalla (TalkBack)', 'Las jugadas, la posición y los avisos los dice TalkBack, con su voz y su velocidad.'],
        ['telefono', 'La voz del teléfono', 'Elige esta si TalkBack no te dice las jugadas al pasarlas ni la posición al pulsar «Leer posición». Los dice la voz del teléfono; los botones y las listas los sigue leyendo TalkBack.']] } : null,
      A.esAndroid ? { k: 'velVoz', t: 'Velocidad de la voz del teléfono', ops: [[0.8, 'Lenta'], [1, 'Normal'], [1.2, 'Algo rápida'], [1.5, 'Rápida'], [1.8, 'Muy rápida'], [2.2, 'Rapidísima'], [2.6, 'Casi al máximo'], [3, 'Al máximo']] } : null,
      { k: 'vozRepro', t: 'Voz de la reproducción automática', get ops() { return A.opsVozRepro(); } },
      { k: 'velRepVoz', t: 'Velocidad de la voz de la reproducción', ops: A.OPS_VEL_REPRO },
      { t: 'Probar la voz de la reproducción', accion: probarVozRepro },
      A.esAndroid ? { k: 'mudosAndroid', t: 'Callar el nombre de Siguiente y Anterior después de pulsarlos' } : null,
      A.esAndroid ? { t: 'Probar la voz de las jugadas', accion: () => A.decir('Prueba de voz: ' + N.decirJugada({ san: 'Nf3', piece: 'n', from: 'g1', to: 'f3', color: 'w', flags: 'n' }, aj.fonetico) + '. Si has oído la jugada, todo está bien.') } : null].filter(Boolean),
    (A.esAndroid ? 'Si al pulsar «Probar la voz de las jugadas» no oyes nada, cambia «Quién dice las jugadas y los avisos» a «La voz del teléfono» y prueba otra vez. El botón Siguiente dice su nombre al llegar a él y después calla mientras pasas jugadas; lo vuelve a decir cuando vas a otra parte y regresas. Si al pasar jugadas oyes «sin etiqueta» o «botón», desactiva «Callar el nombre de Siguiente y Anterior después de pulsarlos». ' : '') + 'Los comentarios son los textos que traen los libros y las partidas comentadas de tus bases de datos: activado, al pasar a una jugada el lector dice también su comentario. Las retransmisiones no traen comentarios. El cuadro de variantes sale al pulsar Siguiente cuando una jugada tiene varias continuaciones, en tus bases y también en las partidas de torneos a las que has añadido variantes: primero la principal y después las demás; abajo, «Ignorar variantes» sigue solo por la principal hasta salir de la partida. Durante la reproducción automática, las jugadas y los comentarios los dice la voz del teléfono, para que los comentarios se oigan enteros a cualquier velocidad: elige aquí esa voz y su velocidad; si eliges la misma voz y una velocidad parecida a las de tu lector de pantalla, se oirá igual.'],
    ['motor', 'Motor', [
      { k: 'lineas', t: 'Jugadas que propone el motor', ops: [[1, 'Una jugada'], [2, 'Dos jugadas'], [3, 'Tres jugadas'], [4, 'Cuatro jugadas']] },
      { k: 'largoLinea', t: 'Jugadas que el lector dice de cada línea', ops: [[4, 'Cuatro jugadas'], [6, 'Seis jugadas'], [8, 'Ocho jugadas'], [10, 'Diez jugadas']] },
      HILOS_MAX > 1 ? { k: 'hilos', t: 'Hilos del motor', ops: [1, 2, 3, 4, 6, 8, 12, 16].filter((n) => n <= HILOS_MAX).map((n) => [n, n === 1 ? 'Un hilo' : n + ' hilos']) } : null,
      { k: 'hash', t: 'Memoria del motor', ops: [[16, '16 megas'], [32, '32 megas'], [64, '64 megas'], [128, '128 megas'], [256, '256 megas']] },
      { k: 'flechas', t: 'Flechas del motor en el tablero' }].filter(Boolean),
    'El motor es Stockfish 19, en su versión ligera para móviles. Se activa con el botón Motor de cada partida y siempre empieza desactivado. No tiene tope de profundidad: cuanto más tiempo lo dejes en una posición, más profundiza. ' + NOTA_HILOS + ' La memoria del motor es la que usa para recordar lo que ya ha calculado: con más memoria aprovecha mejor los análisis largos; si el teléfono va justo de memoria, deja 16 o 32 megas. Las jugadas de cada línea se cuentan completas: seis jugadas son seis de las blancas y seis de las negras. En pantalla se ve la línea entera que quepa. Las flechas del motor son verdes; la línea amarilla fina marca la última jugada de la partida.'],
    ['directo', 'Partidas en directo', [
      { k: 'alInstante', t: 'Jugadas al instante', ops: [
        ['auto', 'Automático (recomendado)', 'Al instante en rondas de hasta 30 tableros; en las más grandes, con 1 o 2 segundos de retraso. Hasta unos 15 megas por hora.'],
        ['siempre', 'Siempre al instante', 'En todos los torneos. En rondas grandes gasta mucho: con 100 tableros, unos 50 megas por hora. Mejor con wifi.'],
        ['nunca', 'Nunca al instante', 'Con 1 o 2 segundos de retraso en todos los torneos. Gasta poco: unos 5 megas por hora.']] }],
    'Gasto de datos móviles aproximado, siguiendo una partida. Con wifi no importa.'],
    ['lichess', 'Análisis de Lichess', [
      { k: 'lichess', t: 'Traer el análisis de Lichess' },
      { k: 'verEvals', t: 'Valoración de Lichess en cada jugada' }],
    'Lichess analiza con su motor muchas partidas terminadas y les añade variantes y comentarios en cada jugada. Desactivado, las partidas se ven limpias, solo con sus jugadas. El cambio se nota al abrir la siguiente partida.'],
    ['preferencias', 'Preferencias', [
      { k: 'tema', t: 'Fondo de la aplicación', ops: [['oscuro', 'Oscuro'], ['claro', 'Claro']] },
      { k: 'portaMax', t: 'Partidas en el portapapeles', ops: [[50, 'Las últimas 50'], [100, 'Las últimas 100'], [300, 'Las últimas 300']] },
      { k: 'portaDias', t: 'Tiempo en el portapapeles', ops: [[7, '7 días'], [30, '30 días'], [90, '90 días'], [0, 'Hasta que yo las borre']] },
      { k: 'pais', t: 'País de preferencia', ops: [['', 'Ninguno']].concat(PAISES.map((p) => [p[0], p[1]])) },
      { k: 'velRepro', t: 'Velocidad de la reproducción automática', ops: [[1, 'Una jugada cada segundo'], [2, 'Una jugada cada 2 segundos'], [3, 'Una jugada cada 3 segundos'], [5, 'Una jugada cada 5 segundos'], [8, 'Una jugada cada 8 segundos']] }],
    'La velocidad solo cuenta para el botón Reproducir. Con Siguiente y Anterior la jugada sale al instante.'],
    ['problemas', 'Problemas', [
      { k: 'probAuto', t: 'Pasar solo al problema siguiente al resolverlo' }],
    'Activado, al resolver un problema suena un aviso, se dice «Correcto» y unos segundos después sale el siguiente. Desactivado, el problema resuelto se queda en pantalla hasta que pulses Siguiente.'],
    ['compartir', 'Exportar y compartir', [
      { k: 'compTiempos', t: 'Ofrecer los tiempos del reloj al exportar' },
      { k: 'compLichess', t: 'Ofrecer el análisis de Lichess al exportar' }],
    'Con los dos desactivados, al compartir una partida se abre directamente el menú de compartir del teléfono, con la partida sola. Si activas alguno, al exportar se te pregunta si lo quieres incluir. Y si has añadido algo tuyo a la partida (jugadas, variantes o comentarios), se te pregunta siempre si la quieres con tus análisis o solo la partida original. Las partidas de tus bases de datos salen enteras, igual que están guardadas, sin preguntar nada.'],
  ];
  const nombreDeOpcion = (a) => { const o = a.ops.find((x) => x[0] === aj[a.k]); return o ? o[1] : ''; };
  let ultimoAjuste = '';

  // Solo la inicial en minúscula: «Ajustes de análisis de Lichess», no «de lichess».
  const minus = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  R.ajustes = async function (args) {
    const ap = APARTADOS.find((x) => x[0] === args[0]);
    if (!ap) {
      A.titulo('Ajustes generales');
      const filas = APARTADOS.map(([clave, nombre, lista]) => el('li', null, el('button', { type: 'button', class: 'tarjeta', 'data-k': clave, 'aria-label': 'Ajustes de ' + minus(nombre), onclick: () => { ultimoAjuste = clave; A.ir('ajustes/' + clave); } },
        el('strong', { text: nombre }), el('span', { class: 'sub', 'aria-hidden': 'true', text: lista.filter((x) => x.k).map((x) => x.t.split(/[:,]/)[0]).join(' · ') }))));
      A.poner(el('ul', { class: 'lista' }, filas));
      A.foco = A.vista.querySelector('[data-k="' + ultimoAjuste + '"]');
      return;
    }
    const [clave, nombre, lista, nota] = ap, a = lista.find((x) => x.k === args[1] && x.ops);
    if (!a) {
      A.titulo('Ajustes de ' + minus(nombre));
      const filas = lista.map((x) => {
        if (x.accion) return el('li', null, el('button', { type: 'button', class: 'tarjeta ajusteFila', text: x.t, onclick: x.accion }));
        const b = el('button', { type: 'button', class: 'tarjeta ajusteFila', 'data-k': x.k });
        const pintar = () => {
          if (x.ops) { b.replaceChildren(el('strong', { text: x.t }), el('span', { class: 'valor', text: nombreDeOpcion(x) })); b.setAttribute('aria-label', x.t + ': ' + nombreDeOpcion(x)); }
          else { b.replaceChildren(el('strong', { text: x.t }), el('span', { class: 'valor' + (aj[x.k] ? ' si' : ''), text: aj[x.k] ? 'Activado' : 'Desactivado' })); b.setAttribute('aria-label', A.conEstado(x.t, aj[x.k])); }
        };
        b.addEventListener('click', () => {
          ultimoAjuste = x.k;
          if (x.ops) { A.ir('ajustes/' + clave + '/' + x.k); return; }
          A.ponerAjuste(x.k, !aj[x.k]); pintar(); A.decir(aj[x.k] ? 'Activado.' : 'Desactivado.'); if (x.alCambiar) x.alCambiar();
        });
        pintar(); return el('li', null, b);
      });
      A.poner(nota ? el('p', { class: 'nota', text: nota }) : null, el('ul', { class: 'lista' }, filas));
      A.foco = A.vista.querySelector('[data-k="' + ultimoAjuste + '"]');
      return;
    }
    // Lista de opciones: una sola queda marcada.
    A.titulo(a.t);
    const botones = a.ops.map(([v, n, ex]) => {
      const col = a.k === 'tablero' ? TABLEROS[v] : null;
      return el('button', { type: 'button', class: 'tarjeta opcionFila', onclick: () => {
        if (aj[a.k] === v) return;
        A.ponerAjuste(a.k, v); pintar(); if (a.alElegir) a.alElegir(); A.decir(A.conMarca(n, true) + '.');
      } }, col ? el('span', { class: 'm', 'aria-hidden': 'true', style: '--a:' + col[0] + ';--b:' + col[1] }) : null, el('strong', { text: n }), el('span', { class: 'marca', 'aria-hidden': 'true', text: '✓' }),
        // Opciones con explicación (tercer dato): debajo del nombre, y el lector la dice después del nombre y de la marca.
        ex ? el('span', { class: 'sub', 'aria-hidden': 'true', text: ex }) : null);
    });
    function pintar() { a.ops.forEach(([v, n, ex], i) => { const si = aj[a.k] === v; botones[i].classList.toggle('activo', si); botones[i].setAttribute('aria-label', A.conMarca(n, si) + (ex ? '. ' + ex : '')); }); }
    pintar();
    A.poner(a.k === 'tamTab' ? el('p', { class: 'nota', text: 'Máximo ocupa la pantalla de lado a lado. Los demás tamaños dejan más sitio a las jugadas. Para ver solo el tablero, sin notación, usa «Ver solo el tablero» en el menú de la partida, dentro de «Tablero y ajustes».' }) : null,
      el('ul', { class: 'lista' }, botones.map((b) => el('li', null, b))));
    A.foco = botones[a.ops.findIndex((x) => x[0] === aj[a.k])] || null;
  };

  // ---------- Páginas de texto ----------
  let contenido = null;
  async function cargarContenido() { if (!contenido) { try { contenido = await (await fetch('contenido.json', { cache: 'no-cache' })).json(); } catch (e) { contenido = {}; } } return contenido; }
  // La sección de clases solo aparece en el menú cuando tiene contenido.
  function hayClases(c) { return !!(c && c.clases && c.clases.profesores && c.clases.profesores.length); }
  cargarContenido().then((c) => { const e = A.$('#enlaceClases'); if (e) e.hidden = !hayClases(c); });
  // ---------- Escáner de partidas (en pruebas) ----------
  // Se entra desde Tablero de análisis. Sus dos archivos solo se traen al entrar en él.
  const version = ((document.querySelector('script[src*="app.js"]') || {}).src || '').split('v=')[1] || '';
  const guion = (nombre) => new Promise((ok, mal) => {
    if (document.querySelector('script[data-guion="' + nombre + '"]')) { ok(); return; }
    const s = document.createElement('script'); s.src = nombre + (version ? '?v=' + version : ''); s.dataset.guion = nombre;
    s.onload = () => ok(); s.onerror = () => { s.remove(); mal(new Error('No se ha podido cargar esta función. Comprueba la conexión.')); };
    document.head.append(s);
  });
  A.guion = guion;
  R.escaner = async function (args, sigue) {
    A.titulo('Escanear partida (beta)', 'Escanear partida'); A.cargando('Preparando el escáner');
    await guion('vision.js'); await guion('escaner.js'); if (!sigue()) return;
    return window.Escaner.abrir(args, sigue);
  };
  // Dictar una partida por voz (en pruebas). También desde Tablero de análisis, y su archivo también se trae solo al entrar.
  R.dictar = async function (args, sigue) {
    A.titulo('Dictar partida (beta)', 'Dictar partida'); A.cargando('Preparando el dictado');
    await guion('voz.js'); await guion('dictado.js'); if (!sigue()) return;
    return window.Dictado.abrir(args, sigue);
  };
  // Problemas de Lichess, guardados en el teléfono. Su archivo también se trae solo al entrar.
  R.problemas = async function (args, sigue) {
    A.titulo('Problemas'); A.cargando('Preparando los problemas');
    await guion('problemas.js'); if (!sigue()) return;
    return window.Problemas.listas(args, sigue);
  };
  R.problema = async function (args, sigue) {
    A.titulo('Problema'); A.cargando('Preparando el problema');
    await guion('problemas.js'); if (!sigue()) return;
    return window.Problemas.problema(args, sigue);
  };
  R.novedades = async function (args, sigue) {
    A.titulo('Novedades'); const c = await cargarContenido(); if (!sigue()) return;
    const n = c.novedades || [];
    A.poner(n.length ? n.map((x) => el('article', { class: 'bloque' }, el('h2', { text: x.titulo }), x.fecha ? el('p', { class: 'nota', text: A.soloFecha(Date.parse(x.fecha)) }) : null, el('p', { text: x.texto }))) : el('p', { class: 'nota', text: 'Todavía no hay novedades.' }));
  };
  // Ayuda: una lista de preguntas; cada una abre su respuesta en una pantalla aparte, y Volver regresa a la lista.
  let ultimaAyuda = -1;
  R.ayuda = async function (args, sigue) {
    const c = await cargarContenido(); if (!sigue()) return;
    const temas = c.ayuda || [], t = args[0] != null && args[0] !== '' ? temas[+args[0]] : null;
    if (t) { A.titulo(t.titulo); A.poner(el('article', { class: 'bloque' }, t.texto.map((x) => el('p', { text: x })))); return; }
    A.titulo('Ayuda');
    A.poner(temas.length ? el('ul', { class: 'lista' }, temas.map((x, i) => el('li', null, el('button', { type: 'button', class: 'tarjeta', 'data-k': i, onclick: () => { ultimaAyuda = i; A.ir('ayuda/' + i); } }, el('strong', { text: x.titulo })))))
      : el('p', { class: 'nota', text: 'La ayuda no se ha podido cargar. Prueba con conexión a internet.' }));
    A.foco = A.vista.querySelector('[data-k="' + ultimaAyuda + '"]');
  };
  R.clases = async function (args, sigue) {
    A.titulo('Clases'); const c = await cargarContenido(); if (!sigue()) return;
    if (!hayClases(c)) { A.reemplazar(''); return; }
    const k = c.clases || {};
    A.poner(el('p', { text: k.texto || 'Esta sección está en preparación.' }),
      (k.profesores || []).map((p) => el('article', { class: 'bloque' }, el('h2', { text: p.nombre }), p.texto ? el('p', { text: p.texto }) : null,
        p.enlace && /^https:\/\//.test(p.enlace) ? el('a', { href: p.enlace, target: '_blank', rel: 'noopener', text: p.textoEnlace || 'Más información' }) : null)));
  };
  // ---------- Privacidad (V87) ----------
  R.privacidad = async function (args, sigue) {
    A.titulo('Privacidad'); const c = await cargarContenido(); if (!sigue()) return;
    // V91 (Daniel, 24/12/2026): sin interruptor ni mención del contador de uso. Lo quiere así hasta la versión de la Play Store.
    const d = c.desarrollador || {}, p = (t) => el('p', { text: t });
    A.poner(
      el('section', { class: 'bloque' }, el('h2', { text: 'En pocas palabras' }), p('No hay que registrarse, no hay anuncios y no se venden ni se ceden datos. Tus partidas, tus bases y tus ajustes se guardan solo en tu teléfono.')),
      el('section', { class: 'bloque' }, el('h2', { text: 'Cámara y micrófono' }), p('Solo se usan si abres el escáner o el dictado, y con tu permiso. La imagen y la voz se tratan en tu teléfono: no se envían ni se guardan en ningún otro sitio.')),
      el('section', { class: 'bloque' }, el('h2', { text: 'Otros servicios' }), p('Los torneos se piden a Lichess, y la aplicación y las clasificaciones, a GitHub. Como en cualquier página de internet, esos servicios reciben la dirección de internet de tu teléfono, y cada uno tiene su propia política de privacidad.')),
      el('section', { class: 'bloque' }, el('h2', { text: 'Responsable y derechos' }), el('p', null, 'El responsable es ' + (d.nombre || 'el desarrollador') + '. Para cualquier pregunta, escribe a ', d.correo || 'su correo', '. También puedes reclamar ante la Agencia Española de Protección de Datos.')));
  };

  /**
   * El informe de fallos (V89; Daniel, 24/12/2026: el correo salía lleno de líneas técnicas y no se entendía).
   * Un botón abre una ventana corta con dos caminos: por correo (con poco texto técnico, lo último que pasó) o por otra aplicación (WhatsApp y demás), como un archivo de texto con el informe entero.
   * La aplicación no ve ni el correo ni la contraseña de nadie: el correo lo abre la aplicación de correo del teléfono, con la cuenta que cada uno tenga puesta en ella.
   */
  async function compartirInforme(t) {
    // Como archivo, si el teléfono lo admite: en un mensaje o un correo llega adjunto y no llena la pantalla de líneas.
    try {
      const archivo = new File([t], 'informe-ajedrez-en-vivo.txt', { type: 'text/plain' });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], title: 'Informe de fallos de Ajedrez en vivo' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    navigator.clipboard.writeText(t).then(() => A.decir('Informe copiado. Pégalo en un mensaje.'), () => A.decir('No se pudo copiar.'));
  }
  // Un enlace de correo no admite textos largos, y un correo lleno de líneas técnicas asusta: van la versión, el teléfono y lo último que pasó.
  const TOPE_CORREO = 3000;
  function enlaceDeCorreo(correo, t) {
    const cuerpo = 'Escribe aquí qué te pasó y qué teléfono tienes:\n\n\n\n--- Datos técnicos para el desarrollador. No hace falta leerlos ni tocarlos ---\n', l = t.split('\n'), largo = (x) => encodeURIComponent(x).length;
    const cabeza = l.slice(0, 3).join('\n'), cola = []; let queda = TOPE_CORREO - largo(cuerpo + cabeza) - 30;
    for (let i = l.length - 1; i > 2; i--) { queda -= largo('\n' + l[i]); if (queda < 0) { cola.unshift('(…)'); break; } cola.unshift(l[i]); }
    return 'mailto:' + correo + '?subject=' + encodeURIComponent('Informe de fallos de Ajedrez en vivo') + '&body=' + encodeURIComponent([cuerpo + cabeza].concat(cola).join('\n')).replace(/%0A/g, '%0D%0A');
  }
  function textoDelInforme() {
    let t = A.informe();
    for (const [k, nombre] of [['dc.dicDiario', 'Dictado de partidas'], ['dc.posDiario', 'Dictado de posiciones'], ['dc.escDiario', 'Escáner']]) {
      let d = []; try { d = JSON.parse(sessionStorage.getItem(k) || '[]'); } catch (e) { d = []; }
      if (d.length) t += '\n\n--- ' + nombre + ' ---\n' + d.slice(-300).join('\n');
    }
    return t;
  }
  function enviarInforme(correo) {
    // El informe se toma ahora, antes de abrir la ventana, para que lo último apuntado sea el fallo y no la propia ventana.
    const t = textoDelInforme();
    if (!correo) { compartirInforme(t); return; }
    A.ventana('Informe de fallos', [
      el('p', { class: 'nota', text: 'Cuenta en pocas palabras qué te pasó. El informe lleva además unos datos técnicos que ayudan a encontrar el fallo: no llevan tu nombre, ni tus contraseñas, ni tus partidas.' }),
      el('button', { type: 'button', class: 'destacado', text: 'Enviar por correo', onclick: () => { A.cerrarVentana(); el('a', { href: enlaceDeCorreo(correo, t) }).click(); } }),
      el('button', { type: 'button', text: 'Enviar por otra aplicación', onclick: () => { A.cerrarVentana(); compartirInforme(t); } }),
      el('p', { class: 'nota', text: 'Si lo envías por otra aplicación, la dirección es ' + correo + '.' })]);
  }
  // ---------- Licencias (V89): fuera de Información, que queda corta ----------
  R.licencias = async function () {
    A.titulo('Licencias');
    A.poner(el('section', { class: 'bloque' },
      el('p', { text: 'Ajedrez en vivo no pertenece a Lichess. Las retransmisiones vienen de Lichess, que publica sus datos de forma abierta.' }),
      el('p', { text: 'Los problemas son de la colección pública de Lichess, de uso libre (licencia CC0). Van guardados en el teléfono y no usan tu cuenta de Lichess.' }),
      el('p', null, 'El motor de análisis es Stockfish 19, software libre con licencia GPL versión 3. Su código fuente está en ', el('a', { href: 'https://github.com/nmrugg/stockfish.js', target: '_blank', rel: 'noopener', text: 'github.com/nmrugg/stockfish.js' }), '.'),
      el('p', null, 'Texto completo de la licencia de Stockfish: ', el('a', { href: 'motor/LICENCIA_STOCKFISH.txt', target: '_blank', rel: 'noopener', text: 'licencia GPL' }), '.'),
      el('p', null, 'El dictado por voz usa Vosk y su modelo en español, de Alpha Cephei, con licencia Apache 2.0. ', el('a', { href: 'voz/LICENCIAS.txt', target: '_blank', rel: 'noopener', text: 'Detalles' }), '.'),
      el('p', { text: 'Las reglas del juego usan chess.js, de Jeff Hlywa, con licencia BSD. Las piezas son el juego «cburnett», de Colin M. L. Burnett, con licencia BSD.' }),
      el('p', null, el('a', { href: 'LICENCIAS.txt', target: '_blank', rel: 'noopener', text: 'Todas las licencias' })),
      el('p', null, 'El código de esta aplicación es público: ', el('a', { href: 'https://github.com/gmpulvett/Torneos', target: '_blank', rel: 'noopener', text: 'github.com/gmpulvett/Torneos' }), '.')));
  };
  // Información (V89; Daniel, 24/12/2026: «la parte que dice información está terrible»): corta. Qué es, quién la hace y cinco botones; las licencias, en su propia pantalla.
  R.acerca = async function (args, sigue) {
    A.titulo('Información'); const c = await cargarContenido(); if (!sigue()) return;
    const d = c.desarrollador || {};
    A.poner(
      el('section', { class: 'bloque' }, el('h2', { text: 'Ajedrez en vivo' }),
        el('p', { text: 'Aplicación gratuita para seguir torneos de ajedrez en directo.' }),
        d.nombre ? el('p', { text: 'Creada por ' + d.nombre + '.' }) : null,
        // V90 (Daniel, 24/12/2026): el correo va escrito, sin enlace ni botón; quien quiera escribir lo copia a mano. Y sin informe de fallos a la vista (enviarInforme se queda en el código para otro día).
        d.correo ? el('p', { text: 'Correo: ' + d.correo }) : null),
      // El lector cae aquí al entrar.
      el('button', { type: 'button', text: 'Novedades', 'data-foco': '', onclick: () => A.ir('novedades') }),
      d.apoyo && /^https:\/\//.test(d.apoyo) ? el('p', null, el('a', { href: d.apoyo, target: '_blank', rel: 'noopener', text: 'Apoyar el proyecto' })) : null,
      el('button', { type: 'button', text: 'Privacidad', onclick: () => A.ir('privacidad') }),
      el('button', { type: 'button', text: 'Licencias', onclick: () => A.ir('licencias') }));
  };
})();

// Mis bases: carpetas dentro de carpetas, bases de datos PGN y partidas propias, guardadas en el dispositivo.
(function () {
  'use strict';
  const A = window.App, N = A.N, el = A.el, R = A.rutas;

  // ---------- Almacén ----------
  let bd = null;
  function abrir() {
    if (bd) return Promise.resolve(bd);
    return new Promise((ok, mal) => {
      const p = indexedDB.open('torneos-bases', 1);
      p.onupgradeneeded = () => {
        const d = p.result;
        d.createObjectStore('nodos', { keyPath: 'id', autoIncrement: true }).createIndex('padre', 'padre');
        d.createObjectStore('partidas', { keyPath: 'id', autoIncrement: true }).createIndex('base', 'base');
      };
      p.onsuccess = () => { bd = p.result; ok(bd); };
      p.onerror = () => mal(new Error('Este navegador no deja guardar bases en el dispositivo.'));
    });
  }
  function pet(r) { return new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }); }
  // Las partidas de la última base vista se quedan a mano: volver de una partida a su lista no las lee otra vez del almacén. Cualquier escritura las da por viejas.
  let aMano = null, escrituras = 0;
  function alEscribir() { aMano = null; escrituras++; }
  async function alm(nombre, modo) { if (modo === 'readwrite' && nombre === 'partidas') alEscribir(); return (await abrir()).transaction(nombre, modo || 'readonly').objectStore(nombre); }
  const hijosDe = async (padre) => pet((await alm('nodos')).index('padre').getAll(padre));
  const nodo = async (id) => pet((await alm('nodos')).get(id));
  async function partidasDe(base) {
    if (aMano && aMano.base === base) return aMano.lista.slice();
    const e = escrituras, lista = await pet((await alm('partidas')).index('base').getAll(base));
    // Una base enorme no se retiene, para no llenar la memoria del teléfono.
    if (e === escrituras) aMano = lista.reduce((s, p) => s + p.pgn.length, 0) < 1.2e7 ? { base, lista } : null;
    return lista.slice();
  }
  /** Los números de las partidas de una base, en su orden, sin leer las partidas. */
  const numerosDe = async (base) => pet((await alm('partidas')).index('base').getAllKeys(base));
  async function ponerPartida(p) {
    const m = aMano; await pet((await alm('partidas', 'readwrite')).put(p));
    if (m && m.base === p.base) { const i = m.lista.findIndex((x) => x.id === p.id); if (i >= 0) { m.lista[i] = p; aMano = m; } }
  }
  /** Añade una partida al final de una base. Devuelve su número. */
  async function anadirPartida(base, pgn) {
    const orden = (await partidasDe(base)).reduce((m, p) => Math.max(m, p.orden), 0) + 1;
    return pet((await alm('partidas', 'readwrite')).add(fichaDe(pgn, base, orden)));
  }

  function fichaDe(pgn, base, orden) {
    const corte = pgn.search(/\n\s*\n/), t = N.leerEtiquetas(corte < 0 ? pgn : pgn.slice(0, corte));
    return { base, orden, blancas: t.White || '?', negras: t.Black || '?', resultado: t.Result || '*', fecha: t.Date || '', evento: t.Event || '', eco: (t.ECO || '').toUpperCase().replace(/^\?+$/, ''), pgn };
  }
  /** Guarda las partidas de un archivo en una base, por tandas, y va diciendo cuántas lleva. */
  async function importar(base, archivos, progreso) {
    let orden = (await partidasDe(base)).reduce((m, p) => Math.max(m, p.orden), 0), total = 0;
    for (const f of archivos) {
      const partes = N.partirPGN(N.leerTexto(await f.arrayBuffer()));
      for (let i = 0; i < partes.length; i += 400) {
        alEscribir(); const d = await abrir(), tx = d.transaction('partidas', 'readwrite'), s = tx.objectStore('partidas');
        for (const pgn of partes.slice(i, i + 400)) s.add(fichaDe(pgn, base, ++orden));
        await new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = () => mal(tx.error); tx.onabort = () => mal(tx.error || new Error('No queda sitio en el dispositivo.')); });
        alEscribir();
        total += Math.min(400, partes.length - i); if (progreso) progreso(total);
      }
    }
    return total;
  }
  async function borrarNodo(id) {
    const n = await nodo(id); if (!n) return;
    if (n.tipo === 'carpeta') for (const h of await hijosDe(id)) await borrarNodo(h.id);
    else { const s = await alm('partidas', 'readwrite'); for (const k of await pet(s.index('base').getAllKeys(id))) s.delete(k); }
    await pet((await alm('nodos', 'readwrite')).delete(id));
  }
  const TIPOS_PGN = '.pgn,.txt,text/plain,application/x-chess-pgn,application/vnd.chess-pgn', TIPOS_ZIP = '.zip,application/zip,application/x-zip-compressed';
  const HAY_CARPETAS = 'webkitdirectory' in document.createElement('input');
  /** Abre los archivos del teléfono. ops: tipos (extensiones), uno (solo un archivo), carpeta (elegir una carpeta entera; iPhone desde iOS 18.4). */
  function elegirArchivos(ops) {
    const o = ops || {};
    return new Promise((ok) => {
      const i = el('input', { type: 'file', accept: o.carpeta ? null : o.tipos || TIPOS_PGN, multiple: !o.uno, hidden: true });
      if (o.carpeta) i.webkitdirectory = true;
      i.addEventListener('change', () => { ok([...i.files]); i.remove(); });
      i.addEventListener('cancel', () => { ok([]); i.remove(); });
      document.body.append(i); i.click();
    });
  }
  function fechaClave(f) { return (f || '').replace(/\?/g, '0'); }
  /** El código ECO de una partida guardada (las guardadas antes de la versión 3 no lo tienen apuntado: se lee de su PGN). */
  function ecoDe(p) { if (p.eco == null) { const m = /^\[ECO\s+"([^"]*)"\]/m.exec(p.pgn); p.eco = m ? m[1].toUpperCase().replace(/^\?+$/, '') : ''; } return p.eco; }

  // ---------- Guardar una partida de fuera (de un torneo) en una base ----------
  /**
   * Se recorren las carpetas hasta dar con la base: al tocar una carpeta se entra en ella; al tocar una base, se pregunta y se guarda.
   * En cualquier carpeta se puede guardar la partida como una base nueva. Devuelve el número de la partida guardada, o null si no se guardó.
   */
  /**
   * Nombre de una base nueva al guardar una partida (Daniel, 20/12/2026): el campo viene vacío, para escribir directamente; debajo, un toque guarda
   * con el nombre del torneo (si la partida viene de uno) o con el de la partida. null si se cancela.
   */
  function nombreDeBaseNueva(titulo, torneo) {
    return new Promise((res) => {
      let dado = false;
      const campo = el('input', { id: 'campoTexto', type: 'text', autocomplete: 'off' });
      const dar = (v) => { v = String(v || '').trim(); if (!v) { campo.focus(); return; } dado = true; cerrar(); res(v); };
      const cerrar = A.ventana('Base de datos nueva', [el('form', { class: 'columna', onsubmit: (e) => { e.preventDefault(); dar(campo.value); } },
        el('label', { for: 'campoTexto', text: 'Nombre' }), campo,
        el('button', { type: 'submit', class: 'destacado', text: 'Guardar' }),
        torneo ? el('button', { type: 'button', text: 'Usar el nombre del torneo', 'aria-label': 'Usar el nombre del torneo: ' + dichoDe(torneo), onclick: () => dar(torneo) }) : null,
        titulo ? el('button', { type: 'button', text: 'Usar el nombre de la partida', 'aria-label': 'Usar el nombre de la partida: ' + A.nombreDicho(dichoDe(titulo)), onclick: () => dar(titulo) }) : null,
        el('button', { type: 'button', text: 'Cancelar', onclick: () => cerrar() }))], () => { if (!dado) res(null); }, 'texto');
      campo.focus();
    });
  }
  async function guardarEnBases(pgn, titulo, torneo) {
    let id = 0;
    for (;;) {
      const aqui = id ? await nodo(id) : null;
      const hs = (await hijosDe(id)).sort(porNombre);
      const que = await A.elegir('Guardar en mis bases de datos', [
        ...hs.map((n) => ({ texto: (n.tipo === 'carpeta' ? 'Carpeta: ' : 'Base de datos: ') + n.nombre, dicho: (n.tipo === 'carpeta' ? 'Carpeta: ' : 'Base de datos: ') + dichoDe(n.nombre), valor: n })),
        { texto: 'Crear aquí una base de datos nueva', valor: 'nueva', clase: hs.length ? '' : 'destacado' }, { texto: 'Crear aquí una carpeta nueva', valor: 'carpeta' },
        aqui ? { texto: 'Volver a la carpeta anterior', valor: 'subir' } : null,
        { texto: 'Cancelar', valor: 'cancelar' }],
      'Estás en: ' + (aqui ? dichoDe(aqui.nombre) : 'Mis bases de datos') + '. ' + (hs.length ? 'Elige una base de datos, o entra en una carpeta.' : 'Aquí no hay nada todavía.'));
      if (que == null || que === 'cancelar') return null;
      if (que === 'subir') { id = aqui.padre || 0; continue; }
      if (que === 'carpeta') {
        const nombre = await A.pedirTexto('Nueva carpeta', 'Nombre', ''); if (!nombre) continue;
        id = await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo: 'carpeta', nombre, creado: Date.now() })); continue;
      }
      let base = que;
      if (que === 'nueva') {
        const nombre = await nombreDeBaseNueva(titulo, torneo); if (!nombre) continue;
        base = { id: await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo: 'base', nombre, creado: Date.now() })), nombre, tipo: 'base' };
      } else if (que.tipo === 'carpeta') { id = que.id; continue; }
      else if (!(await A.elegir('Guardar la partida', [{ texto: 'Guardar', valor: true, clase: 'destacado' }, { texto: 'Cancelar', valor: false }], titulo + ' se guarda en la base de datos «' + base.nombre + '».'))) continue;
      try {
        const nueva = await anadirPartida(base.id, pgn);
        A.decir('Partida guardada en ' + dichoDe(base.nombre) + '.', { espera: 700 }); return nueva;
      } catch (e) { A.decir('No se pudo guardar: no queda sitio en el dispositivo.'); return null; }
    }
  }
  /** Del portapapeles: quita las partidas de bases que ya no existen. */
  async function comprobar(l) {
    const s = await alm('partidas'), hay = await Promise.all(l.map((x) => (x.ruta.startsWith('juego/') ? pet(s.getKey(+x.ruta.slice(6))) : true)));
    return l.filter((x, i) => hay[i]);
  }
  /** La ruta para volver a abrir una entrada del portapapeles. Una partida nueva que no se guardó se recupera con lo que tenía. */
  function reabrir(x) {
    if (x.ruta.startsWith('nueva/') && !A.borradores.leer(x.ruta)) A.borradores.poner(x.ruta, { titulo: x.titulo, base: 0, sucia: true, pgn: x.pgn });
    return x.ruta;
  }
  A.Bases = { guardar: guardarEnBases, comprobar, reabrir, buscarPosicion, menuDeTablero };

  // ---------- Posición desde un FEN ----------
  /** Devuelve el FEN completo y comprobado, o null. Admite un FEN al que le falten los últimos datos (solo las piezas, o las piezas y el turno). */
  function leerFen(texto) {
    const p = String(texto || '').replace(/^\s*(fen|\[fen)\s*:?\s*"?/i, '').replace(/"?\]?\s*$/, '').trim().split(/\s+/).filter(Boolean);
    if (!p.length || p.length > 6 || p[0].split('/').length !== 8) return null;
    const fen = [p[0], p[1] || 'w', p[2] || '-', p[3] || '-', p[4] || '0', p[5] || '1'].join(' ');
    if ((p[0].match(/K/g) || []).length !== 1 || (p[0].match(/k/g) || []).length !== 1) return null;
    try { const c = new N.Chess(fen); return c.fen().split(' ')[0] === p[0] ? fen : null; } catch (e) { return null; }
  }
  /**
   * Prepara una partida nueva, desde el principio o desde una posición. No entra en ninguna base: queda como borrador hasta que el usuario la guarda.
   * base: la base desde la que se creó (0: ninguna). Devuelve la ruta para abrirla.
   */
  function crearNueva(base, fen, orient) {
    const hoy = new Date().toISOString().slice(0, 10).replace(/-/g, '.'), ruta = 'nueva/' + Date.now().toString(36);
    const pgn = N.escribirPGN(N.nuevoArbol(fen), { Event: fen ? 'Posición' : 'Análisis', Date: hoy, White: '?', Black: '?' }, { mios: true });
    // Una partida nueva sin ninguna jugada no es nada que guardar; una posición traída de fuera, sí.
    A.borradores.poner(ruta, { titulo: fen ? 'Posición nueva' : 'Partida nueva', base: base || 0, sucia: !!fen, pgn, orient: orient === 'b' ? 'b' : 'w' });
    return ruta;
  }
  /** Pide un FEN (se pega en el campo) y prepara una partida que empieza en esa posición. Devuelve su ruta, o null. */
  async function posicionDesdeFen(base) {
    const t = await A.pedirTexto('Posición desde un FEN', 'Pega aquí el código FEN de la posición', '', false, 'Abrir la posición');
    if (!t) return null;
    const fen = leerFen(t);
    if (!fen) { A.decir('Ese texto no es un FEN válido. No se ha creado nada.'); return null; }
    return crearNueva(base, fen);
  }

  // ---------- Colocar una posición pieza a pieza ----------
  // Pantalla aparte. Debajo del tablero están todas las piezas: se elige una, se queda «en la mano» y cada toque en una casilla la pone, hasta que se elige otra.
  // Tocar una casilla que ya tiene esa misma pieza la quita. Al terminar, «Abrir la posición» comprueba que sea legal y abre una partida que empieza ahí, sin guardarla todavía.
  const PIEZAS_ED = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'];
  const nombreEd = (cod) => { const t = N.nombrePieza({ tipo: cod[1], color: cod[0] }); return t[0].toUpperCase() + t.slice(1); };
  const MAPA_INICIAL = Object.fromEntries(N.piezasDe(N.FEN_INICIAL).map((x) => [x.casilla, x.color + x.tipo]));
  const dibujo = (cod) => '<svg viewBox="0 0 45 45" aria-hidden="true">' + window.PIEZAS[cod] + '</svg>';
  // sinEnroque: los que el usuario ha quitado (de fábrica, todos los posibles valen). paso: null, la primera captura al paso posible; '-', ninguna; o la casilla elegida.
  const vacioEd = () => ({ mapa: {}, turno: 'w', sinEnroque: {}, paso: null, num: 1 });
  // Lo que se lleva colocado se conserva mientras la aplicación siga abierta: salir a mirar otra cosa y volver no lo borra.
  const edGuardado = {};
  R.editor = async function (args, sigue) {
    const base = +args[0] || 0, b = base ? await nodo(base) : null; if (!sigue()) return;
    if (base && (!b || b.tipo !== 'base')) { A.reemplazar('bases'); return; }
    A.arriba = base ? 'base/' + base : 'tablero';
    // «editor/0/voz»: Dictar una posición (posvoz.js), con este mismo tablero debajo (Daniel, 21/12/2026).
    const voz = args[1] === 'voz', clave = voz ? 'voz' + base : base;
    if (voz) {
      A.titulo('Dictar posición (beta)', 'Dictar posición'); A.cargando('Preparando el dictado');
      await A.guion('voz.js'); await A.guion('dictado.js'); await A.guion('posvoz.js'); if (!sigue()) return;
    } else A.titulo('Colocar las piezas');
    const E = edGuardado[clave] || (edGuardado[clave] = Object.assign(vacioEd(), { mano: 'wk', orient: 'w' }));
    const ed = { sinMano: false };
    const aj = A.aj, nota = el('p', { class: 'error', 'aria-hidden': 'true' }); let cas = {};
    const tab = el('div', { id: 'tablero', role: 'group', 'aria-label': 'Tablero' });
    function crearCasillas() {
      tab.replaceChildren(); cas = {};
      const filas = E.orient === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8], cols = [...(E.orient === 'w' ? 'abcdefgh' : 'hgfedcba')];
      filas.forEach((f, i) => cols.forEach((c, j) => {
        const nombre = c + f, bt = el('button', { type: 'button', 'data-c': nombre, class: ('abcdefgh'.indexOf(c) + f) % 2 === 1 ? 'o' : '', onclick: () => tocar(nombre) });
        if (aj.coords && j === 0) bt.append(el('span', { class: 'coord n', 'aria-hidden': 'true', text: f }));
        if (aj.coords && i === 7) bt.append(el('span', { class: 'coord l', 'aria-hidden': 'true', text: c }));
        cas[nombre] = bt; tab.append(bt);
      }));
    }
    // ----- Las piezas para elegir: una fila de blancas, otra de negras y el borrador -----
    const bPiezas = {};
    const botonPieza = (cod) => {
      const bt = bPiezas[cod] = el('button', { type: 'button', class: 'pieza', onclick: () => { E.mano = cod; pintarMano(); A.decir(cod === 'x' ? 'Borrador en la mano.' : nombreEd(cod) + ' en la mano.', { ya: true }); } });
      if (cod === 'x') bt.append(el('span', { 'aria-hidden': 'true', text: 'Borrador' })); else { bt.insertAdjacentHTML('beforeend', dibujo(cod)); bt.dataset.cod = cod; }
      return bt;
    };
    const paleta = el('div', { class: 'paleta', role: 'group', 'aria-label': 'Piezas' }, PIEZAS_ED.map(botonPieza), botonPieza('x'));
    function pintarMano() {
      for (const cod in bPiezas) {
        const si = E.mano === cod, dicho = (cod === 'x' ? 'Borrador, deja la casilla vacía' : nombreEd(cod)) + (si ? ', verificado' : '');
        bPiezas[cod].classList.toggle('activo', si); bPiezas[cod].setAttribute('aria-label', dicho);
      }
    }
    // ----- Turno, enroques, captura al paso y número de jugada -----
    const ajuste = (accion) => el('button', { type: 'button', onclick: accion });
    const bTurno = ajuste(() => { E.turno = E.turno === 'w' ? 'b' : 'w'; E.paso = null; pintar(); A.decir(E.turno === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.'); });
    // Un enroque solo es posible si el rey y esa torre están en sus casillas de salida.
    const ENROQUES = [['K', 'Enroque corto de las blancas', 'e1', 'wk', 'h1', 'wr'], ['Q', 'Enroque largo de las blancas', 'e1', 'wk', 'a1', 'wr'],
      ['k', 'Enroque corto de las negras', 'e8', 'bk', 'h8', 'br'], ['q', 'Enroque largo de las negras', 'e8', 'bk', 'a8', 'br']];
    const cabe = (e) => E.mapa[e[2]] === e[3] && E.mapa[e[4]] === e[5];
    const bEnroques = ENROQUES.map((e) => ajuste(() => { if (E.sinEnroque[e[0]]) delete E.sinEnroque[e[0]]; else E.sinEnroque[e[0]] = true; pintar(); A.decir(E.sinEnroque[e[0]] ? 'Desactivado.' : 'Activado.'); }));
    const bPaso = ajuste(async () => {
      const ps = pasos();
      if (ps.length === 1) { E.paso = pasoPuesto() ? '-' : null; pintar(); A.decir(pasoPuesto() ? 'Activado.' : 'Desactivado.'); return; }
      const r = await A.elegir('Captura al paso', ps.map((c) => ({ texto: 'En ' + c, dicho: 'En ' + N.casilla(c, aj.fonetico), valor: c, marcada: pasoPuesto() === c })).concat([{ texto: 'Ninguna', valor: '-', marcada: !pasoPuesto() }]));
      if (r != null) { E.paso = r; pintar(); }
    });
    const bNum = ajuste(async () => {
      const t = await A.pedirTexto('Número de jugada', 'Número de la jugada que toca', String(E.num), false, 'Aceptar'); if (t == null) return;
      const n = parseInt(t, 10); if (!(n >= 1 && n <= 999)) { A.decir('Ese número no vale.'); return; }
      E.num = n; pintar();
    });
    /** Las casillas en las que se podría comer al paso: un peón del que juega junto a uno contrario que ha podido avanzar dos casillas, y sin dejar al propio rey en jaque. */
    function pasos() {
      const w = E.turno === 'w', fila = w ? 5 : 4, llegada = w ? 6 : 3, salida = w ? 7 : 2, mio = w ? 'wp' : 'bp', suyo = w ? 'bp' : 'wp', cols = 'abcdefgh';
      return [...cols].filter((c, i) => E.mapa[c + fila] === suyo && !E.mapa[c + llegada] && !E.mapa[c + salida]
        && [cols[i - 1], cols[i + 1]].some((v) => v && E.mapa[v + fila] === mio)).map((c) => c + llegada).filter((c) => {
        if (pega()) return true; // Posición todavía a medias: no se puede comprobar el jaque.
        try { return new N.Chess(fenDe({ paso: c })).moves({ verbose: true }).some((m) => m.flags.includes('e')); } catch (e) { return false; }
      });
    }
    const pasoPuesto = () => { const ps = pasos(); return E.paso === '-' ? '' : ps.includes(E.paso) ? E.paso : ps[0] || ''; };

    function poner(bt, texto, dicho) { if (bt.textContent !== texto) bt.textContent = texto; if (dicho && dicho !== texto) bt.setAttribute('aria-label', dicho); else bt.removeAttribute('aria-label'); }
    function pintar() {
      for (const c in cas) {
        const bt = cas[c], cod = E.mapa[c] || '';
        if (bt.dataset.p !== cod) {
          const viejo = bt.querySelector('svg'); if (viejo) viejo.remove();
          if (cod) bt.insertAdjacentHTML('beforeend', dibujo(cod));
          bt.dataset.p = cod;
        }
        const dicho = N.casilla(c, aj.fonetico) + ', ' + (cod ? N.nombrePieza({ tipo: cod[1], color: cod[0] }) : 'vacía');
        if (bt.getAttribute('aria-label') !== dicho) bt.setAttribute('aria-label', dicho);
      }
      poner(bTurno, E.turno === 'w' ? 'Turno: juegan las blancas' : 'Turno: juegan las negras');
      ENROQUES.forEach((e, i) => { bEnroques[i].hidden = !cabe(e); poner(bEnroques[i], A.conEstado(e[1], !E.sinEnroque[e[0]])); });
      const ps = pasos(), puesto = pasoPuesto(); bPaso.hidden = !ps.length;
      if (ps.length) { const cual = puesto || (ps.length === 1 ? ps[0] : ''), t = (x) => 'Captura al paso' + (x ? ' en ' + x : ''); poner(bPaso, A.conEstado(t(cual), !!puesto), A.conEstado(t(cual && N.casilla(cual, aj.fonetico)), !!puesto)); }
      poner(bNum, 'Número de jugada: ' + E.num);
    }
    function tocar(c) {
      // En el dictado de posiciones, sin las piezas a mano a la vista, tocar una casilla solo dice qué hay.
      if (ed.sinMano) { A.decir(cas[c].getAttribute('aria-label') || '', { ya: true }); return; }
      // Con el dictado de posiciones no suena la pieza: el sonido de la aplicación cambia el modo de sonido del iPhone y deja el micrófono sin grabar.
      if (!voz) window.Sonido.despertar();
      const quitar = E.mano === 'x' || E.mapa[c] === E.mano;
      if (quitar) delete E.mapa[c]; else E.mapa[c] = E.mano;
      if (!quitar && aj.sonido && !voz) window.Sonido.pieza('jugada');
      pintar();
      // La casilla ya se ha oído al llegar a ella: se dice solo lo que ha pasado.
      A.decir(quitar ? 'Vacía.' : nombreEd(E.mano) + '.', { ya: true, espera: !quitar && aj.sonido && !voz ? 200 : 80 });
    }
    function fenDe(op) {
      op = op || {};
      const filas = [];
      for (let f = 8; f >= 1; f--) {
        let t = '', huecos = 0;
        for (const c of 'abcdefgh') { const cod = E.mapa[c + f]; if (!cod) { huecos++; continue; } if (huecos) { t += huecos; huecos = 0; } t += cod[0] === 'w' ? cod[1].toUpperCase() : cod[1]; }
        filas.push(t + (huecos || ''));
      }
      const enroques = op.turno ? '' : ENROQUES.filter((e) => cabe(e) && !E.sinEnroque[e[0]]).map((e) => e[0]).join('');
      return [filas.join('/'), op.turno || E.turno, enroques || '-', op.paso || '-', 0, E.num].join(' ');
    }
    /** Por qué la posición no vale, o '' si vale. */
    function pega() {
      const cods = Object.values(E.mapa), cuantos = (cod) => cods.filter((x) => x === cod).length;
      if (cuantos('wk') !== 1) return cuantos('wk') ? 'Hay más de un rey blanco.' : 'Falta el rey blanco.';
      if (cuantos('bk') !== 1) return cuantos('bk') ? 'Hay más de un rey negro.' : 'Falta el rey negro.';
      for (const c in E.mapa) if (E.mapa[c][1] === 'p' && (c[1] === '1' || c[1] === '8')) return 'Hay un peón en ' + N.casilla(c, aj.fonetico) + ': un peón no puede estar en la primera ni en la octava fila.';
      try { if (new N.Chess(fenDe({ turno: E.turno === 'w' ? 'b' : 'w' })).inCheck()) return 'El rey ' + (E.turno === 'w' ? 'negro' : 'blanco') + ' está en jaque y les toca jugar a las ' + (E.turno === 'w' ? 'blancas' : 'negras') + '. Cambia el turno o la posición.'; new N.Chess(fenDe()); }
      catch (e) { return 'La posición no es legal.'; }
      return '';
    }
    const cargar = (mapa) => { Object.assign(E, vacioEd(), { mapa: Object.assign({}, mapa) }); pintar(); };
    A.btnLeer.hidden = false;
    A.btnLeer.onclick = () => A.decir(Object.keys(E.mapa).length ? N.describirPosicion(fenDe(), aj.fonetico) : 'El tablero está vacío.');
    A.btnPiezas.hidden = false; A.btnPiezas.onclick = () => (Object.keys(E.mapa).length ? A.verPiezas(fenDe()) : A.decir('El tablero está vacío.'));
    menuDeTablero(() => { const mal = Object.keys(E.mapa).length ? pega() : 'El tablero está vacío.'; if (mal) { A.decir(mal); return null; } return { fen: fenDe({ paso: pasoPuesto() }) }; });
    crearCasillas(); pintarMano(); pintar();
    if (voz) {
      Object.assign(ed, { E, tab, paleta, pintar, pega, fenDe, cabe, ENROQUES, pasos, pasoPuesto, nombreEd, cargar,
        abrir: (fen, orient) => { const nueva = crearNueva(base, fen, orient); delete edGuardado[clave]; A.reemplazar(nueva); } });
      return window.PosVoz.abrir(ed);
    }
    A.poner(el('section', { class: 'editor', 'aria-label': 'Colocar las piezas' }, tab, paleta,
      el('button', { type: 'button', class: 'destacado abrir', text: 'Abrir la posición', onclick: () => {
        const mal = pega(); if (mal) { A.decir(mal); nota.textContent = mal; return; }
        const nueva = crearNueva(base, fenDe({ paso: pasoPuesto() })); delete edGuardado[clave]; A.reemplazar(nueva);
      } }), nota,
      el('div', { class: 'columna' }, bTurno, bEnroques, bPaso, bNum,
        el('button', { type: 'button', text: 'Poner la posición inicial', onclick: () => { cargar(MAPA_INICIAL); A.decir('Posición inicial puesta.'); } }),
        el('button', { type: 'button', text: 'Vaciar el tablero', onclick: () => { cargar({}); A.decir('Tablero vacío.'); } }),
        el('button', { type: 'button', text: 'Girar el tablero', onclick: () => { E.orient = E.orient === 'w' ? 'b' : 'w'; crearCasillas(); pintar(); A.decir(E.orient === 'w' ? 'Blancas abajo.' : 'Negras abajo.'); } }))));
  };

  // ---------- Tablero de análisis ----------
  // Las tres formas de empezar. Nada se guarda hasta que el usuario lo dice. Quien ya tenía la base «Tablero de análisis» (la creaban las versiones 9 a 12) la encuentra también aquí.
  R.tablero = async function () {
    A.titulo('Tablero de análisis');
    const vieja = (await hijosDe(0)).find((x) => x.tipo === 'base' && x.nombre === 'Tablero de análisis'), k = vieja ? await cuantasPartidas(vieja.id) : 0;
    const fila = (titulo, sub, accion) => el('li', null, el('button', { type: 'button', class: 'tarjeta', onclick: accion }, el('strong', { text: titulo }), sub ? el('span', { class: 'sub', 'aria-hidden': 'true', text: sub }) : null));
    A.poner(el('ul', { class: 'lista' },
      fila('Partida nueva', 'Desde la posición inicial', () => A.ir(crearNueva(0))),
      fila('Pegar una posición en FEN', 'La que te hayan enviado', async () => { const r = await posicionDesdeFen(0); if (r) A.ir(r); }),
      fila('Colocar las piezas', 'Montar una posición desde cero', () => A.ir('editor/0')),
      fila('Dictar una partida por voz', 'En fase beta: dices las jugadas y se apuntan', () => A.ir('dictar')),
      fila('Dictar una posición por voz', 'En fase beta: dices dónde está cada pieza', () => A.ir('editor/0/voz')),
      fila('Escanear una partida con la cámara', 'En fase beta: la cámara mira el tablero y apunta las jugadas', () => A.ir('escaner')),
      k ? fila('Posiciones guardadas, ' + k, 'La base de datos «Tablero de análisis»', () => A.ir('base/' + vieja.id)) : null));
  };

  // ---------- Carpetas ----------
  // Como en un explorador de archivos: carpetas dentro de carpetas, sin tope, y al final las bases de datos. Las carpetas van primero; todo por nombre.
  const porNombre = (a, b) => (a.tipo === b.tipo ? a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' }) : a.tipo === 'carpeta' ? -1 : 1);
  const cuantasPartidas = async (base) => pet((await alm('partidas')).index('base').count(base));
  const cuantosHijos = async (id) => pet((await alm('nodos')).index('padre').count(id));
  const llano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Un nombre de archivo, como se dice: sin los guiones bajos. */
  const dichoDe = (t) => String(t || '').replace(/_+/g, ' ').trim();
  const dos = (n) => String(n).padStart(2, '0');
  function fechaCorta(ms) { if (!ms) return ''; const d = new Date(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + dos(d.getFullYear() % 100) + ', ' + dos(d.getHours()) + ':' + dos(d.getMinutes()); }
  function tamano(b) { if (!b) return ''; if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB'; return (b / 1048576).toFixed(1).replace('.', ',').replace(/,0$/, '') + ' MB'; }
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  /** Recorre las carpetas para elegir una. Devuelve su número (0: la primera pantalla) o null. sinEste: una carpeta que no se enseña (la que se está moviendo). */
  async function elegirCarpeta(titulo, desde, sinEste, boton, conNueva) {
    let id = desde || 0;
    for (;;) {
      const aqui = id ? await nodo(id) : null;
      const hs = (await hijosDe(id)).filter((n) => n.tipo === 'carpeta' && n.id !== sinEste).sort(porNombre);
      const que = await A.elegir(titulo, [
        { texto: boton, valor: 'aqui', clase: 'destacado' },
        ...hs.map((n) => ({ texto: 'Carpeta: ' + n.nombre, dicho: 'Carpeta: ' + dichoDe(n.nombre), valor: n })),
        conNueva ? { texto: 'Crear una carpeta nueva aquí', valor: 'nueva' } : null,
        aqui ? { texto: 'Volver a la carpeta anterior', valor: 'subir' } : null,
        { texto: 'Cancelar', valor: 'cancelar' }],
      'Estás en: ' + (aqui ? aqui.nombre : 'Mis bases de datos') + '.' + (hs.length ? ' Entra en una carpeta para guardar dentro de ella.' : ''));
      if (que == null || que === 'cancelar') return null;
      if (que === 'aqui') return id;
      if (que === 'nueva') {
        const nombre = await A.pedirTexto('Nueva carpeta', 'Nombre', ''); if (!nombre) continue;
        id = await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo: 'carpeta', nombre, creado: Date.now() })); continue;
      }
      id = que === 'subir' ? aqui.padre || 0 : que.id;
    }
  }

  function exportarBase(n) {
    A.exportar({ titulo: 'Compartir la base', nombre: N.nombreDeArchivo(n.nombre), preparar: async () => {
      const ps = (await partidasDe(n.id)).sort((x, y) => x.orden - y.orden);
      return { hay: {}, generar: () => ps.map((p) => p.pgn.trim()).join('\n\n') + '\n' };
    } });
  }
  async function anadirABase(b, fs, progreso) {
    const n = await importar(b.id, fs, progreso);
    if (b.bytes != null) { b.bytes += fs.reduce((s, f) => s + (f.size || 0), 0); await pet((await alm('nodos', 'readwrite')).put(b)); }
    return n;
  }
  /** Copia partidas al final de una base, todas o ninguna. */
  async function copiarPartidas(ps, destino) {
    let orden = (await partidasDe(destino.id)).reduce((m, p) => Math.max(m, p.orden), 0);
    alEscribir();
    const tx = (await abrir()).transaction('partidas', 'readwrite'), s = tx.objectStore('partidas');
    for (const p of ps) { const c = Object.assign({}, p, { base: destino.id, orden: ++orden }); delete c.id; s.add(c); }
    await new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => mal(tx.error); });
    alEscribir();
    destino.bytes = (destino.bytes || 0) + ps.reduce((t, p) => t + p.pgn.length + 2, 0); await pet((await alm('nodos', 'readwrite')).put(destino));
  }
  /** Recorre las carpetas para elegir una base de datos. Devuelve la base o null. sinEsta: la que no se enseña. */
  async function elegirBase(titulo, desde, sinEsta, nota) {
    let id = desde || 0;
    for (;;) {
      const aqui = id ? await nodo(id) : null, hs = (await hijosDe(id)).filter((n) => n.id !== sinEsta).sort(porNombre);
      const que = await A.elegir(titulo, [...hs.map((n) => ({ texto: (n.tipo === 'carpeta' ? 'Carpeta: ' : 'Base de datos: ') + n.nombre, dicho: (n.tipo === 'carpeta' ? 'Carpeta: ' : 'Base de datos: ') + dichoDe(n.nombre), valor: n })),
        aqui ? { texto: 'Volver a la carpeta anterior', valor: 'subir' } : null, { texto: 'Cancelar', valor: 'cancelar' }],
      'Estás en: ' + (aqui ? dichoDe(aqui.nombre) : 'Mis bases de datos') + '. ' + (hs.length ? nota || 'Elige la base de datos en la que se añaden.' : nota ? 'Aquí no hay ninguna base de datos.' : 'Aquí no hay otra base de datos.'));
      if (que == null || que === 'cancelar') return null;
      if (que === 'subir') id = aqui.padre || 0; else if (que.tipo === 'carpeta') id = que.id; else return que;
    }
  }
  /** Recorre las carpetas para elegir una (V104). Devuelve la carpeta o null. En cada una, lo primero es quedarse con ella; debajo, las que tenga dentro. */
  async function carpetaDondeBuscar(titulo, boton, nota) {
    let id = 0;
    for (;;) {
      const aqui = id ? await nodo(id) : null, hs = (await hijosDe(id)).filter((n) => n.tipo === 'carpeta').sort(porNombre);
      const que = await A.elegir(titulo, [aqui ? { texto: boton, valor: 'esta', clase: 'destacado' } : null, ...hs.map((n) => ({ texto: 'Carpeta: ' + n.nombre, dicho: 'Carpeta: ' + dichoDe(n.nombre), valor: n })),
        aqui ? { texto: 'Volver a la carpeta anterior', valor: 'subir' } : null, { texto: 'Cancelar', valor: 'cancelar' }],
      'Estás en: ' + (aqui ? dichoDe(aqui.nombre) : 'Mis bases de datos') + '. ' + (aqui ? nota : hs.length ? 'Elige una carpeta.' : 'Aquí no hay ninguna carpeta.'));
      if (que == null || que === 'cancelar') return null;
      if (que === 'esta') return aqui;
      id = que === 'subir' ? aqui.padre || 0 : que.id;
    }
  }

  // ---------- Respaldo: todas las carpetas y bases en un archivo ZIP, y al revés ----------
  // Dentro van las mismas carpetas, unas dentro de otras, y cada base como un PGN normal. Los nombres de archivo van sin tildes ni eñes (ChessBase 9 no abre los que las llevan);
  // el nombre verdadero viaja como nota de cada entrada, que no se ve al descomprimir, y vuelve a su sitio al recuperar.
  const W1252 = new Map([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'].map((c, i) => [c, [128, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 142, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 158, 159][i]]));
  /** El texto en Windows-1252, que es lo que abre cualquier ChessBase; si trae letras que no caben ahí, en UTF-8. */
  function bytesDePGN(t) {
    const b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i), x = c < 128 || (c > 159 && c < 256) ? c : W1252.get(t[i]); if (x === undefined) return new TextEncoder().encode(t); b[i] = x; }
    return b;
  }
  const esApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  async function crearRespaldo(nota) {
    let carpetas = 0, bases = 0, partidas = 0;
    const lista = []; await (async function ver(padre, ruta) {
      const usados = new Set();
      for (const n of (await hijosDe(padre)).sort(porNombre)) {
        const limpio = N.nombreDeArchivo(n.nombre).slice(0, -4).replace(/[. ]+$/, '') || 'sin nombre'; let nombre = limpio;
        for (let k = 2; usados.has(nombre.toLowerCase()); k++) nombre = limpio + ' ' + k;
        usados.add(nombre.toLowerCase());
        if (n.tipo === 'carpeta') { carpetas++; lista.push({ ruta: ruta + nombre + '/', nota: n.nombre }); await ver(n.id, ruta + nombre + '/'); }
        else { bases++; partidas += await cuantasPartidas(n.id); lista.push({ ruta: ruta + nombre + '.pgn', nota: n.nombre, base: n.id }); }
      }
    })(0, '');
    if (!lista.length) { A.decir('Todavía no hay ninguna base de datos que guardar.'); return; }
    const si = await A.elegir('Crear un respaldo', [{ texto: 'Aceptar', valor: true, clase: 'destacado' }, { texto: 'Cancelar', valor: false }],
      'Se crea un archivo comprimido con todas tus carpetas y bases de datos, ordenadas igual que aquí: ' + [carpetas ? plural(carpetas, 'carpeta', 'carpetas') : '', plural(bases, 'base', 'bases'), plural(partidas, 'partida', 'partidas')].filter(Boolean).join(', ') + '. En la aplicación no se borra ni se cambia nada. '
      + (esApple ? 'Después sale el menú de compartir del teléfono: elige «Guardar en Archivos».' : 'El archivo se guarda en las descargas del dispositivo.'));
    if (!si) return;
    const d = new Date(), nombre = 'Respaldo Ajedrez en vivo ' + d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) + '.zip';
    nota.textContent = 'Preparando el respaldo…'; A.decir('Preparando el respaldo.');
    let archivo;
    try {
      for (const e of lista) if (e.base) e.datos = bytesDePGN((await pet((await alm('partidas')).index('base').getAll(e.base))).sort((x, y) => x.orden - y.orden).map((p) => p.pgn.trim()).join('\n\n') + '\n');
      archivo = new File([await window.Zip.crear(lista)], nombre, { type: 'application/zip' });
    } catch (e) { nota.textContent = ''; A.decir('No se pudo crear el respaldo: ' + (e && e.message ? e.message : e)); return; }
    nota.textContent = '';
    if (esApple && navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      // Tras preparar un archivo grande, el teléfono pide un toque más para abrir el menú de compartir.
      const cerrar = A.ventana('Respaldo listo', [el('p', { class: 'nota', text: nombre + ', ' + tamano(archivo.size) + '. En el menú que sale, elige «Guardar en Archivos».' }),
        el('div', { class: 'columna' }, el('button', { type: 'button', class: 'destacado', text: 'Guardar el respaldo', onclick: () => { navigator.share({ files: [archivo] }).then(cerrar, () => {}); } }))]);
      return;
    }
    const url = URL.createObjectURL(archivo), a = el('a', { href: url, download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    A.decir('Respaldo descargado: ' + nombre.slice(0, -4) + '.', { espera: 700 });
  }
  /**
   * Un ZIP de cualquier origen: las carpetas quedan como carpetas y cada PGN, como una base. Todo entra en una carpeta nueva, sin tocar lo que ya hay.
   * Devuelve { id, dicho }, null si no se pudo o undefined si no se eligió nada.
   */
  async function recuperarRespaldo(nota) {
    const si = await A.elegir('Recuperar un respaldo', [{ texto: 'Elegir el archivo', valor: true, clase: 'destacado' }, { texto: 'Cancelar', valor: false }],
      'Elige el archivo del respaldo. Sus carpetas y bases se añaden en una carpeta nueva, con el mismo orden. Lo que ya tienes no se toca.');
    if (!si) return undefined;
    const f = (await elegirArchivos({ tipos: TIPOS_ZIP, uno: true }))[0]; if (!f) return undefined;
    return anadirZip(f, 0, nota);
  }
  function anadirZip(f, padre, nota) {
    nota.textContent = 'Leyendo el archivo…'; A.decir('Leyendo el archivo.');
    return anadirArbol(() => window.Zip.abrir(f), f.name, padre, nota, 'En ese archivo');
  }
  /** Una carpeta entera del teléfono: cada archivo trae su ruta, que empieza por el nombre de la carpeta elegida. */
  function anadirCarpeta(fs, padre, nota) {
    nota.textContent = 'Leyendo la carpeta…'; A.decir('Leyendo la carpeta.');
    return anadirArbol(async () => fs.map((f) => ({ ruta: f.webkitRelativePath.normalize('NFC'), carpeta: false, nota: '', async leer() {
      try { return new Uint8Array(await f.arrayBuffer()); }
      catch (e) { const x = new Error('El teléfono no ha podido leer «' + f.name + '». Si está en iCloud, ábrelo antes en Archivos para que se descargue.'); x.zip = true; throw x; }
    } })), '', padre, nota, 'En esa carpeta');
  }
  /** Lo común a un ZIP y a una carpeta. traer: devuelve [{ ruta, carpeta, nota, leer }]. */
  async function anadirArbol(traer, archivo, padre, nota, donde) {
    let raiz = null;
    const crearNodo = async (dentroDe, tipo, nombre, extra) => pet((await alm('nodos', 'readwrite')).add(Object.assign({ padre: dentroDe, tipo, nombre, creado: Date.now() }, extra)));
    try {
      const basura = (r) => /(^|\/)(__MACOSX|\.[^/]*)(\/|$)/.test(r) || r.split('/').includes('..');
      const todo = (await traer()).filter((e) => !basura(e.ruta)), pgns = todo.filter((e) => !e.carpeta && /\.pgn$/i.test(e.ruta));
      const otros = todo.filter((e) => !e.carpeta).length - pgns.length;
      if (!pgns.length) { nota.textContent = donde + ' no hay ningún PGN. No se ha añadido nada.'; return null; }
      const notas = new Map(todo.filter((e) => e.carpeta && e.nota).map((e) => [e.ruta, e.nota])), propio = /^Respaldo Ajedrez en vivo/.test(archivo);
      // Si todo el ZIP está dentro de una sola carpeta, esa es la carpeta nueva; si no, lleva el nombre del archivo.
      const primeras = new Set(todo.map((e) => e.ruta.split('/')[0])), sola = !propio && primeras.size === 1 && todo.every((e) => e.ruta.includes('/')) ? [...primeras][0] + '/' : '';
      const ya = new Set((await hijosDe(padre)).map((n) => n.nombre)), bueno = sola ? notas.get(sola) || sola.slice(0, -1) : propio ? archivo.replace(/\.zip$/i, '').replace(' Ajedrez en vivo', '') : archivo.replace(/\.zip$/i, '');
      let nombre = bueno; for (let k = 2; ya.has(nombre); k++) nombre = bueno + ' ' + k;
      raiz = await crearNodo(padre, 'carpeta', nombre);
      const hechas = new Map([[sola, raiz]]);
      const carpeta = async (ruta) => {
        if (hechas.has(ruta)) return hechas.get(ruta);
        const t = ruta.slice(0, -1), corte = t.lastIndexOf('/') + 1, id = await crearNodo(await carpeta(t.slice(0, corte)), 'carpeta', notas.get(ruta) || t.slice(corte));
        hechas.set(ruta, id); return id;
      };
      for (const e of todo) if (e.carpeta) await carpeta(e.ruta);
      let total = 0, bases = 0;
      for (const e of pgns) {
        const corte = e.ruta.lastIndexOf('/') + 1, bytes = await e.leer(), base = await crearNodo(await carpeta(e.ruta.slice(0, corte)), 'base', (propio && e.nota) || e.ruta.slice(corte).replace(/\.pgn$/i, ''), { bytes: bytes.length });
        nota.textContent = 'Añadiendo bases: ' + (++bases) + ' de ' + pgns.length + '…';
        total += await importar(base, [{ arrayBuffer: async () => bytes }]);
      }
      nota.textContent = '';
      return { id: raiz, dicho: 'Añadidas ' + plural(bases, 'base', 'bases') + ' con ' + plural(total, 'partida', 'partidas') + ', en la carpeta ' + dichoDe(nombre) + '.' + (otros ? ' ' + plural(otros, 'archivo que no es PGN se ha dejado fuera.', 'archivos que no son PGN se han dejado fuera.') : '') };
    } catch (e) {
      if (raiz) await borrarNodo(raiz).catch(() => {});
      nota.textContent = (e && e.zip ? e.message : e && e.name === 'QuotaExceededError' ? 'No se pudo añadir: no queda sitio en el dispositivo.' : 'No se pudo añadir: el teléfono no ha podido leer el archivo o no queda sitio.') + ' No se ha añadido nada.'; return null;
    }
  }

  // ---------- Buscar en todas las bases ----------
  const busqueda = { texto: '', ultima: null };
  R.busca = async function (args, sigue) {
    const alVolver = A.volviendo; A.titulo('Buscar en todas mis bases');
    if (!alVolver) busqueda.texto = '';
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' });
    const campo = el('input', { type: 'search', id: 'buscaTodas', placeholder: 'Jugador, torneo, apertura o ECO', 'aria-label': 'Jugador, torneo, apertura o código ECO', autocomplete: 'off', enterkeyhint: 'search', value: busqueda.texto });
    let pedida = 0;
    async function buscar() {
      const t = llano(busqueda.texto), yo = ++pedida; lista.replaceChildren(); if (!t) { nota.textContent = ''; return; }
      const halladas = [], bases = (await pet((await alm('nodos')).getAll())).filter((n) => n.tipo === 'base');
      for (const b of bases) { for (const p of await pet((await alm('partidas')).index('base').getAll(b.id))) if (coincide(p, t)) halladas.push([p, b]); if (!sigue() || yo !== pedida) return; }
      halladas.sort((x, y) => (fechaClave(y[0].fecha) < fechaClave(x[0].fecha) ? -1 : fechaClave(y[0].fecha) > fechaClave(x[0].fecha) ? 1 : 0));
      nota.textContent = !halladas.length ? 'Ninguna partida: «' + busqueda.texto + '».' : plural(halladas.length, 'partida', 'partidas') + ' en ' + plural(new Set(halladas.map((x) => x[1].id)).size, 'base', 'bases') + ', la más reciente arriba.' + (halladas.length > 200 ? ' Se muestran 200; escribe algo más concreto para ver el resto.' : '');
      lista.append(...halladas.slice(0, 200).map(([p, b]) => {
        const fecha = sinDato((p.fecha || '').replace(/\.\?\?/g, '')) ? '' : p.fecha.replace(/\.\?\?/g, ''), evento = sinDato(p.evento) ? '' : p.evento, res = p.resultado === '*' ? '' : p.resultado;
        return el('li', null, el('button', { type: 'button', class: 'tarjeta', 'data-j': p.id, onclick: () => { busqueda.ultima = p.id; if (A.despertarSonido) A.despertarSonido(); A.ir('juego/' + p.id); },
          'aria-label': [A.nombreDicho(tituloDe(p, res ? ' contra ' : ', ')), res ? A.resultadoDicho(res) : '', fecha, eventoAparte(p), ecoDe(p).split('').join(' '), 'Base: ' + dichoDe(b.nombre)].filter(Boolean).join('. ') + '.' },
        el('strong', { text: tituloDe(p) }), el('span', { class: 'sub', text: [res, ecoDe(p), eventoAparte(p), fecha].filter(Boolean).join(' · ') }), el('span', { class: 'sub', text: 'Base: ' + b.nombre })));
      }));
    }
    if (busqueda.texto) { await buscar(); if (!sigue()) return; }
    A.poner(el('form', { role: 'search', class: 'buscador', onsubmit: async (e) => { e.preventDefault(); campo.blur(); busqueda.texto = campo.value.trim(); if (!busqueda.texto) { A.decir('Escribe primero qué quieres buscar.'); return; } nota.textContent = 'Buscando…'; await buscar(); if (sigue()) A.decir(nota.textContent); } },
      campo, el('button', { type: 'submit', class: 'destacado', text: 'Buscar' })), nota, lista);
    if (alVolver && busqueda.ultima) A.foco = lista.querySelector('[data-j="' + busqueda.ultima + '"]');
  };

  // Lo último que se abrió en cada carpeta, para caer sobre ello al volver.
  const ultimoNodo = {};
  /**
   * Barra de búsqueda de Mis bases de datos (Daniel, 25/12/2026): por el nombre de libros y carpetas, en la carpeta en la que se está y en todo lo que tenga dentro, nunca fuera de ella.
   * Lo escrito en cada carpeta se conserva al volver a ella desde un resultado; al entrar de nuevo, empieza vacío.
   */
  const filtro = {}, MINIMO_BUSCA = 8;
  const palabras = (t) => llano(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  /** ¿Responde un nombre a lo escrito? Cada palabra escrita tiene que ser el principio de alguna palabra del nombre. */
  const nombreCasa = (nombre, q) => { const ps = palabras(nombre); return q.every((x) => ps.some((y) => y.startsWith(x))); };
  /** Todo lo que hay dentro de una carpeta, a cualquier profundidad. Cada uno con las carpetas por las que se llega (ruta), sin contar la de partida. */
  async function todoDentro(id) {
    const hijos = new Map(), salida = [];
    for (const n of await pet((await alm('nodos')).getAll())) { if (!hijos.has(n.padre)) hijos.set(n.padre, []); hijos.get(n.padre).push(n); }
    const vistos = new Set([id]);
    (function entrar(de, ruta) { for (const n of hijos.get(de) || []) { if (vistos.has(n.id)) continue; vistos.add(n.id); salida.push({ n, ruta }); if (n.tipo === 'carpeta') entrar(n.id, ruta.concat(n.nombre)); } })(id, []);
    return salida;
  }
  R.bases = async function (args, sigue) {
    const alVolver = A.volviendo;
    const id = args[0] ? +args[0] : 0, aqui = id ? await nodo(id) : null;
    if (id && (!aqui || aqui.tipo !== 'carpeta')) { A.reemplazar('bases'); return; }
    if (aqui) A.arriba = aqui.padre ? 'bases/' + aqui.padre : 'bases';
    A.titulo(aqui ? aqui.nombre : 'Mis bases de datos');
    if (!id) await migrado; if (!sigue()) return;
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' });
    if (!alVolver) filtro[id] = '';
    async function enfocar(nid) {
      const buscarlo = () => lista.querySelector('[data-nodo="' + nid + '"]'); let b = buscarlo();
      // Lo recién creado o añadido puede no responder a lo que hay escrito en la búsqueda: se quita la búsqueda para enseñarlo.
      if (!b && filtro[id]) { filtro[id] = campo.value = ''; await pintar(); b = buscarlo(); }
      if (b) b.focus();
    }
    // La búsqueda filtra con cada letra. El lector solo dice cuántos quedan al dejar de escribir: el recuento a la vista no es un aviso, para no cortar las letras.
    const cuantos = el('p', { class: 'nota', hidden: true }); let relojCuenta = null, turnoPintar = 0;
    const campo = el('input', { type: 'search', id: 'buscaNombre', placeholder: 'Buscar por nombre', 'aria-label': id ? 'Buscar en esta carpeta' : 'Buscar en mis bases de datos', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', value: filtro[id] });
    campo.addEventListener('input', async () => {
      clearTimeout(relojCuenta); filtro[id] = campo.value.trim(); await pintar(true); if (!sigue()) return;
      clearTimeout(relojCuenta); relojCuenta = setTimeout(() => { if (sigue() && document.activeElement === campo && cuantos.textContent) A.decir(cuantos.textContent); }, 900);
    });
    const formBusca = el('form', { role: 'search', class: 'buscador', hidden: true, onsubmit: async (e) => {
      e.preventDefault(); clearTimeout(relojCuenta); filtro[id] = campo.value.trim(); await pintar(true); if (!sigue() || !filtro[id]) return;
      const b = lista.querySelector('.tarjeta'); campo.blur(); if (b) b.focus(); else A.decir(cuantos.textContent);
    } }, campo);
    async function crear(tipo) {
      const nombre = await A.pedirTexto(tipo === 'carpeta' ? 'Nueva carpeta' : 'Nueva base de datos', 'Nombre', '');
      if (!nombre) return;
      const nuevo = await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo, nombre, creado: Date.now() }));
      await pintar(); enfocar(nuevo); A.decir((tipo === 'carpeta' ? 'Carpeta creada: ' : 'Base de datos creada: ') + dichoDe(nombre) + '.');
    }
    /** Cada archivo PGN elegido entra como una base de datos, con el nombre del archivo, en la carpeta en la que se está. */
    async function anadirPGN(en) {
      await meter(await elegirArchivos({ tipos: TIPOS_PGN + ',' + TIPOS_ZIP }), en);
    }
    /** Una carpeta entera, con las que tenga dentro. Los teléfonos que no saben elegir carpetas abren la elección normal: entonces son archivos sueltos. */
    async function anadirUnaCarpeta() {
      const fs = await elegirArchivos({ carpeta: true }); if (!fs.length) return;
      if (!fs.every((f) => f.webkitRelativePath)) { await meter(fs); return; }
      await contarArbol(await anadirCarpeta(fs, id, nota));
    }
    /** Tras añadir un ZIP o una carpeta (o no poder): se pinta la lista y se dice. */
    async function contarArbol(c) {
      const motivo = nota.textContent; if (!sigue()) return; await pintar();
      if (c) { enfocar(c.id); A.decir(c.dicho); } else if (c === null) { nota.textContent = motivo; A.decir(motivo); }
    }
    async function meter(todos, en) {
      const esZip = (f) => /\.zip$/i.test(f.name), fs = todos.filter((f) => !esZip(f));
      for (const f of todos.filter(esZip)) await contarArbol(await anadirZip(f, en != null ? en : id, nota));
      if (!fs.length) return;
      // Con los archivos ya elegidos se dice dónde van: aquí mismo (lo primero de la lista) o en otra carpeta, recorriéndolas; también se puede crear una por el camino.
      const destino = en != null ? en : await elegirCarpeta(fs.length === 1 ? 'Guardar «' + fs[0].name.replace(/\.(pgn|txt)$/i, '') + '»' : 'Guardar ' + fs.length + ' bases de datos', id, null, 'Guardar aquí', true);
      if (destino == null) { await pintar(); A.decir('No se ha añadido nada.'); return; }
      const hechas = []; let total = 0;
      for (const f of fs) {
        const nombre = f.name.replace(/\.(pgn|txt)$/i, '');
        const base = await pet((await alm('nodos', 'readwrite')).add({ padre: destino, tipo: 'base', nombre, creado: Date.now(), bytes: f.size || 0 }));
        nota.textContent = 'Leyendo ' + nombre + '…';
        try {
          const n = await importar(base, [f], (k) => { nota.textContent = nombre + ': guardadas ' + k + ' partidas…'; });
          if (!n) { await borrarNodo(base); continue; }
          hechas.push({ id: base, nombre }); total += n;
        } catch (e) {
          await borrarNodo(base).catch(() => {}); await pintar();
          nota.textContent = 'No se pudo guardar ' + nombre + ': ' + (e && e.message ? e.message : e); A.decir(nota.textContent); return;
        }
      }
      await pintar();
      if (!hechas.length) { A.decir('En ese archivo no hay partidas. No se ha añadido nada.'); return; }
      enfocar(hechas[0].id);
      if (destino !== id) A.ir('bases/' + destino);
      A.decir(hechas.length === 1 ? 'Añadida la base de datos ' + dichoDe(hechas[0].nombre) + ', con ' + plural(total, 'partida', 'partidas') + '.'
        : 'Añadidas ' + hechas.length + ' bases de datos, con ' + total + ' partidas en total.');
    }
    async function opciones(n) {
      const esBase = n.tipo === 'base';
      const que = await A.elegir(n.nombre, [esBase ? { texto: 'Compartir el PGN de la base', valor: 'compartir' } : null, esBase ? { texto: 'Añadir partidas de un PGN', valor: 'anadir' } : null,
        esBase ? { texto: 'Hacer una copia de la base', valor: 'copia' } : null, esBase ? { texto: 'Copiar sus partidas en otra base', valor: 'unir' } : null,
        esBase ? null : { texto: 'Añadir un PGN a esta carpeta', valor: 'anadir' },
        { texto: 'Cambiar el nombre', valor: 'nombre' }, { texto: 'Mover a otra carpeta', valor: 'mover' },
        { texto: n.tipo === 'carpeta' ? 'Borrar la carpeta y todo lo que contiene' : 'Borrar la base de datos', valor: 'borrar', clase: 'peligro' }]);
      if (que === 'compartir') exportarBase(n);
      else if (que === 'anadir') {
        if (!esBase) { await anadirPGN(n.id); return; }
        const fs = await elegirArchivos(); if (!fs.length) return;
        nota.textContent = 'Leyendo el archivo…';
        try { const k = await anadirABase(n, fs, (t) => { nota.textContent = 'Guardadas ' + t + ' partidas…'; }); await pintar(); enfocar(n.id); A.decir('Añadidas ' + plural(k, 'partida', 'partidas') + '.'); }
        catch (e) { await pintar(); nota.textContent = 'No se pudo guardar: ' + (e && e.message ? e.message : e); A.decir(nota.textContent); }
      } else if (que === 'copia' || que === 'unir') {
        let destino = null;
        if (que === 'unir') { destino = await elegirBase('Copiar las partidas de «' + n.nombre + '»', n.padre, n.id); if (!destino) return; }
        const ps = (await partidasDe(n.id)).sort((x, y) => x.orden - y.orden);
        if (!destino) destino = await nodo(await pet((await alm('nodos', 'readwrite')).add({ padre: n.padre, tipo: 'base', nombre: n.nombre + ' copia', creado: Date.now() })));
        try { await copiarPartidas(ps, destino); await pintar(); enfocar(destino.id); A.decir((que === 'copia' ? 'Copia creada: ' : 'Copiadas en ') + dichoDe(destino.nombre) + ', ' + plural(ps.length, 'partida', 'partidas') + '.'); }
        catch (e) { if (que === 'copia') await borrarNodo(destino.id).catch(() => {}); await pintar(); A.decir('No se pudo copiar: no queda sitio en el dispositivo.'); }
      } else if (que === 'nombre') {
        const t = await A.pedirTexto('Cambiar el nombre', 'Nombre', n.nombre); if (!t) return;
        n.nombre = t; await pet((await alm('nodos', 'readwrite')).put(n)); await pintar(); enfocar(n.id); A.decir('Nombre cambiado.');
      } else if (que === 'mover') {
        const a = await elegirCarpeta('Mover «' + n.nombre + '»', n.padre, n.id, 'Mover aquí'); if (a == null || a === n.padre) return;
        const destino = a ? await nodo(a) : null;
        n.padre = a; await pet((await alm('nodos', 'readwrite')).put(n)); await pintar(); A.decir('Movido a ' + (destino ? dichoDe(destino.nombre) : 'Mis bases de datos') + '.');
      } else if (que === 'borrar') {
        if (!(await A.confirmar('Borrar', 'Se borra «' + n.nombre + '». No se puede deshacer.', 'Borrar'))) return;
        await borrarNodo(n.id); await pintar(); A.decir('Borrado.');
      }
    }
    // ----- Más opciones: lo que se usa poco y vale para todas las bases a la vez -----
    async function masOpciones() {
      const que = await A.elegir('Más opciones', [{ texto: 'Buscar en todas mis bases', valor: 'buscar' }, { texto: 'Respaldo de mis bases', valor: 'respaldo' }]);
      if (que === 'buscar') { A.ir('busca'); return; }
      if (que !== 'respaldo') return;
      const r = await A.elegir('Respaldo de mis bases', [{ texto: 'Crear un respaldo', valor: 'crear' }, { texto: 'Recuperar un respaldo', valor: 'recuperar' }]);
      if (r === 'crear') await crearRespaldo(nota);
      else if (r === 'recuperar') await contarArbol(await recuperarRespaldo(nota));
    }
    // Lo leído del almacén se aprovecha mientras se escribe en la búsqueda (tecleando); cualquier otra vez se lee de nuevo.
    let arbol = null, cuentas = new Map();
    async function pintar(tecleando) {
      const yo = ++turnoPintar;
      if (!tecleando || !arbol) { arbol = await todoDentro(id); cuentas = new Map(); }
      const q = palabras(filtro[id]), rutas = new Map(), buscando = q.length > 0;
      let hs;
      if (buscando) {
        const hallados = arbol.filter((x) => nombreCasa(x.n.nombre, q)), empieza = (n) => (palabras(n.nombre).join(' ').startsWith(q.join(' ')) ? 0 : 1);
        hs = hallados.map((x) => x.n).sort((x, y) => (x.tipo !== y.tipo ? porNombre(x, y) : empieza(x) - empieza(y) || porNombre(x, y)));
        // La carpeta en la que está cada uno; si hay dos iguales en carpetas que se llaman igual, el camino entero.
        const clave = (x) => llano(x.n.nombre) + '/' + llano(x.ruta[x.ruta.length - 1]), veces = new Map();
        for (const x of hallados) veces.set(clave(x), (veces.get(clave(x)) || 0) + 1);
        for (const x of hallados) rutas.set(x.n.id, veces.get(clave(x)) > 1 ? x.ruta : x.ruta.slice(-1));
      } else hs = arbol.filter((x) => !x.ruta.length).map((x) => x.n).sort(porNombre);
      const memo = cuentas;
      const dentro = await Promise.all(hs.map((n) => { if (!memo.has(n.id)) memo.set(n.id, n.tipo === 'carpeta' ? cuantosHijos(n.id) : cuantasPartidas(n.id)); return memo.get(n.id); }));
      if (!sigue() || yo !== turnoPintar) return;
      formBusca.hidden = arbol.length <= MINIMO_BUSCA && !filtro[id];
      cuantos.hidden = !buscando; cuantos.textContent = !buscando ? '' : hs.length ? plural(hs.length, 'resultado', 'resultados') + '.' : 'Ningún resultado.';
      if (buscando && hs.length) cuantos.setAttribute('aria-hidden', 'true'); else cuantos.removeAttribute('aria-hidden');
      nota.textContent = hs.length || buscando ? '' : 'Aquí no hay nada todavía. Añade tus archivos PGN' + (HAY_CARPETAS ? ' o una carpeta entera de tu teléfono' : '') + ', o crea una base de datos nueva.';
      lista.replaceChildren(...hs.map((n, i) => {
        const esCarpeta = n.tipo === 'carpeta', k = dentro[i];
        const cuenta = esCarpeta ? plural(k, 'elemento', 'elementos') : plural(k, 'partida', 'partidas'), en = rutas.get(n.id) || [];
        return el('li', { class: 'conAcciones' },
          el('button', { type: 'button', class: 'tarjeta nodo' + (esCarpeta ? ' carpeta' : ''), 'data-nodo': n.id, onclick: () => { ultimoNodo[id] = n.id; A.ir((esCarpeta ? 'bases/' : 'base/') + n.id); },
            'aria-label': (esCarpeta ? 'Carpeta, ' : 'Base de datos, ') + dichoDe(n.nombre) + (en.length ? ', en ' + en.map(dichoDe).join(', ') : '') + ', ' + cuenta },
          A.icono(esCarpeta ? 'carpeta' : 'base'),
          // Un nombre largo de archivo se parte por los guiones bajos, no por la mitad de una palabra.
          el('strong', { text: (esCarpeta ? n.nombre + ' (' + k + ')' : n.nombre).replace(/_/g, '_\u200b') }),
          el('span', { class: 'sub', text: [esCarpeta ? '' : cuenta, fechaCorta(n.creado), esCarpeta ? '' : tamano(n.bytes)].filter(Boolean).join(' · ') }),
          en.length ? el('span', { class: 'sub', text: 'En ' + en.join(' › ').replace(/_/g, '_\u200b') }) : null),
          el('button', { type: 'button', class: 'mas', 'aria-label': 'Opciones de ' + dichoDe(n.nombre), onclick: () => opciones(n) }, A.icono('puntos')));
      }));
    }
    await pintar(); if (!sigue()) return;
    A.poner(el('div', { class: 'acciones tres' },
      el('button', { type: 'button', class: 'destacado', text: 'Añadir archivos PGN o ZIP', onclick: () => anadirPGN() }),
      HAY_CARPETAS ? el('button', { type: 'button', class: 'ancha', text: 'Añadir una carpeta entera', onclick: anadirUnaCarpeta }) : null,
      el('button', { type: 'button', text: 'Nueva carpeta', onclick: () => crear('carpeta') }),
      el('button', { type: 'button', text: 'Nueva base de datos', onclick: () => crear('base') })),
    formBusca, nota, cuantos, lista, id ? null : el('button', { type: 'button', id: 'masOpciones', text: 'Más opciones', onclick: masOpciones }));
    if (alVolver && ultimoNodo[id]) A.foco = lista.querySelector('[data-nodo="' + ultimoNodo[id] + '"]');
  };

  // ---------- Partida anterior y siguiente dentro de una lista filtrada (V96; Daniel, 26/12/2026) ----------
  // Si la partida se abre desde una lista en la que solo salen algunas (las que tienen la posición buscada, las de un jugador, un torneo, un código ECO…), los botones de partida anterior y
  // siguiente recorren esa lista. Desde la base completa, o por cualquier otro camino, el orden de la base, como siempre.
  // porAbrir: la lista de la partida que se va a abrir. series: la de cada partida abierta, por su sitio en el historial, para que siga al volver de Ajustes o de otra búsqueda.
  let porAbrir = null, recienCargada = true; const series = new Map();
  /** ids: los números de la lista, en su orden (null: el de la base). alVer(id): qué partida se está viendo, para que Volver caiga sobre ella. */
  const abrirDeLista = (id, ids, alVer) => { porAbrir = { id, ids, alVer }; };
  function serieDe(id) {
    const p = porAbrir, primera = recienCargada; porAbrir = null; recienCargada = false; let s = null;
    if (p && p.id === id) s = p;
    else if (A.volviendo) { const g = series.get(A.hondo); if (g && (!g.ids || g.ids.includes(id))) s = g; }
    // El teléfono ha vuelto a cargar la aplicación con la partida abierta.
    else if (primera) { try { const g = JSON.parse(sessionStorage.getItem('dc.serie')); if (g && g.id === id) s = { ids: g.ids }; } catch (e) { /* nada */ } }
    if (s) series.set(A.hondo, s); else series.delete(A.hondo);
    if (s && s.alVer) s.alVer(id);
    try { if (s && s.ids && s.ids.length <= 20000) sessionStorage.setItem('dc.serie', JSON.stringify({ id, ids: s.ids })); else sessionStorage.removeItem('dc.serie'); } catch (e) { /* sin sitio */ }
    return s;
  }

  // ---------- Una base ----------
  // Al abrirla sale ya la lista de partidas: arriba, el buscador; lo demás (ordenar, listar por jugadores, añadir, exportar…) está en «Opciones de la base».
  const LETRA = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
  const etiqueta = (p, nombre) => { const m = new RegExp('^\\[' + nombre + '\\s+"([^"]*)"\\]', 'm').exec(p.pgn); return m && !/^\?*$/.test(m[1]) ? m[1] : ''; };
  const sinDato = (t) => !t || /^\?+$/.test(t);
  /** El título de una partida: «Blancas – Negras»; en los capítulos de un libro (sin negras), solo el título. */
  /** El torneo o motivo, salvo cuando ya está puesto como título (partida sin nombres): no se dice dos veces. */
  const eventoAparte = (p) => (sinDato(p.evento) || (sinDato(p.blancas) && sinDato(p.negras)) ? '' : p.evento);
  const tituloDe = (p, sep) => (sinDato(p.negras) && sinDato(p.blancas) ? (sinDato(p.evento) ? 'Partida sin nombres' : p.evento) : sinDato(p.negras) ? p.blancas : sinDato(p.blancas) ? p.negras : p.blancas + (sep || ' – ') + p.negras);
  /** Las primeras jugadas y el principio del primer comentario, en una línea. */
  function arranque(p) {
    if (p.ini == null) {
      const corte = p.pgn.search(/\n\s*\n/), t = (corte < 0 ? '' : p.pgn.slice(corte, corte + 1500)).replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 130), llave = t.indexOf('{');
      const jug = (llave < 0 ? t : t.slice(0, llave)).replace(/[KQRBN](?=[a-h1-8x])/g, (l) => LETRA[l]);
      p.ini = jug + (llave < 0 ? '' : t.slice(llave));
    }
    return p.ini;
  }
  /** Si una partida responde a lo buscado (ya en llano: sin tildes ni mayúsculas): jugador, torneo, fecha, apertura o principio del código ECO. */
  const coincide = (p, t) => ecoDe(p).toLowerCase().startsWith(t) || llano([p.blancas, p.negras, p.evento, p.fecha, window.Aperturas.nombre(ecoDe(p), '')].join(' | ')).includes(t);
  const MODOS = {
    jugador: { titulo: 'Jugadores', uno: 'jugador', de: (p) => [p.blancas, p.negras].filter((x) => !sinDato(x)) },
    evento: { titulo: 'Torneos', uno: 'torneo', de: (p) => (sinDato(p.evento) ? [] : [p.evento]) },
    eco: { titulo: 'Aperturas por código ECO', uno: 'código', de: (p) => (ecoDe(p) ? [ecoDe(p)] : []), rotulo: (v) => [v, window.Aperturas.nombre(v, '')].filter(Boolean).join(' · ') },
    ano: { titulo: 'Años', uno: 'año', de: (p) => { const a = (p.fecha || '').slice(0, 4); return /^\d{4}$/.test(a) ? [a] : []; }, alReves: true },
    comentarista: { titulo: 'Comentaristas', uno: 'comentarista', de: (p) => { if (p.anot == null) p.anot = etiqueta(p, 'Annotator'); return p.anot ? [p.anot] : []; } },
  };
  /** Una partida en la lista de su base. alAbrir: lo que apunta esa pantalla antes de ir a ella. conPos: lleva la marca de que tiene la posición buscada (V95). */
  function tarjetaDePartida(p, pos, alAbrir, conPos) {
    const fecha = sinDato((p.fecha || '').replace(/\.\?\?/g, '')) ? '' : p.fecha.replace(/\.\?\?/g, '');
    return el('li', null, el('button', { type: 'button', class: 'tarjeta' + (conPos ? ' conPos' : ''), 'data-j': p.id, onclick: () => { alAbrir(); if (A.despertarSonido) A.despertarSonido(); A.ir('juego/' + p.id); },
      // Sin resultado suele ser el capítulo de un libro («Línea 2, 5.c4 – 6.Cc3»): ni «contra» ni «sin resultado».
      'aria-label': [pos + '. ' + A.nombreDicho(tituloDe(p, p.resultado === '*' ? ', ' : ' contra ')), conPos ? 'con la posición' : '', p.resultado === '*' ? '' : A.resultadoDicho(p.resultado), fecha, eventoAparte(p), ecoDe(p).split('').join(' ')].filter(Boolean).join('. ') },
    el('strong', { text: pos + '. ' + tituloDe(p) }),
    conPos ? el('span', { class: 'marcaPos', text: 'Con la posición' }) : null,
    el('span', { class: 'sub', text: [p.resultado === '*' ? '' : p.resultado, ecoDe(p), eventoAparte(p), fecha].filter(Boolean).join(' · ') }),
    arranque(p) ? el('span', { class: 'sub arranque', text: arranque(p) }) : null));
  }
  // ultimaJugada: la partida que se abrió, para caer sobre ella al volver a la lista.
  let porFecha = {}, ultimaJugada = null;
  // El filtro que había en cada base al abrir una partida: al volver de ella, sigue puesto.
  const filtrosBase = new Map();
  R.base = async function (args, sigue) {
    const alVolver = A.volviendo;
    const id = +args[0], b = await nodo(id);
    if (!b || b.tipo !== 'base') { A.reemplazar('bases'); return; }
    A.arriba = b.padre ? 'bases/' + b.padre : 'bases';
    A.titulo(b.nombre);
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' }), mas = el('div');
    const puesto = alVolver && filtrosBase.get(id) || { texto: '', grupo: null };
    let todas = [], texto = puesto.texto, grupo = puesto.grupo, resto = null, listaIds = null;
    const campo = el('input', { type: 'search', id: 'buscaBase', placeholder: 'Jugador, torneo, apertura o ECO', 'aria-label': 'Buscar en la base por jugador, torneo, apertura o código ECO', autocomplete: 'off', enterkeyhint: 'search' });
    campo.value = texto;
    const bQuitar = el('button', { type: 'button', text: 'Ver todas', hidden: true, onclick: () => { campo.value = ''; texto = ''; grupo = null; pintar().then(() => A.decir(nota.textContent)); } });
    const form = el('form', { role: 'search', class: 'buscador', onsubmit: (e) => { e.preventDefault(); campo.blur(); texto = campo.value.trim(); grupo = null; pintar().then(() => A.decir(nota.textContent)); } },
      campo, el('button', { type: 'submit', text: 'Buscar' }), bQuitar);
    const tarjeta = (p, pos) => tarjetaDePartida(p, pos, () => { ultimaJugada = p.id; if (listaIds) abrirDeLista(p.id, listaIds, (x) => { ultimaJugada = x; }); });
    const casa = (p) => (grupo ? MODOS[grupo.modo].de(p).includes(grupo.valor) : !texto || coincide(p, llano(texto)));
    async function pintar() {
      todas = (await partidasDe(id)).sort((x, y) => x.orden - y.orden); if (!sigue()) return;
      // Las bases añadidas antes de la versión 11 no tienen apuntado su tamaño: se calcula una vez.
      if (b.bytes == null && todas.length) { b.bytes = todas.reduce((s, p) => s + p.pgn.length + 2, 0); pet((await alm('nodos', 'readwrite')).put(b)).catch(() => {}); }
      const filtrando = !!(grupo || texto); bQuitar.hidden = !filtrando;
      const elegidas = filtrando ? todas.filter(casa) : todas;
      const vista = porFecha[id] ? elegidas.map((p, i) => [p, i]).sort((x, y) => (fechaClave(y[0].fecha) < fechaClave(x[0].fecha) ? -1 : fechaClave(y[0].fecha) > fechaClave(x[0].fecha) ? 1 : x[1] - y[1])).map((x) => x[0]) : elegidas;
      listaIds = filtrando ? vista.map((p) => p.id) : null; filtrosBase.set(id, { texto, grupo });
      const que = grupo ? MODOS[grupo.modo].uno + ' ' + grupo.valor : '«' + texto + '»';
      nota.textContent = !todas.length ? 'La base está vacía. En «Opciones de la base» puedes añadir partidas de un PGN o crear una partida nueva.'
        : filtrando ? (elegidas.length ? plural(elegidas.length, 'partida', 'partidas') + ' de ' + todas.length + ': ' + que + '.' : 'Ninguna partida: ' + que + '.')
        : plural(todas.length, 'partida.', 'partidas.');
      let hasta = 0; lista.replaceChildren(); mas.replaceChildren(); clearTimeout(resto);
      const anadir = (n) => { const trozo = vista.slice(hasta, hasta + n).map((p, i) => tarjeta(p, hasta + i + 1)); lista.append(...trozo); hasta += trozo.length; };
      const botonMas = () => mas.replaceChildren(hasta < vista.length ? el('button', { type: 'button', text: 'Mostrar más partidas (' + (vista.length - hasta) + ' restantes)', onclick: () => { const primera = hasta; anadir(200); botonMas(); const f = lista.children[primera]; if (f) f.firstChild.focus(); } }) : '');
      // Las primeras, en el acto; el resto de la tanda, un instante después, para que la pantalla responda ya al dedo. Al volver de una partida, la lista llega al menos hasta ella.
      const donde = alVolver && ultimaJugada ? vista.findIndex((p) => p.id === ultimaJugada) : -1;
      anadir(Math.max(50, donde + 20));
      if (hasta < 200 && hasta < vista.length) resto = setTimeout(() => { if (!sigue()) return; anadir(200 - hasta); botonMas(); }, 60); else botonMas();
    }
    /** Lista de jugadores, torneos, códigos ECO, años o comentaristas de la base, cada uno con su número de partidas; al elegir uno salen sus partidas. */
    async function listarPor(modo) {
      const M = MODOS[modo], cuenta = new Map();
      for (const p of todas) for (const v of new Set(M.de(p))) cuenta.set(v, (cuenta.get(v) || 0) + 1);
      if (!cuenta.size) { A.decir('Las partidas de esta base no traen ese dato.'); return; }
      let filas = [...cuenta], aviso = '';
      if (filas.length > 300) { filas = filas.sort((x, y) => y[1] - x[1]).slice(0, 300); aviso = 'Hay ' + cuenta.size + '. Se muestran los 300 con más partidas; para los demás usa el buscador.'; }
      filas.sort((x, y) => (M.alReves ? -1 : 1) * x[0].localeCompare(y[0], 'es', { numeric: true, sensitivity: 'base' }));
      const v = await A.elegir(M.titulo, filas.map(([valor, n]) => ({ texto: (M.rotulo ? M.rotulo(valor) : valor) + ' (' + n + ')', dicho: (M.rotulo ? M.rotulo(valor) : valor) + ', ' + plural(n, 'partida', 'partidas'), valor })), aviso);
      if (v == null) return;
      grupo = { modo, valor: v }; texto = ''; campo.value = ''; await pintar(); A.decir(nota.textContent);
      const f = lista.querySelector('button'); if (f) f.focus();
    }
    async function opciones() {
      const que = await A.elegir('Opciones de la base', [
        { texto: porFecha[id] ? 'Volver al orden original' : 'Ordenar de la más reciente a la más antigua', valor: 'orden' },
        { texto: 'Listar por jugadores', valor: 'jugador' }, { texto: 'Listar por torneos', valor: 'evento' }, { texto: 'Listar por aperturas, código ECO', valor: 'eco' },
        { texto: 'Listar por años', valor: 'ano' }, { texto: 'Listar por comentaristas', valor: 'comentarista' },
        { texto: 'Partida nueva', valor: 'nueva' }, { texto: 'Posición nueva desde un FEN', valor: 'fen' }, { texto: 'Posición nueva colocando las piezas', valor: 'editor' },
        { texto: 'Añadir partidas de un PGN', valor: 'anadir' }, { texto: 'Compartir el PGN de la base', valor: 'exportar' }],
      [b.nombre, plural(todas.length, 'partida', 'partidas'), fechaCorta(b.creado), tamano(b.bytes)].filter(Boolean).join(' · '));
      if (que == null) return;
      if (que === 'orden') { porFecha[id] = !porFecha[id]; await pintar(); A.decir(porFecha[id] ? 'Ordenadas de la más reciente a la más antigua.' : 'En el orden original de la base.'); }
      else if (MODOS[que]) await listarPor(que);
      else if (que === 'nueva') {
        A.ir(crearNueva(id));
      } else if (que === 'fen') { const nueva = await posicionDesdeFen(id); if (nueva) A.ir(nueva); }
      else if (que === 'editor') A.ir('editor/' + id);
      else if (que === 'anadir') {
        const fs = await elegirArchivos(); if (!fs.length) return; nota.textContent = 'Leyendo el archivo…';
        try {
          const n = await anadirABase(b, fs, (k) => { nota.textContent = 'Guardadas ' + k + ' partidas…'; });
          await pintar(); A.decir('Añadidas ' + n + ' partidas.');
        } catch (e) { nota.textContent = 'No se pudo guardar: ' + (e && e.message ? e.message : e); }
      } else if (que === 'exportar') exportarBase(b);
    }
    // La pantalla se pone con la lista ya hecha, de una sola vez.
    await pintar(); if (!sigue()) return;
    A.poner(form, el('button', { type: 'button', text: 'Opciones de la base', onclick: opciones }), nota, lista, mas);
    if (alVolver && ultimaJugada) { A.foco = lista.querySelector('[data-j="' + ultimaJugada + '"]'); ultimaJugada = null; }
  };

  // ---------- Buscar una posición en mis bases (V95; Daniel, 25/12/2026) ----------
  // Desde el menú de cualquier tablero. «En todas»: las bases que la tienen, de la que tiene más partidas con ella a la que menos. Al abrir una base, o al elegirla a mano: solo las partidas
  // que la tienen, en su orden; «Mostrar base completa» enseña todas, con las halladas marcadas. Las bases solo se leen. La búsqueda corre aparte (busca.js), sin parar la pantalla.
  // La posición va en la ruta («posicion/PIEZAS.TURNO», «posicion/PIEZAS.TURNO/BASE» y, de una carpeta con todo lo que tenga dentro, «posicion/PIEZAS.TURNO/cCARPETA»): así cada pantalla del historial es de su posición, y aguanta que el teléfono recargue la aplicación.
  const claveDe = (fen) => { const p = fen.split(' '); return p[0].replace(/\//g, '-') + '.' + p[1]; };
  const fenDeClave = (k) => { const m = /^([1-8pnbrqkPNBRQK]+(?:-[1-8pnbrqkPNBRQK]+){7})\.([wbx])$/.exec(k || ''); return m ? m[1].replace(/-/g, '/') + ' ' + m[2] + ' - - 0 1' : null; };
  /** Por dónde se llegó a cada posición buscada (para su código ECO), y desde qué pantalla se fue a cada una (para Volver, si el teléfono ha recargado la aplicación). */
  const caminos = new Map(), origenes = () => { try { return JSON.parse(sessionStorage.getItem('dc.buscadas')) || {}; } catch (e) { return {}; } };
  function irABusqueda(ruta) {
    try { const o = origenes(), ks = Object.keys(o); if (ks.length > 30) delete o[ks[0]]; delete o[ruta]; o[ruta] = A.rutaActual(); sessionStorage.setItem('dc.buscadas', JSON.stringify(o)); } catch (e) { /* sin sitio */ }
    A.ir(ruta);
  }
  /**
   * o: { fen, fens (las posiciones por las que se llegó, si se saben), volver (vuelve al menú del que se viene), alIr (se va a buscar: apuntar lo que haga falta para volver), dejado (se cierra sin buscar) }.
   */
  function buscarPosicion(o) {
    const clave = claveDe(o.fen); let dado = false;
    const ir = (base) => { if (o.fens) { caminos.delete(clave); caminos.set(clave, o.fens); if (caminos.size > 30) caminos.delete(caminos.keys().next().value); } if (o.alIr) o.alIr(); irABusqueda('posicion/' + clave + (base ? '/' + base : '')); };
    const opcion = (texto, hacer) => el('button', { type: 'button', text: texto, onclick: () => { dado = true; A.cerrarVentana(); hacer(); } });
    A.ventana('Buscar en mis bases', el('div', { class: 'columna' }, opcion('En todas', () => ir(0)),
      opcion('Elegir una base', async () => { const b = await elegirBase('Elegir una base', 0, null, 'Elige la base de datos en la que se busca.'); if (b) ir(b.id); else if (o.dejado) o.dejado(); }),
      opcion('Elegir una carpeta', async () => { const c = await carpetaDondeBuscar('Elegir una carpeta', 'Buscar en esta carpeta', 'Se busca en todas sus bases de datos, también en las de las carpetas que tenga dentro.'); if (c) ir('c' + c.id); else if (o.dejado) o.dejado(); })),
    (todo) => { if (dado) return; if (!todo && o.volver) setTimeout(() => { if (!A.conVentana()) o.volver(); }, 0); else if (o.dejado) o.dejado(); }, 'hoja', o.volver ? 'Volver al menú' : null);
  }
  /**
   * El menú de los tableros que no tenían (colocar las piezas, dictar una posición, escáner, problemas): los tres puntos de arriba a la derecha, como en las partidas.
   * dame(): lo de buscarPosicion, o null si ahora no se puede (y ya se ha dicho por qué). parar(): si hay algo que no debe seguir con una ventana abierta (el micrófono); devuelve cómo seguir.
   */
  function menuDeTablero(dame, parar) {
    A.btnPartida.hidden = false; A.btnPartida.setAttribute('aria-label', 'Más opciones'); A.btnPartida.closest('.barra').classList.add('llena');
    const abrir = async () => {
      const seguir = parar ? parar() : null, o = (await A.elegir('Más opciones', [{ texto: 'Buscar en mis bases', valor: true }])) ? await dame() : null;
      if (o) buscarPosicion(Object.assign({}, o, seguir ? { dejado: seguir } : { volver: abrir })); else if (seguir) seguir();
    };
    A.btnPartida.onclick = abrir;
  }

  // ----- El trabajador que busca -----
  let obrero = null, sinObrero = false, numPet = 0, relojObrero = null; const pedidos = new Map();
  const version = ((document.querySelector('script[src*="app.js"]') || {}).src || '').split('v=')[1] || '';
  /** Manda algo al trabajador. alPaso(hechas, total): por dónde va; si devuelve false, se deja de buscar y contesta null. */
  function encargar(m, alPaso) {
    return new Promise((ok, mal) => {
      const n = ++numPet; clearTimeout(relojObrero); relojObrero = null;
      if (!obrero) {
        try { obrero = new Worker('busca.js' + (version ? '?v=' + version : '')); } catch (e) { sinObrero = true; mal(Object.assign(new Error('trabajador'), { sinObrero: true })); return; }
        obrero.onmessage = (e) => {
          const r = e.data, p = pedidos.get(r.n); if (!p) return;
          if (r.total != null) { if (p.alPaso && p.alPaso(r.hechas, r.total) === false) { obrero.postMessage({ deja: r.n }); pedidos.delete(r.n); p.ok(null); } return; }
          pedidos.delete(r.n);
          // Un minuto sin buscar nada y se suelta, para no ocupar memoria del teléfono.
          if (!pedidos.size) relojObrero = setTimeout(() => { if (obrero && !pedidos.size) { obrero.terminate(); obrero = null; } }, 60000);
          if (r.error) p.mal(new Error(r.error)); else p.ok(r.res);
        };
        // No ha podido ni arrancar (sin conexión y sin guardar, o un teléfono que no lo admite).
        obrero.onerror = (e) => { if (e.preventDefault) e.preventDefault(); sinObrero = true; const ps = [...pedidos.values()]; pedidos.clear(); obrero.terminate(); obrero = null; for (const p of ps) p.mal(Object.assign(new Error('trabajador'), { sinObrero: true })); };
      }
      pedidos.set(n, { ok, mal, alPaso }); obrero.postMessage(Object.assign({ n }, m));
    });
  }
  async function conObrero(m, alPaso) {
    if (!sinObrero && window.Worker) { try { return await encargar(m, alPaso); } catch (e) { if (!e.sinObrero) throw e; } }
    // Reserva: lo mismo en la propia pantalla, a trocitos.
    await A.guion('eco.js'); await A.guion('busca.js');
    if (m.eco) return window.BuscaPos.eco(m.fen, m.fens, m.pgn);
    let vale = true; return window.BuscaPos.buscar(m, (h, t) => { if (alPaso && alPaso(h, t) === false) vale = false; }, () => vale);
  }
  // Lo ya buscado no se busca otra vez mientras no cambie ninguna partida de las bases: volver a los resultados, o abrir una de las bases, es al momento.
  const buscadas = new Map();
  /** Las partidas con la posición: Map(base → números de partida, en orden). Con base, solo esa. null si se ha salido de la pantalla. */
  async function hallar(clave, base, alPaso) {
    let g = buscadas.get(clave); if (!g || g.e !== escrituras) { g = { e: escrituras, todas: null, sueltas: new Map() }; buscadas.delete(clave); buscadas.set(clave, g); if (buscadas.size > 12) buscadas.delete(buscadas.keys().next().value); }
    if (g.todas) return g.todas; if (base && g.sueltas.has(base)) return g.sueltas;
    const res = await conObrero({ fen: fenDeClave(clave), base: base || 0 }, alPaso); if (!res) return null;
    const m = new Map(res.map(([b, ks]) => [b, ks.sort((x, y) => x - y)]));
    if (base) { g.sueltas.set(base, m.get(base) || []); return g.sueltas; }
    g.todas = m; return m;
  }
  /** Lo mismo en unas cuantas bases (las de una carpeta). Solo se buscan las que no se hayan mirado ya. */
  async function hallarEn(clave, bases, alPaso) {
    let g = buscadas.get(clave); if (g && g.e === escrituras && g.todas) return g.todas;
    const e = escrituras, sueltas = g && g.e === e ? g.sueltas : new Map(), faltan = bases.filter((b) => !sueltas.has(b));
    if (faltan.length) {
      const res = await conObrero({ fen: fenDeClave(clave), bases: faltan }, alPaso); if (!res) return null;
      const m = new Map(res.map(([b, ks]) => [b, ks.sort((x, y) => x - y)])); for (const b of faltan) sueltas.set(b, m.get(b) || []);
      g = buscadas.get(clave); if (!g || g.e !== e) { buscadas.delete(clave); buscadas.set(clave, { e, todas: null, sueltas }); if (buscadas.size > 12) buscadas.delete(buscadas.keys().next().value); }
    }
    return sueltas;
  }
  /** Mientras se busca: a la vista, cuánto lleva; el lector lo dice solo si va para largo, cada diez segundos. */
  function avisador(sigue) {
    let dicho = performance.now();
    return (hechas, total) => {
      if (!sigue()) return false;
      const pc = Math.min(99, Math.floor(100 * hechas / Math.max(1, total))); A.cargando('Buscando: ' + pc + ' %');
      if (performance.now() - dicho > 10000) { dicho = performance.now(); A.decir(pc + ' por ciento.'); }
      return true;
    };
  }
  /** Lo que se dejó en cada pantalla de resultados, para volver a ella igual: el elemento que se abrió y si se veía la base completa. */
  const dejadas = new Map();
  const cabeceraPos = (fen, nota) => el('div', { class: 'cabPos' }, A.miniTablero ? el('div', { class: 'cabPosTab', 'aria-hidden': 'true' }, A.miniTablero(fen)) : null, nota);
  /** «8, 15 y 25 a 27». Con muchos tramos sueltos, los doce primeros y cuántas partidas más. */
  function cuales(nums) {
    const l = []; for (const k of nums) { const u = l[l.length - 1]; if (u && k === u[1] + 1) u[1] = k; else l.push([k, k]); }
    // Dos seguidas se dicen sueltas: «25 y 26», no «25 a 26».
    const t = []; for (const [a, b] of l) if (b === a + 1) t.push([a, a], [b, b]); else t.push([a, b]);
    const ver = t.length > 13 ? t.slice(0, 12) : t, xs = ver.map(([a, b]) => (a === b ? String(a) : a + ' a ' + b)), resto = nums.length - ver.reduce((s, [a, b]) => s + b - a + 1, 0);
    if (resto) xs.push(resto + ' más');
    return xs.length > 1 ? xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1] : xs[0];
  }
  R.posicion = async function (args, sigue) {
    const clave = args[0], fen = fenDeClave(clave), id = +args[1] || 0, carpeta = /^c\d+$/.test(args[1] || '') ? +args[1].slice(1) : 0, ruta = 'posicion/' + clave + (id ? '/' + id : carpeta ? '/c' + carpeta : ''), alVolver = A.volviendo;
    if (!fen) { A.reemplazar('tablero'); return; }
    const origen = origenes()[ruta]; A.arriba = origen != null ? origen : 'bases';
    if (!alVolver) dejadas.delete(ruta);
    A.titulo('Buscando la posición', 'Buscando'); A.cargando('Buscando…');
    if (id) await unaBase(clave, fen, id, ruta, sigue); else await todasLasBases(clave, fen, ruta, sigue, carpeta);
  };
  /** Las bases que tienen la posición: en todas, o solo en las de una carpeta y las que tenga dentro (carpeta: su número). */
  async function todasLasBases(clave, fen, ruta, sigue, carpeta) {
    const c = carpeta ? await nodo(carpeta) : null; if (!sigue()) return;
    if (carpeta && (!c || c.tipo !== 'carpeta')) { A.reemplazar('posicion/' + clave); return; }
    const deLaCarpeta = c ? (await todoDentro(carpeta)).filter((x) => x.n.tipo === 'base').map((x) => x.n.id) : null; if (!sigue()) return;
    const m = await (c ? hallarEn(clave, deLaCarpeta, avisador(sigue)) : hallar(clave, 0, avisador(sigue))); if (!m || !sigue()) return;
    const suyas = c ? new Set(deLaCarpeta) : null, donde = new Map((await todoDentro(0)).filter((x) => x.n.tipo === 'base' && (!suyas || suyas.has(x.n.id))).map((x) => [x.n.id, x])); if (!sigue()) return;
    const hs = [...m].filter(([b, ks]) => ks.length && donde.has(b)).map(([b, ks]) => ({ k: ks.length, n: donde.get(b).n, ruta: donde.get(b).ruta })).sort((x, y) => y.k - x.k || porNombre(x.n, y.n));
    A.titulo('Bases con la posición', 'Resultados');
    const nota = el('p', { class: 'nota', tabindex: '-1', text: hs.length ? 'La posición está en ' + plural(hs.length, 'base', 'bases') + (c ? ' de la carpeta ' + dichoDe(c.nombre) : '') + '.'
      : c ? (donde.size ? 'Ninguna base de la carpeta ' + dichoDe(c.nombre) + ' tiene esta posición.' : 'La carpeta ' + dichoDe(c.nombre) + ' no tiene ninguna base de datos.') : donde.size ? 'Ninguna de tus bases tiene esta posición.' : 'Todavía no tienes ninguna base de datos.' });
    // Dos libros con el mismo nombre (la biblioteca adaptada y la normal) se distinguen por su carpeta.
    const veces = new Map(); for (const h of hs) veces.set(llano(h.n.nombre), (veces.get(llano(h.n.nombre)) || 0) + 1);
    const tarjeta = (h) => {
      const en = h.ruta.length ? h.ruta : ['Mis bases de datos'];
      return el('li', null, el('button', { type: 'button', class: 'tarjeta nodo', 'data-nodo': h.n.id, onclick: () => { dejadas.set(ruta, { ultima: h.n.id }); irABusqueda('posicion/' + clave + '/' + h.n.id); },
        'aria-label': dichoDe(h.n.nombre) + (veces.get(llano(h.n.nombre)) > 1 ? ', en ' + en.map(dichoDe).join(', ') : '') + ', ' + plural(h.k, 'partida', 'partidas') },
      A.icono('base'), el('strong', { text: h.n.nombre.replace(/_/g, '_\u200b') }), el('span', { class: 'sub', text: plural(h.k, 'partida', 'partidas') + ' con la posición' }),
      h.ruta.length ? el('span', { class: 'sub', text: 'En ' + h.ruta.join(' › ').replace(/_/g, '_\u200b') }) : null));
    };
    const lista = el('ul', { class: 'lista halladas' }, hs.map(tarjeta)), d = dejadas.get(ruta);
    A.poner(cabeceraPos(fen, nota), lista);
    A.foco = (d && lista.querySelector('[data-nodo="' + d.ultima + '"]')) || lista.querySelector('.tarjeta') || nota;
    if (d) aLaVista(A.foco);
  }
  /** Deja un elemento arriba en la pantalla, debajo de la barra, para quien ve. Al lector lo lleva el foco. */
  function aLaVista(e) { if (e) setTimeout(() => { if (e.isConnected) e.scrollIntoView({ block: 'start' }); }, 0); }
  async function unaBase(clave, fen, id, ruta, sigue) {
    const b = await nodo(id); if (!sigue()) return;
    if (!b || b.tipo !== 'base') { A.reemplazar('posicion/' + clave); return; }
    const m = await hallar(clave, id, avisador(sigue)); if (!m || !sigue()) return;
    const todas = await numerosDe(id); if (!sigue()) return;
    const suyas = m.get(id) || [], tiene = new Set(suyas), k = suyas.length, lugar = new Map(); todas.forEach((x, i) => { if (tiene.has(x)) lugar.set(x, i); });
    const estado = dejadas.get(ruta) || { ultima: 0, completa: false }; dejadas.set(ruta, estado);
    const ecoP = k ? fichas(suyas.slice(0, 1)).then((ps) => conObrero({ eco: true, fen, fens: caminos.get(clave) || null, pgn: ps[0] ? ps[0].pgn : '' })).catch(() => '') : null;
    A.titulo(b.nombre);
    const nota = el('p', { class: 'nota', tabindex: '-1', text: !todas.length ? 'La base está vacía.' : !k ? 'Ninguna partida de esta base tiene la posición.' : 'La posición está en ' + plural(k, 'partida', 'partidas') + ': ' + cuales(suyas.map((x) => lugar.get(x) + 1)) + '.' });
    const lista = el('ul', { class: 'lista halladas' }), antes = el('div', { class: 'masPartidas' }), despues = el('div', { class: 'masPartidas' });
    const bVista = el('button', { type: 'button', onclick: async () => { estado.completa = !estado.completa; estado.ultima = 0; const f = await pintar(); if (!f || !sigue()) return; f.focus({ preventScroll: true }); if (estado.completa) aLaVista(f); else window.scrollTo(0, 0); } });
    const bCompartir = k ? el('button', { type: 'button', text: k === 1 ? 'Compartir esta partida' : 'Compartir estas ' + k, onclick: compartir }) : null;
    let vez = 0;
    /** Pinta la vista que toque y devuelve dónde va el foco. De una base grande se pintan las de alrededor; las demás, con un botón a cada lado. */
    async function pintar() {
      const yo = ++vez, vista = estado.completa ? todas : suyas, pos = (x) => (estado.completa ? lugar.get(x) : suyas.indexOf(x));
      const busca = estado.ultima ? (estado.completa ? todas.indexOf(estado.ultima) : pos(estado.ultima)) : -1, centro = busca >= 0 ? busca : estado.completa && k ? pos(suyas[0]) : 0;
      let desde = centro < 200 ? 0 : centro - 50, hasta = desde;
      const numero = (i) => (estado.completa ? i : lugar.get(suyas[i])) + 1;
      const trozo = async (a, z) => { const ps = await fichas(vista.slice(a, z)); return ps.map((p, i) => (p ? tarjetaDePartida(p, numero(a + i), () => { estado.ultima = p.id; abrirDeLista(p.id, estado.completa ? null : suyas, (x) => { estado.ultima = x; }); }, estado.completa && tiene.has(p.id)) : null)).filter(Boolean); };
      const primeras = await trozo(desde, hasta = Math.min(vista.length, Math.max(desde + 50, centro + 20))); if (yo !== vez || !sigue()) return null;
      bVista.textContent = estado.completa ? 'Solo con la posición' : 'Mostrar base completa'; if (bCompartir) bCompartir.hidden = estado.completa;
      lista.replaceChildren(...primeras);
      const botones = () => {
        despues.replaceChildren(...(hasta < vista.length ? [el('button', { type: 'button', text: 'Mostrar más partidas (' + (vista.length - hasta) + ' restantes)', onclick: async () => { const xs = await trozo(hasta, hasta + 200); if (yo !== vez || !sigue()) return; hasta = Math.min(vista.length, hasta + 200); lista.append(...xs); botones(); if (xs[0]) xs[0].firstChild.focus(); } })] : []));
        antes.replaceChildren(...(desde > 0 ? [el('button', { type: 'button', text: 'Mostrar partidas anteriores (' + desde + ')', onclick: async () => { const a = Math.max(0, desde - 200), xs = await trozo(a, desde); if (yo !== vez || !sigue()) return; desde = a; lista.prepend(...xs); botones(); const u = xs[xs.length - 1]; if (u) { u.firstChild.focus({ preventScroll: true }); aLaVista(u.firstChild); } } })] : []));
      };
      botones();
      // El resto de la tanda, un instante después: la pantalla responde ya al dedo.
      if (hasta - desde < 200 && hasta < vista.length) setTimeout(async () => { if (yo !== vez || !sigue()) return; const a = hasta, z = Math.min(vista.length, desde + 200), xs = await trozo(a, z); if (yo !== vez || !sigue() || hasta !== a) return; hasta = z; lista.append(...xs); botones(); }, 60);
      const quien = busca >= 0 ? estado.ultima : estado.completa ? suyas[0] : vista[0];
      return (quien && lista.querySelector('[data-j="' + quien + '"]')) || lista.querySelector('.tarjeta') || nota;
    }
    /** Un solo PGN con las partidas que tienen la posición, enteras y tal como están en la base. */
    async function compartir() {
      const textos = fichas(suyas).then((ps) => ps.filter(Boolean).map((p) => p.pgn.trim()).join('\n\n') + '\n'); textos.catch(() => {});
      const eco = await ecoP; if (!sigue()) return;
      const fijo = N.nombreDeArchivo(b.nombre).slice(0, -4).slice(0, 72).trim() + (eco ? ' ' + eco : '');
      const visto = el('p', { tabindex: '-1', text: 'Nombre: ' + fijo }), campo = el('input', { id: 'campoTexto', type: 'text', autocomplete: 'off', enterkeyhint: 'done' });
      const cajon = el('div', { class: 'columna', hidden: true }, el('label', { for: 'campoTexto', text: 'Nombre del archivo' }), campo);
      const bYa = el('button', { type: 'submit', class: 'destacado', text: 'Compartir' });
      const editar = () => { visto.hidden = true; cajon.hidden = false; campo.value = ''; campo.focus(); };
      // Intro en el teclado solo da el nombre por escrito y lleva a Compartir: el menú de compartir del teléfono sale siempre con un toque en su botón.
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); campo.blur(); bYa.focus(); } });
      A.ventana(bCompartir.textContent, [el('form', { class: 'columna', onsubmit: (e) => {
        e.preventDefault(); const t = campo.value.trim().replace(/\.pgn$/i, ''); A.cerrarVentana();
        A.exportar({ titulo: bCompartir.textContent, nombre: t ? N.nombreDeArchivo(t) : fijo + '.pgn', preparar: async () => { const texto = await textos; return { hay: {}, generar: () => texto }; } });
      } }, visto, cajon, bYa, el('button', { type: 'button', text: 'Editar nombre', onclick: editar }), el('button', { type: 'button', text: 'Cancelar', onclick: () => A.cerrarVentana() }))], null, 'texto');
      visto.focus();
    }
    const f = await pintar(); if (!sigue()) return;
    A.poner(cabeceraPos(fen, nota), el('div', { class: 'acciones' }, todas.length ? bVista : null, bCompartir), antes, lista, despues);
    A.foco = f; if (estado.completa || estado.ultima) aLaVista(f);
  }
  /** Las partidas con esos números, en ese orden. */
  async function fichas(ks) { const s = await alm('partidas'); return Promise.all(ks.map((x) => pet(s.get(x)))); }

  // ---------- Una partida de una base, o una nueva todavía sin guardar ----------
  const limpio = (x) => (x && !/^\?+$/.test(x) ? x : '');
  /**
   * Lo común a las dos. o: { ruta, leida, sucia, titulo, corto, dato(pgn), aviso(), opciones(), guardar(donde, pgn), vecinas, menu, nota }.
   * Los cambios no entran en la base hasta que el usuario lo dice; mientras tanto quedan en el borrador.
   */
  function abrirVisor(o) {
    const arbol = o.leida.arbol, tags = o.leida.tags;
    // Al portapapeles va toda partida que se abre, menos una nueva en la que todavía no hay nada.
    if (!o.ruta.startsWith('nueva/') || o.pgn) A.portapapeles.abrir(Object.assign({ ruta: o.ruta, titulo: o.titulo, origen: o.origen, estado: o.estado }, o.pgn ? { pgn: o.pgn } : {}));
    // Con todo lo que traía la partida: también las valoraciones numéricas ([%eval]) de las partidas analizadas, que antes se perdían al guardar un cambio (V81).
    const pgnDe = () => N.escribirPGN(arbol, tags, { mios: true, lichess: true, tiempos: true });
    const vig = A.vigilar({ ruta: o.ruta, sucia: o.sucia, dato: () => o.dato(pgnDe()), titulo: o.aviso, opciones: o.opciones, guardar: (donde) => o.guardar(donde, pgnDe()) });
    const v = A.visor({
      arbol, tags, nodo: arbol.raiz, propia: true, vecinas: o.vecinas || null, orient: o.orient,
      jugadores: { w: { nombre: tags.White === 'Análisis' && (!tags.Black || tags.Black === '?') ? '?' : tags.White, titulo: tags.WhiteTitle, elo: tags.WhiteElo }, b: { nombre: tags.Black, titulo: tags.BlackTitle, elo: tags.BlackElo } },
      relojes(n) { const r = { w: null, b: null, corre: null }; for (let x = n; x.padre && (r.w == null || r.b == null); x = x.padre) if (x.clk != null && r[x.color] == null) r[x.color] = x.clk; return r.w == null && r.b == null ? null : r; },
      alEditar: vig.tocar,
      // Sin preguntas (V100; Daniel, 26/12/2026): la partida sale igual que está guardada, letra por letra; con cambios a la vista, entera y con ellos.
      exportar() { A.exportar({ titulo: 'Compartir la partida', nombre: N.nombreDeArchivo(o.titulo), preparar: async () => ({ hay: {}, generar: () => (!vig.sucia() && o.tal && o.tal()) || pgnDe() }) }); },
      datos() {
        const jg = (c) => [tags[c + 'Title'], tags[c], tags[c + 'Elo'] ? '(' + tags[c + 'Elo'] + ')' : ''].filter((x) => x && x !== '?').join(' ');
        return [['Blancas', jg('White')], ['Negras', jg('Black')], ['Resultado', tags.Result && tags.Result !== '*' ? A.resultadoDicho(tags.Result) : ''], ['Torneo', limpio(tags.Event)], ['Lugar', limpio(tags.Site)],
          ['Ronda', limpio(tags.Round)], ['Fecha', limpio((tags.Date || '').replace(/\.\?\?/g, ''))], ['Apertura', [limpio(tags.ECO), window.Aperturas.nombre(limpio(tags.ECO), limpio(tags.Opening)) || limpio(tags.Opening)].filter(Boolean).join(' · ')], ['Comentarista', limpio(tags.Annotator)]];
      },
      guardados: () => o.alGuardar(vig),
      menu: o.menu ? () => o.menu(vig) : null,
    });
    const datos = [limpio(tags.Event), limpio((tags.Date || '').replace(/\.\?\?/g, '')), tags.Result && tags.Result !== '*' ? tags.Result : ''].filter(Boolean).join(' · ');
    A.titulo(o.titulo, o.corto);
    A.poner(datos ? el('p', { class: 'nota', text: datos }) : null,
      o.leida.errores.length ? el('p', { class: 'nota', role: 'status', text: o.leida.errores[0] === 'posición de salida' ? 'Aviso: la posición de salida de esta partida no es de ajedrez normal y la aplicación no puede mostrarla. El archivo no se ha cambiado.'
        : 'Aviso: el archivo tiene jugadas que no son legales (' + o.leida.errores.slice(0, 3).join(', ') + '). Se muestra hasta donde la partida es correcta.' }) : null, v.raiz);
    // Al abrir no se leen los datos de la partida (Daniel, 19/12/2026: ya los ha oído en la lista; si duda, toca a los jugadores). El lector va directo a Siguiente.
    // Solo se dice el comentario de introducción, si lo hay (un capítulo de libro), detrás de lo que el lector diga de Siguiente.
    const dicho = [o.nota, A.aj.leerComentarios && arbol.raiz.coment ? arbol.raiz.coment : ''].filter(Boolean).join(' ');
    if (dicho) A.decir(dicho, { espera: 900 });
    return () => { vig.soltar(); v.destruir(); };
  }

  R.juego = async function (args, sigue) {
    const id = +args[0], ruta = 'juego/' + id, p = await pet((await alm('partidas')).get(id));
    if (!p) { A.borradores.quitar(ruta); A.reemplazar('bases'); return; }
    const b = await nodo(p.base), deBase = await numerosDe(p.base), borrador = A.borradores.leer(ruta);
    if (!sigue()) return;
    // Las de alrededor: las de la lista filtrada de la que se viene (sin las que ya no estén en la base) o las de la base.
    const serie = serieDe(id), hay = serie && serie.ids ? new Set(deBase) : null, vecinas = hay ? serie.ids.filter((x) => hay.has(x)) : deBase, pos = vecinas.indexOf(id);
    A.arriba = 'base/' + p.base;
    const tituloPartida = tituloDe(p), nombreBase = b ? dichoDe(b.nombre) : 'su base';
    // Una partida con jugadas que no se han podido leer se enseña solo hasta ahí. Guardar encima borraría el resto del original: sus cambios van a una partida nueva (V81).
    const original = N.leerPGN(p.pgn), incompleta = original.errores.length > 0;
    let aparte = false;   // Los cambios que se ven se han guardado en otra partida: lo de la pantalla ya no es lo guardado aquí.
    return abrirVisor({
      ruta, origen: nombreBase, estado: p.resultado, leida: borrador ? N.leerPGN(borrador.pgn) : original, sucia: !!borrador, titulo: tituloPartida, corto: 'Partida ' + (pos + 1) + ' de ' + vecinas.length,
      tal: () => (aparte ? '' : p.pgn.trim() + '\n'),
      dato: (pgn) => ({ titulo: tituloPartida, pgn }),
      aviso: () => 'Has hecho cambios en ' + tituloPartida + '.',
      opciones: () => [{ texto: 'Guardar los cambios', valor: 'aqui' }, { texto: 'Guardar como partida nueva en otro sitio', valor: 'otra' }],
      async guardar(donde, pgn) {
        if (donde === 'otra') { const ya = !!(await guardarEnBases(pgn, tituloPartida)); if (ya) aparte = true; return ya; }
        if (incompleta) { await anadirPartida(p.base, pgn); aparte = true; A.decir('Guardada como partida nueva, al final de ' + nombreBase + '. La original se conserva entera.', { espera: 700 }); return true; }
        Object.assign(p, fichaDe(pgn, p.base, p.orden)); await ponerPartida(p); aparte = false;
        A.decir('Cambios guardados en ' + nombreBase + '.', { espera: 700 }); return true;
      },
      alGuardar: (vig) => [vig.sucia() ? { texto: 'Guardar los cambios', accion: () => vig.guardar('aqui') } : null, { texto: 'Guardar como partida nueva en otro sitio', accion: () => vig.guardar('otra') }].filter(Boolean),
      vecinas() { return { pos, total: vecinas.length, de: hay ? 'de la lista' : 'de la base', ir: (d) => { const x = vecinas[pos + d]; if (serie) abrirDeLista(x, serie.ids, serie.alVer); A.reemplazar('juego/' + x); } }; },
      menu: (vig) => [{ texto: 'Borrar la partida', clase: 'peligro', accion: async () => {
        if (!(await A.confirmar('Borrar la partida', 'Se borra «' + tituloPartida + '» de la base. No se puede deshacer.', 'Borrar'))) return;
        vig.limpia(); await pet((await alm('partidas', 'readwrite')).delete(id)); A.sinGuardia(); A.reemplazar('base/' + p.base); A.decir('Partida borrada.', { espera: 700 });
      } }],
      nota: borrador ? 'Con tus cambios sin guardar.' : '',
    });
  };

  // Una partida o una posición nueva: solo existe en el borrador hasta que se guarda. Al salir se pregunta si se guarda, y dónde.
  R.nueva = async function (args, sigue) {
    const ruta = 'nueva/' + args[0], d = A.borradores.leer(ruta);
    if (!d) { A.reemplazar('tablero'); return; }
    const b = d.base ? await nodo(d.base) : null; if (!sigue()) return;
    A.arriba = b ? 'base/' + b.id : 'tablero';
    const nombre = d.titulo || 'Partida nueva';
    const guardarla = async (donde, pgn) => {
      if (donde === 'base') { const id = await anadirPartida(b.id, pgn); A.decir('Partida guardada en ' + dichoDe(b.nombre) + '.', { espera: 700 }); return id; }
      return guardarEnBases(pgn, nombre);
    };
    let ultima = null;
    return abrirVisor({
      ruta, orient: d.orient, origen: 'Tablero de análisis', estado: '', pgn: d.sucia ? d.pgn : '', leida: N.leerPGN(d.pgn), sucia: !!d.sucia, titulo: nombre, corto: nombre,
      dato: (pgn) => { A.portapapeles.abrir({ ruta, titulo: nombre, origen: 'Tablero de análisis', pgn }); return { titulo: nombre, base: d.base || 0, sucia: true, pgn, orient: d.orient }; },
      aviso: () => nombre + ' todavía no está guardada.',
      opciones: () => (b ? [{ texto: 'Guardar en «' + b.nombre + '»', dicho: 'Guardar en ' + dichoDe(b.nombre), valor: 'base' }, { texto: 'Guardar en otro sitio', valor: 'otra' }] : [{ texto: 'Guardar', valor: 'otra' }]),
      async guardar(donde, pgn) {
        ultima = await guardarla(donde, pgn);
        // En el portapapeles pasa a ser la partida guardada.
        if (ultima) A.portapapeles.cambiar(ruta, { ruta: 'juego/' + ultima, pgn: '', origen: 'Tus bases de datos' });
        return !!ultima;
      },
      // Al guardarla sin salir, pasa a ser una partida más de su base.
      alGuardar(vig) {
        const y = (donde) => async () => { if (await vig.guardar(donde)) { A.sinGuardia(); A.reemplazar('juego/' + ultima); } };
        return b ? [{ texto: 'Guardar en ' + dichoDe(b.nombre), accion: y('base') }, { texto: 'Guardar en otro sitio', accion: y('otra') }] : [{ texto: 'Guardar en mis bases de datos', accion: y('otra') }];
      },
    });
  };

  /** Si el teléfono cerró la aplicación con una partida sin guardar, al volver a abrirla se ofrece seguir con ella. */
  A.alArrancar = async () => {
    for (const [ruta, d] of Object.entries(A.borradores.todos()).sort((x, y) => y[1].fecha - x[1].fecha)) {
      if (ruta === A.rutaActual()) continue;
      if (ruta.startsWith('nueva/') && !d.sucia) { A.borradores.quitar(ruta); continue; }
      const aqui = A.rutaActual(), que = await A.elegir('Tienes una partida sin guardar', [{ texto: 'Seguir con ella', valor: 'si', clase: 'destacado' }, { texto: 'Descartarla', valor: 'no', clase: 'peligro' }, { texto: 'Decidirlo más tarde', valor: 'luego' }], d.titulo);
      if (A.rutaActual() !== aqui) return;
      if (que === 'no') { A.borradores.quitar(ruta); continue; }
      if (que === 'si') A.ir(ruta);
      return;
    }
  };

  /** Hasta la versión 21 las partidas de torneos analizadas iban a un sitio aparte, «Mis análisis». Pasan, una sola vez, a una base de datos más. */
  const migrado = (async () => {
    const viejos = Object.values(A.leer('tv.analisis', {})).filter((x) => x && x.pgn).sort((x, y) => y.fecha - x.fecha);
    if (!viejos.length) return;
    const nombre = 'Partidas de torneos con mis análisis', base = { id: await pet((await alm('nodos', 'readwrite')).add({ padre: 0, tipo: 'base', nombre, creado: Date.now() })), padre: 0, tipo: 'base', nombre, creado: Date.now() };
    try { await copiarPartidas(viejos.map((x, i) => fichaDe(x.pgn, base.id, i)), base); } catch (e) { await borrarNodo(base.id); throw e; }
    A.guardar('tv.analisis', {});
  })().catch(() => {});

  A.arrancar();
})();

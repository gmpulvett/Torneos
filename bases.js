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
  async function alm(nombre, modo) { return (await abrir()).transaction(nombre, modo || 'readonly').objectStore(nombre); }
  const hijosDe = async (padre) => pet((await alm('nodos')).index('padre').getAll(padre));
  const nodo = async (id) => pet((await alm('nodos')).get(id));
  const partidasDe = async (base) => pet((await alm('partidas')).index('base').getAll(base));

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
        const d = await abrir(), tx = d.transaction('partidas', 'readwrite'), s = tx.objectStore('partidas');
        for (const pgn of partes.slice(i, i + 400)) s.add(fichaDe(pgn, base, ++orden));
        await new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = () => mal(tx.error); tx.onabort = () => mal(tx.error || new Error('No queda sitio en el dispositivo.')); });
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
  function elegirArchivos() {
    return new Promise((ok) => {
      const i = el('input', { type: 'file', accept: '.pgn,.txt,text/plain,application/x-chess-pgn,application/vnd.chess-pgn', multiple: true, hidden: true });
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
   * En cualquier carpeta se puede guardar la partida como una base nueva.
   */
  async function guardarEnBases(pgn, titulo) {
    let id = 0;
    for (;;) {
      const aqui = id ? await nodo(id) : null;
      const hs = (await hijosDe(id)).sort((a, b) => (a.tipo === b.tipo ? a.creado - b.creado : a.tipo === 'carpeta' ? -1 : 1));
      const que = await A.elegir('Guardar en mis bases', [
        ...hs.map((n) => ({ texto: (n.tipo === 'carpeta' ? 'Carpeta: ' : 'Base de datos: ') + n.nombre, valor: n })),
        { texto: 'Guardar aquí como base de datos nueva', valor: 'nueva', clase: 'destacado' },
        aqui ? { texto: 'Volver a la carpeta anterior', valor: 'subir' } : null,
        { texto: 'Cancelar', valor: 'cancelar' }],
      'Estás en: ' + (aqui ? aqui.nombre : 'Mis bases de datos') + '. ' + (hs.length ? 'Elige una base de datos, o entra en una carpeta.' : 'Aquí no hay nada todavía.'));
      if (que == null || que === 'cancelar') return;
      if (que === 'subir') { id = aqui.padre || 0; continue; }
      let base = que;
      if (que === 'nueva') {
        const nombre = await A.pedirTexto('Base de datos nueva', 'Nombre', titulo); if (!nombre) continue;
        base = { id: await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo: 'base', nombre, creado: Date.now() })), nombre, tipo: 'base' };
      } else if (que.tipo === 'carpeta') { id = que.id; continue; }
      else if (!(await A.elegir('Guardar la partida', [{ texto: 'Guardar', valor: true, clase: 'destacado' }, { texto: 'Cancelar', valor: false }], titulo + ' se guarda en la base de datos «' + base.nombre + '».'))) continue;
      try {
        const orden = (await partidasDe(base.id)).reduce((m, p) => Math.max(m, p.orden), 0) + 1;
        await pet((await alm('partidas', 'readwrite')).add(fichaDe(pgn, base.id, orden)));
        A.decir('Partida guardada en ' + base.nombre + '.');
      } catch (e) { A.decir('No se pudo guardar: no queda sitio en el dispositivo.'); }
      return;
    }
  }
  A.Bases = { guardar: guardarEnBases };

  // ---------- Posición desde un FEN ----------
  /** Devuelve el FEN completo y comprobado, o null. Admite un FEN al que le falten los últimos datos (solo las piezas, o las piezas y el turno). */
  function leerFen(texto) {
    const p = String(texto || '').replace(/^\s*(fen|\[fen)\s*:?\s*"?/i, '').replace(/"?\]?\s*$/, '').trim().split(/\s+/).filter(Boolean);
    if (!p.length || p.length > 6 || p[0].split('/').length !== 8) return null;
    const fen = [p[0], p[1] || 'w', p[2] || '-', p[3] || '-', p[4] || '0', p[5] || '1'].join(' ');
    if ((p[0].match(/K/g) || []).length !== 1 || (p[0].match(/k/g) || []).length !== 1) return null;
    try { const c = new N.Chess(fen); return c.fen().split(' ')[0] === p[0] ? fen : null; } catch (e) { return null; }
  }
  /** Crea en la base una partida que empieza en esa posición. Devuelve su número. */
  async function crearPosicion(base, fen) {
    const orden = (await partidasDe(base)).reduce((m, p) => Math.max(m, p.orden), 0) + 1, hoy = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    const pgn = N.escribirPGN(N.nuevoArbol(fen), { Event: 'Posición', Date: hoy, White: 'Análisis', Black: '?' }, { mios: true });
    return pet((await alm('partidas', 'readwrite')).add(fichaDe(pgn, base, orden)));
  }
  /** Pide un FEN (se pega en el campo) y crea en la base una partida que empieza en esa posición. Devuelve su número, o null. */
  async function posicionDesdeFen(base) {
    const t = await A.pedirTexto('Posición desde un FEN', 'Pega aquí el código FEN de la posición', '', false, 'Abrir la posición');
    if (!t) return null;
    const fen = leerFen(t);
    if (!fen) { A.decir('Ese texto no es un FEN válido. No se ha creado nada.'); return null; }
    return crearPosicion(base, fen);
  }

  // ---------- Colocar una posición pieza a pieza ----------
  // Pantalla aparte, dentro de una base. Se toca una casilla y se elige qué pieza va en ella (o se deja vacía). Para ir más deprisa se puede fijar una pieza:
  // entonces cada toque en una casilla la coloca sin preguntar. Al terminar, «Abrir la posición» comprueba que sea legal y crea en la base una partida que empieza ahí.
  const PIEZAS_ED = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'];
  const nombreEd = (cod) => { const t = N.nombrePieza({ tipo: cod[1], color: cod[0] }); return t[0].toUpperCase() + t.slice(1); };
  const INICIAL_ED = { mapa: Object.fromEntries(N.piezasDe(N.FEN_INICIAL).map((x) => [x.casilla, x.color + x.tipo])), turno: 'w', enroques: { K: true, Q: true, k: true, q: true } };
  // Lo que se lleva colocado se conserva mientras la aplicación siga abierta: salir a mirar otra cosa y volver no lo borra.
  const edGuardado = {};
  R.editor = async function (args) {
    const base = +args[0], b = await nodo(base);
    if (!b || b.tipo !== 'base') { A.reemplazar('bases'); return; }
    A.arriba = 'base/' + base;
    A.titulo('Colocar una posición');
    const E = edGuardado[base] || (edGuardado[base] = { mapa: {}, turno: 'w', enroques: { K: false, Q: false, k: false, q: false }, mano: '' });
    const aj = A.aj, cas = {};
    const tab = el('div', { id: 'tablero', role: 'group', 'aria-label': 'Tablero' });
    for (const f of [8, 7, 6, 5, 4, 3, 2, 1]) [...'abcdefgh'].forEach((c, j) => {
      const nombre = c + f, bt = el('button', { type: 'button', class: ('abcdefgh'.indexOf(c) + f) % 2 === 1 ? 'o' : '', onclick: () => tocar(nombre) });
      if (aj.coords && j === 0) bt.append(el('span', { class: 'coord n', 'aria-hidden': 'true', text: f }));
      if (aj.coords && f === 1) bt.append(el('span', { class: 'coord l', 'aria-hidden': 'true', text: c }));
      cas[nombre] = bt; tab.append(bt);
    });
    // Un enroque solo se puede marcar si el rey y esa torre están en sus casillas de salida.
    const ENROQUES = [['K', 'Enroque corto de las blancas', 'e1', 'wk', 'h1', 'wr'], ['Q', 'Enroque largo de las blancas', 'e1', 'wk', 'a1', 'wr'],
      ['k', 'Enroque corto de las negras', 'e8', 'bk', 'h8', 'br'], ['q', 'Enroque largo de las negras', 'e8', 'bk', 'a8', 'br']];
    const cabe = (e) => E.mapa[e[2]] === e[3] && E.mapa[e[4]] === e[5];
    const bMano = el('button', { type: 'button', onclick: elegirMano }), bTurno = el('button', { type: 'button', onclick: () => { E.turno = E.turno === 'w' ? 'b' : 'w'; pintar(); A.decir(E.turno === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.'); } });
    const bEnroques = el('button', { type: 'button', onclick: elegirEnroques });
    function pintar() {
      for (const c in cas) {
        const bt = cas[c], cod = E.mapa[c] || '';
        if (bt.dataset.p !== cod) {
          const viejo = bt.querySelector('svg'); if (viejo) viejo.remove();
          if (cod) bt.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 45 45" aria-hidden="true">' + window.PIEZAS[cod] + '</svg>');
          bt.dataset.p = cod;
        }
        const dicho = N.casilla(c, aj.fonetico) + ', ' + (cod ? N.nombrePieza({ tipo: cod[1], color: cod[0] }) : 'vacía');
        if (bt.getAttribute('aria-label') !== dicho) bt.setAttribute('aria-label', dicho);
      }
      for (const e of ENROQUES) if (!cabe(e)) E.enroques[e[0]] = false;
      const posibles = ENROQUES.filter(cabe), puestos = posibles.filter((e) => E.enroques[e[0]]).length;
      bMano.textContent = 'Al tocar una casilla: ' + (E.mano === '' ? 'elegir la pieza' : E.mano === 'x' ? 'dejarla vacía' : 'poner ' + nombreEd(E.mano).toLowerCase());
      bTurno.textContent = E.turno === 'w' ? 'Turno: juegan las blancas' : 'Turno: juegan las negras';
      bEnroques.hidden = !posibles.length;
      bEnroques.textContent = 'Enroques: ' + (puestos === 0 ? 'ninguno' : puestos === posibles.length ? 'todos los posibles' : puestos + ' de ' + posibles.length);
    }
    function poner(c, cod) {
      if (cod) E.mapa[c] = cod; else delete E.mapa[c];
      pintar(); A.decir(cod ? nombreEd(cod) + ' en ' + N.casilla(c, aj.fonetico) + '.' : N.casilla(c, aj.fonetico) + ', vacía.');
    }
    async function tocar(c) {
      window.Sonido.despertar();
      // Con una pieza fijada: se coloca sin preguntar; si esa misma pieza ya está en la casilla, se quita.
      if (E.mano === 'x') { poner(c, ''); return; }
      if (E.mano) { poner(c, E.mapa[c] === E.mano ? '' : E.mano); return; }
      const hay = E.mapa[c] || '';
      const r = await A.elegir(N.casilla(c, aj.fonetico)[0].toUpperCase() + N.casilla(c, aj.fonetico).slice(1), [{ texto: 'Vacía', valor: 'x', marcada: !hay }].concat(PIEZAS_ED.map((cod) => ({ texto: nombreEd(cod), valor: cod, marcada: hay === cod }))));
      if (r == null) return;
      poner(c, r === 'x' ? '' : r);
    }
    async function elegirMano() {
      const r = await A.elegir('Al tocar una casilla', [{ texto: 'Elegir la pieza en cada casilla', valor: '?', marcada: E.mano === '' }]
        .concat(PIEZAS_ED.map((cod) => ({ texto: 'Poner ' + nombreEd(cod).toLowerCase(), valor: cod, marcada: E.mano === cod })), [{ texto: 'Dejar la casilla vacía', valor: 'x', marcada: E.mano === 'x' }]),
      'Con una pieza fijada, cada toque en una casilla la coloca sin preguntar.');
      if (r == null) return;
      E.mano = r === '?' ? '' : r; pintar(); A.decir(bMano.textContent + '.');
    }
    async function elegirEnroques() {
      // La lista se queda abierta para marcar y desmarcar varios; se sale con «Hecho».
      for (;;) {
        const r = await A.elegir('Enroques posibles', ENROQUES.filter(cabe).map((e) => ({ texto: e[1], valor: e[0], marcada: !!E.enroques[e[0]] })).concat([{ texto: 'Hecho', valor: 'fin', clase: 'destacado' }]),
          'Marca los enroques que todavía se pueden hacer en esta posición.');
        if (r == null || r === 'fin') break;
        E.enroques[r] = !E.enroques[r]; pintar();
      }
      bEnroques.focus();
    }
    function fenDe() {
      const filas = [];
      for (let f = 8; f >= 1; f--) {
        let t = '', huecos = 0;
        for (const c of 'abcdefgh') { const cod = E.mapa[c + f]; if (!cod) { huecos++; continue; } if (huecos) { t += huecos; huecos = 0; } t += cod[0] === 'w' ? cod[1].toUpperCase() : cod[1]; }
        filas.push(t + (huecos || ''));
      }
      return filas.join('/') + ' ' + E.turno + ' ' + (ENROQUES.filter((e) => cabe(e) && E.enroques[e[0]]).map((e) => e[0]).join('') || '-') + ' - 0 1';
    }
    /** Por qué la posición no vale, o '' si vale. */
    function pega() {
      const cods = Object.values(E.mapa), cuantos = (cod) => cods.filter((x) => x === cod).length;
      if (cuantos('wk') !== 1) return cuantos('wk') ? 'Hay más de un rey blanco.' : 'Falta el rey blanco.';
      if (cuantos('bk') !== 1) return cuantos('bk') ? 'Hay más de un rey negro.' : 'Falta el rey negro.';
      for (const c in E.mapa) if (E.mapa[c][1] === 'p' && (c[1] === '1' || c[1] === '8')) return 'Hay un peón en ' + N.casilla(c, aj.fonetico) + ': un peón no puede estar en la primera ni en la octava fila.';
      const fen = fenDe(), otro = fen.replace(/ [wb] \S+ /, (E.turno === 'w' ? ' b' : ' w') + ' - ');
      try { if (new N.Chess(otro).inCheck()) return 'El rey ' + (E.turno === 'w' ? 'negro' : 'blanco') + ' está en jaque y les toca jugar a las ' + (E.turno === 'w' ? 'blancas' : 'negras') + '. Cambia el turno o la posición.'; new N.Chess(fen); }
      catch (e) { return 'La posición no es legal.'; }
      return '';
    }
    const cargar = (o) => { E.mapa = Object.assign({}, o.mapa); E.turno = o.turno; E.enroques = Object.assign({}, o.enroques); pintar(); };
    A.btnLeer.hidden = false;
    A.btnLeer.onclick = () => A.decir(Object.keys(E.mapa).length ? N.describirPosicion(fenDe(), aj.fonetico) : 'El tablero está vacío.');
    A.poner(el('section', { class: 'editor', 'aria-label': 'Colocar una posición' },
      el('p', { class: 'nota', text: 'Toca una casilla y elige la pieza que va en ella.' }), tab,
      el('div', { class: 'columna' }, bMano, bTurno, bEnroques,
        el('button', { type: 'button', text: 'Poner la posición inicial', onclick: () => { cargar(INICIAL_ED); A.decir('Posición inicial puesta.'); } }),
        el('button', { type: 'button', text: 'Vaciar el tablero', onclick: () => { cargar({ mapa: {}, turno: 'w', enroques: {} }); A.decir('Tablero vacío.'); } }),
        el('button', { type: 'button', class: 'destacado', text: 'Abrir la posición', onclick: async () => {
          const mal = pega(); if (mal) { A.decir(mal + ' No se ha creado nada.'); return; }
          const nueva = await crearPosicion(base, fenDe()); delete edGuardado[base]; A.reemplazar('juego/' + nueva);
        } }))));
    pintar();
  };

  // ---------- Tablero de análisis ----------
  // Es una base de datos más, llamada «Tablero de análisis», que la aplicación crea sola la primera vez. Lo que se analiza en ella se guarda solo,
  // y desde ahí se comparte o se exporta como cualquier otra partida.
  R.tablero = async function () {
    let n = (await hijosDe(0)).find((x) => x.tipo === 'base' && x.nombre === 'Tablero de análisis');
    if (!n) n = { id: await pet((await alm('nodos', 'readwrite')).add({ padre: 0, tipo: 'base', nombre: 'Tablero de análisis', creado: Date.now() })) };
    A.reemplazar('base/' + n.id);
  };

  // ---------- Carpetas ----------
  R.bases = async function (args, sigue) {
    const id = args[0] ? +args[0] : 0, aqui = id ? await nodo(id) : null;
    if (id && !aqui) { A.reemplazar('bases'); return; }
    A.titulo(aqui ? aqui.nombre : 'Mis bases de datos');
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' });
    async function crear(tipo) {
      const nombre = await A.pedirTexto(tipo === 'carpeta' ? 'Nueva carpeta' : 'Nueva base de datos', 'Nombre', '');
      if (!nombre) return null;
      const nuevo = await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo, nombre, creado: Date.now() }));
      await pintar(); A.decir((tipo === 'carpeta' ? 'Carpeta creada: ' : 'Base creada: ') + nombre + '.'); return nuevo;
    }
    async function abrirPGN() {
      const fs = await elegirArchivos(); if (!fs.length) return;
      const nombre = fs.length === 1 ? fs[0].name.replace(/\.(pgn|txt)$/i, '') : 'PGN importados';
      const base = await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo: 'base', nombre, creado: Date.now() }));
      nota.textContent = 'Leyendo el archivo…';
      try { const n = await importar(base, fs, (k) => { nota.textContent = 'Guardadas ' + k + ' partidas…'; }); A.decir('Base creada con ' + n + ' partidas.'); A.ir('base/' + base); }
      catch (e) { nota.textContent = 'No se pudo guardar: ' + (e && e.message ? e.message : e); await pintar(); }
    }
    async function opciones(n) {
      const que = await A.elegir(n.nombre, [{ texto: 'Cambiar el nombre', valor: 'nombre' }, { texto: n.tipo === 'carpeta' ? 'Borrar la carpeta y todo lo que contiene' : 'Borrar la base de datos', valor: 'borrar', clase: 'peligro' }]);
      if (que === 'nombre') {
        const t = await A.pedirTexto('Cambiar el nombre', 'Nombre', n.nombre); if (!t) return;
        n.nombre = t; await pet((await alm('nodos', 'readwrite')).put(n)); await pintar(); A.decir('Nombre cambiado.');
      } else if (que === 'borrar') {
        if (!(await A.confirmar('Borrar', 'Se borra «' + n.nombre + '». No se puede deshacer.', 'Borrar'))) return;
        await borrarNodo(n.id); await pintar(); A.decir('Borrado.');
      }
    }
    async function pintar() {
      const hs = (await hijosDe(id)).sort((a, b) => (a.tipo === b.tipo ? a.creado - b.creado : a.tipo === 'carpeta' ? -1 : 1));
      if (!sigue()) return;
      nota.textContent = hs.length ? '' : 'Aquí no hay nada todavía. Crea una carpeta o una base de datos, o abre un archivo PGN.';
      lista.replaceChildren(...hs.map((n) => el('li', { class: 'conAcciones' },
        el('button', { type: 'button', class: 'tarjeta', onclick: () => A.ir((n.tipo === 'carpeta' ? 'bases/' : 'base/') + n.id) },
          el('span', { class: 'insignia calma', text: n.tipo === 'carpeta' ? 'Carpeta' : 'Base de datos' }), el('strong', { text: n.nombre })),
        el('button', { type: 'button', text: 'Opciones', 'aria-label': 'Opciones de ' + n.nombre, onclick: () => opciones(n) }))));
    }
    A.poner(el('div', { class: 'acciones' },
      el('button', { type: 'button', text: 'Nueva carpeta', onclick: () => crear('carpeta') }),
      el('button', { type: 'button', text: 'Nueva base de datos', onclick: () => crear('base') }),
      el('button', { type: 'button', class: 'destacado', text: 'Abrir un PGN', onclick: abrirPGN })), nota, lista);
    await pintar();
  };

  // ---------- Una base ----------
  let porFecha = {};
  R.base = async function (args, sigue) {
    const id = +args[0], b = await nodo(id);
    if (!b) { A.reemplazar('bases'); return; }
    A.titulo(b.nombre);
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' }), mas = el('div');
    const pintarOrden = () => { bOrden.textContent = porFecha[id] ? 'Volver al orden original' : 'Ordenar de la más reciente a la más antigua'; bOrden.classList.toggle('activo', !!porFecha[id]); };
    const bOrden = el('button', { type: 'button', onclick: () => { porFecha[id] = !porFecha[id]; pintarOrden(); pintar(); A.decir(porFecha[id] ? 'Ordenadas de la más reciente a la más antigua.' : 'En el orden original de la base.'); } });
    pintarOrden();
    let todas = [], filtroEco = '';
    // Búsqueda por código ECO: solo aparece si las partidas de la base lo traen.
    const campoEco = el('input', { type: 'search', id: 'eco', placeholder: 'Por ejemplo B90, o solo B9', 'aria-label': 'Código ECO de la apertura, por ejemplo B90, o solo B9', autocomplete: 'off', autocapitalize: 'characters', enterkeyhint: 'search' });
    const bQuitar = el('button', { type: 'button', text: 'Ver todas', hidden: true, onclick: () => { campoEco.value = ''; filtroEco = ''; pintar().then(() => A.decir(nota.textContent)); } });
    const formEco = el('form', { role: 'search', class: 'buscador', hidden: true, onsubmit: (e) => {
      e.preventDefault(); const v = campoEco.value.trim().toUpperCase();
      if (v && !/^[A-E]\d{0,2}$/.test(v)) { A.decir('Un código ECO es una letra de la A a la E y hasta dos cifras, por ejemplo B90.'); return; }
      filtroEco = v; pintar().then(() => A.decir(nota.textContent));
    } }, campoEco, el('button', { type: 'submit', text: 'Buscar por ECO' }), bQuitar);
    function tarjeta(p, pos) {
      return el('li', null, el('button', { type: 'button', class: 'tarjeta', onclick: () => A.ir('juego/' + p.id),
        'aria-label': pos + '. ' + p.blancas + ' contra ' + p.negras + '. ' + (p.resultado === '*' ? 'Sin resultado' : A.resultadoDicho(p.resultado)) + (p.fecha ? '. ' + p.fecha.replace(/\.\?\?/g, '') : '') + (p.evento && p.evento !== '?' ? '. ' + p.evento : '') + (ecoDe(p) ? '. ' + ecoDe(p).split('').join(' ') : '') },
      el('strong', { text: pos + '. ' + p.blancas + ' – ' + p.negras }),
      el('span', { class: 'sub', text: [p.resultado, p.fecha.replace(/\.\?\?/g, ''), p.evento !== '?' ? p.evento : '', ecoDe(p)].filter(Boolean).join(' · ') })));
    }
    async function pintar() {
      todas = (await partidasDe(id)).sort((x, y) => x.orden - y.orden); if (!sigue()) return;
      formEco.hidden = !todas.some((p) => ecoDe(p)); bQuitar.hidden = !filtroEco;
      const elegidas = filtroEco ? todas.filter((p) => ecoDe(p).startsWith(filtroEco)) : todas;
      const vista = porFecha[id] ? elegidas.map((p, i) => [p, i]).sort((x, y) => (fechaClave(y[0].fecha) < fechaClave(x[0].fecha) ? -1 : fechaClave(y[0].fecha) > fechaClave(x[0].fecha) ? 1 : x[1] - y[1])).map((x) => x[0]) : elegidas;
      nota.textContent = !todas.length ? 'La base está vacía. Añade partidas de un PGN o crea una partida nueva.'
        : filtroEco ? (elegidas.length ? elegidas.length + (elegidas.length === 1 ? ' partida' : ' partidas') + ' con el código ' + filtroEco + ', de ' + todas.length + '.' : 'Ninguna partida con el código ' + filtroEco + '.')
        : todas.length + (todas.length === 1 ? ' partida.' : ' partidas.');
      let hasta = 0; lista.replaceChildren();
      const tanda = () => {
        const trozo = vista.slice(hasta, hasta + 200).map((p, i) => tarjeta(p, hasta + i + 1)); lista.append(...trozo); hasta += trozo.length;
        mas.replaceChildren(hasta < vista.length ? el('button', { type: 'button', text: 'Mostrar más partidas (' + (vista.length - hasta) + ' restantes)', onclick: () => { const primera = hasta; tanda(); const f = lista.children[primera]; if (f) f.firstChild.focus(); } }) : '');
      };
      tanda();
    }
    A.poner(el('div', { class: 'acciones' }, bOrden,
      el('button', { type: 'button', text: 'Añadir partidas de un PGN', onclick: async () => {
        const fs = await elegirArchivos(); if (!fs.length) return; nota.textContent = 'Leyendo el archivo…';
        try { const n = await importar(id, fs, (k) => { nota.textContent = 'Guardadas ' + k + ' partidas…'; }); await pintar(); A.decir('Añadidas ' + n + ' partidas.'); }
        catch (e) { nota.textContent = 'No se pudo guardar: ' + (e && e.message ? e.message : e); }
      } }),
      el('button', { type: 'button', text: 'Partida nueva', onclick: async () => {
        const orden = todas.reduce((m, p) => Math.max(m, p.orden), 0) + 1, hoy = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
        const pgn = N.escribirPGN(N.nuevoArbol(), { Event: 'Análisis', Date: hoy, White: 'Análisis', Black: '?' }, { mios: true });
        A.ir('juego/' + (await pet((await alm('partidas', 'readwrite')).add(fichaDe(pgn, id, orden)))));
      } }),
      el('button', { type: 'button', text: 'Posición nueva desde un FEN', onclick: async () => { const nueva = await posicionDesdeFen(id); if (nueva) A.ir('juego/' + nueva); } }),
      el('button', { type: 'button', text: 'Posición nueva colocando las piezas', onclick: () => A.ir('editor/' + id) }),
      el('button', { type: 'button', text: 'Exportar la base', onclick: () => A.exportar({ titulo: 'Exportar la base', nombre: N.nombreDeArchivo(b.nombre), preparar: async () => ({ hay: {}, generar: () => todas.map((p) => p.pgn.trim()).join('\n\n') + '\n' }) }) })),
    formEco, nota, lista, mas);
    await pintar();
  };

  // ---------- Una partida de una base ----------
  R.juego = async function (args, sigue) {
    const id = +args[0], p = await pet((await alm('partidas')).get(id));
    if (!p) { A.reemplazar('bases'); return; }
    const leida = N.leerPGN(p.pgn), arbol = leida.arbol, tags = leida.tags;
    const tituloPartida = p.blancas + ' – ' + p.negras;
    const vecinas = (await pet((await alm('partidas')).index('base').getAll(p.base))).sort((x, y) => x.orden - y.orden).map((x) => x.id), pos = vecinas.indexOf(id);
    if (!sigue()) return;
    A.titulo(tituloPartida, 'Partida ' + (pos + 1) + ' de ' + vecinas.length);
    let relojGuardar = null;
    const guardarYa = async () => { clearTimeout(relojGuardar); relojGuardar = null; Object.assign(p, fichaDe(N.escribirPGN(arbol, tags, { mios: true, tiempos: true }), p.base, p.orden)); await pet((await alm('partidas', 'readwrite')).put(p)); };
    const irAVecina = (d) => async () => { if (relojGuardar) await guardarYa(); A.reemplazar('juego/' + vecinas[pos + d]); };
    const v = A.visor({
      arbol, tags, nodo: arbol.raiz, propia: true,
      vecinas() { return { pos, total: vecinas.length, de: 'de la base', ir: (d) => irAVecina(d)() }; },
      jugadores: { w: { nombre: tags.White, titulo: tags.WhiteTitle, elo: tags.WhiteElo }, b: { nombre: tags.Black, titulo: tags.BlackTitle, elo: tags.BlackElo } },
      relojes(n) { const r = { w: null, b: null, corre: null }; for (let x = n; x.padre && (r.w == null || r.b == null); x = x.padre) if (x.clk != null && r[x.color] == null) r[x.color] = x.clk; return r.w == null && r.b == null ? null : r; },
      alEditar() { clearTimeout(relojGuardar); relojGuardar = setTimeout(() => guardarYa().catch(() => A.decir('No se pudo guardar el cambio.')), 700); },
      exportar() { A.exportar({ titulo: 'Compartir la partida', nombre: N.nombreDeArchivo(tituloPartida), preparar: async () => ({ hay: { mios: N.tieneMias(arbol), tiempos: N.tieneTiempos(arbol) }, generar: (op) => N.escribirPGN(arbol, tags, op) }) }); },
      datos() {
        const jg = (c) => [tags[c + 'Title'], tags[c], tags[c + 'Elo'] ? '(' + tags[c + 'Elo'] + ')' : ''].filter((x) => x && x !== '?').join(' ');
        const limpio = (x) => (x && !/^\?+$/.test(x) ? x : '');
        return [['Blancas', jg('White')], ['Negras', jg('Black')], ['Resultado', tags.Result && tags.Result !== '*' ? A.resultadoDicho(tags.Result) : ''], ['Torneo', limpio(tags.Event)], ['Lugar', limpio(tags.Site)],
          ['Ronda', limpio(tags.Round)], ['Fecha', limpio((tags.Date || '').replace(/\.\?\?/g, ''))], ['Apertura', [limpio(tags.ECO), window.Aperturas.nombre(limpio(tags.ECO), limpio(tags.Opening)) || limpio(tags.Opening)].filter(Boolean).join(' · ')], ['Comentarista', limpio(tags.Annotator)]];
      },
      menu() {
        return [{ texto: 'Borrar la partida', clase: 'peligro', accion: async () => {
            if (!(await A.confirmar('Borrar la partida', 'Se borra «' + tituloPartida + '» de la base. No se puede deshacer.', 'Borrar'))) return;
            clearTimeout(relojGuardar); relojGuardar = null; await pet((await alm('partidas', 'readwrite')).delete(id)); A.decir('Partida borrada.'); A.reemplazar('base/' + p.base);
          } }];
      },
    });
    const datos = [tags.Event && tags.Event !== '?' ? tags.Event : '', (tags.Date || '').replace(/\.\?\?/g, '').replace(/^\?+$/, ''), tags.Result && tags.Result !== '*' ? tags.Result : ''].filter(Boolean).join(' · ');
    A.poner(datos ? el('p', { class: 'nota', text: datos }) : null,
      leida.errores.length ? el('p', { class: 'nota', role: 'status', text: 'Aviso: el archivo tiene jugadas que no son legales (' + leida.errores.slice(0, 3).join(', ') + '). Se muestra hasta donde la partida es correcta.' }) : null, v.raiz);
    A.decir(p.blancas + ' contra ' + p.negras + '. Partida ' + (pos + 1) + ' de ' + vecinas.length + '. ' + (arbol.raiz.coment ? arbol.raiz.coment : 'Posición inicial.'));
    return () => { if (relojGuardar) guardarYa().catch(() => {}); v.destruir(); };
  };

  A.arrancar();
})();

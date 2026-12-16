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
      const hs = (await hijosDe(id)).sort(porNombre);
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

  R.bases = async function (args, sigue) {
    const id = args[0] ? +args[0] : 0, aqui = id ? await nodo(id) : null;
    if (id && (!aqui || aqui.tipo !== 'carpeta')) { A.reemplazar('bases'); return; }
    if (aqui) A.arriba = aqui.padre ? 'bases/' + aqui.padre : 'bases';
    A.titulo(aqui ? aqui.nombre : 'Mis bases de datos');
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' });
    const enfocar = (nid) => { const b = lista.querySelector('[data-nodo="' + nid + '"]'); if (b) b.focus(); };
    async function crear(tipo) {
      const nombre = await A.pedirTexto(tipo === 'carpeta' ? 'Nueva carpeta' : 'Nueva base de datos vacía', 'Nombre', '');
      if (!nombre) return;
      const nuevo = await pet((await alm('nodos', 'readwrite')).add({ padre: id, tipo, nombre, creado: Date.now() }));
      await pintar(); enfocar(nuevo); A.decir((tipo === 'carpeta' ? 'Carpeta creada: ' : 'Base de datos creada: ') + dichoDe(nombre) + '.');
    }
    /** Cada archivo PGN elegido entra como una base de datos, con el nombre del archivo, en la carpeta en la que se está. */
    async function anadirPGN() {
      const fs = await elegirArchivos(); if (!fs.length) return;
      // Con los archivos ya elegidos se dice dónde van: aquí mismo (lo primero de la lista) o en otra carpeta, recorriéndolas; también se puede crear una por el camino.
      const destino = await elegirCarpeta(fs.length === 1 ? 'Guardar «' + fs[0].name.replace(/\.(pgn|txt)$/i, '') + '»' : 'Guardar ' + fs.length + ' bases de datos', id, null, 'Guardar aquí', true);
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
      const que = await A.elegir(n.nombre, [{ texto: 'Cambiar el nombre', valor: 'nombre' }, { texto: 'Mover a otra carpeta', valor: 'mover' },
        { texto: n.tipo === 'carpeta' ? 'Borrar la carpeta y todo lo que contiene' : 'Borrar la base de datos', valor: 'borrar', clase: 'peligro' }]);
      if (que === 'nombre') {
        const t = await A.pedirTexto('Cambiar el nombre', 'Nombre', n.nombre); if (!t) return;
        n.nombre = t; await pet((await alm('nodos', 'readwrite')).put(n)); await pintar(); enfocar(n.id); A.decir('Nombre cambiado.');
      } else if (que === 'mover') {
        const a = await elegirCarpeta('Mover «' + n.nombre + '»', id, n.id, 'Mover aquí'); if (a == null || a === id) return;
        const destino = a ? await nodo(a) : null;
        n.padre = a; await pet((await alm('nodos', 'readwrite')).put(n)); await pintar(); A.decir('Movido a ' + (destino ? dichoDe(destino.nombre) : 'Mis bases de datos') + '.');
      } else if (que === 'borrar') {
        if (!(await A.confirmar('Borrar', 'Se borra «' + n.nombre + '». No se puede deshacer.', 'Borrar'))) return;
        await borrarNodo(n.id); await pintar(); A.decir('Borrado.');
      }
    }
    async function pintar() {
      const hs = (await hijosDe(id)).sort(porNombre);
      const dentro = await Promise.all(hs.map((n) => (n.tipo === 'carpeta' ? cuantosHijos(n.id) : cuantasPartidas(n.id))));
      if (!sigue()) return;
      nota.textContent = hs.length ? '' : 'Aquí no hay nada todavía. Pulsa «Añadir un PGN de tus archivos» para traer una base de datos, o crea una carpeta para ordenarlas.';
      lista.replaceChildren(...hs.map((n, i) => {
        const esCarpeta = n.tipo === 'carpeta', k = dentro[i];
        const cuenta = esCarpeta ? plural(k, 'elemento', 'elementos') : plural(k, 'partida', 'partidas');
        return el('li', { class: 'conAcciones' },
          el('button', { type: 'button', class: 'tarjeta', 'data-nodo': n.id, onclick: () => A.ir((esCarpeta ? 'bases/' : 'base/') + n.id),
            'aria-label': (esCarpeta ? 'Carpeta, ' : 'Base de datos, ') + dichoDe(n.nombre) + ', ' + cuenta },
          el('span', { class: 'insignia calma', text: esCarpeta ? 'Carpeta' : 'Base de datos' }),
          // Un nombre largo de archivo se parte por los guiones bajos, no por la mitad de una palabra.
          el('strong', { text: (esCarpeta ? n.nombre + ' (' + k + ')' : n.nombre).replace(/_/g, '_\u200b') }),
          el('span', { class: 'sub', text: [esCarpeta ? '' : cuenta, fechaCorta(n.creado), esCarpeta ? '' : tamano(n.bytes)].filter(Boolean).join(' · ') })),
          el('button', { type: 'button', text: 'Opciones', 'aria-label': 'Opciones de ' + dichoDe(n.nombre), onclick: () => opciones(n) }));
      }));
    }
    A.poner(el('div', { class: 'acciones' },
      el('button', { type: 'button', class: 'destacado', text: 'Añadir un PGN de tus archivos', onclick: anadirPGN }),
      el('button', { type: 'button', text: 'Nueva carpeta', onclick: () => crear('carpeta') }),
      el('button', { type: 'button', text: 'Nueva base de datos vacía', onclick: () => crear('base') })), nota, lista);
    await pintar();
  };

  // ---------- Una base ----------
  // Al abrirla sale ya la lista de partidas: arriba, el buscador; lo demás (ordenar, listar por jugadores, añadir, exportar…) está en «Opciones de la base».
  const LETRA = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
  const etiqueta = (p, nombre) => { const m = new RegExp('^\\[' + nombre + '\\s+"([^"]*)"\\]', 'm').exec(p.pgn); return m && !/^\?*$/.test(m[1]) ? m[1] : ''; };
  const sinDato = (t) => !t || /^\?+$/.test(t);
  /** El título de una partida: «Blancas – Negras»; en los capítulos de un libro (sin negras), solo el título. */
  const tituloDe = (p, sep) => (sinDato(p.negras) ? p.blancas : sinDato(p.blancas) ? p.negras : p.blancas + (sep || ' – ') + p.negras);
  /** Las primeras jugadas y el principio del primer comentario, en una línea. */
  function arranque(p) {
    if (p.ini == null) {
      const corte = p.pgn.search(/\n\s*\n/), t = (corte < 0 ? '' : p.pgn.slice(corte)).replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 130), llave = t.indexOf('{');
      const jug = (llave < 0 ? t : t.slice(0, llave)).replace(/[KQRBN](?=[a-h1-8x])/g, (l) => LETRA[l]);
      p.ini = jug + (llave < 0 ? '' : t.slice(llave));
    }
    return p.ini;
  }
  const MODOS = {
    jugador: { titulo: 'Jugadores', uno: 'jugador', de: (p) => [p.blancas, p.negras].filter((x) => !sinDato(x)) },
    evento: { titulo: 'Torneos', uno: 'torneo', de: (p) => (sinDato(p.evento) ? [] : [p.evento]) },
    eco: { titulo: 'Aperturas por código ECO', uno: 'código', de: (p) => (ecoDe(p) ? [ecoDe(p)] : []), rotulo: (v) => [v, window.Aperturas.nombre(v, '')].filter(Boolean).join(' · ') },
    ano: { titulo: 'Años', uno: 'año', de: (p) => { const a = (p.fecha || '').slice(0, 4); return /^\d{4}$/.test(a) ? [a] : []; }, alReves: true },
    comentarista: { titulo: 'Comentaristas', uno: 'comentarista', de: (p) => { if (p.anot == null) p.anot = etiqueta(p, 'Annotator'); return p.anot ? [p.anot] : []; } },
  };
  let porFecha = {};
  R.base = async function (args, sigue) {
    const id = +args[0], b = await nodo(id);
    if (!b || b.tipo !== 'base') { A.reemplazar('bases'); return; }
    A.arriba = b.padre ? 'bases/' + b.padre : 'bases';
    A.titulo(b.nombre);
    const lista = el('ul', { class: 'lista' }), nota = el('p', { class: 'nota', role: 'status' }), mas = el('div');
    let todas = [], texto = '', grupo = null;
    const campo = el('input', { type: 'search', id: 'buscaBase', placeholder: 'Jugador, torneo, apertura o ECO', 'aria-label': 'Buscar en la base por jugador, torneo, apertura o código ECO', autocomplete: 'off', enterkeyhint: 'search' });
    const bQuitar = el('button', { type: 'button', text: 'Ver todas', hidden: true, onclick: () => { campo.value = ''; texto = ''; grupo = null; pintar().then(() => A.decir(nota.textContent)); } });
    const form = el('form', { role: 'search', class: 'buscador', onsubmit: (e) => { e.preventDefault(); campo.blur(); texto = campo.value.trim(); grupo = null; pintar().then(() => A.decir(nota.textContent)); } },
      campo, el('button', { type: 'submit', text: 'Buscar' }), bQuitar);
    function tarjeta(p, pos) {
      const fecha = sinDato((p.fecha || '').replace(/\.\?\?/g, '')) ? '' : p.fecha.replace(/\.\?\?/g, ''), evento = sinDato(p.evento) ? '' : p.evento;
      return el('li', null, el('button', { type: 'button', class: 'tarjeta', onclick: () => A.ir('juego/' + p.id),
        // Sin resultado suele ser el capítulo de un libro («Línea 2, 5.c4 – 6.Cc3»): ni «contra» ni «sin resultado».
        'aria-label': [pos + '. ' + tituloDe(p, p.resultado === '*' ? ', ' : ' contra '), p.resultado === '*' ? '' : A.resultadoDicho(p.resultado), fecha, evento, ecoDe(p).split('').join(' ')].filter(Boolean).join('. ') },
      el('strong', { text: pos + '. ' + tituloDe(p) }),
      el('span', { class: 'sub', text: [p.resultado === '*' ? '' : p.resultado, ecoDe(p), evento, fecha].filter(Boolean).join(' · ') }),
      arranque(p) ? el('span', { class: 'sub arranque', text: arranque(p) }) : null));
    }
    function casa(p) {
      if (grupo) return MODOS[grupo.modo].de(p).includes(grupo.valor);
      if (!texto) return true;
      const t = llano(texto);
      return ecoDe(p).toLowerCase().startsWith(t) || llano([p.blancas, p.negras, p.evento, p.fecha, window.Aperturas.nombre(ecoDe(p), '')].join(' | ')).includes(t);
    }
    async function pintar() {
      todas = (await partidasDe(id)).sort((x, y) => x.orden - y.orden); if (!sigue()) return;
      // Las bases añadidas antes de la versión 11 no tienen apuntado su tamaño: se calcula una vez.
      if (b.bytes == null && todas.length) { b.bytes = todas.reduce((s, p) => s + p.pgn.length + 2, 0); pet((await alm('nodos', 'readwrite')).put(b)).catch(() => {}); }
      const filtrando = !!(grupo || texto); bQuitar.hidden = !filtrando;
      const elegidas = filtrando ? todas.filter(casa) : todas;
      const vista = porFecha[id] ? elegidas.map((p, i) => [p, i]).sort((x, y) => (fechaClave(y[0].fecha) < fechaClave(x[0].fecha) ? -1 : fechaClave(y[0].fecha) > fechaClave(x[0].fecha) ? 1 : x[1] - y[1])).map((x) => x[0]) : elegidas;
      const que = grupo ? MODOS[grupo.modo].uno + ' ' + grupo.valor : '«' + texto + '»';
      nota.textContent = !todas.length ? 'La base está vacía. En «Opciones de la base» puedes añadir partidas de un PGN o crear una partida nueva.'
        : filtrando ? (elegidas.length ? plural(elegidas.length, 'partida', 'partidas') + ' de ' + todas.length + ': ' + que + '.' : 'Ninguna partida: ' + que + '.')
        : plural(todas.length, 'partida.', 'partidas.');
      let hasta = 0; lista.replaceChildren();
      const tanda = () => {
        const trozo = vista.slice(hasta, hasta + 200).map((p, i) => tarjeta(p, hasta + i + 1)); lista.append(...trozo); hasta += trozo.length;
        mas.replaceChildren(hasta < vista.length ? el('button', { type: 'button', text: 'Mostrar más partidas (' + (vista.length - hasta) + ' restantes)', onclick: () => { const primera = hasta; tanda(); const f = lista.children[primera]; if (f) f.firstChild.focus(); } }) : '');
      };
      tanda();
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
        { texto: 'Añadir partidas de un PGN', valor: 'anadir' }, { texto: 'Exportar la base', valor: 'exportar' }],
      [b.nombre, plural(todas.length, 'partida', 'partidas'), fechaCorta(b.creado), tamano(b.bytes)].filter(Boolean).join(' · '));
      if (que == null) return;
      if (que === 'orden') { porFecha[id] = !porFecha[id]; await pintar(); A.decir(porFecha[id] ? 'Ordenadas de la más reciente a la más antigua.' : 'En el orden original de la base.'); }
      else if (MODOS[que]) await listarPor(que);
      else if (que === 'nueva') {
        const orden = todas.reduce((m, p) => Math.max(m, p.orden), 0) + 1, hoy = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
        const pgn = N.escribirPGN(N.nuevoArbol(), { Event: 'Análisis', Date: hoy, White: 'Análisis', Black: '?' }, { mios: true });
        A.ir('juego/' + (await pet((await alm('partidas', 'readwrite')).add(fichaDe(pgn, id, orden)))));
      } else if (que === 'fen') { const nueva = await posicionDesdeFen(id); if (nueva) A.ir('juego/' + nueva); }
      else if (que === 'editor') A.ir('editor/' + id);
      else if (que === 'anadir') {
        const fs = await elegirArchivos(); if (!fs.length) return; nota.textContent = 'Leyendo el archivo…';
        try {
          const n = await importar(id, fs, (k) => { nota.textContent = 'Guardadas ' + k + ' partidas…'; });
          if (b.bytes != null) { b.bytes += fs.reduce((s, f) => s + (f.size || 0), 0); await pet((await alm('nodos', 'readwrite')).put(b)); }
          await pintar(); A.decir('Añadidas ' + n + ' partidas.');
        } catch (e) { nota.textContent = 'No se pudo guardar: ' + (e && e.message ? e.message : e); }
      } else if (que === 'exportar') A.exportar({ titulo: 'Exportar la base', nombre: N.nombreDeArchivo(b.nombre), preparar: async () => ({ hay: {}, generar: () => todas.map((p) => p.pgn.trim()).join('\n\n') + '\n' }) });
    }
    A.poner(form, el('button', { type: 'button', text: 'Opciones de la base', onclick: opciones }), nota, lista, mas);
    await pintar();
  };

  // ---------- Una partida de una base ----------
  R.juego = async function (args, sigue) {
    const id = +args[0], p = await pet((await alm('partidas')).get(id));
    if (!p) { A.reemplazar('bases'); return; }
    const leida = N.leerPGN(p.pgn), arbol = leida.arbol, tags = leida.tags;
    const tituloPartida = tituloDe(p);
    A.arriba = 'base/' + p.base;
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
    A.decir(tituloDe(p, ' contra ') + '. Partida ' + (pos + 1) + ' de ' + vecinas.length + '. ' + (arbol.raiz.coment ? arbol.raiz.coment : 'Posición inicial.'));
    return () => { if (relojGuardar) guardarYa().catch(() => {}); v.destruir(); };
  };

  A.arrancar();
})();

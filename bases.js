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
    return { base, orden, blancas: t.White || '?', negras: t.Black || '?', resultado: t.Result || '*', fecha: t.Date || '', evento: t.Event || '', pgn };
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
    let todas = [];
    function tarjeta(p, pos) {
      return el('li', null, el('button', { type: 'button', class: 'tarjeta', onclick: () => A.ir('juego/' + p.id),
        'aria-label': pos + '. ' + p.blancas + ' contra ' + p.negras + '. ' + (p.resultado === '*' ? 'Sin resultado' : A.resultadoDicho(p.resultado)) + (p.fecha ? '. ' + p.fecha.replace(/\.\?\?/g, '') : '') + (p.evento && p.evento !== '?' ? '. ' + p.evento : '') },
      el('strong', { text: pos + '. ' + p.blancas + ' – ' + p.negras }),
      el('span', { class: 'sub', text: [p.resultado, p.fecha.replace(/\.\?\?/g, ''), p.evento !== '?' ? p.evento : ''].filter(Boolean).join(' · ') })));
    }
    async function pintar() {
      todas = (await partidasDe(id)).sort((x, y) => x.orden - y.orden); if (!sigue()) return;
      const vista = porFecha[id] ? todas.map((p, i) => [p, i]).sort((x, y) => (fechaClave(y[0].fecha) < fechaClave(x[0].fecha) ? -1 : fechaClave(y[0].fecha) > fechaClave(x[0].fecha) ? 1 : x[1] - y[1])).map((x) => x[0]) : todas;
      nota.textContent = todas.length ? todas.length + (todas.length === 1 ? ' partida.' : ' partidas.') : 'La base está vacía. Añade partidas de un PGN o crea una partida nueva.';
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
        const pgn = N.escribirPGN(N.nuevoArbol(), { Event: 'Análisis', Date: hoy, White: 'Análisis', Black: '?' }, { analisis: true });
        A.ir('juego/' + (await pet((await alm('partidas', 'readwrite')).add(fichaDe(pgn, id, orden)))));
      } }),
      el('button', { type: 'button', text: 'Compartir la base', onclick: () => A.compartir({ titulo: 'Compartir la base', sinOpciones: true, nombre: N.nombreDeArchivo(b.nombre), generar: async () => todas.map((p) => p.pgn.trim()).join('\n\n') + '\n' }) })),
    nota, lista, mas);
    await pintar();
  };

  // ---------- Una partida de una base ----------
  R.juego = async function (args, sigue) {
    const id = +args[0], p = await pet((await alm('partidas')).get(id));
    if (!p) { A.reemplazar('bases'); return; }
    const leida = N.leerPGN(p.pgn), arbol = leida.arbol, tags = leida.tags;
    const tituloPartida = p.blancas + ' – ' + p.negras;
    A.titulo(tituloPartida);
    const vecinas = (await pet((await alm('partidas')).index('base').getAll(p.base))).sort((x, y) => x.orden - y.orden).map((x) => x.id), pos = vecinas.indexOf(id);
    if (!sigue()) return;
    let relojGuardar = null;
    const guardarYa = async () => { clearTimeout(relojGuardar); relojGuardar = null; Object.assign(p, fichaDe(N.escribirPGN(arbol, tags, { analisis: true, tiempos: true }), p.base, p.orden)); await pet((await alm('partidas', 'readwrite')).put(p)); };
    const vecina = (d, texto) => el('button', { type: 'button', text: texto, disabled: !vecinas[pos + d], onclick: async () => { if (relojGuardar) await guardarYa(); A.reemplazar('juego/' + vecinas[pos + d]); } });
    const v = A.visor({
      arbol, tags, nodo: arbol.raiz,
      jugadores: { w: { nombre: tags.White, titulo: tags.WhiteTitle, elo: tags.WhiteElo }, b: { nombre: tags.Black, titulo: tags.BlackTitle, elo: tags.BlackElo } },
      relojes(n) { const r = { w: null, b: null, corre: null }; for (let x = n; x.padre && (r.w == null || r.b == null); x = x.padre) if (x.clk != null && r[x.color] == null) r[x.color] = x.clk; return r.w == null && r.b == null ? null : r; },
      alEditar() { clearTimeout(relojGuardar); relojGuardar = setTimeout(() => guardarYa().catch(() => A.decir('No se pudo guardar el cambio.')), 700); },
      compartir() { A.compartir({ titulo: 'Compartir PGN', conAnalisis: true, nombre: N.nombreDeArchivo(tituloPartida), generar: async (op) => N.escribirPGN(arbol, tags, op) }); },
      extras: [vecina(-1, 'Partida anterior'), vecina(1, 'Partida siguiente'),
        el('button', { type: 'button', class: 'peligro', text: 'Borrar la partida', onclick: async () => {
          if (!(await A.confirmar('Borrar la partida', 'Se borra «' + tituloPartida + '» de la base. No se puede deshacer.', 'Borrar'))) return;
          clearTimeout(relojGuardar); relojGuardar = null; await pet((await alm('partidas', 'readwrite')).delete(id)); A.decir('Partida borrada.'); A.reemplazar('base/' + p.base);
        } })],
    });
    const datos = [tags.Event && tags.Event !== '?' ? tags.Event : '', (tags.Date || '').replace(/\.\?\?/g, '').replace(/^\?+$/, ''), tags.Result && tags.Result !== '*' ? tags.Result : ''].filter(Boolean).join(' · ');
    A.poner(datos ? el('p', { class: 'nota', text: datos }) : null,
      leida.errores.length ? el('p', { class: 'nota', role: 'status', text: 'Aviso: el archivo tiene jugadas que no son legales (' + leida.errores.slice(0, 3).join(', ') + '). Se muestra hasta donde la partida es correcta.' }) : null, v.raiz);
    A.decir('Partida ' + (pos + 1) + ' de ' + vecinas.length + '. ' + (arbol.raiz.coment ? arbol.raiz.coment : 'Posición inicial.'));
    return () => { if (relojGuardar) guardarYa().catch(() => {}); v.destruir(); };
  };

  A.arrancar();
})();

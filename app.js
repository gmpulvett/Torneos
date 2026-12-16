// Base de la aplicación: ajustes, avisos para el lector de pantalla, rutas, ventanas y conexión con Lichess.
(function () {
  'use strict';
  const N = window.Nucleo;
  const $ = (s, r) => (r || document).querySelector(s);

  /** Crea un elemento. Los textos entran siempre como texto, nunca como HTML. */
  function el(tag, attrs, ...hijos) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked' || k === 'hidden' || k === 'disabled') e[k] = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const h of hijos.flat()) { if (h == null || h === false) continue; e.append(h.nodeType ? h : document.createTextNode(String(h))); }
    return e;
  }

  // ---------- Ajustes ----------
  const DEFECTO = {
    fonetico: true, leerComentarios: true, cuadroVar: true,
    tablero: 'madera', tamTab: 'max', coords: true, destinos: true, sonido: true, vibracion: true, soloTablero: false, tema: 'oscuro',
    lineas: 2, largoLinea: 6, hash: 16, hilos: 1, flechas: false,
    pais: '', velRepro: 3, lichess: false, verEvals: false,
    compLichess: false, compTiempos: false,
  };
  function leer(clave, defecto) { try { const t = localStorage.getItem(clave); return t ? JSON.parse(t) : defecto; } catch (e) { return defecto; } }
  function guardar(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); return true; } catch (e) { return false; } }
  const TAMANOS = { max: 1, grande: 0.86, mediano: 0.72, pequeno: 0.58 };
  const aj = Object.assign({}, DEFECTO, leer('tv.ajustes', {}));
  // Ajustes de versiones anteriores que ya no existen o han cambiado de valores.
  for (const k of Object.keys(aj)) if (!(k in DEFECTO)) delete aj[k];
  if (!TAMANOS[aj.tamTab]) aj.tamTab = DEFECTO.tamTab;
  if (![1, 2, 3, 5, 8].includes(aj.velRepro)) aj.velRepro = DEFECTO.velRepro;
  if (![1, 2, 3, 4].includes(aj.lineas)) aj.lineas = DEFECTO.lineas;
  if (![16, 32, 64, 128, 256].includes(aj.hash)) aj.hash = DEFECTO.hash;
  if (!(Number.isInteger(aj.hilos) && aj.hilos >= 1 && aj.hilos <= 16)) aj.hilos = DEFECTO.hilos;
  if (![4, 6, 8, 10].includes(aj.largoLinea)) aj.largoLinea = DEFECTO.largoLinea;
  function aplicarAjustes() {
    const r = document.documentElement;
    if (aj.tema === 'claro') r.dataset.tema = 'claro'; else delete r.dataset.tema;
    if (aj.tablero === 'madera') delete r.dataset.tablero; else r.dataset.tablero = aj.tablero;
    r.style.setProperty('--esc', TAMANOS[aj.tamTab]); r.dataset.tam = aj.tamTab;
    const m = $('meta[name="theme-color"]'); if (m) m.content = aj.tema === 'claro' ? '#F4F1EA' : '#0B1020';
    window.Motor.ajustar({ multipv: aj.lineas, hash: aj.hash, hilos: aj.hilos });
  }
  function ponerAjuste(k, v) { aj[k] = v; guardar('tv.ajustes', aj); aplicarAjustes(); }

  // ---------- Avisos ----------
  let relojYa = null, relojCalma = null, vuelta = 0;
  const cortes = $('#avisoYa'), calma = $('#aviso');
  /**
   * Lo dice el lector de pantalla del móvil (VoiceOver o TalkBack), con su propia voz.
   * op.ya: corta lo que el lector esté diciendo (para las jugadas: que nada tape la jugada).
   * op.espera: milisegundos antes de decirlo (para que el golpe de la pieza suene limpio antes de la voz).
   * Cada aviso entra como un elemento nuevo: así el lector lo dice aunque el texto sea el mismo de antes.
   * Son dos caminos separados: un aviso tranquilo nunca quita una jugada que está a punto de decirse; una jugada sí deja atrás el aviso tranquilo pendiente.
   */
  function decir(texto, op) {
    op = op || {};
    const espera = op.espera != null ? op.espera : 80, p = () => el('p', { text: texto + (++vuelta % 2 ? '\u200B' : '') });
    clearTimeout(relojCalma); relojCalma = null;
    if (calma.firstChild) calma.replaceChildren();
    if (op.ya) {
      clearTimeout(relojYa); if (cortes.firstChild) cortes.replaceChildren();
      relojYa = setTimeout(() => { relojYa = null; cortes.replaceChildren(p()); }, espera);
    } else relojCalma = setTimeout(() => { relojCalma = null; calma.replaceChildren(p()); }, espera);
  }
  /** Nombre de una opción con su estado dentro, para que el lector lo diga una sola vez y sin palabras de más. */
  const conMarca = (texto, si) => texto + (si ? ', verificado' : ', no verificado');
  const conEstado = (texto, si) => texto + (si ? ', activado' : ', desactivado');

  // ---------- Ventanas ----------
  const dlg = $('#dlg');
  let alCerrarDlg = null, cierresPropios = 0;
  // El aviso de cierre llega con retraso: los cierres hechos por la app se atienden al momento y aquí solo los del usuario (Escape).
  dlg.addEventListener('close', () => { if (cierresPropios > 0) { cierresPropios--; return; } const f = alCerrarDlg; alCerrarDlg = null; if (f) f(); });
  function cerrarVentana() { if (!dlg.open) return; const f = alCerrarDlg; alCerrarDlg = null; cierresPropios++; dlg.close(); if (f) f(); }
  /** Abre una ventana con título y contenido. Devuelve la función que la cierra. */
  function ventana(titulo, contenido, alCerrar, clase, volver) {
    cerrarVentana();
    alCerrarDlg = alCerrar || null; dlg.className = clase || '';
    dlg.replaceChildren(
      el('div', { class: 'cabDialogo' }, el('h2', { id: 'dlgTitulo', tabindex: '-1', text: titulo }),
        // Una ventana abierta desde un menú no se «cierra»: se vuelve al menú. El botón lo dice y lo enseña.
        volver ? el('button', { type: 'button', class: 'icono conTexto', 'aria-label': volver, onclick: cerrarVentana }, icono('anterior'), el('span', { 'aria-hidden': 'true', text: 'Volver' }))
          : el('button', { type: 'button', class: 'icono', 'aria-label': 'Cerrar', onclick: cerrarVentana }, iconoCerrar())),
      ...[].concat(contenido).flat().filter((x) => x != null && x !== false));
    dlg.showModal(); $('#dlgTitulo').focus();
    return cerrarVentana;
  }
  const TRAZOS = {
    inicio: 'M18 5l-7 7 7 7M7 5v14', anterior: 'M15 5l-7 7 7 7', siguiente: 'M9 5l7 7-7 7', final: 'M6 5l7 7-7 7M17 5v14',
    reproducir: 'M8 5l11 7-11 7z', pausa: 'M8 5v14M16 5v14',
    motor: 'M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M7 6h10a1 1 0 011 1v10a1 1 0 01-1 1H7a1 1 0 01-1-1V7a1 1 0 011-1zM10 10h4v4h-4z',
  };
  /** Dibujo de un botón. Siempre oculto para el lector de pantalla: el botón lleva su nombre aparte. */
  function icono(nombre) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', TRAZOS[nombre]); s.append(p); return s;
  }
  function iconoCerrar() {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M6 6l12 12M18 6L6 18'); s.append(p); return s;
  }
  /** Lista de opciones; se resuelve con el valor elegido o con null si se cierra. */
  function elegir(titulo, opciones, nota) {
    return new Promise((res) => {
      let dado = false;
      const cerrar = ventana(titulo, [nota ? el('p', { class: 'nota', text: nota }) : null,
        el('div', { class: 'columna' }, opciones.filter(Boolean).map((o) => el('button', {
          type: 'button', class: (o.clase || '') + (o.marcada ? ' activo' : ''), text: o.texto, 'aria-label': o.marcada == null ? o.dicho || null : conMarca(o.dicho || o.texto, o.marcada),
          onclick: () => { dado = true; cerrar(); res(o.valor); },
        })))], () => { if (!dado) res(null); });
    });
  }
  function pedirTexto(titulo, etiqueta, inicial, largo, boton) {
    return new Promise((res) => {
      let dado = false;
      const campo = largo ? el('textarea', { id: 'campoTexto' }) : el('input', { id: 'campoTexto', type: 'text', autocomplete: 'off' });
      campo.value = inicial || '';
      const aceptar = () => { dado = true; const v = campo.value.trim(); cerrar(); res(v); };
      const cerrar = ventana(titulo, [el('form', { class: 'columna', onsubmit: (e) => { e.preventDefault(); aceptar(); } },
        el('label', { for: 'campoTexto', text: etiqueta }), campo,
        el('button', { type: 'submit', class: 'destacado', text: boton || 'Guardar' }),
        el('button', { type: 'button', text: 'Cancelar', onclick: () => cerrar() }))], () => { if (!dado) res(null); });
      campo.focus();
    });
  }
  function confirmar(titulo, texto, si) {
    return elegir(titulo, [{ texto: si || 'Sí', valor: true, clase: 'peligro' }, { texto: 'Cancelar', valor: false }], texto).then((v) => !!v);
  }

  // ---------- Archivos ----------
  function descargar(nombre, texto) {
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/x-chess-pgn' }));
    const a = el('a', { href: url, download: nombre }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }
  function archivoCompartible(nombre, texto) {
    if (!navigator.canShare) return null;
    for (const tipo of ['application/x-chess-pgn', 'text/plain']) {
      try { const f = new File([texto], nombre, { type: tipo }); if (navigator.canShare({ files: [f] })) return f; } catch (e) { /* siguiente */ }
    }
    return null;
  }
  /**
   * Exportar o compartir un PGN. cfg: { titulo, nombre, varias, preparar() }.
   * preparar() consigue las partidas y devuelve { hay: { mios, lichess, tiempos }, generar(op) }.
   * Lo normal es que no se pregunte nada y se abra directamente el menú de compartir del teléfono:
   *  - los tiempos del reloj y el análisis de Lichess solo se ofrecen si están activados en Ajustes (vienen desactivados);
   *  - si el usuario ha añadido algo suyo a la partida, se pregunta si la quiere con sus análisis o solo la partida original.
   */
  async function exportar(cfg) {
    const lento = setTimeout(() => ventana(cfg.titulo, [el('p', { role: 'status', text: 'Preparando el archivo…' })]), 500);
    let f;
    try { f = await cfg.preparar(); } catch (e) { clearTimeout(lento); ventana(cfg.titulo, [el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) })]); return; }
    clearTimeout(lento); cerrarVentana();
    const hay = f.hay || {}, op = { mios: false, lichess: false, tiempos: false };
    if (hay.mios) {
      const r = await elegir(cfg.titulo, [{ texto: 'Con mis análisis', valor: 1 }, { texto: cfg.varias ? 'Solo las partidas originales' : 'Solo la partida original', valor: 0 }]);
      if (r == null) return; op.mios = !!r;
    }
    if (hay.lichess && aj.compLichess) {
      const r = await elegir('Análisis de Lichess', [{ texto: 'Con el análisis de Lichess', valor: 1 }, { texto: 'Sin el análisis de Lichess', valor: 0 }]);
      if (r == null) return; op.lichess = !!r;
    }
    if (hay.tiempos && aj.compTiempos) {
      const r = await elegir('Tiempos del reloj', [{ texto: 'Con los tiempos del reloj', valor: 1 }, { texto: 'Sin los tiempos del reloj', valor: 0 }]);
      if (r == null) return; op.tiempos = !!r;
    }
    let texto;
    try { texto = f.generar(op); } catch (e) { ventana(cfg.titulo, [el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) })]); return; }
    const archivo = archivoCompartible(cfg.nombre, texto);
    if (archivo) {
      // Directo al menú de compartir del teléfono. Si el teléfono exige un toque más (pasa cuando hubo que esperar a Lichess), queda un solo botón.
      try { await navigator.share({ files: [archivo], title: cfg.nombre }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
      const cerrar = ventana(cfg.titulo, [el('p', { class: 'nota', text: 'Archivo listo: ' + cfg.nombre }),
        el('div', { class: 'columna' }, el('button', { type: 'button', class: 'destacado', text: 'Compartir', onclick: () => { navigator.share({ files: [archivo], title: cfg.nombre }).then(cerrar, () => {}); } }))]);
      return;
    }
    // Sin menú de compartir (un ordenador): el archivo se descarga o se copia.
    const cerrar = ventana(cfg.titulo, [el('p', { class: 'nota', text: 'Archivo listo: ' + cfg.nombre }), el('div', { class: 'columna' },
      el('button', { type: 'button', class: 'destacado', text: 'Descargar el archivo', onclick: () => { descargar(cfg.nombre, texto); cerrar(); decir('Descarga iniciada.'); } }),
      el('button', { type: 'button', text: 'Copiar el texto', onclick: () => { navigator.clipboard.writeText(texto).then(() => { cerrar(); decir('Copiado.'); }, () => decir('No se pudo copiar.')); } }))]);
  }

  // ---------- Lichess ----------
  class ErrorDeDatos extends Error { constructor(tipo) { super(tipo); this.tipo = tipo; } }
  let esperaHasta = 0;
  async function pedir(ruta, tipo) {
    if (Date.now() < esperaHasta) throw new ErrorDeDatos('espera');
    let r;
    try { r = await fetch('https://lichess.org' + ruta, { headers: { Accept: tipo === 'json' ? 'application/json' : 'application/x-chess-pgn' } }); }
    catch (e) { throw new ErrorDeDatos('red'); }
    if (r.status === 429) { esperaHasta = Date.now() + 61000; throw new ErrorDeDatos('espera'); }
    if (r.status === 404) throw new ErrorDeDatos('noExiste');
    if (!r.ok) throw new ErrorDeDatos('servidor');
    return tipo === 'json' ? r.json() : r.text();
  }
  /**
   * Lo mismo, pero si se ha pedido hace menos de «ms» se da lo que ya se tenía, sin esperar a la red.
   * Es lo que hace que volver de una partida a su torneo, o entrar en un torneo recién visto, sea inmediato.
   */
  const recientes = new Map();
  function pedirReciente(ruta, tipo, ms) {
    const r = recientes.get(ruta);
    if (r && Date.now() - r.hora < ms) return r.promesa;
    const promesa = pedir(ruta, tipo); recientes.set(ruta, { hora: Date.now(), promesa });
    promesa.catch(() => { if (recientes.get(ruta) && recientes.get(ruta).promesa === promesa) recientes.delete(ruta); });
    if (recientes.size > 40) recientes.delete(recientes.keys().next().value);
    return promesa;
  }
  function tieneReciente(ruta, ms) { const r = recientes.get(ruta); return !!r && Date.now() - r.hora < ms; }
  /** Guarda como recién pedido algo que acaba de llegar por otro camino (la actualización periódica). */
  function anotarReciente(ruta, dato) { recientes.set(ruta, { hora: Date.now(), promesa: Promise.resolve(dato) }); }
  function mensajeDeError(e) {
    const t = e && e.tipo;
    if (t === 'red') return 'No hay conexión con Lichess. Revisa tu conexión a internet.';
    if (t === 'espera') return 'Lichess pide esperar un minuto antes de seguir pidiendo datos.';
    if (t === 'noExiste') return 'Lichess ya no tiene esta retransmisión.';
    if (t === 'servidor') return 'Lichess no responde bien ahora mismo. Prueba dentro de un momento.';
    return 'Ha ocurrido un fallo inesperado: ' + (e && e.message ? e.message : e);
  }

  // ---------- Rutas ----------
  const rutas = {}, pila = [];
  // sentido: 1, se avanza a una pantalla nueva; 0, se sustituye la actual; -1, se vuelve atrás. Lo fija quien navega; si no lo fija nadie (gesto de atrás del teléfono), se mira la pila.
  let turno = 0, salir = null, sentido = null, sentidoHora = 0;
  function fijarSentido(v) { sentido = v; sentidoHora = Date.now(); }
  const vista = $('#vista'), h1 = $('#titulo'), btnAtras = $('#btnAtras'), btnLeer = $('#btnLeer'), btnPartida = $('#btnPartida'), menu = $('#menu');
  const btnPAnt = $('#bPartidaAnt'), btnPSig = $('#bPartidaSig');
  /** corto: lo que cabe en la barra de arriba cuando el título entero no cabe. */
  function titulo(t, corto) { h1.textContent = corto || t; document.title = t + ' · Direct Chess'; }
  /** Pone el contenido de la pantalla (se saltan los huecos). */
  function poner(...hs) { vista.replaceChildren(...hs.flat().filter((x) => x != null && x !== false)); }
  /** Los nombres de ronda de Lichess vienen en inglés. */
  function nombreRonda(n) { return String(n || '').replace(/^Round\b/i, 'Ronda').replace(/^Game\b/i, 'Partida').replace(/^Day\b/i, 'Día').replace(/^Final\b/i, 'Final').replace(/^Quarter-?finals?\b/i, 'Cuartos de final').replace(/^Semi-?finals?\b/i, 'Semifinal').replace(/^Tie-?breaks?\b/i, 'Desempate'); }
  function cargando(t) { vista.replaceChildren(el('p', { class: 'nota', text: t || 'Cargando…' })); }
  function ir(ruta) { fijarSentido(1); location.hash = '#/' + ruta; }
  /** Cambia de pantalla sin dejar la anterior en el historial (para cambiar de ronda o de partida). */
  function reemplazar(ruta) { if (location.hash.replace(/^#\/?/, '') === ruta) return; fijarSentido(0); location.replace('#/' + ruta); }

  async function navegar() {
    const hash = location.hash.replace(/^#\/?/, '');
    // Un sentido fijado hace más de un segundo ya no vale: aquella navegación no llegó a ocurrir.
    const sen = Date.now() - sentidoHora < 1000 ? sentido : null; sentido = null;
    if (sen === 0 && pila.length) pila[pila.length - 1] = hash;
    else if (sen === 1) { if (pila[pila.length - 1] !== hash) pila.push(hash); }
    else if (sen === -1) { if (pila.length > 1) pila.pop(); pila[pila.length - 1] = hash; }
    else if (pila.length > 1 && pila[pila.length - 2] === hash) pila.pop();
    else if (pila[pila.length - 1] !== hash) pila.push(hash);
    App.arriba = null;
    const partes = hash.split('/').map(decodeURIComponent), nombre = partes[0] || 'inicio';
    const ruta = rutas[nombre] || rutas.inicio, t = ++turno, sigue = () => t === turno;
    if (salir) { try { salir(); } catch (e) { /* nada */ } salir = null; }
    if (menu.open) menu.close(); cerrarVentana();
    btnLeer.hidden = true; btnLeer.onclick = null; btnPartida.hidden = true; btnPartida.onclick = null; btnAtras.hidden = nombre === 'inicio';
    btnPAnt.hidden = true; btnPAnt.onclick = null; btnPSig.hidden = true; btnPSig.onclick = null;
    for (const a of menu.querySelectorAll('nav a')) a.classList.toggle('aqui', a.getAttribute('href') === '#/' + (nombre === 'inicio' ? '' : nombre));
    vista.replaceChildren(); window.scrollTo(0, 0);
    // El lector se queda sin sitio cuando desaparece lo que tenía delante: se le lleva ya al título, sin esperar a que lleguen los datos.
    if (!menuTras) h1.focus({ preventScroll: true });
    try {
      const s = await ruta(partes.slice(1), sigue);
      if (sigue()) salir = typeof s === 'function' ? s : null; else if (typeof s === 'function') s();
    } catch (e) {
      if (!sigue()) return;
      vista.replaceChildren(el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) }),
        el('button', { type: 'button', text: 'Reintentar', onclick: navegar }));
    }
    if (!sigue()) return;
    // Al volver de una sección del menú se cae otra vez en el menú, sobre esa misma sección.
    if (menuTras) { const k = menuTras; menuTras = null; abrirMenu(k); return; }
    const sel = App.focoSel, f = App.foco || (sel && document.querySelector(sel)); App.foco = null; App.focoSel = null;
    if (f && f.isConnected) f.focus({ preventScroll: true }); else if (document.activeElement !== h1) h1.focus({ preventScroll: true });
  }
  // Las secciones que se abren desde el menú principal: su botón Volver devuelve al menú.
  const DEL_MENU = ['bases', 'analisis', 'reloj', 'crono', 'clases', 'ajustes', 'ayuda', 'novedades', 'acerca'];
  let menuTras = null;
  function abrirMenu(seccion) {
    if (!menu.open) menu.showModal();
    const a = seccion != null && menu.querySelector('nav a[href="#/' + seccion + '"]');
    (a || $('#menuTitulo')).focus();
  }
  /**
   * La pantalla de la que cuelga esta: adonde lleva «Volver» cuando no hay pantalla anterior en la pila. Pasa cuando el teléfono ha vuelto a cargar la aplicación
   * por su cuenta (lo hace al tenerla un rato en segundo plano) o se ha abierto directamente por una partida. Cada pantalla puede decirlo (App.arriba); si no, se deduce de la ruta.
   */
  function pantallaDeArriba(aqui) {
    if (App.arriba != null) return App.arriba;
    const p = aqui.split('/');
    if ((p[0] === 'ajustes' || p[0] === 'ayuda' || p[0] === 'bases') && p.length > 1) return p.slice(0, -1).join('/');
    if (p[0] === 'base' || p[0] === 'juego') return 'bases';
    return '';
  }
  btnAtras.addEventListener('click', () => {
    const aqui = location.hash.replace(/^#\/?/, '');
    if (DEL_MENU.includes(aqui)) menuTras = aqui;
    if (pila.length > 1) { fijarSentido(-1); history.back(); } else reemplazar(pantallaDeArriba(aqui));
  });
  $('#btnMenu').addEventListener('click', () => abrirMenu(null));
  menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('[data-cerrar]')) menu.close(); else if (e.target.closest('a')) { fijarSentido(1); menu.close(); } });
  // El sonido solo puede arrancar dentro de un toque. Con VoiceOver el doble toque llega como «click», así que se escuchan todos.
  for (const tipo of ['click', 'touchend', 'pointerup', 'keydown']) document.addEventListener(tipo, () => window.Sonido.despertar(), { capture: true, passive: true });

  function medirBarra() { const b = $('header.barra'); if (b) document.documentElement.style.setProperty('--altoBarra', b.offsetHeight + 'px'); }
  function arrancar() {
    aplicarAjustes(); medirBarra(); window.addEventListener('resize', medirBarra);
    window.addEventListener('hashchange', navegar);
    navegar();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      const sw = navigator.serviceWorker, alAbrir = Date.now();
      sw.register('sw.js').catch(() => {});
      // El motor de varios hilos necesita que la página llegue servida por sw.js (él le pone el «aislamiento»). La primera vez que se abre la aplicación, o al llegar
      // una versión nueva de sw.js, la página ya estaba cargada sin él: se vuelve a cargar sola, una única vez y solo en los primeros segundos, para no cortar nada a medias.
      sw.addEventListener('controllerchange', () => {
        if (window.crossOriginIsolated !== false || Date.now() - alAbrir > 12000) return;
        try { if (sessionStorage.getItem('dc.aislar')) return; sessionStorage.setItem('dc.aislar', '1'); } catch (e) { return; }
        location.reload();
      });
    }
  }

  // ---------- Utilidades de texto ----------
  const fFecha = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });
  const fHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
  function fechaYHora(ms) { const d = new Date(ms); return fFecha.format(d) + ', ' + fHora.format(d); }
  function soloFecha(ms) { return fFecha.format(new Date(ms)); }
  function resultadoDicho(r) { return r === '1-0' ? 'ganan las blancas' : r === '0-1' ? 'ganan las negras' : r === '½-½' || r === '1/2-1/2' ? 'tablas' : 'en juego'; }
  function reloj(seg) {
    if (seg == null) return '';
    seg = Math.max(0, Math.floor(seg)); const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  function relojDicho(seg) {
    seg = Math.max(0, Math.floor(seg)); const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60, p = [];
    if (h) p.push(h + (h === 1 ? ' hora' : ' horas')); if (m) p.push(m + (m === 1 ? ' minuto' : ' minutos')); if (s || !p.length) p.push(s + (s === 1 ? ' segundo' : ' segundos'));
    return p.join(' ');
  }

  // Títulos y países, dichos con todas sus letras: «FM» y «ESP» sueltos no se entienden al oírlos.
  const TITULOS = { GM: 'gran maestro', IM: 'maestro internacional', FM: 'maestro FIDE', CM: 'candidato a maestro', NM: 'maestro nacional',
    WGM: 'gran maestra', WIM: 'maestra internacional', WFM: 'maestra FIDE', WCM: 'candidata a maestra', WNM: 'maestra nacional', BOT: 'programa' };
  const FEDERACIONES = { ALB: 'Albania', ALG: 'Argelia', AND: 'Andorra', ARG: 'Argentina', ARM: 'Armenia', AUS: 'Australia', AUT: 'Austria', AZE: 'Azerbaiyán', BAN: 'Bangladés', BEL: 'Bélgica',
    BIH: 'Bosnia y Herzegovina', BLR: 'Bielorrusia', BOL: 'Bolivia', BRA: 'Brasil', BUL: 'Bulgaria', CAN: 'Canadá', CHI: 'Chile', CHN: 'China', COL: 'Colombia', CRC: 'Costa Rica', CRO: 'Croacia',
    CUB: 'Cuba', CZE: 'República Checa', DEN: 'Dinamarca', DOM: 'República Dominicana', ECU: 'Ecuador', EGY: 'Egipto', ENG: 'Inglaterra', ESA: 'El Salvador', ESP: 'España', EST: 'Estonia',
    FID: 'FIDE', FIN: 'Finlandia', FRA: 'Francia', GEO: 'Georgia', GER: 'Alemania', GRE: 'Grecia', GUA: 'Guatemala', HON: 'Honduras', HUN: 'Hungría', INA: 'Indonesia', IND: 'India',
    IRI: 'Irán', IRL: 'Irlanda', ISL: 'Islandia', ISR: 'Israel', ITA: 'Italia', JPN: 'Japón', KAZ: 'Kazajistán', KOR: 'Corea del Sur', LAT: 'Letonia', LTU: 'Lituania', LUX: 'Luxemburgo',
    MAR: 'Marruecos', MDA: 'Moldavia', MEX: 'México', MGL: 'Mongolia', MNE: 'Montenegro', NCA: 'Nicaragua', NED: 'Países Bajos', NOR: 'Noruega', NZL: 'Nueva Zelanda', PAN: 'Panamá',
    PAR: 'Paraguay', PER: 'Perú', PHI: 'Filipinas', POL: 'Polonia', POR: 'Portugal', PUR: 'Puerto Rico', ROU: 'Rumanía', RSA: 'Sudáfrica', RUS: 'Rusia', SCO: 'Escocia', SGP: 'Singapur',
    SLO: 'Eslovenia', SRB: 'Serbia', SUI: 'Suiza', SVK: 'Eslovaquia', SWE: 'Suecia', TUR: 'Turquía', UAE: 'Emiratos Árabes Unidos', UKR: 'Ucrania', URU: 'Uruguay', USA: 'Estados Unidos',
    UZB: 'Uzbekistán', VEN: 'Venezuela', VIE: 'Vietnam', WLS: 'Gales' };
  const tituloDicho = (t) => TITULOS[String(t || '').toUpperCase()] || (t ? String(t).split('').join(' ') : '');
  const paisDicho = (f) => FEDERACIONES[String(f || '').toUpperCase()] || (f ? String(f).split('').join(' ') : '');

  const App = window.App = {
    foco: null, focoSel: null, arriba: null, tituloDicho, paisDicho,
    N, $, el, icono, aj, DEFECTO, ponerAjuste, conMarca, conEstado, leer, guardar, decir, ventana, cerrarVentana, elegir, pedirTexto, confirmar, exportar, descargar,
    vibrar() { if (aj.vibracion) window.Sonido.vibrar(); },
    pedir, pedirReciente, tieneReciente, anotarReciente, mensajeDeError, ErrorDeDatos, rutas, titulo, poner, nombreRonda, cargando, ir, reemplazar, arrancar, vista, btnLeer, btnPartida, btnPAnt, btnPSig,
    fechaYHora, soloFecha, resultadoDicho, reloj, relojDicho,
  };
})();

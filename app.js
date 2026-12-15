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
    fonetico: true, leerComentarios: true,
    tablero: 'madera', tamTab: 'max', coords: true, sonido: true, vibracion: true, soloTablero: false, tema: 'oscuro',
    lineas: 2, largoLinea: 6, hash: 16, flechas: false,
    pais: '', velRepro: 3, lichess: false, verEvals: false,
    compPreguntar: true, compAnalisis: false, compLichess: false, compTiempos: false,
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
  if (![16, 32, 64].includes(aj.hash)) aj.hash = DEFECTO.hash;
  if (![4, 6, 8, 10].includes(aj.largoLinea)) aj.largoLinea = DEFECTO.largoLinea;
  function aplicarAjustes() {
    const r = document.documentElement;
    if (aj.tema === 'claro') r.dataset.tema = 'claro'; else delete r.dataset.tema;
    if (aj.tablero === 'madera') delete r.dataset.tablero; else r.dataset.tablero = aj.tablero;
    r.style.setProperty('--esc', TAMANOS[aj.tamTab]); r.dataset.tam = aj.tamTab;
    const m = $('meta[name="theme-color"]'); if (m) m.content = aj.tema === 'claro' ? '#F4F1EA' : '#0B1020';
    window.Motor.ajustar({ multipv: aj.lineas, hash: aj.hash });
  }
  function ponerAjuste(k, v) { aj[k] = v; guardar('tv.ajustes', aj); aplicarAjustes(); }

  // ---------- Avisos ----------
  let relojAviso = null;
  /** Lo dice el lector de pantalla del móvil (VoiceOver o TalkBack), con su propia voz. */
  function decir(texto) {
    const a = $('#aviso'); a.textContent = ''; clearTimeout(relojAviso);
    relojAviso = setTimeout(() => { a.textContent = texto; }, 80);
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
  function ventana(titulo, contenido, alCerrar, clase) {
    cerrarVentana();
    alCerrarDlg = alCerrar || null; dlg.className = clase || '';
    dlg.replaceChildren(
      el('div', { class: 'cabDialogo' }, el('h2', { id: 'dlgTitulo', tabindex: '-1', text: titulo }),
        el('button', { type: 'button', class: 'icono', 'aria-label': 'Cerrar', onclick: cerrarVentana }, iconoCerrar())),
      ...[].concat(contenido));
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
          type: 'button', class: (o.clase || '') + (o.marcada ? ' activo' : ''), text: o.texto, 'aria-label': o.marcada == null ? null : conMarca(o.dicho || o.texto, o.marcada),
          onclick: () => { dado = true; cerrar(); res(o.valor); },
        })))], () => { if (!dado) res(null); });
    });
  }
  function pedirTexto(titulo, etiqueta, inicial, largo) {
    return new Promise((res) => {
      let dado = false;
      const campo = largo ? el('textarea', { id: 'campoTexto' }) : el('input', { id: 'campoTexto', type: 'text', autocomplete: 'off' });
      campo.value = inicial || '';
      const aceptar = () => { dado = true; const v = campo.value.trim(); cerrar(); res(v); };
      const cerrar = ventana(titulo, [el('form', { class: 'columna', onsubmit: (e) => { e.preventDefault(); aceptar(); } },
        el('label', { for: 'campoTexto', text: etiqueta }), campo,
        el('button', { type: 'submit', class: 'destacado', text: 'Guardar' }),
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
   * Solo se pregunta por lo que de verdad hay: si no hay nada que elegir, el archivo sale directo.
   */
  async function exportar(cfg) {
    ventana(cfg.titulo, [el('p', { text: 'Preparando el archivo…' })]);
    let f;
    try { f = await cfg.preparar(); } catch (e) { ventana(cfg.titulo, [el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) })]); return; }
    const hay = f.hay || {}, op = { mios: !!hay.mios && aj.compAnalisis, lichess: !!hay.lichess && aj.compLichess, tiempos: !!hay.tiempos && aj.compTiempos };
    if (aj.compPreguntar) {
      if (hay.mios || hay.lichess) {
        const r = await elegir('¿Qué análisis incluir?', [
          hay.lichess ? { texto: 'Con el análisis de Lichess', valor: 'l' } : null,
          hay.mios ? { texto: hay.lichess ? 'Solo con mis análisis' : 'Con mis análisis', valor: 'm' } : null,
          hay.mios && hay.lichess ? { texto: 'Con mis análisis y el de Lichess', valor: 'ml' } : null,
          { texto: cfg.varias ? 'Solo las partidas, sin análisis' : 'Solo la partida, sin análisis', valor: '' }]);
        if (r == null) return;
        op.mios = r.includes('m'); op.lichess = r.includes('l');
      }
      if (hay.tiempos) {
        const r = await elegir('Tiempos del reloj', [{ texto: 'Con los tiempos del reloj', valor: 1 }, { texto: 'Sin los tiempos del reloj', valor: 0 }]);
        if (r == null) return;
        op.tiempos = !!r;
      }
    }
    let texto;
    try { texto = f.generar(op); } catch (e) { ventana(cfg.titulo, [el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) })]); return; }
    const archivo = archivoCompartible(cfg.nombre, texto);
    const cerrar = ventana(cfg.titulo, [el('p', { class: 'nota', text: 'Archivo listo: ' + cfg.nombre }), el('div', { class: 'columna' },
      archivo ? el('button', { type: 'button', class: 'destacado', text: 'Compartir', onclick: () => { navigator.share({ files: [archivo], title: cfg.nombre }).then(cerrar, () => {}); } }) : null,
      el('button', { type: 'button', class: archivo ? '' : 'destacado', text: 'Descargar el archivo', onclick: () => { descargar(cfg.nombre, texto); cerrar(); decir('Descarga iniciada.'); } }),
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
  let turno = 0, salir = null;
  const vista = $('#vista'), h1 = $('#titulo'), btnAtras = $('#btnAtras'), btnLeer = $('#btnLeer'), btnPartida = $('#btnPartida'), menu = $('#menu');
  function titulo(t) { h1.textContent = t; document.title = t + ' · Torneos en vivo'; }
  /** Pone el contenido de la pantalla (se saltan los huecos). */
  function poner(...hs) { vista.replaceChildren(...hs.flat().filter((x) => x != null && x !== false)); }
  /** Los nombres de ronda de Lichess vienen en inglés. */
  function nombreRonda(n) { return String(n || '').replace(/^Round\b/i, 'Ronda').replace(/^Game\b/i, 'Partida').replace(/^Day\b/i, 'Día').replace(/^Final\b/i, 'Final').replace(/^Quarter-?finals?\b/i, 'Cuartos de final').replace(/^Semi-?finals?\b/i, 'Semifinal').replace(/^Tie-?breaks?\b/i, 'Desempate'); }
  function cargando(t) { vista.replaceChildren(el('p', { class: 'nota', text: t || 'Cargando…' })); }
  function ir(ruta) { location.hash = '#/' + ruta; }
  /** Cambia de pantalla sin dejar la anterior en el historial (para cambiar de ronda o de partida). */
  function reemplazar(ruta) { if (pila.length) pila.pop(); location.replace('#/' + ruta); }

  async function navegar() {
    const hash = location.hash.replace(/^#\/?/, '');
    if (pila.length > 1 && pila[pila.length - 2] === hash) pila.pop(); else if (pila[pila.length - 1] !== hash) pila.push(hash);
    const partes = hash.split('/').map(decodeURIComponent), nombre = partes[0] || 'inicio';
    const ruta = rutas[nombre] || rutas.inicio, t = ++turno, sigue = () => t === turno;
    if (salir) { try { salir(); } catch (e) { /* nada */ } salir = null; }
    if (menu.open) menu.close(); cerrarVentana();
    btnLeer.hidden = true; btnLeer.onclick = null; btnPartida.hidden = true; btnPartida.onclick = null; btnAtras.hidden = nombre === 'inicio';
    for (const a of menu.querySelectorAll('nav a')) a.classList.toggle('aqui', a.getAttribute('href') === '#/' + (nombre === 'inicio' ? '' : nombre));
    vista.replaceChildren(); window.scrollTo(0, 0);
    try {
      const s = await ruta(partes.slice(1), sigue);
      if (sigue()) salir = typeof s === 'function' ? s : null; else if (typeof s === 'function') s();
    } catch (e) {
      if (!sigue()) return;
      vista.replaceChildren(el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) }),
        el('button', { type: 'button', text: 'Reintentar', onclick: navegar }));
    }
    if (sigue()) { const f = App.foco; App.foco = null; if (f && f.isConnected) f.focus(); else h1.focus({ preventScroll: true }); }
  }
  btnAtras.addEventListener('click', () => { if (pila.length > 1) history.back(); else ir(''); });
  $('#btnMenu').addEventListener('click', () => { menu.showModal(); $('#menuTitulo').focus(); });
  menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('[data-cerrar]')) menu.close(); else if (e.target.closest('a')) menu.close(); });
  // El sonido solo puede arrancar dentro de un toque. Con VoiceOver el doble toque llega como «click», así que se escuchan todos.
  for (const tipo of ['click', 'touchend', 'pointerup', 'keydown']) document.addEventListener(tipo, () => window.Sonido.despertar(), { capture: true, passive: true });

  function arrancar() {
    aplicarAjustes();
    window.addEventListener('hashchange', navegar);
    navegar();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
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

  const App = window.App = {
    foco: null,
    N, $, el, icono, aj, DEFECTO, ponerAjuste, conMarca, conEstado, leer, guardar, decir, ventana, cerrarVentana, elegir, pedirTexto, confirmar, exportar, descargar,
    vibrar() { if (aj.vibracion) window.Sonido.vibrar(); },
    pedir, mensajeDeError, ErrorDeDatos, rutas, titulo, poner, nombreRonda, cargando, ir, reemplazar, arrancar, vista, btnLeer, btnPartida,
    fechaYHora, soloFecha, resultadoDicho, reloj, relojDicho,
  };
})();

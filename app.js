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

  // ---------- Informe de rapidez ----------
  // Apunta, solo en este dispositivo, lo que pasa en el primer minuto: qué se pulsa, cuánto tarda y si el teléfono se queda parado. Se comparte a mano desde Información.
  const diario = [], apuntar = (t) => { if (diario.length >= 300) diario.splice(40, 60); diario.push(Math.round(performance.now()) + ' ms: ' + t); };
  let seguirMidiendo = () => {};
  (function () {
    let antes = performance.now(), hasta = antes + 60000;
    const latir = () => {
      const t = performance.now(); if (t - antes > 170) apuntar('parada de ' + Math.round(t - antes - 50) + ' ms');
      antes = t; if (t < hasta) setTimeout(latir, 50);
    };
    setTimeout(latir, 50);
    // Cada pantalla nueva se mide también durante su primer medio minuto.
    seguirMidiendo = () => { const t = performance.now(), dormido = t > hasta; hasta = Math.max(hasta, t + 30000); if (dormido) { antes = t; latir(); } };
    document.addEventListener('visibilitychange', () => {
      apuntar(document.hidden ? 'aplicación oculta' : 'aplicación a la vista');
      if (!document.hidden) { const dormido = performance.now() > hasta; antes = performance.now(); hasta = antes + 60000; if (dormido) latir(); }
    });
    const quien = (e) => { const b = e.target.closest && e.target.closest('button, a'); return b ? (b.id || b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30) : e.target.id || e.target.nodeName; };
    document.addEventListener('pointerdown', (e) => apuntar('dedo en ' + quien(e)), { capture: true, passive: true });
    document.addEventListener('click', (e) => {
      const t = performance.now(), q = quien(e); apuntar('pulsado ' + q + (t - e.timeStamp > 60 ? ', atendido con ' + Math.round(t - e.timeStamp) + ' ms de retraso' : ''));
      requestAnimationFrame(() => setTimeout(() => apuntar('pantalla lista tras ' + q + ': ' + Math.round(performance.now() - t) + ' ms'), 0));
    }, true);
    document.addEventListener('focusin', (e) => apuntar('foco en ' + (e.target.id || (e.target.textContent || '').trim().slice(0, 25))));
  })();
  function informe() {
    const n = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    return ['Informe de fallos de Ajedrez en vivo, versión ' + ((/v=(\d+)/.exec((document.querySelector('script[src*="app.js"]') || {}).src) || [])[1] || '?'), navigator.userAgent,
      'Arranque: ' + (n ? n.type + ', página ' + Math.round(n.responseEnd) + ' ms, cargada ' + Math.round(n.loadEventEnd) + ' ms' : '?') + '. Aislada: ' + (window.crossOriginIsolated === true) + '. Sonido: ' + (navigator.audioSession ? navigator.audioSession.type : 'sin sesión')].concat(diario).join('\n');
  }

  // ---------- Ajustes ----------
  const DEFECTO = {
    // tema: quien abre la aplicación por primera vez la ve en claro (Daniel, 23/12/2026). A quien ya la tenía, el guion de la cabecera de index.html le deja apuntado lo suyo.
    fonetico: true, leerComentarios: true, cuadroVar: true,
    tablero: 'madera', tamTab: 'max', coords: true, destinos: true, sonido: true, sonarEnSilencio: true, vibracion: true, soloTablero: false, tema: 'claro',
    lineas: 2, largoLinea: 6, hash: 16, hilos: 1, flechas: false,
    pais: '', velRepro: 3, lichess: false, verEvals: false,
    compLichess: false, compTiempos: false, portaDias: 30, portaMax: 100, alInstante: 'auto',
    // Solo Android: quién dice las jugadas y los avisos ('lector' = TalkBack; 'telefono' = la voz del propio teléfono) y a qué velocidad habla esa voz.
    vozAndroid: 'lector', velVoz: 1.2, mudosAndroid: true,
    // Reproducción automática: la voz del teléfono que dice jugadas y comentarios ('' = la que traiga el teléfono para el español) y su velocidad. iPhone y Android.
    vozRepro: '', velRepVoz: 1,
    // Si ya se eligieron voz y velocidad de la reproducción (se pide una sola vez, la primera vez que se reproduce una partida con comentarios).
    vozReproElegida: false,
    // Problemas: al resolver uno se pasa solo al siguiente.
    probAuto: true,
    // Contador anónimo de uso. Desde la V91 no hay interruptor (Daniel, 24/12/2026); quien lo apagó antes sigue sin contarse.
    contarUso: true,
    // Cuándo se cambió un ajuste por última vez (milisegundos): dice si la copia de seguridad de los ajustes es más nueva que lo guardado (V101).
    rev: 0,
  };
  function leer(clave, defecto) { try { const t = localStorage.getItem(clave); return t ? JSON.parse(t) : defecto; } catch (e) { return defecto; } }
  function guardar(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); return true; } catch (e) { return false; } }
  const TAMANOS = { max: 1, grande: 0.86, mediano: 0.72, pequeno: 0.58 };
  const guardados = leer('tv.ajustes', null) || {};
  const aj = Object.assign({}, DEFECTO, guardados);
  // Ajustes de versiones anteriores que ya no existen o han cambiado de valores.
  for (const k of Object.keys(aj)) if (!(k in DEFECTO)) delete aj[k];
  if (!TAMANOS[aj.tamTab]) aj.tamTab = DEFECTO.tamTab;
  if (![1, 2, 3, 5, 8].includes(aj.velRepro)) aj.velRepro = DEFECTO.velRepro;
  if (![1, 2, 3, 4].includes(aj.lineas)) aj.lineas = DEFECTO.lineas;
  if (![16, 32, 64, 128, 256].includes(aj.hash)) aj.hash = DEFECTO.hash;
  if (!(Number.isInteger(aj.hilos) && aj.hilos >= 1 && aj.hilos <= 16)) aj.hilos = DEFECTO.hilos;
  if (![7, 30, 90, 0].includes(aj.portaDias)) aj.portaDias = DEFECTO.portaDias;
  if (![50, 100, 300].includes(aj.portaMax)) aj.portaMax = DEFECTO.portaMax;
  if (![4, 6, 8, 10].includes(aj.largoLinea)) aj.largoLinea = DEFECTO.largoLinea;
  if (!['lector', 'telefono'].includes(aj.vozAndroid)) aj.vozAndroid = DEFECTO.vozAndroid;
  if (![0.8, 1, 1.2, 1.5, 1.8, 2.2, 2.6, 3].includes(aj.velVoz)) aj.velVoz = DEFECTO.velVoz;
  if (![0.7, 0.85, 1, 1.2, 1.4, 1.6, 1.8, 2].includes(aj.velRepVoz)) aj.velRepVoz = DEFECTO.velRepVoz;
  if (typeof aj.vozRepro !== 'string') aj.vozRepro = DEFECTO.vozRepro;
  // ---------- Voces del teléfono (para la reproducción automática) ----------
  // La lista llega tarde en algunos teléfonos: se pide al arrancar y se vuelve a mirar cuando avisa de que ha cambiado.
  // No se pregunta nada a la voz del teléfono al abrir la aplicación (Daniel, 20/12/2026: desde la V45, que lo hacía al arrancar, VoiceOver se cortaba al leer la posición):
  // solo cuando de verdad hace falta (reproducir una partida con comentarios, Ajustes de lectura, probar la voz).
  let voces = [], escuchando = false;
  function mirarVoces() {
    try {
      voces = window.speechSynthesis.getVoices() || [];
      if (!escuchando) { escuchando = true; window.speechSynthesis.addEventListener('voiceschanged', () => { try { voces = window.speechSynthesis.getVoices() || []; } catch (e) { /* nada */ } }); }
    } catch (e) { voces = []; }
  }
  /** Las voces en español del teléfono, sin repetidas, por nombre. */
  function vocesEnEspanol() {
    if (!voces.length && 'speechSynthesis' in window) mirarVoces();
    const vistas = new Set();
    return voces.filter((v) => /^es([-_]|$)/i.test(v.lang) && !vistas.has(v.voiceURI) && vistas.add(v.voiceURI)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }
  const REGIONES = { ES: 'España', MX: 'México', US: 'Estados Unidos', AR: 'Argentina', CO: 'Colombia', CL: 'Chile', VE: 'Venezuela', PE: 'Perú', '419': 'Latinoamérica' };
  const nombreRegion = (lang) => { const r = String(lang || '').split(/[-_]/)[1]; return r && REGIONES[r.toUpperCase()] ? ' (' + REGIONES[r.toUpperCase()] + ')' : ''; };
  /** Las opciones de voz y de velocidad de la reproducción, para Ajustes y para la primera vez. */
  const opsVozRepro = () => [['', 'La del teléfono']].concat(vocesEnEspanol().map((v) => [v.voiceURI, v.name + nombreRegion(v.lang)]));
  const OPS_VEL_REPRO = [[0.7, 'Muy lenta'], [0.85, 'Lenta'], [1, 'Normal'], [1.2, 'Algo rápida'], [1.4, 'Rápida'], [1.6, 'Muy rápida'], [1.8, 'Rapidísima'], [2, 'Al máximo']];
  /** La voz elegida en Ajustes o, si no hay ninguna elegida (o ya no está en el teléfono), la española que el teléfono tenga por defecto. */
  function vozElegida() {
    const es = vocesEnEspanol();
    return es.find((v) => v.voiceURI === aj.vozRepro) || es.find((v) => v.default) || es.find((v) => /^es[-_]ES/i.test(v.lang)) || es[0] || null;
  }
  /** Fondo claro mientras se está en una pantalla (el escáner, V85), sin tocar el ajuste. */
  let claroAqui = false;
  function fondoClaro(si) { claroAqui = !!si; ponerFondo(); }
  function ponerFondo() {
    const claro = claroAqui || aj.tema === 'claro', r = document.documentElement;
    if (claro) r.dataset.tema = 'claro'; else delete r.dataset.tema;
    const m = $('meta[name="theme-color"]'); if (m) m.content = claro ? '#EFEBE3' : '#161512';
  }
  function aplicarAjustes() {
    const r = document.documentElement;
    ponerFondo();
    if (aj.tablero === 'madera') delete r.dataset.tablero; else r.dataset.tablero = aj.tablero;
    r.style.setProperty('--esc', TAMANOS[aj.tamTab]); r.dataset.tam = aj.tamTab;
    window.Motor.ajustar({ multipv: aj.lineas, hash: aj.hash, hilos: aj.hilos });
  }
  function ponerAjuste(k, v) { aj[k] = v; aj.rev = Date.now(); guardar('tv.ajustes', aj); copiaAjustes.poner(aj); aplicarAjustes(); }
  /**
   * Segunda copia de los ajustes, en otro almacén del teléfono (V101; a Daniel se le quitó solo el país de preferencia, 27/12/2026).
   * localStorage tiene un tope pequeño: lleno, el ajuste nuevo no se escribe, la aplicación no se entera y al volver a abrirla ha desaparecido. Al abrir se comparan las dos copias y vale la más nueva.
   */
  const copiaAjustes = {
    abrir() { return new Promise((ok, mal) => { const p = indexedDB.open('ajedrez-ajustes', 1); p.onupgradeneeded = () => p.result.createObjectStore('copia'); p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error); }); },
    async hacer(modo, f) {
      const bd = await this.abrir();
      try { return await new Promise((ok, mal) => { const t = bd.transaction('copia', modo), q = f(t.objectStore('copia')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => mal(t.error); }); } finally { bd.close(); }
    },
    poner(a) { const foto = Object.assign({}, a); return this.hacer('readwrite', (s) => s.put(foto, 'ajustes')).catch(() => {}); },
    async revisar() {
      let c; try { c = await this.hacer('readonly', (s) => s.get('ajustes')); } catch (e) { return; }
      if (c && c.rev > (aj.rev || 0)) {
        const pais = aj.pais;
        for (const k of Object.keys(DEFECTO)) if (k in c) aj[k] = c[k];
        guardar('tv.ajustes', aj); aplicarAjustes();
        // El país ordena la lista de torneos: si ya está en pantalla y no se ha tocado nada, se vuelve a poner con su orden.
        if (pais !== aj.pais && !tocadoAlgo && !rutaActual() && !conVentana()) navegar();
      } else if (!c && !aj.rev && Object.keys(guardados).length > 1) { aj.rev = Date.now(); guardar('tv.ajustes', aj); this.poner(aj); }
      else if (aj.rev && (!c || c.rev < aj.rev)) this.poner(aj);
    },
  };
  let tocadoAlgo = false; document.addEventListener('click', () => { tocadoAlgo = true; }, { capture: true, once: true });

  // ---------- Avisos ----------
  let relojYa = null, relojCalma = null, vuelta = 0;
  const cortes = $('#avisoYa'), calma = $('#aviso');
  /*
   * ANDROID (TalkBack). Todo lo de este apartado que lleva «esAndroid» solo corre en un teléfono Android: en iPhone y iPad no se ejecuta ni una línea de ello.
   *  - Los avisos van a las mismas dos zonas, pero colocadas dentro de la pantalla (estilos.css, html.android): TalkBack puede no leer lo que cambia fuera de lo visible.
   *  - Se dicen como pronto 200 ms después del toque: TalkBack está atendiendo la pulsación y lo que cambia antes se le puede escapar.
   *  - Ajuste «Quién dice las jugadas y los avisos»: si se elige «La voz del teléfono», no se usa TalkBack para los avisos; los dice la voz del sistema (speechSynthesis).
   */
  const esAndroid = /Android/i.test(navigator.userAgent);
  if (esAndroid) document.documentElement.classList.add('android');
  const conVozDelTelefono = () => esAndroid && aj.vozAndroid === 'telefono' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  function callarTelefono() { try { window.speechSynthesis.cancel(); } catch (e) { /* nada */ } }
  function hablarTelefono(texto) {
    try {
      const u = new SpeechSynthesisUtterance(String(texto).replace(/\u200B/g, ''));
      u.lang = /^es/i.test(navigator.language || '') ? navigator.language : 'es-ES'; u.rate = aj.velVoz || 1;
      window.speechSynthesis.speak(u);
    } catch (e) { /* sin voz en este navegador */ }
  }
  /**
   * Lo dice el lector de pantalla del móvil (VoiceOver o TalkBack), con su propia voz.
   * op.ya: corta lo que el lector esté diciendo (para las jugadas: que nada tape la jugada).
   * op.espera: milisegundos antes de decirlo (para que el golpe de la pieza suene limpio antes de la voz).
   * Cada aviso entra como un elemento nuevo: así el lector lo dice aunque el texto sea el mismo de antes.
   * Son dos caminos separados: un aviso tranquilo nunca quita una jugada que está a punto de decirse; una jugada sí deja atrás el aviso tranquilo pendiente.
   */
  function decir(texto, op) {
    op = op || {};
    // Lo que el usuario pide en el momento pasa por delante de lo que quedaba por decir de la partida en directo.
    // Las que llegan mientras se repasa («42 blancas, torre…») esperan su turno: se dicen en cuanto hay un hueco.
    if (op.ya) { cola = cola.filter((x) => x.fija); }
    if (esAndroid) { decirEnAndroid(texto, op); return; }
    const espera = op.espera != null ? op.espera : 80, p = () => el('p', { text: texto + (++vuelta % 2 ? '\u200B' : '') });
    clearTimeout(relojCalma); relojCalma = null;
    if (calma.firstChild) calma.replaceChildren();
    ocupar(texto, espera);
    if (op.ya) {
      clearTimeout(relojYa); if (cortes.firstChild) cortes.replaceChildren();
      relojYa = setTimeout(() => { relojYa = null; ocupar(texto); cortes.replaceChildren(p()); }, espera);
    } else relojCalma = setTimeout(() => { relojCalma = null; ocupar(texto); calma.replaceChildren(p()); }, espera);
  }
  function decirEnAndroid(texto, op) {
    const espera = Math.max(200, op.espera != null ? op.espera : 80), p = () => el('p', { text: texto + (++vuelta % 2 ? '\u200B' : '') });
    clearTimeout(relojCalma); relojCalma = null;
    if (calma.firstChild) calma.replaceChildren();
    ocupar(texto, espera);
    // op.cola (el comentario de una jugada): con la voz del teléfono se pone detrás de lo que esté diciendo, sin cortarlo.
    if (op.cola && conVozDelTelefono()) { relojCalma = setTimeout(() => { relojCalma = null; ocupar(texto); hablarTelefono(texto); }, espera); return; }
    if (conVozDelTelefono()) {
      // Lo que se pide con un toque corta lo que la voz estuviera diciendo; se habla un instante después (cortar y hablar a la vez hace que Chrome se coma la frase).
      clearTimeout(relojYa); relojYa = null; if (cortes.firstChild) cortes.replaceChildren();
      callarTelefono();
      relojYa = setTimeout(() => { relojYa = null; ocupar(texto); hablarTelefono(texto); }, espera);
      return;
    }
    if (op.ya) {
      clearTimeout(relojYa); if (cortes.firstChild) cortes.replaceChildren();
      relojYa = setTimeout(() => { relojYa = null; ocupar(texto); cortes.replaceChildren(p()); }, espera);
    } else relojCalma = setTimeout(() => { relojCalma = null; ocupar(texto); calma.replaceChildren(p()); }, espera);
  }
  /**
   * Jugadas de una partida en directo: se dicen TODAS, una detrás de otra, aunque la voz se quede atrás respecto al tablero.
   * El teléfono no avisa de cuándo termina de hablar el lector, así que se calcula por lo largo del texto. Lo que llega mientras habla espera y sale junto, en un solo aviso.
   */
  let cola = [], hablandoHasta = 0, relojCola = null;
  function decirSeguido(texto, espera, fija) {
    cola.push({ texto, fija: !!fija });
    // Repasando, si se han juntado muchas, bastan las cuatro últimas.
    const fijas = cola.filter((x) => x.fija); if (fijas.length > 4) cola.splice(cola.indexOf(fijas[0]), 1);
    if (relojCola) return;
    const soltar = () => {
      const falta = hablandoHasta - performance.now();
      if (falta > 0) { relojCola = setTimeout(soltar, falta); return; }
      relojCola = null; if (!cola.length) return;
      const t = cola.map((x) => x.texto).join(' '); cola = []; hablandoHasta = performance.now() + 500 + t.length * 72;
      clearTimeout(relojCalma); relojCalma = null;
      if (conVozDelTelefono()) { hablarTelefono(t); return; }
      calma.replaceChildren(el('p', { text: t + (++vuelta % 2 ? '\u200B' : '') }));
    };
    relojCola = setTimeout(soltar, espera || 80);
  }
  // Cualquier otra cosa que se diga también cuenta, para que una jugada en directo no la corte (como mucho, doce segundos).
  function ocupar(t, antes) { hablandoHasta = performance.now() + (antes || 0) + Math.min(12000, 500 + t.length * 72); }
  const hablando = () => cola.length > 0 || performance.now() < hablandoHasta;
  /** Nombre de una opción con su estado dentro, para que el lector lo diga una sola vez y sin palabras de más. */
  const conMarca = (texto, si) => texto + (si ? ', verificado' : ', no verificado');
  const conEstado = (texto, si) => texto + (si ? ', activado' : ', desactivado');

  // ---------- Ventanas ----------
  const dlg = $('#dlg');
  let abierta = -1e4;
  let alCerrarDlg = null, cierresPropios = 0;
  // El aviso de cierre llega con retraso: los cierres hechos por la app se atienden al momento y aquí solo los del usuario (Escape).
  dlg.addEventListener('close', () => { if (cierresPropios > 0) { cierresPropios--; return; } const f = alCerrarDlg; alCerrarDlg = null; if (f) f(false); });
  // todo: se ha pulsado la X (o fuera de la ventana): se cierra del todo, sin volver al menú del que se venía.
  function cerrarVentana(todo) { if (!dlg.open) return; const f = alCerrarDlg; alCerrarDlg = null; cierresPropios++; dlg.close(); if (f) f(todo === true); }
  const cerrarDelTodo = () => cerrarVentana(true);
  /** Abre una ventana con título y contenido. Devuelve la función que la cierra. */
  function ventana(titulo, contenido, alCerrar, clase, volver) {
    cerrarVentana();
    alCerrarDlg = alCerrar || null; dlg.className = clase || '';
    // Lo que queda libre fuera de la ventana es un botón de verdad que la cierra: así el lector también puede tocar fuera. No se monta con la caja, para que se pueda pulsar sin dudas.
    dlg.replaceChildren(el('div', { class: 'caja' },
      el('div', { class: 'cabDialogo' },
        // Una ventana abierta desde un menú tiene dos salidas: Volver, a la izquierda, regresa a ese menú; la X, arriba a la derecha en todas, lo cierra todo.
        volver ? el('button', { type: 'button', class: 'icono conTexto', 'aria-label': volver, onclick: () => cerrarVentana() }, icono('anterior'), el('span', { 'aria-hidden': 'true', text: 'Volver' })) : null,
        el('h2', { id: 'dlgTitulo', tabindex: '-1', text: String(titulo).replace(/_+/g, ' ') }),
        el('button', { type: 'button', class: 'icono', 'aria-label': 'Cerrar', onclick: cerrarDelTodo }, iconoCerrar())),
      ...[].concat(contenido).flat().filter((x) => x != null && x !== false)),
      el('button', { type: 'button', class: 'fuera', 'aria-label': 'Cerrar', onclick: cerrarDelTodo }));
    dlg.showModal(); abierta = performance.now();
    // El lector se coloca en lo primero que se puede pulsar del contenido (la primera opción de una lista); si la ventana solo es para leer, en su título.
    const primera = clase !== 'datos' && dlg.querySelector('.caja > :not(.cabDialogo) button:not([disabled]), .caja > :not(.cabDialogo) a[href], .caja > button:not([disabled])');
    (primera || $('#dlgTitulo')).focus();
    return cerrarVentana;
  }
  const TRAZOS = {
    inicio: 'M18 5l-7 7 7 7M7 5v14', anterior: 'M15 5l-7 7 7 7', siguiente: 'M9 5l7 7-7 7', final: 'M6 5l7 7-7 7M17 5v14',
    girar: 'M7 20V5M3.5 8.5L7 5l3.5 3.5M17 4v15M13.5 15.5L17 19l3.5-3.5',
    variantes: 'M9 5L4.5 9.5 9 14M4.5 9.5H14a5 5 0 010 10h-3',
    puntos: 'M5.5 12v.01M12 12v.01M18.5 12v.01', carpeta: 'M3.5 18V6.5a1 1 0 011-1h5l2 2.5h8a1 1 0 011 1V18a1 1 0 01-1 1h-15a1 1 0 01-1-1z',
    base: 'M5 6.2C5 4.7 8.1 3.6 12 3.6s7 1.1 7 2.6-3.1 2.6-7 2.6-7-1.100-7-2.6zM5 6.200v11.600c0 1.500 3.100 2.600 7 2.600s7-1.100 7-2.600V6.200M5 12c0 1.500 3.100 2.600 7 2.600s7-1.100 7-2.600',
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
        el('button', { type: 'button', text: 'Cancelar', onclick: () => cerrar() }))], () => { if (!dado) res(null); }, 'texto');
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
    // Si no se han podido traer todas las partidas, se dice antes de dar un archivo incompleto (V106).
    if (f.falta) { const r = await elegir(f.falta, [{ texto: 'Compartir las que hay', valor: 1 }, { texto: 'Cancelar', valor: 0 }]); if (!r) return; }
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
      // Solo el archivo, sin «title»: WhatsApp lo ponía como mensaje y el nombre se leía dos veces (Daniel, 25/12/2026).
      // Directo al menú de compartir del teléfono. Si el teléfono exige un toque más (pasa cuando hubo que esperar a Lichess), queda un solo botón.
      try { await navigator.share({ files: [archivo] }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
      const cerrar = ventana(cfg.titulo, [el('p', { class: 'nota', text: 'Archivo listo: ' + cfg.nombre }),
        el('div', { class: 'columna' }, el('button', { type: 'button', class: 'destacado', text: 'Compartir', onclick: () => { navigator.share({ files: [archivo] }).then(cerrar, () => {}); } }))]);
      return;
    }
    // Sin menú de compartir (un ordenador): el archivo se descarga o se copia.
    const cerrar = ventana(cfg.titulo, [el('p', { class: 'nota', text: 'Archivo listo: ' + cfg.nombre }), el('div', { class: 'columna' },
      el('button', { type: 'button', class: 'destacado', text: 'Descargar el archivo', onclick: () => { descargar(cfg.nombre, texto); cerrar(); decir('Descarga iniciada.'); } }),
      el('button', { type: 'button', text: 'Copiar el texto', onclick: () => { navigator.clipboard.writeText(texto).then(() => { cerrar(); decir('Copiado.'); }, () => decir('No se pudo copiar.')); } }))]);
  }

  // ---------- Lichess ----------
  class ErrorDeDatos extends Error { constructor(tipo, clase) { super(tipo); this.tipo = tipo; this.clase = clase; } }
  /*
   * Lichess limita cada clase de petición por separado (V87, visto en su código, lila: Limiters.authOrAsnIp y limit.download): las fichas de torneo y de ronda y la búsqueda,
   * muy poco si el teléfono sale por una VPN o una red de privacidad (unas 6 cada 3 minutos entre todos los que usan esa red); las descargas de PGN de ronda, dos a la vez por red.
   * La lista de torneos y el PGN de cada partida no tienen ese límite. Antes, un solo rechazo lo paraba todo un minuto. Ahora se apunta la espera de cada clase y, si se cierran
   * las fichas, se sacan por otro camino: la ronda, de su PGN; el torneo, de la lista de torneos y de la lista general (App.alterna y App.torneoEntero, vistas.js).
   */
  const clase = (ruta) => (/^\/api\/study\//.test(ruta) ? 'partida' : /\.pgn$/.test(ruta) ? 'ronda' : /\/broadcast\/top/.test(ruta) ? 'lista' : 'ficha');
  const esperas = {}; let ultimo429 = -1e12;
  // La hora a la que llegó cada dato de Lichess (V88): los relojes en directo cuentan desde ahí lo que Lichess dice que lleva pensando el jugador, también si el dato tiene ya unos segundos.
  const llegadas = new WeakMap();
  const horaDe = (dato) => (dato && typeof dato === 'object' && (llegadas.get(dato) || dato.hora)) || 0;
  /** Cuánto falta para poder volver a pedir, en milisegundos (con un poco de margen). */
  // Si se sabe qué es lo que ha fallado (una descarga), basta con esperar a eso (V105).
  const faltaEspera = (e) => Math.max(0, ...(e && e.clase && esperas[e.clase] ? [esperas[e.clase]] : Object.values(esperas)).map((h) => h - Date.now())) + 1000;
  /** Si Lichess ha pedido esperar hace menos de diez minutos, se pregunta con más calma. */
  const conCalma = () => Date.now() - ultimo429 < 600000;
  /** Si Lichess tiene cerradas ahora mismo las fichas de torneo y de ronda. */
  const fichasCerradas = () => Date.now() < (esperas.ficha || 0);
  // Descargas largas (V87): Lichess manda el PGN de una ronda poco a poco (unos 5 segundos por cada 50 partidas, medido el 23/12/2026) y solo admite dos descargas a la vez
  // por red; la tercera la rechaza. Aquí, dos como mucho: las demás esperan su turno. Las de fondo (copias para abrir antes las partidas) solo se hacen si no hay otra en marcha.
  let bajando = 0; const turnos = [];
  async function conTurno(fondo, f) {
    if (fondo && bajando >= 1) throw new ErrorDeDatos('ocupado');
    while (bajando >= 2) await new Promise((ok) => turnos.push(ok));
    bajando++;
    try { return await f(); } finally { bajando--; const s = turnos.shift(); if (s) s(); }
  }
  /** Lanza el error que toque si Lichess no ha dado lo pedido; con un 429, apunta la espera de esa clase de petición. */
  function rechazada(r, ruta) {
    if (r.status === 429) {
      const c = clase(ruta);
      // Las descargas de PGN no tienen un cupo por tiempo, solo dos a la vez por red (V105): en cuanto acaba otra se puede volver a pedir. Las fichas sí, y su espera es de un minuto.
      esperas[c] = c === 'ronda' ? Date.now() + 8000 : Date.now() + 61000; if (c === 'partida') ultimo429 = Date.now(); apuntar('Lichess pide esperar (429): ' + ruta.replace(/\?.*/, '')); throw new ErrorDeDatos('espera', c);
    }
    if (r.status === 404) throw new ErrorDeDatos('noExiste');
    if (!r.ok) throw new ErrorDeDatos('servidor');
  }
  /**
   * Una descarga larga de PGN que se va entregando según llega: alLlegar(texto hasta ahora). Devuelve el texto entero.
   * Se corta si pasan 20 segundos sin llegar nada, no por lo que dure (V105): un torneo abierto entero tarda más de un minuto. vale(): si deja de cumplirse (se ha salido de la pantalla), se deja.
   */
  function pedirPoco(ruta, alLlegar, vale) {
    return conTurno(false, async () => {
      if (vale && !vale()) throw new ErrorDeDatos('dejado');
      if (Date.now() < (esperas[clase(ruta)] || 0)) throw new ErrorDeDatos('espera', clase(ruta));
      const corte = new AbortController(); let tope = 0; const vigila = () => { clearTimeout(tope); tope = setTimeout(() => corte.abort(), 20000); }; vigila();
      try {
        let r; try { r = await fetch('https://lichess.org' + ruta, { signal: corte.signal, headers: { Accept: 'application/x-chess-pgn' } }); } catch (e) { throw new ErrorDeDatos('red'); }
        rechazada(r, ruta);
        if (!r.body || !r.body.getReader || !window.TextDecoder) { try { return await r.text(); } catch (e) { throw new ErrorDeDatos('red'); } }
        const lector = r.body.getReader(), dec = new TextDecoder(); let t = '';
        try { for (;;) { const { value, done } = await lector.read(); if (done) break; vigila(); if (vale && !vale()) { corte.abort(); throw new ErrorDeDatos('dejado'); } t += dec.decode(value, { stream: true }); try { alLlegar(t); } catch (e) { /* quien mira no corta la descarga */ } } } catch (e) { throw e instanceof ErrorDeDatos ? e : new ErrorDeDatos('red'); }
        return t + dec.decode();
      } finally { clearTimeout(tope); }
    });
  }
  /** op.fondo: una descarga que puede esperar; si hay otra en marcha, no se hace. */
  function pedir(ruta, tipo, op) { return clase(ruta) === 'ronda' ? conTurno(!!(op && op.fondo), () => pedirYa(ruta, tipo)) : pedirYa(ruta, tipo); }
  async function pedirYa(ruta, tipo) {
    if (Date.now() < (esperas[clase(ruta)] || 0)) throw new ErrorDeDatos('espera', clase(ruta));
    // Con mala cobertura una petición puede quedarse colgada un minuto: se corta antes, para que la aplicación lo diga o lo vuelva a intentar. Los torneos enteros pesan más.
    const corte = new AbortController(), tope = setTimeout(() => corte.abort(), /\/broadcast\/[^-].*\.pgn$/.test(ruta) ? 60000 : 12000);
    let r;
    try { r = await fetch('https://lichess.org' + ruta, { signal: corte.signal, headers: { Accept: tipo === 'json' ? 'application/json' : 'application/x-chess-pgn' } }); }
    catch (e) { clearTimeout(tope); throw new ErrorDeDatos('red'); }
    rechazada(r, ruta);
    try { const d = await (tipo === 'json' ? r.json() : r.text()); if (d && typeof d === 'object') llegadas.set(d, Date.now()); return d; } catch (e) { throw new ErrorDeDatos(corte.signal.aborted || e instanceof TypeError ? 'red' : 'servidor'); } finally { clearTimeout(tope); }
  }
  /**
   * Lo mismo, pero si se ha pedido hace menos de «ms» se da lo que ya se tenía, sin esperar a la red.
   * Es lo que hace que volver de una partida a su torneo, o entrar en un torneo recién visto, sea inmediato.
   */
  const recientes = new Map();
  /*
   * Lo último que llegó de cada lista, torneo y ronda (V87; Daniel, 23/12/2026: si Lichess corta, que se siga viendo lo que había y luego se ponga al día).
   * En memoria siempre y en el teléfono como mucho cada 30 segundos. Solo se usa si Lichess no contesta, y la pantalla dice de qué hora es: deAntes(dato).
   */
  const DATOS = 'datos-1', DURA = 3 * 864e5, conservados = new Map(), deCuando = new WeakMap(), escrito = new Map();
  const claveDatos = (ruta) => 'datos/' + encodeURIComponent(ruta);
  const seConserva = (ruta) => /^\/api\/broadcast\/(top$|-\/-\/\w+$|\w+$)/.test(ruta);
  function conservar(ruta, dato) {
    if (!seConserva(ruta) || !dato || typeof dato !== 'object') return;
    const ahora = Date.now(), hora = horaDe(dato) || ahora; conservados.delete(ruta); conservados.set(ruta, { hora, dato });
    if (conservados.size > 30) conservados.delete(conservados.keys().next().value);
    if (!window.caches || ahora - (escrito.get(ruta) || 0) < 30000) return; escrito.set(ruta, ahora);
    setTimeout(async () => {
      try {
        const c = await caches.open(DATOS); await c.put(claveDatos(ruta), new Response(JSON.stringify({ hora, dato })));
        const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - 40))) if (!k.url.endsWith(claveDatos('/api/broadcast/top'))) await c.delete(k);
      } catch (e) { /* sin sitio: queda en memoria */ }
    }, 1500);
  }
  async function conservado(ruta) {
    let g = conservados.get(ruta);
    if (!g && window.caches && seConserva(ruta)) { try { const r = await (await caches.open(DATOS)).match(claveDatos(ruta)); g = r && await r.json(); } catch (e) { g = null; } }
    if (!g || !g.dato || Date.now() - g.hora > DURA) return null;
    // Se marca una copia (V88). Antes se marcaba el propio objeto, que podía ser el que una pantalla tenía delante y seguía poniendo al día: quedaba para siempre como «de antes»,
    // con una hora vieja, y la partida que se abría con él tomaba esa hora para sus relojes (parados, o con el tiempo mal).
    const copia = Array.isArray(g.dato) ? g.dato.slice() : Object.assign({}, g.dato);
    deCuando.set(copia, g.hora); llegadas.set(copia, g.hora); return copia;
  }
  /** La hora de un dato si es de antes (porque Lichess no contesta), o 0 si es de ahora. */
  const deAntes = (dato) => (dato && typeof dato === 'object' && deCuando.get(dato)) || 0;
  const avisoDeAntes = (hora) => 'Sin conexión con Lichess ahora mismo. Esto es de las ' + (Date.now() - hora < 43200000 ? fHora.format(new Date(hora)) : fechaYHora(hora)) + ' y se pondrá al día solo.';
  function pedirReciente(ruta, tipo, ms) {
    const r = recientes.get(ruta);
    if (r && Date.now() - r.hora < ms) return r.promesa;
    const pedida = pedir(ruta, tipo); if (tipo === 'json') pedida.then((d) => conservar(ruta, d), () => {});
    const promesa = pedida.catch(async (e) => {
      // El otro camino vale también si Lichess contesta con un fallo suyo (V105). Si es el otro camino el que pide esperar, se vuelve a intentar cuando diga él, no al minuto de las fichas.
      let otro = null;
      if (e && (e.tipo === 'espera' || e.tipo === 'servidor') && App.alterna) { const a = await App.alterna(ruta).catch((x) => { otro = x; return null; }); if (a) return a; }
      const g = tipo === 'json' && e && ['red', 'espera', 'servidor'].includes(e.tipo) ? await conservado(ruta) : null; if (!g) throw otro && otro.tipo === 'espera' && otro.clase === 'ronda' ? otro : e;
      // Lo de antes no cuenta como recién pedido: la próxima vez se vuelve a intentar.
      if (recientes.get(ruta) && recientes.get(ruta).promesa === promesa) recientes.delete(ruta);
      return g;
    });
    recientes.set(ruta, { hora: Date.now(), promesa });
    promesa.catch(() => { if (recientes.get(ruta) && recientes.get(ruta).promesa === promesa) recientes.delete(ruta); });
    if (recientes.size > 40) recientes.delete(recientes.keys().next().value);
    return promesa;
  }
  function tieneReciente(ruta, ms) { const r = recientes.get(ruta); return !!r && Date.now() - r.hora < ms; }
  /** Guarda como recién pedido algo que acaba de llegar por otro camino (la actualización periódica). */
  function anotarReciente(ruta, dato) { conservar(ruta, dato); recientes.set(ruta, { hora: Date.now(), promesa: Promise.resolve(dato) }); }
  function mensajeDeError(e) {
    const t = e && e.tipo;
    if (t === 'red') return 'No hay conexión con Lichess. Revisa tu conexión a internet.';
    if (t === 'espera') return 'Lichess está ocupado ahora mismo. Se cargará solo en menos de un minuto.';
    if (t === 'ocupado') return 'Hay otra descarga en marcha. Prueba dentro de un momento.';
    if (t === 'noExiste') return 'Lichess ya no tiene esta retransmisión.';
    if (t === 'servidor') return 'Lichess no responde bien ahora mismo. Prueba dentro de un momento.';
    return 'Ha ocurrido un fallo inesperado: ' + (e && e.message ? e.message : e);
  }

  // ---------- Rutas ----------
  const rutas = {}, pila = [];
  // sentido: 1, se avanza a una pantalla nueva; 0, se sustituye la actual; -1, se vuelve atrás. Lo fija quien navega; si no lo fija nadie (gesto de atrás del teléfono), se mira la pila.
  let turno = 0, salir = null, sentido = null, sentidoHora = 0;
  function fijarSentido(v) { sentido = v; sentidoHora = Date.now(); }
  const vista = $('#vista'), h1 = $('#titulo'), btnAtras = $('#btnAtras'), btnLeer = $('#btnLeer'), btnPiezas = $('#btnPiezas'), btnPartida = $('#btnPartida'), btnCerrar = $('#btnCerrar'), menu = $('#menu');
  const btnPAnt = $('#bPartidaAnt'), btnPSig = $('#bPartidaSig');
  /** corto: lo que cabe en la barra de arriba cuando el título entero no cabe. */
  function titulo(t, corto) { h1.textContent = nombreDicho(corto || t); document.title = t + ' · Ajedrez en vivo'; }
  /** Pone el contenido de la pantalla (se saltan los huecos). */
  function poner(...hs) { estrenar(); puesta = performance.now(); vista.replaceChildren(...hs.flat().filter((x) => x != null && x !== false)); }
  /** Los nombres de ronda de Lichess vienen en inglés. */
  function nombreRonda(n) { return String(n || '').replace(/^Round\b/i, 'Ronda').replace(/^Game\b/i, 'Partida').replace(/^Day\b/i, 'Día').replace(/^Final\b/i, 'Final').replace(/^Quarter-?finals?\b/i, 'Cuartos de final').replace(/^Semi-?finals?\b/i, 'Semifinal').replace(/^Tie-?breaks?\b/i, 'Desempate'); }
  /**
   * Cambio de pantalla de una sola vez. La pantalla anterior se queda puesta hasta que la nueva está lista (lo normal son unas milésimas) y entonces se cambia entera:
   * el lector se encuentra la pantalla nueva completa, no una vacía que luego se va llenando. Si lo nuevo tarda (hay que esperar a internet), se avisa con «Cargando…».
   */
  // puesta y abierta: cuándo salió lo que hay en la pantalla y cuándo se abrió la última ventana (ver «Toques repetidos»).
  let puesta = -1e4;
  let vieja = false, relojVieja = null, textoCarga = '';
  function estrenar() { if (!vieja) return; vieja = false; clearTimeout(relojVieja); vista.replaceChildren(); window.scrollTo(0, 0); }
  function cargando(t) {
    textoCarga = t || 'Cargando…';
    if (!vieja) vista.replaceChildren(el('p', { class: 'nota', text: textoCarga }));
  }
  const rutaActual = () => location.hash.replace(/^#\/?/, '');
  /** Va a una pantalla nueva, en el mismo instante del toque. Si hay una partida sin guardar, antes se pregunta. */
  function ir(ruta) { if (rutaActual() !== ruta) conPermiso(ruta, () => { fijarSentido(1); history.pushState(null, '', '#/' + ruta); navegar(); }); }
  /** Cambia de pantalla sin dejar la anterior en el historial (para cambiar de ronda o de partida). */
  function reemplazar(ruta) { if (rutaActual() !== ruta) conPermiso(ruta, () => { fijarSentido(0); history.replaceState(null, '', '#/' + ruta); navegar(); }); }

  /** Completa la dirección de la pantalla en la que se está (la ronda que se ha abierto), sin cambiar de pantalla. */
  function fijarRuta(ruta) { history.replaceState(null, '', '#/' + ruta); hashVisto = ruta; if (pila.length) pila[pila.length - 1] = ruta; }

  // ---------- Partidas sin guardar ----------
  // Nada se guarda en las bases sin que el usuario lo diga. Lo que se lleva hecho se apunta aparte, como borrador, por si el teléfono cierra la aplicación por su cuenta.
  const borradores = {
    todos: () => leer('dc.borradores', {}),
    leer: (ruta) => leer('dc.borradores', {})[ruta] || null,
    poner(ruta, dato) { const t = this.todos(); t[ruta] = Object.assign({ fecha: Date.now() }, dato); return guardar('dc.borradores', t); },
    quitar(ruta) { const t = this.todos(); if (t[ruta]) { delete t[ruta]; guardar('dc.borradores', t); } },
  };
  // ---------- Portapapeles ----------
  // Las últimas partidas abiertas, vengan de donde vengan, la más reciente arriba. Solo se apunta cómo volver a ellas; de las nuevas sin guardar, también su contenido.
  const portapapeles = {
    todas() { const limite = aj.portaDias ? Date.now() - aj.portaDias * 864e5 : 0; return leer('dc.portapapeles', []).filter((x) => x.hora >= limite).slice(0, aj.portaMax); },
    /** Apunta una partida y la pone la primera. */
    abrir(p) { const l = this.todas(), i = l.findIndex((x) => x.ruta === p.ruta), antes = i >= 0 ? l.splice(i, 1)[0] : {}; l.unshift(Object.assign(antes, p, { hora: Date.now() })); guardar('dc.portapapeles', l.slice(0, aj.portaMax)); },
    /** Cambia un dato de una que ya está, sin moverla de sitio. */
    cambiar(ruta, datos) { const l = this.todas(), x = l.find((y) => y.ruta === ruta); if (x) { Object.assign(x, datos); guardar('dc.portapapeles', l); } },
    poner(l) { guardar('dc.portapapeles', l); },
  };
  let guardia = null;
  /**
   * Vigila una partida abierta. cfg: { ruta, sucia (ya tiene cambios al abrirla), dato() -> lo que se apunta en el borrador, titulo() , opciones() -> formas de guardar, guardar(valor) -> true si se guardó }.
   */
  function vigilar(cfg) {
    let sucia = !!cfg.sucia, reloj = null;
    const apuntar = () => { clearTimeout(reloj); reloj = null; if (sucia) borradores.poner(cfg.ruta, cfg.dato()); };
    const alOcultar = () => { if (document.hidden && reloj) apuntar(); };
    document.addEventListener('visibilitychange', alOcultar); window.addEventListener('pagehide', apuntar);
    const g = guardia = {
      ruta: cfg.ruta, sucia: () => sucia,
      tocar() { sucia = true; clearTimeout(reloj); reloj = setTimeout(apuntar, 500); },
      limpia() { clearTimeout(reloj); reloj = null; sucia = false; borradores.quitar(cfg.ruta); },
      /** La pantalla se cierra: lo pendiente queda apuntado en el borrador. */
      soltar() { if (reloj) apuntar(); document.removeEventListener('visibilitychange', alOcultar); window.removeEventListener('pagehide', apuntar); },
      async guardar(valor) { let ok = false; try { ok = await cfg.guardar(valor); } catch (e) { decir('No se pudo guardar: no queda sitio en el dispositivo.'); } if (ok) g.limpia(); return !!ok; },
      /** true: se puede salir. false: el usuario se queda. */
      async preguntar() {
        const v = await elegir('¿Guardar la partida?', [...cfg.opciones().map((o, i) => Object.assign(i ? {} : { clase: 'destacado' }, o)),
          { texto: 'Salir sin guardar', valor: 'no', clase: 'peligro' }, { texto: 'Cancelar y seguir en la partida', valor: 'cancelar' }], cfg.titulo());
        if (v == null || v === 'cancelar') return false;
        if (v === 'no') { g.limpia(); return true; }
        return g.guardar(v);
      },
    };
    return g;
  }
  // Secciones del menú que no abren otro tablero (Daniel, 20/12/2026): entrar en ellas no cuenta como salir de la partida; al volver se sigue en ella, en la misma jugada.
  // Las que abren otra partida o tablero (Torneos, Mis bases de datos, Tablero de análisis, Problemas) sí preguntan. Desde el Portapapeles, se pregunta al abrir una partida.
  const DE_CONSULTA = /^(ajustes|ayuda|acerca|novedades|privacidad|licencias|tiempo|reloj|crono|portapapeles)(\/|$)/;
  /**
   * Buscar la posición en las bases (V95) tampoco es salir de la partida: ni ir a los resultados, ni abrir desde ellos una partida hallada, ni volver de una lista a la anterior.
   * Lo que se llevaba hecho queda en su borrador y al volver está igual. Volver a los resultados desde una partida hallada en la que se han hecho cambios sí es salir de ella.
   */
  function deBusqueda(destino, atras) {
    if (/^posicion\//.test(destino)) return !atras || hashVisto !== guardia.ruta;
    return /^juego\//.test(destino) && /^posicion\//.test(hashVisto || '');
  }
  let preguntando = false;
  /** Hace algo que saca de la pantalla actual; si hay una partida con cambios, antes se pregunta. Entrar en Ajustes no cuenta como salir: se vuelve a la partida. */
  function conPermiso(destino, hacer, atras) {
    if (!guardia || destino === guardia.ruta || DE_CONSULTA.test(destino) || deBusqueda(destino, atras)) { hacer(); return; }
    if (!guardia.sucia()) { guardia = null; hacer(); return; }
    if (preguntando) return;
    preguntando = true;
    guardia.preguntar().then((si) => { preguntando = false; if (si) { guardia = null; hacer(); } else { App.focoSel = null; menuTras = null; } }, () => { preguntando = false; });
  }

  let hashVisto = null;
  /**
   * Contador anónimo de uso (Daniel, 21/12/2026): GoatCounter, cuenta «ajedrezenvivo». Sin cookies ni datos personales: solo la sección que se abre
   * (nunca nombres de partidas ni de bases), si la app está instalada o en el navegador, y el tamaño de pantalla. El navegador añade el tipo de teléfono
   * y el país lo deduce GoatCounter. Una sección cuenta una vez por minuto como mucho. No se cuenta en pruebas (localhost) ni si falla la red.
   */
  const contados = {};
  function contar(seccion) {
    try {
      if (!aj.contarUso) return;
      if (!/github\.io$/.test(location.hostname)) return;
      const ahora = Date.now(); if (contados[seccion] && ahora - contados[seccion] < 60000) return; contados[seccion] = ahora;
      const inst = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? 'instalada' : 'navegador';
      const q = new URLSearchParams({ p: '/' + seccion, t: 'Ajedrez en vivo (' + inst + ')', r: '', s: screen.width + ',' + screen.height + ',' + (window.devicePixelRatio || 1), b: '0', rnd: Math.random().toString(36).slice(2) });
      fetch('https://ajedrezenvivo.goatcounter.com/count?' + q, { mode: 'no-cors', credentials: 'omit', keepalive: true }).catch(() => {});
    } catch (e) { /* el contador nunca debe estorbar */ }
  }
  /**
   * Cuántos dispositivos la usan (V80, Daniel, 22/12/2026). Dos avisos anónimos al mismo contador: «dispositivo», una sola vez por aparato, y «dia», una vez al día.
   * El nombre lleva solo icono o navegador y el sistema, más dos cifras al azar que no se guardan: GoatCounter junta en una las visitas con la misma red y el mismo modelo
   * de teléfono, y así dos iPhone de la misma red casi nunca caen juntos. En el teléfono queda la marca (dc.contado), solo si el aviso ha salido.
   */
  function contarDispositivo() {
    try {
      if (!aj.contarUso) return;
      if (!/github\.io$/.test(location.hostname)) return;
      const inst = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? 'instalada' : 'navegador';
      const ua = navigator.userAgent, so = /Android/.test(ua) ? 'android' : /iPhone|iPod/.test(ua) ? 'iphone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ipad' : 'otro';
      const f = new Date(), dia = f.getFullYear() + '-' + (f.getMonth() + 1) + '-' + f.getDate(), clave = 'dc.contado';
      const marcas = () => { try { return JSON.parse(localStorage.getItem(clave)) || {}; } catch (e) { return {}; } };
      // La marca caduca a los 13 meses, sin alargarse sola (lo que recomienda la AEPD para medir la audiencia, V87).
      const m0 = marcas(); if (!m0.desde) m0.desde = Date.now(); else if (Date.now() - m0.desde > 395 * 864e5) { for (const k in m0) delete m0[k]; m0.desde = Date.now(); }
      // Sin sitio donde dejar la marca no se cuenta: se contaría cada vez.
      localStorage.setItem(clave, JSON.stringify(m0));
      const mandar = (que, k, v) => {
        if (marcas()[k] === v) return;
        const q = new URLSearchParams({ p: que + '-' + inst + '-' + so + '-' + String(Math.floor(Math.random() * 100)).padStart(2, '0'), t: que, e: 'true', r: '', s: screen.width + ',' + screen.height + ',' + (window.devicePixelRatio || 1), b: '0', rnd: Math.random().toString(36).slice(2) });
        fetch('https://ajedrezenvivo.goatcounter.com/count?' + q, { mode: 'no-cors', credentials: 'omit', keepalive: true })
          .then(() => { const m = marcas(); m[k] = v; localStorage.setItem(clave, JSON.stringify(m)); }).catch(() => {});
      };
      mandar('dispositivo', 'nuevo-' + inst, 1); mandar('dia', 'dia-' + inst, dia);
    } catch (e) { /* el contador nunca debe estorbar */ }
  }
  // Al abrir y al volver a la aplicación (en el teléfono puede quedar abierta varios días).
  setTimeout(contarDispositivo, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(contarDispositivo, 2000); });
  async function navegar() {
    const hash = rutaActual(); hashVisto = hash; seguirMidiendo(); apuntar('pantalla: ' + (hash || 'torneos'));
    contar((hash || 'torneos').split('/')[0] || 'torneos');
    // Un sentido fijado hace más de un segundo ya no vale: aquella navegación no llegó a ocurrir.
    const sen = Date.now() - sentidoHora < 1000 ? sentido : null; sentido = null;
    const volviendo = sen === -1 || (sen == null && pila.length > 1 && pila[pila.length - 2] === hash);
    if (sen === 0 && pila.length) pila[pila.length - 1] = hash;
    else if (sen === 1) { if (pila[pila.length - 1] !== hash) pila.push(hash); }
    else if (sen === -1) { if (pila.length > 1) pila.pop(); pila[pila.length - 1] = hash; }
    else if (pila.length > 1 && pila[pila.length - 2] === hash) pila.pop();
    else if (pila[pila.length - 1] !== hash) pila.push(hash);
    cola = []; App.arriba = null; App.volviendo = volviendo; App.hondo = pila.length;
    const partes = hash.split('/').map(decodeURIComponent), nombre = partes[0] || 'inicio';
    const ruta = rutas[nombre] || rutas.inicio, t = ++turno, sigue = () => t === turno;
    if (salir) { try { salir(); } catch (e) { /* nada */ } salir = null; }
    if (menu.open) menu.close(); cerrarVentana();
    btnLeer.hidden = true; btnLeer.onclick = null; btnPiezas.hidden = true; btnPiezas.onclick = null; btnPartida.hidden = true; btnPartida.onclick = null; btnPartida.setAttribute('aria-label', 'Menú de la partida'); btnPartida.closest('.barra').classList.remove('llena'); btnAtras.hidden = nombre === 'inicio';
    btnCerrar.hidden = !DE_PASO.includes(nombre);
    btnPAnt.hidden = true; btnPAnt.onclick = null; btnPSig.hidden = true; btnPSig.onclick = null;
    for (const a of menu.querySelectorAll('nav a')) a.classList.toggle('aqui', a.getAttribute('href') === '#/' + (nombre === 'inicio' ? '' : CUELGA[nombre] || nombre));
    // Si lo nuevo no está listo en una décima de segundo, se quita lo anterior y se lleva el lector al título, sin esperar a que lleguen los datos.
    vieja = true; textoCarga = ''; clearTimeout(relojVieja);
    // Una partida va directa a su botón (Siguiente o Inicio): si tarda un poco en abrirse, el lector no pasa antes por el título, que leía los datos de la partida
    // y lo dejaba enganchado ahí (Daniel, 19/12/2026). Solo si tarda de verdad (una partida de torneo con poca conexión) se lleva al título.
    const esPartida = nombre === 'partida' || nombre === 'juego' || nombre === 'nueva';
    relojVieja = setTimeout(() => {
      if (!vieja) return;
      estrenar(); if (textoCarga) cargando(textoCarga);
      if (!menuTras && !document.querySelector('dialog[open]')) h1.focus({ preventScroll: true });
    }, esPartida ? 1500 : nombre === 'posicion' ? 700 : 100);
    try {
      const s = await ruta(partes.slice(1), sigue);
      if (sigue()) salir = typeof s === 'function' ? s : null; else if (typeof s === 'function') s();
    } catch (e) {
      if (!sigue()) return;
      estrenar(); vista.replaceChildren(el('p', { class: 'error', role: 'alert', text: mensajeDeError(e) }),
        el('button', { type: 'button', text: 'Reintentar', onclick: navegar }));
      // Si fue por falta de conexión, en cuanto vuelve se carga solo.
      if (e && e.tipo === 'espera') setTimeout(() => { if (sigue() && !conVentana()) navegar(); }, faltaEspera(e));
      // Y al volver a la aplicación desde otra, se intenta otra vez sin tener que pulsar nada (V87).
      const alVolver = () => { if (!sigue()) { document.removeEventListener('visibilitychange', alVolver); return; } if (!document.hidden && !conVentana()) { document.removeEventListener('visibilitychange', alVolver); navegar(); } };
      document.addEventListener('visibilitychange', alVolver);
      if (e && e.tipo === 'red') window.addEventListener('online', () => { if (sigue()) navegar(); }, { once: true });
    }
    if (!sigue()) return;
    estrenar();
    // Al volver de una sección del menú se cae otra vez en el menú, sobre esa misma sección.
    if (menuTras) { const k = menuTras; menuTras = null; abrirMenu(k); return; }
    // Con el menú ya abierto (se ha pulsado mientras cargaba), el sitio del lector no se toca.
    if (conVentana()) { App.foco = null; App.focoSel = null; return; }
    const sel = App.focoSel, f = App.foco || (sel && document.querySelector(sel)); App.foco = null; App.focoSel = null;
    // Sin un sitio mejor que haya dicho la pantalla, el lector va a lo primero que lo más probable es que se pulse: el primer elemento de la lista
    // (el primer torneo, la primera partida, la primera opción). Si la pantalla es solo de lectura, al título.
    const destino = f && f.isConnected ? f : primeroDe(vista);
    if (destino) destino.focus({ preventScroll: true }); else if (document.activeElement !== h1) h1.focus({ preventScroll: true });
  }
  function primeroDe(caja) {
    const ok = (e) => e && !e.disabled && e.offsetParent !== null;
    const marcado = caja.querySelector('[data-foco]'); if (ok(marcado)) return marcado;
    for (const e of caja.querySelectorAll('.lista .tarjeta, .lista button, .lista a[href]')) if (ok(e)) return e;
    for (const e of caja.querySelectorAll('button, a[href], input, select, textarea')) if (ok(e)) return e;
    return null;
  }
  // Las secciones que se abren desde el menú principal: su botón Volver devuelve al menú.
  const DEL_MENU = ['bases', 'problemas', 'portapapeles', 'tiempo', 'clases', 'ajustes', 'ayuda', 'acerca'];
  // Pantallas que cuelgan de una sección del menú.
  const CUELGA = { busca: 'bases', posicion: 'bases', reloj: 'tiempo', crono: 'tiempo', novedades: 'acerca', privacidad: 'acerca', licencias: 'acerca', escaner: 'tablero', dictar: 'tablero', problema: 'problemas' };
  const DE_PASO = ['ajustes', 'ayuda', 'acerca', 'novedades', 'privacidad', 'licencias', 'clases', 'portapapeles', 'tiempo', 'reloj', 'crono', 'bases', 'busca', 'base', 'posicion', 'clasificacion', 'problemas'];
  // abiertaDelMenu: la sección que se abrió desde ahí; a la que se llega por otro camino (los ajustes, desde una partida), Volver regresa a donde se estaba.
  let menuTras = null, abiertaDelMenu = null;
  /**
   * Con el menú abierto, la pantalla de detrás (tablero, relojes, botones) no existe para el lector (Daniel, 20/12/2026: al tocar la pantalla VoiceOver
   * encontraba las casillas del tablero detrás del menú). «inert» bloquea toques y foco; los avisos hablados están fuera y siguen funcionando.
   */
  function detrasDelMenu(si) { for (const e of [document.querySelector('header.barra'), vista]) if (e) { if (si) e.setAttribute('inert', ''); else e.removeAttribute('inert'); } }
  { const cerrarMenuOriginal = menu.close.bind(menu); menu.close = (...x) => { detrasDelMenu(false); return cerrarMenuOriginal(...x); }; menu.addEventListener('close', () => detrasDelMenu(false)); }
  function abrirMenu(seccion) {
    // Sin ventana «modal»: el botón de fuera ya tapa lo de detrás, y el teléfono no tiene que rehacer la pantalla entera para el lector.
    if (!menu.open) { menu.show(); menuAbierto = performance.now(); detrasDelMenu(true); }
    const a = seccion != null && menu.querySelector('nav a[href="#/' + seccion + '"]');
    // Al abrirlo, el lector cae en la primera opción (o en la sección de la que se vuelve): desde ahí se recorren deslizando a la derecha.
    (a || menu.querySelector('nav a:not([hidden])') || $('#menuTitulo')).focus();
  }
  /**
   * La pantalla de la que cuelga esta: adonde lleva «Volver» cuando no hay pantalla anterior en la pila. Pasa cuando el teléfono ha vuelto a cargar la aplicación
   * por su cuenta (lo hace al tenerla un rato en segundo plano) o se ha abierto directamente por una partida. Cada pantalla puede decirlo (App.arriba); si no, se deduce de la ruta.
   */
  function pantallaDeArriba(aqui) {
    if (App.arriba != null) return App.arriba;
    const p = aqui.split('/'); if (CUELGA[p[0]]) return CUELGA[p[0]];
    if ((p[0] === 'ajustes' || p[0] === 'ayuda' || p[0] === 'bases' || p[0] === 'problemas') && p.length > 1) return p.slice(0, -1).join('/');
    if (p[0] === 'base' || p[0] === 'juego') return 'bases';
    if (p[0] === 'clasificacion') return p.length > 2 ? p.slice(0, 2).join('/') : 'torneo/' + p[1];
    return '';
  }
  // La X de arriba a la derecha: en las secciones del menú y en todo lo que cuelga de ellas, sale de golpe a la pantalla en la que se estaba antes de entrar
  // (la partida, si se vino de una partida; si no, los torneos), sin ir volviendo paso a paso.
  btnCerrar.addEventListener('click', () => {
    let i = pila.length - 1; while (i >= 0 && DE_PASO.includes(pila[i].split('/')[0])) i--;
    abiertaDelMenu = null;
    if (i < 0) { reemplazar(''); return; }
    const pasos = pila.length - 1 - i;
    conPermiso(pila[i], () => { pila.length = i + 2; fijarSentido(-1); history.go(-pasos); }, true);
  });
  btnAtras.addEventListener('click', () => {
    const aqui = rutaActual();
    if (pila.length > 1) conPermiso(pila[pila.length - 2], () => { if (DEL_MENU.includes(aqui) && abiertaDelMenu === aqui) menuTras = aqui; fijarSentido(-1); history.back(); }, true);
    else reemplazar(pantallaDeArriba(aqui));
  });
  // ---------- Nada se mueve detrás de un menú ----------
  // Con un menú o una ventana abiertos, lo que llega de internet (la lista de torneos, jugadas nuevas, relojes) y las preguntas de la aplicación esperan a que se cierre:
  // si la pantalla de detrás cambia, o sale otra ventana encima, el lector pierde el sitio en el que estaba.
  const conVentana = () => menu.open || dlg.open;
  function libre() {
    if (!conVentana()) return Promise.resolve();
    return new Promise((ok) => {
      const mirar = () => setTimeout(() => { if (conVentana()) return; menu.removeEventListener('close', mirar); dlg.removeEventListener('close', mirar); ok(); }, 60);
      menu.addEventListener('close', mirar); dlg.addEventListener('close', mirar);
    });
  }

  // ---------- Toques repetidos ----------
  // Un toque de más al abrir un torneo caía en la pantalla nueva, justo sobre una mesa, y la abría sin haberla elegido. Una pantalla o una ventana que acaba de salir
  // no atiende toques durante un instante, ni los que empezaron antes de que saliera.
  let bajada = null, menuAbierto = -1e4;
  document.addEventListener('pointerdown', () => { bajada = performance.now(); }, { capture: true, passive: true });
  document.addEventListener('click', (e) => {
    const ahora = performance.now(), empezo = bajada != null && ahora - bajada < 1500 ? bajada : ahora; bajada = null;
    const enVista = vista.contains(e.target) || btnAtras.contains(e.target), enDlg = dlg.contains(e.target), enMenu = menu.contains(e.target);
    if ((enVista && (ahora - puesta < (document.documentElement.classList.contains('enPartida') ? 200 : 450) || empezo < puesta)) || (enDlg && (ahora - abierta < 300 || empezo < abierta)) || (enMenu && (ahora - menuAbierto < 300 || empezo < menuAbierto))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  $('#btnMenu').addEventListener('click', () => abrirMenu(null));
  menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('[data-cerrar]')) { menu.close(); $('#btnMenu').focus({ preventScroll: true }); } else if (e.target.closest('a')) {
    e.preventDefault(); const ruta = e.target.closest('a').getAttribute('href').slice(2); menu.close(); abiertaDelMenu = ruta; ir(ruta);
  } });
  /** El gesto de atrás del teléfono. No se puede impedir: si hay una partida sin guardar, se vuelve a poner la pantalla en el historial y se pregunta. */
  function alMoverse() {
    const destino = rutaActual(); if (destino === hashVisto) return;
    if (sentido == null && guardia && guardia.sucia() && destino !== guardia.ruta && !DE_CONSULTA.test(destino) && !deBusqueda(destino, true)) {
      history.pushState(null, '', '#/' + hashVisto);
      conPermiso(destino, () => { fijarSentido(-1); history.back(); }, true);
      return;
    }
    navegar();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.close(); $('#btnMenu').focus(); } });
  // El sonido solo puede arrancar dentro de un toque. Con VoiceOver el doble toque llega como «click», así que se escuchan todos.
  // Solo donde hay algo que sonar: ponerlo en marcha hace que el teléfono cambie de modo de audio, y eso deja al lector de pantalla esperando. En el menú y en las listas no se toca.
  // En las partidas y al colocar piezas lo pide el propio visor, solo cuando algo va a sonar (la primera jugada que se pasa, o Final).
  const CON_SONIDO = /^(reloj|crono)(\/|$)/;
  for (const tipo of ['click', 'touchend', 'pointerup', 'keydown']) document.addEventListener(tipo, (e) => {
    if (!CON_SONIDO.test(rutaActual()) || conVentana() || (e.target.closest && e.target.closest('header.barra'))) return;
    const t = performance.now(); window.Sonido.despertar(); const d = performance.now() - t; if (d > 5) apuntar('sonido en marcha: ' + Math.round(d) + ' ms');
  }, { capture: true, passive: true });

  /**
   * Red de seguridad, solo Android (V82): si la aplicación instalada sigue ocupando la pantalla de punta a punta y el teléfono no dice cuánto tapan sus barras
   * (env(safe-area-inset-*) a cero), se deja un hueco fijo arriba y abajo. --xt y --xb solo existen aquí; en los demás teléfonos los estilos no cambian.
   */
  function huecoDeBarras() {
    if (!document.documentElement.classList.contains('dibujado') || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
    const r = document.documentElement.style, sonda = el('div', { style: 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)' });
    document.body.append(sonda); const c = getComputedStyle(sonda), dichas = parseFloat(c.paddingTop) + parseFloat(c.paddingBottom); sonda.remove();
    const instalada = !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches), tapada = instalada && !dichas && window.innerHeight >= screen.height - 6;
    if (tapada) { r.setProperty('--xt', window.innerWidth > window.innerHeight ? '24px' : '36px'); r.setProperty('--xb', window.innerWidth > window.innerHeight ? '24px' : '48px'); }
    else { r.removeProperty('--xt'); r.removeProperty('--xb'); }
  }
  function medirBarra() { const b = $('header.barra'); if (b) document.documentElement.style.setProperty('--altoBarra', b.offsetHeight + 'px'); }
  function arrancar() {
    aplicarAjustes(); huecoDeBarras(); medirBarra(); window.addEventListener('resize', () => { huecoDeBarras(); medirBarra(); });
    window.addEventListener('popstate', alMoverse); window.addEventListener('hashchange', alMoverse);
    navegar().then(libre).then(() => { if (window.quitarPresentacion) window.quitarPresentacion(); if (App.alArrancar) App.alArrancar(); copiaAjustes.revisar(); });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      const sw = navigator.serviceWorker, alAbrir = Date.now();
      // En cuanto se toca algo, ya no se vuelve a cargar sola: se haría a mitad de un menú. Queda para la próxima vez que se abra.
      let tocado = false; document.addEventListener('click', () => { tocado = true; }, { capture: true, once: true });
      sw.register('sw.js').catch(() => {});
      // Para usar el motor sin internet: se trae una sola vez, sin prisa y con la aplicación ya en marcha (tres megas y medio).
      setTimeout(async () => {
        try {
          const c = await caches.open('motor-sf19');
          for (const f of ['stockfish-19-lite.js', 'stockfish-19-lite.wasm', 'stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) if (!(await c.match('motor/' + f))) await c.add('motor/' + f);
        } catch (e) { /* sin conexión o sin sitio: se intenta la próxima vez */ }
      }, 8000);
      // Que el teléfono no borre por su cuenta las bases guardadas cuando ande justo de espacio.
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      // El motor de varios hilos necesita que la página llegue servida por sw.js (él le pone el «aislamiento»). La primera vez que se abre la aplicación, o al llegar
      // una versión nueva de sw.js, la página ya estaba cargada sin él: se vuelve a cargar sola, una única vez y solo en los primeros segundos, para no cortar nada a medias.
      sw.addEventListener('controllerchange', () => {
        if (tocado || window.crossOriginIsolated !== false || Date.now() - alAbrir > 12000) return;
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
  // Iniciales pegadas («Sethuraman, S.P.»): la voz española de VoiceOver leía «S.P.» como «servicio público» (Daniel, 20/12/2026).
  // Se separan («S. P.») en todo lo que se lee de un nombre, y así se oye cada inicial.
  const nombreDicho = (s) => String(s == null ? '' : s).replace(/(^|[^\p{L}])(\p{Lu})\.(?=\p{Lu})/gu, '$1$2. ').replace(/(^|[^\p{L}])(\p{Lu})\.(?=\p{Lu})/gu, '$1$2. ');
  const paisDicho = (f) => FEDERACIONES[String(f || '').toUpperCase()] || (f ? String(f).split('').join(' ') : '');

  const App = window.App = {
    foco: null, focoSel: null, arriba: null, tituloDicho, paisDicho, nombreDicho,
    N, $, el, icono, aj, DEFECTO, esAndroid, callarTelefono, ponerAjuste, fondoClaro, vigilar, borradores, portapapeles, rutaActual, sinGuardia() { guardia = null; }, conMarca, conEstado, leer, guardar, decir, decirSeguido, hablando, vocesEnEspanol, vozElegida, opsVozRepro, OPS_VEL_REPRO, ventana, cerrarVentana, elegir, pedirTexto, confirmar, exportar, descargar,
    libre, conVentana, otraVez: () => navegar(), apuntar, informe,
    vibrar() { if (aj.vibracion) window.Sonido.vibrar(); },
    conservado, fichasCerradas, conTurno, pedirPoco, deAntes, horaDe, avisoDeAntes, faltaEspera, conCalma, pedir, pedirReciente, tieneReciente, anotarReciente, mensajeDeError, ErrorDeDatos, rutas, titulo, poner, nombreRonda, cargando, ir, reemplazar, fijarRuta, arrancar, vista, btnLeer, btnPiezas, btnPartida, btnPAnt, btnPSig,
    fechaYHora, soloFecha, resultadoDicho, reloj, relojDicho,
  };
})();

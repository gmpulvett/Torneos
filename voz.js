// Reconocimiento de voz dentro de la aplicación, para el dictado de partidas. No usa el dictado del teléfono: abre el micrófono como en una llamada
// y reconoce la voz aquí mismo, con un reconocedor de vocabulario cerrado (Vosk): solo puede oír las palabras de ajedrez que se le dan.
// Por qué: el dictado del iPhone, desde una página, no deja reabrir el micrófono sin una pulsación, tarda en arrancar y entiende cualquier palabra del idioma
// («Que cuatro» por «Eva cuatro»). Así el micrófono se abre UNA vez, no se cierra hasta que se pulsa parar, y nada de lo que se dice sale del teléfono.
// El reconocedor y su modelo (unos 40 megas) se descargan la primera vez y quedan guardados: después funciona sin internet. Ver voz/LICENCIAS.txt.
// Solo se carga al entrar en la pantalla de dictado.
(function (root) {
  'use strict';
  const V = '3';   // cambia solo si cambian los archivos de la carpeta voz (no con cada versión de la aplicación)
  const BASE = new URL('voz/', document.baseURI).href;
  const MODELOS = { es: 'modelo-es.tar.gz' };
  // Ajustes del reconocedor, en lugar de los que trae el modelo. Lo que cambia: una frase se da por acabada a los 0,3 s de silencio (el modelo trae 0,5), para que la jugada
  // se apunte antes, y la búsqueda es algo más ligera (beam 10 y 3000 activos, por 11 y 4000), para cargar menos el teléfono. Medido en el banco: acierta lo mismo.
  const CONF = ['--min-active=200', '--max-active=3000', '--beam=10.0', '--lattice-beam=4.0', '--acoustic-scale=1.0', '--frame-subsampling-factor=3', '--endpoint.silence-phones=1:2:3:4:5:6:7:8:9:10',
    '--endpoint.rule2.min-trailing-silence=0.3', '--endpoint.rule3.min-trailing-silence=0.8', '--endpoint.rule4.min-trailing-silence=1.6'].join('\n') + '\n';
  const AC = root.AudioContext || root.webkitAudioContext;

  let obrero = null, carga = null, idiomaCargado = '', alProgreso = null;
  let flujo = null, ctx = null, fuente = null, nodo = null, mudo = null, sesionAntes = null;
  let recId = '', serie = 0, cuenta = 0, oyente = null, pico = 0, trozos = 0, abiertoEn = 0;
  // Los últimos segundos de sonido, por si hay que repasar un trozo (repasar). muestras: cuántas se le han dado al reconocedor desde que empezó a escuchar; sus tiempos cuentan desde ahí.
  const GUARDA = 14;
  let anillo = [], muestras = 0, frecuenciaDada = 16000;
  const repasos = new Map(), avisos = [];
  let ultimoParcial = '';

  function disponible() {
    return !!(root.Worker && root.WebAssembly && root.indexedDB && AC && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  function alMensaje(e) {
    const m = e.data; if (!m) return;
    if (m.event === 'progreso') { if (alProgreso) alProgreso(m.hecho, m.total); return; }
    if (m.event === 'aviso') { avisos.push(String(m.texto || '')); return; }
    if (m.event === 'error') { const r0 = m.recognizerId && repasos.get(m.recognizerId); if (r0) r0.fin(); else if (oyente && oyente.alError) oyente.alError(String(m.error || '')); return; }
    const rp = m.recognizerId && repasos.get(m.recognizerId);
    if (rp) { if (m.event === 'result' && m.result) { rp.texto.push(m.result.text || ''); rp.palabras = rp.palabras.concat(m.result.result || []); } if (++rp.vistos >= 2) rp.fin(); return; }
    if (!oyente || m.recognizerId !== recId || !m.result) return;
    if (m.event === 'partialresult') { const t = m.result.partial || ''; if (oyente.alParcial && t !== ultimoParcial) { ultimoParcial = t; oyente.alParcial(t); } }
    else if (m.event === 'result') { ultimoParcial = ''; if (oyente.alFinal) oyente.alFinal(m.result.text || '', m.result.result || []); }
  }

  /** Trae el reconocedor y el modelo del idioma (la primera vez, de internet; después, de lo guardado). progreso(hecho, total) solo se llama si hay descarga. */
  function preparar(idioma, progreso) {
    alProgreso = progreso || null;
    if (carga && idiomaCargado === idioma) return carga;
    soltarObrero(); idiomaCargado = idioma;
    const archivo = MODELOS[idioma] || MODELOS.es;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* da igual */ }
    const mia = carga = new Promise((ok, mal) => {
      let w;
      try { w = obrero = new Worker(BASE + 'vosk.worker.js?v=' + V, { type: 'module' }); } catch (e) { mal(e); return; }
      w.onmessage = (e) => {
        const m = e.data; if (!m) return;
        if (m.event === 'load') { w.onmessage = alMensaje; if (m.result) ok(); else mal(new Error('modelo')); return; }
        if (m.event === 'error') { mal(new Error(String(m.error || 'error'))); return; }
        alMensaje(e);
      };
      w.onerror = (e) => { mal(new Error((e && e.message) || 'no arranca el reconocedor')); };
      w.postMessage({ action: 'set', key: 'logLevel', value: -1 });
      // La dirección del modelo no lleva número de versión: el reconocedor guarda el modelo con ese nombre y, si cambiara, lo volvería a descargar.
      // V35: sin ajustes propios (con ellos, en el iPhone de Daniel no salió ninguna frase); se usan los del modelo, como en la V33.
      w.postMessage({ action: 'load', modelUrl: BASE + archivo, wasmUrl: BASE + 'vosk.wasm' });
    });
    mia.catch(() => { if (carga === mia) soltarObrero(); });
    return mia;
  }

  /** Abre el micrófono. Hay que llamarla dentro de la pulsación del botón. Devuelve { frecuencia, via, etiqueta, estado }. */
  async function abrirMicro() {
    cerrarMicro();
    const mia = ++serie;
    // En iPhone la aplicación pone el sonido en modo «solo reproducir» (para que las piezas suenen con el teléfono en silencio) y así no se puede grabar.
    try { if (navigator.audioSession) { sesionAntes = navigator.audioSession.type; navigator.audioSession.type = 'play-and-record'; } } catch (e) { /* como esté */ }
    // El sonido se crea y se arranca aquí, todavía dentro de la pulsación: fuera de ella un iPhone puede no dejarlo arrancar.
    let c = ctx = new AC({ latencyHint: 'interactive' });
    try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* se mira abajo */ }
    let f;
    try { f = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }); }
    catch (e) { if (mia === serie) cerrarMicro(); throw e; }
    if (mia !== serie) { f.getTracks().forEach((t) => t.stop()); throw new Error('cancelado'); }
    flujo = f;
    // Al abrirse el micrófono el teléfono cambia de modo de sonido y puede dejar parado lo que ya estaba en marcha: se le vuelve a dar cuerda y, si no anda, se hace otro
    // (con el micrófono ya abierto, el teléfono deja arrancar el sonido sin otra pulsación).
    const anda = async (x) => { if (x.state === 'running') return true; try { await Promise.race([x.resume(), new Promise((ok) => setTimeout(ok, 1200))]); } catch (e) { /* no anda */ } return x.state === 'running'; };
    let rehecho = false;
    if (!(await anda(c)) && mia === serie) { try { c.close(); } catch (e) { /* ya cerrado */ } c = ctx = new AC({ latencyHint: 'interactive' }); rehecho = true; await anda(c); }
    if (mia !== serie) throw new Error('cancelado');
    fuente = c.createMediaStreamSource(f);
    let via = 'worklet';
    try {
      if (!c.audioWorklet || !root.AudioWorkletNode) throw new Error('sin worklet');
      await c.audioWorklet.addModule(BASE + 'captura.js?v=' + V);
      if (mia !== serie) throw new Error('cancelado');
      nodo = new root.AudioWorkletNode(c, 'captura', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      nodo.port.onmessage = (e) => { if (mia === serie) dar(e.data, c.sampleRate); };
    } catch (e) {
      if (mia !== serie) throw e;
      via = 'procesador';
      nodo = c.createScriptProcessor(4096, 1, 1);
      nodo.onaudioprocess = (ev) => { if (mia === serie) dar(new Float32Array(ev.inputBuffer.getChannelData(0)), c.sampleRate); };
    }
    // El sonido tiene que acabar en la salida para que el teléfono lo haga pasar; con el volumen a cero no se oye nada.
    mudo = c.createGain(); mudo.gain.value = 0; fuente.connect(nodo); nodo.connect(mudo); mudo.connect(c.destination);
    const pista = f.getAudioTracks()[0];
    const corte = (que) => { if (mia === serie && oyente && oyente.alCorte) oyente.alCorte(que); };
    if (pista) pista.addEventListener('ended', () => corte('el teléfono ha cerrado el micrófono'));
    c.addEventListener('statechange', () => {
      if (mia !== serie || c.state === 'running' || c.state === 'closed') return;
      // Una llamada u otra aplicación interrumpe el sonido: se intenta seguir; si no se puede, se avisa.
      setTimeout(() => { if (mia !== serie || c.state === 'running') return; c.resume().catch(() => {}); setTimeout(() => { if (mia === serie && c.state !== 'running') corte('sonido interrumpido (' + c.state + ')'); }, 1200); }, 300);
    });
    pico = 0; trozos = 0; abiertoEn = performance.now();
    return (infoMicro = { frecuencia: c.sampleRate, via: via + (rehecho ? ', sonido rehecho' : ''), etiqueta: pista ? pista.label : '', estado: c.state });
  }
  /**
   * ¿Sigue abierto y andando el micrófono? (V62, Daniel 21/12/2026: el dictado en pausa ya no cierra el micrófono, porque al volver a abrirlo iOS pide permiso otra vez y
   * el cambio de modo de sonido deja a VoiceOver fuera de la página. Se cierra al salir de la pantalla o de la aplicación.)
   */
  // V63: además tiene que seguir llegando sonido (en iPhone el sonido puede quedarse «en marcha» pero parado): si no llega desde hace más de un segundo y medio, no vale
  // y se abre de nuevo, todavía dentro de la pulsación.
  let infoMicro = null, ultimoTrozo = 0;
  function microAbierto() { try { return !!(flujo && ctx && ctx.state === 'running' && performance.now() - ultimoTrozo < 1500 && flujo.getAudioTracks().some((t) => t.readyState === 'live' && !t.muted)); } catch (e) { return false; } }
  /** Para el informe: cómo está el micrófono ahora. */
  function comoEsta() {
    try { const t = flujo && flujo.getAudioTracks()[0]; return 'sonido ' + (ctx ? ctx.state : 'cerrado') + ', pista ' + (t ? t.readyState + (t.muted ? ' silenciada' : '') : 'ninguna') + ', último sonido hace ' + (ultimoTrozo ? Math.round(performance.now() - ultimoTrozo) + ' ms' : 'nunca') + (navigator.audioSession ? ', sesión ' + navigator.audioSession.type : ''); } catch (e) { return '?'; }
  }
  function datosMicro() { return Object.assign({}, infoMicro || {}, { via: ((infoMicro && infoMicro.via) || '') + ', ya abierto', estado: ctx ? ctx.state : 'cerrado' }); }

  /** Un trozo de sonido camino del reconocedor. */
  function dar(datos, frecuencia) {
    trozos++; ultimoTrozo = performance.now();
    let p = 0; for (let i = 0; i < datos.length; i += 8) { const v = datos[i] < 0 ? -datos[i] : datos[i]; if (v > p) p = v; }
    if (p > pico) pico = p;
    if (!obrero || !recId) return;
    for (let i = 0; i < datos.length; i++) datos[i] *= 32768;
    anillo.push({ i0: muestras, d: datos.slice(0) }); muestras += datos.length; frecuenciaDada = frecuencia;
    while (anillo.length && muestras - anillo[0].i0 > GUARDA * frecuencia) anillo.shift();
    obrero.postMessage({ action: 'audioChunk', recognizerId: recId, data: datos, sampleRate: frecuencia }, [datos.buffer]);
  }

  /**
   * Empieza a reconocer lo que llega del micrófono (ya abierto y con el reconocedor ya preparado). palabras: las frases que se pueden oír (lo demás llega como «[unk]»).
   * op.alFinal(texto, palabras[{ word, conf, start, end }]) al acabar cada frase; op.alParcial(texto) mientras se habla; op.alCorte(motivo); op.alError(texto).
   */
  function escuchar(palabras, op) {
    if (!obrero || (!ctx && !(op && op.frecuencia))) throw new Error('sin preparar');
    dejarDeEscuchar();
    oyente = op || {}; const id = 'r' + (++cuenta);
    obrero.postMessage({ action: 'create', recognizerId: id, sampleRate: ctx ? ctx.sampleRate : oyente.frecuencia || 16000, grammar: JSON.stringify(palabras.concat('[unk]')) });
    obrero.postMessage({ action: 'set', recognizerId: id, key: 'words', value: true });
    recId = id; anillo = []; muestras = 0;
  }
  /**
   * Repaso: vuelve a reconocer el trozo de sonido que va del segundo t0 al t1 (tiempos del reconocedor, como los de las palabras de alFinal),
   * pudiendo oír solo las frases dadas. Para cuando la primera escucha no da una jugada: aquí las frases son las jugadas legales de la posición.
   * Devuelve { texto, palabras, ms }; texto vacío si no hay sonido guardado o no se reconoce nada.
   */
  function repasar(t0, t1, frases) {
    const T0 = performance.now(), nada = { texto: '', palabras: [], ms: 0 };
    if (!obrero || !recId || !anillo.length || !frases.length) return Promise.resolve(nada);
    const f = frecuenciaDada, a = Math.max(anillo[0].i0, Math.floor(t0 * f)), b = Math.min(muestras, Math.ceil(t1 * f));
    if (b - a < f * 0.15) return Promise.resolve(nada);
    // El trozo, con algo de silencio detrás para que el reconocedor dé la frase por acabada.
    const d = new Float32Array(b - a + Math.floor(0.7 * f));
    for (const t of anillo) { const x0 = Math.max(a, t.i0), x1 = Math.min(b, t.i0 + t.d.length); if (x1 > x0) d.set(t.d.subarray(x0 - t.i0, x1 - t.i0), x0 - a); }
    const id = 'x' + (++cuenta);
    return new Promise((ok) => {
      const rp = { texto: [], palabras: [], vistos: 0, fin: null };
      const reloj = setTimeout(() => rp.fin(), 5000);
      rp.fin = () => { clearTimeout(reloj); repasos.delete(id); ok({ texto: rp.texto.join(' ').trim(), palabras: rp.palabras, ms: Math.round(performance.now() - T0) }); };
      repasos.set(id, rp);
      obrero.postMessage({ action: 'create', recognizerId: id, sampleRate: f, grammar: JSON.stringify(frases.concat('[unk]')) });
      obrero.postMessage({ action: 'set', recognizerId: id, key: 'words', value: true });
      obrero.postMessage({ action: 'audioChunk', recognizerId: id, data: d, sampleRate: f }, [d.buffer]);
      obrero.postMessage({ action: 'retrieveFinalResult', recognizerId: id });
      obrero.postMessage({ action: 'remove', recognizerId: id });
    });
  }
  function dejarDeEscuchar() {
    if (obrero && recId) { try { obrero.postMessage({ action: 'remove', recognizerId: recId }); } catch (e) { /* ya no está */ } }
    recId = ''; oyente = null; anillo = [];
    for (const rp of Array.from(repasos.values())) rp.fin();
  }
  function devolverSesion() {
    try { if (navigator.audioSession && sesionAntes != null) navigator.audioSession.type = sesionAntes; } catch (e) { /* como esté */ }
    sesionAntes = null;
  }
  /** Cierra el micrófono del todo (el reconocedor queda cargado para la próxima vez). */
  function cerrarMicro() {
    serie++;
    dejarDeEscuchar();
    try { if (nodo) { if (nodo.port) nodo.port.onmessage = null; nodo.onaudioprocess = null; nodo.disconnect(); } } catch (e) { /* nada */ }
    try { if (fuente) fuente.disconnect(); } catch (e) { /* nada */ }
    try { if (mudo) mudo.disconnect(); } catch (e) { /* nada */ }
    if (flujo) flujo.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* ya parada */ } });
    if (ctx) { try { ctx.close(); } catch (e) { /* ya cerrado */ } }
    const habia = !!flujo; flujo = ctx = fuente = nodo = mudo = null;
    if (habia || sesionAntes != null) devolverSesion();
  }
  /** Suelta también el reconocedor (libera su memoria). */
  function soltar() { cerrarMicro(); soltarObrero(); }
  function soltarObrero() {
    recId = '';
    if (obrero) { try { obrero.postMessage({ action: 'terminate' }); } catch (e) { /* nada */ } const w = obrero; setTimeout(() => { try { w.terminate(); } catch (e) { /* nada */ } }, 300); }
    obrero = null; carga = null; idiomaCargado = '';
  }
  /** Para el informe: lo más fuerte que ha llegado del micrófono desde la última consulta (de 0 a 1) y cuántos trozos de sonido. */
  function nivel() { const r = { pico, trozos, estado: ctx ? ctx.state : 'cerrado' }; pico = 0; trozos = 0; return r; }
  /** Para el informe: avisos del reconocedor (no poder guardar el modelo, por ejemplo). Se vacía al leerla. */
  function avisosDados() { return avisos.splice(0); }

  // darAudio: para las pruebas (sonido que no viene del micrófono).
  root.Voz = { disponible, preparar, abrirMicro, microAbierto, datosMicro, comoEsta, escuchar, repasar, dejarDeEscuchar, cerrarMicro, soltar, nivel, avisosDados, darAudio: (d, f) => dar(d, f), abierto: () => !!flujo };
})(typeof window !== 'undefined' ? window : globalThis);

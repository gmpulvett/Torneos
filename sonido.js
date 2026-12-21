// Sonidos: la pieza de madera que se posa (la misma receta del programa de escritorio) y los avisos del reloj.
(function () {
  'use strict';
  const F = 44100;
  let ctx = null, despierto = false, mudo = null, sesionPuesta = false, hechos = {};
  let marcaAudio = 0, marcaReloj = 0, rehechos = 0;
  const esApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esMovil = esApple || /Android/.test(navigator.userAgent);

  function azarDe(semilla) { let a = semilla >>> 0; return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function tonos(onda, desde, lista, tono, fuerza, azar) {
    const inicio = Math.floor(desde * F);
    for (const [f, a, apagado] of lista) {
      let angulo = azar() * 0.6;
      const largo = Math.min(onda.length - inicio, Math.floor(apagado * 7 * F));
      for (let i = 0; i < largo; i++) {
        const t = i / F;
        angulo += (2 * Math.PI * f * tono) / F;
        onda[inicio + i] += Math.sin(angulo) * a * fuerza * Math.min(1, t / 0.001) * Math.exp(-t / apagado);
      }
    }
  }
  function ruido(onda, desde, fuerza, apagado, desdeHz, hastaHz, azar) {
    const inicio = Math.floor(desde * F), largo = Math.min(onda.length - inicio, Math.floor(apagado * 8 * F));
    const kA = 1 - Math.exp((-2 * Math.PI * hastaHz) / F), kG = 1 - Math.exp((-2 * Math.PI * desdeHz) / F);
    let bajo = 0, bajo2 = 0, muyBajo = 0;
    for (let i = 0; i < largo; i++) {
      const t = i / F, blanco = azar() * 2 - 1;
      bajo += kA * (blanco - bajo); bajo2 += kA * (bajo - bajo2); muyBajo += kG * (bajo2 - muyBajo);
      onda[inicio + i] += (bajo2 - muyBajo) * fuerza * 3 * Math.min(1, t / 0.0004) * Math.exp(-t / apagado);
    }
  }
  function posar(onda, desde, tono, fuerza, azar) {
    tonos(onda, desde, [[118, 0.55, 0.03], [176, 0.8, 0.028], [243, 0.9, 0.024], [310, 0.7, 0.021], [402, 0.6, 0.017], [515, 0.5, 0.014],
      [640, 0.45, 0.012], [810, 0.45, 0.01], [1050, 0.36, 0.0075], [1400, 0.22, 0.0055], [1900, 0.1, 0.004]], tono, fuerza, azar);
    ruido(onda, desde, fuerza * 0.5, 0.007, 150, 1100, azar);
    ruido(onda, desde, fuerza * 0.14, 0.0018, 1000, 3500, azar);
  }
  function choque(onda, desde, tono, fuerza, azar) {
    tonos(onda, desde, [[480, 0.45, 0.012], [690, 0.75, 0.011], [930, 0.8, 0.009], [1280, 0.6, 0.007], [1750, 0.35, 0.005], [2300, 0.16, 0.0035]], tono, fuerza, azar);
    ruido(onda, desde, fuerza * 0.45, 0.0045, 500, 2400, azar);
    ruido(onda, desde, fuerza * 0.1, 0.0013, 2000, 6000, azar);
    posar(onda, desde + 0.016, tono * 0.94, fuerza * 0.8, azar);
  }
  /** El altavoz de un móvil apenas reproduce los graves: se refuerza la parte media y aguda para que el golpe se oiga. */
  function aclarar(onda, cuanto) {
    const k = 1 - Math.exp((-2 * Math.PI * 450) / F); let bajo = 0;
    for (let i = 0; i < onda.length; i++) { bajo += k * (onda[i] - bajo); onda[i] += (onda[i] - bajo) * cuanto; }
  }
  /** empuje: en móviles el golpe se comprime para que suene más fuerte con el mismo tope (se oye aunque el lector esté hablando). */
  function rematar(onda, pico, empuje) {
    let max = 0; for (const v of onda) max = Math.max(max, Math.abs(v));
    const escala = max > 0 ? 1 / max : 0, cola = (F * 12) / 1000, n = onda.length, techo = empuje ? Math.tanh(empuje) : 1;
    const s = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = onda[i] * escala; s[i] = (empuje ? Math.tanh(v * empuje) / techo : v) * pico * Math.min(1, (n - i) / cola); }
    return s;
  }
  // tipo: 'jugada', 'captura' o 'enroque'. toma: de 0 a 3, cambia un poco el tono para que no suene siempre igual.
  function crearPieza(tipo, toma) {
    const tono = [1.0, 0.972, 1.031, 0.988][toma % 4], fuerza = [1.0, 0.93, 0.96, 0.89][toma % 4];
    const azar = azarDe(1509 + toma * 31 + tipo.length * 7);
    const onda = new Float64Array(Math.floor(F * (tipo === 'enroque' ? 0.34 : 0.19)));
    if (tipo === 'captura') choque(onda, 0, tono, fuerza, azar);
    else if (tipo === 'enroque') { posar(onda, 0, tono * 0.97, 0.95 * fuerza, azar); posar(onda, 0.15, tono * 1.06, 0.82 * fuerza, azar); }
    else posar(onda, 0, tono, fuerza, azar);
    if (esMovil) aclarar(onda, 1.6);
    return rematar(onda, esMovil ? 0.98 : (tipo === 'captura' ? 0.97 : 0.9) * fuerza, esMovil ? 2.6 : 0);
  }
  // V73: el pulsador del reloj de ajedrez (un clic seco, como el botón de un reloj de verdad) y el acierto de los problemas, suave, como una marimba
  // (el de la V65, dos pitidos, no gustaba: «no tiene nada que ver»).
  function crearPulsador() {
    const azar = azarDe(4242), onda = new Float64Array(Math.floor(F * 0.09));
    ruido(onda, 0, 0.9, 0.0025, 1500, 6000, azar);
    tonos(onda, 0, [[210, 0.9, 0.012], [420, 0.5, 0.008], [1350, 0.35, 0.004]], 1, 1, azar);
    ruido(onda, 0.004, 0.4, 0.006, 300, 1800, azar);
    if (esMovil) aclarar(onda, 1.2);
    return rematar(onda, esMovil ? 0.95 : 0.85, esMovil ? 2 : 0);
  }
  // Tiempo agotado: «ding dong» corto que baja (mi, do), suave; elegido por Daniel entre tres (21/12/2026).
  function crearBandera() {
    const onda = new Float64Array(Math.floor(F * 0.6));
    for (const [t0, hz] of [[0, 659.25], [0.18, 523.25]]) {
      const ini = Math.floor(t0 * F);
      for (let i = 0; i < F * 0.42 && ini + i < onda.length; i++) { const t = i / F; onda[ini + i] += Math.min(1, t / 0.005) * (Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / 0.15) + 0.2 * Math.sin(4 * Math.PI * hz * t) * Math.exp(-t / 0.06)); }
    }
    return rematar(onda, 0.5);
  }
  function crearAcierto() {
    const azar = azarDe(777), onda = new Float64Array(Math.floor(F * 0.75));
    tonos(onda, 0, [[523.25, 0.8, 0.16], [2093, 0.1, 0.03]], 1, 1, azar);
    tonos(onda, 0.11, [[783.99, 0.85, 0.22], [3136, 0.08, 0.03]], 1, 1, azar);
    return rematar(onda, 0.6);
  }
  // Avisos del reloj: dos notas al empezar; una nota grave y larga al caer la bandera.
  function crearAviso(notas) {
    const total = notas.reduce((m, n) => Math.max(m, n[1] + n[2]), 0), onda = new Float64Array(Math.floor(F * total));
    for (const [hz, desde, dura] of notas) {
      const ini = Math.floor(desde * F), largo = Math.floor(dura * F);
      for (let i = 0; i < largo; i++) {
        const t = i / F, env = Math.min(1, t / 0.01) * Math.min(1, (dura - t) / 0.06);
        onda[ini + i] += (Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(4 * Math.PI * hz * t)) * env;
      }
    }
    return rematar(onda, 0.8);
  }

  /** Un archivo de sonido de medio segundo de silencio, para la etiqueta de audio de abajo. */
  function silencio() {
    const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), t = (o, x) => { for (let i = 0; i < x.length; i++) b.setUint8(o + i, x.charCodeAt(i)); };
    t(0, 'RIFF'); b.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); t(36, 'data'); b.setUint32(40, n, true);
    for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  }
  /**
   * iPhone y iPad callan los sonidos de una página cuando el interruptor lateral está en silencio.
   * Dos remedios: decirle al sistema que esto es reproducción (iPhone recientes) y, donde eso no existe,
   * mantener una etiqueta de audio en silencio, que pone al sistema en ese mismo modo.
   */
  // Ajuste «Sonar aunque el iPhone esté en silencio». Activado (como siempre): modo de reproducción, que suena con el interruptor en silencio pero
  // hace que el iPhone trate la aplicación como un reproductor (los botones de volumen y la voz del lector cambian de nivel al arrancar el sonido).
  // Desactivado: modo «de ambiente»: el sonido se mezcla con lo demás sin tocar el volumen, y calla con el interruptor en silencio. Se lee al abrir la aplicación.
  let enSilencio = true;
  try { const a = JSON.parse(localStorage.getItem('tv.ajustes') || '{}'); if (a && a.sonarEnSilencio === false) enSilencio = false; } catch (e) { /* como siempre */ }
  function saltarSilencio() {
    if (!esApple) return;
    if (!enSilencio) { try { if (navigator.audioSession && !sesionPuesta) { sesionPuesta = true; navigator.audioSession.type = 'ambient'; } } catch (e) { /* nada */ } return; }
    // Se pone UNA sola vez y antes de crear el sonido: repetirlo en cada toque reinicia el sonido del teléfono y lo deja mudo.
    try { if (navigator.audioSession) { if (!sesionPuesta) { sesionPuesta = true; navigator.audioSession.type = 'playback'; } return; } } catch (e) { /* se prueba el otro remedio */ }
    try {
      if (!mudo) { mudo = new Audio(silencio()); mudo.loop = true; mudo.setAttribute('playsinline', ''); mudo.setAttribute('aria-hidden', 'true'); }
      if (mudo.paused && !document.hidden) { const p = mudo.play(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* sin remedio en este navegador */ }
  }
  document.addEventListener('visibilitychange', () => { if (mudo && document.hidden) mudo.pause(); });

  /** En iPhone el sonido puede quedarse «en marcha» pero parado por dentro (su reloj no avanza). Entonces se tira y se hace otro. */
  function atascado() {
    if (!ctx || ctx.state !== 'running' || !marcaReloj) return false;
    return performance.now() - marcaReloj > 600 && ctx.currentTime - marcaAudio < 0.05;
  }
  function rehacer() { fondo = null; try { ctx.close(); } catch (e) { /* ya cerrado */ } ctx = null; despierto = false; firme = false; hechos = {}; preparando = false; marcaReloj = 0; rehechos++; }
  function contexto() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      saltarSilencio();
      ctx = new C();
    }
    // 'interrupted' es propio de iPhone: tras una llamada o al volver a la aplicación.
    if (ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* se reintenta en el siguiente toque */ } }
    return ctx;
  }
  /** Dentro de un toque: arranca el sonido. La primera vez toca un instante de silencio, que es lo que de verdad lo desbloquea en iPhone. */
  function despertar() {
    if (atascado()) rehacer();
    const c = contexto(); if (!c) return null;
    saltarSilencio();
    marcaAudio = c.currentTime; marcaReloj = performance.now();
    if (!despierto) { try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); despierto = true; } catch (e) { /* se reintenta */ } }
    preparar();
    return c;
  }
  /**
   * La primera vez que arranca el sonido, el iPhone tarda (a veces un par de segundos) y mientras tanto corta o se salta lo que el lector iba a decir:
   * la primera jugada se perdía y, al volver a pulsar, se oía ya la segunda. Quien va a decir algo justo después de arrancarlo pregunta aquí:
   * null si el sonido ya estaba firme (lo normal); si no, una promesa que se cumple cuando su reloj avanza de verdad (o a los tres segundos, pase lo que pase),
   * con los milisegundos que ha tardado.
   */
  let firme = false, enArranque = null;
  function arranque() {
    if (!ctx) return null;
    if (ctx.state !== 'running') firme = false;
    if (firme) return null;
    if (!enArranque) {
      const c = ctx, t0 = performance.now(), c0 = c.currentTime;
      enArranque = new Promise((ok) => {
        const mirar = () => {
          const pasa = performance.now() - t0, anda = ctx === c && c.state === 'running' && c.currentTime - c0 > 0.04;
          if (anda || ctx !== c || pasa > 3000) {
            // Un respiro más: al iPhone le queda cambiar de modo de sonido cuando el reloj ya anda. Si ha arrancado al instante (ordenador, Android), casi nada.
            setTimeout(() => { firme = ctx === c && c.state === 'running'; enArranque = null; ok(Math.round(performance.now() - t0)); }, pasa > 250 ? 350 : 60);
          } else setTimeout(mirar, 40);
        };
        setTimeout(mirar, 40);
      });
    }
    return enArranque;
  }
  // Los golpes se fabrican de antemano, de uno en uno y en ratos libres, para que al pasar una jugada solo haya que hacerlos sonar.
  let preparando = false;
  function guardar(c, clave, fabricar) { if (!hechos[clave]) { const m = fabricar(); const b = c.createBuffer(1, m.length, F); b.getChannelData(0).set(m); hechos[clave] = b; } }
  function preparar() {
    if (preparando || !ctx) return; preparando = true;
    const cola = []; for (const tipo of ['jugada', 'captura', 'enroque']) for (let t = 0; t < 4; t++) cola.push([tipo, t]);
    const paso = () => {
      const x = cola.shift(); if (!x || !ctx) { preparando = !!ctx && !cola.length; return; }
      try { guardar(ctx, x[0] + x[1], () => crearPieza(x[0], x[1])); } catch (e) { /* se fabricará al usarlo */ }
      setTimeout(paso, 60);
    };
    setTimeout(paso, 300);
  }
  function sonar(c, clave) { const s = c.createBufferSource(); s.buffer = hechos[clave]; s.connect(c.destination); s.start(0); }
  /**
   * Sonido de fondo inaudible mientras se está en una partida (Daniel, 20/12/2026). En iPhone, unos segundos después de que suene una pieza, el teléfono
   * suelta el sonido de la aplicación, y ese cambio cortaba lo que VoiceOver estuviera diciendo («Leer posición» se callaba a las cuatro o cinco piezas,
   * solo si antes habían sonado piezas; sin mover nada, la leía entera). Con un hilo de sonido muy por debajo de lo que se oye, el teléfono no lo suelta
   * y no hay cambio que corte a VoiceOver. Solo en iPhone y iPad con «Sonar aunque el iPhone esté en silencio»; se para al salir de la partida o al ocultar la aplicación.
   */
  let fondo = null;
  const enPartida = () => document.documentElement.classList.contains('enPartida');
  function mantener(si) {
    if (!si) { if (fondo) { try { fondo.stop(); } catch (e) { /* ya parado */ } fondo = null; } return; }
    if (!esApple || !enSilencio || fondo || !ctx || ctx.state !== 'running' || document.hidden) return;
    try {
      const b = ctx.createBuffer(1, F, F), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.0001;
      const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(ctx.destination); s.start(0); fondo = s;
    } catch (e) { fondo = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) mantener(false); });
  function tocar(clave, fabricar) {
    const c = contexto(); if (!c) return;
    try {
      guardar(c, clave, fabricar);
      // Si el sonido todavía está arrancando, se espera a que arranque en vez de perder el golpe.
      if (c.state === 'running') { sonar(c, clave); if (enPartida()) mantener(true); }
      else { const p = c.resume(); if (p && p.then) p.then(() => { sonar(c, clave); if (enPartida()) mantener(true); }, () => {}); else sonar(c, clave); }
    } catch (e) { /* sin sonido: la app sigue */ }
  }
  // ----- Vibración -----
  // Android vibra con su función de siempre. iPhone no la tiene: desde iOS 17.4 un interruptor del sistema da un toque al cambiar, y eso es lo que se usa.
  let palanca = null;
  function vibrar() {
    try {
      if (navigator.vibrate) { navigator.vibrate(12); return; }
      if (!esApple) return;
      if (!palanca) {
        palanca = document.createElement('label'); palanca.setAttribute('aria-hidden', 'true'); palanca.style.display = 'none';
        const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; palanca.append(i); document.head.append(palanca);
      }
      palanca.click();
    } catch (e) { /* sin vibración */ }
  }
  let toma = 0;
  window.Sonido = {
    /** Se llama en el primer toque: los móviles no dejan sonar nada antes. */
    despertar, vibrar, arranque, mantener,
    /** Para la prueba de Ajustes: en qué estado está el sonido de este dispositivo. */
    estado() { const c = contexto(); return !c ? 'sin' : c.state; },
    esApple,
    /** Cuántas veces ha habido que rehacer el sonido por haberse quedado parado. */
    rehechos() { return rehechos; },
    pieza(tipo) { toma = (toma + 1) % 4; tocar(tipo + toma, () => crearPieza(tipo, toma)); },
    inicio() { tocar('inicio', () => crearAviso([[660, 0, 0.12], [880, 0.14, 0.2]])); },
    // V74: al caer la bandera, «ding dong» corto (Daniel descartó los pitidos de la V73, una campana de tres notas y un pitido fijo).
    bandera() { tocar('bandera5', crearBandera); },
    acierto() { tocar('acierto2', crearAcierto); },
    pulsador() { tocar('pulsador', crearPulsador); },
    fin() { tocar('fin', () => crearAviso([[880, 0, 0.15], [880, 0.22, 0.15], [660, 0.44, 0.5]])); },
  };
})();

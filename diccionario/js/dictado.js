// DICTADO: abre el micrófono y devuelve las palabras dichas con sus pausas. No puntúa: eso lo hace el pulido.
// Dos motores intercambiables con la misma forma de usarse; añadir otro es añadir un objeto más a MOTORES.
import * as Voz from './voz-interna.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

/** Motor interno (Vosk): sin internet. */
const interno = {
  id: 'interno', nombre: 'Interno, sin internet',
  disponible: () => Voz.disponible(),
  /** Descarga el reconocedor (solo la primera vez), sin abrir el micrófono. */
  preparar(alProgreso) { return Voz.preparar(alProgreso); },
  async empezar(op) {
    // El micrófono se abre dentro de la pulsación; el reconocedor se carga a la vez y lo dicho mientras tanto no se pierde.
    const micro = Voz.abrirMicro();
    let descargando = false;
    const listo = Voz.preparar((hecho, total) => { if (!descargando) { descargando = true; Voz.cerrarMicro(); } if (op.alProgreso) op.alProgreso(hecho, total); });
    micro.catch(() => {});
    let info;
    try { [info] = await Promise.all([micro, listo]); } catch (e) { Voz.cerrarMicro(); if (descargando) { await listo.catch(() => {}); const err = new Error('descargado'); err.name = 'Descargado'; throw err; } throw e; }
    if (descargando) { Voz.cerrarMicro(); const err = new Error('descargado'); err.name = 'Descargado'; throw err; }
    this.palabras = []; this.parcial = '';
    Voz.escuchar({
      alParcial: (t) => { this.parcial = t; if (op.alParcial) op.alParcial(this.texto() + (t ? ' ' + t : '')); },
      alFinal: (t, ps) => {
        this.parcial = '';
        for (const p of ps) { if (!p.word || p.word === '[unk]' || p.word === '<unk>') continue; const ant = this.palabras[this.palabras.length - 1]; this.palabras.push({ w: p.word, ini: p.start, fin: p.end, pausa: ant ? Math.max(0, Math.round((p.start - ant.fin) * 1000)) : 0 }); }
        if (op.alParcial) op.alParcial(this.texto());
      },
      alCorte: (m) => { if (op.alCorte) op.alCorte(m); }, alError: (m) => { if (op.alCorte) op.alCorte(m); },
    }, info.frecuencia);
  },
  texto() { return this.palabras.map((p) => p.w).join(' '); },
  async parar() { await Voz.terminar(); const r = this.palabras.slice(); Voz.cerrarMicro(); return r; },
  cancelar() { Voz.cerrarMicro(); },
};

/** Motor del navegador (necesita internet en casi todos los teléfonos). */
const navegador = {
  id: 'navegador', nombre: 'Del navegador, con internet',
  disponible: () => !!SR,
  empezar(op) {
    return new Promise((ok, mal) => {
      const r = this.r = new SR(); this.activo = true; this.trozos = []; this.ultimo = 0; let arrancado = false;
      r.lang = /^es/i.test(navigator.language || '') ? navigator.language : 'es-ES'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
      r.onstart = () => { if (!arrancado) { arrancado = true; ok(); } };
      r.onresult = (e) => {
        let parcial = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i], t = res[0].transcript.trim(); if (!t) continue;
          if (res.isFinal) { const ahora = performance.now(); this.trozos.push({ t, pausa: this.trozos.length && ahora - this.ultimo > 1500 ? 1200 : 0 }); this.ultimo = ahora; } else parcial += ' ' + t;
        }
        if (op.alParcial) op.alParcial((this.trozos.map((x) => x.t).join(' ') + parcial).trim());
      };
      r.onerror = (e) => { const c = e.error || ''; if (c === 'no-speech' || c === 'aborted') return; this.activo = false; if (!arrancado) { arrancado = true; mal(new Error(c)); } else if (op.alCorte) op.alCorte(c); };
      r.onend = () => { if (this.activo) { try { r.start(); } catch (e) { this.activo = false; if (op.alCorte) op.alCorte('fin'); } } if (this.alAcabar) { const f = this.alAcabar; this.alAcabar = null; f(); } };
      try { r.start(); } catch (e) { mal(e); }
      setTimeout(() => { if (!arrancado) { arrancado = true; ok(); } }, 1500);
    });
  },
  parar() {
    return new Promise((ok) => {
      this.activo = false;
      const da = () => { const ps = []; for (const tr of this.trozos) tr.t.split(/\s+/).forEach((w, k) => ps.push({ w, pausa: k ? 0 : tr.pausa })); ok(ps); };
      const reloj = setTimeout(() => { this.alAcabar = null; da(); }, 1200);
      this.alAcabar = () => { clearTimeout(reloj); da(); };
      try { this.r.stop(); } catch (e) { clearTimeout(reloj); da(); }
    });
  },
  cancelar() { this.activo = false; try { this.r.abort(); } catch (e) { /* nada */ } },
};

export const MOTORES = { interno, navegador };
/** El motor que toca según el ajuste; si el elegido no existe en este teléfono, el otro. */
export function motorPara(ajuste) {
  const pref = MOTORES[ajuste] || interno;
  if (pref.disponible()) return pref;
  const otro = pref === interno ? navegador : interno;
  return otro.disponible() ? otro : null;
}
/** Quita del principio lo que el propio lector de pantalla dijo al pulsar el botón («Parar»), que el micrófono pudo oír. */
export function quitarEco(palabras) {
  const ECO = ['parar', 'para', 'botón', 'boton', 'dictar', 'dictando'];
  let i = 0;
  while (i < palabras.length && i < 3 && ECO.includes(String(palabras[i].w).toLowerCase().replace(/[.,]/g, '')) && (palabras[i].ini === undefined || palabras[i].ini < 3)) {
    if (palabras[i].w.toLowerCase() === 'para' && i === 0 && palabras.length > 1 && !ECO.includes(String(palabras[1].w).toLowerCase())) break;
    i++;
  }
  const r = palabras.slice(i); if (r.length) r[0] = { ...r[0], pausa: 0 };
  return r;
}

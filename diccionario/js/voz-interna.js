// Reconocimiento de voz DENTRO de la aplicación (Vosk), sin internet: nada de lo que se dice sale del teléfono.
// Es el mismo reconocedor que ya funciona en «Ajedrez en vivo», aquí sin lista cerrada de palabras: oye texto libre en español.
// El reconocedor y su modelo (unos 40 megas) se descargan la primera vez y quedan guardados.
import { CONFIG } from './config.js';

const BASE = new URL(CONFIG.vozBase, document.baseURI).href;
const AC = window.AudioContext || window.webkitAudioContext;
let obrero = null, carga = null, alProgreso = null;
let flujo = null, ctx = null, fuente = null, nodo = null, mudo = null, sesionAntes = null;
let recId = '', serie = 0, cuenta = 0, oyente = null, ultimoTrozo = 0, pico = 0;
let esperaFinal = null;
let cola = [];

export function disponible() {
  return !!(window.Worker && window.WebAssembly && window.indexedDB && AC && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}
function alMensaje(e) {
  const m = e.data; if (!m) return;
  if (m.event === 'progreso') { if (alProgreso) alProgreso(m.hecho, m.total); return; }
  if (m.event === 'error') { if (oyente && oyente.alError) oyente.alError(String(m.error || '')); return; }
  if (!oyente || m.recognizerId !== recId || !m.result) return;
  if (m.event === 'partialresult') { if (oyente.alParcial) oyente.alParcial(m.result.partial || ''); }
  else if (m.event === 'result') { if (oyente.alFinal) oyente.alFinal(m.result.text || '', m.result.result || []); if (esperaFinal) { const f = esperaFinal; esperaFinal = null; f(); } }
}
/** Trae el reconocedor y el modelo (la primera vez, de internet; después, de lo guardado). progreso(hecho, total) solo si hay descarga. */
export function preparar(progreso) {
  alProgreso = progreso || null;
  if (carga) return carga;
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* da igual */ }
  const mia = carga = new Promise((ok, mal) => {
    let w;
    try { w = obrero = new Worker(BASE + 'vosk.worker.js?v=3', { type: 'module' }); } catch (e) { mal(e); return; }
    w.onmessage = (e) => {
      const m = e.data; if (!m) return;
      if (m.event === 'load') { w.onmessage = alMensaje; if (m.result) ok(); else mal(new Error('modelo')); return; }
      if (m.event === 'error') { mal(new Error(String(m.error || 'error'))); return; }
      alMensaje(e);
    };
    w.onerror = (e) => { mal(new Error((e && e.message) || 'no arranca el reconocedor')); };
    w.postMessage({ action: 'set', key: 'logLevel', value: -1 });
    w.postMessage({ action: 'load', modelUrl: BASE + 'modelo-es.tar.gz', wasmUrl: BASE + 'vosk.wasm' });
  });
  mia.catch(() => { if (carga === mia) soltarObrero(); });
  return mia;
}
export const preparado = () => !!obrero && !!carga;

/** Abre el micrófono. Hay que llamarla dentro de la pulsación del botón. */
export async function abrirMicro() {
  cerrarMicro();
  const mia = ++serie; cola = [];
  try { if (navigator.audioSession) { sesionAntes = navigator.audioSession.type; navigator.audioSession.type = 'play-and-record'; } } catch (e) { /* como esté */ }
  let c = ctx = new AC({ latencyHint: 'interactive' });
  try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* se mira abajo */ }
  let f;
  try { f = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }); }
  catch (e) { if (mia === serie) cerrarMicro(); throw e; }
  if (mia !== serie) { f.getTracks().forEach((t) => t.stop()); throw new Error('cancelado'); }
  flujo = f;
  const anda = async (x) => { if (x.state === 'running') return true; try { await Promise.race([x.resume(), new Promise((ok) => setTimeout(ok, 1200))]); } catch (e) { /* no anda */ } return x.state === 'running'; };
  if (!(await anda(c)) && mia === serie) { try { c.close(); } catch (e) { /* ya cerrado */ } c = ctx = new AC({ latencyHint: 'interactive' }); await anda(c); }
  if (mia !== serie) throw new Error('cancelado');
  fuente = c.createMediaStreamSource(f);
  try {
    if (!c.audioWorklet || !window.AudioWorkletNode) throw new Error('sin worklet');
    await c.audioWorklet.addModule(BASE + 'captura.js?v=3');
    if (mia !== serie) throw new Error('cancelado');
    nodo = new window.AudioWorkletNode(c, 'captura', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
    nodo.port.onmessage = (e) => { if (mia === serie) dar(e.data, c.sampleRate); };
  } catch (e) {
    if (mia !== serie) throw e;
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
    setTimeout(() => { if (mia !== serie || c.state === 'running') return; c.resume().catch(() => {}); setTimeout(() => { if (mia === serie && c.state !== 'running') corte('sonido interrumpido'); }, 1200); }, 300);
  });
  return { frecuencia: c.sampleRate };
}
function dar(datos, frecuencia) {
  ultimoTrozo = performance.now();
  let p = 0; for (let i = 0; i < datos.length; i += 8) { const v = datos[i] < 0 ? -datos[i] : datos[i]; if (v > p) p = v; }
  if (p > pico) pico = p;
  for (let i = 0; i < datos.length; i++) datos[i] *= 32768;
  if (!obrero || !recId) {
    // el reconocedor aún se está cargando: el sonido se guarda (hasta medio minuto) para no perder lo primero que se dice
    cola.push({ datos, frecuencia }); let total = 0; for (const c of cola) total += c.datos.length;
    while (cola.length > 1 && total > 30 * frecuencia) total -= cola.shift().datos.length;
    return;
  }
  obrero.postMessage({ action: 'audioChunk', recognizerId: recId, data: datos, sampleRate: frecuencia }, [datos.buffer]);
}
/** Para las pruebas: sonido que no viene del micrófono. */
export function darAudio(datos, frecuencia) { dar(datos, frecuencia); }
export function nivel() { const r = { pico, hace: ultimoTrozo ? performance.now() - ultimoTrozo : -1 }; pico = 0; return r; }

/** Empieza a reconocer texto libre. op.alFinal(texto, palabras[{ word, start, end, conf }]), op.alParcial(texto), op.alCorte(motivo), op.alError(texto). */
export function escuchar(op, frecuencia) {
  if (!obrero) throw new Error('sin preparar');
  dejarDeEscuchar();
  oyente = op || {}; const id = 'r' + (++cuenta);
  obrero.postMessage({ action: 'create', recognizerId: id, sampleRate: frecuencia || (ctx ? ctx.sampleRate : 16000) });
  obrero.postMessage({ action: 'set', recognizerId: id, key: 'words', value: true });
  recId = id;
  for (const c of cola.splice(0)) obrero.postMessage({ action: 'audioChunk', recognizerId: recId, data: c.datos, sampleRate: c.frecuencia }, [c.datos.buffer]);
}
/** Pide lo que quede por reconocer y espera a que llegue (como mucho un segundo y medio). */
export function terminar() {
  if (!obrero || !recId) return Promise.resolve();
  return new Promise((ok) => {
    const reloj = setTimeout(() => { esperaFinal = null; ok(); }, 1500);
    esperaFinal = () => { clearTimeout(reloj); ok(); };
    obrero.postMessage({ action: 'retrieveFinalResult', recognizerId: recId });
  });
}
export function dejarDeEscuchar() {
  if (obrero && recId) { try { obrero.postMessage({ action: 'remove', recognizerId: recId }); } catch (e) { /* ya no está */ } }
  recId = ''; oyente = null; esperaFinal = null;
}
export function cerrarMicro() {
  serie++; cola = [];
  dejarDeEscuchar();
  try { if (nodo) { if (nodo.port) nodo.port.onmessage = null; nodo.onaudioprocess = null; nodo.disconnect(); } } catch (e) { /* nada */ }
  try { if (fuente) fuente.disconnect(); } catch (e) { /* nada */ }
  try { if (mudo) mudo.disconnect(); } catch (e) { /* nada */ }
  if (flujo) flujo.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* ya parada */ } });
  if (ctx) { try { ctx.close(); } catch (e) { /* ya cerrado */ } }
  const habia = !!flujo; flujo = ctx = fuente = nodo = mudo = null;
  if (habia || sesionAntes != null) { try { if (navigator.audioSession && sesionAntes != null) navigator.audioSession.type = sesionAntes; } catch (e) { /* como esté */ } sesionAntes = null; }
}
function soltarObrero() {
  recId = '';
  if (obrero) { try { obrero.postMessage({ action: 'terminate' }); } catch (e) { /* nada */ } const w = obrero; setTimeout(() => { try { w.terminate(); } catch (e) { /* nada */ } }, 300); }
  obrero = null; carga = null;
}
export function soltar() { cerrarMicro(); soltarObrero(); }

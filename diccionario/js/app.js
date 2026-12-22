// Diccionario Pro — pantallas. Aquí solo se pinta y se escucha al usuario: el trabajo lo hacen las piezas
// (pulido, dictado, preguntas, deletreo, memoria, nube), que no saben nada de la pantalla.
import { CONFIG } from './config.js';
import { Lexico } from './lexico.js';
import { Pulidor, describir } from './pulido.js';
import { PERFILES } from './puntuacion.js';
import { aprender, anotar, olvidar, paresVivos } from './memoria.js';
import { interpretar, responder } from './preguntas.js';
import { DUDAS, dudaPorId } from './dudas.js';
import { motorPara, quitarEco } from './dictado.js';
import * as Almacen from './almacen.js';
import * as Nube from './nube.js';
import { decir, enfocar, callar } from './a11y.js';

const $ = (s, r = document) => r.querySelector(s);
const vista = $('#vista'), titulo = $('#titulo'), btnVolver = $('#btnVolver'), btnCerrar = $('#btnCerrar'), btnMenu = $('#btnMenu');

/** Crea un elemento. h('button', { class: 'boton', text: 'Copiar', onclick }) */
function h(tag, attrs = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'hidden') e.hidden = !!v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat()) if (c) e.append(c);
  return e;
}
const etiqueta = (para, texto) => h('label', { for: para, text: texto, 'aria-hidden': 'true' });
const boton = (texto, onclick, clase = '', attrs = {}) => h('button', { type: 'button', class: 'boton ' + clase, text: texto, onclick, ...attrs });

// ---------- estado ----------
const E = {
  lex: new Lexico({}), pulidor: null, listo: false,
  ajustes: { dictado: 'interno', ordenes: true, grande: false },
  memoria: [], codigo: '', sincPendiente: false, sincEstado: '',
  texto: '',                       // lo que hay en el campo de Inicio
  res: null,                       // resultado del pulido en curso
  dictando: null,                  // { motor, donde }
};
E.pulidor = new Pulidor(E.lex);

// ---------- carga de los diccionarios ----------
let cargaLex = null;
function cargarLexico() {
  if (cargaLex) return cargaLex;
  const trae = async (n) => { const r = await fetch('datos/' + n + '.bin'); if (!r.ok) throw new Error(n); return new Uint8Array(await r.arrayBuffer()); };
  cargaLex = (async () => {
    const [formas, nombres] = await Promise.all([trae('formas'), trae('nombres')]);
    E.lex.ponerTabla('formas', formas); E.lex.ponerTabla('nombres', nombres); E.listo = true;
    // significados y sinónimos: después, sin hacer esperar al pulido
    trae('defs').then((b) => E.lex.ponerTabla('defs', b)).catch(() => {});
    trae('propio').then((b) => E.lex.ponerTabla('propio', b)).catch(() => {});
    trae('fon').then((b) => E.lex.ponerTabla('fon', b)).catch(() => {});
    trae('sinos').then((b) => E.lex.ponerTabla('sinos', b)).catch(() => {});
  })();
  cargaLex.catch(() => { cargaLex = null; });
  return cargaLex;
}
async function conLexico() {
  if (E.listo) return true;
  decir('Preparando el diccionario.');
  try { await cargarLexico(); return true; } catch (e) { decir('No se pudo cargar el diccionario. Hace falta internet la primera vez.'); return false; }
}

// ---------- navegación ----------
const PANTALLAS = {};
let pila = [];                     // [{ id, datos, vuelveA }]
function pintar(foco) {
  const p = pila[pila.length - 1]; const def = PANTALLAS[p.id];
  callar();
  const enInicio = p.id === 'inicio';
  btnVolver.hidden = enInicio; btnCerrar.hidden = enInicio; btnMenu.hidden = !enInicio;
  const t = typeof def.titulo === 'function' ? def.titulo(p.datos) : def.titulo;
  titulo.textContent = t; document.title = enInicio ? 'Diccionario Pro' : t + ' — Diccionario Pro';
  vista.replaceChildren(); vista.dataset.pantalla = p.id;
  const dondeFoco = def.pinta(vista, p.datos || {});
  window.scrollTo(0, 0);
  if (foco === 'no') return;
  const el = (foco && document.getElementById(foco)) || dondeFoco || titulo;
  enfocar(el);
}
function ir(id, datos = {}) {
  const act = document.activeElement;
  if (pila.length) pila[pila.length - 1].vuelveA = act && act.id ? act.id : '';
  pararDictado(true);
  pila.push({ id, datos });
  try { history.pushState({ n: pila.length }, ''); } catch (e) { /* sin historial */ }
  pintar();
}
function atras() {
  if (pila.length <= 1) return;
  pararDictado(true);
  const sale = pila.pop(); const def = PANTALLAS[sale.id]; if (def.alSalir) def.alSalir(sale.datos);
  pintar(pila[pila.length - 1].vuelveA || undefined);
}
function volver() { if (pila.length > 1) { try { history.back(); return; } catch (e) { /* sigue */ } atras(); } }
function cerrar() {
  const n = pila.length - 1; if (n <= 0) return;
  pararDictado(true);
  while (pila.length > 1) { const sale = pila.pop(); const def = PANTALLAS[sale.id]; if (def.alSalir) def.alSalir(sale.datos); }
  saltos = n; try { history.go(-n); } catch (e) { saltos = 0; }
  pintar();
}
let saltos = 0;
window.addEventListener('popstate', () => { if (saltos > 0) { saltos = 0; return; } atras(); });
btnVolver.addEventListener('click', volver);
btnCerrar.addEventListener('click', cerrar);
btnMenu.addEventListener('click', () => ir('menu'));

// ---------- dictado (común a Inicio y a Preguntar) ----------
async function alternarDictado(btn, visor, alAcabar) {
  if (E.dictando) { await pararDictado(false); return; }
  if (E.descargando) { decir('El dictado se está descargando. Espera un momento.'); return; }
  const motor = motorPara(E.ajustes.dictado);
  if (!motor) { decir('Este teléfono no permite dictar aquí. Usa el micrófono del teclado.'); return; }
  // La primera vez, el dictado interno se descarga (40 megas) ANTES de abrir el micrófono: así los avisos del lector no se cuelan en lo dictado.
  if (motor.preparar && !E.vozLista) { descargarDictado(motor, visor); return; }
  const d = E.dictando = { motor, btn, visor, alAcabar, abierto: false };
  btn.textContent = 'Parar'; btn.classList.add('activo'); visor.textContent = 'Preparando el micrófono…';
  try {
    await motor.empezar({
      alParcial: (t) => { if (E.dictando === d) visor.textContent = t || 'Escuchando…'; },
      alProgreso: () => { if (E.dictando === d) visor.textContent = 'Descargando el dictado…'; },
      alCorte: () => { if (E.dictando === d) pararDictado(false, 'El micrófono se ha cerrado.'); },
    });
  } catch (e) {
    if (E.dictando !== d) return;
    E.dictando = null; btn.textContent = 'Dictar'; btn.classList.remove('activo'); visor.textContent = '';
    const n = (e && e.name) || '', m = String((e && e.message) || '');
    if (n === 'Descargado') decir('El dictado se ha vuelto a descargar. Pulsa Dictar para empezar.');
    else if (n === 'NotAllowedError' || n === 'SecurityError' || /not-allowed|denied/i.test(m)) decir('Sin permiso para el micrófono. Actívalo en los ajustes del teléfono.');
    else if (n === 'NotFoundError') decir('No encuentro ningún micrófono.');
    else if (navigator.onLine === false && motor.preparar) { E.vozLista = false; Almacen.guardar('vozLista', false); decir('El dictado necesita internet para descargarse otra vez. Mientras, usa el micrófono del teclado.'); }
    else decir('No se pudo empezar a dictar. Usa el micrófono del teclado.');
    return;
  }
  if (E.dictando !== d) { motor.cancelar(); return; }
  d.abierto = true; if (!visor.textContent || /Preparando|Descargando/.test(visor.textContent)) visor.textContent = 'Escuchando…';
}
async function descargarDictado(motor, visor) {
  if (navigator.onLine === false) { decir('La primera vez, el dictado necesita internet para descargarse: son 40 megas. Mientras, usa el micrófono del teclado.'); return; }
  E.descargando = true; let dicho = -1;
  decir('Descargando el dictado. Son 40 megas y solo se hace una vez.'); visor.textContent = 'Descargando el dictado…';
  try {
    await motor.preparar((hecho, total) => {
      if (!total) return; const pc = Math.floor((hecho / total) * 100);
      visor.textContent = 'Descargando el dictado, ' + pc + ' por ciento';
      const tramo = Math.floor(pc / 25) * 25; if (tramo > dicho && tramo > 0 && tramo < 100) { dicho = tramo; decir(tramo + ' por ciento.', { ya: false }); }
    });
    E.vozLista = true; await Almacen.guardar('vozLista', true);
    visor.textContent = ''; decir('Dictado listo. Pulsa Dictar para empezar.');
  } catch (e) { visor.textContent = ''; decir('No se pudo descargar el dictado. Comprueba la conexión y vuelve a pulsar Dictar.'); }
  E.descargando = false;
}
async function pararDictado(cancelar, aviso) {
  const d = E.dictando; if (!d) return;
  E.dictando = null;
  d.btn.textContent = 'Dictar'; d.btn.classList.remove('activo');
  if (cancelar || !d.abierto) { try { d.motor.cancelar(); } catch (e) { /* nada */ } d.visor.textContent = ''; return; }
  d.visor.textContent = 'Un momento…';
  let palabras = [];
  try { palabras = await d.motor.parar(); } catch (e) { palabras = []; }
  d.visor.textContent = '';
  palabras = quitarEco(palabras);
  if (!palabras.length) { decir(aviso || 'No he oído nada.'); return; }
  d.alAcabar(palabras, aviso);
}

// ---------- memoria y nube ----------
async function guardarMemoria() { await Almacen.guardar('memoria', E.memoria); programarSinc(); }
let relojSinc = null;
function programarSinc() { E.sincPendiente = true; Almacen.guardar('sincPendiente', true); clearTimeout(relojSinc); relojSinc = setTimeout(sincronizar, 2500); }
let sincronizando = null;
function sincronizar() {
  if (sincronizando) return sincronizando;
  if (!Nube.disponible() || !E.codigo) { E.sincEstado = 'sin-servicio'; return Promise.resolve({ ok: false, motivo: 'sin-servicio' }); }
  sincronizando = (async () => {
    const r = await Nube.sincronizar(E.codigo, E.memoria);
    if (r.ok) { E.memoria = r.pares; await Almacen.guardar('memoria', E.memoria); E.sincPendiente = false; await Almacen.guardar('sincPendiente', false); E.sincEstado = 'ok'; }
    else E.sincEstado = r.motivo;
    sincronizando = null;
    const p = pila[pila.length - 1]; if (p && p.id === 'memoria') { const s = $('#memEstado'); if (s) s.textContent = textoEstadoNube(); }
    return r;
  })();
  return sincronizando;
}
window.addEventListener('online', () => { if (E.sincPendiente) sincronizar(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && E.sincPendiente) sincronizar(); if (document.hidden) { pararDictado(true); Almacen.guardar('borrador', E.texto); } });
function textoEstadoNube() {
  if (!Nube.disponible()) return 'La memoria está guardada en este teléfono. La copia en la nube todavía no está activada.';
  if (E.sincEstado === 'ok' && !E.sincPendiente) return 'Memoria sincronizada con la nube.';
  if (navigator.onLine === false || E.sincEstado === 'sin-conexion') return 'Sin conexión. La memoria está en el teléfono y se sincronizará al volver internet.';
  if (E.sincEstado === 'codigo') return 'El código no abre la copia de la nube. Revisa el código.';
  return 'Memoria guardada en el teléfono. Pendiente de sincronizar.';
}

// ============================== PANTALLAS ==============================

// ---------- Inicio ----------
PANTALLAS.inicio = {
  titulo: 'Diccionario Pro',
  pinta(v) {
    const area = h('textarea', { id: 'texto', 'aria-label': 'Texto', rows: '6', lang: 'es', autocapitalize: 'sentences', autocomplete: 'off', spellcheck: 'true', enterkeyhint: 'enter' });
    area.value = E.texto;
    const visor = h('div', { class: 'oyendo', 'aria-hidden': 'true' });
    const bBorrar = boton('Borrar texto', () => { E.texto = ''; area.value = ''; bBorrar.hidden = true; guardarBorrador(); decir('Texto borrado.'); enfocar($('#bDictar')); }, '', { id: 'bBorrar', hidden: !E.texto });
    area.addEventListener('input', () => { E.texto = area.value; bBorrar.hidden = !area.value; guardarBorrador(); });
    const bDictar = boton('Dictar', () => alternarDictado(bDictar, visor, async (palabras, aviso) => {
      if (!(await conLexico())) { const t = palabras.map((p) => p.w).join(' '); poner(t); decir(t, { espera: 700 }); return; }
      const r = E.pulidor.pulir('', { palabras, memoria: E.memoria, ordenes: E.ajustes.ordenes });
      poner(r.texto); decir((aviso ? aviso + ' ' : '') + r.texto, { espera: 700 });
    }), '', { id: 'bDictar' });
    const poner = (t) => { const antes = area.value.replace(/\s+$/, ''); area.value = antes ? antes + (/\n$/.test(area.value) ? '\n' : ' ') + t : t; E.texto = area.value; bBorrar.hidden = !area.value; guardarBorrador(); };
    v.append(
      etiqueta('texto', 'Texto'), area, visor,
      h('div', { class: 'fila' }, bDictar, boton('Pulir', pulirAhora, 'primario', { id: 'bPulir' })),
      boton('Preguntar', () => ir('preguntar'), '', { id: 'bPreguntar' }),
      bBorrar,
    );
    return null;                   // en Inicio el foco se queda donde el lector lo ponga
  },
};
// El texto a medio escribir se guarda: si el teléfono cierra la aplicación, al volver sigue ahí.
let relojBorrador = null;
function guardarBorrador() { clearTimeout(relojBorrador); relojBorrador = setTimeout(() => Almacen.guardar('borrador', E.texto), 600); }
async function pulirAhora() {
  const area = $('#texto'); if (area) E.texto = area.value;
  if (!E.texto.trim()) { decir('Escribe o dicta algo primero.'); return; }
  if (!(await conLexico())) return;
  const original = E.texto;
  const r = E.pulidor.pulir(original, { memoria: E.memoria });
  E.res = { id: Date.now(), original, actual: r, vistos: new Set([r.texto]), puntero: 0, copiado: false, enOriginal: false, editando: false, aprendidos: [], ultimoPulido: r };
  guardarEnHistorial();
  ir('pulido');
}
function guardarEnHistorial() {
  const R = E.res; if (!R) return;
  const t = R.enOriginal ? R.original : R.actual.texto;
  Almacen.historialPoner({ id: R.id, fecha: Date.now(), texto: t }).then(() => Almacen.historialLimpiar());
}

// ---------- Texto pulido ----------
const COMBOS = [];
for (const modo of ['normal', 'sinComas', 'desdeCero']) PERFILES.forEach((p, k) => COMBOS.push({ modo, perfil: k }));
PANTALLAS.pulido = {
  titulo: 'Pulido',
  pinta(v) {
    const R = E.res;
    const texto = () => (R.enOriginal ? R.original : R.actual.texto);
    const p = h('p', { id: 'resTexto', class: 'resultado', tabindex: '-1', lang: 'es', text: texto() });
    const hCambios = h('h2', { id: 'hCambios' });
    const lista = h('ul', { class: 'cambios', id: 'listaCambios' });
    const pintaCambios = () => {
      lista.replaceChildren();
      const cs = R.enOriginal ? [] : R.actual.cambios;
      const filas = [];
      for (const c of cs) {
        const li = h('li', {}, h('span', { text: describir(c) }));
        if (c.tipo === 'memoria') li.append(h('button', { type: 'button', class: 'mini', text: 'Olvidar', 'aria-label': 'Olvidar ' + c.de, onclick: () => olvidarPar(c.de, true) }));
        filas.push(li);
      }
      for (const a of R.aprendidos) filas.push(h('li', {}, h('span', { text: a.tipo === 'respetar' ? 'Aprendido: no tocar ' + a.de : 'Aprendido: ' + a.de + ', cambiar por ' + a.a }), h('button', { type: 'button', class: 'mini', text: 'Olvidar', 'aria-label': 'Olvidar ' + a.de, onclick: () => olvidarPar(a.de, false) })));
      if (!R.enOriginal && R.actual.dudas.length) filas.push(h('li', {}, h('span', { text: 'No conozco: ' + R.actual.dudas.join(', ') + '. No lo he tocado.' })));
      const n = cs.filter((c) => c.tipo !== 'puntuacion').length;
      const punt = cs.some((c) => c.tipo === 'puntuacion');
      hCambios.textContent = R.enOriginal ? 'Cambios: ninguno, es tu texto original' : !cs.length ? 'Cambios: ninguno' : 'Cambios: ' + (n ? (n === 1 ? '1 palabra' : n + ' palabras') + (punt ? ' y puntuación' : '') : 'solo puntuación');
      lista.append(...filas);
    };
    const refresca = (aviso) => { p.textContent = texto(); pintaCambios(); bDeshacer.textContent = R.enOriginal ? 'Ver pulido' : 'Deshacer'; guardarEnHistorial(); if (aviso) decir(aviso); };
    const olvidarPar = async (de, repulir) => {
      E.memoria = olvidar(E.memoria, de); await guardarMemoria();
      R.aprendidos = R.aprendidos.filter((a) => a.de !== de);
      if (repulir) { R.actual = E.pulidor.pulir(R.original, { memoria: E.memoria }); R.ultimoPulido = R.actual; R.vistos.add(R.actual.texto); R.enOriginal = false; refresca('Olvidado. ' + R.actual.texto); enfocar(bCopiar); }
      else { refresca('Olvidado.'); enfocar(bCopiar); }
    };
    const bCopiar = boton('Copiar', async () => {
      const ok = await copiar(texto());
      if (ok) { R.copiado = true; decir('Copiado.'); } else decir('No se pudo copiar.');
    }, 'primario enorme', { id: 'bCopiar' });
    const bDeNuevo = boton('Pulir de nuevo', () => {
      for (let k = 0; k < COMBOS.length; k++) {
        R.puntero = (R.puntero + 1) % COMBOS.length; const c = COMBOS[R.puntero];
        const r = E.pulidor.pulir(R.original, { memoria: E.memoria, perfil: c.perfil, modo: c.modo });
        if (R.vistos.has(r.texto) || r.texto === R.original) continue;
        R.vistos.add(r.texto); R.actual = r; R.ultimoPulido = r; R.enOriginal = false; refresca('Otra forma. ' + r.texto); return;
      }
      decir('No hay más formas de puntuarlo.');
    }, '', { id: 'bDeNuevo' });
    const bDeshacer = boton('Deshacer', () => {
      R.enOriginal = !R.enOriginal;
      refresca(R.enOriginal ? 'Tu texto original. ' + R.original : 'Texto pulido. ' + R.actual.texto);
    }, '', { id: 'bDeshacer' });
    const zona = h('div', { class: 'lista' });
    const bEditar = boton('Editar', () => {
      const area = h('textarea', { id: 'resEdit', 'aria-label': 'Editar texto', rows: '6', lang: 'es', autocapitalize: 'sentences', autocomplete: 'off' }); area.value = texto();
      const antes = texto();
      const fin = (guardar) => {
        if (guardar && area.value.trim() && area.value !== antes) {
          const nuevos = R.enOriginal ? [] : aprender(antes, area.value, R.actual.mapa);
          for (const par of nuevos) { E.memoria = anotar(E.memoria, par); R.aprendidos = R.aprendidos.filter((a) => a.de !== par.de).concat(par); }
          if (nuevos.length) guardarMemoria();
          R.actual = { ...R.actual, texto: area.value, mapa: [], cambios: R.enOriginal ? [] : R.actual.cambios }; R.enOriginal = false; R.vistos.add(area.value);
          editor.replaceWith(p); barra.hidden = false; zonaCambios.hidden = false;
          refresca(nuevos.length ? 'Guardado. He aprendido: ' + nuevos.map((x) => (x.tipo === 'respetar' ? 'no tocar ' + x.de : x.de + ' por ' + x.a)).join('; ') + '.' : 'Guardado.');
        } else { editor.replaceWith(p); barra.hidden = false; zonaCambios.hidden = false; decir('Sin cambios.'); }
        enfocar(bCopiar);
      };
      const editor = h('div', { class: 'lista' }, etiqueta('resEdit', 'Editar texto'), area, h('div', { class: 'fila' }, boton('Listo', () => fin(true), 'primario', { id: 'bListo' }), boton('Cancelar', () => fin(false), '', { id: 'bCancelar' })));
      p.replaceWith(editor); barra.hidden = true; zonaCambios.hidden = true; enfocar(area);
    }, '', { id: 'bEditar' });
    const barra = h('div', { class: 'lista' }, bCopiar, h('div', { class: 'fila' }, bDeNuevo, bDeshacer), bEditar);
    const zonaCambios = h('div', { class: 'lista' }, hCambios, lista);
    void zona;
    pintaCambios(); bDeshacer.textContent = R.enOriginal ? 'Ver pulido' : 'Deshacer';
    v.append(p, barra, zonaCambios);
    return p;                      // el foco va al texto pulido: el lector lo lee entero una vez
  },
  alSalir() {
    const R = E.res; if (!R) return;
    if (R.copiado) E.texto = '';                                   // ya está copiado: el campo queda limpio para el siguiente
    else E.texto = R.enOriginal ? R.original : R.actual.texto;      // si no, se sigue trabajando sobre lo último
    guardarBorrador();
  },
};
async function copiar(texto) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(texto); return true; } } catch (e) { /* plan B */ }
  try {
    const a = h('textarea', { 'aria-hidden': 'true', tabindex: '-1', style: 'position:fixed;top:0;left:0;opacity:0;font-size:16px' }); a.value = texto; document.body.append(a);
    const act = document.activeElement; a.select(); a.setSelectionRange(0, texto.length); const ok = document.execCommand('copy'); a.remove(); if (act && act.focus) act.focus(); return ok;
  } catch (e) { return false; }
}

// ---------- Preguntar ----------
PANTALLAS.preguntar = {
  titulo: 'Preguntar',
  pinta(v, datos) {
    const palabra = h('input', { id: 'pPalabra', 'aria-label': 'Palabra', type: 'text', lang: 'es', autocapitalize: 'none', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
    const frase = h('input', { id: 'pFrase', 'aria-label': 'Frase, opcional', type: 'text', lang: 'es', autocapitalize: 'none', autocomplete: 'off', enterkeyhint: 'done' });
    palabra.value = datos.palabra || ''; frase.value = datos.frase || '';
    const visor = h('div', { class: 'oyendo', 'aria-hidden': 'true' });
    const resp = h('p', { id: 'pResp', class: 'respuesta', tabindex: '-1', lang: 'es', hidden: !datos.respuesta, text: datos.respuesta || '' });
    let pendiente = '';
    const contesta = async (tipo, op = {}) => {
      let pal = palabra.value.trim(), fr = frase.value.trim();
      const i = interpretar(pal);
      if (i) { pal = i.palabra; if (i.frase) fr = i.frase; if (!tipo) tipo = i.tipo; }
      if (!tipo) tipo = 'escribe';
      // sin palabra: se abre el micrófono para decirla, y al acabar se contesta lo que se pidió
      if (!pal) {
        if (E.dictando) return;
        // el micrófono se abre en el mismo toque (el iPhone lo exige) y el foco va al botón, que ya dice «Parar»
        pendiente = tipo; bDictar.click(); enfocar(bDictar);
        return;
      }
      if (!(await conLexico())) return;
      const r = responder({ lex: E.lex, pulidor: E.pulidor }, tipo, pal, fr, op);
      datos.palabra = palabra.value; datos.frase = frase.value; datos.respuesta = r.texto;
      resp.textContent = r.texto; resp.hidden = false; enfocar(resp);
    };
    palabra.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); contesta(''); } });
    frase.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); contesta(''); } });
    const bDictar = boton('Dictar', () => alternarDictado(bDictar, visor, (palabras) => {
      // fuera lo que el micrófono oye del propio lector al decir el nombre del botón («Parar, botón»)
      const t = palabras.map((p) => p.w).join(' ').replace(/[.,;:!?¿¡]/g, '').trim().replace(/^(?:parar?|parad|pará|para el|parara)(?: bot[oó]n)?(?: |$)/i, '').replace(/^bot[oó]n /i, '').trim();
      const i = interpretar(t);
      const queria = pendiente; pendiente = '';
      if (i) { palabra.value = i.palabra; frase.value = i.frase || ''; contesta(i.tipo); }
      else if (t && queria) { palabra.value = t; contesta(queria, { unaPalabra: true }); }
      else if (t) { palabra.value = t; decir('He oído: ' + t + '. Elige qué quieres saber.', { espera: 700 }); }
      else if (queria) decir('No he oído nada. Pulsa otra vez y di la palabra.');
    }), '', { id: 'pDictar' });
    v.append(
      etiqueta('pPalabra', 'Palabra'), palabra,
      etiqueta('pFrase', 'Frase, opcional'), frase,
      bDictar, visor,
      h('div', { class: 'rejilla' },
        boton('Cómo se escribe', () => contesta('escribe'), '', { id: 'pEscribe' }), boton('Significado', () => contesta('significado'), '', { id: 'pSignificado' }),
        boton('Sinónimos', () => contesta('sinonimos'), '', { id: 'pSinonimos' }), boton('Deletrear', () => contesta('deletrear'), '', { id: 'pDeletrear' })),
      resp,
    );
    return titulo;
  },
};

// ---------- Menú ----------
PANTALLAS.menu = {
  titulo: 'Menú',
  pinta(v) {
    v.append(h('div', { class: 'lista' },
      boton('Historial', () => ir('historial'), 'izq', { id: 'mHistorial' }),
      boton('Dudas típicas', () => ir('dudas'), 'izq', { id: 'mDudas' }),
      boton('Memoria', () => ir('memoria'), 'izq', { id: 'mMemoria' }),
      boton('Ajustes', () => ir('ajustes'), 'izq', { id: 'mAjustes' }),
      boton('Ayuda', () => ir('ayuda'), 'izq', { id: 'mAyuda' })));
    return titulo;
  },
};

// ---------- Historial ----------
const FECHA = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
PANTALLAS.historial = {
  titulo: 'Historial',
  pinta(v) {
    const zona = h('div', { class: 'lista' }); v.append(zona);
    Almacen.historialLista().then((l) => {
      if (!l.length) { zona.append(h('p', { id: 'hVacio', text: 'No hay textos guardados.' })); return; }
      zona.append(boton('Borrar todo', () => ir('borrarHistorial'), 'peligro', { id: 'hBorrarTodo' }));
      for (const e of l) {
        const corto = e.texto.replace(/\s+/g, ' ').slice(0, 70) + (e.texto.length > 70 ? '…' : '');
        zona.append(h('button', { type: 'button', class: 'boton izq', id: 'h' + e.id, onclick: () => ir('textoGuardado', { e }) }, h('span', {}, h('small', { text: FECHA.format(new Date(e.fecha)) + '.' }), document.createTextNode(corto))));
      }
    });
    return titulo;
  },
};
PANTALLAS.borrarHistorial = {
  titulo: 'Borrar historial',
  pinta(v) {
    v.append(h('p', { text: 'Se borrarán todos los textos guardados. La memoria de palabras no se toca.' }),
      boton('Sí, borrar todo', async () => { await Almacen.historialVaciar(); decir('Historial borrado.'); volver(); }, 'peligro', { id: 'bhSi' }),
      boton('No', volver, '', { id: 'bhNo' }));
    return titulo;
  },
};
PANTALLAS.textoGuardado = {
  titulo: 'Texto guardado',
  pinta(v, { e }) {
    const p = h('p', { id: 'tgTexto', class: 'resultado', tabindex: '-1', lang: 'es', text: e.texto });
    v.append(p,
      boton('Copiar', async () => { decir((await copiar(e.texto)) ? 'Copiado.' : 'No se pudo copiar.'); }, 'primario enorme', { id: 'tgCopiar' }),
      boton('Borrar', async () => { await Almacen.historialBorrar(e.id); decir('Borrado.'); volver(); }, 'peligro', { id: 'tgBorrar' }));
    return p;
  },
};

// ---------- Dudas típicas ----------
PANTALLAS.dudas = {
  titulo: 'Dudas típicas',
  pinta(v) { v.append(h('div', { class: 'lista' }, DUDAS.map((d) => boton(d.titulo, () => ir('duda', { id: d.id }), 'izq', { id: 'd-' + d.id })))); return titulo; },
};
PANTALLAS.duda = {
  titulo: (d) => (dudaPorId(d.id) || {}).titulo || 'Duda',
  pinta(v, { id }) { const d = dudaPorId(id); v.append(h('ul', { class: 'lista' }, d.reglas.map((r) => h('li', { class: 'regla', text: r })))); return titulo; },
};

// ---------- Memoria ----------
PANTALLAS.memoria = {
  titulo: 'Memoria',
  pinta(v) {
    const vivos = paresVivos(E.memoria);
    const estado = h('p', { id: 'memEstado', text: textoEstadoNube() });
    const lista = h('ul', { class: 'cambios', id: 'memLista' });
    const pintaLista = () => {
      const l = paresVivos(E.memoria);
      hPares.textContent = l.length ? 'Palabras aprendidas: ' + l.length : 'Todavía no he aprendido ninguna palabra';
      lista.replaceChildren(...l.map((p) => h('li', {}, h('span', { text: p.tipo === 'respetar' ? p.de + ', no tocar' : p.de + ', cambiar por ' + p.a }),
        h('button', { type: 'button', class: 'mini', text: 'Olvidar', 'aria-label': 'Olvidar ' + p.de, onclick: async () => { E.memoria = olvidar(E.memoria, p.de); await guardarMemoria(); pintaLista(); decir('Olvidado.'); enfocar(hPares); } }))));
    };
    const hPares = h('h2', { id: 'memTitulo', tabindex: '-1' });
    void vivos;
    v.append(estado);
    if (Nube.disponible()) v.append(boton('Mi código', () => ir('codigo'), 'izq', { id: 'memCodigo' }), boton('Recuperar con un código', () => ir('recuperar'), 'izq', { id: 'memRecuperar' }));
    v.append(h('p', { class: 'nota', text: 'Si corriges una palabra después de pulir, la recuerdo y la próxima vez la corrijo sola.' }), hPares, lista);
    pintaLista();
    if (E.sincPendiente || !E.sincEstado) sincronizar();
    return titulo;
  },
};
PANTALLAS.codigo = {
  titulo: 'Mi código',
  pinta(v) {
    v.append(h('p', { text: 'Con este código recuperas tu memoria en otro teléfono. Guárdalo y no lo compartas.' }),
      h('p', { id: 'codTexto', class: 'codigo', tabindex: '-1', text: E.codigo.replace(/-/g, ' ') }),
      boton('Copiar código', async () => { decir((await copiar(E.codigo)) ? 'Código copiado.' : 'No se pudo copiar.'); }, 'primario', { id: 'codCopiar' }));
    return titulo;
  },
};
PANTALLAS.recuperar = {
  titulo: 'Recuperar',
  pinta(v) {
    const campo = h('input', { id: 'recCodigo', 'aria-label': 'Código', type: 'text', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
    const hacer = async () => {
      const c = Nube.normalizarCodigo(campo.value);
      if (!c) { decir('Ese código no es válido. Tiene dieciséis letras y números.'); return; }
      if (navigator.onLine === false) { decir('Sin conexión. Inténtalo cuando haya internet.'); return; }
      decir('Buscando tu memoria.');
      const r = await Nube.sincronizar(c, E.memoria);
      if (!r.ok) { decir(r.motivo === 'codigo' ? 'El código no abre ninguna memoria.' : 'No se pudo conectar. Inténtalo más tarde.'); return; }
      if (!r.habia) { decir('No hay ninguna memoria guardada con ese código.'); return; }
      E.codigo = c; E.memoria = r.pares; await Almacen.guardar('codigo', c); await Almacen.guardar('memoria', E.memoria); E.sincPendiente = false; E.sincEstado = 'ok';
      decir('Memoria recuperada: ' + paresVivos(E.memoria).length + ' palabras.'); volver();
    };
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); hacer(); } });
    v.append(h('p', { text: 'Escribe el código de tu otro teléfono. Lo aprendido aquí se une a esa memoria.' }), etiqueta('recCodigo', 'Código'), campo, boton('Recuperar', hacer, 'primario', { id: 'recBoton' }));
    return titulo;
  },
};

// ---------- Ajustes ----------
PANTALLAS.ajustes = {
  titulo: 'Ajustes',
  pinta(v) {
    const sel = h('select', { id: 'ajDictado', 'aria-label': 'Dictado' }, h('option', { value: 'interno', text: 'Interno, sin internet' }), h('option', { value: 'navegador', text: 'Del navegador, con internet' }));
    sel.value = E.ajustes.dictado;
    sel.addEventListener('change', () => { E.ajustes.dictado = sel.value; guardarAjustes(); decir('Dictado: ' + sel.options[sel.selectedIndex].text + '.'); });
    const marca = (id, texto, clave, alCambiar) => {
      const c = h('input', { type: 'checkbox', id, 'aria-label': texto }); c.checked = !!E.ajustes[clave];
      c.addEventListener('change', () => { E.ajustes[clave] = c.checked; guardarAjustes(); if (alCambiar) alCambiar(); });
      return h('label', { class: 'marca', for: id }, c, h('span', { 'aria-hidden': 'true', text: texto }));
    };
    v.append(etiqueta('ajDictado', 'Dictado'), sel,
      marca('ajOrdenes', 'Al dictar, decir «coma» y «punto» pone el signo', 'ordenes'),
      marca('ajGrande', 'Letra grande', 'grande', aplicarAjustes));
    return titulo;
  },
};
function aplicarAjustes() { document.documentElement.classList.toggle('grande', !!E.ajustes.grande); }
function guardarAjustes() { Almacen.guardar('ajustes', E.ajustes); }

// ---------- Ayuda ----------
PANTALLAS.ayuda = {
  titulo: 'Ayuda',
  pinta(v) {
    const pasos = [
      'Escribe o dicta en el campo Texto. El dictado se puntúa solo.',
      'La primera vez que pulses Dictar se descarga el dictado: 40 megas, mejor con wifi. Después funciona sin internet.',
      'Al dictar puedes decir coma, punto, punto y aparte o signo de interrogación.',
      'Pulsa Pulir: corrige ortografía, tildes, puntuación y mayúsculas. No cambia tus palabras.',
      'Pulsa Copiar y pega el texto en WhatsApp o donde quieras.',
      'Pulir de nuevo da otra puntuación. Deshacer vuelve a tu texto.',
      'Si corriges una palabra con Editar, la recuerdo para la próxima vez.',
      'En Preguntar puedes saber cómo se escribe una palabra, qué significa, sus sinónimos, o deletrearla. No hace falta escribirla: pulsa lo que quieres saber, di la palabra y pulsa Parar. Si el micrófono la oye mal, busco la palabra que más se le parece por el sonido y te digo cuál he entendido.',
      'Todo funciona sin internet. Si no estoy segura de algo, te lo digo.',
    ];
    v.append(h('ul', { class: 'lista' }, pasos.map((t) => h('li', { class: 'regla', text: t }))),
      h('h2', { text: 'Créditos' }),
      h('p', { class: 'nota', text: 'Palabras y formas: Wiktionary, licencia CC BY-SA. Ortografía y sinónimos: proyecto RLA-ES de LibreOffice. Significados: Multilingual Central Repository, CC BY. Frecuencias: FrequencyWords, CC BY-SA. Dictado interno: Vosk, licencia Apache 2.' }),
      h('p', { class: 'nota', id: 'ayVersion', text: 'Versión ' + CONFIG.version + '.' }));
    return titulo;
  },
};

// ============================== arranque ==============================
async function arrancar() {
  E.ajustes = { ...E.ajustes, ...(await Almacen.leer('ajustes', {})) }; aplicarAjustes();
  E.memoria = await Almacen.leer('memoria', []);
  E.codigo = await Almacen.leer('codigo', '');
  E.sincPendiente = !!(await Almacen.leer('sincPendiente', false));
  E.vozLista = !!(await Almacen.leer('vozLista', false));
  E.texto = String((await Almacen.leer('borrador', '')) || '');
  if (!E.codigo && globalThis.crypto && crypto.getRandomValues) { E.codigo = Nube.generarCodigo(); await Almacen.guardar('codigo', E.codigo); }
  pila = [{ id: 'inicio', datos: {} }];
  try { history.replaceState({ n: 1 }, ''); } catch (e) { /* sin historial */ }
  pintar('no');
  Almacen.pedirPersistencia(); Almacen.historialLimpiar();
  cargarLexico().catch(() => {});
  if (Nube.disponible()) sincronizar();
  if ('serviceWorker' in navigator && !/[?&]sinsw\b/.test(location.search)) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
}
arrancar();
window.__dp = { E, PANTALLAS, ir };          // para las pruebas

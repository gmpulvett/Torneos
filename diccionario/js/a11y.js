// ACCESIBILIDAD: avisos dichos por el lector de pantalla (VoiceOver o TalkBack) y manejo del foco.
// La aplicación no habla con voz propia: todo lo dice el lector, con su voz.
const esAndroid = /Android/i.test(navigator.userAgent);
if (esAndroid) document.documentElement.classList.add('android');   // solo cambia dónde están las zonas de aviso; en iPhone no se ejecuta
let calma = null, cortes = null, relojYa = null, relojCalma = null, vuelta = 0;
const zonas = () => { if (!calma) { calma = document.getElementById('aviso'); cortes = document.getElementById('avisoYa'); } };
const parrafo = (texto) => { const p = document.createElement('p'); p.textContent = texto + (++vuelta % 2 ? '\u200B' : ''); return p; };
export const ultimosAvisos = [];        // para las pruebas

/**
 * Lo dice el lector de pantalla. op.ya: corta lo que esté diciendo (respuestas a un toque). op.espera: milisegundos antes.
 * Cada aviso entra como un elemento nuevo, así se dice aunque el texto sea igual al anterior.
 */
export function decir(texto, op = {}) {
  zonas(); if (!texto || !calma) return;
  ultimosAvisos.push(texto); if (ultimosAvisos.length > 50) ultimosAvisos.shift();
  // En Android, TalkBack está atendiendo el toque: lo que cambia antes de 200 ms se le puede escapar.
  const espera = Math.max(esAndroid ? 200 : 0, op.espera != null ? op.espera : 120);
  clearTimeout(relojCalma); relojCalma = null; if (calma.firstChild) calma.replaceChildren();
  // Dicho el aviso, la zona se vacía: así el lector no vuelve a encontrarlo al recorrer la pantalla (cada cosa se lee una vez).
  const limpiar = (zona) => { clearTimeout(relojLimpia); relojLimpia = setTimeout(() => { if (zona.firstChild) zona.replaceChildren(); }, 4000 + texto.length * 90); };
  if (op.ya !== false) {
    clearTimeout(relojYa); if (cortes.firstChild) cortes.replaceChildren();
    relojYa = setTimeout(() => { relojYa = null; cortes.replaceChildren(parrafo(texto)); limpiar(cortes); }, espera);
  } else relojCalma = setTimeout(() => { relojCalma = null; calma.replaceChildren(parrafo(texto)); limpiar(calma); }, espera);
}
let relojLimpia = null;
export function callar() { zonas(); clearTimeout(relojYa); clearTimeout(relojCalma); if (calma) { calma.replaceChildren(); cortes.replaceChildren(); } }

/** Lleva el foco del lector a un elemento (título, texto pulido, respuesta), que así se lee una vez. */
export function enfocar(el) {
  if (!el) return;
  if (!el.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.setAttribute('tabindex', '-1');
  const pon = () => { try { el.focus({ preventScroll: false }); } catch (e) { /* nada */ } };
  // dos intentos: el lector a veces tarda en enterarse de que la pantalla cambió
  requestAnimationFrame(pon);
  setTimeout(() => { if (document.activeElement !== el && document.contains(el)) pon(); }, 350);
}
export { esAndroid };

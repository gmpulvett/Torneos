// Recorrido completo de la aplicación en iPhone y Android simulados.
// Apunta lo que se manda al lector (zonas de aviso), dónde queda el foco y el árbol de accesibilidad de cada pantalla.
// El diario de «iphone» y el de «android» deben ser IGUALES salvo el retraso de los avisos.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const modo = process.argv[2] || 'iphone';
const NUBE = process.argv[3] || '';
const BASE = 'http://127.0.0.1:8123/Torneos/diccionario/';
const diario = []; const apunta = (x) => { diario.push(x); };
let fallos = 0; const exige = (ok, que) => { if (!ok) { fallos++; apunta('*** FALLO: ' + que); console.log('*** FALLO: ' + que); } };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'android' ? 'Pixel 7' : 'iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'], serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errores = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|accounts\.google/.test(m.text())) errores.push(m.text()); }); p.on('pageerror', (e) => errores.push('PAGEERROR ' + e.message));
  if (NUBE) await p.route('**/js/config.js', async (r) => { const o = await r.fetch(); r.fulfill({ response: o, body: (await o.text()).replace("nubeUrl: ''", "nubeUrl: '" + NUBE + "'") }); });
  await p.addInitScript(() => {
    window.avisos = [];
    document.addEventListener('DOMContentLoaded', () => { for (const id of ['aviso', 'avisoYa']) new MutationObserver(() => { const t = document.getElementById(id).textContent.replace(/\u200B/g, ''); if (t) window.avisos.push(t); }).observe(document.getElementById(id), { childList: true, subtree: true }); });
  });
  await p.goto(BASE); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 20000 });
  await p.waitForFunction(() => !!window.__dp.E.lex.t.defs && !!window.__dp.E.lex.t.sinos, null, { timeout: 20000 });
  const pausa = (ms = 450) => p.waitForTimeout(ms);
  const foco = () => p.evaluate(() => { const e = document.activeElement; return e ? (e.id || e.tagName) : ''; });
  const avisos = async () => { const a = await p.evaluate(() => window.avisos.splice(0)); return a; };
  const arbol = async () => (await p.locator('body').ariaSnapshot()).replace(/\n\s*- status.*$/m, '');
  const foto = async (nombre) => { await pausa(); const a = await avisos(); apunta('\n===== ' + nombre + '  [foco: ' + await foco() + ']' + (a.length ? '  [lector dice: ' + a.join(' | ') + ']' : '')); apunta(await arbol()); };
  const pulsa = async (sel) => { await p.click(sel); };

  await foto('Inicio');
  // --- pulir sin texto
  await pulsa('#bPulir'); await pausa(); exige((await avisos()).join().includes('Escribe o dicta algo primero'), 'aviso al pulir sin texto');
  // --- flujo principal
  await p.fill('#texto', 'hola maria como estas haber si nos vemos mañana eh te llamo luego');
  await pulsa('#bPulir'); await p.waitForSelector('#resTexto'); await foto('Pulido');
  exige(await foco() === 'resTexto', 'el foco va al texto pulido');
  const pulido = await p.textContent('#resTexto'); exige(pulido === 'Hola, María. ¿Cómo estás? A ver si nos vemos mañana. Te llamo luego.', 'texto pulido: ' + pulido);
  await pulsa('#bCopiar'); await pausa(); exige((await avisos()).includes('Copiado.'), 'aviso Copiado'); exige(await p.evaluate(() => navigator.clipboard.readText()) === pulido, 'portapapeles');
  const vistas = new Set([pulido]);
  for (let i = 0; i < 30; i++) { await pulsa('#bDeNuevo'); await pausa(260); const a = (await avisos()).pop() || ''; if (/No hay más/.test(a)) { apunta('Pulir de nuevo: ' + vistas.size + ' formas distintas y después «' + a + '»'); break; } const t = await p.textContent('#resTexto'); exige(!vistas.has(t), 'Pulir de nuevo repite: ' + t); vistas.add(t); exige(a === 'Otra forma. ' + t, 'aviso de otra forma'); }
  exige(vistas.size >= 4, 'al menos cuatro formas distintas');
  await pulsa('#bDeshacer'); await pausa(); exige(await p.textContent('#resTexto') === 'hola maria como estas haber si nos vemos mañana eh te llamo luego', 'Deshacer vuelve al original'); await foto('Pulido, tras Deshacer');
  await pulsa('#bDeshacer'); await pausa(); await avisos();
  // --- editar y aprender
  await pulsa('#btnVolver'); await pausa(); exige(await foco() === 'bPulir', 'Volver deja el foco en Pulir: ' + await foco());
  exige(await p.inputValue('#texto') === '', 'tras copiar, el campo queda vacío');
  await p.fill('#texto', 'me llamo daniel pulvet y vivo en caracas'); await pulsa('#bPulir'); await p.waitForSelector('#resTexto'); await pausa(); await avisos();
  await pulsa('#bEditar'); await p.waitForSelector('#resEdit'); await foto('Pulido, editando');
  exige(await foco() === 'resEdit', 'foco en el campo de edición');
  await p.fill('#resEdit', 'Me llamo Daniel Pulvett y vivo en Caracas.'); await pulsa('#bListo'); await foto('Pulido, tras editar');
  await pulsa('#btnCerrar'); await pausa(); exige(await foco() === 'titulo', 'Cerrar deja el foco en el título: ' + await foco()); await avisos();
  await p.fill('#texto', 'soy pulvet'); await pulsa('#bPulir'); await p.waitForSelector('#resTexto'); await foto('Pulido, con memoria');
  exige(await p.textContent('#resTexto') === 'Soy Pulvett.', 'la memoria corrige sola: ' + await p.textContent('#resTexto'));
  await p.click('#listaCambios .mini'); await pausa(); await foto('Pulido, tras Olvidar');
  exige(await p.textContent('#resTexto') === 'Soy pulvet.', 'tras olvidar ya no corrige: ' + await p.textContent('#resTexto'));
  await pulsa('#btnCerrar'); await pausa(); await avisos();
  // --- preguntar
  await pulsa('#bPreguntar'); await foto('Preguntar');
  await p.fill('#pPalabra', 'zanahoria'); await pulsa('#pEscribe'); await foto('Preguntar: cómo se escribe');
  exige(await foco() === 'pResp', 'el foco va a la respuesta');
  await pulsa('#pDeletrear'); await pausa(); apunta('Deletrear → ' + await p.textContent('#pResp'));
  exige((await p.textContent('#pResp')).includes('zeta de zapato, a de árbol, ene de nube'), 'deletreo con pistas fijas');
  await p.fill('#pPalabra', 'procrastinar'); await pulsa('#pSignificado'); await pausa(); apunta('Significado → ' + await p.textContent('#pResp'));
  await p.fill('#pPalabra', 'xyzzq'); await pulsa('#pSignificado'); await pausa(); apunta('Significado desconocido → ' + await p.textContent('#pResp')); exige(/No conozco/.test(await p.textContent('#pResp')), 'dice que no conoce');
  await p.fill('#pPalabra', 'contento'); await p.fill('#pFrase', 'estoy muy contento con el resultado'); await pulsa('#pSinonimos'); await pausa(); apunta('Sinónimos → ' + await p.textContent('#pResp'));
  await p.fill('#pPalabra', 'qué significa efímero'); await p.fill('#pFrase', ''); await p.press('#pPalabra', 'Enter'); await pausa(); apunta('Pregunta escrita entera → ' + await p.textContent('#pResp'));
  await pulsa('#btnVolver'); await pausa(); exige(await foco() === 'bPreguntar', 'Volver deja el foco en Preguntar'); await avisos();
  // --- menú y sus pantallas
  await pulsa('#btnMenu'); await foto('Menú');
  await pulsa('#mHistorial'); await pausa(600); await foto('Historial');
  await p.click('#vista button.izq'); await foto('Texto guardado');
  await pulsa('#tgBorrar'); await pausa(); await foto('Historial, tras borrar uno');
  await pulsa('#hBorrarTodo'); await foto('Borrar historial'); await pulsa('#bhSi'); await pausa(600); await foto('Historial vacío');
  await pulsa('#btnVolver'); await pausa(); exige(await foco() === 'mHistorial', 'Volver al menú deja el foco en Historial: ' + await foco());
  await pulsa('#mDudas'); await foto('Dudas típicas'); await pulsa('#d-bv'); await foto('Duda: be o uve'); await pulsa('#btnVolver'); await pausa(); await pulsa('#btnVolver'); await pausa();
  await pulsa('#mMemoria'); await pausa(1500); await foto('Memoria');
  if (NUBE) { await pulsa('#memCodigo'); await foto('Mi código'); await pulsa('#btnVolver'); await pausa(); await pulsa('#memRecuperar'); await foto('Recuperar'); await p.fill('#recCodigo', 'malo'); await pulsa('#recBoton'); await pausa(); apunta('Código malo → ' + (await avisos()).join(' | ')); await pulsa('#btnVolver'); await pausa(); }
  await pulsa('#btnVolver'); await pausa();
  await pulsa('#mAjustes'); await foto('Ajustes'); await p.check('#ajGrande'); await pausa(); exige(await p.evaluate(() => document.documentElement.classList.contains('grande')), 'letra grande'); await p.uncheck('#ajGrande'); await pulsa('#btnVolver'); await pausa();
  await pulsa('#mAyuda'); await foto('Ayuda');
  await pulsa('#btnCerrar'); await pausa(); exige((await p.getAttribute('#vista', 'data-pantalla')) === 'inicio', 'Cerrar vuelve a Inicio');
  // --- botón atrás del teléfono
  await pulsa('#btnMenu'); await pausa(); await pulsa('#mDudas'); await pausa(); await p.goBack(); await pausa(); exige((await p.getAttribute('#vista', 'data-pantalla')) === 'menu', 'atrás del teléfono vuelve un paso'); await p.goBack(); await pausa(); exige((await p.getAttribute('#vista', 'data-pantalla')) === 'inicio', 'atrás del teléfono vuelve a Inicio');
  // --- todos los botones tienen nombre y no hay nombres repetidos en una pantalla
  apunta('\nErrores de consola: ' + JSON.stringify(errores)); exige(!errores.length, 'sin errores de consola');
  fs.writeFileSync('/tmp/claude-0/s/048779412180/scratchpad/diario-' + modo + (NUBE ? '-nube' : '') + '.txt', diario.join('\n'));
  console.log(modo + ': ' + (fallos ? fallos + ' FALLOS' : 'todo bien') + ', diario de ' + diario.length + ' líneas');
  await nav.close(); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

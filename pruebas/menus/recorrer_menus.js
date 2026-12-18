// Recorre las pantallas que no necesitan Lichess, pulsa cada botón y apunta todo lo que se abre (ventanas y menús), con el texto visible y lo que dice el lector.
// Sirve para revisar de una vez la coherencia de los menús. Uso: python3 -m http.server 8123 y NODE_PATH=/opt/npm-tools/node_modules node pruebas/menus/recorrer_menus.js > menus.txt
const { chromium, devices } = require('playwright');
const z = (ms) => new Promise((r) => setTimeout(r, ms));
const EVITAR = /^(Borrar|Eliminar|Activar la cámara|Empezar a dictar|Compartir|Exportar|Crear un ZIP|Recuperar|Añadir un PGN|Iniciar|Empezar|Pausa|Reanudar|Poner a cero)/i;
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices['iPhone 13'] }); const pag = await ctx.newPage();
  await pag.route(/lichess|githubusercontent/, (r) => r.abort());
  const errores = []; pag.on('pageerror', (e) => errores.push(String(e)));
  const volcar = (sel) => pag.evaluate((s) => {
    const r = document.querySelector(s); if (!r) return [];
    const l = [];
    for (const e of r.querySelectorAll('h1,h2,h3,button,a[href],label,select,input,textarea,summary')) {
      if (e.hidden || e.closest('[hidden]') || !e.getClientRects().length) continue;
      const t = (e.textContent || '').replace(/\s+/g, ' ').trim(), a = e.getAttribute('aria-label');
      l.push(e.tagName.toLowerCase() + (e.disabled ? ' (apagado)' : '') + ': ' + (e.tagName === 'SELECT' ? '[' + [...e.options].map((o) => o.text).join(' | ') + ']' : t) + (a != null && a !== t ? '   {lector: ' + a + '}' : '') + (e.className && /fuera/.test(e.className) ? ' (fuera)' : ''));
    }
    return l;
  }, sel);
  const dlgAbierto = () => pag.evaluate(() => { const d = document.querySelector('#dlg'); return d && d.open ? (document.querySelector('#dlgTitulo') || {}).textContent || '(sin título)' : ''; });
  const cerrar = async () => { for (let i = 0; i < 4 && await dlgAbierto(); i++) { await pag.evaluate(() => { const b = document.querySelector('#dlg .cabDialogo button[aria-label="Cerrar"]'); if (b) b.click(); else document.querySelector('#dlg').close(); }); await z(350); } };
  const vistos = new Set();
  async function ventana(nivel, camino) {
    const titulo = await dlgAbierto(); if (!titulo) return;
    const clave = titulo + '|' + (await volcar('#dlg')).join('|'); if (vistos.has(clave)) { console.log('  '.repeat(nivel) + '[ventana ya apuntada: ' + titulo + ']'); return; } vistos.add(clave);
    console.log('  '.repeat(nivel) + '>> VENTANA «' + titulo + '»'); for (const x of await volcar('#dlg')) console.log('  '.repeat(nivel + 1) + x);
    if (nivel >= 3) return;
    const n = await pag.evaluate(() => document.querySelectorAll('#dlg .caja > :not(.cabDialogo) button, #dlg .caja > button').length);
    for (let i = 0; i < n; i++) {
      // Se vuelve a abrir la ventana por el mismo camino y se pulsa el botón i
      await cerrar(); await camino(); await z(450);
      const b = await pag.evaluate((k) => { const bs = document.querySelectorAll('#dlg .caja > :not(.cabDialogo) button, #dlg .caja > button'); const x = bs[k]; return x && !x.disabled ? x.textContent.replace(/\s+/g, ' ').trim() : null; }, i);
      if (!b || EVITAR.test(b) || /^(Cancelar|Volver|Cerrar|Guardar)$/.test(b)) continue;
      const ruta0 = pag.url();
      await pag.evaluate((k) => { const bs = document.querySelectorAll('#dlg .caja > :not(.cabDialogo) button, #dlg .caja > button'); bs[k].click(); }, i); await z(500);
      const t2 = await dlgAbierto();
      if (pag.url() !== ruta0) { console.log('  '.repeat(nivel + 1) + '-> «' + b + '» lleva a ' + pag.url().split('#')[1]); await pag.goBack(); await z(700); }
      else if (t2 && t2 !== titulo) { console.log('  '.repeat(nivel + 1) + '-> «' + b + '» abre:'); const cam = camino; await ventana(nivel + 2, async () => { await cam(); await z(400); await pag.evaluate((k) => { const bs = document.querySelectorAll('#dlg .caja > :not(.cabDialogo) button, #dlg .caja > button'); bs[k].click(); }, i); }); }
    }
    await cerrar();
  }
  async function pantalla(ruta, nombre) {
    await pag.goto('http://localhost:8123/#/' + ruta); await z(1300); await cerrar();
    console.log('\n================ PANTALLA ' + (nombre || ruta) + '  (título: ' + await pag.evaluate(() => document.querySelector('#titulo').textContent) + ')');
    console.log(' barra: ' + (await volcar('header.barra')).join(' ; '));
    for (const x of await volcar('#vista')) console.log(' ' + x);
    const n = await pag.evaluate(() => document.querySelectorAll('#vista button').length);
    for (let i = 0; i < n; i++) {
      if (pag.url().split('#/')[1] !== ruta) { await pag.goto('http://localhost:8123/#/' + ruta); await z(1000); }
      await cerrar();
      const b = await pag.evaluate((k) => { const x = document.querySelectorAll('#vista button')[k]; return x && !x.disabled && x.getClientRects().length ? x.textContent.replace(/\s+/g, ' ').trim() || x.getAttribute('aria-label') : null; }, i);
      if (!b || EVITAR.test(b) || b.length > 90) continue;
      const pulsar = async () => { await pag.evaluate((k) => document.querySelectorAll('#vista button')[k].click(), i); };
      await pulsar(); await z(550);
      if (await dlgAbierto()) { console.log(' -> «' + b + '» abre:'); await ventana(2, pulsar); }
      else if (pag.url().split('#/')[1] !== ruta) console.log(' -> «' + b + '» lleva a ' + pag.url().split('#/')[1]);
    }
    // Menú de la partida, si lo hay
    if (await pag.evaluate(() => !document.querySelector('#btnPartida').hidden)) {
      if (pag.url().split('#/')[1] !== ruta) { await pag.goto('http://localhost:8123/#/' + ruta); await z(1000); }
      const abrir = async () => { await pag.evaluate(() => document.querySelector('#btnPartida').click()); };
      await cerrar(); await abrir(); await z(500); console.log(' -> botón «Menú de la partida» abre:'); await ventana(2, abrir);
    }
  }
  await pag.goto('http://localhost:8123/#/tablero'); await z(14000);
  // Menú principal
  await pag.evaluate(() => document.querySelector('#btnMenu').click()); await z(500);
  console.log('================ MENÚ PRINCIPAL'); for (const x of await volcar('#menu')) console.log(' ' + x);
  await pag.evaluate(() => document.querySelector('#menu').close());
  // Una base con una partida guardada, para ver sus menús
  await pag.goto('http://localhost:8123/#/bases'); await z(1200);
  await pag.locator('#vista button', { hasText: 'Nueva base de datos vacía' }).first().click(); await z(500);
  await pag.fill('#campoTexto', 'Prueba de menus'); await pag.locator('#dlg button[type=submit]').click(); await z(1200);
  const rutaBase = pag.url().split('#/')[1]; console.log('(base creada: ' + rutaBase + ')');
  for (const r of ['', 'bases', rutaBase, 'tablero', 'editor/0', 'dictar', 'escaner', 'portapapeles', 'tiempo', 'reloj', 'crono', 'ajustes', 'ayuda', 'acerca', 'novedades', 'busca']) await pantalla(r);
  // Partida nueva sin guardar (menú de la partida, barra de abajo)
  await pag.goto('http://localhost:8123/#/tablero'); await z(1000); await pag.locator('button.tarjeta', { hasText: 'Partida nueva' }).click(); await z(1200);
  await pantalla(pag.url().split('#/')[1], 'PARTIDA NUEVA SIN GUARDAR');
  console.log('\nERRORES DE LA PÁGINA: ' + (errores.length ? errores.join(' | ') : 'ninguno'));
  await nav.close();
})();

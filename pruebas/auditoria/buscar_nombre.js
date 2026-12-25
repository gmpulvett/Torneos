// V94: barra de búsqueda por nombre en Mis bases de datos y compartir sin «title». Uso: servidor en 8123 y node pruebas/auditoria/buscar_nombre.js [iphone|android]
const { chromium, devices } = require('playwright'); const M = require('./mock.js');
const modo = process.argv[2] || 'iphone'; let fallos = 0;
const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (x !== undefined ? '  -> ' + JSON.stringify(x) : '')); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }), p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  await p.addInitScript(() => { window.compartido = []; navigator.canShare = () => true; navigator.share = async (d) => { window.compartido.push({ claves: Object.keys(d), archivos: d.files.map((f) => f.name) }); }; });
  const z = (ms) => p.waitForTimeout(ms);
  const ir = async (r) => { await p.goto('http://localhost:8123/#/' + r); await z(900); };
  await ir('bases');
  // Cuatro capas: raíz > Biblioteca (y Biblioteca normal) > 10_Finales > Torres. Y 340 libros más, para medir.
  const ids = await p.evaluate(async () => {
    const bd = await new Promise((r) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => r(q.result); }), tx = bd.transaction(['nodos', 'partidas'], 'readwrite'), N = tx.objectStore('nodos'), P = tx.objectStore('partidas');
    const pon = (o) => new Promise((r) => { const q = N.add(Object.assign({ creado: Date.now() }, o)); q.onsuccess = () => r(q.result); });
    const libro = async (padre, nombre) => { const b = await pon({ padre, tipo: 'base', nombre, bytes: 100 }); P.add({ base: b, orden: 1, blancas: 'Uno', negras: 'Dos', resultado: '1-0', fecha: '', evento: '', eco: '', pgn: '[White "Uno"]\n[Black "Dos"]\n[Result "1-0"]\n\n1. e4 e5 1-0\n' }); return b; };
    const o = {}; o.bib = await pon({ padre: 0, tipo: 'carpeta', nombre: 'Biblioteca_adaptada' }); o.nor = await pon({ padre: 0, tipo: 'carpeta', nombre: 'Biblioteca normal' }); o.pocos = await pon({ padre: 0, tipo: 'carpeta', nombre: 'Pocos' });
    o.fin = await pon({ padre: o.bib, tipo: 'carpeta', nombre: '10_Finales' }); o.fin2 = await pon({ padre: o.nor, tipo: 'carpeta', nombre: '10_Finales' }); o.tor = await pon({ padre: o.fin, tipo: 'carpeta', nombre: 'Torres' });
    o.dvo = await libro(o.fin, 'Dvoretsky_Manual_de_Finales'); await libro(o.fin2, 'Dvoretsky_Manual_de_Finales'); await libro(o.fin, 'Alkhatib_Cuaderno_de_Finales_de_Peones_2021'); await libro(o.fin, 'Alkhatib_Dominar_los_Finales_de_Peones_1'); await libro(o.fin, 'Müller_Peones');
    await libro(o.tor, 'Aagaard_Finales_de_Torres'); await libro(o.tor, 'Peones_y_torres'); await libro(0, 'Mis partidas'); await libro(o.pocos, 'Solo uno');
    for (let i = 0; i < 340; i++) await libro(i % 2 ? o.nor : o.bib, 'Libro_de_estrategia_' + i); return o;
  });
  const escribe = async (t) => { await p.focus('#buscaNombre'); for (const c of t) { await p.keyboard.type(c); } await z(120); };
  const borra = async (n) => { for (let i = 0; i < n; i++) await p.keyboard.press('Backspace'); await z(120); };
  const lista = () => p.evaluate(() => [...document.querySelectorAll('.lista .tarjeta')].map((b) => b.getAttribute('aria-label')));
  const dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const foco = () => p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent);
  const barra = () => p.evaluate(() => { const c = document.querySelector('#buscaNombre'); return !!c && c.offsetParent !== null; });

  await ir(''); await ir('bases'); await dichos();
  ok(await barra(), 'capa uno: sale la barra, aunque a la vista haya cuatro cosas', (await lista()).length);
  ok(!/Buscar/.test(await foco()), 'al entrar, el foco no va a la barra', await foco());
  const orden = await p.evaluate(() => [...document.querySelectorAll('#vista button, #vista input')].slice(0, 6).map((x) => x.getAttribute('aria-label') || x.textContent)); ok(orden[4] === 'Buscar en mis bases de datos' && /^Carpeta/.test(orden[5]), 'la barra va tras los botones y antes de la lista', orden);
  const entera = await lista();
  await escribe('dvo'); let l = await lista();
  ok(l.length === 2 && l.some((x) => x === 'Base de datos, Dvoretsky Manual de Finales, en Biblioteca adaptada, 10 Finales, 1 partida'), 'capa uno, «dvo»: los de dentro, con el camino entero porque hay dos iguales', l);
  ok((await dichos()).length === 0 && /Buscar/.test(await foco()), 'mientras se escribe no se dice nada y el foco sigue en la barra'); await z(1100);
  let d = await dichos(); ok(d.length === 1 && /2 resultados/.test(d[0]), 'al dejar de escribir, solo cuántos', d);
  await borra(3); ok(JSON.stringify(await lista()) === JSON.stringify(entera), 'al borrar todo vuelve la lista de siempre'); await z(1100); d = await dichos(); ok(!d.length, 'y no dice nada', d);
  await escribe('finales'); l = await lista(); ok(/^Carpeta, 10 Finales, en Biblioteca/.test(l[0]) && /^Carpeta/.test(l[1]) && /^Base/.test(l[2]), '«finales»: primero las carpetas', l);
  await borra(7); await escribe('PEONES'); l = await lista(); ok(/Peones y torres, en Torres/.test(l[0]) && l.length === 4, '«PEONES»: cualquier palabra, y antes el que empieza así', l);
  await borra(6); await escribe('alkhatib peo'); l = await lista(); ok(l.length === 2 && l.every((x) => /Alkhatib/.test(x) && /en 10 Finales,/.test(x)), 'dos palabras', l);
  await borra(12); await escribe('muller'); ok((await lista()).length === 1, 'sin tildes'); await borra(6); await escribe('zzz'); await z(1100); d = await dichos(); ok(!(await lista()).length && /Ningún resultado/.test(d.join()), 'sin resultados', d);
  await borra(3); const t = await p.evaluate(async () => { const c = document.querySelector('#buscaNombre'), t0 = performance.now(); c.value = 'l'; c.dispatchEvent(new Event('input')); while (!/340|resultados/.test([...document.querySelectorAll('#vista p.nota')].map((x) => x.textContent).join())) await new Promise((r) => setTimeout(r, 4)); return Math.round(performance.now() - t0); }); ok(t < 700, 'una letra con unos 340 resultados, en ms', t);

  // Abrir y volver
  await p.fill('#buscaNombre', 'dvo'); await z(300); await p.evaluate(() => [...document.querySelectorAll('.lista .tarjeta')].find((b) => /adaptada/.test(b.getAttribute('aria-label'))).click()); await z(1000);
  ok(/#\/base\//.test(p.url()), 'un libro se abre directamente', p.url()); await p.evaluate(() => document.querySelector('.lista .tarjeta').click()); await z(1200); ok(/#\/juego\//.test(p.url()), 'y sus partidas'); await p.goBack(); await z(900);
  await p.evaluate(() => [...document.querySelectorAll('header button')].find((b) => /Volver/.test(b.getAttribute('aria-label') || b.textContent)).click()); await z(1000);
  ok(await p.evaluate(() => document.querySelector('#buscaNombre').value) === 'dvo' && (await lista()).length === 2 && /Dvoretsky.*adaptada/.test(await foco()), 'Volver: los resultados siguen, con el foco en el libro', await foco());
  // Por el menú, como una persona: entrar en una carpeta con la búsqueda vacía, y salir y entrar otra vez en la sección.
  const menu = async (re) => { await p.evaluate(() => [...document.querySelectorAll('header button')].find((b) => /Menú principal/.test(b.getAttribute('aria-label') || '')).click()); await z(600); await p.evaluate((s) => [...document.querySelectorAll('#menu a')].find((x) => new RegExp(s).test(x.textContent)).click(), re); await z(1000); };
  await menu('Ajustes'); await menu('bases de datos'); ok(await p.evaluate(() => document.querySelector('#buscaNombre').value) === '' && (await lista()).length === 4, 'al entrar de nuevo, vacía');
  await escribe('dvo'); await p.keyboard.press('Enter'); await z(300); ok(/Dvoretsky/.test(await foco()), 'Intro: al primer resultado', await foco());

  // Por capas
  await ir('bases/' + ids.bib); await escribe('peones'); l = await lista(); ok(l.length === 4, 'capa dos: abarca la tres y la cuatro', l.length); await borra(6); await escribe('normal'); ok(!(await lista()).length, 'y nada de fuera'); 
  await ir('bases/' + ids.nor); await escribe('muller'); ok(!(await lista()).length, 'la otra rama no ve los de esta');
  await ir('bases/' + ids.fin); ok(!(await barra()), 'capa tres con siete elementos: sin barra', (await lista()).length); await ir('bases/' + ids.pocos); ok(!(await barra()), 'carpeta pequeña: sin barra');

  // Opciones de un resultado de otra carpeta, y crear con la búsqueda puesta
  const pulsa = async (re) => { await p.evaluate((s) => [...document.querySelectorAll('dialog[open] button')].find((b) => new RegExp(s).test(b.textContent)).click(), re); await z(700); };
  await ir('bases'); await escribe('muller'); await p.evaluate(() => document.querySelector('.lista .mas').click()); await z(500); await pulsa('Hacer una copia');
  l = await lista(); ok(l.length === 2 && l.every((x) => /en 10 Finales/.test(x)) && /copia/.test(await foco()), 'copia de un resultado: en su misma carpeta', l);
  await p.evaluate(() => document.querySelector('.lista .mas').click()); await z(500); await p.evaluate(() => { window.compartido = []; }); await pulsa('Compartir el PGN'); const c = await p.evaluate(() => window.compartido);
  ok(c.length === 1 && c[0].claves.join() === 'files' && c[0].archivos.length === 1 && /\.pgn$/.test(c[0].archivos[0]), 'compartir: solo el archivo, sin título ni texto', c);
  await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => b.textContent === 'Nueva carpeta').click()); await z(500); await p.fill('#campoTexto', 'Recién creada'); await pulsa('^Guardar$'); ok(/Recién creada/.test(await foco()) && await p.evaluate(() => !document.querySelector('#buscaNombre').value), 'crear con la búsqueda puesta: se quita y el foco va a lo creado', await foco());
  await p.fill('#buscaNombre', 'finales'); await z(400); await p.screenshot({ path: '/tmp/r2/busca_' + modo + '.png' });
  console.log('Errores de página: ' + (err.join(' | ') || 'ninguno')); if (err.length) fallos++; console.log(fallos ? fallos + ' FALLOS' : 'Todo bien'); await nav.close();
})();

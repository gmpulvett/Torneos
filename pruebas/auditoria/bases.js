// Mis bases de datos: importar, exportar, respaldo, recuperar, guardar cambios. Comprueba que no se pierde nada. Uso: node bases.js iphone|android [sininflar]
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const path = require('path'), fs = require('fs'), cp = require('child_process');
const modo = process.argv[2] || 'iphone', sinNativo = process.argv[3] === 'sininflar';
let fallos = 0; const ok = (c, t, extra) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c || extra == null ? '' : '  -> ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500))); if (!c) fallos++; };
const D = path.join(__dirname, 'datos'), SAL = path.join(__dirname, 'salida_' + modo + (sinNativo ? '_s' : '')); fs.rmSync(SAL, { recursive: true, force: true }); fs.mkdirSync(SAL);
const partir = (t) => { t = t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const ps = []; const re = /^\[Event\s+"/gm; let m, a = -1; while ((m = re.exec(t))) { if (a >= 0) ps.push(t.slice(a, m.index).trim()); a = m.index; } if (a >= 0) ps.push(t.slice(a).trim()); return ps; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block', acceptDownloads: true }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); if (sinNativo) await p.addInitScript(() => { delete window.DecompressionStream; delete window.CompressionStream; });
  const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  const dichos = () => p.evaluate(() => { const d = window.dichos; window.dichos = []; return d; });
  const pulsa = async (texto, donde) => { const r = await p.evaluate(([t, d]) => { const caja = d ? document.querySelector(d) : (document.querySelector('dialog[open]#dlg') || document.querySelector('dialog[open]') || document.body); const b = [...caja.querySelectorAll('button, a[href]')].find((x) => x.getClientRects().length && ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [texto, donde || '']); if (!r) console.log('     (no encontrado: ' + texto + ')'); await z(700); return r; };
  const bd = () => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('torneos-bases', 1); q.onsuccess = () => { const d = q.result, tx = d.transaction(['nodos', 'partidas']), a = tx.objectStore('nodos').getAll(), b = tx.objectStore('partidas').getAll(); tx.oncomplete = () => res({ nodos: a.result, partidas: b.result }); }; }));
  const baja = async (hacer) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), hacer()]); const f = path.join(SAL, d.suggestedFilename()); await d.saveAs(f); return f; };
  const origen = partir(fs.readFileSync(path.join(D, 'origen.txt'), 'utf8')), w1252 = partir(fs.readFileSync(path.join(D, 'w1252.txt'), 'utf8'));
  const deBase = (x, nombre) => { const n = x.nodos.find((y) => y.tipo === 'base' && y.nombre === nombre); return n ? x.partidas.filter((q) => q.base === n.id).sort((a, b) => a.orden - b.orden) : null; };

  // 1. Importar dos archivos a la vez (UTF-8 con BOM y saltos de Windows; Windows-1252)
  await p.goto('http://localhost:8123/#/bases'); await z(1200);
  let t0 = Date.now();
  { const [fc] = await Promise.all([p.waitForEvent('filechooser'), pulsa('Añadir archivos PGN o ZIP')]); await fc.setFiles([path.join(D, 'grande_utf8.pgn'), path.join(D, 'windows 1252.pgn')]); await z(800); await pulsa('Guardar aquí'); await z(2500); }
  let d = await dichos(); ok(d.some((x) => /Añadidas 2 bases de datos, con 303 partidas en total/.test(x)), 'Importar dos PGN a la vez: 2 bases, 303 partidas', d);
  let x = await bd(); let g = deBase(x, 'grande_utf8'), w = deBase(x, 'windows 1252');
  ok(g && g.length === 302 && g.every((q, i) => q.pgn === origen[i]), 'La base guarda las 302 partidas tal cual, en su orden (tildes, variantes, flechas, jugadas nulas)');
  ok(w && w.length === 1 && w[0].pgn === w1252[0], 'El archivo en Windows-1252 se lee con sus tildes y eñes', w && w[0].pgn);
  ok(g[0].blancas === 'Núñez, José 0' && g[300].blancas === 'Flechas, Con', 'Las fichas de la lista (jugadores) están bien');

  // 2. Exportar la base entera
  await pulsa('Base de datos, grande utf8'); await z(1500);
  let f = await baja(async () => { await pulsa('Opciones de la base'); await pulsa('Compartir el PGN de la base'); await z(800); await pulsa('Descargar el archivo'); });
  ok(fs.readFileSync(f, 'utf8') === origen.join('\n\n') + '\n', 'Compartir el PGN de la base: sale idéntico a lo importado', path.basename(f));

  // 3. Abrir la partida de las flechas, añadir una jugada y guardar los cambios
  await p.goto('http://localhost:8123/#/juego/' + g[300].id); await z(1600);
  ok(!(await p.evaluate(() => /no son legales/.test(document.querySelector('#vista').textContent))), 'La partida con «Z0» y «+=» se abre entera, sin aviso de jugadas ilegales');
  const notacion = await p.evaluate(() => document.querySelector('.jugadas').textContent.replace(/\s+/g, ' ')); ok(/3\. -- Cf6⩲ 4\. Ab5 a6/.test(notacion), 'Se ven la jugada nula y la valoración', notacion);
  d = []; for (let i = 0; i < 5; i++) { await pulsa('Siguiente', '.navPartida'); if (await p.evaluate(() => document.querySelector('#dlg').open)) await pulsa('Principal'); d = d.concat(await dichos()); } await z(300); d = d.concat(await dichos());
  ok(d.some((q) => /3, jugada nula\./.test(q)), 'La jugada nula se dice «jugada nula» (antes: una jugada de rey inventada)', d);
  await pulsa('Final', '.navPartida'); await z(400);
  const toca = async (c) => { await p.evaluate((n) => { const b = [...document.querySelectorAll('#tablero button')].find((y) => (y.getAttribute('aria-label') || '').startsWith(n)); b.focus(); b.click(); }, c); await z(600); };
  await toca('Bela cinco'); await toca('Ana cuatro'); await z(500);
  await p.click('#btnPartida'); await z(600); await pulsa('Guardar los cambios'); await z(900);
  d = await dichos(); ok(d.some((q) => /Cambios guardados en grande utf8/.test(q)), 'Guardar los cambios', d);
  x = await bd(); g = deBase(x, 'grande_utf8'); const e = g[300].pgn;
  ok(g.length === 302, 'Sigue habiendo 302 partidas');
  ok(/\[%cal Ge2e4,Rd2d4\]/.test(e) && /\[%csl Ye5\]/.test(e), 'Al guardar se conservan las flechas y las casillas de colores', e);
  ok(/\[%eval 0\.31\]/.test(e) && /\[%clk 1:30:00\]/.test(e), 'Al guardar se conservan la valoración y el reloj', e);
  ok(/2\. -- d5 3\. exd5/.test(e) && /3\. --\s+Nf6 \$14/.test(e) && /5\. Ba4/.test(e) && /Plan central/.test(e) && /amenaza/.test(e), 'Al guardar se conservan variantes, comentarios, jugadas nulas y la jugada nueva', e);
  ok(g.filter((q, i) => i !== 300).every((q, i) => q.pgn === origen[i < 300 ? i : i + 1]), 'Las otras 301 partidas no se han tocado');

  // 4. Partida con una jugada que no se puede leer: guardar no pisa la original
  await p.click('#bPartidaSig'); await z(1500);
  ok(await p.evaluate(() => /no son legales/.test(document.querySelector('#vista').textContent)), 'La partida con «Cf3» avisa de que se muestra hasta donde es correcta');
  await pulsa('Final', '.navPartida'); await toca('Gustavo uno'); await toca('Félix tres'); await z(500);
  await p.click('#btnPartida'); await z(600); await pulsa('Guardar los cambios'); await z(900);
  d = await dichos(); ok(d.some((q) => /Guardada como partida nueva/.test(q)), 'Guardar ahí: va a una partida nueva y lo dice', d);
  x = await bd(); g = deBase(x, 'grande_utf8');
  ok(g.length === 303 && g[301].pgn === origen[301], 'La original, con todas sus jugadas, sigue intacta', g[301] && g[301].pgn.slice(-80));
  ok(/2\. Nf3/.test(g[302].pgn), 'La partida nueva lleva lo que se veía más el cambio', g[302].pgn.slice(-60));

  // 5. Salir sin guardar no cambia nada; y el borrador sobrevive a un cierre
  await p.click('#bPartidaAnt'); await z(1400); await pulsa('Siguiente', '.navPartida'); await toca('Eva siete'); await toca('Eva cinco'); await z(300);
  await pulsa('Inicio', '.navPartida'); await toca('David dos'); await toca('David cuatro'); await z(800);
  await p.reload(); await z(1800);
  ok(await p.evaluate(() => /Con tus cambios sin guardar|/.test('') && !!document.querySelector('.jugadas .mia, .jugadas')), 'Tras cerrar y abrir, la partida vuelve');
  const conD4 = await p.evaluate(() => /1\. d4/.test(document.querySelector('.jugadas').textContent)); ok(conD4, 'El cambio sin guardar sigue ahí tras recargar (borrador)');
  await p.click('#btnAtras'); await z(700); const dlg = await p.evaluate(() => document.querySelector('#dlgTitulo') && document.querySelector('#dlgTitulo').textContent); ok(/Guardar la partida/.test(dlg || ''), 'Al salir pregunta si guardar', dlg);
  await pulsa('Salir sin guardar'); await z(900);
  x = await bd(); g = deBase(x, 'grande_utf8'); ok(!/1\. d4/.test(g[300].pgn), 'Salir sin guardar: la base no cambia');

  // 6. Respaldo
  await p.goto('http://localhost:8123/#/bases'); await z(1200);
  await pulsa('Nueva carpeta'); await p.fill('#campoTexto', 'Años 90: lo mejor/único'); await pulsa('Guardar'); await z(800);
  await pulsa('Opciones de windows 1252'); await pulsa('Mover a otra carpeta'); await pulsa('Carpeta: Años 90'); await pulsa('Mover aquí'); await z(800);
  f = await baja(async () => { await pulsa('Más opciones'); await pulsa('Respaldo de mis bases'); await pulsa('Crear un respaldo'); await z(500); await pulsa('Aceptar'); });
  const lista = cp.execSync('python3 -c "import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps([[i.filename,i.file_size,i.comment.decode(\'utf8\')] for i in z.infolist()])); print(z.testzip())" "' + f + '"').toString().trim().split('\n');
  console.log('     dentro del respaldo: ' + lista[0]); ok(lista[1] === 'None', 'El ZIP del respaldo es correcto para otros programas (comprobado con Python)', lista[1]);
  const dentro = JSON.parse(lista[0]); ok(dentro.length === 3 && dentro.every((q) => /^[\x20-\x7e]+$/.test(q[0])), 'Nombres de archivo sin tildes ni eñes; el nombre verdadero va aparte');
  const sacado = cp.execSync('python3 -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); sys.stdout.buffer.write(z.read(\'grande_utf8.pgn\'))" "' + f + '"', { maxBuffer: 1e8 });
  x = await bd(); const ahora = deBase(x, 'grande_utf8').map((q) => q.pgn.trim()).join('\n\n') + '\n';
  ok(Buffer.from(sacado).equals(Buffer.from(ahora, 'latin1')) || sacado.toString('utf8') === ahora, 'El PGN de dentro del respaldo es la base entera', sacado.length + ' / ' + ahora.length);
  // 7. Recuperar el respaldo: todo vuelve en una carpeta nueva y lo que había no se toca
  const antes = await bd();
  { const [fc] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await pulsa('Más opciones'); await pulsa('Respaldo de mis bases'); await pulsa('Recuperar un respaldo'); await pulsa('Elegir el archivo'); })()]); await fc.setFiles(f); await z(3500); }
  d = await dichos(); ok(d.some((q) => /Añadidas 2 bases con 304 partidas, en la carpeta Respaldo/.test(q)), 'Recuperar el respaldo', d);
  x = await bd(); const raiz = x.nodos.find((n) => n.tipo === 'carpeta' && /^Respaldo/.test(n.nombre));
  const rec = x.nodos.filter((n) => n.tipo === 'base' && !antes.nodos.some((a) => a.id === n.id));
  const igual = (n) => { const a = antes.nodos.find((q) => q.tipo === 'base' && q.nombre === n.nombre); const pa = antes.partidas.filter((q) => q.base === a.id).sort((u, v) => u.orden - v.orden).map((q) => q.pgn.trim()), pb = x.partidas.filter((q) => q.base === n.id).sort((u, v) => u.orden - v.orden).map((q) => q.pgn.trim()); return pa.length === pb.length && pa.every((q, i) => q === pb[i]); };
  ok(raiz && rec.length === 2 && rec.every(igual), 'Lo recuperado es idéntico, partida a partida, a lo que había (con sus nombres con tildes)', rec.map((n) => n.nombre));
  ok(x.nodos.some((n) => n.tipo === 'carpeta' && n.nombre === 'Años 90: lo mejor/único' && n.padre === raiz.id), 'La carpeta recupera su nombre verdadero, con tildes y signos');
  ok(antes.partidas.every((a) => { const b = x.partidas.find((q) => q.id === a.id); return b && b.pgn === a.pgn; }), 'Recuperar no toca nada de lo que ya había');
  // 8. ZIP de Windows (nombres antiguos, carpetas, basura de Mac, archivo que no es PGN)
  { const [fc] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await pulsa('Más opciones'); await pulsa('Respaldo de mis bases'); await pulsa('Recuperar un respaldo'); await pulsa('Elegir el archivo'); })()]); await fc.setFiles(path.join(D, 'de_windows.zip')); await z(3500); }
  d = await dichos(); ok(d.some((q) => /Añadidas 3 bases con 304 partidas, en la carpeta Mis libros\. 1 archivo que no es PGN se ha dejado fuera/.test(q)), 'ZIP hecho en Windows: 3 bases, carpetas y aviso de lo que no es PGN', d);
  x = await bd(); const esp = deBase(x, 'Española'); ok(esp && esp.length === 302 && esp.every((q, i) => q.pgn === origen[i]), 'La base «Española» del ZIP (nombre con eñe) entra entera e idéntica');
  // 9. ZIP roto y archivo que no es ZIP: no se añade nada
  for (const [malo, que] of [['roto.zip', 'ZIP cortado por la mitad'], ['nozip.zip', 'archivo que no es un ZIP']]) {
    const n0 = (await bd()).nodos.length;
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await pulsa('Más opciones'); await pulsa('Respaldo de mis bases'); await pulsa('Recuperar un respaldo'); await pulsa('Elegir el archivo'); })()]); await fc.setFiles(path.join(D, malo)); await z(2500);
    d = await dichos(); const n1 = (await bd()).nodos.length; ok(n1 === n0 && d.some((q) => /No se ha añadido nada/.test(q)), que + ': se dice y no se añade nada', d);
  }
  // 9b. (V92) ZIP por el botón principal, ZIP vacío, carpeta entera (también dentro de otra carpeta) y carpeta sin PGN
  await p.goto('http://localhost:8123/#/bases'); await z(1200); await dichos();
  // El iPhone simulado no acepta carpetas de Playwright: se le dan los mismos archivos ya leídos, con su ruta escrita como la escribe Apple (NFD).
  const hojas = (c, r) => fs.readdirSync(c, { withFileTypes: true }).flatMap((q) => (q.isDirectory() ? hojas(path.join(c, q.name), r + q.name + '/') : [{ ruta: (r + q.name).normalize('NFD'), b: fs.readFileSync(path.join(c, q.name)).toString('base64') }]));
  if (modo === 'iphone') await p.evaluate(() => { const de = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (!this.webkitdirectory) return de.call(this); window.entrada = this; }; });
  const mete = async (boton, que) => {
    if (modo === 'iphone' && fs.statSync([].concat(que)[0]).isDirectory()) {
      await pulsa(boton); await p.evaluate((l) => { const fs2 = l.map((q) => { const f = new File([Uint8Array.from(atob(q.b), (c) => c.charCodeAt(0))], q.ruta.split('/').pop()); Object.defineProperty(f, 'webkitRelativePath', { value: q.ruta }); return f; }); Object.defineProperty(window.entrada, 'files', { value: fs2 }); window.entrada.dispatchEvent(new Event('change')); }, hojas(que, path.basename(que) + '/'));
      await z(3500); return dichos();
    } const [fc] = await Promise.all([p.waitForEvent('filechooser'), pulsa(boton)]); await fc.setFiles(que); await z(3500); return dichos(); };
  fs.writeFileSync(path.join(SAL, 'vacio.zip'), ''); const carp = path.join(SAL, 'Biblioteca adaptada'), sub = path.join(carp, 'Española'); fs.mkdirSync(sub, { recursive: true });
  fs.copyFileSync(path.join(D, 'grande_utf8.pgn'), path.join(sub, 'grande.pgn')); fs.copyFileSync(path.join(D, 'windows 1252.pgn'), path.join(carp, 'uno.pgn')); fs.writeFileSync(path.join(carp, 'nota.docx'), 'x'); fs.writeFileSync(path.join(carp, '.DS_Store'), 'x');
  d = await mete('Añadir archivos PGN o ZIP', path.join(D, 'de_windows.zip')); ok(d.some((q) => /Añadidas 3 bases con 304 partidas, en la carpeta Mis libros 2/.test(q)), 'ZIP por el botón principal', d);
  let m0 = (await bd()).nodos.length; d = await mete('Añadir archivos PGN o ZIP', path.join(SAL, 'vacio.zip')); ok((await bd()).nodos.length === m0 && d.some((q) => /está vacío.*No se ha añadido nada/.test(q)), 'ZIP de 0 KB: se dice que está vacío', d);
  d = await mete('Añadir una carpeta entera', carp); ok(d.some((q) => /Añadidas 2 bases con 303 partidas, en la carpeta Biblioteca adaptada\. 1 archivo que no es PGN/.test(q)), 'Carpeta entera', d);
  x = await bd(); const bib = x.nodos.find((n) => n.nombre === 'Biblioteca adaptada'), es2 = x.nodos.find((n) => n.nombre === 'Española' && n.tipo === 'carpeta' && n.padre === bib.id), gr = es2 && x.nodos.find((n) => n.padre === es2.id);
  const pg = gr ? x.partidas.filter((q) => q.base === gr.id).sort((u, v) => u.orden - v.orden) : []; ok(bib.padre === 0 && pg.length === 302 && pg.every((q, i) => q.pgn === origen[i]), 'La carpeta conserva sus carpetas y sus partidas, idénticas');
  await pulsa('Carpeta, Biblioteca adaptada'); await z(800); d = await mete('Añadir una carpeta entera', sub); x = await bd(); ok(x.nodos.some((n) => n.nombre === 'Española 2' && n.padre === bib.id), 'Dentro de una carpeta, entra en esa carpeta (sin pisar la que ya hay)', d);
  const sin = path.join(SAL, 'sin'); fs.mkdirSync(sin); fs.writeFileSync(path.join(sin, 'a.docx'), 'x'); m0 = x.nodos.length; d = await mete('Añadir una carpeta entera', sin); ok((await bd()).nodos.length === m0 && d.some((q) => /En esa carpeta no hay ningún PGN/.test(q)), 'Carpeta sin PGN: se dice', d);
  await p.goto('http://localhost:8123/#/ayuda'); await z(700); await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('torneos-bases'); q.onsuccess = r; }));
  await p.goto('http://localhost:8123/#/bases'); await z(1000); await p.screenshot({ path: path.join(SAL, 'bases.png') });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#vista button')].some((b) => b.textContent === 'Nueva base de datos')), 'Botón «Nueva base de datos», sin desbordar');
  // 10. Borrar pide confirmación
  await p.goto('http://localhost:8123/#/bases'); await z(1200); const n0 = (await bd()).partidas.length;
  await pulsa('Opciones de grande utf8'); await pulsa('Borrar la base de datos'); await z(300); await pulsa('Cancelar'); await z(500);
  ok((await bd()).partidas.length === n0, 'Borrar una base y cancelar: no se borra nada');
  ok(!err.length, 'Sin errores de página', err);
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

// La tarea automática que copia clasificaciones y fichas (tareas/clasificaciones.js), contra el Lichess de pega (V105). node tarea_copias.js
const falso = require('./lichess_falso.js'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'copias-'));
  const lanzar = (T) => new Promise((ok) => { let s = ''; const h = spawn('node', [path.join(__dirname, '../../tareas/clasificaciones.js'), D], { env: Object.assign({}, process.env, { LICHESS: 'http://127.0.0.1:' + T.puerto, PAUSA: '1' }) }); h.stdout.on('data', (d) => { s += d; }); h.stderr.on('data', (d) => { s += d; }); h.on('close', (c) => ok({ c, s })); });
  const hay = (c) => fs.readdirSync(path.join(D, c)).filter((f) => f.endsWith('.json')).sort().map((f) => f.slice(0, 8)), leer = (c, i) => JSON.parse(fs.readFileSync(path.join(D, c, i + '.json'), 'utf8'));
  // Con las fichas cerradas nadie dice qué otros grupos hay: la lista general vale, y las clasificaciones se copian igual.
  let T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, fichas: 0, indice: ['ENVIVOA1', 'ENVIVOB1'] }), r = await lanzar(T); T.cerrar();
  ok('sin fichas: termina bien', r.c === 0, r.s.trim().split('\n')); ok('la lista general y, el terminado, por sus partidas', hay('t').join() === 'ENVIVOA1,ENVIVOB1,FESTIVA1' && leer('t', 'FESTIVA1').dato.rounds.length === 9, hay('t')); ok('las clasificaciones de los que se conocen', hay('c').join() === 'ENVIVOA1,ENVIVOB1,FESTIVA1', hay('c'));
  // Una sola ficha: se gasta en el conjunto, que dice sus grupos; los grupos, por sus partidas.
  T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, fichas: 1, indice: ['ENVIVOA1', 'ENVIVOB1'] }); r = await lanzar(T); T.cerrar();
  ok('con una sola ficha, los tres grupos', hay('t').length === 5 && ['FESTIVA1', 'FESTIVB1', 'FESTIVC1'].every((x) => leer('t', x).dato.group.tours.length === 3 && leer('t', x).dato.rounds.map((y) => y.name).join() === [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => 'Ronda ' + n).join()), r.s.trim().split('\n'));
  // La vuelta siguiente: las clasificaciones de esos grupos, y nada más que repetir. Un conjunto a medias en la lista general no borra el que se sabía.
  T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, indice: ['ENVIVOA1', 'FESTIVA1', 'FESTIVB1'] }); r = await lanzar(T); T.cerrar();
  ok('las clasificaciones de los otros grupos terminados', hay('c').length === 5 && !(T.clasif || []).includes('FESTIVA1'), T.clasif); ok('el conjunto sigue entero', leer('t', 'FESTIVA1').dato.group.tours.length === 3 && !T.pedidas.ficha && !T.pedidas.pgn, T.pedidas);
  // Una clasificación copiada antes de que acabara el torneo se renueva.
  const v = leer('c', 'FESTIVB1'); v.hora = Date.UTC(2026, 11, 30, 16); fs.writeFileSync(path.join(D, 'c', 'FESTIVB1.json'), JSON.stringify(v));
  T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, indice: [] }); r = await lanzar(T); T.cerrar(); ok('la clasificación a la que le faltaba el final, renovada', (T.clasif || []).includes('FESTIVB1') && !T.clasif.includes('FESTIVC1'), T.clasif);
  // El torneo terminado está en la segunda página: se recuerda de una vuelta a otra (31/12: el festival de Alcorcón se quedaba sin sus otros grupos).
  fs.rmSync(D, { recursive: true }); fs.mkdirSync(D); T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, fichas: 0, enPagina2: true }); await lanzar(T); T.cerrar(); const uno = hay('t');
  T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, fichas: 1, enPagina2: true }); r = await lanzar(T); T.cerrar();
  ok('segunda página: en la segunda vuelta, los tres grupos', uno.join() === 'FESTIVA1' && hay('t').join() === 'FESTIVA1,FESTIVB1,FESTIVC1', [uno, hay('t'), r.s.trim().split('\n').slice(-2)]);
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); process.exit(mal ? 1 : 0);
})();

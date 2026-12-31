// La tarea automática que copia clasificaciones y fichas (tareas/clasificaciones.js), contra el Lichess de pega (V105). node tarea_copias.js
const falso = require('./lichess_falso.js'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'copias-'));
  const lanzar = (T) => new Promise((ok) => { let s = ''; const h = spawn('node', [path.join(__dirname, '../../tareas/clasificaciones.js'), D], { env: Object.assign({}, process.env, { LICHESS: 'http://127.0.0.1:' + T.puerto, PAUSA: '1' }) }); h.stdout.on('data', (d) => { s += d; }); h.stderr.on('data', (d) => { s += d; }); h.on('close', (c) => ok({ c, s })); });
  const hay = (c) => fs.readdirSync(path.join(D, c)).filter((f) => f.endsWith('.json')).sort().map((f) => f.slice(0, 8)), leer = (c, i) => JSON.parse(fs.readFileSync(path.join(D, c, i + '.json'), 'utf8'));
  // Con las fichas cerradas: vale la lista general, y las clasificaciones se copian igual.
  let T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, fichas: 0, indice: ['ENVIVOA1', 'ENVIVOB1', 'FESTIVA1'] }), r = await lanzar(T); T.cerrar();
  ok('sin fichas: termina bien', r.c === 0, r.s.trim().split('\n')); ok('las fichas de la lista general y, de los grupos terminados, por sus partidas', hay('t').join() === 'ENVIVOA1,ENVIVOB1,FESTIVA1,FESTIVB1,FESTIVC1', hay('t')); { const b = leer('t', 'FESTIVB1').dato; ok('con sus nueve rondas en orden y sus grupos', b.rounds.map((x) => x.name).join() === [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => 'Ronda ' + n).join() && b.group.tours.length === 3, b.rounds[8]); } for (const x of ['FESTIVB1', 'FESTIVC1']) fs.unlinkSync(path.join(D, 't', x + '.json')); ok('todas las clasificaciones, también de los otros grupos terminados', hay('c').join() === 'ENVIVOA1,ENVIVOB1,FESTIVA1,FESTIVB1,FESTIVC1', hay('c'));
  ok('la ficha trae sus rondas y sus grupos', leer('t', 'FESTIVA1').dato.rounds.length === 9 && leer('t', 'FESTIVA1').dato.group.tours.length === 3);
  // Con las fichas abiertas: los grupos que faltaban, y no se repite lo ya copiado de los terminados.
  T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, indice: ['ENVIVOA1', 'ENVIVOB1', 'FESTIVA1'] }); r = await lanzar(T); T.cerrar();
  ok('los grupos que faltaban', hay('t').length === 5 && leer('t', 'FESTIVB1').dato.rounds.length === 9 && T.pedidas.ficha === 2, [hay('t'), T.pedidas.ficha]); ok('las clasificaciones terminadas no se repiten', !(T.clasif || []).some((x) => /FEST/.test(x)), T.clasif);
  // Una clasificación copiada antes de que acabara el torneo se renueva.
  const v = leer('c', 'FESTIVB1'); v.hora = leer('t', 'FESTIVB1').dato.rounds[8].finishedAt - 36e5; fs.writeFileSync(path.join(D, 'c', 'FESTIVB1.json'), JSON.stringify(v));
  T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, indice: [] }); r = await lanzar(T); T.cerrar(); ok('la clasificación a la que le faltaba el final, renovada', (T.clasif || []).includes('FESTIVB1') && !T.clasif.includes('FESTIVC1'), T.clasif);
  // El torneo terminado está en la segunda página: se recuerda de una vuelta a otra (31/12: el festival de Alcorcón se quedaba sin sus otros grupos).
  fs.rmSync(D, { recursive: true }); fs.mkdirSync(D); T = await falso({ sinCifrar: true, porSegundo: 100, sirveClasificacion: true, fichas: 0, enPagina2: true }); await lanzar(T); const uno = hay('t'); for (const x of ['FESTIVB1', 'FESTIVC1']) fs.unlinkSync(path.join(D, 't', x + '.json')); r = await lanzar(T); T.cerrar();
  ok('segunda página, en las dos vueltas', uno.join() === 'FESTIVA1,FESTIVB1,FESTIVC1' && hay('t').join() === uno.join(), [uno, hay('t'), r.s.trim().split('\n').slice(-2)]);
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); process.exit(mal ? 1 : 0);
})();

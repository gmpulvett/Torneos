// Torneos con varios grupos, terminados y en juego: todos los grupos, todas las rondas y todas las partidas de cada jugador, también con las fichas de Lichess cerradas (V105).
// node grupos_terminados.js iphone|android. PUERTO=8124 para pasarla contra otra copia de la aplicación.
const { chromium, devices } = require('playwright'), falso = require('./lichess_falso.js');
const modo = process.argv[2] || 'iphone', solo = process.argv[3] || '', U = 'http://localhost:' + (process.env.PUERTO || 8123) + '/';
let mal = 0; const ok = (t, v, x) => { if (!v) mal++; console.log((v ? 'bien  ' : 'MAL   ') + t + (x != null ? ' -> ' + JSON.stringify(x) : '')); };
async function con(nombre, op, f) {
  if (solo && !nombre.includes(solo)) return; console.log('== ' + nombre);
  const T = await falso(op), nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: T.args });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block', ignoreHTTPSErrors: true }), p = await ctx.newPage();
  p.on('pageerror', (e) => { mal++; console.log('ERROR ' + e); });
  const z = (ms) => p.waitForTimeout(ms), t0 = {};
  const ver = () => p.evaluate(() => ({ titulo: document.querySelector('#titulo').textContent, ruta: location.hash, err: (document.querySelector('#vista .error') || {}).textContent, n: document.querySelectorAll('#vista .lista .tarjeta').length, notas: [...document.querySelectorAll('#vista .nota')].filter((x) => !x.hidden && x.offsetParent).map((x) => x.textContent), grupos: [...document.querySelectorAll('.losGrupos button')].map((x) => x.getAttribute('aria-label')), rondas: !!document.querySelector('.botonesRonda button:not([hidden])'), t: [...document.querySelectorAll('#vista .lista .tarjeta')].map((x) => x.getAttribute('aria-label')), foco: document.activeElement.getAttribute('aria-label') || document.activeElement.textContent }));
  /** Espera a que se cumpla algo de lo que se ve; devuelve lo visto y lo que ha tardado. */
  const hasta = async (c, ms) => { const a = Date.now(); let v; do { v = await ver(); if (c(v)) return Object.assign(v, { tardo: Date.now() - a }); await z(100); } while (Date.now() - a < ms); return Object.assign(v, { tardo: -1 }); };
  try { await p.goto(U); await z(1700); await f({ T, p, z, ver, hasta, ir: async (h) => { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await z(300); } }); } catch (e) { mal++; console.log('MAL   ' + String(e).slice(0, 300)); }
  await nav.close(); T.cerrar();
}
const grupo = (p, n) => p.evaluate((x) => { const b = [...document.querySelectorAll('.losGrupos button')].find((y) => y.textContent === x); b.click(); }, n);
const JUGADAS = (v) => v.t.map((x) => (/Ronda (\d+)/.exec(x) || [])[1]).join(',');
const TODAS = '1,2,3,4,5,6,7,8,9';
const completas = (v) => v.notas.some((x) => /^\d+ partidas?\./.test(x)) || v.notas.some((x) => /No se han podido/.test(x));
(async () => {
  // sinNada: en un abierto grande, sin copia ni lista, se entra por las primeras rondas y las demás llegan después.
  async function recorrido({ T, p, z, hasta, ver, ir }, tope, sinNada) {
    await ir('torneo/FESTIVA1'); let v = await hasta((x) => x.n === 5, 15000); ok('grupo A', v.n === 5 && !v.err, [v.tardo, v.grupos]);
    v = await hasta((x) => x.grupos.length === 3, 4000); if (!sinNada) ok('se ven los tres grupos', v.grupos.length === 3, v.grupos); // sin ficha, copia ni lista, Lichess no dice en ningún sitio qué grupos hay
    if (v.grupos.length !== 3) { for (const g of ['FESTIVB1', 'FESTIVC1']) { await ir('torneo/' + g); v = await hasta((x) => x.n || x.err, 15000); ok('directo a ' + g, v.n > 0, v.err); } return; }
    await z(600); await grupo(p, 'Cerrado B (IM)'); v = await hasta((x) => (x.n === 5 && x.ruta.includes('RB')) || x.err, tope); ok('grupo B terminado, con sus partidas', v.n === 5 && !v.err && /RB000009/.test(v.ruta), [v.tardo, v.titulo, v.ruta, v.err]);
    if (!v.err) { v = await hasta((x) => x.rondas && x.grupos.length === 3, 8000); ok('en B: rondas y los tres grupos', v.rondas && v.grupos.length === 3, v.grupos);
      await z(600); await p.click('#vista .lista .tarjeta >> nth=2'); await p.waitForSelector('#tablero', { timeout: 15000 }); ok('una partida de B se abre', true); await z(1200); await p.click('#btnAtras'); v = await hasta((x) => x.n === 5, 8000); ok('y Volver, a su ronda', v.n === 5 && /RB000009/.test(v.ruta), v.ruta); }
    await ir('torneo/FESTIVC1'); v = await hasta((x) => (x.n === T.mesas && x.ruta.includes('RC')) || x.err, tope * 3); ok(sinNada ? 'el Abierto se abre' : 'el Abierto, última ronda entera', v.n === T.mesas && (sinNada || /RC000009/.test(v.ruta)), [v.tardo, v.n, v.ruta, v.err]);
    await ir('torneo/FESTIVC1/RC000003'); v = await hasta((x) => (x.n === T.mesas && x.ruta.includes('RC000003')) || x.err, tope * 2); ok('el Abierto, una ronda del medio', v.n === T.mesas, [v.tardo, v.n]);
  }
  async function jugadores({ T, p, z, hasta, ir }, tope) {
    for (const [g, k] of [['FESTIVB1', 3], ['FESTIVA1', 0], ['FESTIVC1', 61]]) {
      const j = T.torneos.get(g).js[k]; await ir('clasificacion/' + g + '/' + j.fideId); const v = await hasta(completas, tope); ok('las nueve partidas de ' + j.name, JUGADAS(v) === TODAS, [v.tardo, JUGADAS(v), v.notas.slice(-1)]);
      if (g === 'FESTIVC1') { await z(700); await p.evaluate(() => { document.querySelectorAll('#vista .lista .tarjeta')[4].click(); }); await p.waitForSelector('#tablero', { timeout: 15000 }); ok('una de ellas se abre', true); await z(1000); await p.click('#btnAtras'); const w = await hasta(completas, 4000); ok('al volver siguen las nueve, sin esperar', JUGADAS(w) === TODAS && w.tardo < 1200, [w.tardo, JUGADAS(w)]); }
    }
  }
  await con('red normal', {}, async (x) => { await recorrido(x, 6000); await jugadores(x, 15000); });
  await con('red de privacidad, seis fichas y se cierran; sin copia ni lista', { fichas: 6 }, async (x) => { await recorrido(x, 20000); await jugadores(x, 60000); ok('nunca más de dos descargas a la vez', !x.T.pedidas.pgn429, x.T.pedidas); });
  await con('todo cerrado, con la copia', { fichas: 0, copias: true }, async (x) => { await recorrido(x, 6000); await jugadores(x, 60000); ok('nunca más de dos descargas a la vez', !x.T.pedidas.pgn429, x.T.pedidas); });
  await con('todo cerrado, sin copia ni lista: solo quedan las partidas', { fichas: 0 }, async (x) => {
    await recorrido(x, 12000, true); await x.ir('torneo/FESTIVC1/RC000003'); await x.hasta((v) => v.n === 40, 60000); await x.z(40000); await x.p.evaluate(() => [...document.querySelectorAll('.botonesRonda button')].find((b) => /rondas/.test(b.textContent)).click()); await x.z(500);
    const n = await x.p.evaluate(() => [...document.querySelectorAll('#dlg button')].filter((b) => /Ronda/.test(b.textContent)).length); ok('al rato, las nueve rondas del Abierto', n === 9, n);
  });
  await con('la tarea de copias no responde y la lista general sí', { fichas: 0, indice: ['FESTIVA1', 'FESTIVB1', 'FESTIVC1'] }, async (x) => { await recorrido(x, 9000); });
  await con('todo cerrado, directo al jugador', { fichas: 0 }, async (x) => { await jugadores(x, 100000); });
  await con('jugador sin número FIDE en algunas rondas', { sinFide: (r, n) => (r === 2 || r === 6) && /B4$|BIM4$/.test(n) }, async (x) => { await jugadores(x, 15000); });
  await con('dos rondas fallan una vez', { caida: new Set(['RB000004', 'RB000007']) }, async (x) => { await jugadores(x, 30000); });
  for (const f of [Infinity, 0]) await con('en juego, fichas ' + (f ? 'abiertas' : 'cerradas'), { fichas: f, indice: ['ENVIVOA1', 'ENVIVOB1'] }, async ({ T, p, z, hasta, ir }) => {
    await ir('torneo/ENVIVOB1'); let v = await hasta((x) => x.n === 5 || x.err, 15000); ok('el grupo B en juego', v.n === 5 && /En juego/.test(v.t[0]) && /RE000005/.test(v.ruta), [v.tardo, v.ruta, v.err]);
    const j = T.torneos.get('ENVIVOB1').js[2]; await ir('clasificacion/ENVIVOB1/' + j.fideId); v = await hasta(completas, 20000); ok('jugador: cinco partidas, la última en juego', JUGADAS(v) === '1,2,3,4,5' && /En juego/.test(v.t[4]), v.t);
  });
  console.log(mal ? 'FALLOS: ' + mal : 'TODO BIEN'); process.exit(mal ? 1 : 0);
})();

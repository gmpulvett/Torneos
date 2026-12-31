// Copia las clasificaciones de Lichess a la rama «datos», tal como las da, para que la aplicación pueda leerlas (Lichess no permite leerlas desde otra web).
// Desde la V105 copia también la ficha de cada torneo (sus rondas y los nombres de sus grupos) a la carpeta t: la aplicación la usa cuando Lichess no se la da al teléfono.
// Lo lanza .github/workflows/clasificaciones.yml cada pocos minutos. Uso: node clasificaciones.js CARPETA
'use strict';
const fs = require('fs'), path = require('path');
const carpeta = path.join(process.argv[2] || 'datos', 'c'), carpetaT = path.join(process.argv[2] || 'datos', 't'), BASE = process.env.LICHESS || 'https://lichess.org', PAUSA = +(process.env.PAUSA || 700);
const MAX_PETICIONES = 150, MAX_ARCHIVOS = 400, MAX_FICHAS = 500, FICHAS_POR_VUELTA = 25, MIN = 60000;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
let peticiones = 0;
class Parar extends Error {}
async function pedir(ruta, lineas) {
  if (++peticiones > MAX_PETICIONES) throw new Parar('tope de peticiones');
  await esperar(PAUSA);
  const r = await fetch(BASE + ruta, { headers: { Accept: 'application/json', 'User-Agent': 'AjedrezEnVivo (github.com/gmpulvett/Torneos)' }, signal: AbortSignal.timeout(lineas ? 60000 : 20000) });
  if (r.status === 429) throw new Parar('Lichess pide esperar');
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(ruta + ': ' + r.status);
  return lineas ? (await r.text()).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : r.json();
}
/** Las rondas de un torneo TERMINADO, sacadas de sus propias partidas: esa descarga no tiene cupo, solo va a diez partidas por segundo. Se usa cuando Lichess no da más fichas. */
async function fichaPorPartidas(id, tour) {
  const r = await fetch(BASE + '/api/broadcast/' + id + '.pgn', { headers: { Accept: 'application/x-chess-pgn', 'User-Agent': 'AjedrezEnVivo (github.com/gmpulvett/Torneos)' }, signal: AbortSignal.timeout(120000) });
  if (!r.ok) { await r.arrayBuffer().catch(() => {}); throw new Error('PGN ' + r.status); }
  const rs = new Map(); let nombre = '';
  for (const p of (await r.text()).split(/\n(?=\[Event ")/)) {
    const de = (k) => (new RegExp('^\\[' + k + ' "(.*)"\\]', 'm').exec(p) || [])[1] || '', m = /\/broadcast\/[^/]+\/([^/]+)\/(\w{8})(?:\/\w{8})?$/.exec(de('BroadcastURL') || de('GameURL')); if (!m || rs.has(m[2])) continue; nombre = nombre || de('BroadcastName');
    const f = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(de('UTCDate') || de('Date')), n = de('Round').split('.')[0], t = m[1] !== '-' ? m[1].replace(/-/g, ' ') : 'Round ' + (/^\d+$/.test(n) ? n : rs.size + 1);
    rs.set(m[2], { id: m[2], name: t.charAt(0).toUpperCase() + t.slice(1), slug: m[1], finished: true, ongoing: false, startsAt: f ? Date.UTC(+f[1], f[2] - 1, +f[3], 12) : undefined });
  }
  const rounds = [...rs.values()]; return rounds.length ? { tour: tour || { id, name: nombre, info: {} }, rounds, defaultRoundId: rounds[rounds.length - 1].id } : null;
}
const archivo = (id) => path.join(carpeta, id + '.json');
function leer(id) { try { return JSON.parse(fs.readFileSync(archivo(id), 'utf8')); } catch (e) { return null; } }
const archivoT = (id) => path.join(carpetaT, id + '.json');
function leerT(id) { try { return JSON.parse(fs.readFileSync(archivoT(id), 'utf8')); } catch (e) { return null; } }
const valido = (id) => /^\w{8}$/.test(id || '');

(async () => {
  fs.mkdirSync(carpeta, { recursive: true }); fs.mkdirSync(carpetaT, { recursive: true });
  const top = await pedir('/api/broadcast/top'), ahora = Date.now();
  const cola = new Map(), past = ((top.past && top.past.currentPageResults) || []).slice(), viejos = [];
  // Los torneos terminados de las demás páginas de la lista, cada seis horas: cambian poco. Entre medias valen los de la última vez (guardados en paginas.txt), para ir completándolos vuelta a vuelta.
  const marca = path.join(carpetaT, 'paginas.txt'); let paginas = { hora: 0, lista: [] }; try { const x = JSON.parse(fs.readFileSync(marca, 'utf8')); if (x && Array.isArray(x.lista)) paginas = x; } catch (e) { /* la primera vez */ }
  if (ahora - paginas.hora > 360 * MIN) {
    try { for (let n = top.past && top.past.nextPage; n && n <= 5;) { const x = await pedir('/api/broadcast/top?page=' + n); viejos.push(...((x && x.past && x.past.currentPageResults) || [])); n = x && x.past && x.past.nextPage; } paginas = { hora: ahora, lista: viejos.map(({ tour: { description, ...tour }, round, group }) => ({ tour, round, group })) }; fs.writeFileSync(marca, JSON.stringify(paginas)); }
    catch (e) { console.log('páginas de terminados: ' + e.message); if (!viejos.length) viejos.push(...paginas.lista); }
  } else viejos.push(...paginas.lista);
  // Las fichas: la lista general trae de una vez cien torneos con todas sus rondas. Si algo falla aquí, las clasificaciones se copian igual.
  const grupos = new Map(); for (const t of (top.active || []).concat(past, viejos)) if (t.group && (t.group.tours || []).length > 1) for (const o of t.group.tours) if (!grupos.has(o.id)) grupos.set(o.id, { name: t.group.name, tours: t.group.tours });
  const guardarFicha = (d, group) => {
    if (!d || !d.tour || !valido(d.tour.id) || !(d.rounds || []).length) return; const v = leerT(d.tour.id), { description, ...tour } = d.tour;
    fs.writeFileSync(archivoT(d.tour.id), JSON.stringify({ hora: Date.now(), dato: { tour, rounds: d.rounds, defaultRoundId: d.defaultRoundId, group: group || grupos.get(d.tour.id) || (v && v.dato.group) || undefined } }));
  };
  try {
    const ix = (await pedir('/api/broadcast?nb=100', true)) || [], corto = (n, g) => (n.startsWith(g) ? n.slice(g.length).replace(/^[\s|:,·\-–—]+/, '') : '') || n;
    for (const d of ix) {
      const g = typeof d.group === 'string' ? d.group : '', h = g ? ix.filter((y) => y.group === g) : [];
      guardarFicha(d, grupos.get(d.tour.id) || (h.length > 1 ? { name: g, tours: h.map((y) => ({ id: y.tour.id, name: corto(y.tour.name, g), active: y.rounds.some((r) => !r.finished), live: y.rounds.some((r) => r.ongoing) })) } : null));
    }
  } catch (e) { console.log('lista general: ' + e.message); }
  // Cuándo terminó un torneo: si su clasificación se copió antes, le falta el final y se renueva ya.
  const finDe = (id) => { const v = leerT(id), rs = v ? v.dato.rounds : []; return rs.length && rs.every((r) => r.finished) ? Math.max(0, ...rs.map((r) => r.finishedAt || 0)) : 0; };
  const deTerminado = (id, fin, horas) => { const v = leer(id); return v && v.hora < fin + 10 * MIN ? 0 : horas * 60 * MIN; };
  // caduca: cada cuánto se renueva. Con partidas en vivo, siempre; en los demás, de vez en cuando; terminado hace más de un día, no cambia.
  const poner = (id, caduca, tour) => { if (!valido(id)) return; const a = cola.get(id); if (!a || caduca < a.caduca) cola.set(id, { id, caduca, tour: tour || (a && a.tour) }); };
  for (const t of top.active || []) {
    const vivo = !!(t.round && t.round.ongoing);
    poner(t.tour.id, vivo ? 0 : 45 * MIN, t.tour);
    for (const o of (t.group && t.group.tours) || []) if (o.id !== t.tour.id) poner(o.id, o.live ? 0 : 60 * MIN);
  }
  // De los terminados, también todos sus grupos (V105): antes, solo el que sale en la lista.
  for (const [l, horas] of [[past, 12], [viejos, 24 * 7]]) for (const t of l) {
    const fin = (t.round && t.round.finished && t.round.finishedAt) || 0; poner(t.tour.id, deTerminado(t.tour.id, Math.max(fin, finDe(t.tour.id)), horas), t.tour);
    for (const o of (t.group && t.group.tours) || []) if (o.id !== t.tour.id) poner(o.id, deTerminado(o.id, finDe(o.id) || fin, horas));
  }
  // Primero lo que está en vivo y, dentro de cada grupo, lo que lleva más tiempo sin renovarse: así todo llega a su turno aunque haya muchos torneos.
  const lista = [...cola.values()].map((x) => { const v = leer(x.id); return Object.assign(x, { antes: v ? v.hora : 0, conEquipos: x.tour ? !!x.tour.showTeamScores : !!(v && v.equipos) }); })
    .filter((x) => ahora - x.antes >= x.caduca).sort((a, b) => (a.caduca ? 1 : 0) - (b.caduca ? 1 : 0) || a.antes - b.antes);
  // Si hay partidas en vivo se deja una señal: la tarea sigue entonces copiando cada cinco minutos (ver el .yml).
  if (process.env.SENAL_VIVO && (top.active || []).some((t) => t.round && t.round.ongoing)) fs.writeFileSync(process.env.SENAL_VIVO, '1');
  let hechos = 0;
  for (const x of lista) {
    try {
      const jugadores = await pedir('/broadcast/' + x.id + '/players');
      if (!Array.isArray(jugadores)) continue;
      const equipos = x.conEquipos ? await pedir('/broadcast/' + x.id + '/teams/standings').catch((e) => { if (e instanceof Parar) throw e; return null; }) : null;
      fs.writeFileSync(archivo(x.id), JSON.stringify(Object.assign({ hora: Date.now(), jugadores }, Array.isArray(equipos) && equipos.length ? { equipos } : {}))); hechos++;
    } catch (e) { console.log(x.id, e.message); if (e instanceof Parar) break; }
  }
  // Las fichas que no venían en la lista general (grupos y torneos terminados hace más tiempo), unas pocas en cada vuelta. Si Lichess pide esperar, se sigue en la próxima.
  const faltan = [...new Set([...past, ...viejos].flatMap((t) => [t.tour.id, ...((t.group && t.group.tours) || []).map((o) => o.id)]).concat([...grupos.keys()]))].filter(valido)
    .filter((id) => { const v = leerT(id); return !v || (!v.dato.rounds.every((r) => r.finished) && Date.now() - v.hora > 60 * MIN); }).slice(0, FICHAS_POR_VUELTA);
  let fichas = 0, k = 0;
  for (; k < faltan.length; k++) { const id = faltan[k]; try { const d = await pedir('/api/broadcast/' + id); guardarFicha(d, d && d.group && d.group.tours ? { name: d.group.name, tours: d.group.tours } : null); fichas++; } catch (e) { console.log('ficha ' + id + ': ' + e.message); if (e instanceof Parar) break; } }
  // Las que Lichess no ha dado, si el torneo ha terminado, por sus partidas: dos minutos en cada vuelta como mucho.
  const acabados = new Map(); for (const t of [...past, ...viejos]) { if (t.round && t.round.finished) acabados.set(t.tour.id, t.tour); for (const o of (t.group && t.group.tours) || []) if (!acabados.has(o.id) && o.active === false && !o.live) acabados.set(o.id, null); }
  const t0 = Date.now(); let porPartidas = 0;
  for (const id of faltan.slice(k).filter((x) => acabados.has(x))) { if (Date.now() - t0 > 60000) break; try { const d = await fichaPorPartidas(id, acabados.get(id)); if (d) { guardarFicha(d); porPartidas++; } } catch (e) { console.log('partidas de ' + id + ': ' + e.message); } }
  const fs2 = fs.readdirSync(carpetaT).filter((f) => f.endsWith('.json')).map((f) => ({ f, hora: (leerT(f.slice(0, -5)) || { hora: 0 }).hora })).sort((a, b) => b.hora - a.hora);
  for (const x of fs2.slice(MAX_FICHAS)) fs.unlinkSync(path.join(carpetaT, x.f));
  console.log('Fichas guardadas: ' + Math.min(fs2.length, MAX_FICHAS) + '. Pedidas una a una: ' + fichas + ', por sus partidas: ' + porPartidas + ', de ' + faltan.length + '.');
  // Solo se guardan los más recientes.
  const todos = fs.readdirSync(carpeta).filter((f) => f.endsWith('.json')).map((f) => ({ f, hora: (leer(f.slice(0, -5)) || { hora: 0 }).hora })).sort((a, b) => b.hora - a.hora);
  for (const x of todos.slice(MAX_ARCHIVOS)) fs.unlinkSync(path.join(carpeta, x.f));
  console.log('Torneos a renovar: ' + lista.length + '. Renovados: ' + hechos + '. Peticiones: ' + peticiones + '.');
})().catch((e) => { console.error(e.message); process.exit(1); });

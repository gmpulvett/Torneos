// Copia las clasificaciones de Lichess a la rama «datos», tal como las da, para que la aplicación pueda leerlas (Lichess no permite leerlas desde otra web).
// Lo lanza .github/workflows/clasificaciones.yml cada pocos minutos. Uso: node clasificaciones.js CARPETA
'use strict';
const fs = require('fs'), path = require('path');
const carpeta = path.join(process.argv[2] || 'datos', 'c'), BASE = process.env.LICHESS || 'https://lichess.org', PAUSA = +(process.env.PAUSA || 700);
const MAX_PETICIONES = 150, MAX_ARCHIVOS = 400, MIN = 60000;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
let peticiones = 0;
class Parar extends Error {}
async function pedir(ruta) {
  if (++peticiones > MAX_PETICIONES) throw new Parar('tope de peticiones');
  await esperar(PAUSA);
  const r = await fetch(BASE + ruta, { headers: { Accept: 'application/json', 'User-Agent': 'AjedrezEnVivo (github.com/gmpulvett/Torneos)' }, signal: AbortSignal.timeout(20000) });
  if (r.status === 429) throw new Parar('Lichess pide esperar');
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(ruta + ': ' + r.status);
  return r.json();
}
const archivo = (id) => path.join(carpeta, id + '.json');
function leer(id) { try { return JSON.parse(fs.readFileSync(archivo(id), 'utf8')); } catch (e) { return null; } }
const valido = (id) => /^\w{8}$/.test(id || '');

(async () => {
  fs.mkdirSync(carpeta, { recursive: true });
  const top = await pedir('/api/broadcast/top'), ahora = Date.now();
  const cola = new Map();
  // caduca: cada cuánto se renueva. Con partidas en vivo, siempre; en los demás, de vez en cuando; terminado hace más de un día, no cambia.
  const poner = (id, caduca, tour) => { if (!valido(id)) return; const a = cola.get(id); if (!a || caduca < a.caduca) cola.set(id, { id, caduca, tour: tour || (a && a.tour) }); };
  for (const t of top.active || []) {
    const vivo = !!(t.round && t.round.ongoing);
    poner(t.tour.id, vivo ? 0 : 45 * MIN, t.tour);
    for (const o of (t.group && t.group.tours) || []) if (o.id !== t.tour.id) poner(o.id, o.live ? 0 : 60 * MIN);
  }
  for (const t of (top.past && top.past.currentPageResults) || []) poner(t.tour.id, 12 * 60 * MIN, t.tour);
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
  // Solo se guardan los más recientes.
  const todos = fs.readdirSync(carpeta).filter((f) => f.endsWith('.json')).map((f) => ({ f, hora: (leer(f.slice(0, -5)) || { hora: 0 }).hora })).sort((a, b) => b.hora - a.hora);
  for (const x of todos.slice(MAX_ARCHIVOS)) fs.unlinkSync(path.join(carpeta, x.f));
  console.log('Torneos a renovar: ' + lista.length + '. Renovados: ' + hechos + '. Peticiones: ' + peticiones + '.');
})().catch((e) => { console.error(e.message); process.exit(1); });

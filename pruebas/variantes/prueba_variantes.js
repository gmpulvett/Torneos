// Botón «Atrás» (volver al punto de la variante) y foco al abrir una partida, en iPhone y Android simulados.
// Uso: servidor en 8123 (python3 -m http.server 8123) y node pruebas/variantes/prueba_variantes.js [iphone|android]
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const modo = process.argv[2] || 'iphone';
const PGN = '[Event "Prueba de variantes"]\n[White "Uno, Ana"]\n[Black "Dos, Bela"]\n[Result "1-0"]\n\n'
  + '1. e4 (1. d4 d5 (1... Nf6 2. c4 (2. Nf3 g6) 2... e6) 2. c4) 1... e5 2. Nf3 {Desarrolla el caballo y ataca el peón.} 2... Nc6 {1/2-1/2 Steinberg,N (2512)-Smirin,I (2613) Campeonato de Israel por Equipos 2018, Israel (7.1). Una partida muy instructiva sobre la estructura de peones en el centro.} 3. Bb5 1-0\n';
let fallos = 0;
const ok = (cond, texto) => { console.log((cond ? 'BIEN  ' : 'MAL   ') + texto); if (!cond) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await p.route(/lichess|githubusercontent/, (r) => r.abort()); const err = []; p.on('pageerror', (e) => err.push(String(e)));
  const z = (ms) => p.waitForTimeout(ms);
  // Todo lo que se manda al lector por las dos zonas de aviso, y cada vez que el foco cambia de sitio.
  // Voz del teléfono simulada: dos voces en español; cada frase «dura» 30 ms por letra y avisa al terminar, como el teléfono.
  await p.addInitScript(() => {
    window.voz = [];
    const voces = [{ name: 'Mónica', lang: 'es-ES', voiceURI: 'monica', default: true }, { name: 'Paulina', lang: 'es-MX', voiceURI: 'paulina', default: false }];
    let actual = null, reloj = null;
    window.SpeechSynthesisUtterance = function (t) { this.text = t; this.rate = 1; this.volume = 1; };
    const ss = { getVoices: () => voces, addEventListener() {}, cancel() { clearTimeout(reloj); actual = null; window.voz.push(['(cancelar)', Math.round(performance.now())]); },
      speak(u) { if (!u.text.trim()) return; actual = u; window.voz.push([u.text, Math.round(performance.now()), u.voice ? u.voice.name : '', u.rate]); reloj = setTimeout(() => { if (actual === u && u.onend) u.onend(); }, u.text.length * 30); } };
    Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
  });
  await p.addInitScript(() => {
    window.dichos = []; window.focos = [];
    document.addEventListener('focusin', (e) => { const t = e.target; window.focos.push((t.id ? '#' + t.id : t.tagName) + ' «' + (t.getAttribute('aria-label') || t.textContent || '').trim().slice(0, 40) + '»'); }, true);
    const mirar = () => { for (const id of ['aviso', 'avisoYa']) { const z = document.getElementById(id); if (z) new MutationObserver(() => { const t = z.textContent.replace(/\u200B/g, '').trim(); if (t) { window.dichos.push(t); (window.tiempos = window.tiempos || []).push([id, t, Math.round(performance.now())]); } }).observe(z, { childList: true, subtree: true, characterData: true }); } };
    document.addEventListener('DOMContentLoaded', mirar);
  });
  const limpiar = () => p.evaluate(() => { window.dichos = []; window.focos = []; });
  const dichos = () => p.evaluate(() => window.dichos.slice());
  const foco = () => p.evaluate(() => { const f = document.activeElement; return (f.getAttribute('aria-label') || f.textContent || '').trim(); });
  const pulsar = async (nombre, espera) => { await p.evaluate((n) => { const b = [...document.querySelectorAll('.navPartida button')].find((x) => x.querySelector('span') && x.querySelector('span').textContent === n); b.focus(); b.click(); }, nombre); await z(espera || 1200); };
  const ultimo = async () => { const d = await dichos(); return d[d.length - 1] || ''; };

  // ----- Un PGN con variantes y subvariantes en una base -----
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'var-')), archivo = path.join(dir, 'variantes.pgn'); fs.writeFileSync(archivo, PGN);
  await p.goto('http://localhost:8123/#/bases'); await z(1500);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /Añadir un PGN/.test(b.textContent)).click())]);
  await fc.setFiles(archivo); await z(1500);
  await p.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /Guardar aquí/.test(b.textContent)).click()); await z(1500);
  await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /variantes/i.test(b.textContent)).click()); await z(1200);
  await limpiar();
  await p.evaluate(() => document.querySelector('#vista .lista button').click()); await z(2500);

  // ----- Al abrir: el lector va directo a Siguiente, sin pasar por el título y sin leer los datos -----
  const focos = await p.evaluate(() => window.focos.slice());
  console.log('  focos al abrir: ' + focos.join(' → '));
  ok(/Siguiente/.test(await foco()), 'al abrir la partida, el lector está en Siguiente');
  ok(!focos.some((f) => f.startsWith('#titulo')), 'no pasa por el título');
  const alAbrir = await dichos(); console.log('  dicho al abrir: ' + JSON.stringify(alAbrir));
  ok(!alAbrir.some((d) => /contra|Uno, Ana|Partida 1 de/.test(d)), 'no se leen los datos de la partida');

  // ----- El botón está en la barra, entre Siguiente y Final -----
  const barra = await p.evaluate(() => [...document.querySelectorAll('.navPartida button')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')).join(' | '));
  console.log('  barra: ' + barra);
  ok(/Siguiente \| Atrás \| Final/.test(barra.replace(/\u200B/g, 'Siguiente')), 'botón «Atrás» entre Siguiente y Final');

  // ----- Entrar en la variante 1.d4, en su subvariante 1...Cf6 y en la sub-subvariante 2.Cf3 -----
  const elegir = async (n) => { await p.evaluate((k) => document.querySelectorAll('dialog[open] .columna button')[k].click(), n); await z(1200); };
  await pulsar('Siguiente'); await elegir(1); // 1.d4
  await pulsar('Siguiente'); await elegir(1); // 1...Cf6
  await pulsar('Siguiente'); await elegir(1); // 2.Cf3
  await pulsar('Siguiente'); // 2...g6
  ok(/Gustavo seis/.test(await ultimo()), 'dentro de la sub-subvariante: 2... Gustavo seis');
  await limpiar(); await pulsar('Atrás');
  ok(/caballo Félix seis/.test(await ultimo()), 'primer toque: al punto de 2.c4 / 2.Cf3 (después de 1... caballo Félix seis) — ' + await ultimo());
  ok(!/continuaciones/.test(await ultimo()), 'no dice cuántas continuaciones hay');
  ok(/Atrás/.test(await foco()), 'el lector se queda en el botón');
  await pulsar('Atrás');
  ok(/David cuatro/.test(await ultimo()), 'segundo toque: al punto de 1... David cinco / 1... caballo Félix seis (después de 1. David cuatro) — ' + await ultimo());
  await pulsar('Atrás');
  ok(/Posición inicial/.test(await ultimo()), 'tercer toque: a la posición inicial, donde están 1. Eva cuatro y 1. David cuatro — ' + await ultimo());
  await pulsar('Atrás');
  ok(/^Línea principal\./.test(await ultimo()), 'cuarto toque: ya en la línea principal');
  // En la línea principal, más adelante
  await pulsar('Siguiente'); await elegir(0); await pulsar('Siguiente'); await pulsar('Siguiente');
  // Jugada con comentario: primero la jugada, sola; el comentario, aparte y medio segundo después.
  const t = await p.evaluate(() => window.tiempos.slice(-2));
  console.log('  jugada y comentario: ' + JSON.stringify(t));
  ok(t.length === 2 && /^2, caballo Félix tres\.$/.test(t[0][1]) && t[1][1] === 'Desarrolla el caballo y ataca el peón.' && t[1][2] - t[0][2] >= 450, 'la jugada se dice sola y el comentario aparte, con pausa');
  await pulsar('Atrás');
  ok(/^Línea principal\./.test(await ultimo()), 'en la línea principal (2. caballo Félix tres) dice que ya está en ella');
  // Pasar enseguida a la jugada siguiente: el comentario pendiente no se dice.
  await pulsar('Anterior'); await p.evaluate(() => { window.tiempos = []; }); await pulsar('Siguiente', 200); await pulsar('Siguiente', 1500);
  const t2 = await p.evaluate(() => window.tiempos.map((x) => x[1]));
  console.log('  pasando rápido: ' + JSON.stringify(t2));
  ok(!t2.includes('Desarrolla el caballo y ataca el peón.'), 'pasando rápido, el comentario de la jugada que se deja atrás no se dice');
  // Siguiente desde el punto de las variantes abre el cuadro
  await pulsar('Inicio'); await pulsar('Siguiente');
  ok(await p.evaluate(() => !!document.querySelector('dialog[open]') && /Dos líneas/.test(document.querySelector('dialog[open]').textContent)), 'Siguiente en el punto de las variantes abre el cuadro');
  const cuadro = await p.evaluate(() => [...document.querySelectorAll('#dlg .columna button')].map((b) => b.getAttribute('aria-label') || b.textContent).join(' | '));
  console.log('  cuadro: ' + cuadro + ' | foco: ' + await foco());
  ok(/^Dos líneas\. Principal, Eva cuatro \| David cuatro \| Ignorar variantes$/.test(cuadro), 'cuadro: «Dos líneas», «Principal», jugada sin número e «Ignorar variantes» abajo');
  // Ignorar variantes: Siguiente va solo por la principal, sin cuadro y sin decir continuaciones.
  await p.evaluate(() => [...document.querySelectorAll('#dlg .columna button')].pop().click()); await z(1200);
  ok(/^1, Eva cuatro\.$/.test(await ultimo()), 'Ignorar variantes: hace la jugada principal — ' + await ultimo());
  await pulsar('Inicio'); await pulsar('Siguiente');
  ok(!(await p.evaluate(() => !!document.querySelector('dialog[open]'))) && !/continuaciones/.test(await ultimo()), 'después, Siguiente ya no abre el cuadro ni dice continuaciones — ' + await ultimo());

  // ----- Comentario largo al pasar jugadas a mano: el botón Siguiente no recupera su nombre (y no corta al lector) mientras se puede estar diciendo -----
  // Se vuelve a abrir la partida: «Ignorar variantes» vale hasta salir de ella.
  await p.goto('http://localhost:8123/#/bases'); await z(1200);
  await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /variantes/i.test(b.textContent)).click()); await z(1200);
  await p.evaluate(() => document.querySelector('#vista .lista button').click()); await z(2000);
  await pulsar('Siguiente', 800); await elegir(0); await pulsar('Siguiente'); await pulsar('Siguiente');
  await p.evaluate(() => { window.dichos = []; }); await pulsar('Siguiente', 9500);
  const largo = await p.evaluate(() => ({ d: window.dichos.slice(), sig: document.querySelectorAll('.navPartida button')[2].getAttribute('aria-label') }));
  console.log('  comentario largo: ' + JSON.stringify(largo.d));
  ok(largo.d.some((x) => /^1\/2-1\/2 Steinberg.*centro\.$/.test(x)) && largo.sig === '\u200B', 'comentario largo entero y Siguiente sigue sin nombre a los 9,5 s (no corta al lector)');
  // ----- Final de una variante: el lector pasa a Atrás -----
  await pulsar('Inicio', 600); await pulsar('Siguiente', 800); await elegir(1); await pulsar('Siguiente', 800); await elegir(0); await pulsar('Siguiente');
  await p.evaluate(() => { window.dichos = []; }); await pulsar('Siguiente', 1200);
  console.log('  fin de variante: ' + JSON.stringify(await dichos()) + ' | foco: ' + await foco());
  ok(/^Atrás$/.test(await foco()) && (await dichos()).includes('Fin de la variante.'), 'al final de una variante, «Fin de la variante» y el lector en Atrás');
  await pulsar('Atrás');
  ok(/Posición inicial/.test(await ultimo()), 'Atrás desde ahí: al punto donde empieza la variante 1. David cuatro (la posición inicial) — ' + await ultimo());
  await pulsar('Inicio', 600);

  // ----- Reproducción con comentarios: voz del teléfono; la primera vez se eligen voz y velocidad -----
  await p.goto('http://localhost:8123/#/bases'); await z(1200);
  await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /variantes/i.test(b.textContent)).click()); await z(1200);
  await p.evaluate(() => { window.App.ponerAjuste('velRepro', 1); document.querySelector('#vista .lista button').click(); }); await z(2000);
  await pulsar('Reproducir', 1000);
  const dlg1 = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.querySelector('h2').textContent + ' | ' + [...d.querySelectorAll('.columna button')].map((b) => b.getAttribute('aria-label') || b.textContent).join(' | ') : ''; });
  console.log('  primera vez: ' + dlg1);
  ok(/^Voz de la reproducción \| La del teléfono, verificado \| Mónica \(España\), no verificado \| Paulina \(México\), no verificado/.test(dlg1), 'primera vez: no reproduce; se abre la elección de voz');
  await p.evaluate(() => [...document.querySelectorAll('dialog[open] .columna button')].find((b) => /Paulina/.test(b.textContent)).click()); await z(800);
  const dlg2 = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.querySelector('h2').textContent : ''; });
  ok(dlg2 === 'Velocidad de la voz', 'después, la velocidad');
  await p.evaluate(() => [...document.querySelectorAll('dialog[open] .columna button')].find((b) => b.textContent === 'Rápida').click()); await z(800);
  const tras = await p.evaluate(() => ({ aj: [window.App.aj.vozRepro, window.App.aj.velRepVoz, window.App.aj.vozReproElegida], dlg: !!document.querySelector('dialog[open]'), voz: window.voz.slice(-1)[0], rep: document.querySelector('.navPartida button.activo') ? 'sí' : 'no' }));
  console.log('  tras elegir: ' + JSON.stringify(tras) + ' | foco: ' + await foco());
  ok(tras.aj.join() === 'paulina,1.4,true' && !tras.dlg && /^Listo/.test(tras.voz[0]) && tras.voz[2] === 'Paulina' && /Reproducir/.test(await foco()), 'voz y velocidad guardadas, muestra con la voz elegida y el lector vuelve a Reproducir');
  await p.evaluate(() => { window.voz = []; window.dichos = []; }); await pulsar('Reproducir', 16000);
  const vz = await p.evaluate(() => window.voz.filter((x) => x[0] !== '(cancelar)'));
  console.log('  voz: ' + JSON.stringify(vz.map((x, i) => x[0] + (i ? ' (+' + (x[1] - vz[i - 1][1]) + ')' : ''))));
  const ic = vz.findIndex((x) => /^Desarrolla/.test(x[0])), jd = vz.findIndex((x) => /^2, caballo Félix tres/.test(x[0]));
  ok(ic > 0 && vz[ic - 1] === vz[jd] && vz[ic][1] - vz[jd][1] >= vz[jd][0].length * 30 + 450, 'el comentario empieza medio segundo después de acabar la jugada');
  ok(vz[ic + 1] && /caballo César seis/.test(vz[ic + 1][0]) && vz[ic + 1][1] - vz[ic][1] >= vz[ic][0].length * 30 + 450 + 200, 'la jugada siguiente llega cuando acaba el comentario y medio segundo (y el golpe)');
  const ja = vz.findIndex((x) => /^Eva cinco/.test(x[0]));
  ok(ja > 0 && vz[ja + 1] && vz[ja + 1][1] - vz[ja][1] < 1300 && vz[ja + 1][1] - vz[ja][1] >= 950, 'sin comentario, al ritmo elegido (1 s)');
  ok(vz.every((x) => x[2] === 'Paulina' && x[3] === 1.4), 'con la voz y la velocidad elegidas');
  const iN = vz.findIndex((x) => /^caballo César seis/.test(x[0])), iB = vz.findIndex((x) => /alfil Bela cinco/.test(x[0]));
  const dicho = vz.slice(iN + 1, iB).map((x) => x[0]).join(' ');
  console.log('  comentario largo en trozos: ' + JSON.stringify(vz.slice(iN + 1, iB).map((x) => x[0])));
  ok(dicho === '1/2-1/2 Steinberg,N (2512)-Smirin,I (2613) Campeonato de Israel por Equipos 2018, Israel (7.1). Una partida muy instructiva sobre la estructura de peones en el centro.', 'reproducción: el comentario largo se dice entero, en trozos, antes de la jugada siguiente');
  ok(!(await p.evaluate(() => window.dichos.some((d) => /Eva cuatro|Desarrolla/.test(d)))), 'el lector no dice lo mismo a la vez');
  // Segunda partida con comentarios: ya no pregunta.
  await pulsar('Inicio', 600); await pulsar('Reproducir', 1500);
  ok(!(await p.evaluate(() => !!document.querySelector('dialog[open]'))), 'la segunda vez ya no pregunta');
  await pulsar('Anterior', 500);

  // ----- Partida sin comentarios: la reproducción no usa la voz del teléfono -----
  await p.goto('http://localhost:8123/#/tablero'); await z(1200);
  await p.evaluate(() => [...document.querySelectorAll('#vista button')].find((b) => /Partida nueva/.test(b.textContent)).click()); await z(1500);
  const toca = async (c) => { await p.evaluate((n) => { const b = [...document.querySelectorAll('#tablero button')].find((x) => (x.getAttribute('aria-label') || '').startsWith(n)); b.click(); }, c); await z(700); };
  ok(await p.evaluate(() => { const b = [...document.querySelectorAll('.navPartida button')].find((x) => x.getAttribute('aria-label') === 'Atrás'); return !!b && !b.hidden; }), 'partida nueva: el botón Atrás está a la vista');
  await toca('Eva dos'); await toca('Eva cuatro'); await toca('Eva siete'); await toca('Eva cinco'); await pulsar('Inicio', 600);
  await p.evaluate(() => { window.voz = []; window.dichos = []; }); await pulsar('Reproducir', 3500);
  ok(!(await p.evaluate(() => window.voz.some((x) => x[0].trim() && x[0] !== '(cancelar)'))) && (await dichos()).some((d) => /Eva cinco/.test(d)), 'sin comentarios: lo dice el lector, no la voz del teléfono');

  console.log('Errores de página: ' + (err.length ? err.join(' | ') : 'ninguno'));
  console.log(fallos ? fallos + ' FALLOS' : 'Todo bien');
  await nav.close();
})();

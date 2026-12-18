// Banco de pruebas del reconocedor: pasa partidas dictadas (sonido + marcas) y cuenta, jugada a jugada, las apuntadas bien, las apuntadas mal y las no apuntadas.
// Uso: node banco.js VOCABULARIO(todo|fon|nor) [umbral] archivos(sin extensión)...   Con DET=1 enseña cada fallo.
const { chromium } = require('playwright'); const fs = require('fs'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '../../../lib/chess.js'), 'utf8') + ';globalThis.ChessLib=ChessLib;');
const D = require('../../../dictado.js'), N = require('../../../nucleo.js');
const [cual, umbralT, ...archivos] = process.argv.slice(2), umbral = +umbralT;
const LETRAS = ['a', 'be', 'ce', 'de', 'e', 'efe', 'ge', 'hache'], NOMBRES = ['ana', 'bela', 'vela', 'bella', 'césar', 'david', 'eva', 'félix', 'feliz', 'gustavo', 'héctor'];
const voc = D.gramatica('es', cual), modoOir = process.env.MODO || cual;
const gram = JSON.stringify(voc.concat('[unk]'));
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const pag = await nav.newPage(); pag.on('pageerror', (e) => console.log('[error]', e.message));
  await pag.goto((process.env.URL0 || 'http://localhost:8123/') + 'pruebas/dictado/banco/index.html'); await pag.evaluate(() => cargar());
  const T = { ok: 0, mal: 0, nada: 0 }, fallos = {};
  for (const a of archivos) {
    const marcas = JSON.parse(fs.readFileSync(a + '.json', 'utf8')), finales = await pag.evaluate(([u, g, tz]) => pasar(u, g, tz), [a + '.wav', gram, +process.env.TROZO || 0]);
    const c = new N.Chess(), R = { ok: 0, mal: 0, nada: 0 };
    const tramos = [];
    marcas.forEach((m, i) => {
      const desde = m.t0 - 0.3, hasta = i + 1 < marcas.length ? marcas[i + 1].t0 - 0.3 : 1e9, fen = c.fen();
      // Lo que cae en el tramo de esta jugada, frase a frase, como lo vería la pantalla (lo que queda a medias se junta con lo siguiente).
      let pend = '', hechas = [], oidos = [], f2 = fen;
      c.move(m.san);
      for (const f of finales) {
        const ps = f.result.filter((p) => p.start >= desde && p.start < hasta); if (!ps.length) continue;
        const t = D.limpiar(ps.map((p) => p.word).join(' '), ps, umbral, 'es', modoOir); oidos.push(ps.map((p) => (p.era ? '{' + p.era + '}' : p.word) + (p.conf < 0.9 ? '(' + p.conf.toFixed(2) + ')' : '')).join(' ')); if (!t) continue;
        const s = D.oir(f2, (pend ? pend + ' ' : '') + t, 'es', true, modoOir); pend = '';
        for (const j of s.jugadas) { hechas.push(j.san); const k = new N.Chess(f2); k.move(j.san); f2 = k.fen(); }
        if (s.pendiente) pend = s.pendiente.texto;
      }
      let r = hechas.length === 1 && hechas[0] === m.san ? 'ok' : hechas.length ? 'mal' : 'nada';
      tramos.push({ i, m, fen, r, oidos, hechas, ps: [].concat(...finales.map((f) => f.result.filter((p) => p.start >= desde && p.start < hasta))) });
    });
    // Repaso: lo que no dio jugada se vuelve a reconocer pudiendo oír solo las jugadas legales de la posición.
    for (const t of tramos) {
      const { m, fen, ps } = t; let r = t.r;
      if (r === 'nada' && ps.length && modoOir === 'fonetico' && ps.some((p) => D.vocabulario('es', modoOir).has(p.word) && /^(P|F|R|ENR)$/.test((D.fichasDe(p.word, 'es', modoOir)[0] || {}).t || ''))) {
        const fr = D.frasesLegales(fen, 'es', modoOir), x = await pag.evaluate(([u, a, b, g]) => repasar(u, a, b, g), [a + '.wav', ps[0].start - 0.5, ps[ps.length - 1].end + 0.5, JSON.stringify(fr.concat('[unk]'))]);
        const s = D.oir(fen, x.text, 'es', true, modoOir), casa = s.jugadas.length === 1 && D.casaElRepaso(ps, x.result, 'es', +process.env.MINREP || 0.6, s.jugadas[0]);
        t.rep = x.result.map((p) => p.word + (p.conf < 0.9 ? '(' + p.conf.toFixed(2) + ')' : '')).join(' ') + ' [' + x.ms + ' ms, ' + fr.length + ' frases]' + (casa ? '' : ' NO CASA');
        if (s.jugadas.length === 1 && !s.aviso && casa) { r = s.jugadas[0].san === m.san ? 'ok' : 'mal'; t.hechas = [s.jugadas[0].san]; T.rescatadas = (T.rescatadas || 0) + 1; }
      }
      // Prueba al revés: la misma frase, en una posición donde esa jugada NO es legal. El repaso no debe inventarse otra.
      if (process.env.NEG && ps.length) {
        const otra = tramos[(t.i + 7) % tramos.length].fen; let legal = true; try { new N.Chess(otra).move(m.san); } catch (e) { legal = false; }
        const s0 = D.oir(otra, D.limpiar('', ps, umbral, 'es', modoOir), 'es', true, modoOir);
        if (!legal && !s0.jugadas.length) {
          const fr = D.frasesLegales(otra, 'es', modoOir), x = await pag.evaluate(([u, a, b, g]) => repasar(u, a, b, g), [a + '.wav', ps[0].start - 0.5, ps[ps.length - 1].end + 0.5, JSON.stringify(fr.concat('[unk]'))]);
          const s = D.oir(otra, x.text, 'es', true, modoOir), casa = s.jugadas.length === 1 && D.casaElRepaso(ps, x.result, 'es', +process.env.MINREP || 0.6, s.jugadas[0]);
          T.neg = (T.neg || 0) + 1; if (s.jugadas.length && !s.aviso) { T.negCruda = (T.negCruda || 0) + 1; if (casa) { T.negFalsa = (T.negFalsa || 0) + 1; console.log('   FALSA ' + m.dicho + ' -> ' + x.text + ' => ' + s.jugadas[0].san + ' (confianzas ' + x.result.map((p) => p.conf.toFixed(2)).join(' ') + '; primera: ' + ps.map((p) => p.word + '(' + p.conf.toFixed(2) + ')').join(' ') + ')'); } }
        }
      }
      R[r]++; T[r]++;
      const oidos = t.oidos, hechas = t.hechas;
      if (r !== 'ok' || (process.env.DET === '2' && t.rep)) { const k = m.dicho + ' -> ' + oidos.join(' | ') + (t.rep ? '  repaso: ' + t.rep : '') + (hechas.length ? '  => ' + hechas.join(' ') : ''); if (process.env.DET) console.log('   ' + r.toUpperCase() + ' ' + m.san + ': ' + k); }
    }
    console.log(a.padEnd(44), 'bien', R.ok, 'mal', R.mal, 'sin apuntar', R.nada);
  }
  const n = T.ok + T.mal + T.nada; console.log('TOTAL (' + cual + ', umbral ' + umbral + '): bien ' + T.ok + ' (' + (100 * T.ok / n).toFixed(1) + ' %), MAL ' + T.mal + ' (' + (100 * T.mal / n).toFixed(1) + ' %), sin apuntar ' + T.nada + ' (' + (100 * T.nada / n).toFixed(1) + ' %) de ' + n + (T.rescatadas ? '; rescatadas por el repaso ' + T.rescatadas : '') + (T.neg ? '; al revés: ' + T.neg + ' pruebas, ' + (T.negCruda || 0) + ' jugadas inventadas sin el filtro, ' + (T.negFalsa || 0) + ' con el filtro' : ''));
  await nav.close();
})();

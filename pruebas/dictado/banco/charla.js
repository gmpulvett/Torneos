// Charla que no es dictado: ¿cuántas jugadas se apuntan por error?
const { chromium } = require('playwright'); const fs = require('fs'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '../../../lib/chess.js'), 'utf8') + ';globalThis.ChessLib=ChessLib;');
const D = require('../../../dictado.js'), N = require('../../../nucleo.js');
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const pag = await nav.newPage();
  await pag.goto((process.env.URL0 || 'http://localhost:8123/') + 'pruebas/dictado/banco/index.html'); await pag.evaluate(() => cargar());
  const modo = process.argv[2], gram = JSON.stringify(D.gramatica('es', modo).concat('[unk]'));
  for (const a of process.argv.slice(3)) {
    const finales = await pag.evaluate(([u, g]) => pasar(u, g), [a, gram]); let fen = N.FEN_INICIAL, hechas = [], avisos = 0, pend = '', repasos = 0;
    for (const f of finales) {
      const t = D.limpiar(f.text, f.result, null, 'es', modo); if (process.env.DET) console.log('  «' + f.result.map((p) => p.word + (p.conf < 0.9 ? '(' + p.conf.toFixed(2) + ')' : '')).join(' ') + '» -> «' + t + '»'); if (!t) continue;
      let s = D.oir(fen, (pend ? pend + ' ' : '') + t, 'es', true, modo); pend = '';
      if (!s.jugadas.length && modo === 'fonetico' && f.result.some((p) => D.vocabulario('es', modo).has(p.word) && /^(P|F|R|ENR)$/.test((D.fichasDe(p.word, 'es', modo)[0] || {}).t || ''))) {
        repasos++; const x = await pag.evaluate(([u, a2, b, g]) => repasar(u, a2, b, g), [a, f.result[0].start - 0.5, f.result[f.result.length - 1].end + 0.5, JSON.stringify(D.frasesLegales(fen, 'es', modo).concat('[unk]'))]);
        const s2 = D.oir(fen, x.text, 'es', true, modo); if (s2.jugadas.length === 1 && !s2.aviso && D.casaElRepaso(f.result, x.result, 'es', null, s2.jugadas[0])) { s = s2; if (process.env.DET) console.log('     REPASO: ' + x.text); }
      }
      for (const j of s.jugadas) { hechas.push(j.san); const k = new N.Chess(fen); k.move(j.san); fen = k.fen(); }
      if (s.aviso) avisos++; if (s.pendiente) pend = s.pendiente.texto;
    }
    console.log(a, modo, '-> jugadas apuntadas por error:', hechas.length, hechas.join(' '), '| avisos de no entendido:', avisos, '| repasos:', repasos, '| frases:', finales.length);
  }
  await nav.close();
})();

// Dictado de verdad: pasa grabaciones por el reconocedor interno (dentro del navegador) y después por el pulido.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const voces = process.argv.slice(2);
const ref = JSON.parse(fs.readFileSync(__dirname + '/../voz/frases.json', 'utf8')).map((x) => x[0]).join(' ');
function wer(a, b) { const A = a.split(' '), B = b.split(' '); const T = Array.from({ length: A.length + 1 }, (_, i) => [i]); for (let j = 1; j <= B.length; j++) T[0][j] = j; for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++) T[i][j] = Math.min(T[i - 1][j] + 1, T[i][j - 1] + 1, T[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1)); return T[A.length][B.length] / A.length; }
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices['iPhone 13'] }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.goto('http://127.0.0.1:8123/Torneos/diccionario/?sinsw'); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 20000 });
  for (const voz of voces) {
    const r = await p.evaluate(async (voz) => {
      const Voz = await import('./js/voz-interna.js');
      const t0 = performance.now(); await Voz.preparar(); const tCarga = performance.now() - t0;
      const buf = await (await fetch('/' + voz + '.wav')).arrayBuffer(); const pcm = new Int16Array(buf, 44);
      const palabras = [];
      Voz.escuchar({ alFinal: (t, ps) => { for (const w of ps) { const ant = palabras[palabras.length - 1]; palabras.push({ w: w.word, ini: w.start, fin: w.end, conf: w.conf, pausa: ant ? Math.max(0, Math.round((w.start - ant.fin) * 1000)) : 0 }); } } }, 16000);
      const t1 = performance.now();
      for (let i = 0; i < pcm.length; i += 4096) { const d = new Float32Array(Math.min(4096, pcm.length - i)); for (let k = 0; k < d.length; k++) d[k] = pcm[i + k] / 32768; Voz.darAudio(d, 16000); if ((i / 4096) % 8 === 0) await new Promise((ok) => setTimeout(ok, 0)); }
      let n = -1, quieto = 0; while (quieto < 6) { await new Promise((ok) => setTimeout(ok, 500)); if (palabras.length === n) quieto++; else { quieto = 0; n = palabras.length; } }
      await Voz.terminar(); await new Promise((ok) => setTimeout(ok, 800));
      const tRec = performance.now() - t1; Voz.dejarDeEscuchar();
      const { E } = window.__dp; const pul = E.pulidor.pulir('', { palabras });
      return { tCarga: Math.round(tCarga), tRec: Math.round(tRec), dur: pcm.length / 16000, bruto: palabras.map((x) => x.w).join(' '), pulido: pul.texto, pausas: palabras.filter((x) => x.pausa > 400).map((x) => x.w + ':' + x.pausa).join(' ') };
    }, voz);
    console.log('=== ' + voz + '  carga ' + r.tCarga + ' ms, reconoce ' + r.dur.toFixed(0) + ' s de voz en ' + (r.tRec / 1000).toFixed(1) + ' s, errores de palabra ' + (wer(ref, r.bruto) * 100).toFixed(1) + ' %');
    console.log('BRUTO:  ' + r.bruto); console.log('PULIDO: ' + r.pulido);
  }
  await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });

// Sin internet: la aplicación entera guardada en el teléfono. Además, otra aplicación del mismo sitio borra las cachés del navegador y no pasa nada.
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8123/Torneos/diccionario/';
let fallos = 0; const exige = (ok, que) => { console.log((ok ? '  bien: ' : '*** FALLO: ') + que); if (!ok) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const disp of ['iPhone 13', 'Pixel 7']) {
    console.log(disp);
    const ctx = await nav.newContext({ ...devices[disp] }); const p = await ctx.newPage(); const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(BASE); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 30000 });
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
    const guardados = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('dp-app'); q.onsuccess = () => { const t = q.result.transaction('f').objectStore('f').getAllKeys(); t.onsuccess = () => ok(t.result.length); }; }));
    exige(guardados >= 30, 'archivos guardados en el teléfono: ' + guardados);
    // otra aplicación del mismo sitio borra todas las cachés del navegador (como hace «Ajedrez en vivo» al actualizarse)
    await p.evaluate(async () => { await caches.open('otra-app'); for (const k of await caches.keys()) await caches.delete(k); });
    await ctx.setOffline(true);
    await p.reload(); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 30000 });
    exige(true, 'sin internet, la aplicación abre');
    await p.fill('#texto', 'hola como estas haber si llueve'); await p.click('#bPulir'); await p.waitForSelector('#resTexto');
    exige((await p.textContent('#resTexto')) === 'Hola, ¿cómo estás? A ver si llueve.', 'sin internet, pule: ' + await p.textContent('#resTexto'));
    await p.click('#btnCerrar'); await p.click('#bPreguntar'); await p.waitForFunction(() => !!window.__dp.E.lex.t.defs && !!window.__dp.E.lex.t.sinos && !!window.__dp.E.lex.t.propio, null, { timeout: 30000 });
    await p.fill('#pPalabra', 'casa'); await p.click('#pSignificado'); await p.waitForTimeout(400); exige(/donde vive/i.test(await p.textContent('#pResp')), 'sin internet, da significados');
    await p.click('#pSinonimos'); await p.waitForTimeout(400); exige(/Sinónimos de casa/.test(await p.textContent('#pResp')), 'sin internet, da sinónimos');
    // el reconocedor de voz (sus archivos de programa) también está guardado
    const voz = await p.evaluate(async () => { const r = await fetch('../voz/vosk.wasm'); return r.ok ? (await r.arrayBuffer()).byteLength : 0; });
    exige(voz > 2000000, 'sin internet, el programa del dictado está guardado: ' + voz + ' bytes');
    exige(!errores.length, 'sin errores: ' + errores.join(' | '));
    await ctx.close();
  }
  await nav.close(); console.log(fallos ? fallos + ' FALLOS' : 'SIN INTERNET: todo bien'); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

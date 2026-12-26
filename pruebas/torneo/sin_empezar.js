// «Sin empezar» mientras nadie ha movido (V98): node pruebas/torneo/sin_empezar.js iphone|android
const { chromium, devices } = require('playwright'); const M = require('../auditoria/mock.js'), E = M.E; let fallos = 0; const ok = (c, t, x) => { console.log((c ? 'BIEN  ' : 'MAL   ') + t + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const limite of [false, 'ficha']) {
    E.partidas[2].sans = []; E.limite = limite; const que = limite ? ' (otro camino)' : '';
    const ctx = await nav.newContext({ ...devices[process.argv[2] === 'android' ? 'Pixel 7' : 'iPhone 13'], serviceWorkers: 'block' }), p = await ctx.newPage(), err = []; p.on('pageerror', (e) => err.push(String(e))); await M.instalar(p);
    const z = (ms) => p.waitForTimeout(ms), ver = () => p.evaluate(() => [...document.querySelectorAll('.lista .tarjeta')].map((b) => ({ dicho: b.getAttribute('aria-label'), visto: (b.querySelector('.mtTexto') || b).lastChild.textContent, mini: !!b.querySelector('.miniTab') })));
    await p.goto('http://localhost:8123/#/'); await z(1500); await p.click('text=Torneo de prueba'); await z(2000);
    let v = await ver(); ok(/Sin empezar\.$/.test(v[2].dicho) && v[2].visto === 'Sin empezar' && v[2].mini, 'Sin jugadas: «Sin empezar», con su tablero' + que, v); ok(/En juego\.$/.test(v[0].dicho) && v[0].visto === 'En juego' && /Ganan blancas/.test(v[1].dicho), 'Las demás, igual que antes' + que, v);
    await p.evaluate(() => document.querySelectorAll('.lista .tarjeta')[2].click()); await z(2000);
    const r1 = await p.evaluate(() => [...document.querySelectorAll('.marcador .reloj')].map((b) => b.textContent)); ok(r1.length === 2 || !!limite, 'Los relojes siguen saliendo en la partida' + que, r1);
    E.partidas[2].sans = ['e4']; await z(4000); ok(await p.evaluate(() => /e4/.test(document.querySelector('.jugadas').textContent)), 'La primera jugada llega sola' + que);
    await p.click('#btnAtras'); await z(limite ? 33000 : 17000); v = await ver(); ok(/En juego\.$/.test(v[2].dicho) && v[2].visto === 'En juego', 'Con la primera jugada pasa a «En juego»' + que, v);
    ok(!err.length, 'Sin errores' + que, err); await ctx.close();
  }
  console.log(fallos ? 'FALLOS: ' + fallos : 'TODO BIEN'); await nav.close(); process.exit(fallos ? 1 : 0);
})();

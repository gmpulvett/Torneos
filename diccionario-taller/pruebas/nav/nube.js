// Memoria en la nube: dos teléfonos de la misma persona, otra persona distinta, y el caso sin conexión.
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8123/Torneos/diccionario/', NUBE = 'http://127.0.0.1:8124';
let fallos = 0; const exige = (ok, que) => { console.log((ok ? '  bien: ' : '*** FALLO: ') + que); if (!ok) fallos++; };
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const telefono = async (disp) => {
    const ctx = await nav.newContext({ ...devices[disp], serviceWorkers: 'block' }); const p = await ctx.newPage();
    await p.route('**/js/config.js', async (r) => { const o = await r.fetch(); r.fulfill({ response: o, body: (await o.text()).replace("nubeUrl: ''", "nubeUrl: '" + NUBE + "'") }); });
    await p.goto(BASE); await p.waitForFunction(() => window.__dp && window.__dp.E.listo, null, { timeout: 20000 });
    return { ctx, p };
  };
  const aprende = async (p, texto, de, a) => {
    await p.fill('#texto', texto); await p.click('#bPulir'); await p.waitForSelector('#resTexto'); await p.click('#bEditar'); await p.waitForSelector('#resEdit');
    const t = await p.inputValue('#resEdit'); await p.fill('#resEdit', t.replace(new RegExp(de, 'i'), a)); await p.click('#bListo'); await p.waitForTimeout(300); await p.click('#btnCerrar'); await p.waitForTimeout(300);
  };
  const pule = async (p, texto) => { await p.fill('#texto', texto); await p.click('#bPulir'); await p.waitForSelector('#resTexto'); const t = await p.textContent('#resTexto'); await p.click('#btnCerrar'); await p.waitForTimeout(200); return t; };
  const enNube = async () => JSON.parse(await (await fetch(NUBE + '/__ver')).text());

  await fetch(NUBE + '/__borrar');
  const A = await telefono('iPhone 13');
  const codigoA = await A.p.evaluate(() => window.__dp.E.codigo); exige(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(codigoA), 'el teléfono A tiene su código: forma correcta');
  await aprende(A.p, 'soy daniel pulvet', 'Pulvet', 'Pulvett'); await A.p.waitForTimeout(4000);
  let n = await enNube(); exige(n.length === 1, 'tras aprender, hay un bloque en la nube');
  exige(!/pulvet/i.test(JSON.stringify(n)), 'el bloque de la nube no deja leer la palabra (cifrado)');
  exige(!n[0][0].includes(codigoA.replace(/-/g, '')), 'el código no viaja a la nube');

  // segundo teléfono de la misma persona: recupera con el código
  const B = await telefono('Pixel 7');
  const codigoB = await B.p.evaluate(() => window.__dp.E.codigo); exige(codigoB !== codigoA, 'un teléfono nuevo nace con otro código y la memoria vacía');
  exige((await pule(B.p, 'soy pulvet')) === 'Soy pulvet.', 'el teléfono B, sin recuperar, no sabe nada de A');
  await B.p.click('#btnMenu'); await B.p.click('#mMemoria'); await B.p.click('#memRecuperar'); await B.p.fill('#recCodigo', codigoA.toLowerCase().replace(/-/g, ' ')); await B.p.click('#recBoton'); await B.p.waitForTimeout(2500);
  exige(await B.p.evaluate(() => window.__dp.E.codigo) === codigoA, 'B adopta el código de A');
  await B.p.click('#btnCerrar'); await B.p.waitForTimeout(300);
  exige((await pule(B.p, 'soy pulvet')) === 'Soy Pulvett.', 'B corrige con la memoria recuperada');

  // sin conexión: B aprende algo, queda pendiente, y al volver la conexión llega a A
  await B.ctx.setOffline(true);
  await aprende(B.p, 'vivo en collado vilalba', 'vilalba', 'Villalba'); await B.p.waitForTimeout(3500);
  exige(await B.p.evaluate(() => window.__dp.E.sincPendiente) === true, 'sin conexión, queda pendiente de sincronizar');
  exige((await pule(B.p, 'voy a vilalba')).includes('Villalba'), 'sin conexión, B ya usa lo aprendido');
  await B.ctx.setOffline(false); await B.p.evaluate(() => window.dispatchEvent(new Event('online'))); await B.p.waitForTimeout(3000);
  exige(await B.p.evaluate(() => window.__dp.E.sincPendiente) === false, 'al volver la conexión, se sincroniza sola');
  await A.p.reload(); await A.p.waitForFunction(() => window.__dp && window.__dp.E.listo); await A.p.waitForTimeout(2500);
  exige((await pule(A.p, 'voy a vilalba')).includes('Villalba'), 'A recibe lo que aprendió B');
  // olvidar en A llega a B
  await A.p.click('#btnMenu'); await A.p.click('#mMemoria'); await A.p.waitForTimeout(500);
  exige(await A.p.locator('#memLista li').count() === 2, 'A ve las dos palabras aprendidas');
  await A.p.click('#memLista li:has-text("pulvet") .mini'); await A.p.waitForTimeout(4000); await A.p.click('#btnCerrar');
  await B.p.reload(); await B.p.waitForFunction(() => window.__dp && window.__dp.E.listo); await B.p.waitForTimeout(2500);
  exige((await pule(B.p, 'soy pulvet')) === 'Soy pulvet.', 'lo olvidado en A también se olvida en B');

  // otra persona: su memoria es suya y la de Daniel no va con la app
  const C = await telefono('iPhone 13');
  exige((await C.p.evaluate(() => window.__dp.E.memoria.length)) === 0, 'otra persona empieza con la memoria vacía');
  exige((await pule(C.p, 'voy a vilalba')) === 'Voy a vilalba.', 'la memoria de Daniel no aparece en el teléfono de otra persona');
  await aprende(C.p, 'hola soy ana torrealva', 'torrealva', 'Torrealba'); await C.p.waitForTimeout(4000);
  n = await enNube(); exige(n.length === 2, 'cada persona tiene su propio bloque en la nube');
  // código equivocado
  await C.p.click('#btnMenu'); await C.p.click('#mMemoria'); await C.p.click('#memRecuperar'); await C.p.fill('#recCodigo', 'ABCD-EFGH-JKLM-NPQR'); await C.p.click('#recBoton'); await C.p.waitForTimeout(2500);
  exige((await C.p.getAttribute('#vista', 'data-pantalla')) === 'recuperar', 'con un código que no existe no pasa nada');
  await nav.close(); console.log(fallos ? fallos + ' FALLOS' : 'NUBE: todo bien'); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

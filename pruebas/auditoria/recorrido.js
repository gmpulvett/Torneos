// Recorre TODAS las pantallas y ventanas con Lichess de pega y apunta, para el lector de pantalla: dónde cae el foco, qué se oye en cada control y en qué orden,
// controles sin nombre, nombres repetidos seguidos, controles dentro de controles, lo oculto que se puede enfocar y el orden que contradice la pantalla.
const { chromium, devices } = require('playwright'); const M = require('./mock.js'); const E = M.E; const path = require('path');
const modo = process.argv[2] || 'iphone';
(async () => {
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ ...devices[modo === 'iphone' ? 'iPhone 13' : 'Pixel 7'], serviceWorkers: 'block' }); const p = await ctx.newPage();
  await M.instalar(p); await p.addInitScript(M.ESPIA); const err = []; p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) err.push('consola: ' + m.text()); });
  const z = (ms) => p.waitForTimeout(ms);
  let avisos = 0;
  const foto = async (que) => {
    const r = await p.evaluate(() => {
      const visible = (e) => { if (!e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none'; };
      const nom = (e) => {
        const lb = e.getAttribute('aria-labelledby'); if (lb) return lb.split(/\s+/).map((i) => (document.getElementById(i) || {}).textContent || '').join(' ').trim();
        const a = e.getAttribute('aria-label'); if (a != null) return a.replace(/\u200B/g, '').trim();
        if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) { const l = e.id && document.querySelector('label[for="' + e.id + '"]'); return ((l ? l.textContent : '') || e.placeholder || '').trim(); }
        // Lo que no está oculto al lector dentro del control.
        const c = e.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').replace(/\u200B/g, '').trim();
      };
      const dl = document.querySelector('dialog[open]#dlg') || document.querySelector('dialog[open]'), caja = dl || document.body;
      const SEL = 'button, a[href], input, select, textarea, [tabindex="0"]';
      const todos = [...caja.querySelectorAll(SEL)].filter((e) => visible(e) && !e.closest('[inert]') && !e.disabled);
      const pr = [];
      const ocultosEnfocables = todos.filter((e) => e.closest('[aria-hidden="true"]'));
      const leidos = todos.filter((e) => !e.closest('[aria-hidden="true"]'));
      for (const e of ocultosEnfocables) pr.push('OCULTO PERO ENFOCABLE: ' + e.tagName + ' ' + (e.textContent || '').trim().slice(0, 30));
      const mudoAdrede = (e) => e.getAttribute('aria-label') === '\u200B';
      for (const e of leidos) if (!nom(e) && !mudoAdrede(e)) pr.push('SIN NOMBRE: ' + e.tagName + (e.id ? '#' + e.id : '') + '.' + e.className + ' «' + (e.textContent || '').trim().slice(0, 30) + '»');
      for (const e of leidos) if (e.parentElement && e.parentElement.closest(SEL.replace(', [tabindex="0"]', ''))) pr.push('CONTROL DENTRO DE CONTROL: ' + nom(e).slice(0, 40));
      for (let i = 1; i < leidos.length; i++) if (nom(leidos[i]) && nom(leidos[i]) === nom(leidos[i - 1]) && !leidos[i].closest('#tablero') && !leidos[i].classList.contains('fuera')) pr.push('NOMBRE REPETIDO SEGUIDO: ' + nom(leidos[i]).slice(0, 40));
      // Orden: un control que va después en la página pero queda entero por encima del anterior en la pantalla (sin contar barras fijas).
      const fijo = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const ps = getComputedStyle(x).position; if (ps === 'fixed' || ps === 'sticky') return true; } return false; };
      const flujo = leidos.filter((e) => !fijo(e) && !e.closest('header.barra'));
      for (let i = 1; i < flujo.length; i++) { const a = flujo[i - 1].getBoundingClientRect(), b = flujo[i].getBoundingClientRect(); if (b.bottom <= a.top + 1) pr.push('ORDEN: «' + nom(flujo[i]).slice(0, 30) + '» va después de «' + nom(flujo[i - 1]).slice(0, 30) + '» pero se ve encima'); }
      // Tamaño para el dedo.
      for (const e of leidos) { const b = e.getBoundingClientRect(); if (!e.closest('#tablero') && !e.closest('.jugadas') && !e.closest('header.barra') && !e.closest('.navPartida') && !e.closest('.marcador') && (b.width < 40 || b.height < 36) && e.tagName !== 'A') pr.push('PEQUEÑO (' + Math.round(b.width) + 'x' + Math.round(b.height) + '): ' + nom(e).slice(0, 30)); }
      // Imágenes sin texto y sin ocultar
      for (const s of caja.querySelectorAll('svg, img')) if (visible(s) && !s.closest('[aria-hidden="true"]') && s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label') && !s.getAttribute('alt')) pr.push('DIBUJO SIN OCULTAR: ' + (s.closest('button, a') ? nom(s.closest('button, a')).slice(0, 30) : s.id || s.className.baseVal || s.tagName));
      // Se sale de la pantalla por la derecha
      if (!dl && document.documentElement.scrollWidth > innerWidth + 2) pr.push('LA PÁGINA SE SALE A LO ANCHO: ' + document.documentElement.scrollWidth + ' > ' + innerWidth);
      const f = document.activeElement;
      const lista = leidos.filter((e) => !e.closest('#tablero')).map((e) => (mudoAdrede(e) ? '(mudo)' : nom(e).slice(0, 70)));
      const cas = leidos.filter((e) => e.closest('#tablero')).length;
      const textos = [...caja.querySelectorAll('h1, h2, h3, p, li')].filter((e) => visible(e) && !e.closest('[aria-hidden="true"]') && !e.querySelector(SEL) && !e.closest('button, a') && e.textContent.trim()).map((e) => e.tagName.toLowerCase() + ':' + e.textContent.replace(/\s+/g, ' ').trim().slice(0, 90));
      return { foco: f && f !== document.body ? (f.id ? '#' + f.id + ' ' : f.tagName + ' ') + '«' + (mudoAdrede(f) ? '(mudo)' : nom(f).slice(0, 60)) + '»' : 'NADA', lista, cas, pr, titulo: document.querySelector('#titulo').textContent, textos };
    });
    const d = await p.evaluate(() => { const x = window.dichos; window.dichos = []; return x; });
    console.log('\n=== ' + que + ' [' + r.titulo + ']\n  foco: ' + r.foco + '\n  dicho: ' + JSON.stringify(d) + '\n  controles (' + r.lista.length + (r.cas ? ' + ' + r.cas + ' casillas' : '') + '): ' + r.lista.join(' | ').slice(0, 2600) + '\n  textos: ' + r.textos.join(' | ').slice(0, 900));
    for (const x of r.pr) { avisos++; console.log('  >> ' + x); }
    if (r.foco === 'NADA') { avisos++; console.log('  >> FOCO PERDIDO'); }
    return r;
  };
  const ir = async (ruta, espera) => { await p.goto('http://localhost:8123/#/' + ruta); await z(espera || 1100); };
  const pulsa = async (texto, donde) => { const r = await p.evaluate(([t, d]) => { const caja = d ? document.querySelector(d) : (document.querySelector('dialog[open]#dlg') || document.querySelector('dialog[open]') || document.body); const b = [...caja.querySelectorAll('button, a[href]')].find((x) => x.getClientRects().length && ((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')).includes(t)); if (!b) return false; b.focus(); b.click(); return true; }, [texto, donde || '']); if (!r) console.log('  (no encontrado: ' + texto + ')'); await z(750); return r; };
  const cerrar = async () => { await p.evaluate(() => { const d = document.querySelector('#dlg'); if (d.open) { const x = d.querySelector('.cabDialogo button[aria-label="Cerrar"]'); if (x) x.click(); else d.close(); } const m = document.querySelector('#menu'); if (m.open) m.close(); }); await z(400); };

  // ---------- Torneos ----------
  await ir('', 1500); await foto('TORNEOS, en juego');
  for (const s of ['Finalizados', 'Próximos', 'Buscar']) { await pulsa(s, '.secciones'); await foto('TORNEOS, ' + s); }
  await p.fill('#buscar', 'prueba'); await z(1600); await foto('TORNEOS, búsqueda «prueba»');
  await pulsa('Filtros'); await foto('VENTANA Filtros'); await pulsa('En juego'); await pulsa('Aceptar'); await z(900); await foto('TORNEOS, tras filtrar');
  await pulsa('Filtros'); await pulsa('Quitar los filtros'); await pulsa('Aceptar'); await z(600);
  await p.click('#btnMenu'); await z(500); await foto('MENÚ PRINCIPAL'); await cerrar();
  await ir('torneo/' + M.TID + '/' + M.RID, 1500); await foto('TORNEO, ronda en vivo');
  await pulsa('Mostrar todas las rondas'); await foto('VENTANA Rondas'); await cerrar();
  await pulsa('Exportar PGN'); await foto('VENTANA Exportar PGN'); await cerrar();
  await pulsa('Información del torneo'); await foto('VENTANA Información del torneo'); await cerrar();
  await pulsa('Clasificación'); await z(900); await foto('CLASIFICACIÓN');
  await pulsa('Carlsen'); await z(1400); await foto('CLASIFICACIÓN, un jugador');
  // ---------- Partida terminada ----------
  await ir('torneo/' + M.TID + '/' + M.RID, 1300); await pulsa('Uno, Ana', '.lista'); await z(1500); await foto('PARTIDA TERMINADA (torneo)');
  await pulsa('Siguiente', '.navPartida'); await z(900); await foto('PARTIDA, tras Siguiente');
  await pulsa('Siguiente', '.navPartida'); await pulsa('Siguiente', '.navPartida'); await pulsa('Siguiente', '.navPartida'); await pulsa('Siguiente', '.navPartida'); await pulsa('Siguiente', '.navPartida'); await z(700); await foto('PARTIDA, última jugada');
  await pulsa('Siguiente', '.navPartida'); await z(500); await foto('PARTIDA, Siguiente en la última');
  await p.click('#btnLeer'); await z(900); await foto('PARTIDA, Leer posición');
  await p.click('#btnPiezas'); await z(600); await foto('VENTANA Piezas'); await cerrar();
  await pulsa('Resumen'); await z(700); await foto('PARTIDA, Resumen');
  await pulsa('Blancas: Uno'); await z(700); await foto('PARTIDA, tocar al jugador de blancas');
  await p.click('#btnPartida'); await z(600); await foto('MENÚ DE LA PARTIDA (torneo)');
  await pulsa('Datos de la partida'); await z(900); await foto('VENTANA Datos de la partida'); await pulsa('Volver al menú'); await z(500); await foto('MENÚ DE LA PARTIDA, al volver de Datos');
  await pulsa('Compartir y exportar'); await foto('APARTADO Compartir y exportar'); await pulsa('Volver al menú'); await z(400);
  await pulsa('Tablero y ajustes'); await foto('APARTADO Tablero y ajustes'); await pulsa('Volver al menú'); await z(400);
  await pulsa('Anotar esta jugada'); await foto('VENTANA Anotar'); await pulsa('Comentario después'); await foto('VENTANA Comentario'); await cerrar();
  await pulsa('Motor', '.navPartida'); await z(4000); const fm = await foto('PARTIDA, motor activado'); await pulsa('Motor', '.navPartida'); await z(400);
  await pulsa('Reproducir', '.navPartida'); await z(300); await foto('PARTIDA, reproduciendo'); await pulsa('Pausar', '.navPartida'); await z(300);
  await pulsa('Girar', '.navPartida'); await z(400); await foto('PARTIDA, girada');
  await p.click('#bPartidaSig'); await z(1500); await foto('PARTIDA, tras «Partida siguiente»');
  // ---------- Mis bases ----------
  await ir('bases'); await foto('MIS BASES, vacío');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), pulsa('Añadir archivos PGN o ZIP')]); await fc.setFiles(path.join(__dirname, 'libro.pgn')); await z(900);
  await foto('VENTANA Guardar la base (elegir carpeta)'); await pulsa('Guardar aquí'); await z(1500); await foto('MIS BASES, con una base');
  await pulsa('Nueva carpeta'); await foto('VENTANA Nueva carpeta'); await p.fill('#campoTexto', 'Mis aperturas'); await pulsa('Guardar'); await z(800); await foto('MIS BASES, con carpeta');
  await pulsa('Opciones de libro'); await foto('VENTANA Opciones de la base (nodo)'); await cerrar();
  await pulsa('Más opciones'); await foto('VENTANA Más opciones'); await pulsa('Respaldo de mis bases'); await foto('VENTANA Respaldo'); await cerrar();
  await pulsa('Base de datos, libro'); await z(1200); await foto('BASE, lista de partidas');
  await pulsa('Opciones de la base'); await foto('VENTANA Opciones de la base'); await pulsa('Listar por jugadores'); await foto('VENTANA Jugadores'); await cerrar();
  await pulsa('1. '); await z(1400); await foto('PARTIDA DE UNA BASE (libro con variantes)');
  await pulsa('Siguiente', '.navPartida'); await pulsa('Siguiente', '.navPartida'); await pulsa('Siguiente', '.navPartida'); await z(500); await pulsa('Siguiente', '.navPartida'); await z(700); await foto('VENTANA Cuadro de variantes');
  await pulsa('caballo Félix seis'); await z(800); await foto('PARTIDA, dentro de la variante'); await pulsa('Atrás', '.navPartida'); await z(700); await foto('PARTIDA, tras Atrás'); await pulsa('Quedarme aquí'); await z(900);
  await p.click('#btnPartida'); await z(600); await foto('MENÚ DE LA PARTIDA (base)'); await cerrar();
  await p.click('#btnAtras'); await z(1200); await foto('BASE, al volver de la partida');
  await pulsa('3. '); await z(1400); await foto('PARTIDA CON JUGADA ILEGAL EN EL ARCHIVO');
  await ir('busca'); await p.fill('#buscaTodas', 'kasparov'); await pulsa('Buscar'); await z(900); await foto('BUSCAR EN TODAS MIS BASES');
  // ---------- Tablero de análisis ----------
  await ir('tablero'); await foto('TABLERO DE ANÁLISIS');
  await pulsa('Partida nueva'); await z(1300); await foto('PARTIDA NUEVA');
  const toca = async (c) => { await p.evaluate((n) => { const b = [...document.querySelectorAll('#tablero button')].find((x) => (x.getAttribute('aria-label') || '').startsWith(n)); b.focus(); b.click(); }, c); await z(700); };
  await toca('Eva dos'); await foto('PARTIDA NUEVA, pieza seleccionada'); await toca('Eva cuatro'); await z(500); await foto('PARTIDA NUEVA, tras jugar');
  await p.click('#btnAtras'); await z(700); await foto('VENTANA ¿Guardar la partida?'); await pulsa('Guardar'); await z(700); await foto('VENTANA Guardar en mis bases de datos'); await pulsa('Crear aquí una base de datos nueva'); await foto('VENTANA Base de datos nueva'); await p.fill('#campoTexto', 'Mis análisis'); await pulsa('Guardar'); await z(1300); await foto('TRAS GUARDAR LA PARTIDA NUEVA');
  await ir('tablero'); await z(500); await foto('TABLERO DE ANÁLISIS, de vuelta'); await pulsa('Pegar una posición en FEN'); await foto('VENTANA Posición desde un FEN'); await cerrar();
  await ir('editor/0'); await foto('COLOCAR LAS PIEZAS');
  // ---------- Problemas ----------
  await ir('problemas', 2500); await cerrar(); await foto('PROBLEMAS, temas'); await ir('problemas/fork', 1500); await foto('PROBLEMAS, niveles'); await ir('problema/fork/0', 2000); await foto('UN PROBLEMA');
  await pulsa('Pista', '.navPartida'); await z(600); await foto('PROBLEMA, Pista'); await pulsa('Ver la solución', '.navPartida'); await z(600); await foto('PROBLEMA, Solución'); await pulsa('Siguiente problema', '.navPartida'); await z(900); await foto('PROBLEMA, siguiente');
  // ---------- Lo demás ----------
  await ir('portapapeles'); await cerrar(); await foto('PORTAPAPELES');
  await ir('tiempo'); await foto('RELOJ Y CRONÓMETRO'); await ir('reloj'); await foto('RELOJ, preparar'); await pulsa('Preparar el reloj'); await foto('RELOJ, listo'); await pulsa('Reloj de las blancas'); await z(400); await foto('RELOJ, en marcha');
  await ir('crono'); await foto('CRONÓMETRO');
  await ir('ajustes'); await foto('AJUSTES GENERALES');
  for (const a of ['tablero', 'lectura', 'motor', 'directo', 'lichess', 'preferencias', 'problemas', 'compartir']) { await ir('ajustes/' + a, 700); await foto('AJUSTES ' + a); }
  for (const a of ['tablero/tablero', 'tablero/tamTab', 'lectura/fonetico', 'lectura/vozRepro', 'lectura/velRepVoz', 'motor/lineas', 'directo/alInstante', 'preferencias/tema', 'preferencias/pais', 'preferencias/velRepro'].concat(modo === 'android' ? ['lectura/vozAndroid', 'lectura/velVoz'] : [])) { await ir('ajustes/' + a, 700); await foto('AJUSTE ' + a); }
  await ir('ajustes/tablero', 700); await pulsa('Sonido de la pieza al caer'); await foto('AJUSTE de activar, tras pulsarlo'); await pulsa('Sonido de la pieza al caer');
  await ir('ayuda'); const ay = await foto('AYUDA'); await ir('ayuda/0', 700); await foto('AYUDA, primer apartado');
  await ir('acerca'); await foto('INFORMACIÓN'); await ir('novedades'); await foto('NOVEDADES');
  await ir('dictar', 2500); await foto('DICTAR PARTIDA'); await ir('editor/0/voz', 2500); await foto('DICTAR POSICIÓN'); await ir('escaner', 2500); await foto('ESCÁNER');
  console.log('\nAVISOS: ' + avisos + '\nErrores de página: ' + (err.length ? err.join(' | ') : 'ninguno'));
  await nav.close();
})();

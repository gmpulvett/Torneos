// Solo Android (V82, 22/12/2026). Tableros, piezas y discos de color dibujados como imagen, para que se vean igual en cualquier navegador.
// Motivo: algunos navegadores (Samsung Internet sobre todo) oscurecen las páginas a la fuerza cuando el teléfono está en modo oscuro, aunque la página diga que ya tiene sus colores:
// las piezas negras salían grises y el tablero cambiaba. Eso lo hacen con los fondos, los textos y los dibujos de la página, no con lo pintado en un lienzo (canvas).
// No cambia nada de lo demás: los botones de las casillas siguen siendo los mismos, con su nombre, su foco y su sitio; el lienzo va detrás, oculto al lector, y solo copia lo que ellos dicen.
// Se entera de los cambios mirando la página (MutationObserver): partida.js, problemas.js, bases.js, dictado.js, escaner.js y vistas.js no saben que existe. En iPhone, iPad y ordenador no hace nada.
// Si algo falla o las figuras no han cargado, se queda el dibujo de siempre.
(function () {
  'use strict';
  const R = document.documentElement;
  if (!R.classList.contains('dibujado')) return; // la pone el guion de la cabecera de index.html, solo en Android
  const SEL = '#tablero, .escTablero, .miniTab, .paleta button, .ficha, .mtDisco, .opcionFila .m';
  const estilo = (n, alt) => getComputedStyle(R).getPropertyValue(n).trim() || alt;
  const figuras = {}; let listas = false, colores = null;

  function mirarColores() { colores = { clara: estilo('--clara', '#C9A06A'), oscura: estilo('--oscura', '#66422A'), acento: estilo('--acento', '#C9A46C') }; }
  function cargar() {
    const col = { pb: estilo('--pb', '#FFFFFF'), pn: estilo('--pn', '#000000'), pd: estilo('--pd', '#ECECEC') };
    return Promise.all(Object.keys(window.PIEZAS).map((cod) => new Promise((ok, mal) => {
      const im = new Image(); im.onload = () => { figuras[cod] = im; ok(); }; im.onerror = mal;
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" width="270" height="270">'
        + window.PIEZAS[cod].replace(/var\(--(p[bnd])\)/g, (t, k) => col[k]) + '</svg>');
    })));
  }
  function nuevo(clase) { const l = document.createElement('canvas'); l.className = clase; l.setAttribute('aria-hidden', 'true'); return l; }
  /** Ajusta el lienzo a los puntos reales de la pantalla y devuelve con qué pintar, en medidas de la página. null si todavía no se ve. */
  function preparar(l, w, h) {
    if (!(w > 0 && h > 0)) return null;
    const d = Math.min(4, Math.max(2, window.devicePixelRatio || 1)), W = Math.round(w * d), H = Math.round(h * d);
    if (l.width !== W || l.height !== H) { l.width = W; l.height = H; }
    const g = l.getContext('2d'); if (!g) return null;
    g.setTransform(W / w, 0, 0, H / h, 0, 0); g.clearRect(0, 0, w, h); return g;
  }
  // Las casillas se pintan de punto entero a punto entero: sin rayitas entre ellas.
  function casilla(g, l, i, j) {
    const e = l.width / 8, x0 = Math.round(j * e), y0 = Math.round(i * e), x1 = Math.round((j + 1) * e), y1 = Math.round((i + 1) * e);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(x0, y0, x1 - x0, y1 - y0); g.restore();
  }
  const num = (n, a) => +n.getAttribute(a) || 0;

  function tablero(tab) {
    const bs = [...tab.children].filter((x) => x.tagName === 'BUTTON'); if (bs.length !== 64) return;
    let l = tab.querySelector(':scope > canvas.lienzo'); if (!l) { l = nuevo('lienzo'); tab.append(l); }
    const lado = tab.clientWidth, g = preparar(l, lado, lado); if (!g) return;
    const c = lado / 8;
    bs.forEach((b, k) => {
      const i = k >> 3, j = k & 7, osc = b.classList.contains('o');
      g.fillStyle = osc ? colores.oscura : colores.clara; casilla(g, l, i, j);
      if (b.classList.contains('elegida')) { g.fillStyle = 'rgba(70,190,120,.6)'; casilla(g, l, i, j); } else if (b.classList.contains('ultima')) { g.fillStyle = 'rgba(255,221,64,.3)'; casilla(g, l, i, j); }
      for (const s of b.querySelectorAll('.coord')) {
        const num1 = s.classList.contains('n');
        g.fillStyle = osc ? colores.clara : colores.oscura; g.font = '700 ' + Math.min(13, Math.max(8, lado / 42)) + 'px system-ui, Roboto, Arial, sans-serif';
        g.textAlign = num1 ? 'left' : 'right'; g.textBaseline = num1 ? 'top' : 'alphabetic';
        g.fillText(s.textContent, num1 ? j * c + 3 : (j + 1) * c - 3, num1 ? i * c + 3 : (i + 1) * c - 3);
      }
      const f = figuras[b.dataset.p]; if (f) g.drawImage(f, (j + 0.03) * c, (i + 0.03) * c, c * 0.94, c * 0.94);
      if (b.classList.contains('destino')) { g.fillStyle = 'rgba(20,30,20,.38)'; g.beginPath(); g.arc((j + 0.5) * c, (i + 0.5) * c, c * 0.14, 0, 7); g.fill(); }
    });
    // Las flechas (última jugada y motor), tal como las ha puesto partida.js.
    const fl = tab.querySelector('#flechas');
    if (fl) for (const n of fl.children) {
      g.globalAlpha = num(n, 'opacity') || 1;
      if (n.tagName === 'line') { g.strokeStyle = n.getAttribute('stroke'); g.lineWidth = num(n, 'stroke-width') * c; g.lineCap = 'round'; g.beginPath(); g.moveTo(num(n, 'x1') * c, num(n, 'y1') * c); g.lineTo(num(n, 'x2') * c, num(n, 'y2') * c); g.stroke(); }
      else if (n.tagName === 'polygon') { g.fillStyle = n.getAttribute('fill'); g.beginPath(); for (const q of n.getAttribute('points').split(' ')) { const [x, y] = q.split(','); g.lineTo(x * c, y * c); } g.closePath(); g.fill(); }
      g.globalAlpha = 1;
    }
    tab.classList.add('conLienzo');
  }
  /** El tablero pequeño del dictado y del escáner. */
  function pequeno(tab) {
    const cs = [...tab.children].filter((x) => x.tagName === 'DIV'); if (cs.length !== 64) return;
    let l = tab.querySelector(':scope > canvas.lienzo'); if (!l) { l = nuevo('lienzo'); tab.append(l); }
    const lado = tab.clientWidth, g = preparar(l, lado, lado); if (!g) return;
    const c = lado / 8;
    cs.forEach((b, k) => {
      const i = k >> 3, j = k & 7;
      g.fillStyle = b.classList.contains('os') ? colores.oscura : colores.clara; casilla(g, l, i, j);
      if (b.classList.contains('ult')) { g.strokeStyle = colores.acento; g.lineWidth = 3; g.strokeRect(j * c + 1.5, i * c + 1.5, c - 3, c - 3); }
      const f = figuras[b.dataset.p]; if (f) g.drawImage(f, (j + 0.04) * c, (i + 0.04) * c, c * 0.92, c * 0.92);
    });
    tab.classList.add('conLienzo');
  }
  /** Tablerito de la lista de partidas: el dibujo se cambia por un lienzo con la misma clase, que vistas.js trata igual. */
  function mini(s) {
    if (s.tagName !== 'CANVAS') {
      const l = nuevo('miniTab'); l.pos = { marcas: [...s.querySelectorAll('.mtU')].map((r) => [num(r, 'x'), num(r, 'y')]), piezas: [...s.querySelectorAll('use')].map((u) => [u.getAttribute('href').slice(4), num(u, 'x'), num(u, 'y')]) };
      s.replaceWith(l); s = l;
    }
    const lado = s.clientWidth, g = s.pos && preparar(s, lado, lado); if (!g) return;
    const c = lado / 8;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? colores.oscura : colores.clara; casilla(g, s, i, j); }
    g.fillStyle = 'rgba(255,214,64,.5)'; for (const [x, y] of s.pos.marcas) casilla(g, s, y, x);
    for (const [cod, x, y] of s.pos.piezas) if (figuras[cod]) g.drawImage(figuras[cod], x * c, y * c, c, c);
  }
  /** Un lienzo que ocupa todo un elemento pequeño. */
  function encima(e) {
    let l = e.querySelector(':scope > canvas.lienzo'); if (!l) { l = nuevo('lienzo'); e.append(l); }
    e.classList.add('conLienzo'); return { l, g: preparar(l, l.clientWidth, l.clientHeight), w: l.clientWidth, h: l.clientHeight };
  }
  /** Las piezas para elegir, al colocar una posición: con su propio fondo, para que las negras no se pierdan si el navegador oscurece el botón. */
  function pieza(b) {
    const cod = Object.keys(figuras).find((k) => b.dataset.cod === k); if (!cod) return;
    const { l, g, w, h } = encima(b); if (!g) return;
    g.fillStyle = b.classList.contains('activo') ? colores.acento : '#9A958B'; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, w, h, 10); else g.rect(0, 0, w, h); g.fill();
    const t = Math.min(42, h - 4, w - 4); g.drawImage(figuras[cod], (w - t) / 2, (h - t) / 2, t, t);
  }
  function disco(e) {
    const negro = e.classList.contains('n') || !!e.closest('.jug.negras'), { g, w } = encima(e); if (!g) return;
    g.fillStyle = negro ? '#14161C' : '#F7F7F2'; g.strokeStyle = '#8C93A8'; g.lineWidth = 1.5; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 0.75, 0, 7); g.fill(); g.stroke();
  }
  /** Las muestras de color de «Tipo de tablero». */
  function muestra(e) {
    const { g, w, h } = encima(e); if (!g) return; const s = getComputedStyle(e);
    g.fillStyle = s.getPropertyValue('--a').trim(); g.fillRect(0, 0, w / 2, h); g.fillStyle = s.getPropertyValue('--b').trim(); g.fillRect(w / 2, 0, w / 2, h);
  }
  function pintar(e) {
    try {
      if (!listas || !e.isConnected) return;
      if (e.id === 'tablero') tablero(e); else if (e.classList.contains('escTablero')) pequeno(e); else if (e.classList.contains('miniTab')) mini(e);
      else if (e.classList.contains('m')) muestra(e); else if (e.tagName === 'BUTTON') pieza(e); else disco(e);
    } catch (x) { e.classList.remove('conLienzo'); }
  }

  // Lo que hay que repintar se junta y se pinta una vez, justo antes de que el teléfono dibuje la pantalla: nunca se ve un tablero a medias.
  const cola = new Set(); let pedido = false;
  function apuntar(e) { cola.add(e); if (!pedido) { pedido = true; requestAnimationFrame(vaciar); } }
  function vaciar() { pedido = false; const es = [...cola]; cola.clear(); for (const e of es) { pintar(e); medidas.observe(e); } }
  // Al girar el teléfono o cambiar de tamaño, otra vez. Los tamaños ya pintados no vuelven a pedir nada.
  const medidas = new ResizeObserver((xs) => { for (const x of xs) { const e = x.target, t = Math.round(e.clientWidth) + 'x' + Math.round(e.clientHeight); if (!e.isConnected) { medidas.unobserve(e); continue; } if (e.medida !== t) { e.medida = t; pintar(e); } } });
  function todos(raiz) { if (raiz.matches && raiz.matches(SEL)) apuntar(raiz); if (raiz.querySelectorAll) for (const e of raiz.querySelectorAll(SEL)) apuntar(e); }
  function alCambiar(ms) {
    for (const m of ms) {
      if (m.type === 'attributes') {
        if (m.target === R) { mirarColores(); todos(document.body); return; }
      } else {
        for (const n of m.addedNodes) if (n.nodeType === 1 && n.tagName !== 'CANVAS') todos(n);
      }
      const e = m.target.nodeType === 1 && m.target.closest(SEL); if (e && !(m.type === 'attributes' && m.attributeName === 'class' && m.target === e && e.tagName !== 'BUTTON')) apuntar(e);
    }
  }
  cargar().then(() => {
    listas = true; mirarColores(); todos(document.body);
    const ojo = new MutationObserver(alCambiar);
    ojo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-p'] });
    ojo.observe(R, { attributes: true, attributeFilter: ['data-tablero', 'data-tema'] });
  }).catch(() => { /* se queda el dibujo de siempre */ });
})();

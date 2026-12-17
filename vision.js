// Visión del escáner de partidas: encuentra el tablero en la imagen de la cámara y deduce las jugadas. Sin pantalla: se prueba aparte.
// No reconoce piezas: parte de la posición inicial, mira qué casillas cambian entre dos imágenes quietas y elige, entre las jugadas legales, la que lo explica.
// Por eso vale cualquier color de tablero y de piezas. Todo es código propio; no usa bibliotecas de fuera.
(function (root) {
  'use strict';

  // ---------- Imagen ----------
  /** Gris suavizado (media de 3 por 3) de una imagen RGBA. */
  function gris(rgba, w, h) {
    const g = new Float32Array(w * h), s = new Float32Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) g[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      s[p] = (g[p - w - 1] + g[p - w] + g[p - w + 1] + g[p - 1] + g[p] + g[p + 1] + g[p + w - 1] + g[p + w] + g[p + w + 1]) / 9;
    }
    return s;
  }

  /**
   * Dónde se cruzan cuatro casillas (dos claras en diagonal y dos oscuras): alrededor de ese punto, un anillo de 16 muestras
   * alterna claro, oscuro, claro, oscuro. Es el detector ChESS (Bennett y Lasenby). No depende de los colores, solo del contraste.
   */
  function cruces(g, w, h, r) {
    const R = new Float32Array(w * h), off = [];
    for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8; off.push(Math.round(r * Math.cos(a)) + w * Math.round(r * Math.sin(a))); }
    const I = new Float32Array(16), m = r + 1;
    for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) {
      const p = y * w + x; let suma = 0;
      for (let k = 0; k < 16; k++) { I[k] = g[p + off[k]]; suma += I[k]; }
      let sr = 0, dr = 0;
      for (let n = 0; n < 4; n++) sr += Math.abs(I[n] + I[n + 8] - I[n + 4] - I[n + 12]);
      for (let n = 0; n < 8; n++) dr += Math.abs(I[n] - I[n + 8]);
      const centro = (g[p] + g[p - 1] + g[p + 1] + g[p - w] + g[p + w]) / 5;
      const v = sr - dr - 16 * Math.abs(suma / 16 - centro);
      if (v > 0) R[p] = v;
    }
    return R;
  }

  /** Los máximos del mapa de cruces, con su sitio afinado. */
  function picos(R, w, h, radio, minimo, tope) {
    const ps = [];
    for (let y = radio + 1; y < h - radio - 1; y++) for (let x = radio + 1; x < w - radio - 1; x++) {
      const v = R[y * w + x]; if (v < minimo) continue;
      let mayor = true;
      for (let dy = -radio; dy <= radio && mayor; dy++) for (let dx = -radio; dx <= radio; dx++) {
        const u = R[(y + dy) * w + x + dx];
        if (u > v || (u === v && (dy < 0 || (dy === 0 && dx < 0)))) { mayor = false; break; }
      }
      if (!mayor) continue;
      let sx = 0, sy = 0, s = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const u = R[(y + dy) * w + x + dx]; sx += u * dx; sy += u * dy; s += u; }
      ps.push({ x: x + sx / s, y: y + sy / s, r: v });
    }
    ps.sort((a, b) => b.r - a.r);
    return ps.slice(0, tope);
  }

  // ---------- Geometría ----------
  /** Resuelve un sistema lineal pequeño por eliminación de Gauss. Devuelve null si no tiene solución única. */
  function resolver(A, b) {
    const n = b.length, M = A.map((f, i) => f.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[piv][c])) piv = f;
      if (Math.abs(M[piv][c]) < 1e-10) return null;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let f = 0; f < n; f++) if (f !== c) { const k = M[f][c] / M[c][c]; if (k) for (let j = c; j <= n; j++) M[f][j] -= k * M[c][j]; }
    }
    return M.map((f, i) => f[n] / M[i][i]);
  }
  /** La transformación de perspectiva que mejor lleva los puntos «de» a los puntos «a» (mínimos cuadrados). */
  function homografia(de, a) {
    const A = [], b = [];
    for (let i = 0; i < 8; i++) { A.push(new Array(8).fill(0)); b.push(0); }
    for (let k = 0; k < de.length; k++) {
      const X = de[k][0], Y = de[k][1], x = a[k][0], y = a[k][1];
      const f1 = [X, Y, 1, 0, 0, 0, -x * X, -x * Y], f2 = [0, 0, 0, X, Y, 1, -y * X, -y * Y];
      for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) A[i][j] += f1[i] * f1[j] + f2[i] * f2[j]; b[i] += f1[i] * x + f2[i] * y; }
    }
    const s = resolver(A, b);
    return s ? [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], 1] : null;
  }
  function proyectar(H, X, Y) { const d = H[6] * X + H[7] * Y + H[8]; return [(H[0] * X + H[1] * Y + H[2]) / d, (H[3] * X + H[4] * Y + H[5]) / d]; }
  function producto(A, B) { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; }
  /** El mismo tablero girado un cuarto de vuelta: la casilla (X, Y) pasa a ser la (Y, 8 − X). */
  const GIRO = [0, -1, 8, 1, 0, 0, 0, 0, 1];
  function girar(H, veces) { let R = H; for (let k = 0; k < ((veces % 4) + 4) % 4; k++) R = producto(R, GIRO); return R; }
  function esquinas(H) { return [proyectar(H, 0, 0), proyectar(H, 8, 0), proyectar(H, 8, 8), proyectar(H, 0, 8)]; }

  // ---------- Encontrar el tablero ----------
  /** Hace crecer una rejilla desde un cruce y dos pasos: cada cruce vecino tiene que estar donde toca. Devuelve las celdas halladas. */
  function crecer(ps, semilla, u, v) {
    const celdas = new Map(), usados = new Set([semilla]), cola = [[0, 0]], clave = (i, j) => (i + 50) * 100 + j + 50;
    celdas.set(clave(0, 0), { i: 0, j: 0, p: ps[semilla] });
    const paso = { 1: [u[0], u[1]], 2: [v[0], v[1]] };
    while (cola.length) {
      const [i, j] = cola.shift(), c = celdas.get(clave(i, j)).p;
      for (const [di, dj, eje, signo] of [[1, 0, 1, 1], [-1, 0, 1, -1], [0, 1, 2, 1], [0, -1, 2, -1]]) {
        const ni = i + di, nj = j + dj;
        if (celdas.has(clave(ni, nj)) || Math.abs(ni) > 9 || Math.abs(nj) > 9) continue;
        // El paso se toma del vecino de detrás si lo hay (así sigue la perspectiva); si no, del paso medio de ese eje.
        const atras = celdas.get(clave(i - di, j - dj));
        const sx = atras ? c.x - atras.p.x : paso[eje][0] * signo, sy = atras ? c.y - atras.p.y : paso[eje][1] * signo;
        const px = c.x + sx, py = c.y + sy, tol = 0.28 * Math.hypot(sx, sy);
        let mejor = -1, dm = tol * tol;
        for (let k = 0; k < ps.length; k++) {
          if (usados.has(k)) continue;
          const dx = ps[k].x - px, dy = ps[k].y - py, d = dx * dx + dy * dy;
          if (d < dm) { dm = d; mejor = k; }
        }
        if (mejor < 0) continue;
        usados.add(mejor); celdas.set(clave(ni, nj), { i: ni, j: nj, p: ps[mejor] }); cola.push([ni, nj]);
        const q = ps[mejor]; paso[eje][0] = 0.8 * paso[eje][0] + 0.2 * (q.x - c.x) * signo; paso[eje][1] = 0.8 * paso[eje][1] + 0.2 * (q.y - c.y) * signo;
      }
    }
    return [...celdas.values()];
  }

  /** Ajusta la perspectiva a las celdas, quitando las que no encajan. */
  function ajustar(celdas, tol) {
    let buenas = celdas, H = null;
    for (let v = 0; v < 5; v++) {
      if (buenas.length < 10) return null;
      H = homografia(buenas.map((c) => [c.i, c.j]), buenas.map((c) => [c.p.x, c.p.y]));
      if (!H) return null;
      const a = proyectar(H, 0, 0), b = proyectar(H, 1, 0), lado = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      const sig = buenas.filter((c) => { const q = proyectar(H, c.i, c.j); return Math.hypot(q[0] - c.p.x, q[1] - c.p.y) < (tol || 0.2) * lado; });
      if (sig.length === buenas.length) break;
      buenas = sig;
    }
    return buenas.length >= 10 ? { H, celdas: buenas } : null;
  }

  function valorEn(R, w, h, x, y) {
    const xi = Math.round(x), yi = Math.round(y); if (xi < 2 || yi < 2 || xi >= w - 2 || yi >= h - 2) return 0;
    let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = R[(yi + dy) * w + xi + dx]; if (v > m) m = v; }
    return m;
  }

  /**
   * Busca el tablero en una imagen gris. Devuelve la perspectiva H (casilla (X, Y), de 0 a 8, a punto de la imagen), cuántos cruces la apoyan
   * y cuánto se sale de la imagen por cada lado. null si no hay ninguna rejilla.
   */
  function buscarTablero(g, w, h) {
    // El cruce se busca con un anillo; su tamaño tiene que rondar un tercio de la casilla, que no se conoce: se prueban tres y se queda el mejor.
    // (En un tablero para ciegos las casillas en relieve tienen las esquinas redondeadas y no se tocan: con un anillo pequeño el cruce no se ve.)
    let mejor = null;
    const corto = Math.min(w, h);
    for (const r of [Math.round(corto / 64), Math.round(corto / 40), Math.round(corto / 27)]) {
      const t = buscarCon(g, w, h, Math.max(4, r));
      if (t && t.valido && (!mejor || t.nota > mejor.nota)) mejor = t;
      if (mejor && mejor.apoyo >= 40) break;
    }
    return mejor;
  }
  function buscarCon(g, w, h, r) {
    const R = cruces(g, w, h, r);
    let tope = 0; for (let i = 0; i < R.length; i++) if (R[i] > tope) tope = R[i];
    if (tope < 40) return null;
    const ps = picos(R, w, h, Math.max(3, r - 1), Math.max(30, tope * 0.08), 260);
    if (ps.length < 12) return null;
    // Vecinos más cercanos de cada cruce.
    const cerca = ps.map((p, a) => ps.map((q, b) => [b, (q.x - p.x) ** 2 + (q.y - p.y) ** 2]).filter((x) => x[0] !== a).sort((x, y) => x[1] - y[1]).slice(0, 5));
    let mejor = null;
    for (let s = 0; s < Math.min(ps.length, 70); s++) {
      const p = ps[s], vs = cerca[s];
      let hecho = false;
      for (let a = 0; a < vs.length && !hecho; a++) for (let b = 0; b < vs.length && !hecho; b++) {
        if (a === b) continue;
        const qa = ps[vs[a][0]], qb = ps[vs[b][0]], u = [qa.x - p.x, qa.y - p.y], v = [qb.x - p.x, qb.y - p.y];
        const lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
        if (lu < 6 || lv < 6 || lu / lv > 1.7 || lv / lu > 1.7) continue;
        const cruz = u[0] * v[1] - u[1] * v[0], cos = (u[0] * v[0] + u[1] * v[1]) / (lu * lv);
        if (cruz <= 0 || Math.abs(cos) > 0.5) continue;
        const cs = crecer(ps, s, u, v);
        if (!mejor || cs.length > mejor.length) mejor = cs;
        hecho = true;
      }
      if (mejor && mejor.length >= 40) break;
    }
    if (!mejor || mejor.length < 12) return null;
    const aj = ajustar(mejor); if (!aj) return null;
    const t = colocar(aj, g, w, h); if (t) t.anillo = r;
    return t;
  }

  /** Luz de una casilla de la rejilla (cruce a, b en su esquina), tomada cerca de sus cuatro esquinas: ahí no llega la pieza que tenga encima. */
  function luzDeCelda(g, w, h, H, a, b) {
    const v = [];
    for (const [dx, dy] of [[0.16, 0.16], [0.84, 0.16], [0.16, 0.84], [0.84, 0.84]]) {
      const q = proyectar(H, a + dx, b + dy), xi = Math.round(q[0]), yi = Math.round(q[1]);
      if (xi < 0 || yi < 0 || xi >= w || yi >= h) return null;
      v.push(g[yi * w + xi]);
    }
    v.sort((x, y) => x - y);
    return (v[1] + v[2]) / 2;
  }
  /**
   * De la rejilla de cruces a las 64 casillas. La rejilla dice dónde están las líneas, pero no cuáles son los bordes: se elige el bloque de 8 por 8
   * en el que las casillas alternan clara y oscura de punta a punta (fuera del tablero, en el marco o en la mesa, esa alternancia se rompe).
   */
  function colocar(aj, g, w, h) {
    const cs = aj.celdas, is = cs.map((c) => c.i), js = cs.map((c) => c.j);
    const i0 = Math.min(...is), i1 = Math.max(...is), j0 = Math.min(...js), j1 = Math.max(...js);
    const rango = (a, b) => { const r = []; if (b - a <= 6) for (let o = b - 6; o <= a; o++) r.push(o); else for (let o = a; o <= b - 6; o++) r.push(o); return r; };
    // Luz de todas las celdas que pueden entrar en algún bloque, una sola vez.
    const luces = new Map(), luz = (a, b) => { const k = a * 100 + b; if (!luces.has(k)) luces.set(k, luzDeCelda(g, w, h, aj.H, a, b)); return luces.get(k); };
    let mejor = null;
    for (const oi of rango(i0, i1)) for (const oj of rango(j0, j1)) {
      let suma = 0, n = 0, media = 0; const vs = [];
      for (let X = 0; X < 8; X++) for (let Y = 0; Y < 8; Y++) { const l = luz(oi - 1 + X, oj - 1 + Y); vs.push(l); if (l != null) { media += l; n++; } }
      if (n < 40) continue;
      media /= n;
      for (let k = 0; k < 64; k++) if (vs[k] != null) suma += (((k >> 3) + (k & 7)) % 2 ? 1 : -1) * (vs[k] - media);
      const nota = Math.abs(suma) / 64;
      if (!mejor || nota > mejor.nota) mejor = { nota, oi, oj };
    }
    if (!mejor) return null;
    // Casilla (X, Y) ↔ cruce interior (oi + X − 1, oj + Y − 1).
    const H = producto(aj.H, [1, 0, mejor.oi - 1, 0, 1, mejor.oj - 1, 0, 0, 1]);
    const dentro = cs.filter((c) => c.i >= mejor.oi && c.i <= mejor.oi + 6 && c.j >= mejor.oj && c.j <= mejor.oj + 6).length;
    return medir({ H, apoyo: dentro, nota: dentro + mejor.nota / 10, contraste: mejor.nota }, w, h);
  }

  /** Cuánto alternan clara y oscura las 64 casillas de una rejilla (H: casilla → imagen). Las que caen fuera de la imagen no cuentan. */
  function damero(g, w, h, H) {
    let suma = 0, media = 0, n = 0; const vs = [];
    for (let k = 0; k < 64; k++) { const l = luzDeCelda(g, w, h, H, k & 7, k >> 3); vs.push(l); if (l != null) { media += l; n++; } }
    if (n < 40) return 0;
    media /= n;
    for (let k = 0; k < 64; k++) if (vs[k] != null) suma += (((k >> 3) + (k & 7)) % 2 ? 1 : -1) * (vs[k] - media);
    return Math.abs(suma) / 64;
  }
  /** Si la rejilla se ha corrido una casilla (las líneas coinciden igual, pero los bordes no), la devuelve a su sitio. */
  function anclar(g, w, h, H) {
    const aqui = damero(g, w, h, H); let mejor = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const Hd = producto(H, [1, 0, dx, 0, 1, dy, 0, 0, 1]), c = damero(g, w, h, Hd);
      if (!mejor || c > mejor.c) mejor = { c, Hd };
    }
    return mejor && mejor.c > aqui * 1.3 + 2 ? mejor.Hd : H;
  }

  /** Añade a un hallazgo sus esquinas, su tamaño y por dónde se sale de la imagen. */
  function medir(t, w, h) {
    const e = esquinas(t.H), margen = Math.max(3, w * 0.012);
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    t.esquinas = e;
    t.fuera = { izquierda: Math.min(...xs) < margen, derecha: Math.max(...xs) > w - margen, arriba: Math.min(...ys) < margen, abajo: Math.max(...ys) > h - margen };
    t.entero = !t.fuera.izquierda && !t.fuera.derecha && !t.fuera.arriba && !t.fuera.abajo;
    // Cuánto se sale, como mucho, en píxeles (0 si está entero).
    t.exceso = Math.max(0, -Math.min(...xs), Math.max(...xs) - (w - 1), -Math.min(...ys), Math.max(...ys) - (h - 1));
    t.ancho = (Math.max(...xs) - Math.min(...xs)) / w; t.alto = (Math.max(...ys) - Math.min(...ys)) / h;
    t.lado = (Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) + Math.hypot(e[3][0] - e[0][0], e[3][1] - e[0][1]) + Math.hypot(e[2][0] - e[1][0], e[2][1] - e[1][1]) + Math.hypot(e[2][0] - e[3][0], e[2][1] - e[3][1])) / 32;
    // Un cuadrilátero torcido o diminuto no es un tablero.
    const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const s = [cruz(e[0], e[1], e[2]), cruz(e[1], e[2], e[3]), cruz(e[2], e[3], e[0]), cruz(e[3], e[0], e[1])];
    t.valido = s.every((x) => x > 0) && t.lado > 7;
    return t;
  }

  /** Sigue un tablero ya conocido: busca cada cruce interior cerca de donde estaba. null si se ha perdido. */
  function seguirTablero(g, w, h, H, lado) {
    const r = Math.max(4, Math.round(lado * 0.32)), R = cruces(g, w, h, r);
    const radio = Math.max(3, Math.round(lado * 0.22)), celdas = [];
    let suma = 0;
    for (let a = 1; a <= 7; a++) for (let b = 1; b <= 7; b++) {
      const q = proyectar(H, a, b), xi = Math.round(q[0]), yi = Math.round(q[1]);
      if (xi < radio + 3 || yi < radio + 3 || xi >= w - radio - 3 || yi >= h - radio - 3) continue;
      let m = 0, mx = 0, my = 0;
      for (let dy = -radio; dy <= radio; dy++) for (let dx = -radio; dx <= radio; dx++) { const v = R[(yi + dy) * w + xi + dx]; if (v > m) { m = v; mx = xi + dx; my = yi + dy; } }
      if (m <= 0) continue;
      let sx = 0, sy = 0, s = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = R[(my + dy) * w + mx + dx]; sx += v * dx; sy += v * dy; s += v; }
      celdas.push({ i: a, j: b, p: { x: mx + sx / s, y: my + sy / s, r: m } }); suma += m;
    }
    if (celdas.length < 16) return null;
    const medio = suma / celdas.length, fuertes = celdas.filter((c) => c.p.r > medio * 0.35);
    // Al seguir se exige mucha más precisión que al buscar: los bordes de las piezas también parecen cruces y tiran de la rejilla.
    const aj = ajustar(fuertes, 0.09);
    if (!aj || aj.celdas.length < 14) return null;
    // Los cruces tienen que repartirse por el tablero: con todos en una esquina la perspectiva no es de fiar.
    const is = aj.celdas.map((c) => c.i), js = aj.celdas.map((c) => c.j);
    if (Math.max(...is) - Math.min(...is) < 4 || Math.max(...js) - Math.min(...js) < 4) return null;
    return medir({ H: aj.H, apoyo: aj.celdas.length, nota: aj.celdas.length }, w, h);
  }

  // ---------- Casillas ----------
  const N_M = 6, POR = N_M * N_M;
  /**
   * Lee las 64 casillas: de cada una, 36 muestras del centro (color) y una medida de «relieve» (cuánto varía la luz dentro: una casilla vacía es lisa).
   * Devuelve { color: Float32Array(64·36·3), relieve: Float32Array(64), luz: Float32Array(64) }.
   */
  function leerCasillas(rgba, w, h, H) {
    const color = new Float32Array(64 * POR * 3), relieve = new Float32Array(64), luz = new Float32Array(64), visto = new Uint8Array(64).fill(1);
    for (let Y = 0; Y < 8; Y++) for (let X = 0; X < 8; X++) {
      const k = Y * 8 + X; let s = 0, s2 = 0, n = 0;
      for (let b = 0; b < N_M; b++) for (let a = 0; a < N_M; a++) {
        const q = proyectar(H, X + 0.22 + (0.56 * (a + 0.5)) / N_M, Y + 0.22 + (0.56 * (b + 0.5)) / N_M);
        if (q[0] < 0 || q[1] < 0 || q[0] > w - 1 || q[1] > h - 1) visto[k] = 0;
        // Cada muestra es la media de un cuadradito de 3 por 3 píxeles: así un temblor de un píxel apenas la cambia.
        const xi = Math.min(w - 2, Math.max(1, Math.round(q[0]))), yi = Math.min(h - 2, Math.max(1, Math.round(q[1]))), o = (k * POR + b * N_M + a) * 3;
        let R = 0, G = 0, B = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = ((yi + dy) * w + xi + dx) * 4; R += rgba[p]; G += rgba[p + 1]; B += rgba[p + 2]; }
        R /= 9; G /= 9; B /= 9;
        color[o] = R; color[o + 1] = G; color[o + 2] = B;
        const l = 0.299 * R + 0.587 * G + 0.114 * B; s += l; s2 += l * l; n++;
      }
      luz[k] = s / n; relieve[k] = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
    }
    return { color, relieve, luz, visto };
  }
  const mediana = (v) => { const o = Array.from(v).sort((a, b) => a - b); return o[o.length >> 1]; };
  /** Cuánto ha cambiado cada casilla entre dos lecturas, descontando un cambio general de luz (la cámara ajusta la exposición sola). */
  function cambios(antes, ahora) {
    // La ganancia es la mediana, casilla a casilla, de cuánto más clara o más oscura sale ahora: las pocas casillas que cambian de verdad no la mueven.
    const rs = [], d = new Float32Array(64);
    for (let k = 0; k < 64; k++) if (antes.visto[k] && ahora.visto[k]) rs.push((antes.luz[k] + 4) / (ahora.luz[k] + 4));
    const g = rs.length ? mediana(rs) : 1;
    for (let k = 0; k < 64; k++) {
      if (!antes.visto[k] || !ahora.visto[k]) { d[k] = NaN; continue; }
      let s = 0;
      // Cada muestra se compara con la luz corregida y sin corregir, y vale la menor diferencia: un brillo quemado no cambia aunque cambie la exposición.
      for (let o = k * POR * 3, f = o + POR * 3; o < f; o++) { const a = antes.color[o], b = ahora.color[o]; s += Math.min(Math.abs(a - b * g), Math.abs(a - b)); }
      d[k] = s / (POR * 3);
    }
    return d;
  }

  /** Color medio (R, G, B) de una casilla leída. */
  function medioDe(lec, k) {
    let r = 0, g = 0, b = 0;
    for (let o = k * POR * 3, f = o + POR * 3; o < f; o += 3) { r += lec.color[o]; g += lec.color[o + 1]; b += lec.color[o + 2]; }
    return [r / POR, g / POR, b / POR];
  }
  /**
   * ¿Es la posición inicial? Dos filas dobles de piezas en lados opuestos y cuatro filas vacías en medio.
   * Una casilla está ocupada si no es lisa (la pieza hace sombras y bordes) o si su color no es el de las casillas vacías de su mismo tono
   * que tiene al lado (así se ven también las piezas oscuras sobre casilla oscura, y no engaña que un lado del tablero tenga más luz que otro).
   * Devuelve { eje: 0 si las piezas están en Y = 0, 1, 6, 7 y 1 si están en X; fallos; donde: casillas que no cuadran }.
   */
  function mirarInicio(lec) {
    let mejor = null;
    const med = []; for (let k = 0; k < 64; k++) med.push(medioDe(lec, k));
    for (const eje of [0, 1]) {
      // a: posición a lo largo del eje de las piezas (0, 1, 6 y 7 tienen piezas); b: la otra.
      const en = (a, b) => (eje ? b * 8 + a : a * 8 + b), lisas = [];
      for (let a = 2; a < 6; a++) for (let b = 0; b < 8; b++) if (lec.visto[en(a, b)]) lisas.push(lec.relieve[en(a, b)]);
      if (lisas.length < 20) continue;
      lisas.sort((x, y) => x - y);
      const r0 = lisas[lisas.length >> 1], sr = Math.max(1.5, 1.5 * (lisas[Math.floor(lisas.length * 0.9)] - r0));
      // Color de las casillas vacías de cada hilera, por tono (dos de cada), y cuánto se apartan de él las propias vacías.
      const refs = [], desv = [], dif = (m, rf) => (Math.abs(m[0] - rf[0]) + Math.abs(m[1] - rf[1]) + Math.abs(m[2] - rf[2])) / 3;
      for (let b = 0; b < 8; b++) {
        const tono = [[], []];
        for (let a = 2; a < 6; a++) if (lec.visto[en(a, b)]) tono[(a + b) % 2].push(med[en(a, b)]);
        refs.push(tono.map((v) => (v.length ? [0, 1, 2].map((c) => v.reduce((s, x) => s + x[c], 0) / v.length) : null)));
        for (let a = 2; a < 6; a++) if (lec.visto[en(a, b)]) desv.push(dif(med[en(a, b)], refs[b][(a + b) % 2]));
      }
      desv.sort((x, y) => x - y);
      const sc = Math.max(5, 2.5 * desv[Math.floor(desv.length * 0.9)]);
      let fallos = 0, vistas = 0, flojo = 99; const donde = [];
      for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) {
        const k = en(a, b); if (!lec.visto[k]) continue;
        vistas++;
        const rf = refs[b][(a + b) % 2], zc = rf ? dif(med[k], rf) / sc : 0;
        const z = Math.max((lec.relieve[k] - r0) / sr, zc), llena = a < 2 || a > 5;
        if (z > 2.5 !== llena) { fallos++; donde.push(k); }
        if (llena && z < flojo) flojo = z;
      }
      const r = { eje, fallos, donde, vistas, flojo };
      if (!mejor || r.fallos < mejor.fallos || (r.fallos === mejor.fallos && r.flojo > mejor.flojo)) mejor = r;
    }
    return mejor || { eje: 0, fallos: 64, donde: [], vistas: 0, flojo: 0 };
  }

  // ---------- De la imagen a la partida ----------
  /** Qué hay en cada casilla de una posición FEN: 0 nada, 1 pieza blanca, 2 pieza negra. Índice: columna (a = 0) + 8 · fila (1 = 0). */
  function mapaDeFen(fen) {
    const m = new Uint8Array(64), filas = fen.split(' ')[0].split('/');
    for (let f = 0; f < 8; f++) { let c = 0; for (const ch of filas[f]) { if (ch >= '1' && ch <= '8') c += +ch; else { m[(7 - f) * 8 + c] = ch === ch.toUpperCase() ? 1 : 2; c++; } } }
    return m;
  }
  const FEN_INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  /**
   * El seguidor: recibe imágenes de la cámara, una detrás de otra, y va contando lo que pasa.
   * Fases: «buscar» (encontrar el tablero entero y quieto), «inicio» (comprobar la posición inicial) y «jugar».
   * No sabe ajedrez: quien lo usa le da las posiciones a las que se puede llegar (candidatas) y él dice cuál ve.
   */
  function Seguidor(op) {
    op = op || {};
    const S = {
      fase: 'buscar', H: null, lado: 0, perdidos: 0, quietos: 0, firmes: 0, antEsq: null, ref: null, ant: null, ruido: 3, hist: [],
      corrida: 0, Hviva: null, movida: false, asienta: 0, zona: null, manoAlzada: !!op.manoAlzada, fisico: FEN_INICIAL, blancasEnA: null, holgura: op.holgura || 0, forzar: !!op.forzar, candidatas: () => [], dudas: 0, malInicio: 0, cuadros: 0, ultimoGuia: '',
    };
    /** Índice de casilla de la imagen (X + 8·Y) para una casilla de ajedrez, según quién lleva las blancas. */
    function aImagen(k, blancasEnA) {
      const col = k & 7, fila = k >> 3;
      // Las piezas del bando A están en Y = 0 y 1. Visto desde las blancas, la columna «a» queda a su izquierda.
      const e = S.H, o = proyectar(e, 4, 0), f = proyectar(e, 4, 8), x0 = proyectar(e, 0, 4), x1 = proyectar(e, 8, 4);
      let fx = f[0] - o[0], fy = f[1] - o[1]; if (!blancasEnA) { fx = -fx; fy = -fy; }
      const dcha = (x1[0] - x0[0]) * -fy + (x1[1] - x0[1]) * fx > 0;   // ¿X crece hacia la derecha de las blancas?
      const X = dcha ? col : 7 - col, Y = blancasEnA ? fila : 7 - fila;
      return Y * 8 + X;
    }
    /** Probabilidad (0 a 1) de que cada casilla haya cambiado respecto de la referencia. */
    function probables(d) {
      // Por debajo de «poco» no ha cambiado; por encima de «mucho», seguro que sí; en medio, a medias.
      const p = new Float32Array(64), medio = Math.max(6, S.ruido * 2.2), poco = medio * 0.8, mucho = medio * 1.3;
      for (let k = 0; k < 64; k++) p[k] = Number.isNaN(d[k]) ? NaN : Math.min(1, Math.max(0, (d[k] - poco) / (mucho - poco)));
      return p;
    }
    /** Lo que cuesta explicar lo que se ve con el paso de la posición física a «fen», para una orientación dada. */
    function coste(p, est, de, a, blancasEnA) {
      let c = 0, cambian = 0, vistos = 0;
      for (let k = 0; k < 64; k++) {
        const i = aImagen(k, blancasEnA), q = p[i], cambia = de[k] !== a[k];
        if (cambia) cambian++;
        if (Number.isNaN(q)) { if (cambia) c += 0.5; continue; }
        if (!cambia) { c += q; continue; }
        vistos++; c += 1 - q;
        // Además de cambiar, la casilla tiene que haberse quedado como dice la jugada: vacía, o con una pieza del bando que toca.
        const quiere = a[k] === 0 ? 0 : (a[k] === 1) === blancasEnA ? 1 : 2;
        if (est[i] >= 0 && est[i] !== quiere) c += 1;
      }
      return { c, cambian, vistos };
    }
    function decidir(p, est) {
      const de = mapaDeFen(S.fisico), lista = S.candidatas(S.dudas >= 2 ? 3 : 2) || [], orient = S.blancasEnA == null ? [true, false] : [S.blancasEnA];
      let total = 0; for (let k = 0; k < 64; k++) if (!Number.isNaN(p[k])) total += p[k];
      const notas = [];
      for (const cand of lista) {
        const a = cand.mapa || (cand.mapa = mapaDeFen(cand.fen));
        // A igualdad, antes una jugada que dos.
        for (const o of orient) { const r = coste(p, est, de, a, o); if (r.cambian && r.vistos === r.cambian) notas.push({ cand, o, c: r.c + (cand.jugadas ? 0.3 * (cand.jugadas.length - 1) : 0) }); }
      }
      notas.sort((x, y) => x.c - y.c);
      return { total, mejor: notas[0] || null, segundo: notas.find((n) => n.cand.fen !== (notas[0] && notas[0].cand.fen)) || null };
    }
    // «Entero», con la holgura que se haya pedido (en casillas): en las pruebas con vídeos grabados a mano el tablero se sale un poco.
    const cabe = (t) => t.entero || (S.holgura > 0 && t.exceso < S.holgura * t.lado);
    function guia(t, w, h) {
      if (!t || !t.valido) return { tipo: 'guia', que: 'nada' };
      const f = t.fuera, lados = ['izquierda', 'derecha', 'arriba', 'abajo'].filter((k) => f[k]);
      if (!lados.length) return { tipo: 'guia', que: t.ancho < 0.45 && t.alto < 0.45 ? 'lejos' : 'entero' };
      if ((f.izquierda && f.derecha) || (f.arriba && f.abajo) || lados.length > 2) return { tipo: 'guia', que: 'cerca' };
      return { tipo: 'guia', que: 'lado', lados };
    }

    /** Una imagen nueva. Devuelve lo que ha pasado: { tipo: 'guia' | 'inicioMal' | 'listo' | 'cambio' | 'perdido' | 'recuperado' | 'duda' | null, ... }. */
    S.cuadro = function (rgba, w, h) {
      S.cuadros++;
      const g = gris(rgba, w, h);
      let t = null; const recuperado = false;
      if (S.H) {
        t = seguirTablero(g, w, h, S.H, S.lado);
        if (t) {
          // Un salto de más de media casilla de un cuadro al siguiente no es el tablero moviéndose: es la rejilla enganchada en otro sitio.
          const e0 = esquinas(S.H); let salto = 0;
          for (let k = 0; k < 4; k++) salto = Math.max(salto, Math.hypot(t.esquinas[k][0] - e0[k][0], t.esquinas[k][1] - e0[k][1]));
          if (salto > 0.6 * S.lado) t = null;
          else if (S.manoAlzada) { const Ha = anclar(g, w, h, t.H); if (Ha !== t.H) t = medir({ H: Ha, apoyo: t.apoyo, nota: t.nota }, w, h); }
        }
        if (!t) {
          S.quietos = 0; S.ant = null;
          // Una mano o un brazo tapan el tablero a menudo: mientras sea poco rato, se espera sin decir nada (la cámara no se ha movido).
          S.perdidos++;
          if (S.fase !== 'jugar') { if (S.perdidos < 4) return { tipo: null, visto: false }; S.H = null; S.Hviva = null; S.fase = 'buscar'; S.firmes = 0; return { tipo: 'guia', que: 'nada' }; }
          // Si entretanto se ve un tablero entero en otro sitio, dos veces seguidas en el mismo, es que se ha movido el móvil: no hace falta esperar más.
          let movido = false;
          if (S.perdidos % 3 === 0 && S.perdidos < (op.paciencia || 18)) {
            const n = buscarTablero(g, w, h);
            if (n && n.valido && cabe(n) && n.apoyo >= 30) {
              const c = [proyectar(n.H, 4, 4)];
              movido = !!S.otroSitio && Math.hypot(c[0][0] - S.otroSitio[0], c[0][1] - S.otroSitio[1]) < n.lado * 0.3;
              S.otroSitio = c[0];
            } else S.otroSitio = null;
          }
          if (!movido && S.perdidos < (op.paciencia || 18)) return { tipo: null, visto: false };
          // Lleva varios segundos sin verse: se ha movido el móvil o el tablero. Se busca de nuevo y, al encontrarlo, se sigue donde se estaba.
          S.recolocar();
          return { tipo: 'perdido' };
        }
        S.perdidos = 0; S.otroSitio = null;
      } else {
        t = buscarTablero(g, w, h);
        if (!t || !t.valido || !cabe(t)) { S.firmes = 0; S.antEsq = null; return guia(t, w, h); }
      }

      if (S.fase === 'buscar') {
        // Entero y quieto durante unos cuantos cuadros seguidos.
        const e = t.esquinas; let mov = 99;
        if (S.antEsq) { mov = 0; for (let k = 0; k < 4; k++) mov = Math.max(mov, Math.hypot(e[k][0] - S.antEsq[k][0], e[k][1] - S.antEsq[k][1])); }
        S.antEsq = e; S.H = t.H; S.lado = t.lado;
        if (!cabe(t)) { S.firmes = 0; S.H = null; S.Hviva = null; return guia(t, w, h); }
        // Con casillas de menos de 17 puntos de lado no se distingue bien lo que hay en ellas.
        if (t.lado < 17) { S.firmes = 0; S.H = null; S.Hviva = null; return { tipo: 'guia', que: 'lejos' }; }
        S.firmes = mov < t.lado * 0.2 ? S.firmes + 1 : 0;
        if (S.firmes < (op.firmes || 3)) return { tipo: "guia", que: "entero", quieto: false };
        if (S.guardado) {
          // Se ha vuelto a colocar el móvil con la partida empezada: se prueba la rejilla en sus cuatro giros y se queda el que casa con la posición apuntada.
          const hay = mapaDeFen(S.fisico); let mejor = null;
          for (let v = 0; v < 4; v++) {
            S.H = girar(t.H, v);
            const lecV = leerCasillas(rgba, w, h, S.H), mod = modeloEnImagen(S.guardado), rs = [], luzDe = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
            for (let k = 0; k < 64; k++) if (!hay[k]) { const i = aImagen(k, true); if (lecV.visto[i]) rs.push((luzDe(mod.vacia[i]) + 4) / (lecV.luz[i] + 4)); }
            const g = rs.length > 5 ? mediana(rs) : 1, est = estados(lecV, mod, g);
            let bien = 0; for (let k = 0; k < 64; k++) { const e = est[aImagen(k, true)], q = hay[k] === 0 ? 0 : hay[k]; if (e === q) bien++; else if (e < 0) bien += 0.5; }
            if (!mejor || bien > mejor.bien) mejor = { bien, H: S.H, lec: lecV, mod, est };
          }
          if (mejor.bien < 54) { S.H = null; S.Hviva = null; S.firmes = 0; S.malRecolocar = (S.malRecolocar || 0) + 1; return { tipo: 'noCasa', veces: S.malRecolocar }; }
          S.H = mejor.H; S.Hviva = S.H; S.esqBuenas = esquinas(S.H); S.blancasEnA = true; S.modelo = mejor.mod; S.ref = mejor.lec; S.ant = mejor.lec;
          S.fase = 'jugar'; S.quietos = 0; S.suma = null; S.baseViva = null; S.rebasar = false; S.dudas = 0; S.hist = [];
          // Mientras no se veía puede haberse jugado algo. No hay imagen anterior con la que comparar desde aquí, así que se mira qué hay en cada casilla
          // (vacía, pieza de un bando o del otro) y se busca la posición a la que se puede haber llegado que coincida del todo.
          const falla = (mapa) => { let n = 0; for (let k = 0; k < 64; k++) { const e = mejor.est[aImagen(k, true)]; if (e >= 0 && e !== mapa[k]) n++; } return n; };
          let cand = null, dudosa = false;
          if (falla(hay) > 0) {
            const notas = (S.candidatas(3) || []).map((c) => ({ c, n: falla(c.mapa || (c.mapa = mapaDeFen(c.fen))) + (c.jugadas ? 0.3 * (c.jugadas.length - 1) : 0) })).sort((x, y) => x.n - y.n);
            if (notas.length && notas[0].n < 0.95 && (notas.length < 2 || notas[1].n - notas[0].n > 0.6)) { cand = notas[0].c; S.fisico = cand.fen; } else dudosa = true;
          }
          S.guardado = null;
          return { tipo: 'recolocado', cand, dudosa };
        }
        S.fase = 'inicio'; S.malInicio = 0;
      }
      // Con la cámara quieta la rejilla no se toca: seguirla cuadro a cuadro metería un temblor que parecería movimiento en las casillas.
      // Solo se cambia cuando lleva varios cuadros seguidos en otro sitio (alguien ha movido el móvil o el tablero).
      S.Hviva = t.H; S.movida = false;
      if (S.fase === 'jugar' && S.H) {
        // Se compara con dónde salía la rejilla seguida cuando se fijó (no con la fijada, que viene de otra medida y difiere un par de píxeles).
        // Se miden cuatro cruces de dentro del tablero (las esquinas de fuera se calculan alargando la rejilla y bailan según qué piezas tapen qué).
        const dentro = [proyectar(t.H, 1, 1), proyectar(t.H, 7, 1), proyectar(t.H, 7, 7), proyectar(t.H, 1, 7)];
        const lejos = (a, b) => { let m = 0; for (let k = 0; k < 4; k++) m = Math.max(m, Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1])); return m; };
        if (!S.baseViva || recuperado) S.baseViva = dentro;
        if (S.manoAlzada || recuperado) { S.H = t.H; S.lado = t.lado; S.corrida = 0; S.movida = true; S.baseViva = dentro; }
        else if (lejos(dentro, S.baseViva) > Math.max(3, 0.14 * t.lado)) {
          // Tiene que salir en el mismo sitio nuevo cuatro cuadros seguidos: una mano que tapa medio tablero también descoloca la rejilla, pero cada vez de una manera.
          S.corrida = S.antViva && lejos(dentro, S.antViva) < Math.max(1.2, 0.04 * t.lado) ? S.corrida + 1 : 0;
          if (S.corrida >= 4) { S.H = t.H; S.lado = t.lado; S.corrida = 0; S.movida = true; S.baseViva = dentro; S.rebasar = true; }
        } else S.corrida = 0;
        S.antViva = dentro;
      } else { S.H = t.H; S.lado = t.lado; }
      if (cabe(t)) S.esqBuenas = esquinas(S.H);
      let lec = leerCasillas(rgba, w, h, S.H);

      if (S.fase === 'inicio') {
        if (!cabe(t)) { S.fase = 'buscar'; S.H = null; S.Hviva = null; S.firmes = 0; return guia(t, w, h); }
        const ini = mirarInicio(lec);
        if (!S.forzar && (ini.fallos || ini.vistas < 56)) { S.malInicio++; return { tipo: 'inicioMal', fallos: ini.fallos, veces: S.malInicio }; }
        // Se gira la rejilla para que las piezas queden en las filas Y = 0, 1, 6 y 7, y se toma esta imagen como referencia.
        if (ini.eje) { S.H = girar(S.H, 1); S.esqBuenas = esquinas(S.H); }
        S.Hviva = S.H;
        S.baseViva = null; S.rebasar = false; S.ref = leerCasillas(rgba, w, h, S.H); S.modelo = aprender(S.ref); S.ganancia = 1; S.ant = S.ref; S.fase = 'jugar'; S.quietos = 0; S.fisico = op.fen || FEN_INICIAL; S.blancasEnA = null;
        return { tipo: 'listo' };
      }

      // Jugando.
      if (recuperado) { S.ant = null; S.quietos = 0; }
      const mov = S.ant ? cambios(S.ant, lec) : null; S.ant = lec;
      if (!mov) S.suma = null;
      if (!mov) return { tipo: recuperado ? 'recuperado' : null, visto: true };
      let mx = 0; const vs = []; for (let k = 0; k < 64; k++) if (!Number.isNaN(mov[k])) { vs.push(mov[k]); if (mov[k] > mx) mx = mov[k]; }
      // «Ruido»: cuánto cambian de un cuadro al siguiente las casillas más movidas cuando no pasa nada (temblor de la mesa, grano de la cámara).
      // Se toma el nueve de cada diez de cada cuadro y, de los últimos quince cuadros, uno de los más tranquilos: con una mano delante sale mucho más alto.
      vs.sort((a, b) => a - b);
      S.hist.push(vs[Math.floor(vs.length * 0.9)] || 0); if (S.hist.length > 15) S.hist.shift();
      { const o = S.hist.slice().sort((a, b) => a - b); S.ruido = Math.max(1.2, o[Math.floor(o.length * 0.25)]); }
      // Quieto: nada se mueve entre este cuadro y el anterior. Se toleran dos casillas sueltas; una mano siempre toca más.
      const quieto = vs.length > 8 && vs[vs.length - 3] < Math.max(7, S.ruido * 2.4) && mx < Math.max(40, S.ruido * 6);
      if (!quieto) { S.quietos = 0; S.suma = null; return { tipo: null, visto: true, movimiento: mx, n10: vs.filter((x) => x > 10).length, med: vs[vs.length >> 1] }; }
      // Mientras está quieto se va haciendo la media de las imágenes: el grano y el temblor se compensan solos.
      if (!S.suma) S.suma = { color: Float32Array.from(lec.color), n: 1 };
      else { const c = S.suma.color, n = ++S.suma.n; for (let i = 0; i < c.length; i++) c[i] += (lec.color[i] - c[i]) / n; }
      if (++S.quietos < (op.quietos || 3)) return { tipo: null, visto: true };
      const cruda = lec;
      lec = { color: Float32Array.from(S.suma.color), relieve: cruda.relieve, luz: cruda.luz, visto: cruda.visto };
      const d = cambios(S.ref, lec), p = probables(d);
      // Ganancia de luz de esta imagen respecto de la del aprendizaje: se mide en las casillas que están vacías y no han cambiado,
      // comparándolas con cómo se aprendió que son vacías. Así no se acumula error de una jugada a otra.
      const rs = [], vacias = mapaDeFen(S.fisico), luzDe = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      for (let k = 0; k < 64; k++) if (!vacias[k]) { const i = aImagen(k, S.blancasEnA !== false); if (lec.visto[i] && p[i] < 0.3) rs.push((luzDe(S.modelo.vacia[i]) + 4) / (lec.luz[i] + 4)); }
      const gAhora = rs.length > 5 ? mediana(rs) : 1, est = estados(lec, S.modelo, gAhora), r = decidir(p, est);
      S.ultima = { d, p, r, est, lec, g: gAhora };
      if (S.tomar) {
        // Quien usa el seguidor ha dicho qué posición hay: esta imagen quieta pasa a ser la referencia, sin más preguntas.
        const antes = mapaDeFen(S.tomar.de), ahora = mapaDeFen(S.fisico);
        for (let k = 0; k < 64; k++) if (antes[k] && !ahora[k]) { const i = aImagen(k, S.blancasEnA !== false); if (lec.visto[i]) S.modelo.vacia[i] = medioDe(lec, i).map((x) => x * gAhora); }
        S.tomar = null; S.ref = lec; S.dudas = 0; S.rebasar = false;
        return { tipo: 'tomado', visto: true, quieto: true };
      }
      if (S.rebasar || recuperado) {
        // El móvil o el tablero se han movido un poco: si en cada casilla sigue habiendo lo mismo, se toma esta imagen como referencia nueva y no ha pasado nada.
        let distintas = 0; const hay = mapaDeFen(S.fisico);
        for (let k = 0; k < 64; k++) { const i = aImagen(k, S.blancasEnA !== false), q = hay[k] === 0 ? 0 : (hay[k] === 1) === (S.blancasEnA !== false) ? 1 : 2; if (est[i] >= 0 && (est[i] === 0) !== (q === 0)) distintas++; }
        if (distintas <= 1) { S.ref = lec; S.rebasar = false; S.dudas = 0; return { tipo: recuperado ? 'recuperado' : null, visto: true, quieto: true }; }
      }
      if (r.total < 0.6) {
        // Nada ha cambiado: la referencia se va poniendo al día con la luz.
        for (let i = 0; i < S.ref.color.length; i++) S.ref.color[i] = 0.85 * S.ref.color[i] + 0.15 * lec.color[i];
        for (let k = 0; k < 64; k++) S.ref.luz[k] = 0.85 * S.ref.luz[k] + 0.15 * lec.luz[k];
        S.dudas = 0;
        return { tipo: null, visto: true, quieto: true };
      }
      const m = r.mejor;
      if (m && m.c < 0.9 && (!r.segundo || r.segundo.c - m.c > 0.8)) {
        if (S.blancasEnA == null) S.blancasEnA = m.o;
        // Las casillas que se han quedado vacías enseñan cómo son vacías (las de las piezas no se habían visto así todavía).
        const antes = mapaDeFen(S.fisico), ahora = m.cand.mapa;
        for (let k = 0; k < 64; k++) if (antes[k] && !ahora[k]) { const i = aImagen(k, S.blancasEnA); if (lec.visto[i]) S.modelo.vacia[i] = medioDe(lec, i).map((x) => x * gAhora); }
        // Las casillas de esta jugada y sus vecinas: ahí puede seguir la mano un momento.
        S.zona = new Set(); S.asienta = 0;
        for (let k = 0; k < 64; k++) if (antes[k] !== ahora[k]) { const i = aImagen(k, S.blancasEnA), X = i & 7, Y = i >> 3; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (X + dx >= 0 && X + dx < 8 && Y + dy >= 0 && Y + dy < 8) S.zona.add((Y + dy) * 8 + X + dx); }
        S.fisico = m.cand.fen; S.ref = lec; S.dudas = 0; S.quietos = 0;
        return { tipo: 'cambio', cand: m.cand, coste: m.c, margen: r.segundo ? r.segundo.c - m.c : 9 };
      }
      // Casillas que han cambiado de aspecto pero en las que sigue habiendo lo mismo. Pasa sobre todo cuando la jugada se apuntó con la mano todavía
      // encima de la pieza: al retirarla, esas casillas «cambian» sin que haya jugada. Si es lo único que ha cambiado y se repite, se pone al día la referencia.
      {
        const hay = mapaDeFen(S.fisico), bEnA = S.blancasEnA !== false, quiere = new Int8Array(64);
        for (let k = 0; k < 64; k++) quiere[aImagen(k, bEnA)] = hay[k] === 0 ? 0 : (hay[k] === 1) === bEnA ? 1 : 2;
        let solo = true, alguna = false;
        for (let i = 0; i < 64 && solo; i++) {
          if (Number.isNaN(p[i]) || p[i] < 0.2) continue;
          alguna = true;
          const cerca = S.zona && S.zona.has(i);
          if (!(est[i] === quiere[i] || (cerca && est[i] < 0))) solo = false;
        }
        if (solo && alguna) {
          if (++S.asienta >= 2) {
            for (let i = 0; i < 64; i++) if (p[i] >= 0.2) { for (let o = i * POR * 3, f = o + POR * 3; o < f; o++) S.ref.color[o] = lec.color[o]; S.ref.luz[i] = lec.luz[i]; S.ref.relieve[i] = lec.relieve[i]; }
            S.asienta = 0; S.dudas = 0;
          }
          return { tipo: null, visto: true, quieto: true, asentando: true };
        }
        S.asienta = 0;
      }
      // Algo ha cambiado y ninguna jugada lo explica. Puede ser un brazo quieto encima del tablero: se espera unos segundos antes de avisar, y más si hay muchas casillas tapadas.
      S.dudas++;
      return { tipo: S.dudas === (r.total > 8 ? 45 : 22) ? 'duda' : null, visto: true, quieto: true, total: r.total };
    };
    /** El modelo aprendido, contado por casillas de ajedrez y por color de pieza (no por cómo estaba puesta la rejilla). */
    function modeloEnAjedrez() {
      const m = S.modelo, bEnA = S.blancasEnA !== false, vacia = new Array(64), t0 = ((aImagen(0, bEnA) & 7) + (aImagen(0, bEnA) >> 3)) % 2;
      for (let k = 0; k < 64; k++) vacia[k] = m.vacia[aImagen(k, bEnA)];
      // piezas[0 blancas, 1 negras][0 casilla del tono de a1, 1 del otro]
      const bando = (blancas) => m.piezas[blancas === bEnA ? 0 : 1], porTono = (p) => [p[t0], p[1 - t0]];
      return { vacia, r0: m.r0, sr: m.sr, sc: m.sc, piezas: [porTono(bando(true)), porTono(bando(false))] };
    }
    /** El modelo guardado, puesto sobre la rejilla actual (con las blancas en el bando A). */
    function modeloEnImagen(g) {
      const vacia = new Array(64), t0 = ((aImagen(0, true) & 7) + (aImagen(0, true) >> 3)) % 2, porTono = (p) => (t0 ? [p[1], p[0]] : [p[0], p[1]]);
      for (let k = 0; k < 64; k++) vacia[aImagen(k, true)] = g.vacia[k];
      return { vacia, r0: g.r0, sr: g.sr, sc: g.sc, piezas: [porTono(g.piezas[0]), porTono(g.piezas[1])] };
    }
    /** La posición del tablero es «fen» (lo dice quien usa el seguidor): la próxima imagen quieta se toma como referencia. */
    S.tomarComoBueno = function (fen) { S.tomar = { de: S.fisico }; S.fisico = fen; S.dudas = 0; };
    /** Se va a mover el móvil o el tablero con la partida empezada: vuelve a buscar el tablero y, al encontrarlo, sigue donde estaba. */
    S.recolocar = function () {
      if (S.fase !== 'jugar' || S.blancasEnA == null) { const f = S.fisico; S.reiniciar(); S.fisico = f; return; }
      S.guardado = modeloEnAjedrez(); S.fase = 'buscar'; S.H = null; S.Hviva = null; S.firmes = 0; S.antEsq = null; S.perdidos = 0; S.malRecolocar = 0;
    };
    /** Vuelve a empezar desde la búsqueda del tablero. */
    S.reiniciar = function () { S.guardado = null; S.tomar = null; S.fase = 'buscar'; S.H = null; S.Hviva = null; S.firmes = 0; S.antEsq = null; S.ref = null; S.ant = null; S.blancasEnA = null; S.fisico = op.fen || FEN_INICIAL; S.perdidos = 0; };
    /** La casilla de ajedrez (0 a 63) → punto de la imagen (su centro). Para dibujar o depurar. */
    S.centroDe = function (k) { const i = aImagen(k, S.blancasEnA !== false); return proyectar(S.H, (i & 7) + 0.5, (i >> 3) + 0.5); };
    return S;
  }

  const difColor = (m, rf) => (Math.abs(m[0] - rf[0]) + Math.abs(m[1] - rf[1]) + Math.abs(m[2] - rf[2])) / 3;
  /**
   * Con la posición inicial delante (piezas en Y = 0, 1, 6 y 7), aprende cómo es este tablero: el color de cada casilla vacía, cuánto relieve tiene
   * una casilla lisa y el color de las piezas de cada bando (A: las de Y = 0 y 1; B: las otras) sobre cada tono de casilla.
   */
  function aprender(lec) {
    const med = []; for (let k = 0; k < 64; k++) med.push(medioDe(lec, k));
    const lisas = [], vacia = new Array(64), desv = [];
    for (let Y = 2; Y < 6; Y++) for (let X = 0; X < 8; X++) lisas.push(lec.relieve[Y * 8 + X]);
    lisas.sort((x, y) => x - y);
    const r0 = lisas[16], sr = Math.max(1.5, 1.5 * (lisas[28] - r0));
    const media = (v) => [0, 1, 2].map((c) => v.reduce((s, x) => s + x[c], 0) / v.length);
    for (let X = 0; X < 8; X++) {
      const tono = [[], []];
      for (let Y = 2; Y < 6; Y++) tono[(X + Y) % 2].push(med[Y * 8 + X]);
      const ref = tono.map(media);
      for (let Y = 0; Y < 8; Y++) { const k = Y * 8 + X; vacia[k] = Y >= 2 && Y < 6 ? med[k] : ref[(X + Y) % 2]; if (Y >= 2 && Y < 6) desv.push(difColor(med[k], ref[(X + Y) % 2])); }
    }
    desv.sort((x, y) => x - y);
    const bando = [[[], []], [[], []]];
    for (let k = 0; k < 64; k++) { const Y = k >> 3; if (Y < 2 || Y > 5) bando[Y < 2 ? 0 : 1][((k & 7) + Y) % 2].push(med[k]); }
    return { vacia, r0, sr, sc: Math.max(5, 2.5 * desv[28]), piezas: bando.map((t) => t.map(media)) };
  }
  /** Qué parece haber en cada casilla: 0 vacía, 1 pieza del bando A, 2 del bando B, −1 no se sabe. «g» es la ganancia de luz respecto del aprendizaje. */
  function estados(lec, mod, g) {
    const e = new Int8Array(64);
    for (let k = 0; k < 64; k++) {
      if (!lec.visto[k]) { e[k] = -1; continue; }
      const m = medioDe(lec, k).map((x) => x * g), z = Math.max((lec.relieve[k] * g - mod.r0) / mod.sr, difColor(m, mod.vacia[k]) / mod.sc);
      if (z < 1.8) { e[k] = 0; continue; }
      if (z < 2.6) { e[k] = -1; continue; }
      const t = ((k & 7) + (k >> 3)) % 2, dA = difColor(m, mod.piezas[0][t]), dB = difColor(m, mod.piezas[1][t]);
      e[k] = dA < 0.75 * dB ? 1 : dB < 0.75 * dA ? 2 : -1;
    }
    return e;
  }

  /**
   * Las posiciones a las que se puede llegar desde «fen»: cada jugada legal, la vuelta atrás (si se da la posición anterior) y, por si se han hecho
   * dos jugadas seguidas sin que la cámara viera la primera, cada pareja de jugadas. Si lo que hay en el tablero (físico) no es «fen», también «fen».
   * Las coronaciones se cuentan una vez (con dama): en la imagen todas son iguales.
   */
  function candidatas(Chess, fen, fisico, fenPadre, hondo) {
    // Dos secuencias distintas pueden dejar la misma posición (o la misma imagen): se queda la primera y se apunta que hay duda en las de en medio.
    const lista = [], vistas = new Map(), clave = (f) => f.split(' ')[0];
    const poner = (c) => { const k = clave(c.fen); if (k === clave(fisico)) return; const ya = vistas.get(k); if (ya) { if (c.jugadas && ya.jugadas && c.jugadas.length > 1) ya.ambigua = true; return; } vistas.set(k, c); lista.push(c); };
    if (clave(fisico) !== clave(fen)) poner({ fen, colocada: true });
    const legales = (f) => { try { return new Chess(f).moves({ verbose: true }).filter((m) => !m.promotion || m.promotion === 'q'); } catch (e) { return []; } };
    const corta = (m) => ({ from: m.from, to: m.to, promotion: m.promotion });
    const unas = legales(fen);
    for (const m of unas) poner({ fen: m.after, jugadas: [corta(m)] });
    if (fenPadre) poner({ fen: fenPadre, atras: true });
    if (hondo == null) hondo = 2;
    if (hondo >= 2) for (const m of unas) for (const n of legales(m.after)) {
      poner({ fen: n.after, jugadas: [corta(m), corta(n)] });
      // Tres seguidas: solo cuando ya no cuadra nada (son muchísimas posiciones).
      // No vale que la tercera deshaga la primera (ir y volver con la misma pieza): explicaría cualquier cosa.
      if (hondo >= 3) for (const o of legales(n.after)) if (!(o.from === m.to && o.to === m.from)) poner({ fen: o.after, jugadas: [corta(m), corta(n), corta(o)] });
    }
    return lista;
  }

  const api = { gris, cruces, picos, homografia, proyectar, producto, girar, esquinas, buscarTablero, seguirTablero, medir, leerCasillas, cambios, mirarInicio, mediana, POR, medioDe, aprender, estados, mapaDeFen, Seguidor, candidatas, FEN_INICIAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Vision = api;
})(typeof window !== 'undefined' ? window : globalThis);

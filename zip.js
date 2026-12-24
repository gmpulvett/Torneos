// Archivos comprimidos ZIP: hacerlos y leerlos. Solo se carga memoria con lo que hace falta. Lee los de Windows, Mac, iPhone, Chess Studio o cualquier otro programa (menos los que llevan contraseña).
(function () {
  'use strict';
  const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  // Nombres con tildes de los ZIP antiguos de Windows (página de códigos 850).
  const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00AD±‗¾¶§÷¸°¨·¹³²■\u00A0';
  function nombreDe(b) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return [...b].map((x) => (x < 128 ? String.fromCharCode(x) : CP850[x - 128])).join(''); }
  }
  const error = (t) => { const e = new Error(t); e.zip = true; return e; };

  async function pasar(b, Clase) {
    const s = new Blob([b]).stream().pipeThrough(new Clase('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  const hay = (nombre) => { try { return typeof self[nombre] === 'function' && !!new self[nombre]('deflate-raw'); } catch (e) { return false; } };

  // Descompresor propio, para los teléfonos que no lo traen.
  function tablaDe(largos) {
    const cuenta = new Uint16Array(16), pos = new Uint16Array(16), simbolos = new Uint16Array(largos.length);
    for (const l of largos) cuenta[l]++; cuenta[0] = 0;
    for (let i = 1; i < 16; i++) pos[i] = pos[i - 1] + cuenta[i - 1];
    largos.forEach((l, s) => { if (l) simbolos[pos[l]++] = s; });
    return { cuenta, simbolos };
  }
  const BL = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], EL = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const BD = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], ED = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  function inflar(b, tamano) {
    const s = new Uint8Array(tamano); let o = 0, i = 0, bits = 0, n = 0;
    const toma = (k) => { while (n < k) { if (i >= b.length) throw error('El archivo está dañado.'); bits |= b[i++] << n; n += 8; } const v = bits & ((1 << k) - 1); bits >>>= k; n -= k; return v; };
    const simbolo = (t) => { let cod = 0, primero = 0, indice = 0; for (let l = 1; l < 16; l++) { cod |= toma(1); const c = t.cuenta[l]; if (cod - c < primero) return t.simbolos[indice + (cod - primero)]; indice += c; primero = (primero + c) << 1; cod <<= 1; } throw error('El archivo está dañado.'); };
    let fin;
    do {
      fin = toma(1); const tipo = toma(2);
      if (tipo === 0) { bits = 0; n = 0; const l = b[i] | (b[i + 1] << 8); i += 4; s.set(b.subarray(i, i + l), o); i += l; o += l; continue; }
      if (tipo === 3) throw error('El archivo está dañado.');
      let tl, td;
      if (tipo === 1) { tl = tablaDe([...Array(288)].map((_, k) => (k < 144 ? 8 : k < 256 ? 9 : k < 280 ? 7 : 8))); td = tablaDe(Array(30).fill(5)); }
      else {
        const hl = toma(5) + 257, hd = toma(5) + 1, hc = toma(4) + 4, lc = Array(19).fill(0);
        [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15].slice(0, hc).forEach((k) => { lc[k] = toma(3); });
        const tc = tablaDe(lc), l = [];
        while (l.length < hl + hd) { const x = simbolo(tc); if (x < 16) l.push(x); else { const v = x === 16 ? l[l.length - 1] : 0; let r = x === 16 ? 3 + toma(2) : x === 17 ? 3 + toma(3) : 11 + toma(7); while (r--) l.push(v); } }
        tl = tablaDe(l.slice(0, hl)); td = tablaDe(l.slice(hl, hl + hd));
      }
      for (;;) {
        const x = simbolo(tl);
        if (x < 256) { s[o++] = x; continue; }
        if (x === 256) break;
        const largo = BL[x - 257] + toma(EL[x - 257]), d = simbolo(td), lejos = BD[d] + toma(ED[d]);
        for (let k = 0; k < largo; k++, o++) s[o] = s[o - lejos];
      }
    } while (!fin);
    return s;
  }

  /** entradas: [{ ruta, datos (Uint8Array; sin él, una carpeta), nota }]. Devuelve un Blob. nota: un texto que acompaña a la entrada y que no se ve al descomprimir. */
  async function crear(entradas) {
    const partes = [], indice = [], cod = new TextEncoder(), d = new Date(), comprime = hay('CompressionStream'); let pos = 0, tamIndice = 0;
    const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const e of entradas) {
      const nombre = cod.encode(e.ruta), nota = cod.encode(e.nota || ''), datos = e.datos || new Uint8Array(0), crc = crc32(datos);
      let cuerpo = datos, metodo = 0;
      if (comprime && datos.length > 64) { const c = await pasar(datos, CompressionStream); if (c.length < datos.length) { cuerpo = c; metodo = 8; } }
      const comun = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, metodo, true); v.setUint16(o + 6, hora, true); v.setUint16(o + 8, dia, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, cuerpo.length, true); v.setUint32(o + 18, datos.length, true); v.setUint16(o + 22, nombre.length, true); };
      const l = new DataView(new ArrayBuffer(30)); l.setUint32(0, 0x04034b50, true); comun(l, 4);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); comun(c, 6); c.setUint16(32, nota.length, true); c.setUint32(38, e.datos ? 0 : 16, true); c.setUint32(42, pos, true);
      partes.push(l, nombre, cuerpo); indice.push(c, nombre, nota); pos += 30 + nombre.length + cuerpo.length; tamIndice += 46 + nombre.length + nota.length;
    }
    const f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, entradas.length, true); f.setUint16(10, entradas.length, true); f.setUint32(12, tamIndice, true); f.setUint32(16, pos, true);
    return new Blob([...partes, ...indice, f], { type: 'application/zip' });
  }

  /** Lee el índice de un ZIP. Devuelve [{ ruta, carpeta, nota, leer() -> Uint8Array }]. */
  async function abrir(archivo) {
    if (!archivo.size) throw error('Ese archivo está vacío: el teléfono no llegó a comprimirlo.');
    const b = new Uint8Array(await archivo.arrayBuffer()), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let f = b.length - 22; while (f >= 0 && f > b.length - 65600 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0 || b.length < 22 || v.getUint32(f, true) !== 0x06054b50) throw error('Ese archivo no es un ZIP, o está dañado.');
    const n = v.getUint16(f + 10, true); let p = v.getUint32(f + 16, true);
    if (n === 0xFFFF || p === 0xFFFFFFFF) throw error('Ese archivo es demasiado grande.');
    const l = [];
    for (let k = 0; k < n; k++) {
      if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw error('Ese archivo está dañado.');
      const marcas = v.getUint16(p + 8, true), metodo = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), tc = v.getUint32(p + 20, true), t = v.getUint32(p + 24, true);
      const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), sitio = v.getUint32(p + 42, true);
      const ruta = nombreDe(b.subarray(p + 46, p + 46 + ln)).replace(/\\/g, '/'), nota = nombreDe(b.subarray(p + 46 + ln + lx, p + 46 + ln + lx + lc));
      l.push({ ruta, nota, carpeta: ruta.endsWith('/'), async leer() {
        if (marcas & 1) throw error('Ese archivo tiene contraseña.');
        const ini = sitio + 30 + v.getUint16(sitio + 26, true) + v.getUint16(sitio + 28, true), c = b.subarray(ini, ini + tc);
        let r;
        if (metodo === 0) r = c; else if (metodo === 8) r = hay('DecompressionStream') ? await pasar(c, DecompressionStream) : inflar(c, t); else throw error('Ese archivo usa una compresión que la aplicación no conoce.');
        if (crc32(r) !== crc) throw error('El archivo está dañado.');
        return r;
      } });
      p += 46 + ln + lx + lc;
    }
    return l;
  }
  window.Zip = { crear, abrir, inflar };
})();

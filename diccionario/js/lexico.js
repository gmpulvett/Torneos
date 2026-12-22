// Léxico interno (sin internet): formas, nombres propios, definiciones y sinónimos.
// Cada tabla es un bloque de bytes Latin-1 con líneas «clave \t valor» ordenadas por bytes: se busca por bisección.
import { sinAcentos, minus, silabas, tonicaDesdeFinal, necesitaTilde, ponerTilde, variantesDeTilde } from './texto.js';

class Tabla {
  constructor(bytes) { this.b = bytes; }
  static clave(s) {
    const k = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 255) return null; k[i] = c; }
    return k;
  }
  /** Devuelve el valor (texto) de la clave o null. */
  buscar(clave) {
    const k = Tabla.clave(clave); if (!k || !k.length) return null;
    const b = this.b; let lo = 0, hi = b.length;
    while (lo < hi) {
      let m = (lo + hi) >> 1;
      while (m > lo && b[m - 1] !== 10) m--;         // principio de línea
      let i = 0, cmp = 0, p = m;
      for (;; i++, p++) {
        const c = p < b.length ? b[p] : 10;
        const fin = c === 9 || c === 10;
        if (i === k.length) { cmp = fin ? 0 : -1; break; }
        if (fin) { cmp = 1; break; }
        if (k[i] !== c) { cmp = k[i] < c ? -1 : 1; break; }
      }
      if (cmp === 0) {
        let q = p + 1, e = q; while (e < b.length && b[e] !== 10) e++;
        return Tabla.texto(b, q, e);
      }
      if (cmp < 0) hi = m;
      else { let e = m; while (e < b.length && b[e] !== 10) e++; lo = e + 1; }
    }
    return null;
  }
  static texto(b, a, e) { let s = ''; for (let i = a; i < e; i++) s += String.fromCharCode(b[i]); return s; }
}

const CLITICOS = /^(.{2,}?)((?:me|te|se|nos|os|lo|la|le|los|las|les){1,3})$/;

export class Lexico {
  /** tablas: { formas, nombres, defs, sinos } como Uint8Array. Las dos últimas pueden llegar después (ponerTabla). */
  constructor(tablas) {
    this.t = {}; this.cache = new Map();
    for (const k of Object.keys(tablas || {})) this.ponerTabla(k, tablas[k]);
  }
  ponerTabla(nombre, bytes) { this.t[nombre] = new Tabla(bytes); }
  get listo() { return !!this.t.formas; }

  /** Datos de una forma tal cual está escrita (en minúsculas): { f, tags: [{ t, lema }] } o null. */
  directa(w) {
    if (this.cache.has(w)) return this.cache.get(w);
    let r = null; const v = this.t.formas ? this.t.formas.buscar(w) : null;
    if (v) {
      const f = v.charCodeAt(0) - 48;
      const tags = v.slice(1).split(';').map((x) => {
        const t = x[0], cod = x.slice(1); let lema = w;
        if (cod) { const m = /^(\d+)(.*)$/.exec(cod); if (m) lema = w.slice(0, w.length - Number(m[1])) + m[2]; }
        return { t, lema };
      });
      r = { f, tags };
    }
    if (this.cache.size > 4000) this.cache.clear();
    this.cache.set(w, r);
    return r;
  }

  /** Verbo con pronombres pegados (dímelo, avísame, haciéndolo, decirlo). Devuelve datos o null. Exige la tilde correcta. */
  conCliticos(w) {
    const m = CLITICOS.exec(w); if (!m) return null;
    // se prueba cada corte posible entre verbo y pronombres
    const cola = m[2];
    const partes = cola.match(/me|te|se|nos|os|los|las|les|lo|la|le/g) || [];
    for (let n = partes.length; n >= 1; n--) {
      const pron = partes.slice(partes.length - n).join('');
      const base = w.slice(0, w.length - pron.length);
      if (base.length < 2) continue;
      const cands = [base, sinAcentos(base)];
      if (/mo$/.test(sinAcentos(base)) && pron.startsWith('nos')) cands.push(sinAcentos(base) + 's'); // vámonos
      for (const b of cands) {
        const d = this.directa(b); if (!d) continue;
        const tag = d.tags.find((x) => x.t === 'v' || x.t === 'i' || x.t === 'g');
        if (!tag) continue;
        if (tag.t === 'v' && !this._pareceImperativo(b, tag.lema)) continue;
        // la tilde: el acento se queda donde estaba en el verbo
        const esperado = this._conTildeDeClitico(b, pron);
        if (esperado === w) return { f: Math.max(1, d.f - 1), tags: [{ t: tag.t, lema: tag.lema }], clitico: true };
      }
    }
    return null;
  }
  _pareceImperativo(b, lema) {
    // formas que admiten pronombres pegados además de infinitivo y gerundio: imperativos (tú, usted, nosotros, vosotros)
    return /(a|e|d|an|en|emos|amos|á|é|í)$/.test(b) || ['di', 'haz', 'pon', 'ten', 'ven', 'sal', 'sé', 've', 'da', 'oye'].includes(b) || b.length <= 4;
  }
  _conTildeDeClitico(base, pron) {
    // tilde de hiato (envía, ríe, oí): se conserva tal cual
    if (/[íú][aeo]|[aeo][íú]/.test(base)) return base + pron;
    const plano = sinAcentos(base);
    const ton = tonicaDesdeFinal(base);                 // tónica del verbo solo
    const nPron = (pron.match(/me|te|se|nos|os|los|las|les|lo|la|le/g) || []).length;
    const junto = (/mos$/.test(plano) && pron.startsWith('nos') ? plano.slice(0, -1) : plano) + pron;
    const desdeFinal = ton + nPron;
    return necesitaTilde(junto, desdeFinal) ? ponerTilde(junto, desdeFinal) : junto;
  }
  /** Para una forma con pronombres mal acentuada (dimelo), la forma correcta (dímelo) o null. */
  cliticoCorregido(w) {
    const plano = sinAcentos(w);
    const m = CLITICOS.exec(plano); if (!m) return null;
    const partes = m[2].match(/me|te|se|nos|os|los|las|les|lo|la|le/g) || [];
    for (let n = partes.length; n >= 1; n--) {
      const pron = partes.slice(partes.length - n).join('');
      const base = plano.slice(0, plano.length - pron.length);
      for (const b of variantesDeTilde(base).concat(/mo$/.test(base) && pron.startsWith('nos') ? [base + 's'] : [])) {
        const d = this.directa(b); if (!d) continue;
        const tag = d.tags.find((x) => x.t === 'v' || x.t === 'i' || x.t === 'g');
        if (!tag || (tag.t === 'v' && !this._pareceImperativo(b, tag.lema))) continue;
        if (tag.t === 'v' && d.f < 3 && b !== base) continue;
        const bien = this._conTildeDeClitico(b, pron);
        if (this.conCliticos(bien)) return bien;
      }
    }
    return null;
  }

  /** Datos de una palabra (minúsculas), directa o verbo con pronombres. */
  forma(w) { return this.directa(w) || this.conCliticos(w); }
  existe(w) { return !!this.forma(w); }
  frecuencia(w) { const d = this.forma(w); return d ? d.f : 0; }
  tiene(w, tipos) { const d = this.forma(w); return !!d && d.tags.some((x) => tipos.includes(x.t)); }
  soloTiene(w, tipos) { const d = this.forma(w); return !!d && d.tags.every((x) => tipos.includes(x.t)); }
  lemas(w, tipos) { const d = this.forma(w); return d ? [...new Set(d.tags.filter((x) => !tipos || tipos.includes(x.t)).map((x) => x.lema))] : []; }

  /** Nombre propio: { forma, seguro } («maria» → «María») o null. seguro: siempre es nombre aunque exista como palabra. */
  nombreInfo(w) {
    if (!this.t.nombres) return null;
    const k = minus(w);
    let v = this.t.nombres.buscar(k);
    if (!v && k === sinAcentos(k)) for (const c of variantesDeTilde(k)) { if (c === k) continue; v = this.t.nombres.buscar(c); if (v) break; }
    if (!v) return null;
    return v[0] === '*' ? { forma: v.slice(1), seguro: true } : { forma: v, seguro: false };
  }
  nombre(w) { const n = this.nombreInfo(w); return n ? n.forma : null; }

  /** Definiciones de un lema: [{ pos, texto }]. */
  definiciones(lema) {
    if (!this.t.defs) return [];
    const v = this.t.defs.buscar(minus(lema)); if (!v) return [];
    return v.split('|').map((x) => { const i = x.indexOf(':'); return { pos: x.slice(0, i), texto: x.slice(i + 1) }; });
  }
  /** Todas las claves de sonido (se leen una vez; solo para la búsqueda amplia de sonido.js). */
  clavesDeSonido() {
    if (this._claves) return this._claves;
    const b = this.t.fon ? this.t.fon.b : new Uint8Array(0); const r = []; let ini = 0;
    for (let i = 0; i < b.length; i++) {
      if (b[i] === 9) { let k = ''; for (let j = ini; j < i; j++) k += String.fromCharCode(b[j]); r.push(k); }
      else if (b[i] === 10) ini = i + 1;
    }
    return (this._claves = r);
  }
  /** Palabras que tienen esa clave de sonido (ver sonido.js), de la más corriente a la menos. */
  porSonido(clave) {
    if (!this.t.fon) return [];
    const v = this.t.fon.buscar(clave); return v ? v.split(',') : [];
  }
  /** Sentidos de la capa propia (escrita a mano): [{ clase, etiqueta, pistas, def, sinos }], el más corriente primero. */
  propio(lema) {
    if (!this.t.propio) return [];
    const v = this.t.propio.buscar(minus(lema)); if (!v) return [];
    return v.split('|').map((x) => { const p = x.split(';'); return { clase: p[0], etiqueta: p[1] || '', pistas: p[2] ? p[2].split(',') : [], def: p[3] || '', sinos: p[4] ? p[4].split(',') : [] }; });
  }
  /** Grupos de sinónimos de un lema: [[...], [...]]. */
  sinonimos(lema) {
    if (!this.t.sinos) return [];
    const v = this.t.sinos.buscar(minus(lema)); if (!v) return [];
    // los grupos anteriores a «#» vienen del Wikcionario (una acepción cada uno): llevan .fino, y .principal el del sentido más corriente («*»)
    const grupos = v.split('|').map((g) => g.split(',')).filter((g) => g.length);
    const corte = grupos.findIndex((g) => g[0] === '#');
    if (corte < 0) return grupos;
    const res = grupos.filter((g, k) => k !== corte);
    res.forEach((g, k) => { if (k < corte) g.fino = true; if (g[0][0] === '*') { g[0] = g[0].slice(1); g.principal = true; } });
    return res;
  }
}

export { silabas };

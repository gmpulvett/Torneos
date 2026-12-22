// MEMORIA que aprende sola: pares «lo que salió» → «lo que el usuario escribió en su lugar».
// Pieza pura: no guarda nada por sí misma (eso lo hace el almacén) ni sabe de la nube.
import { minus, sinAcentos, distancia, empiezaMayuscula } from './texto.js';
import { trocear } from './analisis.js';

const clave = (s) => minus(s).trim().replace(/\s+/g, ' ');

/**
 * Aplica los pares a los elementos del texto. Las palabras tocadas quedan «fijas»: el resto del pulido no las cambia.
 * pares: [{ de, a, tipo: 'cambiar' | 'respetar', borrado }]
 */
export function aplicarMemoria(items, pares, alCambiar) {
  const vivos = pares.filter((p) => !p.borrado && p.de);
  if (!vivos.length) return items;
  const porPrimera = new Map();
  for (const p of vivos) {
    const ws = clave(p.de).split(' ');
    const k = ws[0]; if (!porPrimera.has(k)) porPrimera.set(k, []);
    porPrimera.get(k).push({ p, ws });
  }
  for (const l of porPrimera.values()) l.sort((a, b) => b.ws.length - a.ws.length);
  const sal = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const cands = !it.x || /^[\p{L}'-]+$/u.test(it.w) ? porPrimera.get(minus(it.w)) : null;
    let hecho = false;
    if (cands) {
      for (const { p, ws } of cands) {
        let vale = true;
        for (let k = 0; k < ws.length; k++) {
          const x = items[i + k];
          if (!x || minus(x.w) !== ws[k] || x.fijo) { vale = false; break; }
          if (k < ws.length - 1 && (x.post || x.nl)) { vale = false; break; }
          if (k > 0 && x.pre) { vale = false; break; }
        }
        if (!vale) continue;
        const ult = items[i + ws.length - 1];
        if (p.tipo === 'respetar') {
          for (let k = 0; k < ws.length; k++) { items[i + k].fijo = true; sal.push(items[i + k]); }
        } else {
          const partes = String(p.a).trim().split(/\s+/);
          const conMayus = partes.some((x) => x !== minus(x));
          const deTxt = items.slice(i, i + ws.length).map((x) => x.w).join(' ');
          partes.forEach((t, k) => {
            let w = t;
            if (k === 0 && !conMayus && empiezaMayuscula(it.w)) w = t[0].toLocaleUpperCase('es') + t.slice(1);
            sal.push({ w, o: k === 0 ? deTxt : '', pre: k === 0 ? it.pre : '', post: k === partes.length - 1 ? ult.post : '', nl: k === partes.length - 1 ? ult.nl : 0,
              x: !/^[a-záéíóúüñ]+$/i.test(w), fijo: true, pausa: k === 0 ? it.pausa : 0 });
          });
          if (alCambiar && deTxt !== partes.join(' ')) alCambiar(deTxt, partes.join(' '));
        }
        i += ws.length - 1; hecho = true; break;
      }
    }
    if (!hecho) sal.push(it);
  }
  return sal;
}

const palabras = (texto) => trocear(texto).map((x) => x.w);

function parecidas(a, b) {
  const x = sinAcentos(minus(a)).replace(/\s+/g, ''), y = sinAcentos(minus(b)).replace(/\s+/g, '');
  if (x === y) return true;
  const largo = Math.max(x.length, y.length);
  if (largo < 2) return false;
  return distancia(x, y, 6) <= Math.max(2, Math.floor(largo * 0.45));
}

/**
 * Compara el texto pulido con lo que el usuario dejó tras editarlo y saca los pares que hay que recordar.
 * mapa: [{ p: palabra pulida, o: palabra original }] en el orden del texto pulido.
 * Devuelve [{ de, a, tipo }].
 */
export function aprender(pulido, editado, mapa = []) {
  const A = palabras(pulido), B = palabras(editado);
  if (!A.length || !B.length || A.length > 1500 || B.length > 1500) return [];
  // inicio de frase en cada texto: ahí la mayúscula no cuenta
  const iniA = iniciosDeFrase(pulido), iniB = iniciosDeFrase(editado);
  const igual = (i, j) => A[i] === B[j] || ((iniA.has(i) || iniB.has(j)) && minus(A[i]) === minus(B[j]));
  // subsecuencia común más larga
  const n = A.length, m = B.length;
  const T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = igual(i, j) ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const pares = []; let i = 0, j = 0;
  // el mapa solo vale si casa palabra a palabra con el texto pulido
  const mapaVale = mapa.length && mapa.length === trocear(pulido).filter((x) => !x.x).length;
  const idxPal = []; { let k = 0; trocear(pulido).forEach((x) => { idxPal.push(x.x ? -1 : k++); }); }
  while (i < n || j < m) {
    if (i < n && j < m && igual(i, j)) { i++; j++; continue; }
    let i2 = i, j2 = j;
    while ((i2 < n || j2 < m) && !(i2 < n && j2 < m && igual(i2, j2) && T[i2][j2] === T[i][j])) {
      if (j2 < m && (i2 >= n || T[i2][j2 + 1] >= T[i2 + 1][j2])) j2++; else i2++;
    }
    const de = A.slice(i, i2), a = B.slice(j, j2);
    if (de.length >= 1 && a.length >= 1 && de.length <= 3 && a.length <= 3) {
      const deTxt = de.join(' '), aTxt = a.join(' ');
      if (parecidas(deTxt, aTxt)) {
        let origen = '';
        if (mapaVale && de.length === 1 && idxPal[i] >= 0) { const e = mapa[idxPal[i]]; if (e && e.o && e.o !== e.p) origen = e.o; }
        if (origen && a.length === 1 && minus(origen) === minus(aTxt) && !(aTxt !== minus(aTxt) && origen === minus(origen))) pares.push({ de: clave(origen), a: aTxt, tipo: 'respetar' });
        else {
          const k = clave(origen && origen.split(' ').length === 1 ? origen : deTxt);
          let dest = aTxt;
          if (iniB.has(j) && a[0] !== minus(a[0]) && a[0].slice(1) === minus(a[0].slice(1)) && !(de.length === 1 && minus(de[0]) === minus(a[0]))) dest = [minus(a[0])].concat(a.slice(1)).join(' ');
          if (k && k !== dest) pares.push({ de: k, a: dest, tipo: 'cambiar' });
        }
      }
    }
    i = i2; j = j2;
  }
  return pares;
}

function iniciosDeFrase(texto) {
  const s = new Set(); const its = trocear(texto); let ini = true;
  its.forEach((x, k) => { if (ini) s.add(k); ini = /[.!?…]/.test(x.post) || x.nl > 0; });
  return s;
}

/** Une dos listas de pares (la del teléfono y la de la nube): gana el cambio más reciente de cada par. */
export function fusionar(a, b) {
  const m = new Map();
  for (const p of [...(a || []), ...(b || [])]) {
    if (!p || !p.de) continue;
    const k = clave(p.de); const ant = m.get(k);
    if (!ant || (p.ts || 0) > (ant.ts || 0)) m.set(k, { ...p, de: k });
  }
  // los borrados antiguos se sueltan al cabo de medio año
  const limite = Date.now() - 180 * 864e5;
  return [...m.values()].filter((p) => !(p.borrado && (p.ts || 0) < limite)).sort((x, y) => (y.ts || 0) - (x.ts || 0));
}

/** Añade o actualiza un par. Devuelve la lista nueva. */
export function anotar(pares, par) {
  const k = clave(par.de);
  const resto = pares.filter((p) => clave(p.de) !== k);
  return [{ de: k, a: par.a, tipo: par.tipo || 'cambiar', ts: Date.now(), usos: 0 }, ...resto];
}
/** Olvida un par (queda marcado como borrado para que la nube también lo olvide). */
export function olvidar(pares, de) {
  const k = clave(de);
  return pares.map((p) => (clave(p.de) === k ? { de: k, a: '', tipo: p.tipo, ts: Date.now(), borrado: true } : p));
}
export const paresVivos = (pares) => pares.filter((p) => !p.borrado);

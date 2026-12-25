// Dictar una posición por voz (Daniel, 21/12/2026). Sin pantalla: entender lo oído como piezas que se ponen o se quitan, y las frases que puede oír el reconocedor.
// La pantalla está en bases.js (R.editor con «voz»), que es la de Colocar las piezas con el dictado encima.
// Se dice: «rey Eva uno», «dama César dos»; «negras» cambia de color; «peón»/«peones» dejan las casillas siguientes como peones; «torres Ana uno, Héctor uno» igual con
// cualquier pieza dicha en plural; «quita David cuatro» (o borra, elimina, saca, retira) vacía la casilla; «borrar» solo quita la última pieza puesta; «leer posición»;
// «listo» (y muchas otras) termina. Las columnas, siempre con su nombre: Ana, Bela, César, David, Eva, Félix, Gustavo, Héctor.
(function (root) {
  'use strict';
  const llano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const COLS = { ana: 'a', bela: 'b', vela: 'b', bella: 'b', cesar: 'c', david: 'd', eva: 'e', felix: 'f', feliz: 'f', gustavo: 'g', hector: 'h' };
  const NUMS = { uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8 };
  // [tipo, plural]. Un peón siempre se queda «pegado»: tras «peón» o «peones», las casillas que siguen son peones.
  const PIEZAS = {
    rey: ['k', 0], reyes: ['k', 1], dama: ['q', 0], damas: ['q', 1], reina: ['q', 0], reinas: ['q', 1], torre: ['r', 0], torres: ['r', 1],
    alfil: ['b', 0], alfiles: ['b', 1], caballo: ['n', 0], caballos: ['n', 1], peon: ['p', 1], peones: ['p', 1],
  };
  const COLORES = { blancas: 'w', blanca: 'w', blancos: 'w', blanco: 'w', negras: 'b', negra: 'b', negros: 'b', negro: 'b' };
  const QUITAR = ['quita', 'quitar', 'quitale', 'quite', 'borra', 'borrar', 'borrale', 'elimina', 'eliminar', 'saca', 'sacar', 'retira', 'retirar'];
  const LEER = ['leer', 'lee', 'leeme', 'repasa', 'repasar'];
  // Palabras para terminar. «ya está» son dos palabras: se mira aparte.
  const FIN = ['listo', 'lista', 'terminado', 'terminada', 'terminar', 'termina', 'termine', 'finalizado', 'finalizada', 'finalizar', 'finaliza', 'fin',
    'completado', 'completada', 'completar', 'hecho', 'hecha', 'acabado', 'acabada', 'acabar', 'aceptar', 'acepto'];
  const FIN_DICHAS = ['listo', 'terminado', 'terminar', 'finalizado', 'finalizar', 'fin', 'completado', 'hecho', 'acabado', 'aceptar', 'ya está', 'posición lista', 'posición completada'];

  /**
   * Lo oído, en acciones, en orden. estado = { color: 'w'|'b', pieza: tipo|null, pegada: bool } (se modifica: es lo que queda para la frase siguiente).
   * Acciones: { poner, color, tipo, casilla } · { quitar, casilla } · { deshacer } · { cambio: color } · { leer } · { fin } · { falta: casilla } (casilla sin pieza).
   * otras: cuántas palabras no se han entendido.
   */
  function entender(texto, estado) {
    const ws = llano(texto).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean);
    const acc = []; let otras = 0, quitando = false, piezaAqui = false;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (w === 'ya' && ws[i + 1] === 'esta') { acc.push({ fin: true }); break; }
      if (FIN.includes(w)) { acc.push({ fin: true }); break; }
      if (LEER.includes(w)) { acc.push({ leer: true }); continue; }
      if (QUITAR.includes(w)) { quitando = true; continue; }
      if (PIEZAS[w]) { estado.pieza = PIEZAS[w][0]; estado.pegada = !!PIEZAS[w][1]; estado.colorPieza = null; piezaAqui = true; continue; }
      if (COLORES[w]) {
        // Justo detrás de una pieza es su color, solo para ella (y para las que siguen si es «peones negros»): «dama negra César siete». Suelto, cambia el color de lo que sigue («negras»).
        if (piezaAqui && estado.colorPieza == null) { estado.colorPieza = COLORES[w]; continue; }
        estado.color = COLORES[w]; estado.pieza = null; estado.pegada = false; estado.colorPieza = null; piezaAqui = false;
        acc.push({ cambio: estado.color }); continue;
      }
      if (COLS[w] && NUMS[ws[i + 1]]) {
        const c = COLS[w] + NUMS[ws[i + 1]]; i++;
        if (quitando) { acc.push({ quitar: true, casilla: c }); quitando = false; continue; }
        if (estado.pieza) {
          acc.push({ poner: true, color: estado.colorPieza || estado.color, tipo: estado.pieza, casilla: c });
          piezaAqui = false;
          if (!estado.pegada) { estado.pieza = null; estado.colorPieza = null; }
        } else acc.push({ falta: c });
        continue;
      }
      if (['posicion', 'seguimos', 'sigo', 'seguir', 'con', 'las', 'los', 'la', 'el', 'en', 'y', 'de', 'pon', 'poner', 'ponme', 'coloca', 'colocar', 'un', 'una', 'otro', 'otra', 'esta'].includes(w)) continue;
      otras++;
    }
    if (quitando) acc.push({ deshacer: true });
    return { acciones: acc, otras };
  }

  /** Las frases que puede oír el reconocedor (con tildes, como las conoce). relleno: palabras corrientes para lo que no es dictado. */
  function gramatica(relleno) {
    const cols = ['ana', 'bela', 'césar', 'david', 'eva', 'félix', 'gustavo', 'héctor'], nums = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'];
    const piezas = ['rey', 'dama', 'torre', 'alfil', 'caballo', 'peón'], plurales = ['torres', 'alfiles', 'caballos', 'peones', 'damas'];
    const colorDe = { rey: ['blanco', 'negro'], dama: ['blanca', 'negra'], torre: ['blanca', 'negra'], alfil: ['blanco', 'negro'], caballo: ['blanco', 'negro'], peón: ['blanco', 'negro'] };
    const fr = new Set(); let k = 0; const otro = (l) => l[(k++) % l.length];
    for (const c of cols) for (const n of nums) {
      fr.add(c + ' ' + n);
      for (const p of piezas) { fr.add(p + ' ' + c + ' ' + n); for (const col of colorDe[p]) fr.add(p + ' ' + col + ' ' + c + ' ' + n); }
      for (const p of plurales) fr.add(p + ' ' + c + ' ' + n + ' ' + otro(cols) + ' ' + otro(nums));
      for (const q of ['quita', 'borra', 'elimina', 'saca', 'retira']) fr.add(q + ' ' + c + ' ' + n);
      fr.add(c + ' ' + n + ' ' + otro(cols) + ' ' + otro(nums));
      fr.add(c + ' ' + n + ' ' + otro(piezas) + ' ' + otro(cols) + ' ' + otro(nums));
    }
    for (const p of piezas.concat(plurales)) fr.add(p);
    const ordenes = ['blancas', 'negras', 'seguimos con las blancas', 'seguimos con las negras', 'borrar', 'borra', 'leer posición', 'lee la posición', 'leer'].concat(FIN_DICHAS);
    const rep = []; for (let v = 0; v < 10; v++) rep.push(...ordenes);
    return Array.from(fr).concat(rep, relleno || []);
  }
  /** Las palabras que usa este dictado (sin tildes): para quitarlas del relleno. */
  function palabras() {
    return new Set([].concat(Object.keys(COLS), Object.keys(NUMS), Object.keys(PIEZAS), Object.keys(COLORES), QUITAR, LEER, FIN, ['ya', 'esta', 'posicion', 'seguimos', 'con', 'las']));
  }

  const PosVoz = { entender, gramatica, palabras, llano, FIN_DICHAS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = PosVoz; return; }
  root.PosVoz = PosVoz;

  // ---------- La pantalla ----------
  // ed: lo que presta la pantalla de Colocar las piezas (bases.js): E (mapa, turno, sinEnroque, paso), tab, paleta, pintar, pega, fenDe, cabe, ENROQUES, pasos, pasoPuesto, nombreEd,
  // cargar, abrir(fen, orient) y sinMano (si es true, tocar una casilla solo la lee).
  const HECHA = 'dc.posVozVista';
  PosVoz.abrir = function (ed) {
    const A = root.App, N = A.N, el = A.el, aj = A.aj, E = ed.E, Voz = root.Voz || null, D = root.Dictado;
    let relojLatido = null, oidoEn = 0;
    let vivo = true, modo = false, preparando = false, turno = 0, vela = null, fila = Promise.resolve(), fallos = 0, dictadoAlgo = Object.keys(E.mapa).length > 0;
    // Lo que se va diciendo: color en curso y pieza «pegada» (tras «peones»). Lo puesto, para «borrar».
    const est = E.vozEstado || (E.vozEstado = { color: 'w', pieza: null, pegada: false });
    const hechas = E.vozHechas || (E.vozHechas = []);
    const estado = el('p', { class: 'escEstado', id: 'pvEstado', tabindex: '-1', text: '' });
    const oido = el('p', { class: 'nota dicOido', 'aria-hidden': 'true' });
    estado.style.alignSelf = 'stretch'; oido.style.alignSelf = 'stretch';
    const bMicro = el('button', { type: 'button', class: 'destacado abrir', id: 'pvMicro', onclick: alternar });
    const bLista = el('button', { type: 'button', class: 'destacado abrir', id: 'pvLista', text: 'Posición lista', onclick: () => final() });
    const bMano = el('button', { type: 'button', id: 'pvMano', onclick: () => { ed.sinMano = !ed.sinMano; ponerMano(); A.decir(ed.sinMano ? 'Piezas a mano ocultas.' : 'Piezas a mano debajo del tablero. Elige una y toca las casillas.', { ya: true }); } });
    function ponerMano() { ed.paleta.hidden = ed.sinMano; bMano.textContent = ed.sinMano ? 'Añadir piezas a mano' : 'Ocultar las piezas a mano'; }

    // Diario, como en el dictado de partidas: solo sale del teléfono si se comparte a mano.
    // Se guarda mientras la aplicación siga abierta, aunque se salga de la pantalla y se vuelva (Daniel, 21/12/2026: el informe salía vacío).
    const diario = (() => { try { return JSON.parse(sessionStorage.getItem('dc.posDiario') || '[]'); } catch (e) { return []; } })();
    const apunta = (t) => {
      diario.push(new Date().toLocaleTimeString('es') + ' ' + t); if (diario.length > 600) diario.splice(0, diario.length - 600);
      try { sessionStorage.setItem('dc.posDiario', JSON.stringify(diario)); } catch (e) { /* sin sitio */ }
    };
    async function compartirInforme() {
      const t = 'Informe del dictado de posiciones de Ajedrez en vivo (beta)\n' + new Date().toLocaleString('es') + '\n' + navigator.userAgent + '\nPosición: ' + ed.fenDe() + '\n' + diario.join('\n');
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); A.decir('Informe copiado. Pégalo en un mensaje.', { ya: true }); } catch (e) { A.ventana('Informe del dictado', [el('p', { class: 'nota', text: 'Copia este texto y envíalo.' }), el('textarea', { text: t, readonly: '' })]); }
    }

    let ultimoAviso = '', ultimoAvisoEn = 0;
    function decir(t) { apunta('dice: ' + t); estado.textContent = t; ultimoAviso = t; ultimoAvisoEn = performance.now(); A.decir(t, { ya: true, espera: 60 }); }
    const cas = (c) => N.casilla(c, true);   // Al dictar, siempre en lenguaje fonético.
    const nombre = (cod) => ed.nombreEd(cod);
    const colorDicho = (c) => c === 'w' ? 'blancas' : 'negras';
    const conArticulo = (cod) => (/[qr]/.test(cod[1]) ? 'la ' : 'el ') + nombre(cod).toLowerCase();

    // ----- Poner y quitar -----
    /** Hace lo entendido y devuelve lo que hay que decir. */
    function hacer(acciones) {
      const dichos = []; let ultimaPuesta = '', cambio = false, fin = false, leer = false;
      for (const a of acciones) {
        if (a.cambio) { dichos.push('Seguimos con las ' + colorDicho(a.cambio) + '.'); ultimaPuesta = ''; cambio = true; continue; }
        if (a.fin) { fin = true; continue; }
        if (a.leer) { leer = true; continue; }
        if (a.falta) { dichos.push('¿Qué pieza va en ' + cas(a.falta) + '? Di la pieza y la casilla.'); continue; }
        if (a.deshacer) {
          const h = hechas.pop();
          if (!h) { dichos.push('No hay nada que borrar.'); continue; }
          if (h.antes) E.mapa[h.c] = h.antes; else delete E.mapa[h.c];
          if (h.rey) E.mapa[h.rey] = h.ahora;
          dichos.push(h.ahora ? 'Borrado. Fuera ' + conArticulo(h.ahora) + ' de ' + cas(h.c) + '.' + (h.antes ? ' Vuelve ' + conArticulo(h.antes) + '.' : '') + (h.rey ? ' El rey vuelve a ' + cas(h.rey) + '.' : '')
            : 'Borrado. Vuelve ' + conArticulo(h.antes) + ' a ' + cas(h.c) + '.');
          ultimaPuesta = ''; continue;
        }
        if (a.quitar) {
          const antes = E.mapa[a.casilla];
          if (!antes) { dichos.push(cas(a.casilla) + ' ya estaba vacía.'); continue; }
          delete E.mapa[a.casilla]; hechas.push({ c: a.casilla, antes, ahora: '' });
          dichos.push('Fuera ' + conArticulo(antes) + ' de ' + cas(a.casilla) + '.'); ultimaPuesta = ''; continue;
        }
        if (a.poner) {
          const cod = a.color + a.tipo, c = a.casilla, antes = E.mapa[c] || '';
          if (a.tipo === 'p' && (c[1] === '1' || c[1] === '8')) { dichos.push('Un peón no puede ir a ' + cas(c) + ': ni en la fila uno ni en la ocho.'); continue; }
          if (antes === cod) { dichos.push(nombre(cod) + ' ya estaba en ' + cas(c) + '.'); continue; }
          // Solo hay un rey de cada color: si ya estaba en otra casilla, se mueve.
          let rey = '';
          if (a.tipo === 'k') for (const x in E.mapa) if (x !== c && E.mapa[x] === cod) { rey = x; delete E.mapa[x]; }
          E.mapa[c] = cod; hechas.push({ c, antes, ahora: cod, rey }); dictadoAlgo = true;
          if (antes) dichos.push(nombre(cod) + ' en lugar de ' + conArticulo(antes) + ', ' + cas(c) + '.');
          else dichos.push((ultimaPuesta === cod ? '' : nombre(cod) + ', ') + cas(c) + '.');
          if (rey) dichos.push('Quitado de ' + cas(rey) + '.');
          ultimaPuesta = cod;
        }
      }
      if (hechas.length > 200) hechas.splice(0, hechas.length - 200);
      return { dichos, fin, leer, cambio };
    }

    // ----- Micrófono (como en el dictado de partidas: se abre una vez y queda abierto, aunque se detenga, hasta salir de la pantalla) -----
    const relleno = (() => {
      if (!D) return [];
      const mias = PosVoz.palabras(), sones = Array.from(mias).map(D.suena);
      return D.rellenoDe('es', 'fonetico').filter((w) => !mias.has(llano(w)) && !sones.includes(D.suena(w)));
    })();
    const rellenoSet = new Set(relleno.map(llano));
    const frases = gramatica(relleno);
    function pintarMicro() {
      bMicro.textContent = preparando ? 'Preparando el dictado. Pulsa para cancelar' : modo ? 'Detener el dictado' : dictadoAlgo ? 'Seguir dictando' : 'Empezar a dictar';
      bMicro.classList.toggle('activo', modo);
    }
    async function pedirVela() { try { if (navigator.wakeLock && !vela && document.visibilityState === 'visible') { vela = await navigator.wakeLock.request('screen'); vela.addEventListener('release', () => { vela = null; }); } } catch (e) { vela = null; } }
    function soltarVela() { if (vela) { try { vela.release(); } catch (e) { /* nada */ } vela = null; } }
    const duraDecir = (t) => 500 + String(t || '').length * 70;
    const sones = (t) => llano(t).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean).map((w) => ({ 1: 'uno', 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho' }[w] || w));
    /** ¿Lo oído es el lector repitiendo lo último que dijo la aplicación? (sin auriculares el micrófono lo oye) */
    function esEco(ws) {
      if (!ultimoAviso || performance.now() - ultimoAvisoEn > duraDecir(ultimoAviso) + 1500) return false;
      const dichas = sones(ultimoAviso); return ws.length > 0 && ws.every((w) => dichas.includes(w));
    }
    function frase(texto, datos) {
      oidoEn = performance.now();
      if (!modo || preparando || !vivo) { apunta('frase con el dictado detenido, no cuenta: «' + texto + '»'); return; }
      const ws = (datos || []).filter((p) => p.word !== '[unk]');
      if (!ws.length) { apunta('solo ruido'); return; }
      const palabrasOidas = ws.map((p) => p.word), t = palabrasOidas.join(' ');
      const raras = palabrasOidas.filter((w) => rellenoSet.has(llano(w))).length;
      oido.textContent = 'Oído: ' + t;
      if (esEco(sones(t))) { apunta('eco del lector, no cuenta: «' + t + '»'); return; }
      const minima = Math.min.apply(null, ws.map((p) => p.conf == null ? 1 : p.conf));
      const copia = Object.assign({}, est), r = entender(t, copia);
      if (raras >= 2 || (raras && !r.acciones.length)) { apunta('no es dictado, no cuenta: «' + t + '»'); return; }
      if (!r.acciones.length) {
        apunta('no entendido: «' + t + '» (' + minima.toFixed(2) + ')'); fallos++;
        decir('No te he entendido.' + (fallos >= 2 ? ' Di la pieza y la casilla, con el nombre de la columna. Por ejemplo: rey Eva uno.' : '')); return;
      }
      // Quitar, borrar y terminar solo si se han oído con seguridad.
      const delicada = r.acciones.some((a) => a.quitar || a.deshacer || a.fin);
      // Terminar («listo», «hecho», «ya está»…): dicho solo, basta con menos seguridad (Daniel, 21/12/2026: «listo» se rechazó dos veces con 0,61 y 0,64);
      // si se abre la ventana sin querer, se cierra y se sigue. Mezclado con otras palabras, se pide más.
      const finSolo = r.acciones.length === 1 && r.acciones[0].fin && ws.length <= 3;
      if (delicada && minima < (finSolo ? 0.4 : r.acciones.some((a) => a.fin) ? 0.75 : 0.6)) { apunta('orden poco segura, no se cumple: «' + t + '» (' + minima.toFixed(2) + ')'); decir('No lo he oído bien. Repítelo, por favor.'); return; }
      Object.assign(est, copia); fallos = 0;
      apunta('oído: «' + t + '» (' + minima.toFixed(2) + ')');
      const h = hacer(r.acciones);
      ed.pintar();
      if (h.dichos.some((x) => !/^¿|ya estaba|no puede|No hay/.test(x)) && A.vibrar) A.vibrar();
      if (h.fin) { if (h.dichos.length) decir(h.dichos.join(' ')); final(); return; }
      let dicho = h.dichos.join(' ');
      if (h.leer) dicho = (dicho ? dicho + ' ' : '') + (Object.keys(E.mapa).length ? N.describirPosicion(ed.fenDe(), true) : 'El tablero está vacío.');
      if (dicho) decir(dicho);
    }
    function alFinal(texto, datos) { fila = fila.then(() => frase(texto, datos)).catch((e) => apunta('error al atender una frase: ' + ((e && e.message) || e))); }
    function apagar(aviso, cerrar) {
      const estaba = modo; turno++; modo = false; preparando = false; clearInterval(relojLatido); relojLatido = null;
      if (Voz) { if (cerrar) Voz.cerrarMicro(); else Voz.dejarDeEscuchar(); }
      soltarVela(); pintarMicro();
      if (estaba) { apunta('dictado detenido' + (aviso ? ': ' + aviso : '')); if (A.vibrar) A.vibrar(); }
      if (aviso) setTimeout(() => { if (vivo) decir(aviso); }, 350);
    }
    async function encender(callado) {
      if (!Voz || !Voz.disponible()) { decir('Este teléfono no deja usar el dictado por voz desde la aplicación. Puedes añadir las piezas a mano.'); return; }
      const mio = ++turno; modo = true; preparando = true; pintarMicro(); pedirVela(); if (A.vibrar) A.vibrar();
      apunta('se pulsa dictar'); if (!callado) estado.textContent = 'Preparando el dictado…';
      let descarga = false, cuarto = 0;
      const progreso = (hecho, total) => {
        if (mio !== turno) return;
        if (!descarga) { descarga = true; decir('Descargando el reconocedor de voz, unos 40 megas. Solo se descarga la primera vez.'); }
        const pc = total ? Math.min(100, Math.round(100 * hecho / total)) : 0;
        estado.textContent = 'Descargando el reconocedor de voz: ' + (total ? pc + ' por ciento' : Math.round(hecho / 1048576) + ' megas');
        if (total && pc >= cuarto + 25 && pc < 100) { cuarto = Math.floor(pc / 25) * 25; A.decir(cuarto + ' por ciento.'); }
      };
      const yaAbierto = !!(Voz.microAbierto && Voz.microAbierto()), pMicro = yaAbierto ? Promise.resolve(Voz.datosMicro()) : Voz.abrirMicro(), pMotor = Voz.preparar('es', progreso);
      pMicro.catch(() => {}); pMotor.catch(() => {});
      let info;
      apunta((yaAbierto ? 'el micrófono seguía abierto' : 'se abre el micrófono') + (Voz.comoEsta ? ' (' + Voz.comoEsta() + ')' : ''));
      try { info = await pMicro; apunta('micrófono: ' + info.frecuencia + ' Hz, ' + info.via + ', sonido ' + info.estado); }
      catch (e) {
        if (mio !== turno) return;
        const n = (e && e.name) || ''; apunta('no se abre el micrófono: ' + n);
        apagar(n === 'NotAllowedError' || n === 'SecurityError' ? 'El teléfono no deja usar el micrófono. Dale permiso al micrófono para esta aplicación en los ajustes del teléfono y vuelve a pulsar.' : 'No se ha podido abrir el micrófono. Si otra aplicación lo está usando, ciérrala y vuelve a pulsar.', true);
        return;
      }
      try { await pMotor; try { localStorage.setItem('dc.vozLista', '1'); } catch (e) { /* sin sitio */ } }
      catch (e) {
        if (mio !== turno) return;
        apunta('no se prepara el reconocedor: ' + ((e && e.message) || e));
        apagar(navigator.onLine === false ? 'La primera vez hace falta conexión para descargar el reconocedor de voz. Conéctate y vuelve a pulsar.' : 'No se ha podido preparar el reconocedor de voz. Vuelve a pulsar para probar otra vez.', true);
        return;
      }
      if (mio !== turno || !modo) return;
      if (info.estado !== 'running') { apagar('Pulsa otra vez para empezar.', true); return; }
      try { Voz.escuchar(frases, { alFinal, alParcial: () => {}, alCorte: (que) => { if (mio === turno) { apunta('corte: ' + que); apagar('El dictado se ha detenido. Pulsa Seguir dictando.', true); } }, alError: (que) => apunta('error del reconocedor: ' + que) }); }
      catch (e) { apunta('no arranca la escucha: ' + ((e && e.message) || e)); apagar('No se ha podido poner en marcha el dictado. Vuelve a pulsar.', true); return; }
      preparando = false; pintarMicro(); fallos = 0; apunta('dictado en marcha; color ' + colorDicho(est.color) + (est.pieza ? ', pieza en curso ' + est.pieza : ''));
      // Para el informe, y por si el micrófono que seguía abierto ya no da sonido: a los 4 segundos se mira si llega algo; si no llega nada, se cierra del todo
      // para que al volver a pulsar se abra de nuevo. Después, cada 10 segundos sin frases, se apunta el nivel del micrófono.
      Voz.nivel(); oidoEn = performance.now(); let primera = true;
      relojLatido = setInterval(() => {
        if (mio !== turno) return;
        if (primera) { primera = false; const n = Voz.nivel(); apunta('a los 4 s: ' + n.trozos + ' trozos de sonido, nivel ' + n.pico.toFixed(3) + ', sonido ' + n.estado);
          if (!n.trozos) { apagar('El micrófono no responde. Pulsa Seguir dictando otra vez.', true); } return; }
        if (performance.now() - oidoEn > 9000) { const n = Voz.nivel(); apunta('sin frases en 10 s; nivel ' + n.pico.toFixed(3) + ', ' + n.trozos + ' trozos de sonido, sonido ' + n.estado); oidoEn = performance.now(); }
      }, 4000);
      if (!callado) decir(!Object.keys(E.mapa).length ? 'Dicta la posición. Empieza por las blancas.' : 'Dictado en marcha. Seguimos con las ' + colorDicho(est.color) + '.');
    }
    function alternar() {
      apunta('botón ' + (modo ? 'Detener el dictado' : 'Empezar o seguir dictando'));
      if (modo) { const era = preparando; apagar(era ? 'Dictado cancelado.' : 'Dictado detenido.'); return; }
      encender();
    }
    const alVolver = () => { if (document.visibilityState !== 'visible' && modo) { apagar('', true); estado.textContent = 'Dictado detenido. Pulsa Seguir dictando.'; } };
    document.addEventListener('visibilitychange', alVolver);
    try { if (Voz && Voz.disponible() && localStorage.getItem('dc.vozLista') === '1') Voz.preparar('es', null).catch(() => {}); } catch (e) { /* se cargará al pulsar */ }

    // ----- Posición lista: quién juega, enroques y captura al paso -----
    function final() {
      const siguia = modo && !preparando;
      if (modo) { turno++; modo = false; preparando = false; if (Voz) Voz.dejarDeEscuchar(); soltarVela(); pintarMicro(); }
      const cods = Object.values(E.mapa);
      for (const [cod, t] of [['wk', 'el rey blanco'], ['bk', 'el rey negro']]) if (!cods.includes(cod)) {
        decir('Falta ' + t + '. Díctalo y di listo otra vez.' + (siguia ? '' : ' Pulsa Seguir dictando.'));
        if (siguia) encender(true); return;
      }
      E.turno = E.turno === 'b' ? 'b' : 'w'; E.paso = '-';
      const nota = el('p', { class: 'error', role: 'status' });
      const bQuien = ['w', 'b'].map((c) => el('button', { type: 'button', onclick: () => { E.turno = c; E.paso = '-'; pintarV(); A.decir(c === 'w' ? 'Juegan las blancas.' : 'Juegan las negras.', { ya: true }); } }));
      const bEnr = ed.ENROQUES.map((e) => el('button', { type: 'button', onclick: () => { if (E.sinEnroque[e[0]]) delete E.sinEnroque[e[0]]; else E.sinEnroque[e[0]] = true; pintarV(); A.decir(E.sinEnroque[e[0]] ? 'Desactivado.' : 'Activado.', { ya: true }); } }));
      const cajaPaso = el('div', { class: 'columna' });
      function pintarV() {
        bQuien.forEach((b, i) => { const c = i ? 'b' : 'w', si = E.turno === c; b.textContent = (c === 'w' ? 'Juegan las blancas' : 'Juegan las negras'); b.setAttribute('aria-label', b.textContent + (si ? ', verificado' : '')); b.classList.toggle('activo', si); });
        ed.ENROQUES.forEach((e, i) => { bEnr[i].hidden = !ed.cabe(e); bEnr[i].textContent = A.conEstado(e[1] + ' posible', !E.sinEnroque[e[0]]); });
        const ps = ed.pasos(); cajaPaso.replaceChildren(...ps.map((c) => el('button', { type: 'button', text: A.conEstado('Se puede comer al paso en ' + c, E.paso === c), 'aria-label': A.conEstado('Se puede comer al paso en ' + cas(c), E.paso === c),
          onclick: () => { E.paso = E.paso === c ? '-' : c; pintarV(); A.decir(E.paso === c ? 'Activado.' : 'Desactivado.', { ya: true }); } })));
        ed.pintar();
      }
      pintarV();
      let aceptada = false;
      A.ventana('Posición lista', [
        el('p', { class: 'nota', text: '¿Quién juega? Elige también los enroques que todavía se pueden hacer y, si la hay, la captura al paso.' }),
        el('div', { class: 'columna', role: 'group', 'aria-label': 'Quién juega' }, bQuien),
        el('div', { class: 'columna' }, bEnr), cajaPaso, nota,
        el('button', { type: 'button', class: 'destacado', text: 'Aceptar', onclick: () => {
          const mal = ed.pega(); if (mal) { nota.textContent = mal; A.decir(mal, { ya: true }); return; }
          aceptada = true; const fen = ed.fenDe({ paso: E.paso && E.paso !== '-' && ed.pasos().includes(E.paso) ? E.paso : '-' });
          apunta('posición lista: ' + fen); A.cerrarVentana(); ed.abrir(fen, E.turno);
        } }),
      ], () => { if (!aceptada && vivo) { decir('Sigues en el dictado de la posición.'); if (siguia) encender(true); } });
    }

    // Piezas (V85): mientras la ventana está abierta no se escucha, para que lo que lee el lector no se tome como dictado; al cerrarla, sigue.
    A.btnPiezas.onclick = () => {
      if (!Object.keys(E.mapa).length) { decir('El tablero está vacío.'); return; }
      const siguia = modo && !preparando; if (modo) apagar('');
      A.verPiezas(ed.fenDe(), () => { if (vivo && siguia) encender(true); });
    };

    // Buscar en mis bases (V95): lo mismo, mientras hay una ventana abierta no se escucha. No se pregunta quién juega (Daniel, 25/12/2026): si uno de los reyes está en jaque, ya se sabe;
    // si no, se busca la posición juegue quien juegue.
    A.Bases.menuDeTablero(() => {
      if (!Object.keys(E.mapa).length) { decir('El tablero está vacío.'); return null; }
      const era = E.turno, mal = ['w', 'b'].map((c) => { E.turno = c; return ed.pega(); }); E.turno = era;
      if (mal[0] && mal[1]) { decir(mal[0]); return null; }
      const p = ed.fenDe().split(' '); p[1] = mal[0] ? 'b' : mal[1] ? 'w' : 'x'; return { fen: p.join(' ') };
    }, () => { const siguia = modo && !preparando; if (modo) apagar(''); return () => { if (vivo && siguia) encender(true); }; });

    // ----- Cómo funciona -----
    function ayuda() {
      const p = (t) => el('p', { text: t }), h = (t) => el('h3', { text: t });
      try { localStorage.setItem(HECHA, '1'); } catch (e) { /* sin sitio */ }
      A.ventana('Cómo funciona el dictado de posiciones', [
        p('Función en fase beta: está en pruebas y puede fallar.'),
        h('Empezar'), p('Pulsa Empezar a dictar. La aplicación dice: dicta la posición, empieza por las blancas. Todo lo que digas es de las blancas hasta que digas negras.'),
        h('Cómo se dice una pieza'), p('La pieza y la casilla, con el nombre de la columna: rey Eva uno, dama David uno, caballo Gustavo uno. Las columnas son Ana, Bela, César, David, Eva, Félix, Gustavo y Héctor.'),
        p('Cada pieza se confirma con su color: rey blanco, Eva uno.'),
        h('Cambiar de color'), p('Di negras y la aplicación contesta: seguimos con las negras. Para volver, di blancas. También puedes decir el color detrás de la pieza solo para esa pieza: torre negra Ana ocho.'),
        h('Peones y piezas repetidas'), p('Después de decir peón o peones, cada casilla que digas es un peón, hasta que nombres otra pieza o cambies de color: peones Ana dos, Bela dos, César dos. Lo mismo con torres, alfiles y caballos dichos en plural: torres Ana uno, Héctor uno.'),
        p('Una casilla sin pieza delante, si no hay ninguna pieza en curso, hace que la aplicación pregunte qué pieza va ahí.'),
        h('Corregir'), p('Si dices otra pieza en una casilla ocupada, la nueva sustituye a la que había. Para vaciar una casilla di quita, borra o elimina y la casilla: quita David cuatro. Borrar, sola, deshace la última pieza puesta.'),
        p('Si dices el rey en otra casilla, se mueve allí: solo hay un rey de cada color.'),
        h('Revisar'), p('Di leer posición para oír dónde está cada pieza. Puedes tocar las casillas del tablero para oír qué hay en cada una.'),
        h('Terminar'), p('Di listo, terminado, finalizado, fin, completado, hecho, ya está o posición lista, o pulsa el botón Posición lista. Se abre una ventana para elegir quién juega (las blancas, si no cambias nada), los enroques que se pueden hacer y, si la hay, la captura al paso. Al aceptar, la posición queda en el tablero de análisis, con el bando que juega abajo.'),
        h('Detener'), p('Detener el dictado deja de escuchar, pero el micrófono sigue preparado: al seguir, el teléfono no vuelve a pedir permiso. Al salir de esta pantalla, el micrófono se cierra.'),
        h('A mano'), p('Añadir piezas a mano muestra las piezas debajo del tablero: eliges una y la pones tocando casillas, como en Colocar las piezas.'),
      ]);
    }

    // ----- Las dos pantallas -----
    const zona = el('div', { class: 'escaner dictado' });
    function portada() {
      zona.replaceChildren(
        el('p', { class: 'nota', text: 'Función en fase beta: está en pruebas y puede fallar.' }),
        el('p', { text: 'Di dónde está cada pieza y la aplicación monta la posición. Las columnas se dicen con su nombre: «rey Eva uno», «peones Ana dos, Bela dos».' }),
        el('div', { class: 'columna' },
          el('button', { type: 'button', class: 'destacado', id: 'pvEmpezar', text: 'Empezar a dictar', onclick: () => { pantalla(); bMicro.focus({ preventScroll: true }); encender(); } }),
          el('button', { type: 'button', id: 'pvAyuda', text: 'Infórmate de cómo funciona el dictado', onclick: ayuda })));
    }
    function pantalla() {
      zona.replaceChildren(el('section', { class: 'editor', 'aria-label': 'Dictar una posición' }, estado, ed.tab, ed.paleta, bMicro, oido, bLista,
        el('div', { class: 'columna' },
          el('button', { type: 'button', text: 'Leer la posición', onclick: () => decir(Object.keys(E.mapa).length ? N.describirPosicion(ed.fenDe(), true) : 'El tablero está vacío.') }),
          el('button', { type: 'button', text: 'Borrar la última pieza', onclick: () => { const h = hacer([{ deshacer: true }]); ed.pintar(); decir(h.dichos.join(' ')); } }),
          bMano,
          el('button', { type: 'button', text: 'Vaciar el tablero', onclick: async () => { if (!Object.keys(E.mapa).length) { decir('El tablero ya está vacío.'); return; } if (A.confirmar && !(await A.confirmar('¿Vaciar el tablero?', 'Se quitan todas las piezas dictadas.', 'Vaciar'))) return; ed.cargar({}); hechas.length = 0; Object.assign(est, { color: 'w', pieza: null, pegada: false, colorPieza: null }); dictadoAlgo = false; pintarMicro(); decir('Tablero vacío. Empieza otra vez por las blancas.'); } }),
          el('button', { type: 'button', text: 'Cómo funciona el dictado', onclick: ayuda }))));
      ed.pintar(); pintarMicro(); ponerMano();
    }
    ed.sinMano = true;
    if (dictadoAlgo) pantalla(); else portada();
    let primeraVez = true; try { primeraVez = localStorage.getItem(HECHA) !== '1'; } catch (e) { /* como si lo fuera */ }
    A.poner(zona);
    if (primeraVez && !dictadoAlgo) setTimeout(() => { if (vivo) ayuda(); }, 400);
    apunta('--- pantalla de dictado de posiciones; reconocedor propio: ' + (Voz && Voz.disponible() ? 'sí' : 'no'));
    return function salir() {
      vivo = false; turno++; modo = false; soltarVela(); clearInterval(relojLatido); apunta('se sale de la pantalla');
      document.removeEventListener('visibilitychange', alVolver);
      if (Voz) Voz.soltar();
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);

// Dictar una partida por voz: se dicen las jugadas, en lenguaje fonético («caballo Félix tres») o normal («caballo efe tres», «Cf3»), y la aplicación las apunta.
// Dos partes. Arriba, sin pantalla (se prueba aparte): entender un texto como jugadas legales de una posición. Abajo, la pantalla.
// Cada idioma es una tabla de palabras (IDIOMAS): para añadir otro basta con otra tabla; lo demás no cambia. Solo se carga al entrar en esta pantalla.
(function (root) {
  'use strict';
  const N = root.Nucleo || (root.App && root.App.N) || require('./nucleo.js');

  // ---------- Idiomas ----------
  // Todo en minúsculas y sin tildes. columnas: los nombres del alfabeto fonético y los de las letras. letras: inicial de cada pieza al escribir («Cf3»).
  const IDIOMAS = {
    es: {
      voz: 'es-ES',
      piezas: { rey: 'k', dama: 'q', reina: 'q', torre: 'r', alfil: 'b', caballo: 'n', peon: 'p', damas: 'q', torres: 'r', alfiles: 'b', caballos: 'n', peones: 'p' },
      letras: { r: 'k', d: 'q', t: 'r', a: 'b', c: 'n', k: 'k', q: 'q', n: 'n' },
      columnas: { ana: 'a', bela: 'b', vela: 'b', bella: 'b', cesar: 'c', david: 'd', eva: 'e', felix: 'f', feliz: 'f', gustavo: 'g', hector: 'h', be: 'b', ce: 'c', efe: 'f', ge: 'g', hache: 'h' },
      // Letras sueltas que además son palabras corrientes: solo cuentan como columna si detrás viene un número («a cuatro», «de cinco»).
      dudosas: { a: 'a', de: 'd', e: 'e' },
      numeros: { uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 },
      por: ['por', 'captura', 'toma', 'come', 'x'],
      enroque: ['enroque', 'enroca', 'enrocar', 'enroco', 'roque'], corto: ['corto', 'corta'], largo: ['largo', 'larga'],
      corona: ['corona', 'coronando', 'promociona', 'promocion', 'igual'],
      sobran: ['jaque', 'mate', 'mas', 'la', 'el', 'al', 'del', 'en', 'columna', 'fila', 'paso', 'y', 'con', 'juega', 'jugada', 'blancas', 'negras', 'numero', 'casilla', 'curso', 'dictar', 'dictando', 'dictado', 'boton', 'escuchando', 'pulsa', 'para', 'parar', 'volver', 'vuelve'],
      // «de la» justo delante de un número no existe al decir una jugada (sería «de la fila dos»): es «Bela» mal oído («de la cinco» = «Bela cinco»).
      juntar: [[/\bde\s+la\s+(?=(?:uno|dos|tres|cuatro|cinco|seis|siete|ocho|[1-8])\b)/g, 'bela '], [/\b(al|el|a)\s+f(ilo|il|in|i)\b/g, 'alfil'], [/\b(en|el|un)\s+r+o(que|ck|c|k)\b/g, 'enroque'], [/\benrr+oque\b/g, 'enroque'], [/\bcaba\s+(yo|llo)\b/g, 'caballo'], [/\bpe\s+on\b/g, 'peon']],
      // «volver» no es una orden por sí sola: suena casi como «borrar» y el reconocedor las confunde. Solo cuenta «atrás» («volver atrás»).
      atras: ['atras'], borrar: ['borrar', 'borra', 'borrala'],
      // Para el reconocedor de voz de la aplicación (voz.js), con sus tildes: lo único que puede oír. Ver gramatica().
      voz: {
        fonetico: ['ana', 'bela', 'césar', 'david', 'eva', 'félix', 'gustavo', 'héctor'], normal: ['a', 'be', 'ce', 'de', 'e', 'efe', 'ge', 'hache'],
        numeros: ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'], piezas: ['rey', 'dama', 'torre', 'alfil', 'caballo', 'peón'], coronan: ['dama', 'torre', 'alfil', 'caballo'],
        por: 'por', de: 'de', a: 'a', fila: 'de la fila', columna: 'de la columna', enroque: 'enroque', corto: 'corto', largo: 'largo', corona: 'corona', jaque: 'jaque', mate: 'jaque mate', paso: 'al paso',
        // Los números de jugada que alguien puede leer de la planilla («doce, caballo Félix tres»). No son parte de la jugada: se oyen y se dejan pasar.
        cuentas: ['nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro',
          'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa', 'cien', 'ciento'],
        y: 'y',
        // Las órdenes, solas o en su forma larga, que se reconoce mejor que una palabra suelta.
        ordenes: ['atrás', 'volver atrás', 'borrar', 'borrar jugada', 'borrar la jugada'],
        // Palabras corrientes que NO son de ajedrez. Están para que lo que no es dictado (una conversación, un comentario, el número que dice el lector) tenga adónde ir:
        // sin ellas, el reconocedor encaja cualquier cosa que oiga en palabras de ajedrez y apunta jugadas que nadie ha dicho. Una frase con dos o más de estas no cuenta.
        relleno: (''
          + 'que no lo un una unos unas los las es y en se con para su sus mi mis tu tus me te le les nos os si sí pero porque como cómo cuando cuándo donde dónde quien quién cual '
          + 'cuál cuanto cuánto qué muy más menos mucho mucha muchos muchas poco poca pocos pocas todo toda todos todas nada algo alguien nadie alguno alguna algunos ninguno ninguna '
          + 'otro otra otros otras mismo misma este esta estos estas ese esos esas aquel aquella esto eso aquello yo tú él nosotros vosotros ellos ellas usted ustedes mío mía tuyo '
          + 'tuya suyo nuestro nuestra ser soy eres somos sois son fui fue fuimos fueron sido siendo estar estoy estás está estamos están estaba estaban estuve estuvo estado haber he '
          + 'has ha hemos han había habían hay hubo habrá tener tengo tienes tiene tenemos tienen tenía tenían tuve tuvo tendrá hacer hago haces hace hacemos hacen hice hizo hicieron '
          + 'haciendo hecho haré poder puedo puedes puede podemos pueden podía pudo podría decir digo dices dice decimos dicen dije dijo dijeron diciendo dicho ir voy vas va vamos van '
          + 'iba yendo ido iré ver veo ves vemos ven vi vio visto viendo dar doy das damos dan di dio dado saber sé sabes sabe sabemos saben sabía supe querer quiero quieres quiere '
          + 'queremos quieren quería quise quiso llegar llego llega llegamos llegan llegó pasar paso pasa pasamos pasan pasó pasado deber debo debes debe debemos deben poner pongo '
          + 'pones pone ponemos ponen puse puso puesto parecer parece parecen quedar quedo queda quedamos quedan quedó creer creo crees cree creemos creen hablar hablo hablas habla '
          + 'hablamos hablan hablando hablado llevar llevo lleva llevamos llevan dejar dejo dejas deja dejamos dejan déjame seguir sigo sigues sigue seguimos siguen encontrar '
          + 'encuentro encuentra llamar llamo llamas llama llaman llamando venir vengo vienes viene venimos vienen vino pensar pienso piensas piensa pensamos piensan pensando salir '
          + 'salgo sales sale salimos salen volver vuelvo vuelves volvemos vuelven tomar tomo tomas conocer conozco conoces conoce vivir vivo vives vive sentir siento sientes siente '
          + 'tratar mirar miro miras mira miramos miran contar cuento cuenta empezar empiezo empieza empezamos esperar espero esperas espera esperamos buscar busco busca entrar entro '
          + 'entra trabajar trabajo trabajas trabaja escribir escribo escribe perder pierdo pierde ganar gano gana jugar juego juegas jugamos juegan jugando jugado entender entiendo '
          + 'entiendes entiende pedir pido pide recibir recordar recuerdo terminar termino termina acabar acabo acaba comer comes comprar compro compra abrir abro abre cerrar cierro '
          + 'cierra leer leo lees lee oír oigo oyes oye escuchar escucho escucha necesitar necesito necesitas necesita gustar gusta gustan ayudar ayuda cambiar cambio cambia mover '
          + 'muevo mueves mueve movemos mueven probar pruebo prueba probando repetir repito repite hombre mujer niño niña chico chica gente persona personas amigo amiga amigos familia '
          + 'padre madre hijo hija hermano hermana abuelo abuela primo prima marido señor señora profesor alumno alumna médico jefe casa piso puerta ventana mesa silla cama cocina '
          + 'baño calle ciudad pueblo país mundo lugar sitio camino coche tren avión teléfono móvil ordenador pantalla libro papel carta bolígrafo dinero escuela colegio clase tienda '
          + 'mercado bar hospital iglesia tiempo día días noche tarde mañana hora horas minuto minutos segundo segundos semana mes meses año años hoy ayer ahora luego después antes '
          + 'siempre nunca todavía pronto lunes martes miércoles jueves viernes sábado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre '
          + 'agua comida pan leche café carne fruta cosa cosas vida muerte amor miedo problema problemas pregunta respuesta idea razón verdad mentira historia nombre palabra palabras '
          + 'número números parte punto forma manera caso ejemplo momento vez veces lado mano manos cabeza ojos cara cuerpo pie voz luz sol luna cielo mar tierra aire fuego frío calor '
          + 'lluvia bueno buena buenos buenas malo mala grande grandes pequeño pequeña nuevo nueva viejo vieja joven mejor peor primero primera último última próximo siguiente '
          + 'anterior fácil difícil posible imposible importante necesario seguro segura claro clara cierto verdadero falso libre lleno vacío rápido lento fuerte débil bonito feo alto '
          + 'bajo blanco blanca negro negra rojo verde azul solo sola juntos listo lista cansado contento triste igual distinto diferente aquí ahí allí acá cerca lejos dentro fuera '
          + 'arriba abajo delante detrás encima debajo entre hasta desde hacia sobre sin contra según durante mientras aunque también tampoco además entonces pues así casi solamente '
          + 'quizá quizás tal bastante demasiado tan tanto ya aún bien mal despacio deprisa vale venga perdón perdona gracias favor hola adiós ejem eh ah oh uy nueve diez once doce '
          + 'trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho '
          + 'veintinueve treinta cuarenta cincuenta sesenta setenta ochenta noventa cien ciento mil cero tercero cuarto quinto medio mitad doble blancas negras jugada jugadas partida '
          + 'partidas posición tablero pieza piezas peones caballos alfiles torres damas ajedrez apertura final finales tablas abandona abandonan ganan pierden empate reloj torneo '
          + 'ronda rival apunta apuntada dictado dictando parar pulsa botón micrófono auriculares ').trim().split(' '),
      },
    },
  };

  const llano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Cómo suena una palabra, más o menos: para reconocer «vela» o «bella» como «Bela» sin una lista de fallos. */
  function suena(w) {
    return llano(w).replace(/ch/g, '1').replace(/h/g, '').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/qu/g, 'k').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
      .replace(/[zx]/g, 's').replace(/y$/, 'i').replace(/(.)\1+/g, '$1');
  }
  function distancia(a, b) {
    const f = []; for (let j = 0; j <= b.length; j++) f[j] = j;
    for (let i = 1; i <= a.length; i++) { let ant = f[0]; f[0] = i; for (let j = 1; j <= b.length; j++) { const t = f[j]; f[j] = Math.min(f[j] + 1, f[j - 1] + 1, ant + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = t; } }
    return f[b.length];
  }

  /**
   * Las frases que puede oír el reconocedor de voz, para un idioma y una forma de decir las columnas ('fonetico', 'normal' o 'ambos').
   * No es una lista de palabras sueltas sino de frases con la forma de una jugada: el reconocedor aprende de ellas qué palabra puede seguir a cuál
   * (tras «enroque», «corto» o «largo»; tras una columna, un número), y así «Héctor cuatro» no se queda en «Héctor corto» ni «Félix tres» en «Félix atrás».
   */
  const vocabularios = new Map();
  /** Las palabras de ajedrez que puede oír el reconocedor en un idioma y una forma de decir las columnas. Lo demás que oiga es relleno. */
  function vocabulario(cod, modo) {
    const k = cod + '|' + modo; if (vocabularios.has(k)) return vocabularios.get(k);
    const V = (IDIOMAS[cod] || IDIOMAS.es).voz, s = new Set();
    const mete = (x) => { for (const w of [x].flat(3).join(' ').split(' ')) s.add(w); };
    mete(modo === 'normal' ? V.normal : modo === 'ambos' ? V.fonetico.concat(V.normal) : V.fonetico);
    mete([V.numeros, V.piezas, V.por, V.de, V.a, V.fila, V.columna, V.enroque, V.corto, V.largo, V.corona, V.jaque, V.mate, V.paso, V.ordenes, V.cuentas, V.y]);
    vocabularios.set(k, s); return s;
  }
  /**
   * El relleno que acompaña a las frases de ajedrez: palabras corrientes, menos las que suenan casi como una de ajedrez («detrás» se llevaría «atrás»; «los», «dos»; «ley», «rey»).
   * Con las columnas dichas como letras se quitan además las palabras muy cortas, que suenan como una letra («se», «te», «he», «que»).
   */
  function rellenoDe(cod, modo) {
    const V = (IDIOMAS[cod] || IDIOMAS.es).voz, suyas = vocabulario(cod, modo), sones = Array.from(suyas).map(suena), letras = modo === 'fonetico' ? [] : V.normal.map(suena), ordenes = Array.from(new Set(V.ordenes.join(' ').split(' '))).filter((w) => w.length > 3).map(suena), cuentas = V.cuentas.map(suena);
    return V.relleno.filter((w) => {
      if (suyas.has(w)) return false;
      const sw = suena(w);
      if (cuentas.some((k) => distancia(sw, k) <= 1)) return false;
      if (letras.some((k) => distancia(sw, k) <= 1)) return false;
      // Las órdenes se dicen solas, sin otra palabra que ayude a distinguirlas: con ellas se es más estricto.
      if (ordenes.some((k) => distancia(sw, k) <= 2)) return false;
      return !sones.some((k) => { const d = distancia(sw, k); return d === 0 || (d === 1 && sw.length >= 4 && k.length >= 4) || (k.length >= 5 && sw.endsWith(k)); });
    });
  }
  function gramatica(cod, modo) {
    const V = (IDIOMAS[cod] || IDIOMAS.es).voz, fr = new Set(), N8 = V.numeros;
    const cols = modo === 'normal' ? V.normal : modo === 'ambos' ? V.fonetico.concat(V.normal) : V.fonetico;
    let k = 0; const otro = (l) => l[(k++) % l.length];
    for (const c of cols) for (const n of N8) {
      fr.add(c + ' ' + n);
      for (const p of V.piezas) fr.add(p + ' ' + c + ' ' + n);
    }
    for (const c of cols) {
      for (const p of V.piezas) { fr.add(p + ' ' + V.por + ' ' + c + ' ' + otro(N8)); fr.add(p + ' ' + V.de + ' ' + c + ' ' + V.a + ' ' + otro(cols) + ' ' + otro(N8)); fr.add(p + ' ' + c + ' ' + otro(cols) + ' ' + otro(N8)); }
      for (const c2 of cols) if (c2 !== c) fr.add(c + ' ' + V.por + ' ' + c2 + ' ' + otro(N8));
      for (const c2 of cols) if (c2 !== c) fr.add(c + ' ' + V.por + ' ' + c2);
      for (const p of V.coronan) { fr.add(c + ' ' + N8[7] + ' ' + V.corona + ' ' + p); fr.add(c + ' ' + N8[0] + ' ' + V.corona + ' ' + p); fr.add(c + ' ' + N8[7] + ' ' + p); fr.add(c + ' ' + N8[0] + ' ' + p); }
      fr.add(otro(V.piezas) + ' ' + V.columna + ' ' + c + ' ' + V.a + ' ' + otro(cols) + ' ' + otro(N8));
    }
    for (const n of N8) {
      for (const p of V.piezas) { fr.add(p + ' ' + V.fila + ' ' + n + ' ' + V.a + ' ' + otro(cols) + ' ' + otro(N8)); fr.add(p + ' ' + n + ' ' + otro(cols) + ' ' + otro(N8)); }
      fr.add(otro(cols) + ' ' + n + ' ' + V.jaque); fr.add(otro(cols) + ' ' + n + ' ' + V.mate); fr.add(otro(V.piezas) + ' ' + otro(cols) + ' ' + n + ' ' + V.jaque); fr.add(otro(cols) + ' ' + n + ' ' + V.paso);
      // Varias jugadas seguidas: tras el número de una casilla puede empezar otra jugada.
      for (const p of V.piezas) fr.add(otro(cols) + ' ' + n + ' ' + p + ' ' + otro(cols) + ' ' + otro(N8));
      for (const c of cols) fr.add(otro(cols) + ' ' + n + ' ' + c + ' ' + otro(N8));
      fr.add(otro(cols) + ' ' + n + ' ' + V.enroque + ' ' + V.corto); fr.add(otro(cols) + ' ' + n + ' ' + V.enroque + ' ' + V.largo);
    }
    for (const lado of [V.corto, V.largo]) {
      fr.add(V.enroque + ' ' + lado); fr.add(V.enroque + ' ' + lado + ' ' + V.jaque);
      for (const p of V.piezas) fr.add(V.enroque + ' ' + lado + ' ' + p + ' ' + otro(cols) + ' ' + otro(N8));
      for (const c of cols) fr.add(V.enroque + ' ' + lado + ' ' + c + ' ' + otro(N8));
    }
    fr.add(V.enroque);
    for (const p of V.piezas) { fr.add(V.jaque + ' ' + p + ' ' + otro(cols) + ' ' + otro(N8)); fr.add(p); }
    for (const c of cols) { fr.add(V.jaque + ' ' + c + ' ' + otro(N8)); fr.add(c); }
    // Las órdenes van repetidas: se dicen solas, sin una jugada alrededor que ayude, y así pesan más que una palabra corriente parecida.
    const ordenes = []; for (let v = 0; v < 12; v++) for (const o of V.ordenes) ordenes.push(o);
    // Los números de jugada, delante de una jugada: «doce caballo…», «treinta y uno Eva…».
    const cuentas = [];
    for (const c of V.cuentas) { cuentas.push(c, c + ' ' + otro(V.piezas) + ' ' + otro(cols) + ' ' + otro(N8), c + ' ' + otro(cols) + ' ' + otro(N8)); }
    for (const c of V.cuentas.slice(-9, -2)) for (const n of N8) cuentas.push(c + ' ' + V.y + ' ' + n + ' ' + otro(cols) + ' ' + otro(N8));
    for (const n of N8) cuentas.push(n + ' ' + otro(V.piezas) + ' ' + otro(cols) + ' ' + otro(N8), n + ' ' + otro(cols) + ' ' + otro(N8));
    return Array.from(fr).concat(cuentas, ordenes, rellenoDe(cod, modo));
  }

  /**
   * Las frases con las que se puede decir cada jugada legal de una posición. Sirven para el repaso: cuando la primera escucha no da una jugada,
   * el mismo trozo de sonido se vuelve a reconocer pudiendo oír solo esto (ver voz.js, repasar). Cada frase lleva las formas corrientes de decir la jugada.
   */
  function frasesLegales(fen, cod, modo) {
    const V = (IDIOMAS[cod] || IDIOMAS.es).voz, fr = new Set();
    let ch; try { ch = new N.Chess(fen); } catch (e) { return []; }
    const legales = ch.moves({ verbose: true }), PZ = { k: 0, q: 1, r: 2, b: 3, n: 4, p: 5 };
    const formas = modo === 'normal' ? [V.normal] : modo === 'ambos' ? [V.fonetico, V.normal] : [V.fonetico];
    for (const m of legales) for (const C of formas) {
      const col = (c) => C['abcdefgh'.indexOf(c)], num = (n) => V.numeros[+n - 1], a = col(m.to[0]) + ' ' + num(m.to[1]), toma = !!m.captured || m.flags.includes('e'), l = [];
      if (m.flags.includes('k')) l.push(V.enroque + ' ' + V.corto);
      else if (m.flags.includes('q')) l.push(V.enroque + ' ' + V.largo);
      else if (m.piece === 'p') {
        const base = [];
        if (toma) { base.push(col(m.from[0]) + ' ' + V.por + ' ' + a); if (!m.promotion) base.push(col(m.from[0]) + ' ' + V.por + ' ' + col(m.to[0])); } else base.push(a);
        for (const b of base) {
          if (m.promotion) { l.push(b + ' ' + V.corona + ' ' + V.piezas[PZ[m.promotion]], b + ' ' + V.piezas[PZ[m.promotion]]); if (m.promotion === 'q') l.push(b); }
          else { l.push(b); if (m.flags.includes('e')) l.push(b + ' ' + V.paso); }
        }
      } else {
        const p = V.piezas[PZ[m.piece]], iguales = legales.filter((x) => x.piece === m.piece && x.to === m.to && x.from !== m.from);
        // de: de dónde sale, si hay que decirlo. conA: si entre el origen y la casilla va «a» («caballo de Bela a David siete»; al tomar, «caballo de Bela por David siete»).
        const pon = (de, conA) => { l.push(p + ' ' + de + (de && conA ? V.a + ' ' : '') + a); if (toma) l.push(p + ' ' + de + V.por + ' ' + a); };
        if (!iguales.length) pon('');
        else {
          // De dónde sale: por la columna o por la fila, la que de verdad distinga a esta pieza de las otras; y por la casilla entera, que siempre vale.
          if (!iguales.some((x) => x.from[0] === m.from[0])) { pon(V.de + ' ' + col(m.from[0]) + ' ', true); pon(col(m.from[0]) + ' '); }
          if (!iguales.some((x) => x.from[1] === m.from[1])) { pon(V.fila + ' ' + num(m.from[1]) + ' ', true); pon(num(m.from[1]) + ' '); }
          pon(col(m.from[0]) + ' ' + num(m.from[1]) + ' '); pon(V.de + ' ' + col(m.from[0]) + ' ' + num(m.from[1]) + ' ', true);
        }
      }
      // Solo valen las frases que, leídas, dan esta jugada y ninguna otra (en lenguaje normal «de» y «a» son a la vez letras y preposiciones, y alguna frase se presta a dos lecturas).
      for (const x of l) {
        if (fr.has(x)) continue;
        const r = entender(fen, x, { idioma: cod, modo });
        if (r.jugadas.length !== 1 || r.jugadas[0].jugada.san !== m.san || r.duda || r.sobra.length) continue;
        fr.add(x); if (/[+#]$/.test(m.san)) { fr.add(x + ' ' + V.jaque); if (m.san.endsWith('#')) fr.add(x + ' ' + V.mate); }
      }
    }
    return Array.from(fr);
  }
  /**
   * ¿Se puede dar por buena la jugada del repaso? Solo si no contradice lo que la primera escucha oyó con seguridad: el repaso puede añadir la palabra
   * que faltaba o cambiar una dudosa, pero no cambiar una pieza, una columna o un número que se oyeron claros. primera y repaso: palabras con su seguridad; jugada: la del repaso.
   */
  function casaElRepaso(primera, repaso, cod, minimo, jugada) {
    const T = tablaDe(cod), clave = (w) => { const f = T.d.get(llano(w)); return f && (f.t === 'P' || f.t === 'F' || f.t === 'R' || f.t === 'X' || f.t === 'ENR' || f.t === 'CORTO' || f.t === 'LARGO') ? f.t + (f.v || '') : ''; };
    if (!repaso.length || repaso.some((p) => p.word === '[unk]' || (p.conf == null ? 1 : p.conf) < (minimo == null ? 0.6 : minimo))) return false;
    let claras = primera.filter((p) => p.word !== '[unk]' && (p.conf == null ? 1 : p.conf) >= 0.8).map((p) => clave(p.word)).filter(Boolean);
    // Un «por» oído claro pide que la jugada sea una captura (la frase del repaso puede no llevarlo: «alfil Félix tres» por «alfil por Félix tres»).
    if (claras.includes('X')) { if (jugada && !(jugada.captured || (jugada.flags || '').includes('e'))) return false; if (jugada) claras = claras.filter((c) => c !== 'X'); }
    const suyas = repaso.map((p) => clave(p.word)).filter(Boolean); let i = 0;
    for (const c of claras) { while (i < suyas.length && suyas[i] !== c) i++; if (i >= suyas.length) return false; i++; }
    return true;
  }

  const tablas = new Map();
  /** Diccionario de un idioma: palabra -> ficha. Y las mismas por cómo suenan, para las parecidas. */
  function tablaDe(cod) {
    if (tablas.has(cod)) return tablas.get(cod);
    const I = IDIOMAS[cod] || IDIOMAS.es, d = new Map();
    const pon = (w, f) => { if (!d.has(w)) d.set(w, f); };
    for (const w in I.piezas) pon(w, { t: 'P', v: I.piezas[w] });
    for (const w in I.columnas) pon(w, { t: 'F', v: I.columnas[w] });
    for (const w in I.numeros) pon(w, { t: 'R', v: I.numeros[w] });
    for (const w of I.por) pon(w, { t: 'X' });
    for (const w of I.enroque) pon(w, { t: 'ENR' });
    for (const w of I.corto) pon(w, { t: 'CORTO' });
    for (const w of I.largo) pon(w, { t: 'LARGO' });
    for (const w of I.corona) pon(w, { t: 'CORONA' });
    for (const w of I.atras) pon(w, { t: 'CMD', v: 'atras' });
    for (const w of I.borrar) pon(w, { t: 'CMD', v: 'borrar' });
    for (const w of I.sobran) pon(w, { t: 'IGN' });
    const son = [], igual = new Map(); for (const [w, f] of d) if (f.t !== 'IGN') { if (w.length >= 4) son.push([suena(w), f]); if (w.length >= 3 && !igual.has(suena(w))) igual.set(suena(w), f); }
    const T = { I, d, son, igual, cuentas: new Set(((I.voz && I.voz.cuentas) || []).map(llano)) }; tablas.set(cod, T); return T;
  }

  /** Una palabra escrita como en la notación: «e4», «Cf3», «exd5», «Tad1», «e8=D», «O-O». Devuelve sus fichas, o null. */
  function notacion(w, I) {
    const s = w.replace(/[+#!?]+$/g, '');
    if (/^(o-o-o|0-0-0)$/i.test(s)) return [{ t: 'ENR' }, { t: 'LARGO' }];
    if (/^(o-o|0-0)$/i.test(s)) return [{ t: 'ENR' }, { t: 'CORTO' }];
    if (/^[1-8]$/.test(s)) return [{ t: 'R', v: +s }];
    const m = /^([A-Za-z]?)([a-hA-H]?)([1-8]?)([xX:]?)([a-hA-H])([1-8])(?:=?([A-Za-z]))?$/.exec(s);
    if (!m) return null;
    const fichas = (pieza, col) => {
      const l = [];
      if (pieza) l.push({ t: 'P', v: pieza });
      if (col) l.push({ t: 'F', v: col.toLowerCase() });
      if (m[3]) l.push({ t: 'R', v: +m[3], origen: true });
      if (m[4]) l.push({ t: 'X' });
      l.push({ t: 'F', v: m[5].toLowerCase() }, { t: 'R', v: +m[6] });
      if (m[7]) { const p = I.letras[m[7].toLowerCase()]; if (!p) return null; l.push({ t: 'CORONA' }, { t: 'P', v: p }); }
      return l;
    };
    const a = m[1], b = m[2];
    if (!a) return fichas(null, b);
    const pieza = I.letras[a.toLowerCase()], esCol = /[a-h]/i.test(a);
    // «Cf3» (mayúscula y luego minúscula) es pieza seguro. «cd4» o «CD4» puede ser el caballo a d4 o el peón de c que toma en d4: decide la posición.
    const claro = a === a.toUpperCase() && (b + m[5]) === (b + m[5]).toLowerCase() && s !== s.toUpperCase();
    if (pieza && (claro || !esCol)) return fichas(pieza, b);
    if (esCol && !b) { const peon = fichas(null, a); return pieza ? [{ t: 'AMB', alts: [fichas(pieza, ''), peon] }] : peon; }
    return pieza ? fichas(pieza, b) : null;
  }

  /** El texto, hecho fichas: pieza (P), columna (F), número (R), por (X), enroque, corona, orden, relleno (IGN) y lo que no se entiende (?). */
  function fichasDe(texto, cod, modo) {
    const T = tablaDe(cod), I = T.I, soloNombres = modo === 'fonetico';
    let t = String(texto || '').replace(/[“”«»"']/g, ' ').replace(/(^|\s)\d+\.+\s*/g, ' ').replace(/[,;.¿?¡!()]+(\s|$)/g, ' ');
    let ll = ' ' + llano(t) + ' ';
    for (const [de, a] of I.juntar) ll = ll.replace(de, a);
    // Se trabaja con las palabras tal como llegaron (por las mayúsculas de «Cf3») emparejadas con su forma llana; si al juntar cambió el número de palabras, solo con la llana.
    const pegada = (x) => x.replace(/(^|\s)([^\s\d]{3,})([1-8])(?=\s|$)/g, (todo, a, b, c) => (notacion(b + c, I) ? todo : a + b + ' ' + c));
    t = pegada(t); ll = pegada(ll);
    const crudas = t.trim().split(/\s+/).filter(Boolean), llanas = ll.trim().split(/\s+/).filter(Boolean);
    const pares = crudas.length === llanas.length ? crudas.map((c, i) => [c, llanas[i]]) : llanas.map((x) => [x, x]);
    const fs = [];
    for (let i = 0; i < pares.length; i++) {
      const [cruda, w] = pares[i], sig = pares[i + 1] ? pares[i + 1][1] : '';
      const sigNum = /^[1-8]$/.test(sig) || (T.d.get(sig) || {}).t === 'R';
      // Dictando en fonético, las letras sueltas («a», «de», «e») no son columnas: solo preposiciones.
      if (soloNombres && (I.dudosas[w] || /^[a-h]$/.test(w))) { fs.push({ t: 'IGN', w }); continue; }
      if (I.dudosas[w]) {
        // Es columna si detrás viene un número («a cuatro»), un «por» («a por b cuatro») o si va detrás de un «de» que no lo era («torre de a a d uno»).
        const ant = i > 0 ? pares[i - 1][1] : '', trasDe = I.dudosas[ant] && fs.length && fs[fs.length - 1].t === 'IGN' && ant !== w;
        // …o si detrás viene otra columna dicha como letra con su número («caballo e de cinco»: el caballo de la columna e va a d5). Ante un nombre («torre a David uno») es preposición.
        const sig2 = pares[i + 2] ? pares[i + 2][1] : '', sigCol = !!(I.dudosas[sig] || /^[a-h]$/.test(sig) || (I.voz && I.voz.normal.includes(sig))) && (/^[1-8]$/.test(sig2) || (T.d.get(sig2) || {}).t === 'R');
        const antPieza = (T.d.get(ant) || {}).t === 'P';
        const esCol = sigNum || I.por.includes(sig) || trasDe || (sigCol && antPieza && w !== 'de') || I.por.includes(ant);
        fs.push(esCol ? { t: 'F', v: I.dudosas[w], w } : { t: 'IGN', w }); continue;
      }
      if (w === '[unk]') { fs.push({ t: '?', w, ruido: true }); continue; }
      // Un número de jugada alto («doce», «treinta y uno»): no es parte de ninguna jugada.
      if (T.cuentas.has(w)) { fs.push({ t: 'IGN', w, cuenta: true }); if (sig === 'y' && pares[i + 2] && (T.d.get(pares[i + 2][1]) || {}).t === 'R') { fs.push({ t: 'IGN', w: 'y' }, { t: 'IGN', w: pares[i + 2][1], cuenta: true }); i += 2; } continue; }
      if (/^[a-h]$/.test(w)) { fs.push({ t: 'F', v: w, w }); continue; }
      const f = T.d.get(w); if (f) { fs.push(Object.assign({ w }, f)); continue; }
      const n = notacion(cruda, I); if (n) { for (const x of n) fs.push(Object.assign({ w: cruda }, x)); continue; }
      if (/^\d+$/.test(w)) { fs.push({ t: 'IGN', w }); continue; }
      // Palabra que no es del vocabulario: la que suena casi igual, si hay una sola y la palabra no es muy corta.
      const s = suena(w), tope = s.length >= 7 ? 2 : 1; let mejor = null, d1 = 9, empate = false;
      if (w.length >= 3 && T.igual.has(s)) { fs.push(Object.assign({ w, parecida: true }, T.igual.get(s))); continue; }
      if (s.length >= 4) for (const [k, fk] of T.son) { const d = distancia(s, k); if (d < d1) { d1 = d; mejor = fk; empate = false; } else if (d === d1 && mejor && fk.v !== mejor.v) empate = true; }
      if (mejor && d1 <= tope && !empate) fs.push(Object.assign({ w, parecida: true }, mejor)); else fs.push({ t: '?', w });
    }
    return fs;
  }

  /** Las jugadas legales que casan con una descripción. */
  function casan(legales, d) {
    return legales.filter((m) => {
      if (d.enroque) return d.enroque === 'k' ? m.flags.includes('k') : d.enroque === 'q' ? m.flags.includes('q') : m.flags.includes('k') || m.flags.includes('q');
      if (m.flags.includes('k') || m.flags.includes('q')) return false;
      if (m.piece !== d.pieza) return false;
      if (d.a.length === 2 ? m.to !== d.a : m.to[0] !== d.a) return false;
      if (d.deCol && m.from[0] !== d.deCol) return false;
      if (d.deFila && +m.from[1] !== d.deFila) return false;
      if (d.toma && !(m.captured || m.flags.includes('e'))) return false;
      if (m.promotion && m.promotion !== (d.corona || 'q')) return false;
      if (d.corona && !m.promotion) return false;
      return true;
    });
  }

  /**
   * Intenta leer UNA jugada que empiece en la ficha i. Devuelve { jugada, fin, lenta } (fin: primera ficha que ya no es suya),
   * { duda, fin } si lo dicho vale para varias jugadas, o null si ahí no empieza ninguna jugada legal.
   * lenta: lo dicho puede seguir («Eva ocho… caballo», «enroque… largo», «Eva por David… cinco»): conviene esperar un poco más antes de darla por buena.
   */
  function unaJugada(fs, i, legales) {
    const f0 = fs[i];
    if (f0.t === 'AMB') {
      for (const alt of f0.alts) { const r = unaJugada(alt.concat(fs.slice(i + 1)), 0, legales); if (r && r.jugada) return Object.assign(r, { fin: i + 1 + Math.max(0, r.fin - alt.length) }); }
      return null;
    }
    const salta = (j) => { while (j < fs.length && fs[j].t === 'IGN') j++; return j; };
    if (f0.t === 'ENR') {
      let j = salta(i + 1), lado = '';
      if (j < fs.length && (fs[j].t === 'CORTO' || fs[j].t === 'LARGO')) { lado = fs[j].t === 'CORTO' ? 'k' : 'q'; j++; } else j = i + 1;
      const c = casan(legales, { enroque: lado || 'x' });
      if (c.length === 1) return { jugada: c[0], fin: j, lenta: !lado };
      return c.length ? { duda: 'Hay enroque corto y enroque largo: di cuál.', fin: j } : null;
    }
    const d = { pieza: 'p' }; let j = i, hayPieza = false;
    if (f0.t === 'P') { d.pieza = f0.v; hayPieza = true; j = salta(i + 1); }
    let duda = null;
    // Se van leyendo columnas, números y «por» hasta completar una casilla de llegada que dé una jugada legal. Lo anterior a ella dice de dónde sale la pieza.
    for (let pasos = 0; j < fs.length && pasos < 8; pasos++) {
      const f = fs[j];
      if (f.t === 'X') { d.toma = true; j = salta(j + 1); continue; }
      if (f.t === 'R') { d.deFila = f.v; j = salta(j + 1); continue; }
      if (f.t !== 'F') break;
      const k = salta(j + 1), conNum = k < fs.length && fs[k].t === 'R' && !fs[k].origen;
      if (conNum) {
        const casilla = f.v + fs[k].v; let fin = k + 1;
        const base = Object.assign({}, d, { a: casilla });
        // ¿Viene detrás la pieza en la que corona? («corona dama», «igual caballo» o la pieza a secas)
        let z = salta(fin), corona = null, finCorona = fin;
        if (base.pieza === 'p' && (casilla[1] === '8' || casilla[1] === '1')) {
          if (z < fs.length && fs[z].t === 'CORONA') z = salta(z + 1);
          if (z < fs.length && fs[z].t === 'P' && fs[z].v !== 'p' && fs[z].v !== 'k') { corona = fs[z].v; finCorona = z + 1; }
        }
        const c = casan(legales, Object.assign({}, base, corona ? { corona } : null));
        if (c.length === 1) {
          // «al paso», «jaque» y «mate» que vengan detrás son de esta jugada.
          let f2 = corona ? finCorona : fin; f2 = salta(f2);
          return { jugada: c[0], fin: corona ? Math.max(finCorona, f2) : f2, lenta: !!c[0].promotion && !corona };
        }
        if (c.length > 1 && !duda) duda = { duda: 'Hay ' + c.length + ' jugadas que valen para eso. Di de qué columna sale la pieza.', fin };
        // No es la llegada: era la casilla de salida («caballo Bela uno a David dos»).
        d.deCol = f.v; d.deFila = fs[k].v; j = salta(k + 1); continue;
      }
      // Columna sin número. Peón que toma, dicho corto («Eva por David»): vale si detrás no hay más de esta jugada.
      if (d.pieza === 'p' && !hayPieza && d.deCol && d.toma && (k >= fs.length || fs[k].t !== 'R')) {
        const c = casan(legales, Object.assign({}, d, { a: f.v }));
        if (c.length === 1) return { jugada: c[0], fin: k, lenta: true };
        if (c.length > 1 && !duda) duda = { duda: 'Hay ' + c.length + ' capturas posibles. Di la casilla entera.', fin: k };
      }
      d.deCol = f.v; delete d.deFila; j = k;
    }
    return duda;
  }

  /**
   * Entiende un texto como jugadas seguidas a partir de una posición.
   * op.desde: ficha por la que empezar (para un texto que va creciendo). op.idioma. op.ecos: jugadas que acaba de decir el lector (no se apuntan si se oyen).
   * Devuelve { jugadas: [{ jugada, fin, lenta }], orden, sobra, duda, fichas, fin }.
   */
  function entender(fen, texto, op) {
    op = op || {};
    const fs = fichasDe(texto, op.idioma || 'es', op.modo), R = { jugadas: [], orden: null, sobra: [], duda: '', fichas: fs.length, fin: op.desde || 0 };
    const utiles = fs.slice(op.desde || 0).filter((f) => f.t !== 'IGN');
    if (utiles.length && utiles.every((f) => f.t === 'CMD') ) { R.orden = utiles[utiles.length - 1].v; R.fin = fs.length; return R; }
    let ch; try { ch = new N.Chess(fen); } catch (e) { return R; }
    let i = op.desde || 0, raras = [];
    while (i < fs.length) {
      const f = fs[i];
      if (f.t === 'IGN' || f.t === 'CMD') { i++; continue; }
      // De viva voz (op.estricto), lo que no se entiende DESPUÉS de una jugada corta la frase: puede ser una jugada mal oída, y las que vengan detrás ya no serían las que tocan
      // («Bela cinco, Gustavo cinco» oído «de la cinco, Gustavo cinco» apuntaría Gustavo cinco a quien no le toca). Lo de antes se apunta; el resto se dice que no se ha entendido.
      if (f.t === '?') { if (op.estricto && R.jugadas.length) break; raras.push(f.w); R.sobra.push(f.w); i++; continue; }
      // Un número suelto donde debería empezar una jugada es el número de la jugada, si coincide con el que toca («dos, caballo Félix tres»): se deja pasar.
      if (f.t === 'R' && op.estricto) {
        let k = i + 1; while (k < fs.length && fs[k].t === 'IGN') k++;
        const toca = +ch.fen().split(' ')[5];
        if (f.v === toca && k < fs.length && (fs[k].t === 'P' || fs[k].t === 'F' || fs[k].t === 'ENR')) { i++; continue; }
      }
      const legales = ch.moves({ verbose: true });
      const r = unaJugada(fs, i, legales);
      if (r && r.jugada) {
        // Una palabra que no se entendió justo antes de una jugada de peón puede ser la pieza mal oída: mejor no apuntar un peón por error.
        if (raras.length && r.jugada.piece === 'p' && fs[i].t !== 'P') { const rr = raras.filter((w) => w !== '[unk]'); R.duda = rr.length ? 'No he entendido «' + rr.join(' ') + '».' : 'No te he entendido bien. Repite la jugada.'; break; }
        raras = [];
        ch.move({ from: r.jugada.from, to: r.jugada.to, promotion: r.jugada.promotion });
        R.jugadas.push({ jugada: r.jugada, fin: r.fin, lenta: !!r.lenta }); i = r.fin; R.fin = i;
        continue;
      }
      if (r && r.duda && !R.duda) R.duda = r.duda;
      if (op.estricto) break;
      R.sobra.push(f.w || f.t); raras = []; i++;
      // Una pieza que no da jugada legal se lleva consigo su casilla: si no, «alfil César cuatro» acabaría apuntando el peón a César cuatro.
      if (f.t === 'P') {
        while (i < fs.length && (fs[i].t === 'IGN' || fs[i].t === 'X')) i++;
        if (i < fs.length && fs[i].t === 'R') { R.sobra.push(fs[i].w); i++; }
        if (i < fs.length && fs[i].t === 'F') { R.sobra.push(fs[i].w); i++; if (i < fs.length && fs[i].t === 'R') { R.sobra.push(fs[i].w); i++; } }
      }
    }
    return R;
  }

  /**
   * Una frase que llega del reconocedor de voz de la aplicación: qué se apunta ya, qué se deja esperando y qué se contesta.
   * El reconocedor corta la frase en cuanto hay medio segundo de silencio, así que una jugada dicha despacio («caballo… Félix tres») llega en dos trozos:
   * lo que queda a medias al final no se da por malo; se guarda (pendiente) y se junta con lo siguiente que se oiga.
   * También espera un momento la jugada que puede seguir («Eva ocho… caballo», «Eva por David… cinco»), salvo con sinEspera.
   * Devuelve { orden, jugadas, pendiente: { texto, espera, lenta, aviso }, aviso }.
   */
  function oir(fen, texto, cod, sinEspera, modo) {
    const r = entender(fen, texto, { idioma: cod, modo, estricto: true }), S = { orden: r.orden, jugadas: r.jugadas.map((x) => x.jugada), pendiente: null, aviso: '' };
    if (r.orden) return S;
    const fs = fichasDe(texto, cod, modo), deVoz = (lista) => lista.map((f) => f.w).filter((w) => w && w !== '[unk]').join(' ');
    const cola = fs.slice(r.fin).filter((f) => f.t !== 'IGN' && f.t !== 'CMD');
    if (!cola.length) {
      const u = r.jugadas[r.jugadas.length - 1];
      if (u && u.lenta && !sinEspera) {
        const desde = r.jugadas.length > 1 ? r.jugadas[r.jugadas.length - 2].fin : 0;
        S.jugadas.pop(); S.pendiente = { texto: deVoz(fs.slice(desde)), espera: 1400, lenta: true, aviso: '' };
      }
      return S;
    }
    const dichas = deVoz(cola), n = cola.length, ult = cola[n - 1];
    const noEntendido = r.duda || (dichas ? 'No he entendido «' + dichas + '».' : S.jugadas.length ? '' : 'No te he entendido. Repite la jugada.');
    // A medias: palabras de ajedrez que todavía no hacen una jugada entera (falta la casilla, o el lado del enroque).
    const entera = (ult.t === 'R' && n > 1 && cola[n - 2].t === 'F') || ult.t === 'CORTO' || ult.t === 'LARGO' || (ult.t === 'ENR' && !r.duda) || (ult.t === 'P' && n > 1);
    const aMedias = !cola.some((f) => f.t === '?') && !entera && !sinEspera;
    // V59 (Daniel, 20/12/2026): una jugada bien oída y entera que no se puede hacer en la posición no es «no he entendido»: se dice que no es legal
    // y a quién le toca, para que se note enseguida si se ha saltado una jugada (dictó 10. alfil David tres sin el 9... caballo David siete de las negras).
    const ilegal = !r.duda && entera && dichas && !cola.some((f) => f.t === '?') ? '«' + dichas + '» no es legal aquí. Juegan las ' + (String(fen).split(' ')[1] === 'b' ? 'negras.' : 'blancas.') : '';
    if (aMedias) S.pendiente = { texto: deVoz(fs.slice(r.fin)), espera: 4000, lenta: false, aviso: noEntendido };
    else S.aviso = ilegal || noEntendido;
    return S;
  }
  /**
   * Limpia una frase del reconocedor con los datos de cada palabra (seguridad y momento). Devuelve el texto limpio, o '' si no hay que hacerle caso.
   * - Charla: con dos o más palabras que no son de ajedrez, la frase entera no cuenta (alguien está hablando de otra cosa).
   * - Una sola palabra ajena, o un ruido («[unk]»): si va pegada delante de una palabra de ajedrez se deja como «[unk]», porque puede ser una pieza mal oída y entonces
   *   no hay que apuntar un peón por error; suelta o al final, se quita.
   * - Una palabra de la que el reconocedor no está seguro pasa a ser ruido.
   */
  function limpiar(texto, palabras, umbral, cod, modo) {
    const suyas = vocabulario(cod || 'es', modo || 'fonetico');
    let ps = (palabras || []).map((p) => ({ w: p.word, c: p.conf == null ? 1 : p.conf, a: p.start || 0, z: p.end || 0 }));
    if (!ps.length) ps = String(texto || '').split(/\s+/).filter(Boolean).map((w, i) => ({ w, c: 1, a: i, z: i + 0.9 }));
    if (ps.filter((p) => p.w !== '[unk]' && !suyas.has(p.w)).length >= 2) return '';
    for (const p of ps) if (p.w !== '[unk]' && (!suyas.has(p.w) || p.c < (umbral == null ? UMBRAL : umbral))) p.w = '[unk]';
    const fuera = [];
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].w !== '[unk]') { fuera.push(ps[i].w); continue; }
      const sig = ps[i + 1];
      if (sig && sig.w !== '[unk]' && sig.a - ps[i].z < 0.35 && fuera[fuera.length - 1] !== '[unk]') fuera.push('[unk]');
    }
    // Si solo quedan ruidos y números de jugada, no hay nada que atender.
    const cuentas = (IDIOMAS[cod || 'es'] || IDIOMAS.es).voz.cuentas, y = (IDIOMAS[cod || 'es'] || IDIOMAS.es).voz.y;
    return fuera.some((w) => w !== '[unk]' && w !== y && !cuentas.includes(w)) ? fuera.join(' ') : '';
  }
  const UMBRAL = 0.5;

  const Dictado = { IDIOMAS, entender, fichasDe, suena, oir, limpiar, gramatica, vocabulario, rellenoDe, frasesLegales, casaElRepaso };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Dictado; return; }
  root.Dictado = Dictado;

  // =====================================================================================================================
  // La pantalla
  // =====================================================================================================================
  const A = root.App, el = A.el, aj = A.aj;
  const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /** La jugada tal como se dice, con su número delante siempre. */
  function dicha(n) { return n.num + (n.color === 'b' ? ', negras, ' : ', ') + N.decirJugada(n, aj.fonetico); }
  /** La jugada al apuntarla, como en el resto de la aplicación: el número solo delante de la de blancas («1, Eva cuatro»; «César cinco»). Pedido de Daniel, 18/12/2026. */
  function dichaAlApuntar(n) { return (n.color === 'b' ? '' : n.num + ', ') + N.decirJugada(n, aj.fonetico); }

  function tableroPequeno() {
    const caja = el('div', { class: 'escTablero', 'aria-hidden': 'true' }), cs = [];
    for (let f = 7; f >= 0; f--) for (let c = 0; c < 8; c++) { const d = el('div', { class: (f + c) % 2 ? 'cl' : 'os' }); cs[f * 8 + c] = d; caja.append(d); }
    return {
      caja,
      pintar(fen, ultima) {
        const mapa = {}; for (const p of N.piezasDe(fen)) mapa[p.casilla] = p.color + p.tipo;
        for (let k = 0; k < 64; k++) {
          const nombre = 'abcdefgh'[k & 7] + ((k >> 3) + 1), cod = mapa[nombre] || '';
          if (cs[k].dataset.p !== cod) { cs[k].dataset.p = cod; cs[k].innerHTML = cod ? '<svg viewBox="0 0 45 45">' + root.PIEZAS[cod] + '</svg>' : ''; }
          cs[k].classList.toggle('ult', !!ultima && (ultima.from === nombre || ultima.to === nombre));
        }
      },
    };
  }

  // El dictado tal como se dejó al ir a buscar su posición en las bases (V95): al volver sigue con las mismas jugadas y en la misma.
  let aparte = null;
  Dictado.abrir = async function () {
    A.titulo('Dictar partida (beta)', 'Dictar partida');
    const idioma = 'es', seguir = A.volviendo ? aparte : null; aparte = null; let aBuscar = false;
    let arbol = seguir ? seguir.arbol : N.nuevoArbol(), nodo = seguir ? seguir.nodo : arbol.raiz, vivo = true, terminada = false, vela = null;
    let relojCampo = null;
    const rutaBorrador = seguir ? seguir.rutaBorrador : 'nueva/dic' + Date.now().toString(36);

    const estado = el('p', { class: 'escEstado', id: 'dicEstado', tabindex: '-1', text: '' });
    const mini = tableroPequeno();
    const lineaJugadas = el('p', { class: 'escJugadas nota', 'aria-hidden': 'true' });
    const oido = el('p', { class: 'nota dicOido', 'aria-hidden': 'true' });
    const bMicro = el('button', { type: 'button', class: 'destacado', id: 'dicMicro', text: 'Empezar a dictar', onclick: alternar });
    let dictadoAlgo = !!seguir;
    const campo = el('input', { id: 'dicCampo', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
    const bAtras = el('button', { type: 'button', id: 'dicAtras', text: 'Volver una jugada atrás', onclick: () => conPausa(() => atras()) });
    const bBorrar = el('button', { type: 'button', id: 'dicBorrar', text: 'Borrar la última jugada', onclick: () => conPausa(() => borrar()) });

    // Diario de la sesión: lo que entendió el teléfono y lo que se apuntó. No sale del móvil si no se comparte a mano.
    const diario = (() => { try { return JSON.parse(sessionStorage.getItem('dc.dicDiario') || '[]'); } catch (e) { return []; } })();
    const t0 = performance.now();
    function apunta(t) { diario.push(((performance.now() - t0) / 1000).toFixed(1) + ' ' + t); if (diario.length > 500) diario.splice(0, diario.length - 500); try { sessionStorage.setItem('dc.dicDiario', JSON.stringify(diario)); } catch (e) { /* sin sitio */ } }
    async function compartirInforme() {
      const t = 'Informe del dictado de Ajedrez en vivo (beta)\n' + new Date().toLocaleString('es') + '\n' + navigator.userAgent + '\nReconocedor de voz propio de la aplicación (versión 36): ' + (root.Voz && root.Voz.disponible() ? 'se puede usar' : 'NO se puede usar en este navegador') + '\n' + diario.join('\n');
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); A.decir('Informe copiado. Pégalo en un mensaje.', { ya: true }); } catch (e) { A.ventana('Informe del dictado', [el('p', { class: 'nota', text: 'Copia este texto y envíalo.' }), el('textarea', { text: t, readonly: '' })]); }
    }

    let ultimoAviso = '', ultimoAvisoEn = 0, avisoDeJugada = false;   // avisoDeJugada: lo último dicho fue la confirmación de una jugada apuntada (y no la respuesta a un botón o un aviso)
    function decir(t, ya) { estado.textContent = t; ultimoAviso = t; ultimoAvisoEn = performance.now(); avisoDeJugada = false; A.decir(t, ya ? { ya: true } : undefined); }

    function pintar() {
      mini.pintar(nodo.fen, nodo.padre ? nodo : null);
      const c = N.camino(nodo); lineaJugadas.textContent = c.length ? N.textoDeLinea(c.slice(-12)) : 'Sin jugadas todavía.'; lineaJugadas.scrollLeft = lineaJugadas.scrollWidth;
      bAtras.disabled = !nodo.padre; bBorrar.disabled = !nodo.padre;
      bBorrar.textContent = nodo.padre ? 'Borrar la jugada ' + N.sanVisible(nodo.san) : 'Borrar la última jugada';
      bBorrar.setAttribute('aria-label', nodo.padre ? 'Borrar la jugada ' + N.decirJugada(nodo, aj.fonetico) : 'Borrar la última jugada');
    }

    /** Apunta jugadas ya entendidas (objetos de jugada legal, en orden). Dice cada una, para confirmar. */
    function apuntar(lista, origen) {
      const dichas = [];
      for (const m of lista) {
        const variante = nodo.hijos.length > 0 && !nodo.hijos.some((x) => x.from === m.from && x.to === m.to && (x.promotion || '') === (m.promotion || ''));
        const h = N.agregar(arbol, nodo, { from: m.from, to: m.to, promotion: m.promotion }, { mio: true });
        if (!h) break;
        nodo = h; dichas.push((variante ? 'Nueva variante. ' : '') + dichaAlApuntar(h));
      }
      if (!dichas.length) return;
      apunta(origen + ': ' + lista.map((m) => m.san).join(' '));
      // Un toque de vibración por cada tanda apuntada de viva voz: se nota aunque en ese momento no se oiga bien al lector.
      if (origen === 'voz' && A.vibrar) A.vibrar();
      pintar(); guardarBorrador();
      let t = dichas.join('. ') + '.';
      const fin = new N.Chess(nodo.fen);
      if (fin.isCheckmate()) t += ' Jaque mate. Cuando quieras, pulsa Partida completada.';
      else if (fin.isStalemate()) t += ' Rey ahogado: tablas. Cuando quieras, pulsa Partida completada.';
      estado.textContent = t; ultimoAviso = t; ultimoAvisoEn = performance.now(); avisoDeJugada = true; A.decir(t, { ya: true, espera: 60 });
    }
    function atras(deVoz) {
      if (!nodo.padre) { decir('Estás en la posición inicial.', true); return; }
      nodo = nodo.padre; pintar(); apunta('atras' + (deVoz ? ' (voz)' : ''));
      decir('Atrás. ' + (nodo.padre ? 'Estás después de ' + dicha(nodo) + '.' : 'Posición inicial.') + ' La jugada no se ha borrado.', true);
    }
    function borrar(deVoz) {
      if (!nodo.padre) { decir('No hay ninguna jugada que borrar.', true); return; }
      const mala = nodo, texto = N.decirJugada(mala, aj.fonetico); nodo = N.borrarRama(arbol, mala) || arbol.raiz;
      if (!arbol.porId.has(nodo.id)) nodo = arbol.raiz;
      pintar(); guardarBorrador(); apunta('borrada ' + mala.san + (deVoz ? ' (voz)' : ''));
      decir('Borrada ' + texto + '. ' + (nodo.padre ? 'La última es ' + dicha(nodo) + '.' : 'No queda ninguna jugada.'), true);
    }

    // ----- Micrófono -----
    // MODO DICTADO (pedido de Daniel, 18/12/2026): se pulsa el botón una vez y el dictado queda en marcha hasta que se vuelve a pulsar. No se apaga por estar callado.
    // Desde la versión 33 no se usa el dictado del teléfono (en iPhone no dejaba reabrir el micrófono sin pulsar, tardaba hasta 10 s en arrancar y entendía «Que cuatro» por «Eva cuatro»):
    // la aplicación abre el micrófono una sola vez, como en una llamada, y reconoce la voz ella misma (voz.js) con un vocabulario cerrado de ajedrez. Nada sale del teléfono.
    // El micrófono no se cierra ni se reabre entre jugadas; los demás botones (atrás, borrar…) funcionan con el dictado en marcha.
    const Voz = root.Voz || null;
    // Cómo se dicen las columnas al dictar: con sus nombres (lenguaje fonético). Con letras («e cuatro», «de cinco») el reconocedor también sabe (modo 'normal'), pero NO se ofrece:
    // las letras suenan casi igual unas que otras. Medido con seis voces sintéticas: en fonético, 99 % de las jugadas bien y 1 de 1558 equivocada; con letras, 83 % bien y
    // casi 1 % equivocadas. Y los dos a la vez es peor que cada uno por separado («Eva» dicho deprisa pasa por «a» o «e»). Escribiendo con el teclado valen las dos formas.
    // Solo para pruebas: localStorage dc.dicLetras = '1' pone el dictado con letras.
    const modoVoz = (() => { try { return localStorage.getItem('dc.dicLetras') === '1' ? 'normal' : 'fonetico'; } catch (e) { return 'fonetico'; } })();
    let modo = false, preparando = false, turno = 0, pend = null, relojPend = null, relojLatido = null, oidoEn = 0, fila = Promise.resolve(), fallos = 0, pistaDada = false;
    function pintarMicro() {
      // Un solo botón, siempre en el mismo sitio, debajo del tablero. Para el lector se llama siempre igual («Dictar»): si cambiara de nombre con el micrófono abierto, el lector lo leería y el micrófono lo oiría.
      bMicro.textContent = preparando ? 'Preparando el dictado. Pulsa para cancelar' : modo ? 'Dictado en curso. Pulsa para parar' : dictadoAlgo ? 'Seguir dictando' : 'Empezar a dictar';
      bMicro.setAttribute('aria-label', 'Dictar');
      bMicro.classList.toggle('activo', modo);
    }
    async function pedirVela() { try { if (navigator.wakeLock && !vela && document.visibilityState === 'visible') { vela = await navigator.wakeLock.request('screen'); vela.addEventListener('release', () => { vela = null; }); } } catch (e) { vela = null; } }
    function soltarVela() { if (vela) { try { vela.release(); } catch (e) { /* nada */ } vela = null; } }
    /** Cuánto tarda el lector en decir un texto, más o menos. */
    const duraDecir = (t) => 500 + String(t || '').length * 70;
    /** ¿Lo oído es el lector repitiendo lo último que dijo la aplicación? Empieza por un número o por algo que no es de ajedrez, y lo demás estaba todo en ese aviso. */
    function esEcoDelLector(datos) {
      const ws = (datos || []).map((p) => p.word), numeros = IDIOMAS[idioma].voz.numeros; let i = 0;
      while (i < ws.length && (ws[i] === '[unk]' || numeros.includes(ws[i]))) i++;
      const resto = ws.slice(i).filter((w) => w !== '[unk]');
      return i > 0 && resto.length > 0 && todoDicho(resto.join(' '));
    }
    /** ¿Lo oído es un trozo seguido de lo último que dijo la aplicación? */
    function trozoDicho(t) {
      const dichas = suenaPalabras(ultimoAviso), oidas = suenaPalabras(t), igual = (d, w) => d === w || (w.length >= 5 && d.length >= 5 && d.slice(0, 4) === w.slice(0, 4));
      if (!oidas.length) return false;
      for (let i = 0; i + oidas.length <= dichas.length; i++) { let k = 0; while (k < oidas.length && igual(dichas[i + k], oidas[k])) k++; if (k === oidas.length) return true; }
      return false;
    }
    /** ¿Todas las palabras oídas estaban en lo último que dijo la aplicación? */
    function todoDicho(t) { const dichas = suenaPalabras(ultimoAviso), oidas = suenaPalabras(t); return oidas.length > 0 && oidas.every((w) => dichas.some((d) => d === w || (w.length >= 5 && d.length >= 5 && d.slice(0, 4) === w.slice(0, 4)))); }
    const suenaPalabras = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean)
      .map((w) => ({ 1: 'uno', 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho' }[w] || w));

    // Lo que queda a medias («caballo…») espera a lo siguiente que se oiga; la jugada que puede seguir («Eva ocho… caballo») espera un momento antes de apuntarse.
    function soltarPend() { clearTimeout(relojPend); relojPend = null; const p = pend; pend = null; return p; }
    function vencePend() {
      const p = soltarPend(); if (!p || !vivo) return;
      if (p.lenta) atender(p.texto, true); else if (p.aviso) { apunta('se quedó a medias: «' + p.texto + '»'); decir(p.aviso, true); }
    }
    /** Lo entendido de una frase (ver oir): se apuntan sus jugadas, se cumple la orden, se deja esperando lo que quedó a medias o se dice lo que no se ha entendido. */
    function resolver(s, texto, datos) {
      if (s.orden) { fallos = 0; apunta('orden «' + texto + '»'); if (s.orden === 'atras') atras(true); else borrar(true); return; }
      if (s.jugadas.length) { fallos = 0; apuntar(s.jugadas, 'voz'); }
      if (s.pendiente) { pend = s.pendiente; pend.datos = s.jugadas.length ? [] : datos || []; relojPend = setTimeout(vencePend, pend.espera); }
      if (s.aviso) avisar(s.aviso, texto, s.jugadas.length > 0);
    }
    /** Dice lo que no se ha entendido. A la segunda vez seguida recuerda, una sola vez, cómo se dicen las columnas. */
    function avisar(aviso, texto, trasJugadas) {
      apunta('no entendido «' + texto + '»: ' + aviso); fallos++;
      let pista = '';
      if (fallos >= 2 && !pistaDada) { pistaDada = true; pista = modoVoz === 'fonetico' ? ' Di las columnas con su nombre: Ana, Bela, César, David, Eva, Félix, Gustavo, Héctor. Por ejemplo: caballo Félix tres.' : ' Di la pieza, la letra de la columna y el número. Por ejemplo: caballo efe tres.'; }
      decir((trasJugadas ? estado.textContent + ' ' : '') + aviso + pista, true);
    }
    function atender(texto, sinEspera) { resolver(oir(nodo.fen, texto, idioma, sinEspera, modoVoz), texto, []); }
    const esDeAjedrez = (datos) => datos.some((p) => vocabulario(idioma, modoVoz).has(p.word) && /^(P|F|R|ENR)$/.test(((fichasDe(p.word, idioma, modoVoz)[0]) || {}).t || ''));
    /**
     * Una frase del reconocedor. Si no da ninguna jugada pero tiene palabras de ajedrez, antes de darla por mala se REPASA: el mismo trozo de sonido se reconoce otra vez
     * pudiendo oír solo las jugadas legales de la posición. El repaso vale si da una sola jugada, con seguridad, y no contradice lo que se oyó claro la primera vez.
     */
    async function frase(texto, datos) {
      if (!modo || preparando || !vivo) return;
      const t = limpiar(texto, datos, null, idioma, modoVoz), n = Voz.nivel();
      if (!t) { if (texto) apunta('no es dictado, no cuenta: «' + (datos || []).map((x) => x.word + (x.conf < 0.9 ? '(' + x.conf.toFixed(2) + ')' : '')).join(' ') + '»'); return; }
      oidoEn = performance.now();
      const minima = datos && datos.length ? Math.min.apply(null, datos.map((x) => x.conf == null ? 1 : x.conf)) : 1;
      oido.textContent = 'Oído: ' + t.replace(/\[unk\]/g, '…');
      // Sin auriculares el micrófono puede oír al lector repetir la jugada recién apuntada. El lector la dice con su número delante («13, torre por David siete»), y eso es lo que la delata:
      // algo que no es de ajedrez, o un número, justo antes de las mismas palabras que se acaban de decir. La misma frase SIN nada delante es una jugada de verdad
      // (tras «torre por David siete» de las blancas, las negras pueden contestar «torre por David siete»), y se apunta.
      // Si lo último dicho no fue una jugada sino la respuesta a un botón o a una orden («Borrada caballo Félix tres. La última es…», «Atrás. Estás después de…»), es eco lo que
      // repite un trozo seguido de esa respuesta, palabra por palabra: si se tomara por bueno, se volvería a apuntar la jugada recién borrada o se retrocedería otra vez.
      // (Otra jugada hecha con palabras sueltas de la respuesta, como «caballo César tres» tras borrar «caballo César seis», no es un trozo seguido y se apunta.)
      // (Si el número llegó en una frase aparte y estaba esperando, «tres… alfil César cuatro», cuenta con lo de ahora.)
      const conLoDeAntes = (pend && !pend.lenta && pend.datos ? pend.datos : []).concat(datos || []);
      const oidas = conLoDeAntes.map((x) => x.word).filter((w) => w !== '[unk]').join(' ');
      if (ultimoAviso && performance.now() - ultimoAvisoEn < duraDecir(ultimoAviso) + 1500 && (avisoDeJugada ? esEcoDelLector(conLoDeAntes) : trozoDicho(oidas))) { soltarPend(); apunta('eco del lector, no cuenta: «' + oidas + '»'); return; }
      apunta('oído: «' + t + '» (seguridad ' + minima.toFixed(2) + ', nivel ' + n.pico.toFixed(2) + ')');
      const p = soltarPend(), junto = (p ? p.texto + ' ' : '') + t, todas = (p && p.datos ? p.datos : []).concat(datos || []);
      const s = oir(nodo.fen, junto, idioma, false, modoVoz);
      // Una orden (sobre todo «borrar») solo se cumple si se ha oído con seguridad.
      if (s.orden && minima < (s.orden === 'borrar' ? 0.8 : 0.5)) { apunta('orden «' + t + '» poco segura (' + minima.toFixed(2) + '): no se cumple'); return; }
      const dura = todas.length ? todas[todas.length - 1].end - todas[0].start : 99;
      // (Si lo que esperaba venía detrás de jugadas ya apuntadas, de sus palabras no quedan los datos: sin ellos no se repasa.)
      const conDatos = !p || p.lenta || (p.datos && p.datos.length > 0);
      if (!s.orden && !s.jugadas.length && modoVoz === 'fonetico' && conDatos && dura < 9 && esDeAjedrez(todas)) {
        const fen = nodo.fen, frases = frasesLegales(fen, idioma, modoVoz);
        const x = await Voz.repasar(todas[0].start - 0.5, todas[todas.length - 1].end + 0.5, frases);
        if (!modo || !vivo) return;
        if (nodo.fen === fen && x.texto) {
          const s2 = oir(fen, x.texto, idioma, true, modoVoz), casa = s2.jugadas.length === 1 && casaElRepaso(todas, x.palabras, idioma, null, s2.jugadas[0]);
          apunta('repaso (' + x.ms + ' ms, ' + frases.length + ' frases): «' + x.texto + '»' + (s2.jugadas.length === 1 && !s2.aviso ? (casa ? '' : ', no casa con lo oído') : ', no da una jugada'));
          if (s2.jugadas.length === 1 && !s2.aviso && casa) { fallos = 0; apuntar(s2.jugadas, 'voz'); return; }
        }
        if (nodo.fen !== fen) return;
      }
      resolver(s, junto, todas);
    }
    /** El reconocedor da una frase por terminada (medio segundo de silencio). Las frases se atienden de una en una, en orden. */
    function alFinal(texto, datos) { fila = fila.then(() => frase(texto, datos)).catch((e) => apunta('error al atender una frase: ' + ((e && e.message) || e))); }
    /** Mientras se habla: lo que estaba esperando sigue esperando. (No se toca la pantalla: cambiarla varias veces por segundo deja al lector de pantalla sin atender los botones.) */
    function alParcial(t) {
      if (!t || !modo) return;
      if (pend) { clearTimeout(relojPend); relojPend = setTimeout(vencePend, Math.max(pend.espera, 2500)); }
    }
    /** Apaga el modo dictado (botón, micrófono que se corta, salir de la pantalla). Lo que estaba esperando se apunta antes. */
    function apagarModo(aviso, cerrar) {
      const estaba = modo; turno++;
      const p = soltarPend(); if (p && p.lenta && estaba && !preparando) atender(p.texto, true);
      modo = false; preparando = false; clearInterval(relojLatido); relojLatido = null;
      // Parar el dictado no cierra el micrófono (queda abierto sin escuchar): así iOS no vuelve a pedir permiso al seguir. Se cierra al salir (cerrar).
      if (Voz) { if (cerrar) Voz.cerrarMicro(); else Voz.dejarDeEscuchar(); }
      soltarVela(); pintarMicro();
      if (estaba) { apunta('dictado parado' + (aviso ? ': ' + aviso : '')); if (A.vibrar) A.vibrar(); }
      if (aviso) setTimeout(() => { if (vivo) decir(aviso, true); }, 350);
    }
    const megas = (n) => Math.round(n / 1048576);
    async function encender() {
      if (!Voz || !Voz.disponible()) { apunta('este navegador no da micrófono o no puede llevar el reconocedor'); decir('Este teléfono no deja usar el dictado por voz desde la aplicación. En Más opciones puedes escribir las jugadas.', true); return; }
      const mio = ++turno, t1 = performance.now(), hace = () => Math.round(performance.now() - t1) + ' ms';
      modo = true; preparando = true; dictadoAlgo = true; ultimoAviso = ''; pintarMicro(); pedirVela(); if (A.vibrar) A.vibrar();
      apunta('se pulsa dictar'); estado.textContent = 'Preparando el dictado…';
      // La primera vez hay que descargar el reconocedor de voz: se va diciendo por dónde va.
      let descarga = false, cuarto = 0;
      const progreso = (hecho, total) => {
        if (mio !== turno) return;
        if (!descarga) { descarga = true; apunta('descargando el reconocedor de voz'); decir('Descargando el reconocedor de voz, unos 40 megas. Solo se descarga la primera vez.', true); }
        const pc = total ? Math.min(100, Math.round(100 * hecho / total)) : 0;
        estado.textContent = 'Descargando el reconocedor de voz: ' + (total ? pc + ' por ciento' : megas(hecho) + ' megas');
        if (total && pc >= cuarto + 25 && pc < 100) { cuarto = Math.floor(pc / 25) * 25; A.decir(cuarto + ' por ciento.'); }
      };
      // El micrófono se pide dentro de la misma pulsación; el reconocedor se prepara a la vez.
      const yaAbierto = !!(Voz.microAbierto && Voz.microAbierto());
      apunta((yaAbierto ? 'el micrófono seguía abierto' : 'se abre el micrófono') + (Voz.comoEsta ? ' (' + Voz.comoEsta() + ')' : ''));
      const pMicro = yaAbierto ? Promise.resolve(Voz.datosMicro()) : Voz.abrirMicro(), pMotor = Voz.preparar(idioma, progreso);
      pMicro.catch(() => {}); pMotor.catch(() => {});
      let info;
      try { info = await pMicro; apunta('micrófono abierto a los ' + hace() + ': ' + info.frecuencia + ' Hz, ' + info.via + ', sonido ' + info.estado + (info.etiqueta ? ', «' + info.etiqueta + '»' : '')); }
      catch (e) {
        if (mio !== turno) return;
        const n = (e && e.name) || ''; apunta('no se abre el micrófono: ' + n + ' ' + ((e && e.message) || ''));
        apagarModo(n === 'NotAllowedError' || n === 'SecurityError' ? 'El teléfono no deja usar el micrófono. Dale permiso al micrófono para esta aplicación en los ajustes del teléfono y pulsa Dictar otra vez.'
          : 'No se ha podido abrir el micrófono. Si otra aplicación lo está usando, ciérrala y pulsa Dictar otra vez.');
        return;
      }
      try { await pMotor; apunta('reconocedor listo a los ' + hace() + (descarga ? ' (recién descargado)' : '')); for (const x of (Voz.avisosDados ? Voz.avisosDados() : [])) apunta('aviso del reconocedor: ' + x); try { localStorage.setItem('dc.vozLista', '1'); } catch (e) { /* sin sitio */ } }
      catch (e) {
        if (mio !== turno) return;
        apunta('no se prepara el reconocedor: ' + ((e && e.message) || e));
        apagarModo(navigator.onLine === false ? 'La primera vez hace falta conexión para descargar el reconocedor de voz. Conéctate y pulsa Dictar otra vez.' : 'No se ha podido preparar el reconocedor de voz. Pulsa Dictar para probar otra vez.', true);
        return;
      }
      if (mio !== turno || !modo) return;
      if (info.estado !== 'running') { apunta('el sonido no arranca sin otra pulsación'); apagarModo('Pulsa Dictar otra vez para empezar.', true); return; }
      try { Voz.escuchar(gramatica(idioma, modoVoz), { alFinal, alParcial, alCorte: (que) => { if (mio === turno) { apunta('corte: ' + que); apagarModo('El dictado se ha parado. Pulsa Dictar para seguir.', true); } }, alError: (que) => apunta('error del reconocedor: ' + que) }); }
      catch (e) { apunta('no arranca la escucha: ' + ((e && e.message) || e)); apagarModo('No se ha podido poner en marcha el dictado. Pulsa Dictar para probar otra vez.', true); return; }
      preparando = false; pintarMicro(); Voz.nivel(); oidoEn = performance.now();
      fallos = 0; apunta('dictado en marcha (' + (modoVoz === 'fonetico' ? 'columnas con nombre' : 'columnas con letra') + ')'); decir('Dictado en marcha. Di las jugadas.', true);
      // Para el informe: cada 10 segundos sin oír nada se apunta si del micrófono llega sonido (si no llega, el fallo es del micrófono y no del reconocedor).
      relojLatido = setInterval(() => { if (mio !== turno) return; if (performance.now() - oidoEn > 9000) { const n = Voz.nivel(); apunta('sin frases en 10 s; nivel máximo ' + n.pico.toFixed(3) + ', ' + n.trozos + ' trozos de sonido, sonido ' + n.estado); } }, 10000);
    }
    function parar() { apagarModo(''); }
    function alternar() {
      if (modo) { const era = preparando; apagarModo(era ? 'Dictado cancelado.' : 'Dictado parado.' + (nodo.padre ? ' La última jugada es ' + dicha(nodo) + '.' : '')); return; }
      encender();
    }
    /** Un botón pulsado con el dictado en marcha: el micrófono sigue abierto; lo que conteste el lector no cuenta como jugada (ver el eco del lector, en frase). */
    function conPausa(hacer) { const p = soltarPend(); if (p && p.lenta) atender(p.texto, true); hacer(); }
    const alVolver = () => { if (document.visibilityState !== 'visible' && modo) { apagarModo('', true); apunta('dictado parado al salir de la aplicación'); estado.textContent = 'Dictado parado. Pulsa Dictar para seguir.'; } };
    document.addEventListener('visibilitychange', alVolver);
    // Si el reconocedor ya se descargó otra vez, se va cargando al entrar para que Dictar responda antes.
    try { if (Voz && Voz.disponible() && localStorage.getItem('dc.vozLista') === '1') Voz.preparar(idioma, null).catch(() => {}); } catch (e) { /* se cargará al pulsar */ }

    // ----- Campo de texto: escribir, o dictar con el micrófono del teclado -----
    let serieCampo = 0;
    function leerCampo(firme) {
      clearTimeout(relojCampo); relojCampo = null;
      const t = campo.value; if (!t.trim()) return;
      const r = entender(nodo.fen, t, { idioma });
      if (r.orden) { if (!firme) return; campo.value = ''; if (r.orden === 'atras') atras(true); else borrar(true); return; }
      if (r.jugadas.length) {
        apunta('campo «' + t.trim() + '»'); campo.value = ''; serieCampo++;
        apuntar(r.jugadas.map((x) => x.jugada), 'campo');
        if (r.duda) decir(estado.textContent + ' ' + r.duda);
      } else if (firme) { apunta('campo, no entendido «' + t.trim() + '»'); decir(r.duda || 'No he entendido «' + t.trim() + '».', true); }
    }
    campo.addEventListener('input', () => { clearTimeout(relojCampo); relojCampo = setTimeout(() => leerCampo(false), 1100); });

    // ----- Elegir la jugada de una lista (por si la voz no acierta con una) -----
    async function anadir() {
      let legales; try { legales = new N.Chess(nodo.fen).moves({ verbose: true }); } catch (e) { legales = []; }
      if (!legales.length) { decir('En esta posición no hay jugadas posibles.', true); return; }
      const orden = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
      legales.sort((x, y) => orden[x.piece] - orden[y.piece] || (x.san < y.san ? -1 : 1));
      const m = await A.elegir('Añadir una jugada', legales.map((x) => ({ texto: N.sanVisible(x.san), dicho: N.decirJugada(x, aj.fonetico), valor: x })), 'Elige la jugada.');
      if (m) apuntar([m], 'lista');
    }
    function ayuda() {
      A.ventana('Cómo funciona', [
        el('p', { class: 'nota', text: 'Función en fase beta: está en pruebas y puede fallar.' }),
        el('h3', { text: 'Qué hace' }),
        el('p', { text: 'Dices las jugadas de una partida, desde la posición inicial, y la aplicación las apunta. Repite cada jugada que apunta, con su número. Al terminar puedes poner los nombres y el resultado, repasarla, anotarla y guardarla en tus bases de datos.' }),
        el('h3', { text: 'Recomendaciones' }),
        el('ul', { class: 'escLista' },
          el('li', { text: 'Mejor con auriculares con micrófono: se te entiende mejor y se oye bien al lector repetir cada jugada.' }),
          el('li', { text: 'Di las columnas con su nombre: Ana, Bela, César, David, Eva, Félix, Gustavo y Héctor.' }),
          el('li', { text: 'Habla pausado y claro, dejando un momento entre jugada y jugada.' }),
          el('li', { text: 'Di solo las jugadas: si hablas de otra cosa, la aplicación no apunta nada.' }),
          el('li', { text: 'Busca un sitio sin ruido.' })),
        el('h3', { text: 'El botón de dictar' }),
        el('p', { text: 'Está siempre debajo del tablero. Púlsalo una vez y el dictado queda en marcha: di las jugadas, una a una o varias seguidas, con las pausas que quieras. No se apaga aunque estés un rato callado. Para parar, vuelve a pulsarlo; para seguir, otra vez.' }),
        el('p', { text: 'Después de cada jugada, la aplicación la repite con su número.' }),
        el('p', { text: 'Con el dictado en marcha puedes pulsar «Volver una jugada atrás» y «Borrar la jugada»: el dictado sigue después. «Partida completada» y «Más opciones» paran el dictado.' }),
        el('p', { text: 'En iPhone y iPad, mientras el micrófono está abierto, el teléfono baja el volumen de todo lo demás si no llevas auriculares: el lector de pantalla se oye más bajo, pero las jugadas se apuntan igual. Con auriculares se oye bien. Al salir de la pantalla del dictado, el volumen vuelve.' }),
        el('p', { text: 'Si una llamada u otra aplicación corta el dictado, la aplicación lo dice: pulsa el botón para seguir.' }),
        el('p', { text: 'La primera vez, el teléfono pide permiso para usar el micrófono (es un aviso del propio teléfono) y la aplicación descarga su reconocedor de voz, unos 40 megas. Queda guardado: después el dictado funciona también sin internet.' }),
        el('h3', { text: 'Cómo se dicen las jugadas' }),
        el('p', { text: 'Las columnas son Ana, Bela, César, David, Eva, Félix, Gustavo y Héctor. Ejemplos: «Eva cuatro», «caballo Félix tres», «alfil por César seis», «Eva por David cinco», «enroque corto», «enroque largo», «Eva ocho, corona dama».' }),
        el('p', { text: 'De viva voz no vale decir la letra de la columna («e cuatro», «caballo efe tres»): las letras suenan casi igual unas que otras y se confunden. Escribiendo con el teclado, en Más opciones, sí valen.' }),
        el('p', { text: 'Si dos piezas iguales pueden ir a la misma casilla, di de dónde sale: «caballo de Bela a David dos», «torre de Ana a David uno».' }),
        el('h3', { text: 'Corregir' }),
        el('p', { text: 'Di «volver atrás», o pulsa «Volver una jugada atrás», para retroceder una jugada sin borrarla; si después dices otra jugada, queda como variante. Di «borrar jugada», o pulsa «Borrar la jugada», para quitar la última.' }),
        el('p', { text: 'Si una jugada no hay forma de que la entienda, en «Más opciones» puedes añadirla a mano, eligiéndola de una lista, o escribirla con el teclado («e4», «Cf3»).' }),
        el('h3', { text: 'Terminar' }),
        el('p', { text: 'La partida solo se termina con el botón «Partida completada», nunca con la voz. Si sales sin terminar, la partida queda en el Portapapeles.' }),
        el('p', { class: 'nota', text: 'La voz se reconoce dentro del teléfono, con un reconocedor que solo entiende palabras de ajedrez. Nada de lo que dices se envía a ningún sitio.' })]);
    }
    // ----- Más opciones: lo que se usa poco -----
    function escribir() {
      campo.value = '';
      A.ventana('Escribir las jugadas', [el('form', { class: 'columna', onsubmit: (ev) => { ev.preventDefault(); leerCampo(true); } },
        el('label', { for: 'dicCampo', text: 'Jugadas, una o varias. Por ejemplo: e4 c5 Cf3' }), campo,
        el('button', { type: 'submit', class: 'destacado', text: 'Apuntar' }))], null, 'texto');
      campo.focus();
    }
    /** Piezas (V85): mientras la ventana está abierta no se escucha, para que lo que lee el lector no se tome como jugadas; al cerrarla, sigue. */
    function verPiezas() {
      const siguia = modo && !preparando; if (modo) apagarModo('');
      A.verPiezas(nodo.fen, () => { if (vivo && siguia) encender(); });
    }
    function buscarEnBases() {
      const n = nodo;
      A.Bases.buscarPosicion({ fen: n.fen, fens: [arbol.raiz.fen].concat(N.camino(n).map((x) => x.fen)), volver: () => { if (vivo) masOpciones(); }, alIr: () => { aparte = { arbol, nodo: n, rutaBorrador }; aBuscar = true; } });
    }
    async function masOpciones() {
      // Las ventanas necesitan al lector: el dictado se para; después se sigue con el botón Dictar.
      if (modo) apagarModo('');
      const que = await A.elegir('Más opciones', [
        { texto: 'Añadir una jugada a mano', valor: 'lista' },
        { texto: 'Escribir las jugadas con el teclado', valor: 'escribir' },
        { texto: 'Buscar en mis bases', valor: 'buscar' },
        { texto: 'Cómo funciona', valor: 'ayuda' }]);
      // El informe se envía desde Información, «Enviar un informe de fallos» (un solo informe para toda la aplicación).
      if (que === 'lista') anadir(); else if (que === 'escribir') escribir(); else if (que === 'buscar') buscarEnBases(); else if (que === 'ayuda') ayuda();
    }

    // ----- Terminar: datos de la partida -----
    const dos = (n) => String(n).padStart(2, '0');
    function etiquetasDe() {
      const v = (id) => { const c = A.$('#' + id); return c ? c.value.trim() : ''; }, hoy = new Date();
      const f = v('dicFecha'), fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) ? f.replace(/-/g, '.') : hoy.getFullYear() + '.' + dos(hoy.getMonth() + 1) + '.' + dos(hoy.getDate());
      return { Event: v('dicEvento') || '?', Site: '?', Date: fecha, Round: '?', White: v('dicBlancas') || '?', Black: v('dicNegras') || '?', Result: v('dicRes') || '*' };
    }
    /** La partida, tal como va, queda como partida sin guardar y en el Portapapeles: si se cierra la aplicación, no se pierde. */
    function guardarBorrador() {
      if (!arbol.raiz.hijos.length) { A.borradores.quitar(rutaBorrador); return null; }
      const tags = etiquetasDe(), pgn = N.escribirPGN(arbol, tags, { mios: true });
      const titulo = tags.White !== '?' || tags.Black !== '?' ? (tags.White === '?' ? 'Blancas' : tags.White) + ' contra ' + (tags.Black === '?' ? 'negras' : tags.Black) : 'Partida dictada';
      A.borradores.poner(rutaBorrador, { titulo, base: 0, sucia: true, pgn });
      A.portapapeles.abrir({ ruta: rutaBorrador, titulo, origen: 'Dictado por voz', pgn });
      return rutaBorrador;
    }
    async function terminar() {
      if (modo) apagarModo(''); if (Voz) Voz.cerrarMicro();
      if (!arbol.raiz.hijos.length) { decir('Todavía no hay ninguna jugada apuntada.', true); return; }
      // V60 (Daniel, 21/12/2026): sin pregunta intermedia. Pulsar «Partida completada» lleva directo a los datos; desde ahí se guarda en una base
      // (como al guardar desde cualquier partida), se abre para repasarla o se vuelve al dictado.
      parar(); guardarBorrador();
      const hoy = new Date();
      const cajon = (id, rotulo, valor, tipo) => { const c = el('input', { id, type: tipo || 'text', autocomplete: 'off' }); c.value = valor || ''; return [el('label', { for: id, text: rotulo }), c]; };
      const res = el('select', { id: 'dicRes' },
        el('option', { value: '*', text: 'Sin resultado' }), el('option', { value: '1-0', text: 'Ganan las blancas' }),
        el('option', { value: '0-1', text: 'Ganan las negras' }), el('option', { value: '1/2-1/2', text: 'Tablas' }));
      const fin = new N.Chess(N.finalDeLinea(arbol.raiz).fen);
      if (fin.isCheckmate()) res.value = fin.turn() === 'w' ? '0-1' : '1-0'; else if (fin.isStalemate() || fin.isInsufficientMaterial()) res.value = '1/2-1/2';
      A.titulo('Datos de la partida'); A.btnPiezas.hidden = true;
      zona.replaceChildren(
        el('p', { text: 'Partida de ' + Math.ceil(N.finalDeLinea(arbol.raiz).ply / 2) + ' jugadas. Escribe los datos que quieras; todos se pueden dejar en blanco.' }),
        el('form', { class: 'columna', onsubmit: async (ev) => {
          ev.preventDefault(); if (!guardarBorrador()) return;
          const tags = etiquetasDe(), titulo = tags.White !== '?' || tags.Black !== '?' ? (tags.White === '?' ? 'Blancas' : tags.White) + ' contra ' + (tags.Black === '?' ? 'negras' : tags.Black) : 'Partida dictada';
          const id = await A.Bases.guardar(N.escribirPGN(arbol, tags, { mios: true }), titulo, tags.Event !== '?' ? tags.Event : '');
          if (id == null) return;
          terminada = true; A.borradores.quitar(rutaBorrador); A.reemplazar('juego/' + id);
        } },
          cajon('dicBlancas', 'Blancas'), cajon('dicNegras', 'Negras'), cajon('dicEvento', 'Torneo o motivo'),
          cajon('dicFecha', 'Fecha', hoy.getFullYear() + '-' + dos(hoy.getMonth() + 1) + '-' + dos(hoy.getDate()), 'date'),
          el('label', { for: 'dicRes', text: 'Resultado' }), res,
          el('button', { type: 'submit', class: 'destacado', text: 'Guardar en mis bases de datos' }),
          el('button', { type: 'button', text: 'Repasar la partida sin guardarla', onclick: () => { const ruta = guardarBorrador(); if (ruta) { terminada = true; A.reemplazar(ruta); } } }),
          el('button', { type: 'button', text: 'Seguir dictando', onclick: () => { guardarBorrador(); A.titulo('Dictar partida (beta)', 'Dictar partida'); pantallaDeDictado(); bMicro.focus({ preventScroll: true }); } })),
        el('p', { class: 'nota', text: 'Al guardar eliges la carpeta y la base, y después se abre la partida ya guardada. Si no la guardas, queda en el Portapapeles.' }));
      A.decir('Partida apuntada. Ahora puedes escribir los datos.', { ya: true });
      const b = A.$('#dicBlancas'); if (b) b.focus({ preventScroll: true });
    }

    // ----- Las dos pantallas -----
    // Primero una portada corta, como la del escáner: qué es, que está en pruebas, y dos botones. Las explicaciones largas están en «Cómo funciona».
    const zona = el('div', { class: 'escaner dictado' });
    function portada() {
      zona.replaceChildren(
        el('p', { class: 'nota', text: 'Función en fase beta: está en pruebas y puede fallar.' }),
        el('p', { text: 'Di las jugadas de una partida y la aplicación las apunta. Las columnas se dicen con su nombre: «Eva cuatro», «caballo Félix tres».' }),
        el('p', { class: 'nota', text: 'La primera vez, el teléfono pide permiso para usar el micrófono y se descarga el reconocedor de voz (unos 40 megas). Después funciona sin internet.' }),
        el('div', { class: 'columna' },
          el('button', { type: 'button', class: 'destacado', id: 'dicEmpezar', text: 'Empezar a dictar', onclick: () => { pantallaDeDictado(); bMicro.focus({ preventScroll: true }); alternar(); } }),
          el('button', { type: 'button', id: 'dicAyuda', text: 'Cómo funciona', onclick: ayuda })));
    }
    function pantallaDeDictado() {
      A.btnPiezas.hidden = false; A.btnPiezas.onclick = verPiezas;
      zona.replaceChildren(
        estado,
        el('div', { class: 'escArriba' }, mini.caja), lineaJugadas,
        bMicro, oido,
        el('div', { class: 'botonesDictado' }, bAtras, bBorrar,
          el('button', { type: 'button', id: 'dicTerminar', class: 'destacado', text: 'Partida completada', onclick: terminar }),
          el('button', { type: 'button', id: 'dicMas', text: 'Más opciones', onclick: masOpciones })));
      pintar(); pintarMicro();
    }
    if (seguir) { pantallaDeDictado(); estado.textContent = 'Dictado parado. Pulsa Dictar para seguir.'; A.foco = bMicro; } else portada();
    A.poner(zona); apunta('--- pantalla de dictado abierta (versión 36); reconocedor propio: ' + (root.Voz && root.Voz.disponible() ? 'sí' : 'no') + '; ' + (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches ? 'icono' : 'navegador'));
    return function salir() {
      vivo = false; parar(); clearTimeout(relojCampo);
      document.removeEventListener('visibilitychange', alVolver);
      // Al salir se suelta el reconocedor: ocupa bastante memoria y fuera de aquí no hace falta.
      if (root.Voz) root.Voz.soltar();
      if (!terminada && arbol.raiz.hijos.length && guardarBorrador() && !aBuscar) A.decir('La partida dictada queda en el Portapapeles.', { espera: 900 });
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);

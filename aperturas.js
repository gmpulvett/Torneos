// Nombres de las aperturas en español.
// Lichess los da en inglés («English Opening: Anglo-Indian Defense, Queen's Indian Formation»). Aquí se pasan al español
// con reglas seguras. Lo que no se sabe traducir con certeza no se muestra a medias: el nombre se corta ahí.
// Si no se puede traducir nada, se da el nombre de la familia según el código ECO, que siempre es correcto.
(function () {
  'use strict';

  // ----- Familias por código ECO: [desde, hasta, nombre] -----
  const ECO = [
    ['A00', 'A00', 'Apertura irregular'], ['A01', 'A01', 'Apertura Larsen'], ['A02', 'A03', 'Apertura Bird'], ['A04', 'A09', 'Apertura Réti'],
    ['A10', 'A39', 'Apertura Inglesa'], ['A40', 'A41', 'Apertura de peón de dama'], ['A42', 'A42', 'Defensa Moderna'], ['A43', 'A44', 'Defensa Benoni Antigua'],
    ['A45', 'A46', 'Apertura de peón de dama'], ['A47', 'A47', 'Defensa India de Dama'], ['A48', 'A50', 'Defensa India'], ['A51', 'A52', 'Gambito Budapest'],
    ['A53', 'A55', 'Defensa India Antigua'], ['A56', 'A56', 'Defensa Benoni'], ['A57', 'A59', 'Gambito Volga'], ['A60', 'A79', 'Defensa Benoni Moderna'],
    ['A80', 'A99', 'Defensa Holandesa'],
    ['B00', 'B00', 'Apertura de peón de rey'], ['B01', 'B01', 'Defensa Escandinava'], ['B02', 'B05', 'Defensa Alekhine'], ['B06', 'B06', 'Defensa Moderna'],
    ['B07', 'B09', 'Defensa Pirc'], ['B10', 'B19', 'Defensa Caro-Kann'], ['B20', 'B99', 'Defensa Siciliana'],
    ['C00', 'C19', 'Defensa Francesa'], ['C20', 'C20', 'Apertura de peón de rey'], ['C21', 'C22', 'Apertura del Centro'], ['C23', 'C24', 'Apertura de Alfil'],
    ['C25', 'C29', 'Apertura Vienesa'], ['C30', 'C39', 'Gambito de Rey'], ['C40', 'C40', 'Apertura del caballo de rey'], ['C41', 'C41', 'Defensa Philidor'],
    ['C42', 'C43', 'Defensa Petrov'], ['C44', 'C44', 'Apertura de peón de rey'], ['C45', 'C45', 'Apertura Escocesa'], ['C46', 'C46', 'Apertura de los Tres Caballos'],
    ['C47', 'C49', 'Apertura de los Cuatro Caballos'], ['C50', 'C50', 'Apertura Italiana'], ['C51', 'C52', 'Gambito Evans'], ['C53', 'C54', 'Apertura Italiana'],
    ['C55', 'C59', 'Defensa de los Dos Caballos'], ['C60', 'C99', 'Apertura Española'],
    ['D00', 'D00', 'Apertura de peón de dama'], ['D01', 'D01', 'Ataque Veresov'], ['D02', 'D02', 'Apertura de peón de dama'], ['D03', 'D03', 'Ataque Torre'],
    ['D04', 'D05', 'Sistema Colle'], ['D06', 'D06', 'Gambito de Dama'], ['D07', 'D07', 'Defensa Chigorin'], ['D08', 'D09', 'Contragambito Albin'],
    ['D10', 'D19', 'Defensa Eslava'], ['D20', 'D29', 'Gambito de Dama Aceptado'], ['D30', 'D42', 'Gambito de Dama Rehusado'], ['D43', 'D49', 'Defensa Semieslava'],
    ['D50', 'D69', 'Gambito de Dama Rehusado'], ['D70', 'D79', 'Defensa Neo-Grünfeld'], ['D80', 'D99', 'Defensa Grünfeld'],
    ['E00', 'E00', 'Defensa India'], ['E01', 'E09', 'Apertura Catalana'], ['E10', 'E10', 'Defensa India'], ['E11', 'E11', 'Defensa Bogoindia'],
    ['E12', 'E19', 'Defensa India de Dama'], ['E20', 'E59', 'Defensa Nimzoindia'], ['E60', 'E99', 'Defensa India de Rey'],
  ];
  function familia(eco) {
    eco = String(eco || '').toUpperCase().slice(0, 3);
    if (!/^[A-E]\d\d$/.test(eco)) return '';
    const f = ECO.find((x) => eco >= x[0] && eco <= x[1]); return f ? f[2] : '';
  }

  // ----- Tramos que se traducen enteros -----
  const ENTEROS = {
    'Ruy Lopez': 'Apertura Española', 'London System': 'Sistema Londres', 'Semi-Slav': 'Semieslava', 'Slav': 'Eslava', 'Short Variation': 'Variante Short', 'Main Line': 'Línea principal', 'Italian Game': 'Apertura Italiana', 'Scotch Game': 'Apertura Escocesa', 'Vienna Game': 'Apertura Vienesa',
    'Russian Game': 'Defensa Petrov', "Petrov's Defense": 'Defensa Petrov', 'Center Game': 'Apertura del Centro', "Bishop's Opening": 'Apertura de Alfil',
    'Four Knights Game': 'Apertura de los Cuatro Caballos', 'Three Knights Opening': 'Apertura de los Tres Caballos', 'Two Knights Defense': 'Defensa de los Dos Caballos',
    "Queen's Pawn Game": 'Apertura de peón de dama', "King's Pawn Game": 'Apertura de peón de rey', "King's Pawn Opening": 'Apertura de peón de rey', "Queen's Pawn Opening": 'Apertura de peón de dama',
    "King's Knight Opening": 'Apertura del caballo de rey', "Queen's Gambit": 'Gambito de Dama', "Queen's Gambit Declined": 'Gambito de Dama Rehusado', "Queen's Gambit Accepted": 'Gambito de Dama Aceptado',
    "King's Gambit": 'Gambito de Rey', "King's Gambit Accepted": 'Gambito de Rey Aceptado', "King's Gambit Declined": 'Gambito de Rey Rehusado',
    'Benko Gambit': 'Gambito Volga', 'Benko Gambit Accepted': 'Gambito Volga Aceptado', 'Benko Gambit Declined': 'Gambito Volga Rehusado', 'Budapest Defense': 'Gambito Budapest',
    "King's Indian Attack": 'Ataque Indio de Rey', 'Nimzo-Larsen Attack': 'Apertura Larsen', 'Giuoco Piano': 'Giuoco Piano', 'Giuoco Pianissimo': 'Giuoco Pianissimo',
    'Open': 'Abierta', 'Closed': 'Cerrada', 'Dragon': 'Dragón', 'Accelerated Dragon': 'Dragón Acelerado', 'Hyperaccelerated Dragon': 'Dragón Hiperacelerado', 'Classical': 'Clásica', 'Modern': 'Moderna',
    'Old Sicilian': 'Siciliana Antigua', 'Open Sicilian': 'Siciliana Abierta', 'Closed Sicilian': 'Siciliana Cerrada', 'Open Catalan': 'Catalana Abierta', 'Closed Catalan': 'Catalana Cerrada',
    'Exchange': 'del Cambio', 'Advance': 'del Avance', 'Symmetrical': 'Simétrica', 'Fianchetto': 'Fianchetto', 'Normal': 'Normal', 'Orthodox': 'Ortodoxa',
    'Zukertort Opening': 'Apertura Zukertort', 'Indian Defense': 'Defensa India', 'Indian Game': 'Defensa India', 'Queen\'s Gambit Refused': 'Gambito de Dama Rehusado',
    'Poisoned Pawn Variation': 'Variante del Peón Envenenado', 'Poisoned Pawn': 'Peón Envenenado', 'Hedgehog Defense': 'Defensa Erizo', 'Hedgehog System': 'Sistema Erizo',
    'Hedgehog Variation': 'Variante Erizo', 'Four Pawns Attack': 'Ataque de los Cuatro Peones', 'Three Pawns Attack': 'Ataque de los Tres Peones', 'Two Pawns Attack': 'Ataque de los Dos Peones',
    'Four Knights Variation': 'Variante de los Cuatro Caballos', 'Three Knights Variation': 'Variante de los Tres Caballos', 'Two Knights Variation': 'Variante de los Dos Caballos',
    'Two Knights Attack': 'Ataque de los Dos Caballos', 'Four Knights': 'Cuatro Caballos', 'Three Knights': 'Tres Caballos', 'Two Knights': 'Dos Caballos',
    'Fried Liver Attack': 'Ataque Fegatello', 'Bayonet Attack': 'Ataque Bayoneta', 'Wing Gambit': 'Gambito del Ala', 'Center Attack': 'Ataque Central', 'Central Variation': 'Variante Central',
    'Yugoslav Attack': 'Ataque Yugoslavo', 'English Attack': 'Ataque Inglés', 'Marshall Attack': 'Ataque Marshall', 'Berlin Defense': 'Defensa Berlinesa', 'Berlin Wall': 'Muro de Berlín',
    'Morphy Defense': 'Defensa Morphy', 'Steinitz Defense': 'Defensa Steinitz', 'Open Variations': 'Variantes abiertas', 'Closed Variations': 'Variantes cerradas',
    'Mieses Opening': 'Apertura Mieses', 'Polish Opening': 'Apertura Polaca', 'Hungarian Opening': 'Apertura Húngara', 'Latvian Gambit': 'Gambito Letón', 'Danish Gambit': 'Gambito Danés',
    'Elephant Gambit': 'Gambito Elefante', 'Scotch Gambit': 'Gambito Escocés', 'Vienna Gambit': 'Gambito Vienés', 'Stonewall Attack': 'Ataque Stonewall',
  };

  // ----- Palabra final del tramo: [nombre en español, género] -----
  const CABEZAS = {
    Defense: ['Defensa', 'f'], Opening: ['Apertura', 'f'], Game: ['Apertura', 'f'], Gambit: ['Gambito', 'm'], Countergambit: ['Contragambito', 'm'], 'Counter-Gambit': ['Contragambito', 'm'],
    Variation: ['Variante', 'f'], Attack: ['Ataque', 'm'], System: ['Sistema', 'm'], Formation: ['Formación', 'f'], Line: ['Línea', 'f'], Counterattack: ['Contraataque', 'm'], Trap: ['Trampa', 'f'],
    Setup: ['Esquema', 'm'], Structure: ['Estructura', 'f'],
  };
  // ----- Grupos de palabras, antes de mirar palabra por palabra: [femenino, masculino] -----
  const GRUPOS = {
    "King's Indian": ['India de Rey', 'Indio de Rey'], "Queen's Indian": ['India de Dama', 'Indio de Dama'], 'Old Indian': ['India Antigua', 'Indio Antiguo'],
    'Nimzo-Indian': ['Nimzoindia', 'Nimzoindio'], 'Bogo-Indian': ['Bogoindia', 'Bogoindio'], 'Anglo-Indian': ['Angloindia', 'Angloindio'], 'Neo-Indian': ['Neoindia', 'Neoindio'],
    'East Indian': ['India Oriental', 'Indio Oriental'], 'West Indian': ['India Occidental', 'Indio Occidental'],
    "King's Knight": ['del caballo de rey', 'del caballo de rey'], "Queen's Knight": ['del caballo de dama', 'del caballo de dama'],
    "King's Bishop": ['del alfil de rey', 'del alfil de rey'], "Queen's Bishop": ['del alfil de dama', 'del alfil de dama'],
    "King's Pawn": ['del peón de rey', 'del peón de rey'], "Queen's Pawn": ['del peón de dama', 'del peón de dama'],
    "King's Fianchetto": ['del fianchetto de rey', 'del fianchetto de rey'], "Queen's Fianchetto": ['del fianchetto de dama', 'del fianchetto de dama'],
    'Double Fianchetto': ['del doble fianchetto', 'del doble fianchetto'], 'Semi-Slav': ['Semieslava', 'Semieslavo'], 'Semi-Tarrasch': ['Semi-Tarrasch', 'Semi-Tarrasch'],
    'Caro-Kann': ['Caro-Kann', 'Caro-Kann'], 'Neo-Grünfeld': ['Neo-Grünfeld', 'Neo-Grünfeld'], 'Ruy Lopez': ['Española', 'Español'],
  };
  // ----- Palabras sueltas: [femenino, masculino] -----
  const PALABRAS = {
    Sicilian: ['Siciliana', 'Siciliano'], French: ['Francesa', 'Francés'], English: ['Inglesa', 'Inglés'], Dutch: ['Holandesa', 'Holandés'], Scandinavian: ['Escandinava', 'Escandinavo'],
    Italian: ['Italiana', 'Italiano'], Spanish: ['Española', 'Español'], Scotch: ['Escocesa', 'Escocés'], Vienna: ['Vienesa', 'Vienés'], Russian: ['Rusa', 'Ruso'], Slav: ['Eslava', 'Eslavo'],
    Catalan: ['Catalana', 'Catalán'], Modern: ['Moderna', 'Moderno'], Old: ['Antigua', 'Antiguo'], Classical: ['Clásica', 'Clásico'], Exchange: ['del Cambio', 'del Cambio'],
    Advance: ['del Avance', 'del Avance'], Closed: ['Cerrada', 'Cerrado'], Open: ['Abierta', 'Abierto'], Symmetrical: ['Simétrica', 'Simétrico'], Accelerated: ['Acelerada', 'Acelerado'],
    Delayed: ['Diferida', 'Diferido'], Deferred: ['Diferida', 'Diferido'], Normal: ['Normal', 'Normal'], Orthodox: ['Ortodoxa', 'Ortodoxo'], Fianchetto: ['del Fianchetto', 'del Fianchetto'],
    Indian: ['India', 'Indio'], Hungarian: ['Húngara', 'Húngaro'], Polish: ['Polaca', 'Polaco'], Danish: ['Danesa', 'Danés'], Latvian: ['Letona', 'Letón'], Yugoslav: ['Yugoslava', 'Yugoslavo'],
    Dragon: ['del Dragón', 'del Dragón'], Main: ['Principal', 'Principal'], Positional: ['Posicional', 'Posicional'], Traditional: ['Tradicional', 'Tradicional'], Quiet: ['Tranquila', 'Tranquilo'],
    Solid: ['Sólida', 'Sólido'], Central: ['Central', 'Central'], Reversed: ['Invertida', 'Invertido'], Berlin: ['Berlinesa', 'Berlinés'], Swiss: ['Suiza', 'Suizo'], Czech: ['Checa', 'Checo'],
    Dutch_: ['', ''], Lithuanian: ['Lituana', 'Lituano'], Norwegian: ['Noruega', 'Noruego'], Swedish: ['Sueca', 'Sueco'], Portuguese: ['Portuguesa', 'Portugués'], Icelandic: ['Islandesa', 'Islandés'],
    German: ['Alemana', 'Alemán'], Austrian: ['Austriaca', 'Austriaco'], Bulgarian: ['Búlgara', 'Búlgaro'], Romanian: ['Rumana', 'Rumano'], Ukrainian: ['Ucraniana', 'Ucraniano'],
    American: ['Americana', 'Americano'], Argentine: ['Argentina', 'Argentino'], Mexican: ['Mexicana', 'Mexicano'], Cambridge: ['Cambridge', 'Cambridge'], Improved: ['Mejorada', 'Mejorado'],
    Hypermodern: ['Hipermoderna', 'Hipermoderno'], Hyperaccelerated: ['Hiperacelerada', 'Hiperacelerado'], Royal: ['Real', 'Real'], Standard: ['Estándar', 'Estándar'],
  };
  delete PALABRAS.Dutch_;
  // Palabras inglesas corrientes que, si quedan sin traducir, obligan a cortar el nombre ahí.
  const INGLESAS = new Set(('the with of and for to in on at by or without line lines variation variations defense attack opening game gambit system accepted declined refused main old new modern ' +
    'classical exchange advance closed open knight knights bishop bishops rook queen king pawn pawns reversed delayed accelerated deferred normal improved wing center central double triple two three ' +
    'four five flank poisoned dragon hedgehog trap counterattack anti semi symmetrical quiet sharp long short early late standard rare positional traditional solid mainline sideline deviation continuation ' +
    'retreat push storm bayonet spike rush castling kingside queenside side other fully totally intended lesser greater little big great giant dark light indian accelerated formation setup structure ' +
    'countergambit move order transposition complex bind wall liver fried monkey bum frog elephant crab hippopotamus orangutan sodium grob spider toilet halloween tennison fishing pole rat lizard ' +
    'white black blackmar square squares defence anti- neo ultra super mad dog cow snake vulture clam bongcloud noah ark hanging pawns isolated').split(' '));

  function tramo(t) {
    t = t.trim(); if (!t) return '';
    if (ENTEROS[t] != null) return ENTEROS[t];
    // Jugadas dentro del nombre («with e4», «5.Bg5»): no se traducen; se corta.
    if (/\d/.test(t)) return null;
    let palabras = t.split(/\s+/), cola = '';
    const ult = palabras[palabras.length - 1];
    if ((ult === 'Accepted' || ult === 'Declined' || ult === 'Refused') && palabras.length > 2) { cola = ult === 'Accepted' ? 'Aceptado' : 'Rehusado'; palabras = palabras.slice(0, -1); }
    const cabeza = CABEZAS[palabras[palabras.length - 1]];
    if (!cabeza || palabras.length < 2) {
      // Sin palabra final conocida: solo vale si son todo nombres propios (Najdorf, Scheveningen, Paulsen…).
      if (cola || palabras.some((p) => PALABRAS[p] || INGLESAS.has(p.toLowerCase().replace(/'s$/, '')) || /'s$/.test(p) && INGLESAS.has(p.toLowerCase()))) return null;
      return palabras.join(' ');
    }
    if (cola && cabeza[1] !== 'm') return null;
    const g = cabeza[1] === 'f' ? 0 : 1;
    let resto = palabras.slice(0, -1).join(' ');
    const partes = [];
    // Primero los grupos de varias palabras; lo que quede, palabra por palabra.
    const trozos = []; let pend = resto;
    while (pend) {
      const clave = Object.keys(GRUPOS).find((k) => pend === k || pend.startsWith(k + ' '));
      if (clave) { trozos.push({ g: clave }); pend = pend.slice(clave.length).trim(); continue; }
      const i = pend.indexOf(' '); trozos.push({ p: i < 0 ? pend : pend.slice(0, i) }); pend = i < 0 ? '' : pend.slice(i + 1).trim();
    }
    const propios = [], adjetivos = [];
    for (const z of trozos) {
      if (z.g) { adjetivos.push(GRUPOS[z.g][g]); continue; }
      const p = z.p;
      if (PALABRAS[p]) { adjetivos.push(PALABRAS[p][g]); continue; }
      const limpio = p.replace(/'s$/, '').replace(/s'$/, 's');
      if (INGLESAS.has(limpio.toLowerCase()) || !/^[A-ZÀ-Ý]/.test(limpio)) return null;
      propios.push(limpio);
    }
    // «Variante Najdorf», «Defensa India de Rey», «Ataque Inglés», «Variante Clásica del Cambio».
    const sueltos = adjetivos.filter((a) => !/^del? /.test(a)), conDe = adjetivos.filter((a) => /^del? /.test(a));
    if (sueltos.length > 2 || (propios.length && sueltos.length > 1)) return null;
    partes.push(cabeza[0], ...propios, ...sueltos.reverse(), ...conDe);
    if (cola) partes.push(cola);
    return partes.join(' ');
  }

  /** El nombre de Lichess, en español. Si no se puede traducir ni el principio, devuelve ''. */
  function traducir(nombre) {
    nombre = String(nombre || '').trim(); if (!nombre || nombre === '?') return '';
    const dos = nombre.indexOf(':'), fam = tramo(dos < 0 ? nombre : nombre.slice(0, dos));
    if (!fam) return '';
    if (dos < 0) return fam;
    const hechos = [];
    for (const t of nombre.slice(dos + 1).split(',')) { const x = tramo(t); if (!x) break; hechos.push(/^del? /.test(x) ? 'Variante ' + x : x); }
    return fam + (hechos.length ? ': ' + hechos.join(', ') : '');
  }

  /** Lo que se enseña en los datos de la partida: nombre en español; si no lo hay, la familia del código ECO. */
  function nombre(eco, opening) { return traducir(opening) || familia(eco); }

  window.Aperturas = { nombre, traducir, familia };
})();

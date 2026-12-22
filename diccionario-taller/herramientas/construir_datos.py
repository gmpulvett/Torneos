#!/usr/bin/env python3
"""Construye los datos internos de Diccionario Pro (uso sin internet).

Entradas (todas libres):
  - doozan/spanish_data  (Wiktionary, CC-BY-SA): formas y lemas
  - hermitdave/FrequencyWords es_50k (CC-BY-SA): frecuencias
  - LibreOffice th_es_v2.dat (RLA-ES, LGPL): sinonimos
  - OMW MCR (CC-BY): definiciones de reserva
  - marcboquet/spanish-names (INE): nombres propios
  - opcional: wikcionario.tsv (Wikcionario en espanol, CC-BY-SA): definiciones

Salidas en app/datos/ (codificadas en Latin-1, ordenadas por bytes):
  formas.bin   forma \t dígitoFrecuencia + info ; ...
  defs.bin     lema \t pos:definicion | ...
  sinos.bin    lema \t grupo1 | grupo2   (palabras separadas por coma)
  nombres.bin  clave en minusculas \t Forma Correcta
"""
import csv, re, sys, os, math, unicodedata, collections, json

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAL = os.path.join(RAIZ, 'app', 'datos')
D = '/home/claude/doozan/spanish_data'
DAT = '/home/claude/datos'
NOM = '/home/claude/marcboquet/spanish-names'
os.makedirs(SAL, exist_ok=True)

def latin1(s):
    try:
        s.encode('latin-1'); return True
    except UnicodeEncodeError:
        return False

def sin_tildes(s):
    s = s.replace('ñ', '\0').replace('Ñ', '\1')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')
    return s.replace('\0', 'ñ').replace('\1', 'Ñ')

LETRAS = re.compile(r"^[a-záéíóúüñ]+$")

# ---------- 1. grafias malas segun Wiktionary ----------
MALA = re.compile(r'^(misspelling|obsolete (spelling|form)|archaic (spelling|form)|pronunciation spelling|'
                  r'eye dialect|nonstandard (spelling|form)|superseded spelling|dated (spelling|form)|'
                  r'rare (spelling|form)|censored spelling|filter-avoidance spelling|slang spelling|'
                  r'uncommon form|\{\{es-superseded spelling)')
MALA_Q = re.compile(r'\b(obsolete|archaic|misspelling|nonstandard|proscribed)\b')
malas = set()        # (palabra,pos)
buenas = set()
cab = None; pos = None; glosas = []
def cierra():
    if cab is None or pos is None or not glosas: return
    if all(g for g in glosas):
        malas.add((cab, pos))
    else:
        buenas.add((cab, pos))
with open(os.path.join(D, 'es-en.data'), encoding='utf8') as f:
    siguiente_cab = True
    ultima = None
    for linea in f:
        linea = linea.rstrip('\n')
        if linea == '_____':
            cierra(); cab = None; pos = None; glosas = []; siguiente_cab = True; continue
        if siguiente_cab:
            cab = linea; siguiente_cab = False; continue
        if linea.startswith('pos: '):
            cierra(); pos = linea[5:].strip(); glosas = []; continue
        t = linea.strip()
        if t.startswith('gloss: '):
            glosas.append(bool(MALA.match(t[7:])))
        elif t.startswith('q: ') and glosas and MALA_Q.search(t):
            glosas[-1] = True
    cierra()
malas -= buenas
malas_pal = {w for (w, p) in malas if not any((w, q) in buenas for q in
             ('n','v','adj','adv','prep','conj','pron','interj','num','determiner','art','contraction','part','particle'))}
print('grafias malas:', len(malas_pal))

# ---------- 2. frecuencias ----------
frec = {}
for linea in open(os.path.join(DAT, 'es_50k.txt'), encoding='utf8'):
    p = linea.split()
    if len(p) == 2: frec[p[0]] = int(p[1])
def dig(w):
    c = frec.get(w, 0)
    if c <= 0: return 0
    return max(1, min(9, int(round(math.log10(c) * 1.3))))

# ---------- 3. verbos a conservar ----------
lemas_frec = set()
for i, r in enumerate(csv.reader(open(os.path.join(D, 'frequency.csv'), encoding='utf8'))):
    if i: lemas_frec.add((r[1], r[2]))
dic_lo = set()
for l in open(os.path.join(DAT, 'es_ES.dic'), encoding='utf8', errors='replace'):
    w = l.split('/')[0].strip()
    dic_lo.add(w)
    if w.endswith('se'): dic_lo.add(w[:-2])

CLIT = r'(?:me|te|se|lo|la|le|nos|os|los|las|les)'
RE_CLIT = re.compile(r'^(.+?)(' + CLIT + r'{1,3})$')

POSMAP = {'n': 'n', 'adj': 'a', 'adv': 'r', 'v': 'v', 'prep': 'o', 'conj': 'o', 'pron': 'o',
          'determiner': 'o', 'art': 'o', 'num': 'o', 'interj': 'j', 'contraction': 'o',
          'part': 'o', 'particle': 'o'}
PART_IRR = {'hecho','dicho','visto','puesto','escrito','abierto','roto','vuelto','muerto','cubierto',
            'resuelto','frito','impreso','satisfecho','provisto','suelto','absuelto','disuelto',
            'descrito','inscrito','suscrito','prescrito','transcrito','descubierto','devuelto',
            'envuelto','revuelto','compuesto','dispuesto','expuesto','impuesto','opuesto','propuesto',
            'supuesto','repuesto','depuesto','pospuesto','antepuesto','contrapuesto','previsto',
            'revisto','deshecho','rehecho','contradicho','predicho','bendito','maldito','ido','sido'}

CORTAS_OK = set('ñu té ion ohm eme efe eñe emú ají ex fe pi ni re mi fa la si do sol uve ele ene ese ere ge be ce de pe te cu ka equis ojo oso osa uva uña ala ola ole olé ajo ano año era eje eco ego ira oca oro ora ova pus ras red res rey ron ruin sed ser sur tez tic tos tul vid voz yen zar zoo'.split())
entradas = collections.defaultdict(dict)   # forma -> {tag: lema}
formas_verbo = collections.defaultdict(set)  # lema -> formas
bruto = []
with open(os.path.join(D, 'es_allforms.csv'), encoding='utf8') as f:
    for linea in f:
        p = linea.rstrip('\n').split(',')
        if len(p) < 3: continue
        forma, pos, lema = p[0], p[1], p[2]
        if pos not in POSMAP: continue
        if not LETRAS.match(forma) or not LETRAS.match(lema): continue
        cands = [l for l in p[2:] if LETRAS.match(l) and (l, pos) not in malas]
        if pos == 'v':
            inf = [l for l in cands if re.search(r'(ar|er|ir|ír)$', l) and l != forma]
            if (forma, pos) in malas and not inf: continue
            cands = inf or cands
            cands = sorted(cands, key=lambda l: -(frec.get(l, 0) + (1 if l in dic_lo else 0)))
        elif (forma, pos) in malas: continue
        if not cands: continue
        lema = cands[0]
        if pos == 'v' and len(cands) > 1:
            for l_ in cands[1:]: bruto.append((forma, pos, l_))
        if len(forma) <= 3 and pos != 'v':
            if not re.search(r'[aeiouáéíóú]', forma): continue
            if len(forma) == 1 and forma not in 'aeouy': continue
            if frec.get(forma, 0) < 3000 and forma not in CORTAS_OK: continue
        bruto.append((forma, pos, lema))
        if pos == 'v': formas_verbo[lema].add(forma)

verbos_ok = set()
for lema in formas_verbo:
    if not re.search(r'(ar|er|ir|ír)$', lema): continue
    if (lema, 'v') in lemas_frec or lema in dic_lo or frec.get(lema, 0) > 0:
        verbos_ok.add(lema)
print('verbos conservados:', len(verbos_ok), 'de', len(formas_verbo))

NO_CLIT = {'fuese', 'vale', 'sale', 'este', 'cante'}
def es_clitica(forma, lema):
    if forma in NO_CLIT or forma == lema: return False
    fs = formas_verbo[lema]
    for m in re.finditer(r'(?=((?:me|te|se|nos|os|los|las|les|lo|la|le){1,3})$)', forma):
        pron = m.group(1); base0 = forma[:len(forma) - len(pron)]
        if len(base0) < 2: continue
        base = sin_tildes(base0)
        if base == sin_tildes(lema) or re.search(r'(ando|iendo|yendo)$', base) and (base in fs or base0 in fs): return True
        raiz_ = lema[:-2]
        if base0 == base and base == raiz_ + {'ar': 'a', 'er': 'e', 'ir': 'i'}.get(lema[-2:], '?') and not pron.startswith('se') and 'se' not in pron[2:]:
            return True      # voseo con pronombre (avisame): fuera; la forma general lleva tilde (avísame)
        if base in fs or base0 in fs or (base.endswith('mo') and base + 's' in fs):
            silabas = len(re.findall(r'[aeiouáéíóúü]+', base))
            if base0 != base or forma != sin_tildes(forma) or silabas == 1: return True
    return False

def tipo_verbo(forma, lema):
    if forma == lema: return 'i'
    raiz = lema[:-2]
    if lema.endswith('ar'):
        if forma == raiz + 'ando': return 'g'
    elif re.search(r'(iendo|yendo)$', forma) and len(forma) >= len(lema) + 2: return 'g'
    if forma in PART_IRR or any(forma.endswith(x) for x in PART_IRR if len(x) > 4 and forma[-len(x):] == x):
        return 'p'
    regs = [raiz + 'ado'] if lema.endswith('ar') else [raiz + 'ido', raiz + 'ído']
    if forma in regs: return 'p'
    for r_ in regs:
        if forma in (r_[:-1] + 'a', r_[:-1] + 'os', r_[:-1] + 'as'): return 'q'   # participio flexionado
    for x in PART_IRR:
        for suf in ('a', 'os', 'as'):
            if forma == x[:-1] + suf or (len(x) > 4 and forma.endswith(x[:-1] + suf)):
                return 'q'
    return 'v'

def cod_lema(forma, lema):
    k = 0
    while k < len(forma) and k < len(lema) and forma[k] == lema[k]: k += 1
    quitar = len(forma) - k
    if quitar == 0 and len(lema) == len(forma): return ''
    return str(quitar) + lema[k:]

n_clit = 0
for forma, pos, lema in bruto:
    if pos == 'v':
        if lema not in verbos_ok: continue
        if es_clitica(forma, lema): n_clit += 1; continue
        tag = tipo_verbo(forma, lema)
    else:
        tag = POSMAP[pos]
    if not latin1(forma) or not latin1(lema): continue
    d = entradas[forma]
    if tag not in d: d[tag] = lema
    elif tag == 'v' and lema != d[tag] and frec.get(lema, 0) > frec.get(d[tag], 0): d[tag] = lema
print('formas cliticas omitidas:', n_clit)

# palabras gramaticales imprescindibles que podrian faltar
for w in ('vosotros','vosotras'): entradas[w]['o'] = w
for w in ('al','del','y','e','o','u','a','de','que','no','sí','si','ya','muy','más','pero','porque','pues',
          'ok','vale','wasap','whatsapp','email','internet','web','app','chat','wifi','online','link','selfi','selfie',
          'tuit','bloguero','clic','emoji','podcast','streaming','software','hardware','móvil','celular'):
    if w not in entradas and latin1(w): entradas[w]['o' if len(w) < 6 else 'n'] = w

# palabras de la capa propia (escrita a mano) que el lexico no trae: muchas son de America («parquear», «pichirre»)
import glob as _glob
def _conj_ar(inf):
    r = inf[:-2]
    re_ = r[:-1] + 'qu' if r.endswith('c') else r + 'u' if r.endswith('g') else r[:-1] + 'c' if r.endswith('z') else r
    fs = {inf: 'i', r + 'ando': 'g'}
    for t in ('ado', 'ada', 'ados', 'adas'): fs[r + t] = 'p'
    for t in ('o', 'as', 'a', 'amos', 'an', 'aste', 'ó', 'aron', 'aba', 'abas', 'ábamos', 'aban', 'aré', 'arás', 'ará', 'aremos', 'arán',
              'aría', 'arías', 'aríamos', 'arían', 'ara', 'aras', 'áramos', 'aran'): fs.setdefault(r + t, 'v')
    for t in ('é', 'e', 'es', 'emos', 'en'): fs.setdefault(re_ + t, 'v')
    return fs
n_prop = 0
for _f in sorted(_glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'propio', '*.txt'))):
    if os.path.basename(_f) == 'LEEME.txt': continue
    for _l in open(_f, encoding='utf8'):
        _p = [x.strip() for x in _l.strip().split('|')]
        if len(_p) < 5 or _l.startswith('#') or _p[1] not in ('v', 'n', 'a', 'r', 'x'): continue
        for _w in [_p[0]] + [x.strip() for x in _p[-1].split(',')]:
            _w = _w.lower()
            if not _w or ' ' in _w or _w.endswith('rse') or _w in entradas or not latin1(_w) or not re.match(r'^[a-záéíóúüñ]+$', _w): continue
            _c = _p[1]
            if _c == 'v':
                if _w.endswith('ar'):
                    for _fo, _t in _conj_ar(_w).items():
                        if _fo not in entradas: entradas[_fo][_t] = _w
                elif _w.endswith(('er', 'ir')): entradas[_w]['i'] = _w
                else: continue
            elif _c in ('n', 'a'):
                entradas[_w][_c] = _w
                _pl = _w + ('s' if _w[-1] in 'aeiouáéó' else 'es')
                if _pl not in entradas: entradas[_pl][_c] = _w
                if _c == 'a' and _w.endswith('o'):
                    for _fo in (_w[:-1] + 'a', _w[:-1] + 'as'):
                        if _fo not in entradas: entradas[_fo][_c] = _w
            else: entradas[_w]['r' if _c == 'r' else 'o'] = _w
            n_prop += 1
print('palabras de la capa propia anadidas al lexico:', n_prop)

nombres_claves = set()
for _f in ('hombres.csv', 'mujeres.csv'):
    for _i, _r in enumerate(csv.reader(open(os.path.join(NOM, _f), encoding='utf8'))):
        if 0 < _i <= 1500:
            for _t in _r[0].split(): nombres_claves.add(_t.lower())
# formas validas segun el diccionario ortografico libre (RLA-ES) que faltan en Wiktionary
n_h = 0
hpath = os.path.join(DAT, 'hunspell_formas.txt')
if os.path.exists(hpath):
    hs = set(open(hpath, encoding='utf8').read().split())
    def hereda(w):
        for quita, pon in (('s', ''), ('es', ''), ('a', 'o'), ('as', 'o'), ('os', 'o'), ('as', 'a'), ('ces', 'z'), ('a', ''), ('as', '')):
            if w.endswith(quita):
                b_ = w[:len(w) - len(quita)] + pon
                if b_ in entradas:
                    d_ = {t: l for t, l in entradas[b_].items() if t in 'na'}
                    if d_: return d_
        return None
    for w in sorted(hs):
        if w in entradas or not LETRAS.match(w) or not latin1(w): continue
        if w in nombres_claves: continue
        mc = re.match(r'^(.{2,}?)((?:me|te|se|nos|os|los|las|les|lo|la|le){1,3})$', w)
        if mc:
            salta = False
            for mm in re.finditer(r'(?=((?:me|te|se|nos|os|los|las|les|lo|la|le){1,3})$)', w):
                b0 = w[:len(w) - len(mm.group(1))]
                for bb in (b0, sin_tildes(b0)):
                    if bb in entradas and any(t in 'ivg' for t in entradas[bb]) and (w != sin_tildes(w) or bb != b0 or len(re.findall(r'[aeiouáéíóúü]+', bb)) == 1 or 'i' in entradas[bb] or 'g' in entradas[bb]): salta = True
            if salta: continue
        if len(w) <= 3: continue
        h_ = hereda(w)
        if h_: entradas[w].update(h_); n_h += 1
        elif frec.get(w, 0) > 0:
            plano = sin_tildes(w); mejor = False
            for i_, ch in enumerate(plano):
                if ch in 'aeiou':
                    v_ = plano[:i_] + 'áéíóú'['aeiou'.index(ch)] + plano[i_ + 1:]
                    if v_ != w and v_ in entradas and frec.get(v_, 0) > 3 * frec.get(w, 0): mejor = True
            if not mejor: entradas[w]['z'] = w; n_h += 1
print('formas anadidas del diccionario ortografico:', n_h)

lineas = []
for forma in entradas:
    info = ';'.join(t + cod_lema(forma, l) for t, l in sorted(entradas[forma].items()))
    lineas.append(forma.encode('latin-1') + b'\t' + str(dig(forma)).encode() + info.encode('latin-1'))
lineas.sort()
with open(os.path.join(SAL, 'formas.bin'), 'wb') as f:
    f.write(b'\n'.join(lineas) + b'\n')
print('formas:', len(lineas), 'bytes', sum(len(x) + 1 for x in lineas))

# ---------- 4. nombres propios ----------
nombres = {}
def pon_nombre(w, peso=1):
    k = w.lower()
    if not latin1(w) or not re.match(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$", w): return
    if k not in nombres or peso > nombres[k][1]: nombres[k] = (w, peso)
prop_wikt = {}
with open(os.path.join(D, 'es_allforms.csv'), encoding='utf8') as f:
    for linea in f:
        p = linea.rstrip('\n').split(',')
        if len(p) >= 3 and p[1] == 'prop' and re.match(r'^[A-ZÁÉÍÓÚÑ][a-záéíóúüñ]+$', p[0]) and (p[0],'prop') not in malas:
            prop_wikt[sin_tildes(p[0]).lower()] = p[0]
            pon_nombre(p[0], 5)
def titulo(w):
    return w[:1].upper() + w[1:].lower()
for fich, tope in (('hombres.csv', 1500), ('mujeres.csv', 1500), ('apellidos.csv', 3000)):
    for i, r in enumerate(csv.reader(open(os.path.join(NOM, fich), encoding='utf8'))):
        if i == 0 or i > tope: continue
        for trozo in r[0].split():
            if len(trozo) < 3: continue
            t = titulo(trozo)
            t = prop_wikt.get(sin_tildes(t).lower(), t)
            pon_nombre(t, 3)
EXTRA = '''WhatsApp Google YouTube Facebook Instagram TikTok Telegram Gmail Zoom Netflix Amazon Spotify
Twitter Wikipedia iPhone iPad Android Windows Apple Microsoft Samsung Uber PayPal Bizum Skype
Caracas Maracaibo Valencia Barquisimeto Maracay Mérida Cumaná Maturín Barcelona Madrid Sevilla
Zaragoza Málaga Murcia Bilbao Alicante Córdoba Valladolid Vigo Gijón Granada Oviedo Pamplona
Bogotá Medellín Cali Lima Quito Guayaquil Santiago Montevideo Asunción Guadalajara Monterrey
Tijuana Puebla Miami Lisboa París Londres Roma Berlín Moscú Pekín Tokio Navidad Venezuela'''
for w in EXTRA.split(): pon_nombre(w, 9)
# formas correctas con tilde para nombres muy comunes que el INE da sin tilde
for w in '''José María Jesús Ángel Ramón Andrés Joaquín Tomás Agustín Martín Sebastián Julián Nicolás Adrián
Iván Rubén Raúl Óscar Víctor Héctor César Félix Simón Germán Fermín Benjamín Valentín Moisés Elías Matías
Lucía Sofía Inés Mónica Verónica Ángela Ángeles Rocío Belén Begoña Concepción Encarnación Asunción
Purificación Natalia Estefanía Noelia Bárbara Débora Míriam Fátima Águeda Úrsula Noemí Salomé
García González Rodríguez Fernández López Martínez Sánchez Pérez Gómez Jiménez Hernández Díaz Álvarez
Muñoz Gutiérrez Ramírez Vázquez Domínguez Suárez Núñez Méndez Márquez Velázquez Benítez Peña León
Cortés Guzmán Garzón Bermúdez Chávez Estévez Meléndez Galán Millán Marín Rincón Simón Durán Beltrán
Roldán Sáez Sáenz Saéz Ibáñez Yáñez Ordóñez Cáceres Valdés Solís Avilés Andújar Aragón Calderón'''.split():
    pon_nombre(w, 8)
FORZAR = set('maría josé jesús andrés tomás joaquín agustín sebastián julián nicolás adrián iván rubén raúl óscar víctor héctor lucía sofía inés mónica verónica natalia estefanía noelia débora míriam fátima noemí salomé garcía gonzález rodríguez fernández lópez martínez sánchez pérez gómez jiménez hernández díaz álvarez muñoz gutiérrez ramírez vázquez domínguez suárez núñez méndez márquez velázquez benítez chávez estévez meléndez bermúdez ibáñez yáñez ordóñez whatsapp google youtube facebook instagram tiktok telegram gmail netflix spotify twitter wikipedia iphone ipad android microsoft samsung paypal caracas maracaibo barquisimeto maracay cumaná maturín madrid sevilla zaragoza málaga murcia bilbao alicante valladolid vigo gijón oviedo pamplona bogotá medellín quito guayaquil montevideo guadalajara monterrey tijuana miami lisboa parís londres berlín moscú pekín tokio venezuela'.split())
en_lex = sorted(k for k, v in nombres.items() if v[1] >= 8 and k in entradas)
print('nombres seguros que tambien son palabras:', ' '.join(en_lex))
lin = sorted(k.encode('latin-1') + b'\t' + (b'*' if (v[1] >= 8 and (k not in entradas or k in FORZAR)) else b'') + v[0].encode('latin-1') for k, v in nombres.items())
with open(os.path.join(SAL, 'nombres.bin'), 'wb') as f:
    f.write(b'\n'.join(lin) + b'\n')
print('nombres:', len(lin))

# ---------- 5. sinonimos ----------
sinos = collections.OrderedDict()
with open(os.path.join(DAT, 'th_es_v2.dat'), encoding='latin-1') as f:
    f.readline()
    actual = None
    for linea in f:
        linea = linea.rstrip('\n')
        if not linea: continue
        if not linea.startswith('-|') and '|' in linea and not linea.startswith('('):
            actual = linea.split('|')[0].strip()
            sinos.setdefault(actual, [])
        elif actual is not None and '|' in linea:
            pal = [x.strip() for x in linea.split('|')[1:] if x.strip()]
            pal = [re.sub(r'\s*\(.*?\)\s*', '', x) for x in pal]
            pal = [x for x in pal if x and x.lower() != actual.lower() and latin1(x) and ',' not in x]
            visto = set(); u = []
            for x in pal:
                if x not in visto: visto.add(x); u.append(x)
            if u: sinos[actual].append(u)
# Wikcionario: sus grupos van primero (una acepcion cada uno, la mas corriente delante)
wks = os.path.join(DAT, 'wikcionario_sinos.tsv')
n_wks = 0
if os.path.exists(wks):
    for linea in open(wks, encoding='utf8'):
        k, _, v = linea.rstrip('\n').partition('\t')
        if not v or not latin1(linea): continue
        nuevos = [g.split(',') for g in v.split('|')]
        viejos = sinos.get(k, [])
        # un grupo viejo que ya esta contenido en uno nuevo sobra
        viejos = [g for g in viejos if not any(set(x.lower() for x in g) <= set(y.lstrip('*') for y in n) for n in nuevos)]
        sinos[k] = nuevos + [['#']] + viejos; n_wks += 1   # «#» separa lo del Wikcionario de lo demas
print('sinonimos del wikcionario:', n_wks)
lin = []
for k, grupos in sinos.items():
    if not grupos or not latin1(k) or '\t' in k: continue
    lin.append(k.lower().encode('latin-1') + b'\t' + '|'.join(','.join(g) for g in grupos).encode('latin-1'))
lin = sorted(set(lin))
# claves duplicadas tras minusculas: fusionar
fus = collections.OrderedDict()
for l in lin:
    k, v = l.split(b'\t', 1)
    fus[k] = fus[k] + b'|' + v if k in fus else v
lin = [k + b'\t' + v for k, v in sorted(fus.items())]
with open(os.path.join(SAL, 'sinos.bin'), 'wb') as f:
    f.write(b'\n'.join(lin) + b'\n')
print('sinonimos:', len(lin), 'bytes', sum(len(x) + 1 for x in lin))

# ---------- 6. definiciones ----------
defs = collections.defaultdict(list)   # lema -> [(pos, texto)]
fuente = 'wordnet'
wk = os.path.join(DAT, 'wikcionario.tsv')
if os.path.exists(wk):
    fuente = 'wikcionario'
    for linea in open(wk, encoding='utf8'):
        p = linea.rstrip('\n').split('\t')
        if len(p) < 3: continue
        lema, pos, texto = p[0], p[1], p[2]
        if len(defs[lema]) < 4: defs[lema].append((pos, texto))
# WordNet (MCR) como reserva para lo que falte
POSW = {'n': 'sustantivo', 'v': 'verbo', 'a': 'adjetivo', 'r': 'adverbio', 's': 'adjetivo'}
syn_def = {}; syn_lem = collections.defaultdict(list)
for linea in open(os.path.join(DAT, 'wn-data-spa.tab'), encoding='utf8'):
    p = linea.rstrip('\n').split('\t')
    if len(p) < 3 or linea.startswith('#'): continue
    if p[1] == 'spa:def' and len(p) >= 4: syn_def.setdefault(p[0], p[3])
    elif p[1] == 'spa:lemma': syn_lem[p[0]].append(p[2])
wn = collections.defaultdict(list)
for s, d in syn_def.items():
    for lema in syn_lem.get(s, []):
        lema = lema.replace('_', ' ').lower()
        wn[lema].append((len(syn_lem[s]), POSW.get(s[-1], ''), d.strip()))
n_wn = 0
for lema, lst in wn.items():
    if lema in defs: continue
    lst.sort(key=lambda x: x[0])
    for _, pos, d in lst[:3]:
        d = d[:1].upper() + d[1:]
        if not d.endswith('.'): d += '.'
        defs[lema].append((pos, d))
    n_wn += 1
lin = []
for lema, lst in defs.items():
    txt = '|'.join((p + ':' + d).replace('\t', ' ').replace('\n', ' ').replace('|', '/') for p, d in lst)
    fila = lema + '\t' + txt
    if not latin1(fila):
        fila = fila.encode('latin-1', 'ignore').decode('latin-1')
    lin.append(fila.encode('latin-1'))
lin.sort()
with open(os.path.join(SAL, 'defs.bin'), 'wb') as f:
    f.write(b'\n'.join(lin) + b'\n')
print('definiciones:', len(lin), 'fuente principal:', fuente, 'de wordnet:', n_wn,
      'bytes', sum(len(x) + 1 for x in lin))
# ---------- 7. capa propia (escrita a mano): sentidos con pistas, definicion y sinonimos ----------
import glob
PRO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'propio')
propio = collections.OrderedDict(); n_sent = 0; malas = []
# primero los archivos generales (su sentido es el mas corriente); despues los de palabras cultas, modernas, de America y de Espana
_orden = lambda f: (os.path.basename(f).startswith(('cultas', 'moderno', 'america', 'espana')), os.path.basename(f))
for fich in sorted(glob.glob(os.path.join(PRO, '*.txt')), key=_orden):
    if os.path.basename(fich) == 'LEEME.txt': continue
    for num, linea in enumerate(open(fich, encoding='utf8'), 1):
        linea = linea.strip()
        if not linea or linea.startswith('#'): continue
        p = [x.strip() for x in linea.split('|')]
        if len(p) == 5 and p[2] == '': p.insert(2, '')      # forma corta de un solo sentido: palabra|clase||definicion|sinonimos
        if len(p) != 6 or p[1] not in ('v', 'n', 'a', 'r', 'x') or not p[0] or (not p[4] and not p[5]) or ';' in linea or not latin1(linea):
            malas.append(os.path.basename(fich) + ':' + str(num) + ' ' + linea[:60]); continue
        pal = p[0].lower()
        limpia = lambda t: ','.join(x.strip() for x in t.split(',') if x.strip())
        d = p[4]
        if d and d[-1] not in '.!?': d += '.'
        if d: d = d[0].upper() + d[1:]
        nuevo = [p[1], p[2], [x for x in limpia(p[3]).lower().split(',') if x], d, [x for x in limpia(p[5]).split(',') if x]]
        # la misma palabra escrita en dos archivos: si es el mismo sentido (misma clase, sinonimos en comun y uno sin etiqueta), se funden
        igual = None
        for v in propio.setdefault(pal, []):
            if v[0] == nuevo[0] and ((v[1] == nuevo[1]) or ((not v[1] or not nuevo[1]) and (set(v[4]) & set(nuevo[4]) or v[3] == nuevo[3]))): igual = v; break
        if igual:
            igual[2] += [x for x in nuevo[2] if x not in igual[2]]; igual[4] += [x for x in nuevo[4] if x not in igual[4]]
            if not igual[3]: igual[3] = nuevo[3]
        else: propio[pal].append(nuevo); n_sent += 1
if malas: print('CAPA PROPIA, lineas mal formadas:', len(malas)); [print('   ', m) for m in malas[:40]]
lin = sorted(k.encode('latin-1') + b'\t' + '|'.join(';'.join([v[0], v[1], ','.join(v[2]), v[3], ','.join(v[4])]) for v in vs).encode('latin-1') for k, vs in propio.items())
with open(os.path.join(SAL, 'propio.bin'), 'wb') as f:
    f.write(b'\n'.join(lin) + b'\n')
print('capa propia: palabras', len(lin), 'sentidos', n_sent, 'bytes', sum(len(x) + 1 for x in lin))
# ---------- 8. indice por sonido: de como suena a como se escribe ----------
# La misma funcion esta en app/js/sonido.js (codigoSonido): si se cambia una, se cambia la otra.
def codigo_sonido(palabra):
    w = palabra.lower()
    for a_, b_ in zip('áéíóú', 'aeiou'): w = w.replace(a_, b_)
    w = re.sub(r'[^a-zñü]', '', w)
    w = w.replace('ch', 'C').replace('ll', 'y').replace('rr', 'r')
    w = re.sub(r'qu(?=[ei])', 'k', w).replace('q', 'k')
    w = w.replace('gü', 'gW').replace('ü', 'u')
    w = re.sub(r'gu(?=[ei])', 'g', w); w = re.sub(r'g(?=[ei])', 'j', w)
    w = re.sub(r'c(?=[ei])', 's', w).replace('c', 'k')
    w = w.replace('z', 's').replace('v', 'b').replace('w', 'u')
    w = re.sub(r'^x', 's', w).replace('x', 'ks').replace('h', '').replace('ñ', 'N')
    w = re.sub(r'y$', 'i', w); w = re.sub(r'^y$', 'i', w)
    w = w.replace('W', 'u'); w = re.sub(r'^ps', 's', w)
    return re.sub(r'(.)\1+', r'\1', w)
con_def = set(defs.keys()) | set(propio.keys())
fon = collections.defaultdict(list)
for forma in entradas:
    if ' ' in forma or len(forma) < 2 or not re.match(r'^[a-záéíóúüñ]+$', forma): continue
    f_ = dig(forma)
    lemas_ = set(entradas[forma].values())
    # palabras corrientes, y tambien las raras que tienen significado en el diccionario
    # de las raras, no entran las formas conjugadas («subyugaríamos»): sí nombres, adjetivos, infinitivos, participios y gerundios
    if f_ < 1 and not (forma in con_def or (lemas_ & con_def and set(entradas[forma]) - {'v'})): continue
    c_ = codigo_sonido(forma)
    if len(c_) >= 2: fon[c_].append((-f_, len(forma), forma))
lin = sorted(k.encode('latin-1') + b'\t' + ','.join(x[2] for x in sorted(v)[:6]).encode('latin-1') for k, v in fon.items())
with open(os.path.join(SAL, 'fon.bin'), 'wb') as f:
    f.write(b'\n'.join(lin) + b'\n')
print('indice por sonido: claves', len(lin), 'bytes', sum(len(x) + 1 for x in lin))
json.dump({'definiciones': fuente, 'formas': len(lineas)}, open(os.path.join(SAL, 'info.json'), 'w'))

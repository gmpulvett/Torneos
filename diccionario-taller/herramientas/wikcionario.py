#!/usr/bin/env python3
"""
Prepara el Wikcionario en espanol (extraccion de kaikki.org, CC-BY-SA) para construir_datos.py.

Entrada:  DATOS/wik/wik.tsv   palabra \t pos \t titulo \t glosa1 \x01 glosa2 ... \t sin1 \x02 sin2 ...
                              (cada glosa puede empezar por "(etiquetas) "; cada sinonimo puede llevar \x03 + numero de acepcion)
Salidas:  DATOS/wikcionario.tsv        lema \t tipo \t texto        (hasta 4 por lema, las mas corrientes primero)
          DATOS/wikcionario_sinos.tsv  lema \t grupo1 | grupo2      (un grupo por acepcion, en el orden del diccionario)
"""
import collections, os, re, sys

DAT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/datos'

# etiquetas en ingles del extractor -> como se dicen (None: se quitan)
ETI = {
    'noun': None, 'adjective': None, 'transitive': None, 'intransitive': None, 'pronominal': None, 'masculine': None,
    'feminine': None, 'plural': None, 'singular': None, 'utci': None, 'utcp': None, 'utca': None, 'utcs': None, 'utcsm': None, 'utcsf': None,
    'impersonal': None, 'reflexive': None, 'countable': None, 'uncountable': None, 'invariable': None, 'also': None, 'usually': None,
    'colloquial': 'coloquial', 'outdated': 'anticuado', 'obsolete': 'en desuso', 'rare': 'poco usado', 'figurative': 'figurado',
    'derogatory': 'despectivo', 'vulgar': 'vulgar', 'literary': 'literario', 'academic': 'culto', 'familiar': 'familiar', 'slang': 'jerga',
    'humorous': 'humorístico', 'euphemistic': 'eufemismo', 'poetic': 'poético', 'rural': 'rural', 'childish': 'infantil', 'formal': 'formal',
    'Spain': 'España', 'Mexico': 'México', 'America': 'América', 'Peru': 'Perú', 'Panama': 'Panamá', 'El-Salvador': 'El Salvador',
    'Costa-Rica': 'Costa Rica', 'Puerto-Rico': 'Puerto Rico', 'Dominican-Republic': 'República Dominicana', 'Andalusia': 'Andalucía',
    'Aragon': 'Aragón', 'Canary-Islands': 'Canarias', 'Latin-America': 'América', 'Central-America': 'Centroamérica',
    'South-America': 'Sudamérica', 'Rio-de-la-Plata': 'Río de la Plata', 'Caribbean': 'Caribe', 'Philippines': 'Filipinas',
    'Equatorial-Guinea': 'Guinea Ecuatorial', 'Leon': 'León', 'Castile': 'Castilla', 'Navarre': 'Navarra', 'Basque-Country': 'País Vasco',
}
# marcas que mandan la acepcion al final (no son el uso corriente)
RARAS = {'anticuado', 'en desuso', 'poco usado', 'vulgar', 'jerga', 'Lunfardo', 'Germanía'}
REGIONES = {'Chile', 'Argentina', 'Venezuela', 'Colombia', 'Cuba', 'Uruguay', 'Honduras', 'Ecuador', 'Bolivia', 'Nicaragua', 'Guatemala',
            'Paraguay', 'México', 'Perú', 'Panamá', 'El Salvador', 'Costa Rica', 'Puerto Rico', 'República Dominicana', 'Andalucía',
            'Aragón', 'Canarias', 'Centroamérica', 'Sudamérica', 'Río de la Plata', 'Caribe', 'Filipinas', 'Guinea Ecuatorial', 'León',
            'Castilla', 'Navarra', 'País Vasco', 'Asturias', 'Murcia', 'Galicia', 'Cantabria', 'Extremadura', 'La Rioja', 'Salamanca', 'Álava'}

TEMAS = {'Derecho', 'Matemáticas', 'Física', 'Medicina', 'Química', 'Música', 'Informática', 'Biología', 'Gastronomía', 'Lingüística',
         'Religión', 'Deporte', 'Economía', 'Anatomía', 'Geometría', 'Astronomía', 'Náutica', 'Milicia', 'Arquitectura', 'Botánica',
         'Zoología', 'Geografía', 'Historia', 'Filosofía', 'Política', 'Gramática', 'Geología', 'Psicología', 'Fútbol', 'Lunfardo', 'Germanía'}
VALIDAS = set(x for x in ETI.values() if x) | REGIONES | TEMAS

FUERA_TITULO = ('forma verbal', 'forma de ', 'forma adjetiva', 'forma sustantiva', 'sufijo', 'prefijo', 'infijo', 'interfijo', 'afijo',
                'letra', 'símbolo', 'refrán', 'sigla', 'abreviatura', 'dígrafo', 'trígrafo', 'contracción', 'elemento compositivo')
FUERA_POS = {'character', 'symbol', 'suffix', 'prefix', 'proverb', 'abbrev', 'infix', 'interfix', 'affix', 'punct', 'circumfix'}
NOMBRE_VACIO = re.compile(r'^(Apellido|Nombre de pila|Nombre propio)\b[^.]{0,40}\.?$', re.I)
PALABRA = re.compile(r"^[a-záéíóúüñ][a-záéíóúüñ' -]*$")

def limpiar(g):
    """Devuelve (marcas, texto) de una glosa; texto '' si no sirve."""
    marcas = []
    m = re.match(r'^\(([^)]*)\)\s*', g)
    if m:
        for e in m.group(1).split(','):
            e = e.strip()
            if not e: continue
            if e in ETI:
                if ETI[e]: marcas.append(ETI[e])
            elif e.replace('-', ' ') in VALIDAS: marcas.append(e.replace('-', ' '))
        g = g[m.end():]
    g = re.sub(r'\^?\(\[cita requerida\]\)|\[cita requerida\]|\[\d+\]', '', g)
    g = re.sub(r'[\u200b-\u200f\u2060-\u2064\ufeff\u00ad]', '', g)
    g = g.replace('“', '"').replace('”', '"').replace('‘', "'").replace('’', "'").replace('—', ', ').replace('–', '-').replace('…', '...')
    g = re.sub(r'\s+', ' ', g).strip(' ;,')
    g = re.sub(r'\s+([.,;:])', r'\1', g)
    if len(g) < 3 or not re.search(r'[a-záéíóúñ]{2}', g): return marcas, ''
    try: g.encode('latin-1')
    except UnicodeEncodeError:
        g = g.encode('latin-1', 'ignore').decode('latin-1'); g = re.sub(r'\s+', ' ', g).strip()
        if re.search(r'\(\s*\)|,\s*,', g): g = re.sub(r'\(\s*\)', '', g).replace(', ,', ',')
    if len(g) > 300:   # para la voz: frases enteras, sin cortar a media palabra
        corte = max(g.rfind('. ', 0, 300), g.rfind('; ', 0, 300))
        g = g[:corte + 1] if corte > 80 else g[:g.rfind(' ', 0, 280)].rstrip(' ,;:') + '.'
    g = g[0].upper() + g[1:]
    if g[-1] not in '.!?': g += '.'
    g = g.rstrip(';') if g.endswith(';') else g
    return marcas, g

def main():
    cuenta = {}
    entradas = collections.OrderedDict()   # lema -> [(tipo, [(orden, marcas, texto, n_acepcion)], {n: [sinonimos]})]
    for linea in open(os.path.join(DAT, 'wik', 'wik.tsv'), encoding='utf8'):
        p = linea.rstrip('\n').split('\t')
        if len(p) < 4: continue
        lema, pos, titulo, glosas = p[0], p[1], p[2].strip(), p[3]
        sins = p[4] if len(p) > 4 else ''
        tl = titulo.lower()
        if pos in FUERA_POS or any(tl.startswith(x) for x in FUERA_TITULO): continue
        propio = pos == 'name'
        clave = lema if propio else lema.lower()
        if not PALABRA.match(clave.lower()) or len(clave) > 40: continue
        # las acepciones se numeran seguidas en toda la pagina de la palabra (los sinonimos apuntan a ese numero);
        # la extraccion guarda como mucho 6 por entrada: si hay 6, la cuenta de las entradas siguientes deja de ser segura
        base, seguro = cuenta.get(clave.lower(), (0, True))
        lista_g = glosas.split('\x01')
        # la cuenta vuelve a empezar en cada etimologia: se nota porque los sinonimos apuntan a numeros ya pasados
        nums = [int(x.partition('\x03')[2]) for x in sins.split('\x02') if x.partition('\x03')[2].isdigit()]
        if base and nums and min(nums) <= base: base, seguro = 0, True
        elif nums and max(nums) > base + max(len(lista_g), 6) + 6: seguro = False
        nueva_etim = base == 0
        cuenta[clave.lower()] = (base + len(lista_g), seguro and len(lista_g) < 6)
        acep = []; de_def = {}
        for n, g in enumerate(lista_g, base + 1):
            marcas, txt = limpiar(g)
            if not txt: continue
            if propio and NOMBRE_VACIO.match(txt): continue
            if re.match(r'^(Grafía|Variante|Forma)\b.{0,25}\b(de|del)\b', txt) and len(txt) < 60 and len(glosas.split('\x01')) > 1: continue
            castigo = (2 if any(x in RARAS for x in marcas) else 0) + (1 if any(x in REGIONES for x in marcas) else 0)
            if marcas: txt = marcas[0][0].upper() + marcas[0][1:] + (', ' + ', '.join(marcas[1:3]) if len(marcas) > 1 else '') + ': ' + txt[0].lower() + txt[1:] if not re.match(r'^[A-ZÁÉÍÓÚÑ]{2}', txt) else txt
            acep.append((castigo, n if seguro else 1000 + n, txt))
            # una definicion que es una lista de palabras («Gustoso, alegre, satisfecho.») da sinonimos de esa acepcion
            if seguro and not marcas and re.match(r'^[A-Za-záéíóúüñÁÉÍÓÚÑ]+(, [a-záéíóúüñ]+){1,3}\.$', txt):
                de_def[n] = [x.strip().lower() for x in txt[:-1].split(',')]
        if not acep: continue
        grupos = collections.OrderedDict()
        for s in sins.split('\x02'):
            if not s: continue
            w, _, n = s.partition('\x03')
            w = re.sub(r'\s*\(.*?\)\s*', '', w).strip().lower()
            if not w or w == clave.lower() or not PALABRA.match(w) or ',' in w or len(w) > 30: continue
            try: w.encode('latin-1')
            except UnicodeEncodeError: continue
            n = int(n) if n.isdigit() else 0
            if not seguro and n: n += 1000
            if w not in grupos.setdefault(n, []): grupos[n].append(w)
        for n, ws in de_def.items():
            for w in ws:
                if w != clave.lower() and w not in grupos.setdefault(n, []): grupos[n].append(w)
        entradas.setdefault(clave.lower(), []).append((tl, propio, acep, grupos, nueva_etim))

    n_def = n_sin = 0
    with open(os.path.join(DAT, 'wikcionario.tsv'), 'w', encoding='utf8') as fd, \
         open(os.path.join(DAT, 'wikcionario_sinos.tsv'), 'w', encoding='utf8') as fs:
        for lema, tipos in entradas.items():
            # palabra comun antes que nombre propio; dentro de cada tipo, las acepciones corrientes primero
            tipos.sort(key=lambda t: t[1])
            listas = [(tl, sorted(acep)) for tl, _, acep, _, _ in tipos]
            elegidas = []
            cupo = [3] if len(listas) == 1 else [2] + [1] * (len(listas) - 1)
            for (tl, acep), c in zip(listas, cupo):
                for a in acep[:c]:
                    if len(elegidas) < 4: elegidas.append((tl, a[2]))
            if len(elegidas) < 3 and len(listas) > 1:   # hueco libre: mas acepciones del primer tipo
                for a in listas[0][1][2:]:
                    if len(elegidas) < 3: elegidas.insert(2, (listas[0][0], a[2]))
            for tl, txt in elegidas:
                fd.write(lema + '\t' + tl + '\t' + txt + '\n')
            n_def += 1
            gs = []; principal = None
            comunes = [t for t in tipos if not t[1]]
            if comunes:
                primera = min(comunes[0][2])          # la acepcion mas corriente del primer tipo de palabra
                if primera[0] == 0: principal = primera[1]
            etim = 0
            for k, (_, propio, acep, grupos, nueva) in enumerate(tipos):
                if nueva and k: etim += 1
                if propio: continue
                orden = {n: (c, n) for c, n, _ in acep}
                for n in sorted(grupos, key=lambda n: orden.get(n, (1, n))):
                    g = list(grupos[n])
                    if not g or g in gs: continue
                    if n == principal and etim == 0 and not comunes[0][1]: gs.insert(0, ['*' + g[0]] + g[1:])   # «*»: sinonimos del sentido principal
                    else: gs.append(g)
            if gs:
                fs.write(lema + '\t' + '|'.join(','.join(g) for g in gs) + '\n'); n_sin += 1
    print('wikcionario: lemas con definicion', n_def, '- con sinonimos', n_sin)

if __name__ == '__main__':
    main()

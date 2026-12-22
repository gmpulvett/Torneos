#!/usr/bin/env python3
"""Expande el diccionario ortografico libre (LibreOffice es_ES, proyecto RLA-ES) a la lista de formas validas."""
import re, sys, collections
def expandir(aff_path, dic_path):
    pfx = collections.defaultdict(list); sfx = collections.defaultdict(list); cruz = {}
    for l in open(aff_path, encoding='utf8'):
        p = l.split()
        if len(p) >= 5 and p[0] in ('PFX', 'SFX'):
            tipo, flag, quita, pon = p[0], p[1], p[2], p[3]
            cond = p[4]
            cont = ''
            if '/' in pon: pon, cont = pon.split('/', 1)
            if quita == '0': quita = ''
            if pon == '0': pon = ''
            try:
                rx = re.compile((cond + '$') if tipo == 'SFX' else ('^' + cond)) if cond != '.' else None
            except re.error:
                continue
            (sfx if tipo == 'SFX' else pfx)[flag].append((quita, pon, cont, rx))
        elif len(p) == 4 and p[0] in ('PFX', 'SFX'):
            cruz[p[1]] = p[2] == 'Y'
    def ap_s(w, flag):
        for quita, pon, cont, rx in sfx.get(flag, ()):
            if quita and not w.endswith(quita): continue
            if rx and not rx.search(w): continue
            yield (w[:len(w) - len(quita)] if quita else w) + pon, cont
    def ap_p(w, flag):
        for quita, pon, cont, rx in pfx.get(flag, ()):
            if quita and not w.startswith(quita): continue
            if rx and not rx.search(w): continue
            yield pon + w[len(quita):]
    sal = set()
    for i, l in enumerate(open(dic_path, encoding='utf8')):
        if i == 0: continue
        l = l.strip()
        if not l: continue
        w, _, flags = l.partition('/')
        formas = {w}
        for f in flags:
            for d, cont in ap_s(w, f):
                formas.add(d)
                for f2 in cont:
                    for d2, _ in ap_s(d, f2): formas.add(d2)
        con_pref = set()
        for f in flags:
            if f in pfx:
                for x in list(formas):
                    for d in ap_p(x, f): con_pref.add(d)
        sal |= formas | con_pref
    return sal
if __name__ == '__main__':
    s = expandir(sys.argv[1], sys.argv[2])
    ok = [w for w in s if re.match(r'^[a-záéíóúüñ]+$', w)]
    print(len(s), len(ok), file=sys.stderr)
    open(sys.argv[3], 'w', encoding='utf8').write('\n'.join(sorted(ok)) + '\n')

# Copia las cifras públicas de GoatCounter (contador anónimo de Ajedrez en vivo) a la rama «uso», en texto, para leerlas sin navegador.
import html, re, sys, urllib.request, datetime
BASE = 'https://ajedrezenvivo.goatcounter.com/'
import zoneinfo
hoy = datetime.datetime.now(zoneinfo.ZoneInfo('Europe/Madrid')).date()
vistas = [('hoy', hoy, hoy), ('ultimos-7-dias', hoy - datetime.timedelta(days=6), hoy), ('desde-el-inicio', datetime.date(2026, 12, 21), hoy)]
import json
def bajar(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'ajedrezenvivo-uso'}), timeout=60).read().decode('utf-8', 'replace')
def texto(url, h=None):
    h = bajar(url) if h is None else h
    h = re.sub(r'(?is)<(script|style|svg)\b.*?</\1>', ' ', h)
    h = re.sub(r'(?i)<br\s*/?>|</(p|div|tr|li|h\d|td|th|section)>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    lineas = [re.sub(r'[ \t\xa0]+', ' ', l).strip() for l in t.split('\n')]
    return '\n'.join(l for l in lineas if l)
salida = sys.argv[1]
for nombre, a, b in vistas:
    url = f'{BASE}?period-start={a}&period-end={b}'
    with open(f'{salida}/{nombre}.txt', 'w', encoding='utf-8') as f:
        pagina = bajar(url)
        m = re.search(r'js-total-utc[^>]*>\s*([\d.,]+)', pagina); total = re.sub(r'\D', '', m.group(1)) if m else '0'
        partes = []
        # Los recuadros que el panel carga aparte: totales, navegadores, sistemas, países y tamaños de pantalla.
        for n in (1, 4, 5, 6, 8):
            try: partes.append(texto(None, json.loads(bajar(f'{BASE}load-widget?widget={n}&period-start={a}&period-end={b}&total={total}'))['html']))
            except Exception as e: partes.append(f'(recuadro {n}: no se pudo leer: {e})')
        f.write(f'Copiado (UTC): {datetime.datetime.utcnow():%Y-%m-%d %H:%M}\nPeriodo: {a} a {b}\n{url}\n\n' + texto(url, pagina) + '\n\n--- Recuadros ---\n' + '\n\n'.join(partes))

# ----- V80: resumen.txt, ya calculado: dispositivos, sistema, país, visitas por día y promedios. dias.csv guarda cada día para no volver a pedirlo. -----
import csv, os, time, urllib.parse
INICIO, V80 = datetime.date(2026, 12, 21), datetime.date(2026, 12, 22)
avisos = []
def recuadro(n, a, b, filtro='', mas=''):
    time.sleep(0.35)
    q = urllib.parse.urlencode({'widget': n, 'period-start': a, 'period-end': b, 'total': 100000, 'filter': filtro})
    return json.loads(bajar(f'{BASE}load-widget?{q}{mas}'))
def existe(a, b, filtro):
    # Si ninguna página encaja con el filtro, GoatCounter no filtra y lo da todo: se mira antes si en la lista de páginas sale de verdad.
    time.sleep(0.35)
    t = texto(BASE + '?' + urllib.parse.urlencode({'period-start': a, 'period-end': b, 'filter': filtro}))
    return re.search(r'(?m)^/?' + re.escape(filtro), t) is not None
def total(a, b, filtro=''):
    if filtro and not existe(a, b, filtro): return 0
    m = re.search(r'data-stats="([^"]*)"', recuadro(1, a, b, filtro)['html'])
    if not m: avisos.append(f'total sin leer ({filtro or "todo"}, {a})'); return 0
    return sum(x['daily'] for x in json.loads(html.unescape(m.group(1))))
def paises(a, b, filtro):
    d, salto = {}, 0
    if not existe(a, b, filtro): return d
    while salto < 240:
        l = texto(None, recuadro(6, a, b, filtro, f'&offset={salto}')['html']).split('\n'); nuevos = 0
        for i in range(len(l) - 2):
            if re.fullmatch(r'<?[\d.]+%', l[i]) and re.fullmatch(r'[\d.,]+', l[i + 2]) and l[i + 1] not in d: d[l[i + 1]] = int(re.sub(r'\D', '', l[i + 2])); nuevos += 1
        if nuevos < 6: break
        salto += nuevos
    return d
CAMPOS = ['dia', 'visitas', 'activos_icono', 'activos_navegador', 'nuevos_icono', 'nuevos_navegador']
FIL = {'activos_icono': 'dia-instalada', 'activos_navegador': 'dia-navegador', 'nuevos_icono': 'dispositivo-instalada', 'nuevos_navegador': 'dispositivo-navegador'}
dias = {}
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    dias = {r['dia']: r for r in csv.DictReader(open(sys.argv[2], encoding='utf-8'))}
d = INICIO
while d <= hoy:
    if str(d) not in dias or d >= hoy - datetime.timedelta(days=2):
        r = {'dia': str(d)}
        for k, f in FIL.items(): r[k] = total(d, d, f) if d >= V80 else 0
        r['visitas'] = max(0, total(d, d) - sum(r[k] for k in FIL)); dias[str(d)] = r
    d += datetime.timedelta(days=1)
filas = [dias[k] for k in sorted(dias)]
with open(f'{salida}/dias.csv', 'w', encoding='utf-8', newline='') as f:
    w = csv.DictWriter(f, CAMPOS); w.writeheader(); w.writerows(filas)
def suma(k, a, b): return sum(int(r[k]) for r in filas if str(a) <= r['dia'] <= str(b))
ayer = hoy - datetime.timedelta(days=1); L = [f'Copiado (hora de Madrid): {datetime.datetime.now(zoneinfo.ZoneInfo("Europe/Madrid")):%Y-%m-%d %H:%M}', '',
  'DISPOSITIVOS QUE LA HAN ABIERTO ALGUNA VEZ (desde la V80, 22/12/2026). No sumar icono y navegador: un mismo iPhone puede salir en los dos.']
for que, rot in (('instalada', 'Con el icono instalado'), ('navegador', 'En el navegador')):
    so = {s: total(V80, hoy, f'dispositivo-{que}-{s}') for s in ('iphone', 'ipad', 'android', 'otro')}
    L.append(f'- {rot}: {total(V80, hoy, f"dispositivo-{que}")}. Sistema: ' + ', '.join(f'{k} {v}' for k, v in so.items()))
    L.append('  Países: ' + (', '.join(f'{k} {v}' for k, v in sorted(paises(V80, hoy, f'dispositivo-{que}').items(), key=lambda x: -x[1])) or 'ninguno todavía'))
L += ['', 'PROMEDIOS (sin contar hoy). «visitas» = secciones abiertas; «activos» = dispositivos distintos que la abrieron ese día.']
def media(rot, k, desde, n): L.append(f'- {rot}: {suma(k, desde, ayer) / n:.1f}' if n > 0 else f'- {rot}: aún no hay datos')
for k, rot, ini in (('visitas', 'Visitas', INICIO), ('activos_icono', 'Activos con icono', V80), ('activos_navegador', 'Activos en navegador', V80), ('nuevos_icono', 'Nuevos con icono', V80)):
    n = (hoy - ini).days
    for v in (7, 30):
        m = min(n, v); media(f'{rot}, media diaria, últimos {m} días', k, hoy - datetime.timedelta(days=m), m)
        if n <= 7: break
    if k.startswith('activos'): continue   # sumar días repetiría el mismo aparato
    sem = {}; mes = {}
    for r in filas:
        x = datetime.date.fromisoformat(r['dia'])
        if x < ini or x >= hoy: continue
        l = x - datetime.timedelta(days=x.weekday())
        if l >= ini and l + datetime.timedelta(days=6) < hoy: sem[l] = sem.get(l, 0) + int(r[k])
        p = x.replace(day=1); fin = (p + datetime.timedelta(days=32)).replace(day=1)
        if p >= ini and fin <= hoy: mes[p] = mes.get(p, 0) + int(r[k])
    for t, g in (('semanal', sem), ('mensual', mes)):
        L.append(f'- {rot}, media {t}: ' + (f'{sum(g.values()) / len(g):.1f} ({len(g)} completos)' if g else 'aún no hay ninguno completo'))
L += ['', 'DÍA A DÍA (el último, hoy, sin terminar): ' + ' | '.join(CAMPOS)] + [' | '.join(str(r[c]) for c in CAMPOS) for r in filas[-60:]]
if avisos: L += ['', 'AVISOS: ' + '; '.join(avisos[:10])]
open(f'{salida}/resumen.txt', 'w', encoding='utf-8').write('\n'.join(L) + '\n')

A=INICIO
with open(f'{salida}/prueba.txt','w') as f:
    f.write(f"v3 partida {total(A,A,'partida')} torneo {total(A,A,'torneo')} todo {total(A,A)} nada {total(A,A,'zzz')}\npaises partida {paises(A,A,'partida')} zzz {paises(A,A,'zzz')}\navisos {avisos}\n")

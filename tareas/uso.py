# Copia las cifras públicas de GoatCounter (contador anónimo de Ajedrez en vivo) a la rama «uso», en texto, para leerlas sin navegador.
import html, re, sys, urllib.request, datetime
BASE = 'https://ajedrezenvivo.goatcounter.com/'
hoy = datetime.datetime.utcnow().date()
vistas = [('hoy', hoy, hoy), ('ultimos-7-dias', hoy - datetime.timedelta(days=6), hoy), ('desde-el-inicio', datetime.date(2026, 12, 21), hoy)]
def texto(url):
    h = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'ajedrezenvivo-uso'}), timeout=60).read().decode('utf-8', 'replace')
    h = re.sub(r'(?is)<(script|style|svg)\b.*?</\1>', ' ', h)
    h = re.sub(r'(?i)<br\s*/?>|</(p|div|tr|li|h\d|td|th|section)>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    lineas = [re.sub(r'[ \t\xa0]+', ' ', l).strip() for l in t.split('\n')]
    return '\n'.join(l for l in lineas if l)
salida = sys.argv[1]
for nombre, a, b in vistas:
    url = f'{BASE}?period-start={a}&period-end={b}'
    with open(f'{salida}/{nombre}.txt', 'w', encoding='utf-8') as f:
        f.write(f'Copiado (UTC): {datetime.datetime.utcnow():%Y-%m-%d %H:%M}\nPeriodo: {a} a {b}\n{url}\n\n' + texto(url))

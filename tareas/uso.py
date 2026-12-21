# Copia las cifras públicas de GoatCounter (contador anónimo de Ajedrez en vivo) a la rama «uso», en texto, para leerlas sin navegador.
import html, re, sys, urllib.request, datetime
BASE = 'https://ajedrezenvivo.goatcounter.com/'
hoy = datetime.datetime.utcnow().date()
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

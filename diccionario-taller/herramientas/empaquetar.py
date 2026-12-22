#!/usr/bin/env python3
"""Prepara la carpeta que se publica: genera sw.js con la lista de archivos y sus huellas.
Uso: python3 herramientas/empaquetar.py [carpeta_voz]
carpeta_voz: donde están vosk.worker.js, vosk.wasm y captura.js (para guardar el reconocedor y que arranque sin internet)."""
import hashlib, json, os, re, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, 'app')
TIPOS = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json',
         '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream', '.wasm': 'application/wasm'}
def huella(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        for trozo in iter(lambda: f.read(1 << 20), b''): h.update(trozo)
    return h.hexdigest()[:20]
archivos = {}
for base, _, fs in os.walk(APP):
    for f in sorted(fs):
        ruta = os.path.join(base, f); rel = os.path.relpath(ruta, APP).replace(os.sep, '/')
        if rel == 'sw.js' or f.startswith('.'): continue
        ext = os.path.splitext(f)[1]
        if ext not in TIPOS: continue
        archivos[rel] = [huella(ruta), TIPOS[ext]]
voz = sys.argv[1] if len(sys.argv) > 1 else None
conf = open(os.path.join(APP, 'js', 'config.js'), encoding='utf8').read()
voz_base = re.search(r"vozBase:\s*'([^']+)'", conf).group(1)
if voz:
    for f in ('vosk.worker.js', 'vosk.wasm', 'captura.js'):
        archivos[voz_base + f] = [huella(os.path.join(voz, f)), TIPOS[os.path.splitext(f)[1]]]
version = re.search(r"version:\s*'([^']+)'", conf).group(1)
total = hashlib.sha256(json.dumps(archivos, sort_keys=True).encode()).hexdigest()[:8]
pl = open(os.path.join(RAIZ, 'herramientas', 'sw.plantilla.js'), encoding='utf8').read()
sw = pl.replace('__VERSION__', version + '-' + total).replace('__ARCHIVOS__', json.dumps(archivos, ensure_ascii=False, indent=1, sort_keys=True))
open(os.path.join(APP, 'sw.js'), 'w', encoding='utf8').write(sw)
print('sw.js:', len(archivos), 'archivos, versión', version + '-' + total)

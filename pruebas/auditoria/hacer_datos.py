# Archivos de prueba para bases.js (carpeta «datos», al lado): un PGN grande en UTF-8 con BOM y saltos de Windows, otro en Windows-1252 y varios ZIP.
# Uso: pip install chess ; python3 pruebas/auditoria/hacer_datos.py
import random, zipfile, io, os
import chess, chess.pgn
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'datos'); os.makedirs(D, exist_ok=True)
random.seed(7)
def partida(i):
    b = chess.Board(); g = chess.pgn.Game(); g.headers.update({'Event': f'Torneo número {i%7}', 'Site': 'León', 'Date': f'{1990+i%35}.{1+i%12:02d}.{1+i%28:02d}', 'Round': str(1+i%9), 'White': f'Núñez, José {i}', 'Black': f'Peña, María {i}', 'Result': '*', 'ECO': 'B%02d' % (i % 100)})
    n = g
    for k in range(random.randint(8, 60)):
        ms = list(b.legal_moves)
        if not ms: break
        m = random.choice(ms); n = n.add_variation(m); b.push(m)
        if k % 9 == 3: n.comment = '¡Qué jugada! Año %d, señor' % i
        if k % 11 == 5 and len(ms) > 1:
            alt = random.choice([x for x in ms if x != m]); n.parent.add_variation(alt).comment = 'otra idea'
    g.headers['Result'] = random.choice(['1-0', '0-1', '1/2-1/2'])
    return str(g)
ps = [partida(i) for i in range(300)]
esp = '[Event "Especial"]\n[Site "?"]\n[Date "2020.01.01"]\n[Round "?"]\n[White "Flechas, Con"]\n[Black "Nulas, Y"]\n[Result "1-0"]\n\n1. e4 {[%cal Ge2e4,Rd2d4][%csl Ye5] Plan central [%eval 0.31] [%clk 1:30:00]} e5 {[%eval 0.25]} 2. Nf3 (2. -- d5 3. exd5 {amenaza}) 2... Nc6 3. Z0 Nf6 += 4. Bb5 a6 1-0'
mala = '[Event "Con fallo"]\n[Site "?"]\n[Date "2021.01.01"]\n[Round "?"]\n[White "Mal, Escrito"]\n[Black "Peor, Leído"]\n[Result "0-1"]\n\n1. e4 e5 2. Cf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 0-1'
todo = '\n\n'.join(ps + [esp, mala]) + '\n'
open(os.path.join(D, 'grande_utf8.pgn'), 'wb').write(('\ufeff' + todo.replace('\n', '\r\n')).encode('utf-8'))
open(os.path.join(D, 'origen.txt'), 'w', encoding='utf-8').write(todo)
w = '[Event "Año Nuevo"]\n[Site "Coruña"]\n[Date "2022.01.01"]\n[Round "1"]\n[White "Muñoz"]\n[Black "Peón"]\n[Result "1-0"]\n\n1. d4 {Señor, ¡qué fácil!} d5 1-0\n'
open(os.path.join(D, 'windows 1252.pgn'), 'wb').write(w.encode('cp1252'))
open(os.path.join(D, 'w1252.txt'), 'w', encoding='utf-8').write(w)
z = io.BytesIO()
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as f:
    f.writestr('Mis libros/', '')
    f.writestr('Mis libros/Aperturas/Española.pgn', todo.encode('utf-8'))
    f.writestr('Mis libros/Aperturas/w1252.pgn', w.encode('cp1252'))
    f.writestr('Mis libros/leeme.txt', 'no es pgn')
    f.writestr('__MACOSX/Mis libros/._x.pgn', 'basura')
    f.writestr('Mis libros/sin comprimir.pgn', w.encode('utf-8'), compress_type=zipfile.ZIP_STORED)
open(os.path.join(D, 'de_windows.zip'), 'wb').write(z.getvalue())
open(os.path.join(D, 'roto.zip'), 'wb').write(z.getvalue()[:len(z.getvalue()) // 2])
open(os.path.join(D, 'nozip.zip'), 'wb').write(b'hola esto no es un zip' * 10)
print(len(ps) + 2, 'partidas')

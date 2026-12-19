# Prepara los problemas de «Ajedrez en vivo» a partir de la colección pública de Lichess (database.lichess.org, licencia CC0).
# Lee el CSV por la entrada y escribe en la carpeta dada un archivo por tema y un índice.
# Uso: zstd -dc lichess_db_puzzle.csv.zst | python3 problemas.py CARPETA
import sys, os, csv, heapq, json, datetime
TEMAS = ['mix','fork','pin','skewer','discoveredAttack','discoveredCheck','doubleCheck','deflection','attraction','capturingDefender','interference','clearance','intermezzo','xRayAttack','collinearMove','sacrifice','quietMove','defensiveMove','hangingPiece','trappedPiece','zugzwang','exposedKing','kingsideAttack','queensideAttack','attackingF2F7','advancedPawn','promotion','underPromotion','enPassant','castling','mate','mateIn1','mateIn2','mateIn3','mateIn4','mateIn5','backRankMate','smotheredMate','anastasiaMate','arabianMate','bodenMate','doubleBishopMate','dovetailMate','hookMate','operaMate','pillsburysMate','morphysMate','epauletteMate','cornerMate','swallowstailMate','triangleMate','blindSwineMate','killBoxMate','vukovicMate','balestraMate','opening','middlegame','endgame','pawnEndgame','rookEndgame','bishopEndgame','knightEndgame','queenEndgame','queenRookEndgame','oneMove','short','long','veryLong','advantage','crushing','equality','master','masterVsMaster','superGM']
CORTES = [1050, 1350, 1650, 1950]   # niveles: hasta 1049, 1050-1349, 1350-1649, 1650-1949, 1950 o más
N = int(os.environ.get('POR_NIVEL', '200')); N_MIX = int(os.environ.get('POR_NIVEL_MIX', '400'))
def nivel(r):
    for i, c in enumerate(CORTES):
        if r < c: return i
    return 4
def mezcla(pid):   # un número fijo por problema, para que la selección no dependa del orden del archivo
    h = 2166136261
    for ch in pid: h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    return h
montones = {(t, n): [] for t in TEMAS for n in range(5)}
conocidos = set(TEMAS); leidos = 0; vistos = {}
lector = csv.reader(sys.stdin)
cab = next(lector); col = {c: i for i, c in enumerate(cab)}
for f in lector:
    leidos += 1
    try:
        pid, fen, jug = f[col['PuzzleId']], f[col['FEN']], f[col['Moves']]
        r, rd, pop, veces = int(f[col['Rating']]), int(f[col['RatingDeviation']]), int(f[col['Popularity']]), int(f[col['NbPlays']])
        temas = f[col['Themes']].split()
    except Exception: continue
    for t in temas: vistos[t] = vistos.get(t, 0) + 1
    nj = len(jug.split())
    if nj < 2 or nj % 2 or pop < 60 or rd > 120: continue
    bueno = 1 if (rd <= 85 and veces >= 300 and pop >= 85) else 0
    n = nivel(r); m = mezcla(pid)
    # Entre los buenos, al azar (fijo): así cada nivel lleva problemas de toda su franja y no solo los más jugados.
    clave = (bueno, m if bueno else pop * 1000000 + min(veces, 999999), pid)
    # Los problemas del tema «equality» no son de ganar, sino de igualar: se marcan con «|=» al final, para decirlo bien en cualquier tema en que salgan.
    dato = (clave, r, pid, ' '.join(fen.split()[:4]), jug + ('|=' if 'equality' in temas else ''))
    for t in ['mix'] + [x for x in temas if x in conocidos]:
        h = montones[(t, n)]; tope = N_MIX if t == 'mix' else N
        if len(h) < tope: heapq.heappush(h, dato)
        elif clave > h[0][0]: heapq.heapreplace(h, dato)
sal = sys.argv[1]; os.makedirs(sal, exist_ok=True)
indice = {'fuente': 'database.lichess.org (CC0)', 'hecho': datetime.date.today().isoformat() + '.2', 'leidos': leidos, 'cortes': CORTES, 'temas': {}}
total = 0
for t in TEMAS:
    cuenta = []
    with open(os.path.join(sal, t + '.txt'), 'w', encoding='utf-8', newline='\n') as a:
        for n in range(5):
            lista = sorted(montones[(t, n)], key=lambda d: (d[1], d[2]))
            cuenta.append(len(lista)); total += len(lista)
            for d in lista: a.write('%d %s %d %s|%s\n' % (n, d[2], d[1], d[3], d[4]))
    indice['temas'][t] = cuenta
indice['total'] = total
indice['temas_de_lichess'] = dict(sorted(vistos.items()))
json.dump(indice, open(os.path.join(sal, 'indice.json'), 'w'), separators=(',', ':'))
print('leídos', leidos, 'guardados', total)
for t in TEMAS: print(t, indice['temas'][t])

# Genera un vídeo simulado de una partida sobre un tablero de los colores que se pidan, visto en perspectiva por una cámara quieta,
# con una mano que entra y sale, ruido y cambios de luz. Salida: cuadros RGBA seguidos y la lista de jugadas.
import sys, json, numpy as np, cv2, chess, random
def gen(out, clara, oscura, pza_b, pza_n, jugadas, W=320, H=568, seed=1, esquinas=None, fondo=(120,140,160), marco=(150,170,190), quietos=5, dobles=(), temblor=0.0, tapa=0.0, guion=None):
    rnd = random.Random(seed); np.random.seed(seed)
    L = 640; c = L // 8; M = 40
    def lienzo(board):
        im = np.zeros((L + 2*M, L + 2*M, 3), np.uint8); im[:] = marco
        for f in range(8):
            for col in range(8):
                x0, y0 = M + col*c, M + (7-f)*c
                clr = clara if (f + col) % 2 else oscura
                im[y0:y0+c, x0:x0+c] = clr
        for sq, p in board.piece_map().items():
            f, col = divmod(sq, 8); cx, cy = M + col*c + c//2, M + (7-f)*c + c//2
            base = pza_b if p.color else pza_n
            r = int(c * (0.30 + 0.03 * p.piece_type))
            cv2.circle(im, (cx+4, cy+5), r, tuple(int(v*0.55) for v in (clara if (f+col)%2 else oscura)), -1)   # sombra
            cv2.circle(im, (cx, cy), r, base, -1)
            cv2.circle(im, (cx, cy), r, tuple(int(v*0.6) for v in base), 2)
            cv2.circle(im, (cx-3, cy-3), max(3, r//3), tuple(min(255, int(v*1.25)+15) for v in base), -1)
        return im
    src = np.float32([[M, M], [M+L, M], [M+L, M+L], [M, M+L]])
    dst = np.float32(esquinas or [[52, 150], [270, 140], [300, 420], [22, 432]])
    P = cv2.getPerspectiveTransform(src, dst)
    fondoIm = np.zeros((H, W, 3), np.uint8); fondoIm[:] = fondo
    # un damero de adorno en el fondo, para que no se confunda con el tablero
    for i in range(6):
        for j in range(3):
            if (i+j) % 2: cv2.rectangle(fondoIm, (i*60-20, 470+j*40), (i*60+40, 510+j*40), tuple(int(v*0.6) for v in fondo), -1)
    def cuadro(board, mano=None, luz=1.0):
        nonlocal P
        im = lienzo(board)
        Pt = P.copy()
        if temblor: Pt = np.array([[1,0,rnd.uniform(-temblor,temblor)],[0,1,rnd.uniform(-temblor,temblor)],[0,0,1]]) @ P
        fr = fondoIm.copy()
        w = cv2.warpPerspective(im, Pt, (W, H), flags=cv2.INTER_AREA)
        msk = cv2.warpPerspective(np.full(im.shape[:2], 255, np.uint8), Pt, (W, H))
        fr[msk > 0] = w[msk > 0]
        if mano is not None:
            x, y = mano
            cv2.ellipse(fr, (int(x), int(y)), (38, 30), 20, 0, 360, (150, 175, 225), -1)
            cv2.line(fr, (int(x)+20, int(y)+20), (W+40, H-60), (150, 175, 225), 46)
        fr = cv2.GaussianBlur(fr, (3, 3), 0).astype(np.float32) * luz + np.random.normal(0, 2.2, fr.shape)
        return np.clip(fr, 0, 255).astype(np.uint8)
    def centro(sq):
        nonlocal P
        f, col = divmod(sq, 8); p = P @ np.array([M + col*c + c/2, M + (7-f)*c + c/2, 1.0]); return p[0]/p[2], p[1]/p[2]
    b = chess.Board(); frames = []; san = []
    def emite(fr): frames.append(cv2.cvtColor(fr, cv2.COLOR_BGR2RGBA))
    def pausa(n=quietos):
        l = rnd.uniform(0.97, 1.03)
        for _ in range(n): emite(cuadro(b, luz=l * rnd.uniform(0.99, 1.01)))
    for _ in range(8): emite(cuadro(b, luz=rnd.uniform(0.98, 1.02)))
    ops = guion if guion is not None else [('j', j) for j in jugadas]
    for i, op in enumerate(ops):
        if op[0] == 'j':
            m = b.parse_san(op[1]); san.append(op[1])
            fx, fy = centro(m.from_square); tx, ty = centro(m.to_square)
            emite(cuadro(b, mano=(fx+40, fy+50))); emite(cuadro(b, mano=(fx, fy)))
            b.push(m)
            emite(cuadro(b, mano=((fx+tx)/2, (fy+ty)/2))); emite(cuadro(b, mano=(tx, ty))); emite(cuadro(b, mano=(tx+50, ty+60)))
            if i in dobles: continue          # la siguiente jugada llega sin pausa
            pausa()
        elif op[0] == 'atras':                # se vuelve a poner la pieza donde estaba
            m = b.peek(); fx, fy = centro(m.to_square)
            emite(cuadro(b, mano=(fx+40, fy+50))); emite(cuadro(b, mano=(fx, fy))); b.pop(); san.pop()
            emite(cuadro(b, mano=(fx+20, fy+30))); emite(cuadro(b, mano=(fx+60, fy+70))); pausa()
        elif op[0] == 'camara':               # alguien mueve el móvil: unas imágenes movidas y la cámara queda en otro sitio
            for k in range(4):
                P = cv2.getPerspectiveTransform(src, np.float32(dst) + np.float32([[rnd.uniform(-40, 40), rnd.uniform(-40, 40)]] * 4)); emite(cv2.blur(cuadro(b), (9, 9)))
            dst = np.float32(op[1]); P = cv2.getPerspectiveTransform(src, dst); pausa(op[2] if len(op) > 2 else 14)
        elif op[0] == 'tapa':                 # un brazo quieto tapa medio tablero un rato
            for _ in range(op[1]): emite(cuadro(b, mano=(170, 300)))
            pausa()
        elif op[0] == 'pausa': pausa(op[1])
    with open(out, 'wb') as fo:
        for fr in frames: fo.write(fr.tobytes())
    json.dump({'san': san, 'cuadros': len(frames)}, open(out + '.json', 'w'))
def partida(seed, n):
    """Una partida legal al azar que procura tener enroques, capturas, capturas al paso y coronaciones."""
    r = random.Random(seed); b = chess.Board(); san = []; tiene = set()
    while len(san) < n and not b.is_game_over():
        ms = list(b.legal_moves)
        esp = [m for m in ms if b.is_castling(m) or b.is_en_passant(m) or m.promotion == chess.QUEEN]
        cap = [m for m in ms if b.is_capture(m)]
        m = r.choice(esp) if esp and r.random() < 0.9 else r.choice(cap) if cap and r.random() < 0.35 else r.choice([x for x in ms if not x.promotion or x.promotion == chess.QUEEN])
        if b.is_castling(m): tiene.add('enroque')
        if b.is_en_passant(m): tiene.add('alpaso')
        if m.promotion: tiene.add('corona')
        if b.is_capture(m): tiene.add('captura')
        san.append(b.san(m)); b.push(m)
    return san, tiene
def buena(n):
    for seed in range(1, 4000):
        san, t = partida(seed, n)
        if len(san) == n and len(t) == 4: return san
    raise SystemExit('sin partida')
if __name__ == '__main__':
    nombre = sys.argv[1]
    COL = {
      'clasico': dict(clara=(200,225,240), oscura=(70,110,150), pza_b=(235,245,250), pza_n=(40,40,45)),
      'amarillo_negro': dict(clara=(60,220,240), oscura=(25,25,25), pza_b=(70,230,250), pza_n=(30,30,30)),
      'verde_azul': dict(clara=(90,200,90), oscura=(170,80,40), pza_b=(120,230,120), pza_n=(200,90,50)),
      'rojo_amarillo': dict(clara=(60,220,240), oscura=(50,50,200), pza_b=(240,240,240), pza_n=(60,60,210)),
      'braille': dict(clara=(120,190,225), oscura=(110,115,118), pza_b=(110,170,205), pza_n=(40,55,85)),
    }
    extra = {
      'lado': dict(esquinas=[[262, 170], [250, 400], [60, 388], [78, 182]]),            # cámara a un lado del tablero y más lejos
      'cenital': dict(esquinas=[[40, 160], [280, 160], [280, 400], [40, 400]]),         # cámara justo encima
      'tiembla': dict(temblor=0.7),                                                     # la mesa vibra
      'dobles': dict(dobles=(3, 12, 25, 40, 60)), 'triples': dict(dobles=(10, 11, 40, 41)),                               # respuestas sin pausa
      'girado': dict(esquinas=[[160, 120], [300, 270], [160, 430], [20, 270]]),         # tablero en rombo
    }
    partes = nombre.split('/')[-1].split('-')
    kw = dict(COL[partes[0]]); [kw.update(extra[x]) for x in partes[1:]]
    gen(nombre + '.rgba', jugadas=buena(int(sys.argv[2]) if len(sys.argv) > 2 else 90), **kw)

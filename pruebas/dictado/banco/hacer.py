# Fabrica el sonido de una partida dictada y las marcas de tiempo de cada jugada. Uso: hacer.py frases.json partida modo voz.onnx salida(sin extensión) [pausa] [vel] [hablante]
import sys, json, wave, numpy as np
from piper import PiperVoice
from piper.config import SynthesisConfig
frases, partida, modo, voz, salida = sys.argv[1:6]
pausa = float(sys.argv[6]) if len(sys.argv) > 6 else 1.0
vel = float(sys.argv[7]) if len(sys.argv) > 7 else 1.0
hab = int(sys.argv[8]) if len(sys.argv) > 8 else None
F = 16000
v = PiperVoice.load(voz); cfg = SynthesisConfig(length_scale=vel, speaker_id=hab)
NUM = {'1':'uno','2':'dos','3':'tres','4':'cuatro','5':'cinco','6':'seis','7':'siete','8':'ocho'}
LET = {'a':'a','b':'be','c':'ce','d':'de','e':'e','f':'efe','g':'ge','h':'hache'}
def hablado(t, modo):
    ps = []
    for w in t.replace(',', ' ,').split():
        if w in NUM: ps.append(NUM[w])
        elif modo == 'normal' and w in LET: ps.append(LET[w])
        else: ps.append(w)
    return ' '.join(ps).replace(' ,', ',')
def decir(t):
    tr = list(v.synthesize(t, cfg)); a = np.concatenate([c.audio_float_array for c in tr]); f = tr[0].sample_rate
    n = int(len(a) * F / f); return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)
lista = json.load(open(frases))[partida]
partes = [np.zeros(F, np.float32)]; t = 1.0; marcas = []
for x in lista:
    a = decir(hablado(x[modo], modo).capitalize() + '.') * 0.7
    marcas.append({'san': x['san'], 'dicho': hablado(x[modo], modo), 't0': t, 't1': t + len(a) / F}); partes += [a, np.zeros(int(pausa * F), np.float32)]; t += len(a) / F + pausa
partes.append(np.zeros(2 * F, np.float32)); a = np.clip(np.concatenate(partes), -1, 1)
w = wave.open(salida + '.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(F); w.writeframes((a * 32767).astype('<i2').tobytes()); w.close()
json.dump(marcas, open(salida + '.json', 'w'), ensure_ascii=False)

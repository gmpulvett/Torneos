# Fabrica un archivo de sonido con una partida dictada por una voz sintética (Piper), para pasarlo por el micrófono de pega de Chrome.
# Uso: python3 hacer_audio.py frases.json PARTIDA fonetico|normal VOZ.onnx salida.wav [pausa_s] [velocidad] [ruido 0..1] [inicio_s] [por_frase]
# por_frase: cuántas jugadas se dicen seguidas, sin pausa (1 = una a una).
# Con PARTIDA = guion, frases.json es una lista de pasos: ["texto que se dice", segundos de silencio después]. Sirve para charla, jugadas partidas en dos, silencios largos…
import sys, json, wave, numpy as np
from piper import PiperVoice
from piper.config import SynthesisConfig
frases, partida, modo, voz, salida = sys.argv[1:6]
pausa = float(sys.argv[6]) if len(sys.argv) > 6 else 1.3
vel = float(sys.argv[7]) if len(sys.argv) > 7 else 1.0
ruido = float(sys.argv[8]) if len(sys.argv) > 8 else 0.0
inicio = float(sys.argv[9]) if len(sys.argv) > 9 else 8.0
por = int(sys.argv[10]) if len(sys.argv) > 10 else 1
F = 48000
v = PiperVoice.load(voz)
cfg = SynthesisConfig(length_scale=vel)
def decir(t):
    trozos = list(v.synthesize(t, cfg))
    a = np.concatenate([c.audio_float_array for c in trozos]); f = trozos[0].sample_rate
    n = int(len(a) * F / f); return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)
NUM = {'1': 'uno', '2': 'dos', '3': 'tres', '4': 'cuatro', '5': 'cinco', '6': 'seis', '7': 'siete', '8': 'ocho'}
LET = {'a': 'a', 'b': 'be', 'c': 'ce', 'd': 'de', 'e': 'e', 'f': 'efe', 'g': 'ge', 'h': 'hache'}
def hablado(t):
    # La aplicación escribe «c por b 5» para el lector; una persona dice «ce por be cinco».
    return ' '.join(NUM.get(w.strip(','), LET.get(w.strip(','), w.strip(',')) if modo == 'normal' else w.strip(',')) + (',' if w.endswith(',') else '') for w in t.split())
partes = [np.zeros(int(inicio * F), np.float32)]
if partida == 'guion':
    lista = json.load(open(frases))
    for texto, silencio in lista:
        if texto: partes.append(decir(texto) * 0.7)
        partes.append(np.zeros(int(silencio * F), np.float32))
else:
    lista = json.load(open(frases))[partida]
    for i in range(0, len(lista), por):
        partes.append(decir(', '.join(hablado(x[modo]) for x in lista[i:i + por]).capitalize() + '.') * 0.7)
        partes.append(np.zeros(int(pausa * F), np.float32))
partes.append(np.zeros(3 * F, np.float32))
a = np.concatenate(partes)
if ruido > 0:
    rng = np.random.default_rng(7); r = rng.standard_normal(len(a)).astype(np.float32)
    # ruido de fondo «de sala»: más grave que el ruido blanco
    r = np.convolve(r, np.ones(24, np.float32) / 24, mode='same') * 4.0
    a = a + r * ruido * 0.2
a = np.clip(a, -1, 1)
w = wave.open(salida, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(F); w.writeframes((a * 32767).astype('<i2').tobytes()); w.close()
print(salida, round(len(a) / F, 1), 's', len(lista), 'jugadas')

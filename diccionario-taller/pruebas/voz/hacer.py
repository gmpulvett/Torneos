import sys, json, wave, numpy as np
from piper import PiperVoice
from piper.config import SynthesisConfig
frases, voz, salida = sys.argv[1:4]; vel = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
F = 16000
v = PiperVoice.load(voz); cfg = SynthesisConfig(length_scale=vel)
def decir(t):
    tr = list(v.synthesize(t, cfg)); a = np.concatenate([c.audio_float_array for c in tr]); f = tr[0].sample_rate
    n = int(len(a) * F / f); return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)
partes = [np.zeros(int(1.0 * F), np.float32)]
for texto, silencio in json.load(open(frases)):
    partes.append(decir(texto) * 0.7); partes.append(np.zeros(int(silencio * F), np.float32))
partes.append(np.zeros(2 * F, np.float32))
a = np.concatenate(partes); rng = np.random.default_rng(7); a = a + 0.002 * rng.standard_normal(len(a)).astype(np.float32)
with wave.open(salida, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(F); w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes())
print(salida, round(len(a) / F, 1), 's')

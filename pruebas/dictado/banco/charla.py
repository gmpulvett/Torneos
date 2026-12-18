import sys, wave, numpy as np
from piper import PiperVoice
F=16000
T = ["Bueno, pues ayer estuve hablando con mi hermana y me dijo que el lunes no puede venir.", "¿Tú sabes a qué hora abre la farmacia? Creo que a las cinco de la tarde.", "Tengo que comprar pan, leche, cuatro tomates y dos kilos de patatas.",
 "Eva y David vinieron a cenar el sábado, trajeron un vino muy bueno.", "El partido terminó tres a dos, fue una locura al final.", "Espera un momento, que me están llamando por teléfono.", "No, no, déjalo ahí encima de la mesa, luego lo recojo yo.",
 "La torre de la iglesia se ve desde aquí, es preciosa.", "Mi primo Félix tiene un caballo en el pueblo.", "¿Has visto dónde he dejado las llaves del coche?", "Son las ocho y cuarto, llegamos tarde otra vez.", "A ver, déjame pensar un momento qué jugada hizo aquí.",
 "Creo que el rey estaba en la otra esquina, no me acuerdo bien.", "Pásame el bolígrafo, por favor, que este no escribe.", "El siete de enero empiezan las rebajas, a ver si encuentro algo.", "Gustavo me ha escrito, dice que el torneo empieza a las seis.",
 "Vale, vale, ahora seguimos, dame un segundo.", "Qué frío hace hoy, voy a cerrar la ventana.", "Ana ha llamado tres veces esta mañana y no he podido contestar.", "Uno, dos, tres, probando, probando."]
v = PiperVoice.load(sys.argv[1]); partes=[np.zeros(F,np.float32)]
for t in T:
    tr=list(v.synthesize(t)); a=np.concatenate([c.audio_float_array for c in tr]); f=tr[0].sample_rate; n=int(len(a)*F/f)
    partes += [np.interp(np.linspace(0,len(a)-1,n),np.arange(len(a)),a).astype(np.float32)*0.7, np.zeros(int(1.0*F),np.float32)]
a=np.clip(np.concatenate(partes),-1,1); w=wave.open(sys.argv[2],'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(F); w.writeframes((a*32767).astype('<i2').tobytes()); w.close(); print(len(a)/F)

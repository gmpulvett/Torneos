import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
const P = new Pulidor(lexico());
const casos = `hola juan como estas espero que bien
haber si nos vemos mañana
eh bueno o sea yo creo que que deberiamos ir
voy ha comer con maria y despues te llamo
si vienes mañana te lo doy
cuando llegues a casa avisame
no se que hacer con el carro
te escribo para decirte que la reunion es mañana a las 5 puedes venir
feliz cumpleaños que la pases muy bien
gracias por todo nos vemos el lunes
compre pan leche huevos y queso
el hombre que vino ayer trajo esto
quiero que juan venga mañana vamos al cine
tengo que irme te llamo luego
llegue a casa comi me dormi
buenos dias señor perez le escribo para confirmar la cita
que bueno que viniste
mama ya llegue
puedes pasarme la sal por favor
vienes mañana no
esta bien yo te aviso
no se si el viene o si tu vas
a mi me gusta mas el te verde
hola. como estas? yo bien, gracias
el dijo que si pero yo creo que no
hay que hacerlo ya ay que dolor
ola amigo que tal todo
a sido un placer conocerte
tubo que irse temprano por que tenia clase
porque no viniste ayer
te hecho de menos
dimelo cuando puedas
estoy en casa de el
vamos haber que pasa
tambien quiero ir aver la pelicula
iva a decirte algo pero se me olvido
donde estas te estoy esperando
la verdad no se
me dijo que venia y traia pan
le di el libro me dio las gracias
comi en casa luego fui al cine
QUE PASA CONTIGO
Hola Rosa, te mando el archivo 📎
necesito q me ayudes xq no entiendo
muchas gracias por tu ayuda de verdad
bueno entonces quedamos asi mañana a las ocho en la plaza
oye sabes si pedro va a venir
no gracias
si claro
que tengas buen dia
ya comiste
como te fue en el examen espero que bien yo estoy trabajando mucho estos dias
mi hermano y yo fuimos al mercado compramos frutas y verduras despues volvimos a casa`.split('\n');
for (const t of casos) { const r = P.pulir(t, { perfil: Number(process.argv[2] || 0) }); console.log(t + '\n  → ' + r.texto + (r.dudas.length ? '   [dudas: ' + r.dudas + ']' : '')); }

import { lexico } from './cargar.mjs';
import { Pulidor } from '../app/js/pulido.js';
const P = new Pulidor(lexico());
const casos = process.argv.slice(3).length ? process.argv.slice(3) : `feliz cumpleaños que la pases muy bien
feliz cumpleaños juan te deseo lo mejor
vienes mañana no
es bonito verdad
cuando llegues a casa avisame
hola buenas tardes quisiera saber si tienen habitaciones disponibles para el fin de semana
buenas noches mi amor que descanses
oye juan me puedes prestar el carro mañana
perdona la tardanza estaba en una reunion y no pude contestar
el lunes tengo cita con el medico asi que no puedo ir
no puedo ir hoy sin embargo mañana si
te queria preguntar a que hora es la reunion
dime donde estas y voy para alla
yo no fui fue el
esta casa esta muy bien
estas son las llaves de la casa
este fin de semana vamos a la playa si quieres venir avisame
ya llegue a casa todo bien gracias
si quieres que vaya dimelo
aunque llueva vamos a ir
ella sabia que el no iba a venir pero no dijo nada
hacia mucho frio y no teniamos abrigo
voy hacia el norte
mi mama y mi papa estan de viaje
profe buenas tardes le escribo porque no entendi la tarea
daniel pulvett es maestro internacional de ajedrez
quiero comprar un telefono nuevo pero no se cual
no te preocupes yo me encargo
me puedes llamar cuando salgas del trabajo
que hora es
a que hora llegas
por que no me llamaste
de donde eres
y tu como estas
todo bien por alla
gracias a dios llegamos bien
ok perfecto nos vemos a las 8
jajaja que risa
que rico esta esto
te amo mucho mi vida
necesito el informe para mañana a primera hora por favor no lo olvides
la reunion sera el martes a las 10 en la oficina de pedro necesito que lleves los documentos
ayer fui al medico me dijo que estoy bien solo tengo que descansar
sabes que pedro y maria se van a casar
el carro que compre el año pasado ya tiene problemas
trabajo en casa los lunes
no se si ir o quedarme
me dijo que si
si me dijo
porfavor enviame la direccion
aveces pienso que tienes razon
ay que rico
ahi que ver que pasa
vamos a comer haya o aqui
no creo que halla venido
espero que estes bien
quien es
tu sabes que yo te quiero
para mi es importante
se lo di a el
dile que venga
el te lo dijo
no se nada de el
si no vienes me voy
asta luego
ola que tal
sobretodo me gusta el cafe
voy a ir al cine con mis amigos despues vamos a cenar quieres venir`.split('\n');
for (const t of casos) { const r = P.pulir(t, { perfil: Number(process.argv[2] || 0) }); console.log(t + '\n  → ' + r.texto + (r.dudas.length ? '   [dudas: ' + r.dudas + ']' : '')); }

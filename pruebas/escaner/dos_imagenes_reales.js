// Prueba con imágenes reales: dos fotogramas sin mano del vídeo de Daniel (posición inicial y unos segundos después).
const fs=require('fs'),vm=require('vm');
vm.runInThisContext(fs.readFileSync('../../lib/chess.js','utf8')+';globalThis.ChessLib=ChessLib;');
const V=require('../../vision.js'),Chess=globalThis.ChessLib.Chess;
const W=320,H=568,T=W*H*4,fd=fs.openSync(process.argv[2],'r'),[fa,fb]=[+process.argv[3],+process.argv[4]];
const lee=(f)=>{const b=Buffer.alloc(T);fs.readSync(fd,b,0,T,f*T);return b;};
const A=lee(fa),ta=V.buscarTablero(V.gris(A,W,H),W,H);let la=V.leerCasillas(A,W,H,ta.H);const ini=V.mirarInicio(la);
console.log('inicial: apoyo',ta.apoyo,'exceso',ta.exceso.toFixed(1),'fallos',ini.fallos,'eje',ini.eje,'flojo',ini.flojo.toFixed(1));
let Ha=ini.eje?V.girar(ta.H,1):ta.H;la=V.leerCasillas(A,W,H,Ha);const mod=V.aprender(la);
const B=lee(fb),tb=V.buscarTablero(V.gris(B,W,H),W,H);console.log('después: apoyo',tb.apoyo,'exceso',tb.exceso.toFixed(1));
// el giro de la segunda rejilla que deja las esquinas más cerca de la primera
let mejor=null;for(let v=0;v<4;v++){const Hg=V.girar(tb.H,v),e=V.esquinas(Hg),e0=V.esquinas(Ha);let d=0;for(let k=0;k<4;k++)d+=Math.hypot(e[k][0]-e0[k][0],e[k][1]-e0[k][1]);if(!mejor||d<mejor.d)mejor={d,Hg};}
const lb=V.leerCasillas(B,W,H,mejor.Hg),d=V.cambios(la,lb),est=V.estados(lb,mod,1);
const fila=(a,f)=>{for(let Y=0;Y<8;Y++){let s='';for(let X=0;X<8;X++)s+=f(a[Y*8+X],Y*8+X).padStart(5);console.log(s);}};
console.log('cambio por casilla:');fila(d,(x,k)=>lb.visto[k]&&la.visto[k]?x.toFixed(0):'--');
console.log('estado (0 vacía, 1 bando A, 2 bando B, ? duda):');fila(est,(x)=>x<0?'?':String(x));

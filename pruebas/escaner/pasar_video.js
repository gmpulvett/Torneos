// Pasa un vídeo (cuadros RGBA de 320 de ancho) por el seguidor, como si fuera la cámara, y cuenta lo que detecta.
const fs=require('fs'),vm=require('vm');
vm.runInThisContext(fs.readFileSync('../../lib/chess.js','utf8')+';globalThis.ChessLib=ChessLib;');
const V=require('../../vision.js'),Chess=globalThis.ChessLib.Chess;
const [,, src, hTxt, desde, hasta, verb]=process.argv, W=320,H=+hTxt,T=W*H*4,fd=fs.openSync(src,'r'),n=Math.floor(fs.fstatSync(fd).size/T);
const S=V.Seguidor({holgura:+process.env.HOLGURA||0,firmes:+process.env.FIRMES||3,forzar:!!process.env.FORZAR,manoAlzada:!!process.env.MANO});let linea=[],fens=[V.FEN_INICIAL];
S.candidatas=(h)=>V.candidatas(Chess,fens[fens.length-1],S.fisico,fens.length>1?fens[fens.length-2]:null,h);
const b=Buffer.alloc(T);let ult='';
for(let f=+desde||0;f<Math.min(n,+hasta||n);f++){
  fs.readSync(fd,b,0,T,f*T);const t0=Date.now(),e=S.cuadro(b,W,H);
  if(e.tipo==='cambio'){
    const c=e.cand;
    if(c.atras){fens.pop();linea.pop();console.log(f,'ATRÁS',e.coste.toFixed(2));}
    else if(c.jugadas){for(const j of c.jugadas){const ch=new Chess(fens[fens.length-1]),m=ch.move(j);fens.push(ch.fen());linea.push(m.san);}console.log(f,(f/5).toFixed(1)+'s','JUGADA',c.jugadas.length>1?'(doble)':'',linea.slice(-c.jugadas.length).join(' '),'coste',e.coste.toFixed(2),'margen',e.margen.toFixed(2),'blancasEnA',S.blancasEnA,'ruido',S.ruido.toFixed(1));}
    else console.log(f,'COLOCADA');
  } else if(e.tipo==='recolocado'){console.log(f,(f/5).toFixed(1)+'s','RECOLOCADO',e.dudosa?'DUDOSA':'',e.cand?JSON.stringify(e.cand.jugadas||e.cand):'');if(e.cand&&e.cand.jugadas)for(const j of e.cand.jugadas){const ch=new Chess(fens[fens.length-1]),m=ch.move(j);fens.push(ch.fen());linea.push(m.san);}else if(e.cand&&e.cand.atras){fens.pop();linea.pop();}
  } else if(e.tipo){const k=e.tipo+(e.que||'')+(e.lados||'')+(e.fallos||'');if(k!==ult||verb)console.log(f,(f/5).toFixed(1)+'s',JSON.stringify(e));ult=k;}
  else if(verb&&!e.quieto)console.log(f,'visto',e.visto,'mov',e.movimiento&&e.movimiento.toFixed(1),'n>10',e.n10,'med',e.med&&e.med.toFixed(1),'ruido',S.ruido.toFixed(1),'quietos',S.quietos);
  else if(verb&&e.quieto&&S.ultima){const p=S.ultima.p,cs=[];for(let k=0;k<64;k++)if(p[k]>0.3)cs.push(k+':'+S.ultima.d[k].toFixed(0));console.log(f,'quieto total',(e.total||0).toFixed(1),cs.join(' '),S.ultima.r.mejor&&S.ultima.r.mejor.c.toFixed(2),JSON.stringify(S.ultima.r.mejor&&S.ultima.r.mejor.cand.jugadas),S.ultima.r.segundo&&S.ultima.r.segundo.c.toFixed(2),JSON.stringify(S.ultima.r.segundo&&S.ultima.r.segundo.cand.jugadas),'fisico',S.fisico,'est',cs.map(x=>x.split(':')[0]+'='+S.ultima.est[+x.split(':')[0]]).join(' '));}
}
console.log('LÍNEA:',linea.join(' '));

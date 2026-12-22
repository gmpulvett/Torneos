const fs=require('fs'),vm=require('vm');const R=require('path').join(__dirname,'../../')+'/';
vm.runInThisContext(fs.readFileSync(R+'lib/chess.js','utf8')+';globalThis.ChessLib=ChessLib;');
const N=require(R+'nucleo.js');
for (const [fen,mov] of [['4k3/8/8/8/8/8/8/4K2R w K - 0 0','1. Rh8+ Kd7'],['r3k2r/8/8/8/8/8/8/R3K2R b KQkq e3 0 1','1... O-O 2. O-O-O'],['4k3/8/8/8/8/8/8/4K3','1. Kd2 Kd7'],['kk6/8/8/8/8/8/8/K7 w - - 0 1','1. Kb2'],['basura','1. e4'],['nrbqkbrn/pppppppp/8/8/8/8/PPPPPPPP/NRBQKBRN w GBgb - 0 1','1. e4 e5'],['8/8/8/3k4/8/3K4/3P4/8 w - - 5 40','40. Ke3 Ke5 41. d4+']]) {
  const l=N.leerPGN('[Event "X"]\n[SetUp "1"]\n[FEN "'+fen+'"]\n\n'+mov+' *'); const fin=N.finalDeLinea(l.arbol.raiz);
  let pinta='bien'; try { N.piezasDe(l.arbol.raiz.fen); } catch(e) { pinta='NO SE PUEDE DIBUJAR'; }
  console.log(fen.padEnd(58),'| errores',JSON.stringify(l.errores).padEnd(24),'| jugadas',N.camino(fin).map(x=>x.san).join(' ').padEnd(14),'| dibujo',pinta,'| sale FEN:', (/\[FEN "([^"]*)"/.exec(N.escribirPGN(l.arbol,l.tags,{mios:true}))||[])[1]);
}

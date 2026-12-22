const fs=require('fs'),vm=require('vm');const R=require('path').join(__dirname,'../../')+'/';
vm.runInThisContext(fs.readFileSync(R+'lib/chess.js','utf8')+';globalThis.ChessLib=ChessLib;');
const N=require(R+'nucleo.js');
const cab='[Event "X"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n';
function ida(nombre,mov,op){const l=N.leerPGN(cab+mov);const s=N.escribirPGN(l.arbol,l.tags,op||{mios:true,tiempos:true});console.log('--- '+nombre+'\n  errores:',JSON.stringify(l.errores),'\n  sale: '+s.split('\n\n')[1].replace(/\n/g,' '));}
ida('flechas','1. e4 {[%cal Ge2e4,Rd2d4][%csl Ye5] Plan central} e5 {[%csl Gd5]} 2. Nf3 1-0');
ida('eval','1. e4 {[%eval 0.3] [%clk 1:00:00]} e5 {[%eval 0.25]} 1-0');
ida('nula','1. e4 e5 2. Nf3 (2. -- d5 3. exd5) Nc6 3. -- Nf6 4. Bb5 1-0');
ida('nulaZ0','1. e4 e5 2. Z0 Nf6 3. Nf3 1-0');
ida('simbolos texto','1. e4 e5 2. Nf3 += Nc6 3. Bb5 1-0');
ida('coment antes var','1. e4 e5 (1... c5 {siciliana} 2. Nf3 ({otra idea} 2. Nc3 Nc6) d6) 2. Nf3 {tras var} 1-0');
ida('nag raro','1. e4 $1 $11 e5 $146 2. Nf3 $7 $142 1-0');
ida('llave sin cerrar','1. e4 e5 {comentario sin cerrar 2. Nf3');
ida('punto y coma','1. e4 ; comentario de linea\ne5 2. Nf3 1-0');
ida('ep y promo','1. e4 d5 2. e5 f5 3. exf6 e.p. Nxf6 1-0');
ida('0-0','1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 Nf6 5. d3 0-0 1-0');
ida('variante en primera','1. e4 (1. d4 d5) (1. c4) e5 1-0');
// partir
console.log('partir sin Event:',N.partirPGN('[White "A"]\n[Black "B"]\n\n1. e4 *\n\n[White "C"]\n[Black "D"]\n\n1. d4 *\n').length);
console.log('partir llave con [Event:',N.partirPGN(cab+'1. e4 {mira\n[Event "trampa"]\n} e5 *\n\n'+cab+'1. d4 *').length);
// correccion en directo
const a=N.nuevoArbol();
N.sincronizarOficial(a,cab.replace('1-0','*')+'1. e4 e5 2. Nf3 Nc6 3. Bb5 *',{});
const s2=N.sincronizarOficial(a,cab.replace('1-0','*')+'1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *',{});
const n3=N.ultimoOficial(a).padre.padre;
console.log('correccion: hijos tras Nc6 =',n3.hijos.map(h=>h.san+(h.oficial?'(of)':'')+(h.mio?'(mio)':'')).join(','),'| tieneMias:',N.tieneMias(a),'| nuevas:',s2.nuevas.map(x=>x.san).join(' '));

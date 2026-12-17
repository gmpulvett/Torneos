#!/bin/bash
# comp.sh archivo.rgba  → pasa el vídeo simulado y compara con sus jugadas
node correr.js $1 ${ALTO:-568} 0 99999 > sal.txt; python3 - $1 <<'P'
import json,sys
san=json.load(open(sys.argv[1]+'.json'))['san']
t=open('sal.txt').read().strip().split('\n');l=t[-1].replace('LÍNEA:','').split()
n=0
while n<min(len(san),len(l)) and san[n]==l[n]: n+=1
otros=[x for x in t[:-1] if 'JUGADA' not in x and 'guia' not in x and 'listo' not in x]
print(sys.argv[1],'esperadas',len(san),'detectadas',len(l),'iguales',n,'BIEN' if n==len(san)==len(l) else 'MAL: '+str(san[n:n+3])+' vs '+str(l[n:n+3]),'| dobles',sum('(doble)' in x for x in t),'| otros avisos',len(otros),otros[:2])
P

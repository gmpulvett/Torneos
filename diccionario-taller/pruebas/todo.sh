#!/bin/sh
# Todas las pruebas. Necesita: el sitio servido en 127.0.0.1:8123 (carpeta con Torneos/voz y Torneos/diccionario) y el servicio de pega de la nube (node pruebas/nube_local.mjs).
cd "$(dirname "$0")/.." || exit 1
export NODE_PATH=/opt/npm-tools/node_modules
f=0
paso() { "$@" > /tmp/dp-paso.txt 2>&1; r=$?; grep -v "agent-proxy\|accounts.google\|this host\|Allowed domains\|README\|If a host" /tmp/dp-paso.txt | grep "FALLO\|^not ok\|^# pass\|^# fail\|todo bien\|Error" ; [ $r = 0 ] || f=1; }
paso node --test pruebas/unidad.test.mjs
paso node pruebas/nav/recorrido.js iphone
paso node pruebas/nav/recorrido.js android
paso node pruebas/nav/sininternet.js
paso node pruebas/nav/nube.js
paso node pruebas/nav/dictar.js
paso node pruebas/nav/deletrear.js
[ $f = 0 ] && echo "TODO BIEN" || echo "HAY FALLOS"
exit $f

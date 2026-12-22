# Diccionario Pro

Aplicación web instalable (iPhone, iPad y Android) para escribir o dictar, pulir el texto y copiarlo.
Funciona entera sin internet, con reglas y diccionarios internos: no usa ningún modelo de inteligencia artificial.
Accesible con VoiceOver y TalkBack.

## Carpetas

- `app/` — la aplicación tal como se publica (en el sitio, carpeta `diccionario/`).
  - `js/` — una pieza por archivo, sin dependencias entre pantalla y piezas:
    - `pulido.js`, `puntuacion.js`, `ortografia.js`, `analisis.js`, `texto.js` — el pulido.
    - `dictado.js`, `voz-interna.js` — el dictado (motor interno Vosk y motor del navegador).
    - `preguntas.js`, `escritura.js`, `significado.js`, `sinonimos.js` — las preguntas.
    - `deletreo.js` — deletreo con pista fija por letra. **Las pistas no se cambian nunca.**
    - `dudas.js` — dudas típicas.
    - `memoria.js`, `nube.js`, `almacen.js` — memoria que aprende, copia cifrada y almacén del teléfono.
    - `lexico.js` — lectura de los diccionarios internos. `a11y.js` — avisos del lector y foco. `app.js` — pantallas.
    - `config.js` — versión, carpeta del reconocedor de voz y dirección de la nube.
  - `datos/` — diccionarios internos (los genera `herramientas/construir_datos.py`).
  - `sw.js` — lo genera `herramientas/empaquetar.py`. No se edita a mano.
- `herramientas/` — construir los diccionarios y empaquetar.
- `nube/` — el servicio de la copia cifrada (Cloudflare Workers).
- `pruebas/` — pruebas de cada pieza (`node --test pruebas/unidad.test.mjs`) y de la aplicación en navegador (`pruebas/nav/`).

## Añadir algo nuevo sin rehacer nada

- Una regla de pulido: en `pulido.js` (palabras) o `puntuacion.js` (signos). Añadir el caso a `pruebas/casos.txt`.
- Un tipo de pregunta: una línea en `PATRONES` y un caso en `responder`, en `preguntas.js`.
- Un motor de dictado: un objeto más en `MOTORES`, en `dictado.js`.
- Un modelo de IA, si algún día se quiere: otra pieza con la misma forma que `Pulidor.pulir` o `responder`; la pantalla no cambia.

## Publicar una versión

1. `python3 herramientas/construir_datos.py` (solo si cambian los diccionarios).
2. Subir `version` en `app/js/config.js`.
3. `python3 herramientas/empaquetar.py RUTA/voz`.
4. Pasar todas las pruebas (`pruebas/todo.sh`).
5. Copiar `app/` a la carpeta `diccionario/` del sitio. **Solo con autorización de Daniel.**

## Fuentes de los diccionarios (todas libres)

- Formas y lemas: Wiktionary, vía doozan/spanish_data (CC BY-SA).
- Ortografía y sinónimos: RLA-ES, diccionarios de LibreOffice (LGPL/GPL/MPL).
- Significados: Multilingual Central Repository, vía Open Multilingual Wordnet (CC BY). Opcional: Wikcionario en español (CC BY-SA).
- Frecuencias: hermitdave/FrequencyWords (CC BY-SA). Nombres: INE, vía marcboquet/spanish-names.
- Dictado interno: Vosk y modelo vosk-model-small-es-0.42 (Apache 2.0).

Fuentes de datos: el Wikcionario en español (CC-BY-SA, vía kaikki.org) para significados y sinónimos; WordNet MCR de reserva.

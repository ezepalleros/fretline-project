# FRETLINE

Juego de ritmo para navegador hecho con HTML, CSS y JavaScript vanilla.

## Qué incluye este repositorio

- `index.html`: estructura de la aplicación.
- `css/`: estilos de la interfaz y del juego.
- `js/`: lógica del juego, audio, charts, setlists, multijugador y servicios.
- `assets/`: imágenes, carátulas, fuentes e íconos usados por la página.
- `sound/`: efectos de sonido usados por la página.
- `manifest.webmanifest`, `sw.js`, `favicon.ico`: archivos PWA.

## Ejecutar localmente

No requiere build ni dependencias.

1. Cloná o descargá el repositorio.
2. Copiá `js/firebase-config.example.js` a `js/firebase-config.js` y completá tus valores si querés usar cuentas, puntajes o multijugador. Ese archivo está ignorado por Git.
3. Abrí `index.html` en un navegador moderno.
4. Si necesitás un contexto `http://localhost` (por ejemplo para probar service worker o comportamiento que el navegador limite en `file://`), serví la carpeta con un servidor estático:

```bash
python -m http.server 8000
```

Luego abrí `http://localhost:8000/`.

## Notas

- Las canciones, paquetes descargados y audio cargados desde el equipo se mantienen en memoria durante la sesión.
- Las preferencias se guardan localmente cuando el navegador lo permite.
- `js/firebase-config.example.js` es sólo una plantilla con placeholders. La configuración real va en `js/firebase-config.js`, que queda fuera del repositorio.
- Sin ese archivo la página funciona igual; solamente se desactivan las funciones que dependen de Firebase.

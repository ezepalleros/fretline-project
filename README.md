# FRETLINE — proyecto en archivos separados

## Abrir el juego

1. Extraé el ZIP completo en una carpeta.
2. Abrí **index.html** directamente con Chrome o Firefox.
3. Mantené juntas las carpetas `css/` y `js/`: el HTML referencia archivos por rutas relativas.

No hay frameworks, bibliotecas, servidor obligatorio, instalación ni build step.
Se usan `<script src>` clásicos y ordenados (no módulos ES) para soportar `file://`.
El estado de canciones, paquetes descargados y audio sigue existiendo solo en memoria.
Los controles y ajustes se guardan en una cookie cuando el navegador lo permite.
La búsqueda Chorus Encore sigue utilizando únicamente sus dos endpoints originales.

> **Carpeta `herramientas/`**: contiene los scripts de búsqueda en Chorus, los JSON de datos y los informes
> de auditoría mencionados más abajo (`*-chorus-lookup.js`, `*-chorus-matches.json`, `FALTANTES-*`, `*-EXCLUIDOS-*`).
> No se publica en Hosting ni la carga el juego. Ver `herramientas/LEEME.txt`.

## Estructura

```text
fretline-project/
├── index.html              HTML de todas las pantallas, sin lógica incrustada
├── css/
│   ├── base.css            Base, inicio, dificultad, controles, buscador
│   ├── gameplay.css        Highway, HUD, medidores y estados de juego
│   ├── dialogs.css         Modales, calibración, resultados y móvil
│   ├── theme-reflect-notes.css  Estilo Reflect Notes y multiplicador bajo notas
│   └── leaderboard.css      Tablas y formulario de publicación
├── js/
│   ├── core.js             Constantes, utilidades, diagnóstico, estado
│   ├── firebase-config.js  Datos públicos para conectar Firebase
│   ├── leaderboard.js      Ranking, nickname, API REST y publicación
│   ├── preferences.js      Cookies para preferencias (no canciones)
│   ├── chart-parser.js     Parser de .chart
│   ├── midi-parser.js      Parser de .mid
│   ├── song-ini.js         Metadatos song.ini
│   ├── tempo-map.js        Conversión ticks/segundos, cambios BPM
│   ├── audio.js            Web Audio, reproducción, pausa
│   ├── clock.js            Reloj visual suavizado
│   ├── judgement.js        Aciertos, acordes, sustains, poder estrella, rock meter
│   ├── rendering.js        Highway, notas, puntaje, multiplicador, HUD
│   ├── song-loader.js      Carga de archivos y decodificación de audio
│   ├── difficulty.js       Cambio de dificultad
│   ├── controls.js         Reasignación de teclas y lógica de UI
│   ├── calibration.js      Calibración de audio y visual
│   ├── sng-reader.js       Desempaquetado seguro de .sng
│   ├── chorus.js           Buscar, descargar y cachear en memoria
│   ├── events.js           Botones, drop zone, controles de formularios
│   └── keyboard-events.js  Eventos teclado, guard Firefox y bucle de animación
├── firebase/
│   └── database.rules.json  Reglas de seguridad para Realtime Database
└── README.md
```

## Importante sobre el orden

Los scripts se cargan secuencialmente desde el final de `index.html`,
compartiendo el entorno léxico global de scripts clásicos del navegador.
**No se deben usar** `type="module"`, `async` ni cambiar el orden sin adaptar las dependencias.
Ningún módulo carga otros módulos por red ni modifica el comportamiento de juego.
Para desarrollo futuro, mantener cada responsabilidad en su archivo o migrar
a módulos ES cuando exista un servidor local; no es necesario hacerlo ahora.

## Qué se cambió

- **Organización solamente:** se separaron CSS y JS en archivos específicos,
  sin cambiar la implementación de parsers, audio, reloj, puntuación, calibración,
  Chorus, cookies ni manejo de acordes.
- **Presentación:** el multiplicador que ya existía en el HUD aparece también
  bajo la línea de acierto; usa el mismo `multiplier(g)` existente.
- En `song-loader.js`, la función `screen` se convierte en una expresión `const`
  para no pisar el objeto global `window.screen` en un script clásico.

## No incluido todavía

Las tablas de puntuación se implementaron en v0.8.0 mediante Firebase.
No se implementaron cuentas permanentes ni multijugador.

## v0.7.1 — interfaz Chorus y nombres de charters

- Cada resultado de Chorus muestra el progreso **rellenando la tarjeta de esa canción**,
  desde la izquierda hasta la derecha. El porcentaje y los MiB se leen dentro
  de la tarjeta, con un botón para cancelar la descarga mientras está activa.
  Si falta `Content-Length`, el relleno se muestra indeterminado.
- El texto **POR DEFECTO** se quitó de las tarjetas de dificultad. Hard sigue
  siendo la dificultad preferida cuando existe; no se modificó su selección.
- Nombres de charters/artistas/canciones que contengan etiquetas decorativas
  de formato (`<b>`, `<color=#...>` y similares) se muestran como texto plano.
  Los metadatos de la canción en memoria no se alteran.
- No se cambiaron el reloj, la lectura de charts/MIDI, el audio ni los aciertos.

## v0.7.2 — vista inicial y HUD simplificado

- Al entrar al juego, resultados o calibración, se desplaza inmediatamente
  la página hasta arriba, cancelando el desplazamiento previo de los resultados
  de Chorus. Reiniciar también vuelve al comienzo de la pantalla de juego.
- Se eliminó del panel derecho el puntaje duplicado, el combo y multiplicador
  repetidos, junto con los dos textos explicativos señalados en la captura.
- El puntaje y el multiplicador permanecen visibles dentro de la carretera.
- Los cálculos de score/combo/multiplicador, reloj, audio y controles no cambian.

## v0.8.0 — Clasificaciones de puntuación con Firebase

**Implementado:** tablas de hasta 50 puntajes por canción y dificultad, ordenadas
por puntaje descendente, con nickname dorado para quien consiguió 100 % de
aciertos. Las tablas se pueden consultar debajo de los resultados de Chorus
(**Ver clasificación**, sin descargar), debajo de la tarjeta **Ready to play** y
al finalizar una partida. Se actualizan al abrir o pulsar **Actualizar**, no
utilizan escucha permanente. La subida es **voluntaria**: nunca se manda una
partida automáticamente.

En Resultados el jugador elige o cambia su nickname y pulsa **Publicar puntaje**.
El nickname se intenta recordar en una cookie por 180 días. No se almacenan
canciones, chart ni audio. Firebase Authentication (sesión anónima) se utiliza
solamente al publicar: sus tokens se guardan **en memoria** y desaparecen al
cerrar la página. Se conserva el mejor puntaje de cada sesión anónima por
canción/dificultad; un puntaje inferior no reemplaza uno superior de la misma
identidad anónima. Al volver a abrir la página puede crearse otra identidad
anónima, así que no equivale a una cuenta permanente.

**Identificación de charts:** Chorus utiliza el MD5 del archivo `.sng` (prefijo
`c_`). Los charts locales usan SHA-256 de `notes.chart` o `notes.mid` (prefijo
`l_`). Versiones distintas de un tema no comparten clasificación por accidente.
Los nombres de autor no afectan este ID. Si el navegador no soporta Web Crypto
en el origen, la canción local sigue siendo jugable pero su ranking no puede
consultarse/publicarse.

### Habilitar Firebase (paso obligatorio para tablas reales)

1. Crear un proyecto en [Firebase Console](https://console.firebase.google.com/).
2. En **Build → Realtime Database**, crear una base. **Esta implementación es
   para Realtime Database, NO Cloud Firestore**.
3. En **Authentication → Sign-in method**, habilitar **Anonymous**.
4. En **Realtime Database → Rules**, pegar el contenido completo de
   `firebase/database.rules.json` y **publicar las reglas**. No habilitar
   escritura pública sin autenticación. La lectura pública solo admite
   consultas acotadas de puntajes.
5. Abrir `js/firebase-config.js` y reemplazar los valores vacíos:

   ```js
   const FRETLINE_FIREBASE = {
     apiKey: 'CLAVE_API_WEB_DE_TU_PROYECTO',
     databaseURL: 'https://TU_BASE-default-rtdb.firebaseio.com'
   };
   ```

   En algunas regiones la URL termina en `firebasedatabase.app`. Copiar
   **exactamente** la URL que muestra Firebase. La API key web es pública:
   **NO usar archivos de cuenta de servicio, private keys, ni secretos admin**.
6. Abrir `index.html`. Para comprobar cookies y uso de Firebase desde el
   navegador, se recomienda servir la carpeta mediante localhost, por ejemplo:

   ```bash
   python -m http.server 8000
   ```

   Y navegar a `http://localhost:8000/`. No hay compilación ni dependencias;
   el resto del juego sigue funcionando abriendo `index.html` directamente.
   Algunos navegadores restringen cookies o funciones criptográficas en
   `file://`, por lo que la persistencia del nickname puede no funcionar allí.

Si los datos de configuración están vacíos, el juego **no hace peticiones a
Firebase**, muestra "Clasificación disponible al conectar Firebase" y permite
seguir jugando como antes.

### Seguridad y límites

- Las reglas limitan lectura a 50 filas ordenadas por puntaje, exigen usuario
  anónimo para escribir y validan formato, tamaño, porcentaje y rango.
- **Los puntos provienen del navegador y no están verificados por un servidor**.
  Una persona con conocimientos técnicos podría falsificarlos. Para un ranking
  competitivo real se necesitaría validación de partidas en un backend y
  medidas adicionales contra spam/abuso. La autenticación anónima no lo evita.
- No se implementaron cuentas permanentes, multijugador ni moderación de
  nicknames. No se añadió ninguna librería ni build step.
- Nuevos archivos: `css/leaderboard.css`, `js/firebase-config.js`,
  `js/leaderboard.js`, `firebase/database.rules.json`.

## v0.8.1 — Firebase conectado al proyecto web

La configuración pública proporcionada por el propietario está incluida en
`js/firebase-config.js` para el proyecto Firebase **guitar-magestic**.
FRETLINE usa únicamente Firebase Authentication REST y Realtime Database REST;
**no requiere** copiar el `<script type="module">` del SDK web ni añadir
Analytics. La API key web es pública, pero no reemplaza las reglas de seguridad.

**Para que funcione en la base real:**
1. En Firebase Console → **Realtime Database → Reglas**, publicar las reglas
   de `firebase/database.rules.json` (no en Cloud Firestore).
2. En **Authentication → Sign-in method**, habilitar **Anónimo** y guardar.
3. Abrir el proyecto desde un origen de desarrollo como `http://localhost:8000`
   o desde un hosting HTTPS. `file://` sigue sirviendo para jugar, pero los
   navegadores pueden restringir funciones o cookies locales.
4. Abrir una clasificación y comprobar lectura; completar una canción y usar
   **Publicar puntaje** para probar escritura. La publicación nunca es automática.

No hay verificación de las credenciales ni del funcionamiento de la base en vivo
hecha desde este entorno. El nickname se recuerda en cookie si el navegador
lo permite, pero la identidad anónima y sus tokens duran solo esa sesión.


## Efectos de sonido y teclas por carril

- **Settings → Volumen de efectos:** 0–100%, con cambios inmediatos incluso si hay un efecto reproduciéndose. No modifica el volumen de las canciones (Web Audio API).
- **♫ SFX ON/OFF** en la barra superior sigue silenciando exclusivamente los efectos.
- El porcentaje de volumen, el estado de mute y las teclas se guardan en la cookie existente cuando `file://` permite cookies; nunca en almacenamiento persistente de canciones.
- Las cinco teclas configuradas se dibujan debajo de sus respectivos carriles, junto a la línea de acierto. Al reasignar una tecla se actualiza automáticamente el dibujo.

## Multijugador (Firebase Hosting)

Esta edición agrega salas con código, de 1 a 6 jugadores, votación de cuatro canciones con hasta tres saltos por ronda y tres rondas de puntajes. El modo individual continúa sin cambios. Consulta `../MULTIPLAYER-README.md` en la raíz del ZIP para el despliegue, las reglas de Firebase y las limitaciones de la primera versión casual.

### Online v1.0.4
Las canciones se descargan y preparan automáticamente después de votar. Las rondas no tienen derrota, muestran el total acumulado y avanzan solas hasta la tercera canción.

### Online v1.0.5

Votaciones aleatorias entre páginas distintas de Chorus, sin repetir charts ofrecidos en la misma sala durante las tres rondas. Inicio automático inmediato cuando todos los jugadores hayan preparado el audio, sin cuenta regresiva de ocho segundos. No cambiaron las reglas de Realtime Database; se publica solo Hosting.

## Multijugador · Guitar Hero Legacy (v1.0.6)

Solo canciones confirmadas por título+artista en un catálogo de 170 canciones de Guitar Hero II/III/World Tour/Warriors of Rock. La verificación no garantiza que el chart de Chorus sea una extracción original. Se excluyen ejercicios y batallas; no se repiten canciones entre votaciones aunque existan MD5 distintos. Ver `js/gh-legacy-setlist.js`.


## v1.0.7: pulsaciones sin nota

Después de acertar o fallar la primera nota, una pulsación nueva de un carril
sin nota válida rompe el combo e impide una partida perfecta. Antes de juzgar
la primera nota, probar las teclas es gratuito. Las pulsaciones parciales de
acordes flexibles no se penalizan; tampoco las teclas repetidas por mantenerlas
presionadas, las liberaciones ni la activación de Poder Estrella. Las pulsaciones
sin nota no dañan el Rock Meter. Se cuentan por separado en Resultados y
se incluyen en el porcentaje de precisión en modo individual y multijugador.
El modo multijugador sigue sin derrota por Rock Meter.

## v1.1.0 — Resultados y clasificación

El logo FRETLINE es un acceso de inicio. Los botones de reintento y cambio de dificultad están sobre la publicación opcional. Los puntajes de partidas perdidas por Rock Meter también pueden publicarse en Realtime Database: el registro incorpora `failed: true`, que se presenta en rojo. Los puntajes preexistentes sin ese campo siguen siendo compatibles.

Para instalar desde Windows, extraé la carpeta y ejecutá `ACTUALIZAR-WEB.bat`. Esta versión publica tanto Hosting como las reglas de Firebase porque se agregó la validación opcional del campo `failed`.


## v1.1.2 — No Fail y notas largas falladas

- En el modo individual, una partida con No Fail activo en cualquier momento no puede publicar puntajes. La exclusión se muestra en Resultados y se comprueba antes de enviar. La publicación de rondas multijugador no cambia.
- Los sustains fallados permanecen dibujados con colas desaturadas y transparentes hasta que terminan, aunque pasen otras notas. No alteran puntos ni aciertos.
- Para publicar esta versión en Windows ejecutá `ACTUALIZAR-WEB.bat` desde esta carpeta. Solo publica Hosting; las reglas de Realtime Database no cambian.


## v1.3.1 — Buscador auxiliar de Band Hero (consolas)

- Se incluye `band-hero-chorus-lookup.js`, **herramienta independiente**, no cargada por
  `index.html`. Reemplaza la lista de Warriors of Rock por las **65 canciones de
  Band Hero para PS2, PS3, Xbox 360 y Wii** (no las 30 de Nintendo DS).
- Para ejecutarla, abrí una página externa que admita llamadas CORS a
  `https://api.enchor.us`, abrí las herramientas de desarrollador y pegá el
  contenido del archivo en la consola. El navegador exportará
  `band-hero-chorus-matches.json`. No modifica canciones ni puntajes de Fretline.
- Compara título y artista completos con normalización de acentos, signos y
  unos pocos alias conocidos. Desestima otras canciones, remixes, mashups y
  grabaciones distintas; prioriza candidatos atribuidos a estudios de Guitar Hero.
- Conserva `index`, `query`, `title`, `artist`, `status`, `how` y `matches` del
  formato anterior. Añade avisos de revisión y distingue errores de red.
- La lista se contrastó con el anuncio del repertorio de Activision de 2009,
  publicado por GameSpot y Game Informer.
  https://www.gamespot.com/articles/band-hero-full-setlist-revealed/1100-6237261/
  https://gameinformer.com/b/news/archive/2009/10/19/full-band-hero-track-list-revealed.aspx
- Publicación de v1.3.1: **solo Firebase Hosting**; `firebase/database.rules.json`
  y los datos existentes en `/scores` permanecen intactos.

**LIMITACIÓN:** identificar el título y el artista, o encontrar un charter de
Neversoft, no garantiza que el paquete sea una extracción fiel del juego.
La consulta requiere conexión, CORS y disponibilidad de Chorus Encore; puede
recibir límites de uso. Se deben revisar los candidatos y probar las canciones
antes de incorporarlas a un catálogo publicado.


## v1.3.2 — Setlist de Band Hero (consolas)

- Se añadió una pestaña **Band Hero · 65** junto a los demás juegos en
  Setlist → Repertorio por juego. Contiene exactamente las 65 canciones del
  disco para PS2/PS3/Xbox 360/Wii (no el repertorio de Nintendo DS), ordenadas
  por sus **11 escenarios originales**, con selector de escenario, buscador,
  filtro de charts, paginación y las mismas tarjetas y botones de carga.
- `js/band-hero-catalog.js` es un catálogo estático, cargado como script clásico
  antes de `js/setlist.js`: no solicita Chorus al entrar ni al filtrar.
- 63 temas eligen un chart del archivo `band-hero-chorus-matches (1).json`
  proporcionado por el usuario, con preferencia por Neversoft para la edición
  de consolas. Para `Back Again` (Parachute) y `Rock Star` (N.E.R.D.) se usaron
  los MD5 de los enlaces individuales compartidos por el usuario, sin afirmar
  que su SNG está verificado. Estos dos muestran una advertencia visible y
  quedan fuera del filtro «Solo charts confirmados».
- Fuentes de canciones/escenarios:
  https://guitarhero.fandom.com/wiki/Band_Hero/Setlist
  https://en.wikipedia.org/wiki/Band_Hero#Console_soundtrack
  Fuentes de los dos enlaces manuales:
  https://enchor.us/chart/91bfd178bf8e517871f036bee1db0c8f
  https://enchor.us/chart/5be54d35e21d59ebcb2ec2ba6f333be3
- Solo se publican archivos estáticos con **Firebase Hosting**. No cambiaron
  las reglas de Realtime Database ni los registros anteriores de `/scores`.

**LIMITACIÓN:** no se verificó la descarga o la reproducción de los paquetes
SNG en Chorus Encore desde este entorno; un MD5 válido y el nombre del charter
no prueban que el audio/chart sea original ni que el archivo pueda reproducirse.
No se agregaron nuevos endpoints ni persistencia de canciones.


## v1.3.3 — Tarjetas consistentes para los dos charts manuales de Band Hero

- `Back Again` y `Rock Star` seguían una ruta especial en `js/setlist.js` por
  venir de enlaces manuales compartidos por el usuario. Esa ruta marcaba las
  tarjetas como `readOnly`, quitaba `+ Lista` y eliminaba `Ver clasificación`,
  por eso no se veían iguales que las demás canciones del repertorio.
- Ahora ambos charts se renderizan con el **mismo layout y las mismas acciones**
  que el resto de Band Hero: botón `+ Lista` cuando está disponible, bloque
  `Ver clasificación` y la misma estructura visual de tarjeta.
- La marca interna `manual` se conserva solo para el filtro **Solo charts
  confirmados**, de modo que estos dos temas siguen quedando fuera de ese filtro
  hasta que su paquete se verifique.
- No se alteró la lógica de carga, descarga, audio, timing ni los datos de
  `/scores`. Solo cambió la presentación de las tarjetas.

**LIMITACIÓN:** los dos charts siguen dependiendo de los enlaces manuales ya
aportados y continúan sin metadatos completos confirmados dentro del catálogo.
Por eso pueden seguir mostrando la portada genérica o menos información textual
que otras canciones, pero ya no pierden acciones ni cambian de diseño.


## v1.3.4 — Portadas reales para Back Again y Rock Star (Band Hero)

- Las dos fichas creadas a partir de enlaces manuales tenían
  `albumArtMd5: null`. `SongCovers` no podía deducir ninguna portada de un
  identificador de chart: son hashes distintos.
- Se documentan los álbumes verdaderos (`Losing Sleep` de Parachute y
  `In Search Of...` de N.E.R.D.) y se ofrecen URLs HTTPS de sus carátulas
  reales, con una segunda URL alternativa para cada una. **No se inventan MD5**
  para Chorus ni se cambia el MD5 del `.sng`.
- Ambas fichas siguen pasando por `makeItem` y `SongCovers.make`, igual que
  las demás tarjetas. El cargador de portadas ahora acepta un campo opcional
  `coverImageUrls` solo en proveedores conocidos; el resto del catálogo sigue
  cargando `albumArtMd5` de Chorus sin variaciones.
- Fuentes de las carátulas: Apple Music / Shazam (Parachute), fanart.tv y
  Last.fm (N.E.R.D.). Las imágenes se cargan directamente desde esas fuentes.
- No cambian la jugabilidad, la descarga de charts, las cuentas, los registros
  de `/scores` ni las reglas de Firebase. Solo es necesario publicar Hosting.

**LIMITACIÓN:** este entorno no pudo obtener los archivos de portada para
incluirlos localmente. Por eso su visualización requiere conexión y que el
proveedor de imágenes permita el acceso desde el navegador. Cuando fallan
ambos enlaces de una canción, sigue apareciendo el diseño de respaldo.
El audio y las notas de ambos `.sng` siguen sin verificarse.


## v1.3.5 — Rock Star usa la misma portada visible que Chorus Encore

- En v1.3.4, `Rock Star` seguía una ruta especial con `coverImageUrls` externas.
  Eso permitía mostrar una carátula, pero no garantizaba que fuera la misma
  imagen visible en la ficha de Chorus Encore.
- Ahora `Rock Star` deja de depender de esa ruta especial y usa una portada
  local fija tomada de la ficha compartida por el usuario en Chorus Encore.
  Se asigna mediante `localCoverUrl`, igual que cualquier otra portada local
  autorizada por catálogo, y pasa por `SongCovers.make` como las demás.
- También se completaron los metadatos visibles de `Rock Star` con álbum
  `In Search Of...`, género `Hip Hop`, año `2002` y charter `Neversoft`, tal
  como aparecen en la captura del chart.
- No se tocó la lógica de juego, descarga, tiempo, audio ni `/scores`. Solo es
  necesario publicar Hosting.

**LIMITACIÓN:** esta corrección fija exactamente `Rock Star`. `Back Again`
conserva su situación previa hasta contar con una referencia equivalente de su
ficha en Chorus Encore o un `albumArtMd5` verificable.


## v1.3.6 — Catálogo completo de Band Hero unificado (65 canciones)

Se reconstruyó `js/band-hero-catalog.js` con las 65 canciones del disco de
consolas organizadas por sus 11 escenarios, a partir del JSON original de
búsquedas y de los dos enlaces aportados. Se conservó sin cambios el MD5 de
cada uno de los 63 charts seleccionados del JSON.

- **Las 65 entradas tienen la misma estructura** y se renderizan por un único
  método (`bandHeroCard` → `makeItem` → `SongCovers.make`). No hay una ruta
  `manual` ni diferencia para `Back Again` / `Rock Star` en el filtrado,
  los botones o la clasificación.
- `Rock Star` conserva su portada local tomada de la ficha de Chorus que el
  usuario mostró. `Back Again` usa una portada de su disco `Losing Sleep`
  mediante el mismo componente `SongCovers`, con URLs HTTPS de reserva. No se
  sustituye su MD5 de chart por un hash de portada.
- El filtro de charts aplica el mismo criterio (MD5 bien formado) a las 65.
- Las dificultades de los dos charts enlazados tienen información desconocida
  en el catálogo. No se crean recuentos de notas falsos; el panel de
  clasificación permite abrir sus pestañas en lugar de deshabilitarlas todas.
- No se producen nuevas consultas automáticas a Chorus al explorar la setlist.
- Se conserva el mismo flujo `Cargar canción` y los archivos `.sng` continúan
  descargándose solo cuando el jugador lo solicita.

**LIMITACIÓN:** los dos enlaces manuales no aportan los recuentos de notas,
la duración del archivo `.sng` ni su `albumArtMd5`. El JSON de Chorus que se
recibió no incluía esas coincidencias, y no se pudo comprobar la descarga de
los 65 paquetes en este entorno. Las tarjetas tienen el mismo funcionamiento
de navegación y carga, pero no sería correcto prometer que las 65 canciones
se reproducen sin haber descargado y validado sus `.sng`. Al cargar por primera vez alguno
de esos dos SNG, `chorus.js` obtiene los recuentos reales de notas y la duración
del audio ya decodificado y completa su ficha en memoria. De esta forma
**+ Lista funciona después de cargar la canción**, sin guardar recuentos
inventados ni añadir búsquedas automáticas. Si el usuario intenta agregarla
antes, el botón explica que primero debe cargar el chart. La portada de `Back Again`
proviene del álbum publicado, no de un `albumArtMd5` confirmado en Chorus.

**Publicación:** solo Firebase Hosting. Realtime Database, sus reglas y
`/scores` siguen sin cambios.


## v1.3.7 — Duraciones visibles para las 65 canciones de Band Hero

- **Rock Star (N.E.R.D.)** ahora muestra **4:19**; **Back Again (Parachute)**,
  **3:11**, como figuran en el repertorio original de Band Hero (consolas):
  https://guitarhero.fandom.com/wiki/Band_Hero/Setlist
- Las otras 63 canciones conservan sus duraciones del JSON de Chorus.
  Las 65 usan la misma estructura de datos y el mismo `makeItem`.
- `song_length` se expresa en milisegundos, igual que en todas las otras
  entradas de Chorus. No se inventaron IDs ni recuentos de notas.
- Tras cargar realmente cualquier SNG, la duración del audio decodificado
  reemplaza a la publicada en el catálogo y actualiza la tarjeta visible sin
  desmontar el panel de dificultad ni alterar la reproducción.
- La actualización del texto es común a los juegos del repertorio; no se
  introducen excepciones visuales para Back Again o Rock Star.

**LIMITACIÓN:** 4:19 y 3:11 son las duraciones publicadas de las canciones
**dentro de Band Hero**, no medidas aquí a partir de los dos SNG enlazados.
La duración exacta del paquete se actualizará al cargarlo. Los contadores de
notas ausentes siguen requiriendo analizar el SNG real. No se pudo verificar
la disponibilidad/reproducción de esos paquetes desde este entorno.

**Despliegue:** solo Firebase Hosting. No se modificaron `/scores` ni las reglas
Realtime Database, ni se alteraron audio, reloj, sincronización o jugabilidad.


## v1.3.8 — Guitar Hero Live + GHTV

- Añadido **Guitar Hero Live** a Setlist → Repertorio por juego, junto a los demás juegos.
  Se importa el JSON proporcionado por el usuario `gh-live-chorus-matches-001-548.json`.
  Contiene 548 canciones únicas: 42 del disco, 194 nuevas de GHTV inicial y
  312 nuevas añadidas. Seis canciones del disco también aparecen en la lista de
  GHTV inicial y siete en GHTV añadidas; cada canción aparece una sola vez en
  «Todas», y también bajo su sección GHTV cuando corresponde.
- El catálogo marca 295 temas con al menos un chart candidato de Chorus y
  **253 sin coincidencia** (88 de GHTV inicial, 165 de GHTV añadidas).
  Ninguna de las 42 canciones del disco falta. No se inventaron MD5, duración,
  portada ni notas para los 253 temas pendientes.
- `js/gh-live-catalog.js`: catálogo estático en script clásico, con nombre,
  artista, procedencia, grupo, MD5, portada `albumArtMd5`, duración y
  dificultades originales aportadas por el JSON cuando están disponibles.
  Priorizamos los charts acreditados a FreeStyleGames y metadatos más completos.
- Nuevos chips de sección, selector de escenarios de GH Live y programas de
  GHTV agregadas, buscador, filtro, paginación y mismas tarjetas/carga que otros
  repertorios. Los 253 sin chart se muestran como pendientes con la opción
  **Buscar chart** bajo demanda, sin consultas automáticas al navegar.
- Reporte completo de pendientes: `FALTANTES-GUITAR-HERO-LIVE.txt` y `.csv`.
- La web continúa siendo HTML/CSS/JS clásico sin frameworks ni compilación.
  No se modificó la jugabilidad, audio, reloj, sincronización ni las reglas de
  Firebase o los datos de `/scores`.

**LIMITACIÓN IMPORTANTE:** Guitar Hero Live emplea una guitarra de **seis
botones en dos filas de tres**, no la de cinco botones de FRETLINE. Los
metadatos de la API de Chorus y la atribución a FreeStyleGames no garantizan
compatibilidad de notas, descarga ni reproducción; hace falta probar cada SNG
real antes de afirmar que es jugable. «No-match» es ausencia de coincidencia
**en la búsqueda ejecutada**, no prueba de inexistencia en Chorus.

**Publicación:** solo Firebase Hosting. Realtime Database sin cambios.
Fuentes: https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero_Live


## v1.3.9 — Versiones de estudio alternativas para canciones Live de GHTV

- Se conservan las 548 entradas de GH Live y GHTV. De las 253 entradas que
  no tenían chart, 6 temas terminados en **(Live)** ahora se asocian con un
  chart de estudio *ya existente* en el JSON de GH Live o los otros catálogos
  del juego, comprobando título y artista exactos tras normalizar tipografía.
  Se guarda el MD5 auténtico y los metadatos completos del candidato, no se
  crean hashes ni duraciones artificiales. Resultado local: 301 charts y 247
  entradas pendientes. Se actualizan los informes TXT y CSV de faltantes.
- Si otra canción terminada en **(Live)** sigue pendiente, al pulsar **Buscar
  versión de estudio** FRETLINE consulta Chorus usando el título sin «(Live)»
  y el mismo artista; solo acepta resultados con coincidencia de ambos.
  La búsqueda se realiza **bajo demanda**, hasta tres consultas como máximo,
  utilizando la caché en memoria. No hay búsquedas al navegar. Por ejemplo,
  «Nightmare (Live) — Avenged Sevenfold» busca «Nightmare Avenged Sevenfold».
- La tarjeta conserva la canción original en la setlist, pero advierte
  **«Versión de estudio · no es la grabación en vivo»** cuando el chart
  seleccionado no es el directo de GHTV. Los filtros incluyen las coincidencias
  resueltas en la sesión. El resto de los juegos sigue con su propia búsqueda.
- No se cambiaron audio, timing, gameplay, /scores ni reglas de Firebase.
  Se publica solo Firebase Hosting.

**LIMITACIÓN:** no se validaron las descargas ni los SNG de Chorus desde este
entorno. Que exista el MD5 no garantiza que el chart pueda jugarse en FRETLINE,
que utiliza cinco botones mientras Guitar Hero Live utiliza seis. Algunas
canciones pueden seguir sin candidato si Chorus no devuelve una coincidencia
de título y artista. No se sustituye la grabación Live por otra sin avisar.


## FRETLINE v1.3.10 — Bandas: Queen

- En **Setlist → Bandas → Queen** se muestra el catálogo `queen-chorus-matches.json`:
  **62 entradas distintas** (60 canciones principales y dos mashups comunitarios) y **97 charts**.
- Las variantes RB3, Live y Fast se agrupan como alternativas dentro de su canción:
  no ocupan una tarjeta principal duplicada. Todas utilizan `makeItem`,
  `SongCovers.make`, `loadChorusSong`, el botón «+ Lista» y la clasificación.
- Para cada título hay un chart principal elegido según las valoraciones de
  metadatos del JSON y botón para mostrar las alternativas, incluidos oficiales
  y de la comunidad, todos con MD5, portada y duración propios.
- El filtro «Solo charts confirmados» requiere MD5 conocido; NO significa que
  se haya verificado el paquete SNG mediante reproducción.
- En el repertorio general se agregan los títulos nuevos de Queen; los otros
  artistas mantienen la búsqueda manual preexistente.
- No se modificaron sonido, timing, jugabilidad, Firebase `/scores` ni reglas.

**LIMITACIÓN:** la calidad y compatibilidad son estimaciones obtenidas de los
metadatos. No se verificaron los 97 SNG descargándolos y reproduciéndolos.
Los dos mashups no son canciones originales de estudio de Queen; están
señalados como tales.


## FRETLINE v1.3.11 — Queen sin mashups «but» ni etiquetas de calidad

- En **Setlist → Bandas → Queen** se eliminó «Another One Bites The Dust but
  It's Du Hast» y cualquier chart cuyo título contenga la palabra `but`.
  El medley «We Will Rock You/Let Me Entertain You» se conserva porque no es
  una versión `but` (es una pista distinta incluida en el catálogo original).
- Ahora hay **61 entradas de Queen** y **96 charts**, con 35 alternativas
  agrupadas bajo su tema principal. El menú de Queen y la búsqueda general
  dejan de incluir la entrada descartada.
- Las tarjetas principales y las alternativas dejan de mostrar los rótulos
  «Mashup comunitario · versión especial», «Chart acreditado a estudio ·
  calidad estimada alta», «Chart de comunidad · requiere revisión», etc.
  Se mantienen las portadas, títulos, artistas, duraciones, botones para cargar
  y añadir a listas, y la clasificación.
- El estado inferior se simplificó sin afirmaciones de calidad.

**LIMITACIÓN:** la preferencia de charts sigue usando los datos del catálogo
original; no se inspeccionó ni reprodujo cada SNG. Esta actualización no
modifica la lógica de audio, timing, juego ni los datos de `/scores`.

**Publicación:** solo Firebase Hosting; no cambian las reglas de Database.


## FRETLINE v1.3.12 — Bandas: Metallica con el diseño limpio de Queen

- Se añade **Setlist → Bandas → Metallica** como catálogo local de charts con portada, duración y MD5
  procedentes de las setlists existentes de Guitar Hero III y World Tour.
- Se conservan alternativas completas, incluida la diferencia entre los solos J.H. y K.H. de
  *Suicide & Redemption*, agrupadas dentro de una tarjeta por tema.
- El mismo renderizador de Queen muestra el repertorio: sin títulos «but», sin puntuaciones de
  calidad, sin mensajes de «chart oficial/comunidad» y sin diferencias en los botones.
- Se añade `metallica-chorus-lookup.js` para buscar canciones nuevas de Metallica en Chorus
  manualmente desde la consola del navegador. No se ejecuta automáticamente en la web.
- No se modificaron audio, timing, `/scores`, Firebase ni la lógica del juego.

**LIMITACIÓN:** la colección actual de Metallica usa únicamente los charts YA PRESENTES en los
catálogos del proyecto, no todos los disponibles en Chorus Encore. Para ampliarla como hicimos con
Queen, hay que ejecutar el script externo y proporcionar `metallica-chorus-matches.json`. No se
verificó la reproducción real de cada SNG. El rótulo «Solo charts confirmados» sigue significando
«con MD5 en el catálogo», no una comprobación de jugabilidad.

**Publicación:** solo Firebase Hosting.


## FRETLINE v1.3.13 — Metallica ampliado con charts comunitarios de Chorus

- En **Setlist → Bandas → Metallica** se muestran **136 canciones distintas** con
  **305 charts** (principal más alternativas). Proceden del nuevo archivo
  `metallica-chorus-matches.json` y se conservan los identificadores originales
  que ya estaban en la versión anterior.
- Se incluyen charts de comunidad; un chart no tiene que ser oficial para
  aparecer. Se priorizan metadatos completos, cuatro dificultades de guitarra,
  título original y procedencia acreditada. Los charts disponibles únicamente
  en Expert se incluyen cuando no existe mejor alternativa.
- Las versiones alternativas como directos, interpretaciones J.H./K.H. o
  distintos charters quedan bajo una sola tarjeta, sin repeticiones en la lista.
- Se excluyen bromas y mashups, versiones "but", remixes ajenos, full albums,
  conciertos completos y medleys de solos. Los temas grabados legítimos como
  «Ronnie Rising Medley» no se descartan por la palabra "medley".
- Las tarjetas usan el **mismo renderizador que Queen**, con portada de Chorus
  (`albumArtMd5`), duración (`song_length`), autor del chart, «Cargar canción»,
  «+ Lista» y «Ver clasificación». Sin textos de calidad ni avisos decorativos.
- La lista general de artistas se actualiza con las nuevas canciones.
- Se adjunta `METALLICA-EXCLUIDOS-v1.3.13.txt` para revisar lo descartado.

**LIMITACIÓN:** cuatro canciones de la búsqueda solo tienen charts cuyos
metadatos carecen de duración o portada en Chorus («A Corpse Without Soul»,
«Eye of the Beholder», «The House Jack Built», «The Struggle Within»). Esas
cuatro no aparecen aún en Bandas para evitar tarjetas inconsistentes. La
calidad musical, sincronización y reproducción no se han verificado descargando
cada SNG; contar con cuatro dificultades no garantiza que estén bien diseñadas.

**Publicación:** solo Firebase Hosting. No se alteran las reglas de Realtime
Database, la rama `/scores`, ni el juego/audio/timing.


## FRETLINE v1.3.14 — Bandas organizadas por álbum

- En **Setlist → Bandas → Queen/Metallica** aparece un selector con **Todos los álbumes**, cada álbum que tenga canciones y **Otros**, con cantidades reales de cada colección.
- **Otros** contiene charts sin álbum reconocido de la discografía configurada, material en vivo sin álbum identificado, singles, colaboraciones y medleys (aunque sus metadatos mencionen un álbum de estudio).
- Las variantes de nombres de álbum se agrupan (p. ej. `A Night At The Opera`, `ReLoad`, `Hardwired...To Self-Destruct`, `Metallica (Black Album)`); las alternativas de una misma canción siguen juntas.
- En **Todos los álbumes**, las canciones están agrupadas con encabezados de álbum ordenados cronológicamente; dentro de cada uno se ordenan alfabéticamente. Los filtros, la búsqueda y **Mostrar más** funcionan dentro del álbum seleccionado.
- No se modificaron los catálogos de Queen y Metallica ni ningún MD5, `albumArtMd5`, archivo SNG, `scores` o datos de usuario. Se reutiliza el mismo sistema de carga, botones y portadas.
- Las bandas que todavía se muestran desde repertorios históricos (sin metadatos de álbum) no reciben secciones inventadas.

**LIMITACIÓN:** los álbumes se deducen de metadatos del catálogo de Chorus Encore, que pueden contener errores. Los singles, directos y canciones sin un álbum reconocido se encuentran en **Otros**. Solo Queen y Metallica disponen hoy de un catálogo completo curado con datos de álbum; las demás bandas se organizarán cuando cuenten con ellos.


## FRETLINE v1.3.15 — Corrección de álbumes y Carrera en Encore 80s

- **Bandas → Queen y Metallica**: el álbum de la sección se calcula a partir de `album` del chart **principal** (`entry.items[0].item.album`). Ya no se determina usando un chart alternativo ni excepciones que colocaban grabaciones en vivo bajo su disco de estudio.
- Por ejemplo, **Devil’s Dance** usa un chart de `S&M`: aparece en **S&M**, no en `Reload`; su ficha y carátula siguen siendo las de ese chart. Si el álbum de un chart no está reconocido, aparece en **Otros**.
- No se borraron canciones ni alternativas y no se cambiaron MD5, portada, duración, ni selección del chart principal. Las cantidades por disco se calculan de nuevo y **Todos los álbumes** mantiene las 136 canciones de Metallica y las 61 de Queen.
- **Juegos → Encore: Rocks the 80s**: los botones individuales `Nivel 1` a `Nivel 6` se sustituyen por **Todas las canciones · 30** y **Carrera · 30**, como en el resto de la serie. Los seis niveles originales siguen siendo encabezados dentro de Carrera para conservar el orden oficial de las 30 canciones.

**LIMITACIÓN:** los metadatos de álbum proceden de Chorus Encore; algunas fichas pueden contener datos incorrectos o atribuir el chart a un disco en vivo. **Otros** agrupa los charts cuyo álbum principal no coincide con un nombre de álbum reconocido. La calidad musical y la reproducción real de los SNG no fueron verificadas en esta versión.


## FRETLINE v1.3.16 — Carrera en Band Hero y buscador de Linkin Park

- Band Hero ofrece filtros **Todas las canciones · 65** y **Carrera · 65**,
  equivalentes al resto de los juegos. Ambos conservan las 65 canciones y los
  11 escenarios originales, con el selector de escenario disponible.
- El archivo independiente `linkin-park-chorus-lookup.js` busca páginas de Chorus
  Encore para construir un JSON de canciones distintas de Linkin Park.
  Incluye charts oficiales y de la comunidad, los agrupa por tema, prioriza
  cobertura de dificultades y metadatos y conserva alternativas.
- El script **no está referenciado desde index.html** ni lanza búsquedas
  automáticas; debe ejecutarse manualmente desde la consola del navegador.
- No se modifican los 65 MD5 de Band Hero, ni los 61 temas de Queen, ni los
  136 de Metallica, ni los datos de Firebase.

**LIMITACIÓN:** La presencia de guitarra Expert y cuatro dificultades no
prueba por sí sola la sincronización ni la compatibilidad de un SNG; revisar
los charts antes de agregarlos a FRETLINE. El script necesita conexión a Chorus
y puede exportar resultados parciales si falla la red.


## FRETLINE v1.3.17 — Linkin Park en Bandas por álbum

- **Setlist → Bandas → Linkin Park** ofrece charts oficiales y de la comunidad aportados en `linkin-park-chorus-matches.json`, con `md5`, `albumArtMd5`, duración y recuentos de notas originales.
- Sus canciones están agrupadas por álbum mediante el selector **Todos los álbumes**, álbumes reconocidos y **Otros**. Los discos de aniversario y ediciones deluxe se muestran por separado cuando el chart los identifica así.
- Las grabaciones en vivo de una canción se agrupan como charts alternativos de esa canción; no se duplican tarjetas por cambiar de charter o versión en directo. También se corrigió el duplicado tipográfico `Points of Autority`.
- Se excluyeron remixes, mashups de broma, pistas combinadas y charts con datos esenciales incompletos (duración, portada o guitarra Expert). Los charts elegidos tienen los metadatos de Chorus; no se inventaron valores ni se añadió texto de valoración.
- Las otras bandas, juegos y listas guardadas no cambian. Se reutilizan `makeItem`, el cargador habitual de SNG, las portadas Chorus, `+ Lista` y clasificaciones.

**LIMITACIÓN:** la cobertura y sincronización de los SNG no se pueden verificar solo con los metadatos. Algunos charts comunitarios tienen únicamente guitarra Expert. El álbum se asigna usando la información del chart principal, que puede contener errores de origen; los singles y grabaciones no reconocidas quedan en **Otros**.


## v1.3.18 — Pantalla de juego a viewport y retorno a la setlist

- Cada apertura o recarga de la página empieza arriba de Inicio, desactivando
  la restauración automática de scroll del navegador con `history.scrollRestoration`
  y desplazándose a `top: 0` en `pageshow`.
- En pantallas de más de 900 px de ancho, **solo durante el juego**, FRETLINE
  aprovecha todo el ancho y alto del viewport para la autopista, controles y HUD.
  La página de juego no necesita scroll vertical: se adapta a la altura visible.
  No cambia la geometría ni el reloj de la partida: el canvas existente ya
  se adapta mediante ResizeObserver al tamaño de su contenedor CSS.
- Desde pausa, «Elegir canción» devuelve a **Setlist** cuando la canción se
  abrió allí, conservando juego, banda, álbum, filtros y desplazamiento de la
  vista. Si la canción venía de Inicio o se cargó localmente, vuelve a Inicio.
- La navegación normal de la cabecera y las salidas de multijugador siguen
  funcionando como antes. Sin Firebase ni almacenamiento adicional.

**LIMITACIÓN:** en pantallas pequeñas (hasta 900 px de ancho) se mantiene la
  distribución vertical accesible, que puede necesitar desplazamiento para
  evitar ocultar controles. El ajuste de una sola pantalla se aplica en
  resoluciones de escritorio, donde todos los elementos caben razonablemente.


## v1.3.19 — Orden de tarjetas de Guitar Hero 5

- Se corrigió la ordenación de la setlist de **Guitar Hero 5** para que sus
  canciones permanezcan agrupadas por los 14 escenarios del disco y por los
  52 packs DLC, en vez de intercalar un encabezado por cada tema alfabético.
- Afecta a los filtros **Todas las canciones**, **Disco original** y **DLC**.
  Ahora cada encabezado abarca las dos columnas y las canciones del bloque
  aparecen juntas, en el mismo estilo de las demás setlists.
- Se conserva el orden de entrada de los temas dentro de cada escenario/pack,
  así como la búsqueda, la paginación de 8, los MD5, portadas, carga y rankings.
- No se alteran los 249 charts ni el audio, timing o datos de puntuaciones.

**LIMITACIÓN:** un bloque con un número impar de canciones puede terminar con
  una tarjeta sola en la última fila; eso es normal en una cuadrícula de dos
  columnas y no debe confundirse con la intercalación de encabezados corregida.

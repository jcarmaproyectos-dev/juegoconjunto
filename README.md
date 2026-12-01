# Kingdoms of Ash · V2.2

Prototipo jugable de supervivencia y estrategia medieval. Explora con el personaje, recoge recursos a corta distancia, construye una aldea y gestiona su economía y su territorio.

## Ejecutar

| Comando | Resultado |
| --- | --- |
| `npm ci` | Instala las herramientas de desarrollo con el lockfile |
| `npm run dev:local` | Sirve el juego local en http://localhost:8000 con Python 3 |
| `npm run dev:server` | Levanta el Worker y el Durable Object emulados en http://localhost:8787 |
| `npm test` | Prueba geometría, movimiento, construcción, producción y economía |
| `npm run test:online` | Prueba dos sesiones distintas y reconexión con el servidor en ejecución |
| `python scripts/visual-test.py --screenshots evidence/v2` | Prueba la interfaz con Chromium y Playwright para Python y captura pantallas |
| `npm run lint`, `npm run typecheck` | Verifica sintaxis y los tipos del protocolo |
| `npm run build` | Comprueba el empaquetado de Wrangler sin publicar |

## Jugar

- **WASD o flechas** mueven al personaje. **Mayús** activa la carrera. En pantallas táctiles, arrastra sobre el mapa para moverte.
- **E** recolecta el recurso más próximo del hexágono actual. El clic derecho selecciona un recurso cercano. Un clic normal inspecciona un hexágono.
- **B, I, M** abren construcción, inventario y mapa estratégico. **1–6** abren los paneles del HUD. Elige un edificio para ver su dibujo, sus materiales y lo que hace. Activa su colocación y haz clic en suelo propio. **R** gira la construcción.
- **C** come, **V** bebe cerca de una ribera o un pozo y **X** descansa una jornada. Las barras de la esquina inferior izquierda muestran salud, comida, agua y energía.
- La rueda y los botones **+ / −** cambian el zoom. **Esc** cierra el panel o abre la pausa.
- Avanza jornadas en Reino para activar cadenas productivas, consumo, tributos y caravanas. La luz cambia desde el amanecer hasta la noche y vuelve al amanecer al cambiar de jornada. Las estaciones duran ocho jornadas y cambian la producción agrícola. La granja cosecha de 2 a 6 víveres y el trigal cosecha de 1 a 5 granos.
- **J** abre el diario de la partida local. La guía reúne 22 objetivos de exploración, supervivencia, construcción, economía y conquista. El manual describe los 18 edificios. Puedes cumplirlos en cualquier orden y pausar o reanudar las sugerencias.

## Arquitectura y guardados

`docs/v2.2/hex.js` convierte coordenadas axiales y cúbicas y calcula vecinos, rutas y fronteras. El mundo inicial tiene 40 × 40 hexágonos y cada celda puede contener edificios en coordenadas continuas. El Canvas 2D de `docs/v2.2/map.js` dibuja terreno, sprites originales, cámara, minimapa y vista estratégica. `docs/v2.2/world.js` y `docs/v2.2/strategy.js` contienen las reglas compartidas por el navegador y el servidor.

Los habitantes recorren rutas entre el campamento, casas y edificios de producción. Las patrullas reflejan la leva. El mapa representa hasta 48 habitantes. Cuando se construye un edificio productivo se abre un puesto que puede ocupar un habitante civil. El reparto de la mano de obra determina quién trabaja en el mapa y qué produce cada edificio al avanzar la jornada.

El modo local ejecuta la simulación en el navegador. Usa IndexedDB para guardar ranuras y copias anteriores, con importación y exportación JSON. En el mismo origen, la partida V1 se incorpora como una ranura y conserva su copia de origen. Para trasladar una partida V2 a otra URL, expórtala e impórtala en el navegador de destino.

El modo online utiliza WebSockets y el Durable Object SQLite definido en `server/worker.mjs`. Dos o más personajes comparten un asentamiento con producción, territorio y economía comunes. Cada sesión tiene posición y supervivencia propias. La cookie identifica al personaje al reconectar. El servidor valida acciones y secuencias, persiste el dominio por bloques y distribuye cambios a los jugadores conectados.

## Cloudflare

`wrangler.jsonc` configura el Worker, los archivos estáticos y la migración del Durable Object SQLite. Una vez autenticado en una cuenta autorizada con `npx wrangler login`, comprueba la cuenta con `npx wrangler whoami` y usa `npm run deploy`. Ambos modos se abren desde la URL que devuelva Wrangler. El juego local también se puede servir como sitio estático desde `docs/`.

El límite configurado es de 16 conexiones simultáneas y 500 identidades por mundo. Con movimiento continuo, cada jugador envía hasta 8 mensajes por segundo y cada movimiento aceptado actualiza la fila de su personaje. A 16 jugadores, el máximo teórico es de 128 mensajes y actualizaciones de movimiento por segundo y hasta 2.048 envíos a clientes por segundo. Son estimaciones de operaciones de la aplicación. Las cuotas, el cómputo y el consumo facturable se verifican en el panel de Cloudflare.

Quedan pendientes la verificación pública con credenciales, las pruebas de carga, las campañas entre reinos de jugadores, los mundos de tamaños variables y el panel de métricas. La partida online actual es cooperativa, con un único mundo y simulación por jornadas.

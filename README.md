# Kingdoms of Ash · Moros y Cristianos

V3.1, campaña de fundación, asedio y reconstrucción en una Península Ibérica alternativa. El mapa y las unidades conservan el movimiento continuo sobre hexágonos de las versiones anteriores.

[Guía completa de funciones, edificios y modos](FUNCIONES.md) · [Jugar en GitHub Pages](https://jcarmaproyectos-dev.github.io/juegoconjunto/?v=3.1) · [Escudo del juego](docs/v3.1/assets/escudo.png)

## Empezar

En **Campaña de aprendizaje** elige reinos cristianos o andalusíes, dificultad, mapa y duración. Ambos bandos comparten el catálogo y tienen arquitectura y estandartes propios. Los cristianos comienzan con dos piedras adicionales y los andalusíes con dos víveres adicionales. Puedes jugar en la península o en un mundo mediterráneo generado por semilla. Ambos mapas tienen 40 × 40 hexágonos.

En el primer día explora, reúne materiales y prepara la defensa. El aviso llega al atardecer. Recluta milicianos desde **Ejército** y construye torres, empalizadas o puertas desde **Construir**. El cuartel permite entrenar arqueros y guardias. El reclutamiento consume oro, comida, herramientas y mano de obra. En dificultad fácil, tres milicianos y dos torres al este del campamento son una defensa inicial viable.

En la segunda jornada llegan exploradores, dos oleadas y un capitán. Selecciona unidades en **Ejército** y da órdenes sobre el mapa. Las tropas se desplazan, atacan y sufren bajas. Las puertas y murallas frenan el paso. La derrota causa daños y un saqueo limitado. En la tercera jornada, abre **Ejército** para reconstruir y **Reino** para pactar con Albar. El modo **Nueva partida local** permite jugar libremente, con las mismas reglas económicas y de combate.

### Controles

| Teclas | Función |
| --- | --- |
| WASD, flechas, Mayús | Caminar y correr |
| E, clic derecho | Recolectar |
| F, G | Golpear de cerca y abrir Ejército |
| P | Mostrar rutas, obstáculos y unidades bloqueadas |
| B, R | Elegir un plano y girarlo |
| C, V, X | Comer, beber cerca de agua y descansar |
| J, M, I | Diario, mapa estratégico e inventario |
| Esc | Cerrar el panel o pausar |

La jornada local dura 12 minutos por defecto. Puedes elegir 2 o 6 minutos al fundar la partida y cambiar la velocidad a ×1, ×2 o ×4 en **Reino**. El avance manual se ofrece si habilitas el modo de prueba al fundar. Los efectos de sonido se activan en Configuración.

## Guardados y versiones

V3 guarda en una base IndexedDB separada. Puedes importar un archivo exportado en V2.2 como una partida libre de V3. La copia original queda disponible en [V2.2](https://jcarmaproyectos-dev.github.io/juegoconjunto/v2.2.html), también accesible con el enlace anterior `?v=2.2`.

## Ejecutar y verificar

| Comando | Resultado |
| --- | --- |
| `npm ci` | Instala dependencias |
| `npm run dev:local` | Sirve el modo local desde `docs/` |
| `npm run dev:server` | Sirve el cliente y los Durable Objects en Wrangler local |
| `npm test` | Prueba mapas, economía, combate, asedio y migración |
| `npm run test:online` | Prueba el modo cooperativo archivado contra Wrangler |
| `npm run test:crowns` | Prueba dos reinos V3, calendario, tratado y reconexión contra Wrangler |
| `python scripts/visual-test.py` | Prueba la V2.2 archivada con Chromium y Playwright para Python |
| `python scripts/visual-v3.py --screenshots evidence/v3` | Prueba en Chromium el flujo V3 local y captura pantallas |
| `npm run lint && npm run typecheck && npm run build` | Comprueba sintaxis, tipos de protocolo y empaqueta el Worker sin publicarlo |

El mapa, el combate y la simulación están en `docs/v3.1/`. El cliente Canvas 2D usa esos módulos directamente. El mismo motor ejecuta las reglas en `server/crowns.mjs`, un Durable Object SQLite con reino, inventario, capital y campaña propios por sesión. Comparte las parcelas y un calendario global, y cada campaña se simula durante la conexión. Los tratados de alianza y comercio requieren aceptación. El PvP de V3 tiene protección inicial y ocupación por parcelas. La V2.2 mantiene su objeto y su protocolo originales.

## Cloudflare y límites

GitHub Pages sirve la versión local. Para publicar el multijugador en Cloudflare, autentícate con `npx wrangler login`, comprueba la cuenta con `npx wrangler whoami` y ejecuta `npm run deploy`. El cliente online se abre en el mismo origen del Worker. `wrangler.jsonc` añade el objeto CrownWorld con una migración SQLite aditiva. Este entorno aún carece de credenciales para desplegarlo públicamente.

V3 admite hasta 16 conexiones y 64 identidades. El cliente envía aproximadamente 1,25 mensajes de reloj por segundo y hasta 8 de movimiento cuando caminas. El servidor guarda periódicamente y en cambios relevantes. Con 16 conexiones en movimiento continuo, el máximo aproximado es de 148 mensajes entrantes por segundo antes de añadir acciones y chat. Son operaciones estimadas del juego. Aún faltan pruebas de carga y medición de consumo en Cloudflare.

Quedan para siguientes etapas las invitaciones al reino con permisos, las federaciones, las campañas militares prolongadas, la economía ampliada de regadío y minería, y los reinos avanzados. La campaña inicial, el ejército y el mapa actual usan las reglas y límites descritos arriba.

# Guía de Kingdoms of Ash V3.1

**Moros y Cristianos · La guerra de los reinos** transcurre en una Iberia medieval alternativa. Los dos bandos pueden construir, comerciar, defenderse y negociar. Elige un señorío cristiano o una taifa andalusí para cambiar el estandarte, la arquitectura y un pequeño lote de suministros iniciales.

- [Jugar a V3.1 en GitHub Pages](https://jcarmaproyectos-dev.github.io/juegoconjunto/?v=3.1)
- [Abrir el archivo V2.2](https://jcarmaproyectos-dev.github.io/juegoconjunto/v2.2.html)
- [Leer las instrucciones técnicas y los comandos de prueba](README.md)
- [Descargar el escudo del juego](docs/v3.1/assets/escudo.png)

## Modos disponibles

| Modo | Contenido |
| --- | --- |
| Campaña de aprendizaje | Fundación, aviso de guerra al atardecer del primer día, asedio el segundo día y reconstrucción a partir del tercero |
| Nueva partida local | Exploración, construcción y gestión libre con las mismas reglas productivas y militares |
| Continuar y guardados | Ranuras IndexedDB, autoguardado, guardado manual, copias, restauración, importación y exportación JSON |
| Multijugador V3 | Disponible con el Worker desplegado o emulado. Reinos independientes, mapa y calendario comunes, tratados y reconexión |
| Archivo V2.2 | Juego local anterior y su modo cooperativo si se sirve con el Worker |

## Explorar y construir

- Elige península alternativa o archipiélago mediterráneo. Ambos mapas tienen 40 × 40 hexágonos y se reproducen con la misma semilla.
- El terreno incluye costas atlánticas y mediterráneas, meseta, sierras, ríos, huertas y secanos. Hay olivares, almendros, viñedos, naranjos y palmerales representados en el mapa.
- Camina en tiempo real, corre, recoge recursos físicos y abre el atlas para ver regiones y fronteras. El agua, los edificios y las fortificaciones afectan el movimiento terrestre.
- Coloca varios edificios en una parcela. Los planos muestran el dibujo, el coste, los recursos disponibles y los requisitos de terreno.
- Reclama parcelas vecinas y construye calzadas. La cercanía a la capital y las calzadas mejoran el control. La Corona Gris se puede sitiar e integrar tras una ocupación.
- Los aldeanos visibles caminan hacia sus puestos y las patrullas reflejan la leva. Se representan hasta 48 habitantes. Ocupar un puesto utiliza un colono disponible.

## Tiempo, supervivencia y economía

- El reloj pasa por amanecer, mañana, mediodía, tarde, atardecer y noche. La jornada dura 12 minutos por defecto. En local puedes pausarla, acelerar ×2 o ×4 y elegir jornadas cortas al fundar la partida.
- Mantén las cuatro barras de supervivencia. Come con **C**, bebe con **V** en una ribera o cerca de un pozo y recupera energía con **X**. El descanso respeta el reloj de V3.
- La producción se calcula al cambiar de jornada. Los habitantes consumen comida y la disponibilidad de vivienda limita el crecimiento.
- El rendimiento de granjas y trigales varía con la estación. Las minas y los campamentos consumen reservas del terreno. La capacidad del almacén, los insumos y la mano de obra limitan los talleres.
- Compra y vende a Albar. Las existencias afectan los precios. Envía caravanas por rutas de hexágonos, firma un tratado comercial para suprimir el arancel y recauda tributos cuando tengas concejo.
- Se pueden obtener o intercambiar madera, piedra, víveres, mineral, tablones, carbón, hierro, herramientas, grano y harina.

## Edificios

| Edificio | Función |
| --- | --- |
| Empalizada | Frena el paso de tropas hasta que se abra una brecha. |
| Muralla | Muro de piedra que detiene el paso. |
| Puerta | Abre o cierra un paso desde Parcela. |
| Torre | Dispara contra atacantes cercanos. |
| Cuartel | Entrena arqueros y guardias. |
| Fortaleza | Fortificación que resiste el ataque de tropas. |
| Concejo | Recauda el tributo de las familias. |
| Cabaña | Añade dos plazas residenciales. La población crece si sobran víveres. |
| Granja | Un trabajador cosecha entre 2 y 6 víveres por jornada según la estación. |
| Almacén | Amplía el almacén en 40 unidades. |
| Aserradero | Convierte 2 maderas en 2 tablones. |
| Mina | Extrae 2 minerales de una sierra. |
| Carbonera | Convierte 2 maderas en 1 carbón. |
| Fundición | Funde 1 mineral y 1 carbón en hierro. |
| Herrería | Fabrica herramientas con hierro y madera. |
| Campamento forestal | Tala 2 maderas de un bosque. |
| Cantera | Extrae 2 piedras de una sierra. |
| Pozo | Permite beber agua en las parcelas contiguas. |
| Granero | Amplía las reservas en 24 unidades. |
| Molino | Muele 3 granos para obtener 2 harinas. |
| Panadería | Hornea 6 víveres con 2 harinas y 1 leña. |
| Trigal | Cosecha entre 1 y 5 unidades de grano según la estación. |
| Mina de carbón | Extrae 2 carbones de una sierra. |
| Pesquería | Pesca 3 víveres en la ribera. |

## Ejército, asedio y reconstrucción

- Recluta milicianos con oro, víveres, una herramienta y un colono disponible. El cuartel habilita arqueros y guardias. El entrenamiento tarda cinco segundos.
- Selecciona tropas en **Ejército** y ordénales marchar, defender o atacar en una posición. También pueden seguir al personaje o retirarse al campamento. Pulsa **F** para golpear de cerca.
- Las unidades tienen salud, alcance, daño y una indicación de moral. Las torres atacan a enemigos próximos y las puertas pueden abrirse. Reparar consume dos maderas y una piedra.
- La campaña avisa al atardecer del primer día. En el segundo llegan exploradores, dos oleadas y un capitán visible sobre el mapa. La dificultad se fija antes de que comiencen las oleadas.
- La victoria da una recompensa única. La derrota causa un saqueo limitado y la partida continúa. En la tercera jornada puedes convocar al consejo para recuperar el campamento y tratar con Albar.
- El Diario **J** reúne los objetivos de asentamiento, supervivencia, comercio y expansión. Incluye un manual de edificios. Los menús tienen ayuda contextual y animaciones de libro. Los efectos de sonido se activan desde Configuración.

## Juego online y estado del proyecto

El servidor emulado prueba dos reinos con capitales, inventarios, tesorerías, territorios y campañas propios. El Durable Object comparte las parcelas y un calendario global, valida los comandos y conserva la identidad al reconectar. Las dos partes deben aceptar tratados de comercio o alianza. Las reglas iniciales de guerra contemplan protección al principiante, ocupación de parcelas y tregua. El cliente online se abre desde el mismo origen del Worker.

GitHub Pages sirve la partida local. El despliegue público del Worker está pendiente de autenticación con Cloudflare. Los modos online no están verificados en producción. También quedan pendientes las invitaciones con roles, las federaciones, las campañas militares prolongadas, la economía ampliada de regadío y minería y las pruebas de carga.

## Evidencia

Las capturas del almacén, la depuración y el asedio están en [evidence/v3.1](evidence/v3.1/). El [archivo de capturas V3.0](evidence/v3/) conserva la campaña y el menú anteriores. Las pruebas automatizadas se pueden repetir con los comandos del [README](README.md).

## Cambios de navegación y combate en V3.1

- Las tropas planifican un corredor de hexágonos y calculan el recorrido físico alrededor de los troncos, rocas, edificios y tramos defensivos. Las rutas se guardan en memoria y se vuelven a calcular cuando cambia el terreno transitable o una unidad deja de avanzar. Si el destino está bloqueado, las unidades se aproximan hasta un punto transitable.
- Cada integrante recibe un destino distinto. Las columnas se estrechan en los pasos estrechos y se despliegan cerca del destino. Los aliados abren sus puertas al cruzar el hueco; una muralla entera impide el paso. Los enemigos rodean o golpean una fortificación que bloquea su ruta.
- Los aldeanos y las caravanas usan la misma malla física. Si se corta el paso terrestre, la caravana conserva la carga mientras espera una ruta. Los caminos se conectan con entradas y puertas.
- Los muros se colocan en los lados del hexágono, las torres en los vértices y las puertas reemplazan un tramo. Arrastra para colocar varios tramos. El plano indica si es posible construir.
- Pulsa **P** para mostrar rutas, obstáculos y unidades bloqueadas. En el cliente online la vista muestra una estimación local de la ruta para evitar trabajo adicional en el servidor.
- Pulsa **F** para atacar. Los jugadores muestran el espadazo y las tropas animan sus armas al usar un ataque. Los arqueros tienen flechas visibles.
- El almacén usa sprites originales y distingue existencias, carga en ruta y mochila. La mochila admite 12 unidades. Puedes transferir una unidad a la vez desde el campamento, un almacén o un granero propio. Al recolectar, el aviso flotante muestra el total confirmado en el almacén.

La simulación de navegación es compartida por el cliente local y el Worker. El despliegue público del modo online requiere credenciales de Cloudflare.

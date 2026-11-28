# Kingdoms of Ash
Prototipo de estrategia medieval para un jugador, basado en el documento «IDEA JUEGO». Ejecuta `python3 -m http.server 8000 --directory docs` y abre http://localhost:8000. Ejecuta las pruebas con `node --test tests/*.mjs`.
 
Selecciona una parcela propia cerca del explorador. Recolecta madera, levanta una granja y avanza una jornada para alimentar a los trabajadores. Cada trabajador atiende un edificio productivo por jornada, en orden de lectura del mapa. Construye viviendas para atraer población con excedentes de comida, almacenes para aumentar las reservas y un concejo para recaudar sobre el patrimonio de las familias. Compra y vende excedentes al reino de Albar. Cada acción se guarda en este navegador.

El sitio estático está en `docs/`. GitHub Pages puede servir esa carpeta desde main o la raíz de la rama gh-pages. El prototipo calcula la economía localmente. La economía multijugador con autoridad de servidor, las caravanas y las campañas militares pertenecen a fases posteriores. El juego de estrellas anterior sigue disponible en la raíz del repositorio.

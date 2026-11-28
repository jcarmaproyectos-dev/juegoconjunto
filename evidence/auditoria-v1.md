# Auditoría de partida

Se ejecutó la versión del commit `e489ff5` desde sus archivos estáticos en Chromium a 1440 × 900. La acción «Recolectar» devolvió tres unidades en la parcela inicial. La [captura de V1](v1.png) permite comparar la composición original con la V2.

La raíz contenía un minijuego anterior. La versión de estrategia residía en `docs/`, con módulos ES, Canvas 2D y estilos CSS sin dependencias de ejecución. El documento de visión se conservaba en `IDEA JUEGO`. El repositorio partía de una rama main limpia, sin configuración de Cloudflare ni servicio online.

| Parte | Observación en V1 | Decisión para V2 |
| --- | --- | --- |
| Mundo y coordenadas | 40 × 40 celdas cuadradas, índice lineal, distancia Manhattan y generación determinista. | Conservar la semilla y sustituir la geometría visual y lógica por coordenadas axiales. |
| Renderizado | Un canvas integrado en la página junto a formularios. Cada redibujado recorría las 1600 celdas y descartaba las exteriores a la cámara. | Dar prioridad al mundo y a la cámara. Mostrar gestión cuando se solicita. |
| Movimiento y selección | Una pulsación trasladaba al centro de una celda. La interacción y la producción operaban sobre el índice de celda. | Separar posición física y propiedad territorial. |
| Economía y edificios | Ocho bienes y doce definiciones. Costes, almacén, reservas de extracción, insumos, salarios familiares iniciales y transacciones estaban representados. Los precios eran constantes. Un edificio por celda. | Reutilizar reglas y pruebas de conservación y adaptar la ocupación a la geometría nueva. |
| Trabajadores y NPC | La jornada recorría todos los edificios en orden de mapa hasta agotar trabajadores. Albar tenía inventario y saldo propios. | Mantener las transferencias y distinguir población económica, personaje humano y autoridad remota. |
| Persistencia | El navegador guardaba la partida completa en una sola clave. El servidor no validaba operaciones, porque no existía servicio de juego. | Migrar el guardado sin borrar la clave original y mantener independientes el modo local y el online. |

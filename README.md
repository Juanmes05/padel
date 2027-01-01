# Pádel 3D

Pádel en 3D para el navegador, uno contra uno o dos contra dos, en una pista montada en el centro de la Plaza de la Rosa de Montilla. Se juega en **https://juanmes05.github.io/padel/**, sin instalar nada.

- **Partido, torneo y entrenamientos** contra el ordenador, para una persona o dos en el mismo teclado. El partido puede ser de 2 contra 2 o de 1 contra 1; el torneo es siempre por parejas.
- **Tu jugador progresa** en «Online»: empieza con 60 de media en seis cualidades (potencia, control, velocidad, resistencia, remate y defensa), gana experiencia y, al subir de nivel, puntos que se reparten en «Jugador». Partido, Torneo y Entrenar no dan experiencia y se juegan siempre con la fuerza de 60.
- **Torneos contra la máquina**, de 5ª a 1ª categoría, que se abren según la media.
- **Partido con amigos**, de dos a cuatro personas: crea una sala y pasa el enlace. Cada uno juega con su jugador, o «Todos iguales». Los puestos libres los juega el ordenador. También se puede jugar 1 contra 1, entre dos. Da poca experiencia.
- **De tarde o de noche**, con focos en la pista y la plaza iluminada, y con cuatro cámaras: normal, cerca, alta y tele. La hora se elige al empezar o en la pausa; la cámara, con la `C`, en la pausa o en «Partido con amigos».
- **El progreso se guarda en el navegador**: cada móvil u ordenador lleva el suyo, y se pierde si se borran los datos de la página. Las reglas (niveles, costes, experiencia y categorías) están en `js/carrera.js`.
- Cada dos juegos se cambia de lado de la pista.
- **A pantalla completa**: con el botón de arriba a la derecha del menú, en la pausa o con la `F`. El iPhone no lo permite desde el navegador: hay que añadir el juego a la pantalla de inicio (Compartir → «Añadir a pantalla de inicio») y abrirlo desde ahí. También se instala en Android y en el ordenador desde el menú del navegador, con su icono y sin barras.
- **Sonido, voz del juez y repeticiones** se quitan y se ponen en «Opciones», donde también están explicados todos los controles.
- **Gráficos**, también en «Opciones»: automática (el juego la ajusta solo), alta, media o baja.

Teclas: `W` `A` `S` `D` para moverte, `Shift` corre, `Espacio` golpe plano, `B` remate, `N` dejada, `M` globo, `C` cambia de cámara, `F` pantalla completa, `P` pausa. En todos los golpes, lo que mantienes el botón da la fuerza y cuándo lo sueltas, la puntería: un aro se cierra sobre tu jugador y hay que soltar justo cuando llega al suyo; pronto o tarde, el golpe sale flojo y desviado. Con la bola alta, `Espacio` menos de un tercio de segundo es bandeja y más, víbora, que se abre al dar en el cristal; con `B` se remata: sola, te la traes si la mantienes cerca de la red; con `A` o `D`, por 3; con `W`, por 4. El por 3 sale también desde lejos y, cuanto más fuerte, más efecto pilla en el cristal del fondo. Con la bola ya botada, `S` + `Espacio` es una contrapared. El globo sube y se alarga cuanto más lo mantienes, y se puede ir. También con mando o en el móvil: ahí la palanca solo mueve, sale donde pongas el dedo y el jugador corre cuando le hace falta; se apunta con el dedo que pega, deslizándolo desde el botón antes de soltar, y Remate se enciende cuando viene una bola alta.

Cada jugador tiene una resistencia total, que se gasta poco a poco y no vuelve, y una energía del momento, que baja al correr y al pegar y sube al descansar, pero solo hasta donde deje la total. Sin ella se corre menos, se pega más flojo y se falla más. Se ve en el aro que rodea a tu jugador: lo verde es la energía que tienes ahora, lo claro hasta dónde te puedes recuperar y lo oscuro la resistencia ya gastada. En los entrenamientos nadie se cansa. En el marcador, cada pareja sale con las tres primeras letras de cada jugador (MES/ELE).

## La plaza

Está en `js/plaza.js` y se dibuja entera con código, a escala y a partir de fotos: el Teatro Garnelo a la izquierda, la Ermita de la Rosa al fondo y la Tercia a la derecha. El plano sale de [OpenStreetMap](https://www.openstreetmap.org/copyright) (© colaboradores de OpenStreetMap, licencia ODbL). Es una recreación: hay detalles simplificados y no lleva marcas ni nombres de comercios.

Las texturas llevan relieve, aspereza y sombra en las juntas, también pintados por código (`js/materia.js`). `js/efectos.js` pone los reflejos del suelo y del cristal, el halo de las luces, la luz que se ve en el aire y el color final. En el ordenador se dibuja con todos los puntos de la pantalla (hasta Full HD con una gráfica integrada, algo menos de noche; más con una dedicada). Si el equipo no llega, el juego quita primero los reflejos y la luz del aire y solo después baja la resolución, y nada más si con eso va más fluido. En móviles se queda con el color y unos halos sencillos.

## Cómo está hecho

HTML y JavaScript sin compilar, con [Three.js](https://threejs.org) para los gráficos. Online, los navegadores se conectan entre sí (WebRTC): quien crea la sala lleva el partido, y [PeerJS](https://peerjs.com) solo los pone en contacto. Si sus redes no les dejan conectarse, los mensajes dan un rodeo, cifrados, por un servicio público de mensajería MQTT (`js/paso.js`).

Para probarlo en local, abre `index.html` o ejecuta `node servidor.js`. Las pruebas están en `pruebas/` y se ejecutan con Node, por ejemplo `node pruebas/enlinea.js`.

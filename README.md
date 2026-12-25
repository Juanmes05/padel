# Pádel 2 contra 2

Pádel en 3D para el navegador, dos contra dos. Se juega en **https://juanmes05.github.io/padel/**, sin instalar nada.

- **Partido, torneo y entrenamientos** contra el ordenador, para una persona o dos en el mismo teclado.
- **Online**, de dos a cuatro personas: en la pestaña «Online», crea una sala y pasa el enlace. Los puestos libres los juega el ordenador.

Teclas: `W` `A` `S` `D` para moverte, `Shift` corre, `Espacio` golpe plano, `N` dejada, `M` globo, `P` pausa. También con mando o en el móvil.

## Cómo está hecho

HTML y JavaScript sin compilar, con [Three.js](https://threejs.org) para los gráficos. Online, los navegadores se conectan entre sí (WebRTC): quien crea la sala lleva el partido, y [PeerJS](https://peerjs.com) solo los pone en contacto.

Para probarlo en local, abre `index.html` o ejecuta `node servidor.js`. Las pruebas están en `pruebas/` y se ejecutan con Node, por ejemplo `node pruebas/enlinea.js`.

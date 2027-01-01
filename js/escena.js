// Lo que se ve en cada fotograma: bola, ayudas, cámaras y repeticiones, sobre la plaza (entorno.js y plaza.js) y las personas (jugadores.js). Solo lee el estado del partido.
(function (P) {
  const COLOR = { energia: ['#ff4a2e', '#ffae2b', '#5cf04a'], companero: '#071d4d', bola: '#dcf511', efecto: '#ffab2e', persona: ['#dcf511', '#ff8fcf'] }; // persona: la flecha y el aro de cada una, si juegan dos

  // Las cámaras, todas detrás de quien juega, para que arriba sea siempre hacia la red. Altura, distancia, cuánto acompaña a los lados, hacia dónde mira, zum y cuánto se asoma si alguien sale por la puerta.
  // `sigue`: además va y viene con el jugador, a esa distancia. `alta`: lo mismo en pantallas más altas que anchas.
  P.CAMARAS = {
    normal: { y: 6.1, z: 17, k: 0.3, mira: [0.3, 0.6], zoom: 1, asoma: 4.6, alta: { y: 7.6, z: 18.5, k: 0.42, asoma: 3.4 } },
    cerca: { y: 3.4, sigue: 6.2, k: 0.72, mira: [0.9, -3], zoom: 1, asoma: 2.4, alta: { y: 5.4, sigue: 8.8, k: 0.8, asoma: 1.6 } },
    alta: { y: 14.4, z: 15.6, k: 0.12, mira: [0, 0.9], zoom: 1, asoma: 2.6, alta: { y: 17, z: 16, k: 0.3, asoma: 2.4 } },
    tele: { y: 9.6, z: 26, k: 0.08, mira: [0.3, 0.2], zoom: 0.6, asoma: 1.6, alta: { y: 11, z: 27, k: 0.3, zoom: 0.68, asoma: 2 } },
  };

  P.crearEscena = async function (THREE, lienzo, pedido, hora = 'tarde') {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
    const malla = (geo, m, x = 0, y = 0, z = 0, sombra = true) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = sombra; o.receiveShadow = sombra; return o;
    };
    const caja = (w, h, d, m, x, y, z, sombra) => malla(new THREE.BoxGeometry(w, h, d), m, x, y, z, sombra);
    const textura = (w, h, dibuja) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; dibuja(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = potente ? 16 : 8; return t;
    };
    const ligero = matchMedia('(pointer: coarse)').matches; // móviles y tabletas: texturas y sombras más pequeñas, y sin efectos
    const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: ligero, powerPreference: 'high-performance' }); // en el ordenador se suaviza antes de los efectos
    render.shadowMap.enabled = true;
    render.shadowMap.type = THREE.PCFSoftShadowMap;
    P.afinarLuz(THREE, render, ligero);
    render.toneMappingExposure = 0.92;
    // Con una gráfica de las buenas se dibuja con más puntos de los que tiene la pantalla y con sombras, suelos y árboles más finos.
    const potente = !ligero && (() => { const gl = render.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return /RTX|GTX 1\d{3}|Radeon RX \d{4}|Arc\(TM\) [AB]\d|Apple M\d+ (Pro|Max|Ultra)/.test(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); })();
    // Lo elegido en Opciones › Gráficos. En automática (null) el juego va cediendo solo; las otras se quedan como están aunque vaya más lento.
    // sin: lo que se quita. puntos: cuántos se dibujan como mucho, con una gráfica sencilla y con una buena; tope: comparados con los de la pantalla. movil: cuántos por cada punto de la página. sombra: entre cuánto se divide su nitidez.
    const CALIDADES = { alta: { sin: [], puntos: [8.3e6, 9e6], tope: [1, 2], movil: 3, sombra: 1 }, media: { sin: ['espejos', 'aire'], puntos: [1.6e6, 3.7e6], tope: [1, 1], movil: 2, sombra: 1 }, baja: { sin: ['espejos', 'aire', 'brillo', 'suave'], puntos: [0.95e6, 0.95e6], tope: [0.75, 0.75], movil: 1.25, sombra: 2 } };
    let fija = null; const deSerie = () => Math.min(ampliada, ligero && fija ? fija.movil : 2);
    let ampliada = devicePixelRatio || 1, densidad = deSerie();

    const escena = new THREE.Scene();
    // Lo que se mueve va en `mundo`. La pista es igual por los dos lados: girarlo media vuelta da la vista de quien juega al otro lado de la red.
    const mundo = new THREE.Group(); escena.add(mundo);
    const crearVista = () => ({ camara: new THREE.PerspectiveCamera(40, 1, 0.2, 700), ojo: V(0, 6, 17), foco: V(0, 0.5, -1), asoma: 0, sube: 0, aparta: 0, abre: 46, zoom: 1 });
    const vistas = [crearVista(), crearVista()], camara = vistas[0].camara; let partida = false; // partida: dos personas en contra, una mitad de la pantalla para cada una

    const taller = { escena, render, V, mat, malla, caja, textura, calma, ligero, potente, espejos: P.crearEspejos(THREE) }, entorno = P.crearEntorno(THREE, taller), jugadores = P.crearJugadores(THREE, taller);
    escena.updateMatrixWorld(true); for (const o of escena.children) if (o !== mundo) o.traverse((q) => { q.matrixAutoUpdate = false; }); // el decorado no se mueve: no hace falta recolocarlo en cada imagen
    entorno.ponerHora(hora); render.compile(escena, camara); // la tarjeta gráfica va preparando el decorado mientras se terminan los cuerpos
    const cuerpos = await pedido;
    const modelos = cuerpos.slice(0, P.ELENCO.length), { animar } = jugadores;
    const munecos = P.ELENCO.map((ropa, i) => { const m = jugadores.crear(modelos[i], ropa); m.modelo = modelos[i]; mundo.add(m.g); return m; });
    // Viste al jugador `i`. `ropa.cuerpo` es uno de los cuatro cuerpos de siempre (su número) o uno hecho aparte; si cambia, se monta otro muñeco.
    function vestir(i, ropa, mano = 1) {
      const modelo = typeof ropa.cuerpo === 'object' ? ropa.cuerpo : modelos[ropa.cuerpo ?? i];
      if (munecos[i].modelo === modelo) { munecos[i].vestir(ropa, mano); return; }
      munecos[i].quitar(); const m = (munecos[i] = jugadores.crear(modelo, ropa, mano)); m.modelo = modelo; mundo.add(m.g); efectos.reflejable(m.g);
    }
    const publico = jugadores.crearPublico(cuerpos.slice(P.ELENCO.length), entorno.sitios, entorno.azar, entorno.silla); escena.add(publico.grupo); Object.assign(entorno, { publico, mundo }); if (hora === 'noche') entorno.ponerHora(hora); // otra vez, ya con el público
    const limitar = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (t) => t * t * (3 - 2 * t), rampa = (v, a, b) => suave(limitar((v - a) / (b - a), 0, 1)), amortiguar = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), m4 = new THREE.Matrix4();
    let alegria = 0;

    // ---- Bola y ayudas visuales --------------------------------------------------------------
    // BOLA: el radio con el que se dibuja, algo mayor que el de verdad para no perderla de vista. Los botes y los golpes usan el real, el de la física.
    const BOLA = 0.05, bola = malla(new THREE.SphereGeometry(BOLA, 18, 14), new THREE.MeshStandardMaterial({ emissive: '#93a800', emissiveIntensity: 0.4, roughness: 0.95, map: textura(256, 128, (g, w, h) => {
      g.fillStyle = COLOR.bola; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(90,110,0,.14)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); } // fieltro y costura
      g.strokeStyle = '#f7f8ee'; g.lineWidth = 5; g.beginPath(); for (let x = -4; x <= w + 4; x += 4) g.lineTo(x, h / 2 + Math.sin((x / w) * Math.PI * 4) * h * 0.27); g.stroke();
    }) }));
    bola.receiveShadow = false; mundo.add(bola);
    // Un borde oscuro, de un par de puntos de pantalla a cualquier distancia: sin él se pierde delante de las fachadas claras.
    const borde = new THREE.Mesh(bola.geometry, new THREE.MeshBasicMaterial({ color: '#10243d', side: THREE.BackSide, fog: false })), agranda = V(), lejosDe = V(), ojoDe = V(); bola.add(borde);
    borde.onBeforeRender = (r, e, camara) => { const d = lejosDe.setFromMatrixPosition(bola.matrixWorld).distanceTo(ojoDe.setFromMatrixPosition(camara.matrixWorld)); borde.matrixWorld.copy(bola.matrixWorld).scale(agranda.setScalar(1 + Math.min(0.55, 0.021 * d))); };
    const plana = (geo, color, op) => { const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false })); o.rotation.x = -Math.PI / 2; o.visible = false; mundo.add(o); return o; };
    const sombra = plana(new THREE.CircleGeometry(BOLA * 1.45, 20), '#04142e', 0.5); sombra.visible = true;
    const efectos = ligero ? P.sinEfectos(THREE, render, escena, textura) : P.crearEfectos(THREE, { render, escena, V, potente, espejos: taller.espejos, entorno, bola }); for (const o of [bola, ...munecos.map((m) => m.g)]) efectos.reflejable(o);
    const sombras = P.fijarSombras(THREE, render, { escena, mundo, sol: entorno.sol, camaras: vistas.map((v) => v.camara), bultos: () => [[bola, 0.15, 0.15], ...munecos.map((m) => [m.g, 2.2, 4])].filter(([o]) => o.visible) });
    // La energía de cada persona, en un aro a sus pies: lo vivo es el aliento de ahora; lo claro, hasta donde se puede recuperar; lo oscuro, la resistencia que ya no vuelve.
    // Se vacía desde el lado de la cámara, que es el que nunca tapa el cuerpo. Los tres trozos son el mismo aro, y de cada uno se dibuja su parte.
    const GAJOS = 180, aroEnergia = new THREE.RingGeometry(0.47, 0.63, GAJOS, 1, -Math.PI / 2);
    const crearEnergia = () => ['#5cf04a', '#ffffff', '#06142c'].map((color, i) => plana(aroEnergia.clone(), color, [0.95, 0.5, 0.5][i]));
    function pintarEnergia(a, h, entreno) {
      const van = entreno ? 0 : Math.round(h.aliento * GAJOS), hay = entreno ? 0 : Math.max(van, Math.round(h.energia * GAJOS)), color = h.aliento < 0.25 ? 0 : h.aliento < 0.5 ? 1 : 2;
      a.energia.forEach((o, i) => { const [de, hasta] = [[0, van], [van, hay], [hay, entreno ? 0 : GAJOS]][i]; o.visible = hasta > de; o.geometry.setDrawRange(de * 6, (hasta - de) * 6); o.position.set(h.x, 0.018, h.z); o.rotation.z = h.id === 1 ? 0 : Math.PI; });
      if (a.color2 !== color) { a.color2 = color; a.energia[0].material.color.set(COLOR.energia[color]); }
    }
    // El momento de soltar el botón: un aro fino que se cierra y llega al del jugador justo entonces, donde se pone verde y grueso.
    // Al soltarlo se queda un instante: verde y abriéndose si ha sido en su momento; naranja, todavía grande, si ha sido pronto; rojo si ha sido tarde.
    const CIERRA = 0.8, JUNTO = 0.67, GRUESO = 0.8, SUELTA = { justo: '#7dff5a', bien: '#ffffff', pronto: '#ffae2b', tarde: '#ff3b1f' };
    const talla = (falta) => JUNTO + 1.7 * (limitar(falta, 0, CIERRA) / CIERRA);
    function pintarMomento(a, partido, h) {
      const q = partido.vieneAlHumano(h) && !partido.prediccion().sale && (h.plan?.llega || h.tipo) ? partido.tiempo(h) : null, s = h.toque, u = s ? (partido.t - s.t) / 0.45 : 1;
      const pinta = (o, color, opacidad, radio) => { o.visible = true; o.material.color.set(color); o.material.opacity = opacidad; o.scale.setScalar(radio); o.position.set(h.x, 0.024, h.z); }; a.cierra.visible = a.suelta.visible = false;
      if (s && s.d > -4 && u >= 0 && u < 1) pinta(a.suelta, SUELTA[s.como], 0.95 * (1 - u * u), s.como === 'justo' ? GRUESO * (1 + 0.5 * suave(u)) : Math.max(GRUESO, talla(-s.d)));
      else if (q && !(s && h.tipo && !h.pulsa) && q.falta < CIERRA) {
        const d = -q.falta, ve = (h.pulsa ? 0.95 : 0.4) * Math.min(1, (CIERRA - q.falta) / 0.15), ya = Math.abs(d) <= q.justo;
        if (ya || d > q.tarde) pinta(a.suelta, ya ? SUELTA.justo : SUELTA.tarde, ve, GRUESO); else pinta(a.cierra, SUELTA.bien, ve, talla(q.falta));
      }
    }
    // Ayudas de una persona: dónde bota, dónde colocarse, a dónde apunta, su flecha y la fuerza que lleva.
    const crearAyudas = (color) => {
      const a = { color, carga1: new THREE.Color(color), aro: plana(new THREE.RingGeometry(0.24, 0.31, 36), '#ffffff', 0.9), punto: plana(new THREE.CircleGeometry(0.07, 16), '#ffffff', 0.9),
        diana: plana(new THREE.RingGeometry(0.36, 0.46, 40), color, 0.95), dianaF: plana(new THREE.CircleGeometry(0.36, 32), color, 0.3),
        ventana: plana(new THREE.RingGeometry(0.19, 0.26, 32), COLOR.efecto, 0.95), // por dónde va a entrar la bola que devuelves desde fuera: el hueco de la puerta o encima de la pared
        flecha: new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 4), new THREE.MeshBasicMaterial({ color, toneMapped: false })), // sobre el jugador que controlas, para no perderlo entre los cuatro
        base: plana(new THREE.RingGeometry(0.58, 0.63, 48), color === COLOR.bola ? '#ffffff' : color, 0.45), // entrenando no hay cansancio: solo un aro fino
        cierra: plana(new THREE.RingGeometry(0.93, 1, 64), '#ffffff', 0.9), suelta: plana(new THREE.RingGeometry(0.82, 1, 64), '#ffffff', 0.9), // cuándo soltar el botón: se cierra sobre el aro del jugador
        carga: plana(new THREE.CircleGeometry(0.44, 36), color, 0.5) };
      a.ventana.material.depthTest = false; a.ventana.renderOrder = 5; a.flecha.rotation.x = Math.PI; a.flecha.visible = false; mundo.add(a.flecha);
      a.energia = crearEnergia(); a.piezas = [a.aro, a.punto, a.diana, a.dianaF, a.ventana, a.flecha, a.base, a.carga, a.cierra, a.suelta, ...a.energia]; return a;
    };
    const ayudasDe = COLOR.persona.map(crearAyudas);
    const estela = new THREE.InstancedMesh(new THREE.SphereGeometry(BOLA * 0.89, 8, 6), new THREE.MeshBasicMaterial({ color: '#f4ffa0', transparent: true, opacity: 0.32, depthWrite: false }), 18);
    estela.frustumCulled = false; mundo.add(estela);
    const rastro = [], LENTA = new THREE.Color('#f4ffa0'), RAPIDA = new THREE.Color('#ff6a1f');
    const anillo = new THREE.RingGeometry(0.75, 1, 32), marcas = Array.from({ length: 10 }, () => { const o = plana(anillo, '#ffffff', 0); o.material.side = THREE.DoubleSide; o.material.forceSinglePass = true; o.userData.t = 9; return o; });
    let nMarca = 0;
    Object.assign(marcas[0], { visible: true, frustumCulled: false }); Object.assign(marcas[0].userData, { t: 0, k: 0 }); marcas[0].position.y = -1; // la primera que se dibuja le cuesta 40 ms a la gráfica: que sea al cargar, bajo el suelo, y no en el primer bote
    function marcar(e) {
      const o = marcas[nMarca++ % marcas.length]; o.userData.t = 0; o.userData.k = (e.tipo === 'suelo' ? 0.2 : 0.4) + 0.012 * Math.min(30, e.fuerza || 8); o.visible = true;
      if (e.tipo === 'suelo') { o.rotation.set(-Math.PI / 2, 0, 0); o.position.set(e.x, 0.015, e.z); }
      else { o.rotation.set(0, e.eje === 'x' ? Math.PI / 2 : 0, 0); o.position.set(e.x, e.y, e.z); }
    }

    // ---- Cámaras -----------------------------------------------------------------------------
    let sacudida = 0, lento = 0, calidad = 2;
    // Si el equipo no llega se va cediendo por este orden. Con una gráfica buena, primero los puntos de más. Con una sencilla se empieza con los de la pantalla y ceden antes
    // los espejos y la luz del aire, que de noche pesa mucho, que la nitidez, que es lo que más se nota. Se apunta por separado para la tarde y la noche, que cuesta más, y se recuerda
    // durante un día para no volver a pasar por los tirones en cada partida.
    const CEDE = ligero ? [] : potente ? ['puntos', 'espejos', 'aire', 'brillo'] : ['espejos', 'aire', 'suave', 'algo', 'menos', 'brillo'], NITIDEZ = ['suave', 'algo', 'menos'];
    const cedido = { tarde: 0, noche: 0 }, grafica = (() => { const gl = render.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })();
    const fuera = (que) => { if (fija) return fija.sin.includes(que); const i = CEDE.indexOf(que); return i >= 0 && i < cedido[hora]; }, sobra = () => !fija && cedido[hora] < CEDE.length, toca = () => (!sobra() ? null : NITIDEZ.includes(CEDE[cedido[hora]]) ? 'nitidez' : 'efecto'); // toca: qué es lo siguiente que se cedería
    const dejar = (n) => { cedido[hora] = Math.max(0, Math.min(CEDE.length, n)); for (const k of ['espejos', 'aire', 'brillo']) if (efectos.hay) efectos.hay[k] = !fuera(k); tamano(); }, recordar = () => { try { localStorage.setItem('padel-grafica', JSON.stringify({ v: 2, grafica, cedido, cuando: Date.now() })); } catch {} };
    const aliviar = (n = 1) => { const antes = cedido[hora]; dejar(antes + n); recordar(); return cedido[hora] - antes; }, volver = (n = 1) => { dejar(cedido[hora] - n); recordar(); }; // aliviar: devuelve cuántas cosas ha cedido
    // Cuántos puntos se dibujan de verdad, comparados con los de la pantalla: hasta 9 millones con una gráfica buena o 2,3 con una sencilla, que en Full HD son todos.
    // De noche los focos encarecen cada punto y la sencilla se queda en 1,57. Si hay menos que en la pantalla, luego se afila.
    const fino = (w, h) => { const cabe = (n) => Math.sqrt(n / (w * h)) / densidad; if (fija) return Math.min(fija.tope[+potente], Math.max(potente && fija.tope[1] > 1 ? 1 : 0, cabe(fija.puntos[+potente]))); return potente ? (fuera('puntos') ? 1 : Math.max(1, Math.min(2, cabe(9e6)))) : Math.min(1, cabe(hora === 'noche' ? 1.57e6 : 2.3e6)) * (fuera('algo') ? 0.87 : 1) * (fuera('menos') ? 0.84 : 1); };
    // Sombras con la nitidez de siempre dividida entre `n`.
    const luces = [entorno.sol, ...entorno.focos].map((l) => [l.shadow, l.shadow.mapSize.x]); let entre = 1;
    function sombrear(n) { if (n === entre) return; entre = n; for (const [s, talla] of luces) { s.mapSize.setScalar(talla / n); s.map?.dispose(); s.map = null; } }
    function ponerCalidad(nombre) { const c = CALIDADES[nombre] || null; if (c === fija) return; fija = c; lento = 0; calidad = 2; densidad = deSerie(); sombrear(c ? c.sombra : 1); dejar(cedido[hora]); }
    const apilado = matchMedia('(max-width: 760px)');
    function tamano() {
      const w = lienzo.clientWidth || innerWidth, h = lienzo.clientHeight || innerHeight;
      if (ampliada !== (devicePixelRatio || 1)) { ampliada = devicePixelRatio || 1; densidad = deSerie(); } // ha cambiado el zoom del navegador o de pantalla
      render.setPixelRatio(densidad); render.setSize(w, h, false);
      efectos.tamano((w * densidad) / (partida ? 2 : 1), h * densidad, fino(w, h), partida ? 2 : 1, fuera('suave') ? 2 : 4);
      for (const v of vistas) {
        const { camara } = v;
        camara.aspect = w / (partida ? 2 : 1) / h;
        // En pantallas estrechas se abre el ángulo para que quepa la pista a lo ancho.
        v.abre = Math.max(46, Math.min(66, THREE.MathUtils.radToDeg(2 * Math.atan(0.56 / camara.aspect)))); camara.fov = v.abre * v.zoom;
        camara.updateProjectionMatrix();
      }
    }
    // Corre el centro de la imagen, en partes de la pantalla, para dejar sitio a los menús.
    function correr(v, dx, dy) {
      const w = lienzo.clientWidth, h = lienzo.clientHeight;
      if (Math.abs(dx) + Math.abs(dy) > 0.002) v.camara.setViewOffset(w, h, dx * w, dy * h, w, h); else if (v.camara.view?.enabled) v.camara.clearViewOffset();
    }

    let elegida = P.CAMARAS.normal; const ponerCamara = (nombre) => { elegida = P.CAMARAS[nombre] || P.CAMARAS.normal; };
    function acercar(v, zoom, dt) { v.zoom = amortiguar(v.zoom, zoom, calma ? 60 : 4.5, dt); const f = v.abre * v.zoom; if (Math.abs(f - v.camara.fov) > 0.004) { v.camara.fov = f; v.camara.updateProjectionMatrix(); } }
    let tapado = 0; // la parte de la pantalla que tapa el menú, a la izquierda
    // `gente`: a quién sigue esta cámara. Vacía en el menú, donde da vueltas despacio.
    function colocarCamara(v, partido, gente, dt, t) {
      const { camara } = v, estrecha = camara.aspect < 0.9, demo = !gente.length;
      let o, f, zoom = 1;
      if (demo) {
        const a = calma ? -0.2 : -0.2 + Math.sin(t * 0.09) * 0.13; // sin pasar por detrás de las sombrillas de la terraza
        // La pista se ve en lo que deja libre el menú, a su derecha. Si va debajo (igual que en la hoja de estilos), se aleja y se sube al hueco de arriba.
        const r = apilado.matches ? 27 : 25;
        o = V(Math.sin(a) * r, apilado.matches ? 10.5 : 9.4, Math.cos(a) * r); f = apilado.matches ? V(0, 0.4, -1.5) : V(0, 1.2, 0); v.asoma = 0;
      } else {
        const id = gente[0].id, x = gente.reduce((n, j) => n + j.x * id, 0) / gente.length, q = estrecha ? { ...elegida, ...elegida.alta } : elegida, { k } = q; zoom = q.zoom;
        // Si alguien sale a por una bola, la cámara se asoma por fuera del lateral y la malla se aclara para no taparlo.
        const lado = (j) => (Math.abs(j.x) > P.PUERTA_X - 0.6 ? Math.sign(j.x) : j.plan?.fuera && j.plan.llega && partido.vieneAlHumano(j) ? Math.sign(j.plan.x) : 0) * id, va = limitar(gente.reduce((n, j) => n + lado(j), 0), -1, 1);
        v.asoma = amortiguar(v.asoma, va, va ? 3.2 : 2.2, dt);
        const fuera = v.asoma * q.asoma; let z = q.z;
        // La que va detrás del jugador se queda donde se vean él y el sitio al que le llega la bola.
        if (q.sigue) z = Math.max(12.4, q.sigue + Math.max(...gente.map((j) => Math.max(j.z * id, partido.fase === 'juego' && partido.vieneAlHumano(j) ? Math.min(9.5, (partido.prediccion().bote?.z ?? 0) * id) : 0))));
        o = V(x * k + fuera, q.y, z); f = V(x * k * 0.85 + fuera * 0.62, q.mira[0], q.mira[1] - (partida ? 2 : 0)); // con la pantalla partida no hay botones debajo: la pista baja un poco
      }
      v.sube = amortiguar(v.sube, demo && apilado.matches ? 0.36 : 0, 3, dt); v.aparta = partida ? 0 : amortiguar(v.aparta, demo && !apilado.matches ? -tapado / 2 : 0, 5, dt); correr(v, v.aparta, v.sube);
      acercar(v, zoom, dt); const s = calma && !demo ? 1 : 1 - Math.exp(-(demo ? 2 : elegida.sigue ? 3.4 : 4.5) * dt);
      v.ojo.lerp(o, s); v.foco.lerp(f, s); apuntar(v, dt);
    }
    // Las cuentas se hacen siempre como si se jugara en el lado de siempre. Si las parejas han cambiado de lado (`giro` es -1), se da media vuelta a la cámara y a lo que se mueve, y se ve el otro lado de la plaza.
    let giro = 1; const vuelta = (otra) => ((giro < 0) !== !!otra ? Math.PI : 0);
    function apuntar(v, dt) {
      v.camara.position.set(v.ojo.x * giro, v.ojo.y, v.ojo.z * giro);
      if (sacudida > 0.001 && !calma) { v.camara.position.x += (Math.random() - 0.5) * sacudida; v.camara.position.y += (Math.random() - 0.5) * sacudida; sacudida *= Math.exp(-14 * dt); }
      v.camara.lookAt(v.foco.x * giro, v.foco.y, v.foco.z * giro);
    }

    // ---- Repeticiones ------------------------------------------------------------------------
    // Se graba siempre lo último que se ha visto: la bola y, de cada jugador, sus huesos y la pala. Repetirlo es volver a poner esas posturas.
    const HUESOS = munecos[0].huesos.length, DE_UNO = 10 + HUESOS * 16, ANCHO = 8 + 4 * DE_UNO, CUADROS = 660;
    const cinta = { datos: new Float32Array(CUADROS * ANCHO), t: new Float64Array(CUADROS), n: 0, partido: null, eventos: [] };
    function grabar(p) {
      if (cinta.partido !== p) Object.assign(cinta, { partido: p, n: 0, eventos: [] });
      if (cinta.n && p.t - cinta.t[(cinta.n - 1) % CUADROS] < 0.012) return;
      const q = cinta.n % CUADROS, d = cinta.datos, b = bola.position; let i = q * ANCHO;
      cinta.t[q] = p.t; cinta.n++;
      d[i++] = b.x; d[i++] = b.y; d[i++] = b.z; d[i++] = p.bola.vx; d[i++] = p.bola.vy; d[i++] = p.bola.vz; d[i++] = p.bola.ef || 0; d[i++] = bola.visible ? 1 : 0;
      for (const m of munecos) {
        m.g.position.toArray(d, i); m.raqueta.position.toArray(d, i + 3); m.raqueta.quaternion.toArray(d, i + 6); i += 10;
        for (const h of m.huesos) { h.matrix.toArray(d, i); i += 16; }
      }
    }
    // Pone la escena como estaba en el instante `t`, entre los dos cuadros grabados más cercanos. Devuelve la bola.
    const cuadroDe = new Float32Array(ANCHO);
    function reponer(t) {
      const hay = Math.min(cinta.n, CUADROS); let k = cinta.n - hay; while (k < cinta.n - 2 && cinta.t[(k + 1) % CUADROS] < t) k++;
      const a = k % CUADROS, b = Math.min(k + 1, cinta.n - 1) % CUADROS, u = limitar((t - cinta.t[a]) / (cinta.t[b] - cinta.t[a] || 1), 0, 1), d = cinta.datos, c = cuadroDe;
      for (let i = 0; i < ANCHO; i++) c[i] = d[a * ANCHO + i] * (1 - u) + d[b * ANCHO + i] * u;
      let i = 8;
      for (const m of munecos) {
        m.g.position.fromArray(c, i); m.raqueta.position.fromArray(c, i + 3); m.raqueta.quaternion.fromArray(c, i + 6).normalize(); i += 10;
        for (const h of m.huesos) { h.matrix.fromArray(c, i); h.matrixWorldNeedsUpdate = true; i += 16; }
      }
      return { x: c[0], y: c[1], z: c[2], vx: c[3], vy: c[4], vz: c[5], ef: c[6], visible: c[7] > 0.5 };
    }
    let rep = null;
    const camaraLenta = crearVista();
    // Prepara la repetición del último golpe del punto. Devuelve si hay algo que repetir.
    function repetir() {
      const i = cinta.eventos.findLastIndex(({ e }) => e.tipo === 'golpe'), ultimo = cinta.eventos[i]; if (!ultimo || cinta.n < 30) return false;
      const { t, e } = ultimo, id = e.quien, s = e.x > 0 ? -1 : 1, fin = cinta.t[(cinta.n - 1) % CUADROS], sale = cinta.eventos.slice(i).find(({ e }) => e.tipo === 'fuera' || e.tipo === 'entra');
      rep = { t: Math.max(cinta.t[cinta.n > CUADROS ? cinta.n % CUADROS : 0], t - 0.75), hasta: Math.min(fin, t + 3.2), claves: [t, sale?.t ?? -9], eventos: cinta.eventos.slice() };
      // Cámara baja, por detrás de quien pega y hacia el centro; si le pegó desde fuera, desde dentro de la pista, para ver entrar la bola.
      if (e.fuera) camaraLenta.ojo.set(-s * 1.4, 2.5, limitar(e.z + id * 4.5, -9, 9)); else camaraLenta.ojo.set(limitar(e.x + s * 2.3, 0.8 - P.C.MX, P.C.MX - 0.8), 1.75, limitar(e.z + id * 4.4, -9.3, 9.3));
      camaraLenta.foco.set(e.x, 1.4, e.z); rastro.length = 0; rep.id = id;
      return true;
    }
    // Un fotograma de la repetición; `alPasar(e)` avisa de cada golpe o bote para que suene. Devuelve si queda por ver.
    function dibujarRepeticion(dt, reloj, alPasar) {
      if (!rep) return false;
      const antes = rep.t, cerca = Math.min(...rep.claves.map((k) => Math.abs(rep.t - k)));
      rep.t += dt * (0.24 + 0.36 * rampa(cerca, 0.12, 0.45));
      const b = reponer(rep.t); for (const { t, e } of rep.eventos) if (t > antes && t <= rep.t) { if (MARCAN.includes(e.tipo) && !e.fuera) marcar(e); if (e.tipo === 'malla') entorno.golpeMalla(e); alPasar?.(e); }
      moverBola(b, dt); bola.visible = b.visible; for (const a of ayudasDe) for (const o of a.piezas) o.visible = false;
      moverMarcas(dt); entorno.mover(reloj, dt); publico.mover(reloj, rep.t > rep.claves[0] + 0.5 ? 1 : 0.2, b, giro);
      const v = camaraLenta, w = lienzo.clientWidth, h = lienzo.clientHeight;
      v.camara.aspect = w / h; v.camara.fov = w < h ? 68 : 52; v.camara.updateProjectionMatrix();
      v.foco.lerp(V(b.x, limitar(b.y, 0.9, 5), b.z), 1 - Math.exp(-7 * dt)); apuntar(v, dt);
      entorno.mirarDesde(v.camara.position.z, 0.6); mundo.rotation.y = vuelta(); render.setScissorTest(false); efectos.pintar(0, v.camara, 0, w, h);
      if (rep.t < rep.hasta) return true;
      rep = null; rastro.length = 0; return false;
    }
    const dejarRepeticion = () => { rep = null; rastro.length = 0; };

    // ---- Fotograma ---------------------------------------------------------------------------
    const MARCAN = ['suelo', 'cristal', 'malla', 'cuerpo'];
    function moverBola(b, dt) {
      bola.position.set(b.x, Math.max(BOLA, b.y), b.z);
      bola.rotation.x -= b.vz * dt * 5 + (b.ef || 0) * dt * 12; bola.rotation.z += b.vx * dt * 5;
      const enSuelo = Math.abs(b.x) < P.C.MX + 0.2 && Math.abs(b.z) < 10.2;
      sombra.position.set(b.x, enSuelo ? 0.012 : -0.01, b.z); sombra.scale.setScalar(1 + b.y * 0.22); sombra.material.opacity = 0.55 / (1 + b.y * 0.35);
      rastro.unshift(bola.position.clone()); rastro.length = Math.min(rastro.length, 18);
      // La estela dice lo rápido que va: corta y pálida en una dejada, larga y naranja en un remate.
      const vel = Math.hypot(b.vx, b.vy, b.vz), rapida = limitar((vel - 7) / 24, 0, 1), largo = 3 + 15 * rapida;
      estela.material.color.copy(LENTA).lerp(RAPIDA, limitar((vel - 17) / 16, 0, 1)); estela.material.opacity = 0.26 + 0.24 * rapida;
      for (let i = 0; i < 18; i++) { const p = rastro[i] || bola.position, k = (0.3 + 0.8 * rapida) * Math.max(0, 1 - i / largo); m4.makeScale(k, k, k).setPosition(p); estela.setMatrixAt(i, m4); }
      estela.instanceMatrix.needsUpdate = true;
    }
    function moverMarcas(dt) { for (const o of marcas) if (o.visible) { o.userData.t += dt; const k = o.userData.t / 0.45; o.visible = k < 1; o.scale.setScalar(0.06 + o.userData.k * suave(Math.min(1, k))); o.material.opacity = 0.85 * (1 - k); } }

    // Pone las ayudas de la persona `h`; `ve` es la cámara con la que mira.
    function ayudar(a, partido, h, dt, t, ve) {
      const { aro, punto, diana, dianaF, ventana, flecha, base, carga } = a, m = munecos[h.n], id = h.id;
      const viene = partido.vieneAlHumano(h), va = partido.va[id], otro = !viene && va && !va.humano && partido.fase === 'juego', pred = viene || otro ? partido.prediccion() : null;
      aro.visible = punto.visible = !!(pred && pred.bote && partido.arb.botes === 0 && pred.bote.z * id > 0);
      const senalar = (x, z, talla, color) => { aro.visible = punto.visible = true; aro.position.set(x, 0.02, z); punto.position.copy(aro.position); aro.scale.setScalar(talla); aro.material.color.set(color); punto.material.color.set(color); };
      if (aro.visible) senalar(pred.bote.x, pred.bote.z, 1 + Math.max(0, pred.bote.t - partido.t) * 1.3, pred.sale ? '#ff5b3a' : otro ? COLOR.companero : a.color === COLOR.bola ? '#ffffff' : a.color); // azul oscuro: va tu compañero
      // Si la bola se puede rematar, el aro pasa a marcar dónde colocarse para hacerlo.
      const re = viene ? partido.remates(h) : null;
      if (re) senalar(re.sitio.x, re.sitio.z, 1.2 + Math.max(0, re.sitio.t - partido.t) * 1.3, COLOR.efecto);
      // Si la bola se va a salir y da tiempo, el aro lleva primero a la puerta y, ya fuera, al sitio del golpe.
      const pf = viene && h.plan?.fuera && h.plan.llega ? h.plan : null;
      if (pf) { const dentro = Math.abs(h.x) < P.PUERTA_X - 0.3; senalar(dentro ? Math.sign(pf.x) * P.PUERTA_X : pf.x, dentro ? id * P.PUERTA_Z : pf.z, 1.3 + Math.max(0, pf.t - partido.t) * 0.9, COLOR.efecto); }
      const ap = partido.apuntado(h);
      diana.visible = dianaF.visible = !!ap;
      ventana.visible = !!ap?.cruce;
      if (ventana.visible) { ventana.position.set(ap.lado * P.C.MX, ap.cruce.y, ap.cruce.z); ventana.quaternion.copy(ve.quaternion); if (vuelta(id === -1 && partida)) ventana.quaternion.premultiply(MEDIA_VUELTA); }
      if (ap) for (const o of [diana, dianaF]) { o.material.color.set(ap.larga ? '#ff5b3a' : ap.efecto ? COLOR.efecto : a.color); o.position.x = amortiguar(o.position.x, ap.x, 22, dt); o.position.z = amortiguar(o.position.z, ap.larga ? Math.sign(ap.z) * 9.45 : ap.z, 22, dt); o.position.y = 0.022; o.scale.setScalar(ap.larga ? 1.4 : 1); } // si se va, en rojo, más grande y sin meterse bajo el cristal
      flecha.visible = true; base.visible = !!partido.entreno; pintarEnergia(a, h, partido.entreno); pintarMomento(a, partido, h); flecha.position.set(h.x, 2.12 + m.alto + (calma ? 0 : Math.sin(t * 3) * 0.04), h.z); flecha.rotation.y = calma ? 0 : t * 1.5; base.position.set(h.x, 0.018, h.z);
      const c = h.tipo ? Math.max(0.12, h.fuerza) : 0; carga.material.color.copy(a.carga1).lerp(RAPIDA, c * c);
      carga.visible = c > 0.02; carga.position.set(h.x, 0.016, h.z); carga.scale.setScalar(Math.max(0.01, c));
    }
    const MEDIA_VUELTA = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI);

    // `real`: lo que ha pasado de verdad, aunque el partido esté en pausa, para que al cambiar de cámara se vea.
    // demo: partido de fondo del menú. retrato: el editor, con la cámara dando vueltas alrededor de tu jugador; `hueco` es la parte de la pantalla que tapa el menú.
    function dibujar(partido, dt, t, { demo, ayudas, retrato = false, hueco = 0, real = dt }) {
      tapado = hueco;
      // Si el equipo no llega a ~45 fps durante un rato, cede de dos en dos lo que se pueda y, si no queda nada, baja la resolución y las sombras.
      lento = dt > 0.022 && document.hasFocus() ? lento + 1 : Math.max(0, lento - 2);
      if (!fija && lento > (sobra() ? 45 : 70) && calidad > 0) {
        lento = 0; if (sobra()) aliviar(2); else if (densidad > 1) densidad = Math.max(1, densidad - 0.5); else if (--calidad) sombrear(potente ? 4 : 2); else densidad = 0.75;
        tamano();
      }
      const dos = !demo && !retrato && partido.modo === 'contra'; if (dos !== partida) { partida = dos; tamano(); }

      const b = partido.bola;
      moverBola(b, dt);
      bola.visible = !retrato && !(b.fuera && b.z < -12 && b.z > -15.4 && Math.abs(b.x) > 1.7 && Math.abs(b.x) < 6.6 && b.y < 0.5 * Math.ceil((-12.05 - b.z) / 1.1) + 0.3); // cae entre el público
      sombra.visible = !retrato; estela.visible = !retrato;
      munecos.forEach((m, i) => { const j = partido.todos[i]; m.g.visible = !j.ausente && !(retrato && i); if (m.g.visible) animar(m, j, partido, dt); });
      if (!demo && !retrato && dt > 0.001) grabar(partido);

      entorno.mover(t, dt); moverMarcas(dt);
      alegria = Math.max(0, alegria - dt * 0.55); publico.mover(t, alegria, b, giro);
      const gente = ayudas ? partido.personas : [], w = lienzo.clientWidth, h = lienzo.clientHeight;
      ayudasDe.forEach((a, i) => { if (gente[i]) ayudar(a, partido, gente[i], dt, t, vistas[partida ? i : 0].camara); else for (const o of a.piezas) o.visible = false; });
      if (retrato) {
        const v = vistas[0], j = partido.yo, a = calma ? 0.35 : 0.5 + t * 0.45, r = apilado.matches ? 11 : 4.1, s = 1 - Math.exp(-5 * dt);
        v.ojo.lerp(V(j.x - Math.sin(a) * r, 1.45, j.z - Math.cos(a) * r), s); v.foco.lerp(V(j.x, 0.98, j.z), s);
        v.aparta = amortiguar(v.aparta, apilado.matches ? 0 : -hueco / 2, 5, dt); v.sube = amortiguar(v.sube, apilado.matches ? 0.36 : 0, 5, dt); acercar(v, 1, dt); correr(v, v.aparta, v.sube); apuntar(v, dt);
      } else (partida ? gente.map((j) => [j]) : [gente]).forEach((g, i) => colocarCamara(vistas[i], partido, g, real, t));
      render.setScissorTest(partida);
      for (let i = 0; i < (partida ? 2 : 1); i++) {
        const v = vistas[i], x = (i * w) / 2, ancho = partida ? w / 2 : w;
        entorno.mirarDesde(v.camara.position.z, 0.85 - 0.6 * Math.min(1, Math.abs(v.asoma)));
        if (partida) { mundo.rotation.y = vuelta(gente[i].id === -1); const visibles = ayudasDe[1 - i].piezas.filter((o) => o.visible); for (const o of visibles) o.visible = false; efectos.pintar(i, v.camara, x, ancho, h); for (const o of visibles) o.visible = true; } // cada mitad, solo con sus ayudas
        else { mundo.rotation.y = vuelta(); efectos.pintar(0, v.camara, 0, w, h); }
      }
    }

    const receptores = (quien) => (quien === 1 ? munecos.slice(2) : munecos.slice(0, 2)); // los que reciben un golpe de esa pareja
    const animarse = (k) => { alegria = Math.max(alegria, k); };
    function evento(e, partido) {
      if (partido) { cinta.eventos.push({ t: partido.t, e }); if (cinta.eventos.length > 80) cinta.eventos.shift(); }
      if (MARCAN.includes(e.tipo) && !e.fuera) marcar(e);
      if (e.tipo === 'malla') entorno.golpeMalla(e);
      if (e.tipo === 'cuerpo' && e.fuerza > 2) { const m = munecos[e.n], id = e.n < 2 ? 1 : -1, k = Math.min(1, 0.5 + e.fuerza / 30); m.bolazo.set(-e.nx * id * m.mano * k, 0, -e.nz * id * k); m.dolor = 0; m.brinco = 0; sacudida = 0.1; }
      if (e.tipo === 'golpe') {
        rastro.length = 0; receptores(e.quien).forEach((m) => { m.brinco = 0; }); if (e.fuerza > 24) sacudida = Math.min(0.28, (e.fuerza - 20) * 0.013);
        // La grada no espera al final del punto: se levanta con una bola devuelta desde fuera y se va animando en los puntos largos.
        if (e.fuera) alegria = 1; else if (partido && partido.golpes >= 10) animarse(0.34 + Math.min(0.3, (partido.golpes - 10) * 0.03));
      }
      if (e.tipo === 'punto') alegria = e.cierre || e.efecto ? 1.6 : Math.min(1.3, 0.45 + e.golpes * 0.07);
      if (e.tipo === 'ensayo' && e.bien) animarse(0.8);
    }

    new ResizeObserver(tamano).observe(lienzo);
    tamano();
    // Con la tarjeta gráfica ocupada (el juego abierto en varias ventanas) el aviso de que ya está puede no llegar nunca: pasado un rato se sigue igual.
    await Promise.race([render.compileAsync(escena, camara).catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
    efectos.preparar(); efectos.hora(hora === 'noche'); efectos.retratar();
    const fondo = (h) => { document.body.dataset.hora = h; }; fondo(hora); // lo que se ve detrás mientras la imagen se funde: de noche, oscuro
    try { const g = JSON.parse(localStorage.getItem('padel-grafica')); if (g?.v === 2 && g.grafica === grafica && Date.now() - g.cuando < 864e5) Object.assign(cedido, { tarde: g.cedido.tarde | 0, noche: g.cedido.noche | 0 }); } catch {}
    dejar(cedido[hora]);
    // Cambia la hora, la pista o las parejas de lado, sin tirones: la imagen se funde, se preparan los programas de la otra luz (la primera vez tarda) y vuelve. Mientras, `cambiando` avisa de que no se dibuje.
    let cambio = null, solos = false; const quiere = { hora, giro, solos }, espera = (ms) => new Promise((r) => setTimeout(r, ms)), falta = () => quiere.hora !== hora || quiere.giro !== giro || quiere.solos !== solos;
    function cambiar(que) {
      Object.assign(quiere, que); if (cambio || !falta()) return cambio;
      cambio = (async () => {
        while (falta()) {
          const otra = quiere.hora !== hora; fondo(quiere.hora); lienzo.classList.add('cambia'); await espera(calma ? 0 : 260);
          if (otra) { hora = quiere.hora; entorno.ponerHora(hora); await Promise.race([render.compileAsync(escena, camara).catch(() => {}), espera(8000)]); efectos.hora(hora === 'noche'); dejar(cedido[hora]); }
          if (quiere.solos !== solos) { solos = quiere.solos; entorno.ponerPista(solos); efectos.ensanchar(solos); }
          giro = quiere.giro; entorno.ponerLado(giro); sombras.rehacer(); efectos.ladear(giro); efectos.retratar();
        }
        cambio = null; lienzo.classList.remove('cambia');
      })(); return cambio;
    }
    const cambiarHora = (h) => cambiar({ hora: h }), ponerLado = (l) => cambiar({ giro: l ? -1 : 1 }), ponerPista = (s) => cambiar({ solos: !!s }); // s: uno contra uno
    return { cambiarHora, ponerLado, ponerPista, get cambiando() { return !!cambio; }, get hora() { return hora; }, get fija() { return fija; }, ponerCalidad, ponerCamara, dibujar, evento, vestir, repetir, dibujarRepeticion, dejarRepeticion, render, camara, sobra, toca, aliviar, volver, efectos };
  };
})((globalThis.Padel ??= {}));

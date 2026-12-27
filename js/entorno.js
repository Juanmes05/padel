// Cielo, luz, pista, grada y silla del juez; la plaza de alrededor está en plaza.js. Las texturas se dibujan aquí, sin descargar imágenes.
(function (P) {
  const { min, max, abs, sin, cos, floor, hypot, PI } = Math, mezcla = (a, b, t) => a + (b - a) * t, limitar = (v, a, b) => max(a, min(b, v));

  P.crearEntorno = function (THREE, { escena, render, V, mat, malla, caja, textura, calma, ligero, potente }) {
    const { C } = P;
    let s = 12345; const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647); // decorado siempre igual

    // ---- Texturas ----------------------------------------------------------------------------
    // Ruido que se repite sin costura: `n` puntos de lado, `c` celdas en la primera octava. De 0 a 1.
    function nube(n, c, octavas, cy = c) {
      const r = new Float32Array(n * n); let total = 0;
      for (let o = 0, k = 1; o < octavas; o++, k *= 0.5, c *= 2, cy *= 2) {
        const g = Float32Array.from({ length: c * cy }, azar); total += k;
        for (let y = 0; y < n; y++) {
          const fy = (y / n) * cy, j = floor(fy), v = fy - j, w = v * v * (3 - 2 * v), a = (j % cy) * c, b = ((j + 1) % cy) * c;
          for (let x = 0; x < n; x++) { const fx = (x / n) * c, i = floor(fx), u = fx - i, t = u * u * (3 - 2 * u), i1 = (i + 1) % c; r[y * n + x] += k * mezcla(mezcla(g[a + i], g[a + i1], t), mezcla(g[b + i], g[b + i1], t), w); }
        }
      }
      return r.map((v) => v / total);
    }
    const pintar = (w, h, f, repite) => {
      const t = textura(w, h, (g) => { const d = g.createImageData(w, h), a = d.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = f(x, y); a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; a[i + 3] = c[3] ?? 255; } g.putImageData(d, 0, 0); });
      if (repite) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    };
    const relieve = (alturas, n, fuerza) => { const t = pintar(n, n, (x, y) => { const h = (a, b) => alturas[((b + n) % n) * n + ((a + n) % n)], dx = (h(x - 1, y) - h(x + 1, y)) * fuerza, dy = (h(x, y + 1) - h(x, y - 1)) * fuerza, l = hypot(dx, dy, 1); return [(dx / l) * 127 + 128, (-dy / l) * 127 + 128, 127 / l + 128]; }, true); t.colorSpace = THREE.NoColorSpace; return t; };
    const N = 512, basto = nube(N, 4, 5), medio = nube(N, 16, 4), fino = nube(N, 96, 2), fibra = nube(N, 170, 1, 40), en = (t, x, y) => t[(floor(y) & (N - 1)) * N + (floor(x) & (N - 1))];
    // Texturas que se miden en metros: `lado` es lo que ocupa una repetición.
    const aMetros = (geo, lado, ejeX = 'x', ejeY = 'z') => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p['get' + ejeX.toUpperCase()](i) / lado, p['get' + ejeY.toUpperCase()](i) / lado); return geo; };
    // Une en una sola malla todo lo inmóvil que comparte material, para dibujarlo de una vez.
    function fundir(raiz, saltar = []) {
      const grupos = new Map(), quitar = []; raiz.updateMatrixWorld(true); const inversa = raiz.matrixWorld.clone().invert();
      const visitar = (o) => {
        if (saltar.includes(o)) return;
        if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) {
          const k = o.material.uuid + o.castShadow + o.receiveShadow; if (!grupos.has(k)) grupos.set(k, []);
          const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(inversa.clone().multiply(o.matrixWorld)); grupos.get(k).push([o, g]); quitar.push(o);
        }
        o.children.forEach(visitar);
      };
      raiz.children.forEach(visitar); for (const o of quitar) o.removeFromParent();
      for (const lista of grupos.values()) {
        const geo = new THREE.BufferGeometry();
        for (const [n, t] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(lista.reduce((k, [, g]) => k + g.attributes[n].count * t, 0)); let i = 0; for (const [, g] of lista) { a.set(g.attributes[n].array, i); i += g.attributes[n].array.length; } geo.setAttribute(n, new THREE.BufferAttribute(a, t)); }
        const [o] = lista[0], m = new THREE.Mesh(geo, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; raiz.add(m);
      }
    }

    // ---- Cielo y luz ---------------------------------------------------------------------------
    // Se pinta una vez en un cubo: sirve de fondo y de reflejo.
    const SOL = V(-6.6, 11.8, 17.2), BRUMA = '#d5dcdf'; // sol de tarde, bajo y por detrás de quien juega
    const cubo = new THREE.WebGLCubeRenderTarget(ligero ? 512 : potente ? 2048 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    {
      const cielo = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
        side: THREE.BackSide, uniforms: { sol: { value: SOL.clone().normalize() }, bruma: { value: new THREE.Color(BRUMA) } },
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 sol, bruma; varying vec3 d;
          float az(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(az(i), az(i + vec2(1, 0)), f.x), mix(az(i + vec2(0, 1)), az(i + 1.), f.x), f.y); }
          float fbm(vec2 p) { float s = 0., k = .5; for (int i = 0; i < 6; i++) { s += k * rn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; k *= .5; } return s; }
          void main() {
            vec3 v = normalize(d); float y = v.y, s = max(dot(v, sol), 0.);
            vec3 c = mix(bruma * 1.05, vec3(.30, .52, .80), smoothstep(0., .22, y)); c = mix(c, vec3(.085, .235, .56), smoothstep(.1, .75, y));
            c += vec3(1., .82, .58) * (pow(s, 6.) * .17 + pow(s, 60.) * .3 + pow(s, 900.) * 1.2) + vec3(1., .9, .72) * smoothstep(.99982, .99993, s) * 200.;
            if (y > .0) { // cúmulos bajos y algo de cirro
              vec2 q = v.xz / (y + .16); float n = fbm(q * 1.15 + 4.7), l = fbm(q * 1.15 + 4.7 + sol.xz * .16), m = smoothstep(.74, .92, n) * smoothstep(.015, .16, y);
              vec3 nube = mix(vec3(.62, .68, .76), vec3(1.25, 1.17, 1.05), clamp(.62 + (n - l) * 4.2, 0., 1.)); c = mix(c, nube, m * .9);
              float ci = smoothstep(.45, .85, fbm(vec2(q.x * .7 + q.y * .35, q.y * 2.6) + 11.)); c = mix(c, vec3(.95, .97, 1.), ci * .07 * smoothstep(.1, .4, y));
            } else c = mix(bruma * .95, vec3(.30, .29, .25), smoothstep(0., -.12, y)); // hacia abajo, el suelo: para los reflejos
            gl_FragColor = vec4(c, 1.);
          }` }));
      const aparte = new THREE.Scene(); aparte.add(cielo); const camCubo = new THREE.CubeCamera(1, 100, cubo); camCubo.update(render, aparte);
      escena.background = cubo.texture; const pm = new THREE.PMREMGenerator(render); escena.environment = pm.fromCubemap(cubo.texture).texture; escena.environmentIntensity = 0.62; pm.dispose();
    }
    escena.fog = new THREE.Fog(BRUMA, 60, 420);
    escena.add(new THREE.HemisphereLight('#cfe0f2', '#b39a78', 0.6));
    const sol = new THREE.DirectionalLight('#ffd3a0', 3.9); sol.position.copy(SOL).multiplyScalar(1.7); sol.castShadow = true;
    sol.shadow.mapSize.setScalar(potente ? 4096 : 2048); Object.assign(sol.shadow.camera, { left: -19, right: 17, top: 15, bottom: -15, near: 1, far: 80 }); sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.025; escena.add(sol);

    // ---- Suelo de la pista -----------------------------------------------------------------------
    const PX = ligero ? 72 : 96, ANCHO = 10 * PX, LARGO = 20 * PX, linea = 0.05;
    // Azul liso y limpio: fibra muy fina, apenas unas marcas claras de pisadas y las líneas bien blancas.
    const AZUL = [0, 90, 250], tono = (x, y) => 1 + (en(fibra, x * 1.3, y * 1.3) - 0.5) * 0.1 + (en(fino, x, y) - 0.5) * 0.09 + (en(basto, x * 0.3, y * 0.3) - 0.5) * 0.07;
    const cesped = pintar(ANCHO, LARGO, (px, py) => {
      const ax = abs(px / PX - 5), az = abs(py / PX - 10), borde = min(5 - ax, 10 - az), luz = tono(px, py), roce = max(0, en(medio, px * 0.8, py * 0.5) - 0.62) * max(0, en(fino, px * 0.7, py * 0.7) - 0.45) * 0.8;
      let r = mezcla(AZUL[0] * luz, 150, roce), v = mezcla(AZUL[1] * luz, 185, roce), b = mezcla(AZUL[2] * luz, 235, roce);
      if ((ax < linea / 2 && az < C.SAQUE + 0.2) || abs(az - C.SAQUE) < linea / 2) { r = 240 * luz; v = 243 * luz; b = 245 * luz; }
      const tapa = borde < 0.6 ? 1 - 0.3 * Math.exp(-borde / 0.09) : 1; return [r * tapa, v * tapa, b * tapa];
    });
    // El mapa de tonos de la escena apaga los azules muy vivos: el césped lleva su propia curva, canal a canal, y sale puro.
    const puro = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = 1. - exp(-4.3 * gl_FragColor.rgb);'); }; m.customProgramCacheKey = () => 'puro'; return m; };
    cesped.anisotropy = render.capabilities.getMaxAnisotropy();
    const pelo = relieve(Float32Array.from(fibra, (v, i) => v * 0.7 + fino[i] * 0.5), N, 2.2), matCesped = puro(new THREE.MeshLambertMaterial({ map: cesped, normalMap: pelo, normalScale: new THREE.Vector2(0.12, 0.12) }));
    const plano = (w, h, m, x, y, z, lado) => { const g = new THREE.PlaneGeometry(w, h); if (lado) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / lado, (u.getY(i) * h) / lado); } const p = malla(g, m, x, y, z); p.rotation.x = -PI / 2; p.castShadow = false; escena.add(p); return p; };
    plano(10, 20, matCesped, 0, 0, 0);
    // El relieve de la fibra va mucho más fino que el dibujo del césped.
    pelo.repeat.set(10 / 1.6, 20 / 1.6);

    // La pista va posada en la plaza: un marco oscuro alrededor y, frente a las puertas, alfombra azul por donde se sale a buscar la bola.
    const moqueta = pintar(N, N, (x, y) => { const l = 0.9 + (en(fino, x, y) - 0.5) * 0.3 + (en(medio, x * 0.5, y) - 0.5) * 0.12; return [66 * l, 70 * l, 76 * l]; }, true), matMoqueta = new THREE.MeshStandardMaterial({ map: moqueta, roughness: 1, envMapIntensity: 0.4 });
    const liso = pintar(N, N, (x, y) => { const l = tono(x, y); return [AZUL[0] * l, AZUL[1] * l, AZUL[2] * l]; }, true), matLiso = puro(new THREE.MeshLambertMaterial({ map: liso }));
    plano(11.3, 21.3, matMoqueta, 0, -0.012, 0, 3); for (const sx of [1, -1]) plano(4.5, 7.2, matLiso, sx * 7.4, -0.007, 0, 5);
    const hormigon = pintar(N, N, (x, y) => { const l = 0.86 + (en(basto, x, y) - 0.5) * 0.3 + (en(fino, x, y) - 0.5) * 0.16; return [190 * l, 186 * l, 178 * l]; }, true), matHormigon = new THREE.MeshStandardMaterial({ map: hormigon, roughness: 0.92, envMapIntensity: 0.5 });

    // ---- Cierre: cristal, malla, postes y puertas ---------------------------------------------------
    const rejilla = (n, grosor, color) => { const t = textura(64, 64, (g) => { g.strokeStyle = color; g.lineWidth = grosor; const p = 64 / n; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * p, 0); g.lineTo(i * p, 64); g.moveTo(0, i * p); g.lineTo(64, i * p); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const texMalla = rejilla(2, 4, '#171b1f'), PASO = 0.12, texRed = rejilla(2, 6, '#0a1f4a');
    // La malla cede donde le da la bola y se queda temblando: `toque` es el punto y `empuje` cuánto se hunde en cada instante.
    const toque = { value: V(0, -9, 0) }, empuje = { value: V(0, 0, 0) }, temblor = { t: 9, dir: V(0, 0, 0) };
    const matMalla = new THREE.MeshLambertMaterial({ map: texMalla, transparent: true, opacity: 0.85, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }); // de una pasada: si no, three.js rehace el material dos veces en cada imagen
    matMalla.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { toque, empuje }); sh.vertexShader = 'uniform vec3 toque, empuje;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += empuje * exp(-2.5 * dot(position - toque, position - toque));'); };
    const panelMalla = (w, h, tosco) => { const geo = new THREE.PlaneGeometry(w, h, tosco ? 1 : Math.ceil(w * 4), tosco ? 1 : Math.ceil(h * 4)), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / PASO, (uv.getY(i) * h) / PASO); return new THREE.Mesh(geo, matMalla); };
    const acero = new THREE.MeshStandardMaterial({ color: '#20262b', metalness: 0.35, roughness: 0.42 }), cromo = new THREE.MeshStandardMaterial({ color: '#c9ced2', metalness: 0.9, roughness: 0.28 });
    // El cristal casi no se ve de frente y refleja el cielo al mirarlo de lado.
    const vidrio = (base, reflejo) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { cielo: { value: cubo.texture }, base: { value: base }, reflejo: { value: reflejo } },
      vertexShader: 'varying vec3 vP, vN; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform samplerCube cielo; uniform float base, reflejo; varying vec3 vP, vN;
        void main(){ vec3 v = normalize(vP - cameraPosition), n = normalize(vN); float f = pow(1. - abs(dot(v, n)), 3.);
          gl_FragColor = vec4(mix(vec3(.045, .1, .09), textureCube(cielo, reflect(v, n)).rgb, clamp(.25 + f * 1.4, 0., 1.)), clamp(base + reflejo * f, 0., .8));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const vidrioLejos = vidrio(0.1, 0.75), vidrioCerca = vidrio(0.035, 0.3), canto = new THREE.MeshStandardMaterial({ color: '#a9cfd6', roughness: 0.2, transparent: true, opacity: 0.45 });
    const dorado = new THREE.MeshStandardMaterial({ color: '#cfae6c', metalness: 0.3, roughness: 0.42 }), azulRed = mat('#0f45b4', { roughness: 0.6 });
    // Una pista entera de paredes: perfil dorado por fuera, malla negra y fondos de cristal seguido, sin postes en medio. La vecina va más simple.
    function cerrar(raiz, tosco) {
      const pared = (w, alto, cristal, x, z, giro, cerca) => {
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = giro;
        if (cristal) {
          const v = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.012, cristal - 0.02), cerca ? vidrioCerca : vidrioLejos); v.position.y = cristal / 2; g.add(v);
          if (!tosco) for (const sx of [-1, 1]) g.add(caja(0.006, cristal - 0.02, 0.012, canto, sx * (w / 2 - 0.006), cristal / 2, 0, false));
          if (cerca) g.add(caja(w, 0.008, 0.014, canto, 0, cristal - 0.012, 0, false));
        }
        if (alto > cristal && !cerca) { const m = panelMalla(w, alto - cristal, tosco); m.position.y = (alto + cristal) / 2; g.add(m); }
        if (!cerca) g.add(caja(w, 0.12, 0.1, dorado, 0, alto, 0, !tosco)); if (alto > cristal && cristal && !cerca) g.add(caja(w, 0.03, 0.03, acero, 0, cristal + 0.01, 0, false));
        g.add(giro ? caja(w, 0.05, 0.05, acero, 0, 0.03, 0, false) : caja(w + 0.02, 0.09, 0.1, dorado, 0, 0.045, sz0(z), false)); raiz.add(g);
      };
      const sz0 = (z) => Math.sign(z) * 0.06; // el perfil de abajo, por fuera del cristal
      for (const sz of [1, -1]) for (let x = -4; x <= 4; x += 2) pared(2, 4, 3, x, sz * 10, 0, sz === 1 && !tosco);
      for (const sx of [1, -1]) for (let z = -9; z <= 9; z += 2) { const d = 10 - abs(z); if (d < 9 || tosco) pared(2, d < 2 ? 4 : 3, d < 2 ? 3 : d < 4 ? 2 : 0, sx * 5, z, PI / 2, false); }
      for (const sx of [1, -1]) for (let z = -10; z <= 10; z += 2) { const alto = abs(z) >= 8, g = alto ? 0.11 : 0.055, h = alto ? 4.06 : 3; raiz.add(caja(g, h, g, alto ? dorado : acero, sx * 5, h / 2, z, !tosco)); }
      // Red, con su caída en el centro.
      const hr = P.alturaRed, forma = new THREE.PlaneGeometry(10, 1, 20, 1), p = forma.attributes.position, uv = forma.attributes.uv; for (let i = 0; i < p.count; i++) { const y = p.getY(i) > 0 ? hr(p.getX(i)) : 0.02; p.setY(i, y); uv.setXY(i, p.getX(i) / 0.09, y / 0.09); }
      raiz.add(new THREE.Mesh(forma, matRed)); const cinta = new THREE.BoxGeometry(10, 0.055, 0.022, 20, 1, 1), q = cinta.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + hr(q.getX(i)) - 0.028); raiz.add(malla(cinta, lona));
      raiz.add(caja(0.05, 0.86, 0.018, lona, 0, 0.43, 0)); for (const x of [-4.93, 4.93]) raiz.add(malla(new THREE.CylinderGeometry(0.085, 0.085, 1, 16), azulRed, x, 0.5, 0), malla(new THREE.SphereGeometry(0.085, 16, 8, 0, PI * 2, 0, PI / 2), azulRed, x, 1, 0));
    }
    const lona = mat('#e9e9e4', { roughness: 0.85 }), matRed = new THREE.MeshLambertMaterial({ map: texRed, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
    cerrar(escena, false);
    // Puertas: dos huecos por lateral, uno a cada lado de la red, con la hoja abierta contra la malla por fuera.
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      const ini = 0.08, ancho = C.PUERTA - ini, medio = sz * (ini + ancho / 2), alto = C.PUERTA_ALTO, tela = (w, h, x, y, z) => { const m = panelMalla(w, h); m.position.set(x, y, z); m.rotation.y = PI / 2; escena.add(m); };
      tela(2 - C.PUERTA, 3, sx * 5, 1.5, sz * (1 + C.PUERTA / 2)); tela(ancho, 3 - alto, sx * 5, (3 + alto) / 2, medio);
      escena.add(caja(0.1, 0.12, 2, dorado, sx * 5, 3, sz), caja(0.06, 0.06, ancho, dorado, sx * 5, alto, medio)); for (const z of [ini, C.PUERTA]) escena.add(caja(0.06, alto, 0.06, dorado, sx * 5, alto / 2, sz * z));
      const hoja = sz * (C.PUERTA + ancho / 2 + 0.03), x = sx * 5.1; tela(ancho, alto - 0.1, x, alto / 2, hoja);
      for (const y of [0.06, alto / 2, alto - 0.03]) escena.add(caja(0.04, 0.04, ancho, dorado, x, y, hoja)); for (const d of [-1, 1]) escena.add(caja(0.04, alto - 0.06, 0.04, dorado, x, alto / 2, hoja + (d * ancho) / 2)); escena.add(caja(0.05, 0.16, 0.03, cromo, x + sx * 0.03, 1.05, hoja + sz * ancho * 0.42, false));
    }
    // Focos: un brazo dorado que sale curvado del poste y sostiene una barra de led sobre cada esquina.
    const pantalla = new THREE.MeshStandardMaterial({ color: '#e8edf0', roughness: 0.25, metalness: 0.1, emissive: '#fff6e0', emissiveIntensity: 0.3 });
    for (const sx of [1, -1]) for (const z of [-8, 8]) {
      const brazo = new THREE.CubicBezierCurve3(V(sx * 5.05, 3.95, z), V(sx * 7.5, 3.95, z), V(sx * 7.6, 6.9, z), V(sx * 5.95, 6.9, z)); escena.add(malla(new THREE.TubeGeometry(brazo, 24, 0.035, 8), dorado));
      const f = new THREE.Shape(); f.moveTo(-0.95, 0); f.lineTo(0.95, 0); f.lineTo(0.18, 0.3); f.lineTo(-0.18, 0.3); const placa = new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false }); placa.rotateX(-PI / 2); placa.rotateY(-PI / 2 * sx);
      escena.add(malla(placa, dorado, sx * 5.62, 6.88, z), caja(0.16, 0.12, 2.1, acero, sx * 5.54, 6.88, z)); for (let i = -2; i <= 2; i++) escena.add(caja(0.12, 0.012, 0.34, pantalla, sx * 5.54, 6.815, z + i * 0.41, false));
    }
    // Bancos frente a las puertas, con sitio para correr, y lo que dejan los jugadores.
    const madera = new THREE.MeshStandardMaterial({ map: pintar(N, 128, (x, y) => { const l = 0.72 + en(fibra, y * 3, x * 0.5) * 0.4 + (en(basto, x * 0.4, y * 3) - 0.5) * 0.4; return [168 * l, 118 * l, 76 * l]; }), roughness: 0.7 });
    for (const z of [-2.2, 2.2]) {
      for (const x of [-10.36, -10.2, -10.04]) escena.add(caja(0.13, 0.035, 1.9, madera, x, 0.47, z)); for (const y of [0.68, 0.84]) escena.add(caja(0.03, 0.12, 1.9, madera, -10.45, y, z));
      for (const d of [-0.7, 0.7]) { escena.add(caja(0.42, 0.04, 0.05, acero, -10.2, 0.43, z + d), caja(0.04, 0.9, 0.05, acero, -10.42, 0.45, z + d), caja(0.04, 0.43, 0.05, acero, -10.02, 0.215, z + d)); }
    }
    const paletero = mat('#23272c', { roughness: 0.75 }), vivo = mat('#b9402a', { roughness: 0.7 }), botella = new THREE.MeshStandardMaterial({ color: '#8fc3d8', roughness: 0.1, transparent: true, opacity: 0.55 });
    for (const [z, m, r] of [[-1.75, vivo, 0.2], [2.5, paletero, -0.3]]) { const b = malla(new THREE.CapsuleGeometry(0.15, 0.42, 6, 14), m, -10.2, 0.63, z); b.rotation.set(PI / 2, 0, r); b.scale.z = 1.25; escena.add(b, malla(new THREE.CylinderGeometry(0.033, 0.033, 0.2, 10), botella, -10.1, 0.59, z - 0.62, false), malla(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 8), lona, -10.1, 0.705, z - 0.62, false)); }

    // ---- La plaza ------------------------------------------------------------------------------------
    const plaza = P.crearPlaza(THREE, { escena, V, mat, malla, caja, textura, ligero, potente, azar, pintar, en, ruido: { basto, medio, fino, fibra }, N, aMetros, acero }); s = 2037854353; // el público, siempre el mismo aunque cambie la plaza
    fundir(plaza.farola); for (const [x, z] of plaza.farolas) { const f = plaza.farola.clone(); f.position.set(x, plaza.SUELO, z); escena.add(f); }

    // ---- Grada ----------------------------------------------------------------------------------------
    // Dos gradas de quita y pon con pasillo en medio, para que se vea la puerta de la ermita.
    const sitios = [], asiento = new THREE.MeshStandardMaterial({ color: '#24506f', roughness: 0.55 }), GRADA = { filas: 3, ancho: 4.9, x: 4.15 };
    for (const lado of [-1, 1]) {
      const { filas, ancho, x: cx } = GRADA, X = lado * cx;
      for (let i = 0; i < filas; i++) {
        escena.add(caja(ancho, 0.5 * (i + 1), 1.1, matHormigon, X, 0.25 * (i + 1), -12.6 - i * 1.1), caja(ancho, 0.03, 0.05, mat('#d6cba9'), X, 0.5 * (i + 1) + 0.005, -12.07 - i * 1.1, false));
        for (let k = 0; k < 8; k++) { const x = X + (k - 3.5) * 0.59, y = 0.5 * (i + 1), z = -12.82 - i * 1.1; escena.add(caja(0.45, 0.05, 0.42, asiento, x, y + 0.41, z), caja(0.45, 0.34, 0.045, asiento, x, y + 0.63, z - 0.21), caja(0.06, 0.4, 0.06, acero, x, y + 0.2, z, false)); if (azar() < 0.86) sitios.push({ x: x + (azar() - 0.5) * 0.06, y, z: z + 0.04 }); }
      }
      const lema = textura(1024, 104, (g, w, h) => { g.fillStyle = '#14233f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3ecdf'; g.font = '700 66px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lado < 0 ? 'Plaza de la Rosa' : 'Montilla', w / 2, h / 2 + 5); });
      escena.add(malla(new THREE.PlaneGeometry(ancho, 0.5), new THREE.MeshStandardMaterial({ map: lema, roughness: 0.9 }), X, 0.25, -12.03, false));
      for (const sx of [-1, 1]) { const x = X + sx * (ancho / 2 + 0.05); for (const y of [0.55, 1]) { const b = caja(0.045, 0.045, 3.9, acero, x, y + 1, -13.7); b.rotation.x = Math.atan2(2, 4.4); escena.add(b); } for (let i = 0; i < 4; i++) escena.add(caja(0.045, 1.05, 0.045, acero, x, 0.75 + i * 0.44, -12.2 - i * 1.02)); }
    }
    sitios.push(...plaza.sitios); // y los de las terrazas

    // ---- Silla del juez --------------------------------------------------------------------------------
    // A la altura de la red y más allá de donde se corre a por las bolas que salen.
    const silla = { x: 10.05, y: 1.5, z: 0, giro: PI / 2 };
    {
      const blanco = mat('#eef1f2', { roughness: 0.45, metalness: 0.3 }), azulM = mat('#14233f', { roughness: 0.7 }), { x, y } = silla;
      for (const dz of [-0.3, 0.3]) { for (const [dx, a] of [[-0.32, 0.12], [0.34, -0.06]]) { const p = caja(0.05, y + 0.42, 0.05, blanco, x + dx, (y + 0.42) / 2, dz); p.rotation.z = -a; escena.add(p); } escena.add(caja(0.05, 0.05, 0.05, blanco, x + 0.24, y + 0.9, dz), caja(0.5, 0.04, 0.05, blanco, x, y + 0.66, dz)); }
      for (let i = 1; i < 5; i++) escena.add(caja(0.09, 0.035, 0.6, blanco, x - 0.44 + i * 0.03, i * 0.36, 0));
      escena.add(caja(0.52, 0.05, 0.62, azulM, x, y + 0.41, 0), caja(0.05, 0.55, 0.62, azulM, x + 0.26, y + 0.76, 0), caja(0.3, 0.04, 0.6, blanco, x - 0.42, y + 0.02, 0));
    }

    fundir(escena, []);

    return {
      silla,
      sitios, azar, matMalla, sol,
      golpeMalla(e) { temblor.t = 0; toque.value.set(e.x, e.y, e.z); temblor.dir.set(0, 0, 0)[e.eje] = e.signo * (e.exterior ? -1 : 1) * min(0.3, 0.05 + 0.016 * e.fuerza); },
      mover(t, dt) {
        temblor.t += dt; empuje.value.copy(temblor.dir).multiplyScalar(temblor.t < 1.2 ? Math.exp(-5 * temblor.t) * cos(26 * temblor.t) : 0);
      },
    };
  };
})((globalThis.Padel ??= {}));

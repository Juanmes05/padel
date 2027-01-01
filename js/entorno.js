// Cielo, luz, pista, grada y silla del juez; la plaza de alrededor está en plaza.js. Las texturas se dibujan aquí, sin descargar imágenes.
(function (P) {
  const { min, max, abs, sin, cos, floor, hypot, PI } = Math, mezcla = (a, b, t) => a + (b - a) * t, limitar = (v, a, b) => max(a, min(b, v));

  P.crearEntorno = function (THREE, { escena, render, V, mat, malla, caja, textura, calma, ligero, potente, espejos }) {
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
    // `hermanar`: también junta los materiales que solo se diferencian en el color, que pasa a ir en cada punto; los de `sueltos` no se tocan. Cuantas menos piezas, menos trabajo para el procesador.
    // Las piezas de las dos pistas (`userData.pista`: 0 la de dobles, 1 la de uno contra uno) van en la misma malla que lo demás, una al principio y la otra al final: así se enseña cualquiera de las dos sin dibujar más veces. `tramos`: cuántos puntos lleva cada parte.
    function fundir(raiz, saltar = [], hermanar = false, sueltos = []) {
      const clase = (m) => (hermanar && m.type === 'MeshStandardMaterial' && !m.normalMap && !m.transparent && !m.alphaTest && !m.userData.brillo && !sueltos.includes(m) && (m.userData.finura || !Object.hasOwn(m, 'onBeforeCompile')) ? [m.map?.uuid, Math.round(m.roughness * 7), Math.round(m.metalness * 5), Math.round(m.envMapIntensity * 3), m.side, m.emissive.getHex() && m.emissive.getHex() + '*' + m.emissiveIntensity, m.userData.finura].join() : m.uuid);
      const grupos = new Map(), quitar = []; raiz.updateMatrixWorld(true); const inversa = raiz.matrixWorld.clone().invert();
      const visitar = (o, de) => {
        if (saltar.includes(o)) return; const pista = o.userData.pista ?? de;
        if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) {
          const k = clase(o.material) + o.castShadow + o.receiveShadow; if (!grupos.has(k)) grupos.set(k, []);
          const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(inversa.clone().multiply(o.matrixWorld)); grupos.get(k).push([o, g, pista === 0 ? 0 : pista === 1 ? 2 : 1]); quitar.push(o);
        }
        for (const q of o.children) visitar(q, pista);
      };
      for (const o of raiz.children) visitar(o); for (const o of quitar) o.removeFromParent();
      for (const lista of grupos.values()) {
        const geo = new THREE.BufferGeometry(), [o] = lista[0], tramos = [0, 0, 0]; for (const [, g, k] of lista) tramos[k] += g.attributes.position.count; lista.sort((a, b) => a[2] - b[2]);
        for (const [n, t] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(lista.reduce((k, [, g]) => k + g.attributes[n].count * t, 0)); let i = 0; for (const [, g] of lista) { a.set(g.attributes[n].array, i); i += g.attributes[n].array.length; } geo.setAttribute(n, new THREE.BufferAttribute(a, t)); }
        let { material } = o;
        if (lista.some(([q]) => q.material !== material)) {
          const { onBeforeCompile, customProgramCacheKey } = material, a = new Float32Array(geo.attributes.position.count * 3); let i = 0; for (const [q, g] of lista) for (let n = g.attributes.position.count; n--; i += 3) q.material.color.toArray(a, i); geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
          material = Object.assign(material.clone(), { vertexColors: true }); material.color.set('#fff'); if (o.material.userData.finura) Object.assign(material, { onBeforeCompile, customProgramCacheKey });
        }
        const m = new THREE.Mesh(geo, material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; if (tramos[0] || tramos[2]) m.userData.tramos = tramos; raiz.add(m);
      }
    }

    // Dibuja un modelo en muchos sitios de una sola vez, con instancias. lista: [x, y, z, giro, escala] o la matriz ya hecha.
    // Lo repetido lleva su propia copia del material: si la comparte con piezas sueltas, Three.js tiene que rehacer cuentas en cada cuadro al pasar de unas a otras.
    const copias = new Map(), sombraRepetida = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const copiar = (m) => { if (!copias.has(m)) { const c = m.clone(); c.onBeforeCompile = (...a) => m.onBeforeCompile(...a); c.customProgramCacheKey = () => m.customProgramCacheKey(); copias.set(m, c); } return copias.get(m); };
    function repetir(modelo, lista, padre = escena) {
      fundir(modelo);
      for (const o of modelo.children.filter((q) => q.isMesh)) { const n = new THREE.InstancedMesh(o.geometry, copiar(o.material), lista.length); n.customDepthMaterial = sombraRepetida; lista.forEach((l, i) => { if (!l.isMatrix4) { const [x, y, z, giro = 0, k = 1] = l; l = new THREE.Matrix4().makeRotationY(giro).scale(V(k, k, k)).setPosition(x, y, z); } n.setMatrixAt(i, l); }); n.castShadow = o.castShadow; n.receiveShadow = o.receiveShadow; padre.add(n); }
    }

    // ---- Cielo y luz ---------------------------------------------------------------------------
    // El cielo se pinta en un cubo, y otra vez cada vez que cambia la hora: sirve de fondo y de reflejo.
    const SOL = V(-6.6, 11.8, 17.2); // sol de tarde, bajo y por detrás de quien juega
    const HORAS = {
      tarde: { bruma: '#d5dcdf', lejos: 420, entorno: 0.62, cielo: '#cfe0f2', suelo: '#b39a78', difusa: 0.6 },
      noche: { bruma: '#141a2c', lejos: 300, entorno: 0.9, cielo: '#3a4c78', suelo: '#3f5a86', difusa: 0.8 }, // el azul de abajo es la luz que devuelve la pista
    };
    const cubo = new THREE.WebGLCubeRenderTarget(ligero ? 512 : potente ? 2048 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cielo = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { sol: { value: SOL.clone().normalize() }, bruma: { value: new THREE.Color() }, luna: { value: V(-0.42, 0.36, -0.83).normalize() }, noche: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 sol, bruma, luna; uniform float noche; varying vec3 d;
        float az(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(az(i), az(i + vec2(1, 0)), f.x), mix(az(i + vec2(0, 1)), az(i + 1.), f.x), f.y); }
        float fbm(vec2 p) { float s = 0., k = .5; for (int i = 0; i < 6; i++) { s += k * rn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; k *= .5; } return s; }
        vec3 az3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        // Estrellas: en cada celda, a veces una, con su sitio, su brillo y su color.
        vec3 estrellas(vec3 v, float n, float pocas) { vec3 q = v * n, c = floor(q), h = az3(c), s = az3(c + 71.3); float l = length(q - c - .2 - .6 * h); return step(pocas, s.x) * smoothstep(.2, .0, l) * (.15 + 1.6 * pow(s.y, 6.)) * mix(vec3(.72, .84, 1.2), vec3(1.2, .95, .74), s.z); }
        void main() {
          vec3 v = normalize(d); float y = v.y, s = max(dot(v, sol), 0.), abajo = smoothstep(0., -.12, y); vec3 c;
          if (noche > 0.) {
            c = mix(bruma, vec3(.0052, .0095, .029), smoothstep(-.02, .5, y)) + vec3(.05, .026, .01) * exp(-max(y, 0.) * 9.); // sobre los tejados queda algo del resplandor del pueblo
            float m = dot(v, luna), nubes = 0.; if (y > 0.) { vec2 q = v.xz / (y + .2); nubes = smoothstep(.55, .95, fbm(q * .9 + 2.3)) * smoothstep(.02, .3, y); }
            c += (estrellas(v, 95., .955) + estrellas(v.zxy, 170., .95) * .6) * smoothstep(.03, .3, y) * (1. - nubes) * (1. - smoothstep(.96, .995, m));
            float disco = smoothstep(.99965, .99978, m), mares = .72 + .4 * rn(v.xy * 150.); c = mix(c, vec3(1.9, 1.85, 1.65) * mares, disco) + vec3(.5, .56, .7) * (pow(max(m, 0.), 900.) * .22 + pow(max(m, 0.), 60.) * .035);
            c = mix(c, vec3(.022, .028, .05) + vec3(.12, .13, .16) * pow(max(m, 0.), 24.), nubes * .55);
            c = mix(c, vec3(.03, .03, .036), abajo);
          } else {
            c = mix(bruma * 1.05, vec3(.30, .52, .80), smoothstep(0., .22, y)); c = mix(c, vec3(.085, .235, .56), smoothstep(.1, .75, y));
            c += vec3(1., .82, .58) * (pow(s, 6.) * .17 + pow(s, 60.) * .3 + pow(s, 900.) * 1.2) + vec3(1., .9, .72) * smoothstep(.99982, .99993, s) * 200.;
            if (y > .0) { // cúmulos bajos y algo de cirro
              vec2 q = v.xz / (y + .16); float n = fbm(q * 1.15 + 4.7), l = fbm(q * 1.15 + 4.7 + sol.xz * .16), m = smoothstep(.74, .92, n) * smoothstep(.015, .16, y);
              vec3 nube = mix(vec3(.62, .68, .76), vec3(1.25, 1.17, 1.05), clamp(.62 + (n - l) * 4.2, 0., 1.)); c = mix(c, nube, m * .9);
              float ci = smoothstep(.45, .85, fbm(vec2(q.x * .7 + q.y * .35, q.y * 2.6) + 11.)); c = mix(c, vec3(.95, .97, 1.), ci * .07 * smoothstep(.1, .4, y));
            } else c = mix(bruma * .95, vec3(.30, .29, .25), abajo); // hacia abajo, el suelo: para los reflejos
          }
          gl_FragColor = vec4(c, 1.);
        }` }));
    const aparte = new THREE.Scene(), camCubo = new THREE.CubeCamera(1, 100, cubo); aparte.add(cielo); escena.background = cubo.texture;
    escena.fog = new THREE.Fog(HORAS.tarde.bruma, 60, 420);
    const difusa = new THREE.HemisphereLight('#fff', '#fff', 1); escena.add(difusa);
    const sol = new THREE.DirectionalLight('#ffd3a0', 3.9); sol.position.copy(SOL).multiplyScalar(1.7); sol.castShadow = true;
    sol.shadow.mapSize.setScalar(potente ? 4096 : 2048); Object.assign(sol.shadow.camera, { left: -19, right: 17, top: 15, bottom: -15, near: 1, far: 80 }); sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.025; escena.add(sol);
    // De noche alumbran los cuatro focos de la pista. Solo hacen sombra los jugadores: cada uno tiene varias a la vez, como en una pista de verdad.
    const FOCOS = [[1, 8], [-1, -8], [-1, 8], [1, -8]].map(([sx, z], i) => {
      const l = new THREE.SpotLight('#fff2df', 118, 70, 1.2, 0.6, 2); l.position.set(sx * 5.54, 6.8, z); l.target.position.set(sx * 0.9, 0, z * 0.5); l.visible = false;
      l.castShadow = !ligero || i < 1; l.shadow.mapSize.setScalar(potente ? 2048 : 1024); l.shadow.camera.near = 1; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02; escena.add(l, l.target); return l;
    });

    // ---- Suelo de la pista -----------------------------------------------------------------------
    // Hay dos pistas, una para dobles y otra para uno contra uno, más estrecha. `W` es su media anchura; `raiz`, el grupo donde van sus piezas.
    const enPista = (k) => { const g = new THREE.Group(); g.userData.pista = k; escena.add(g); return g; }, PX = ligero ? 72 : 96, LARGO = 20 * PX, linea = 0.05;
    // Azul liso y limpio: fibra muy fina, apenas unas marcas claras de pisadas y las líneas bien blancas.
    const AZUL = [0, 90, 250], tono = (x, y) => 1 + (en(fibra, x * 1.3, y * 1.3) - 0.5) * 0.1 + (en(fino, x, y) - 0.5) * 0.09 + (en(basto, x * 0.3, y * 0.3) - 0.5) * 0.07;
    const pintarCesped = (W) => pintar(2 * W * PX, LARGO, (px, py) => {
      const ax = abs(px / PX - W), az = abs(py / PX - 10), borde = min(W - ax, 10 - az), luz = tono(px, py), roce = max(0, en(medio, px * 0.8, py * 0.5) - 0.62) * max(0, en(fino, px * 0.7, py * 0.7) - 0.45) * 0.8;
      let r = mezcla(AZUL[0] * luz, 150, roce), v = mezcla(AZUL[1] * luz, 185, roce), b = mezcla(AZUL[2] * luz, 235, roce);
      if ((ax < linea / 2 && az < C.SAQUE + 0.2) || abs(az - C.SAQUE) < linea / 2) { r = 240 * luz; v = 243 * luz; b = 245 * luz; }
      const tapa = borde < 0.6 ? 1 - 0.3 * Math.exp(-borde / 0.09) : 1; return [r * tapa, v * tapa, b * tapa];
    });
    // El mapa de tonos de la escena apaga los azules muy vivos: el césped lleva su propia curva, canal a canal, y sale puro.
    const puro = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = 1. - exp(-4.3 * gl_FragColor.rgb);'); }; m.customProgramCacheKey = () => 'puro'; return m; };
    // El relieve de la fibra va mucho más fino que el dibujo del césped.
    const pelo = relieve(Float32Array.from(fibra, (v, i) => v * 0.7 + fino[i] * 0.5), N, 2.2), crearCesped = (W) => { const map = pintarCesped(W), normalMap = pelo.clone(); map.anisotropy = render.capabilities.getMaxAnisotropy(); normalMap.repeat.set((2 * W) / 1.6, 20 / 1.6); normalMap.needsUpdate = true; return puro(new THREE.MeshLambertMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.12, 0.12) })); }, matCesped = crearCesped(C.DOBLES);
    const plano = (raiz, w, h, m, x, y, z, lado) => { const g = new THREE.PlaneGeometry(w, h); if (lado) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / lado, (u.getY(i) * h) / lado); } const p = malla(g, m, x, y, z); p.rotation.x = -PI / 2; p.castShadow = false; raiz.add(p); return p; };
    const dobles = enPista(0); plano(dobles, 10, 20, matCesped, 0, 0, 0);

    // La pista va posada en la plaza: un marco oscuro alrededor y, frente a las puertas, alfombra azul por donde se sale a buscar la bola.
    const moqueta = pintar(N, N, (x, y) => { const l = 0.9 + (en(fino, x, y) - 0.5) * 0.3 + (en(medio, x * 0.5, y) - 0.5) * 0.12; return [66 * l, 70 * l, 76 * l]; }, true), matMoqueta = new THREE.MeshStandardMaterial({ map: moqueta, roughness: 1, envMapIntensity: 0.4 });
    const liso = pintar(N, N, (x, y) => { const l = tono(x, y); return [AZUL[0] * l, AZUL[1] * l, AZUL[2] * l]; }, true), matLiso = puro(new THREE.MeshLambertMaterial({ map: liso }));
    const alfombrar = (raiz, W) => { plano(raiz, 2 * W + 1.3, 21.3, matMoqueta, 0, -0.012, 0, 3); for (const sx of [1, -1]) plano(raiz, 4.5, 7.2, matLiso, sx * (W + 2.4), -0.007, 0, 5); }; alfombrar(dobles, C.DOBLES);
    const hormigon = pintar(N, N, (x, y) => { const l = 0.86 + (en(basto, x, y) - 0.5) * 0.3 + (en(fino, x, y) - 0.5) * 0.16; return [190 * l, 186 * l, 178 * l]; }, true), matHormigon = new THREE.MeshStandardMaterial({ map: hormigon, roughness: 0.92, envMapIntensity: 0.5 });

    // ---- Cierre: cristal, malla, postes y puertas ---------------------------------------------------
    const rejilla = (n, grosor, color) => { const t = textura(64, 64, (g) => { g.strokeStyle = color; g.lineWidth = grosor; const p = 64 / n; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * p, 0); g.lineTo(i * p, 64); g.moveTo(0, i * p); g.lineTo(64, i * p); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const texMalla = rejilla(2, 4, '#171b1f'), PASO = 0.12, texRed = rejilla(2, 6, '#0a1f4a');
    // La malla cede donde le da la bola y se queda temblando: `toque` es el punto y `empuje` cuánto se hunde en cada instante.
    const toque = { value: V(0, -9, 0) }, empuje = { value: V(0, 0, 0) }, temblor = { t: 9, dir: V(0, 0, 0) };
    const matMalla = new THREE.MeshLambertMaterial({ map: texMalla, transparent: true, opacity: 0.85, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }); // de una pasada: si no, three.js rehace el material dos veces en cada imagen
    matMalla.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { toque, empuje }); sh.vertexShader = 'uniform vec3 toque, empuje;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += empuje * exp(-2.5 * dot(position - toque, position - toque));'); };
    const otraMalla = () => { const m = matMalla.clone(); m.onBeforeCompile = matMalla.onBeforeCompile; return m; };
    const panelMalla = (w, h, material = matMalla) => { const geo = new THREE.PlaneGeometry(w, h, Math.ceil(w * 4), Math.ceil(h * 4)), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / PASO, (uv.getY(i) * h) / PASO); return new THREE.Mesh(geo, material); };
    const acero = new THREE.MeshStandardMaterial({ color: '#20262b', metalness: 0.35, roughness: 0.42 }), cromo = new THREE.MeshStandardMaterial({ color: '#c9ced2', metalness: 0.9, roughness: 0.28 });
    // El cristal deja pasar casi todo de frente y refleja cada vez más de lado. Refleja la plaza, retratada en un cubo al empezar; el del fondo, además, lo que pasa en la pista en ese momento.
    const plazaVista = { value: cubo.texture }, vidrio = (tinte, brillo) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, uniforms: { plaza: plazaVista, tinte: { value: tinte }, brillo: { value: brillo }, tEspejo: espejos.cristal.imagen, mEspejo: espejos.cristal.matriz, uEspejo: espejos.cristal.fuerza, uLado: espejos.cristal.lado },
      vertexShader: 'varying vec3 vP, vN; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform samplerCube plaza; uniform sampler2D tEspejo; uniform mat4 mEspejo; uniform float tinte, brillo, uEspejo, uLado; varying vec3 vP, vN;
        void main(){ vec3 v = normalize(vP - cameraPosition), n = normalize(vN), d = reflect(v, n); float f = pow(1. - abs(dot(v, n)), 4.), k = .1 + .9 * f;
          vec3 s = (vec3(18., 14., 28.) * sign(d) - vP) / d; if (d.y < 0.) s.y = -vP.y / d.y; d = vP + d * min(s.x, min(s.y, s.z)) - vec3(0., 2.2, 0.); // lo que hay a esa distancia, y no en el infinito
          vec3 r = textureCube(plaza, d).rgb;
          if (uEspejo > 0. && vP.z * uLado < -9.9 && cameraPosition.z * uLado > vP.z * uLado) { vec4 e = mEspejo * vec4(vP, 1.); r = texture2D(tEspejo, e.xy / e.w).rgb; k = max(k, uEspejo); }
          k *= brillo; float a = k + tinte * (1. - k); gl_FragColor = vec4((r * k + vec3(.16, .3, .28) * tinte * (1. - k)) / a, min(a, .85));
        }` });
    const vidrioLejos = vidrio(0.07, 1), canto = new THREE.MeshStandardMaterial({ color: '#a9cfd6', roughness: 0.2, transparent: true, opacity: 0.45 });
    const dorado = new THREE.MeshStandardMaterial({ color: '#cfae6c', metalness: 0.3, roughness: 0.42 }), azulRed = mat('#0f45b4', { roughness: 0.6 });
    // Los dos fondos son iguales, cada uno con sus materiales: el que queda entre la cámara y la pista se aclara, para que se vea la pared sin que tape el juego.
    const FONDOS = [1, -1].map((s) => { const q = { s, vidrio: vidrio(0.07, 1), malla: otraMalla(), oro: dorado.clone(), hierro: acero.clone() }; q.oro.transparent = q.hierro.transparent = true; return q; });
    const mirarDesde = (z, malla) => { for (const f of FONDOS) { const cerca = z * f.s > 10, u = f.vidrio.uniforms; u.tinte.value = cerca ? 0.03 : 0.07; u.brillo.value = cerca ? 0.45 : 1; f.malla.opacity = cerca ? 0.2 : malla; f.oro.opacity = cerca ? 0.42 : 1; f.hierro.opacity = cerca ? 0.3 : 1; } matMalla.opacity = malla; };
    // Una pista entera de paredes: perfil dorado por fuera, malla negra y fondos de cristal seguido, sin postes en medio.
    function cerrar(raiz, W) {
      const pared = (w, alto, cristal, x, z, giro, f) => { // f: si es un fondo, sus materiales
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = giro;
        if (cristal) {
          const v = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.012, cristal - 0.02), f ? f.vidrio : vidrioLejos); v.position.y = cristal / 2; g.add(v);
          for (const sx of [-1, 1]) g.add(caja(0.006, cristal - 0.02, 0.012, canto, sx * (w / 2 - 0.006), cristal / 2, 0, false));
        }
        if (alto > cristal) { const m = panelMalla(w, alto - cristal, f?.malla); m.position.y = (alto + cristal) / 2; g.add(m); }
        g.add(caja(w, 0.12, 0.1, f ? f.oro : dorado, 0, alto, 0)); if (alto > cristal && cristal) g.add(caja(w, f ? 0.022 : 0.03, 0.03, f ? f.hierro : acero, 0, cristal + 0.01, 0, false));
        g.add(giro ? caja(w, 0.05, 0.05, acero, 0, 0.03, 0, false) : caja(w + 0.02, 0.09, 0.1, dorado, 0, 0.045, sz0(z), false)); raiz.add(g);
      };
      const sz0 = (z) => Math.sign(z) * 0.06; // el perfil de abajo, por fuera del cristal
      for (const sz of [1, -1]) for (let x = 1 - W; x < W; x += 2) pared(2, 4, 3, x, sz * 10, 0, FONDOS[sz === 1 ? 0 : 1]);
      for (const sx of [1, -1]) for (let z = -9; z <= 9; z += 2) { const d = 10 - abs(z); if (d < 9) pared(2, d < 2 ? 4 : 3, d < 2 ? 3 : d < 4 ? 2 : 0, sx * W, z, PI / 2); }
      for (const sx of [1, -1]) for (let z = -10; z <= 10; z += 2) { const alto = abs(z) >= 8, g = alto ? 0.11 : 0.055, h = alto ? 4.06 : 3; raiz.add(caja(g, h, g, alto ? dorado : acero, sx * W, h / 2, z)); }
      // Red, con su caída en el centro.
      const hr = (x) => mezcla(C.RED_CENTRO, C.RED_POSTE, min(1, abs(x) / W)), forma = new THREE.PlaneGeometry(2 * W, 1, 4 * W, 1), p = forma.attributes.position, uv = forma.attributes.uv; for (let i = 0; i < p.count; i++) { const y = p.getY(i) > 0 ? hr(p.getX(i)) : 0.02; p.setY(i, y); uv.setXY(i, p.getX(i) / 0.09, y / 0.09); }
      raiz.add(new THREE.Mesh(forma, matRed)); const cinta = new THREE.BoxGeometry(2 * W, 0.055, 0.022, 4 * W, 1, 1), q = cinta.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + hr(q.getX(i)) - 0.028); raiz.add(malla(cinta, lona));
      raiz.add(caja(0.05, 0.86, 0.018, lona, 0, 0.43, 0)); for (const x of [0.07 - W, W - 0.07]) raiz.add(malla(new THREE.CylinderGeometry(0.085, 0.085, 1, 16), azulRed, x, 0.5, 0), malla(new THREE.SphereGeometry(0.085, 16, 8, 0, PI * 2, 0, PI / 2), azulRed, x, 1, 0));
    }
    const lona = mat('#e9e9e4', { roughness: 0.85 }), matRed = new THREE.MeshLambertMaterial({ map: texRed, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
    cerrar(dobles, C.DOBLES);
    // Puertas: dos huecos por lateral, uno a cada lado de la red, con la hoja abierta contra la malla por fuera.
    const abrir = (raiz, W) => { for (const sx of [1, -1]) for (const sz of [1, -1]) {
      const ini = 0.08, ancho = C.PUERTA - ini, medio = sz * (ini + ancho / 2), alto = C.PUERTA_ALTO, tela = (w, h, x, y, z) => { const m = panelMalla(w, h); m.position.set(x, y, z); m.rotation.y = PI / 2; raiz.add(m); };
      tela(2 - C.PUERTA, 3, sx * W, 1.5, sz * (1 + C.PUERTA / 2)); tela(ancho, 3 - alto, sx * W, (3 + alto) / 2, medio);
      raiz.add(caja(0.1, 0.12, 2, dorado, sx * W, 3, sz), caja(0.06, 0.06, ancho, dorado, sx * W, alto, medio)); for (const z of [ini, C.PUERTA]) raiz.add(caja(0.06, alto, 0.06, dorado, sx * W, alto / 2, sz * z));
      const hoja = sz * (C.PUERTA + ancho / 2 + 0.03), x = sx * (W + 0.1); tela(ancho, alto - 0.1, x, alto / 2, hoja);
      for (const y of [0.06, alto / 2, alto - 0.03]) raiz.add(caja(0.04, 0.04, ancho, dorado, x, y, hoja)); for (const d of [-1, 1]) raiz.add(caja(0.04, alto - 0.06, 0.04, dorado, x, alto / 2, hoja + (d * ancho) / 2)); raiz.add(caja(0.05, 0.16, 0.03, cromo, x + sx * 0.03, 1.05, hoja + sz * ancho * 0.42, false));
    } }; abrir(dobles, C.DOBLES);
    // Focos: un brazo dorado que sale curvado del poste y sostiene una barra de led sobre cada esquina.
    const pantalla = new THREE.MeshStandardMaterial({ color: '#e8edf0', roughness: 0.25, metalness: 0.1, emissive: '#fff1d6', emissiveIntensity: 1.5, userData: { noche: { emissiveIntensity: 5 } } }); Object.assign(pantalla.userData, { brillo: [4.2, 3.8, 3.1], abajo: true });
    const alumbrar = (raiz, W) => { for (const sx of [1, -1]) for (const z of [-8, 8]) {
      const brazo = new THREE.CubicBezierCurve3(V(sx * (W + 0.05), 3.95, z), V(sx * (W + 2.5), 3.95, z), V(sx * (W + 2.6), 6.9, z), V(sx * (W + 0.95), 6.9, z)); raiz.add(malla(new THREE.TubeGeometry(brazo, 24, 0.035, 8), dorado));
      const f = new THREE.Shape(); f.moveTo(-0.95, 0); f.lineTo(0.95, 0); f.lineTo(0.18, 0.3); f.lineTo(-0.18, 0.3); const placa = new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false }); placa.rotateX(-PI / 2); placa.rotateY(-PI / 2 * sx);
      raiz.add(malla(placa, dorado, sx * (W + 0.62), 6.88, z), caja(0.16, 0.12, 2.1, acero, sx * (W + 0.54), 6.88, z)); for (let i = -2; i <= 2; i++) raiz.add(caja(0.12, 0.012, 0.34, pantalla, sx * (W + 0.54), 6.815, z + i * 0.41, false));
    } }; alumbrar(dobles, C.DOBLES);
    // Bancos frente a las puertas, con sitio para correr, y lo que dejan los jugadores.
    const madera = new THREE.MeshStandardMaterial({ map: pintar(N, 128, (x, y) => { const l = 0.72 + en(fibra, y * 3, x * 0.5) * 0.4 + (en(basto, x * 0.4, y * 3) - 0.5) * 0.4; return [168 * l, 118 * l, 76 * l]; }), roughness: 0.7 });
    const paletero = mat('#23272c', { roughness: 0.75 }), vivo = mat('#b9402a', { roughness: 0.7 }), botella = new THREE.MeshStandardMaterial({ color: '#8fc3d8', roughness: 0.1, transparent: true, opacity: 0.55 });
    const bancos = (pista, W) => { const raiz = new THREE.Group(); raiz.position.x = C.DOBLES - W; pista.add(raiz); for (const z of [-2.2, 2.2]) { // las medidas son las de la pista de dobles; en la otra, todo más cerca
      for (const x of [-10.36, -10.2, -10.04]) raiz.add(caja(0.13, 0.035, 1.9, madera, x, 0.47, z)); for (const y of [0.68, 0.84]) raiz.add(caja(0.03, 0.12, 1.9, madera, -10.45, y, z));
      for (const d of [-0.7, 0.7]) { raiz.add(caja(0.42, 0.04, 0.05, acero, -10.2, 0.43, z + d), caja(0.04, 0.9, 0.05, acero, -10.42, 0.45, z + d), caja(0.04, 0.43, 0.05, acero, -10.02, 0.215, z + d)); }
    }
    for (const [z, m, r] of [[-1.75, vivo, 0.2], [2.5, paletero, -0.3]]) { const b = malla(new THREE.CapsuleGeometry(0.15, 0.42, 6, 14), m, -10.2, 0.63, z); b.rotation.set(PI / 2, 0, r); b.scale.z = 1.25; raiz.add(b, malla(new THREE.CylinderGeometry(0.033, 0.033, 0.2, 10), botella, -10.1, 0.59, z - 0.62, false), malla(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 8), lona, -10.1, 0.705, z - 0.62, false)); } }; bancos(dobles, C.DOBLES);

    // ---- La plaza ------------------------------------------------------------------------------------
    const plaza = P.crearPlaza(THREE, { escena, render, V, mat, malla, caja, textura, calma, ligero, potente, azar, pintar, en, ruido: { basto, medio, fino, fibra }, N, aMetros, acero, repetir, espejo: ligero ? null : espejos.suelo }); P.alumbrar(THREE, plaza.luces, ligero); s = 2037854353; // el público, siempre el mismo aunque cambie la plaza
    // El metal y el hormigón también llevan su grano: ni el brillo es igual en todas partes ni la superficie es perfecta.
    for (const m of [dorado, ...FONDOS.map((f) => f.oro)]) plaza.detallar(m, { lado: 0.8, grano: 0.03, relieve: 0.05 }); plaza.detallar(acero, { lado: 0.6, grano: 0.05, relieve: 0.05 }); plaza.detallar(matHormigon, { lado: 0.9, grano: 0.08, relieve: 0.3 }); plaza.detallar(matMoqueta, { lado: 0.5, grano: 0.16, relieve: 0.5 });

    // ---- Grada ----------------------------------------------------------------------------------------
    // Dos gradas de quita y pon con pasillo en medio, para que se vea la puerta de la ermita.
    // Está siempre enfrente de quien juega: al cambiar de lado, se pasa al otro fondo.
    const grada = new THREE.Group(); escena.add(grada);
    const sitios = [], asiento = new THREE.MeshStandardMaterial({ color: '#24506f', roughness: 0.55 }), GRADA = { filas: 3, ancho: 4.9, x: 4.15 }, butacas = [], butaca = new THREE.Group();
    for (const lado of [-1, 1]) {
      const { filas, ancho, x: cx } = GRADA, X = lado * cx;
      for (let i = 0; i < filas; i++) {
        grada.add(caja(ancho, 0.5 * (i + 1), 1.1, matHormigon, X, 0.25 * (i + 1), -12.6 - i * 1.1), caja(ancho, 0.03, 0.05, mat('#d6cba9'), X, 0.5 * (i + 1) + 0.005, -12.07 - i * 1.1, false));
        for (let k = 0; k < 8; k++) { const x = X + (k - 3.5) * 0.59, y = 0.5 * (i + 1), z = -12.82 - i * 1.1; butacas.push([x, y, z]); if (azar() < 0.86) sitios.push({ x: x + (azar() - 0.5) * 0.06, y, z: z + 0.04, grada: true }); }
      }
      const lema = textura(1024, 104, (g, w, h) => { g.fillStyle = '#14233f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3ecdf'; g.font = '700 66px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lado < 0 ? 'Plaza de la Rosa' : 'Montilla', w / 2, h / 2 + 5); });
      grada.add(malla(new THREE.PlaneGeometry(ancho, 0.5), new THREE.MeshStandardMaterial({ map: lema, roughness: 0.9 }), X, 0.25, -12.03, false));
      for (const sx of [-1, 1]) { const x = X + sx * (ancho / 2 + 0.05); for (const y of [0.55, 1]) { const b = caja(0.045, 0.045, 3.9, acero, x, y + 1, -13.7); b.rotation.x = Math.atan2(2, 4.4); grada.add(b); } for (let i = 0; i < 4; i++) grada.add(caja(0.045, 1.05, 0.045, acero, x, 0.75 + i * 0.44, -12.2 - i * 1.02)); }
    }
    butaca.add(caja(0.45, 0.05, 0.42, asiento, 0, 0.41, 0), caja(0.45, 0.34, 0.045, asiento, 0, 0.63, -0.21), caja(0.06, 0.4, 0.06, acero, 0, 0.2, 0, false)); repetir(butaca, butacas, grada);
    sitios.push(...plaza.sitios); // y los de las terrazas

    // ---- Silla del juez --------------------------------------------------------------------------------
    // A la altura de la red y más allá de donde se corre a por las bolas que salen.
    const silla = { x: 10.05, y: 1.5, z: 0, giro: PI / 2 }, blanco = mat('#eef1f2', { roughness: 0.45, metalness: 0.3 }), azulM = mat('#14233f', { roughness: 0.7 });
    const sentar = (raiz, W) => {
      const x = W + 5.05, { y } = silla;
      for (const dz of [-0.3, 0.3]) { for (const [dx, a] of [[-0.32, 0.12], [0.34, -0.06]]) { const p = caja(0.05, y + 0.42, 0.05, blanco, x + dx, (y + 0.42) / 2, dz); p.rotation.z = -a; raiz.add(p); } raiz.add(caja(0.05, 0.05, 0.05, blanco, x + 0.24, y + 0.9, dz), caja(0.5, 0.04, 0.05, blanco, x, y + 0.66, dz)); }
      for (let i = 1; i < 5; i++) raiz.add(caja(0.09, 0.035, 0.6, blanco, x - 0.44 + i * 0.03, i * 0.36, 0));
      raiz.add(caja(0.52, 0.05, 0.62, azulM, x, y + 0.41, 0), caja(0.05, 0.55, 0.62, azulM, x + 0.26, y + 0.76, 0), caja(0.3, 0.04, 0.6, blanco, x - 0.42, y + 0.02, 0));
    }; sentar(enPista(0), C.DOBLES);

    // La de uno contra uno. Su césped se pinta la primera vez que hace falta.
    { const g = enPista(1), W = C.SOLOS; alfombrar(g, W); cerrar(g, W); abrir(g, W); alumbrar(g, W); bancos(g, W); sentar(g, W); }

    const cierre = [dorado, matMalla, ...FONDOS.flatMap((f) => [f.oro, f.malla, f.hierro]), matRed, azulRed, lona, canto], suelos = [matCesped, matLiso, matMoqueta, ...plaza.suelos]; fundir(grada, [], true); fundir(escena, [grada], true, [...cierre, ...suelos, ...plaza.debajo]);
    const conPista = escena.children.filter((o) => o.userData.tramos); let estrecho = null;
    function ponerPista(solos) {
      for (const o of conPista) { const [a, medio, b] = o.userData.tramos, n = medio + (solos ? b : a); o.geometry.setDrawRange(solos ? a : 0, n); o.visible = n > 0; }
      if (solos && !estrecho) { const ancho = conPista.find((o) => o.material === matCesped); estrecho = plano(escena, 2 * C.SOLOS, 20, crearCesped(C.SOLOS), 0, 0, 0); estrecho.layers.mask = ancho.layers.mask; estrecho.updateMatrixWorld(true); estrecho.matrixAutoUpdate = false; render.initTexture(estrecho.material.map); }
      if (estrecho) estrecho.visible = solos; const W = solos ? C.SOLOS : C.DOBLES; silla.x = W + 5.05;
      for (const l of FOCOS) { const sx = Math.sign(l.position.x); l.position.x = sx * (W + 0.54); l.target.position.x = (sx * 0.9 * W) / C.DOBLES; for (const o of [l, l.target]) { o.updateMatrix(); o.updateMatrixWorld(true); } }
    }
    ponerPista(false);

    // ---- La hora ---------------------------------------------------------------------------------------
    let reflejo = null;
    // hora: 'tarde' o 'noche'. Los materiales que cambian llevan apuntado en `userData.noche` cómo son entonces.
    function ponerHora(hora) {
      const q = HORAS[hora], noche = hora === 'noche', u = cielo.material.uniforms, tocados = new Set();
      u.noche.value = +noche; u.bruma.value.set(q.bruma); camCubo.update(render, aparte); reflejo?.dispose(); const pm = new THREE.PMREMGenerator(render); reflejo = pm.fromCubemap(cubo.texture); escena.environment = reflejo.texture; pm.dispose(); escena.environmentIntensity = q.entorno;
      escena.fog.color.set(q.bruma); escena.fog.far = q.lejos; difusa.color.set(q.cielo); difusa.groundColor.set(q.suelo); difusa.intensity = q.difusa; sol.visible = !noche; for (const l of FOCOS) l.visible = noche; plaza.noche(noche);
      const visitar = (o) => {
        if (o === este.mundo) return; if (o.isMesh) { o.userData.sombra ??= o.castShadow; o.castShadow = o.userData.sombra && !noche; } // lo que no se mueve solo da sombra con el sol
        for (const m of [o.material].flat()) if (m?.userData.noche && !tocados.has(m)) { tocados.add(m); m.userData.tarde ??= Object.fromEntries(Object.keys(m.userData.noche).map((k) => [k, m[k]])); Object.assign(m, m.userData[hora]); }
        o.children.forEach(visitar);
      };
      visitar(escena);
    }

    const este = {
      ponerHora, ponerPista, focos: FOCOS, silla,
      sitios, azar, mirarDesde, grada, sol, plazaVista, cristales: [vidrioLejos, ...FONDOS.map((f) => f.vidrio)], suelos, cierre, debajo: plaza.debajo, farolas: plaza.farolas,
      // s: 1, o -1 si las parejas han cambiado de lado.
      ponerLado(s) { grada.rotation.y = s < 0 ? PI : 0; grada.updateMatrix(); grada.updateMatrixWorld(true); espejos.cristal.lado.value = s; este.s = s; }, s: 1,
      golpeMalla(e) { temblor.t = 0; toque.value.set(e.x * este.s, e.y, e.z * este.s); temblor.dir.set(0, 0, 0)[e.eje] = este.s * e.signo * (e.exterior ? -1 : 1) * min(0.3, 0.05 + 0.016 * e.fuerza); },
      mover(t, dt) {
        if (!calma) plaza.soplar(t);
        temblor.t += dt; empuje.value.copy(temblor.dir).multiplyScalar(temblor.t < 1.2 ? Math.exp(-5 * temblor.t) * cos(26 * temblor.t) : 0);
      },
    };
    return este;
  };
})((globalThis.Padel ??= {}));

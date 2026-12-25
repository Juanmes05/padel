// El club: cielo, luz, pista, pistas vecinas, plantas, edificios, mar y grada. Las texturas se dibujan aquí, sin descargar imágenes.
(function (P) {
  const { min, max, abs, sin, cos, floor, hypot, PI } = Math, mezcla = (a, b, t) => a + (b - a) * t, limitar = (v, a, b) => max(a, min(b, v));

  P.crearEntorno = function (THREE, { escena, render, V, mat, malla, caja, textura, calma, ligero }) {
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
    // Manchas grandes por encima, para que no se note la repetición.
    const variado = (m, fuerza = 0.35, escala = 0.09) => {
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = 'varying vec3 vMundo;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMundo = (modelMatrix * vec4(transformed, 1.)).xyz;');
        sh.fragmentShader = `varying vec3 vMundo; float az(vec2 p) { p = fract(p * vec2(.1031, .103)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
          float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(az(i), az(i + vec2(1, 0)), f.x), mix(az(i + vec2(0, 1)), az(i + 1.), f.x), f.y); }\n` + sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>\n { vec2 q = vMundo.xz * ${escala.toFixed(3)} + vMundo.y * .13; float n = rn(q) * .6 + rn(q * 3.7) * .4; diffuseColor.rgb *= 1. + ${fuerza.toFixed(2)} * (n - .5) * 2.; }`);
      };
      m.customProgramCacheKey = () => 'variado' + fuerza + '/' + escala; return m;
    };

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
    const SOL = V(-13, 15.5, 9.5), BRUMA = '#c3d3da';
    const cubo = new THREE.WebGLCubeRenderTarget(ligero ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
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
            c += vec3(1., .82, .58) * (pow(s, 6.) * .28 + pow(s, 60.) * .7) + vec3(1., .93, .8) * smoothstep(.9994, .9998, s) * 60.;
            if (y > .0) { // cúmulos bajos y algo de cirro
              vec2 q = v.xz / (y + .16); float n = fbm(q * 1.15 + 4.7), l = fbm(q * 1.15 + 4.7 + sol.xz * .16), m = smoothstep(.52, .74, n) * smoothstep(.015, .16, y);
              vec3 nube = mix(vec3(.62, .68, .76), vec3(1.25, 1.17, 1.05), clamp(.62 + (n - l) * 4.2, 0., 1.)); c = mix(c, nube, m * .9);
              float ci = smoothstep(.45, .85, fbm(vec2(q.x * .7 + q.y * .35, q.y * 2.6) + 11.)); c = mix(c, vec3(.95, .97, 1.), ci * .28 * smoothstep(.1, .4, y));
            } else c = mix(bruma * .95, vec3(.30, .29, .25), smoothstep(0., -.12, y)); // hacia abajo, el suelo: para los reflejos
            gl_FragColor = vec4(c, 1.);
          }` }));
      const aparte = new THREE.Scene(); aparte.add(cielo); const camCubo = new THREE.CubeCamera(1, 100, cubo); camCubo.update(render, aparte);
      escena.background = cubo.texture; const pm = new THREE.PMREMGenerator(render); escena.environment = pm.fromCubemap(cubo.texture).texture; escena.environmentIntensity = 0.62; pm.dispose();
    }
    escena.fog = new THREE.Fog(BRUMA, 45, 330);
    escena.add(new THREE.HemisphereLight('#cfe2f2', '#a08a6c', 0.55));
    const sol = new THREE.DirectionalLight('#ffe3bd', 3.7); sol.position.copy(SOL).multiplyScalar(1.7); sol.castShadow = true;
    sol.shadow.mapSize.setScalar(2048); Object.assign(sol.shadow.camera, { left: -17.5, right: 17.5, top: 14, bottom: -15, near: 1, far: 70 }); sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.025; escena.add(sol);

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

    // Alrededor, moqueta oscura; frente a las puertas sigue el azul, por donde se sale a buscar la bola.
    const moqueta = pintar(N, N, (x, y) => { const l = 0.9 + (en(fino, x, y) - 0.5) * 0.34 + (en(medio, x * 0.5, y) - 0.5) * 0.14; return [80 * l, 70 * l, 62 * l]; }, true), matMoqueta = variado(new THREE.MeshStandardMaterial({ map: moqueta, roughness: 1, envMapIntensity: 0.4 }), 0.1, 0.16);
    const liso = pintar(N, N, (x, y) => { const l = tono(x, y); return [AZUL[0] * l, AZUL[1] * l, AZUL[2] * l]; }, true), matLiso = puro(new THREE.MeshLambertMaterial({ map: liso }));
    const losa = pintar(N, N, (x, y) => {
      const c = N / 4, i = floor(x / c), j = floor(y / c), u = x % c, v = y % c, d = min(u, v, c - u, c - v), t = 0.93 + 0.1 * (((i * 7 + j * 13) % 5) / 5), n = (en(basto, x, y) - 0.5) * 0.24 + (en(fino, x, y) - 0.5) * 0.22, l = (t + n) * (d < 1.6 ? 0.62 : d < 3.5 ? 0.9 : 1); return [186 * l, 176 * l, 160 * l];
    }, true), matLosa = variado(new THREE.MeshStandardMaterial({ map: losa, roughness: 0.9, envMapIntensity: 0.5 }), 0.16, 0.22);
    const hierba = pintar(N, N, (x, y) => { const seco = limitar((en(medio, x, y) - 0.42) * 1.8, 0, 0.75), l = 0.62 + en(fino, x * 1.1, y * 1.1) * 0.5 + (en(fibra, y, x) - 0.5) * 0.7; return [mezcla(78, 150, seco) * l, mezcla(104, 138, seco) * l, mezcla(46, 84, seco) * l]; }, true), matHierba = variado(new THREE.MeshStandardMaterial({ map: hierba, roughness: 1, envMapIntensity: 0.4 }), 0.42, 0.07);
    hierba.anisotropy = losa.anisotropy = 8;
    plano(21.5, 27, matMoqueta, 0, -0.02, 0, 3); for (const sx of [1, -1]) plano(5.66, 7.8, matLiso, sx * 7.9, -0.012, 0, 5); plano(150, 110, matHierba, 0, -0.06, 10, 3.2); plano(90, 9, matLosa, 0, -0.03, -18, 2.4);
    const hormigon = pintar(N, N, (x, y) => { const l = 0.86 + (en(basto, x, y) - 0.5) * 0.3 + (en(fino, x, y) - 0.5) * 0.16; return [190 * l, 186 * l, 178 * l]; }, true), matHormigon = new THREE.MeshStandardMaterial({ map: hormigon, roughness: 0.92, envMapIntensity: 0.5 });
    for (const x of [-10.8, 10.8]) escena.add(caja(0.12, 0.12, 27, matHormigon, x, 0.01, 0));
    

    // ---- Cierre: cristal, malla, postes y puertas ---------------------------------------------------
    const rejilla = (n, grosor, color) => { const t = textura(64, 64, (g) => { g.strokeStyle = color; g.lineWidth = grosor; const p = 64 / n; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * p, 0); g.lineTo(i * p, 64); g.moveTo(0, i * p); g.lineTo(64, i * p); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const texMalla = rejilla(2, 4, '#171b1f'), PASO = 0.12, texRed = rejilla(2, 6, '#0a1f4a');
    // La malla cede donde le da la bola y se queda temblando: `toque` es el punto y `empuje` cuánto se hunde en cada instante.
    const toque = { value: V(0, -9, 0) }, empuje = { value: V(0, 0, 0) }, temblor = { t: 9, dir: V(0, 0, 0) };
    const matMalla = new THREE.MeshLambertMaterial({ map: texMalla, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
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
    const lona = mat('#e9e9e4', { roughness: 0.85 }), matRed = new THREE.MeshLambertMaterial({ map: texRed, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    cerrar(escena, false);
    // Puertas: dos huecos por lateral, uno a cada lado de la red, con la hoja abierta contra la malla por fuera.
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      const ini = 0.08, ancho = C.PUERTA - ini, medio = sz * (ini + ancho / 2), alto = C.PUERTA_ALTO, tela = (w, h, x, y, z) => { const m = panelMalla(w, h); m.position.set(x, y, z); m.rotation.y = PI / 2; escena.add(m); };
      tela(2 - C.PUERTA, 3, sx * 5, 1.5, sz * (1 + C.PUERTA / 2)); tela(ancho, 3 - alto, sx * 5, (3 + alto) / 2, medio);
      escena.add(caja(0.1, 0.12, 2, dorado, sx * 5, 3, sz), caja(0.06, 0.06, ancho, dorado, sx * 5, alto, medio)); for (const z of [ini, C.PUERTA]) escena.add(caja(0.06, alto, 0.06, dorado, sx * 5, alto / 2, sz * z));
      const hoja = sz * (C.PUERTA + ancho / 2 + 0.03), x = sx * 5.1; tela(ancho, alto - 0.1, x, alto / 2, hoja);
      for (const y of [0.06, alto / 2, alto - 0.03]) escena.add(caja(0.04, 0.04, ancho, dorado, x, y, hoja)); for (const d of [-1, 1]) escena.add(caja(0.04, alto - 0.06, 0.04, dorado, x, alto / 2, hoja + (d * ancho) / 2)); escena.add(caja(0.05, 0.16, 0.03, cromo, x + sx * 0.03, 1.05, hoja + sz * ancho * 0.42, false));
    }
    // Pistas vecinas, para que se vea que es un club.
    for (const x of [-20.5, 20.5]) { const g = new THREE.Group(); g.position.set(x, 0, -1); const p = malla(new THREE.PlaneGeometry(10, 20), matCesped, 0, 0, 0); p.rotation.x = -PI / 2; p.castShadow = false; g.add(p); cerrar(g, true); escena.add(g); plano(12.4, 22.6, matMoqueta, x, -0.025, -1, 3); }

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

    // ---- Mar, montes y edificios --------------------------------------------------------------------
    const olas = relieve(nube(N, 9, 5, 22), N, 7); olas.repeat.set(26, 9);
    const mar = malla(new THREE.PlaneGeometry(620, 170), new THREE.MeshStandardMaterial({ color: '#0f4358', roughness: 0.2, metalness: 0, envMapIntensity: 1.1, normalMap: olas, normalScale: new THREE.Vector2(0.55, 0.55) }), 0, -1.4, -128, false); mar.rotation.x = -PI / 2; escena.add(mar);
    // Perfil quebrado, con más bruma cuanto más lejos y hacia el pie.
    const sierra = (z, alto, semilla, cerca, lejos, rugoso) => {
      const n = 220, f = new THREE.BufferGeometry(), pos = [], col = [], tri = [], a = new THREE.Color(cerca), b = new THREE.Color(lejos), perfil = (x) => { let h = 0, k = 1, q = 0.011; for (let i = 0; i < 6; i++) { h += k * (1 - abs(sin(x * q + semilla * (i + 1.7) + sin(x * q * 0.63 + i) * 0.9))); k *= rugoso; q *= 2.13; } return h / 2.2; };
      for (let i = 0; i <= n; i++) { const x = -260 + (520 * i) / n, h = max(0, alto * perfil(x) * (0.4 + 0.6 * min(1, abs(x + 20) / 110)) - 2); for (const [y, t] of [[-3, 1], [h * 0.55, 0.45], [h, 0]]) { pos.push(x, y, z); const c = a.clone().lerp(b, t); col.push(c.r, c.g, c.b); } if (i < n) for (const k of [0, 1]) { const o = i * 3 + k; tri.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); } }
      f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); f.setIndex(tri); const m = new THREE.Mesh(f, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); montes.add(m);
    };
    const montes = new THREE.Group(); escena.add(montes); sierra(-215, 46, 0.7, '#9db4c4', '#c0d0d8', 0.42); sierra(-206, 32, 2.9, '#7f9cab', '#b4c7cf', 0.45); sierra(-198, 17, 5.1, '#66847f', '#a3b9b8', 0.5);

    // Fachadas pintadas con su revoco, manchas, ventanas con marco, reflejo y persianas.
    const fachada = (w, h, [r, v, b], postigo) => textura(Math.round(w * 64), Math.round(h * 64), (g, W, H) => {
      const d = g.createImageData(W, H); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const l = 0.95 + (en(basto, x * 0.7, y * 0.5) - 0.5) * 0.2 + (en(fino, x, y) - 0.5) * 0.08 - 0.14 * max(0, y / H - 0.86) / 0.14 * en(medio, x, y); d.data[i] = r * l; d.data[i + 1] = v * l; d.data[i + 2] = b * l; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
      const plantas = max(1, floor(h / 2.7)), huecos = max(1, floor(w / 1.9)), paso = W / huecos;
      for (let k = 0; k < plantas; k++) for (let i = 0; i < huecos; i++) {
        const an = 60, al = k === 0 && i % 3 === 1 ? 132 : 88, x = (i + 0.5) * paso - an / 2, y = H - (k * 2.7 + (al > 100 ? 2.12 : 2.2)) * 64; if (y < 6) continue;
        g.fillStyle = 'rgba(70,55,40,.16)'; for (const q of [0, an - 7]) { g.beginPath(); g.moveTo(x + q, y + al + 4); g.lineTo(x + q + 7, y + al + 4); g.lineTo(x + q + 4, y + al + 26 + azar() * 24); g.fill(); } // churretes
        g.fillStyle = '#efe9dc'; g.fillRect(x - 6, y - 6, an + 12, al + 12); g.fillStyle = 'rgba(40,30,25,.55)'; g.fillRect(x - 1, y - 1, an + 2, 7);
        const c = g.createLinearGradient(x, y, x + an * 0.6, y + al); c.addColorStop(0, '#22303a'); c.addColorStop(0.5, '#5b7788'); c.addColorStop(0.62, '#33454f'); c.addColorStop(1, '#1b262d'); g.fillStyle = c; g.fillRect(x, y + 4, an, al - 4);
        g.fillStyle = 'rgba(235,228,214,.55)'; if (azar() < 0.55) g.fillRect(x + 3, y + 8, 12 + azar() * 10, al - 12); g.strokeStyle = '#e8e2d6'; g.lineWidth = 4; g.strokeRect(x + 2, y + 5, an - 4, al - 7); g.beginPath(); g.moveTo(x + an / 2, y + 4); g.lineTo(x + an / 2, y + al); g.stroke();
        if (al < 100) { g.fillStyle = '#d9d2c4'; g.fillRect(x - 9, y + al, an + 18, 7); g.fillStyle = 'rgba(40,30,25,.4)'; g.fillRect(x - 9, y + al + 7, an + 18, 4); }
        for (const q of azar() < 0.8 ? [x - 34, x + an + 6] : []) { g.fillStyle = postigo; g.fillRect(q, y, 28, al); g.fillStyle = 'rgba(0,0,0,.28)'; for (let e = 5; e < al - 4; e += 5) g.fillRect(q + 4, y + e, 20, 2); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(q + 28, y + 2, 3, al); }
      }
    });
    const revoco = (c) => new THREE.MeshStandardMaterial({ map: hormigon, color: c, roughness: 0.95 }), tejas = pintar(256, 256, (x, y) => {
      const c = (x % 32) / 32, f = (y % 42) / 42, i = floor(x / 32), j = floor(y / 42), l = (0.42 + 0.62 * sin(c * PI)) * (f > 0.9 ? 0.5 : 0.82 + 0.25 * f) * (0.86 + 0.28 * en(fino, i * 37 + 5, j * 53 + 9)) * (0.9 + 0.2 * en(medio, x, y)); return [206 * l, 116 * l, 78 * l];
    }, true), matTeja = new THREE.MeshStandardMaterial({ map: tejas, roughness: 0.9 });
    // Tejado a cuatro aguas con las tejas en el sentido de la caída.
    const tejado = (x, y, z, w, d, h) => {
      const a = w / 2, b = d / 2, c = max(0, a - b), P0 = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]], A = [-c, h, 0], B = [c, h, 0], pos = [], uv = [];
      for (const [cara, u] of [[[P0[0], P0[1], B, A], 0], [[P0[2], P0[3], A, B], 0], [[P0[1], P0[2], B], 2], [[P0[3], P0[0], A], 2]]) for (const t of cara.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) for (const i of t) { const p = cara[i]; pos.push(...p); uv.push(p[u] / 1.7, (p[1] ? hypot(b, h) : 0) / 1.7); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); escena.add(malla(g, matTeja, x, y, z)); escena.add(caja(w, 0.14, d, matHormigon, x, y - 0.05, z));
    };
    const TONOS = [['#efe7d6', [240, 232, 216], '#4c6a58'], ['#e3bf93', [226, 192, 150], '#5a4030'], ['#e8cdb8', [233, 207, 186], '#36566b'], ['#f1ece2', [243, 238, 228], '#7b4a35']];
    const casa = (x, z, w, h, d, t) => {
      const [liso, rgb, postigo] = TONOS[t]; escena.add(caja(w, h, d, revoco(liso), x, h / 2, z)); const f = malla(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: fachada(w, h, rgb, postigo), roughness: 0.92 }), x, h / 2, z + d / 2 + 0.02); f.castShadow = false; escena.add(f); tejado(x, h + 0.08, z, w + 0.8, d + 0.8, 1.5);
      escena.add(caja(0.5, 1.1, 0.5, revoco(liso), x + w * 0.27, h + 1.35, z - 0.4)); if (h > 5.5) { escena.add(caja(w * 0.42, 0.12, 0.9, matHormigon, x, 2.75, z + d / 2 + 0.45)); for (let i = 0; i <= 14; i++) escena.add(caja(0.025, 0.85, 0.025, acero, x - w * 0.2 + (i / 14) * w * 0.4, 3.22, z + d / 2 + 0.87, false)); escena.add(caja(w * 0.41, 0.04, 0.04, acero, x, 3.66, z + d / 2 + 0.87, false)); }
    };
    casa(-21, -30, 8, 5.4, 6, 0); casa(-12.4, -33, 6.4, 8.1, 6, 1); casa(16.5, -31, 9, 5.4, 6, 3); casa(26.5, -29, 7, 8.1, 6, 2); casa(-31.5, -28, 8, 5.4, 6, 2); casa(37, -31, 8, 5.4, 6, 0); casa(-42, -30, 8, 8.1, 6, 3);
    escena.add(caja(110, 1.15, 0.35, revoco('#ece5d8'), 0, 0.55, -24)); escena.add(caja(110, 0.07, 0.46, matHormigon, 0, 1.16, -24));

    // ---- Plantas ------------------------------------------------------------------------------------
    // Hoja de palmera: un nervio con sus folíolos, recortada por transparencia.
    const palmaTex = (r, v, b) => textura(256, 1024, (g, w, h) => {
      const c = (l) => `rgb(${r * l},${v * l},${b * l})`; g.lineCap = 'round';
      for (let i = 0; i < 74; i++) for (const sx of [-1, 1]) { const t = i / 74, y = h * (0.97 - t * 0.93), l = 118 * Math.pow(sin(PI * min(0.985, 0.13 + t * 0.86)), 0.62), a = 0.5 + t * 0.62; g.strokeStyle = c(0.62 + azar() * 0.6); g.beginPath(); g.moveTo(w / 2, y); const x1 = w / 2 + sx * l * cos(a), y1 = y - l * sin(a); g.lineWidth = 7.5; g.quadraticCurveTo(w / 2 + sx * l * 0.5, y - l * 0.25 * a, x1, y1); g.stroke(); }
      g.strokeStyle = `rgb(${r * 1.3 + 30},${v * 1.2 + 20},${b * 1.1 + 14})`; g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.03); g.stroke();
    });
    const follaje = (tex, corte = 0.42) => new THREE.MeshStandardMaterial({ map: tex, alphaTest: corte, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.6 });
    const verde = follaje(palmaTex(72, 104, 44)), seca = follaje(palmaTex(142, 112, 66)), tronco = new THREE.MeshStandardMaterial({ map: pintar(128, 256, (x, y) => { const f = (y + 6 * sin((x / 128) * PI * 6)) % 21, l = (f < 4 ? 0.55 : 0.8 + 0.2 * (f / 21)) * (0.8 + 0.4 * en(fibra, x * 2, y)); return [142 * l, 116 * l, 90 * l]; }, true), roughness: 1 }); tronco.map.repeat.set(1, 4);
    const palma = new THREE.Group();
    {
      const curva = new THREE.QuadraticBezierCurve3(V(), V(0.1, 3.2, 0), V(0.6, 6.4, 0)), tubo = new THREE.TubeGeometry(curva, 14, 1, 10), p = tubo.attributes.position; // grueso en el pie, fino arriba
      for (let i = 0, k = V(); i < p.count; i++) { const t = tubo.attributes.uv.getX(i); curva.getPoint(t, k); const r = 0.14 + 0.13 * Math.pow(1 - t, 5) + 0.03 * t * t; p.setXYZ(i, k.x + (p.getX(i) - k.x) * r, k.y + (p.getY(i) - k.y) * r, k.z + (p.getZ(i) - k.z) * r); const u = tubo.attributes.uv; u.setXY(i, u.getY(i), t); } tubo.computeVertexNormals(); palma.add(malla(tubo, tronco));
      const hoja = (largo, sube, cae) => { const g = new THREE.PlaneGeometry(0.95, 1, 2, 9), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const t = q.getY(i) + 0.5, x = q.getX(i), a = sube - cae * t * 0.62; let y = 0, z = 0; for (let k = 0; k < 12; k++) { const e = sube - cae * ((k + 0.5) / 12) * t; y += (sin(e) * t) / 12; z += (cos(e) * t) / 12; } q.setXYZ(i, x * (0.75 + 0.35 * sin(PI * t)), y * largo - abs(x) * 0.42 * cos(a), z * largo + abs(x) * 0.42 * sin(a)); } g.computeVertexNormals(); return g; };
      for (const [n, largo, sube, cae, m] of [[9, 2.7, 1.25, 1.5, verde], [12, 3.1, 0.75, 1.75, verde], [11, 2.9, 0.15, 1.5, verde], [9, 2.1, -0.75, 0.75, seca]]) { const g = hoja(largo, sube, cae); for (let i = 0; i < n; i++) { const h = malla(g, m, 0.6, 6.4, 0); h.rotation.set((azar() - 0.5) * 0.2, ((i + azar() * 0.6) / n) * PI * 2, (azar() - 0.5) * 0.25, 'YXZ'); h.scale.setScalar(0.88 + azar() * 0.26); palma.add(h); } }
      palma.add(malla(new THREE.SphereGeometry(0.24, 10, 8), tronco, 0.58, 6.3, 0));
    }
    fundir(palma);
    const palmas = [[-12.6, -12.5, 1.1], [12.4, -14, 1.2], [-15.6, -21, 1.35], [15.5, -21, 1.15], [-13.4, 13, 1], [13, -4, 1.05], [-13, -5, 1.18], [27.5, -19, 1.3], [-28, -20, 1.2], [13.2, 6.5, 0.95]].map(([x, z, k]) => { const p = palma.clone(); p.position.set(x, -0.05, z); p.scale.setScalar(k); p.rotation.y = azar() * 6; escena.add(p); return p; });
    // Arbustos, setos y cipreses: un volumen irregular oscuro con una capa de hojas recortadas por encima.
    const hojas = (r, v, b, flor) => { const t = textura(512, 512, (g, w, h) => { for (let i = 0; i < 2600; i++) { const l = 0.45 + azar() * 0.8, f = flor && azar() < 0.2 && i > 1300; g.fillStyle = f ? `rgb(${flor.map((c) => c * (0.7 + azar() * 0.4)).join()})` : `rgb(${r * l},${v * l},${b * l})`; const x = azar() * w, y = azar() * h, a = azar() * PI; for (const [dx, dy] of [[0, 0], [w, 0], [0, h], [-w, 0], [0, -h]]) { g.beginPath(); g.ellipse(x + dx, y + dy, f ? 7 : 11, f ? 6 : 4.2, a, 0, PI * 2); g.fill(); } } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return follaje(t, 0.5); };
    const HOJA = { seto: hojas(66, 98, 46), cipres: hojas(44, 74, 42), adelfa: hojas(74, 106, 58, [226, 120, 150]) }, sombraHoja = mat('#1d2a16', { roughness: 1 });
    const mata = (x, y, z, a, h, d, m, caja3) => {
      const capa = (k, material, ruidoso) => { const g = caja3 ? new THREE.BoxGeometry(2, 2, 2, max(2, Math.ceil(a * 3)), 5, max(2, Math.ceil(d * 3))) : new THREE.SphereGeometry(1, 18, 14), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), q = 1 + ruidoso * (sin(X * 7.1 + x) * cos(Z * 6.3 + z) + 0.6 * sin(Y * 11 + X * 5 + z)); p.setXYZ(i, X * a * k * q, Y * h * k * (caja3 ? 1 : q), Z * d * k * q); } if (caja3) for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + p.getZ(i)) / 1.1, (p.getY(i) + p.getZ(i) * 0.3) / 1.1); else for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.round(max(2, a * 5)), u.getY(i) * max(1, h * 2.2)); g.computeVertexNormals(); escena.add(malla(g, material, x, y + h, z)); };
      capa(0.93, sombraHoja, 0.05); capa(1, m, 0.07); if (!ligero) capa(1.06, m, 0.1);
    };
    for (const [x, z, h] of [[-27, -23, 3.2], [-25, -23.2, 3.7], [21.6, -23, 3.4], [32, -23, 3.6], [-7.9, -22.6, 2.8], [9, -22.6, 3]]) mata(x, -0.1, z, 0.72, h, 0.72, HOJA.cipres);
    for (const x of [-14.6, 14.6]) for (const z of [-9, -3, 3]) mata(x, -0.05, z, 0.42, 0.55, 2.85, HOJA.seto, true);
    for (const [x, z, k] of [[-12.2, -9, 0.8], [12.1, -10.5, 0.9], [-12.4, 0.2, 0.7], [12.3, 1.2, 0.75], [-12.2, 7.5, 0.8], [12.2, 9, 0.8], [-9.2, -16.5, 0.9], [9.4, -17, 1], [-18, -23, 1], [13, -23, 0.9]]) mata(x, -0.1, z, k, k * 0.72, k, HOJA.adelfa);

    // ---- Grada ----------------------------------------------------------------------------------------
    const sitios = [], asiento = new THREE.MeshStandardMaterial({ color: '#24506f', roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      escena.add(caja(13, 0.5 * (i + 1), 1.1, matHormigon, 0, 0.25 * (i + 1), -12.6 - i * 1.1)); escena.add(caja(13, 0.03, 0.05, mat('#d6cba9'), 0, 0.5 * (i + 1) + 0.005, -12.07 - i * 1.1, false));
      for (let k = 0; k < 20; k++) { const x = -5.9 + (k + 0.5) * 0.59, y = 0.5 * (i + 1), z = -12.82 - i * 1.1; escena.add(caja(0.45, 0.05, 0.42, asiento, x, y + 0.41, z), caja(0.45, 0.34, 0.045, asiento, x, y + 0.63, z - 0.21), caja(0.06, 0.4, 0.06, acero, x, y + 0.2, z, false)); if (azar() < 0.8) sitios.push({ x: x + (azar() - 0.5) * 0.06, y, z: z + 0.04 }); }
    }
    escena.add(caja(13, 0.5, 0.03, mat('#14233f', { roughness: 0.9 }), 0, 0.25, -12.03, false)); // faldón azul marino al pie de la grada
    for (const sx of [-1, 1]) { for (const y of [0.55, 1]) { const b = caja(0.045, 0.045, 5, acero, sx * 6.55, y + 1.25, -14.25); b.rotation.x = Math.atan2(2, 4.4); escena.add(b); } for (let i = 0; i < 5; i++) escena.add(caja(0.045, 1.05, 0.045, acero, sx * 6.55, 0.75 + i * 0.44, -12.2 - i * 1.02)); }
    const cartel = textura(1024, 128, (g, w, h) => { g.fillStyle = '#a63f26'; g.fillRect(0, 0, w, h); const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, 'rgba(255,255,255,.12)'); d.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = d; g.fillRect(0, 0, w, h); g.fillStyle = '#f3ecdf'; g.font = '700 84px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Pista central', w / 2, h / 2 + 6); });
    escena.add(malla(new THREE.PlaneGeometry(8, 1), new THREE.MeshStandardMaterial({ map: cartel, roughness: 0.7 }), 0, 5, -17.22, false), caja(8.1, 1.1, 0.08, acero, 0, 5, -17.28)); for (const x of [-3.8, 3.8]) for (const z of [-17.35, -17.75]) escena.add(caja(0.09, 5.4, 0.09, acero, x, 2.7, z));

    // ---- Silla del juez --------------------------------------------------------------------------------
    // A la altura de la red y más allá de donde se corre a por las bolas que salen.
    const silla = { x: 10.05, y: 1.5, z: 0, giro: PI / 2 };
    {
      const blanco = mat('#eef1f2', { roughness: 0.45, metalness: 0.3 }), azulM = mat('#14233f', { roughness: 0.7 }), { x, y } = silla;
      for (const dz of [-0.3, 0.3]) { for (const [dx, a] of [[-0.32, 0.12], [0.34, -0.06]]) { const p = caja(0.05, y + 0.42, 0.05, blanco, x + dx, (y + 0.42) / 2, dz); p.rotation.z = -a; escena.add(p); } escena.add(caja(0.05, 0.05, 0.05, blanco, x + 0.24, y + 0.9, dz), caja(0.5, 0.04, 0.05, blanco, x, y + 0.66, dz)); }
      for (let i = 1; i < 5; i++) escena.add(caja(0.09, 0.035, 0.6, blanco, x - 0.44 + i * 0.03, i * 0.36, 0));
      escena.add(caja(0.52, 0.05, 0.62, azulM, x, y + 0.41, 0), caja(0.05, 0.55, 0.62, azulM, x + 0.26, y + 0.76, 0), caja(0.3, 0.04, 0.6, blanco, x - 0.42, y + 0.02, 0));
    }

    fundir(escena, [...palmas, mar, montes]);

    return {
      silla,
      sitios, azar, matMalla, sol,
      golpeMalla(e) { temblor.t = 0; toque.value.set(e.x, e.y, e.z); temblor.dir.set(0, 0, 0)[e.eje] = e.signo * (e.exterior ? -1 : 1) * min(0.3, 0.05 + 0.016 * e.fuerza); },
      mover(t, dt) {
        temblor.t += dt; empuje.value.copy(temblor.dir).multiplyScalar(temblor.t < 1.2 ? Math.exp(-5 * temblor.t) * cos(26 * temblor.t) : 0);
        if (calma) return; olas.offset.set(t * 0.006, t * 0.011); palmas.forEach((p, i) => { p.rotation.z = sin(t * 0.8 + i) * 0.014 + sin(t * 2.1 + i * 2) * 0.004; });
      },
    };
  };
})((globalThis.Padel ??= {}));

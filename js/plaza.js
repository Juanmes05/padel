// La Plaza de la Rosa de Montilla alrededor de la pista: suelo, escalinata, edificios, farolas, terrazas y árboles, a escala y sacados de fotos y del plano real.
// La pista mira a la ermita (-z). A la izquierda (-x) queda el Teatro Garnelo y a la derecha, cruzando la calle, la Tercia. Todo se dibuja aquí, sin descargar imágenes.
(function (P) {
  const { min, max, abs, sin, cos, floor, hypot, PI, atan2 } = Math, limitar = (v, a, b) => max(a, min(b, v)), suave = (t) => t * t * (3 - 2 * t);
  const SUELO = -0.03; // la plaza queda un dedo por debajo de la pista

  P.crearPlaza = function (THREE, { escena, render, V, mat, malla, caja, textura: lienzo, calma, ligero, potente, azar, pintar, en, ruido: { basto, medio, fino, fibra }, N, aMetros, acero, repetir, espejo }) {
    const PPM = ligero ? 48 : potente ? 220 : 150, NITIDO = ligero ? 4 : potente ? 16 : 6; // puntos por metro de las fachadas y nitidez de lo que se mira de lado
    const textura = (...r) => { const t = lienzo(...r); t.anisotropy = NITIDO; return t; };
    const materia = P.crearMateria(THREE, { render, nitido: potente ? 16 : 4 }), viento = { value: 0 };
    let semilla = 4321; const dado = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647); // grietas, manchas y tonos sueltos

    // ---- Grano y relieve ----------------------------------------------------------------------------
    // Un dibujo pequeño que se repite por toda la piedra, la cal y la teja, medido en metros del mundo: de cerca da el grano y sus sombras; de lejos se promedia y desaparece.
    // En rojo y verde lleva la inclinación; en azul, el grano de la cal, y en el alfa, las motas del granito.
    const detalle = (() => {
      const n = N * N, alto = Float32Array.from({ length: n }, (_, i) => fino[i] * 0.6 + medio[i] * 0.4), d = new Uint8Array(n * 4), motas = new Float32Array(n).fill(0.5), media = alto.reduce((a, b) => a + b, 0) / n;
      for (let k = 0; k < 9000; k++) { const x = floor(dado() * N), y = floor(dado() * N), v = dado() < 0.6 ? 0.12 : 0.92, r = dado() < 0.3 ? 2 : 1; for (let a = 0; a < r; a++) for (let b = 0; b < r; b++) motas[((y + b) % N) * N + ((x + a) % N)] = v; }
      const h = (x, y) => alto[((y + N) % N) * N + ((x + N) % N)], ocho = (v) => max(0, min(255, Math.round(v * 255)));
      for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { d[i * 4] = ocho(0.5 + (h(x - 1, y) - h(x + 1, y)) * 1.6); d[i * 4 + 1] = ocho(0.5 + (h(x, y - 1) - h(x, y + 1)) * 1.6); d[i * 4 + 2] = ocho(0.5 + (alto[i] - media) * 1.5); d[i * 4 + 3] = ocho(motas[i]); }
      const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = potente ? 8 : 2; t.needsUpdate = true; return { value: t };
    })();
    // Si el material trae su relieve (`normalMap`, hecho en materia.js), de ahí salen también la aspereza y la sombra de los rincones. `refleja`: cuánto devuelve la imagen del espejo del suelo.
    // cristales: 1 si lo oscuro brilla · lado: metros que ocupa · grano, motas: cuánto aclaran y oscurecen · relieve: cuánto se nota la luz · mancha y escala: cambios de tono grandes, para que no se note que se repite.
    const detallar = (m, { lado = 1.1, grano = 0.16, relieve = 0.4, motas = 0, mancha = 0, escala = 0.1, cristales = 0, refleja = 0 } = {}) => {
      const pbr = !!m.normalMap, brilla = refleja && !!espejo; m.userData.finura = [lado, grano, relieve, motas, mancha, escala, cristales, refleja].join();
      const cuanto = { value: new THREE.Vector4(grano, relieve, motas, 1 / lado) }, tonos = { value: new THREE.Vector3(mancha, escala, cristales) };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { detalle, cuanto, tonos }, brilla && { tEspejo: espejo.imagen, mEspejo: espejo.matriz, uEspejo: espejo.fuerza });
        sh.vertexShader = 'varying vec3 vMundo, vCara;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMundo = (modelMatrix * vec4(transformed, 1.)).xyz; vCara = mat3(modelMatrix) * objectNormal;');
        sh.fragmentShader = `${brilla ? 'uniform sampler2D tEspejo; uniform mat4 mEspejo; uniform float uEspejo;' : ''} uniform sampler2D detalle; uniform vec4 cuanto; uniform vec3 tonos; varying vec3 vMundo, vCara; float az(vec2 p) { p = fract(p * vec2(.1031, .103)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
          float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(az(i), az(i + vec2(1, 0)), f.x), mix(az(i + vec2(0, 1)), az(i + 1.), f.x), f.y); }\n` + sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
            ${pbr ? 'vec4 pk = texture2D(normalMap, vNormalMapUv);' : ''}
            vec3 cara = abs(vCara); bool tumbada = cara.y > .7 * length(vCara), deFrente = cara.x < cara.z; vec4 fin = texture2D(detalle, (tumbada ? vMundo.xz : vec2(deFrente ? vMundo.x : vMundo.z, vMundo.y)) * cuanto.w) - .5;
            float mate = smoothstep(.03, .13, dot(diffuseColor.rgb, vec3(.34))); // lo muy oscuro es cristal o hierro: sin grano
            float tono = 1. + 2. * (cuanto.x * fin.b + cuanto.z * fin.a); if (tonos.x > 0.) { vec2 q = vMundo.xz * tonos.y + vMundo.y * .13; tono *= 1. + tonos.x * (rn(q) * 1.2 + rn(q * 3.7) * .8 - 1.); } diffuseColor.rgb *= tono;`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n ' + (pbr ? 'roughnessFactor = clamp(pk.b + .3 * fin.b, .05, 1.);' : 'roughnessFactor = clamp(mix(roughnessFactor, mix(.16, roughnessFactor, mate), tonos.z) + .3 * fin.b, .05, 1.);'))
          .replace('#include <aomap_fragment>', pbr ? 'reflectedLight.indirectDiffuse *= pk.a; reflectedLight.indirectSpecular *= pk.a; reflectedLight.directDiffuse *= .45 + .55 * pk.a;' : '#include <aomap_fragment>')
          .replace('#include <normal_fragment_maps>', `${pbr ? 'vec3 mapN; mapN.xy = (pk.xy * 2. - 1.) * normalScale; mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);' : '#include <normal_fragment_maps>'}
            normal = normalize(normal + mat3(viewMatrix) * (2. * cuanto.y * mate * (fin.r * (tumbada || deFrente ? vec3(1, 0, 0) : vec3(0, 0, 1)) + fin.g * (tumbada ? vec3(0, 0, 1) : vec3(0, 1, 0)))));`);
        // La piedra pulida devuelve lo que tiene detrás: poco mirándola desde arriba y mucho de refilón, más borroso cuanto más áspera es.
        if (brilla) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          if (uEspejo > 0.) {
            vec4 e = mEspejo * vec4(vMundo, 1.); vec2 u = e.xy / e.w + (pk.xy - .5) * vec2(.09, .16); vec3 v = cameraPosition - vMundo; float lejos = length(v), roce = pow(1. - v.y / lejos, 5.), b = pk.b, a = (.004 + .05 * b * b) * (1. + .5 * fin.b), l = 1. + 3.4 * b;
            vec3 r = textureLod(tEspejo, u, l).rgb * .4 + textureLod(tEspejo, u + vec2(0., a), l).rgb * .3 + textureLod(tEspejo, u - vec2(0., a), l).rgb * .3;
            gl_FragColor.rgb = mix(gl_FragColor.rgb, r, min(.62, uEspejo * ${refleja.toFixed(2)} * pk.a * (.05 + .95 * roce) * smoothstep(.95, .3, b)));
          }`);
      };
      m.customProgramCacheKey = () => 'detalle' + pbr + (brilla ? refleja : ''); return m;
    };
    let otra = 99; const suerte = () => ((otra = (otra * 16807) % 2147483647) / 2147483647); // cómo es cada pieza y dónde cae cada hoja, sin mover lo que ya estaba

    let velas = 4021; const vela = () => ((velas = (velas * 16807) % 2147483647) / 2147483647); // qué ventanas están encendidas

    // ---- Pintar fachadas --------------------------------------------------------------------------
    // Un paño de w x h metros con su revoco y sus manchas. `f` pinta encima, en metros y con la altura hacia arriba.
    // Devuelve { map, normalMap }: el color y, a la mitad de tamaño, cómo es la superficie.
    const vanosDe = new Map(), conLuz = []; // qué ventanas tiene cada dibujo y, ya colocadas en su fachada, cuáles se encienden de noche
    const lamina = (w, h, [r, v, b], f, { ppm = PPM, sucio = 1, encima } = {}) => { const vanos = [], m = ligero ? null : materia.lienzo((w * ppm) / 2, (h * ppm) / 2); const map = textura(Math.round(w * ppm), Math.round(h * ppm), (g, W, H) => {
      g.m = m; g.vanos = vanos; m?.setTransform(ppm / 2, 0, 0, -ppm / 2, 0, m.canvas.height);
      const e = min(ppm, 44), A = Math.round(w * e), B = Math.round(h * e), c = document.createElement('canvas'); c.width = A; c.height = B; const q = c.getContext('2d'), d = q.createImageData(A, B), k = 64 / e; // las manchas son grandes: se pintan en pequeño y se estiran
      for (let y = 0, i = 0; y < B; y++) { const pie = max(0, 1 - (B - y) / e / 1.1); for (let x = 0; x < A; x++, i += 4) { const X = x * k, Y = y * k, l = 0.97 + ((en(basto, X * 0.6, Y * 0.45) - 0.5) * 0.19 + (en(medio, X * 0.7, Y * 0.7) - 0.5) * 0.07 - pie * 0.24 * en(medio, X, Y)) * sucio; d.data[i] = r * l; d.data[i + 1] = v * l; d.data[i + 2] = b * l; d.data[i + 3] = 255; } }
      q.putImageData(d, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); g.setTransform(ppm, 0, 0, -ppm, 0, H);
      for (let i = 0; i < (sucio * w * h) / 26; i++) { let x = dado() * w, y = h * (0.35 + 0.65 * dado()); const largo = 0.4 + dado() * 1.3; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 10; j++) g.lineTo((x += (dado() - 0.5) * 0.15), (y -= largo / 10)); g.lineWidth = 0.008; g.strokeStyle = `rgba(62,42,28,${0.18 + dado() * 0.26})`; g.stroke(); } // grietas
      f(g); g.setTransform(1, 0, 0, 1, 0, 0); encima?.(g, ppm, H);
    }); vanosDe.set(map, [w, vanos]); return { map, ...(m && { normalMap: materia.cocer(m, { ppm: ppm / 2, fuerza: 0.42, ladeo: 0.05, rincon: 0.8 }) }) }; };
    // Lo mismo en el segundo dibujo: altura y aspereza de 0 a 255 (128 es el paño de la pared) y, si hace falta, el número de la pieza.
    const talla = (g, alto, aspero, traza, pieza = 0) => { const { m } = g; if (!m) return; m.fillStyle = `rgb(${alto},${aspero},${pieza})`; traza(m); }, tallar = (g, alto, aspero, x, y, w, h, pieza) => talla(g, alto, aspero, (m) => m.fillRect(x, y, w, h), pieza);
    const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const arco = (g, x, y, w, h) => { const r = w / 2; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x - r, y + h - r); g.arc(x, y + h - r, r, PI, 0, true); g.lineTo(x + r, y); g.closePath(); }; // x: el centro
    const degradado = (g, x, y0, y1, w, a, b) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(x, min(y0, y1), w, abs(y1 - y0)); };
    const bajoCornisa = (g, y, w, alto = 0.7, f = 0.34) => degradado(g, 0, y, y - alto, w, `rgba(35,25,20,${f})`, 'rgba(35,25,20,0)');
    const churrete = (g, x, y, largo) => degradado(g, x - 0.05, y, y - largo, 0.1 + azar() * 0.08, 'rgba(60,45,35,.22)', 'rgba(60,45,35,0)');
    // Sillares a matajunta, cada uno con su tono, la junta hundida y el canto de arriba iluminado.
    const sillares = (g, x0, y0, W, H, alto, largo, fuerza = 0.16) => { for (let y = y0, k = 0; y < y0 + H - 0.03; y += alto, k++) { const h = min(alto, y0 + H - y); for (let x = x0 - ((k % 2) * largo) / 2; x < x0 + W; x += largo) { const a = max(x, x0), w = min(x + largo, x0 + W) - a, t = dado() - 0.5; if (w < 0.02) continue; rect(g, t > 0 ? `rgba(255,244,222,${t * 2 * fuerza})` : `rgba(78,52,30,${-t * 2 * fuerza})`, a, y, w, h); tallar(g, 128 + t * 12, 214 + t * 40, a, y, w, h, 20 + floor(abs(t) * 400)); tallar(g, 100, 246, a, y, w, 0.02); tallar(g, 100, 246, a, y, 0.02, h); rect(g, 'rgba(58,40,26,.42)', a, y, w, 0.016); rect(g, 'rgba(58,40,26,.36)', a, y, 0.014, h); rect(g, 'rgba(255,250,236,.3)', a + 0.014, y + h - 0.014, w - 0.014, 0.014); } } };
    const ladrillos = (g, x0, y0, W, H) => { rect(g, 'rgba(84,58,28,.38)', x0, y0, W, H); tallar(g, 112, 246, x0, y0, W, H); for (let y = y0, k = 0; y < y0 + H; y += 0.072, k++) for (let x = x0 - (k % 2) * 0.135; x < x0 + W; x += 0.27) { const t = dado(); g.fillStyle = `rgb(${148 + t * 40},${110 + t * 34},${48 + t * 22})`; const a = max(x, x0); g.fillRect(a, y, min(x + 0.258, x0 + W) - a, 0.06); tallar(g, 126 + t * 10, 196 + t * 36, a, y, min(x + 0.258, x0 + W) - a, 0.06, 30 + floor(t * 200)); g.fillStyle = 'rgba(255,226,160,.2)'; g.fillRect(a, y + 0.05, min(x + 0.258, x0 + W) - a, 0.01); } };
    // Un hueco con su marco y sus molduras, el hundido en sombra, cada cristal con su reflejo, visillos o persiana, y el alféizar.
    function hueco(g, x, y, w, h, { redondo = false, marco = '#e9e0d0', grueso = 0.1, dentro = '#1d262c', claro = '#4b6270', persiana = 0, tono = '#5a3d2b', cruz = 2, filas = 3, palillo = '#2a2521' } = {}) {
      if (!redondo && persiana < 0.8 && w > 0.7) g.vanos?.push([x, y, w, h * (1 - persiana)]);
      const x0 = x - w / 2, forma = (e, q = g) => (redondo ? arco(q, x, y, w + e * 2, h + e) : (q.beginPath(), q.rect(x0 - e, y - e, w + e * 2, h + e * 2))), linea = (e, c, l = 0.014) => { forma(e); g.lineWidth = l; g.strokeStyle = c; g.stroke(); };
      const hunde = (alto, aspero, e) => talla(g, alto, aspero, (m) => { forma(e, m); m.fill(); }); if (grueso) { hunde(150, 206, grueso); hunde(141, 206, grueso * 0.42); } hunde(70, 24, 0);
      if (grueso) { forma(grueso + 0.03); g.fillStyle = 'rgba(50,32,20,.26)'; g.fill(); forma(grueso); g.fillStyle = marco; g.fill(); if (grueso > 0.045) { linea(grueso - 0.012, 'rgba(255,255,255,.34)'); linea(grueso * 0.42, 'rgba(48,30,20,.32)', 0.012); linea(grueso * 0.42 - 0.012, 'rgba(255,255,255,.22)', 0.01); } }
      g.save(); forma(0); g.clip(); const q = g.createLinearGradient(x0, y + h, x + w / 2, y); q.addColorStop(0, dentro); q.addColorStop(0.45, claro); q.addColorStop(0.56, dentro); q.addColorStop(1, dentro); g.fillStyle = q; g.fillRect(x0, y, w, h);
      const pw = w / cruz, ph = h / filas, visillo = persiana < 0.9 && h > 1 && h < 2.2 && dado() < 0.55;
      if (visillo) for (const s of [0, 1]) { const a = w * (0.2 + dado() * 0.16), b = s ? x0 + w - a : x0; rect(g, 'rgba(226,218,200,.5)', b, y, a, h); for (let i = 0; i < a; i += 0.045) rect(g, 'rgba(60,52,44,.22)', b + i, y, 0.014, h); }
      for (let i = 0; i < cruz; i++) for (let j = 0; j < filas; j++) { const t = dado(), a = x0 + i * pw, b = y + j * ph; if (!redondo || b + ph < y + h - w / 2) tallar(g, 70, 20 + t * 14, a, b, pw, ph, 30 + floor(t * 220)); rect(g, t > 0.5 ? `rgba(190,214,226,${(t - 0.5) * 0.24})` : `rgba(4,8,12,${(0.5 - t) * 0.5})`, a, b, pw, ph); if (t > 0.72) { g.fillStyle = 'rgba(214,232,240,.13)'; g.beginPath(); g.moveTo(a + pw * 0.15, b + ph); g.lineTo(a + pw * 0.45, b + ph); g.lineTo(a + pw * 0.3, b); g.lineTo(a, b); g.fill(); } }
      for (let i = 0; i <= cruz; i++) { const a = x0 + pw * i; if (!redondo) tallar(g, 92, 130, a - 0.03, y, 0.06, h); rect(g, palillo, a - 0.03, y, 0.06, h); rect(g, 'rgba(255,255,255,.17)', a - 0.03, y, 0.012, h); } for (let i = 0; i <= filas; i++) { const b = y + ph * i; if (!redondo) tallar(g, 92, 130, x0, b - 0.025, w, 0.05); rect(g, palillo, x0, b - 0.025, w, 0.05); rect(g, 'rgba(255,255,255,.17)', x0, b + 0.014, w, 0.011); }
      if (persiana) { const a = h * persiana, b = y + h - a; rect(g, tono, x0, b, w, a); if (!redondo) { tallar(g, 86, 168, x0, b, w, a); for (let e = 0; e < a; e += 0.052) tallar(g, 98, 158, x0, b + e + 0.018, w, 0.03); } for (let e = 0; e < a; e += 0.052) { rect(g, 'rgba(0,0,0,.4)', x0, b + e, w, 0.014); rect(g, 'rgba(255,232,205,.13)', x0, b + e + 0.034, w, 0.012); } rect(g, 'rgba(0,0,0,.3)', x0, b, w, 0.05); rect(g, 'rgba(255,240,220,.2)', x0, b + 0.044, w, 0.01); }
      degradado(g, x0, y + h, y + h - 0.32, w, 'rgba(10,8,6,.68)', 'rgba(10,8,6,0)'); g.fillStyle = 'rgba(10,8,6,.34)'; g.fillRect(x0, y, 0.08, h); g.restore();
      if (!redondo && grueso && grueso < 0.2 && y > 0.4) { const a = x0 - grueso - 0.05, l = w + grueso * 2 + 0.1; degradado(g, a, y - grueso - 0.07, y - grueso - 0.24, l, 'rgba(45,30,20,.36)', 'rgba(45,30,20,0)'); tallar(g, 176, 200, a, y - grueso - 0.07, l, 0.08); rect(g, marco, a, y - grueso - 0.07, l, 0.08); rect(g, 'rgba(255,255,255,.36)', a, y - grueso - 0.004, l, 0.014); rect(g, 'rgba(48,30,20,.34)', a, y - grueso - 0.07, l, 0.014); }
    }
    // Guirnaldas y tarjas de escayola del teatro.
    const adorno = (g, x, y, k, c = '#d9bf92') => {
      const capa = (dx, dy, color, t) => { g.fillStyle = color; if (g.m) g.m.fillStyle = t === 1 ? 'rgb(158,204,0)' : t < 1 ? 'rgb(172,196,0)' : 'rgb(116,226,0)'; const o = (a, b, r, s, giro = 0) => { for (const q of g.m ? [g, g.m] : [g]) { q.beginPath(); q.ellipse(x + a * k + dx, y + b * k + dy, r * k * t, s * k * t, giro, 0, PI * 2); q.fill(); } };
        for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) { const u = i / 7, a = s * (0.11 + 0.33 * u), b = 0.06 + 0.08 * u - 0.56 * u * (1 - u), r = 0.052 * (0.75 + sin(u * PI) * 0.45); o(a, b + 0.03, r, r * 0.5, s * (0.9 - u * 0.5)); o(a, b - 0.03, r, r * 0.5, s * (-0.9 + u * 1.5)); } o(s * 0.47, 0.15, 0.045, 0.045); o(s * 0.48, 0.04, 0.02, 0.07); o(s * 0.45, -0.05, 0.016, 0.05, s * 0.3); } o(0, 0.06, 0.1, 0.12); for (const a of [-0.05, 0, 0.05]) o(a, -0.1 - (a ? 0 : 0.04), 0.022, 0.06, -a * 6); };
      capa(0.012, -0.018, 'rgba(66,42,24,.5)', 1.1); capa(0, 0, c, 1); capa(-0.005, 0.009, 'rgba(255,248,230,.34)', 0.62); g.strokeStyle = 'rgba(66,42,24,.45)'; g.lineWidth = 0.012; g.beginPath(); g.ellipse(x, y + 0.06 * k, 0.062 * k, 0.08 * k, 0, 0, PI * 2); g.stroke();
    };

    // ---- Materiales ----------------------------------------------------------------------------------
    const grano = pintar(256, 256, (x, y) => { const l = 0.9 + (en(basto, x * 2, y * 2) - 0.5) * 0.22 + (en(fino, x, y) - 0.5) * 0.16; return [250 * l, 248 * l, 244 * l]; }, true);
    const piedras = new Map(), piedra = (c) => { if (!piedras.has(c)) piedras.set(c, detallar(new THREE.MeshStandardMaterial({ map: grano, color: c, roughness: 0.92, envMapIntensity: 0.55 }))); return piedras.get(c); };
    const hierro = new THREE.MeshStandardMaterial({ color: '#15181b', metalness: 0.4, roughness: 0.5 }), encalado = '#efeae0';
    // Teja árabe: canales hundidas y, encima, las cobijas, montadas unas sobre otras de abajo arriba.
    const masaTeja = ligero ? null : materia.lienzo(512, 512, 90), tejas = textura(ligero ? 512 : 1024, ligero ? 512 : 1024, (g, W) => {
      masaTeja?.scale(64, 512 / 6);
      g.scale(W / 8, W / 6); g.fillStyle = '#3a2a20'; g.fillRect(0, 0, 8, 6); const teja = (x, y, w, hueca) => { const t = 0.72 + dado() * 0.42, c = (l) => `rgb(${190 * t * l},${146 * t * l},${110 * t * l})`, q = g.createLinearGradient(x, 0, x + w, 0); for (const [d, l] of hueca ? [[0, 0.34], [0.5, 0.66], [1, 0.4]] : [[0, 0.5], [0.3, 1.02], [0.55, 1.06], [1, 0.46]]) q.addColorStop(d, c(l)); g.fillStyle = q; for (const k of masaTeja ? [g, masaTeja] : [g]) { if (k !== g) { const s = k.createLinearGradient(x, 0, x + w, 0); for (const [d, l] of hueca ? [[0, 104], [0.5, 62], [1, 104]] : [[0, 104], [0.16, 158], [0.5, 206], [0.84, 158], [1, 104]]) s.addColorStop(d, `rgb(${l},${206 + t * 20},${30 + floor(t * 80)})`); k.fillStyle = s; } k.beginPath(); k.moveTo(x, y - 0.1); k.lineTo(x + w, y - 0.1); k.lineTo(x + w, y + 0.94); k.quadraticCurveTo(x + w / 2, y + (hueca ? 0.86 : 1.13), x, y + 0.94); k.fill(); } g.strokeStyle = hueca ? 'rgba(20,12,8,.5)' : 'rgba(255,226,196,.34)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(x, y + 0.92); g.quadraticCurveTo(x + w / 2, y + (hueca ? 0.84 : 1.11), x + w, y + 0.92); g.stroke(); };
      for (let j = 6; j >= -1; j--) { semilla = 900 + ((j + 6) % 6) * 77; for (let i = 0; i < 8; i++) teja(i, j, 1, true); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(16,10,6,.4)'; g.beginPath(); g.ellipse(i + 0.52, j + 1.05, 0.36, 0.13, 0, 0, 7); g.fill(); teja(i + 0.17, j, 0.66, false); } }
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${dado() < 0.5 ? '214,206,168' : '58,50,40'},${0.1 + dado() * 0.16})`; g.beginPath(); g.ellipse(dado() * 8, dado() * 6, 0.05 + dado() * 0.16, 0.04 + dado() * 0.1, 0, 0, 7); g.fill(); } // líquenes
    }); tejas.wrapS = tejas.wrapT = THREE.RepeatWrapping; const matTeja = detallar(new THREE.MeshStandardMaterial({ map: tejas, roughness: 0.95, ...(masaTeja && { normalMap: materia.cocer(masaTeja, { ppm: 300, alto: 0.09, fuerza: 0.8, ladeo: 0.08, repite: true }) }) }), { relieve: 0.3 });
    const calada = (dibuja, w = 128, h = 128) => { const t = textura(w, h, dibuja); t.wrapS = t.wrapT = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.16, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3, alphaToCoverage: true }); };
    const matReja = calada((g, w, h) => { g.scale(w / 128, h / 128); w = h = 128; g.strokeStyle = '#17191b'; g.lineWidth = 6; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo((i + 0.5) * w / 4, 0); g.lineTo((i + 0.5) * w / 4, h); g.stroke(); } g.lineWidth = 9; g.beginPath(); g.moveTo(0, 5); g.lineTo(w, 5); g.moveTo(0, h - 5); g.lineTo(w, h - 5); g.stroke(); g.lineWidth = 4; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc((i + 0.5) * w / 4, h * 0.72, 9, 0, PI * 2); g.stroke(); } g.strokeStyle = '#4a4f54'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo((i + 0.5) * w / 4 - 1.6, 8); g.lineTo((i + 0.5) * w / 4 - 1.6, h - 8); g.stroke(); } }, 512, 512);

    // ---- Piezas ----------------------------------------------------------------------------------------
    // Una fachada va de `a` a `b` (de izquierda a derecha para quien la mira). Devuelve su grupo: x a lo largo, y hacia arriba, z hacia la plaza.
    function frente(a, b, h, mapa, { fondo = 7, y = 0, color = encalado, sombra = false } = {}) {
      const L = hypot(b[0] - a[0], b[1] - a[1]), g = new THREE.Group(); g.position.set(a[0], y, a[1]); g.rotation.y = atan2(-(b[1] - a[1]), b[0] - a[0]); g.L = L;
      const p = malla(new THREE.PlaneGeometry(L, h), detallar(new THREE.MeshStandardMaterial({ ...mapa, roughness: 0.93, envMapIntensity: 0.75 }), { cristales: 1 }), L / 2, h / 2, 0.02, false); g.add(p, caja(L, h, fondo, piedra(color), L / 2, h / 2, -fondo / 2, sombra)); escena.add(g); const [ancho, vanos] = vanosDe.get(mapa.map) || [1, []]; for (const [X, Y, w, H] of vanos) if (vela() < (Y < 1 ? 0.75 : 0.5)) conLuz.push([g, (X * L) / ancho, Y + H / 2, (w * L) / ancho, H]); return g;
    }
    const bloque = (g, w, h, d, m, x, y, z) => { const o = caja(w, h, d, typeof m === 'string' ? piedra(m) : m, x, y + h / 2, z, false); g.add(o); return o; }; // `y`: por abajo
    // Tejado a dos aguas con la cumbrera a lo largo de la fachada.
    function tejado(g, x0, x1, y, fondo, alto, vuelo = 0.45) {
      const m = fondo / 2, pos = [], uv = [], cae = hypot(m + vuelo, alto), q = (a, b, c, d) => { for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [d, 0, 1]]) { pos.push(...p); uv.push((u * (x1 - x0)) / 1.7, (v * cae) / 1.7); } };
      q([x0, y, vuelo], [x1, y, vuelo], [x1, y + alto, -m], [x0, y + alto, -m]); q([x1, y, -fondo - vuelo], [x0, y, -fondo - vuelo], [x0, y + alto, -m], [x1, y + alto, -m]);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals(); g.add(malla(geo, matTeja, 0, 0, 0, false));
      for (const x of [x0 + 0.05, x1 - 0.05]) { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(fondo, 0); s.lineTo(m, alto * 0.94); const t = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }); t.rotateY(PI / 2); g.add(malla(t, piedra(encalado), x, y, 0, false)); }
      bloque(g, x1 - x0, 0.1, vuelo + 0.1, '#8d6a4c', (x0 + x1) / 2, y - 0.1, vuelo / 2);
    }
    const tiestos = []; // [fachada, x, y, z]: los que cuelgan de las barandas
    function balcon(g, x, y, w, vuelo = 0.65, alto = 0.95) {
      if (suerte() < 0.6) for (let i = 0, n = Math.round(w * (0.7 + suerte() * 1.3)); i < n; i++) tiestos.push([g, x + ((i + 0.3 + suerte() * 0.4) / n - 0.5) * (w - 0.2), y + alto - 0.17, vuelo + 0.09]);
      bloque(g, w, 0.14, vuelo, '#b9ad98', x, y - 0.14, vuelo / 2); const p = new THREE.PlaneGeometry(1, alto), pon = (l, X, Z, giro) => { const o = malla(p.clone(), matReja, X, y + alto / 2, Z, false), u = o.geometry.attributes.uv; o.scale.x = l; o.rotation.y = giro; for (let i = 0; i < u.count; i++) u.setX(i, (u.getX(i) * l) / 0.52); g.add(o); };
      pon(w, x, vuelo, 0); for (const s of [-1, 1]) pon(vuelo, x + (s * w) / 2, vuelo / 2, PI / 2); bloque(g, w + 0.05, 0.045, 0.05, hierro, x, y + alto - 0.02, vuelo);
    }
    const fronton = (g, w, h, d, m, x, y, z) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.add(malla(e, typeof m === 'string' ? piedra(m) : m, x, y, z, false)); };
    const poste = (g, r0, r1, h, m, x, y, z, n = 12) => { const o = malla(new THREE.CylinderGeometry(r1, r0, h, n), typeof m === 'string' ? piedra(m) : m, x, y + h / 2, z); g.add(o); return o; };
    const farolillos = [], farolillo = (g, x, y, z) => { farolillos.push([g, x, y, z + 0.7]); bloque(g, 0.05, 0.05, 0.5, hierro, x, y, z + 0.25); linterna(g, x, y - 0.02, z + 0.5, 0.75); };

    // ---- Suelo -------------------------------------------------------------------------------------------
    // La plaza es una plataforma que acaba redonda y baja a la calle en escalones; la calle sube hasta ponerse a su altura junto a la ermita.
    const calle = (x, z) => SUELO - 0.02 - 0.62 * suave(limitar((z + 14) / 36, 0, 1));
    const curva = new THREE.CatmullRomCurve3([[12.4, 14], [12.35, 20], [11.2, 25], [8.6, 27.8], [5.4, 28.9], [2, 28.6], [-1.2, 26.9], [-5, 24.6], [-9.5, 23.2]].map(([x, z]) => V(x, 0, z)), false, 'centripetal').getPoints(64);
    const contorno = (e) => { const pts = curva.map((p, i) => { const a = curva[max(0, i - 1)], b = curva[min(64, i + 1)], l = hypot(b.x - a.x, b.z - a.z); return [p.x + ((b.z - a.z) / l) * e, p.z - ((b.x - a.x) / l) * e]; }); return [[-24, -34], [12.4 + e, -34], ...pts, [-24, 23.2 + e]]; };
    const LOSA = 9.6, losas = (puntos, y, alto, arriba, canto) => { const s = new THREE.Shape(puntos.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(s, { depth: alto, bevelEnabled: false }); g.rotateX(-PI / 2); g.translate(0, y - alto, 0); const o = new THREE.Mesh(g, [arriba, canto]); o.receiveShadow = true; const p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < p.count; i++) if (abs(n.getY(i)) > 0.5) u.setXY(i, p.getX(i) / LOSA, p.getZ(i) / LOSA); else u.setXY(i, (p.getX(i) + p.getZ(i)) / 3, p.getY(i) / 3); return o; };
    // Tono irregular que se echa por encima de un dibujo, sin costura.
    const nublado = (() => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), d = g.createImageData(N, N); for (let i = 0; i < N * N; i++) { const v = 128 + ((basto[i] - 0.5) * 0.75 + (medio[i] - 0.5) * 0.5) * 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); return c; })();
    // Devuelve { map, normalMap }, como las fachadas.
    const suelo = (lado, puntos, dibuja, veces = 2, { alto = 0.02, ...o } = {}) => { const n = puntos / 2, m = materia.lienzo(n, n, 90, 240); m.scale(n / lado, n / lado); const t = textura(puntos, puntos, (g, W) => { g.m = m; g.save(); g.scale(W / lado, W / lado); dibuja(g); g.restore(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.75; for (let i = 0; i < veces; i++) for (let j = 0; j < veces; j++) g.drawImage(nublado, (i * W) / veces, (j * W) / veces, W / veces, W / veces); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return { map: t, normalMap: materia.cocer(m, { ppm: n / lado, alto, repite: true, ...o }) }; };
    const redonda = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); };
    // Losas grises, colocadas a matajunta: cada una con su tono, sus vetas, el canto biselado y la junta hundida.
    const enlosado = suelo(LOSA, ligero ? 1024 : potente ? 4096 : 2048, (g) => {
      for (let f = 0; f < 16; f++) for (let i = 0; i < 8; i++) {
        const y = f * 0.6, t = 0.93 + 0.13 * dado(), c = (dado() - 0.5) * 9, vetas = Array.from({ length: 2 }, () => [dado() * 1.2, dado() * 0.6, (dado() - 0.5) * 0.9, (dado() - 0.5) * 0.3, dado()]), pulida = suerte(), pieza = 20 + floor(suerte() * 230), masa = [146 + suerte() * 16, pulida < 0.7 ? 74 + pulida * 60 : 128 + pulida * 40]; // unas losas están más gastadas y brillan más que otras
        for (const x of (f % 2) && i === 7 ? [9, -0.6] : [i * 1.2 + (f % 2) * 0.6]) {
          tallar(g, 84, 238, x, y, 1.2, 0.6); talla(g, ...masa, (m) => redonda(m, x + 0.007, y + 0.007, 1.186, 0.586, 0.016), pieza); g.fillStyle = '#5b595b'; g.fillRect(x, y, 1.2, 0.6); g.fillStyle = `rgb(${142 * t + c},${139 * t},${138 * t - c})`; redonda(g, x + 0.005, y + 0.005, 1.19, 0.59, 0.012);
          g.save(); g.beginPath(); g.rect(x + 0.01, y + 0.01, 1.18, 0.58); g.clip(); for (const [a, b, u, v, l] of vetas) { g.strokeStyle = l > 0.5 ? 'rgba(214,212,214,.07)' : 'rgba(64,60,66,.1)'; g.lineWidth = 0.008 + l * 0.02; g.beginPath(); g.moveTo(x + a, y + b); g.bezierCurveTo(x + a + u * 0.3, y + b + v, x + a + u * 0.7, y + b - v, x + a + u, y + b + v * 0.5); g.stroke(); } g.restore();
          g.fillStyle = 'rgba(255,255,255,.17)'; g.fillRect(x + 0.012, y + 0.006, 1.176, 0.009); g.fillRect(x + 0.006, y + 0.012, 0.009, 0.576); g.fillStyle = 'rgba(20,18,24,.24)'; g.fillRect(x + 0.012, y + 0.585, 1.176, 0.009); g.fillRect(x + 1.185, y + 0.012, 0.009, 0.576);
        }
      }
      for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(38,36,40,${0.12 + dado() * 0.2})`; g.beginPath(); g.ellipse(dado() * LOSA, dado() * LOSA, 0.01 + dado() * 0.012, 0.009 + dado() * 0.01, 0, 0, 7); g.fill(); }
    }, 2, { ladeo: 0.02 });
    const marmol = suelo(2.4, ligero ? 256 : potente ? 1024 : 768, (g) => {
      for (const y of [0, 1.2]) { const t = 0.95 + dado() * 0.06; tallar(g, 148, 92 + suerte() * 26, 0, y, 2.4, 1.2, 40 + floor(suerte() * 200)); tallar(g, 88, 236, 0, y, 2.4, 0.016); g.fillStyle = `rgb(${230 * t},${219 * t},${198 * t})`; g.fillRect(0, y, 2.4, 1.2); for (let i = 0; i < 9; i++) { const a = dado() * 2.4, b = y + 0.1 + dado(); g.strokeStyle = `rgba(120,96,70,${0.08 + dado() * 0.14})`; g.lineWidth = 0.004 + dado() * 0.01; g.beginPath(); g.moveTo(a, b); g.bezierCurveTo(a + 0.2, b + 0.1, a + 0.3, b - 0.12, a + 0.5, b + 0.04); g.stroke(); } g.fillStyle = 'rgba(66,52,40,.6)'; g.fillRect(0, y, 2.4, 0.012); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, y + 0.012, 2.4, 0.01); }
    }, 1, { ladeo: 0.02 });
    const matLosa = detallar(new THREE.MeshStandardMaterial({ ...enlosado, roughness: 0.62, envMapIntensity: 0.75 }), { lado: 1.3, grano: 0.1, relieve: 0.1, motas: 0.17, mancha: 0.13, escala: 0.2, refleja: 1 }), matMarmol = detallar(new THREE.MeshStandardMaterial({ ...marmol, color: '#e9e4da', roughness: 0.7, envMapIntensity: 0.6 }), { grano: 0.1, relieve: 0.1, motas: 0.05, refleja: 0.8 }), matPeldano = detallar(new THREE.MeshStandardMaterial({ ...marmol, color: '#d0c7ba', roughness: 0.85 }), { relieve: 0.2 });
    // `fundir` une mallas de un solo material: cada losa va con el suyo arriba y en el canto.
    const suelta = (o) => { const g = o.geometry.toNonIndexed ? (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry) : o.geometry; for (const gr of g.groups) { const t = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]]) t.setAttribute(n, new THREE.BufferAttribute(g.attributes[n].array.slice(gr.start * k, (gr.start + gr.count) * k), k)); const m = new THREE.Mesh(t, o.material[gr.materialIndex]); m.receiveShadow = true; escena.add(m); } };
    suelta(losas(contorno(0), SUELO, 0.9, matLosa, matPeldano)); for (let i = 1; i <= 3; i++) suelta(losas(contorno(0.4 * i), SUELO - 0.16 * i, 0.7, matPeldano, matPeldano));
    // Bandas claras: el bordillo, las que cruzan y las que salen en abanico de la parte redonda.
    const banda = (x0, z0, x1, z1, ancho = 0.42, y = 0.004) => { const l = hypot(x1 - x0, z1 - z0), g = new THREE.PlaneGeometry(ancho, l), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * ancho) / 2.4, (u.getY(i) * l) / 2.4); g.rotateX(-PI / 2); const o = malla(g, matMarmol, (x0 + x1) / 2, SUELO + y, (z0 + z1) / 2, false); o.rotation.y = atan2(x1 - x0, z1 - z0); o.receiveShadow = true; escena.add(o); };
    for (let z = -23; z <= 13; z += 4) banda(-17.6, z, 12.2, z); const FOCO = [3.6, 17.4]; for (const [x, z] of [[-17, 14.6], [-8.6, 22.8], [1.2, 28.2], [9, 27.2], [12.1, 20.6], [12.2, 13.4]]) banda(...FOCO, x, z, 0.5, 0.007);
    for (let i = 0; i < 64; i += 2) banda(curva[i].x - 0.18, curva[i].z - (i > 24 ? 0.16 : 0), curva[i + 2].x - 0.18, curva[i + 2].z - (i > 24 ? 0.16 : 0), 0.5, 0.009); banda(12.2, -34, 12.2, 14, 0.5, 0.009);
    // Adoquín de la calle.
    const adoquin = suelo(6.2, ligero ? 1024 : potente ? 3072 : 2048, (g) => {
      const A = 6.2 / 24, B = 6.2 / 48; g.fillStyle = '#403e41'; g.fillRect(0, 0, 6.2, 6.2);
      for (let f = 0; f < 48; f++) for (let i = 0; i < 24; i++) { const t = 0.76 + dado() * 0.36, c = (dado() - 0.5) * 12, y = f * B, sx = (dado() - 0.5) * 0.008, pieza = 20 + floor(suerte() * 230), sube = 118 + suerte() * 26, gasta = 96 + suerte() * 74; for (const x of (f % 2) && i === 23 ? [i * A + A / 2, -A / 2] : [i * A + (f % 2) * (A / 2)]) { const X = x + 0.007 + sx, l = A - 0.014, h = B - 0.013; for (const [d, a] of [[0, 0], [0.012, 22], [0.026, 32]]) talla(g, sube + a, gasta + 32 - a, (m) => redonda(m, X + d, y + 0.007 + d, l - d * 2, h - d * 2, 0.022), pieza); g.fillStyle = `rgb(${92 * t + c},${90 * t},${93 * t - c})`; redonda(g, X, y + 0.006, l, h, 0.02); g.fillStyle = `rgb(${131 * t + c},${129 * t},${131 * t - c})`; redonda(g, X + 0.006, y + 0.008, l - 0.014, h - 0.014, 0.02); g.fillStyle = 'rgba(255,255,255,.12)'; redonda(g, X + 0.014, y + 0.012, l - 0.04, 0.02, 0.01); } }
    }, 2, { alto: 0.05, ladeo: 0.13, fuerza: 0.9 });
    const matCalle = detallar(new THREE.MeshStandardMaterial({ ...adoquin, roughness: 0.85, envMapIntensity: 0.65 }), { lado: 0.9, grano: 0.14, relieve: 0.25, motas: 0.12, mancha: 0.2, escala: 0.16 });
    { const g = new THREE.PlaneGeometry(190, 190, 1, 95); g.rotateX(-PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, calle(p.getX(i), p.getZ(i)) - 0.03); aMetros(g, 6.2); g.computeVertexNormals(); const o = new THREE.Mesh(g, matCalle); o.receiveShadow = true; escena.add(o); }

    // ---- Farolas -------------------------------------------------------------------------------------------
    const cristalFarol = new THREE.MeshStandardMaterial({ color: '#dfe5e2', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.62, envMapIntensity: 1.3, emissive: '#ffb765', emissiveIntensity: 0.5, depthWrite: false }); cristalFarol.userData.noche = { emissiveIntensity: 1.6 };
    const bombilla = new THREE.MeshBasicMaterial({ color: '#ffd9a0' }); bombilla.userData.brillo = [6.5, 3.5, 1.25]; // encendidas: es por la tarde
    function linterna(g, x, y, z, k = 1) {
      const v = (r0, r1, h, m, Y, n = 8) => { const o = malla(new THREE.CylinderGeometry(r1 * k, r0 * k, h * k, n), m, x, y + Y * k, z, m !== cristalFarol); g.add(o); };
      v(0.05, 0.1, 0.1, hierro, 0.05); v(0.1, 0.17, 0.4, cristalFarol, 0.3, 6); { const o = malla(new THREE.CapsuleGeometry(0.045 * k, 0.12 * k, 3, 8), bombilla, x, y + 0.27 * k, z, false); g.add(o); } for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, o = malla(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, 0.41 * k, 4), hierro, x + sin(a) * 0.135 * k, y + 0.3 * k, z + cos(a) * 0.135 * k, false); o.rotation.set(cos(a) * 0.17, 0, -sin(a) * 0.17); g.add(o); }
      v(0.2, 0.19, 0.04, hierro, 0.52); v(0.18, 0.08, 0.15, hierro, 0.61); v(0.08, 0.03, 0.1, hierro, 0.73); v(0.012, 0.012, 0.12, hierro, 0.82, 5);
    }
    // La farola de la plaza: basa, fuste con su collarín y cuatro brazos con volutas alrededor del farol de en medio.
    const FINO = !ligero, farola = new THREE.Group(), flores = new THREE.MeshStandardMaterial({ roughness: 0.9, map: textura(512, 256, (g, w, h) => { g.fillStyle = '#26401d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const x = dado() * w, y = dado() * h, a = dado() * 7; if (i % 5 > 2) { const t = 24 + dado() * 26; for (let k = 0; k < 5; k++) { g.fillStyle = `hsl(${345 + dado() * 12} 74% ${t + k * 1.5}%)`; g.beginPath(); g.arc(x + cos(a + k * 1.26) * 3, y + sin(a + k * 1.26) * 3, 2.6, 0, 7); g.fill(); } g.fillStyle = '#e8c25a'; g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6); } else { g.fillStyle = i % 2 ? '#43662f' : '#1f351a'; g.beginPath(); g.ellipse(x, y, 6, 2.6, a, 0, 7); g.fill(); } } }) });
    {
      const perfil = [[0.34, 0], [0.34, 0.22], [0.27, 0.26], [0.25, 0.62], [0.29, 0.66], [0.2, 0.78], [0.13, 0.95], [0.11, 1.9], [0.14, 1.95], [0.1, 2.02], [0.085, 3.3], [0.12, 3.35], [0.075, 3.45], [0.065, 4.5], [0.1, 4.55], [0.055, 4.65], [0.045, 5.3], [0.09, 5.34], [0, 5.38]].map(([x, y]) => new THREE.Vector2(x, y));
      farola.add(malla(new THREE.LatheGeometry(perfil, potente ? 40 : FINO ? 22 : 14), hierro)); farola.add(malla(new THREE.TorusGeometry(0.3, 0.045, 10, FINO ? 40 : 24).rotateX(PI / 2), hierro, 0, 3.4, 0), malla(new THREE.CylinderGeometry(0.31, 0.24, 0.13, FINO ? 32 : 16), hierro, 0, 3.34, 0)); linterna(farola, 0, 5.32, 0, 1.12);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Group(), tubo = (pts, r) => b.add(malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0))), potente ? 56 : 26, r, potente ? 12 : FINO ? 8 : 6), hierro)); b.rotation.y = PI / 4 + (i * PI) / 2;
        tubo([[0.05, 4.05], [0.24, 3.98], [0.46, 4.12], [0.58, 4.34], [0.76, 4.46], [0.95, 4.38], [1, 4.5]], 0.028); tubo([[0.05, 4.6], [0.2, 4.52], [0.32, 4.34], [0.24, 4.2], [0.13, 4.28], [0.19, 4.37]], 0.02); tubo([[0.56, 4.32], [0.66, 4.2], [0.8, 4.2], [0.84, 4.32], [0.75, 4.36]], 0.017); linterna(b, 1, 4.5, 0, 1.05); if (i % 2) { const m = new THREE.SphereGeometry(0.24, FINO ? 26 : 12, FINO ? 18 : 9), p = m.attributes.position; for (let j = 0; j < p.count; j++) { const q = potente ? 0.94 : 1 + 0.2 * sin(p.getX(j) * 31 + i) * cos(p.getZ(j) * 27) + 0.12 * sin(p.getY(j) * 40); p.setXYZ(j, p.getX(j) * q, p.getY(j) * q * 0.72, p.getZ(j) * q); } m.computeVertexNormals(); b.add(malla(m, flores, 0.72, 3.86, 0), malla(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4), hierro, 0.72, 4.12, 0, false)); } farola.add(b);
      }
    }
    const farolas = [[-9.9, -20.4], [11.3, -20.5], [11.3, -8.2], [11.3, 7.6], [6.4, 20.6], [-11.2, 13.6]];

    // ---- Ermita de la Rosa ------------------------------------------------------------------------------------
    {
      const W = 17.6, H = 8.4, PU = 10.4, rojo = '#8f2f22', p = lamina(W, H, [228, 180, 128], (g) => {
        rect(g, 'rgba(120,80,45,.16)', 0, 0, W, 0.75); rect(g, 'rgba(255,236,200,.28)', 0, 3.72, W, 0.07); rect(g, 'rgba(90,55,30,.2)', 0, 3.65, W, 0.06);
        for (const x of [4.4, 8.05, 11.7]) { rect(g, 'rgba(70,35,20,.25)', x - 0.78, 5.32, 1.6, 0.1); hueco(g, x, 5.55, 0.98, 1.25, { marco: rojo, grueso: 0.24, cruz: 2, filas: 2, claro: '#6f8088' }); churrete(g, x - 0.6, 5.3, 1.1); churrete(g, x + 0.62, 5.3, 0.8); }
        hueco(g, 15.9, 3.2, 0.72, 1.15, { marco: '#d59d63', grueso: 0.07, cruz: 5, filas: 5, palillo: '#15130f', claro: '#2b2b28' });
        rect(g, '#c8a24e', 5.72, 3.95, 1.1, 1.32); rect(g, '#e9ddbb', 5.82, 4.05, 0.9, 1.12); rect(g, '#7d6a4a', 6, 4.12, 0.54, 0.62); rect(g, '#39516d', 6.14, 4.3, 0.26, 0.5); g.fillStyle = '#c99c80'; g.beginPath(); g.arc(6.27, 4.86, 0.1, 0, PI * 2); g.fill(); rect(g, 'rgba(240,235,220,.9)', 12.9, 1.75, 0.42, 0.28); // el retablo de azulejos y la placa
        // La portada: jambas y arco de mármol rosado, puerta de clavos.
        rect(g, 'rgba(60,30,15,.3)', PU - 1.72, 0, 3.5, 4.35); rect(g, '#cfb7a0', PU - 1.6, 0, 3.2, 4.2); for (let y = 0; y < 4.1; y += 0.52) rect(g, 'rgba(110,70,55,.28)', PU - 1.6, y, 3.2, 0.025);
        arco(g, PU, 0, 2.66, 3.86); g.fillStyle = '#c79f8c'; g.fill(); arco(g, PU, 0, 2.3, 3.66); g.fillStyle = '#e2cdb8'; g.fill(); arco(g, PU, 0, 2, 3.5); g.fillStyle = '#2f211a'; g.fill(); g.save(); arco(g, PU, 0, 2, 3.5); g.clip(); for (let x = -1; x < 1; x += 0.2) rect(g, 'rgba(0,0,0,.35)', PU + x, 0, 0.02, 3.6); g.fillStyle = 'rgba(190,150,100,.4)'; for (let y = 0.18; y < 3.5; y += 0.2) for (let x = -0.9; x < 1; x += 0.2) { g.beginPath(); g.arc(PU + x, y, 0.022, 0, 7); g.fill(); } rect(g, 'rgba(0,0,0,.6)', PU - 0.015, 0, 0.03, 3.6); degradado(g, PU - 1, 3.6, 2.7, 2, 'rgba(0,0,0,.7)', 'rgba(0,0,0,0)'); g.restore();
        for (let i = 0; i < 16; i++) churrete(g, azar() * W, H - 0.2, 0.5 + azar() * 1.4); bajoCornisa(g, H, W, 0.8);
      });
      const g = frente([-18.3, -25.7], [-0.86, -28.1], H, p, { fondo: 9, color: '#dfb184' }); const L = g.L; g.children[0].scale.x = 1;
      bloque(g, L, 0.18, 0.2, '#ead2a6', L / 2, H - 0.36, 0.1); bloque(g, L, 0.18, 0.36, '#e8cb98', L / 2, H - 0.18, 0.18); tejado(g, -0.1, L - 3.4, H, 9, 2.5); tejado(g, L - 3.5, L + 0.05, H, 9, 0.9, 0.3);
      for (const s of [-1, 1]) { bloque(g, 0.34, 3.75, 0.16, '#d9bda4', PU + s * 1.36, 0, 0.08); bloque(g, 0.44, 0.22, 0.24, '#cda892', PU + s * 1.36, 0, 0.12); bloque(g, 0.42, 0.16, 0.24, '#e2cdb8', PU + s * 1.36, 3.72, 0.12); } bloque(g, 3.4, 0.24, 0.3, '#dcc3aa', PU, 3.95, 0.15); bloque(g, 3.7, 0.12, 0.42, '#e8d6c0', PU, 4.19, 0.2); fronton(g, 3.5, 0.62, 0.22, '#d8b9a0', PU, 4.31, 0); bloque(g, 2.6, 0.12, 0.7, '#cfc4b2', PU, -0.02, 0.35);
      farolillo(g, 7.9, 2.9, 0); farolillo(g, 12.95, 2.9, 0);
      // La espadaña, con sus dos campanas.
      const e = new THREE.Group(), s = new THREE.Shape(), canto = '#d3b88a'; e.position.set(L - 1.72, H - 0.1, -0.62); g.add(e); s.moveTo(-1.5, 0); s.lineTo(1.5, 0); s.lineTo(1.5, 3.1); s.lineTo(-1.5, 3.1); s.closePath();
      for (const x of [-0.6, 0.6]) { const h = new THREE.Path(); h.moveTo(x - 0.4, 0.75); h.lineTo(x + 0.4, 0.75); h.lineTo(x + 0.4, 2.15); h.absarc(x, 2.15, 0.4, 0, PI); h.lineTo(x - 0.4, 0.75); s.holes.push(h); }
      e.add(malla(new THREE.ExtrudeGeometry(s, { depth: 0.62, bevelEnabled: false, curveSegments: 14 }), piedra(canto), 0, 0, 0, false)); for (const x of [-1.32, 0, 1.32]) bloque(e, 0.3, 2.5, 0.12, '#c9a878', x, 0.5, 0.68); bloque(e, 3.3, 0.16, 0.9, '#e0c79b', 0, 0.42, 0.31); bloque(e, 3.2, 0.14, 0.86, '#b98f63', 0, 2.95, 0.31); bloque(e, 3.5, 0.14, 1, '#e3cda4', 0, 3.09, 0.31); fronton(e, 3.3, 0.95, 0.62, canto, 0, 3.23, 0);
      for (const x of [-1.5, 1.5]) { poste(e, 0.12, 0.05, 0.5, canto, x, 3.23, 0.31, 6); } poste(e, 0.09, 0.05, 0.3, canto, 0, 4.12, 0.31, 6); bloque(e, 0.035, 0.75, 0.035, hierro, 0, 4.4, 0.31); bloque(e, 0.4, 0.035, 0.035, hierro, 0, 4.88, 0.31);
      const bronce = new THREE.MeshStandardMaterial({ color: '#4a4a3a', metalness: 0.6, roughness: 0.45 }); for (const x of [-0.6, 0.6]) { e.add(malla(new THREE.LatheGeometry([[0.3, 0], [0.27, 0.06], [0.2, 0.2], [0.17, 0.4], [0.1, 0.48], [0, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)), 14), bronce, x, 1.25, 0.31, false)); bloque(e, 0.7, 0.16, 0.14, '#5b4330', x, 1.76, 0.31); bloque(e, 0.8, 0.5, 0.02, matReja, x, 0.75, 0.6); }
    }

    // ---- Casas de al lado de la ermita ---------------------------------------------------------------------------
    {
      const W = 9.4, H = 10.6, madera = '#4b3024', p = lamina(W, H, [240, 228, 196], (g) => {
        for (const x of [0, W - 0.5]) rect(g, 'rgba(255,252,240,.7)', x, 0, 0.5, H); rect(g, 'rgba(120,95,70,.2)', 0, 0, W, 0.9); for (const y of [3.05, 6.05, 9.05]) { rect(g, 'rgba(255,250,235,.75)', 0, y, W, 0.12); rect(g, 'rgba(90,70,50,.2)', 0, y - 0.05, W, 0.05); }
        for (const y of [3.35, 6.5]) for (const [x, w] of [[1.7, 1.05], [4.7, 2.3], [7.75, 1.05]]) hueco(g, x, y === 3.35 && w > 2 ? 3.35 : y, w > 2 && y > 6 ? 2.3 : w, y === 3.35 ? 2.25 : 1.75, { marco: '#f7f0df', grueso: 0.13, persiana: 1, tono: madera, cruz: w > 2 ? 3 : 2 });
        for (const [x, w] of [[1.7, 1.05], [4.7, 2.3], [7.75, 1.05]]) hueco(g, x, 9.25 - 0.02, w, 0.95, { marco: '#f7f0df', grueso: 0.1, persiana: 0.9, tono: madera });
        for (const [x, w, h] of [[1.7, 1.3, 1.9], [4.7, 2.6, 2.5], [7.75, 1.3, 1.9]]) hueco(g, x, 0.05, w, h, { redondo: true, marco: '#e2d3b0', grueso: 0.12, cruz: w > 2 ? 4 : 2, filas: 2, claro: '#343f45' }); bajoCornisa(g, H, W, 0.5); bajoCornisa(g, 3, W, 0.35, 0.2);
      });
      const g = frente([-0.8, -28.2], [8.5, -29.5], H, p, { fondo: 9, color: '#e9dcbd' }), L = g.L; balcon(g, L / 2, 3.32, L - 1.2, 0.6); bloque(g, L + 0.2, 0.18, 0.35, '#f1e7cf', L / 2, H - 0.05, 0.12);
      for (let i = 0; i < 4; i++) { const x = 0.35 + (i * (L - 0.7)) / 3; bloque(g, 0.5, 1.05, 0.5, '#e9dcbd', x, H + 0.1, -0.1); bloque(g, 0.62, 0.1, 0.62, '#f3ead5', x, H + 1.1, -0.1); } bloque(g, L - 0.6, 0.1, 0.24, '#e9dcbd', L / 2, H + 0.86, -0.1); for (let x = 0.75; x < L - 0.5; x += 0.24) bloque(g, 0.11, 0.72, 0.14, '#ddceaa', x, H + 0.13, -0.1);
      // La casa blanca de la esquina, más baja y con teja.
      const p2 = lamina(5.6, 7, [246, 243, 236], (c) => { hueco(c, 1.5, 4.1, 0.95, 1.9, { persiana: 1, tono: madera }); hueco(c, 4.1, 4.1, 0.95, 1.9, { persiana: 0.5, tono: madera }); rect(c, '#2f6f6a', 0.4, 2.55, 4.8, 0.42); hueco(c, 1.6, 0.05, 1.9, 2.3, { marco: '#3b3b3a', filas: 1 }); hueco(c, 4.2, 0.05, 1.5, 2.3, { marco: '#3b3b3a', filas: 1 }); bajoCornisa(c, 7, 5.6); });
      const b = frente([8.9, -30.1], [14.4, -31], 7, p2, { fondo: 8 }); balcon(b, 1.5, 4.05, 1.5, 0.45); balcon(b, 4.1, 4.05, 1.5, 0.45); tejado(b, -0.1, b.L + 0.2, 7, 8, 1.3);
      // La calle que se va por detrás.
      const lejana = (a, z, h, [r, v, c], n) => { const q = frente(a, z, h, lamina(hypot(z[0] - a[0], z[1] - a[1]), h, [r, v, c], (k) => { const l = hypot(z[0] - a[0], z[1] - a[1]); for (let y = 0.1; y < h - 2; y += 3) for (let i = 0; i < n; i++) hueco(k, ((i + 0.5) * l) / n, y + (y > 1 ? 0.6 : 0), 0.95, y > 1 ? 1.7 : 2.2, { persiana: 0.4 + azar() * 0.6 }); bajoCornisa(k, h, l); }, { ppm: min(PPM, 90) }), { fondo: 7, color: '#e9e4d8' }); tejado(q, -0.1, q.L + 0.1, h, 7, 1.2); };
      lejana([15.2, -31.5], [15.9, -44], 7.4, [240, 226, 200], 4); lejana([11, -46], [24, -47.5], 8.4, [236, 214, 184], 4); lejana([24.6, -43], [19.6, -33.4], 8.6, [247, 244, 238], 3);
    }

    // ---- Teatro Garnelo ----------------------------------------------------------------------------------------------
    {
      const H = 10.6, BASE = 3.05, crema = [250, 236, 222], paño = (W, ejes, ancho) => lamina(W, H, crema, (g) => {
        rect(g, '#f0ebe3', 0, 0, W, BASE); sillares(g, 0, 0, W, BASE, 0.38, 1.1, 0.12);
        rect(g, 'rgba(120,85,70,.14)', 0, 9.35, W, 1.1);
        for (const x of ejes) {
          hueco(g, x, 3.95, 1.05, 1.35, { marco: '#efe4d6', grueso: 0.08, cruz: 3, filas: 3, claro: '#35454e' }); rect(g, '#dcc6a6', x - 0.55, 3.16, 1.1, 0.56); rect(g, '#efe0cc', x - 0.48, 3.22, 0.96, 0.44); adorno(g, x, 3.46, 0.66, '#d2b892'); adorno(g, x, 5.66, 0.95, '#d9c29c'); rect(g, '#dcc6a6', x - 0.62, 6, 1.24, 0.5); rect(g, '#e9d9c0', x - 0.54, 6.07, 1.08, 0.36); adorno(g, x, 6.25, 0.72, '#d2b892'); hueco(g, x, 6.58, 1.12, 1.95, { redondo: true, marco: '#efe4d6', grueso: 0.13, cruz: 3, filas: 4, claro: '#3b4f5b' });
          rect(g, 'rgba(150,110,85,.3)', x - ancho * 0.36, 9.52, ancho * 0.72, 0.72); rect(g, '#dcc5b2', x - ancho * 0.36 + 0.06, 9.58, ancho * 0.72 - 0.12, 0.6); churrete(g, x - 0.6, 3.9, 0.7); churrete(g, x + 0.6, 6, 0.9);
        }
        for (let i = 0; i < W * 0.9; i++) churrete(g, azar() * W, 8.75, 0.4 + azar() * 1.4); bajoCornisa(g, 8.9, W, 0.75, 0.38); bajoCornisa(g, H, W, 0.4, 0.2); bajoCornisa(g, BASE, W, 0.3, 0.2);
      });
      const moldura = (g, L) => { bloque(g, L + 0.1, 0.16, 0.22, '#e9e0d2', L / 2, BASE - 0.05, 0.11); bloque(g, L + 0.2, 0.16, 0.26, '#d9b98d', L / 2, 8.86, 0.13); bloque(g, L + 0.5, 0.2, 0.55, '#efe0cf', L / 2, 9.02, 0.25); for (let x = 0.2; x < L; x += 0.42) bloque(g, 0.16, 0.13, 0.4, '#e2cdb6', x, 8.9, 0.22); bloque(g, L + 0.2, 0.18, 0.3, '#e7d6c6', L / 2, H - 0.12, 0.08); };
      const pilastra = (g, x, w = 0.6) => { bloque(g, w, 8.86 - BASE, 0.14, '#f6e8da', x, BASE, 0.07); bloque(g, w + 0.1, 0.24, 0.2, '#efe0cf', x, BASE + 0.05, 0.1); // La ménsula: dos volutas arriba y hojas que se van estrechando hasta la punta.
        const yeso = piedra('#e9dac2'), s = new THREE.Shape(); s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.27, -0.42); s.quadraticCurveTo(0.33, -0.6, 0.2, -0.76); s.quadraticCurveTo(0.24, -0.95, 0.13, -1.1); s.quadraticCurveTo(0.12, -1.35, 0, -1.6); s.quadraticCurveTo(-0.12, -1.35, -0.13, -1.1); s.quadraticCurveTo(-0.24, -0.95, -0.2, -0.76); s.quadraticCurveTo(-0.33, -0.6, -0.27, -0.42);
        g.add(malla(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelSize: 0.03, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 4 }), yeso, x, 8.84, 0.13, false)); bloque(g, 0.74, 0.12, 0.34, '#f1e4d0', x, 8.72, 0.17);
        for (const l of [-1, 1]) g.add(malla(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 12).rotateX(PI / 2), yeso, x + l * 0.27, 8.56, 0.18, false));
        for (const [dy, w, h] of [[8.12, 0.15, 0.24], [7.82, 0.11, 0.2], [7.55, 0.07, 0.17]]) { const o = malla(new THREE.SphereGeometry(1, 8, 6), yeso, x, dy, 0.26, false); o.scale.set(w, h, 0.09); g.add(o); } };
      const L = hypot(3.3, 23.9), n = 7, paso = (L - 1.6) / n, ejes = Array.from({ length: n }, (_, i) => 1.3 + (i + 0.5) * paso), g = frente([-15.3, -2], [-18.6, -25.9], H, paño(L, ejes, paso), { fondo: 13, color: '#f1e1d4', sombra: true });
      moldura(g, L); for (let i = 0; i <= n; i++) pilastra(g, 1.3 + i * paso - (i ? 0 : 0.55), i ? 0.42 : 0.9);
      const L2 = hypot(2.4, 5.5), g2 = frente([-17.7, 3.5], [-15.3, -2], H, paño(L2, [L2 / 2], 3.6), { fondo: 5, color: '#f1e1d4' }); moldura(g2, L2); pilastra(g2, 0.75, 0.8); pilastra(g2, L2 - 0.75, 0.8);
      bloque(g2, 1.9, 0.86, 0.09, '#8d9296', 2.1, 1.35, 0.06); bloque(g2, 1.74, 0.7, 0.1, new THREE.MeshStandardMaterial({ color: '#3f555f', roughness: 0.15, metalness: 0.2 }), 2.1, 1.43, 0.07); // la cartelera
      const panel = lamina(12, 14.4, [226, 221, 212], (c) => { for (let y = 0; y < 14.4; y += 0.9) rect(c, 'rgba(70,65,60,.24)', 0, y, 12, 0.03); for (let x = 0; x < 12; x += 1.5) rect(c, 'rgba(70,65,60,.16)', x, 0, 0.03, 14.4); }, { ppm: 24 }); frente([-24, -10], [-24.8, -22], 14.4, panel, { fondo: 9, color: '#dcd6cb' }); frente([-33, -10], [-24, -10], 14.4, panel, { fondo: 6, color: '#dcd6cb' });
      // La entrada de ahora: un vestíbulo bajo con marquesina curva.
      const techo = [[-17.6, 3.2], [-14.4, 5.4], [-13.1, 8.6], [-12.2, 12], [-10.2, 15.9], [-7.6, 19.4], [-9, 21.4], [-19, 21], [-22, 10]], sh = new THREE.Shape(techo.map(([x, z]) => new THREE.Vector2(x, -z))), t = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: false }); t.rotateX(-PI / 2); escena.add(malla(t, piedra('#f1eee6'), 0, 3.75, 0, false));
      const vest = lamina(17.6, 3.75, [214, 201, 178], (c) => { for (let y = 0; y < 3.75; y += 0.42) rect(c, 'rgba(90,75,55,.16)', 0, y, 17.6, 0.02); for (let i = 0; i < 6; i++) hueco(c, 11 + i * 1.15, 0.05, 1.05, 2.9, { marco: '#555b5e', grueso: 0.05, cruz: 1, filas: 2, claro: '#5b7782' }); for (let i = 0; i < 2; i++) hueco(c, 1.4 + i * 1.3, 0.05, 1.1, 2.6, { marco: '#555b5e', grueso: 0.05, cruz: 1, filas: 1, claro: '#48606b' }); bajoCornisa(c, 3.75, 17.6, 1.1, 0.4); },
        { encima: (c, ppm, A) => { c.fillStyle = '#4a4238'; c.font = `600 ${0.42 * ppm}px "Barlow Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.letterSpacing = `${0.09 * ppm}px`; c.fillText('TEATRO GARNELO', 6.6 * ppm, A - 2.55 * ppm); } });
      frente([-9.6, 20.6], [-17.9, 4.9], 3.75, vest, { fondo: 4, color: '#d6c9b2' }); for (const [x, z] of [[-9.3, 18.2], [-12.4, 12.8], [-13.9, 7.6]]) poste(escena, 0.17, 0.17, 3.75, '#e4ddd0', x, SUELO, z);
    }

    // ---- La Tercia ------------------------------------------------------------------------------------------------------
    {
      const T = 5.2, H = 12.3, ocre = [160, 124, 58], teja = '#94442f', oro = '#cfa049', sil = '#c4ab83';
      const modulo = (tipo) => lamina(tipo === 'portada' ? 4.6 : T, H, ocre, (g) => {
        const W = tipo === 'portada' ? 4.6 : T, m = W / 2;
        ladrillos(g, 0, 4.4, W, 3.9); for (let i = 0; i < 7; i++) degradado(g, dado() * W, 8.2, 4.6 + dado() * 2, 0.3 + dado() * 0.9, 'rgba(70,40,16,.2)', 'rgba(70,40,16,0)');
        if (tipo !== 'portada') for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(214,196,160,.75)'; g.beginPath(); const x = azar() * W, y = 5 + azar() * 3; for (let k = 0; k < 9; k++) g.lineTo(x + cos(k * 0.7) * (0.14 + azar() * 0.3), y + sin(k * 0.7) * (0.1 + azar() * 0.3)); g.fill(); } // desconchones
        rect(g, sil, 0, 0, W, 4.4); sillares(g, 0, 0, W, 4.4, 0.44, W / Math.round(W), 0.2); rect(g, 'rgba(70,45,30,.2)', 0, 0, W, 0.8);
        arco(g, m, 0, 3.7, 3.95); g.fillStyle = '#d7c19a'; g.fill(); arco(g, m, 0, 3.2, 3.65); g.fillStyle = '#2a241f'; g.fill(); g.save(); arco(g, m, 0, 3.2, 3.65); g.clip(); hueco(g, m, 0.05, 2.7, 2.4, { marco: '#4a3a2a', grueso: 0.06, cruz: 4, filas: 2, claro: '#51605f' }); degradado(g, 0, 3.65, 2.2, W, 'rgba(0,0,0,.75)', 'rgba(0,0,0,0)'); g.restore();
        if (tipo !== 'portada') for (const x of [0, W]) { g.fillStyle = '#d7c19a'; g.beginPath(); g.ellipse(x, 2.7, 0.42, 0.72, 0, 0, 7); g.fill(); g.fillStyle = '#241f1b'; g.beginPath(); g.ellipse(x, 2.7, 0.27, 0.55, 0, 0, 7); g.fill(); }
        rect(g, '#d8c29a', 0, 4.25, W, 0.18); hueco(g, m, 4.6, 1.2, 2.55, { marco: '#9a8a68', grueso: 0.05, persiana: 0.32 + azar() * 0.3, tono: '#7a5636', cruz: 2, filas: 4, claro: '#5a6a70' });
        rect(g, teja, 0, 8.3, W, 0.72); rect(g, '#e2cfa6', 0, 8.24, W, 0.1); rect(g, '#e2cfa6', 0, 8.98, W, 0.12); rect(g, '#b98c3c', 0, 9.1, W, 2.1);
        for (const x of tipo === 'portada' ? [] : [W * 0.25, W * 0.75]) { arco(g, x, 9.12, 1.9, 1.98); g.fillStyle = oro; g.fill(); arco(g, x, 9.12, 1.56, 1.8); g.fillStyle = '#8f6a2a'; g.fill(); hueco(g, x, 9.14, 1.3, 1.62, { redondo: true, marco: '#d9b566', grueso: 0.06, persiana: 0.62, tono: '#4a3222', cruz: 3, filas: 3, claro: '#9fb0b4' }); }
        for (const x of tipo === 'portada' ? [0.2, W - 0.2] : [0, W / 2, W]) { rect(g, '#dcb765', x - 0.16, 9.1, 0.32, 2.1); rect(g, 'rgba(70,40,10,.3)', x + 0.13, 9.1, 0.04, 2.1); }
        rect(g, teja, 0, 11.3, W, 1); rect(g, '#e2cfa6', 0, 11.2, W, 0.12); if (tipo === 'portada') { rect(g, '#874032', 0.3, 8.2, W - 0.6, 4.1); rect(g, '#d8c7a4', m - 0.62, 8.75, 1.24, 1.75); g.fillStyle = '#a08c66'; g.beginPath(); g.ellipse(m, 9.7, 0.4, 0.55, 0, 0, 7); g.fill(); adorno(g, m, 10.75, 1.5, '#d8c7a4'); }
        for (let i = 0; i < 5; i++) churrete(g, azar() * W, 8.2, 0.6 + azar() * 1.6); bajoCornisa(g, H, W, 0.7, 0.42); bajoCornisa(g, 4.25, W, 0.3, 0.2);
      });
      // Tres dibujos distintos bastan para que no se note que se repiten.
      const telas = [modulo('a'), modulo('b'), modulo('c')], X = 19.4; let z = -32.6; const loneta = new THREE.MeshStandardMaterial({ map: pintar(256, 64, (x, y) => { const l = 0.93 + 0.07 * sin((x / 256) * PI * 16) - (y > 56 ? 0.1 : 0) + (en(fino, x, y) - 0.5) * 0.06; return [242 * l, 238 * l, 228 * l]; }), roughness: 0.9, side: THREE.DoubleSide });
      const toldo = () => { const g = new THREE.SphereGeometry(1, 20, 8, 0, PI, 0, PI / 2); g.scale(1.72, 1.35, 1.5); return g; };
      for (let i = 0; i < 11; i++) {
        const centro = i === 5, W = centro ? 4.6 : T, g = frente([X, z], [X, z + W], H, centro ? modulo('portada') : telas[i % 3], { y: -0.4, fondo: 10, color: '#a5803f' }), m = W / 2; z += W;
        bloque(g, W, 0.62, 0.12, '#a8997c', m, -0.5, 0.06); bloque(g, W, 0.16, 0.24, '#d8c29a', m, 4.26, 0.12); bloque(g, W, 0.12, 0.2, '#e2cfa6', m, 8.2, 0.1); bloque(g, W, 0.12, 0.24, '#e2cfa6', m, 8.98, 0.12); bloque(g, W, 0.12, 0.26, '#e2cfa6', m, 11.18, 0.13); tejado(g, 0, W, H, 10, 1.9, 0.7);
        for (const s of [-1, 1]) { poste(g, 0.13, 0.11, 2.75, '#cdbfa6', m + s * 1, 4.55, 0.2, 10); bloque(g, 0.34, 0.14, 0.34, '#d9ccb2', m + s * 1, 7.28, 0.2); } bloque(g, 2.7, 0.2, 0.42, '#d3c4a6', m, 7.42, 0.21); if (centro) { fronton(g, 2.6, 0.5, 0.34, '#d3c4a6', m, 7.62, 0); bloque(g, 4.7, 0.2, 1.3, '#cbbb9a', m, 4.3, 0.65); for (let x = 0.25; x < W; x += 0.3) poste(g, 0.05, 0.05, 0.62, '#d9ccb2', x, 4.5, 1.2, 6); bloque(g, 4.7, 0.12, 0.2, '#d9ccb2', m, 5.12, 1.2); for (const s of [-1, 1]) for (const d of [1.3, 1.85]) poste(g, 0.2, 0.17, 4.1, '#cdb894', m + s * d, 0.15, 0.95, 12); bloque(g, 2.6, 1.5, 0.2, '#874032', m, H, 0); fronton(g, 2.6, 0.7, 0.2, '#874032', m, H + 1.5, -0.1); for (const s of [-1, 1]) poste(g, 0.16, 0.05, 0.6, '#cbb894', m + s * 1.2, H + 1.5, 0, 8); }
        else { fronton(g, 2.9, 0.72, 0.42, '#d3c4a6', m, 7.62, 0); fronton(g, 1.7, 0.42, 0.44, '#874032', m, 7.7, 0); for (const s of [-1, 1]) poste(g, 0.13, 0.04, 0.42, '#cbb894', m + s * 1.32, 7.7, 0.24, 6); balcon(g, m, 4.55, 2.9, 0.7); }
        if ([1, 2, 4, 6, 7, 9].includes(i)) g.add(malla(toldo(), loneta, m, 2.45, 0.1, false)); if (i % 3 === 1) farolillo(g, W - 0.15, 5.6, 0);
      }
    }

    // ---- Lo que queda detrás de quien juega ----------------------------------------------------------------------------------
    {
      // La casa de azulejos azules de la esquina, con su mirador redondo.
      const azulejo = (W, H, f) => lamina(W, H, [104, 138, 196], (g) => { for (let y = 0; y < H; y += 0.3) for (let x = 0; x < W; x += 0.3) { rect(g, (floor(x / 0.3) + floor(y / 0.3)) % 2 ? 'rgba(225,232,245,.42)' : 'rgba(30,60,130,.3)', x + 0.06, y + 0.06, 0.18, 0.18); } f(g); }, { ppm: min(PPM, 90), sucio: 0.5 }), ladrillo = '#b5713f', cinta = (g, W, y) => { rect(g, ladrillo, 0, y, W, 0.24); for (let x = 0; x < W; x += 0.5) rect(g, '#d9b36a', x + 0.1, y + 0.26, 0.3, 0.42); }, y = -0.62;
      const cara = azulejo(9, 10.6, (g) => { rect(g, '#d8c7a6', 0, 0, 9, 2.9); for (const x of [2, 6.6]) { hueco(g, x, 0.05, 1.5, 2.3, { marco: '#39465a', grueso: 0.16 }); for (const Y of [3.5, 6.8]) { hueco(g, x, Y, 1.05, 2.1, { marco: '#223a66', grueso: 0.2, persiana: 0.5 }); arco(g, x, Y + 2.3, 1.5, 0.75); g.fillStyle = '#d9b36a'; g.fill(); } } cinta(g, 9, 9.6); cinta(g, 9, 6); }), a = frente([24.6, 28.6], [16.4, 31.2], 10.6, cara, { y, color: '#7f9ccc' }); for (const x of [2, 6.6]) for (const Y of [3.45, 6.75]) balcon(a, x, Y, 1.9, 0.5);
      frente([15, 34.4], [18.6, 42.4], 10.6, cara, { y, color: '#7f9ccc' }); const torre = azulejo(9.4, 10.6, (g) => { rect(g, '#d8c7a6', 0, 0, 9.4, 2.9); for (let i = 0; i < 5; i++) { hueco(g, 1 + i * 1.85, 3.7, 1.3, 2.5, { redondo: true, marco: '#d9b36a', grueso: 0.14, cruz: 3 }); hueco(g, 1 + i * 1.85, 0.05, 1.3, 2.4, { marco: '#39465a' }); } hueco(g, 4.7, 7.3, 1.2, 1.6, { marco: '#223a66', grueso: 0.2, persiana: 0.6 }); cinta(g, 9.4, 6.4); cinta(g, 9.4, 9.6); }); escena.add(malla(new THREE.CylinderGeometry(1.9, 1.9, 10.6, 28, 1, true), detallar(new THREE.MeshStandardMaterial({ ...torre, roughness: 0.5 })), 16.4, 5.3 + y, 33, false), malla(new THREE.CylinderGeometry(2.05, 2.05, 0.25, 28), piedra('#d9b36a'), 16.4, 10.7 + y, 33, false), malla(new THREE.ConeGeometry(1.9, 0.9, 28), matTeja, 16.4, 11.25 + y, 33, false));
      // La finca de ladrillo y terrazas blancas, y las casas blancas del otro lado de la calle.
      const finca = (W, H, rgb, f, ppm = min(PPM, 90)) => lamina(W, H, rgb, f, { ppm }), pisos = finca(15, 13, [238, 235, 228], (g) => { for (const x of [0, 4, 8, 12]) rect(g, '#a35a38', x, 3, 1.1, 10); for (let Y = 3.6; Y < 12; Y += 3.1) for (const x of [2.5, 6.5, 10.5, 14]) { hueco(g, x, Y, 1.6, 1.5, { persiana: azar() * 0.9, tono: '#d8d5cc' }); rect(g, 'rgba(60,50,40,.18)', x - 1.4, Y - 0.35, 2.8, 0.1); } for (const x of [2, 6, 10, 13.5]) hueco(g, x, 0.1, 2.4, 2.3, { marco: '#6c7a76' }); });
      frente([34, 41], [19.2, 43.6], 13, pisos, { y, color: '#e4e0d6' }); const blanca = (n, W, H) => finca(W, H, [246, 243, 236], (g) => { for (let Y = 0.1; Y < H - 2; Y += 3) for (let i = 0; i < n; i++) hueco(g, ((i + 0.5) * W) / n, Y + (Y > 1 ? 0.5 : 0), 1, Y > 1 ? 1.9 : 2.2, { persiana: azar() }); bajoCornisa(g, H, W); });
      { const b = frente([11.5, 46.6], [2, 44.2], 8.6, blanca(3, 9.8, 8.6), { y }); balcon(b, 1.6, 3.55, 1.7, 0.45); balcon(b, 4.9, 3.55, 1.7, 0.45); } frente([24, 62], [12.2, 47], 9, blanca(5, 19, 9), { y }); frente([1.6, 44.4], [-9, 55.6], 7.4, blanca(4, 15.4, 7.4), { y }); frente([1, 70], [-18, 58], 10, blanca(6, 22, 10), { y });
      // La casa de los dos óculos y la de al lado, por encima de la entrada del teatro.
      const oculos = finca(14.4, 11, [245, 241, 232], (g) => {
        rect(g, '#d98f72', 0, 0, 14.4, 5.2); for (const x of [0, 13.9]) rect(g, '#d98f72', x, 0, 0.5, 11); for (const x of [2.2, 12.1]) for (const Y of [0.6, 3.6, 6.4, 9]) { rect(g, '#6b5a4a', x - 1.7, Y, 3.4, 1.95); rect(g, '#d9cbb4', x - 1.6, Y, 3.2, 1.75); hueco(g, x, Y, 1.2, 1.7, { marco: '#7a5a42' }); degradado(g, x - 1.7, Y + 1.95, Y + 1, 3.4, 'rgba(20,12,8,.65)', 'rgba(20,12,8,0)'); }
        for (const x of [5.7, 8.7]) for (const Y of [0.6, 3.5, 6.2, 8.7]) hueco(g, x, Y, 1.15, Y > 3 ? 1.6 : 2, { marco: Y > 4 ? '#ece4d4' : '#efd9c8', persiana: 0.8, tono: '#4a3024' }); bajoCornisa(g, 11, 14.4);
      }), o = frente([-13.2, 31.5], [-26, 24.9], 11, oculos, { y, fondo: 9 }); for (const x of [2.2, 12.1]) for (const Y of [3.55, 6.35, 8.95]) balcon(o, x, Y, 3.3, 0.3); tejado(o, -0.1, o.L + 0.1, 11, 9, 1.9);
      for (const x of [5.7, 8.7]) { bloque(o, 1.5, 1.5, 0.5, '#f1ece2', x, 11, 0.1); fronton(o, 1.8, 0.6, 0.5, '#f1ece2', x, 12.5, -0.15); const c = malla(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 20).rotateX(PI / 2), piedra('#cfc6b4'), x, 11.8, 0.37, false), c2 = malla(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 20).rotateX(PI / 2), hierro, x, 11.8, 0.38, false); o.add(c, c2); bloque(o, 0.04, 0.9, 0.04, hierro, x, 13, 0.1); }
      const beis = frente([-5.6, 35.4], [-13, 31.6], 10, finca(8.3, 10, [230, 214, 182], (g) => { for (const Y of [0.1, 3.5, 6.7]) for (const x of [1.6, 4.15, 6.7]) hueco(g, x, Y, 1.05, 2.1, { marco: '#f2e8d2', grueso: 0.16, persiana: 0.8, tono: '#8a6a4a' }); for (const Y of [3.1, 6.3, 9.4]) rect(g, 'rgba(255,248,230,.8)', 0, Y, 8.3, 0.12); bajoCornisa(g, 10, 8.3); }), { y }); for (const x of [1.6, 4.15, 6.7]) for (const Y of [3.45, 6.65]) balcon(beis, x, Y, 1.6, 0.4);
      frente([-26, 24.9], [-40, 17.6], 5.4, finca(15.8, 5.4, [238, 222, 184], (g) => { hueco(g, 9, 2.6, 1.6, 1.6, { cruz: 6, filas: 4 }); bajoCornisa(g, 5.4, 15.8); }), { y, color: '#ecdcb6' });
    }

    // ---- Árboles y macetas -----------------------------------------------------------------------------------------------------
    // Una hoja con su punta, la mitad más clara y el nervio; y una naranja con su brillo.
    const hoja = (g, x, y, a, l, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c(1); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -l * 0.86, l, 0); g.quadraticCurveTo(-l * 0.1, l * 0.86, -l, 0); g.fill(); g.fillStyle = c(1.22); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -l * 0.86, l, 0); g.fill(); g.strokeStyle = c(1.42); g.lineWidth = l * 0.06; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
    const fruta = (g, x, y, r, [R, G, B]) => { const q = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); q.addColorStop(0, `rgb(${min(255, R * 1.12)},${G * 1.3},${B * 2})`); q.addColorStop(0.55, `rgb(${R},${G},${B})`); q.addColorStop(1, `rgb(${R * 0.6},${G * 0.5},${B * 0.5})`); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const follaje = (m) => new THREE.MeshStandardMaterial({ alphaTest: 0.5, alphaToCoverage: ligero, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.6, ...m });
    const verde = (r, v, b) => (l, k = 1) => `rgb(${min(255, r * l * k)},${min(255, v * l * k)},${min(255, b * l * k)})`;
    const hojas = (r, v, b, fruto) => {
      const P2 = ligero ? 512 : potente ? 2048 : 1024, e = P2 / 512, c = verde(r, v, b), t = textura(P2, P2, (g, w, h) => { for (let i = 0; i < 2900; i++) { const l = 0.32 + (i / 2900) * 0.3 + dado() * 0.4, f = fruto && dado() < 0.03 && i > 1600, x = dado() * w, y = dado() * h, a = dado() * PI * 2, R = 13 * e; for (const dx of [0, w, -w]) for (const dy of [0, h, -h]) if (x + dx > -R && x + dx < w + R && y + dy > -R && y + dy < h + R) { if (f) fruta(g, x + dx, y + dy, 9 * e, fruto); else hoja(g, x + dx, y + dy, a, R, (k) => c(l, k)); } } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return follaje({ map: t });
    };
    // Ramas sueltas que asoman de la copa y le quitan el borde de globo. Todas las de un mismo árbol son una sola pieza.
    const rama = (r, v, b, fruto) => { const c = verde(r, v, b); return follaje({ map: textura(potente ? 512 : 256, potente ? 512 : 256, (g, w) => { g.scale(w / 256, w / 256); w = 256; g.fillStyle = `rgba(${r},${v},${b},.02)`; g.fillRect(0, 0, w, w); for (let i = 0; i < 34; i++) { const a = dado() * PI * 2, d = 96 * Math.sqrt(1 - i / 36) * (0.7 + 0.3 * dado()), l = 0.36 + (i / 34) * 0.32 + dado() * 0.3; hoja(g, 128 + cos(a) * d, 128 + sin(a) * d, a + (dado() - 0.5) * 1.1, 20 + dado() * 8, (k) => c(l, k)); } if (fruto) fruta(g, 118, 146, 17, fruto); }) }); };
    const brotes = new Map(), brotar = (m, x, y, z, a, h, n, lado) => {
      if (!brotes.has(m)) brotes.set(m, []); const l0 = brotes.get(m);
      for (let i = 0; i < n; i++) {
        const s = dado() * 1.85 - 0.85, f = dado() * PI * 2, r = Math.sqrt(max(0, 1 - s * s)), k = 0.98 + dado() * 0.1, l = lado * (0.7 + dado() * 0.6) / 2, D = V(cos(f) * r, s, sin(f) * r), U = V(), W = V();
        const mira = D.clone().add(V(dado() - 0.5, dado() - 0.5, dado() - 0.5).multiplyScalar(1.3)).normalize(); U.set(dado() - 0.5, dado() - 0.5, dado() - 0.5).cross(mira).normalize().multiplyScalar(l); W.crossVectors(mira, U);
        l0.push([new THREE.Matrix4().makeBasis(U, W, mira.multiplyScalar(l)).setPosition(x + D.x * a * k, y + D.y * h * k, z + D.z * a * k), D]);
      }
    };
    // Cada rama coge la luz de la copa entera (`haz`, hacia dónde mira esa parte del árbol) y se mece un poco con el aire.
    const mecer = (m, cuanto) => { m.onBeforeCompile = (sh) => { sh.uniforms.viento = viento; sh.vertexShader = 'attribute vec3 haz; uniform float viento;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * haz;')
      .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.); mvPosition.xyz += ${cuanto} * vec3(sin(viento * 1.3 + mvPosition.x * 1.9 + mvPosition.z), .5 * sin(viento * 2.3 + mvPosition.y * 5. + mvPosition.x * 3.), cos(viento * 1.1 + mvPosition.z * 1.7)); mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`); }; m.customProgramCacheKey = () => 'mecer' + cuanto; return m; };
    const naranjo = hojas(62, 98, 40, [226, 128, 34]), boj = hojas(58, 88, 44), ramaNaranjo = rama(62, 98, 40, [226, 128, 34]), ramaBoj = rama(58, 88, 44), sombraHoja = mat('#1b2814', { roughness: 1 }), corteza = piedra('#6d5a47'), macetero = piedra('#8f9499'), barro = piedra('#a9a297');
    const copa = (x, y, z, a, h, m, irregular = 0.09) => { for (const [k, material] of [[0.93, sombraHoja], [1.02, m]]) { const g = new THREE.SphereGeometry(1, FINO ? 28 : 20, FINO ? 20 : 15), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), q = 1 + irregular * (sin(X * 6.1 + x) * cos(Z * 5.3 + z) + 0.7 * sin(Y * 8 + X * 4 + z)); p.setXYZ(i, X * a * k * q, Y * h * k * q, Z * a * k * q); u.setXY(i, u.getX(i) * Math.round(max(2, a * 4)), u.getY(i) * max(1, h * 1.8)); } g.computeVertexNormals(); const o = malla(g, material, x, y, z); o.castShadow = material === sombraHoja; escena.add(o); } const grande = m === naranjo; brotar(grande ? ramaNaranjo : ramaBoj, x, y, z, a, h, Math.round((grande ? 300 : 110) * (ligero ? 0.4 : potente ? 2.2 : 1) * min(1, a * 1.6)), grande ? 0.36 : 0.15); };
    const naranjos = [[13.9, -24.5, 1.05], [13.9, -19.8, 1.15], [13.9, -15.2, 1], [13.9, -10.4, 1.1], [13.9, 12.6, 0.95], [16.2, 19.5, 1]]; for (const [x, z, k] of naranjos) { const y = calle(x, z); poste(escena, 0.1, 0.075, 1.9 * k, corteza, x, y, z, 8); copa(x, y + 2.75 * k, z, 1.45 * k, 1.2 * k, naranjo); }
        const modelo = (...piezas) => { const g = new THREE.Group(); for (const p of piezas) g.add(p); return g; }, jardineras = [], macetas = [];
    for (const [x, z] of [[11.6, -15], [11.6, -12.6], [11.6, 12], [11.6, 15.4], [9.9, 24], [-7.6, -23.4], [2.4, -25.6], [-3.4, 24.4]]) { jardineras.push([x, SUELO, z]); copa(x, SUELO + 0.98, z, 0.5, 0.46, boj, 0.04); }
    for (let i = 0; i < 5; i++) { const z = -6.4 - i * 3.35, x = -15.3 + ((z + 2) / 23.9) * 3.3 + 1.25; macetas.push([x, SUELO, z]); copa(x, 1.42, z, 0.36, 0.34, boj, 0.04); }
    repetir(modelo(caja(0.82, 0.62, 0.82, macetero, 0, 0.31, 0), caja(0.7, 0.04, 0.7, corteza, 0, 0.615, 0, false)), jardineras); { const g = modelo(); poste(g, 0.26, 0.34, 0.55, barro, 0, 0, 0, 14); poste(g, 0.03, 0.03, 0.7, corteza, 0, 0.53, 0, 6); repetir(g, macetas); }

    // Geranios con hojas y flores sueltas: en los tiestos de los balcones y, con una gráfica buena, también en las farolas.
    if (!ligero) {
      const verdes = verde(56, 92, 40), P3 = potente ? 512 : 256, geranio = follaje({ map: textura(P3, P3, (g, w) => { g.scale(w / 256, w / 256); g.fillStyle = 'rgba(56,92,40,.02)'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) { const a = dado() * PI * 2, d = 92 * Math.sqrt(dado()), l = 0.4 + dado() * 0.6; hoja(g, 128 + cos(a) * d, 128 + sin(a) * d, a, 22 + dado() * 10, (k) => verdes(l, k)); }
        for (let i = 0; i < 11; i++) { const X = 128 + (dado() - 0.5) * 170, Y = 128 + (dado() - 0.5) * 170, l = 34 + dado() * 18; for (let k = 0; k < 9; k++) { const x = X + (dado() - 0.5) * 30, y = Y + (dado() - 0.5) * 30, a = dado() * 7; for (let j = 0; j < 5; j++) { g.fillStyle = `hsl(${346 + dado() * 10} 78% ${l + j * 2}%)`; g.beginPath(); g.ellipse(x + cos(a + j * 1.257) * 5, y + sin(a + j * 1.257) * 5, 5.4, 3.8, a + j * 1.257, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,214,190,.7)'; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); } } }) });
      if (potente) for (const [x, z] of farolas) for (const i of [1, 3]) { const a = PI / 4 + (i * PI) / 2; brotar(geranio, x + cos(a) * 0.72, SUELO + 3.88, z - sin(a) * 0.72, 0.24, 0.19, 90, 0.2); }
      escena.updateMatrixWorld(true); const sitios = tiestos.map(([g, x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z).premultiply(g.matrixWorld)), c = V(); for (const m of sitios) { c.setFromMatrixPosition(m); brotar(geranio, c.x, c.y + 0.13, c.z, 0.13, 0.1, potente ? 12 : 7, 0.2); }
      const t = modelo(); poste(t, 0.055, 0.082, 0.14, '#b5653c', 0, -0.07, 0, 10); poste(t, 0.09, 0.09, 0.025, '#bf7046', 0, 0.055, 0, 10); repetir(t, sitios);
    }
    for (const [m, l] of brotes) {
      const g = new THREE.PlaneGeometry(2, 2), o = new THREE.InstancedMesh(g, mecer(m, '.012'), l.length), haz = new Float32Array(l.length * 3), c = new THREE.Color();
      l.forEach(([mat4, d], i) => { o.setMatrixAt(i, mat4); d.toArray(haz, i * 3); const t = 0.8 + suerte() * 0.42, amarillea = suerte() ** 4 * 0.35; o.setColorAt(i, c.setRGB(t * (1 + amarillea), t, t * (1 - amarillea))); }); g.setAttribute('haz', new THREE.InstancedBufferAttribute(haz, 3)); o.castShadow = potente; o.receiveShadow = true; escena.add(o);
    }

    // ---- Lo que cae de los árboles --------------------------------------------------------------------------------------------------
    // Hojas y naranjas esparcidas por el suelo: muchas bajo los naranjos y alguna suelta que se ha llevado el aire. Nunca en la pista ni por donde se corre a buscar la bola.
    {
      const libre = (x, z) => !(abs(x) < 10.7 && abs(z) < 12) && !(abs(x) < 7.2 && z < -11 && z > -16.4) && !(x > 11.7 && x < 13.35) && x < 19 && x > -14.6 - max(0, -z) * 0.09 && z > -24 && z < 20, alto = (x, z) => (x < 12.5 ? SUELO + 0.013 : calle(x, z) - 0.018);
      const cuantas = (x, z) => { let d = 0.05 * smooth(en(basto, x * 21, z * 21)); for (const [a, b, k] of naranjos) d += 0.9 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (2.6 * k)); return min(1, d); };
      function smooth(v) { return limitar((v - 0.42) * 4, 0, 1); }
      const esparcir = (n, pon) => { for (let i = 0, v = 0; i < n && v < n * 60; v++) { const x = -15 + suerte() * 34, z = -24 + suerte() * 44; if (libre(x, z) && suerte() < cuantas(x, z)) pon(i++, x, alto(x, z), z); } };
      const plana = new THREE.PlaneGeometry(1, 1, 2, 2); plana.rotateX(-PI / 2); { const q = plana.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, (q.getX(i) ** 2 + q.getZ(i) ** 2) * 0.5); plana.computeVertexNormals(); }
      const N1 = ligero ? 170 : potente ? 1100 : 560, seca = new THREE.InstancedMesh(plana, follaje({ map: textura(64, 64, (g) => { g.fillStyle = 'rgba(190,190,190,.02)'; g.fillRect(0, 0, 64, 64); hoja(g, 32, 32, 0, 28, (l) => `rgb(${170 * l},${170 * l},${170 * l})`); }) }), N1), c = new THREE.Color(), e = new THREE.Euler(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
      esparcir(N1, (i, x, y, z) => { const t = suerte(), k = 0.055 + suerte() * 0.05; seca.setMatrixAt(i, m.compose(V(x, y, z), q.setFromEuler(e.set((suerte() - 0.5) * 0.5, suerte() * 7, (suerte() - 0.5) * 0.5)), V(k * 1.5, k, k))); seca.setColorAt(i, t < 0.45 ? c.setRGB(0.3, 0.42, 0.16) : t < 0.75 ? c.setRGB(0.62, 0.5, 0.16) : c.setRGB(0.42, 0.24, 0.1)); }); seca.receiveShadow = true; escena.add(seca);
      const caidas = []; esparcir(ligero ? 10 : 34, (i, x, y, z) => { if (x > 12.5) caidas.push([x, y + 0.036, z, suerte() * 7, 0.9 + suerte() * 0.25]); }); if (caidas.length) repetir(modelo(malla(new THREE.SphereGeometry(0.042, 12, 9), new THREE.MeshStandardMaterial({ color: '#d97a1e', roughness: 0.5 }))), caidas);
    }

    // ---- Bancos, terraza y bolardos -----------------------------------------------------------------------------------------------
    const madera = new THREE.MeshStandardMaterial({ map: pintar(256, 128, (x, y) => { const l = 0.72 + en(fibra, y * 3, x * 0.5) * 0.4 + (en(basto, x * 0.4, y * 3) - 0.5) * 0.4; return [156 * l, 104 * l, 64 * l]; }), roughness: 0.7 }), negro = mat('#1c1f21', { roughness: 0.6 });
    const bancos = [], banco = (x, z, giro) => bancos.push([x, SUELO, z, giro]); { const g = modelo(); for (const d of [0.02, 0.17, 0.32]) g.add(caja(1.8, 0.035, 0.12, madera, 0, 0.46, d)); for (const y of [0.64, 0.8]) g.add(caja(1.8, 0.11, 0.03, madera, 0, y, -0.1)); for (const s of [-0.72, 0.72]) g.add(caja(0.05, 0.05, 0.5, hierro, s, 0.42, 0.14), caja(0.05, 0.86, 0.05, hierro, s, 0.43, -0.13), caja(0.05, 0.42, 0.05, hierro, s, 0.21, 0.34));
    for (let i = 0; i < 4; i++) { const z = -8.1 - i * 3.35; banco(-15.3 + ((z + 2) / 23.9) * 3.3 + 1.05, z, PI / 2); } banco(-12.4, -24.6, 0.14); banco(3.9, -26.4, 0.14); repetir(g, bancos); }
    // Mesas con gente sentada: `giro` 0 es mirando a +z.
    const sitios = [], sentado = (x, z, giro) => sitios.push({ x, y: SUELO, z, giro }), sillas = [], mesas = [], sombrillas = []; { const s = modelo(caja(0.44, 0.04, 0.42, negro, 0, 0.45, 0), caja(0.44, 0.36, 0.035, negro, 0, 0.7, -0.21)); for (const a of [-0.19, 0.19]) for (const b of [-0.18, 0.18]) s.add(caja(0.03, 0.45, 0.03, negro, a, 0.22, b));
    for (const [x, z, giro, gente, sombra] of [[7.6, -19, 0.3, 3, 1], [5, -21.6, 0.9, 2, 1], [8.6, -23, 0.1, 2, 1], [-6.6, -20.6, 0.5, 2, 1], [-4.2, -23, 0.2, 3, 1], [-13, -18.2, 0.7, 2, 0], [1.2, 22.6, 0.4, 3, 1], [-3.2, 20.4, 0.8, 2, 1], [8.8, 22.9, 0.2, 2, 1]]) {
      mesas.push([x, SUELO, z, giro]); if (sombra) sombrillas.push([x, SUELO, z, giro]);
      for (let i = 0; i < 4; i++) { const a = (i * PI) / 2 + PI / 4 + giro, X = x + sin(a) * 0.85, Z = z + cos(a) * 0.85; sillas.push([X, SUELO, Z, a + PI]); if (i < gente) sentado(X, Z, a + PI); }
    }
    const loneta = new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 0.9, side: THREE.DoubleSide, emissive: '#f2efe6', emissiveIntensity: 0.1, userData: { noche: { emissiveIntensity: 0 } } }), t = modelo(malla(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 20), negro, 0, 0.73, 0)), q = modelo(malla(new THREE.ConeGeometry(1.55, 0.5, 8, 1, true), loneta, 0, 2.45, 0));
    poste(t, 0.035, 0.035, 0.72, negro, 0, 0, 0, 8); poste(t, 0.24, 0.24, 0.03, negro, 0, 0, 0, 14); poste(q, 0.025, 0.025, 2.5, '#d8d4ca', 0, 0, 0, 8); repetir(s, sillas); repetir(t, mesas); repetir(q, sombrillas); }
    { const g = modelo(malla(new THREE.SphereGeometry(0.075, 10, 8), hierro, 0, 0.77, 0)); poste(g, 0.075, 0.06, 0.72, hierro, 0, 0, 0, 10); repetir(g, Array.from({ length: 11 }, (_, i) => { const z = -26 + i * 5.1; return [18, calle(18, z), z]; })); }
    escena.add(malla(new THREE.CylinderGeometry(0.26, 0.24, 0.85, 14), negro, 11.5, 0.4, 3.4)); // papelera

    repetir(farola, farolas.map(([x, z]) => [x, SUELO, z]));

    // ---- Ventanas con la luz dada ----------------------------------------------------------------------------------------------------
    // Solo salen de noche: un rectángulo encendido delante de cada cristal elegido, con visillos o sin ellos.
    const dentro = [0, 1].map((visillos) => {
      const mapa = textura(128, 192, (g, w, h) => {
        const q = g.createRadialGradient(w * 0.5, h * 0.24, 4, w * 0.5, h * 0.4, h * 0.8); q.addColorStop(0, '#fff3d2'); q.addColorStop(0.35, '#f3cd8c'); q.addColorStop(1, '#8d5c2c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(70,40,20,.55)'; if (visillos) for (const s of [0, 1]) for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? 'rgba(255,240,214,.5)' : 'rgba(196,150,96,.55)'; g.fillRect(s ? w - 5 - i * 5 : i * 5, 0, 5, h); } else { g.fillRect(w * 0.1, h * 0.72, w * 0.36, h * 0.28); g.fillRect(w * 0.62, h * 0.5, w * 0.2, h * 0.06); g.fillRect(w * 0.7, h * 0.56, w * 0.03, h * 0.44); }
        g.fillStyle = '#2a1d14'; for (let i = 0; i <= 2; i++) g.fillRect((i * w) / 2 - 3, 0, 6, h); for (let i = 0; i <= 3; i++) g.fillRect(0, (i * h) / 3 - 2.5, w, 5);
      });
      const l = conLuz.filter((_, i) => i % 2 === visillos), o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: mapa }), l.length), c = new THREE.Color();
      l.forEach(([g, x, y, w, h], i) => { g.updateWorldMatrix(true, false); o.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, 1).setPosition(x, y, 0.045).premultiply(g.matrixWorld)); const t = vela(), k = 0.75 + vela() * 0.75; o.setColorAt(i, t < 0.12 ? c.setRGB(0.55 * k, 0.75 * k, 1.05 * k) : c.setRGB(k, k * (0.8 + t * 0.16), k * (0.55 + t * 0.3))); }); // alguna, azulada: la tele
      o.visible = false; escena.add(o); return o;
    });
    const luces = [...farolas.map(([x, z]) => [x, SUELO + 4.85, z, 1]), ...farolillos.map(([g, ...l]) => { g.updateWorldMatrix(true, false); return [...V(...l).applyMatrix4(g.matrixWorld), 0.22]; })]; // dónde está cada luz y cuánto alumbra

    return { sitios, SUELO, detallar, luces, noche(si) { for (const o of dentro) o.visible = si; }, farolas, suelos: [matLosa, matMarmol, matPeldano], debajo: [matLosa, matMarmol, matCalle], soplar(t) { viento.value = t; } };
  };
})((globalThis.Padel ??= {}));

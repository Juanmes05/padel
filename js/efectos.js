// Lo que se le hace a la luz y a la imagen: espejos planos del suelo y del cristal, brillo alrededor de las luces encendidas, sol y focos que se ven en el aire, y el color final.
// Cada cosa se puede quitar por separado, en `hay`: el juego va dejando las más caras cuando el equipo no llega. En móviles solo queda el color, que no cuesta nada.
(function (P) {
  const CAPA = { SUELO: 1, CRISTAL: 2, LEJOS: 3 }; // qué se ve en el espejo del suelo, en el del cristal y en el retrato de la plaza

  // ---- Retoques a los trozos de programa que comparten todos los materiales ------------------------------
  // Los efectos necesitan saber a qué distancia está cada punto. Copiar la profundidad de la gráfica sale carísimo en las sencillas, así que cada material opaco la deja escrita en la transparencia, que no se usa.
  const HONDO = 60; // metros a los que se considera «lejos»
  P.afinarLuz = function (THREE, render, ligero) {
    const C = THREE.ShaderChunk, cambia = (n, a, b) => { if (C[n].includes(b)) return; if (!C[n].includes(a)) console.error('Three.js ha cambiado: ' + n); C[n] = C[n].replace(a, b); };
    // Corrección de color: sombras algo frías y luces cálidas, más viveza donde falta, y un poco de contraste sin quemar ni cerrar nada. La pista azul y las ayudas no pasan por aquí.
    cambia('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = ACESFilmicToneMapping( color ); float l = dot( c, vec3( .2126, .7152, .0722 ) );
      c *= mix( vec3( .92, .99, 1.1 ), vec3( 1.04, 1.005, .95 ), smoothstep( .015, .5, l ) );
      float alto = max( c.r, max( c.g, c.b ) ), bajo = min( c.r, min( c.g, c.b ) ); c = max( mix( vec3( l ), c, 1. + .2 * ( 1. - ( alto - bajo ) / ( alto + .001 ) ) ), 0. );
      c = sqrt( c ); c = mix( c, c * c * ( 3. - 2. * c ), .2 ); return saturate( c * c );
    }`);
    render.toneMapping = THREE.CustomToneMapping;
    if (!ligero && !C.dithering_fragment.includes('gl_FragCoord.w')) C.dithering_fragment += `\n#ifdef OPAQUE\n\tgl_FragColor.a = min( 1., 1. / ( gl_FragCoord.w * ${HONDO.toFixed(1)} ) );\n#endif\n`;
    // Sombras: si las cuatro esquinas y el centro coinciden, no hay borde que suavizar y se ahorran las otras once lecturas. Es casi toda la imagen.
    cambia('shadowmap_pars_fragment', 'uv -= f * texelSize;\n\t\t\tshadow = (', `uv -= f * texelSize;
			float todas = texture2DCompare( shadowMap, uv - texelSize, shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + 2.0 * texelSize, shadowCoord.z ) + texture2DCompare( shadowMap, uv + 0.5 * texelSize, shadowCoord.z );
			if ( todas < 0.5 || todas > 4.5 ) shadow = todas * 0.2; else shadow = (`);
  };

  // De noche alumbran las farolas. Van escritas en el programa de cada material, con su sitio, en vez de como luces sueltas: son muchas y así cuestan muy poco.
  // Solo cuentan cuando están encendidos los focos de la pista. luces: [x, y, z, cuánto alumbra].
  P.alumbrar = function (THREE, luces, ligero) {
    const C = THREE.ShaderChunk, n = (v) => v.toFixed(3), MARCA = '// farolas'; if (C.lights_fragment_begin.includes(MARCA)) return;
    C.lights_fragment_begin = C.lights_fragment_begin.replace(/#if defined\( RE_IndirectSpecular \)\s+vec3 radiance/, (fin) => `#if defined( RE_IndirectDiffuse ) && ( NUM_SPOT_LIGHTS > 0 ) ${MARCA}
	{
		vec3 aqui = cameraPosition + geometryPosition * mat3( viewMatrix ), cara = geometryNormal * mat3( viewMatrix ), hacia; float d2, da = 0.0, brilla = 0.0;
		#ifdef STANDARD
		vec3 rebota = reflect( - geometryViewDir, geometryNormal ) * mat3( viewMatrix ); float punta = exp2( 9.0 * ( 1.0 - material.roughness ) );
		#endif
		${luces.map(([x, y, z, k]) => `hacia = vec3( ${n(x)}, ${n(y)}, ${n(z)} ) - aqui; d2 = dot( hacia, hacia ); hacia *= inversesqrt( d2 ); d2 = ${n(k)} / ( 1.5 + d2 ); da += max( 0.0, 0.2 + 0.8 * dot( cara, hacia ) ) * d2;${ligero ? '' : `
		#ifdef STANDARD
		brilla += pow( max( 0.0, dot( rebota, hacia ) ), punta ) * d2;
		#endif`}`).join('\n\t\t')}
		irradiance += vec3( 1.0, 0.6, 0.27 ) * da * 26.0;
		#ifdef STANDARD
		reflectedLight.directSpecular += vec3( 1.0, 0.6, 0.27 ) * brilla * ( punta + 2.0 ) * 0.16 * mix( material.specularColor, vec3( 1.0 ), pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 5.0 ) );
		#endif
	}
#endif

${fin}`);
    if (!C.lights_fragment_begin.includes(MARCA)) console.error('Three.js ha cambiado: lights_fragment_begin');
  };

  // Los datos que comparten los materiales que reflejan y quien dibuja los reflejos.
  P.crearEspejos = (THREE) => { const uno = () => ({ imagen: { value: null }, matriz: { value: new THREE.Matrix4() }, fuerza: { value: 0 } }); return { suelo: uno(), cristal: { ...uno(), lado: { value: 1 } } }; };

  // Para móviles: se dibuja derecho en la pantalla y las luces llevan un halo pintado, que se dibuja todo de una vez.
  // Por la tarde casi todas las sombras son de la plaza y de la pista, que no se mueven: se dibujan una vez y se guardan. En cada imagen se repone de ahí lo que taparon las personas y la bola
  // en la anterior, y se pintan ellas encima. De noche solo dan sombra ellas y va como siempre. `bultos`: lo que se mueve, con su radio y su alto. `rehacer`: si cambia la luz o algo de sitio.
  P.fijarSombras = function (THREE, render, { escena, mundo, sol, camaras, bultos }) {
    const sm = render.shadowMap, pintar = sm.render, borrar = render.clear, gl = render.getContext(), { state, properties } = render, p = new THREE.Vector3(), marco = (t) => properties.get(t).__webglFramebuffer;
    let guardada = null, encima = false, entera = true, sucias = [], probada = false, sirve = true;
    const tirar = () => { guardada?.dispose(); guardada = null; entera = true; };
    // En qué rectángulo de la sombra cae cada cosa que se mueve, con algo de margen.
    const huellas = (lado) => bultos().map(([o, radio, alto]) => {
      const c = [lado, lado, 0, 0]; for (let i = 0; i < 8; i++) { p.setFromMatrixPosition(o.matrixWorld); p.x += i & 1 ? radio : -radio; p.z += i & 2 ? radio : -radio; p.y += i & 4 ? alto : -radio; p.applyMatrix4(sol.shadow.matrix).multiplyScalar(lado); c[0] = Math.min(c[0], p.x); c[1] = Math.min(c[1], p.y); c[2] = Math.max(c[2], p.x); c[3] = Math.max(c[3], p.y); }
      return [Math.floor(c[0]) - 2, Math.floor(c[1]) - 2, Math.ceil(c[2]) + 2, Math.ceil(c[3]) + 2].map((v) => Math.max(0, Math.min(lado, v)));
    }).filter(([a, b, c, d]) => c > a && d > b);
    // Three.js borra la sombra antes de pintarla: aquí, en vez de eso, se repone.
    render.clear = function (...que) {
      const mapa = sol.shadow.map; if (!encima || render.getRenderTarget() !== mapa) return borrar.apply(render, que);
      const lado = mapa.width, prueba = !probada; if (prueba) { probada = true; while (gl.getError()); }
      state.bindFramebuffer(gl.READ_FRAMEBUFFER, marco(guardada)); for (const [a, b, c, d] of entera ? [[0, 0, lado, lado]] : sucias) gl.blitFramebuffer(a, b, c, d, a, b, c, d, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      if (prueba && gl.getError()) sirve = false; entera = false; sucias = huellas(lado); // si esta gráfica no sabe copiarlas, se hacen como siempre
    };
    sm.render = function (luces, e, camara) {
      const suya = sirve && e === escena && luces.length === 1 && luces[0] === sol && camaras.includes(camara);
      if (!suya || !sm.enabled || !(sm.autoUpdate || sm.needsUpdate)) { if (sm.enabled && (sm.autoUpdate || sm.needsUpdate)) entera = true; return pintar.call(sm, luces, e, camara); }
      const s = sol.shadow; if (!s.map) entera = true; if (guardada && guardada.width !== s.mapSize.x) tirar();
      if (!guardada) { const mapa = s.map, antes = sm.needsUpdate; s.map = null; mundo.visible = false; pintar.call(sm, luces, escena, camara); mundo.visible = true; guardada = s.map; s.map = mapa; sm.needsUpdate = antes; entera = true; }
      encima = true; pintar.call(sm, luces, mundo, camara); encima = false; if (!sirve) { entera = true; sm.needsUpdate = true; pintar.call(sm, luces, escena, camara); }
    };
    return { rehacer: tirar };
  };

  P.sinEfectos = (THREE, render, escena, textura) => ({ retratar() {}, tamano() {}, reflejable() {}, ladear() {}, ensanchar(solos) { const [a, medio, b] = this.tramos; this.halos.geometry.setDrawRange(solos ? a : 0, medio + (solos ? b : a)); }, hora(noche) { this.noche = noche; if (this.pinta) this.pinta.size = noche ? 3.4 : 2.4; },
    preparar() {
      const partes = [[], [], []], p = new THREE.Vector3(), m = new THREE.Matrix4(); escena.updateMatrixWorld(true); // como las piezas: lo de la pista de dobles, lo de siempre y lo de la de uno contra uno
      escena.traverse((o) => {
        const brillo = o.isMesh && o.material.userData?.brillo; if (!brillo) return; const a = o.geometry.attributes.position, focos = [], [n0, n1] = o.userData.tramos || [0, a.count]; // una pieza lleva varias bombillas: se separan por lo lejos que están
        for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); const f = focos.find((q) => q.distanceTo(p) < 0.45); if (f) f.lerp(p, 0.02); else { focos.push(p.clone()); focos.at(-1).parte = i < n0 ? 0 : i < n0 + n1 ? 1 : 2; } }
        for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) { m.copy(o.matrixWorld); if (o.isInstancedMesh) { const l = new THREE.Matrix4(); o.getMatrixAt(i, l); m.multiply(l); } for (const f of focos) partes[f.parte].push([[...p.copy(f).applyMatrix4(m)], brillo.map((v) => v / brillo[0])]); }
      });
      const puntos = partes.flat(), sitios = puntos.flatMap(([q]) => q), tonos = puntos.flatMap(([, q]) => q); this.tramos = partes.map((q) => q.length);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tonos, 3));
      const mapa = textura(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [d, v] of [[0, 1], [0.1, 0.85], [0.2, 0.45], [0.45, 0.17], [0.75, 0.04], [1, 0]]) r.addColorStop(d, `rgba(255,255,255,${v})`); c.fillStyle = r; c.fillRect(0, 0, 64, 64); });
      const pinta = new THREE.PointsMaterial({ map: mapa, vertexColors: true, size: 2.4, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
      pinta.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n mvPosition.xyz *= 1. - .45 / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition; if (position.y > 6.) vColor *= smoothstep(-.35, -.02, (position.y - cameraPosition.y) / distance(position, cameraPosition));'); }; // algo más cerca que la bombilla, para que no lo tape su propio farol. Los focos de la pista, que van por encima de todo, no deslumbran desde arriba
      this.pinta = pinta; this.hora(this.noche); const halos = new THREE.Points(g, pinta); halos.renderOrder = 6; halos.frustumCulled = false; escena.add(halos); this.halos = halos; this.ensanchar(false);
    },
    pintar(i, camara, x, ancho, alto) { render.setViewport(x, 0, ancho, alto); render.setScissor(x, 0, ancho, alto); render.render(escena, camara); } });

  P.crearEfectos = function (THREE, { render, escena, V, potente, espejos, entorno, bola }) {
    const { sol } = entorno, MEDIO = THREE.HalfFloatType, FINA = render.extensions.has('EXT_color_buffer_float') || render.extensions.has('EXT_color_buffer_half_float') ? MEDIO : THREE.UnsignedByteType;
    const hay = { espejos: true, aire: true, brillo: true }; // lo que se puede ir quitando, de más caro a menos

    // ---- Pasadas a pantalla completa -----------------------------------------------------------------------
    const plana = new THREE.Camera(), lamina = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); lamina.frustumCulled = false;
    const pasada = (uniforms, fragmento, extra) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv;\n' + fragmento, ...extra });
    const pasar = (material, destino) => { lamina.material = material; render.setRenderTarget(destino); render.render(lamina, plana); };
    const lienzo = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { depthBuffer: false, ...o });
    // Un lienzo donde los materiales pintan igual que en la pantalla: con el color ya terminado. Así se usan los mismos programas y se ve igual.
    const comoPantalla = (w, h, o) => { const r = lienzo(w, h, { depthBuffer: true, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', ...o }); r.isXRRenderTarget = true; return r; };

    // ---- Luces encendidas -------------------------------------------------------------------------------------
    // Una escena aparte con solo lo que da luz, tapada por lo que tenga delante. De ahí sale el halo.
    const luces = new THREE.Scene(), tapa = { value: null }, mas = { value: 1 }, trozo = { value: new THREE.Vector2() };
    // `abajo`: solo alumbra hacia abajo, así que visto desde arriba no deslumbra.
    const encendido = (color, abajo) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Vector3(...color) }, tapa, trozo, mas },
      vertexShader: 'varying float da; void main(){ vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\n' + (abajo ? 'vec3 w = (modelMatrix * p).xyz; da = smoothstep(-.35, -.02, (w.y - cameraPosition.y) / distance(w, cameraPosition));' : 'da = 1.;') + ' gl_Position = projectionMatrix * modelViewMatrix * p; }',
      fragmentShader: `uniform vec3 color; uniform sampler2D tapa; uniform vec2 trozo; uniform float mas; varying float da; void main(){ vec2 u = gl_FragCoord.xy * trozo, e = trozo * .5; float z = min(1., (1. / gl_FragCoord.w - .4) / ${HONDO.toFixed(1)}); float s = step(z, texture2D(tapa, u + e).a) + step(z, texture2D(tapa, u - e).a) + step(z, texture2D(tapa, u + vec2(e.x, -e.y)).a) + step(z, texture2D(tapa, u + vec2(-e.x, e.y)).a); gl_FragColor = vec4(color * mas * da * s * .25, 1.); }` });
    const chispa = new THREE.Mesh(bola.geometry, encendido([0.5, 0.62, 0.05])); chispa.matrixAutoUpdate = false; luces.add(chispa); // la bola, un poco: ayuda a no perderla

    // ---- Halo: se va encogiendo la imagen de las luces y se suma de vuelta, cada vez más ancha y suave ----------
    const encoger = pasada({ t: { value: null }, p: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 p; vec3 c(float x, float y) { return texture2D(t, vUv + vec2(x, y) * p).rgb; }
      void main(){ gl_FragColor = vec4((c(0., 0.) * 4. + c(-1., -1.) + c(1., -1.) + c(-1., 1.) + c(1., 1.) + (c(-2., 0.) + c(2., 0.) + c(0., -2.) + c(0., 2.)) * .5) / 10., 1.); }`);
    const crecer = pasada({ t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D t; uniform vec2 p; uniform float k; vec3 c(float x, float y) { return texture2D(t, vUv + vec2(x, y) * p).rgb; }
      void main(){ gl_FragColor = vec4((c(0., 0.) * 4. + (c(-1., 0.) + c(1., 0.) + c(0., -1.) + c(0., 1.)) * 2. + c(-1., -1.) + c(1., -1.) + c(-1., 1.) + c(1., 1.)) / 16. * k, 1.); }`, { blending: THREE.AdditiveBlending, transparent: true });

    // ---- El aire: se recorre cada mirada a trocitos y se mira si ahí da el sol -----------------------------------
    // Las sombras de árboles, postes y edificios dejan huecos oscuros entre los rayos. Los focos de la pista y las farolas también iluminan su trozo de aire.
    const focos = [[1, 8], [1, -8], [-1, 8], [-1, -8]].map(([x, z]) => new THREE.Vector4(x * 5.54, 6.8, z, -x * 0.42)), faroles = entorno.farolas.map(([x, z]) => new THREE.Vector3(x, 4.75, z));
    const PASOS = potente ? 28 : 8, aire = pasada({
      tapa, tSombra: { value: null }, rayo: { value: new THREE.Matrix3() }, aSol: { value: sol.shadow.matrix }, ojo: { value: V() }, haciaSol: { value: sol.position.clone().normalize() }, focos: { value: focos }, faroles: { value: faroles }, luce: { value: V(1, 1, 1) }, // luce: cuánto se ven en el aire el sol, los focos y las farolas
    }, `#include <packing>
      uniform sampler2D tapa, tSombra; uniform mat3 rayo; uniform mat4 aSol; uniform vec3 ojo, haciaSol, luce, faroles[${faroles.length}]; uniform vec4 focos[4];
      float azar(vec2 p) { p = floor(mod(p, 4.)); float a = mod(p.x, 2.), b = mod(p.y, 2.), c = floor(p.x * .5), d = floor(p.y * .5); return (abs(a - b) * 8. + b * 4. + abs(c - d) * 2. + d + .5) / 16.; } // reparte 16 arranques distintos en cada cuadro de 4 x 4
      void main() {
        float z = texture2D(tapa, vUv).a; vec3 r = rayo * vec3(vUv * 2. - 1., 1.); float largo = length(r), L = z * ${HONDO.toFixed(1)} * largo; r /= largo; // rayo: hacia dónde mira cada punto, a un metro de fondo
        float ini = 1.5, fin = min(L, 46.); if (r.y > .001) fin = min(fin, max(ini, (11. - ojo.y) / r.y)); else if (ojo.y > 11.) ini = max(ini, (11. - ojo.y) / r.y);
        float tramo = max(0., fin - ini) / ${PASOS.toFixed(1)}, t = ini + tramo * azar(gl_FragCoord.xy), s = 0.; vec3 f = vec3(0.);
        for (int i = 0; i < ${PASOS}; i++, t += tramo) {
          vec3 p = ojo + r * t;
          if (luce.x > 0.) { vec4 c = aSol * vec4(p, 1.); vec2 b = abs(c.xy - .5); s += (max(b.x, b.y) > .5 ? 1. : step(c.z - .001, unpackRGBAToDepth(texture2D(tSombra, c.xy)))) * exp(-max(p.y, 0.) * .13); }
          for (int k = 0; k < 4; k++) { vec3 v = p - focos[k].xyz; float d2 = dot(v, v), baja = dot(v, normalize(vec3(focos[k].w, -1., 0.))) / sqrt(d2); f += vec3(1., .93, .8) * smoothstep(.76, .97, baja) * exp(-d2 * .05) / (1.4 + d2); }
        }
        float mu = dot(r, haciaSol), fase = .36 + 2.2 * pow(max(0., mu), 5.) + .12 * mu * mu; // mirando hacia el sol el aire brilla más
        vec3 luz = vec3(1., .8, .54) * s * tramo * fase * .0024 * luce.x + f * tramo * .13 * luce.y;
        for (int k = 0; k < ${faroles.length}; k++) { vec3 v = faroles[k] - ojo; float b = dot(v, r), h = sqrt(max(.35, dot(v, v) - b * b)); luz += vec3(1., .6, .25) * (atan((L - b) / h) + atan(b / h)) / h * .011 * luce.z * smoothstep(5., 0., h); }
        gl_FragColor = vec4(luz, z);
      }`);
    // Promedia los 16 arranques, sin mezclar lo que está cerca con lo que está lejos.
    const alisar = pasada({ t: { value: null }, p: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 p; void main(){ vec4 m = texture2D(t, vUv); vec3 s = vec3(0.); float n = 0.;
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec4 q = texture2D(t, vUv + (vec2(x, y) + .5) * p); float k = 1. / (1. + 60. * abs(q.a - m.a) / (m.a + .02)); s += q.rgb * k; n += k; } gl_FragColor = vec4(s / n, m.a); }`);

    // ---- Todo junto --------------------------------------------------------------------------------------------
    const juntar = pasada({ tColor: { value: null }, tAire: { value: null }, tHalo: { value: null }, pColor: { value: new THREE.Vector2() }, pAire: { value: new THREE.Vector2() }, nAire: { value: new THREE.Vector2() }, que: { value: new THREE.Vector3() } }, `
      uniform sampler2D tColor, tAire, tHalo; uniform vec2 pColor, pAire, nAire; uniform vec3 que;
      void main() {
        vec4 t = texture2D(tColor, vUv); if (que.z > 0.) t = (texture2D(tColor, vUv + pColor) + texture2D(tColor, vUv - pColor) + texture2D(tColor, vUv + vec2(pColor.x, -pColor.y)) + texture2D(tColor, vUv + vec2(-pColor.x, pColor.y))) * .25; vec3 c = t.rgb; float a = t.a;
        if (que.z < 0.) { vec3 p = texture2D(tColor, vUv + vec2(pColor.x, 0.)).rgb, q = texture2D(tColor, vUv - vec2(pColor.x, 0.)).rgb, r = texture2D(tColor, vUv + vec2(0., pColor.y)).rgb, s = texture2D(tColor, vUv - vec2(0., pColor.y)).rgb; c = clamp(c + (c - (p + q + r + s) * .25) * .7, min(min(p, q), min(r, min(s, c))), max(max(p, q), max(r, max(s, c)))); } // con menos puntos que la pantalla se afila, sin pasarse
        vec3 l = c * c; // a grandes rasgos, luz en vez de color de pantalla: es donde se puede sumar
        if (que.x > 1.) l = l * (1. - .05 * a) + texture2D(tAire, vUv).rgb; // en las gráficas sencillas, sin mirar los bordes
        else if (que.x > 0.) {
          vec2 g = vUv * nAire - .5, f = fract(g); g = (floor(g) + .5) * pAire; vec3 s = vec3(0.); float n = 0.;
          for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1); vec4 t = texture2D(tAire, g + o * pAire); float k = mix(1. - f.x, f.x, o.x) * mix(1. - f.y, f.y, o.y) / (.002 + abs(t.a - a) / (a + .02)); s += t.rgb * k; n += k; }
          l = l * (1. - .05 * a) + s / max(n, 1e-5);
        }
        if (que.y > 0.) l += texture2D(tHalo, vUv).rgb;
        c = sqrt(l); vec2 m = vUv - .5; c *= 1. - .16 * smoothstep(.25, .75, dot(m, m) * 1.6); // las esquinas, un poco más oscuras
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(c, 1.);
      }`);

    // ---- Lienzos de cada vista (dos si se parte la pantalla) ------------------------------------------------------
    let medidas = null; const vistas = [];
    function montar(i) {
      const { ancho: w, alto: h, fino, suave: muestras } = medidas, v = (vistas[i] ??= { listos: [false, false], vez: 0 }), clave = [w, h, fino, muestras].join(); if (v.clave === clave) return v; soltar(v); v.clave = clave; v.listos = [false, false];
      v.color = comoPantalla(w * fino, h * fino, { samples: muestras, resolveDepthBuffer: false }); v.fino = fino > 1.01 ? 1 : fino < 0.99 ? -1 : 0;
      const e = potente ? 0.55 : 0.26; v.suelo = comoPantalla(w * e, h * e, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); v.cristal = comoPantalla(w * e, h * e, {});
      const suave = { type: FINA, format: THREE.RGBAFormat }; v.luz = lienzo(w / 2, h / 2, suave); v.halo = [4, 8, 16, 32, 64].map((k) => lienzo(w / k, h / k, suave)); v.aire = [0, 1].map(() => lienzo(w / 4, h / 4, { type: FINA })); return v;
    }
    function soltar(v) { for (const r of [v.color, v.suelo, v.cristal, v.luz, ...(v.halo || []), ...(v.aire || [])]) r?.dispose(); }

    // ---- Espejos ------------------------------------------------------------------------------------------------
    // Se dibuja la escena desde el otro lado del plano y se guarda dónde cae cada punto, para que el suelo y el cristal lo busquen ahí.
    const falsa = new THREE.PerspectiveCamera(), giro = new THREE.Matrix4(), n = V(), donde = V(), mira = V(), foco = V(), plano = new THREE.Plane(), corte = new THREE.Vector4(), q4 = new THREE.Vector4();
    const CARAS = { suelo: { punto: V(0, -0.03, 0), normal: V(0, 1, 0), capa: CAPA.SUELO, fuerza: 1 }, cristal: { punto: V(0, 0, -10), normal: V(0, 0, 1), capa: CAPA.CRISTAL, fuerza: 0.15 } }, ESQUINAS = [[-5, 0], [5, 0], [-5, 3], [5, 3]];
    function reflejar(cual, camara, destino) {
      const { punto, normal, capa } = CARAS[cual], e = espejos[cual], ojo = donde.setFromMatrixPosition(camara.matrixWorld); if (n.subVectors(ojo, punto).dot(normal) < 0.05) return false;
      giro.extractRotation(camara.matrixWorld); mira.set(0, 0, -1).applyMatrix4(giro).add(ojo); const refleja = (p) => p.addScaledVector(normal, -2 * n.subVectors(p, punto).dot(normal));
      falsa.up.set(0, 1, 0).applyMatrix4(giro).reflect(normal); falsa.position.copy(refleja(ojo)); falsa.lookAt(foco.copy(refleja(mira))); falsa.far = camara.far; falsa.updateMatrixWorld(); falsa.projectionMatrix.copy(camara.projectionMatrix);
      e.matriz.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(falsa.projectionMatrix).multiply(falsa.matrixWorldInverse);
      // Se corta por el plano del espejo: lo que hay detrás no sale.
      plano.setFromNormalAndCoplanarPoint(normal, punto).applyMatrix4(falsa.matrixWorldInverse); corte.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant); const m = falsa.projectionMatrix.elements;
      q4.set((Math.sign(corte.x) + m[8]) / m[0], (Math.sign(corte.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); corte.multiplyScalar(2 / corte.dot(q4)); m[2] = corte.x; m[6] = corte.y; m[10] = corte.z + 1; m[14] = corte.w; falsa.projectionMatrixInverse.copy(falsa.projectionMatrix).invert();
      falsa.layers.set(capa);
      if (cual === 'cristal') { // solo el rectángulo que ocupa el cristal
        let a = 1, b = 1, c = 0, d = 0; for (const [x, y] of ESQUINAS) { q4.set(x, y, punto.z, 1).applyMatrix4(e.matriz.value); if (q4.w <= 0) { a = b = 0; c = d = 1; break; } const u = q4.x / q4.w, v = q4.y / q4.w; a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); d = Math.max(d, v); }
        a = Math.max(0, a); b = Math.max(0, b); c = Math.min(1, c); d = Math.min(1, d); if (c <= a || d <= b) return false;
        const { width: w, height: h } = destino, x = Math.max(0, Math.floor(a * w) - 1), y = Math.max(0, Math.floor(b * h) - 1); destino.scissor.set(x, y, Math.min(w - x, Math.ceil((c - a) * w) + 3), Math.min(h - y, Math.ceil((d - b) * h) + 3)); destino.scissorTest = true;
      }
      const f = e.fuerza.value; e.fuerza.value = 0; render.setRenderTarget(destino); render.render(escena, falsa); e.fuerza.value = f; e.imagen.value = destino.texture; return true;
    }

    // ---- Quién sale en cada espejo ----------------------------------------------------------------------------------
    const reflejable = (o, ...capas) => o.traverse((q) => { for (const c of capas) q.layers.enable(c); });
    // Metros cuadrados de una pieza. Las menudas no salen en los espejos: no se distinguirían.
    const superficie = (o) => { const p = o.geometry.attributes.position, i = o.geometry.index, n = Math.min(i ? i.count : p.count, o.geometry.drawRange.count), a = V(), b = V(), c = V(); let s = 0; for (let k = 0; k < n; k += 3) { const [x, y, z] = [0, 1, 2].map((q) => (i ? i.getX(k + q) : k + q)); a.fromBufferAttribute(p, x); b.fromBufferAttribute(p, y).sub(a); c.fromBufferAttribute(p, z).sub(a); s += b.cross(c).length() / 2; } if (o.isInstancedMesh) { const m = new THREE.Matrix4(); o.getMatrixAt(0, m); s *= o.count * m.getMaxScaleOnAxis() ** 2; } return s; };
    // El espejo está en el cristal del fondo que se tiene enfrente, y en él sale lo que queda de ese cristal para acá.
    const enfrente = []; function ladear(s) { CARAS.cristal.punto.z = -10 * s; CARAS.cristal.normal.z = s; for (const [o, { min, max }] of enfrente) { const z = s > 0 ? max.z : -min.z; if (z > -9.5 && (potente || z > 8)) o.layers.enable(CAPA.CRISTAL); else o.layers.disable(CAPA.CRISTAL); } for (const v of vistas) v.listos = [false, false]; }
    function preparar() {
      const suelos = new Set(entorno.suelos), cristales = new Set(entorno.cristales), { grupo } = entorno.publico;
      escena.traverse((o) => {
        for (const m of [o.material].flat()) if (m?.transparent && m.blending === THREE.NormalBlending) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // lo transparente no toca la distancia que hay apuntada
        if (o.isLight) { o.layers.enableAll(); return; } if (!o.isMesh || cristales.has(o.material)) return; let r = o; while (r && r !== grupo && r !== entorno.mundo) r = r.parent; if (r === entorno.mundo) return;
        const { brillo, abajo } = o.material.userData; if (brillo) { const l = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, encendido(brillo, abajo), 0) : new THREE.Mesh(o.geometry, encendido(brillo, abajo)); if (o.isInstancedMesh) { l.instanceMatrix = o.instanceMatrix; l.count = o.count; } l.matrixAutoUpdate = false; l.matrix.copy(o.matrixWorld); l.frustumCulled = false; luces.add(l); if (potente) o.layers.enable(CAPA.SUELO); }
        const caja = new THREE.Box3().setFromObject(o), grande = superficie(o) > 14, piso = suelos.has(o.material); if (entorno.debajo.includes(o.material)) o.renderOrder = 1; const bajo = caja.max.y < 0.12;
        if (r === grupo) { if (potente) o.layers.enable(CAPA.SUELO); return; }
        if (!piso && !bajo && grande) o.layers.enable(CAPA.SUELO);
        if (piso) o.layers.enable(CAPA.CRISTAL); else if (!bajo && grande && o.parent !== entorno.grada) enfrente.push([o, caja]);
        if (!piso && !entorno.cierre.includes(o.material)) o.layers.enable(CAPA.LEJOS); if (piso) o.layers.enable(CAPA.LEJOS);
      });
      luces.updateMatrixWorld(true); ladear(1);
    }
    // La pista de uno contra uno es más estrecha: los focos y el cristal del fondo están en otro sitio.
    function ensanchar(solos) { const W = solos ? P.C.SOLOS : P.C.DOBLES; for (const f of focos) f.x = Math.sign(f.x) * (W + 0.54); for (const e of ESQUINAS) e[0] = Math.sign(e[0]) * W; for (const v of vistas) v.listos = [false, false]; }
    let deNoche = false; // de noche no hay sol: el aire se ve bajo los focos y alrededor de las farolas
    function hora(noche) { deNoche = noche; aire.uniforms.luce.value.set(...(noche ? [0, 1.5, 2.4] : [1, 1, 1])); mas.value = noche ? 1.35 : 1; for (const v of vistas) v.listos = [false, false]; }
    // Un retrato de la plaza en un cubo, cada vez que cambia la hora, para los cristales que no tienen espejo propio.
    let retrato = null;
    function retratar() {
      retrato?.dispose(); const cubo = retrato = new THREE.WebGLCubeRenderTarget(potente ? 512 : 256, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); cubo.isXRRenderTarget = true;
      const c = new THREE.CubeCamera(0.3, 400, cubo); c.position.set(0, 2.2, 0); for (const k of c.children) k.layers.set(CAPA.LEJOS); render.shadowMap.needsUpdate = true; c.update(render, escena); entorno.plazaVista.value = cubo.texture;
    }

    // ---- Una imagen -----------------------------------------------------------------------------------------------------
    render.shadowMap.autoUpdate = false;
    // i: qué vista es · x, ancho, alto: su sitio en la pantalla, en puntos de la página.
    function pintar(i, camara, x, ancho, alto) {
      const v = montar(i), U = juntar.uniforms, limpiar = render.autoClear; camara.updateMatrixWorld(); render.setScissorTest(false);
      // Los espejos se turnan: en cada imagen se renueva uno de los dos.
      if (hay.espejos) { const cual = ['suelo', 'cristal']; for (let k = 0; k < 2; k++) if (!v.listos[k] || v.vez % 2 === k) { v[cual[k] + 'Vale'] = reflejar(cual[k], camara, v[cual[k]]); (v.matrices ??= [new THREE.Matrix4(), new THREE.Matrix4()])[k].copy(espejos[cual[k]].matriz.value); v.listos[k] = true; } v.vez++;
        cual.forEach((c, k) => { espejos[c].imagen.value = v[c].texture; espejos[c].matriz.value.copy(v.matrices[k]); espejos[c].fuerza.value = v[c + 'Vale'] ? CARAS[c].fuerza : 0; }); }
      else espejos.suelo.fuerza.value = espejos.cristal.fuerza.value = 0;
      render.shadowMap.needsUpdate = true; render.setRenderTarget(v.color); render.render(escena, camara);

      render.autoClear = false; tapa.value = v.color.texture; const p = camara.projectionMatrix.elements, c = camara.matrixWorld.elements, X = 1 / p[0], Y = 1 / p[5]; aire.uniforms.rayo.value.set(c[0] * X, c[4] * Y, -c[8], c[1] * X, c[5] * Y, -c[9], c[2] * X, c[6] * Y, -c[10]); aire.uniforms.ojo.value.setFromMatrixPosition(camara.matrixWorld);
      if (hay.aire && (deNoche || sol.shadow.map)) { aire.uniforms.tSombra.value = sol.shadow.map?.texture ?? null; aire.uniforms.aSol.value = sol.shadow.matrix; pasar(aire, v.aire[0]); alisar.uniforms.t.value = v.aire[0].texture; alisar.uniforms.p.value.set(1 / v.aire[0].width, 1 / v.aire[0].height); pasar(alisar, v.aire[1]); U.tAire.value = v.aire[1].texture; U.pAire.value.copy(alisar.uniforms.p.value); U.nAire.value.set(v.aire[0].width, v.aire[0].height); }
      if (hay.brillo) {
        chispa.visible = bola.visible; chispa.matrix.copy(bola.matrixWorld); chispa.matrixWorld.copy(bola.matrixWorld); trozo.value.set(1 / v.luz.width, 1 / v.luz.height); render.autoClear = true; render.setRenderTarget(v.luz); render.render(luces, camara); render.autoClear = false;
        let de = v.luz; for (const h of v.halo) { encoger.uniforms.t.value = de.texture; encoger.uniforms.p.value.set(1 / de.width, 1 / de.height); pasar(encoger, h); de = h; }
        for (let k = v.halo.length - 1; k > 0; k--) { crecer.uniforms.t.value = v.halo[k].texture; crecer.uniforms.p.value.set(1 / v.halo[k].width, 1 / v.halo[k].height); crecer.uniforms.k.value = 0.85; pasar(crecer, v.halo[k - 1]); } U.tHalo.value = v.halo[0].texture;
      }
      U.tColor.value = v.color.texture; U.pColor.value.set((v.fino < 0 ? 0.8 : 0.5) / v.color.width, (v.fino < 0 ? 0.8 : 0.5) / v.color.height); U.que.value.set(!hay.aire ? 0 : potente ? 1 : 2, hay.brillo ? 1 : 0, v.fino);
      render.setRenderTarget(null); render.setViewport(x, 0, ancho, alto); pasar(juntar, null); render.autoClear = limpiar;
    }

    return {
      preparar, retratar, hora, ladear, ensanchar, reflejable: (o) => reflejable(o, CAPA.CRISTAL), pintar,
      tamano(ancho, alto, fino, cuantas, suave = 4) { medidas = { ancho, alto, fino, suave }; if (cuantas < 2 && vistas[1]) { soltar(vistas[1]); vistas.length = 1; } },
      hay, vistas,
    };
  };
})((globalThis.Padel ??= {}));

// Texturas PBR hechas por código. Junto a cada dibujo de color se pinta otro que dice cómo es la superficie, y de él la tarjeta gráfica saca de una vez
// el relieve (rojo y verde), lo áspera que es (azul) y lo poco que le llega la luz en juntas y rincones (alfa).
// En ese segundo dibujo: rojo, la altura; verde, la aspereza; azul, un número por pieza (losa, adoquín, cristal), para que cada una quede un pelo ladeada.
(function (P) {
  P.crearMateria = function (THREE, { render, nitido }) {
    const camara = new THREE.Camera(), hoja = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const horno = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, uniforms: { mapa: { value: null }, paso: { value: new THREE.Vector2() }, cuesta: { value: 1 }, hueco: { value: 1 }, nivel: { value: 3 }, ladeo: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D mapa; uniform vec2 paso; uniform float cuesta, hueco, nivel, ladeo; varying vec2 vUv;
        float h(float x, float y) { return texture2D(mapa, vUv + vec2(x, y) * paso).r; }
        void main() {
          vec4 c = texture2D(mapa, vUv); float a = h(-1., -1.), b = h(0., -1.), d = h(1., -1.), e = h(-1., 0.), f = h(1., 0.), g = h(-1., 1.), i = h(0., 1.), j = h(1., 1.);
          vec2 n = -vec2((d + 2. * f + j) - (a + 2. * e + g), (g + 2. * i + j) - (a + 2. * b + d)) * cuesta; n *= min(1., 1.2 / max(length(n), .001));
          if (c.b > .02) n += (vec2(fract(c.b * 71.3), fract(c.b * 43.7)) - .5) * ladeo;
          float media = textureLod(mapa, vUv, nivel).r * .6 + textureLod(mapa, vUv, nivel + 1.6).r * .4;
          gl_FragColor = vec4(normalize(vec3(n, 1.)).xy * .5 + .5, c.g, 1. - clamp((media - c.r) * hueco, 0., .75));
        }` });
    const pieza = new THREE.Mesh(hoja, horno); pieza.frustumCulled = false;

    return {
      // Un segundo lienzo `escala` veces el tamaño del de color. Se pinta igual que él, en su `m`.
      lienzo(w, h, alto = 128, aspereza = 232) { const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w)); c.height = Math.max(4, Math.round(h)); const m = c.getContext('2d'); m.fillStyle = `rgb(${alto},${aspereza},0)`; m.fillRect(0, 0, c.width, c.height); return m; },
      // ppm: puntos por metro · alto: metros entre el negro y el blanco · fuerza: cuánto se exagera · ladeo: lo que se tuerce cada pieza.
      cocer(m, { ppm, alto = 0.3, fuerza = 1, ladeo = 0, repite = false, rincon = 1 }) {
        const { width: w, height: h } = m.canvas, t = new THREE.CanvasTexture(m.canvas), u = horno.uniforms; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (repite) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        const r = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: nitido }); if (repite) r.texture.wrapS = r.texture.wrapT = THREE.RepeatWrapping;
        u.mapa.value = t; u.paso.value.set(1 / w, 1 / h); u.cuesta.value = (alto * ppm * fuerza) / 8; u.hueco.value = alto * 9 * rincon; u.nivel.value = Math.max(1, Math.log2(0.1 * ppm)); u.ladeo.value = ladeo;
        const antes = render.getRenderTarget(); render.setRenderTarget(r); render.render(pieza, camara); render.setRenderTarget(antes); t.dispose(); m.canvas.width = m.canvas.height = 1; return r.texture;
      },
    };
  };
})((globalThis.Padel ??= {}));

// Jugadores y público: visten los cuerpos de cuerpo.js, les ponen esqueleto y los mueven según el estado del partido.
(function (P) {
  const { cuerpo, gestos } = P, { HUESOS, LARGO, CADERA, CABEZA, COLETA } = cuerpo;

  // En el orden de `partido.todos`: tú, tu compañera, rival de drive y rival de revés.
  const ELENCO = [
    { tipo: 'hombre', pelo: 'corto', gorra: 'cinta', piel: '#c98d68', cabello: '#2b1a12', camiseta: '#f4f5f3', pantalon: '#c4492a', detalle: '#c4492a', zapatilla: '#f1f1ee', tocado: '#c4492a', dorsal: '7', barba: 0.55, pala: '#d3e41c' },
    { tipo: 'mujer', pelo: 'coleta', gorra: 'cinta', piel: '#dba888', cabello: '#8a5a2c', camiseta: '#f4f5f3', pantalon: '#1b6c9e', detalle: '#1b6c9e', zapatilla: '#e9f3f7', tocado: '#1b6c9e', dorsal: '11', barba: 0, pala: '#3fa9cf' },
    { tipo: 'hombre', pelo: 'corto', gorra: 'gorra', piel: '#8f5a3c', cabello: '#120d0b', camiseta: '#6d2756', pantalon: '#ece6da', detalle: '#e0a32e', zapatilla: '#f2efe8', tocado: '#ece6da', dorsal: '4', barba: 0.75, pala: '#e0a32e' },
    { tipo: 'hombre', pelo: 'corto', gorra: null, piel: '#d39c78', cabello: '#4a2814', camiseta: '#6d2756', pantalon: '#241529', detalle: '#e0a32e', zapatilla: '#2a2430', tocado: '#e0a32e', dorsal: '9', barba: 0.2, pala: '#e8663a' },
  ];
  // El público sale de unos pocos cuerpos con menos detalle, colocados en posturas distintas.
  const GENTE = [{ tipo: 'hombre', pelo: 'corto' }, { tipo: 'mujer', pelo: 'coleta' }, { tipo: 'hombre', pelo: 'corto', gorra: 'gorra' }];
  P.ELENCO = ELENCO;
  // Se piden cuanto antes: mientras llega Three.js ya se están haciendo.
  P.pedirCuerpos = () => cuerpo.fabricar([...ELENCO.map(({ tipo, pelo, gorra }, i) => ({ tipo, pelo, gorra, escala: i < 2 ? 1.6 : 2 })), ...GENTE.map((g) => ({ ...g, escala: 5 }))]); // los rivales y la grada se ven de lejos

  // Color de cada punto del cuerpo según su zona y su sitio en la postura de reposo: costuras, dorsal, ojos, barba...
  const GLSL = `
    varying vec3 vRep; varying float vZona, vOclu; float gRug, gRelieve;
    uniform vec3 cPiel, cPelo, cCamiseta, cPantalon, cDetalle, cZapatilla, cTocado; uniform float uBarba, uManga; uniform sampler2D tDorsal;
    float azar(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float ruido(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(azar(i), azar(i + vec3(1,0,0)), f.x), mix(azar(i + vec3(0,1,0)), azar(i + vec3(1,1,0)), f.x), f.y), mix(mix(azar(i + vec3(0,0,1)), azar(i + vec3(1,0,1)), f.x), mix(azar(i + vec3(0,1,1)), azar(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float zonaElip(vec2 p, vec2 c, vec2 r, float b) { return 1. - smoothstep(1. - b, 1. + b, length((p - c) / r)); }
    vec3 vestir(vec3 p, float z) {
      float ax = abs(p.x); vec3 c; gRug = .85; gRelieve = 0.;
      if (z < .5 || z > 6.5) { // piel, con la cara pintada
        c = cPiel * (.93 + .14 * ruido(p * 34.)); gRug = .56;
        c = mix(c, c * vec3(1.08, .8, .74), .5 * smoothstep(.05, .0, abs(p.y - .443)) * step(p.y, .6));
        if (z > 6.5) {
          vec3 q = p - vec3(${CABEZA.map((v) => v.toFixed(4)).join()}); float a = abs(q.x), frente = smoothstep(-.045, -.075, q.z);
          c = mix(c, c * vec3(1.12, .74, .68), .45 * zonaElip(vec2(a, q.y), vec2(.043, -.024), vec2(.027, .02), .6) * frente);
          c = mix(c, c * vec3(1.05, .82, .76), .4 * zonaElip(vec2(a, q.y), vec2(0., -.02), vec2(.014, .014), .6) * frente);
          float barba = smoothstep(-.03, -.055, q.y + .35 * max(0., a - .03) * -1.) * smoothstep(-.135, -.1, q.y) * smoothstep(.03, -.01, q.z);
          barba = max(barba, .9 * zonaElip(vec2(a, q.y), vec2(.0, -.044), vec2(.027, .008), .5) * frente);
          c = mix(c, cPelo * 1.2, uBarba * barba * (.55 + .45 * ruido(p * 420.)));
          c = mix(c, cPiel * vec3(.86, .5, .47), .75 * zonaElip(vec2(a, q.y), vec2(0., -.0608), vec2(.021, .0092), .25) * frente);
          c = mix(c, c * .28, zonaElip(vec2(a, q.y), vec2(0., -.0612), vec2(.0205, .0012), .4) * frente);
          c = mix(c, c * .62, .8 * zonaElip(vec2(a, q.y), vec2(.0315, .008), vec2(.0185, .0125), .45) * frente);
          vec2 e = vec2(a - .0315, q.y - .0055); float ojo = zonaElip(e, vec2(0.), vec2(.0122, .0048), .12) * frente;
          c = mix(c, vec3(.78, .75, .72), ojo); c = mix(c, vec3(.045, .025, .016), ojo * (1. - smoothstep(.0046, .0056, length(e))));
          c = mix(c, vec3(.03, .02, .018), .85 * zonaElip(e, vec2(0., .0048), vec2(.0138, .0019), .3) * frente); gRug = mix(gRug, .15, ojo);
          c = mix(c, cPelo * .8, .88 * zonaElip(vec2(a, q.y - .0285 + 5. * (a - .03) * (a - .03)), vec2(.0315, 0.), vec2(.0185, .0036), .4) * frente);
          c *= 1. - .6 * zonaElip(vec2(a, q.y), vec2(.0065, -.0335), vec2(.0036, .0022), .4) * frente;
        }
      } else if (z < 1.5) { // camiseta técnica: costadillos, puños y cuello de otro color, dorsal y escudo
        float t = (ax - uManga) * .77 - (p.y - 1.402) * .638;
        c = cCamiseta; c = mix(c, cDetalle, smoothstep(.004, 0., abs(p.z - .004) - .03 + .06 * smoothstep(1.0, 1.24, p.y)) * smoothstep(.09, .1, ax) * step(p.y, 1.27));
        c = mix(c, cDetalle, smoothstep(.003, 0., .022 - t + uPuno) * step(.17, ax)); c = mix(c, cDetalle, smoothstep(.003, 0., length(p - vec3(0., 1.455, -.004)) - .08));
        if (p.z > .02) { vec4 d = texture2D(tDorsal, vec2(uEspejo * p.x / .24 + .5, (p.y - 1.13) / .24)); if (ax < .12 && abs(p.y - 1.25) < .12) c = mix(c, cDetalle, d.r); }
        else c = mix(c, cDetalle, zonaElip(vec2(uEspejo * p.x, p.y), vec2(-.075, 1.335), vec2(.016, .02), .1));
        gRug = .9; gRelieve = .0042 * (ruido(p * vec3(26., 17., 26.)) + .5 * ruido(p * vec3(52., 40., 52.) + 7.)); c *= .95 + .1 * ruido(p * 300.);
      } else if (z < 2.5) {
        c = cPantalon; float lado = smoothstep(.004, 0., abs(p.z) - .013) * step(.145 + .14 * (.87 - p.y), ax); c = mix(c, cDetalle * (dot(cDetalle - cPantalon, cDetalle - cPantalon) < .01 ? 3. : 1.), lado);
        gRug = .82; gRelieve = .0045 * (ruido(p * vec3(24., 15., 24.) + 3.) + .5 * ruido(p * 50.)); c *= .94 + .12 * ruido(p * 260.);
      } else if (z < 3.5) { c = vec3(.86, .86, .84) * (.9 + .12 * sin(p.y * 900.) * .5 + .05 * ruido(p * 200.)); c = mix(c, cDetalle, smoothstep(.003, 0., abs(p.y - .13) - .006)); gRug = .95; }
      else if (z < 4.5) {
        c = cZapatilla; float suela = smoothstep(-.056, -.06, p.y); vec3 q = vec3(ax - .1, p.y, p.z);
        c = mix(c, cDetalle, smoothstep(.003, 0., abs(q.y + .03 - .35 * (q.z + .02)) - .008) * step(-.09, q.z) * smoothstep(.026, .032, abs(q.x))); // banda lateral
        c = mix(c, c * .55, smoothstep(.2, .5, sin(q.z * 420.)) * step(abs(q.x), .02) * step(-.105, q.z) * step(q.z, -.02) * step(-.05, q.y)); // cordones
        c = mix(c, vec3(.82, .82, .8), suela); c = mix(c, vec3(.32, .14, .07), smoothstep(-.074, -.077, p.y)); gRug = .6;
      } else if (z < 5.5) { float m = ruido(vec3(p.x * 150. + p.z * 40., p.y * 22., p.z * 90. - p.x * 30.)); c = cPelo * (.55 + .95 * m); gRug = .48; gRelieve = .003 * m; }
      else { c = cTocado * (.95 + .1 * ruido(p * 380.)); gRug = .86; }
      return c;
    }`;

  P.crearJugadores = function (THREE, { V, malla, mat, textura, calma }) {
    const ARRIBA = V(0, 1, 0), zonas = 'attribute float zona, oclu; varying vec3 vRep; varying float vZona, vOclu;\n';
    const lineal = (c) => ({ value: new THREE.Color(c) });

    function vestido(uniformes, publico) {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.8, envMapIntensity: 0.8 });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniformes);
        // En el público los colores van con cada persona; en los jugadores, con el material.
        const CADA = ['cPiel', 'cPelo', 'cCamiseta', 'cPantalon'], porPersona = publico ? CADA.map((n) => [`attribute vec3 i${n}; varying vec3 ${n};\n`, `${n} = i${n};`]) : [];
        s.vertexShader = zonas + (publico ? 'attribute vec3 reposo;\n' : '') + porPersona.map((x) => x[0]).join('') + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vRep = ${publico ? 'reposo' : 'position'}; vZona = zona; vOclu = oclu; ${porPersona.map((x) => x[1]).join(' ')}`);
        const g = publico ? GLSL.replace('uniform vec3 cPiel, cPelo, cCamiseta, cPantalon, cDetalle', 'varying vec3 cPiel, cPelo, cCamiseta, cPantalon; uniform vec3 cDetalle') : GLSL;
        s.fragmentShader = g.replace('uniform float uBarba', 'uniform float uPuno, uEspejo, uBarba') + '\n' + s.fragmentShader
          .replace('#include <color_fragment>', 'diffuseColor.rgb = vestir(vRep, floor(vZona + .5));')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRug;')
          .replace('#include <normal_fragment_maps>', publico ? '' : `
#if NUM_SPOT_LIGHTS > 0
 gRelieve *= .3; // con los focos encima, las arrugas parecían manchas
#endif
 if (gRelieve > 0.) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
              vec3 g = sign(det) * (dFdx(gRelieve) * r1 + dFdy(gRelieve) * r2); normal = normalize(abs(det) * normal - g); }`)
          .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vOclu; reflectedLight.indirectSpecular *= vOclu * vOclu; reflectedLight.directDiffuse *= .55 + .45 * vOclu;
              if (vZona < .5 || vZona > 6.5) reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.09, .035, .02) * (1. - abs(dot(normal, normalize(vViewPosition))));`); // la piel deja pasar algo de luz en el borde
      };
      m.customProgramCacheKey = () => (publico ? 'publico' : 'jugador');
      return m;
    }
    const dorsal = (n) => { const t = textura(256, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '700 210px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, w / 2, h / 2 + 14); }); t.colorSpace = THREE.NoColorSpace; return t; };
    const uniformes = (r, medidas) => ({ cPiel: lineal(r.piel), cPelo: lineal(r.cabello), cCamiseta: lineal(r.camiseta), cPantalon: lineal(r.pantalon), cDetalle: lineal(r.detalle), cZapatilla: lineal(r.zapatilla), cTocado: lineal(r.tocado), uBarba: { value: r.barba }, uManga: { value: medidas.hombro }, uPuno: { value: medidas.manga - 0.035 }, uEspejo: { value: 1 }, tDorsal: { value: r.dorsal ? dorsal(r.dorsal) : null } });

    // ---- Esqueleto ----------------------------------------------------------------------------
    // Una postura `J` dice dónde está cada articulación; de ahí sale la matriz de cada hueso.
    const Q = (e, a) => new THREE.Quaternion().setFromAxisAngle(e, a), m4 = new THREE.Matrix4(), UNO = V(1, 1, 1);
    const ortogonal = (v, eje) => v.addScaledVector(eje, -v.dot(eje)).normalize();
    function matrices(J, poner) {
      const giro = (n, o, q) => poner(n, m4.compose(o, q, UNO)), ejes = (n, o, y, z) => poner(n, m4.makeBasis(y.clone().cross(z), y, z).setPosition(o));
      for (const n of ['pelvis', 'espina', 'pecho', 'cabeza', 'coleta', 'pieD', 'pieI']) giro(n, ...J[n]);
      for (const L of ['D', 'I']) for (const [a, b, lado] of [['brazo', 'ante', J['b' + L]], ['muslo', 'pierna', J['p' + L]]]) {
        const [p, q, r, perp] = lado, u = q.clone().sub(p).normalize(), v = r.clone().sub(q).normalize();
        ejes(a + L, p, u, ortogonal(perp.clone(), u)); ejes(b + L, q, v, ortogonal(perp.clone(), v));
      }
      ejes('manoD', ...J.manoD); ejes('manoI', ...J.manoI);
    }
    // Articulación de dos huesos: codo (o rodilla), mano (o pie) alcanzable y hacia dónde dobla.
    function doblar(raiz, fin, a, b, polo) {
      const d = fin.clone().sub(raiz), L = Math.min(d.length(), a + b - 0.002), dir = d.normalize();
      const cos = Math.min(1, (a * a + L * L - b * b) / (2 * a * L)), alto = a * Math.sqrt(Math.max(0, 1 - cos * cos)), perp = ortogonal(polo.clone(), dir);
      return [raiz, raiz.clone().addScaledVector(dir, a * cos).addScaledVector(perp, alto), raiz.clone().addScaledVector(dir, L), perp];
    }
    const inversas = (medidas) => { const r = cuerpo.reposo(medidas), v = (a) => V(...a); return HUESOS.map((n) => new THREE.Matrix4().makeBasis(v(r[n].x), v(r[n].y), v(r[n].z)).setPosition(v(r[n].o)).invert()); };
    const geometria = (c) => {
      const g = new THREE.BufferGeometry(), pon = (n, a, t) => g.setAttribute(n, new THREE.BufferAttribute(a, t));
      pon('position', c.pos, 3); pon('normal', c.nor, 3); pon('zona', c.zona, 1); pon('oclu', c.oclu, 1); g.setIndex(new THREE.BufferAttribute(c.tri, 1)); return g;
    };

    // ---- Pala -----------------------------------------------------------------------------------
    // A tamaño real: 45,5 cm de punta a punta, 26 de ancho y 38 mm de grosor. El origen es la mano y el mango acaba justo detrás del puño.
    function crearPala(color) {
      const f = new THREE.Shape(), corazon = new THREE.Path();
      f.moveTo(-0.021, 0.062); f.bezierCurveTo(-0.035, 0.118, -0.128, 0.138, -0.128, 0.25); f.bezierCurveTo(-0.128, 0.346, -0.07, 0.388, 0, 0.388); f.bezierCurveTo(0.07, 0.388, 0.128, 0.346, 0.128, 0.25); f.bezierCurveTo(0.128, 0.138, 0.035, 0.118, 0.021, 0.062);
      corazon.moveTo(0, 0.094); corazon.bezierCurveTo(-0.013, 0.116, -0.03, 0.138, -0.032, 0.15); corazon.bezierCurveTo(-0.02, 0.157, 0.02, 0.157, 0.032, 0.15); corazon.bezierCurveTo(0.03, 0.138, 0.013, 0.116, 0, 0.094); f.holes.push(corazon);
      for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { const x = i * 0.027 + (k % 2 ? 0.0135 : 0), y = 0.265 + k * 0.026; if (Math.hypot(x, y - 0.265) < 0.083) { const h = new THREE.Path(); h.absarc(x, y, 0.0058, 0, Math.PI * 2); f.holes.push(h); } }
      // Todo en una sola pieza y con un solo lienzo, para que cada pala se dibuje de una vez: a la izquierda la cara y a la derecha la cinta del puño, sobre el negro del marco.
      const LADO = 512, lienzo = textura(LADO, LADO, (c, W) => {
        const w = W / 2, h = W; c.fillStyle = '#1a1b1f'; c.fillRect(0, 0, W, W);
        c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); // carbono, con el dibujo de la marca en el centro
        c.fillStyle = '#17181b'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 64; i++) for (let k = 0; k < 128; k++) if ((i + k) % 2) c.fillRect(i * 4, k * 4, 4, 4);
        c.fillStyle = color; c.beginPath(); c.moveTo(0, h * 0.02); c.lineTo(w, h * 0.02); c.lineTo(w, h * 0.3); c.lineTo(w / 2, h * 0.52); c.lineTo(0, h * 0.3); c.fill(); c.lineWidth = 10; c.strokeStyle = color; c.beginPath(); c.moveTo(0, h * 0.38); c.lineTo(w / 2, h * 0.6); c.lineTo(w, h * 0.38); c.stroke(); c.restore();
        c.save(); c.beginPath(); c.rect(288, 0, 192, 320); c.clip(); c.translate(320, 32); c.scale(2, 2); c.fillStyle = '#e9e7e1'; c.fillRect(-16, -16, 96, 160); c.strokeStyle = 'rgba(60,60,60,.5)'; c.lineWidth = 3; for (let i = -4; i < 14; i++) { c.beginPath(); c.moveTo(-64, i * 13 - 13); c.lineTo(128, i * 13 + 26); c.stroke(); } c.restore();
      });
      const dentro = (v) => Math.max(0.004, Math.min(0.996, v)), CARA = (u, v) => [dentro(u / 0.26 + 0.5) / 2, dentro((v - 0.054) / 0.34)], PUNO = (u, v) => [(320 + 128 * u) / LADO, 1 - (288 - 256 * v) / LADO], MARCO = () => [0.75, 0.19];
      // Cada trozo: su forma, a qué altura va, de qué parte del lienzo sale y lo mate y metálico que es.
      const cara = new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -0.015), [tapas, canto] = cara.groups, rollo = (a, b, h, y) => new THREE.CylinderGeometry(a, b, h, 12).toNonIndexed().translate(0, y, 0);
      const trozos = [[cara, tapas, CARA, 0.38, 0], [cara, canto, MARCO, 0.32, 0.2], [rollo(0.0165, 0.0155, 0.134, 0.011), null, PUNO, 0.9, 0], [rollo(0.0185, 0.0185, 0.014, -0.056), null, MARCO, 0.32, 0.2], [rollo(0.0172, 0.0172, 0.012, 0.078), null, MARCO, 0.32, 0.2]];
      const pos = [], nor = [], uv = [], acabado = [];
      for (const [g, parte, sitio, mate, metal] of trozos) { const { position: p, normal: n, uv: u } = g.attributes, de = parte?.start ?? 0; for (let i = de; i < de + (parte?.count ?? p.count); i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(...sitio(u.getX(i), u.getY(i))); acabado.push(mate, metal); } }
      const geo = new THREE.BufferGeometry(); for (const [n, l, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['acabado', acabado, 2]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(l, t));
      const m = new THREE.MeshStandardMaterial({ map: lienzo }); m.customProgramCacheKey = () => 'pala';
      m.onBeforeCompile = (s) => {
        s.vertexShader = 'attribute vec2 acabado; varying vec2 vAcabado;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAcabado = acabado;');
        s.fragmentShader = 'varying vec2 vAcabado;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAcabado.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAcabado.y;');
      };
      return malla(geo, m);
    }

    let semillas = 0;
    // `mano` -1: zurdo. Es el mismo cuerpo visto en un espejo, con el dorsal y el escudo del derecho.
    function crear(c, ropa, mano = 1) {
      const g = new THREE.Group(), geo = geometria(c), inv = inversas(c.medidas);
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(c.hueso, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(c.peso, 4));
      const huesos = HUESOS.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; g.add(b); return b; }), telas = uniformes(ropa, c.medidas), figura = new THREE.SkinnedMesh(geo, vestido(telas));
      figura.bind(new THREE.Skeleton(huesos, inv), new THREE.Matrix4()); figura.castShadow = figura.receiveShadow = true; figura.frustumCulled = false;
      g.add(figura);
      // Cambia de ropa, de dorsal, de pala y de mano sin rehacer el cuerpo.
      const vestir = (r, mano = 1) => {
        const nuevas = uniformes(r, c.medidas); if (telas.tDorsal.value !== nuevas.tDorsal.value) telas.tDorsal.value?.dispose();
        for (const n in nuevas) telas[n].value = nuevas[n].value; telas.uEspejo.value = mano; m.mano = mano; g.scale.x = mano;
        if (m.pala !== r.pala) { if (m.raqueta) { g.remove(m.raqueta); m.raqueta.traverse((o) => { o.geometry?.dispose(); for (const q of [o.material].flat()) { q?.map?.dispose(); q?.dispose(); } }); } m.pala = r.pala; m.raqueta = crearPala(r.pala); g.add(m.raqueta); }
      };
      const quitar = () => { g.removeFromParent(); geo.dispose(); figura.material.dispose(); figura.skeleton.dispose(); };
      const m = { g, huesos, vestir, quitar, hombro: c.medidas.hombro, fase: 0, amp: 0, incl: V(), desv: V(), bajo: 0, salto: 0, alto: 0, aUnLado: 0, brinco: 9, dolor: 9, bolazo: V(), rumbo: 0, perfil: 0, mira: V(0, 0, -1), latigo: V(), palma: V(0, 0, 1), clave: '', t: 0, vista: [...LISTA], resto: LISTA.map(() => 0), sobra: LISTA.map(() => 0), ritmo: LISTA.map(() => 0), contra: null, arriba: 0, pies: null, vuelco: 0, vuelcoA: 0, hunde: 0, hundeV: 0, lado: 0, frena: 0, freno: 0, tenso: 0, acel: V(), antesV: V(), semilla: (semillas += 0.37), golpeN: -1, vario: null, animo: null, codoI: null, codoD: null, dir: V(0, 1, 0), cara: V(0, 0, 1) };
      vestir(ropa, mano); return m;
    }

    // ---- Animación --------------------------------------------------------------------------------
    const limitar = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (t) => t * t * (3 - 2 * t), rampa = (v, a, b) => suave(limitar((v - a) / (b - a), 0, 1)), amortiguar = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const plano3 = (p) => [...p.mano, ...p.dir, ...p.izq, ...gestos.TODO.map((c) => p[c])]; // la pose, en una sola lista de números
    const CORRE = plano3({ ...gestos.LISTA, mano: [0.36, 1.1, -0.2], dir: [0.1, 0.6, -0.8], izq: [-0.32, 1.1, -0.18], baja: 0.09, arco: -0.17 }), LISTA = plano3(gestos.LISTA);
    const qA = new THREE.Quaternion(), INDICE = Object.fromEntries(HUESOS.map((n, i) => [n, i]));

    // ---- Nadie pega dos veces igual ----
    // Lo que puede variar cada número de la pose (en el orden de plano3) de un golpe a otro. En el impacto no varía nada: la pala tiene que llegar a la bola.
    const VARIA = [0.05, 0.06, 0.06, 0.13, 0.13, 0.13, 0.07, 0.08, 0.07, 0.11, 0.15, 0.03, 0.05, 0.04, 0.06, 0.02, 0, 0.1, 0.03, 0.08];
    const azarDe = (s) => { const n = Math.sin(s * 127.1 + 11.7) * 43758.5453; return (n - Math.floor(n)) * 2 - 1; };
    // Cada uno tiene su manera (siempre la misma) y cada golpe, además, lo suyo.
    const variar = (m) => ({ pose: VARIA.map((a, i) => a * (0.75 * azarDe(m.semilla + i * 1.7) + 0.7 * (Math.random() * 2 - 1))), antes: 1 + 0.1 * (Math.random() * 2 - 1), tras: 1 + 0.12 * (Math.random() * 2 - 1) });

    // ---- Entre puntos ----
    // Poses sueltas: [mano, pala, mano libre, giro, peso, baja, arco, lado].
    const suelta = ([mano, dir, izq, giro = 0, peso = 0, baja = 0.03, arco = -0.03, lado = 0]) => plano3({ ...gestos.LISTA, mano, dir, izq, giro, vuelta: giro, peso, baja, arco, lado });
    const PASEO = suelta([[0.31, 0.82, -0.06], [0.12, -0.72, -0.68], [-0.29, 0.84, -0.02]]);
    const ANIMO = {
      puno: (t) => { const k = Math.exp(-1.6 * t) * Math.sin(t * 17); return suelta([[0.36, 0.92, -0.14], [0.25, -0.55, -0.8], [-0.24, 1.26 + 0.12 * k, -0.34], 0.2, 0.1, 0.09 + 0.04 * k, -0.12 + 0.05 * k]); }, // aprieta el puño
      brazos: (t) => { const k = Math.sin(t * 9) * 0.03; return suelta([[0.4, 1.84 + k, -0.12], [0.22, 0.97, 0], [-0.42, 1.88 - k, -0.1], 0, 0, 0.01, 0.07]); }, // los dos brazos arriba
      palmas: (t) => { const k = 0.05 + 0.05 * Math.cos(t * 21); return suelta([[0.15, 1.18, -0.4], [-0.62, 0.55, -0.56], [-0.06 - k, 1.32, -0.44 - k * 0.4], 0.1, 0, 0.03, -0.04]); }, // palmadas en la pala
      lamento: () => suelta([[0.2, 0.74, -0.3], [0.1, -0.85, -0.5], [-0.2, 0.74, -0.28], 0, 0.2, 0.17, -0.42]), // doblado, con las manos en las rodillas
      cabeza: () => suelta([[0.32, 0.8, -0.08], [0.08, -0.96, -0.25], [-0.27, 1, 0.06], -0.18, 0, 0.03, -0.13]), // mirando al suelo, con la mano en la cadera
      manos: (t) => { const k = rampa(t, 0, 0.25) * (1 - rampa(t, 0.7, 1.1)); return suelta([[0.34 + 0.16 * k, 0.84 + 0.14 * k, -0.1 - 0.12 * k], [0.6 * k + 0.1, -0.7 + 0.5 * k, -0.7], [-0.3 - 0.2 * k, 0.86 + 0.16 * k, -0.06 - 0.18 * k], 0.12, 0, 0.03, -0.02]); }, // "¿pero qué ha pasado?"
    };
    const alguno = (...l) => l[Math.floor(Math.random() * l.length)];
    // Cómo se toma cada uno el punto que acaba de terminar.
    function elegirAnimo(j, { gana, autor, cierre }) {
      if (gana === j.id) return cierre ? (cierre === 'juego' ? alguno('brazos', 'puno') : 'brazos') : autor === j.n ? alguno('puno', 'puno', 'brazos') : alguno('palmas', 'puno', 'palmas');
      return autor === j.n ? alguno('lamento', 'cabeza', 'manos') : alguno('cabeza', 'palmas', 'manos');
    }

    // La pose de quien está entre puntos: su reacción, el choque de palas si tiene a la pareja al lado y, si no, el paseo de vuelta.
    function entrePuntos(m, j, partido, local, v, dt) {
      const f = partido.final; m.modo = 'paseo'; m.ojos = V(-0.3, 1.1, -4); if (!f) return PASEO;
      if (m.animo?.f !== f) m.animo = { f, cual: elegirAnimo(j, f), t: -0.12 - Math.random() * 0.22, dura: 1 + Math.random() * 0.5 };
      const a = m.animo, otro = partido.parejas[j.id].find((r) => r !== j), acaba = partido.fase === 'partido'; a.t += dt;
      const p = otro && local(otro), d = p ? Math.hypot(p.x, p.z) : 9;
      if (!acaba && partido.fase === 'fin' && d < 1.8 && d > 0.5 && v < 1.4 && a.t > 0.6) { // se juntan y chocan las palas a media altura entre los dos
        const ux = p.x / d, uz = p.z / d, k = 0.05 * Math.cos(Math.min(a.t - 0.6, 0.9) * 14); m.modo = 'choque'; m.ojos = V(p.x, 1.5, p.z);
        return suelta([[p.x / 2 - ux * (0.24 + k), 1.07, p.z / 2 - uz * (0.24 + k) - 0.06], [ux * 0.8, 0.62, uz * 0.8 - 0.1], [-0.27, 0.9, -0.08], limitar(Math.atan2(-ux, -uz), -0.75, 0.75), 0, 0.03, -0.05]);
      }
      if (a.t < 0) { m.modo = 'mira'; return LISTA; }
      if (a.t < a.dura || (acaba && ['brazos', 'puno', 'cabeza'].includes(a.cual))) { if (v < 3 || a.cual === 'puno') { m.modo = a.cual; if (['lamento', 'cabeza'].includes(a.cual)) m.ojos = V(0, 0.1, -1.1); return ANIMO[a.cual](a.t); } }
      return PASEO;
    }

    // ---- Pies ----
    // Cada pie se apoya en un punto del suelo y de ahí no se mueve hasta que da el paso siguiente. Mientras se corre, los pasos los marca el compás de la carrera; parado, solo
    // se da un paso si el pie se ha quedado lejos de su sitio. Lo que se clava es la punta: el talón se levanta solo cuando el cuerpo ya ha pasado por delante.
    const PUNTA = 0.13, SUELA = 0.087, mezcla = (a, b, u) => a + (b - a) * u, vueltaCorta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const pieNuevo = () => ({ x: 0, z: 0, giro: 0, u: 1, dx: 0, dz: 0, dg: 0, alza: 0.05, sube: 0, talon: 0, lx: 0, lz: 0 }); // x, z: el punto de apoyo, en la pista · dx, dz: de dónde salió el paso · lx, lz: dónde queda visto por el jugador
    function pisar(m, j, dt, o) {
      const { casa, v, ux, uz, lat, corre, yaw, w, local, alMundo, resta, tol, brinca, aire, libre } = o, nuevo = !m.pies || Math.hypot(j.x - m.pies.jx, j.z - m.pies.jz) > 0.6 + 12 * dt;
      if (nuevo) m.pies = { D: pieNuevo(), I: pieNuevo(), fase: 0, quieto: true };
      const P2 = m.pies; P2.jx = j.x; P2.jz = j.z;
      const clavar = (f, x, z) => { const q = alMundo(x, z); f.x = q[0]; f.z = q[1]; };
      if (nuevo) for (const L of ['D', 'I']) { const [x, z] = casa[L]; clavar(P2[L], x, z); P2[L].giro = yaw[L] + w; P2[L].u = 1; }
      // Lo que recorre el cuerpo sobre cada apoyo, qué parte del paso pasa en el suelo y cuántos pasos da por segundo.
      const largo = mezcla(0.26, 0.42, rampa(v, 0.5, 4)), h = mezcla(largo, Math.min(largo, 0.25), lat * (1 - 0.5 * corre)) * Math.min(1, v / 0.6), suelo = mezcla(mezcla(0.64, 0.36, rampa(v, 1, 5)), 0.46, lat * (1 - corre) * 0.7);
      const fallo = (L) => { const f = P2[L], q = local(f); return Math.hypot(q.x - casa[L][0], q.z - casa[L][1]); };
      const mal = Math.max(P2.D.u < 1 ? 0 : fallo('D'), P2.I.u < 1 ? 0 : fallo('I')), anda = v > 0.3;
      let ritmo = anda ? Math.max(0.9, (suelo * v) / (2 * h)) : mal > tol ? 2.1 : 0; if (brinca) ritmo = Math.max(ritmo, 2.7);
      const parados = P2.D.u >= 1 && P2.I.u >= 1;
      if (ritmo && P2.quieto && parados) { // arranca: sale el pie que está peor puesto o, de lado, el de ese lado
        const cual = anda && lat > 0.6 ? (o.lado > 0 ? 'D' : 'I') : fallo('D') > fallo('I') ? 'D' : 'I'; P2.fase = cual === 'D' ? 0.999 : 0.499;
      }
      P2.quieto = !ritmo; const antes = P2.fase; P2.fase = (antes + ritmo * dt) % 1; m.fase = Math.PI * 2 * (P2.fase - (1 - suelo) / 2); // 0: el pie derecho va por el aire, a la altura del otro
      const pasa = (n) => ritmo && (antes < n ? P2.fase >= n || P2.fase < antes : P2.fase >= n && P2.fase < antes);
      const vuela = Math.max(3.4, ritmo ? ritmo / (1 - suelo) : 5); // pasos en el aire por segundo
      for (const L of ['D', 'I']) {
        const f = P2[L], [cx, cz] = casa[L]; let q = local(f);
        if (aire || (libre && L === 'D')) { // en el aire: el pie va con el cuerpo, y donde caiga, ahí se queda
          const k = 1 - Math.exp(-14 * dt); clavar(f, q.x + (cx - q.x) * k, q.z + (cz - q.z) * k); f.u = 1; f.giro += vueltaCorta(yaw[L] + w - f.giro) * k; q = local(f); f.sube = amortiguar(f.sube, 0, 20, dt);
        } else {
          if (f.u >= 1) {
            const lejos = Math.hypot(q.x - o.hx, q.z - o.hz) > 0.8, otro = P2[L === 'D' ? 'I' : 'D'];
            if ((pasa(L === 'D' ? 0 : 0.5) && (anda || brinca || fallo(L) > tol * 0.5)) || (lejos && (otro.u >= 1 || otro.u > 0.4))) {
              Object.assign(f, { u: 0, dx: f.x, dz: f.z, dg: f.giro, bx: brinca ? (Math.random() - 0.5) * 0.07 : 0, bz: brinca ? (Math.random() - 0.5) * 0.07 : 0 });
            }
          }
          if (f.u < 1) {
            f.u = Math.min(1, f.u + vuela * dt);
            // Cae delante del cuerpo, que mientras tanto sigue avanzando; si va a pararse a pegar, no se pasa de largo.
            const falta = (1 - f.u) / vuela; let ax = ux * v * falta, az = uz * v * falta, hh = h * mezcla(1, 0.55, corre);
            if (resta) { const d = Math.hypot(ax, az), D = Math.hypot(resta[0], resta[1]); if (d > D) { ax = resta[0]; az = resta[1]; } hh *= Math.min(1, Math.max(0, D - d) / 0.35); }
            const tx = cx + ax + ux * hh + (f.bx || 0), tz = cz + az + uz * hh + (f.bz || 0), s = f.u * f.u * (3 - 2 * f.u), de = local({ x: f.dx, z: f.dz }), lejos = Math.hypot(tx - de.x, tz - de.z);
            q.x = de.x + (tx - de.x) * s; q.z = de.z + (tz - de.z) * s; clavar(f, q.x, q.z);
            f.giro = f.dg + vueltaCorta(yaw[L] + w - f.dg) * s; f.sube = Math.sin(Math.PI * f.u) * Math.min(0.05 + 0.17 * corre, 0.015 + lejos * 0.28);
          } else { f.sube = 0; const g = vueltaCorta(yaw[L] + w - f.giro), de = Math.abs(g) - 0.3; if (de > 0) f.giro += Math.sign(g) * Math.min(de, 5 * dt); } // plantado, como mucho pivota sobre la punta
        }
        // El talón: se levanta cuando la cadera ya ha dejado atrás el pie, sigue levantado al llevarlo hacia delante y baja al apoyar.
        const atras = (o.hx - q.x) * ux + (o.hz - q.z) * uz, hacia = Math.max(0.25, o.frente);
        const alza = Math.max(o.talon[L], f.u < 1 ? (0.4 + 0.8 * corre) * (1 - f.u) * hacia * Math.min(1, v / 1.2) : rampa(atras, 0.1, 0.5) * mezcla(0.9, 1.15, corre) * hacia * Math.min(1, v / 1.2));
        f.talon = amortiguar(f.talon, alza, 26, dt); f.lx = q.x; f.lz = q.z;
      }
    }

    const RECOGE = { baja: 0.3, bajada: 0.35, forzado: 0.1, contra: 0.2, saque: 0, bandeja: 0.12, vibora: 0.12, dejada: 0.12, globo: 0.25, por4: 0.3, traida: 0.3 }; // cuánto encoge cada gesto cuando se pega flojo (los demás, 0,55)

    // Decide qué gesto toca y en qué instante está: { nombre, t, contacto } o null si solo espera o corre.
    function gestoActual(m, j, partido, local, saca, plan) {
      const rest = plan ? plan.t - partido.t : 9;
      if (j.contacto && j.contacto !== m.visto) { // acaba de golpear: se congela dónde fue
        const l = local(j.contacto), preparaba = j.desdeGolpe < 0.1 && m.previsto;
        m.visto = j.contacto; m.golpeado = gestos.elegirGesto(j.clase, [l.x, j.contacto.y, l.z], partido.ultimo?.efecto, { pared: j.tras, antes: preparaba || '' }); m.previsto = null; m.impacto = gestos.impacto(m.golpeado, l.toArray());
      }
      if (m.golpeado && j.desdeGolpe < 0.66 && !(plan && j.desdeGolpe > 0.3)) return { nombre: m.golpeado, t: j.desdeGolpe, contacto: m.impacto, tras: true };
      if (saca && partido.fase !== 'saque') return { nombre: 'S_saque', t: partido.fase === 'bota' ? Math.min(-0.001, partido.tFase - P.BOTE_SAQUE) : -9, contacto: gestos.impacto('S_saque', P.BOLA_SAQUE) };
      if (!plan) return null;
      const id = j.id, l = V((plan.bola.x - plan.x) * id * m.mano, plan.bola.y - m.alto, (plan.bola.z - plan.z) * id), clase = partido.prepara(j, plan);
      if (clase === 'contrapared') { if (Math.abs(m.vuelco) < 0.3 || !m.vuelcoA) m.vuelcoA = l.x < 0 ? 2.75 : -2.75; l.applyAxisAngle(ARRIBA, -m.vuelcoA); } // se vuelve hacia el lado por el que le pasa la bola y la pega mirando a su cristal
      if (rest > 0.12 || !m.previsto) m.previsto = gestos.elegirGesto(clase, [l.x, plan.bola.y, l.z], partido.intencion?.(j), { pared: plan.pared, forzada: !plan.llega && rest < 0.5, antes: m.previsto || '' });
      if (rest < 0.14) l.lerp(local(partido.bola), 1 - limitar(rest / 0.14, 0, 1)); // al final manda la bola de verdad
      return { nombre: m.previsto, t: Math.min(-0.001, -rest), contacto: gestos.impacto(m.previsto, l.toArray()) };
    }

    function animar(m, j, partido, dt) {
      const id = j.id, saca = partido.sacador === j && ['saque', 'cargando', 'bota'].includes(partido.fase);
      const plan = (j.tipo && partido.golpePrevisto(j)) || null, relajado = ['fin', 'colocar', 'partido'].includes(partido.fase) && !partido.entreno && !!(partido.final || partido.fase === 'colocar');
      // De contrapared el cuerpo entero se vuelve hacia su cristal: desde aquí todo se cuenta mirando hacia donde mira él.
      const deEspaldas = plan ? partido.prepara(j, plan) === 'contrapared' && plan.t - partido.t < 0.95 : j.clase === 'contrapared' && j.desdeGolpe < 0.3;
      m.vuelco = amortiguar(m.vuelco, deEspaldas ? m.vuelcoA : 0, deEspaldas ? 12 : 8, dt); if (Math.abs(m.vuelco) < 0.004) m.vuelco = 0;
      const w = m.vuelco, cw = Math.cos(w), sw = Math.sin(w), ex = id * m.mano; // todo se calcula como si fuera diestro
      const vx = j.vx * ex * cw - j.vz * id * sw, vz = j.vx * ex * sw + j.vz * id * cw, v = Math.hypot(vx, vz);

      // Altura: las bolas muy altas se rematan en el aire, y cuando pega el rival se da un saltito para arrancar.
      const recien = !plan && j.contacto && j.desdeGolpe < 0.3, yBola = plan ? plan.bola.y : recien ? j.contacto.y : 0;
      if (plan) m.aUnLado = Math.hypot(plan.bola.x - plan.x, plan.bola.z - plan.z); const llega = 2.28 - 0.08 * rampa(m.aUnLado, 0.4, 0.7); // hasta qué altura le da sin despegarse del suelo: menos si la bola no le cae encima
      // Lo que dura el vuelo depende de lo alto que sube, y se pega arriba del todo. Un remate fuerte por encima de 2,05 m lleva siempre algo de salto.
      const remata = plan ? partido.prepara(j, plan) === 'remate' : j.clase === 'remate', sube = Math.max(0, yBola - llega, remata ? 0.14 * rampa(yBola, llega - 0.3, llega) : 0);
      const u = (plan ? Math.max(0, plan.t - partido.t) : j.desdeGolpe) / Math.sqrt(0.02 + sube * 0.17);
      m.salto = amortiguar(m.salto, u < 1 ? sube * (1 - u * u) : 0, 45, dt);
      m.brinco += dt; const b = m.brinco < 0.24 && !calma ? Math.sin((Math.PI * m.brinco) / 0.24) : 0;
      m.alto = m.salto + b * 0.055;
      const local = (p) => { const x = (p.x - j.x) * ex, z = (p.z - j.z) * id; return V(x * cw - z * sw, (p.y ?? 0) - m.alto, x * sw + z * cw); };
      const alMundo = (x, z) => [j.x + (x * cw + z * sw) * ex, j.z + (z * cw - x * sw) * id];
      m.g.position.set(j.x, m.alto, j.z); m.g.rotation.y = (id === 1 ? 0 : Math.PI) + w * m.mano;

      // Andando, pasos cortos y brazos quietos; corriendo, zancada larga y braceo. Los que lleva el ordenador corren a su velocidad, algo menor.
      // Si la bola no es suya y no van deprisa, se mueven de lado, de cara a la red.
      const suya = partido.va?.[id] === j, trote = j.humano || relajado ? rampa(v, 2.5, 3.7) : suya ? rampa(v, 1.6, 2.6) : rampa(v, 2.5, 3.3), flojera = (m.flojera = amortiguar(m.flojera ?? 0, 1 - j.aliento, 3, dt)); // le falta el aire: respira hondo y espera encogido
      m.trote = amortiguar(m.trote ?? 0, trote, 10, dt); m.amp = amortiguar(m.amp, Math.min(0.62 + 0.38 * trote, v / 2.7) * (1 - rampa(m.salto, 0.03, 0.14)), 12, dt); m.aire = (m.aire ?? id) + dt * (3 + 3 * flojera);
      // El tronco se echa hacia donde arranca y hacia atrás al frenar. Al frenar de verdad se agacha y planta un pie por delante.
      if (dt > 0.001) { m.acel.lerp(V((vx - m.antesV.x) / dt, 0, (vz - m.antesV.z) / dt).clampLength(0, 36), 1 - Math.exp(-14 * dt)); const a = m.antesV.length(); if (a > 2.1 && a - v > 7 * dt && m.frena < 0.3) { m.frena = Math.min(1, a / 4.3); (m.frenaA ??= V()).copy(m.antesV).normalize(); const p = m.pies; m.frenaL = Math.abs(m.frenaA.x) > 0.45 ? Math.sign(m.frenaA.x) : p && (p.D.u < 1 || (p.I.u >= 1 && p.D.lz > p.I.lz)) ? 1 : -1; } m.antesV.set(vx, 0, vz); }
      m.frena *= Math.exp(-3.2 * dt); if (m.frena < 0.01) m.frena = 0; m.freno = amortiguar(m.freno, m.frena, 14, dt);
      m.incl.lerp(V(vx * 0.022 + m.acel.x * 0.0045, 0, vz * 0.022 + m.acel.z * 0.0045), 1 - Math.exp(-10 * dt));
      m.tenso = amortiguar(m.tenso, relajado ? 0 : ['juego', 'cargando', 'bota'].includes(partido.fase) ? 1 : 0.55, 6, dt);

      const g = gestoActual(m, j, partido, local, saca, plan), ini = g ? gestos.inicio(g.nombre) : 0, armando = !g || g.t <= ini;
      // Al correr, el cuerpo se gira hacia donde va; de cara a la red solo se anda hacia atrás despacio.
      const rumbo = Math.atan2(-vx, -vz), giraA = relajado ? limitar(rumbo, -2.6, 2.6) * rampa(v, 0.5, 1.6) : Math.abs(rumbo) > 2.2 && v < 3.75 ? 0 : limitar(rumbo, -1.6, 1.6) * (0.25 * rampa(v, 1.5, 2.6) + 0.75 * m.trote);
      m.rumbo = amortiguar(m.rumbo, armando ? giraA * (g ? 0.6 : 1) : 0, 10, dt);

      let meta; m.modo = ''; m.ojos = null;
      if (g && !g.tras && partido.golpes !== m.golpeN) { m.golpeN = partido.golpes; m.vario = variar(m); }
      const postura = (t) => { // la del gesto en el instante t
        const q = m.vario, meta = plano3(gestos.pose(g.nombre, g.contacto, Math.max(q ? t * (1 + ((t < 0 ? q.antes : q.tras) - 1) * rampa(Math.abs(t), 0, 0.16)) : t, ini)));
        if (q && g.nombre !== 'S_saque') { const k = rampa(Math.abs(t), 0.04, 0.2); if (k > 0) for (let i = 0; i < meta.length; i++) meta[i] += q.pose[i] * k; }
        // Un golpe suave recoge el gesto: menos armado y menos final cuanto menos fuerza lleva. Los que ya son suaves de por sí se hacen casi enteros.
        const menos = (RECOGE[g.nombre.split('_')[1]] ?? 0.55) * (1 - (g.tras ? j.pegada : j.fuerza)) * rampa(Math.abs(t), 0.03, 0.15);
        return menos > 0 ? meta.map((n, i) => n + (LISTA[i] - n) * menos) : meta;
      };
      if (g) meta = postura(g.t);
      else {
        // Quien mira cómo acaba el punto, lo celebra, lo lamenta, choca la pala con su pareja y vuelve andando con la pala baja.
        const base = relajado ? entrePuntos(m, j, partido, local, v, dt) : LISTA, c = m.trote, suelto = relajado && base === PASEO ? 1 : 0, braceo = Math.sin(m.fase) * ((0.05 + 0.09 * suelto) * Math.min(1, m.amp * 2) + 0.12 * c * (1 - suelto));
        meta = base.map((n, i) => n + (CORRE[i] - n) * c); if (!relajado) meta[11] += 0.05 * m.tenso * (1 - c);
        meta[2] += braceo; meta[8] -= braceo; meta[12] -= 0.17 * flojera * (1 - c); // cansado, espera más encogido
        for (const i of [0, 3, 6]) { const p = V(meta[i], 0, meta[i + 2]).applyAxisAngle(ARRIBA, m.rumbo * 0.85); meta[i] = p.x; meta[i + 2] = p.z; }
        const d = local(partido.bola); meta[9] = (relajado ? base[9] : limitar(Math.atan2(-d.x, -d.z), -0.8, 0.8) * 0.35 * (1 - c)) + m.rumbo * 0.85; meta[19] = meta[9];
        // Mientras bota la bola, la mano la acompaña por arriba y la espera a media altura; con ella cogida, va por debajo.
        if (saca) { const p = local(partido.bola), coge = rampa(p.y, 0.9, 0.99); meta.splice(0, 9, 0.36, 1.08, -0.2, 0.05, 0.62, -0.78, p.x - 0.02, Math.max(p.y + mezcla(0.07, -0.05, coge), 0.84), p.z + 0.02); meta[9] = -0.6 + 0.25 * (1 - coge); meta[19] = -0.5; meta[12] -= 0.12 * (1 - coge); }
      }
      // Si cambia el gesto, la bola a la que va o da un salto en el tiempo, el cuerpo sigue con la velocidad que llevaba y se va acercando, sin arrancar de golpe.
      const clave = g ? g.nombre + (g.tras ? '+' : '-') : saca ? 'saque' : 'lista' + m.modo;
      const otra = g && !g.tras && g.t < -0.14 && m.contra && Math.hypot(...g.contacto.mano.map((n, i) => n - m.contra[i])) > 0.05; m.contra = g && !g.tras ? g.contacto.mano : null;
      if (clave !== m.clave || otra || (g && g.t > ini && Math.abs(g.t - m.t - dt) > 0.05)) {
        m.resto = meta.map((n, i) => (m.vista[i] - n) * (g?.tras ? 0.4 : 1)); const antes = g && !g.tras && g.t > ini && dt > 0 ? postura(g.t - dt) : meta;
        m.sobra = m.resto.map((n, i) => (g?.tras ? -30 * n : limitar(m.ritmo[i] - (meta[i] - antes[i]) / (dt || 1), -8, 8))); m.clave = clave;
      }
      m.t = g ? g.t : 0;
      const tira = g?.tras ? 30 : g ? limitar(-5 / Math.min(g.t, -0.01), 17, 45) : relajado ? 9 : 15, k = Math.exp(-tira * dt); // llega a tiempo de pegar
      m.resto = m.resto.map((n, i) => { const a = m.sobra[i] + tira * n; m.sobra[i] = (m.sobra[i] - tira * a * dt) * k; return (n + a * dt) * k; });
      const vista = meta.map((n, i) => n + m.resto[i]); if (dt > 0.001) m.ritmo = vista.map((n, i) => (n - m.vista[i]) / dt); m.vista = vista;
      const [mx, my, mz, dx, dy, dz, ix, iy, iz, giro, peso, baja, arco, lado, gCadera, pies, patada, codoAlto, abre, vuelta] = m.vista;
      const mano = V(mx, my, mz), dir = V(dx, dy, dz).normalize(), izquierda = V(ix, iy, iz);

      // Si la bola queda lejos o baja, el cuerpo va detrás: zancada, tronco inclinado y rodillas dobladas.
      const cerca = g ? rampa(g.t, -0.26, -0.05) * (1 - rampa(g.t, 0.1, 0.36)) : 0, pronto = g && g.t > -0.36 && g.t < 0.24 ? 1 : 0, estira = V(), zancada = V(); let bajo = 0; // los pies van por delante: cuando pega ya están puestos
      if (cerca > 0 || pronto > 0) {
        const c = V(...g.contacto.mano), h = V(0.215 * Math.cos(giro) + lado * 0.42, 1.32 - baja, -0.215 * Math.sin(giro) - peso * 0.12), lejos = c.clone().sub(h), exceso = lejos.length() - 0.55;
        lejos.y = 0; if (exceso > 0) { zancada.copy(lejos.normalize()).multiplyScalar(Math.min(0.55, exceso * 1.15)); estira.copy(zancada).multiplyScalar(cerca); zancada.multiplyScalar(pronto); }
        bajo = limitar((0.8 - c.y) * 0.55, 0, 0.3) * cerca;
      }
      m.desv.lerp(estira, 1 - Math.exp(-30 * dt)); m.bajo = amortiguar(m.bajo, bajo, 22, dt);
      const porAlto = g && g.nombre[0] === 'A' ? 1 : 0, arriba = (m.arriba = amortiguar(m.arriba, porAlto, g && !g.tras && g.t > -0.2 ? 30 : 14, dt)), vuelo = porAlto * rampa(m.salto, 0.02, 0.12), tirado = m.desv.length() * (1 - porAlto); // por alto se estira hacia arriba: no baja la cadera
      // De lado en los golpes (pie contrario delante) y de frente al esperar.
      m.perfil = amortiguar(m.perfil, g && !(g.tras && g.t > 0.4) ? (g.nombre[0] === 'R' ? -1 : 1) * (/volea|dejada/.test(g.nombre) ? 0.6 : 1) : 0, 11, dt);

      // Al recibir un bolazo se encoge: la cadera cede hacia donde empuja la bola, el tronco se dobla sobre el golpe y se lleva la mano ahí.
      m.dolor += dt; const doble = Math.min(1, m.dolor / 0.07) * Math.exp(-3 * Math.max(0, m.dolor - 0.12));
      if (doble > 0.02) izquierda.lerp(V(-m.bolazo.x * 0.3, 1 - doble * 0.2, -m.bolazo.z * 0.3 - 0.05), doble * 0.9);
      const quieto = 1 - m.amp, resp = Math.sin(m.aire) * (0.008 + 0.014 * flojera) * quieto;
      const cadera = V(m.desv.x + m.bolazo.x * doble * 0.2, 0.92 - doble * 0.17 - baja - m.bajo - tirado * 0.22 - 0.08 * m.freno - 0.07 * m.lado - 0.03 * m.amp + (0.5 + 0.5 * Math.cos(2 * m.fase)) * 0.045 * m.amp + resp - (m.brinco > 0.2 && m.brinco < 0.42 ? 0.05 * Math.sin((Math.PI * (m.brinco - 0.2)) / 0.22) : 0), m.desv.z - peso * 0.12 * quieto + m.bolazo.z * doble * 0.2);
      const eje = V(lado + m.incl.x + m.desv.x * 0.45 - m.bolazo.x * doble * 0.8, 1, m.incl.z + arco + m.desv.z * 0.35 - m.bajo * 0.7 - m.bolazo.z * doble * 0.8).normalize(), J = {}, tronco = (k, g) => new THREE.Quaternion().setFromUnitVectors(ARRIBA, V(eje.x * k, 1, eje.z * k).normalize()).multiply(qA.setFromAxisAngle(ARRIBA, g));
      const respira = 1 + (0.006 + 0.03 * flojera) * Math.sin(m.aire), pecho = tronco(1 / Math.max(0.3, eje.y), giro), medio = tronco(0.6, giro * 0.5 + vuelta * 0.25 + gCadera * 0.5), pelvis = tronco(0.3, vuelta * 0.5 + gCadera);

      // Dónde le toca estar a cada pie si estuviera quieto en esta postura, y los pasos que da para llegar.
      const yawPies = m.rumbo - m.perfil * 0.65 * quieto + gCadera, ux = v > 0.05 ? vx / v : 0, uz = v > 0.05 ? vz / v : 0, lat = v > 0.3 ? Math.abs(Math.cos(m.rumbo) * ux - Math.sin(m.rumbo) * uz) : 0;
      m.lado = amortiguar(m.lado, lat * rampa(v, 0.8, 2.2) * (1 - m.trote), 8, dt); // de lado se va más agachado
      const casa = {}, yaw = {}, talones = {}, rest = g && !g.tras && plan ? plan.t - partido.t : 9;
      for (const sx of [-1, 1]) {
        const planta = (sx === m.frenaL ? 0.4 : 0.02) * rampa(m.frena, 0.08, 0.6), L = sx < 0 ? 'I' : 'D', atras = sx * m.perfil * quieto; // > 0 en el pie de atrás
        const ancho = (0.11 + (relajado ? 0.04 : 0.13) * quieto + 0.02 * lat * (1 - m.trote) + (g ? 0 : 0.05 * m.tenso * quieto)) * (1 - 0.35 * Math.abs(m.perfil) * quieto);
        yaw[L] = yawPies - sx * 0.25 * quieto; talones[L] = Math.max(0, atras) * limitar(peso, 0, 1) * 0.65 + 0.7 * vuelo;
        const paso = sx * zancada.x > 0.03 || (Math.abs(zancada.x) <= 0.03 && zancada.z * sx * m.perfil > 0) ? 1.25 : 0.2; // la pierna de ese lado da la zancada
        const q = V(sx * (ancho + abre) + pies, 0, 0.02 + atras * 0.2).applyAxisAngle(ARRIBA, m.rumbo), aire = (porAlto ? 0.12 : sx < 0 ? 0.5 : 0.15) * m.salto;
        casa[L] = [q.x + zancada.x * paso - PUNTA * Math.sin(yaw[L]) + (m.frenaA?.x ?? 0) * planta, q.z + zancada.z * paso + aire - PUNTA * Math.cos(yaw[L]) + (m.frenaA?.z ?? 0) * planta];
      }
      const hasta = plan && rest < 0.6 ? local({ x: plan.x, z: plan.z }) : null, va = hasta && hasta.x * ux + hasta.z * uz > 0.7 * Math.hypot(hasta.x, hasta.z);
      pisar(m, j, dt, { casa, yaw, w, local, alMundo, v, ux, uz, lat, lado: ux, corre: m.trote, hx: cadera.x, hz: cadera.z, frente: -ux * Math.sin(yawPies) - uz * Math.cos(yawPies), talon: talones, resta: va ? [hasta.x, hasta.z] : null,
        tol: relajado ? 0.17 : g && g.t > -0.14 && g.t < 0.16 ? 0.32 : 0.1, brinca: !calma && !relajado && !saca && rest > 0.32 && rest < 1 && v < 1.2, aire: m.salto > 0.03, libre: patada > 0.05 });
      // El tobillo sale de la punta y de lo que se levanta el talón. Si una pierna no da para llegar a su pie, levanta más el talón o baja la cadera.
      const tobillos = {}; let falta = 0;
      for (const sx of [-1, 1]) {
        const L = sx < 0 ? 'I' : 'D', f = m.pies[L], y = vueltaCorta(f.giro - w), sy = Math.sin(y), cy = Math.cos(y), raiz = cadera.clone().add(V(sx * 0.1, -0.04, 0).applyQuaternion(pelvis)), llega = LARGO.muslo + LARGO.pierna - 0.012;
        const pon = (a) => { const fuera = PUNTA * Math.cos(a) - SUELA * Math.sin(a); return V(f.lx + sy * fuera, SUELA * Math.cos(a) + PUNTA * Math.sin(a) + f.sube + (porAlto ? 0 : sx < 0 ? 0.45 : 0.1) * m.salto - 0.12 * vuelo, f.lz + cy * fuera); };
        const corta = (t) => raiz.y - t.y - Math.sqrt(Math.max(0, llega * llega - (t.x - raiz.x) ** 2 - (t.z - raiz.z) ** 2));
        let a = f.talon, t = pon(a), c = corta(t); const cuenta = f.u < 1 ? rampa(f.u, 0.4, 1) : 1;
        if (c > 0) { a += limitar(c / 0.09, 0, 0.75) * rampa(sy * (f.lx - cadera.x) + cy * (f.lz - cadera.z), -0.12, 0.12); t = pon(a); c = corta(t); }
        const antes = c + 0.05; falta = Math.max(falta, (antes > 0.1 ? c : antes > 0 ? antes * antes * 5 : 0) * cuenta); tobillos[L] = { t, a, y };
      }
      { const meta = limitar(falta, 0, 0.24) * (1 - rampa(m.salto, 0.03, 0.1)), n = m.hunde - meta, r = n < 0 ? 30 : 13, a = m.hundeV + r * n, k = Math.exp(-r * dt); m.hunde = meta + (n + a * dt) * k; m.hundeV = (m.hundeV - r * a * dt) * k; cadera.y -= m.hunde; } // como un muelle: ni sube ni baja de golpe
      J.pelvis = [cadera, pelvis]; J.espina = [cadera.clone().add(V(0, 0.16 * respira, 0).applyQuaternion(medio)), medio]; J.pecho = [cadera, pecho];
      const cabeza = cadera.clone().add(V(CABEZA[0], CABEZA[1] - CADERA, CABEZA[2]).applyQuaternion(pecho)), mira = (m.ojos || local(partido.bola)).sub(cabeza);
      m.mira.lerp(mira.normalize(), 1 - Math.exp(-18 * dt));
      const gira = new THREE.Quaternion().setFromEuler(new THREE.Euler(limitar(Math.atan2(m.mira.y, Math.hypot(m.mira.x, m.mira.z)), -0.6, 0.85), limitar(Math.atan2(-m.mira.x, -m.mira.z), Math.max(giro * 0.4 - 1.1, giro - 1.25), Math.min(giro * 0.4 + 1.1, giro + 1.25)), 0, 'YXZ'));
      J.cabeza = [cabeza, gira];
      // La coleta va detrás del movimiento y vuelve sola.
      m.latigo.lerp(V(-vx * 0.09, 0, -vz * 0.09 - 0.1 - (0.5 - 0.5 * Math.cos(2 * m.fase)) * 0.18 * m.amp), 1 - Math.exp(-7 * dt));
      J.coleta = [cabeza.clone().add(V(...COLETA).sub(V(...CABEZA)).applyQuaternion(gira)), new THREE.Quaternion().setFromUnitVectors(ARRIBA, V(limitar(-m.latigo.x, -0.7, 0.7), 1, limitar(-m.latigo.z, -0.1, 0.8)).normalize()).multiply(gira)];

      let puno; const suelto = g ? 1 - rampa(Math.abs(g.t), 0.09, 0.2) : 0;
      const mover = (sx) => {
        const izq = sx < 0, L = izq ? 'I' : 'D', meta = izq ? izquierda.add(V(m.desv.x, -(m.bajo + baja) * 0.4, m.desv.z)) : mano, polo = V(sx * 0.6, -0.9, 0.45).lerp(V(0.7, 0.75, 0.1), izq ? 0 : limitar(codoAlto, 0, 1));
        if (arriba > 0.01) polo.lerp(V(sx * 0.9, izq ? -0.6 : -0.35, 0.35).applyAxisAngle(ARRIBA, giro * 0.7).lerp(codoAlto < 0 ? V(0.1, -0.7, 0.8) : V(0.25, 1, 0.15), izq ? 0 : Math.min(1, Math.abs(codoAlto))), arriba);
        // El hombro no es un punto fijo: sube con el brazo en alto y se adelanta cuando la mano va lejos.
        const hombro = cadera.clone().add(V(sx * m.hombro, 1.402 - CADERA, 0).applyQuaternion(pecho)), va = meta.clone().sub(hombro);
        hombro.addScaledVector(eje, 0.05 * rampa(va.y, 0, 0.45)).addScaledVector(va.normalize(), 0.03);
        // El codo gira alrededor del brazo sin saltar de un lado a otro cuando la mano pasa cerca de donde apunta. Al pegar va suelto.
        const largo = va.clone().normalize(), quiere = polo.clone().addScaledVector(largo, -polo.dot(largo)), firme = Math.min(1, quiere.length() / 0.35), va0 = m['codo' + L];
        if (quiere.lengthSq() < 1e-6) quiere.copy(va0 || V(0, -1, 0)); quiere.normalize();
        if (va0) {
          va0.addScaledVector(largo, -va0.dot(largo)); if (va0.lengthSq() < 1e-4) va0.copy(quiere); va0.normalize();
          const giro = Math.atan2(va0.clone().cross(quiere).dot(largo), va0.dot(quiere)); va0.applyAxisAngle(largo, limitar(giro * (1 - Math.exp(-(32 + 170 * suelto) * dt)), -(18 + 400 * suelto) * dt, (18 + 400 * suelto) * dt) * Math.max(firme, suelto));
        } else m['codo' + L] = quiere;
        polo.copy(m['codo' + L]);
        if (izq) { const b = doblar(hombro, meta, LARGO.brazo, LARGO.ante + 0.04, polo), u = b[2].clone().sub(b[1]).normalize(); b[2].addScaledVector(u, -0.04); J.bI = b; J.manoI = [b[2], u, ortogonal(b[3].clone(), u)]; }
        else {
          // La mano empuña el mango: la muñeca queda detrás de él, hacia el codo, y se tuerce solo hasta donde da de sí.
          const [, codo, fin] = doblar(hombro, meta, LARGO.brazo, LARGO.ante + LARGO.mano, polo), w = codo.clone().sub(fin).normalize(), detras = -w.dot(dir), z = w.clone().addScaledVector(dir, detras);
          if (z.lengthSq() < 0.02) z.addScaledVector(ortogonal(polo.clone(), dir), 0.3); z.normalize(); m.palma.lerp(z, 1 - Math.exp(-30 * dt)); ortogonal(m.palma, dir);
          const tuerce = limitar(Math.asin(limitar(detras, -1, 1)) * 0.6, -0.65, 0.65), zz = m.palma.clone().multiplyScalar(Math.cos(tuerce)).addScaledVector(dir, -Math.sin(tuerce)), yy = dir.clone().multiplyScalar(Math.cos(tuerce)).addScaledVector(m.palma, Math.sin(tuerce));
          puno = fin; J.manoD = [fin, yy, zz]; J.bD = doblar(hombro, fin.clone().addScaledVector(zz, LARGO.mano), LARGO.brazo, LARGO.ante, polo);
        }
        const { t: tobillo, a: alza, y: yawPie } = tobillos[L], raiz = cadera.clone().add(V(sx * 0.1, -0.04, 0).applyQuaternion(pelvis));
        if (!izq && patada > 0.01) tobillo.lerp(V(0.6, 0.27, 0.36).lerp(V(1.02, 0.84, 0.1), limitar(patada - 1, 0, 1)), Math.min(1, patada));
        J['p' + L] = doblar(raiz, tobillo, LARGO.muslo, LARGO.pierna, V(sx * 0.25, 0.1, -1).applyAxisAngle(ARRIBA, yawPies + vueltaCorta(yawPie - yawPies) * 0.6));
        J['pie' + L] = [J['p' + L][2], new THREE.Quaternion().setFromEuler(new THREE.Euler(-alza - (izq ? 0 : 0.5 * limitar(patada, 0, 1)), yawPie, 0, 'YXZ'))];
      };
      mover(-1); mover(1);
      matrices(J, (n, mm) => { const h = m.huesos[INDICE[n]]; h.matrix.copy(mm); h.matrixWorldNeedsUpdate = true; });

      // La cara de la pala acompaña al mango sin dar vueltas raras, y en el impacto mira a donde va la bola.
      m.cara.applyQuaternion(qA.setFromUnitVectors(m.dir, dir)); m.dir.copy(dir);
      const quiere = V(...(g ? gestos.cara(g.nombre) : [0, 0.05, 1])); quiere.addScaledVector(dir, -quiere.dot(dir));
      if (quiere.lengthSq() > 0.02) { quiere.normalize(); if (quiere.dot(m.cara) < 0) quiere.negate(); m.cara.lerp(quiere, 1 - Math.exp(-dt * (!g ? 6 : g.t > -0.13 && g.t < 0.04 ? 40 : 1.5))); }
      m.cara.addScaledVector(dir, -m.cara.dot(dir)).normalize();
      m.raqueta.position.copy(puno); m.raqueta.quaternion.setFromRotationMatrix(m4.makeBasis(dir.clone().cross(m.cara), dir, m.cara));
    }

    // ---- Público ----------------------------------------------------------------------------------
    // Cuerpos quietos en una postura: se doblan una vez aquí y luego se repiten muchas veces.
    function posar(c, J) {
      const inv = inversas(c.medidas), M = [], g = geometria(c), n = c.pos.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), p = V(), q = V(), a = V(), b = V();
      matrices(J, (h, m) => { const i = HUESOS.indexOf(h); M[i] = m.clone().multiply(inv[i]); });
      for (let i = 0; i < n; i++) {
        p.fromArray(c.pos, i * 3); q.fromArray(c.nor, i * 3); a.set(0, 0, 0); b.set(0, 0, 0);
        for (let k = 0; k < 4; k++) { const w = c.peso[i * 4 + k]; if (w) { const m = M[c.hueso[i * 4 + k]]; a.addScaledVector(p.clone().applyMatrix4(m), w); b.addScaledVector(q.clone().transformDirection(m), w); } }
        a.toArray(pos, i * 3); b.normalize().toArray(nor, i * 3);
      }
      g.setAttribute('reposo', g.attributes.position); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
    }
    // Sentado o de pie: caderas, inclinación, manos y pies, mirando a -z.
    function postura({ hombro }, { cadera, echado = 0, manos, codos = [1, -0.8, 0.5], pies, mira = 0 }) {
      const o = V(0, cadera, 0), q = Q(V(1, 0, 0), echado), medio = Q(V(1, 0, 0), echado * 0.5), J = { pelvis: [o, Q(V(1, 0, 0), cadera < 0.7 ? 0.12 : 0)], espina: [o.clone().add(V(0, 0.16, 0).applyQuaternion(medio)), medio], pecho: [o, q] };
      J.cabeza = [o.clone().add(V(...CABEZA).sub(V(0, CADERA, 0)).applyQuaternion(q)), Q(V(1, 0, 0), mira)]; J.coleta = [J.cabeza[0].clone().add(V(...COLETA).sub(V(...CABEZA)).applyQuaternion(J.cabeza[1])), J.cabeza[1]];
      for (const [L, s] of [['D', 1], ['I', -1]]) {
        const h = o.clone().add(V(s * hombro, 1.402 - CADERA, 0).applyQuaternion(q)), b = doblar(h, V(manos[0] * s, manos[1], manos[2]), LARGO.brazo, LARGO.ante, V(codos[0] * s, codos[1], codos[2])), u = b[2].clone().sub(b[1]).normalize(), z = ortogonal(b[3].clone(), u);
        J['b' + L] = b; J['mano' + L] = L === 'I' ? [b[2], u, z] : [b[2].clone().addScaledVector(u, LARGO.mano), z.clone().negate(), u.clone().negate()];
        const t = V(pies[0] * s, 0.087, pies[1]); J['p' + L] = doblar(o.clone().add(V(s * 0.1, -0.04, 0)), t, LARGO.muslo, LARGO.pierna, V(s * 0.12, 0.5, -1)); J['pie' + L] = [J['p' + L][2], Q(ARRIBA, -s * 0.2)];
      }
      return J;
    }
    const POSTURAS = [
      { cadera: 0.52, echado: -0.16, manos: [0.13, 0.66, -0.36], pies: [0.13, -0.42] }, { cadera: 0.52, echado: 0.1, manos: [0.1, 0.72, -0.24], pies: [0.17, -0.36] }, // manos en las rodillas; recostado
      { cadera: 0.52, echado: -0.42, manos: [0.07, 0.66, -0.52], codos: [1, -0.2, 0.2], pies: [0.15, -0.4], mira: 0.1 }, // echado hacia delante, atento
    ];
    const CELEBRA = [{ cadera: 0.915, echado: 0.05, manos: [0.34, 1.86, -0.1], codos: [1, 0, -0.2], pies: [0.15, 0], mira: 0.1 }, { cadera: 0.915, echado: -0.04, manos: [0.045, 1.3, -0.36], codos: [1, -0.7, 0.2], pies: [0.12, 0] }]; // brazos arriba; aplaudiendo
    // `silla`: dónde se sienta el juez, en alto y mirando a la pista.
    function crearPublico(cuerpos, sitios, azar, silla) {
      const ropa = ['#e7e5df', '#d8a13a', '#a8432a', '#2d7a92', '#5e2f55', '#d9bfa9', '#1d3f63', '#c97a5c', '#39434b', '#7f9a6a', '#b7c6cf'], bajos = ['#2a3340', '#3d4a5c', '#8a7a62', '#d6cfc0', '#1c1f24'], piel = ['#d9a583', '#c28a66', '#99603f', '#6b4029', '#e0b394'], tono = ['#1d1310', '#3d2616', '#7d5a30', '#7b7a78', '#0e0c0c', '#a9a6a2'];
      const elige = (l) => l[Math.floor(azar() * l.length)], grupo = new THREE.Group(), gente = [], lotes = [], material = vestido({ cDetalle: lineal('#d9d6cf'), cZapatilla: lineal('#cfcdc8'), cTocado: lineal('#c4492a'), uBarba: { value: 0.25 }, uManga: { value: 0.19 }, uPuno: { value: 9 }, uEspejo: { value: 1 }, tDorsal: { value: null } }, true);
      const formas = [];
      cuerpos.forEach((c, i) => { POSTURAS.forEach((p, k) => { if ((i + k) % 3 !== 2) formas.push(posar(c, postura(c.medidas, p))); }); });
      const deFiesta = cuerpos.slice(0, 2).map((c, i) => posar(c, postura(c.medidas, CELEBRA[i])));
      const personas = sitios.map((s) => ({ ...s, forma: Math.floor(azar() * formas.length), fiesta: azar() < 0.45 ? Math.floor(azar() * 2) : -1, giro: Math.PI + (s.giro ?? 0) + (azar() - 0.5) * 0.5, mira: s.giro ?? 0, talla: 0.93 + azar() * 0.1, f: azar() * 6, k: 0.6 + azar() * 0.7, colores: [elige(piel), elige(tono), elige(ropa), elige(bajos)].map((c) => new THREE.Color(c)) }));
      const lote = (geo, lista, pie) => {
        if (!lista.length) return; const o = new THREE.InstancedMesh(geo, material, lista.length); o.frustumCulled = false; o.receiveShadow = true;
        ['icPiel', 'icPelo', 'icCamiseta', 'icPantalon'].forEach((n, k) => geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(lista.flatMap((p) => p.colores[k].toArray())), 3)));
        grupo.add(o); lotes.push([o, lista, pie]);
      };
      formas.forEach((g, i) => lote(g, personas.filter((p) => p.forma === i), false)); deFiesta.forEach((g, i) => lote(g, personas.filter((p) => p.fiesta === i), true));
      lote(posar(cuerpos[0], postura(cuerpos[0].medidas, POSTURAS[1])), [Object.assign(silla, { juez: true, fiesta: -1, talla: 1, f: 0, k: 1, colores: ['#c28a66', '#2a1c14', '#12304a', '#d6cfc0'].map((c) => new THREE.Color(c)) })], false); // es la misma `silla`: cambia de sitio con la pista
      const e = new THREE.Euler(), q = new THREE.Quaternion(), donde = V(), tam = V();
      // s: -1 si las parejas han cambiado de lado; la grada se pasa al otro fondo con su gente.
      function mover(t, alegria, { x, z }, s = 1) {
        const bola = { x: x * s, z: z * s };
        for (const [o, lista, pie] of lotes) {
          o.visible = !pie || alegria > 0.3; if (!o.visible) continue;
          lista.forEach((q0, i) => {
            const p = s < 0 && q0.grada ? (q0.alla ??= { ...q0, x: -q0.x, z: -q0.z, mira: q0.mira + Math.PI, giro: q0.giro + Math.PI }) : q0, arriba = p.fiesta >= 0 && alegria > 0.3 + 0.1 * p.k, visible = pie === arriba, bote = calma || p.juez ? 0 : pie ? Math.abs(Math.sin(t * 6.5 * p.k + p.f)) * 0.11 * Math.min(1, alegria) : Math.sin(t * 1.1 + p.f) * 0.003 + Math.abs(Math.sin(t * 8 * p.k + p.f)) * 0.03 * Math.min(1, alegria);
            const a = Math.atan2(bola.x - p.x, bola.z - p.z) - p.mira, sigue = p.juez ? limitar(Math.atan2(p.x - bola.x, p.z - bola.z) - p.giro, -0.7, 0.7) * 0.8 : limitar(Math.atan2(Math.sin(a), Math.cos(a)), -0.5, 0.5) * 0.45;
            m4.compose(donde.set(p.x + (pie ? 0.22 * Math.sin(p.mira) : 0), p.y + bote, p.z + (pie ? 0.22 * Math.cos(p.mira) : 0)), q.setFromEuler(e.set(0, p.giro + sigue, calma || pie ? 0 : Math.sin(t * 0.7 * p.k + p.f) * 0.02)), tam.setScalar(visible ? p.talla : 0)); o.setMatrixAt(i, m4);
          });
          o.instanceMatrix.needsUpdate = true;
        }
      }
      return { grupo, mover };
    }

    return { crear, animar, crearPublico };
  };
})((globalThis.Padel ??= {}));

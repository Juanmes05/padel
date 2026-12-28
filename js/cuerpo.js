// Cuerpos de los jugadores y del público, generados sin modelos externos. Cada pieza (brazos, camiseta, cara...) se describe como
// una distancia: la unión suave de conos y elipsoides con forma de músculo o de tela. De ahí sale una malla cerrada y sus pesos,
// para que un esqueleto la doble. No usa Three.js, así que se puede probar en Node.
// Postura de reposo: de pie mirando a -z, con la derecha en +x, los brazos abiertos hacia abajo y las piernas rectas.
(function (P) {
  const { min, max } = Math;
  function fuente(P) {
  const { min, max, abs, sqrt, exp, sin, cos, floor } = Math, hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z); // Math.hypot es mucho más lenta
  const limitar = (v, a, b) => max(a, min(b, v)), rampa = (v, a, b) => { const t = limitar((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---- Distancias ---------------------------------------------------------------------------
  const une = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const quita = (a, b, k) => -une(-a, b, k), corta = (a, b, k) => -une(-a, -b, k); // resta e intersección con el canto redondeado
  const elip = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1; };
  // Cono de puntas redondas entre `a` y `b`, con un radio en cada extremo.
  function cono(a, b, r1, r2) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
    return (px, py, pz) => {
      const x = px - a[0], y = py - a[1], z = pz - a[2], t = x * bx + y * by + z * bz, s = t - l2;
      const cx = x * l2 - bx * t, cy = y * l2 - by * t, cz = z * l2 - bz * t, x2 = cx * cx + cy * cy + cz * cz, y2 = t * t * l2, z2 = s * s * l2, k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(s) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(t) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
      return (sqrt(x2 * a2 * il2) + t * rr) * il2 - r1;
    };
  }
  // Ruido suave en 3D, de -1 a 1, para los pliegues de la tela y los mechones.
  const azar3 = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
  function ruido(x, y, z) {
    const i = floor(x), j = floor(y), k = floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), m = (a, b, t) => a + (b - a) * t;
    const e = (d) => m(m(azar3(i, j, k + d), azar3(i + 1, j, k + d), u), m(azar3(i, j + 1, k + d), azar3(i + 1, j + 1, k + d), u), v);
    return m(e(0), e(1), w);
  }

  // ---- Esqueleto en reposo --------------------------------------------------------------------
  // Largos que también usa la animación: brazo, antebrazo hasta la muñeca, muslo y pierna.
  const LARGO = { brazo: 0.3, ante: 0.25, mano: 0.08, muslo: 0.44, pierna: 0.44 };
  const HUESOS = ['pelvis', 'espina', 'pecho', 'cabeza', 'brazoD', 'anteD', 'manoD', 'brazoI', 'anteI', 'manoI', 'musloD', 'piernaD', 'pieD', 'musloI', 'piernaI', 'pieI', 'coleta'];
  const N = Object.fromEntries(HUESOS.map((n, i) => [n, i]));
  const U = [0.77, -0.638, 0], W = [0.638, 0.77, 0]; // a lo largo del brazo derecho en reposo y perpendicular a él
  const CADERA = 0.92, CUELLO = 1.45, CABEZA = [0, 1.622, -0.014];
  const COLETA = [0, CABEZA[1] + 0.03, CABEZA[2] + 0.108];
  // Colocación de cada hueso en reposo: origen y ejes X, Y (a lo largo del hueso) y Z (hacia donde sobresale el codo o la rodilla).
  function reposo(m) {
    const S = [m.hombro, 1.402, 0], en = (t) => [S[0] + U[0] * t, S[1] + U[1] * t, 0], b = LARGO.brazo, q = {};
    const pon = (n, o, x, y, z) => { q[n] = { o, x, y, z }; }, E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    pon('pelvis', [0, CADERA, 0], ...E); pon('espina', [0, 1.08, 0], ...E); pon('pecho', [0, CADERA, 0], ...E); pon('cabeza', CABEZA, ...E); pon('coleta', COLETA, ...E);
    for (const [L, s] of [['D', 1], ['I', -1]]) {
      const u = [U[0] * s, U[1], 0], z = [0, 0, 1], x = [u[1], -u[0], 0], e = (p) => [p[0] * s, p[1], p[2]]; // x = u × z
      pon('brazo' + L, e(en(0)), x, u, z); pon('ante' + L, e(en(b)), x, u, z);
      // La mano derecha empuña la pala: Y es el mango, que en reposo apunta al frente, y Z va hacia la muñeca. La izquierda sigue al antebrazo.
      if (s === 1) { const Y = [0, 0, -1], Z = [-u[0], -u[1], 0]; pon('manoD', en(b + LARGO.ante + LARGO.mano), [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]], Y, Z); }
      else pon('manoI', e(en(b + LARGO.ante)), x, u, z);
      const c = [0.1 * s, 0.88, 0], X = [1, 0, 0], ab = [0, -1, 0], ad = [0, 0, -1]; // rodillas hacia delante
      pon('muslo' + L, c, X, ab, ad); pon('pierna' + L, [c[0], 0.44, 0], X, ab, ad); pon('pie' + L, [c[0], 0, 0], ...E);
    }
    return q;
  }

  // ---- Piezas ---------------------------------------------------------------------------------
  // Zonas que distingue el material, para darles color y brillo.
  const ZONA = { piel: 0, camiseta: 1, pantalon: 2, calcetin: 3, zapatilla: 4, pelo: 5, gorra: 6, cara: 7 };
  const BASE = { hombro: 0.192, torax: 1, cintura: 1, cadera: 1, grosor: 1, mandibula: 1, busto: 0, bajo: 0.572, manga: 0.185 };
  const TIPOS = { hombre: BASE, mujer: { ...BASE, hombro: 0.168, torax: 0.87, cintura: 0.82, cadera: 1.07, grosor: 0.87, mandibula: 0.86, busto: 1, bajo: 0.665, manga: 0.1 } };

  function piezas(m) {
    const g = m.grosor, S = [m.hombro, 1.402, 0], lista = [];
    const brazo = (x, y, z) => [(x - S[0]) * U[0] + (y - S[1]) * U[1], (x - S[0]) * W[0] + (y - S[1]) * W[1], z]; // a lo largo del brazo, a través y atrás
    const cb1 = cono([0, 0, 0], [0.3, 0, 0], 0.052 * g, 0.038 * g), cb2 = cono([0.3, 0, 0], [0.555, 0, 0], 0.037 * g, 0.0255 * g);
    const pielBrazo = (x, y, z) => {
      const [t, q, w] = brazo(abs(x), y, z); let d = une(cb1(t, q, w), cb2(t, q, w), 0.02);
      d = une(d, elip(t - 0.165, q, w + 0.016, 0.085, 0.036 * g, 0.034 * g), 0.025); d = une(d, elip(t - 0.15, q + 0.004, w - 0.018, 0.1, 0.036 * g, 0.033 * g), 0.025); // bíceps y tríceps
      d = une(d, elip(t - 0.365, q + 0.009, w + 0.006, 0.08, 0.041 * g, 0.037 * g), 0.025); d = une(d, elip(t - 0.305, q, w - 0.022, 0.03, 0.024 * g, 0.018), 0.02);
      return une(d, elip(t - 0.545, q, w, 0.035, 0.0285 * g, 0.0215 * g), 0.015);
    };
    lista.push({ zona: 'piel', paso: 0.0115, caja: [[-0.72, 0.98, -0.075], [0.72, 1.48, 0.075]], f: (x, y, z) => { const [t] = brazo(abs(x), y, z); return max(pielBrazo(x, y, z), 0.05 - t, t - 0.572); }, huesos: ['brazoD', 'anteD', 'manoD', 'brazoI', 'anteI', 'manoI'] });

    const cm = cono([0.1, 0.86, 0], [0.1, 0.46, 0], 0.085 * g, 0.051 * g), ce = cono([0.1, 0.42, 0], [0.1, 0.0, 0.004], 0.046 * g, 0.0315 * g);
    const pielPierna = (x0, y, z) => {
      const x = abs(x0) - 0.1; let d = une(cm(x + 0.1, y, z), ce(x + 0.1, y, z), 0.03);
      d = une(d, elip(x - 0.008, y - 0.66, z + 0.024, 0.058 * g, 0.17, 0.056 * g), 0.035); d = une(d, elip(x, y - 0.63, z - 0.026, 0.05 * g, 0.15, 0.047 * g), 0.035); // cuádriceps e isquios
      d = une(d, elip(x + 0.024, y - 0.525, z + 0.024, 0.026 * g, 0.05, 0.028 * g), 0.025); d = une(d, elip(x - 0.022, y - 0.55, z + 0.022, 0.024 * g, 0.055, 0.026 * g), 0.025);
      d = une(d, elip(x, y - 0.443, z + 0.034, 0.025 * g, 0.032, 0.021 * g), 0.02); // rótula
      d = une(d, elip(x + 0.016, y - 0.305, z - 0.03, 0.031 * g, 0.105, 0.036 * g), 0.025); d = une(d, elip(x - 0.018, y - 0.315, z - 0.026, 0.029 * g, 0.09, 0.034 * g), 0.025); // gemelos
      return une(d, elip(x, y - 0.02, z, 0.041 * g, 0.02, 0.03 * g), 0.02);
    };
    lista.push({ zona: 'piel', paso: 0.0125, caja: [[-0.22, -0.02, -0.13], [0.22, m.bajo + 0.16, 0.13]], f: (x, y, z) => max(pielPierna(x, y, z) + 0.02 * rampa(y, m.bajo - 0.012, m.bajo + 0.03), y - m.bajo - 0.12, 0.05 - y), huesos: ['musloD', 'piernaD', 'pieD', 'musloI', 'piernaI', 'pieI'] });

    // Camiseta: el torso con algo de holgura, mangas abiertas por abajo y pliegues que nacen en la cintura y las axilas.
    const hombros = cono([0.03, 1.453, 0.016], [m.hombro - 0.016, 1.4, 0.004], 0.037, 0.046 * (0.5 + 0.5 * g)), deltoide = cono([0, 0, 0], [0.095, 0, 0], 0.045 * g, 0.057 * g), boca = cono([0.095, 0, 0], [0.24, 0, 0], 0.057 * g, 0.061 * g), manga = (t, q, w) => min(deltoide(t, q, w), boca(t, q, w));
    const escote = cono([0, 1.40, 0.004], [0, 1.6, -0.02], 0.057, 0.087), T = m.torax;
    const torso = (x, y, z) => {
      const a = abs(x); let d = elip(x, y - 1.29, z - 0.008, 0.163 * T, 0.17, 0.104 * T); // pecho ancho, cintura estrecha y vientre plano
      d = une(d, elip(x, y - 1.1, z - 0.004, 0.134 * m.cintura, 0.2, 0.087 * (0.35 + 0.65 * m.cintura)), 0.07); d = une(d, elip(x, y - 0.945, z - 0.012, 0.147 * m.cadera, 0.13, 0.1), 0.07);
      d = une(d, elip(a - 0.068, y - 1.312, z + 0.068, 0.07 * T, 0.05, 0.034), 0.05); d = une(d, elip(a - 0.086, y - 1.3, z - 0.06, 0.072 * T, 0.105, 0.043), 0.05);
      if (m.busto) d = une(d, elip(a - 0.066, y - 1.272, z + 0.082, 0.056, 0.055, 0.05), 0.045);
      return une(d, hombros(a, y, z), 0.05);
    };
    const tela = (x, y, z) => {
      const [t, q, w] = brazo(abs(x), y, z), baja = 1 - rampa(y, 0.88, 1.16); let d = torso(x, y, z) - 0.009 - 0.011 * baja;
      d = une(d, corta(manga(t, q, w), t - m.manga, 0.012), 0.04);
      const pliegue = ruido(x * 13 + y * 5, y * 21 - abs(x) * 9, z * 13) * 0.0075 * (0.35 + 0.65 * baja) + ruido(x * 7 + 9, y * 8, z * 8 + 3) * 0.004;
      d = (d + pliegue * rampa(abs(x) + abs(z), 0.03, 0.09)) * 0.85;
      d = quita(d, escote(x, y, z), 0.008);
      return corta(d, 0.862 + 0.003 * sin(x * 21 + z * 15) - y, 0.012);
    };
    lista.push({ zona: 'camiseta', paso: 0.0125, caja: [[-0.42, 0.85, -0.17], [0.42, 1.52, 0.17]], f: tela, huesos: ['pelvis', 'espina', 'pecho', 'cabeza', 'brazoD', 'brazoI'] });

    const pernera = cono([0.092, 0.87, 0], [0.122, m.bajo - 0.03, -0.006], 0.08 * (0.4 + 0.6 * g), 0.095 * (0.3 + 0.7 * g));
    const corto = (x, y, z) => {
      const a = abs(x); let d = elip(x, y - 0.93, z - 0.005, 0.147 * m.cadera, 0.13, 0.102);
      d = une(d, elip(a - 0.068, y - 0.87, z - 0.052, 0.07, 0.075, 0.056), 0.04); d = une(d, une(pernera(x, y, z), pernera(-x, y, z), 0.004), 0.03);
      d = (d + ruido(x * 12 + 4, y * 10 + abs(x) * 14, z * 12) * 0.007 * (1 - rampa(y, 0.72, 0.98)) + ruido(x * 26, y * 18, z * 26 + 7) * 0.0025) * 0.88;
      return max(corta(d + 0.012 * rampa(y, 0.855, 0.885), m.bajo + 0.002 * sin(x * 30 + z * 23) - y, 0.014), y - 0.97); // por dentro de la camiseta
    };
    lista.push({ zona: 'pantalon', paso: 0.0135, caja: [[-0.26, m.bajo - 0.03, -0.18], [0.26, 1.02, 0.18]], f: corto, huesos: ['pelvis', 'musloD', 'musloI'] });

    const alto = m.busto ? 0.1 : 0.17;
    lista.push({ zona: 'calcetin', paso: 0.0105, caja: [[-0.17, -0.05, -0.08], [0.17, alto + 0.03, 0.09]], f: (x, y, z) => max(pielPierna(x, max(y, 0.03), z) - 0.0055 - 0.002 * rampa(y, alto - 0.03, alto), y - alto, -0.035 - y), huesos: ['piernaD', 'pieD', 'piernaI', 'pieI'] });
    const zapato = (x0, y, z) => {
      const s = x0 > 0 ? 1 : -1, dentroPie = 0.008 * rampa(-z, 0.02, 0.16), x = (abs(x0) - 0.1 + dentroPie) / 1;
      let d = elip(x, y + 0.036, z - 0.03, 0.036, 0.05, 0.052); d = une(d, elip(x, y + 0.045, z + 0.045, 0.041, 0.042, 0.095), 0.03); d = une(d, elip(x + 0.002, y + 0.061, z + 0.128, 0.046, 0.027, 0.066), 0.03);
      d = une(d, max(hypot(x, (z - 0.004) * 0.85) - 0.043, abs(y - 0.005) - 0.022) - 0.004, 0.016); // caña
      d = une(d, elip(x, y + 0.004, z + 0.036, 0.022, 0.018, 0.035), 0.015); // lengüeta
      const suela = max(une(hypot(x, max(0, abs(z - 0.02) - 0.018)) - 0.043, hypot(x + 0.002, max(0, abs(z + 0.115) - 0.03)) - 0.05, 0.09), abs(y + 0.0735) - 0.0135) - 0.002;
      d = min(max(d, -0.082 - y), suela); return quita(d, max(hypot(x, z - 0.004) - 0.036, 0.002 - y), 0.006) + 0 * s;
    };
    lista.push({ zona: 'zapatilla', paso: 0.0085, caja: [[-0.17, -0.1, -0.215], [0.17, 0.045, 0.1]], f: zapato, huesos: ['pieD', 'pieI'] });

    // Cabeza, con el origen en su centro: cráneo, pómulos, mandíbula, nariz, cuencas de los ojos, labios, orejas y cuello.
    const J = m.mandibula, quijada = cono([0.049 * J, -0.052, 0.002], [0.0145, -0.1, -0.057], 0.021, 0.0185 * J), nariz = cono([0, 0.018, -0.0905], [0, -0.0235, -0.1095], 0.0072, 0.0105), cuello = cono([0, -0.055, 0.02], [0, -0.215, 0.028], 0.0545 * (0.3 + 0.7 * g), 0.063 * (0.3 + 0.7 * g));
    const craneo = (x, y, z) => elip(x, y - 0.034, z - 0.012, 0.0745, 0.0875, 0.0955);
    const cabeza = (x0, y0, z0) => {
      const x = abs(x0), y = y0 - CABEZA[1], z = z0 - CABEZA[2]; let d = craneo(x, y, z);
      d = une(d, elip(x, y + 0.028, z + 0.03, 0.0585 * (0.5 + 0.5 * J), 0.082, 0.061), 0.03); d = une(d, quijada(x, y, z), 0.03); d = une(d, elip(x, y + 0.099, z + 0.064, 0.016 * J, 0.0145, 0.015), 0.018);
      d = une(d, elip(x - 0.043, y + 0.016, z + 0.062, 0.021, 0.017, 0.021), 0.025); d = une(d, elip(x - 0.022, y - 0.026, z + 0.082, 0.027, 0.0095, 0.0125), 0.018);
      d = quita(d, elip(x - 0.0315, y - 0.006, z + 0.1035, 0.0185, 0.012, 0.0165), 0.014); d = une(d, elip(x - 0.031, y - 0.006, z + 0.078, 0.0145, 0.0125, 0.0135), 0.004); // cuenca y globo del ojo
      d = une(d, nariz(x, y, z), 0.012); d = une(d, elip(x - 0.0105, y + 0.028, z + 0.1005, 0.0085, 0.0075, 0.0105), 0.007);
      d = une(d, elip(x, y + 0.0555, z + 0.0855, 0.021, 0.005, 0.0085), 0.008); d = une(d, elip(x, y + 0.0665, z + 0.0845, 0.0175, 0.0055, 0.0085), 0.008); // labios
      const o = elip(x - 0.0775 + (z - 0.02) * -0.25, y + 0.002, z - 0.014, 0.0085, 0.0315, 0.0185); d = une(d, quita(o, elip(x - 0.0865, y - 0.002, z - 0.009, 0.006, 0.018, 0.0095), 0.006), 0.006); // oreja
      return une(d, cuello(x, y, z), 0.03);
    };
    lista.push({ zona: 'cara', paso: 0.0048, caja: [[-0.1, 1.42, -0.14], [0.1, 1.76, 0.12]], f: (x, y, z) => max(cabeza(x, y, z), 1.43 - y), huesos: ['pecho', 'cabeza'], piezaCabeza: true });
    lista.craneo = craneo;

    // Mano derecha cerrada sobre el mango (eje Y de su hueso) y mano izquierda relajada (a lo largo del antebrazo).
    const R = reposo(m), aHueso = (n) => { const { o, x, y, z } = R[n]; return (a, b, c) => { const p = a - o[0], q = b - o[1], r = c - o[2]; return [p * x[0] + q * x[1] + r * x[2], p * y[0] + q * y[1] + r * y[2], p * z[0] + q * z[1] + r * z[2]]; }; };
    const cadena = (ps, rs) => ps.slice(1).map((p, i) => cono(ps[i], p, rs[i], rs[i + 1])), dedos = [];
    for (let k = 0; k < 4; k++) {
      const y = 0.03 - k * 0.0195, r = (k === 3 ? 0.0082 : 0.0094) * (0.5 + 0.5 * g), en = (a, R0) => [R0 * cos(a), y + 0.004 * a, -R0 * sin(a)];
      dedos.push(...cadena([[0.019, y, 0.036], en(-0.15, 0.029), en(1.0, 0.0285), en(2.1, 0.0275), en(3.0, 0.027)], [r * 1.12, r * 1.08, r, r * 0.95, r * 0.85]));
    }
    dedos.push(...cadena([[-0.008, -0.012, 0.06], [-0.026, 0.012, 0.026], [-0.026, 0.036, -0.006], [-0.008, 0.046, -0.026]], [0.0135, 0.0125, 0.0108, 0.009]));
    const mD = aHueso('manoD');
    lista.push({ zona: 'piel', paso: 0.0053, caja: [[0.62, 0.9, -0.07], [0.79, 1.08, 0.07]].map((p) => [p[0] + m.hombro - BASE.hombro, p[1], p[2]]), huesos: ['anteD', 'manoD'], f: (a, b, c) => {
      const [x, y, z] = mD(a, b, c); let d = elip(x - 0.008, y, z - 0.042, 0.0185 * g, 0.043 * g, 0.036); d = une(d, elip(x, y, z - 0.078, 0.021 * g, 0.027 * g, 0.03), 0.02);
      for (const f of dedos) d = une(d, f(x, y, z), 0.005); return d;
    } });
    const libres = [];
    for (let k = 0; k < 4; k++) {
      const q = 0.029 - k * 0.0192, l = [0.07, 0.078, 0.073, 0.057][k], r = (k === 3 ? 0.0078 : 0.0088) * (0.5 + 0.5 * g), a = 0.32 + 0.1 * k;
      libres.push(...cadena([[q * 0.85, 0.05, 0], [q, 0.088, -0.003], [q * 1.05, 0.088 + l * 0.42, -0.003 - l * 0.42 * sin(a)], [q * 1.02, 0.088 + l * 0.72, -0.003 - l * 0.85 * sin(a)], [q, 0.088 + l * 0.9, -0.006 - l * 1.25 * sin(a)]], [r * 1.15, r * 1.1, r, r * 0.92, r * 0.8]));
    }
    libres.push(...cadena([[0.018, 0.02, -0.004], [0.041, 0.05, -0.016], [0.049, 0.08, -0.028], [0.048, 0.104, -0.036]], [0.014, 0.0125, 0.0102, 0.0084]));
    const mI = aHueso('manoI');
    lista.push({ zona: 'piel', paso: 0.0053, caja: [[-0.81, 0.87, -0.09], [-0.59, 1.1, 0.06]].map((p) => [p[0] - m.hombro + BASE.hombro, p[1], p[2]]), huesos: ['anteI', 'manoI'], f: (a, b, c) => {
      const [x, y, z] = mI(a, b, c); let d = elip(x, y - 0.052, z, 0.039 * g, 0.044, 0.0145); d = une(d, elip(x, y - 0.008, z, 0.026 * g, 0.03, 0.019), 0.02);
      for (const f of libres) d = une(d, f(x, y, z), 0.005); return d;
    } });
    return lista;
  }

  // Peinados y prendas de la cabeza. `corta` deja libre la cara.
  function tocado(m, { pelo = 'corto', gorra = null }) {
    const lista = [], craneo = (x, y, z) => elip(x, y - 0.034, z - 0.012, 0.0745, 0.0875, 0.0955);
    const enCabeza = (f) => (x, y, z) => f(x, y - CABEZA[1], z - CABEZA[2]), caja = (a, b) => [a, b].map((p) => [p[0], p[1] + CABEZA[1], p[2] + CABEZA[2]]);
    const cara = (x, y, z) => min(elip(x, y + 0.045, z + 0.09, 0.0735, 0.118, 0.082), elip(abs(x) - 0.078, y + 0.012, z - 0.004, 0.02, 0.036, 0.026)); // hasta el nacimiento del pelo y las orejas
    if (pelo) {
      const corto = pelo === 'corto', largo = pelo === 'coleta' ? 0.009 : corto ? 0.0055 : 0.0035;
      const f = (x, y, z) => {
        const mecha = pelo === 'rapado' ? 0 : ruido(x * 62 + z * 14, y * 16, z * 24 - x * 10) * 0.0042 + ruido(x * 120, y * 30, z * 46) * 0.0016;
        let d = craneo(x, y, z) - largo - (corto ? 0.0065 * rampa(y, 0, 0.07) + 0.0075 * rampa(y, 0.06, 0.125) : 0) + mecha; // rebajado a los lados y más largo arriba
        d = quita(d, cara(x, y, z), 0.006); return max(d, -0.052 - y + 0.25 * max(0, 0.05 - z), pelo === 'corto' ? -1 : -1) * 0.85;
      };
      lista.push({ zona: 'pelo', paso: 0.0068, caja: caja([-0.11, -0.09, -0.14], [0.11, 0.16, 0.14]), f: enCabeza(gorra === 'gorra' ? (x, y, z) => max(f(x, y, z), y - 0.052) : f), huesos: ['cabeza'] });
      if (pelo === 'coleta') {
        const c0 = [0, 0.03, 0.108], p = [cono(c0, [0, 0.005, 0.148], 0.021, 0.028), cono([0, 0.005, 0.148], [0, -0.075, 0.168], 0.028, 0.026), cono([0, -0.075, 0.168], [0, -0.17, 0.158], 0.026, 0.009)];
        lista.push({ zona: 'pelo', paso: 0.008, caja: caja([-0.06, -0.2, 0.07], [0.06, 0.08, 0.22]), huesos: ['coleta'], f: enCabeza((x, y, z) => (p.reduce((d, q) => une(d, q(x, y, z), 0.02), 9) + ruido(x * 110, y * 13, z * 70) * 0.0045) * 0.85) });
      }
    }
    if (gorra === 'gorra' || gorra === 'visera') {
      const copa = (x, y, z) => craneo(x, y, z) - 0.0165, bajo = (y, z) => 0.038 + 0.12 * -z * 0.25 - y;
      const f = (x, y, z) => {
        const d = gorra === 'gorra' ? corta(copa(x, y, z), bajo(y, z), 0.006) : corta(copa(x, y, z) - 0.002, abs(y - 0.054 + 0.12 * z) - 0.017, 0.006);
        const vx = x / 0.076, vz = (z + 0.092) / 0.078, ala = corta(max(hypot(vx, vz) * 0.076 - 0.074, z + 0.052), abs(y - 0.046 + 3.3 * x * x - 0.28 * (z + 0.09)) - 0.0068, 0.006); // visera curvada
        return une(d, ala, 0.004);
      };
      lista.push({ zona: 'gorra', paso: 0.0066, caja: caja([-0.11, 0.0, -0.19], [0.11, 0.16, 0.14]), f: enCabeza(f), huesos: ['cabeza'] });
    }
    if (gorra === 'cinta') lista.push({ zona: 'gorra', paso: 0.007, caja: caja([-0.11, 0.0, -0.13], [0.11, 0.12, 0.14]), huesos: ['cabeza'], f: enCabeza((x, y, z) => corta(craneo(x, y, z) - (pelo === 'coleta' ? 0.016 : 0.0205), abs(y - 0.058 + 0.12 * z) - 0.018, 0.006)) });
    return lista;
  }

  // ---- Mallas ----------------------------------------------------------------------------------
  // Redes de superficie: un vértice por celda que cruza la superficie, llevado después a la distancia cero. La normal sale del gradiente.
  function mallar({ f, paso: h, caja: [a, b] }, escala = 1) {
    h *= escala;
    const nx = Math.ceil((b[0] - a[0]) / h) + 2, ny = Math.ceil((b[1] - a[1]) / h) + 2, nz = Math.ceil((b[2] - a[2]) / h) + 2, ox = a[0] - h / 2, oy = a[1] - h / 2, oz = a[2] - h / 2;
    const campo = new Float32Array(nx * ny * nz), B = 4, R = h * B * 0.87 * 1.35, id = (i, j, k) => i + nx * (j + ny * k);
    // De cuatro en cuatro celdas: las que quedan lejos de la superficie no se calculan una a una.
    for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
      const c = f(ox + (I + 1.5) * h, oy + (J + 1.5) * h, oz + (K + 1.5) * h), lejos = abs(c) > R + h;
      for (let k = K; k < min(nz, K + B); k++) for (let j = J; j < min(ny, J + B); j++) for (let i = I; i < min(nx, I + B); i++) campo[id(i, j, k)] = lejos ? c : f(ox + i * h, oy + j * h, oz + k * h);
    }
    const vert = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], tri = [], e = h * 0.35;
    const X = 1, Y = nx, Z = nx * ny;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0, o = id(0, j, k); i < nx - 1; i++, o++) {
      const s0 = campo[o] < 0; if (s0 === campo[o + X] < 0 && s0 === campo[o + Y] < 0 && s0 === campo[o + X + Y] < 0 && s0 === campo[o + Z] < 0 && s0 === campo[o + X + Z] < 0 && s0 === campo[o + Y + Z] < 0 && s0 === campo[o + X + Y + Z] < 0) continue;
      let n = 0, sx = 0, sy = 0, sz = 0; const v = (u, w, q) => campo[id(i + u, j + w, k + q)];
      for (const [u, w, q, U1, W1, Q1] of ARISTAS) { const p = v(u, w, q), r = v(U1, W1, Q1); if (p < 0 !== r < 0) { const t = p / (p - r); n++; sx += u + (U1 - u) * t; sy += w + (W1 - w) * t; sz += q + (Q1 - q) * t; } }
      let x = ox + (i + sx / n) * h, y = oy + (j + sy / n) * h, z = oz + (k + sz / n) * h, gx = 0, gy = 0, gz = 0;
      for (let r = 0; r < 2; r++) {
        gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e); const l = hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
        if (r < 1) { const d = limitar(f(x, y, z), -h * 0.5, h * 0.5); x -= gx * d; y -= gy * d; z -= gz * d; }
      }
      vert[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz);
    }
    const cara = (p, q, r, s, vuelta) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; if (vuelta) tri.push(p, r, q, p, s, r); else tri.push(p, q, r, p, r, s); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = id(i, j, k), c = campo[o] < 0, cx = c !== campo[o + X] < 0, cy = c !== campo[o + Y] < 0, cz = c !== campo[o + Z] < 0; if (!cx && !cy && !cz) continue;
      const V = (u, w, q) => vert[o - u - w * Y - q * Z];
      if (cx) cara(V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0), !c);
      if (cy) cara(V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1), !c);
      if (cz) cara(V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0), !c);
    }
    return { pos, nor, tri };
  }
  const ARISTAS = [];
  for (let e = 0; e < 3; e++) for (const p of [0, 1]) for (const q of [0, 1]) { const a = [0, 0, 0]; a[(e + 1) % 3] = p; a[(e + 2) % 3] = q; const b = [...a]; b[e] = 1; ARISTAS.push([...a, ...b]); }

  // Tramo que ocupa cada hueso, con su grosor: un vértice obedece sobre todo al que tiene más cerca.
  function tramos(m) {
    const R = reposo(m), t = [], S = R.brazoD.o, en = (o, d, l) => [o[0] + d[0] * l, o[1] + d[1] * l, o[2] + d[2] * l], pon = (n, a, b, r) => t.push([N[n], a, b, r]);
    pon('pelvis', [-0.07, 0.9, 0], [0.07, 0.9, 0], 0.1); pon('pelvis', [0, 0.92, 0], [0, 0.98, 0], 0.12); pon('espina', [0, 1.05, 0], [0, 1.12, 0], 0.11); pon('pecho', [0, 1.2, 0], [0, 1.4, 0], 0.12); pon('cabeza', [0, 1.56, 0], [0, 1.7, 0], 0.07); pon('coleta', COLETA, COLETA, 0.01);
    for (const L of ['D', 'I']) {
      const s = L === 'D' ? 1 : -1, b = R['brazo' + L], u = b.y, mano = en(b.o, u, LARGO.brazo + LARGO.ante);
      pon('pecho', [0.03 * s, 1.41, 0], [(S[0] - 0.055) * s, 1.4, 0], 0.05); pon('brazo' + L, en(b.o, u, 0.045), en(b.o, u, LARGO.brazo), 0.045); pon('ante' + L, R['ante' + L].o, mano, 0.034); pon('mano' + L, en(mano, u, 0.018), en(mano, u, 0.16), 0.03);
      const c = R['muslo' + L].o; pon('muslo' + L, en(c, [0, -1, 0], 0.05), [c[0], 0.44, 0], 0.075); pon('pierna' + L, [c[0], 0.44, 0], [c[0], 0.03, 0], 0.045); pon('pie' + L, [c[0], -0.03, 0.02], [c[0], -0.06, -0.13], 0.045);
    }
    return t;
  }
  const alTramo = (x, y, z, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], l = ux * ux + uy * uy + uz * uz, t = l ? limitar(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / l, 0, 1) : 0; return hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t); };

  // Junta las piezas en una sola malla: posición, normal, zona, sombra propia (`oclu`), huesos y pesos.
  function construir({ tipo = 'hombre', pelo = 'corto', gorra = null, escala = 1 } = {}) {
    const m = TIPOS[tipo], base = piezas(m), lista = [...base, ...tocado(m, { pelo, gorra })], T = tramos(m), out = { pos: [], nor: [], zona: [], oclu: [], hueso: [], peso: [], tri: [] };
    for (const p of lista) {
      const q = (p.cache ??= mallar(p, escala)), ini = out.pos.length / 3, permitidos = new Set(p.huesos.map((n) => N[n])), mios = T.filter(([h]) => permitidos.has(h));
      const vecinas = lista.filter((o) => o !== p);
      for (let i = 0; i < q.pos.length; i += 3) {
        const x = q.pos[i], y = q.pos[i + 1], z = q.pos[i + 2], nx = q.nor[i], ny = q.nor[i + 1], nz = q.nor[i + 2], w = new Map();
        for (const [h, a, b, r] of mios) { const v = exp(-max(-0.03, alTramo(x, y, z, a, b) - r) / 0.017); w.set(h, max(w.get(h) || 0, v)); }
        const o = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = o.reduce((k, [, v]) => k + v, 0); while (o.length < 4) o.push([0, 0]);
        for (const [h, v] of o) { out.hueso.push(h); out.peso.push(v / s); }
        // Cuánto tapan las demás piezas, y los pliegues de la propia, la luz del cielo.
        let tapa = 0; for (const d of [0.018, 0.065]) { const X = x + nx * d, Y = y + ny * d, Z = z + nz * d; let l = p.f(X, Y, Z); for (const v of vecinas) { const [a, b] = v.caja; if (l > 0 && X > a[0] && X < b[0] && Y > a[1] && Y < b[1] && Z > a[2] && Z < b[2]) l = min(l, v.f(X, Y, Z)); } tapa += max(0, d - l) / d; }
        out.oclu.push(limitar(1 - tapa * 0.4, 0.25, 1));
        out.pos.push(x, y, z); out.nor.push(nx, ny, nz); out.zona.push(ZONA[p.zona]);
      }
      for (const v of q.tri) out.tri.push(v + ini);
    }
    const n = out.pos.length / 3;
    return { pos: new Float32Array(out.pos), nor: new Float32Array(out.nor), zona: new Uint8Array(out.zona), oclu: new Float32Array(out.oclu), hueso: new Uint8Array(out.hueso), peso: new Float32Array(out.peso), tri: n < 65536 ? new Uint16Array(out.tri) : new Uint32Array(out.tri), medidas: m };
  }

  P.cuerpo = { construir, reposo, HUESOS, ZONA, LARGO, CADERA, CUELLO, CABEZA, COLETA };
  }
  fuente(P);

  // Hace varios cuerpos a la vez en hilos aparte, para no congelar la página. Si el navegador no deja, los hace aquí de uno en uno.
  P.cuerpo.fabricar = function (pedidos) {
    const aqui = async () => { const r = []; for (const p of pedidos) { await new Promise((ok) => setTimeout(ok, 0)); r.push(P.cuerpo.construir(p)); } return r; };
    if (typeof Worker === 'undefined' || typeof document === 'undefined') return aqui();
    const hilos = [], n = max(1, min(pedidos.length, (navigator.hardwareConcurrency || 4) - 1, 5));
    return new Promise((ok, mal) => {
      const url = URL.createObjectURL(new Blob([`const P = {}; (${fuente})(P); onmessage = ({ data: [i, o] }) => { const r = P.cuerpo.construir(o); postMessage([i, r], Object.values(r).filter((v) => v.buffer).map((v) => v.buffer)); };`], { type: 'text/javascript' }));
      const hechos = []; let turno = 0, faltan = pedidos.length;
      for (let k = 0; k < n; k++) {
        const h = new Worker(url), dar = () => { if (turno < pedidos.length) h.postMessage([turno, pedidos[turno++]]); }; hilos.push(h);
        h.onerror = (e) => { e.preventDefault?.(); mal(e); }; h.onmessage = ({ data: [i, r] }) => { hechos[i] = r; if (--faltan) dar(); else ok(hechos); }; dar();
      }
    }).catch(aqui).finally(() => hilos.forEach((h) => h.terminate()));
  };
})((globalThis.Padel ??= {}));

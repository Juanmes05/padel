// Partido de dobles, o de uno contra uno: movimiento, golpes, saque e IA. No sabe nada de gráficos ni de teclado.
// Los cuatro están en `todos`; `personas` son los que controla alguien y `yo`, la primera. `id` es el lado de la pista de cada pareja (1 o -1).
(function (P) {
  const { C, Arbitro, Marcador, CUERPO, paso, tocaCuerpo, rebotarCuerpo, resolverTiro, contraPared, trasElBote } = P;

  // Todo lo que se toca para ajustar la dificultad está aquí.
  const NIVELES = {
    facil:   { vel: 2.45, reaccion: 0.42, error: 0.95, juicio: 0.5,  colocacion: 0.35, potencia: 0.45, ayuda: 4.0, solo: true,  corto: 0.55, efecto: 0.25, dejada: 0.08, sale: 6.3, reflejo: 0.4, salva: 0.7, margen: 1.4, tarde: 0.5 },
    normal:  { vel: 3.05, reaccion: 0.28, error: 0.58, juicio: 0.8,  colocacion: 0.65, potencia: 0.7,  ayuda: 2.6, solo: false, corto: 0.35, efecto: 0.6,  dejada: 0.16, sale: 6.5, reflejo: 0.6, salva: 0.4, margen: 1, tarde: 0.75 },
    dificil: { vel: 3.55, reaccion: 0.2, error: 0.42,  juicio: 0.95, colocacion: 0.88, potencia: 0.95, ayuda: 1.5, solo: false, corto: 0.2,  efecto: 0.75, dejada: 0.18, sale: 6.5, reflejo: 0.78, salva: 0.1, margen: 0.75, tarde: 1 },
  }; // corto: globos que se le quedan cortos · efecto: remates que intenta sacar de la pista o traerse · dejada: las que hace con los rivales atrás · sale: velocidad al ir a por la bola fuera (0: no va)
  // reflejo: veces que mete la pala cuando una bola rápida le viene al cuerpo sin tiempo de reaccionar · salva: lo mismo para la persona cuando no ha preparado el golpe
  // margen: lo ancho que es el momento bueno para soltar el botón · tarde: cuánto estropea el golpe no haberlo soltado
  const ANDAR = 2.3, CORRER = 4.8, ERROR_JUGADOR = 0.16; // la persona anda y, con Shift, corre
  const SOLOS = { ia: { facil: 1.25, normal: 1.3, dificil: 1.25 }, reaccion: 0.75, gasto: 0.8 }; // uno contra uno: la pista es más estrecha, pero hay que taparla entera, así que el ordenador corre algo más y arranca antes. gasto: para acabar igual de cansado que en dobles
  const BOLA_MANO = [0.08, 1, -0.62], BOLA_SAQUE = [0.52, 0.8, -0.6], BOTE_SAQUE = 0.62; // saque: de la mano al golpe, vista por quien saca
  const VEL_FUERA = 6.8;                    // carrera del jugador a por una bola que ha salido de la pista
  const A_TOPE = 4.25;                      // velocidad a la que pegar en carrera estropea del todo el golpe
  // Cada jugador tiene dos depósitos. `energia` es la resistencia total: empieza en 1 y solo baja, sobre todo corriendo; el gasto se reparte según lo que dura el partido.
  // `aliento` es la del momento: baja al esprintar y al pegar, y vuelve descansando, pero solo hasta donde deje la total. Es la que se nota al jugar.
  const GASTO = { rapido: 0.0122, set: 0.0062, partido: 0.0027 }, FONDO = 0.1;
  const ALIENTO = { corre: 0.24, golpe: 0.03, fuerza: 0.09, vuelve: 0.13, trote: 0.55 }; // por segundo a tope de carrera · por golpe, y lo que añade darle con todo · por segundo parado · hasta qué parte de su carrera se recupera
  const LENTO = 0.3, TORPE = 0.6, FLOJO = 0.2, AGUANTA = 1.5; // sin aliento: cuánta velocidad pierde, cuánto más falla y cuánta fuerza le falta. AGUANTA: al principio apenas se nota; el último tramo, mucho
  const ALCANCE = 1.25, ALTO = 1.95, ALTURA_MAX = 2.8, COMODA = 2.6, ACEL = 34; // COMODA: más arriba hay que saltar mucho, así que deja que la bola baje
  const CONTRA = 5.2;                       // a partir de cuántos metros de la red se puede jugar de contrapared
  const PELOTEO = 0.08;                     // error extra por golpe a partir del octavo del mismo punto
  const RED = 3.1, ATRAS = 7.4;             // distancia a la red de una pareja cuando ataca y cuando defiende
  const CARGA_MAX = 0.6;                    // segundos con el botón pulsado para pegar con toda la potencia
  // El botón se suelta cuando arranca el golpe, un poco antes de que la bola llegue a la pala. Segundos: antes, cuánto de antes; justo y bien, lo que se puede errar; pierde, desde ahí ya da igual.
  // Mal soltado, el golpe sale más flojo y se desvía más; en el momento justo, sale más fino.
  const SOLTAR = { antes: 0.12, justo: 0.05, bien: 0.1, pierde: 0.45, desvia: 0.5, afloja: 0.3, afina: 0.75 }, PREPARA = 0.25; // PREPARA: segundos desde que se aprieta para que el golpe no salga precipitado
  const ESPERA_GOLPE = 0.8;                 // tras soltar el botón, cuánto sigue preparado el golpe si la bola no es suya
  const ERROR_FUERZA = 0.16;                // error extra al pegar con todo
  const ERROR_PUERTA = 0.5;                 // tope del error al meterla por la puerta: casi siempre se llega a la carrera
  const SAQUE_BUENO = [0.5, 0.8];           // zona verde de la barra de saque
  const LANZA = 1.1;                        // entrenando, lo que tarda el rival en lanzar la bola

  const QUIETO = { x: 0, z: 0, corre: false, golpe: null };
  // Cómo es cada uno, 1 si es del montón: lo que corre, lo fuerte que pega, lo que falla y lo que se cansa · rem: lo fuerte que remata · tino: lo que falla por alto · def: lo que le estropea llegar apurado · salva: veces de más que mete la pala a una bola al cuerpo
  const deSerie = ({ vel = 1, pot = 1, error = 1, gasto = 1, rem = pot, tino = 1, def = 1, salva = 0 }) => ({ vel, pot, error, gasto, rem, tino, def, salva });

  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // Puertas junto a la red. Dentro se juega hasta DENTRO metros del centro; fuera, entre FUERA y LEJOS.
  // ANCHO_TIRO: a cuánto del centro se apunta con la flecha del todo a un lado. K: lo ancha que es la pista comparada con la de dobles; encoge todo lo que se mide desde el centro, y lo que se desvían los golpes hacia los lados: si no, se irían a la pared uno de cada dos.
  const EN_PUERTA = [0.35, 1.2], PASO = 0.78; let DENTRO, FUERA, LEJOS, ANCHO_TIRO, K;
  function medir(solos) { P.ensanchar(solos); K = C.MX / C.DOBLES; DENTRO = C.MX - 0.4; FUERA = C.MX + 0.4; LEJOS = C.MX + 4.3; ANCHO_TIRO = 3.4 * K; }
  medir(false);
  const esFuera = (x) => Math.abs(x) > C.MX;
  // Puntos por los que hay que pasar para ir de `j` a (x, z): si cambia de lado de la valla, por la puerta.
  function camino(j, x, z) {
    const s0 = Math.sign(j.x), s1 = Math.sign(x), f0 = esFuera(j.x), f1 = esFuera(x), via = [];
    const enHueco = (s) => s === s0 && Math.abs(j.x) > DENTRO - 0.5 && Math.abs(j.x) < FUERA + 0.3 && j.z * j.id > EN_PUERTA[0] && j.z * j.id < EN_PUERTA[1];
    if (f0 && (!f1 || s0 !== s1)) { if (!enHueco(s0)) via.push([s0 * (FUERA + 0.1), j.id * PASO]); via.push([s0 * (DENTRO - 0.1), j.id * PASO]); }
    if (f1 && (!f0 || s0 !== s1)) { if (!enHueco(s1)) via.push([s1 * (DENTRO - 0.1), j.id * PASO]); via.push([s1 * (FUERA + 0.1), j.id * PASO]); }
    return [...via, [x, z]];
  }
  function distancia(j, x, z) {
    if (esFuera(j.x) === esFuera(x)) return Math.hypot(x - j.x, z - j.z);
    let d = 0, px = j.x, pz = j.z;
    for (const [a, b] of camino(j, x, z)) { d += Math.hypot(a - px, b - pz); px = a; pz = b; }
    return d;
  }

  // a: dirección apuntada (z < 0 = largo), c: fuerza de 0 a 1 ya multiplicada por la potencia de cada uno, d: a cuántos metros de la red se pega.
  // Suave, la bola va lenta, corta y con más arco; fuerte, va tensa, liftada y a la profundidad del cristal.
  const TIROS = {
    plano:  (a, c) => ({ z: 6.3 + 1.7 * c - a.z * (1.6 - 0.7 * c), vel: 10 + 19 * c, margen: 0.34 - 0.2 * c, ef: 0.2 + 0.8 * c }),
    volea:  (a, c) => ({ z: 5.4 + 2 * c - a.z * 1.6, vel: 8.5 + 16 * c, margen: 0.24 - 0.1 * c, ef: -0.2 }),
    corte:  (a, c) => ({ z: 4.4 - a.z * 2.8, vel: 7 + 2.5 * c, margen: 0.16, ef: -1.1 }),
    // Cae corta, junto a la red; apuntando hacia arriba se alarga y queda un cortado al fondo.
    dejada: (a) => { const larga = Math.max(0, -a.z); return { z: 1.7 + 5 * larga - 0.3 * Math.max(0, a.z), vel: 8 + 3.4 * larga, margen: 0.15, ef: -1.6 + 0.5 * larga }; },
    // Un toque sale bajo y se queda a medias; con más fuerza va cada vez más alto y más hondo. Desde el fondo cabe entero, pero cuanto más cerca de la red se pega, antes se va.
    globo:  (a, c, d) => ({ z: 7.1 + c * (2.1 + 0.55 * Math.max(0, 9 - d)) - a.z * 0.6, t: 1.62 + 0.98 * c ** 1.2, margen: 1.4, ef: 0 }),
    // De espaldas a la red, contra el cristal propio: suave vuelve muy bombeada y fuerte, más tensa.
    contrapared: (a, c) => ({ z: 6.6 + 0.9 * c, vel: 14, t: 2.1 - 0.6 * c, margen: 0.3, ef: 0 }),
    bandeja: (a, c) => ({ z: 7.6 - a.z * 1.2, vel: 9.5 + 11.8 * c, margen: 0.3, ef: -1 }),
    vibora: (a, c) => ({ z: 7.2 - a.z * 1.2, vel: 16.5 + 19 * Math.max(0, c - 0.5), margen: 0.18, ef: -1, gl: 0.35 + 0.35 * c }), // gl: efecto de lado, que la abre al dar en el cristal
    // El que no lleva fuerza para traértela: plano, hondo y duro. Sin efecto casi nunca vuelve solo; encima de la red sí volvería, y ahí va más suave.
    remate: (a, c, d) => ({ z: 6.6 - a.z * 1.7, vel: Math.min(23 + 10 * c, 23 + 2.5 * d), margen: 0.1, ef: 0 }),
    fuera:  (a, c) => ({ z: 5.6 - a.z * 2, vel: 12 + 4 * c, margen: 0.3, ef: 0 }),
  };
  // Qué golpe sale de verdad según el botón y cómo llega la bola: alta, sin botar o por fuera de la pista.
  // Por alto, el golpe plano es siempre bandeja o víbora, según lo fuerte que se le dé. Para sacarla por 3, por 4 o traérsela está el remate, si desde ahí sale.
  const VIBORA = 0.55, REMATE = 0.55; // VIBORA: a partir de cuánta fuerza deja de ser bandeja; son 0,33 s apretando · REMATE: con cuánta sale un remate de un solo toque
  const VIBORA_IA = 0.5;
  // La dirección elige el remate: sola, te la traes; a un lado, por 3; arriba, por 4. En diagonal hacia la red, por 4 y, si desde ahí no sale, por 3.
  const quiereDe = (a) => (Math.abs(a.x) > 0.5 ? (a.z < -0.5 ? ['por4', 'por3'] : ['por3']) : a.z < -0.5 ? ['por4'] : ['vuelve']);
  // Qué remate va a dar la persona: el primero de los que pide que salga desde donde está. En `remates`, null es que ya se sabe que no sale.
  const remateDe = (j) => { const r = j.remates || {}; return quiereDe(j.dir).find((k) => r[k] !== null) || null; };
  const rematando = (j) => (j.humano ? !!remateDe(j) : !!j.ia.golpe?.efecto && j.ia.golpe.sale !== null);
  const porAlto = (tipo, j) => (tipo === (j.humano ? 'remate' : 'plano') && rematando(j) ? 'remate' : j.fuerza >= (j.humano ? VIBORA : VIBORA_IA) ? 'vibora' : 'bandeja');
  // Contrapared: hacia atrás y golpe plano, con la bola ya botada y al fondo.
  // Lo mejor es pegarle a la altura de la cadera; si vuelve de la pared, a la del pecho, para bajarla.
  const incomoda = ({ y, pared }) => (!pared ? Math.abs(y - 1) * 0.9 : y > 1 ? Math.abs(y - 1.5) * 0.25 : 0.125 + (1 - y) * 0.9);
  const pideContra = (j) => j.tipo === 'plano' && (j.humano ? j.dir.z > 0.5 : !!j.ia.golpe?.contra);
  const claseDe = (tipo, { alto, volea, fuera, contra }, j) => (tipo === 'globo' ? 'globo' : fuera ? 'fuera' : tipo === 'dejada' ? 'dejada' : contra && pideContra(j) ? 'contrapared' : alto ? porAlto(tipo, j)
    : tipo === 'corte' ? tipo : volea ? 'volea' : 'plano'); // el remate, con la bola baja, es un golpe plano
  // Bolas altas que remata la IA según lo lejos que esté de la red, como en el pádel de verdad: encima de ella, casi todas; de media pista
  // hacia atrás, bandeja o víbora, que no ganan el punto pero dejan a la pareja en la red. Una alta pero no mucho se remata peor.
  const REMATA = [[2.6, 0.8], [3.8, 0.55], [5, 0.25], [6.2, 0.06]];
  const remata = (z, y) => { const i = REMATA.findIndex(([d]) => z < d); return (i < 0 ? 0 : REMATA[i][1]) * (y > 2.25 ? 1 : 0.55); };

  // Tramo recto de la bola de `a` a `b`: a qué distancia pasa de (x, z), la perpendicular a su marcha y a qué lado de ella queda el punto.
  const lejosDe = (b, x, z) => Math.abs(b.x - x) > 1.9 || Math.abs(b.z - z) > 1.9; // entre dos puntos la bola avanza menos de un metro: así ni se calcula
  function alPasar(a, b, x, z) {
    const ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez) || 1e-9, k = limitar(((x - a.x) * ex + (z - a.z) * ez) / (L * L), 0, 1);
    const nx = -ez / L, nz = ex / L;
    return { d: Math.hypot(x - a.x - ex * k, z - a.z - ez * k), nx, nz, s: Math.sign((x - a.x) * nx + (z - a.z) * nz) };
  }

  // Remates con efecto: puntos de bote que se prueban (metros desde el centro y desde la red).
  const EFECTOS = {
    por4:   { xs: [-3, -1.5, 0, 1.5, 3], zs: [1, 1.4, 1.8, 2.3, 2.8, 3.4] },
    por3:   { xs: [0.6, 1.2, 1.7, 2, 2.4, 3, 3.8], zs: [1.5, 2.6, 3.2, 3.8, 4.5, 5.2, 6] },
    vuelve: { xs: [-3, -1, 1, 3], zs: [2.4, 3.2, 4, 5, 6.2, 7.4, 8.6] },
  };
  const EFECTO_BOLA = 1.3, MARGEN_MIN = 0.12, RIESGO = 1.5; // RIESGO: cuánto más se desvían que un golpe normal
  const RIESGO_IA = 0.65, SUAVE = { por4: 0.7, por3: 1.25, vuelve: 1 }; // la IA ya falla más de por sí · SUAVE: cuánta de su fuerza pone en cada uno

  // Busca el mejor bote para que un remate desde `p` haga ese efecto. Devuelve null si desde ahí no sale:
  // el por 4 pide estar muy cerca de la red; el por 3, algo menos; traerla, estar cerca y pegarle fuerte.
  // `gira`: cuánto efecto de lado lleva el por 3. Cuanto más fuerte, más, y más cuesta salir a buscarla; aun a tope, algunas se devuelven.
  const giraCon = (c) => limitar((c - 0.4) / 0.5, 0, 1), GIRA_IA = 0.45; // el ordenador le saca menos, para que se pueda ir a por las suyas
  // A qué velocidad sale cada remate (m/s), según la fuerza `c` y los metros `d` hasta la red. El de traérsela pide mantener más cuanto más lejos.
  const VEL = { por4: (c) => 30 + 12 * c, por3: (c) => 26 + 6 * c, vuelve: (c, d) => 11 + 28 * c * c - 4 * Math.max(0, d - 3) };
  // A las personas, al ir a traérsela, les cuenta algo más la fuerza: les sale un 15 % más de veces. De un solo toque y desde el fondo del todo, no: así no vuelve.
  const TRAE = 0.069, conFuerza = (k, c, p) => (k === 'vuelve' ? c * (1 + TRAE * limitar((6.9 - Math.abs(p.z)) / 0.9, 0, 1) * limitar((c - 0.64) / 0.08, 0, 1)) : c);
  const VUELVE_MIN = 21; // más despacio no vuelve desde ningún sitio, y buscarlo cuesta caro: apuntar lento lleva hasta siete veces más

  function buscarEfecto(p, tipo, ax, c, xRivales, gira = giraCon(c)) {
    if (tipo === 'por3' && Math.abs(p.z) > 8.4) return null; // pegado al cristal propio no sale
    const lado = p.z > 0 ? 1 : -1, { xs, zs } = EFECTOS[tipo], vel = VEL[tipo](c, Math.abs(p.z));
    if (tipo === 'vuelve' && vel < VUELVE_MIN) return null;
    let mejor = null;
    for (const x0 of xs) {
      const x = K * (tipo === 'por3' ? x0 * Math.sign(ax || -p.x || 1) : x0);
      if (tipo !== 'por3' && Math.abs(ax) > 0.3 && x * ax < 0) continue;
      for (const z0 of zs) {
        const z = -lado * z0, t = Math.hypot(x - p.x, p.y, z - p.z) / vel;
        const v = resolverTiro(p, { x, z }, { t, margen: -9, ef: EFECTO_BOLA }), gl = tipo === 'por3' ? Math.sign(x) * gira : 0; v.gl = gl;
        if (v.libra < 0.14) continue;
        const r = trasElBote(p, v, EFECTO_BOLA, ALTURA_MAX);
        if (r.fin !== tipo || r.margen < MARGEN_MIN) continue;
        const nota = Math.min(r.margen, v.libra * 1.5, 0.6) - 0.5 * r.aTiro + 0.04 * Math.min(...[xRivales].flat().map((r) => Math.abs(x - r)));
        if (!mejor || nota > mejor.nota) mejor = { nota, x, z, t, tipo, gl };
      }
    }
    return mejor;
  }

  const destinoSaque = (cuadro, ax, c) => {
    const [a, b] = SAQUE_BUENO;
    return {
      x: cuadro * limitar((2.5 + ax * cuadro * 1.9) * K, 0.45, C.MX - 0.5),
      z: c <= b ? 4.6 + 1.5 * limitar((c - a + 0.3) / (b - a + 0.3), 0, 1) : 6.1 + ((c - b) / (1 - b)) * 2.6,
    };
  };

  // Desde fuera hay dos caminos: por el hueco de una puerta o por encima de la pared. Por la puerta va tensa y larga si el ángulo
  // lo permite; si ya se ha pasado la red, solo cabe suave, para que caiga corta junto a ella. Null si no cabe de ninguna forma, o si está justo cruzando el hueco: ahí ya no tiene que entrar por ningún sitio (`lat`).
  function porLaPuerta(b, id, ax, c) {
    const s = Math.sign(b.x), opciones = [];
    for (const hueco of [-1.15, -0.9, -0.6, -0.35, 0.45, 0.74, 1.05]) for (const dentro of [4.3, 3.7, 3, 2, 0.5, -1.5, -3.5]) {
      // La recta por el hueco tiene que acabar en el otro campo. Primero se calcula sin el roce del aire, que es casi gratis.
      const x = s * dentro * K, k = (x - b.x) / (s * C.MX - b.x), z = b.z + (id * hueco - b.z) * k, largo = -z * id;
      if (largo < 0.5 || largo > 8.4) continue;
      for (const vel of b.z * id > 0 ? [12 + 9 * c, 9 + 3 * c, 6.8, 5.2] : [7 + 3 * c, 6.8, 5.2, 4]) {
        const t = Math.hypot(x - b.x, z - b.z) / vel, vy = (C.R - b.y) / t + 0.5 * C.G * t, alto = (u) => b.y + vy * u - 0.5 * C.G * u * u;
        const red = hueco > 0 ? alto((t * b.z) / (b.z - z)) - 0.92 : 9, libra = Math.min(C.PUERTA_ALTO - alto(t / k), C.PUERTA - Math.abs(hueco), Math.abs(hueco) - 0.08, red);
        if (libra < 0.2) continue;
        opciones.push({ x, z, t, nota: Math.min(libra, 0.4) + 0.5 * Math.min(largo - 0.5, 0.5) + 0.02 * largo + 0.012 * vel - 0.07 * Math.abs(x - ax * ANCHO_TIRO) });
        break; // la más rápida que cabe
      }
    }
    // Y luego se comprueba de verdad, de la mejor a la peor.
    for (const o of opciones.sort((p, q) => q.nota - p.nota).slice(0, 6)) {
      const v = resolverTiro(b, o, { t: o.t, margen: -9 });
      if (v.lat && v.libra > 0.14 && v.lat.y < C.PUERTA_ALTO) return { ...o, cruce: v.lat };
    }
    return null;
  }
  // Por la puerta mientras quepa, salvo que se apunte hacia arriba o se pida un globo.
  const viaDe = (tipo, a, hay) => (hay && tipo !== 'globo' && a.z > -0.5 ? 'puerta' : 'encima');

  class Partido {
    // modo: 'una' persona, dos 'juntos' en la misma pareja o dos en 'contra'. solos: uno contra uno; en `todos` siguen estando los cuatro, pero el 1 y el 3 no salen a la pista. rasgos: por jugador, cómo es (ver #jugador).
    // remotos: quiénes juegan desde otro ordenador (en línea). Su entrada se pone desde fuera, en `todos[n].entrada`.
    // entreno: null | 'remate' | 'bandeja' | 'vibora' | 'globo' | 'dejada' | 'cristal' | 'contrapared' | 'puerta': un rival lanza siempre la misma clase de bola y no se cuentan puntos.
    constructor({ nivel = 'normal', formato = 'rapido', puesto = 'drive', demo = false, modo = 'una', solos = false, rasgos = [], remotos = [], entreno = null, azar = Math.random, marcador, energias, datos } = {}) {
      medir(solos);
      Object.assign(this, { nivel, demo, modo, solos, entreno, azar, t: 0, resto: 0, eventos: [], nEv: 0, faltas: 0, golpes: 0 }); // nEv: cuántas cosas han pasado, para que quien mira desde lejos sepa si la bola ha cambiado
      this.mandos = demo ? [] : { una: [0], juntos: [0, 1], contra: [0, 2] }[modo]; this.remotos = remotos; this.rasgos = rasgos;
      this.marcador = Object.assign(new Marcador(formato), marcador);
      this.arb = new Arbitro().saque(1, -1);
      this.bola = { x: 0, y: 1, z: 8, vx: 0, vy: 0, vz: 0, ef: 0, gl: 0, fuera: false }; // ef: liftado o cortado · gl: efecto de lado
      const otro = puesto === 'drive' ? 'reves' : 'drive';
      this.todos = [this.#jugador(0, 1, puesto), this.#jugador(1, 1, otro), this.#jugador(2, -1, 'drive'), this.#jugador(3, -1, 'reves')];
      this.personas = this.mandos.map((n) => this.todos[n]); this.yo = this.todos[0];
      this.todos.forEach((j, i) => { j.energia = j.aliento = energias?.[i] ?? 1; });
      if (solos) this.todos[1].ausente = this.todos[3].ausente = true;
      this.parejas = solos ? { [1]: [this.todos[0]], [-1]: [this.todos[2]] } : { [1]: this.todos.slice(0, 2), [-1]: this.todos.slice(2) };
      this.va = { [1]: null, [-1]: null };      // quién va a por la bola en cada pareja
      this.base = { [1]: ATRAS, [-1]: ATRAS };  // a qué distancia de la red juega cada pareja
      this.tPlan = { [1]: 0, [-1]: 0 };
      this.datos = { peloteoMax: 0, ganados: [0, 0], directos: [0, 0], efectos: [0, 0], ...datos };
      if (entreno) this.ensayos = { n: 0, bien: 0, racha: 0, mejor: 0 };
      this.#preparar(true);
    }

    // El de drive cubre la derecha de su pista y el de revés, la izquierda: `px` es el signo de x de su lado.
    // Rasgos de cada uno: mano (1 diestro, -1 zurdo), los de `deSerie` y, si lo lleva el ordenador, `cal`, que cambia los números de su nivel.
    #jugador(n, id, puesto) {
      const { mano = 1, cal, ...r } = this.rasgos[n] || {}, lleva = (i) => this.mandos.includes(i) || this.remotos.includes(i), humano = lleva(n), socio = !this.solos && lleva(n ^ 1); // en fácil, el compañero de una persona juega algo mejor
      return { n, id, puesto, px: id * (puesto === 'drive' ? 1 : -1), humano, remoto: this.remotos.includes(n), entrada: QUIETO, suelta: null, mano, r: this.#piernas(deSerie(r), humano), energia: 1, aliento: 1, corre: false, cal: this.#listo({ ...NIVELES[socio && !humano && this.nivel === 'facil' ? 'normal' : this.nivel], ...cal }), x: 0, z: id * 7.5, vx: 0, vz: 0, tipo: null, prep: 0, fuerza: 0, plan: null,
        desdeGolpe: 9, contacto: null, bloqueado: false, buffer: 0, dir: { x: 0, z: 0 }, pegada: 0.6, ia: { espera: 0, dejar: false, reflejo: true }, tPeligro: 0, peligro: null };
    }
    #piernas(r, humano) { return this.solos ? { ...r, vel: r.vel * (humano ? 1 : SOLOS.ia[this.nivel]), gasto: r.gasto * SOLOS.gasto } : r; }
    #listo(cal) { if (this.solos) cal.reaccion *= SOLOS.reaccion; return cal; }
    // Jugando uno contra uno no hay compañero: undefined.
    companero(j) { return this.parejas[j.id].find((o) => o !== j); }
    // Lo que le quita o le añade el cansancio: 1 con el aliento entero y 1 + k sin nada.
    #cansado(j, k) { return 1 + k * (1 - j.aliento) ** AGUANTA; }
    #aTope(j) { return j.r.rem * (REMATE + (1 - REMATE) * this.#cansado(j, -FLOJO)); } // la fuerza de su remate manteniendo hasta el final
    #corriendo(j) { return (j.humano ? CORRER : j.cal.vel) * j.r.vel * this.#cansado(j, -LENTO); }
    #fuera(j) { return (j.humano ? VEL_FUERA : j.cal.sale) * j.r.vel * this.#cansado(j, -LENTO); }
    #ritmo(j) { return j.humano && !j.corre ? ANDAR : this.#corriendo(j); } // a lo que va ahora mismo por la pista
    // Cuanto más cansado, más despacio baja: por largo que sea el partido, se acerca a FONDO sin llegar.
    #gastar(j, cuanto) { if (!this.entreno) j.energia -= GASTO[this.marcador.formato] * j.r.gasto * cuanto * (j.energia - FONDO) / (1 - FONDO); }
    // El aliento. `u`: a qué parte de su carrera va. Parado se recupera del todo en unos segundos; andando, menos; de trote en adelante, se gasta.
    #respirar(j, u, dt) {
      const { corre, vuelve, trote } = ALIENTO, k = u < trote ? (vuelve * (1 - u / trote)) / Math.max(0.6, j.r.gasto) : -corre * j.r.gasto * Math.min(1, (u - trote) / (1 - trote));
      if (!this.entreno) j.aliento = limitar(j.aliento + k * dt, 0, j.energia);
    }
    // Lado que cubre ahora mismo: el suyo, salvo que se hayan cruzado durante el punto.
    #cubre(j) { const o = this.companero(j); return o && (j.x - o.x) * j.px < -0.8 ? -j.px : j.px; }

    medir() { medir(this.solos); }
    get n() { return NIVELES[this.nivel]; }
    gauss() { return (this.azar() + this.azar() + this.azar() + this.azar() - 2) * Math.sqrt(3); }
    emitir(tipo, datos) { this.nEv++; this.eventos.push({ tipo, ...datos }); }

    // ---- Bucle -------------------------------------------------------------------------------
    // entrada: { x, z } de -1 a 1 vista por cada uno (x > 0 es su derecha y z < 0, hacia la red), corre: true | false y golpe: null | 'plano' | 'remate' | 'dejada' | 'globo'.
    // Con dos personas, una lista con la de cada una.
    actualizar(dt, entrada) {
      this.medir(); const lista = [entrada].flat(); this.personas.forEach((j, i) => { j.entrada = lista[i] || QUIETO; });
      this.resto = Math.min(this.resto + dt, 0.1);
      while (this.resto >= C.DT) { this.resto -= C.DT; this.#tic(C.DT); }
      const ev = this.eventos; this.eventos = [];
      return ev;
    }

    #tic(dt) {
      this.t += dt; this.tFase += dt;
      for (const j of this.todos) {
        j.desdeGolpe += dt;
        if (j.ausente) continue;
        if (j.humano && !j.entrada.golpe) j.bloqueado = false;
        if (this.fase === 'colocar') this.#irA(j, j.destino.x, j.destino.z, dt, esFuera(j.x) ? 5.5 : 3.75);
        else if (j.humano) this.#humano(j, j.entrada, dt);
        else if (this.entreno) this.#ayudante(j, dt);
        else this.#ia(j, dt);
        const u = Math.min(1.4, Math.hypot(j.vx, j.vz) / ((j.humano ? CORRER : j.cal.vel) * j.r.vel));
        if (this.fase !== 'colocar' && this.fase !== 'partido') this.#gastar(j, (0.03 + 0.04 * u + 0.93 * u ** 4) * dt);
        this.#respirar(j, this.fase === 'colocar' ? 0.2 : u, dt); // volviendo a su sitio entre puntos, descansa
      }

      if (this.fase === 'colocar') {
        const listos = this.todos.every((j) => j.ausente || Math.hypot(j.x - j.destino.x, j.z - j.destino.z) < 0.15);
        if (listos || this.tFase > 5) { if (this.entreno) this.#cargarLanzamiento(); else this.#listoParaSacar(); }
        this.#bolaEnMano();
      } else if (this.fase === 'lanza') {
        this.#lanzar();
      } else if (this.fase === 'saque' || this.fase === 'cargando') {
        this.#bolaEnMano();
      } else if (this.fase === 'bota') {
        this.#boteDeSaque();
      } else if (this.fase === 'juego' || this.fase === 'fin') {
        this.#moverBola(dt);
        if (this.fase === 'fin' && this.tFase > this.pausa) this.#preparar(false);
      }
    }

    #moverBola(dt) {
      const ev = [], z0 = this.bola.z;
      paso(this.bola, dt, ev, this.azar);
      if (this.entreno && (z0 + RED) * (this.bola.z + RED) < 0) this.sobre = this.bola.y; // a qué altura pasa por encima de quien está en la red
      for (const e of ev) this.#ocurre(e);
      const choque = this.#cuerpos();
      if (choque) this.#ocurre(choque);
    }

    #ocurre(e) {
      this.nEv++; this.eventos.push(e);
      if ((e.tipo === 'cristal' || e.tipo === 'malla') && this.arb.botes === 1) this.pared = true; // ha botado y ya viene de la pared
      this.pred = null;
      this.tPlan = { [1]: 0, [-1]: 0 };
      let r = this.fase === 'juego' && this.arb.evento(e);
      if (!r && this.fase === 'juego' && e.tipo === 'fuera') {
        // Sale tras el bote: si alguno de la pareja llega a buscarla, el punto sigue; si no, se acaba aquí.
        const j = this.#repartir(-this.arb.golpeador), p = j?.plan;
        if (p?.fuera && p.llega) this.emitir('persigue', { quien: j.id, n: j.n }); else r = this.arb.imposible();
      }
      if (!r && this.entreno && this.fase === 'juego') { this.#valorar(e); return; }
      if (r) { if (this.entreno) this.#suspender(r); else this.#resolver(r); }
    }

    // Bola contra jugador. Quien la tiene a tiro y está atento mete la pala antes de que le dé; si no, le da y pierde el punto su pareja.
    #cuerpos() {
      const b = this.bola;
      for (const j of this.todos) {
        if (j.desdeGolpe < 0.3 || j.ausente) continue; // la acaba de golpear él
        const c = tocaCuerpo(b, j);
        if (!c) continue;
        const prepara = j.humano && j.tipo;
        if (this.#aTiro(j) && (prepara || j.ia.reflejo || (!j.humano && j.ia.espera <= 0))) { if (!prepara) j.fuerza = 0.15; this.#golpear(j, prepara || 'plano', prepara ? j.dir : { x: this.azar() - 0.5, z: 0, fuerza: 0.15 }, true); return null; }
        rebotarCuerpo(b, j, c);
        return { tipo: 'cuerpo', n: j.n, lado: j.id, x: b.x, y: b.y, z: b.z, nx: c.nx, nz: c.nz, fuerza: -c.vn };
      }
      return null;
    }

    // Si la bola va a pasar enseguida por donde está `j`, hacia qué lado apartarse y cuándo llega; si no, null.
    #peligro(j) {
      if (this.t < j.tPeligro) return j.peligro;
      j.tPeligro = this.t + 0.025; j.peligro = null;
      const ps = this.prediccion().puntos;
      for (let i = 1; i < ps.length; i++) {
        const a = ps[i - 1], b = ps[i];
        if (b.t < this.t || Math.min(a.y, b.y) > CUERPO.alto + 0.1) continue;
        if (a.t > this.t + 0.7) break;
        if (lejosDe(b, j.x, j.z)) continue;
        const cruce = alPasar(a, b, j.x, j.z);
        if (cruce.d > CUERPO.r + 0.2) continue;
        const s = Math.abs(j.x) > C.MX - 0.9 && Math.abs(j.x) < C.MX ? -Math.sign(j.x) * Math.sign(cruce.nx || 1) : cruce.s || j.px;
        return (j.peligro = { x: cruce.nx * s, z: cruce.nz * s, t: b.t });
      }
      return null;
    }
    #esquivar(j, p, dt) { const v = this.#corriendo(j); this.#empujar(j, p.x * v, p.z * v, dt); }

    #resolver(r) {
      this.fase = 'fin'; this.tFase = 0; this.pausa = 1.5;
      for (const j of this.todos) Object.assign(j, { plan: null, tipo: null, prep: 0 });
      this.va = { [1]: null, [-1]: null };
      if (r.tipo === 'let') { this.emitir('let', r); return; }
      if (r.tipo === 'falta' && ++this.faltas < 2) { this.emitir('falta', r); return; }
      const doble = r.tipo === 'falta';
      const cierre = this.marcador.punto(r.gana);
      const i = Marcador.i(r.gana);
      this.datos.ganados[i]++;
      if (r.motivo === 'Saque directo') this.datos.directos[i]++;
      if (r.efecto && this.ultimo.clase !== 'remate') r.efecto = null;
      if (r.efecto) this.datos.efectos[i]++;
      this.datos.peloteoMax = Math.max(this.datos.peloteoMax, this.golpes);
      this.faltas = 0;
      this.pausa = cierre ? 2.6 : 1.9;
      this.emitir('punto', { ...r, motivo: doble ? 'Doble falta' : r.motivo, cierre, golpes: this.golpes, puerta: this.ultimo?.via === 'puerta' && r.gana === this.arb.golpeador, autor: this.ultimo?.n ?? -1 });
      this.final = { gana: r.gana, autor: this.ultimo?.n ?? -1, cierre }; // autor: quien dio el último golpe, bueno o malo
      if (cierre === 'partido') { this.fase = 'partido'; this.emitir('final', { gana: r.gana }); } else this.#destinos();
    }

    // Acabado el punto, los que lleva el ordenador se acercan a su pareja a chocar la pala y se van andando a su sitio para el siguiente.
    #entrePuntos(j, dt) {
      const o = this.companero(j), t = this.tFase, d = o ? Math.hypot(o.x - j.x, o.z - j.z) : 9, dentro = !!o && !esFuera(j.x) && !esFuera(o.x);
      if (!this.final || t < 0.55 || this.fase === 'partido') { this.#irA(j, j.x, j.z, dt, 0); return; }
      if (dentro && d < 4.4 && t < 1.45) { const falta = Math.max(0, d - 1.15); this.#irA(j, j.x + ((o.x - j.x) / d) * falta, j.z + ((o.z - j.z) / d) * falta, dt, 2.4); return; }
      this.#irA(j, j.destino.x, j.destino.z, dt, esFuera(j.x) ? 5 : 2.5);
    }

    // ---- Saque -------------------------------------------------------------------------------
    #preparar(yaColocados) {
      if (this.entreno) { this.#prepararEnsayo(yaColocados); return; }
      const { s, saca, resta, cuadro } = this.#destinos(); Object.assign(this, { sacador: saca, restador: resta, cuadro });
      this.base = { [s]: RED, [-s]: ATRAS }; this.va = { [1]: null, [-1]: null };
      this.fase = 'colocar'; this.tFase = 0; this.carga = 0; this.golpes = 0; this.pred = null;
      for (const j of this.todos) {
        Object.assign(j, { plan: null, tipo: null, prep: 0, buffer: 0, bloqueado: true });
        if (yaColocados && !j.ausente) Object.assign(j, { x: j.destino.x, z: j.destino.z, vx: 0, vz: 0 });
      }
      this.#bolaEnMano();
    }

    // Quién saca y quién resta ahora, y dónde se pone cada uno.
    #destinos() {
      const m = this.marcador, s = m.saca, lado = m.ladoSaque;
      // "Derecha" depende de hacia dónde mira cada uno: +x para el jugador, -x para el rival.
      const x = s * lado, cuadro = -x, enSaque = { x: x * 1.7 * K, z: s * (C.SAQUE + 0.75) };
      if (this.solos) { const [saca] = this.parejas[s], [resta] = this.parejas[-s]; saca.destino = enSaque; resta.destino = { x: cuadro * 2.2 * K, z: -s * 8.3 }; return { s, saca, resta, cuadro }; }
      // Saca por turnos uno de la pareja, con el otro ya en la red. Resta siempre el que juega en el lado al que va el saque.
      const saca = this.parejas[s][m.turnoSaque], resta = this.parejas[-s].find((j) => j.px === cuadro), red = this.companero(saca), otro = this.companero(resta);
      saca.destino = enSaque; red.destino = { x: red.px * 2.3, z: s * RED };
      resta.destino = { x: cuadro * 2.5, z: -s * 8.3 }; otro.destino = { x: otro.px * 2.4, z: -s * 6.9 };
      return { s, saca, resta, cuadro };
    }

    #listoParaSacar() {
      this.fase = 'saque'; this.tFase = 0; this.sacador.suelta = null; this.nBote = -1;
      this.iaCarga = limitar(0.68 + this.gauss() * 0.1 * this.n.error, 0.3, 1);
      this.emitir('listo', { saca: this.sacador.id, segundo: this.faltas === 1 });
    }

    #bolaEnMano() {
      const j = this.sacador;
      Object.assign(this.bola, { x: j.x + j.id * j.mano * BOLA_MANO[0], y: this.#botando(), z: j.z + j.id * BOLA_MANO[2], vx: 0, vy: 0, vz: 0, ef: 0, gl: 0, fuera: false });
    }

    // Antes de sacar la bota contra el suelo unas cuantas veces. En cuanto empieza a cargar el saque, vuelve a la mano.
    #botando() {
      const alto = BOLA_MANO[1], y = this.bola.y; if (this.fase !== 'saque') return this.fase === 'cargando' ? y + (alto - y) * Math.min(1, C.DT * 16) : alto;
      const t = this.tFase - 0.35, n = Math.floor(t / 0.8), u = t - n * 0.8, baja = 0.18, sube = 0.27;
      if (t < 0 || n % 6 > 2 || u > baja + sube) return alto;
      if (u >= baja && this.nBote !== n) { this.nBote = n; this.emitir('suelo', { x: this.bola.x, y: 0, z: this.bola.z, fuerza: 2.4, saque: true }); }
      return u < baja ? alto - (alto - C.R) * (0.6 * (u / baja) + 0.4 * (u / baja) ** 2) : C.R + (alto - C.R) * (1 - (1 - (u - baja) / sube) ** 2);
    }

    #boteDeSaque() {
      const caida = 0.25, total = BOTE_SAQUE, t = this.tFase, y0 = this.sueltaY, j = this.sacador, k = Math.min(1, t / total);
      this.bola.x = j.x + j.id * j.mano * (BOLA_MANO[0] + (BOLA_SAQUE[0] - BOLA_MANO[0]) * k); // la deja caer hacia el lado de la pala
      this.bola.z = j.z + j.id * (BOLA_MANO[2] + (BOLA_SAQUE[2] - BOLA_MANO[2]) * k);
      if (t < caida) { const u = t / caida; this.bola.y = y0 - (y0 - C.R) * (0.64 * u + 0.36 * u * u); } // la empuja hacia abajo, no solo la suelta
      else {
        if (!this.haBotado) { this.haBotado = true; this.emitir('suelo', { x: this.bola.x, y: 0, z: this.bola.z, fuerza: 3, saque: true }); }
        const u = 1 - (t - caida) / (total - caida);
        this.bola.y = 0.8 - (0.8 - C.R) * u * u;
      }
      if (t >= total) this.#sacar();
    }

    #sacar() {
      const j = this.sacador, c = this.carga;
      const error = (j.humano ? 0.14 : 0.2 + 0.3 * j.cal.error) * j.r.error * this.#cansado(j, TORPE);
      const d = destinoSaque(this.cuadro, this.apunta.x, c);
      const obj = { x: d.x + this.gauss() * error * K, z: -j.id * (d.z + this.gauss() * error) };
      const dist = Math.hypot(obj.x - this.bola.x, obj.z - this.bola.z);
      const v = resolverTiro(this.bola, obj, { t: dist / (8.5 + 11 * Math.min(c, SAQUE_BUENO[1])), margen: 0.16, ef: -0.3 });
      this.arb.saque(j.id, this.cuadro);
      this.#soltar(j, v, -0.3, 'saque');
      this.fase = 'juego';
    }

    #soltar(j, v, ef, clase, efecto = null, via = null) {
      const b = this.bola;
      j.contacto = { x: b.x, y: b.y, z: b.z };
      Object.assign(b, { vx: v.vx, vy: v.vy, vz: v.vz, ef, gl: v.gl || 0, fuera: esFuera(b.x) });
      Object.assign(j, { desdeGolpe: 0, clase, plan: null, tipo: null, prep: 0, buffer: 0, bloqueado: true, vueltas: null });
      const fuera = esFuera(b.x);
      j.tras = !!this.pared; this.pared = false; this.pred = null; this.golpes++;
      this.tPlan = { [1]: 0, [-1]: 0 }; this.va = { [1]: null, [-1]: null };
      const dejar = this.azar() < this.parejas[-j.id].at(-1).cal.juicio; // la pareja decide junta si una bola que se va fuera se deja pasar
      for (const o of this.parejas[-j.id]) { o.plan = null; o.ia.espera = o.cal.reaccion * (0.8 + 0.4 * this.azar()) * this.#cansado(o, 0.3); o.ia.dejar = dejar; o.ia.reflejo = this.azar() < (o.humano ? this.n.salva + o.r.salva : o.cal.reflejo); }
      const suyo = this.companero(j); if (suyo) Object.assign(suyo, { plan: null, tipo: j.humano || !suyo.humano ? null : suyo.tipo });
      this.ultimo = { clase, efecto, via, n: j.n, toque: j.humano ? j.toque?.como : null }; this.final = null;
      this.emitir('golpe', { quien: j.id, n: j.n, clase, efecto, fuera, via, pared: j.tras, fuerza: Math.hypot(v.vx, v.vy, v.vz), x: b.x, y: b.y, z: b.z, ...(j.humano && j.toque && clase !== 'saque' && { toque: j.toque.como }) });
      j.sigue = !!j.pulsa; j.pulsa = false; // sigue: no ha llegado a soltar el botón, así que lo que apriete ya cuenta para la bola siguiente
    }

    // ---- Predicción y colocación -------------------------------------------------------------
    // Recorrido futuro de la bola hasta que el punto acabaría si nadie la tocase.
    prediccion() {
      if (this.pred) return this.pred;
      const b = { ...this.bola }, arb = this.arb.copia(), puntos = [];
      let t = this.t, fin = null, bote = null, salida = null, n = 0, pared = !!this.pared;
      while (!fin && t < this.t + 6) {
        const ev = [];
        paso(b, C.DT, ev); t += C.DT;
        for (const e of ev) {
          if (e.tipo === 'suelo' && !bote) bote = { x: e.x, z: e.z, t };
          if ((e.tipo === 'cristal' || e.tipo === 'malla') && arb.botes === 1) pared = true;
          if (e.tipo === 'fuera' && !fin) salida ??= { x: e.x, z: e.z, t };
          fin ??= arb.evento(e);
        }
        if (n++ % 4 === 0) puntos.push({ t, x: b.x, y: b.y, z: b.z, fuera: b.fuera, volea: arb.botes === 0, pared, legal: arb.puedeGolpear(-this.arb.golpeador) && (this.entreno !== 'cristal' || pared) && (this.entreno !== 'contrapared' || arb.botes === 1) });
      }
      if (arb.botes === 0) salida = null; // sale sin haber botado: es mala, no hay que ir a buscarla
      return (this.pred = { puntos, fin, bote, salida: this.arb.salio ? this.bola : salida, sale: !!fin && fin.gana === -this.arb.golpeador });
    }

    // Mejor sitio y momento para que `j` golpee la bola que viene. Si la persona va andando y así no llega, lo busca corriendo y lo marca para avisarle.
    #planificar(j) {
      const p = this.#buscarSitio(j, this.#ritmo(j));
      if (j.humano && pideContra(j) && !(p?.llega && p.alto && (p.volea || p.z * j.id < CONTRA))) { const q = this.#buscarSitio(j, this.#ritmo(j), true); if (q?.llega) return q; } // si le llega alta, bandeja o víbora
      if (!j.humano && !p?.llega && j.cal.juicio > 0.7) { const q = this.#buscarSitio(j, this.#ritmo(j), true); if (q?.llega) return q; } // se le ha ido por detrás: de espaldas todavía llega
      if (!j.humano || j.corre || p?.llega) return p;
      const q = this.#buscarSitio(j, this.#corriendo(j));
      return q && Object.assign(q, { corriendo: q.llega && !q.fuera });
    }
    // `contra`: para jugarla de contrapared, de espaldas a la red y con la bola entre él y el cristal. Solo si va hacia atrás a por ella.
    #buscarSitio(j, vel, contra = false) {
      const puedeSalir = j.humano || j.cal.sale, remata = j.humano && j.tipo === 'remate', detras = remata && remateDe(j) === 'por4', alLado = j.tipo && claseDe(j.tipo, { alto: true }, j) !== 'remate'; // todo lo que no es remate se pega a un lado y sin saltar; el por 4, casi detrás de la cabeza
      let mejor = null;
      for (const q of this.prediccion().puntos) {
        if (!q.legal || q.t < this.t) continue;
        if (q.fuera) { if (puedeSalir) mejor = this.#planFuera(j, q, mejor); continue; }
        if (q.z * j.id < 0.35 || q.y > ALTURA_MAX) continue;
        if (contra && (q.volea || q.y > ALTO || q.y < 0.3 || q.z * j.id < CONTRA || q.z * j.id > 9.3 || (j.z - q.z) * j.id > (j.plan?.contra ? 0.9 : 0.4))) continue;
        const tq = q.t - this.t, alto = q.y > ALTO;
        for (const lado of [j.mano, -j.mano]) { // 1: la bola a su derecha
          const x = limitar(q.x - lado * j.id * (!alto ? 0.65 : alLado ? 0.55 : detras ? 0 : 0.25), -DENTRO, DENTRO);
          const z = j.id * limitar(q.z * j.id + (contra ? -0.3 : alto && detras ? 0.1 : 0.25), 0.6, 9.6);
          if (Math.hypot(q.x - x, q.z - z) > ALCANCE) continue;
          const holgura = tq - Math.max(0, distancia(j, x, z) - 0.25) / vel - 0.06;
          // Rematar compensa si no se está muy atrás; si no, mejor dejarla botar. Si vuelve alta de la pared, se le pega arriba, antes de que caiga.
          const coste = (alto ? (Math.abs(z) < 7.2 ? 0 : 0.35) : incomoda(q)) + tq * 0.35 + (lado === j.mano ? 0 : 0.12) + (alto ? Math.max(0, q.y - (alLado ? 2.3 : COMODA)) * 0.9 : 0)
            - (alto && (remata || j.cal.gusto?.remate) ? 0.45 : 0) + (q.y < 0.3 ? 1.2 : 0) + (holgura < 0 ? 3 - holgura * 12 : 0);
          if (mejor && coste >= mejor.coste) continue;
          const total = coste + (this.#estorba(x, z, q.t) ? 0.7 : 0);
          if (!mejor || total < mejor.coste) mejor = { coste: total, x, z, t: q.t, bola: q, lado, alto, volea: q.volea, pared: q.pared, contra, llega: holgura >= -0.05 };
        }
      }
      return mejor;
    }

    // Si esperando la bola en (x, z) le daría en el cuerpo antes de poder golpearla, por ejemplo de camino al cristal.
    #estorba(x, z, hasta) {
      const ps = this.prediccion().puntos;
      for (let i = 1; i < ps.length && ps[i].t < hasta - 0.05; i++) if (ps[i].t > this.t && ps[i].y < CUERPO.alto && !lejosDe(ps[i], x, z) && alPasar(ps[i - 1], ps[i], x, z).d < CUERPO.r + 0.1) return true;
      return false;
    }

    // Lo mismo con un punto del recorrido por fuera de la pista, al que se llega por la puerta.
    #planFuera(j, q, mejor) {
      const s = Math.sign(q.x);
      if (Math.abs(q.x) < FUERA + 0.2 || Math.abs(q.x) > LEJOS + 0.8 || Math.abs(q.z) > 10 || q.y > 2.6) return mejor;
      for (const lado of [j.mano, -j.mano]) {
        const x = s * limitar((q.x - lado * j.id * 0.65) * s, FUERA, LEJOS), z = j.id * limitar(q.z * j.id + 0.25, -3, 10.2);
        if (Math.hypot(q.x - x, q.z - z) > ALCANCE) continue;
        const holgura = q.t - this.t - Math.max(0, distancia(j, x, z) - 0.25) / this.#fuera(j) - 0.04;
        // Mejor antes de alejarse de la puerta: pasada la red se pierde ángulo para meterla por ahí. Es el mismo sitio en el que le pega si ya la tiene cómoda.
        const coste = 0.6 + Math.abs(q.y - 1) * 0.6 + Math.max(0, -q.z * j.id - 0.8) * 0.5 + (holgura < 0 ? 3 - holgura * 12 : 0);
        if (!mejor || coste < mejor.coste) mejor = { coste, x, z, t: q.t, bola: q, lado, alto: false, fuera: true, llega: holgura >= -0.05 };
      }
      return mejor;
    }

    // Cuándo y dónde va a golpear de verdad, para armar el gesto a tiempo: si el humano está lejos del sitio ideal, le pega cuando le pasa al lado.
    golpePrevisto(j) {
      const p = j.plan;
      if (!p || !this.#lejano(j, p)) return p;
      const q = this.#alPaso(j);
      return q ? { t: q.t, bola: q, x: j.x, z: j.z, alto: q.y > ALTO, volea: q.volea, pared: q.pared, contra: p.contra, llega: true } : p;
    }

    // Cuánto falta para el momento justo de soltar el botón, y cuánto se puede errar. Null si no le viene ninguna bola.
    tiempo(j = this.yo) {
      if (!j.humano || !this.#viene(j) || !j.plan) return null;
      const q = this.golpePrevisto(j), { antes, justo, bien } = SOLTAR, k = this.n.margen, c = j.cita; let t = q.t;
      if (!j.tipo && q.alto) t = this.prediccion().puntos.find((o) => o.t >= q.t && (o.y <= COMODA - 0.3 || o.t > q.t + 0.3))?.t ?? t; // si al final no la remata, le pega algo más abajo, así que un poco después
      t = this.#alPasarle(j, j.plan, t) - antes - (this.adelanto || 0);
      // Al llegarle la bola, el plan salta al siguiente sitio donde podría darle: el momento de soltar sigue siendo el que era.
      if (c?.n === this.golpes && t > c.t + 0.25 && this.t > c.t - 0.03 && this.t < c.t + antes + 0.05) t = c.t; else j.cita = { n: this.golpes, t };
      return { falta: t - this.t, justo: justo * k, bien: bien * k, tarde: Math.min(bien * k, antes - 0.015) };
    }
    // Si la bola le va a pasar al lado un poco antes del momento previsto, le pega entonces (lo mismo que mira `#intentarGolpe`).
    #alPasarle(j, p, hasta) {
      if (p.contra || p.fuera || !p.llega) return hasta; const lejos = this.#lejano(j, p), ps = this.prediccion().puntos, d = Math.hypot(p.x - j.x, p.z - j.z), v = this.#ritmo(j);
      for (let i = 1; i < ps.length && ps[i].t < hasta; i++) {
        const q = ps[i]; if (q.t <= this.t || !q.legal || q.fuera || q.y > ALTURA_MAX || (!lejos && p.t - q.t >= 0.25)) continue;
        const u = lejos || d < 0.01 ? 0 : Math.min(1, (v * (q.t - this.t)) / d), x = j.x + (p.x - j.x) * u, z = j.z + (p.z - j.z) * u;
        if ((q.z - ps[i - 1].z) * j.id > 0 && (q.z - z) * j.id > -0.2 && Math.hypot(q.x - x, q.z - z) <= ALCANCE) return q.t;
      }
      return hasta;
    }
    // Cómo de bien ha soltado el botón: `d`, segundos de más (tarde) o de menos (pronto).
    #valeSoltar(d) {
      const { justo, bien, pierde } = SOLTAR, k = this.n.margen, a = Math.abs(d); if (a <= justo * k) return { como: 'justo', mal: 0 };
      if (d > 0) return d <= Math.min(bien * k, SOLTAR.antes - 0.015) ? { como: 'bien', mal: 0 } : { como: 'tarde', mal: this.n.tarde };
      return a <= bien * k ? { como: 'bien', mal: 0 } : { como: 'pronto', mal: 0.3 + 0.7 * limitar((a - bien * k) / (pierde - bien * k), 0, 1) };
    }
    #suelta(j, d) { j.toque = { ...this.#valeSoltar(d), d, t: this.t }; }

    #lejano(j, p) { return j.humano && !p.fuera && Math.hypot(p.x - j.x, p.z - j.z) > this.n.ayuda; }

    // Reparte la bola: va quien la tenga mejor, y las del medio, quien la coja de derecha. Al humano se la deja si la pide preparando el golpe.
    #repartir(id) {
      if (this.espejo || this.t < this.tPlan[id]) return this.va[id];
      this.tPlan[id] = this.t + 0.08;
      let mejor = null, nota = Infinity;
      for (const j of this.parejas[id]) {
        if (this.entreno && !j.humano) continue; // aquí solo juega la persona
        j.plan = this.#leDejan(j) ? this.#planificar(j) : null;
        if (!j.plan) continue;
        const ajena = Math.max(0, -j.plan.bola.x * this.#cubre(j) - 0.25); // metros que se mete en el lado del compañero
        const pide = j.humano && j.tipo && j.plan.llega && distancia(j, j.plan.x, j.plan.z) < 2.2;
        const c = j.plan.coste + ajena * 0.5 - (this.va[id] === j ? 0.35 : 0) - (pide ? 0.8 : 0);
        if (c < nota) { nota = c; mejor = j; }
      }
      return (this.va[id] = mejor);
    }

    // El saque solo lo puede devolver el que resta.
    #leDejan(j) { return !this.arb.esSaque || j === this.restador; }

    #irA(j, x, z, dt, vel) {
      const [[ax, az], sigue] = camino(j, x, z), dx = ax - j.x, dz = az - j.z, d = Math.hypot(dx, dz);
      const v = sigue ? vel : Math.min(vel, d * 9);
      this.#empujar(j, d > 0.01 ? (dx / d) * v : 0, d > 0.01 ? (dz / d) * v : 0, dt);
    }

    #empujar(j, vx, vz, dt) {
      if (j.desdeGolpe < 0.16) { vx *= 0.45; vz *= 0.45; } // al golpear se clavan los pies
      const dx = vx - j.vx, dz = vz - j.vz, d = Math.hypot(dx, dz), max = ACEL * dt;
      const k = d > max ? max / d : 1;
      j.vx += dx * k; j.vz += dz * k;
      const x0 = Math.abs(j.x), s = Math.sign(j.x) || 1, z = (j.z + j.vz * dt) * j.id, puerta = z > EN_PUERTA[0] && z < EN_PUERTA[1];
      let x = (j.x + j.vx * dt) * s;
      if (x0 <= DENTRO) { if (Math.abs(x) > DENTRO && !(puerta && this.#puedeCruzar(j))) x = Math.sign(x) * DENTRO; }
      else x = limitar(x, x0 >= FUERA && !puerta ? FUERA : 0, LEJOS);
      const f = Math.abs(x);
      j.x = s * x;
      j.z = j.id * (f <= DENTRO ? limitar(z, 0.6, 9.6) : f >= FUERA ? limitar(z, -3, 10.2) : limitar(z, ...EN_PUERTA));
    }

    // La puerta solo se cruza si la bola que viene acaba fuera, para no salirse sin querer jugando en la red.
    #puedeCruzar(j) { return !j.humano || this.fase !== 'juego' || (this.#viene(j) && !!this.prediccion().salida); }

    // Dónde caería ahora mismo el golpe que prepara el humano, sin contar el error.
    apuntado(j = this.yo) {
      if (!j.humano) return null;
      if (this.sacador === j && ['saque', 'cargando'].includes(this.fase)) {
        const d = destinoSaque(this.cuadro, j.dir.x, this.carga);
        return { x: d.x, z: -j.id * Math.min(d.z, 9.6) };
      }
      if (!j.tipo || !this.#viene(j)) return null;
      if (j.plan?.fuera || this.bola.fuera) { const v = this.vueltas(j); return v && v[v.elegido]; }
      const clase = claseDe(j.tipo, j.plan || {}, j);
      const r = clase === 'remate' ? this.remates(j) : null, e = r?.elegido && r[r.elegido];
      if (e) return { x: e.x, z: e.z, efecto: e.tipo };
      const z = TIROS[clase](j.dir, j.fuerza * j.r.pot, Math.abs((j.plan?.bola || this.bola).z)).z;
      return { x: j.dir.x * ANCHO_TIRO, z: -j.id * z, larga: z > 9.8 }; // larga: con esa fuerza se va
    }
    // Si la bola que viene le toca a esa persona, y no a su compañero.
    vieneAlHumano(j = this.yo) { return j.humano && this.#viene(j) && this.va[j.id] === j; }

    #viene(j) { return this.fase === 'juego' && this.arb.golpeador === -j.id; }

    // De todo lo que la bola va a pasar a su alcance, sin moverse del sitio, el momento más cómodo: si se le va por detrás y vuelve del cristal, mejor a la vuelta que a ras de suelo.
    #alPaso(j) {
      let mejor = null, coste = Infinity;
      for (const q of this.prediccion().puntos) {
        if (!q.legal || q.fuera || q.t <= this.t || q.y > ALTURA_MAX) continue; const s = q.t - this.t, u = Math.min(s, 0.2), dz = q.z - j.z - j.vz * u; if (dz * j.id < -0.9 || Math.hypot(q.x - j.x - j.vx * u, dz) > ALCANCE - 0.1) continue;
        const c = s * 0.6 + (q.y > ALTO ? 0.35 + Math.max(0, q.y - COMODA) : incomoda(q)) + (q.y < 0.35 ? 0.6 : 0) + Math.max(0, dz * j.id) * 0.4;
        if (c < coste) { coste = c; mejor = q; }
      }
      return mejor;
    }

    // ---- Golpes ------------------------------------------------------------------------------
    #aTiro(j) {
      const b = this.bola;
      return this.#viene(j) && this.#leDejan(j) && this.arb.puedeGolpear(j.id) && (this.entreno !== 'cristal' || this.pared) && (this.entreno !== 'contrapared' || this.arb.botes === 1) && b.fuera === esFuera(j.x) && (b.fuera || b.z * j.id > 0.02) && b.y < (b.fuera ? 2.8 : ALTURA_MAX)
        && Math.hypot(b.x - j.x, b.z - j.z) <= ALCANCE;
    }

    // Con la bola a tiro, espera al momento previsto salvo que se esté escapando.
    #intentarGolpe(j, tipo, apunta) {
      if (this.espejo || !this.#aTiro(j)) return false;
      const b = this.bola, p = j.plan;
      const seVa = (b.x - j.x) * (b.vx - j.vx) + (b.z - j.z) * (b.vz - j.vz) > 0;
      if (this.#muyAlta(j, tipo) || (p?.contra && this.arb.botes === 0)) return false; // la contrapared, siempre después del bote
      if (p && !p.contra && !b.fuera && this.#lejano(j, p) && this.#alPaso(j)?.t > this.t + C.DT * 6) return false; // aún le va a quedar mejor
      const pasa = p && !p.contra && (this.#lejano(j, p) || p.t - this.t < 0.25) && b.vz * j.id > 0 && (b.z - j.z) * j.id > -0.2; // ya la tiene al lado: no deja que se le vaya detrás
      // Fuera, esperarla más allá solo quita ángulo para meterla por la puerta: si ya la tiene cómoda, le pega.
      const yaFuera = p && b.fuera && b.y < 1.25 && (p.bola.z - b.z) * j.id < -0.6 && (seVa || Math.hypot(b.x - j.x, b.z - j.z) < 1.05);
      if (p && p.llega && !(p.corriendo && !j.corre) && !pasa && !yaFuera && p.t > this.t + C.DT * 2 && !(seVa && !p.contra && Math.hypot(b.x - j.x, b.z - j.z) > ALCANCE - 0.2)) return false;
      this.#golpear(j, tipo, apunta);
      return true;
    }

    // La bola todavía baja por encima de la cabeza y en un momento la tendrá igual de cerca y a su altura: la espera en vez de saltar a por ella.
    #muyAlta(j, tipo) {
      const b = this.bola, dt = (b.y - (claseDe(tipo, { alto: true }, j) === 'remate' ? COMODA : COMODA - 0.2)) / -b.vy;
      if (b.fuera || b.vy > -1 || dt < 0 || dt > 0.15) return false;
      const x = b.x + b.vx * dt, z = b.z + b.vz * dt;
      return Math.abs(x) < C.MX - 0.1 && z * j.id > 0.1 && z * j.id < C.MZ - 0.1 && Math.hypot(x - j.x - j.vx * dt, z - j.z - j.vz * dt) < ALCANCE - 0.1;
    }

    // `encima`: la bola le venía al cuerpo y solo puede quitársela como pueda.
    #golpear(j, tipo, a, encima = false) {
      const b = this.bola, listo = encima ? 0 : limitar(j.prep / (j.humano ? PREPARA : CARGA_MAX), 0, 1), alto = b.y > ALTO;
      // Si la persona sigue apretando, ha tardado en soltar. No es culpa suya si la bola ha llegado antes de lo que decía el aro, o tan rápida que solo le ha dado tiempo a apretar.
      if (j.humano && !encima && j.pulsa) { const q = this.tiempo(j); this.#suelta(j, Math.max(q && j.prep > PREPARA ? -q.falta : 0, SOLTAR.justo * this.n.margen + 0.001)); }
      if (encima) j.toque = null; const toque = j.humano ? j.toque : null, mal = toque?.mal || 0;
      const lejos = limitar((Math.hypot(b.x - j.x, b.z - j.z) - 0.8) / 0.45, 0, 1);
      let c = j.r.pot * (j.humano ? j.fuerza * (1 - SOLTAR.afloja * mal) : (a.fuerza ?? 0.6) * j.cal.potencia * this.#cansado(j, -FLOJO));
      const llega = { alto, volea: this.arb.botes === 0, fuera: b.fuera, contra: !!j.plan?.contra && this.arb.botes === 1 && !b.fuera };
      let clase = claseDe(tipo, llega, j); const cr = j.humano ? j.r.rem * (REMATE + (1 - REMATE) * j.fuerza) * (1 - SOLTAR.afloja * mal) : c, especial = clase === 'remate' ? this.#efecto(j, a, cr) : null;
      const plano = clase === 'remate' && !especial && j.humano && quiereDe(a)[0] === 'vuelve'; // la B sola remata siempre, aunque no se la traiga
      if (especial || plano) c = cr; else if (clase === 'remate') clase = (j.humano ? j.fuerza >= VIBORA : c >= 0.3) ? 'vibora' : 'bandeja'; // desde ahí no sale
      const tiro = clase === 'globo' && !j.humano ? { z: 8.4, t: 1.62 + 0.43 * c + (this.azar() < 0.35 ? 0.49 * this.azar() : 0), margen: 1.4, ef: 0 } : TIROS[clase](a, c, Math.abs(b.z)); // el ordenador mide sus globos; algunos los sube más
      j.pegada = c; this.#gastar(j, 0.05 + 0.3 * c); if (!this.entreno) j.aliento = Math.max(0, j.aliento - (ALIENTO.golpe + ALIENTO.fuerza * c) * j.r.gasto);
      // Fallan más: los golpes sin preparar, muy fuertes, en carrera o estirado, las bolas muy bajas y los peloteos largos.
      const carrera = Math.min(1, Math.hypot(j.vx, j.vz) / A_TOPE);
      const { def } = j.r, sigma = ((j.humano ? ERROR_JUGADOR : ERROR_JUGADOR * 0.6 + 0.5 * j.cal.error)
        + 0.5 * lejos * def + 0.3 * (1 - listo) + SOLTAR.desvia * mal + (encima ? 0.35 * def : 0) + (tiro.vel > 20 && !especial ? ERROR_FUERZA * c : 0) + 0.45 * carrera * def + (b.y < 0.35 ? 0.25 * def : 0) + (clase === 'contrapared' ? 0.3 * def : clase === 'globo' && j.humano ? 0.2 * c : 0))
        * (1 + PELOTEO * Math.max(0, this.golpes - 8)) * j.r.error * this.#cansado(j, TORPE) * (toque?.como === 'justo' ? SOLTAR.afina : 1) * (['remate', 'bandeja', 'vibora'].includes(clase) ? j.r.tino : 1);
      this.arb.golpe(j.id);
      // La pareja sube y baja junta: arriba tras un globo, una bandeja o una víbora, o si ya estaba en la red; si no, defiende atrás.
      const rivalesAtras = this.parejas[-j.id].every((r) => Math.abs(r.z) > 5.5);
      this.base[j.id] = j.cal.gusto?.red || ['globo', 'bandeja', 'vibora'].includes(clase) || (Math.abs(j.z) < 5 && !b.fuera) || (rivalesAtras && this.azar() < 0.3) ? RED : ATRAS;
      if (especial) {
        const s = sigma * (j.humano ? RIESGO : RIESGO_IA), obj = { x: especial.x + this.gauss() * s * K, z: especial.z + this.gauss() * s };
        const v = resolverTiro(b, obj, { t: especial.t, margen: -9, ef: EFECTO_BOLA });
        v.vy += this.gauss() * s * 0.3; v.gl = especial.gl;
        this.#soltar(j, v, EFECTO_BOLA, clase, especial.tipo);
        return;
      }
      const hueco = b.fuera && viaDe(tipo, a, true) === 'puerta' ? porLaPuerta(b, j.id, a.x, c) : null;
      if (hueco) {
        const s = Math.min(sigma * RIESGO, ERROR_PUERTA) * limitar(Math.hypot(hueco.x - b.x, hueco.z - b.z) / 7, 0.5, 1); // hay que afinar más, sobre todo de lejos
        const obj = { x: hueco.x + this.gauss() * s, z: hueco.z + this.gauss() * s }, v = resolverTiro(b, obj, { t: hueco.t, margen: -9 });
        v.vy += this.gauss() * s * 0.3;
        this.#soltar(j, v, 0, clase, null, 'puerta');
        return;
      }
      if (clase === 'contrapared') {
        const v = contraPared(b, { x: limitar((a.x * 3 + this.gauss() * sigma) * K, -DENTRO, DENTRO), z: -j.id * (tiro.z + this.gauss() * sigma * 1.3) }, tiro.t);
        if (v) { v.vy += this.gauss() * sigma * 0.25; this.#soltar(j, v, 0, clase); return; }
        clase = 'globo'; Object.assign(tiro, { z: 7.6, t: 1.73, margen: 1.2 }); // demasiado baja o pegada al cristal: la levanta como puede
      }
      const obj = {
        x: limitar(a.x * ANCHO_TIRO + this.gauss() * sigma * K, -FUERA, FUERA),
        z: -j.id * Math.max(1.2, tiro.z - (a.corto || 0) + this.gauss() * sigma * 1.1),
      };
      const dist = Math.hypot(obj.x - b.x, obj.z - b.z);
      const v = resolverTiro(b, obj, { t: tiro.t ?? Math.max(0.18, dist / tiro.vel), margen: tiro.margen, ef: tiro.ef, encima: b.fuera });
      v.vy += this.gauss() * sigma * 0.3; if (tiro.gl) v.gl = tiro.gl * (Math.abs(obj.x) > 0.8 ? Math.sign(obj.x) : -j.mano * j.id); // la víbora se abre hacia el lado al que va; por el centro, hacia el contrario de la pala
      this.#soltar(j, v, tiro.ef, clase, plano && j.remates?.vuelve ? 'vuelve' : null, b.fuera ? 'encima' : null); // si iba a traérsela, el cuerpo acaba el mismo gesto
    }

    // Remate con efecto que va a dar `j`, o null si toca uno normal. La IA prueba primero el que ha pensado y, si desde ahí no sale, los demás.
    #efecto(j, a, c) {
      const b = this.bola, rival = this.parejas[-j.id].map((r) => r.x);
      if (j.humano) { // si con esa fuerza no sale pero con toda sí: el por 3 y el por 4 van con toda; al ir a traérsela, la bola se queda en el otro campo
        const todo = this.#aTope(j);
        for (const k of quiereDe(a)) { const e = buscarEfecto(b, k, a.x, conFuerza(k, c, b), rival) || (k !== 'vuelve' && buscarEfecto(b, k, a.x, todo, rival)); if (e) return e; }
        return null;
      }
      for (const t of a.efecto || []) { const e = buscarEfecto(b, t, t === 'por3' ? a.x : 0, c * SUAVE[t], rival, GIRA_IA * giraCon(c)); if (e) return e; }
      return null;
    }

    // Para las ayudas en pantalla: con la bola alta, si lo que prepara es bandeja, víbora o un remate.
    porAlto(j = this.yo) {
      const p = j.plan; if (!j.humano || !this.#viene(j) || !p?.alto || !p.llega || (this.va[j.id] !== j && !j.tipo) || (j.tipo && !['plano', 'remate'].includes(j.tipo)) || this.prediccion().sale) return null;
      return { bandeja: true, vibora: true, elegido: j.tipo ? claseDe(j.tipo, p, j) : null };
    }

    // Lo mismo con el remate: qué remates le salen al humano con la bola que viene y cuál tiene elegido.
    remates(j = this.yo) {
      const p = j.plan;
      if (!j.humano || !this.#viene(j) || (this.va[j.id] !== j && !j.tipo) || !p || !p.alto || !p.llega || this.prediccion().sale) return null;
      const q = p.bola, lado = Math.sign(j.dir.x), clave = [q.x, q.y, q.z].map((v) => Math.round(v * 4)).join() + lado;
      // La búsqueda cuesta unos milisegundos: se hace un remate por fotograma.
      // Al cambiar la bola se empieza por el que está eligiendo, y de los otros vale lo que se sabía: si no, el gesto y las ayudas irían y vendrían.
      if (j.remates?.clave !== clave) {
        const de = this.golpes, antes = j.remates?.de === de ? j.remates : {}, quiere = quiereDe(j.dir), { por4, por3, vuelve } = antes; // sin calcular todavía: undefined; null: no sale
        j.remates = { clave, de, por4, por3, vuelve, en: antes.en, faltan: ['vuelve', 'por3', 'por4'].sort((a, b) => quiere.includes(a) - quiere.includes(b)) };
      }
      const t = j.remates.en !== this.t && j.remates.faltan.pop();
      if (t) { j.remates[t] = buscarEfecto(q, t, lado, conFuerza(t, this.#aTope(j), q), this.parejas[-j.id].map((r) => r.x)) || (t === 'vuelve' ? false : null); j.remates.en = this.t; } // false: sin apuntar se remata igual, pero se queda en el otro campo
      return { ...j.remates, elegido: !j.tipo ? quiereDe(j.dir)[0] : claseDe(j.tipo, p, j) === 'remate' ? remateDe(j) : null, sitio: p };
    }

    // Qué remate con efecto está preparando `j`, para que se le note desde que arma el brazo. Null si es uno normal o no remata.
    intencion(j) {
      const p = j.plan; if (!j.tipo || !p?.alto || claseDe(j.tipo, p, j) !== 'remate') return null;
      if (j.humano) { const r = this.remates(j), t = remateDe(j); return t && r?.[t] ? t : null; }
      const a = j.ia.golpe; if (!a?.efecto) return null;
      a.faltan ??= [...a.efecto]; // en el mismo orden en que lo intenta al pegar, y uno por fotograma
      if (!a.sale && a.faltan.length) { const t = a.faltan.shift(); if (buscarEfecto(p.bola, t, t === 'por3' ? a.x : 0, j.fuerza * SUAVE[t], this.parejas[-j.id].map((r) => r.x), GIRA_IA * giraCon(j.fuerza))) a.sale = t; else if (!a.faltan.length) a.sale = null; }
      return a.sale || null;
    }
    // Qué golpe va a dar `j`, para que el cuerpo lo prepare.
    prepara(j, plan) { return claseDe(j.tipo, plan, j); }

    // Lo mismo con una bola que hay que devolver desde fuera: dónde bota y por dónde entra por cada camino, y cuál tiene elegido.
    vueltas(j = this.yo) {
      const p = j.plan;
      if (!this.vieneAlHumano(j)) return null;
      // Con la bola ya a tiro le va a pegar ahí, aunque el plan salte a un punto posterior: vale lo calculado.
      if (this.bola.fuera && j.vueltas && this.#aTiro(j)) return { ...j.vueltas, elegido: viaDe(j.tipo, j.dir, !!j.vueltas.puerta) };
      if (!p?.fuera || !p.llega) return null;
      const q = p.bola, tipo = j.tipo === 'globo' ? 'globo' : 'fuera', a = j.dir, f = Math.round(j.fuerza * 4) / 4;
      const clave = [...[q.x, q.y, q.z, a.x, a.z].map((v) => Math.round(v * 4)), f, tipo].join();
      if (j.vueltas?.clave !== clave) {
        const d = TIROS[tipo](a, f, Math.abs(q.z)), x = a.x * ANCHO_TIRO, z = -j.id * d.z;
        const v = resolverTiro(q, { x, z }, { t: d.t ?? Math.hypot(x - q.x, z - q.z) / d.vel, margen: d.margen, encima: true });
        j.vueltas = { clave, encima: { x, z, cruce: v.lat, lado: Math.sign(q.x) }, puerta: porLaPuerta(q, j.id, a.x, f) };
        if (j.vueltas.puerta) j.vueltas.puerta.lado = Math.sign(q.x);
      }
      return { ...j.vueltas, elegido: viaDe(tipo, a, !!j.vueltas.puerta) };
    }

    // ---- Jugador humano ----------------------------------------------------------------------
    // Con los dedos se apunta aparte: `mira` es hacia dónde se desliza el que pega, y la palanca solo mueve. Con teclas o mando, la misma dirección vale para las dos cosas.
    hacia(j, { x, z }) { const k = 1 / Math.max(1, Math.hypot(x, z)); return { x: x * k * j.id, z: z * k }; } // x, de la pista; z < 0, hacia la red sea cual sea su lado
    // Con los dedos también corre solo: si andando no llega a su bola, o si va a subir a la red o a volver atrás mientras la tienen los otros.
    conviene(j, e) {
      const largo = Math.hypot(e.x, e.z), dir = this.hacia(j, e), antes = j.trota; j.trota = false; if (this.fase !== 'juego') return false;
      if (this.vieneAlHumano(j)) {
        const q = j.plan; if (!q || q.fuera || this.prediccion().sale) return false;
        const dx = q.x - j.x, dz = q.z - j.z, d = Math.hypot(dx, dz), va = dir.x * dx + dir.z * j.id * dz > 0.3 * d * largo; if (!j.tipo && (largo < 0.1 || !va)) return false;
        return (j.trota = d > 0.3 && (d - 0.2) / Math.max(0.05, q.t - this.t - 0.15) > ANDAR * (antes ? 0.9 : 1.05));
      }
      const falta = ((dir.z < 0 ? RED : ATRAS) - Math.abs(j.z)) * Math.sign(dir.z); // hasta dónde le queda por ir hacia donde empuja
      return (j.trota = this.arb.golpeador === j.id && largo > 0.9 && Math.abs(dir.z) > 0.5 && falta > (antes ? 1.5 : 3));
    }

    #humano(j, e, dt) {
      const largo = Math.hypot(e.x, e.z), dir = this.hacia(j, e);
      j.dir = !e.mira ? dir : e.golpe || j.tipo || this.fase === 'cargando' ? this.hacia(j, e.mira) : { x: 0, z: 0 }; j.corre = !!e.corre;

      if (this.sacador === j && ['saque', 'cargando', 'bota'].includes(this.fase)) {
        this.#empujar(j, 0, 0, dt);
        // Desde otro ordenador llega ya decidido cuánto cargó, para que el retardo no le estropee el saque.
        if (j.suelta && this.fase !== 'bota') { this.carga = j.suelta.carga; this.#botar({ x: j.suelta.x * j.id, z: j.suelta.z }); j.suelta = null; }
        else if (this.fase === 'saque' && e.golpe && !j.bloqueado) { this.fase = 'cargando'; this.tFase = 0; }
        else if (this.fase === 'cargando') {
          const u = (this.tFase / 0.95) % 2;
          this.carga = u < 1 ? u : 2 - u;
          if (!e.golpe && !j.remoto) this.#botar(j.dir);
        }
        return;
      }

      // La fuerza la da el tiempo con el botón pulsado: un toque corto deja un golpe suave preparado y mantenerlo pega con todo.
      const pulsa = !!e.golpe && !j.bloqueado;
      if (j.pulsa && !pulsa && j.tipo) { const q = this.tiempo(j); this.#suelta(j, q ? -q.falta : -9); }
      if (!pulsa) j.sigue = false; if (pulsa) { if (!j.pulsa) { j.fuerza = 0; if (!j.sigue) j.toque = null; } j.tipo = e.golpe; j.buffer = ESPERA_GOLPE; }
      else if (!j.tipo || !this.vieneAlHumano(j) || this.prediccion().sale) j.buffer -= dt; // con una bola buena suya en camino, no caduca
      j.pulsa = pulsa;
      if (j.remoto && !pulsa && j.tipo && e.toque) { this.#suelta(j, e.toque[0]); j.fuerza = Math.min(this.#cansado(j, -FLOJO), e.toque[1]); } // desde otro ordenador llega ya medido cuándo soltó y cuánta fuerza llevaba, para que el retardo no le estropee el golpe
      if (j.buffer <= 0) { j.tipo = null; j.prep = 0; j.fuerza = 0; if (!pulsa && j.toque && this.t - j.toque.t > 0.5) j.toque = null; } // un instante más, para que se vea cómo ha soltado
      const pide = pideContra(j) ? 'contra' : j.tipo === 'remate' ? 'remate' : ''; if (pide !== (j.pedia || '')) { j.pedia = pide; this.tPlan[j.id] = 0; } // va a otro sitio: se vuelve a pensar ya

      const viene = this.#viene(j); if (!viene) j.remates = null;
      const mia = viene && this.#repartir(j.id) === j, plan = viene ? j.plan : null;
      j.vuelve = esFuera(j.x) || (j.vuelve && largo < 0.1 && Math.abs(j.x) > C.MX - 1.8); // está fuera, o entrando todavía
      const ritmo = this.#ritmo(j); let vx = dir.x * ritmo, vz = dir.z * j.id * ritmo;
      if (j.tipo && viene) {
        j.prep += dt; if (pulsa && j.plan) this.tiempo(j); if (pulsa) j.fuerza = Math.min(this.#cansado(j, -FLOJO), j.fuerza + dt / CARGA_MAX);
        // Al preparar el golpe, las flechas apuntan y los pies se ajustan solos si la bola está cerca: andando, o corriendo con Shift.
        // Si la bola se ha salido, corre él solo a buscarla por la puerta.
        if (plan && mia && (plan.fuera || Math.hypot(plan.x - j.x, plan.z - j.z) <= this.n.ayuda)) { this.#irA(j, plan.x, plan.z, dt, plan.fuera ? this.#fuera(j) : ritmo); vx = null; }
        if (this.#intentarGolpe(j, j.tipo, j.dir)) return;
      } else if (this.n.solo && plan && mia && largo < 0.1 && !this.prediccion().sale) {
        this.#irA(j, plan.x, plan.z, dt, plan.fuera ? this.#fuera(j) : plan.corriendo ? Math.max(ritmo, 3.2) : ritmo); vx = null; // en fácil va él solo, y trota si hace falta
      } else if (plan?.fuera && dir.x * plan.x > 0.3 && j.x * plan.x > 0 && Math.abs(j.x) > C.MX - 2 && !esFuera(j.x) && Math.abs(j.z) < 3.5) {
        this.#irA(j, Math.sign(plan.x) * (FUERA + 0.1), j.id * PASO, dt, this.#fuera(j)); vx = null; // empujar hacia la puerta la cruza
      } else if (!plan?.fuera && (esFuera(j.x) ? largo < 0.1 || dir.x * j.x < -0.3 : j.vuelve && largo < 0.1)) {
        this.#irA(j, Math.sign(j.x) * (C.MX - 2), j.id * 3.5, dt, this.#corriendo(j)); vx = null; // y vuelve a entrar por ella
      } else if (largo < 0.1 && this.fase === 'juego' && (!mia || this.prediccion().sale)) {
        const p = this.#peligro(j); if (p) { this.#esquivar(j, p, dt); vx = null; } // si está quieto y la bola no es suya, se aparta él solo
      }
      if (vx !== null) this.#empujar(j, vx, vz, dt);
    }

    // ---- En línea ----------------------------------------------------------------------------
    // Alguien entra a jugar desde otro ordenador en el puesto `n`, o se va y sigue la IA.
    ponerHumano(n, si, rasgos) {
      const j = this.todos[n]; this.remotos = this.remotos.filter((i) => i !== n); if (si) this.remotos.push(n);
      Object.assign(j, { humano: si, remoto: si, entrada: QUIETO, suelta: null, tipo: null, prep: 0, fuerza: 0, buffer: 0, plan: null, bloqueado: true, vuelve: false }); this.tPlan[j.id] = 0;
      if (rasgos) { j.mano = rasgos.mano; j.r = this.#piernas(deSerie(rasgos), si); }
      if (this.sacador === j && this.fase === 'cargando') { this.fase = 'saque'; this.tFase = 0; }
    }
    // Para el espejo de quien juega lejos: mueve a su jugador como lo hará el partido de verdad, sin decidir nada más.
    moverPersona(j, e, dt) { if (!e.golpe) j.bloqueado = false; this.#humano(j, e, dt); }

    #botar(dir) { this.fase = 'bota'; this.tFase = 0; this.haBotado = false; this.apunta = dir; this.sueltaY = this.bola.y; }

    // ---- Entrenamiento -----------------------------------------------------------------------
    // Un rival lanza la bola que toca practicar. Al otro, y al compañero, se les quita de la pista salvo que hagan falta de obstáculo.
    #prepararEnsayo(yaColocados) {
      const [yo, socio, lanza, otro] = this.todos, a = this.azar, tipo = this.entreno, s = a() < 0.5 ? -1 : 1;
      this.sacador = lanza; this.restador = yo; this.cuadro = -1; this.sobre = 0; this.lado = s; this.pared = false;
      socio.ausente = true; otro.ausente = !['globo', 'cristal', 'contrapared', 'dejada'].includes(tipo);
      const arriba = { x: 0.8 * yo.px, z: 4.8 }, atras = { x: 1.5 * s, z: -7.6 };
      yo.destino = { remate: { x: 0.8 * yo.px, z: 3 }, bandeja: arriba, vibora: arriba, globo: { x: 2.2 * yo.px, z: 7.3 }, dejada: { x: 1.4 * yo.px, z: 5.4 }, cristal: { x: 2.2 * yo.px, z: 6.6 }, contrapared: { x: 1.2 * yo.px, z: 5.2 }, puerta: { x: 2.6 * s, z: 3 } }[tipo];
      lanza.destino = { globo: { x: -1.9, z: -RED }, cristal: { x: -1.9, z: -RED }, contrapared: { x: -1.9, z: -RED }, dejada: { x: -2.2, z: -7.6 }, puerta: { x: -1.2 * s, z: -2.7 } }[tipo] || atras;
      otro.destino = tipo === 'dejada' ? { x: 2.2, z: -7.4 } : { x: 1.9, z: -RED }; socio.destino = { x: socio.x, z: socio.z };
      Object.assign(this, { base: { [1]: ATRAS, [-1]: ATRAS }, va: { [1]: null, [-1]: null }, fase: 'colocar', tFase: 0, carga: 0, golpes: 0, pred: null, final: null });
      for (const j of this.todos) {
        Object.assign(j, { plan: null, tipo: null, prep: 0, fuerza: 0, buffer: 0, bloqueado: true, vueltas: null });
        if (yaColocados && !j.ausente) Object.assign(j, { x: j.destino.x, z: j.destino.z, vx: 0, vz: 0 });
      }
      this.#bolaEnMano();
    }

    // Decide el lanzamiento: desde dónde le pega, con qué golpe y a dónde.
    #cargarLanzamiento() {
      const a = this.azar, j = this.sacador, tipo = this.entreno, s = this.lado, m = j.id * j.mano;
      const p = { x: j.x + m * (tipo === 'puerta' ? 0.25 : 0.62), y: { globo: 1.25, cristal: 1.25, contrapared: 1.25, puerta: 2.55 }[tipo] || 0.95, z: j.z + j.id * 0.4 };
      let tiro = null;
      if (tipo === 'remate') tiro = { clase: 'globo', ef: 0, v: resolverTiro(p, { x: (a() * 2 - 1) * 2.4, z: 3.8 + 1.2 * a() }, { t: 1.68 + 0.16 * a(), margen: 1.4, ef: 0 }) };
      if (tipo === 'bandeja' || tipo === 'vibora') tiro = { clase: 'globo', ef: 0, v: resolverTiro(p, { x: (a() * 2 - 1) * 2.4, z: 5.8 + 1.2 * a() }, { t: 1.68 + 0.16 * a(), margen: 1.4, ef: 0 }) };
      if (tipo === 'dejada') tiro = { clase: 'plano', ef: 0, v: resolverTiro(p, { x: (a() * 2 - 1) * 2, z: 3.2 + 1 * a() }, { t: 1.1 + 0.15 * a(), margen: 0.4, ef: 0 }) };
      // Honda y rápida, para que tras el bote dé en el cristal del fondo y vuelva.
      if (tipo === 'cristal') tiro = { clase: 'volea', ef: 0, v: resolverTiro(p, { x: (a() * 2 - 1) * 2.6, z: 7 + 0.9 * a() }, { t: 0.78 + 0.12 * a(), margen: 0.3, ef: 0 }) };
      // Por encima de quien espera, para que tenga que ir de espaldas a por ella.
      if (tipo === 'contrapared') tiro = { clase: 'globo', ef: 0, v: resolverTiro(p, { x: 1.2 * this.yo.px + (a() * 2 - 1) * 1.2, z: 6.3 + 0.7 * a() }, { t: 1.46 + 0.16 * a(), margen: 1.2, ef: 0 }) };
      if (tipo === 'globo') tiro = { clase: 'volea', ef: -0.2, v: resolverTiro(p, { x: (a() * 2 - 1) * 2.8, z: 5.6 + 1.6 * a() }, { t: 0.95 + 0.2 * a(), margen: 0.3, ef: -0.2 }) };
      // Para salir por la puerta, un remate por 3 flojito: el más flojo que se vaya fuera.
      for (const c of tipo === 'puerta' ? [0, 0.15, 0.3, 0.5] : []) { const e = !tiro && buscarEfecto(p, 'por3', s, c, []); if (e) { tiro = { clase: 'remate', efecto: 'por3', ef: EFECTO_BOLA, v: resolverTiro(p, e, { t: e.t, margen: -9, ef: EFECTO_BOLA }) }; tiro.v.gl = e.gl; } }
      this.tiro = { ...tiro, p }; this.fase = 'lanza'; this.tFase = 0;
      j.ia.golpe = tiro.efecto ? { efecto: [tiro.efecto], faltan: [], sale: tiro.efecto } : null;
      Object.assign(j, { tipo: tiro.clase === 'globo' ? 'globo' : 'plano', fuerza: 0.6, plan: { x: j.x, z: j.z, t: this.t + LANZA, bola: { ...p, t: this.t + LANZA }, alto: p.y > ALTO, volea: true, llega: true } });
      this.emitir('listo', { saca: j.id, ensayo: true });
    }

    #lanzar() {
      const { p, v, ef, clase, efecto = null } = this.tiro, j = this.sacador, k = Math.min(1, this.tFase / LANZA), u = Math.max(0, k * 2 - 1), x0 = j.x + j.id * j.mano * BOLA_MANO[0], z0 = j.z + j.id * BOLA_MANO[2];
      Object.assign(this.bola, { x: x0 + (p.x - x0) * u, y: BOLA_MANO[1] + (p.y - BOLA_MANO[1]) * u + 1.6 * u * (1 - u), z: z0 + (p.z - z0) * u });
      if (k < 1) return;
      Object.assign(this.bola, p); this.arb.saque(-1, 1); this.arb.golpe(-1);
      this.#soltar(j, v, ef, clase, efecto); this.fase = 'juego';
    }

    // Los que ayudan no juegan: se quedan en su sitio y se apartan si la bola les viene encima.
    #ayudante(j, dt) { const p = this.fase === 'juego' && this.#peligro(j); if (p) this.#esquivar(j, p, dt); else this.#irA(j, j.destino.x, j.destino.z, dt, 3); }

    // Tras cada golpe de la persona, si ya se sabe que ha salido bien no hace falta esperar a que acabe el punto.
    #valorar(e) {
      if (this.arb.golpeador !== 1 || e.tipo !== 'suelo' || e.lado !== -1) return;
      const { clase, via } = this.ultimo, hondo = Math.abs(e.z), bota = `Bota a ${hondo.toFixed(1).replace('.', ',')} m de la red`;
      if (this.entreno === 'puerta') this.#apuntar(!!via, via === 'puerta' ? '¡Por la puerta!' : via ? '¡Dentro!' : 'Buena, pero sin salir', via ? 'Devuelta desde fuera' : 'Déjala salir y ve a por ella');
      else if (this.entreno === 'globo') {
        if (clase !== 'globo') this.#apuntar(false, 'Eso no es un globo', 'Prepáralo con el botón de globo');
        else if (this.sobre < 2.7) this.#apuntar(false, 'Muy bajo', 'Te lo rematan desde la red');
        else this.#apuntar(hondo > 6.4, hondo > 6.4 ? '¡Buen globo!' : 'Corto', bota);
      } else if (this.entreno === 'bandeja' || this.entreno === 'vibora') {
        const es = this.entreno, nombre = { bandeja: 'una bandeja', vibora: 'una víbora', remate: 'un remate' }[clase], hasta = es === 'bandeja' ? 6 : 5.5;
        if (clase !== es) this.#apuntar(false, nombre ? `Eso es ${nombre}` : 'Ha bajado demasiado', !nombre ? 'Ponte debajo antes de que baje' : es === 'bandeja' ? clase === 'vibora' ? 'Empieza a apretar más tarde' : 'Sin apuntar, y apretando poco' : clase === 'bandeja' ? 'Empieza a apretar antes' : 'Sin apuntar arriba, abajo ni a un lado');
        else this.#apuntar(hondo > hasta, hondo <= hasta ? 'Corta' : es === 'bandeja' ? '¡Buena bandeja!' : '¡Buena víbora!', bota);
      } else if (this.entreno === 'dejada') {
        if (clase !== 'dejada') this.#apuntar(false, 'Eso no es una dejada', 'Prepárala con el botón de dejada');
        else this.#apuntar(hondo < 3, hondo < 3 ? '¡Muerta en la red!' : 'Larga', bota);
      } else if (this.entreno === 'contrapared') this.#apuntar(clase === 'contrapared', clase === 'contrapared' ? '¡Contrapared!' : 'Buena, pero de cara', clase === 'contrapared' ? bota : 'Déjala botar, ve hacia atrás y pégale sin soltar abajo');
      else if (this.entreno === 'cristal') this.#apuntar(hondo > 4.5, hondo > 4.5 ? '¡Buena salida!' : 'Corta', hondo > 4.5 ? (clase === 'globo' ? 'Globo al fondo' : bota) : 'Más honda, o te la volean desde la red');
    }
    // El punto ha acabado: en el remate vale que la bola se vaya por encima o vuelva a su campo.
    #suspender(r) {
      const mio = this.arb.golpeador === 1, gano = r.gana === 1;
      if (!mio) this.#apuntar(false, r.motivo === 'Bola al cuerpo' ? 'Te ha dado' : 'Se te ha escapado', { puerta: 'Prepara el golpe y corre solo a buscarla', cristal: 'Hazte a un lado y prepara el golpe: le pega a la vuelta', contrapared: 'Corre hacia atrás a por ella y pégale sin soltar abajo' }[this.entreno] || (this.yo.tipo ? 'Acércate más a donde cae' : 'Prepara el golpe antes'));
      else if (this.entreno === 'remate' && gano) { const sale = this.ultimo.clase === 'remate' && r.efecto; this.#apuntar(!!sale, sale ? null : 'Buena, pero no sale', sale ? r.motivo : 'Mantén más el botón, o apunta arriba o a un lado', sale); }
      else this.#apuntar(false, 'Fallo', r.motivo);
    }
    #apuntar(bien, titulo, detalle, efecto = null) {
      const como = this.ultimo?.toque; if (!bien && ['pronto', 'tarde'].includes(como) && this.arb.golpeador === 1 && !titulo.startsWith('Eso')) detalle = como === 'pronto' ? 'Has soltado pronto: espera a que se cierre el aro' : 'Has soltado tarde: hazlo al cerrarse el aro';
      const q = this.ensayos; q.n++; if (bien) q.bien++; q.racha = bien ? q.racha + 1 : 0; q.mejor = Math.max(q.mejor, q.racha);
      this.fase = 'fin'; this.tFase = 0; this.pausa = 1.4; this.arb.cerrado = true; this.va = { [1]: null, [-1]: null };
      for (const j of this.todos) Object.assign(j, { plan: null, tipo: null, prep: 0 });
      this.emitir('ensayo', { bien, titulo, detalle, efecto, golpes: this.golpes });
    }

    // ---- IA ----------------------------------------------------------------------------------
    #ia(j, dt) {
      if (this.sacador === j && ['saque', 'cargando', 'bota'].includes(this.fase)) {
        this.#empujar(j, 0, 0, dt);
        if (this.fase === 'saque' && this.tFase > 1.1) { this.carga = this.iaCarga; this.#botar({ x: this.azar() * 2 - 1, z: 0 }); }
        return;
      }
      if (this.fase !== 'juego') { this.#entrePuntos(j, dt); return; }

      const viene = this.#viene(j);
      if (viene) j.ia.espera -= dt;
      if (viene && this.#repartir(j.id) === j) {
        // La que se va a ir fuera se ve venir: quien sale a buscarla arranca antes.
        if (j.ia.espera > (j.plan?.fuera ? j.cal.reaccion * 0.6 : 0)) { this.#empujar(j, j.vx * 0.9, j.vz * 0.9, dt); return; }
        const plan = j.plan, pred = this.prediccion(), p = this.#peligro(j);
        // Antes de que le toque golpear, se quita de en medio: la bola que se va fuera, o la que pasa hacia el cristal.
        if (!plan || (pred.sale && this.arb.botes === 0 && j.ia.dejar)) { if (p) this.#esquivar(j, p, dt); else this.#empujar(j, 0, 0, dt); return; }
        if (p && p.t < plan.t - 0.08) { this.#esquivar(j, p, dt); return; }
        this.#irA(j, plan.x, plan.z, dt, plan.fuera ? this.#fuera(j) : this.#prisa(j, plan));
        if (plan.t - this.t < 0.7) {
          if (!j.tipo) { j.ia.golpe = this.#elegir(j, plan); j.tipo = j.ia.golpe.tipo; j.fuerza = (j.ia.golpe.fuerza ?? 0.6) * j.cal.potencia * this.#cansado(j, -FLOJO); j.prep = 0; } // decide al armar el brazo
          j.prep += dt;
          this.#intentarGolpe(j, j.tipo, j.ia.golpe);
        } else j.tipo = null;
      } else { j.tipo = null; j.prep = 0; this.#cubrir(j, viene, dt); }
    }

    // Si le sobra tiempo va más despacio, para llegar un poco antes que la bola sin gastar de más.
    #prisa(j, plan) { const v = this.#corriendo(j), falta = plan.t - this.t - 0.35; return falta > 0 ? limitar(distancia(j, plan.x, plan.z) / falta, v * 0.6, v) : v; }

    // Sin bola: guarda su lado a la altura de la pareja, bascula hacia donde está la bola y tapa el hueco si el compañero se va lejos.
    #cubrir(j, viene, dt) {
      const p = (!viene || j.ia.espera <= 0) && this.#peligro(j);
      if (p) { this.#esquivar(j, p, dt); return; }
      const o = this.companero(j), lado = this.#cubre(j), bote = this.prediccion().bote;
      // Solo tiene que tapar todo el ancho: en la red se arrima al lado por el que se la van a pasar; atrás, casi en el centro.
      if (!o) { const z = this.base[j.id]; this.#irA(j, (bote ? bote.x : 0) * (z < 5 ? 0.35 : 0.12), j.id * z, dt, this.#corriendo(j)); return; }
      // Si un rival ha salido a por la bola, uno tapa la puerta desde la red y el otro cierra el centro.
      const sale = !viene && this.va[-j.id]?.plan;
      if (sale && sale.fuera && j.cal.colocacion > 0.5) {
        const s = Math.sign(sale.x), tapa = lado === s;
        this.#irA(j, s * (tapa ? 2.9 : -0.6), j.id * (tapa ? 1.7 : 2.6), dt, this.#corriendo(j)); return;
      }
      let z = this.base[j.id];
      if (o.humano && Math.abs(o.z) < 4.6 && !esFuera(o.x)) z = RED;            // sube con la persona
      if (viene && o.plan && Math.abs(o.plan.z) > 6.2) z = Math.max(z, 6.6);   // y bajan los dos si les hacen un globo
      const x = esFuera(o.x) || (viene && o.plan?.fuera) ? lado * 0.6 : lado * (z < 5 ? 2.1 : 2.4) + (bote ? bote.x : 0) * 0.22;
      this.#irA(j, x, j.id * z, dt, this.#corriendo(j) * (viene ? 0.8 : 0.9));
    }

    // Parejas del torneo con una manía: lo que harían casi siempre. Null si esta vez juegan como los demás.
    #aSuEstilo(j, plan, g, cerca, enRed) {
      const azar = this.azar, x = azar() * 1.9 - 0.95;
      if (plan.fuera) return null;
      if (g.globo && azar() < (plan.alto ? g.globo * 0.6 : g.globo)) return { tipo: 'globo', x: x * 0.8, z: 0, corto: azar() < j.cal.corto ? 1 + 2 * azar() : 0 };
      if (g.remate && plan.alto) return { tipo: 'plano', x, z: azar() * 1.6 - 0.8, efecto: this.#pensarEfecto(j), fuerza: 0.85 + 0.15 * azar() };
      if (g.remate && azar() < g.remate) return { tipo: 'plano', x, z: -0.3, fuerza: 0.85 + 0.15 * azar() };
      if (g.dejada && !plan.alto && enRed < 2 && azar() < g.dejada) return { tipo: 'dejada', x, z: 0 };
      return null;
    }

    // Qué remate con efecto intenta y, si no le sale, por cuál sigue. Null si va a rematar normal.
    #pensarEfecto(j) {
      if (this.azar() >= j.cal.efecto) return null;
      const u = this.azar(); return u < 0.65 ? ['por3', 'por4'] : u < 0.9 ? ['por4', 'por3'] : ['vuelve', 'por3'];
    }

    // Una bola alta: remate, víbora o bandeja. La víbora pide fuerza y estar metido en la pista; quien no la tiene, bandeja.
    #porArriba(j, plan, x) {
      const azar = this.azar, d = Math.abs(plan.z), pide = (f) => f / (j.cal.potencia * this.#cansado(j, -FLOJO));
      if (azar() < remata(d, plan.bola.y)) return { tipo: 'plano', x, z: azar() * 1.6 - 0.8, efecto: this.#pensarEfecto(j), fuerza: 0.7 + 0.3 * azar() };
      const vibora = azar() < (d < 5.2 ? 0.55 : 0.3) && pide(0.52) <= 1;
      return { tipo: 'corte', x, z: azar() * 1.2 - 0.4, fuerza: vibora ? limitar(pide(0.52 + 0.3 * azar()), 0, 1) : pide(0.2 + 0.25 * azar()) };
    }

    // Elige golpe como en dobles: globo si los rivales están en la red, al hueco si están atrás y a los pies o al medio si no hay otra.
    #elegir(j, plan) {
      const rs = this.parejas[-j.id], azar = this.azar, n = j.cal, cerca = Math.abs(j.z) < 5.2, enRed = rs.filter((r) => Math.abs(r.z) < 4.8).length;
      const hueco = (z) => [-0.95, -0.55, 0, 0.55, 0.95].map((x) => ({ x, d: Math.min(...rs.map((r) => Math.hypot(x * ANCHO_TIRO - r.x, (z - Math.abs(r.z)) * 0.5))) + azar() * 0.8 }))
        .reduce((a, b) => (b.d > a.d ? b : a)).x;
      const g = n.gusto, manda = g && this.#aSuEstilo(j, plan, g, cerca, enRed); if (manda) return manda;
      const x = azar() < n.colocacion ? hueco(cerca ? 7 : 6.5) : azar() * 1.6 - 0.8, corto = azar() < n.corto ? 1.5 + 2.5 * azar() : 0, u = azar();
      if (plan.contra) return { tipo: 'plano', x: azar() * 1.6 - 0.8, z: 1, contra: true, fuerza: 0.2 + 0.4 * azar() };
      if (plan.fuera) return { tipo: u < 0.2 ? 'globo' : 'plano', x, z: azar() < n.colocacion ? 1 : -1 }; // los buenos buscan más la puerta; los demás la echan por encima
      if (plan.alto) return this.#porArriba(j, plan, x);
      if (!enRed && plan.bola.y > 0.45 && azar() < n.dejada * (cerca ? 1 : 0.35)) return { tipo: 'dejada', x, z: 0 }; // los dos atrás: se la deja muerta en la red
      if (enRed === rs.length) return u < (cerca ? 0.25 : 0.55) ? { tipo: 'globo', x: azar() * 1.4 - 0.7, z: 0, corto } : u < 0.68 ? { tipo: 'plano', x, z: 0.4, fuerza: 0.1 + 0.2 * azar() } : { tipo: u < 0.85 ? 'plano' : 'corte', x, z: 0, fuerza: 0.9 }; // a los pies, suave, o fuerte por el hueco
      if (cerca) return { tipo: 'plano', x, z: -0.3 + azar() * 0.5, fuerza: plan.bola.y > 1 ? 0.6 + 0.4 * azar() : 0.25 }; // la volea alta se pega; la baja se coloca
      if (u > 0.7) return { tipo: 'globo', x: azar() * 1.4 - 0.7, z: 0, corto };
      return { tipo: u > 0.48 ? 'corte' : 'plano', x, z: u > 0.48 ? -0.7 : -0.4 + azar() * 0.7, fuerza: 0.35 + 0.65 * azar() };
    }
  }

  Object.defineProperty(P, 'PUERTA_X', { get: () => FUERA, configurable: true });
  Object.assign(P, { Partido, NIVELES, SAQUE_BUENO, ALTO, CARGA_MAX, PUERTA_Z: PASO, BOLA_SAQUE, BOTE_SAQUE, buscarEfecto, porLaPuerta, claseDe });
})((globalThis.Padel ??= {}));

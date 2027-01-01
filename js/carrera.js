// La carrera de tu jugador: sus cualidades y su media, la experiencia, los niveles y las categorías de los torneos. Solo cuentas: ni guarda ni pinta.
(function (P) {
  const { NIVELES } = P, limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---- Cualidades ----------------------------------------------------------------------------
  // Se empieza con BASE en las seis, que es jugar como el jugador de siempre. Cada nivel da POR_NIVEL puntos, uno por cualidad: un punto más de media.
  const CUALIDADES = ['potencia', 'control', 'velocidad', 'resistencia', 'remate', 'defensa'], BASE = 60, MIN = 40, MAX = 99, POR_NIVEL = CUALIDADES.length;
  const TRAMOS = [[85, 1], [90, 2], [95, 3], [MAX, 4]]; // hasta qué valor cuesta cada punto lo que dice al lado
  const cuesta = (q) => TRAMOS.find(([hasta]) => q < hasta)?.[1] ?? Infinity; // pasar de q a q + 1
  const coste = (q) => { let n = Math.min(q, BASE) - BASE; for (let i = BASE; i < q; i++) n += cuesta(i); return n; }; // por debajo de BASE se devuelven puntos
  const gastados = (p) => CUALIDADES.reduce((n, k) => n + coste(p[k]), 0), suma = (p) => CUALIDADES.reduce((n, k) => n + p[k], 0);
  const mediaDe = (p) => Math.floor(suma(p) / CUALIDADES.length);
  // El mismo estilo, pero con 60 de media: así se juega donde el progreso no cuenta.
  const igualar = (p) => { const d = suma(p) / CUALIDADES.length - BASE; return { ...p, ...Object.fromEntries(CUALIDADES.map((k) => [k, limitar(p[k] - d, MIN, MAX)])) }; };
  // Lo que hace cada una en la pista, para `Partido`. A partir de 80, cada punto se nota algo menos.
  function rasgosDe(p) {
    const u = (k) => { const v = (p[k] - BASE) / 10; return v > 2 ? 2 + (v - 2) * 0.7 : v; };
    return { mano: p.mano, pot: 1 + 0.06 * u('potencia'), error: 1 - 0.14 * u('control'), vel: 1 + 0.05 * u('velocidad'), gasto: 1 - 0.18 * u('resistencia'), rem: 1 + 0.03 * u('remate'), tino: 1 - 0.12 * u('remate'), def: 1 - 0.16 * u('defensa'), salva: 0.08 * u('defensa') };
  }

  // ---- Experiencia y niveles -----------------------------------------------------------------
  const TOPE = 1 + (CUALIDADES.length * coste(MAX)) / POR_NIVEL, pide = (n) => 100 + 12 * (n - 1); // TOPE: con ese nivel ya están las seis a 99 · pide: experiencia para pasar del nivel n al siguiente
  function nivelDe(exp) { let nivel = 1, tiene = exp; while (nivel < TOPE && tiene >= pide(nivel)) tiene -= pide(nivel++); return nivel < TOPE ? { nivel, tiene, pide: pide(nivel) } : { nivel, tiene: 1, pide: 1, tope: true }; }
  const puntosDe = (exp) => (nivelDe(exp).nivel - 1) * POR_NIVEL;
  // Lo que da un partido: más cuanto más largo y cuanto mejor sea el rival. Perder también da, y nunca quita. Con amigos da poco, para que nadie suba dejándose ganar.
  const DURA = { rapido: 60, set: 120, partido: 260 }, PERDER = 0.4, AMIGOS = 0.25;
  const experiencia = ({ gano, formato, mia, rival, amigos }) => Math.round(DURA[formato] * (gano ? 1 : PERDER) * limitar(1 + 0.04 * (rival - mia), 0.5, 1.75) * (amigos ? AMIGOS : 1));
  // Lo guardado puede estar tocado: se queda solo lo que vale.
  const carrera = (d) => { const n = (v) => (Number.isSafeInteger(v) && v > 0 ? Math.min(v, 1e6) : 0); return { exp: n(d?.exp), ganados: CATEGORIAS.map((_, i) => n(d?.ganados?.[i])) }; };

  // ---- El ordenador, según su media ------------------------------------------------------------
  const CUMBRE = { vel: 3.85, reaccion: 0.16, error: 0.34, juicio: 1, colocacion: 0.97, potencia: 1.05, corto: 0.12, efecto: 0.85, dejada: 0.2, sale: 6.7, reflejo: 0.88 };
  const ESCALA = [[55, NIVELES.facil], [70, NIVELES.normal], [90, NIVELES.dificil], [MAX, CUMBRE]], MEDIA = { facil: 55, normal: 70, dificil: 90 }; // MEDIA: la que se le supone al ordenador en cada nivel
  function calDe(media) {
    const m = limitar(media, ESCALA[0][0], MAX), i = Math.max(1, ESCALA.findIndex(([v]) => m <= v)), [a, x] = ESCALA[i - 1], [b, y] = ESCALA[i], u = (m - a) / (b - a);
    return Object.fromEntries(Object.keys(CUMBRE).map((k) => [k, x[k] + (y[k] - x[k]) * u]));
  }

  // ---- Categorías ----------------------------------------------------------------------------
  // abre: con qué media se entra · rivales: la media de quienes la juegan · nivel: las ayudas que tienes · premio: lo que da ganar el torneo, además de sus partidos.
  // En todas hay una pareja de cada estilo (ver PAREJAS, en torneo.js), con su nombre.
  const ESTILOS = ['globos', 'dejadas', 'red', 'muro', 'remate', 'incansables', 'completos'];
  const CATEGORIAS = [
    { nombre: '5ª', abre: 60, rivales: 59, nivel: 'facil', premio: 100, n: 'Ayuso Becerra Cañete Dorado Espejo Frías Gamero Hierro Ibarra Jurado Lozano Madrid Naranjo Osuna' },
    { nombre: '4ª', abre: 66, rivales: 67, nivel: 'normal', premio: 120, n: 'Pineda Quesada Rueda Salas Trujillo Urbano Valverde Yuste Zamora Alcaide Barrios Castaño Deza Escobar' },
    { nombre: '3ª', abre: 73, rivales: 74, nivel: 'normal', premio: 140, n: 'Fajardo Galindo Heredia Izquierdo Jaén Lara Morente Nevado Ocaña Pedraza Reina Segura Toledano Ureña' },
    { nombre: '2ª', abre: 80, rivales: 83, nivel: 'normal', premio: 160, n: 'Vaquero Zafra Arjona Bonilla Crespo Durán Estrada Figueroa Guijarro Hornero Infante Jerez Ledesma Marchena' },
    { nombre: '1ª', abre: 87, rivales: 91, nivel: 'normal', premio: 200, n: 'Navas Ojeda Palacios Redondo Sotillo Tejada Ugarte Varela Yáñez Zurita Aranda Bellido Cárdenas Delgado' },
  ].map(({ n, ...c }) => { const l = n.split(' '); return { ...c, parejas: Object.fromEntries(ESTILOS.map((e, i) => [e, [l[2 * i], l[2 * i + 1]]])) }; });
  const abiertas = (media) => CATEGORIAS.filter((c) => media >= c.abre).length; // cuántas, empezando por la 5ª

  Object.assign(P, { CUALIDADES, BASE, MIN, MAX, cuesta, gastados, mediaDe, igualar, rasgosDe, TOPE, nivelDe, puntosDe, experiencia, carrera, MEDIA, calDe, CATEGORIAS, abiertas });
})((globalThis.Padel ??= {}));

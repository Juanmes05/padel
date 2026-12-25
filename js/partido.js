// Partido de dobles: movimiento, golpes, saque e IA. No sabe nada de gráficos ni de teclado.
// Los cuatro están en `todos`; `personas` son los que controla alguien y `yo`, la primera. `id` es el lado de la pista de cada pareja (1 o -1).
(function (P) {
  const { C, Arbitro, Marcador, CUERPO, paso, tocaCuerpo, rebotarCuerpo, resolverTiro, trasElBote } = P;

  // Todo lo que se toca para ajustar la dificultad está aquí.
  const NIVELES = {
    facil:   { vel: 2.9, reaccion: 0.42, error: 0.95, juicio: 0.5,  colocacion: 0.35, potencia: 0.45, ayuda: 4.0, solo: true,  corto: 0.55, efecto: 0.15, sale: 0, reflejo: 0.4, salva: 0.7 },
    normal:  { vel: 3.6, reaccion: 0.28, error: 0.58, juicio: 0.8,  colocacion: 0.65, potencia: 0.7,  ayuda: 2.6, solo: false, corto: 0.35, efecto: 0.4,  sale: 5.6, reflejo: 0.6, salva: 0.4 },
    dificil: { vel: 4.2, reaccion: 0.2, error: 0.42,  juicio: 0.95, colocacion: 0.88, potencia: 0.95, ayuda: 1.5, solo: false, corto: 0.2,  efecto: 0.6, sale: 5.9, reflejo: 0.78, salva: 0.1 },
  }; // corto: globos que se le quedan cortos · efecto: remates que intenta sacar de la pista o traerse · sale: velocidad al ir a por la bola fuera (0: no va)
  // reflejo: veces que mete la pala cuando una bola rápida le viene al cuerpo sin tiempo de reaccionar · salva: lo mismo para la persona cuando no ha preparado el golpe
  const ANDAR = 2.7, CORRER = 5.6, ERROR_JUGADOR = 0.16; // la persona anda y, con Shift, corre
  const BOLA_MANO = [0.08, 1.02, -0.42], BOLA_SAQUE = [0.62, 0.8, -0.36], BOTE_SAQUE = 0.48; // saque: de la mano al golpe, vista por quien saca
  const VEL_FUERA = 7.8;                    // carrera del jugador a por una bola que ha salido de la pista
  const A_TOPE = 5;                         // velocidad a la que pegar en carrera estropea del todo el golpe
  // Energía de cada jugador: empieza en 1 y solo baja. Gasta sobre todo correr; andar, muy poco. El gasto se reparte según lo que dura el partido.
  const GASTO = { rapido: 0.0122, set: 0.0062, partido: 0.0027 }, FONDO = 0.1;
  const LENTO = 0.24, TORPE = 0.6, FLOJO = 0.2; // cansado del todo: cuánta velocidad pierde, cuánto más falla y cuánta fuerza le falta
  const ALCANCE = 1.25, ALTO = 1.95, ALTURA_MAX = 3, ACEL = 34;
  const PELOTEO = 0.08;                     // error extra por golpe a partir del octavo del mismo punto
  const RED = 3.1, ATRAS = 7.4;             // distancia a la red de una pareja cuando ataca y cuando defiende
  const CARGA_MAX = 0.6;                    // segundos con el botón pulsado para pegar con toda la potencia
  const ESPERA_GOLPE = 0.8;                 // tras soltar el botón, cuánto sigue preparado el golpe si la bola no es suya
  const ERROR_FUERZA = 0.16;                // error extra al pegar con todo
  const ERROR_PUERTA = 0.5;                 // tope del error al meterla por la puerta: casi siempre se llega a la carrera
  const SAQUE_BUENO = [0.5, 0.8];           // zona verde de la barra de saque
  const LANZA = 1.1;                        // entrenando, lo que tarda el rival en lanzar la bola

  const QUIETO = { x: 0, z: 0, corre: false, golpe: null };

  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // Puertas junto a la red. Dentro se juega hasta DENTRO metros del centro; fuera, entre FUERA y LEJOS.
  const DENTRO = 4.6, FUERA = 5.4, LEJOS = 9.3, EN_PUERTA = [0.35, 1.2], PASO = 0.78;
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

  // a: dirección apuntada (z < 0 = largo), c: fuerza de 0 a 1 ya multiplicada por la potencia de cada uno.
  // Suave, la bola va lenta, corta y con más arco; fuerte, va tensa, liftada y a la profundidad del cristal.
  const TIROS = {
    plano:  (a, c) => ({ z: 6.3 + 1.7 * c - a.z * (1.6 - 0.7 * c), vel: 10 + 19 * c, margen: 0.34 - 0.2 * c, ef: 0.2 + 0.8 * c }),
    volea:  (a, c) => ({ z: 5.4 + 2 * c - a.z * 1.6, vel: 8.5 + 16 * c, margen: 0.24 - 0.1 * c, ef: -0.2 }),
    corte:  (a, c) => ({ z: 4.4 - a.z * 2.8, vel: 7 + 2.5 * c, margen: 0.16, ef: -1.1 }),
    // Cae corta, junto a la red; apuntando hacia arriba se alarga y queda un cortado al fondo.
    dejada: (a) => { const larga = Math.max(0, -a.z); return { z: 1.7 + 5 * larga - 0.3 * Math.max(0, a.z), vel: 8 + 3.4 * larga, margen: 0.15, ef: -1.6 + 0.5 * larga }; },
    globo:  (a, c) => ({ z: 8.4 - a.z * 0.7, t: 1.5 + 0.4 * c, margen: 1.4, ef: 0 }),
    bandeja: (a, c) => ({ z: 7.6 - a.z * 1.2, vel: 10.5 + 5 * c, margen: 0.3, ef: -1 }),
    remate: (a, c) => ({ z: 6.4 - a.z * 1.9, vel: 17 + 21 * c, margen: 0.1, ef: 0.3 }),
    fuera:  (a, c) => ({ z: 5.6 - a.z * 2, vel: 12 + 4 * c, margen: 0.3, ef: 0 }),
  };
  // Qué golpe sale de verdad según el botón y cómo llega la bola: alta, sin botar o por fuera de la pista.
  const claseDe = (tipo, { alto, volea, fuera }) => (tipo === 'globo' ? 'globo' : fuera ? 'fuera' : tipo === 'dejada' ? 'dejada' : alto ? (tipo === 'plano' ? 'remate' : 'bandeja')
    : volea && tipo === 'plano' ? 'volea' : tipo);
  const ANCHO_TIRO = 3.4;

  // Tramo recto de la bola de `a` a `b`: a qué distancia pasa de (x, z), la perpendicular a su marcha y a qué lado de ella queda el punto.
  function alPasar(a, b, x, z) {
    const ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez) || 1e-9, k = limitar(((x - a.x) * ex + (z - a.z) * ez) / (L * L), 0, 1);
    const nx = -ez / L, nz = ex / L;
    return { d: Math.hypot(x - a.x - ex * k, z - a.z - ez * k), nx, nz, s: Math.sign((x - a.x) * nx + (z - a.z) * nz) };
  }

  // Remates con efecto: puntos de bote que se prueban (metros desde el centro y desde la red).
  const EFECTOS = {
    por4:   { xs: [-3, -1.5, 0, 1.5, 3], zs: [1, 1.4, 1.8, 2.3, 2.8, 3.4] },
    por3:   { xs: [0.6, 1.2, 1.7, 2, 2.4, 3, 3.8], zs: [1.5, 2.6, 3, 3.5, 4, 4.5] },
    vuelve: { xs: [-3, -1, 1, 3], zs: [2.4, 3.2, 4, 5, 6.2, 7.4, 8.6] },
  };
  const EFECTO_BOLA = 1.3, MARGEN_MIN = 0.12, RIESGO = 1.5; // RIESGO: cuánto más se desvían que un golpe normal
  // La dirección elige el remate: arriba por 4, a un lado por 3, abajo para traerla de vuelta.
  const efectoDe = (a) => (a.z > 0.5 ? 'vuelve' : a.z < -0.5 ? 'por4' : Math.abs(a.x) > 0.5 ? 'por3' : null);

  // Busca el mejor bote para que un remate desde `p` haga ese efecto. Devuelve null si desde ahí no sale:
  // el por 4 pide estar muy cerca de la red; el por 3, algo menos; traerla se puede desde casi cualquier sitio.
  function buscarEfecto(p, tipo, ax, c, xRivales) {
    if (tipo === 'por3' && Math.abs(p.z) > 7) return null; // desde detrás de la línea de saque no sale
    const lado = p.z > 0 ? 1 : -1, { xs, zs } = EFECTOS[tipo], vel = { por4: 26 + 11 * c, por3: 30 + 14 * c, vuelve: 34.5 + 16 * c }[tipo];
    let mejor = null;
    for (const x0 of xs) {
      const x = tipo === 'por3' ? x0 * Math.sign(ax || -p.x || 1) : x0;
      if (tipo !== 'por3' && Math.abs(ax) > 0.3 && x * ax < 0) continue;
      for (const z0 of zs) {
        const z = -lado * z0, t = Math.hypot(x - p.x, p.y, z - p.z) / vel;
        const v = resolverTiro(p, { x, z }, { t, margen: -9, ef: EFECTO_BOLA });
        if (v.libra < 0.14) continue;
        const r = trasElBote(p, v, EFECTO_BOLA, ALTURA_MAX);
        if (r.fin !== tipo || r.margen < MARGEN_MIN) continue;
        const nota = Math.min(r.margen, v.libra * 1.5, 0.6) - 0.5 * r.aTiro + 0.04 * Math.min(...[xRivales].flat().map((r) => Math.abs(x - r)));
        if (!mejor || nota > mejor.nota) mejor = { nota, x, z, t, tipo };
      }
    }
    return mejor;
  }

  const destinoSaque = (cuadro, ax, c) => {
    const [a, b] = SAQUE_BUENO;
    return {
      x: cuadro * limitar(2.5 + ax * cuadro * 1.9, 0.45, 4.5),
      z: c <= b ? 4.6 + 1.5 * limitar((c - a + 0.3) / (b - a + 0.3), 0, 1) : 6.1 + ((c - b) / (1 - b)) * 2.6,
    };
  };

  // Desde fuera hay dos caminos: por el hueco de una puerta o por encima de la pared. Por la puerta va tensa y larga si el ángulo
  // lo permite; si ya se ha pasado la red, solo cabe suave, para que caiga corta junto a ella. Null si no cabe de ninguna forma.
  function porLaPuerta(b, id, ax, c) {
    const s = Math.sign(b.x), opciones = [];
    for (const hueco of [-1.15, -0.9, -0.6, -0.35, 0.45, 0.74, 1.05]) for (const dentro of [4.3, 3.7, 3, 2, 0.5, -1.5, -3.5]) {
      // La recta por el hueco tiene que acabar en el otro campo. Primero se calcula sin el roce del aire, que es casi gratis.
      const x = s * dentro, k = (x - b.x) / (s * C.MX - b.x), z = b.z + (id * hueco - b.z) * k, largo = -z * id;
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
      if (v.libra > 0.14 && v.lat.y < C.PUERTA_ALTO) return { ...o, cruce: v.lat };
    }
    return null;
  }
  // Por la puerta mientras quepa, salvo que se apunte hacia arriba o se pida un globo.
  const viaDe = (tipo, a, hay) => (hay && tipo !== 'globo' && a.z > -0.5 ? 'puerta' : 'encima');

  class Partido {
    // modo: 'una' persona, dos 'juntos' en la misma pareja o dos en 'contra'. rasgos: por jugador, { mano, vel, pot, error, gasto, cal } (ver #jugador).
    // remotos: quiénes juegan desde otro ordenador (en línea). Su entrada se pone desde fuera, en `todos[n].entrada`.
    // entreno: null | 'remate' | 'globo' | 'puerta': un rival lanza siempre la misma clase de bola y no se cuentan puntos.
    constructor({ nivel = 'normal', formato = 'rapido', puesto = 'drive', demo = false, modo = 'una', rasgos = [], remotos = [], entreno = null, azar = Math.random, marcador, energias, datos } = {}) {
      Object.assign(this, { nivel, demo, modo, entreno, azar, t: 0, resto: 0, eventos: [], nEv: 0, faltas: 0, golpes: 0 }); // nEv: cuántas cosas han pasado, para que quien mira desde lejos sepa si la bola ha cambiado
      this.mandos = demo ? [] : { una: [0], juntos: [0, 1], contra: [0, 2] }[modo]; this.remotos = remotos; this.rasgos = rasgos;
      this.marcador = Object.assign(new Marcador(formato), marcador);
      this.arb = new Arbitro().saque(1, -1);
      this.bola = { x: 0, y: 1, z: 8, vx: 0, vy: 0, vz: 0, ef: 0, fuera: false };
      const otro = puesto === 'drive' ? 'reves' : 'drive';
      this.todos = [this.#jugador(0, 1, puesto), this.#jugador(1, 1, otro), this.#jugador(2, -1, 'drive'), this.#jugador(3, -1, 'reves')];
      this.personas = this.mandos.map((n) => this.todos[n]); this.yo = this.todos[0];
      this.todos.forEach((j, i) => { j.energia = energias?.[i] ?? 1; });
      this.parejas = { [1]: this.todos.slice(0, 2), [-1]: this.todos.slice(2) };
      this.va = { [1]: null, [-1]: null };      // quién va a por la bola en cada pareja
      this.base = { [1]: ATRAS, [-1]: ATRAS };  // a qué distancia de la red juega cada pareja
      this.tPlan = { [1]: 0, [-1]: 0 };
      this.datos = { peloteoMax: 0, ganados: [0, 0], directos: [0, 0], efectos: [0, 0], ...datos };
      if (entreno) this.ensayos = { n: 0, bien: 0, racha: 0, mejor: 0 };
      this.#preparar(true);
    }

    // El de drive cubre la derecha de su pista y el de revés, la izquierda: `px` es el signo de x de su lado.
    // Rasgos de cada uno, 1 si es del montón: mano (1 diestro, -1 zurdo), lo que corre, lo fuerte que pega, lo que falla y lo que se cansa.
    #jugador(n, id, puesto) {
      const { mano = 1, vel = 1, pot = 1, error = 1, gasto = 1, cal } = this.rasgos[n] || {}, lleva = (i) => this.mandos.includes(i) || this.remotos.includes(i), humano = lleva(n), socio = lleva(n ^ 1); // en fácil, el compañero de una persona juega algo mejor
      return { n, id, puesto, px: id * (puesto === 'drive' ? 1 : -1), humano, remoto: this.remotos.includes(n), entrada: QUIETO, suelta: null, mano, r: { vel, pot, error, gasto }, energia: 1, corre: false, cal: { ...NIVELES[socio && !humano && this.nivel === 'facil' ? 'normal' : this.nivel], ...cal }, x: 0, z: id * 7.5, vx: 0, vz: 0, tipo: null, prep: 0, fuerza: 0, plan: null,
        desdeGolpe: 9, contacto: null, bloqueado: false, buffer: 0, dir: { x: 0, z: 0 }, pegada: 0.6, ia: { espera: 0, dejar: false, reflejo: true }, tPeligro: 0, peligro: null };
    }
    companero(j) { return this.parejas[j.id].find((o) => o !== j); }
    // Lo que le quita o le añade el cansancio: 1 con toda la energía y 1 + k sin nada.
    #cansado(j, k) { return 1 + k * (1 - j.energia); }
    #corriendo(j) { return (j.humano ? CORRER : j.cal.vel) * j.r.vel * this.#cansado(j, -LENTO); }
    #fuera(j) { return (j.humano ? VEL_FUERA : j.cal.sale) * j.r.vel * this.#cansado(j, -LENTO); }
    #ritmo(j) { return j.humano && !j.corre ? ANDAR : this.#corriendo(j); } // a lo que va ahora mismo por la pista
    // Cuanto más cansado, más despacio baja: por largo que sea el partido, se acerca a FONDO sin llegar.
    #gastar(j, cuanto) { if (!this.entreno) j.energia -= GASTO[this.marcador.formato] * j.r.gasto * cuanto * (j.energia - FONDO) / (1 - FONDO); }
    // Lado que cubre ahora mismo: el suyo, salvo que se hayan cruzado durante el punto.
    #cubre(j) { return (j.x - this.companero(j).x) * j.px < -0.8 ? -j.px : j.px; }

    get n() { return NIVELES[this.nivel]; }
    gauss() { return (this.azar() + this.azar() + this.azar() + this.azar() - 2) * Math.sqrt(3); }
    emitir(tipo, datos) { this.nEv++; this.eventos.push({ tipo, ...datos }); }

    // ---- Bucle -------------------------------------------------------------------------------
    // entrada: { x, z } de -1 a 1 vista por cada uno (x > 0 es su derecha y z < 0, hacia la red), corre: true | false y golpe: null | 'plano' | 'dejada' | 'globo'.
    // Con dos personas, una lista con la de cada una.
    actualizar(dt, entrada) {
      const lista = [entrada].flat(); this.personas.forEach((j, i) => { j.entrada = lista[i] || QUIETO; });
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
        if (this.fase === 'colocar') this.#irA(j, j.destino.x, j.destino.z, dt, esFuera(j.x) ? 6.5 : 5);
        else if (j.humano) this.#humano(j, j.entrada, dt);
        else if (this.entreno) this.#ayudante(j, dt);
        else this.#ia(j, dt);
        if (this.fase !== 'colocar' && this.fase !== 'partido') { const u = Math.min(1.4, Math.hypot(j.vx, j.vz) / ((j.humano ? CORRER : j.cal.vel) * j.r.vel)); this.#gastar(j, (0.03 + 0.04 * u + 0.93 * u ** 4) * dt); }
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
        const cruce = alPasar(a, b, j.x, j.z);
        if (cruce.d > CUERPO.r + 0.2) continue;
        const s = Math.abs(j.x) > 4.1 && Math.abs(j.x) < C.MX ? -Math.sign(j.x) * Math.sign(cruce.nx || 1) : cruce.s || j.px;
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
      this.emitir('punto', { ...r, motivo: doble ? 'Doble falta' : r.motivo, cierre, golpes: this.golpes, puerta: this.ultimo?.via === 'puerta' && r.gana === this.arb.golpeador });
      if (cierre === 'partido') { this.fase = 'partido'; this.emitir('final', { gana: r.gana }); }
    }

    // ---- Saque -------------------------------------------------------------------------------
    #preparar(yaColocados) {
      if (this.entreno) { this.#prepararEnsayo(yaColocados); return; }
      const m = this.marcador, s = m.saca, lado = m.ladoSaque;
      // "Derecha" depende de hacia dónde mira cada uno: +x para el jugador, -x para el rival.
      const x = s * lado, cuadro = -x;
      // Saca por turnos uno de la pareja, con el otro ya en la red. Resta siempre el que juega en el lado al que va el saque.
      const saca = (this.sacador = this.parejas[s][m.turnoSaque]), resta = (this.restador = this.parejas[-s].find((j) => j.px === cuadro));
      this.cuadro = cuadro;
      const red = this.companero(saca), otro = this.companero(resta);
      saca.destino = { x: x * 1.7, z: s * (C.SAQUE + 0.4) }; red.destino = { x: red.px * 2.3, z: s * RED };
      resta.destino = { x: cuadro * 2.5, z: -s * 8.3 }; otro.destino = { x: otro.px * 2.4, z: -s * 6.9 };
      this.base = { [s]: RED, [-s]: ATRAS }; this.va = { [1]: null, [-1]: null };
      this.fase = 'colocar'; this.tFase = 0; this.carga = 0; this.golpes = 0; this.pred = null;
      for (const j of this.todos) {
        Object.assign(j, { plan: null, tipo: null, prep: 0, buffer: 0, bloqueado: true });
        if (yaColocados) Object.assign(j, { x: j.destino.x, z: j.destino.z, vx: 0, vz: 0 });
      }
      this.#bolaEnMano();
    }

    #listoParaSacar() {
      this.fase = 'saque'; this.tFase = 0; this.sacador.suelta = null;
      this.iaCarga = limitar(0.68 + this.gauss() * 0.1 * this.n.error, 0.3, 1);
      this.emitir('listo', { saca: this.sacador.id, segundo: this.faltas === 1 });
    }

    #bolaEnMano() {
      const j = this.sacador;
      Object.assign(this.bola, { x: j.x + j.id * j.mano * BOLA_MANO[0], y: BOLA_MANO[1], z: j.z + j.id * BOLA_MANO[2], vx: 0, vy: 0, vz: 0, ef: 0, fuera: false });
    }

    #boteDeSaque() {
      const caida = 0.24, total = BOTE_SAQUE, t = this.tFase, y0 = BOLA_MANO[1], j = this.sacador, k = Math.min(1, t / total);
      this.bola.x = j.x + j.id * j.mano * (BOLA_MANO[0] + (BOLA_SAQUE[0] - BOLA_MANO[0]) * k); // la deja caer hacia el lado de la pala
      this.bola.z = j.z + j.id * (BOLA_MANO[2] + (BOLA_SAQUE[2] - BOLA_MANO[2]) * k);
      if (t < caida) this.bola.y = y0 - (y0 - C.R) * (t / caida) ** 2;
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
      const obj = { x: d.x + this.gauss() * error, z: -j.id * (d.z + this.gauss() * error) };
      const dist = Math.hypot(obj.x - this.bola.x, obj.z - this.bola.z);
      const v = resolverTiro(this.bola, obj, { t: dist / (8.5 + 11 * Math.min(c, SAQUE_BUENO[1])), margen: 0.16, ef: -0.3 });
      this.arb.saque(j.id, this.cuadro);
      this.#soltar(j, v, -0.3, 'saque');
      this.fase = 'juego';
    }

    #soltar(j, v, ef, clase, efecto = null, via = null) {
      const b = this.bola;
      j.contacto = { x: b.x, y: b.y, z: b.z };
      Object.assign(b, { vx: v.vx, vy: v.vy, vz: v.vz, ef, fuera: esFuera(b.x) });
      Object.assign(j, { desdeGolpe: 0, clase, plan: null, tipo: null, prep: 0, buffer: 0, bloqueado: true, vueltas: null });
      const fuera = esFuera(b.x);
      this.pred = null; this.golpes++;
      this.tPlan = { [1]: 0, [-1]: 0 }; this.va = { [1]: null, [-1]: null };
      const dejar = this.azar() < this.parejas[-j.id][1].cal.juicio; // la pareja decide junta si una bola que se va fuera se deja pasar
      for (const o of this.parejas[-j.id]) { o.plan = null; o.ia.espera = o.cal.reaccion * (0.8 + 0.4 * this.azar()) * this.#cansado(o, 0.3); o.ia.dejar = dejar; o.ia.reflejo = this.azar() < (o.humano ? this.n.salva : o.cal.reflejo); }
      Object.assign(this.companero(j), { plan: null, tipo: j.humano || !this.companero(j).humano ? null : this.companero(j).tipo });
      this.ultimo = { clase, efecto, via };
      this.emitir('golpe', { quien: j.id, n: j.n, clase, efecto, fuera, via, fuerza: Math.hypot(v.vx, v.vy, v.vz), x: b.x, y: b.y, z: b.z });
    }

    // ---- Predicción y colocación -------------------------------------------------------------
    // Recorrido futuro de la bola hasta que el punto acabaría si nadie la tocase.
    prediccion() {
      if (this.pred) return this.pred;
      const b = { ...this.bola }, arb = this.arb.copia(), puntos = [];
      let t = this.t, fin = null, bote = null, salida = null, n = 0;
      while (!fin && t < this.t + 6) {
        const ev = [];
        paso(b, C.DT, ev); t += C.DT;
        for (const e of ev) {
          if (e.tipo === 'suelo' && !bote) bote = { x: e.x, z: e.z, t };
          if (e.tipo === 'fuera' && !fin) salida ??= { x: e.x, z: e.z, t };
          fin ??= arb.evento(e);
        }
        if (n++ % 4 === 0) puntos.push({ t, x: b.x, y: b.y, z: b.z, fuera: b.fuera, volea: arb.botes === 0, legal: arb.puedeGolpear(-this.arb.golpeador) });
      }
      if (arb.botes === 0) salida = null; // sale sin haber botado: es mala, no hay que ir a buscarla
      return (this.pred = { puntos, fin, bote, salida: this.arb.salio ? this.bola : salida, sale: !!fin && fin.gana === -this.arb.golpeador });
    }

    // Mejor sitio y momento para que `j` golpee la bola que viene. Si la persona va andando y así no llega, lo busca corriendo y lo marca para avisarle.
    #planificar(j) {
      const p = this.#buscarSitio(j, this.#ritmo(j));
      if (!j.humano || j.corre || p?.llega) return p;
      const q = this.#buscarSitio(j, this.#corriendo(j));
      return q && Object.assign(q, { corriendo: q.llega && !q.fuera });
    }
    #buscarSitio(j, vel) {
      const puedeSalir = j.humano || j.cal.sale;
      let mejor = null;
      for (const q of this.prediccion().puntos) {
        if (!q.legal || q.t < this.t) continue;
        if (q.fuera) { if (puedeSalir) mejor = this.#planFuera(j, q, mejor); continue; }
        if (q.z * j.id < 0.35 || q.y > ALTURA_MAX) continue;
        const tq = q.t - this.t, alto = q.y > ALTO;
        for (const lado of [j.mano, -j.mano]) { // 1: la bola a su derecha
          const x = limitar(q.x - lado * j.id * (alto ? 0.25 : 0.65), -4.6, 4.6);
          const z = j.id * limitar(q.z * j.id + 0.25, 0.6, 9.6);
          if (Math.hypot(q.x - x, q.z - z) > ALCANCE) continue;
          const holgura = tq - Math.max(0, distancia(j, x, z) - 0.25) / vel - 0.06;
          // Rematar compensa si no se está muy atrás; si no, mejor dejarla botar.
          const coste = (alto ? (Math.abs(z) < 7.2 ? 0 : 0.35) : Math.abs(q.y - 1) * 0.9) + tq * 0.35 + (lado === j.mano ? 0 : 0.12)
            - (alto && j.cal.gusto?.remate ? 0.45 : 0) + (q.y < 0.3 ? 1.2 : 0) + (holgura < 0 ? 3 - holgura * 12 : 0);
          if (mejor && coste >= mejor.coste) continue;
          const total = coste + (this.#estorba(x, z, q.t) ? 0.7 : 0);
          if (!mejor || total < mejor.coste) mejor = { coste: total, x, z, t: q.t, bola: q, lado, alto, volea: q.volea, llega: holgura >= -0.05 };
        }
      }
      return mejor;
    }

    // Si esperando la bola en (x, z) le daría en el cuerpo antes de poder golpearla, por ejemplo de camino al cristal.
    #estorba(x, z, hasta) {
      const ps = this.prediccion().puntos;
      for (let i = 1; i < ps.length && ps[i].t < hasta - 0.05; i++) if (ps[i].t > this.t && ps[i].y < CUERPO.alto && alPasar(ps[i - 1], ps[i], x, z).d < CUERPO.r + 0.1) return true;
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
      const q = this.prediccion().puntos.find((q) => q.legal && !q.fuera && q.t > this.t && (q.z - j.z) * j.id > -0.2 && Math.hypot(q.x - j.x, q.z - j.z) <= ALCANCE);
      return q ? { t: q.t, bola: q, x: j.x, z: j.z, alto: q.y > ALTO, volea: q.volea } : p;
    }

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
      const clase = claseDe(j.tipo, j.plan || {});
      const r = clase === 'remate' ? this.remates(j) : null, e = r?.elegido && r[r.elegido];
      if (e) return { x: e.x, z: e.z, efecto: e.tipo };
      return { x: j.dir.x * ANCHO_TIRO, z: -j.id * TIROS[clase](j.dir, j.fuerza).z };
    }
    // Si la bola que viene le toca a esa persona, y no a su compañero.
    vieneAlHumano(j = this.yo) { return j.humano && this.#viene(j) && this.va[j.id] === j; }

    #viene(j) { return this.fase === 'juego' && this.arb.golpeador === -j.id; }

    // ---- Golpes ------------------------------------------------------------------------------
    #aTiro(j) {
      const b = this.bola;
      return this.#viene(j) && this.#leDejan(j) && this.arb.puedeGolpear(j.id) && b.fuera === esFuera(j.x) && (b.fuera || b.z * j.id > 0.02) && b.y < (b.fuera ? 2.8 : ALTURA_MAX)
        && Math.hypot(b.x - j.x, b.z - j.z) <= ALCANCE;
    }

    // Con la bola a tiro, espera al momento previsto salvo que se esté escapando.
    #intentarGolpe(j, tipo, apunta) {
      if (this.espejo || !this.#aTiro(j)) return false;
      const b = this.bola, p = j.plan;
      const seVa = (b.x - j.x) * (b.vx - j.vx) + (b.z - j.z) * (b.vz - j.vz) > 0;
      const pasa = p && (this.#lejano(j, p) || p.t - this.t < 0.25) && b.vz * j.id > 0 && (b.z - j.z) * j.id > -0.2; // ya la tiene al lado: no deja que se le vaya detrás
      // Fuera, esperarla más allá solo quita ángulo para meterla por la puerta: si ya la tiene cómoda, le pega.
      const yaFuera = p && b.fuera && b.y < ALTO && (p.bola.z - b.z) * j.id < -0.6 && (seVa || Math.hypot(b.x - j.x, b.z - j.z) < 1.05);
      if (p && p.llega && !(p.corriendo && !j.corre) && !pasa && !yaFuera && p.t > this.t + C.DT * 2 && !(seVa && Math.hypot(b.x - j.x, b.z - j.z) > ALCANCE - 0.2)) return false;
      this.#golpear(j, tipo, apunta);
      return true;
    }

    // `encima`: la bola le venía al cuerpo y solo puede quitársela como pueda.
    #golpear(j, tipo, a, encima = false) {
      const b = this.bola, listo = encima ? 0 : limitar(j.prep / CARGA_MAX, 0, 1), alto = b.y > ALTO;
      const lejos = limitar((Math.hypot(b.x - j.x, b.z - j.z) - 0.8) / 0.45, 0, 1);
      const c = j.r.pot * (j.humano ? j.fuerza : (a.fuerza ?? 0.6) * j.cal.potencia * this.#cansado(j, -FLOJO));
      const clase = claseDe(tipo, { alto, volea: this.arb.botes === 0, fuera: b.fuera });
      const especial = clase === 'remate' ? this.#efecto(j, a, c) : null;
      const tiro = TIROS[clase](a, c);
      j.pegada = c; this.#gastar(j, 0.05 + 0.3 * c);
      // Fallan más: los golpes sin preparar, muy fuertes, en carrera o estirado, las bolas muy bajas y los peloteos largos.
      const carrera = Math.min(1, Math.hypot(j.vx, j.vz) / A_TOPE);
      const sigma = ((j.humano ? ERROR_JUGADOR : ERROR_JUGADOR * 0.6 + 0.5 * j.cal.error)
        + 0.5 * lejos + 0.3 * (1 - listo) + (encima ? 0.35 : 0) + (tiro.vel > 20 && !especial ? ERROR_FUERZA * c : 0) + 0.45 * carrera + (b.y < 0.35 ? 0.25 : 0))
        * (1 + PELOTEO * Math.max(0, this.golpes - 8)) * j.r.error * this.#cansado(j, TORPE);
      this.arb.golpe(j.id);
      // La pareja sube y baja junta: arriba tras un globo o si ya estaba en la red; si no, defiende atrás.
      const rivalesAtras = this.parejas[-j.id].every((r) => Math.abs(r.z) > 5.5);
      this.base[j.id] = j.cal.gusto?.red || clase === 'globo' || (Math.abs(j.z) < 5 && !b.fuera) || (rivalesAtras && this.azar() < 0.3) ? RED : ATRAS;
      if (especial) {
        const s = sigma * RIESGO, obj = { x: especial.x + this.gauss() * s, z: especial.z + this.gauss() * s };
        const v = resolverTiro(b, obj, { t: especial.t, margen: -9, ef: EFECTO_BOLA });
        v.vy += this.gauss() * s * 0.3;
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
      const obj = {
        x: limitar(a.x * ANCHO_TIRO + this.gauss() * sigma, -5.4, 5.4),
        z: -j.id * Math.max(1.2, tiro.z - (a.corto || 0) + this.gauss() * sigma * 1.1),
      };
      const dist = Math.hypot(obj.x - b.x, obj.z - b.z);
      const v = resolverTiro(b, obj, { t: tiro.t ?? Math.max(0.18, dist / tiro.vel), margen: tiro.margen, ef: tiro.ef, encima: b.fuera });
      v.vy += this.gauss() * sigma * 0.3;
      this.#soltar(j, v, tiro.ef, clase, null, b.fuera ? 'encima' : null);
    }

    // Remate con efecto que va a dar `j`, o null si toca uno normal. La IA prueba el que más daño hace.
    #efecto(j, a, c) {
      const b = this.bola, rival = this.parejas[-j.id].map((r) => r.x);
      if (j.humano) { const t = efectoDe(a); return t && buscarEfecto(b, t, a.x, c, rival); }
      if (!a.efecto) return null;
      // El por 3 no lo pega a tope, para que dé tiempo a salir a buscarlo.
      return buscarEfecto(b, 'por4', 0, c * 0.7, rival) || buscarEfecto(b, 'por3', a.x, c * 0.75, rival) || buscarEfecto(b, 'vuelve', 0, c, rival);
    }

    // Para las ayudas en pantalla: qué remates le salen al humano con la bola que viene y cuál tiene elegido.
    remates(j = this.yo) {
      const p = j.plan;
      if (!j.humano || !this.#viene(j) || (this.va[j.id] !== j && !j.tipo) || !p || !p.alto || !p.llega || this.prediccion().sale) return null;
      const q = p.bola, lado = Math.sign(j.dir.x), clave = [q.x, q.y, q.z].map((v) => Math.round(v * 4)).join() + lado;
      // La búsqueda cuesta unos milisegundos: se hace un remate por fotograma.
      if (j.remates?.clave !== clave) j.remates = { clave, faltan: ['vuelve', 'por3', 'por4'], por4: null, por3: null, vuelve: null };
      const t = j.remates.en !== this.t && j.remates.faltan.pop();
      if (t) { j.remates[t] = buscarEfecto(q, t, lado, 1, this.parejas[-j.id].map((r) => r.x)); j.remates.en = this.t; }
      return { ...j.remates, elegido: efectoDe(j.dir), sitio: p };
    }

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
        const d = TIROS[tipo](a, f), x = a.x * ANCHO_TIRO, z = -j.id * d.z;
        const v = resolverTiro(q, { x, z }, { t: d.t ?? Math.hypot(x - q.x, z - q.z) / d.vel, margen: d.margen, encima: true });
        j.vueltas = { clave, encima: { x, z, cruce: v.lat, lado: Math.sign(q.x) }, puerta: porLaPuerta(q, j.id, a.x, f) };
        if (j.vueltas.puerta) j.vueltas.puerta.lado = Math.sign(q.x);
      }
      return { ...j.vueltas, elegido: viaDe(tipo, a, !!j.vueltas.puerta) };
    }

    // ---- Jugador humano ----------------------------------------------------------------------
    #humano(j, e, dt) {
      const largo = Math.hypot(e.x, e.z), k = largo > 1 ? 1 / largo : 1, dir = { x: e.x * k * j.id, z: e.z * k }; // x, de la pista; z < 0, hacia la red sea cual sea su lado
      j.dir = dir; j.corre = !!e.corre;

      if (this.sacador === j && ['saque', 'cargando', 'bota'].includes(this.fase)) {
        this.#empujar(j, 0, 0, dt);
        // Desde otro ordenador llega ya decidido cuánto cargó, para que el retardo no le estropee el saque.
        if (j.suelta && this.fase !== 'bota') { this.carga = j.suelta.carga; this.#botar({ x: j.suelta.x * j.id, z: j.suelta.z }); j.suelta = null; }
        else if (this.fase === 'saque' && e.golpe && !j.bloqueado) { this.fase = 'cargando'; this.tFase = 0; }
        else if (this.fase === 'cargando') {
          const u = (this.tFase / 0.95) % 2;
          this.carga = u < 1 ? u : 2 - u;
          if (!e.golpe && !j.remoto) this.#botar(dir);
        }
        return;
      }

      // La fuerza la da el tiempo con el botón pulsado: un toque corto deja un golpe suave preparado y mantenerlo pega con todo.
      const pulsa = !!e.golpe && !j.bloqueado;
      if (pulsa) { if (!j.pulsa) j.fuerza = 0; j.tipo = e.golpe; j.buffer = ESPERA_GOLPE; }
      else if (!j.tipo || !this.vieneAlHumano(j) || this.prediccion().sale) j.buffer -= dt; // con una bola buena suya en camino, no caduca
      j.pulsa = pulsa;
      if (j.buffer <= 0) { j.tipo = null; j.prep = 0; j.fuerza = 0; }

      const viene = this.#viene(j), mia = viene && this.#repartir(j.id) === j, plan = viene ? j.plan : null;
      j.vuelve = esFuera(j.x) || (j.vuelve && largo < 0.1 && Math.abs(j.x) > 3.2); // está fuera, o entrando todavía
      const ritmo = this.#ritmo(j); let vx = dir.x * ritmo, vz = dir.z * j.id * ritmo;
      if (j.tipo && viene) {
        j.prep += dt; if (pulsa) j.fuerza = Math.min(this.#cansado(j, -FLOJO), j.fuerza + dt / CARGA_MAX);
        // Al preparar el golpe, las flechas apuntan y los pies se ajustan solos si la bola está cerca: andando, o corriendo con Shift.
        // Si la bola se ha salido, corre él solo a buscarla por la puerta.
        if (plan && mia && (plan.fuera || Math.hypot(plan.x - j.x, plan.z - j.z) <= this.n.ayuda)) { this.#irA(j, plan.x, plan.z, dt, plan.fuera ? this.#fuera(j) : ritmo); vx = null; }
        if (this.#intentarGolpe(j, j.tipo, dir)) return;
      } else if (this.n.solo && plan && mia && largo < 0.1 && !this.prediccion().sale) {
        this.#irA(j, plan.x, plan.z, dt, plan.fuera ? this.#fuera(j) : plan.corriendo ? Math.max(ritmo, 3.75) : ritmo); vx = null; // en fácil va él solo, y trota si hace falta
      } else if (plan?.fuera && dir.x * plan.x > 0.3 && j.x * plan.x > 0 && Math.abs(j.x) > 3 && !esFuera(j.x) && Math.abs(j.z) < 3.5) {
        this.#irA(j, Math.sign(plan.x) * (FUERA + 0.1), j.id * PASO, dt, this.#fuera(j)); vx = null; // empujar hacia la puerta la cruza
      } else if (!plan?.fuera && (esFuera(j.x) ? largo < 0.1 || dir.x * j.x < -0.3 : j.vuelve && largo < 0.1)) {
        this.#irA(j, Math.sign(j.x) * 3, j.id * 3.5, dt, this.#corriendo(j)); vx = null; // y vuelve a entrar por ella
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
      if (rasgos) { const { mano, vel, pot, error, gasto } = rasgos; j.mano = mano; j.r = { vel, pot, error, gasto }; }
      if (this.sacador === j && this.fase === 'cargando') { this.fase = 'saque'; this.tFase = 0; }
    }
    // Para el espejo de quien juega lejos: mueve a su jugador como lo hará el partido de verdad, sin decidir nada más.
    moverPersona(j, e, dt) { if (!e.golpe) j.bloqueado = false; this.#humano(j, e, dt); }

    #botar(dir) { this.fase = 'bota'; this.tFase = 0; this.haBotado = false; this.apunta = dir; }

    // ---- Entrenamiento -----------------------------------------------------------------------
    // Un rival lanza la bola que toca practicar. Al otro, y al compañero, se les quita de la pista salvo que hagan falta de obstáculo.
    #prepararEnsayo(yaColocados) {
      const [yo, socio, lanza, otro] = this.todos, a = this.azar, tipo = this.entreno, s = a() < 0.5 ? -1 : 1;
      this.sacador = lanza; this.restador = yo; this.cuadro = -1; this.sobre = 0; this.lado = s;
      socio.ausente = true; otro.ausente = tipo !== 'globo';
      yo.destino = { remate: { x: 0.8 * yo.px, z: 4.4 }, globo: { x: 2.2 * yo.px, z: 7.3 }, puerta: { x: 2.6 * s, z: 3 } }[tipo];
      lanza.destino = { remate: { x: 1.5 * s, z: -7.6 }, globo: { x: -1.9, z: -RED }, puerta: { x: -1.2 * s, z: -2.7 } }[tipo];
      otro.destino = { x: 1.9, z: -RED }; socio.destino = { x: socio.x, z: socio.z };
      Object.assign(this, { base: { [1]: ATRAS, [-1]: ATRAS }, va: { [1]: null, [-1]: null }, fase: 'colocar', tFase: 0, carga: 0, golpes: 0, pred: null });
      for (const j of this.todos) {
        Object.assign(j, { plan: null, tipo: null, prep: 0, fuerza: 0, buffer: 0, bloqueado: true, vueltas: null });
        if (yaColocados && !j.ausente) Object.assign(j, { x: j.destino.x, z: j.destino.z, vx: 0, vz: 0 });
      }
      this.#bolaEnMano();
    }

    // Decide el lanzamiento: desde dónde le pega, con qué golpe y a dónde.
    #cargarLanzamiento() {
      const a = this.azar, j = this.sacador, tipo = this.entreno, s = this.lado, m = j.id * j.mano;
      const p = { x: j.x + m * (tipo === 'puerta' ? 0.25 : 0.62), y: { remate: 0.95, globo: 1.25, puerta: 2.55 }[tipo], z: j.z + j.id * 0.4 };
      let tiro = null;
      if (tipo === 'remate') tiro = { clase: 'globo', ef: 0, v: resolverTiro(p, { x: (a() * 2 - 1) * 2.4, z: 5 + 1.4 * a() }, { t: 1.55 + 0.15 * a(), margen: 1.4, ef: 0 }) };
      if (tipo === 'globo') tiro = { clase: 'volea', ef: -0.2, v: resolverTiro(p, { x: (a() * 2 - 1) * 2.8, z: 5.6 + 1.6 * a() }, { t: 0.95 + 0.2 * a(), margen: 0.3, ef: -0.2 }) };
      // Para salir por la puerta, un remate por 3 flojito: el más flojo que se vaya fuera.
      for (const c of tipo === 'puerta' ? [0, 0.15, 0.3, 0.5] : []) { const e = !tiro && buscarEfecto(p, 'por3', s, c, []); if (e) tiro = { clase: 'remate', efecto: 'por3', ef: EFECTO_BOLA, v: resolverTiro(p, e, { t: e.t, margen: -9, ef: EFECTO_BOLA }) }; }
      this.tiro = { ...tiro, p }; this.fase = 'lanza'; this.tFase = 0;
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
      const { clase, via } = this.ultimo, hondo = Math.abs(e.z);
      if (this.entreno === 'puerta') this.#apuntar(!!via, via === 'puerta' ? '¡Por la puerta!' : via ? '¡Dentro!' : 'Buena, pero sin salir', via ? 'Devuelta desde fuera' : 'Déjala salir y ve a por ella');
      else if (this.entreno === 'globo') {
        if (clase !== 'globo') this.#apuntar(false, 'Eso no es un globo', 'Prepáralo con el botón de globo');
        else if (this.sobre < 2.7) this.#apuntar(false, 'Muy bajo', 'Te lo rematan desde la red');
        else this.#apuntar(hondo > 6.4, hondo > 6.4 ? '¡Buen globo!' : 'Corto', `Bota a ${hondo.toFixed(1).replace('.', ',')} m de la red`);
      }
    }
    // El punto ha acabado: en el remate vale que la bola se vaya por encima o vuelva a su campo.
    #suspender(r) {
      const mio = this.arb.golpeador === 1, gano = r.gana === 1;
      if (!mio) this.#apuntar(false, 'Se te ha escapado', this.entreno === 'puerta' ? 'Prepara el golpe y corre solo a buscarla' : 'Prepara el golpe antes');
      else if (this.entreno === 'remate' && gano) { const sale = this.ultimo.clase === 'remate' && r.efecto; this.#apuntar(!!sale, sale ? null : 'Buena, pero no sale', sale ? r.motivo : 'Apunta arriba, a un lado o abajo al rematar', sale); }
      else this.#apuntar(false, 'Fallo', r.motivo);
    }
    #apuntar(bien, titulo, detalle, efecto = null) {
      const q = this.ensayos; q.n++; if (bien) q.bien++; q.racha = bien ? q.racha + 1 : 0; q.mejor = Math.max(q.mejor, q.racha);
      this.fase = 'fin'; this.tFase = 0; this.pausa = 1.4; this.arb.cerrado = true; this.va = { [1]: null, [-1]: null };
      for (const j of this.todos) Object.assign(j, { plan: null, tipo: null, prep: 0 });
      this.emitir('ensayo', { bien, titulo, detalle, efecto, golpes: this.golpes });
    }

    // ---- IA ----------------------------------------------------------------------------------
    #ia(j, dt) {
      if (this.sacador === j && ['saque', 'cargando', 'bota'].includes(this.fase)) {
        this.#empujar(j, 0, 0, dt);
        if (this.fase === 'saque' && this.tFase > 1) { this.carga = this.iaCarga; this.#botar({ x: this.azar() * 2 - 1, z: 0 }); }
        return;
      }
      if (this.fase !== 'juego') { this.#irA(j, j.x, j.z, dt, 0); return; }

      const viene = this.#viene(j);
      if (viene) j.ia.espera -= dt;
      if (viene && this.#repartir(j.id) === j) {
        if (j.ia.espera > 0) { this.#empujar(j, j.vx * 0.9, j.vz * 0.9, dt); return; }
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
      if (g.remate && plan.alto) return { tipo: 'plano', x, z: azar() * 1.6 - 0.8, efecto: azar() < j.cal.efecto, fuerza: 0.85 + 0.15 * azar() };
      if (g.remate && azar() < g.remate) return { tipo: 'plano', x, z: -0.3, fuerza: 0.85 + 0.15 * azar() };
      if (g.dejada && !plan.alto && enRed < 2 && azar() < g.dejada) return { tipo: 'dejada', x, z: 0 };
      return null;
    }

    // Elige golpe como en dobles: globo si los rivales están en la red, al hueco si están atrás y a los pies o al medio si no hay otra.
    #elegir(j, plan) {
      const rs = this.parejas[-j.id], azar = this.azar, n = j.cal, cerca = Math.abs(j.z) < 5.2, enRed = rs.filter((r) => Math.abs(r.z) < 4.8).length;
      const hueco = (z) => [-0.95, -0.55, 0, 0.55, 0.95].map((x) => ({ x, d: Math.min(...rs.map((r) => Math.hypot(x * ANCHO_TIRO - r.x, (z - Math.abs(r.z)) * 0.5))) + azar() * 0.8 }))
        .reduce((a, b) => (b.d > a.d ? b : a)).x;
      const g = n.gusto, manda = g && this.#aSuEstilo(j, plan, g, cerca, enRed); if (manda) return manda;
      const x = azar() < n.colocacion ? hueco(cerca ? 7 : 6.5) : azar() * 1.6 - 0.8, corto = azar() < n.corto ? 1.5 + 2.5 * azar() : 0, u = azar();
      if (plan.fuera) return { tipo: u < 0.2 ? 'globo' : 'plano', x, z: azar() < n.colocacion ? 1 : -1 }; // los buenos buscan más la puerta; los demás la echan por encima
      if (plan.alto) return { tipo: Math.abs(plan.z) < 6.2 ? 'plano' : 'corte', x, z: azar() * 1.6 - 0.8, efecto: azar() < n.efecto, fuerza: 0.55 + 0.45 * azar() };
      if (enRed === 2) return u < (cerca ? 0.25 : 0.55) ? { tipo: 'globo', x: azar() * 1.4 - 0.7, z: 0, corto } : u < 0.68 ? { tipo: 'plano', x, z: 0.4, fuerza: 0.1 + 0.2 * azar() } : { tipo: u < 0.85 ? 'plano' : 'corte', x, z: 0, fuerza: 0.9 }; // a los pies, suave, o fuerte entre los dos
      if (cerca) return !enRed && u < 0.2 * n.colocacion + 0.04 ? { tipo: 'corte', x, z: 0.85 } : { tipo: 'plano', x, z: -0.3 + azar() * 0.5, fuerza: plan.bola.y > 1 ? 0.6 + 0.4 * azar() : 0.25 }; // la volea alta se pega; la baja se coloca
      if (u > 0.7) return { tipo: 'globo', x: azar() * 1.4 - 0.7, z: 0, corto };
      return { tipo: u > 0.48 ? 'corte' : 'plano', x, z: u > 0.48 ? -0.7 : -0.4 + azar() * 0.7, fuerza: 0.35 + 0.65 * azar() };
    }
  }

  Object.assign(P, { Partido, NIVELES, SAQUE_BUENO, ALTO, CARGA_MAX, PUERTA_X: FUERA, PUERTA_Z: PASO, BOLA_SAQUE, BOTE_SAQUE, buscarEfecto, porLaPuerta, claseDe });
})((globalThis.Padel ??= {}));

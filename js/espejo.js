// Partido visto desde otro ordenador. Quien crea la sala lleva el partido de verdad y manda fotos de cómo va; aquí se enseñan seguidas y sin tirones.
// Cada uno se ve a sí mismo abajo, como `todos[0]`: a los del otro lado de la red se les da la vuelta a la pista y al marcador.
(function (P) {
  const { C, Partido } = P;
  const TIPOS = [null, 'plano', 'dejada', 'globo', 'corte', 'remate'], REMATES = [null, 'por3', 'por4', 'vuelve'], CLASES = [null, 'plano', 'volea', 'corte', 'dejada', 'globo', 'contrapared', 'bandeja', 'vibora', 'remate', 'fuera'], FASES = ['colocar', 'saque', 'cargando', 'bota', 'juego', 'fin', 'partido'];
  const QUIETO = { x: 0, z: 0, corre: false, golpe: null };
  const r3 = (v) => Math.round(v * 1000) / 1000, limitar = (v, a, b) => Math.max(a, Math.min(b, v)), mezcla = (a, b, u) => a + (b - a) * u;

  // Todo lo que hace falta para dibujar el partido en este instante, en listas cortas. `vistos`: el último mensaje atendido de cada jugador.
  function fotografiar(p, vistos = [0, 0, 0, 0]) {
    const { bola: b, arb: a } = p, n = (j) => (j ? j.n : -1);
    return {
      t: r3(p.t), n: p.nEv, a: vistos, b: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.ef || 0, b.fuera ? 1 : 0, b.gl || 0].map(r3),
      e: [FASES.indexOf(p.fase), r3(p.tFase), r3(p.carga || 0), p.golpes, p.faltas, n(p.sacador), n(p.restador), p.cuadro, n(p.va[1]), n(p.va[-1])],
      r: [a.golpeador, a.cuadro, a.esSaque ? 1 : 0, a.botes, a.cinta ? 1 : 0, a.red ? 1 : 0, a.salio, a.cerrado ? 1 : 0, p.pared ? 1 : 0],
      j: p.todos.map((j) => {
        const l = [j.x, j.z, j.vx, j.vz, j.energia, j.prep, j.fuerza, Math.min(9, j.desdeGolpe), j.pegada].map(r3), q = j.plan; l.push(TIPOS.indexOf(j.tipo), j.humano ? 1 : 0);
        l.push(q ? [q.x, q.z, q.t, q.lado, q.alto ? 1 : 0, q.volea ? 1 : 0, q.fuera ? 1 : 0, q.llega ? 1 : 0, q.corriendo ? 1 : 0, q.bola.x, q.bola.y, q.bola.z, q.bola.t, q.pared ? 1 : 0, q.contra ? 1 : 0].map(r3) : 0, REMATES.indexOf(p.intencion(j)), q && j.tipo ? CLASES.indexOf(p.prepara(j, q)) : 0, r3(j.aliento)); return l;
      }),
    };
  }
  const cuenta = (m) => ({ saca: m.saca, puntos: m.puntos, juegos: m.juegos, sets: m.sets, historial: m.historial, desempate: m.desempate, primero: m.primero, ganador: m.ganador, turnos: m.turnos });

  // ---- Dar la vuelta ---------------------------------------------------------------------------
  // orden[i]: qué jugador del partido de verdad es aquí el número i. s: 1 si son de la misma pareja que quien lo lleva y -1 si están enfrente.
  const par = (l, s) => (s === 1 ? [...l] : [l[1], l[0]]);
  function girarEvento(e, orden, s) {
    const o = { ...e }; for (const k of ['x', 'z', 'nx', 'nz', 'quien', 'gana', 'lado', 'saca']) if (typeof o[k] === 'number') o[k] *= s;
    if (o.signo && s === -1) o.signo = -o.signo; for (const k of ['n', 'autor']) if (typeof o[k] === 'number') o[k] = orden.indexOf(o[k]); return o;
  }
  const girarCuenta = (m, s) => ({ ...m, saca: m.saca * s, primero: m.primero * s, ganador: m.ganador * s, puntos: par(m.puntos, s), juegos: par(m.juegos, s), sets: par(m.sets, s), turnos: par(m.turnos, s), historial: m.historial.map((h) => par(h, s)) });
  const girarDatos = (d, s) => ({ ...d, ganados: par(d.ganados, s), directos: par(d.directos, s), efectos: par(d.efectos, s) });
  function girarFoto(f, orden, s) {
    const n = (i) => (i < 0 ? -1 : orden.indexOf(i)), [fase, tFase, carga, golpes, faltas, saca, resta, cuadro, vaA, vaB] = f.e, r = [...f.r], b = [...f.b];
    r[0] *= s; r[1] *= s; for (const i of [0, 2, 3, 5, 8]) b[i] = (b[i] || 0) * s;
    return {
      t: f.t, n: f.n, visto: f.a[orden[0]], b, r, e: [fase, tFase, carga, golpes, faltas, n(saca), n(resta), cuadro * s, ...(s === 1 ? [n(vaA), n(vaB)] : [n(vaB), n(vaA)])],
      j: orden.map((i) => { const l = [...f.j[i]]; for (const k of [0, 1, 2, 3]) l[k] *= s; if (l[11]) { l[11] = [...l[11]]; for (const k of [0, 1, 9, 11]) l[11][k] *= s; } return l; }),
    };
  }

  const PASO_FOTO = 1 / 40, MARGEN = 0.014, HISTORIA = 160;

  class Espejo extends Partido {
    // reloj(): segundos de este ordenador. alSoltar({ carga, x, z }): esta persona ha soltado su saque.
    constructor({ orden, s, reloj = () => performance.now() / 1000, alSoltar = () => {}, marcador, datos, ...resto }) {
      super({ ...resto, marcador: marcador && girarCuenta(marcador, s), datos: datos && girarDatos(datos, s) });
      Object.assign(this, { espejo: true, orden, s, reloj, alSoltar, fotos: [], cola: [], llegadas: [], retraso: 0.06, pasos: [], predN: -1, saque: null, enviado: 0, visto: 0, adelanto: 0.12 }); // adelanto: lo que tarda en notarse allí lo que se hace aquí; el momento de soltar el botón se enseña ese rato antes
    }

    // ---- Lo que llega --------------------------------------------------------------------------
    recibir(foto) {
      const f = girarFoto(foto, this.orden, this.s), ahora = this.reloj(), l = this.fotos;
      if (l.length && f.t <= l[0].t) return; // demasiado vieja
      let i = l.length; while (i && l[i - 1].t > f.t) i--; if (i && l[i - 1].t === f.t) return;
      l.splice(i, 0, f); if (l.length > 60) l.shift();
      this.llegadas.push({ d: f.t - ahora, en: ahora }); while (this.llegadas[0].en < ahora - 2.5) this.llegadas.shift();
      if (i === l.length - 1) this.#corregir(f);
    }
    // eventos de verdad, con su instante y cómo queda el marcador
    ocurre(t, lista, marcador, datos) { this.cola.push({ t, lista: lista.map((e) => girarEvento(e, this.orden, this.s)), marcador: marcador && girarCuenta(marcador, this.s), datos: datos && girarDatos(datos, this.s) }); }
    // Tras una pausa o una repetición, los relojes vuelven a empezar.
    reanudar() { this.llegadas = []; }

    // ---- Lo que se ve --------------------------------------------------------------------------
    actualizar(dt, entrada) {
      const e = [entrada].flat()[0] || QUIETO, l = this.fotos; if (!l.length) return [];
      this.#marchar(dt);
      while (l.length > 2 && l[1].t <= this.t) l.shift();
      const a = l[0], b = l[1] && this.t >= a.t ? l[1] : a; this.#poner(a, b, b === a ? 0 : limitar((this.t - a.t) / (b.t - a.t), 0, 1));
      const salen = []; while (this.cola.length && this.cola[0].t <= this.t + 0.001) { const q = this.cola.shift(); if (q.marcador) Object.assign(this.marcador, q.marcador); if (q.datos) this.datos = q.datos; for (const ev of q.lista) { this.#sucede(ev); salen.push(ev); } }
      this.#yo(e, dt);
      return salen;
    }

    // El partido se enseña un poco por detrás de lo último que ha llegado, lo justo para tener siempre la foto siguiente.
    #marchar(dt) {
      const l = this.llegadas, ultima = this.fotos.at(-1).t, antes = this.t; if (!l.length) return;
      const ds = l.map((q) => q.d).sort((x, y) => x - y), mejor = ds.at(-1), peor = ds[Math.floor(ds.length * 0.04)];
      this.retraso = mezcla(this.retraso, limitar(mejor - peor + PASO_FOTO + MARGEN, 0.045, 0.22), 1 - Math.exp(-dt * 1.5));
      const meta = Math.min(this.reloj() + mejor - this.retraso, ultima + 0.05), falta = meta - this.t;
      this.t = Math.abs(falta) > 0.4 || !this.empezado ? meta : this.t + dt * limitar(1 + falta * 3, 0.75, 1.35); this.empezado = true;
      if (this.t > ultima + 0.06) this.t = Math.max(Math.min(antes, ultima + 0.4), ultima + 0.06); // no llega nada: se espera, sin ir hacia atrás
    }

    #poner(a, b, u) {
      const [fase, tFase, carga, golpes, faltas, saca, resta, cuadro, vaA, vaB] = a.e, T = this.todos, dt = Math.max(0, this.t - a.t), v = b === a ? Math.min(dt, 0.06) : 0;
      Object.assign(this, { fase: FASES[fase], tFase: tFase + dt, carga: mezcla(carga, b.e[2], u), golpes, faltas, sacador: T[saca], restador: T[resta], cuadro, va: { [1]: T[vaA] || null, [-1]: T[vaB] || null }, foto: a });
      const [x, y, z, vx, vy, vz, ef, fuera, gl] = a.b; // sin foto siguiente, la bola sigue un instante por donde iba
      Object.assign(this.bola, { x: mezcla(x, b.b[0], u) + vx * v, y: Math.max(C.R, mezcla(y, b.b[1], u) + vy * v), z: mezcla(z, b.b[2], u) + vz * v, vx, vy, vz, ef, gl, fuera: !!fuera });
      const [golpeador, cu, esSaque, botes, cinta, red, salio, cerrado, pared] = a.r; this.pared = !!pared; Object.assign(this.arb, { golpeador, cuadro: cu, esSaque: !!esSaque, botes, cinta: !!cinta, red: !!red, salio, cerrado: !!cerrado });
      if (a.n !== this.predN) { this.predN = a.n; this.pred = null; }
      T.forEach((j, i) => {
        const p = a.j[i], q = b.j[i], w = p[11], mio = i === 0;
        j.humano = !!p[10]; j.piensa = REMATES[p[12]] || null; j.dara = CLASES[p[13]] || null; j.energia = p[4]; j.aliento = mezcla(p[14], q[14], u); j.desdeGolpe = p[7] + dt; j.pegada = p[8];
        const antes = j.plan; j.plan = w ? { x: w[0], z: w[1], t: w[2], lado: w[3], alto: !!w[4], volea: !!w[5], fuera: !!w[6], llega: !!w[7], corriendo: !!w[8], pared: !!w[13], contra: !!w[14], bola: { x: w[9], y: w[10], z: w[11], t: w[12], fuera: !!w[6] } } : null; if (!antes || !j.plan) j.vueltas = null;
        if (mio) return; // a uno mismo se le mueve aquí, sin esperar
        Object.assign(j, { x: mezcla(p[0], q[0], u) + p[2] * v, z: mezcla(p[1], q[1], u) + p[3] * v, vx: mezcla(p[2], q[2], u), vz: mezcla(p[3], q[3], u), prep: mezcla(p[5], q[5], u), fuerza: mezcla(p[6], q[6], u), tipo: TIPOS[p[9]] });
      });
    }

    // Recorrido de la bola, calculado con la foto exacta y no con el punto intermedio que se está dibujando.
    prediccion() {
      if (this.pred || !this.foto) return super.prediccion();
      const { bola, t } = this, [x, y, z, vx, vy, vz, ef, fuera, gl] = this.foto.b; this.bola = { x, y, z, vx, vy, vz, ef, gl, fuera: !!fuera }; this.t = this.foto.t;
      try { return super.prediccion(); } finally { this.bola = bola; this.t = t; }
    }

    // De los demás lo cuenta quien lleva el partido; lo mío se sabe aquí.
    intencion(j) { return j === this.yo ? super.intencion(j) : j.piensa || null; }
    prepara(j, plan) { return (j !== this.yo && j.dara) || super.prepara(j, plan); }

    #sucede(e) {
      const { yo } = this;
      if (e.tipo === 'golpe') {
        const j = this.todos[e.n], o = this.companero(j); j.contacto = { x: e.x, y: e.y, z: e.z }; j.clase = e.clase; j.desdeGolpe = 0; j.vueltas = null; j.tras = !!e.pared; this.final = null; this.ultimo = { clase: e.clase, efecto: e.efecto, via: e.via, n: e.n };
        if (j === yo) { if (yo.pulsa && e.toque) yo.toque = { como: e.toque, d: 0.12, t: this.t }; Object.assign(yo, { tipo: null, prep: 0, buffer: 0, bloqueado: true, sigue: !!yo.pulsa, pulsa: false }); } else if (o === yo && j.humano) yo.tipo = null;
      } else if (['punto', 'falta', 'let', 'final'].includes(e.tipo)) Object.assign(yo, { tipo: null, prep: 0 });
      if (e.tipo === 'punto') this.final = { gana: e.gana, autor: e.autor, cierre: e.cierre };
    }

    // ---- Mi jugador ----------------------------------------------------------------------------
    // Responde al momento a las teclas, con las mismas reglas que el partido de verdad, y se va arrimando a donde ese dice que está.
    #yo(e, dt) {
      const j = this.yo, f = this.fotos.at(-1), [fase, , , , , saca] = f.e, p = f.j[0], ya = FASES[fase], sirvo = saca === 0 && ['saque', 'cargando'].includes(ya);
      if (this.fase === 'colocar' || ya === 'colocar' || this.fase === 'partido') { // aquí se coloca solo
        const a = this.foto.j[0], b = (this.fotos[1] || this.foto).j[0], u = this.fotos[1] ? limitar((this.t - this.foto.t) / (this.fotos[1].t - this.foto.t), 0, 1) : 0;
        Object.assign(j, { x: mezcla(a[0], b[0], u), z: mezcla(a[1], b[1], u), vx: a[2], vz: a[3], tipo: null, prep: 0, buffer: 0, bloqueado: true, vuelve: false }); this.pasos = []; this.saque = null; return;
      }
      if (sirvo || this.saque) { this.#sacarYo(e, dt, sirvo); if (this.saque || sirvo) return; }
      if (!e.golpe) j.bloqueado = false;
      j.entrada = e; this.resto = Math.min(this.resto + dt, 0.1); while (this.resto >= C.DT) { this.resto -= C.DT; this.moverPersona(j, e, C.DT); }
      this.#apuntarPaso();
    }
    // La barra del saque corre aquí; al soltar se manda cuánto llevaba.
    #sacarYo(e, dt, sirvo) {
      const j = this.yo; if (!e.golpe) j.bloqueado = false; j.vx = j.vz = 0;
      const largo = Math.hypot(e.x, e.z), k = largo > 1 ? 1 / largo : 1; j.dir = { x: e.x * k * j.id, z: e.z * k }; j.corre = false; j.tipo = null;
      const q = this.saque;
      if (!q) { if (e.golpe && !j.bloqueado) this.saque = { t: 0, carga: 0 }; if (this.saque) { this.fase = 'cargando'; this.carga = 0; } return; }
      if (!q.suelto) { q.t += dt; const u = (q.t / 0.95) % 2; q.carga = u < 1 ? u : 2 - u; if (!e.golpe) { q.suelto = true; this.alSoltar({ carga: r3(q.carga), x: r3(e.x * k), z: r3(e.z * k) }); } }
      if (q.suelto && !['saque', 'cargando'].includes(this.fase)) { this.saque = null; j.bloqueado = true; return; } // ya la ha echado a botar
      if (['saque', 'cargando'].includes(this.fase)) { this.fase = 'cargando'; this.carga = q.carga; }
    }

    // Número del próximo mensaje: queda apuntado dónde estaba al mandarlo, para comparar luego con lo que diga el partido de verdad.
    numerar() { this.enviado++; this.#apuntarPaso(); return this.enviado; }
    #apuntarPaso() { const l = this.pasos, u = l.at(-1), { x, z } = this.yo; if (u?.s === this.enviado) { u.x = x; u.z = z; } else { l.push({ s: this.enviado, x, z, t: this.t }); if (l.length > HISTORIA) l.shift(); } }
    #corregir(f) {
      const j = this.yo, [x, z] = f.j[0], l = this.pasos, i = l.findIndex((q) => q.s === f.visto); if (i < 0) { if (Math.hypot(x - j.x, z - j.z) > 2.5) Object.assign(j, { x, z }); return; }
      this.adelanto = limitar(mezcla(this.adelanto, f.t - l[i].t, 0.05), 0, 0.4);
      const dx = x - l[i].x, dz = z - l[i].z, d = Math.hypot(dx, dz); if (i) l.splice(0, i); if (d < 0.01) return;
      // Si se ha ido mucho, o está al otro lado de la valla, se pone en su sitio de golpe; si no, poco a poco.
      const cruza = Math.abs(x) > C.MX !== Math.abs(j.x) > C.MX, k = d > 2 || (cruza && d > 1) ? 1 : 0.14;
      j.x += dx * k; j.z += dz * k; for (const q of l) { q.x += dx * k; q.z += dz * k; }
    }
  }

  Object.assign(P, { Espejo, fotografiar, cuenta, girarEvento, girarFoto, girarCuenta });
})((globalThis.Padel ??= {}));

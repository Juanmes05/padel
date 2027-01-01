// La sala de un partido en línea: quién hay, qué puesto ocupa cada uno y lo que se mandan mientras juegan. No sabe de pantallas ni de cómo se conectan.
// Los puestos son 0 y 1 (drive y revés de una pareja) y 2 y 3 (los de la otra). Uno contra uno (`solos`) solo se usan el 0 y el 2. Los que queden libres los juega el ordenador.
// Cada uno juega con su jugador, con lo que haya mejorado; con `iguales`, todos con 60 de media.
(function (P) {
  const VERSION = 12, CASA = 'casa', CADA = 1 / 40, GOLPES = [null, 'plano', 'dejada', 'globo', 'remate'], CON_CUENTA = ['punto', 'listo', 'falta', 'let', 'final'];
  const BOTS = ['Bruno', 'Marta', 'Iván', 'Dani']; // cómo se llama el ordenador en cada puesto
  const ordenDe = (n) => [n, n ^ 1, ...(n < 2 ? [2, 3] : [0, 1])], num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0), entero = (v, n) => Number.isInteger(v) && v >= 0 && v < n;

  // canal: { enviar(id, objeto), rapido(id, texto), echar(id), cerrar() }. Quien no es de la casa solo habla con ella, y no necesita su id.
  // al: { cambia(), empieza(datos), equipos(), pausa(quien), sigue(), repite(), vuelve(), aviso(texto), fuera(motivo) }.
  class Sala {
    constructor({ canal, casa, perfil, nivel = 'normal', formato = 'rapido', solos = false, iguales = false, al, reloj = () => performance.now() / 1000 }) {
      Object.assign(this, { canal, casa, nivel, formato, solos, iguales, al, reloj, jugando: false, parado: null, paro: null, partido: null, yo: casa ? CASA : null, idCasa: null, gente: casa ? [{ id: CASA, perfil, asiento: 0 }] : [], perfil, ultima: 0, teclas: { pulsos: 0, tipo: null, antes: null } });
    }
    get sitios() { return this.solos ? [0, 2] : [0, 1, 2, 3]; }
    get mio() { return this.gente.find((g) => g.id === this.yo); }
    en(n) { return this.gente.find((g) => g.asiento === n); }
    nombre(n) { const g = this.en(n); return g ? g.perfil.nombre || `Jugador ${this.gente.indexOf(g) + 1}` : BOTS[n]; }
    #rasgos(e) { return e.map(({ perfil: p }) => (p ? P.rasgosDe(this.iguales ? P.igualar(p) : p) : {})); }
    #aTodos(m) { for (const g of this.gente) if (g.id !== CASA) this.canal.enviar(g.id, m); }
    #contar() { for (const g of this.gente) if (g.id !== CASA) this.canal.enviar(g.id, { k: 'sala', tu: g.id, gente: this.gente, nivel: this.nivel, formato: this.formato, solos: this.solos, iguales: this.iguales, jugando: this.jugando }); this.al.cambia(); }

    // Los cuatro, en el orden en que los ve quien ocupa el puesto `n`: él, su pareja y los de enfrente. `perfil` es null si juega el ordenador.
    equipo(n = this.mio.asiento) { return ordenDe(n).map((a) => ({ asiento: a, nombre: this.nombre(a), perfil: this.en(a)?.perfil || null })); }

    // ---- Antes de jugar ------------------------------------------------------------------------
    sentarse(n) {
      const g = this.mio; if (!this.sitios.includes(n) || !g || g.asiento === n || this.jugando) return;
      if (!this.casa) { if (!this.en(n)) this.canal.enviar(this.idCasa, { k: 'asiento', n }); return; }
      const otro = this.en(n); if (otro) otro.asiento = g.asiento; g.asiento = n; this.#contar(); // quien crea la sala puede cambiarse por otro
    }
    opciones(o) {
      if (!this.casa) return; Object.assign(this, o); if (this.gente.length > 2) this.solos = false; // con tres o cuatro no hay uno contra uno
      if (this.solos) { const [a, b] = this.gente, lado = a.asiento >> 1; a.asiento = lado * 2; if (b) b.asiento = (1 - lado) * 2; }
      this.#contar();
    }
    cambiarPerfil(perfil) { this.perfil = perfil; if (!this.casa) { if (this.idCasa) this.canal.enviar(this.idCasa, { k: 'perfil', perfil }); return; } this.mio.perfil = perfil; if (!this.jugando) this.#contar(); }

    // Prepara el partido de verdad, visto por quien crea la sala, y avisa a los demás.
    empezar() {
      this.jugando = true; this.parado = this.paro = null; const e = this.equipo(), orden = ordenDe(this.mio.asiento);
      this.partido = new P.Partido({ nivel: this.nivel, formato: this.formato, solos: this.solos, puesto: this.mio.asiento % 2 ? 'reves' : 'drive', rasgos: this.#rasgos(e), remotos: orden.map((a, i) => (i && this.en(a) ? i : 0)).filter(Boolean) });
      for (const g of this.gente) Object.assign(g, { entrada: null, visto: 0, pulsos: null });
      this.#contar(); for (const g of this.gente) if (g.id !== CASA) this.#arrancar(g);
      return this.partido;
    }
    #arrancar(g) { this.canal.enviar(g.id, { k: 'empieza', casa: this.mio.asiento, tu: g.asiento, nivel: this.nivel, formato: this.formato, solos: this.solos, m: P.cuenta(this.partido.marcador), d: this.partido.datos }); if (this.parado) this.canal.enviar(g.id, { k: 'pausa', q: this.parado }); }
    #indice(asiento) { return ordenDe(this.mio.asiento).indexOf(asiento); } // qué jugador del partido de verdad es ese puesto

    // ---- Jugando -------------------------------------------------------------------------------
    // En casa, antes de cada fotograma: pone lo que pide cada uno desde su ordenador.
    atender() {
      const ahora = this.reloj();
      for (const g of this.gente) {
        if (g.id === CASA) continue; const j = this.partido.todos[this.#indice(g.asiento)], e = g.entrada; if (!e || ahora - e.en > 1) { j.entrada = { x: 0, z: 0, corre: false, golpe: null }; continue; }
        let golpe = e.golpe; if (g.pulsos !== null && e.pulsos !== g.pulsos) golpe ||= e.pulso; g.pulsos = e.pulsos; // un toque tan corto que no ha llegado a verse pulsado
        j.entrada = { x: e.x, z: e.z, corre: e.corre, golpe, toque: e.toque, mira: e.mira }; g.visto = e.s;
      }
    }
    // Y después: cuenta lo que ha pasado y manda cómo va todo.
    difundir(eventos) {
      const p = this.partido; if (this.gente.length < 2) return;
      if (eventos.length) this.#aTodos({ k: 'ev', t: p.t, l: eventos, ...(eventos.some((e) => CON_CUENTA.includes(e.tipo)) && { m: P.cuenta(p.marcador), d: p.datos }) });
      const ahora = this.reloj(); if (ahora - this.ultima < CADA - 0.003) return; this.ultima = ahora;
      const vistos = [0, 0, 0, 0]; for (const g of this.gente) if (g.id !== CASA) vistos[this.#indice(g.asiento)] = g.visto || 0;
      const texto = JSON.stringify(P.fotografiar(p, vistos)); for (const g of this.gente) if (g.id !== CASA) this.canal.rapido(g.id, texto);
    }
    // Quien juega desde fuera manda sus teclas.
    mandar(e) {
      const t = this.teclas; if (e.golpe && e.golpe !== t.antes) { t.pulsos++; t.tipo = e.golpe; } t.antes = e.golpe;
      const ahora = this.reloj(); if (ahora - this.ultima < CADA - 0.003) return; this.ultima = ahora;
      const r = (v) => Math.round(v * 100) / 100, m = (v) => Math.round(v * 1000) / 1000, yo = this.partido.yo, q = !e.golpe && yo.tipo && yo.toque; // q: si ya ha soltado el golpe, cuánto se ha adelantado o retrasado y con qué fuerza
      this.canal.rapido(this.idCasa, JSON.stringify([this.partido.numerar(), r(e.x), r(e.z), e.corre ? 1 : 0, GOLPES.indexOf(e.golpe), t.pulsos, GOLPES.indexOf(t.tipo), q ? [m(q.d), m(yo.fuerza)] : 0, e.mira ? [r(e.mira.x), r(e.mira.z)] : 0])); // lo último, hacia dónde apunta quien juega con los dedos
    }
    // Pausa, repetición y vuelta a la sala: las decide la casa; los demás las piden.
    pausar(quien) { if (this.casa) this.#aTodos({ k: 'pausa', q: (this.parado = quien || this.nombre(this.mio.asiento)) }); else this.canal.enviar(this.idCasa, { k: 'pausa' }); }
    seguir() { if (this.casa) { this.parado = this.paro = null; this.#aTodos({ k: 'sigue' }); } else this.canal.enviar(this.idCasa, { k: 'sigue' }); }
    repetir() { this.#aTodos({ k: 'repite' }); }
    volver() { this.jugando = false; this.partido = null; this.#aTodos({ k: 'vuelve' }); this.#contar(); }
    cerrar() { if (this.cerrada) return; this.cerrada = true; if (this.casa) this.#aTodos({ k: 'adios' }); setTimeout(() => this.canal.cerrar(), this.casa ? 150 : 0); }

    // ---- Lo que llega --------------------------------------------------------------------------
    entra(id) { if (!this.casa) { this.idCasa = id; this.canal.enviar(id, { k: 'hola', v: VERSION, perfil: this.perfil }); } }
    sale(id) {
      if (!this.casa) { if (id === this.idCasa) this.#fuera('cerrada'); return; }
      const g = this.gente.find((o) => o.id === id); if (!g) return;
      const nombre = this.nombre(g.asiento), i = this.#indice(g.asiento); this.gente = this.gente.filter((o) => o !== g);
      if (this.jugando) this.partido.ponerHumano(i, false, { mano: 1, vel: 1, pot: 1, error: 1, gasto: 1 });
      this.#contar(); if (this.jugando) { this.#aTodos({ k: 'equipos', x: `${nombre} se ha ido` }); this.al.equipos(`${nombre} se ha ido`); if (this.paro === id) this.al.sigue(); } // al cerrar la página se pide una pausa que ya nadie podría quitar
    }
    #fuera(motivo) { if (this.cerrada) return; this.cerrada = true; this.canal.cerrar(); this.al.fuera(motivo); }

    mensaje(id, m) { if (this.cerrada) return; if (this.casa) this.#enCasa(id, m); else if (id === this.idCasa) this.#invitado(m); }
    #enCasa(id, m) {
      const g = this.gente.find((o) => o.id === id);
      if (m.k === 'hola' && !g) {
        const libre = this.sitios.find((n) => !this.en(n)), motivo = m.v !== VERSION ? 'version' : libre === undefined ? 'llena' : null;
        if (motivo) { this.canal.enviar(id, { k: 'no', motivo }); this.canal.echar(id); return; }
        const n = { id, perfil: P.perfil(m.perfil), asiento: libre, entrada: null, visto: 0, pulsos: null }; this.gente.push(n);
        if (this.jugando) this.partido.ponerHumano(this.#indice(libre), true, this.#rasgos([n])[0]);
        this.#contar(); if (this.jugando) { const x = `Entra ${this.nombre(libre)}`; if (!this.partido.marcador.ganador) this.#arrancar(n); // si ya ha acabado, espera al siguiente
          for (const o of this.gente) if (o !== n && o.id !== CASA) this.canal.enviar(o.id, { k: 'equipos', x }); this.al.equipos(x); }
        return;
      }
      if (!g) return;
      if (m.k === 'asiento' && !this.jugando && this.sitios.includes(m.n) && !this.en(m.n)) { g.asiento = m.n; this.#contar(); }
      else if (m.k === 'perfil' && !this.jugando) { g.perfil = P.perfil(m.perfil); this.#contar(); }
      else if (m.k === 'suelta' && this.jugando) { const p = this.partido, j = p.todos[this.#indice(g.asiento)]; if (p.sacador === j && ['saque', 'cargando'].includes(p.fase)) j.suelta = { carga: Math.max(0, num(m.carga)), x: num(m.x), z: num(m.z) }; }
      else if (m.k === 'pausa' && this.jugando) { const ya = this.parado; this.al.pausa(this.nombre(g.asiento)); if (!ya) this.paro = id; }
      else if (m.k === 'sigue' && this.jugando) this.al.sigue();
    }
    #invitado(m) {
      const p = this.partido;
      if (m.k === 'no') this.#fuera(m.motivo);
      else if (m.k === 'adios') this.#fuera('cerrada');
      else if (m.k === 'sala' && Array.isArray(m.gente)) {
        this.yo = m.tu; this.gente = m.gente.slice(0, 4).filter((g) => entero(g?.asiento, 4)).map((g) => ({ id: g.id, asiento: g.asiento, perfil: P.perfil(g.perfil) })); this.nivel = P.NIVELES[m.nivel] ? m.nivel : 'normal'; this.formato = P.FORMATOS[m.formato] ? m.formato : 'rapido'; this.solos = !!m.solos; this.iguales = !!m.iguales; this.jugando = !!m.jugando; this.al.cambia();
      } else if (m.k === 'empieza' && entero(m.casa, 4) && entero(m.tu, 4)) {
        const suyo = ordenDe(m.casa), orden = ordenDe(m.tu).map((a) => suyo.indexOf(a)), s = m.casa >> 1 === m.tu >> 1 ? 1 : -1, e = this.equipo(m.tu);
        this.partido = new P.Espejo({ orden, s, reloj: this.reloj, alSoltar: (q) => this.canal.enviar(this.idCasa, { k: 'suelta', ...q }), nivel: this.nivel, formato: this.formato, solos: !!m.solos, puesto: m.tu % 2 ? 'reves' : 'drive', rasgos: this.#rasgos(e), marcador: m.m, datos: m.d });
        this.al.empieza(this.partido);
      } else if (m.k === 'vuelve') { this.partido = null; this.jugando = false; this.al.vuelve(); }
      else if (!p) return;
      else if (m.k === 'ev' && Array.isArray(m.l)) p.ocurre(m.t, m.l, m.m, m.d);
      else if (m.k === 'equipos') { const e = this.equipo(); e.forEach((q, i) => { if (i) p.todos[i].mano = q.perfil?.mano || 1; }); this.al.equipos(String(m.x || '')); }
      else if (m.k === 'pausa') this.al.pausa(String(m.q).slice(0, 14));
      else if (m.k === 'sigue') { p.reanudar(); this.al.sigue(); }
      else if (m.k === 'repite') this.al.repite();
    }
    rapido(id, d) {
      if (this.casa) {
        const g = this.gente.find((o) => o.id === id); if (!g || !Array.isArray(d) || !Number.isInteger(d[0]) || d[0] <= (g.entrada?.s || 0)) return;
        g.entrada = { s: d[0], x: num(d[1]), z: num(d[2]), corre: !!d[3], golpe: GOLPES[d[4]] || null, pulsos: d[5], pulso: GOLPES[d[6]] || null, toque: Array.isArray(d[7]) ? [num(d[7][0]), Math.max(0, num(d[7][1]))] : null, mira: Array.isArray(d[8]) ? { x: num(d[8][0]), z: num(d[8][1]) } : null, en: this.reloj() };
      } else if (id === this.idCasa && this.partido && d?.j?.length === 4) this.partido.recibir(d);
    }
  }

  // La ropa de los cuatro puestos: cada uno la suya, pero la camiseta es la misma para los dos de una pareja y distinta de la de enfrente.
  function vestirSala(sala) {
    const camiseta = (a, b, serie) => (sala.en(a) || sala.en(b))?.perfil.camiseta || serie, una = camiseta(0, 1, P.ELENCO[0].camiseta); let otra = camiseta(2, 3, P.ELENCO[2].camiseta);
    for (const c of [P.ELENCO[2].camiseta, '#e0a32e', '#2f8f5b']) otra = P.distinta(otra, una, c);
    const vistos = new Set(), pinta = (r) => [r.tipo, r.gorra, r.cabello, r.pantalon].join();
    return [0, 1, 2, 3].map((n) => {
      const g = sala.en(n), ropa = { ...(g ? P.ropaDe(g.perfil) : P.ELENCO[n]), camiseta: n < 2 ? una : otra };
      if (g) for (const c of ['#1b6c9e', '#1d1f24', '#eceae4', '#24573b']) if (vistos.has(pinta(ropa))) Object.assign(ropa, { pantalon: c, detalle: c, tocado: c }); // dos que no han tocado su jugador saldrían iguales
      vistos.add(pinta(ropa)); return { ropa, perfil: g?.perfil || null, mano: g?.perfil.mano || 1, bot: n };
    });
  }

  Object.assign(P, { Sala, BOTS, ordenDe, vestirSala });
})((globalThis.Padel ??= {}));

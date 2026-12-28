// Reglas y marcador. Cada pareja se identifica por su lado: 1 (z > 0) y -1 (z < 0).
(function (P) {
  const { C } = P;

  class Arbitro {
    // `cuadro` es el signo de x del cuadro donde debe botar el saque.
    saque(sacador, cuadro) {
      Object.assign(this, { golpeador: sacador, cuadro, esSaque: true, botes: 0, cinta: false, red: false, salio: null, cerrado: false });
      return this;
    }
    copia() { return Object.assign(new Arbitro(), this); }

    puedeGolpear(quien) {
      return !this.cerrado && this.golpeador === -quien && (!this.esSaque || this.botes === 1);
    }
    golpe(quien) {
      Object.assign(this, { golpeador: quien, esSaque: false, botes: 0, cinta: false, red: false, salio: null });
    }

    // Devuelve null si el punto sigue, o { tipo: 'punto' | 'falta' | 'let', gana, motivo }.
    evento(e) {
      if (this.cerrado) return null;
      const r = this.esSaque ? this.#enSaque(e) : this.#enJuego(e);
      if (r) this.cerrado = true;
      return r;
    }

    #enSaque(e) {
      const g = this.golpeador;
      const punto = (motivo) => ({ tipo: 'punto', gana: g, motivo });
      const falta = (motivo) => ({ tipo: 'falta', gana: -g, motivo });
      if (e.tipo === 'red') { this.red = true; return null; }
      if (e.tipo === 'cinta') { this.cinta = true; return null; }
      if (e.tipo === 'cuerpo') {
        if (e.lado === g) return falta('El saque da a su propia pareja');
        return this.cinta ? { tipo: 'let', gana: 0, motivo: 'La bola toca la cinta y al rival' } : punto('Bola al cuerpo');
      }
      if (this.botes === 1) {
        if (e.tipo === 'suelo') return punto('Saque directo');
        if (e.tipo === 'fuera') return punto('Saque directo');
        if (e.tipo === 'malla') return falta('El saque toca la malla tras el bote');
        return null;
      }
      if (e.tipo !== 'suelo') return falta(e.tipo === 'fuera' ? 'Saque fuera' : 'Saque directo a la pared');
      if (e.lado === g) return falta(this.red ? 'Saque a la red' : 'El saque no pasa la red');
      const dentro = Math.abs(e.z) <= C.SAQUE + 0.05 && e.x * this.cuadro >= -0.05;
      if (!dentro) return falta(Math.abs(e.z) > C.SAQUE ? 'Saque largo' : 'Saque al cuadro equivocado');
      if (this.cinta) return { tipo: 'let', gana: 0, motivo: 'La bola toca la cinta' };
      this.botes = 1;
      return null;
    }

    #enJuego(e) {
      const g = this.golpeador;
      const gana = (motivo, efecto = null) => ({ tipo: 'punto', gana: g, motivo, efecto });
      const pierde = (motivo) => ({ tipo: 'punto', gana: -g, motivo });
      if (e.tipo === 'red') { this.red = true; return null; }
      if (e.tipo === 'cinta') return null;
      // Si toca a un jugador, pierde el punto su pareja, haya botado o no y aunque la bola se fuera fuera.
      if (e.tipo === 'cuerpo') return e.lado === g ? pierde('Toca a su propia pareja') : gana('Bola al cuerpo');
      if (this.botes === 1) {
        // Aunque salga de la pista tras el bote, el punto sigue: se puede ir a buscarla hasta que bote otra vez.
        if (e.tipo === 'fuera') { this.salio = e.puerta ? 'puerta' : 'por' + e.alto; return null; }
        if (e.tipo !== 'suelo') return null;
        if (this.salio) return this.#salida(g);
        return gana(e.lado === g ? 'La bola vuelve a su campo' : 'Doble bote', e.lado === g ? 'vuelve' : null);
      }
      if (e.exterior) return pierde('Da en la valla por fuera');
      if (e.tipo === 'entra') return null;
      if (e.tipo === 'suelo') {
        if (e.fuera) return pierde('No vuelve a la pista');
        if (e.lado === g) return pierde(this.red ? 'A la red' : 'No pasa la red');
        this.botes = 1;
        return null;
      }
      if (e.tipo === 'fuera') return pierde('Bola fuera');
      if (e.tipo === 'malla') return pierde('Directa a la malla');
      return e.lado === g ? null : pierde('Directa al cristal'); // el cristal propio sí se puede usar
    }

    #salida(g) {
      const motivo = { por3: 'Sale por el lateral', por4: 'Sale por el fondo', puerta: 'Sale por la puerta' }[this.salio];
      return { tipo: 'punto', gana: g, motivo, efecto: this.salio === 'puerta' ? null : this.salio };
    }
    // Cierra el punto en cuanto la bola sale y nadie puede llegar a ella.
    imposible() { this.cerrado = true; return this.#salida(this.golpeador); }
  }

  const NOMBRES = ['0', '15', '30', '40'];
  const FORMATOS = {
    rapido: { juegos: 3, sets: 1, rapido: true },
    set: { juegos: 6, sets: 1 },
    partido: { juegos: 6, sets: 2 },
  };

  class Marcador {
    constructor(formato = 'rapido', saca = 1) {
      Object.assign(this, { formato, saca, puntos: [0, 0], juegos: [0, 0], sets: [0, 0], historial: [], desempate: false, primero: saca, ganador: 0, turnos: [0, 0] });
    }
    static i(quien) { return quien === 1 ? 0 : 1; }

    get f() { return FORMATOS[this.formato]; }
    get jugados() { return this.puntos[0] + this.puntos[1]; }
    get oro() { return !this.desempate && this.puntos[0] === 3 && this.puntos[1] === 3; }
    // Se saca desde la derecha con puntos pares y desde la izquierda con impares.
    get ladoSaque() { return this.jugados % 2 === 0 ? 1 : -1; }
    // Las parejas cambian de lado cada dos juegos, contando todos los del partido: 0, el de siempre; 1, el otro.
    get lado() { return Math.floor([this.juegos, ...this.historial].reduce((n, [a, b]) => n + a + b, 0) / 2) % 2; }
    // Sacan los cuatro por orden: las parejas se alternan y, dentro de cada una, también sus dos jugadores (0 o 1).
    get turnoSaque() { return this.turnos[Marcador.i(this.saca)] % 2; }
    #pasarSaque(quien) { this.turnos[Marcador.i(this.saca)]++; this.saca = quien; }
    texto(quien) {
      const n = this.puntos[Marcador.i(quien)];
      return this.desempate ? String(n) : NOMBRES[n];
    }

    // Suma un punto y dice qué se ha cerrado con él: null, 'juego', 'set' o 'partido'.
    punto(quien) {
      const a = Marcador.i(quien), b = 1 - a, p = this.puntos;
      p[a]++;
      if (this.desempate) {
        if (p[a] < 7 || p[a] - p[b] < 2) {
          if (this.jugados % 2 === 1) this.#pasarSaque(-this.saca);
          return null;
        }
      } else if (p[a] < 4) return null; // con punto de oro, el cuarto punto siempre cierra el juego

      this.puntos = [0, 0];
      this.juegos[a]++;
      this.#pasarSaque(this.desempate ? -this.primero : -this.saca);
      const { juegos, sets, rapido } = this.f, ja = this.juegos[a], jb = this.juegos[b];
      const cierra = rapido ? ja >= juegos : this.desempate || (ja >= juegos && ja - jb >= 2);
      this.desempate = false;
      if (!cierra) {
        if (!rapido && ja === juegos && jb === juegos) { this.desempate = true; this.primero = this.saca; }
        return 'juego';
      }
      this.historial.push([...this.juegos]);
      this.juegos = [0, 0];
      this.sets[a]++;
      if (this.sets[a] < sets) return 'set';
      this.ganador = quien;
      return 'partido';
    }
  }

  // Lo que dice el juez tras cada jugada; null si no dice nada. `nombres`: cómo llama a cada pareja, por ejemplo ['Leo y Marta', 'los rivales'].
  const VOZ = ['nada', 'quince', 'treinta', 'cuarenta'], NUM = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'];
  function cantar(e, m, nombres) {
    const cuenta = ([a, b]) => (a === b ? `${NUM[a]} iguales` : `${NUM[Math.max(a, b)]} a ${NUM[Math.min(a, b)]}`), mayus = (s) => s[0].toUpperCase() + s.slice(1);
    if (e.tipo === 'falta') return 'Falta.';
    if (e.tipo === 'let') return 'Se repite el saque.';
    if (e.tipo !== 'punto') return null;
    const antes = e.motivo === 'Doble falta' ? 'Doble falta. ' : '', quien = nombres[Marcador.i(e.gana)];
    if (e.cierre === 'partido') return `${antes}Juego${m.f.sets > 1 ? ', set' : ''} y partido para ${quien}.`;
    if (e.cierre === 'set') return `${antes}Juego y set para ${quien}. ${mayus(cuenta(m.historial.at(-1)))}.`;
    if (e.cierre) return `${antes}Juego para ${quien}. ${mayus(cuenta(m.juegos))}.${m.desempate ? ' Desempate.' : ''}`;
    const s = Marcador.i(m.saca), a = m.puntos[s], b = m.puntos[1 - s]; // primero, los puntos de quien saca
    if (m.desempate) return `${antes}${a === b ? a + ' iguales' : `${Math.max(a, b)} a ${Math.min(a, b)} para ${nombres[a > b ? s : 1 - s]}`}.`;
    return `${antes}${mayus(a === b ? VOZ[a] + ' iguales' : VOZ[a] + ' ' + VOZ[b])}.${m.oro ? ' Punto de oro.' : ''}`;
  }

  Object.assign(P, { Arbitro, Marcador, FORMATOS, cantar });
})((globalThis.Padel ??= {}));

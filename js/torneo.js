// Tu jugador (nombre, ropa, mano y cualidades) y los torneos: las parejas, con su manera de jugar, y el cuadro. Solo datos y cuentas.
(function (P) {
  const { NIVELES, CUALIDADES, BASE, MIN, MAX, gastados, CATEGORIAS, calDe } = P;

  // ---- Tu jugador --------------------------------------------------------------------------
  const NUEVO = { nombre: '', tipo: 'hombre', gorra: 'cinta', mano: 1, dorsal: '7', piel: '#c98d68', cabello: '#2b1a12', camiseta: '#f4f5f3', pantalon: '#c4492a', pala: '#d3e41c', ...Object.fromEntries(CUALIDADES.map((k) => [k, BASE])) };
  const COLORES = {
    camiseta: { Blanco: '#f4f5f3', Negro: '#1d1f24', Rojo: '#c22f2b', Naranja: '#ea7a22', Amarillo: '#f0c52c', Verde: '#2f8a52', Celeste: '#7cc4e6', Marino: '#17315f', Morado: '#6a3f94', Rosa: '#e889ab' },
    pantalon: { Teja: '#c4492a', Negro: '#1d1f24', Blanco: '#eceae4', Gris: '#7d838c', Marino: '#17315f', Azul: '#1b6c9e', Verde: '#24573b', Granate: '#6d2031' },
    piel: { 'Muy clara': '#ecc3a4', Clara: '#dba888', Media: '#c98d68', Morena: '#a06a48', Oscura: '#744631', 'Muy oscura': '#4c2d20' },
    cabello: { Negro: '#120d0b', 'Castaño oscuro': '#2b1a12', Castaño: '#5a3820', Rubio: '#b98b4a', Pelirrojo: '#8c3d1c', Canoso: '#a5a29c' },
    pala: { Lima: '#d3e41c', Rojo: '#d13b2f', Azul: '#3fa9cf', Naranja: '#e8863a', Rosa: '#e46fa0', Blanco: '#eef0ee' },
  };
  // Lo guardado puede venir de otra versión o estar tocado: se queda solo lo que vale. `puntos`: los que ha ganado para repartir; de quien juega desde otro sitio no se saben.
  function perfil(d = {}, puntos = Infinity) {
    const p = { ...NUEVO };
    if (typeof d?.nombre === 'string') p.nombre = d.nombre.trim().slice(0, 12);
    if (d?.tipo === 'mujer') p.tipo = 'mujer';
    if ([null, 'cinta', 'gorra'].includes(d?.gorra)) p.gorra = d.gorra;
    if (d?.mano === -1) p.mano = -1;
    if (/^\d{1,2}$/.test(d?.dorsal)) p.dorsal = d.dorsal;
    for (const c in COLORES) if (Object.values(COLORES[c]).includes(d?.[c])) p[c] = d[c];
    const viejas = CUALIDADES.slice(0, 4).every((k) => d?.[k] >= 1 && d[k] <= 5), q = { ...p }; // antes eran cuatro, del 1 al 5: el 3 es el 60 de ahora
    for (const k of CUALIDADES) { const v = viejas && d[k] !== undefined ? BASE + 10 * (d[k] - 3) : d?.[k]; if (Number.isInteger(v) && v >= MIN && v <= MAX) q[k] = v; }
    if (gastados(q) <= puntos) Object.assign(p, q);
    return p;
  }
  // Un nombre en tres letras, como en los marcadores de la tele: el apellido si lo lleva, y sin tildes. Mesa, MES; Iván, IVA; Leo Peña, PEÑ; Jugador 2, J2.
  function iniciales(nombre) {
    const w = String(nombre).normalize('NFD').replace(/[\u0300-\u0302\u0304-\u036f]/g, '').normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean), ultima = w.at(-1) || '';
    return (w.length > 1 && /^\d+$/.test(ultima) ? w[0][0] + ultima : w.length > 1 && ultima.length > 2 ? ultima : w.join('')).slice(0, 3).toLocaleUpperCase('es');
  }
  const ropaDe = (p) => ({ tipo: p.tipo, pelo: p.tipo === 'mujer' ? 'coleta' : 'corto', gorra: p.gorra, piel: p.piel, cabello: p.cabello, camiseta: p.camiseta, pantalon: p.pantalon, detalle: p.pantalon === p.camiseta ? '#c4492a' : p.pantalon, zapatilla: '#f1f1ee', tocado: p.pantalon, dorsal: p.dorsal, barba: p.tipo === 'mujer' ? 0 : 0.55, pala: p.pala });

  // ---- Parejas del torneo ------------------------------------------------------------------
  // cal: por cuánto se multiplica cada número de su nivel (gusto, tal cual: lo que hacen casi siempre). fuerza: lo buenos que son, para los partidos que no juegas.
  const H = { barba: 0.4, zapatilla: '#f2efe8' }, M = { cuerpo: 1, barba: 0, zapatilla: '#f2efe8' };
  const equipo = (camiseta, otra, pantalon, detalle, a, b) => [a, b].map((r) => ({ camiseta, otra, pantalon, detalle, tocado: detalle, ...r }));
  const PAREJAS = [
    { id: 'globos', nombres: ['Pons', 'Duarte'], fuerza: 1, lema: 'Todo globos', como: 'Un globo detrás de otro, hasta que falles. Espéralos atrás y remata los cortos.',
      cal: { gusto: { globo: 0.8 }, corto: 0.3, error: 0.7, vel: 1.12, reaccion: 0.85, efecto: 0.9 },
      ropa: equipo('#d9a520', '#f3efe4', '#2b3138', '#2b3138', { cuerpo: 3, ...H, piel: '#dba888', cabello: '#a5a29c', dorsal: '12', pala: '#d13b2f' }, { cuerpo: 2, ...H, piel: '#b87c58', cabello: '#2b1a12', dorsal: '21', pala: '#d13b2f' }) },
    { id: 'dejadas', nombres: ['Olmedo', 'Sarria'], fuerza: 1, lema: 'Dejadas y más dejadas', como: 'Si os ven atrás, la dejan muerta en la red. Subid en cuanto podáis.',
      cal: { gusto: { dejada: 0.5 }, colocacion: 1.1, potencia: 0.85, vel: 1.02 }, manos: [1, -1],
      ropa: equipo('#1f7f78', '#f3efe4', '#10302e', '#f0c52c', { ...M, piel: '#a06a48', cabello: '#120d0b', dorsal: '5', pala: '#f0c52c' }, { ...M, piel: '#ecc3a4', cabello: '#8c3d1c', dorsal: '18', pala: '#f0c52c' }) },
    { id: 'red', nombres: ['Vidal', 'Carrizo'], fuerza: 3, lema: 'Siempre en la red', como: 'Suben a cada golpe y no bajan. Con un buen globo los pillas a contrapié.',
      cal: { gusto: { red: true }, reaccion: 0.85, corto: 1, reflejo: 1.15 },
      ropa: equipo('#c22f2b', '#1d1f24', '#1d1f24', '#f3efe4', { cuerpo: 0, ...H, barba: 0.7, piel: '#c98d68', cabello: '#120d0b', dorsal: '10', pala: '#eef0ee' }, { cuerpo: 3, ...H, piel: '#744631', cabello: '#120d0b', dorsal: '3', pala: '#eef0ee' }) },
    { id: 'muro', nombres: ['Arrieta', 'Luengo'], fuerza: 2, lema: 'Un muro atrás', como: 'Lo devuelven todo desde el cristal y casi no regalan. Hay que ganarles el punto.',
      cal: { error: 0.72, potencia: 0.72, efecto: 0.35, reaccion: 0.85, sale: 1.08, corto: 0.8 }, manos: [-1, 1],
      ropa: equipo('#4b5a66', '#f3efe4', '#20262c', '#ea7a22', { cuerpo: 2, ...H, piel: '#ecc3a4', cabello: '#b98b4a', dorsal: '1', pala: '#ea7a22' }, { ...M, piel: '#c98d68', cabello: '#5a3820', dorsal: '30', pala: '#ea7a22' }) },
    { id: 'remate', nombres: ['Quiroga', 'Bastida'], fuerza: 3, lema: 'Lo rematan todo', como: 'Cada bola alta es un remate a tope, por 3 o por 4. No les des globos cortos; a cambio, fallan más.',
      cal: { gusto: { remate: 0.45 }, potencia: 1.15, efecto: 2, error: 1.2 },
      ropa: equipo('#1d1f24', '#c9402e', '#c9402e', '#c9402e', { cuerpo: 2, ...H, barba: 0.85, piel: '#8f5a3c', cabello: '#120d0b', dorsal: '99', pala: '#d13b2f' }, { cuerpo: 0, ...H, barba: 0.6, piel: '#dba888', cabello: '#2b1a12', dorsal: '44', pala: '#d13b2f' }) },
    { id: 'incansables', nombres: ['Merino', 'Tudela'], fuerza: 3, lema: 'No se cansan nunca', como: 'Corren igual en el último juego que en el primero. Guarda energía o te sacarán de quicio al final.',
      cal: { vel: 1.1, error: 0.88, potencia: 0.92 }, gasto: 0.12,
      ropa: equipo('#7cc4e6', '#ea7a22', '#17315f', '#17315f', { ...M, piel: '#4c2d20', cabello: '#120d0b', dorsal: '8', pala: '#3fa9cf' }, { ...M, piel: '#dba888', cabello: '#5a3820', dorsal: '16', pala: '#3fa9cf' }) },
    { id: 'completos', nombres: ['Zorrilla', 'Cuesta'], fuerza: 4, lema: 'Saben hacerlo todo', como: 'Sin manías ni puntos flojos: los favoritos. Varía mucho y cánsalos.',
      cal: { error: 0.7, colocacion: 1.2, potencia: 1.12, reaccion: 0.8, vel: 1.1, corto: 0.5 }, manos: [1, -1], gasto: 0.8,
      ropa: equipo('#6a3f94', '#f0c52c', '#f3efe4', '#f0c52c', { cuerpo: 0, ...H, piel: '#a06a48', cabello: '#120d0b', dorsal: '2', pala: '#f0c52c' }, { cuerpo: 2, ...H, piel: '#ecc3a4', cabello: '#8c3d1c', dorsal: '6', pala: '#f0c52c' }) },
  ];
  const RONDAS = ['Cuartos', 'Semifinal', 'Final'], APURO = [{ vel: 0.97, error: 1.1, reaccion: 1.08 }, {}, { vel: 1.03, error: 0.92, reaccion: 0.95 }]; // en cada ronda aprietan un poco más
  // Las de una categoría llevan su número detrás: 'muro@2' juega como 'muro', con la media y los nombres de la 3ª.
  const deCategoria = (id) => CATEGORIAS[String(id).split('@')[1]];
  function parejaDe(id) {
    const q = PAREJAS.find((o) => o.id === String(id).split('@')[0]), c = deCategoria(id); if (!q || !c) return String(id).includes('@') ? undefined : q;
    return { ...q, id, nombres: c.parejas[q.id], media: c.rivales + [-3, -1, 1, 4][q.fuerza - 1] };
  }
  const TOPES = { juicio: 1, colocacion: 1, efecto: 1, reflejo: 0.95 };
  // Rasgos de los dos rivales, para `Partido`.
  function rasgosPareja(id, nivel, ronda = 1) {
    const q = parejaDe(id), c = deCategoria(id), base = c ? calDe(c.rivales) : NIVELES[nivel], cal = {};
    for (const k in base) if (typeof base[k] === 'number') cal[k] = Math.min(TOPES[k] ?? 99, base[k] * (q.cal[k] ?? 1) * (APURO[ronda][k] ?? 1));
    if (q.cal.gusto) cal.gusto = q.cal.gusto;
    return [0, 1].map((i) => ({ mano: q.manos?.[i] ?? 1, gasto: q.gasto ?? 1, cal }));
  }
  const lejos = (a, b) => { const n = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), x = n(a), y = n(b); return Math.hypot(...x.map((v, i) => v - y[i])); };
  // Si su camiseta se confunde con la tuya, salen con la otra.
  const distinta = (suya, tuya, otra) => (lejos(suya, tuya) < 95 ? otra : suya);
  const ropaPareja = (id, tuya) => parejaDe(id).ropa.map(({ otra, ...r }) => ({ ...r, camiseta: distinta(r.camiseta, tuya, otra) }));

  // ---- Cuadro ------------------------------------------------------------------------------
  // Ocho parejas; la tuya es 'tu'. `cat`: en los torneos por categorías, el número de la suya. `rondas[r]` son los partidos de esa ronda: { a, b, gana, sets } (gana y sets, null hasta que se juega).
  class Torneo {
    constructor({ nivel = 'normal', formato = 'rapido', puesto = 'drive', modo = 'una', edicion = 1, cat, azar = Math.random } = {}) {
      Object.assign(this, { nivel, formato, puesto, modo, edicion, cat, ronda: 0, fin: null });
      const baraja = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
      // El primer torneo te cruza con las tres parejas más distintas entre sí. Después se sortea: empiezas contra una de las flojas y la favorita va por el otro lado.
      const f = baraja(['globos', 'dejadas', 'muro']), d = baraja(['red', 'remate', 'incansables']);
      const orden = edicion === 1 ? ['tu', 'globos', 'remate', 'red', 'incansables', 'dejadas', 'completos', 'muro'] : ['tu', f[0], d[0], f[1], 'completos', f[2], d[1], d[2]], con = (e) => (cat === undefined || e === 'tu' ? e : `${e}@${cat}`);
      this.rondas = [[0, 2, 4, 6].map((i) => ({ a: con(orden[i]), b: con(orden[i + 1]), gana: null, sets: null }))];
    }
    static de(d) { // de lo guardado; null si no vale
      const t = Object.assign(Object.create(Torneo.prototype), d), ids = ['tu', ...PAREJAS.map((q) => q.id + (t.cat === undefined ? '' : `@${t.cat}`))];
      return (t.cat === undefined || CATEGORIAS[t.cat]) && Array.isArray(t.rondas) && t.rondas.length === t.ronda + 1 && t.rondas.every((r) => Array.isArray(r) && r.every((p) => ids.includes(p.a) && ids.includes(p.b))) && t.rondas[t.ronda].some((p) => p.a === 'tu') && NIVELES[t.nivel] && P.FORMATOS[t.formato] ? t : null;
    }
    get mio() { return this.rondas[this.ronda].find((p) => p.a === 'tu'); }
    get rival() { return this.mio.b; }

    // Apunta tu partido, juega los demás de la ronda y monta la siguiente. Devuelve 'sigue', 'eliminado' o 'campeon'.
    anotar(gano, sets, azar = Math.random) {
      const r = this.rondas[this.ronda]; Object.assign(this.mio, { gana: gano ? 'tu' : this.rival, sets: sets.map((s) => [...s]) });
      for (const p of r) if (!p.gana) {
        const fijo = this.edicion === 1 && gano ? ['remate', 'incansables'].find((id) => id === p.a || id === p.b) : null, f = (id) => parejaDe(id).fuerza;
        p.gana = fijo || (azar() < 1 / (1 + Math.exp((f(p.b) - f(p.a)) * 0.9)) ? p.a : p.b); p.sets = marcadorCualquiera(this.formato, p.gana === p.a, azar);
      }
      if (gano && this.ronda < 2) { this.ronda++; const g = r.map((p) => p.gana); this.rondas.push(g.flatMap((a, i) => (i % 2 ? [] : [{ a, b: g[i + 1], gana: null, sets: null }]))); return 'sigue'; }
      return (this.fin = gano ? 'campeon' : 'eliminado');
    }
  }
  // Un resultado creíble de un partido que no se ha jugado.
  function marcadorCualquiera(formato, ganaA, azar) {
    const set = (a) => { const pierde = formato === 'rapido' ? Math.floor(azar() * 3) : [1, 2, 3, 3, 4, 4, 4, 5, 6][Math.floor(azar() * 9)], gana = formato === 'rapido' ? 3 : pierde > 4 ? 7 : 6; return a ? [gana, pierde] : [pierde, gana]; };
    if (formato !== 'partido') return [set(ganaA)];
    return azar() < 0.35 ? [set(ganaA), set(!ganaA), set(ganaA)] : [set(ganaA), set(ganaA)];
  }

  Object.assign(P, { COLORES, perfil, iniciales, ropaDe, PAREJAS, RONDAS, parejaDe, rasgosPareja, ropaPareja, distinta, Torneo });
})((globalThis.Padel ??= {}));

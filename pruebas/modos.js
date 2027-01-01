// Torneo, tu jugador, juez, entrenamientos, dos personas y partidos guardados. Ejecutar con: node pruebas/modos.js
const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['fisica', 'reglas', 'partido', 'carrera', 'torneo', 'gestos']) require(`../js/${f}.js`);
const P = globalThis.Padel;
const { C, Partido, Marcador, Torneo, PAREJAS, CUALIDADES, CATEGORIAS } = P, todas = (n) => Object.fromEntries(CUALIDADES.map((k) => [k, n]));
function semilla(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const copia = (x) => JSON.parse(JSON.stringify(x));

test('un torneo son tres rondas, se elimina al perder y gana quien gana las tres', () => {
  for (let s = 1; s <= 60; s++) {
    const t = new Torneo({ nivel: 'normal', formato: 'rapido', puesto: 'drive', modo: 'una', edicion: s, azar: semilla(s) }), vistos = [];
    assert.equal(t.rondas[0].length, 4); assert.equal(new Set(t.rondas[0].flatMap((p) => [p.a, p.b])).size, 8);
    for (let r = 0; r < 3; r++) {
      assert.equal(t.ronda, r); assert.ok(P.parejaDe(t.rival)); assert.ok(!vistos.includes(t.rival)); vistos.push(t.rival);
      const q = t.anotar(true, [[3, 1]]); assert.equal(q, r < 2 ? 'sigue' : 'campeon');
    }
    assert.equal(t.fin, 'campeon');
    if (s === 1) assert.deepEqual(vistos, ['globos', 'remate', 'incansables']);
  }
  const t = new Torneo({ nivel: 'facil', formato: 'rapido', puesto: 'reves', modo: 'juntos', edicion: 2, azar: semilla(5) });
  assert.equal(t.anotar(false, [[1, 3]]), 'eliminado'); assert.equal(t.fin, 'eliminado');
});

test('el torneo guardado sigue donde estaba, y uno estropeado se descarta', () => {
  const t = new Torneo({ nivel: 'dificil', formato: 'set', puesto: 'reves', modo: 'una', edicion: 3, azar: semilla(9) }); t.anotar(true, [[6, 2]]);
  const u = Torneo.de(copia(t)); assert.equal(u.ronda, 1); assert.equal(u.rival, t.rival); assert.deepEqual(copia(u), copia(t));
  for (const malo of [null, {}, { ronda: 9 }, { ...copia(t), rondas: [] }, 'hola']) assert.ok(!Torneo.de(malo));
});

test('cada pareja juega a su manera', () => {
  const golpes = (id, veces = 2) => {
    const c = {}; for (let s = 1; s <= veces; s++) {
      const p = new Partido({ nivel: 'normal', formato: 'partido', demo: true, rasgos: [{}, {}, ...(id ? P.rasgosPareja(id, 'normal', 0) : [])], azar: semilla(40 + s) });
      for (let t = 0; t < 420; t += 1 / 30) for (const e of p.actualizar(1 / 30, [])) if (e.tipo === 'golpe' && e.quien === -1) c[e.clase] = (c[e.clase] || 0) + 1;
    }
    const n = Object.values(c).reduce((a, b) => a + b, 0); return (k) => (c[k] || 0) / n;
  };
  const base = golpes(null, 4), globos = golpes('globos'), dejadas = golpes('dejadas'), remate = golpes('remate', 4);
  assert.ok(globos('globo') > base('globo') * 1.8, `globos ${globos('globo')} y ${base('globo')}`);
  assert.ok(dejadas('dejada') > base('dejada') * 1.8, `dejadas ${dejadas('dejada')} y ${base('dejada')}`);
  const todo = (g) => g('remate') / (g('remate') + g('bandeja') + g('vibora')); // de las bolas altas, cuántas remata
  assert.ok(todo(remate) > 0.42 && todo(remate) > todo(base) * 2, `remates ${todo(remate)} y ${todo(base)}`);
});

test('tu jugador: un guardado raro se corrige y las cualidades no suman más de lo ganado', () => {
  for (const d of [undefined, null, {}, { nombre: 'x'.repeat(50), mano: 7, tipo: 'robot', dorsal: 'abc', potencia: 99, control: 5, velocidad: 5, resistencia: 5, camiseta: 'javascript:1' }]) {
    const y = P.perfil(d, 0); assert.ok(y.nombre.length <= 12); assert.ok([1, -1].includes(y.mano)); assert.ok(['hombre', 'mujer'].includes(y.tipo)); assert.match(String(y.dorsal), /^\d{1,2}$/);
    assert.ok(P.gastados(y) <= 0); for (const c in P.COLORES) assert.ok(Object.values(P.COLORES[c]).includes(y[c]));
  }
  const bueno = P.perfil({ nombre: 'Leo', mano: -1, potencia: 5, control: 1, velocidad: 3, resistencia: 3 }, 0); assert.deepEqual(P.perfil(copia(bueno), 0), bueno);
  assert.deepEqual(CUALIDADES.map((k) => bueno[k]), [80, 40, 60, 60, 60, 60]); // los puntos fuertes de antes, del 1 al 5, pasan a la escala de ahora
  assert.equal(P.perfil(todas(70), 59).remate, 60); assert.equal(P.perfil(todas(70), 60).remate, 70); assert.equal(P.perfil(todas(100)).remate, 60);
  const r = P.rasgosDe(bueno), medio = P.rasgosDe(P.perfil({})); assert.ok(r.pot > medio.pot && r.error > medio.error); assert.equal(r.mano, -1);
  for (const q of PAREJAS) for (const tuya of Object.values(P.COLORES.camiseta)) for (const ropa of P.ropaPareja(q.id, tuya)) assert.notEqual(ropa.camiseta, tuya);
});

test('en el marcador, cada nombre en tres letras', () => {
  for (const [n, c] of [['Mesa', 'MES'], ['elena', 'ELE'], ['Iván', 'IVA'], ['Leo Peña', 'PEÑ'], ['Juan M', 'JUA'], ['Al', 'AL'], ['Jugador 2', 'J2'], ['  ', ''], ['', '']]) assert.equal(P.iniciales(n), c);
  for (const q of PAREJAS) assert.equal(new Set(q.nombres.map(P.iniciales)).size, 2);
});

test('el juez canta primero al que saca', () => {
  const n = ['Leo y Marta', 'los rivales'], m = new Marcador('rapido'), canta = (q) => { const c = m.punto(q); return P.cantar({ tipo: 'punto', gana: q, cierre: c }, m, n); };
  const primero = canta(1); assert.match(primero, /quince/i); assert.match(P.cantar({ tipo: 'falta' }, m, n), /falta/i);
  assert.equal(P.cantar({ tipo: 'suelo' }, m, n) || null, null);
  canta(1); canta(1); assert.match(canta(1), /juego.*Leo y Marta/i);
});

test('los entrenamientos se repiten solos, no cansan y se pueden hacer bien', () => {
  for (const entreno of ['remate', 'bandeja', 'vibora', 'globo', 'dejada', 'cristal', 'contrapared', 'puerta']) {
    const p = new Partido({ nivel: 'normal', formato: 'rapido', entreno, azar: semilla(3) }); let listos = 0, puntos = 0;
    for (let t = 0; t < 40; t += 1 / 60) for (const e of p.actualizar(1 / 60, [{ x: 0, z: 0 }])) { if (e.tipo === 'ensayo') listos++; if (e.tipo === 'punto') puntos++; }
    assert.ok(listos >= 5, `${entreno}: ${listos} ensayos`); assert.equal(puntos, 0); assert.equal(p.yo.energia, 1); assert.ok(p.ensayos.n >= 5);
  }
});

// Un dedo con tino: aprieta `seg` segundos y suelta en el momento justo. `yerro`: lo que se retrasa (o se adelanta, en negativo).
const dedo = (p, seg, yerro = 0) => { let v = 0; return () => { const q = p.tiempo(); if (!v && q && q.falta + yerro <= seg) v = 1; else if (v === 1 && (!q || q.falta + yerro <= 0)) v = 2; return v === 1; }; };

test('en cada entrenamiento vale el golpe que toca, y si es otro dice cuál ha salido', () => {
  // Una persona que se coloca, aprieta `dura` y suelta en su momento.
  const entrena = (entreno, golpe, dura, dir = {}) => {
    const p = new Partido({ nivel: 'normal', formato: 'rapido', entreno, azar: semilla(5) }), dicho = {}, toques = []; let aprieta = null, cristal = false;
    for (let t = 0; t < 200 && p.ensayos.n < 25; t += 1 / 60) {
      const viene = p.vieneAlHumano(), { plan, tipo, x, z } = p.yo, hacia = (v) => (Math.abs(v) > 0.2 ? Math.sign(v) : 0); if (!viene) aprieta = null; else aprieta ??= dedo(p, dura);
      const ya = !!aprieta?.(), va = viene && !ya && !tipo && plan ? { x: hacia(plan.x - x), z: hacia(plan.z - z) } : viene ? dir : {};
      for (const e of p.actualizar(1 / 60, [{ x: 0, z: 0, ...va, corre: viene, golpe: ya ? golpe : null }])) {
        if (e.tipo === 'golpe') { if (e.quien === 1) toques.push(cristal); cristal = false; } else if (e.tipo === 'cristal') cristal = true;
        if (e.tipo === 'ensayo') dicho[e.titulo] = (dicho[e.titulo] || 0) + 1;
      }
    }
    return { bien: p.ensayos.bien / p.ensayos.n, dicho, toques };
  };
  const TOQUE = 0.12, MEDIO = 0.42, TODO = 0.8;
  for (const [e, golpe, dura, dir] of [['bandeja', 'plano', TOQUE], ['remate', 'remate', TODO], ['remate', 'remate', MEDIO, { z: -1 }], ['vibora', 'plano', MEDIO], ['vibora', 'plano', MEDIO, { x: 1 }], ['dejada', 'dejada', TOQUE], ['cristal', 'plano', MEDIO], ['cristal', 'globo', MEDIO], ['vibora', 'plano', TODO], ['contrapared', 'plano', MEDIO, { z: 1 }]]) { const r = entrena(e, golpe, dura, dir); assert.ok(r.bien > 0.6, `${e}: solo bien ${r.bien}, ${JSON.stringify(r.dicho)}`); }
  for (const [e, golpe, dura, dice, dir] of [['remate', 'remate', TOQUE, 'Buena, pero no sale'], ['bandeja', 'plano', MEDIO, 'Eso es una víbora'], ['bandeja', 'remate', TODO, 'Eso es un remate', { x: 1 }], ['contrapared', 'plano', MEDIO, 'Buena, pero de cara'], ['vibora', 'plano', TOQUE, 'Eso es una bandeja'], ['dejada', 'plano', MEDIO, 'Eso no es una dejada']]) { const r = entrena(e, golpe, dura, dir); assert.equal(r.bien, 0); assert.ok(r.dicho[dice] > 8, `${e}: ${JSON.stringify(r.dicho)}`); }
  // Y si el fallo es por soltar mal, lo dice.
  const p = new Partido({ nivel: 'normal', formato: 'rapido', entreno: 'remate', azar: semilla(5) }), avisos = []; let aprieta = null;
  for (let t = 0; t < 150 && p.ensayos.n < 20; t += 1 / 60) { const viene = p.vieneAlHumano(); if (!viene) aprieta = null; else aprieta ??= dedo(p, 0.5, -0.35); const ya = !!aprieta?.(); for (const e of p.actualizar(1 / 60, [{ x: 0, z: ya ? -1 : 0, corre: viene, golpe: ya ? 'remate' : null }])) if (e.tipo === 'ensayo' && !e.bien) avisos.push(e.detalle); }
  assert.ok(avisos.some((a) => /soltado pronto/.test(a)), JSON.stringify(avisos));
  const { toques } = entrena('cristal', 'plano', MEDIO); assert.ok(toques.length > 12 && toques.every(Boolean), 'en la salida de cristal nunca se le pega antes de que dé en él');
});

test('los rivales juegan por alto como en el pádel: encima de la red rematan y, más atrás, bandeja o víbora', () => {
  const alto = { cerca: [0, 0], lejos: [0, 0] }, dejadas = { atras: 0, red: 0 }; let vibora = 0, bandeja = 0;
  for (let s = 1; s <= 5; s++) {
    const p = new Partido({ nivel: 'normal', formato: 'partido', demo: true, azar: semilla(90 + s) });
    for (let t = 0; t < 420; t += 1 / 30) for (const e of p.actualizar(1 / 30, [])) if (e.tipo === 'golpe') {
      if (['remate', 'bandeja', 'vibora'].includes(e.clase)) { const q = alto[Math.abs(e.z) < 4 ? 'cerca' : 'lejos']; q[0]++; q[1] += e.clase === 'remate'; vibora += e.clase === 'vibora'; bandeja += e.clase === 'bandeja'; }
      if (e.clase === 'dejada') dejadas[p.parejas[-e.quien].filter((r) => Math.abs(r.z) < 4.8).length ? 'red' : 'atras']++;
    }
  }
  const parte = ([n, r]) => r / n, todas = (alto.cerca[1] + alto.lejos[1]) / (alto.cerca[0] + alto.lejos[0]), cuenta = JSON.stringify({ alto, dejadas, vibora, bandeja });
  assert.ok(todas > 0.12 && todas < 0.5, 'ni lo rematan todo ni no rematan nunca: ' + cuenta); assert.ok(parte(alto.cerca) > parte(alto.lejos) * 2, cuenta);
  assert.ok(vibora > 15 && bandeja > 15, cuenta); assert.ok(dejadas.atras >= 5 && dejadas.atras > dejadas.red * 3, 'las dejadas, con los rivales atrás: ' + cuenta);
});

test('dos personas: cada una mueve a su jugador y nadie más', () => {
  for (const [modo, otro] of [['juntos', 1], ['contra', 2]]) {
    const p = new Partido({ nivel: 'normal', formato: 'rapido', modo, azar: semilla(8) }); assert.equal(p.personas.length, 2); assert.equal(p.personas[1], p.todos[otro]);
    p.fase = 'fin'; p.tFase = 0; p.pausa = 99; const x = p.todos.map((j) => (Object.assign(j, { plan: null, tipo: null, vx: 0, vz: 0 }), j.x));
    for (let t = 0; t < 0.6; t += 1 / 60) p.actualizar(1 / 60, [{ x: -1, z: 0 }, { x: 0, z: 0 }]);
    assert.ok(p.todos[0].x < x[0] - 0.5); assert.ok(Math.abs(p.todos[otro].x - x[otro]) < 0.05);
    const y = p.todos[otro].x, z = p.todos[0].x; for (let t = 0; t < 0.6; t += 1 / 60) p.actualizar(1 / 60, [{ x: 0, z: 0 }, { x: 1, z: 0 }]);
    // Cada uno lo ve desde su lado: la derecha de quien juega enfrente es la otra.
    assert.ok((p.todos[otro].x - y) * p.todos[otro].id > 0.5); assert.ok(Math.abs(p.todos[0].x - z) < 0.6);
  }
});

test('un partido guardado sigue con el mismo marcador, saque y energía', () => {
  const p = new Partido({ nivel: 'normal', formato: 'set', demo: true, azar: semilla(21) }); for (let t = 0; t < 200; t += 1 / 30) p.actualizar(1 / 30, []);
  const g = copia({ marcador: { ...p.marcador }, energias: p.todos.map((j) => j.energia), datos: p.datos });
  const q = new Partido({ nivel: 'normal', formato: 'set', marcador: g.marcador, energias: g.energias, datos: g.datos, azar: semilla(22) });
  assert.deepEqual([q.marcador.puntos, q.marcador.juegos, q.marcador.sets], [g.marcador.puntos, g.marcador.juegos, g.marcador.sets]); assert.equal(q.marcador.saca, g.marcador.saca);
  q.todos.forEach((j, i) => assert.ok(Math.abs(j.energia - g.energias[i]) < 1e-9)); assert.deepEqual(copia(q.datos), g.datos);
});

test('un zurdo golpea igual de bien que un diestro', () => {
  const gana = (mano) => { let a = 0, n = 0; for (let s = 1; s <= 4; s++) { const p = new Partido({ nivel: 'normal', formato: 'partido', demo: true, rasgos: [{ mano }, { mano }, {}, {}], azar: semilla(70 + s) }); for (let t = 0; t < 500; t += 1 / 30) for (const e of p.actualizar(1 / 30, [])) if (e.tipo === 'punto') { n++; a += e.gana === 1; } } return [a / n, n]; };
  const [z, nz] = gana(-1), [d] = gana(1); assert.ok(nz > 60); assert.ok(Math.abs(z - d) < 0.2, `zurdos ${z.toFixed(2)}, diestros ${d.toFixed(2)}`);
});

test('uno contra uno: solo juegan dos, sacan y pegan los dos, y se puede guardar y seguir', () => {
  const p = new Partido({ nivel: 'normal', formato: 'set', demo: true, solos: true, azar: semilla(31) }), pega = [0, 0, 0, 0], saca = new Set(), gana = { [1]: 0, [-1]: 0 }; let puntos = 0;
  assert.deepEqual(p.todos.map((j) => !!j.ausente), [false, true, false, true]); assert.deepEqual([p.parejas[1].length, p.parejas[-1].length], [1, 1]);
  for (let t = 0; t < 400; t += 1 / 30) for (const e of p.actualizar(1 / 30, [])) { if (e.tipo === 'golpe') { pega[e.n]++; if (e.clase === 'saque') saca.add(e.n); } if (e.tipo === 'punto') { puntos++; gana[e.gana]++; } }
  assert.ok(puntos >= 14, `${puntos} puntos`); assert.deepEqual([pega[1], pega[3]], [0, 0]); assert.ok(pega[0] > 30 && pega[2] > 30, String(pega)); assert.deepEqual([...saca].sort(), [0, 2]); assert.ok(gana[1] > 3 && gana[-1] > 3, JSON.stringify(gana));
  const g = copia({ marcador: { ...p.marcador }, energias: p.todos.map((j) => j.energia), datos: p.datos }), q = new Partido({ nivel: 'normal', formato: 'set', solos: true, marcador: g.marcador, energias: g.energias, datos: g.datos, azar: semilla(32) });
  assert.deepEqual([q.marcador.puntos, q.marcador.juegos], [g.marcador.puntos, g.marcador.juegos]); assert.ok(q.solos); q.actualizar(1 / 60, [{ x: 0, z: 0 }]);
  const dos = new Partido({ nivel: 'normal', formato: 'rapido', modo: 'contra', solos: true, azar: semilla(8) }); assert.deepEqual(dos.personas, [dos.todos[0], dos.todos[2]]);
});

test('uno contra uno se juega en una pista de 6 m de ancho y dobles sigue en la de 10', () => {
  const { C } = globalThis.Padel, mide = (solos) => {
    const p = new Partido({ nivel: 'normal', formato: 'partido', demo: true, solos, azar: semilla(5) }), r = { ancho: C.MX * 2, puntos: 0, bota: 0, dentro: 0, pared: 0, golpes: 0 };
    for (let t = 0; t < 300; t += 1 / 30) {
      for (const e of p.actualizar(1 / 30, [])) { if (e.tipo === 'suelo' && !e.fuera) r.bota = Math.max(r.bota, Math.abs(e.x)); if (['cristal', 'malla'].includes(e.tipo) && e.eje === 'x') r.pared = Math.max(r.pared, Math.abs(e.x)); if (e.tipo === 'punto') { r.puntos++; r.golpes += e.golpes; } }
      for (const j of p.todos) if (!j.ausente && Math.abs(j.x) < C.MX) r.dentro = Math.max(r.dentro, Math.abs(j.x));
    }
    return r;
  };
  const uno = mide(true), dos = mide(false); assert.equal(uno.ancho, 6); assert.equal(dos.ancho, 10);
  assert.ok(uno.bota <= 3 && uno.bota > 2.3, `bota a ${uno.bota}`); assert.ok(Math.abs(uno.pared - 3) < 0.05, `la pared está a ${uno.pared}`); assert.ok(uno.dentro <= 2.99, `llega a ${uno.dentro}`); assert.ok(dos.bota > 4 && Math.abs(dos.pared - 5) < 0.05);
  assert.ok(uno.puntos > 10 && uno.golpes / uno.puntos > 5, JSON.stringify(uno));
  // Dos partidos a la vez, cada uno en la suya.
  const a = new Partido({ solos: true, demo: true, azar: semilla(1) }), b = new Partido({ demo: true, azar: semilla(2) }); a.actualizar(1 / 60, []); assert.equal(C.MX, 3); b.actualizar(1 / 60, []); assert.equal(C.MX, 5);
});

test('pegarle desde fuera a una bola que está cruzando la puerta no rompe el partido', () => {
  const { C, porLaPuerta, ensanchar } = globalThis.Padel; for (const solos of [true, false]) { ensanchar(solos); for (const d of [0.001, 0.02]) for (let z = -1.3; z < 1.4; z += 0.1) for (const y of [0.4, 1, 1.6]) for (const ax of [-1, 0, 1]) for (const s of [1, -1]) assert.doesNotThrow(() => porLaPuerta({ x: s * (C.MX - d), y, z }, 1, ax, 0.6)); } ensanchar(false);
});

test('la media: se empieza con 60, cada nivel sube uno hasta 85 y el último llega a 99 en todo', () => {
  const y = P.perfil({}); assert.equal(P.mediaDe(y), 60); assert.deepEqual(P.rasgosDe(y), { mano: 1, pot: 1, error: 1, vel: 1, gasto: 1, rem: 1, tino: 1, def: 1, salva: 0 }); // con 60 se juega como siempre
  for (const n of [0, 1, 99]) assert.equal(P.nivelDe(n).nivel, 1); assert.equal(P.nivelDe(100).nivel, 2); let antes = 0;
  for (let e = 0; e < 40000; e += 50) { const { nivel, tiene, pide } = P.nivelDe(e); assert.ok(nivel >= antes && tiene >= 0 && tiene <= pide); antes = nivel; } assert.equal(antes, P.TOPE);
  const exp = (nivel) => { let e = 0; while (P.nivelDe(e).nivel < nivel) e += 10; return e; }; assert.equal(P.gastados(todas(85)), P.puntosDe(exp(26))); assert.equal(P.gastados(todas(99)), P.puntosDe(1e6));
  assert.equal(P.cuesta(84), 1); assert.ok(P.cuesta(85) > 1 && P.cuesta(95) > P.cuesta(90)); assert.equal(P.cuesta(99), Infinity);
  // Donde el progreso no cuenta se juega con el mismo estilo y 60 de media.
  const fuerte = { ...todas(80), potencia: 95, control: 65 }, q = P.igualar(fuerte); assert.ok(Math.abs(CUALIDADES.reduce((n, k) => n + q[k], 0) - 360) < 1e-9); assert.equal(q.potencia - q.control, 30); assert.deepEqual(P.rasgosDe(P.igualar(todas(90))), P.rasgosDe(todas(60)));
  const mejor = P.rasgosDe(todas(90)), peor = P.rasgosDe(y); for (const k of ['pot', 'vel', 'rem', 'salva']) assert.ok(mejor[k] > peor[k], k); for (const k of ['error', 'gasto', 'tino', 'def']) assert.ok(mejor[k] < peor[k] && mejor[k] > 0.3, k);
});

test('la experiencia: más si se gana, si dura más y si el rival es mejor; con amigos, poca, y nunca se pierde', () => {
  const e = (o) => P.experiencia({ gano: true, formato: 'rapido', mia: 70, rival: 70, ...o }); assert.ok(e({}) > e({ gano: false }) && e({ gano: false }) > 0);
  assert.ok(e({ rival: 76 }) > e({}) && e({}) > e({ rival: 62 }) && e({ rival: 40 }) > 0); assert.ok(e({ formato: 'partido' }) > e({ formato: 'set' }) && e({ formato: 'set' }) > e({})); assert.ok(e({ amigos: true }) <= e({}) / 3 && e({ amigos: true, gano: false }) > 0);
  for (const d of [null, 7, 'x', { exp: -5, ganados: 'no' }, { exp: NaN, ganados: [1.5, -1, 'a'] }]) assert.deepEqual(P.carrera(d), { exp: 0, ganados: [0, 0, 0, 0, 0] }); assert.deepEqual(P.carrera({ exp: 300, ganados: [2, 1] }), { exp: 300, ganados: [2, 1, 0, 0, 0] });
});

test('los torneos por categorías: se abren con la media, cada una es más dura y con otras parejas', () => {
  assert.equal(P.abiertas(60), 1); assert.equal(P.abiertas(65), 1); assert.equal(P.abiertas(66), 2); assert.equal(P.abiertas(99), 5); assert.equal(P.abiertas(50), 0);
  const nombres = CATEGORIAS.flatMap((c) => Object.values(c.parejas).flat()); assert.equal(new Set([...nombres, ...PAREJAS.flatMap((q) => q.nombres)]).size, 84);
  for (const c of CATEGORIAS) for (const n of Object.values(c.parejas)) assert.equal(new Set(n.map(P.iniciales)).size, 2, n.join());
  CATEGORIAS.forEach((c, cat) => {
    const t = new Torneo({ nivel: c.nivel, cat, edicion: 2, azar: semilla(cat + 1) }); assert.equal(new Set(t.rondas[0].flatMap((p) => [p.a, p.b])).size, 8);
    for (let r = 0; r < 3; r++) { const q = P.parejaDe(t.rival); assert.ok(t.rival.endsWith('@' + cat) && q.media >= c.rivales - 3 && q.media <= c.rivales + 4); const g = Torneo.de(copia(t)); assert.deepEqual(copia(g), copia(t)); assert.equal(t.anotar(true, [[3, 0]]), r < 2 ? 'sigue' : 'campeon'); }
    if (cat) { const cal = (k) => P.rasgosPareja('muro@' + k, 'normal')[0].cal, a = cal(cat - 1), b = cal(cat); assert.ok(b.vel > a.vel && b.error < a.error && b.reaccion < a.reaccion); }
  });
  const t = copia(new Torneo({ cat: 1, edicion: 2 })); assert.equal(Torneo.de({ ...t, cat: 9 }), null); assert.equal(Torneo.de({ ...t, cat: 2 }), null); assert.equal(Torneo.de({ ...t, cat: undefined }), null); assert.equal(P.parejaDe('muro@9'), undefined);
  for (const [k, n] of [[55, 'facil'], [70, 'normal'], [90, 'dificil']]) { const c = P.calDe(k); for (const q in c) assert.equal(c[q], P.NIVELES[n][q]); }
});

test('un jugador con más media gana más puntos contra los mismos rivales', () => {
  const gana = (n) => { let a = 0, t = 0; for (let s = 1; s <= 3; s++) { const p = new Partido({ nivel: 'normal', formato: 'partido', demo: true, azar: semilla(s), rasgos: [P.rasgosDe(todas(n)), {}, ...P.rasgosPareja('red@2', 'normal')] }); for (let k = 0, q = 0; q < 50 && k < 60000; k++) for (const e of p.actualizar(1 / 60, [])) if (e.tipo === 'punto') { q++; t++; a += e.gana === 1; } } return a / t; };
  const poco = gana(50), mucho = gana(95); assert.ok(mucho > poco + 0.08, `${poco} y ${mucho}`);
});

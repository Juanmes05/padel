// Ejecutar con: node pruebas/pruebas.js
const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['fisica', 'reglas', 'partido', 'gestos']) require(`../js/${f}.js`);
const P = globalThis.Padel;
const { C, alturaRed, paso, volar, resolverTiro, Arbitro, Marcador, Partido, buscarEfecto, tocaCuerpo, rebotarCuerpo } = globalThis.Padel;

// Azar repetible, para que un fallo se pueda reproducir.
function semilla(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const suelo = (x, z) => ({ tipo: 'suelo', x, z, lado: z > 0 ? 1 : -1 });
const toca = (tipo, lado) => ({ tipo, lado });
function pasos(b, s) { const ev = []; for (let t = 0; t < s; t += C.DT) paso(b, C.DT, ev); return ev; }

test('la bola reglamentaria: desde 2,54 m rebota entre 1,30 y 1,45 m', () => {
  const b = { x: 0, y: 2.54, z: 5, vx: 0, vy: 0, vz: 0, ef: 0 };
  let max = 0, boto = false;
  for (let i = 0; i < 600; i++) { const ev = []; paso(b, C.DT, ev); if (boto && ev.length) break; if (ev.length) boto = true; if (boto) max = Math.max(max, b.y); }
  assert.ok(max > 1.3 && max < 1.45, `rebota a ${max.toFixed(2)} m`);
});

test('una bola a 60 m/s no atraviesa cristal ni red', () => {
  const a = { x: 0, y: 1.5, z: 5, vx: 0, vy: 0, vz: 60, ef: 0 };
  assert.equal(pasos(a, 0.2)[0].tipo, 'cristal'); assert.ok(a.z < C.MZ);
  const b = { x: 1, y: 0.5, z: 3, vx: 0, vy: 0, vz: -60, ef: 0 };
  assert.equal(pasos(b, 0.1)[0].tipo, 'red'); assert.ok(b.z > 0);
});

test('por encima de la pared la bola sale; en el lateral central hay malla', () => {
  assert.equal(pasos({ x: 0, y: 4.5, z: 8, vx: 0, vy: 2, vz: 20, ef: 0 }, 0.3)[0].tipo, 'fuera');
  assert.equal(pasos({ x: 4, y: 1.5, z: 2, vx: 20, vy: 1, vz: 0, ef: 0 }, 0.2)[0].tipo, 'malla');
  assert.equal(pasos({ x: 4, y: 1.5, z: 9, vx: 20, vy: 1, vz: 0, ef: 0 }, 0.2)[0].tipo, 'cristal');
});

test('la malla no bota como el cristal: la bola sale más floja, cae más cerca y se tuerce', () => {
  // La misma bola contra el lateral, en la zona de cristal y en la de malla.
  const r = semilla(3), bota = (z, azar) => {
    const b = { x: 3.5, y: 1.1, z, vx: 14, vy: 0.5, vz: 0, ef: 0 }, ev = [];
    let muro = null, vel = 0;
    for (let i = 0; i < 900 && ev.at(-1)?.tipo !== 'suelo'; i++) { paso(b, C.DT, ev, azar); if (!muro && ev.length) { muro = ev[0].tipo; vel = -b.vx; } }
    return { muro, vel, lejos: C.MX - b.x, desvio: b.z - z };
  };
  const cristal = Array.from({ length: 200 }, () => bota(8.6, r)), malla = Array.from({ length: 200 }, () => bota(3, r)), media = (l, k) => l.reduce((s, q) => s + Math.abs(q[k]), 0) / l.length;
  assert.ok(cristal.every((q) => q.muro === 'cristal') && malla.every((q) => q.muro === 'malla'));
  assert.ok(malla.every((q) => q.vel > 0 && q.lejos > 0), 'la malla siempre la devuelve hacia dentro');
  assert.ok(media(malla, 'vel') < media(cristal, 'vel') * 0.55, 'sale más floja'); assert.ok(media(malla, 'lejos') < media(cristal, 'lejos') * 0.6, 'cae más cerca');
  assert.ok(media(cristal, 'desvio') < 0.01, 'el cristal es limpio'); assert.ok(media(malla, 'desvio') > 0.25, 'la malla la tuerce');
  assert.ok(new Set(malla.map((q) => q.lejos.toFixed(2))).size > 40, 'cada bote en la malla es distinto');
});

test('los tiros caen donde se apunta y superan la red', () => {
  const r = semilla(1);
  for (let i = 0; i < 300; i++) {
    const p = { x: r() * 9 - 4.5, y: 0.2 + r() * 2.3, z: 0.8 + r() * 8.7 };
    const o = { x: r() * 9 - 4.5, z: -(1.5 + r() * 8) }, ef = r() * 1.4 - 0.9;
    const v = resolverTiro(p, o, { t: Math.hypot(o.x - p.x, o.z - p.z) / (10 + r() * 15), margen: 0.15, ef });
    const c = volar(p, v, ef);
    assert.ok(Math.hypot(c.x - o.x, c.z - o.z) < 0.1, `se desvía ${Math.hypot(c.x - o.x, c.z - o.z).toFixed(2)} m`);
    assert.ok(c.yRed - alturaRed(c.xRed) >= 0.14, 'no pasa la red');
  }
});

test('reglas en juego', () => {
  const j = () => { const a = new Arbitro().saque(-1, 1); a.golpe(1); return a; };
  let a = j(); assert.equal(a.evento(suelo(1, -5)), null); assert.equal(a.evento(toca('cristal', -1)), null); assert.equal(a.evento(suelo(1, -6)).gana, 1);
  a = j(); assert.equal(a.evento(toca('cristal', -1)).gana, -1);
  a = j(); assert.equal(a.evento(toca('malla', -1)).gana, -1);
  a = j(); assert.equal(a.evento(toca('cristal', 1)), null, 'el cristal propio vale'); assert.equal(a.evento(suelo(0, -3)), null);
  a = j(); assert.equal(a.evento(toca('malla', 1)).gana, -1, 'la malla propia no vale');
  a = j(); a.evento(toca('red', 1)); assert.deepEqual([a.evento(suelo(0, 1)).gana, a.cerrado], [-1, true]);
  a = j(); assert.equal(a.evento(toca('fuera', -1)).gana, -1);
  a = j(); a.evento(toca('entra', -1)); assert.equal(a.evento({ tipo: 'malla', lado: 1, exterior: true }).gana, -1, 'desde fuera, dar en la valla es fallo');
  a = j(); a.evento(suelo(1, -5)); assert.equal(a.evento(suelo(1, 3)).efecto, 'vuelve', 'la bola vuelve sola');
  // Tras salir, el punto sigue vivo hasta el segundo bote o hasta que el rival la devuelve desde fuera.
  const afuera = (x, z) => ({ ...suelo(x, z), fuera: true });
  for (const alto of [3, 4]) { a = j(); a.evento(suelo(1, -5)); assert.equal(a.evento({ tipo: 'fuera', lado: -1, alto }), null); assert.ok(a.puedeGolpear(-1)); assert.equal(a.evento(afuera(8, 2)).efecto, 'por' + alto); }
  a = j(); a.evento(suelo(1, -5)); a.evento({ tipo: 'fuera', lado: -1, alto: 3 }); a.golpe(-1); assert.equal(a.evento(toca('entra', 1)), null); assert.equal(a.evento(suelo(2, 5)), null, 'la devuelve desde fuera');
  a = j(); assert.equal(a.evento(afuera(7, -3)).gana, -1, 'si no entra en la pista es fallo');
});

test('por 4 solo cerca de la red, por 3 desde media pista y traerla desde casi cualquier sitio', () => {
  const sale = (tipo, z, y = 2.9) => !!buscarEfecto({ x: 0.5, y, z }, tipo, tipo === 'por3' ? 1 : 0, 1, 0);
  assert.deepEqual([2.5, 5, 7].map((z) => sale('por4', z)), [true, false, false]);
  assert.deepEqual([2.5, 5, 7.5].map((z) => sale('por3', z)), [true, true, false]);
  assert.deepEqual([2.5, 5, 7.5].map((z) => sale('vuelve', z)), [true, true, true]);
  const [a, b] = [2.5, -2.5].map((z) => buscarEfecto({ x: 0, y: 2.9, z }, 'por4', 0, 1, 0));
  assert.ok(Math.abs(a.z + b.z) < 1e-9 && Math.abs(a.nota - b.nota) < 1e-6, 'los dos lados son iguales');
});

test('en el remate la dirección elige: arriba por 4, a un lado por 3, abajo te la traes', () => {
  // Globo corto del rival a un jugador que espera junto a la red, con los dos rivales lejos de la jugada.
  const remata = (dir) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.3, z: 4.4 }, { t: 1.8, margen: 1.4 });
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 });
    Object.assign(p.yo, { x: 0, z: 3, bloqueado: false }); const lejos = () => p.parejas[-1].forEach((r) => Object.assign(r, { x: -4.5, z: -9.5 })); lejos();
    let golpe = null;
    for (let i = 0; i < 300; i++) for (const e of p.actualizar(1 / 60, { x: 0, z: 0, ...dir, golpe: golpe ? null : 'plano' })) {
      if (e.tipo === 'golpe') { golpe ??= e; lejos(); }
      if (e.tipo === 'punto') return [golpe.clase, golpe.efecto, e.efecto, e.gana];
    }
  };
  assert.deepEqual(remata({ z: -1 }), ['remate', 'por4', 'por4', 1]);
  assert.deepEqual(remata({ x: 1 }), ['remate', 'por3', 'por3', 1]);
  assert.deepEqual(remata({ z: 1 }), ['remate', 'vuelve', 'vuelve', 1]);
  assert.deepEqual(remata({}).slice(0, 2), ['remate', null]);
});

test('reglas del saque', () => {
  const s = () => new Arbitro().saque(1, -1);
  let a = s(); assert.equal(a.puedeGolpear(-1), false); assert.equal(a.evento(suelo(-2, -5)), null); assert.equal(a.puedeGolpear(-1), true);
  assert.equal(a.evento(toca('cristal', -1)), null); assert.equal(a.evento(suelo(-2, -8)).tipo, 'punto');
  a = s(); assert.equal(a.evento(suelo(2, -5)).tipo, 'falta', 'cuadro equivocado');
  a = s(); assert.equal(a.evento(suelo(-2, -7.5)).tipo, 'falta', 'largo');
  a = s(); a.evento(suelo(-2, -5)); assert.equal(a.evento(toca('malla', -1)).tipo, 'falta', 'malla tras el bote');
  a = s(); a.evento(toca('cinta', 0)); assert.equal(a.evento(suelo(-2, -5)).tipo, 'let');
  a = s(); a.evento(toca('cinta', 0)); assert.equal(a.evento(suelo(-2, -8)).tipo, 'falta');
});

test('marcador: punto de oro, set, desempate y partido', () => {
  const juego = (m, q) => { let r; for (let i = 0; i < 4; i++) r = m.punto(q); return r; };
  let m = new Marcador('set');
  for (const q of [1, 1, 1, -1, -1, -1]) assert.equal(m.punto(q), null);
  assert.ok(m.oro); assert.equal(m.punto(-1), 'juego'); assert.deepEqual(m.juegos, [0, 1]); assert.equal(m.saca, -1);

  m = new Marcador('set');
  for (let i = 0; i < 5; i++) { juego(m, 1); juego(m, -1); }
  assert.equal(juego(m, 1), 'juego'); assert.equal(juego(m, -1), 'juego'); assert.ok(m.desempate);
  const saques = [];
  for (let i = 0; i < 6; i++) { saques.push(m.saca); m.punto(i % 2 ? 1 : -1); }
  assert.deepEqual(saques, [1, -1, -1, 1, 1, -1]);
  for (let i = 0; i < 3; i++) assert.equal(m.punto(1), null);
  assert.equal(m.punto(1), 'partido'); assert.deepEqual(m.historial, [[7, 6]]);

  m = new Marcador('partido');
  for (let i = 0; i < 5; i++) juego(m, 1);
  assert.equal(juego(m, 1), 'set');
  for (let i = 0; i < 5; i++) juego(m, 1);
  assert.equal(juego(m, 1), 'partido'); assert.equal(m.ganador, 1);
  m = new Marcador('rapido'); juego(m, 1); juego(m, 1); assert.equal(juego(m, 1), 'partido');
});

test('la puerta deja pasar la bola, y por encima o al lado hay malla', () => {
  const cruza = (y, z) => { const b = { x: 4.6, y, z, vx: 12, vy: 0, vz: 0, ef: 0, fuera: false }, ev = []; for (let i = 0; i < 20; i++) P.paso(b, C.DT, ev); return ev[0]; };
  assert.equal(cruza(1, 0.8).tipo, 'fuera'); assert.ok(cruza(1, 0.8).puerta);
  assert.equal(cruza(2.6, 0.8).tipo, 'malla', 'sobre la puerta'); assert.equal(cruza(1, 2.5).tipo, 'malla', 'pasada la puerta');
  // Desde fuera: por la puerta entra, por encima también, y contra la valla rebota.
  const vuelve = (y, z) => { const b = { x: 5.6, y, z, vx: -12, vy: 0, vz: 0, ef: 0, fuera: true }, ev = []; for (let i = 0; i < 25; i++) P.paso(b, C.DT, ev); return { e: ev[0], b }; };
  assert.equal(vuelve(1, 0.8).e.tipo, 'entra'); assert.equal(vuelve(1, 0.8).b.fuera, false); assert.equal(vuelve(3.6, 4).e.tipo, 'entra');
  const v = vuelve(1, 4); assert.ok(v.e.exterior && v.b.x > 5 && v.b.fuera);
});

test('manteniendo el golpe se sale por la puerta a buscar la bola, se devuelve y se vuelve a entrar', () => {
  for (const lado of [1, -1]) {
    const p = new P.Partido({ nivel: 'normal', puesto: lado > 0 ? 'drive' : 'reves', azar: semilla(7) }), b = { x: lado * 0.5, y: 2.9, z: -3.6 }, e = P.buscarEfecto(b, 'por3', lado, 0.3, -lado * 2), j = p.yo;
    p.sacador = p.todos[2]; p.fase = 'juego'; p.arb.saque(-1, 1); p.arb.golpe(-1); p.pred = null; p.ultimo = { clase: 'remate' };
    Object.assign(p.bola, b, P.resolverTiro(b, { x: e.x, z: e.z }, { t: e.t, margen: -9, ef: 1.3 }), { ef: 1.3, fuera: false });
    Object.assign(j, { x: 0, z: 5, bloqueado: false }); Object.assign(p.todos[2], { x: b.x, z: b.z });
    let golpe = null, entra = false;
    for (let i = 0; i < 260; i++) {
      const x = j.x;
      for (const q of p.actualizar(1 / 60, { x: 0, z: 0, golpe: i > 14 && !golpe ? 'plano' : null })) { if (q.tipo === 'golpe' && q.n === 0) golpe ??= q; if (golpe && q.tipo === 'entra') entra = true; }
      if (Math.abs(x) < 5 !== Math.abs(j.x) < 5) assert.ok(j.z > 0.1 && j.z < 1.4, `cruza el lateral por la puerta, no en z = ${j.z}`);
    }
    assert.ok(golpe?.fuera, 'golpea desde fuera'); assert.ok(entra, 'la bola vuelve a la pista'); assert.ok(Math.abs(j.x) < 5, 'el jugador acaba dentro');
  }
});

// Un rival remata por 3 y la bola sale por `lado`; la persona mantiene el golpe con la dirección `z`. Devuelve lo que pasa y qué opciones vio.
function aBuscarla(lado, tipo, z, azar) {
  // Juega en el lado por el que sale la bola: por el otro iría su pareja.
  const p = new P.Partido({ nivel: 'normal', puesto: lado > 0 ? 'drive' : 'reves', azar: semilla(azar) }), b = { x: lado * 0.5, y: 2.9, z: -3.6 }, e = P.buscarEfecto(b, 'por3', lado, 0.3, -lado * 2), j = p.yo;
  p.sacador = p.todos[2]; p.fase = 'juego'; p.arb.saque(-1, 1); p.arb.golpe(-1); p.pred = null; p.ultimo = { clase: 'remate' };
  Object.assign(p.bola, b, P.resolverTiro(b, { x: e.x, z: e.z }, { t: e.t, margen: -9, ef: 1.3 }), { ef: 1.3, fuera: false });
  Object.assign(j, { x: 0, z: 5, bloqueado: false }); Object.assign(p.todos[2], { x: b.x, z: b.z });
  const r = {};
  for (let i = 0; i < 260 && !r.entra; i++) {
    const v = p.vueltas(), ap = p.apuntado(); if (v && ap && !r.golpe) Object.assign(r, { v, ap });
    for (const q of p.actualizar(1 / 60, { x: 0, z: i > 14 ? z : 0, golpe: i > 14 && !r.golpe ? tipo : null })) { if (q.tipo === 'golpe') r.golpe ??= q; if (r.golpe && (q.tipo === 'entra' || q.exterior)) r.entra ??= q; }
  }
  return r;
}
test('al devolverla desde fuera se elige entre la puerta y por encima de la pared', () => {
  for (const lado of [1, -1]) for (const [tipo, z, via] of [['plano', 0, 'puerta'], ['plano', 1, 'puerta'], ['plano', -1, 'encima'], ['globo', 0, 'encima']]) {
    const caso = `${tipo} ${z} por ${lado}`, veces = Array.from({ length: 20 }, (_, i) => aBuscarla(lado, tipo, z, i + 1)), buenas = veces.filter((q) => q.entra?.tipo === 'entra'), r = buenas[0];
    for (const q of veces) { assert.ok(q.golpe?.fuera && q.golpe.n === 0, caso + ': golpea la persona desde fuera'); assert.equal(q.golpe.via, via, caso); assert.equal(q.v.elegido, via, caso + ': la pantalla avisa de lo que va a pasar'); }
    // Por la puerta se arriesga: alguna da en la valla. Por encima entra siempre o casi.
    assert.ok(buenas.length >= (via === 'puerta' ? 12 : 18), `${caso}: solo entran ${buenas.length} de 20`); assert.ok(buenas.every((q) => q.entra.puerta === (via === 'puerta')), caso);
    assert.equal(r.ap.lado, lado); assert.ok(via === 'puerta' ? r.ap.cruce.y < C.PUERTA_ALTO && Math.abs(r.ap.cruce.z) < C.PUERTA : r.ap.cruce.y > 3, caso + ': el aro está en el hueco por el que entra');
    assert.ok(Math.hypot(r.entra.y - r.ap.cruce.y, r.entra.z - r.ap.cruce.z) < 0.9, caso + ': y la bola pasa cerca del aro');
  }
});

test('por la puerta cabe desde donde se suele golpear fuera, y la bola bota en el otro campo', () => {
  let caben = 0, n = 0;
  for (const id of [1, -1]) for (const s of [1, -1]) for (const x of [5.8, 6.6, 7.6, 8.8]) for (const y of [0.7, 1.2, 1.9]) for (const z of [-2.4, -1.6, -0.8, 0.8, 2.5, 5]) {
    const b = { x: s * x, y, z: id * z }, o = P.porLaPuerta(b, id, 0, 0.5); n++;
    if (!o) continue;
    caben++;
    const ev = pasos({ ...b, ...resolverTiro(b, o, { t: o.t, margen: -9 }), t: 0, ef: 0, fuera: true }, 2.5);
    assert.ok(ev[0].tipo === 'entra' && ev[0].puerta, `desde ${x}, ${y}, ${z}: ${ev[0].tipo}`); assert.ok(ev[1].tipo === 'suelo' && ev[1].lado === -id, 'bota en el campo contrario');
  }
  assert.ok(caben / n > 0.85, `solo cabe en el ${Math.round((100 * caben) / n)} %`);
});

test('en cada gesto la pala llega a la bola justo en el impacto y se mueve sin saltos', () => {
  const G = P.gestos, resta = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const n of G.nombres) {
    const bola = n[0] === 'A' ? [0.25, 2.3, -0.25] : n[0] === 'S' ? P.BOLA_SAQUE : [n[0] === 'R' ? -0.75 : 0.75, 0.9, -0.3], c = G.impacto(n, bola);
    const pala = (t) => { const p = G.pose(n, c, t); return p.mano.map((v, i) => v + p.dir[i] * 0.34); };
    assert.ok(resta(pala(0), bola) < 1e-6, `${n}: la pala no está en la bola`);
    let rapida = 0;
    for (let t = G.inicio(n); t < 0.7; t += 1 / 240) rapida = Math.max(rapida, resta(pala(t), pala(t + 1 / 240)) * 240);
    assert.ok(rapida > 4 && rapida < 36, `${n}: la pala va a ${rapida.toFixed(1)} m/s`);
  }
});

test('dobles: sacan los cuatro por turnos y resta quien juega en ese lado', () => {
  for (const puesto of ['drive', 'reves']) {
    const p = new Partido({ puesto, formato: 'set', azar: semilla(3), demo: true }), orden = [];
    assert.equal(p.yo.px, puesto === 'drive' ? 1 : -1, 'el drive juega a la derecha');
    for (const id of [1, -1]) assert.equal(p.parejas[id][0].px, -p.parejas[id][1].px, 'uno por lado');
    for (let i = 0; i < 60 * 900 && orden.length < 5; i++) for (const e of p.actualizar(1 / 60, {})) if (e.tipo === 'listo') {
      if (orden.at(-1) !== p.sacador.n) orden.push(p.sacador.n);
      assert.equal(p.restador.id, -p.sacador.id); assert.equal(p.restador.px, p.cuadro, 'resta el de ese lado');
      assert.ok(p.sacador.x * p.cuadro < 0, 'el saque va cruzado'); assert.ok(Math.abs(p.companero(p.sacador).z) < 4, 'el compañero espera en la red');
    }
    assert.deepEqual(orden, [0, 2, 1, 3, 0]);
  }
});

test('dobles: en el desempate también rota el saque entre los cuatro', () => {
  const m = new Marcador('set'), quien = () => (m.saca === 1 ? 0 : 2) + m.turnoSaque;
  m.juegos = [6, 6]; m.desempate = true; m.primero = 1;
  const vistos = [quien()];
  for (let i = 0; i < 8; i++) { m.punto(i % 2 ? 1 : -1); vistos.push(quien()); }
  assert.deepEqual(vistos, [0, 2, 2, 1, 1, 3, 3, 0, 0]);
});

test('dobles: solo resta el que toca y cada uno va a las bolas de su lado', () => {
  // Bola de fondo de los rivales a cada lado de la pista, con la pareja esperando atrás.
  const quienVa = (x, saque) => {
    const p = new Partido({ demo: true, azar: semilla(5) }), v = resolverTiro({ x: 0, y: 1, z: -7 }, { x, z: saque ? 5 : 7 }, { t: 1, margen: 0.4 });
    p.fase = 'juego'; if (saque) { p.restador = p.companero(p.yo); p.arb.saque(-1, Math.sign(x)); } else p.arb.golpe(-1);
    Object.assign(p.bola, { x: 0, y: 1, z: -7, ...v, ef: 0, fuera: false });
    for (const j of p.parejas[1]) Object.assign(j, { x: j.px * 2.4, z: 7.4 });
    for (let i = 0; i < 180; i++) for (const e of p.actualizar(1 / 60, {})) if (e.tipo === 'golpe') return e.n;
  };
  assert.equal(quienVa(2.6), 0, 'a la derecha va el drive'); assert.equal(quienVa(-2.6), 1, 'a la izquierda, el de revés');
  assert.equal(quienVa(2.6, true), 1, 'el saque lo devuelve el que resta aunque caiga al lado del otro');
});

test('reglas: si la bola toca a un jugador, pierde el punto su pareja', () => {
  const da = (lado) => ({ tipo: 'cuerpo', lado }), j = () => { const a = new Arbitro().saque(-1, 1); a.golpe(1); return a; };
  assert.equal(j().evento(da(-1)).gana, 1, 'antes de botar'); assert.equal(j().evento(da(1)).gana, -1, 'a su propio compañero');
  let a = j(); a.evento(suelo(1, -5)); assert.equal(a.evento(da(-1)).gana, 1, 'tras el bote');
  const s = () => new Arbitro().saque(1, -1);
  assert.deepEqual([s().evento(da(-1)).tipo, s().evento(da(-1)).gana], ['punto', 1], 'saque directo al que resta');
  assert.equal(s().evento(da(1)).tipo, 'falta', 'saque a su compañero');
  a = s(); a.evento(toca('cinta', 0)); assert.equal(a.evento(da(-1)).tipo, 'let', 'si antes toca la cinta, se repite');
});

test('la bola rebota en el cuerpo, no en el aire de alrededor ni por encima de la cabeza', () => {
  const j = { x: 1, z: -3, vx: 0, vz: 0, id: -1 }, bola = (o) => ({ x: 1, y: 1.1, z: -2.9, vx: 0, vy: 0, vz: -25, ef: 0, ...o });
  const b = bola(), c = tocaCuerpo(b, j); rebotarCuerpo(b, j, c);
  assert.ok(b.vz > 0 && b.vz < 8, `sale despedida a ${b.vz.toFixed(1)} m/s`); assert.equal(tocaCuerpo(b, j), null, 'ya no lo toca');
  assert.equal(tocaCuerpo(bola({ x: 1.4 }), j), null); assert.equal(tocaCuerpo(bola({ y: 1.8 }), j), null); assert.equal(tocaCuerpo(bola({ vz: 25 }), { ...j, z: -3.1 }), null, 'si se aleja no cuenta');
});

test('la persona pierde el punto si la bola le da, y se libra si tiene el golpe preparado', () => {
  // Bola rápida del rival directa al cuerpo de la persona, que espera junto a la red sin tocar las flechas.
  const recibe = (golpe, salva = false) => {
    const p = new Partido({ nivel: 'normal', azar: () => (salva ? 0 : 0.99) }), j = p.yo;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 2, y: 1.3, z: -3, vx: 0, vy: 0, vz: 24, ef: 0 });
    Object.assign(j, { x: 2, z: 3, bloqueado: false, ia: { ...j.ia, reflejo: salva } }); p.va[1] = j;
    for (let i = 0; i < 60; i++) for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe })) { if (e.tipo === 'golpe') return 'golpe'; if (e.tipo === 'punto') return [e.gana, e.motivo].join(); }
  };
  assert.equal(recibe(null), '-1,Bola al cuerpo'); assert.equal(recibe('plano'), 'golpe'); assert.equal(recibe(null, true), 'golpe', 'a veces mete la pala por reflejo');
});

test('la dejada cae junto a la red y, apuntando hacia arriba, se alarga', () => {
  // Bola cómoda desde el fondo, desde la red y alta: dónde bota de media cada golpe, en metros desde la red.
  const cae = (golpe, z, donde, azar) => {
    const [jz, bz, by, t] = { fondo: [7.4, 4.6, 1, 1.1], red: [3.2, 4.4, 1.4, 0.9], alta: [3, 4.4, 1, 1.8] }[donde];
    const p = new Partido({ nivel: 'normal', azar }), v = resolverTiro({ x: 0, y: by, z: -8 }, { x: 2.4, z: bz }, { t, margen: t > 1.5 ? 1.4 : 0.4 });
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: by, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z: jz, bloqueado: false });
    for (let i = 0; i < 240; i++) for (const e of p.actualizar(1 / 60, { x: 0, z, golpe })) if (e.tipo === 'golpe') { const f = volar(p.bola, p.bola, p.bola.ef); return { clase: e.clase, z: -f.z, libra: f.yRed - alturaRed(f.xRed) }; }
  };
  for (const donde of ['fondo', 'red', 'alta']) {
    const r = semilla(5), corta = Array.from({ length: 60 }, () => cae('dejada', 0, donde, r)), larga = Array.from({ length: 30 }, () => cae('dejada', -1, donde, r)), media = (l) => l.reduce((s, q) => s + q.z, 0) / l.length;
    assert.ok(corta.every((q) => q?.clase === 'dejada'), donde + ': sale una dejada'); assert.ok(media(corta) > 1.2 && media(corta) < 2.6, `${donde}: la dejada cae a ${media(corta).toFixed(1)} m de la red`);
    assert.ok(media(larga) > 6 && media(larga) < 8, `${donde}: con W cae a ${media(larga).toFixed(1)} m`);
    const pasan = corta.filter((q) => q.libra > 0.03).length; assert.ok(pasan >= 48, `${donde}: solo pasan la red ${pasan} de 60`);
  }
});

test('el globo cae pronto, pero pasa por encima de los rivales que están en la red', () => {
  const lanza = (seg) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: 4.6 }, { t: 1.1, margen: 0.4 }); let desde = null;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z: 7.4, bloqueado: false });
    for (let i = 0; i < 240; i++) {
      if (desde === null && p.yo.plan && p.yo.plan.t - p.t < 0.7) desde = p.t;
      for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe: desde !== null && p.t - desde < seg ? 'globo' : null })) if (e.tipo === 'golpe') { const b = { ...p.bola }, ev = []; let t = 0, red = 0; for (; !ev.length && t < 4; t += C.DT) { paso(b, C.DT, ev); if (b.z > -3.1) red = b.y; } return { t, red, z: -b.z, que: ev[0].tipo }; }
    }
  };
  for (const g of [lanza(0.05), lanza(1)]) { assert.equal(g.que, 'suelo'); assert.ok(g.t > 1.35 && g.t < 1.95, `tarda ${g.t.toFixed(2)} s`); assert.ok(g.red > 3.2, `pasa a ${g.red.toFixed(1)} m sobre los de la red`); assert.ok(g.z > 7.5 && g.z < 9.5); }
  assert.ok(lanza(1).t > lanza(0.05).t + 0.2, 'mantenido va más alto y tarda más');
});

test('un toque corto pega suave y mantener el botón, fuerte; y cada golpe tiene su velocidad', () => {
  // Bola cómoda al fondo; se pulsa durante `seg` segundos y se mide la salida en km/h.
  const pega = (golpe, seg, globo, antes = 0.7) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), z = globo ? 3 : 7.4, v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: globo ? 4.4 : 4.6 }, { t: globo ? 1.8 : 1.1, margen: globo ? 1.4 : 0.4 });
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z, bloqueado: false });
    let desde = null;
    for (let i = 0; i < 240; i++) {
      const falta = p.yo.plan ? p.yo.plan.t - p.t : 9; if (desde === null && falta < antes) desde = p.t;
      for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe: desde !== null && p.t - desde < seg ? golpe : null })) { if (e.tipo === 'golpe') return e.fuerza * 3.6; if (e.tipo === 'punto') return e.motivo; }
    }
  };
  const suave = pega('plano', 0.05), fuerte = pega('plano', 1), corte = pega('corte', 1), remate = pega('plano', 1, true), flojo = pega('plano', 0.05, true);
  assert.ok(pega('plano', 0.05, false, 1.4) < 70, 'un toque dado pronto no caduca');
  assert.ok(fuerte > suave * 1.6, `plano: ${suave} y ${fuerte} km/h`); assert.ok(corte < 50, `cortado: ${corte} km/h`);
  assert.ok(remate > 130 && remate > flojo * 1.5, `remate: ${flojo} y ${remate} km/h`);
});

test('los cuerpos salen cerrados, con la altura de una persona y cada punto atado a sus huesos', () => {
  require('../js/cuerpo.js');
  for (const o of [{ tipo: 'hombre', gorra: 'gorra' }, { tipo: 'mujer', pelo: 'coleta', gorra: 'cinta' }]) {
    const c = globalThis.Padel.cuerpo.construir({ ...o, escala: 2.4 }), n = c.zona.length; let alto = -9, bajo = 9, reves = 0;
    for (let i = 0; i < n; i++) {
      alto = Math.max(alto, c.pos[i * 3 + 1]); bajo = Math.min(bajo, c.pos[i * 3 + 1]);
      assert.ok(Math.abs(c.peso[i * 4] + c.peso[i * 4 + 1] + c.peso[i * 4 + 2] + c.peso[i * 4 + 3] - 1) < 1e-4);
      assert.ok(Math.abs(Math.hypot(c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2]) - 1) < 1e-3);
    }
    assert.ok(alto - bajo > 1.7 && alto - bajo < 1.95, `mide ${(alto - bajo).toFixed(2)} m`);
    for (let i = 0; i < c.tri.length; i += 3) {
      const [a, b, d] = [c.tri[i] * 3, c.tri[i + 1] * 3, c.tri[i + 2] * 3], p = c.pos, u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[d + k] - p[a + k]);
      if ((u[1] * v[2] - u[2] * v[1]) * c.nor[a] + (u[2] * v[0] - u[0] * v[2]) * c.nor[a + 1] + (u[0] * v[1] - u[1] * v[0]) * c.nor[a + 2] < 0) reves++;
    }
    assert.ok(reves / (c.tri.length / 3) < 0.03, `${reves} caras del revés`);
  }
});

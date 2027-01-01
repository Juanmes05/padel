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

test('por 4 y traerla solo cerca de la red; por 3, desde más lejos', () => {
  const sale = (tipo, z, y = 2.6) => !!buscarEfecto({ x: 0.5, y, z }, tipo, tipo === 'por3' ? 1 : 0, 1, 0);
  assert.deepEqual([2.5, 5, 7].map((z) => sale('por4', z)), [true, false, false]);
  assert.deepEqual([2.5, 5, 7.5, 9].map((z) => sale('por3', z)), [true, true, true, false], 'el por 3, también desde detrás de la línea de saque'); assert.equal(!!buscarEfecto({ x: 0.5, y: 2.4, z: 7.5 }, 'por3', 1, 0.2, 0), false, 'pero desde ahí hay que darle fuerte');
  assert.deepEqual([2.5, 5.5, 7.5].map((z) => sale('vuelve', z)), [true, true, false]); assert.equal(!!buscarEfecto({ x: 0.5, y: 2.6, z: 2.5 }, 'vuelve', 0, 0.6, 0), false, 'y dándole fuerte');
  const [a, b] = [2.5, -2.5].map((z) => buscarEfecto({ x: 0, y: 2.9, z }, 'por4', 0, 1, 0));
  assert.ok(Math.abs(a.z + b.z) < 1e-9 && Math.abs(a.nota - b.nota) < 1e-6, 'los dos lados son iguales');
});

// Un dedo con tino: aprieta `seg` segundos y suelta en el momento justo. `yerro`: lo que se retrasa (o se adelanta, en negativo).
const dedo = (p, seg, yerro = 0) => { let v = 0; return () => { const q = p.tiempo(); if (!v && q && q.falta + yerro <= seg) v = 1; else if (v === 1 && (!q || q.falta + yerro <= 0)) v = 2; return v === 1; }; };

test('en el remate la dirección elige: arriba por 4, a un lado por 3; sin apuntar, te la traes. Con el golpe plano, víbora', () => {
  // Globo corto del rival a un jugador que espera junto a la red, con los dos rivales lejos de la jugada.
  const remata = (dir, boton = 'remate') => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.3, z: 4.4 }, { t: 1.8, margen: 1.4 });
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 });
    Object.assign(p.yo, { x: 0, z: 3, bloqueado: false }); const lejos = () => p.parejas[-1].forEach((r) => Object.assign(r, { x: dir.x < 0 ? 4.5 : -4.5, z: -9.5 })); lejos();
    const aprieta = dedo(p, 9); let golpe = null;
    for (let i = 0; i < 300; i++) for (const e of p.actualizar(1 / 60, { x: 0, z: 0, ...dir, golpe: aprieta() ? boton : null })) {
      if (e.tipo === 'golpe') { golpe ??= e; lejos(); }
      if (e.tipo === 'punto') return [golpe.clase, golpe.efecto, e.efecto, e.gana];
    }
  };
  assert.deepEqual(remata({ z: -1 }), ['remate', 'por4', 'por4', 1]);
  assert.deepEqual(remata({ x: 1 }), ['remate', 'por3', 'por3', 1]);
  assert.deepEqual(remata({ z: 1 }), ['remate', 'vuelve', 'vuelve', 1]);
  assert.deepEqual(remata({}), ['remate', 'vuelve', 'vuelve', 1]); assert.deepEqual(remata({ x: -1 }), ['remate', 'por3', 'por3', 1]); assert.deepEqual(remata({ x: 0.7, z: -0.7 }).slice(0, 2), ['remate', 'por4']); assert.deepEqual(remata({ x: 0.7, z: 0.7 }).slice(0, 2), ['remate', 'por3']);
  for (const dir of [{}, { z: -1 }, { x: 1 }, { z: 1 }]) assert.deepEqual(remata(dir, 'plano').slice(0, 2), ['vibora', null], 'con Espacio no se remata nunca');
});

test('con la B sola se remata siempre: de un toque se queda en el otro campo y, para traérsela, hay que mantener más cuanto más lejos', () => {
  const remata = (z, seg) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.3, z: z + 1.6 }, { t: 1.8, margen: 1.4 }), aprieta = dedo(p, seg);
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 0, z, bloqueado: false });
    for (let i = 0; i < 300; i++) { for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe: aprieta() ? 'remate' : null })) if (e.tipo === 'golpe') return [e.clase, P.trasElBote(p.bola, p.bola, p.bola.ef, 2.8).fin]; }
  };
  // Metros hasta la red de quien remata y si se la trae con un toque, manteniendo un poco y a tope.
  for (const [z, ...trae] of [[2.4, 0, 1, 1], [4, 0, 1, 1], [6, 0, 0, 1], [8.4, 0, 0, 0]]) assert.deepEqual([z > 8 ? 0.3 : 0.05, 0.3, 1].map((seg) => remata(z, seg).join()), trae.map((si) => 'remate,' + (si ? 'vuelve' : '')), `a ${z} m de la red`);
  assert.deepEqual([[3, 0.21], [5, 0.34], [7, 0.55]].map(([z, seg]) => remata(z, seg)[1]), ['vuelve', 'vuelve', 'vuelve'], 'a la persona le cuenta algo más la fuerza para traérsela');
  const t = performance.now(); for (let i = 0; i < 200; i++) buscarEfecto({ x: 0.5, y: 2.5, z: 8 }, 'vuelve', 0, 0.6, [1, -1]); assert.ok(performance.now() - t < 100, 'si no tiene fuerza para volver, no se pierde el tiempo buscándolo');
});

test('el remate por 3 pilla efecto en el cristal del fondo: sale hacia su lado, hacia arriba y con menos fuerza', () => {
  const contra = (gl) => { const b = { x: 2, y: 1.6, z: -9.9, vx: 2, vy: 3, vz: -14, ef: 0.5, gl, fuera: false }, ev = []; while (!ev.length) paso(b, C.DT, ev); assert.equal(ev[0].tipo, 'cristal'); return b; };
  const liso = contra(0), der = contra(1), izq = contra(-1); assert.ok(der.vx > liso.vx + 3 && izq.vx < liso.vx - 3 && der.vy > liso.vy + 1.5 && izq.vy > liso.vy + 1.5); assert.equal(der.gl, 0, 'solo una vez'); assert.ok(der.vz > 0 && der.vz < liso.vz * 0.87 && Math.abs(der.vz - izq.vz) < 1e-9, 'el cristal le quita fuerza');
  assert.equal(buscarEfecto({ x: 0.5, y: 2.6, z: 4 }, 'por3', 1, 1, 0).gl, 1); assert.equal(buscarEfecto({ x: 0.5, y: 2.6, z: 4 }, 'por3', -1, 1, 0).gl, -1); assert.equal(buscarEfecto({ x: 0.5, y: 2.6, z: 2.5 }, 'vuelve', 0, 1, 0).gl, 0);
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

test('cada dos juegos se cambia de lado, sin perder la cuenta al acabar un set', () => {
  const m = new Marcador('partido'), lados = [m.lado], gana = (q) => { for (let i = 0; i < 4; i++) m.punto(q); lados.push(m.lado); };
  for (const q of [1, -1, 1, 1, 1, 1, 1]) gana(q); // 6-1: el set se cierra con siete juegos
  assert.deepEqual(m.sets, [1, 0]); gana(-1); gana(-1); gana(1);
  assert.deepEqual(lados, [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1]);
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
    Object.assign(p.bola, b, P.resolverTiro(b, { x: e.x, z: e.z }, { t: e.t, margen: -9, ef: 1.3 }), { ef: 1.3, gl: e.gl, fuera: false });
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
  Object.assign(p.bola, b, P.resolverTiro(b, { x: e.x, z: e.z }, { t: e.t, margen: -9, ef: 1.3 }), { ef: 1.3, gl: e.gl, fuera: false });
  Object.assign(j, { x: 0, z: 5, bloqueado: false }); Object.assign(p.todos[2], { x: b.x, z: b.z });
  const r = {}, aprieta = dedo(p, 9);
  for (let i = 0; i < 260 && !r.entra; i++) {
    const v = p.vueltas(), ap = p.apuntado(); if (v && ap && !r.golpe) Object.assign(r, { v, ap });
    for (const q of p.actualizar(1 / 60, { x: 0, z: i > 14 ? z : 0, golpe: i > 14 && aprieta() ? tipo : null })) { if (q.tipo === 'golpe') r.golpe ??= q; if (r.golpe && (q.tipo === 'entra' || q.exterior)) r.entra ??= q; }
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
    const pala = (t) => { const p = G.pose(n, c, t); return p.mano.map((v, i) => v + p.dir[i] * G.LARGO); };
    assert.ok(resta(pala(0), bola) < 1e-6, `${n}: la pala no está en la bola`);
    let rapida = 0;
    for (let t = G.inicio(n); t < 0.7; t += 1 / 240) rapida = Math.max(rapida, resta(pala(t), pala(t + 1 / 240)) * 240);
    assert.ok(rapida > 4 && rapida < 36, `${n}: la pala va a ${rapida.toFixed(1)} m/s`);
  }
});

test('el remate se arma con las dos manos arriba, la pala cae por detrás y se acaba según el efecto', () => {
  const G = P.gestos, bola = [0.25, 2.4, -0.25];
  assert.equal(G.elegirGesto('remate', bola), 'A_remate'); assert.equal(G.elegirGesto('remate', bola, 'vuelve'), 'A_traida'); assert.equal(G.elegirGesto('bandeja', bola, 'por3'), 'A_bandeja');
  assert.equal(G.elegirGesto('remate', bola, 'por3'), 'A_liftado'); assert.equal(G.elegirGesto('remate', bola, 'por4'), 'A_por4');
  for (const n of ['A_remate', 'A_liftado']) {
    const c = G.impacto(n, bola), en = (t) => G.pose(n, c, t);
    assert.ok(en(-0.5).mano[1] > 1.55 && en(-0.5).izq[1] > 1.55, 'las dos manos por encima de los hombros');
    assert.ok(en(-0.1).dir[1] < -0.5 && en(-0.1).mano[2] > 0.2, 'la pala cae por detrás de la espalda');
    assert.ok(en(-0.2).giro < -1.3 && en(0.2).giro > en(0).giro, 'se arma de lado y el cuerpo gira hacia la red');
  }
  const x = (n) => G.pose(n, G.impacto(n, bola), 0.25).mano[0];
  assert.ok(x('A_remate') < 0 && x('A_liftado') > 0.3, 'plano acaba cruzado; por 3, en su mismo lado');
});

test('bola alta: con el golpe plano, bandeja o víbora según la fuerza; con el remate, siempre remate si desde ahí sale', () => {
  const pega = (seg, dir = {}, hondo = 5.4, boton = 'plano') => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.3, z: hondo }, { t: 1.8, margen: 1.4 }), dice = [], aprieta = dedo(p, seg); let ya = false; // hasta que aprieta está quieto
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 0, z: hondo - 1.4, bloqueado: false });
    for (let i = 0; i < 300; i++) { p.remates(); const va = aprieta(); ya ||= va;
      for (const e of p.actualizar(1 / 60, { x: 0, z: 0, ...(ya && dir), golpe: va ? boton : null })) if (e.tipo === 'golpe') return { ...e, dice: dice.at(-1), alLado: e.x - p.yo.x };
      dice.push(p.porAlto()?.elegido);
    }
  };
  const b = pega(0.08), b2 = pega(0.28), v = pega(0.4), w = pega(0.7), r = pega(0.7, { x: 1 }, 5.4, 'remate');
  assert.deepEqual([b.clase, b2.clase, v.clase, w.clase, r.clase], ['bandeja', 'bandeja', 'vibora', 'vibora', 'remate']); assert.deepEqual([b.dice, v.dice, w.dice, r.dice], ['bandeja', 'vibora', 'vibora', 'remate'], 'y el letrero lo dice antes');
  assert.ok(b.fuerza < b2.fuerza - 2 && b2.fuerza < v.fuerza - 1 && v.fuerza < w.fuerza - 5 && w.fuerza < r.fuerza && w.fuerza > b.fuerza * 2.2, `${b.fuerza}, ${b2.fuerza}, ${v.fuerza}, ${w.fuerza} y ${r.fuerza} m/s`);
  assert.ok(b.alLado > r.alLado + 0.15 && b.y < r.y, 'la bandeja se pega más a un lado y más baja');
  assert.equal(pega(0.08, { z: -1 }).clase, 'bandeja'); assert.equal(pega(0.7, { x: 1 }).clase, 'vibora', 'apuntar no la convierte en remate');
  const toque = pega(0.08, { x: 1 }, 5.4, 'remate'); assert.deepEqual([toque.clase, toque.efecto, toque.dice], ['remate', 'por3', 'remate'], 'al remate le basta un toque'); assert.ok(toque.fuerza < r.fuerza, 'pero mantenido va más fuerte');
  const libre = pega(0.7, {}, 5.4, 'remate'); assert.deepEqual([libre.clase, libre.efecto], ['remate', 'vuelve'], 'sin apuntar, te la traes');
  const lejos = pega(0.7, { z: -1 }, 7.6, 'remate'); assert.deepEqual([lejos.clase, lejos.efecto, lejos.dice], ['vibora', null, 'vibora'], 'si desde ahí no sale por 4, víbora');
  // Y los que lleva el ordenador, igual: cuando rematan es para sacarla o traérsela.
  const p = new Partido({ nivel: 'normal', formato: 'partido', demo: true, azar: semilla(12) }), n = { remate: 0, vibora: 0, bandeja: 0 };
  for (let t = 0; t < 600; t += 1 / 30) for (const e of p.actualizar(1 / 30, [])) if (e.tipo === 'golpe' && e.clase in n) { n[e.clase]++; assert.ok(e.clase !== 'remate' || e.efecto, 'remate sin efecto'); }
  assert.ok(n.remate > 9 && n.vibora > 9 && n.bandeja > 9, JSON.stringify(n));
});

test('contrapared: hacia atrás y golpe, con la bola botada y de espaldas a la red, vuelve desde el cristal y pasa la red', () => {
  // Globo que le pasa por encima: la bola bota detrás y la persona va hacia atrás a por ella.
  const juega = (dir, z = 4.6, desde = 1.35) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 1.5, z: 6.6 }, { t: 1.6, margen: 1.4 }), j = p.yo; let golpe = null; const tras = [];
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(j, { x: 1.2, z, bloqueado: false }); Object.assign(p.todos[1], { x: -3.5, z: 4 });
    p.parejas[-1].forEach((r) => { Object.assign(r, { x: 4.6 * r.px, z: -0.8 }); r.cal.vel = 0.01; }); // que no la vuelen antes de que bote
    for (let i = 0; i < 400; i++) for (const e of p.actualizar(1 / 60, { x: 0, z: 0, ...(!golpe && i / 60 > desde && { ...dir, corre: true, golpe: 'plano' }) })) {
      if (e.tipo === 'golpe') { if (golpe) return { golpe, tras }; golpe = { ...e, detras: (e.z - j.z) * j.id }; } else if (golpe) { tras.push(e); if (e.tipo === 'suelo' || e.tipo === 'punto') return { golpe, tras }; }
    }
  };
  const c = juega({ z: 1 }); assert.equal(c.golpe.clase, 'contrapared'); assert.ok(c.golpe.detras > 0, 'con la bola entre él y el cristal');
  assert.deepEqual(c.tras.map((e) => e.tipo), ['cristal', 'suelo']); assert.ok(c.tras[0].lado === 1 && c.tras[1].lado === -1 && Math.abs(c.tras[1].z) > 5, 'da en su cristal y bota honda en el otro campo');
  assert.notEqual(juega({ z: 0 }).golpe.clase, 'contrapared', 'sin ir hacia atrás, golpe normal');
  // Desde casi cualquier punto del fondo cabe, y siempre por encima de la red.
  for (const id of [1, -1]) for (const z of [5.6, 7, 8.4]) for (const y of [0.5, 1, 1.6]) for (const f of [0, 1]) {
    const v = P.contraPared({ x: 1, y, z: z * id }, { x: -1.5, z: -7 * id }, 1.95 - 0.55 * f); assert.ok(v, `a ${z} m y ${y} de alto no sale`);
    const b = { x: 1, y, z: z * id, ...v, ef: 0 }, ev = []; while (!ev.some((e) => e.tipo !== 'cristal')) paso(b, C.DT, ev);
    assert.deepEqual(ev.map((e) => e.tipo), ['cristal', 'suelo']); assert.ok(Math.hypot(b.x + 1.5, b.z + 7 * id) < 0.4, 'y cae donde se apunta');
  }
});

test('antes de sacar se bota la bola, y al empezar a cargar vuelve a la mano', () => {
  const p = new Partido({ nivel: 'normal', azar: semilla(3) }), alturas = []; let botes = 0; p.sacador = p.yo;
  for (let i = 0; i < 60 * 4 && p.fase !== 'saque'; i++) p.actualizar(1 / 60, {});
  for (let i = 0; i < 150; i++) { botes += p.actualizar(1 / 60, {}).filter((e) => e.tipo === 'suelo' && e.saque).length; alturas.push(p.bola.y); }
  assert.ok(botes >= 2 && Math.min(...alturas) < 0.1 && Math.max(...alturas) > 0.95, `${botes} botes`);
  for (let i = 0; i < 20; i++) { const y = p.bola.y; p.actualizar(1 / 60, { golpe: 'plano' }); assert.ok(p.bola.y > y - 0.25 && Math.abs(p.bola.y - y) < 0.3, 'sin saltos'); }
  assert.equal(p.fase, 'cargando'); assert.ok(p.bola.y > 0.95);
});

test('con un globo se espera a que la bola baje: casi nadie le pega en lo más alto', () => {
  // La persona contesta a cada bola alta con otro globo o con un remate; los rivales, a su manera. Por encima de 2,35 m hay que saltar.
  const alturas = { globo: [], remate: [], otros: [] };
  for (const [golpe, antes] of [['globo', 0.6], ['remate', 0.95]]) { // el remate, por 3: a un lado
    const azar = semilla(5), otro = () => new P.Partido({ nivel: 'normal', formato: 'partido', azar }); let p = otro();
    for (let i = 0; i < 60 * 1000; i++) {
      const y = p.yo;
      let q = { x: 0, z: 0, corre: false, golpe: null };
      if (p.sacador === y && ['saque', 'cargando'].includes(p.fase)) q.golpe = !y.bloqueado && !(p.fase === 'cargando' && p.carga > 0.62) ? 'plano' : null;
      else if (p.vieneAlHumano(y) && y.plan) {
        const u = y.plan, dx = (u.x - y.x) * y.id, dz = (u.z - y.z) * y.id, d = Math.hypot(dx, dz);
        if (d > 1.2) q = { x: Math.abs(dx) > 0.4 ? Math.sign(dx) : 0, z: Math.abs(dz) > 0.4 ? Math.sign(dz) : 0, corre: d > 2.5, golpe: null };
        if (u.t - p.t < antes) { q.golpe = u.alto ? golpe : 'plano'; if (u.alto && golpe === 'remate') Object.assign(q, { x: 1, z: 0 }); }
      }
      for (const e of p.actualizar(1 / 60, q)) if (e.tipo === 'golpe' && e.y > 1.95) (alturas[e.n ? 'otros' : e.clase] ?? alturas.otros).push(e.y);
      if (p.fase === 'partido') p = otro();
    }
  }
  const media = (l) => l.sort((a, b) => a - b)[l.length >> 1], arriba = (l) => l.filter((h) => h > 2.7).length / l.length;
  for (const [k, l] of Object.entries(alturas)) assert.ok(l.length > 15 && arriba(l) < 0.12, `${k}: ${l.length} bolas altas y ${(100 * arriba(l)).toFixed(0)} % en lo más alto`);
  assert.ok(media(alturas.globo) < 2.4 && media(alturas.remate) < 2.6, `globo a ${media(alturas.globo).toFixed(2)} y remate a ${media(alturas.remate).toFixed(2)}`);
});

test('bajada de pared, bola baja, forzada y contrapared: cuándo toca cada gesto y cómo acaba', () => {
  const G = P.gestos, en = (n, bola, t) => G.pose(n, G.impacto(n, bola), t), alta = [0.7, 1.6, -0.3], baja = [0.8, 0.5, -0.3];
  assert.equal(G.elegirGesto('plano', alta, null, { pared: true }), 'D_bajada'); assert.equal(G.elegirGesto('plano', alta), 'D_plano', 'sin pared, un golpe normal'); assert.equal(G.elegirGesto('plano', [-0.7, 1.6, -0.3], null, { pared: true }), 'R_bajada');
  assert.equal(G.elegirGesto('plano', baja), 'D_baja'); assert.equal(G.elegirGesto('plano', [1.15, 0.9, -0.3]), 'D_forzado', 'casi no llega'); assert.equal(G.elegirGesto('contrapared', [-0.6, 0.8, -0.4]), 'R_contra');
  for (const y of [0.85, 0.79]) assert.equal(G.elegirGesto('plano', [0.7, y, -0.3], null, { antes: 'D_baja' }), 'D_baja', 'por unos centímetros no cambia de idea');
  const arma = en('D_bajada', alta, -0.28), fin = en('D_bajada', alta, 0.23); assert.ok(arma.izq[1] > 1.7 && arma.mano[1] > 1.6 && arma.mano[2] > 0.1, 'el otro brazo señala la bola y la pala espera detrás de la cabeza'); assert.ok(fin.mano[0] < -0.1 && fin.mano[1] < 1 && fin.patada > 0.3, 'acaba en la cadera contraria, con la pierna de atrás levantada');
  const abajo = en('D_baja', baja, -0.05), sube = en('D_baja', baja, 0.24); assert.ok(abajo.baja > 0.25 && abajo.mano[1] < 0.75 && sube.baja < 0.12 && sube.mano[1] > 1.4, 'se agacha a por la bola y se levanta con ella');
  const cruz = en('R_baja', [-0.8, 0.5, -0.4], 0.16); assert.ok(cruz.mano[0] - cruz.izq[0] > 0.7, 'de revés acaba con los brazos abiertos');
  for (const n of G.nombres) { const c = G.impacto(n, [0.6, 1, -0.4]), antes = en(n, [0.6, 1, -0.4], -0.06); if (n !== 'S_saque') assert.ok(Number.isFinite(antes.vuelta) && c.mano.every(Number.isFinite), n); }
});

test('bandeja, víbora y voleas acaban como en los vídeos', () => {
  const G = P.gestos, en = (n, bola, t) => G.pose(n, G.impacto(n, bola), t), alta = [0.55, 2.25, -0.25];
  assert.equal(G.elegirGesto('vibora', alta), 'A_vibora'); assert.equal(G.elegirGesto('bandeja', alta), 'A_bandeja'); assert.equal(G.elegirGesto('vibora', [0.6, 1.8, 0]), 'D_corte', 'si baja demasiado, cortada');
  assert.ok(en('A_vibora', alta, -0.16).dir[1] < 0.5 && en('A_bandeja', alta, -0.16).dir[1] > 0.7, 'en la víbora la pala va tumbada detrás de la cabeza; en la bandeja, de pie');
  const b = en('A_bandeja', alta, 0.34), v = en('A_vibora', alta, 0.25); assert.ok(b.mano[0] < 0 && v.mano[0] < 0 && b.mano[1] > v.mano[1] + 0.2, 'las dos cruzan: la bandeja acaba alta y la víbora baja');
  const d = en('D_volea', [0.8, 1.2, -0.4], -0.1), f = en('D_volea', [0.8, 1.2, -0.4], 0.38), junta = (p) => Math.hypot(...p.mano.map((x, i) => x - p.izq[i]));
  assert.ok(junta(d) > 1 && junta(f) < 0.2, 'de derecha abre los brazos y acaba con las dos manos en la pala');
  const r = en('R_volea', [-0.8, 1.2, -0.4], -0.1), s = en('R_volea', [-0.8, 1.2, -0.4], 0.25); assert.ok(junta(r) < 0.15 && junta(s) > 0.8, 'de revés las lleva juntas y las abre al soltarla');
});

test('saque, globo y dejada acaban como en los vídeos', () => {
  const G = P.gestos, en = (n, bola, t) => G.pose(n, G.impacto(n, bola), t), junta = (p) => Math.hypot(...p.mano.map((x, i) => x - p.izq[i]));
  const s = (t) => en('S_saque', P.BOLA_SAQUE, t); assert.ok(P.BOLA_SAQUE[1] < 0.95, 'se saca por debajo de la cintura');
  assert.ok(s(-0.4).mano[1] > 1.5 && s(-0.4).izq[1] < 1.1 && s(-0.4).izq[2] < -0.5, 'la pala espera arriba y la otra mano señala la bola'); assert.ok(s(-0.05).mano[1] < 1.05 && s(0.32).mano[0] < 0 && s(0.32).dir[2] > 0.3, 'baja por la cadera y acaba colgada del hombro contrario');
  for (const [n, x] of [['D_globo', 0.8], ['R_globo', -0.8]]) {
    const b = [x, 0.9, -0.35], a = en(n, b, -0.1), f = en(n, b, 0.25); assert.equal(G.elegirGesto('globo', b), n);
    assert.ok(a.mano[1] < 0.9 && a.dir[1] < 0 && a.baja > 0.2, n + ': la pala entra por debajo, con las piernas dobladas'); assert.ok(f.mano[1] > 1.5 && f.dir[1] > 0.85 && f.baja < 0.06 && f.mano[0] * x < 0, n + ': acaba en pie y con la pala alta');
  }
  assert.ok(junta(en('D_globo', [0.8, 0.9, -0.35], 0.42)) < 0.15 && junta(en('R_globo', [-0.8, 0.9, -0.35], 0.25)) > 1, 'de derecha junta las manos al acabar; de revés abre los brazos');
  for (const [n, x] of [['D_dejada', 0.8], ['R_dejada', -0.8]]) {
    const b = [x, 1, -0.35], a = en(n, b, -0.15), f = en(n, b, 0.34); assert.equal(G.elegirGesto('dejada', b), n);
    assert.ok(a.dir[1] > 0.85 && a.mano[1] > 1.3 && f.dir[1] < -0.85 && f.mano[1] < 0.95 && junta(f) > 0.6, n + ': espera de pie junto a la cara y acaba colgando, sin acompañar la bola');
  }
});

test('derecha, revés, por 4 y traérsela acaban como en los vídeos', () => {
  const G = P.gestos, en = (n, bola, t) => G.pose(n, G.impacto(n, bola), t), junta = (p) => Math.hypot(...p.mano.map((x, i) => x - p.izq[i]));
  const D = [0.8, 1, -0.35], a = en('D_plano', D, -0.14), f = en('D_plano', D, 0.22); assert.equal(G.elegirGesto('plano', D), 'D_plano');
  assert.ok(a.mano[2] > 0.5 && a.izq[2] < -0.6 && a.giro < -1.3, 'de derecha arma con un brazo atrás y el otro hacia la red'); assert.ok(f.mano[0] < 0 && f.mano[1] > 1.35 && junta(f) < 0.2, 'y acaba delante del hombro contrario, con las dos manos');
  const R = [-0.8, 1, -0.35], b = en('R_plano', R, -0.24), g = en('R_plano', R, 0.16); assert.equal(G.elegirGesto('plano', R), 'R_plano');
  assert.ok(junta(b) < 0.25 && b.giro > 1.2, 'de revés arma de espaldas y con las manos juntas'); assert.ok(junta(g) > 1.4 && g.mano[2] < -0.8 && g.izq[2] > 0.5 && g.arco < -0.3, 'y se abre en cruz, echándose hacia la red');
  const alta = [0, 2.4, -0.1], c = en('A_por4', alta, -0.1), h = en('A_por4', alta, 0.2); assert.ok(c.lado < -0.8 && c.dir[1] < -0.5, 'por 4: la espalda muy doblada y la pala colgando por detrás');
  assert.ok(h.patada > 1.8 && h.mano[0] > 0.3 && h.mano[1] < 1.3, 'por 4: la pierna sale a la altura de la cadera y la pala acaba en su mismo lado');
  const v = [0.25, 2.4, -0.25], k = en('A_traida', v, -0.6), m = en('A_traida', v, 0.28); assert.ok(k.baja > 0.2 && en('A_traida', v, 0).baja < 0.05, 'traérsela: se agacha y pega estirado');
  assert.ok(m.arco < -1 && m.mano[0] < -0.4 && m.mano[1] < 0.7 && m.patada > 1, 'traérsela: se dobla entero y la pala acaba muy abajo, al otro lado');
});

test('el remate que se está preparando se sabe antes de pegar', () => {
  const prepara = (dir, boton = 'remate') => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.6, z: 4.4 }, { t: 1.5, margen: 3 }), j = p.yo; let antes = null;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(j, { x: 0.4, z: 3, bloqueado: false }); Object.assign(p.todos[1], { x: -4, z: 9 });
    for (let i = 0; i < 240; i++) { const ev = p.actualizar(1 / 60, { ...dir, golpe: boton }); for (const e of ev) if (e.tipo === 'golpe') return { antes, efecto: e.efecto || null }; antes = p.intencion(j); }
  };
  for (const [dir, tipo] of [[{ x: 0, z: -1 }, 'por4'], [{ x: 1, z: 0 }, 'por3'], [{ x: 0, z: 1 }, 'vuelve'], [{ x: 0, z: 0 }, 'vuelve']]) { assert.deepEqual(prepara(dir), { antes: tipo, efecto: tipo }); assert.deepEqual(prepara(dir, 'plano'), { antes: null, efecto: null }); }
});

test('mientras se prepara un remate con efecto, el gesto no va y viene', () => {
  for (const [dir, tipo] of [[{ x: 0, z: -1 }, 'por4'], [{ x: 1, z: 0 }, 'por3'], [{ x: 0, z: 1 }, 'vuelve'], [{ x: 0, z: 0 }, 'vuelve']]) {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.6, z: 4.4 }, { t: 1.5, margen: 3 }), j = p.yo; let cambios = 0, antes = null, sale = false;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(j, { x: 0.4, z: 3, bloqueado: false }); Object.assign(p.todos[1], { x: -4, z: 9 });
    for (let i = 0; i < 240; i++) {
      if (p.actualizar(1 / 60, { ...dir, golpe: 'remate' }).some((e) => e.tipo === 'golpe')) break;
      if (j.plan?.bola) { j.plan = { ...j.plan, bola: { ...j.plan.bola, x: j.plan.bola.x + (i % 6 < 3 ? 0.13 : -0.13) } }; } // la previsión baila un poco
      const t = p.intencion(j); if (t !== antes) cambios++; antes = t; sale ||= t === tipo;
    }
    assert.ok(sale && cambios === 1, `${tipo}: cambia ${cambios} veces`);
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
    const p = new Partido({ demo: true, azar: semilla(5) }), v = resolverTiro({ x: 0, y: 1, z: -7 }, { x, z: saque ? 5 : 7 }, { t: saque ? 1.35 : 1, margen: 0.4 }); // un saque tranquilo: tiene que cruzar la pista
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

test('el globo sube y se alarga con la fuerza: un toque se queda corto y, desde según dónde, con todo se va', () => {
  const lanza = (seg, dz = 6.8) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: dz - 2.8 }, { t: 1.1, margen: 0.4 }), aprieta = dedo(p, seg); let marca = null;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z: dz, bloqueado: false });
    for (let i = 0; i < 240; i++) {
      marca = p.apuntado() || marca;
      for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe: aprieta() ? 'globo' : null })) if (e.tipo === 'golpe') { const b = { ...p.bola }, ev = []; let t = 0, red = 0, alto = 0; for (; !ev.length && t < 4; t += C.DT) { paso(b, C.DT, ev); alto = Math.max(alto, b.y); if (b.z > -3.1) red = b.y; } return { t, red, alto, z: -b.z, que: ev[0].tipo, marca }; }
    }
  };
  const toque = lanza(0.05), medio = lanza(0.3), todo = lanza(1), atras = lanza(1, 9);
  assert.equal(toque.que, 'suelo'); assert.ok(toque.t < 1.7 && toque.z > 6.5 && toque.z < 8 && toque.red > 2.5 && toque.red < 3.6, `un toque: ${JSON.stringify(toque)}`);
  assert.equal(medio.que, 'suelo'); assert.ok(medio.z > 8 && medio.z < 9.4 && medio.red > 3.6, `a medias: ${JSON.stringify(medio)}`);
  assert.ok(todo.alto > toque.alto + 3 && todo.alto > 7 && medio.alto > toque.alto + 0.8, `sube a ${toque.alto.toFixed(1)}, ${medio.alto.toFixed(1)} y ${todo.alto.toFixed(1)} m`);
  assert.equal(todo.que, 'cristal', 'con todo desde media pista se va'); assert.ok(todo.marca.larga && !medio.marca.larga, 'y la marca lo avisa');
  assert.equal(atras.que, 'suelo', 'desde el fondo del todo cabe'); assert.equal(lanza(0.3, 4.6).que, 'suelo'); assert.notEqual(lanza(0.6, 4.6).que, 'suelo', 'cuanto más cerca de la red, antes se va');
});

test('un toque corto pega suave y mantener el botón, fuerte; y cada golpe tiene su velocidad', () => {
  // Bola cómoda al fondo; se pulsa durante `seg` segundos y se mide la salida en km/h.
  const pega = (golpe, seg, globo, yerro = 0, dir = { x: 0 }) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), z = globo ? 3 : 7.4, v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: globo ? 4.4 : 4.6 }, { t: globo ? 1.8 : 1.1, margen: globo ? 1.4 : 0.4 });
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z, bloqueado: false });
    const aprieta = dedo(p, seg, yerro);
    for (let i = 0; i < 240; i++) {
      for (const e of p.actualizar(1 / 60, { z: 0, ...dir, golpe: aprieta() ? golpe : null })) { if (e.tipo === 'golpe') return e.fuerza * 3.6; if (e.tipo === 'punto') return e.motivo; }
    }
  };
  const suave = pega('plano', 0.05), fuerte = pega('plano', 1), corte = pega('corte', 1), vibora = pega('plano', 1, true), remate = pega('remate', 1, true, 0, { x: 1 }), flojo = pega('plano', 0.05, true);
  assert.ok(pega('plano', 0.05, false, -0.6) < 70, 'un toque dado pronto no caduca');
  assert.ok(fuerte > suave * 1.6, `plano: ${suave} y ${fuerte} km/h`); assert.ok(corte < 50, `cortado: ${corte} km/h`);
  assert.ok(remate > 115 && remate < 130 && remate > vibora * 1.15 && vibora > flojo * 1.7, `por alto: ${flojo}, ${vibora} y ${remate} km/h`);
});

test('soltar el botón en su momento afina el golpe; pronto o tarde, sale más flojo y se desvía', () => {
  // Bola cómoda al fondo. `yerro`: segundos que se retrasa en soltar; null, no suelta. Mide cómo dice que ha soltado, los km/h y lo que se va del sitio al que apunta, a lo largo de muchos golpes.
  const pega = (yerro, nivel = 'normal') => {
    const r = { como: {}, v: 0, dx: 0 }, N = 60; let n = 0, xs = [];
    for (let s = 1; s <= N; s++) {
      const p = new Partido({ nivel, azar: semilla(s) }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: 4.6 }, { t: 1.1, margen: 0.4 }), aprieta = dedo(p, 0.45, yerro === null ? -9 : yerro); let fin = false, desde = false;
      p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z: 7.4, bloqueado: false });
      for (let i = 0; i < 240 && !fin; i++) { if (yerro === null) { const q = p.tiempo(); desde ||= !!q && q.falta <= 0.45; } const a = yerro === null ? desde : aprieta();
        for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe: a ? 'plano' : null })) if (e.tipo === 'golpe') { fin = true; n++; r.como[e.toque] = (r.como[e.toque] || 0) + 1; r.v += e.fuerza * 3.6; const ev = [], b = { ...p.bola }; while (!ev.length) paso(b, C.DT, ev); xs.push(b.x); } }
    }
    assert.equal(n, N); const m = xs.reduce((a, b) => a + b) / n; return { como: Object.entries(r.como).sort((a, b) => b[1] - a[1])[0][0], v: r.v / n, ancho: Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / n) };
  };
  const justo = pega(0), bien = pega(0.075), pronto = pega(-0.3), tarde = pega(null), cuenta = JSON.stringify({ justo, bien, pronto, tarde });
  assert.deepEqual([justo.como, bien.como, pronto.como, tarde.como], ['justo', 'bien', 'pronto', 'tarde'], cuenta);
  assert.ok(justo.ancho < bien.ancho && bien.ancho < pronto.ancho * 0.8 && justo.ancho * 1.8 < tarde.ancho, cuenta); assert.ok(tarde.v < justo.v && pronto.v < justo.v * 0.95, cuenta); // la tarde ha apretado más rato y aun así va más floja
  // El momento bueno es más ancho en fácil que en difícil, y sin bola en camino no hay nada que soltar.
  assert.equal(pega(0.035, 'facil').como, 'justo'); assert.equal(pega(0.035, 'dificil').como, 'bien'); assert.equal(new Partido({ nivel: 'normal', azar: semilla(1) }).tiempo(), null);
});

test('con los dedos, la palanca solo mueve y apunta el dedo que pega; con teclas, la misma dirección vale para las dos cosas', () => {
  // Bola cómoda al fondo; la palanca empuja a la derecha y el dedo que pega se desliza hacia `mira`. Devuelve dónde bota.
  const pega = (mira, x = 1) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: 4.6 }, { t: 1.1, margen: 0.4 }), aprieta = dedo(p, 0.4);
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.2, z: 7.4, bloqueado: false });
    let ya = false; for (let i = 0; i < 240; i++) { const a = aprieta(); ya ||= a; if (mira && !a && !p.yo.tipo) assert.deepEqual(p.yo.dir, { x: 0, z: 0 }, 'sin golpe no apunta a nada');
      for (const e of p.actualizar(1 / 60, { x: ya ? x : 0, z: 0, golpe: a ? 'plano' : null, ...(mira && { mira }) })) if (e.tipo === 'golpe') { const b = { ...p.bola }, ev = []; while (!ev.length) paso(b, C.DT, ev); return b.x; } }
  };
  assert.ok(pega({ x: -1, z: 0 }) < -1.5); assert.ok(pega({ x: 1, z: 0 }, -1) > 1.5); assert.ok(Math.abs(pega({ x: 0, z: 0 })) < 0.6, 'sin deslizar, al centro'); assert.ok(pega(null) > 1.5, 'con teclas, hacia donde se pulsa');
  // El saque también: se suelta con el dedo deslizado a un lado.
  const saca = (x) => { const p = new Partido({ nivel: 'normal', azar: () => 0.5 }); p.sacador = p.yo; for (let i = 0; i < 900; i++) for (const e of p.actualizar(1 / 60, { x: 0, z: 0, mira: { x, z: 0 }, golpe: p.fase === 'saque' || (p.fase === 'cargando' && p.carga < 0.6) ? 'plano' : null })) if (e.tipo === 'golpe' && e.n === 0) return p.bola.vx; };
  assert.ok(saca(1) > saca(-1) + 1, `${saca(-1)} y ${saca(1)}`);
});

test('con los dedos corre solo: si andando no llega, o al subir a la red; con la bola cerca, anda', () => {
  const pon = (x, z) => { const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: 4.6 }, { t: 1.1, margen: 0.4 }); p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x, z, bloqueado: false }); p.todos[1].x = -4.4; p.actualizar(1 / 60, { x: 0, z: 0 }); return p; };
  const lejos = pon(-1.6, 7.6), cerca = pon(1.9, 7.3); assert.ok(lejos.vieneAlHumano() && cerca.vieneAlHumano());
  assert.ok(lejos.conviene(lejos.yo, { x: 0.6, z: 0 })); assert.ok(!lejos.conviene(lejos.yo, { x: 0, z: 0 }), 'si no empuja, no se mueve'); assert.ok(!lejos.conviene(lejos.yo, { x: -1, z: 0 }), 'ni si va hacia el otro lado'); assert.ok(!cerca.conviene(cerca.yo, { x: 0.6, z: 0 }));
  // Corriendo solo llega a una que andando se le va.
  const juega = (solo) => { const p = pon(-1.6, 7.6), aprieta = dedo(p, 0.3); for (let i = 0; i < 200; i++) { const q = p.yo.plan, e = { x: q ? Math.sign(q.x - p.yo.x) : 0, z: 0, mira: { x: 0, z: 0 }, golpe: aprieta() ? 'plano' : null }; if (solo) e.corre = p.conviene(p.yo, e); for (const k of p.actualizar(1 / 60, e)) if (k.tipo === 'golpe' && k.n === 0) return true; else if (k.tipo === 'punto') return false; } };
  assert.ok(juega(true)); assert.ok(!juega(false));
  // Con la bola en el otro campo, al subir o volver atrás; ya en su sitio, no.
  const p = pon(1.9, 7.3); p.arb.golpe(1); p.pred = null; p.va[1] = null; p.va[-1] = null; const sube = { x: 0, z: -1 }; assert.ok(p.conviene(p.yo, sube)); p.yo.z = 3.2; assert.ok(!p.conviene(p.yo, sube)); assert.ok(p.conviene(p.yo, { x: 0, z: 1 })); assert.ok(!p.conviene(p.yo, { x: 0, z: 0.4 }));
});

test('la víbora lleva efecto de lado: al dar en el cristal se abre hacia donde iba', () => {
  const pega = (x) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 0.3, z: 5.4 }, { t: 1.8, margen: 1.4 }), aprieta = dedo(p, 0.45); let ya = false;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 0, z: 4, bloqueado: false });
    for (let i = 0; i < 300; i++) { const a = aprieta(); ya ||= a; for (const e of p.actualizar(1 / 60, { x: ya ? x : 0, z: 0, golpe: a ? 'plano' : null })) if (e.tipo === 'golpe') { assert.equal(e.clase, 'vibora');
      const tras = (gl) => { const b = { ...p.bola, gl }, ev = []; while (!ev.some((q) => q.tipo === 'cristal') && ev.length < 5) paso(b, C.DT, ev); return b; }; return { gl: p.bola.gl, con: tras(p.bola.gl), sin: tras(0) }; } }
  };
  for (const lado of [1, -1]) { const { gl, con, sin } = pega(lado); assert.ok(gl * lado > 0.3 && gl * lado < 0.8, `efecto ${gl}`); assert.ok((con.vx - sin.vx) * lado > 0.8, `se abre ${con.vx - sin.vx} m/s`); assert.ok(con.vy > sin.vy); }
  assert.ok(Math.abs(pega(0).gl) > 0.3, 'también por el centro');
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

test('un remate por 3 a tope sigue siendo bueno, pero los rivales salen por la puerta y devuelven algunos', () => {
  // Globos altos a quien está en la red, que remata por 3 con toda su fuerza, y los dos rivales atrás, cada uno en su lado.
  const cuenta = (nivel) => {
    const c = { n: 0, salen: 0, vuelven: 0, directos: 0 };
    for (let s = 0; s < 160; s++) {
      const r = semilla(s * 7 + 3), p = new Partido({ nivel, azar: r }), lado = s % 2 ? 1 : -1, x0 = (r() * 2 - 1) * 2.4, z0 = 2.6 + 3.4 * r(), v = resolverTiro({ x: lado, y: 1, z: -8 }, { x: x0, z: z0 + 1.3 }, { t: 1.8, margen: 1.4 });
      p.fase = 'juego'; p.arb.saque(-1, 1); p.arb.golpe(-1); p.sacador = p.todos[2]; Object.assign(p.bola, { x: lado, y: 1, z: -8, ...v }); [[x0, z0], [-x0, 3.5], [2.3, -7.3], [-2.3, -7.3]].forEach(([x, z], i) => Object.assign(p.todos[i], { x, z, bloqueado: false }));
      const aprieta = dedo(p, 0.65); let g = null, sale = false, dev = null, fin = null, da = false;
      for (let i = 0; i < 700 && !fin && !dev; i++) { da = !g && (da || (!!p.yo.plan && p.yo.plan.t - p.t < 0.75)); for (const e of p.actualizar(1 / 60, { x: da ? (s % 4 < 2 ? 1 : -1) : 0, z: 0, corre: true, golpe: aprieta() ? 'remate' : null })) { if (e.tipo === 'golpe') { if (!g && e.quien === 1) g = e; else if (g && e.quien === -1) dev ??= e; } else if (e.tipo === 'fuera' && g && !dev) sale = true; else if (e.tipo === 'punto') fin = e; } }
      if (g?.efecto !== 'por3') continue; c.n++; if (sale) { c.salen++; if (dev?.fuera) c.vuelven++; } if (fin?.gana === 1) c.directos++;
    }
    return c;
  };
  // Va con menos fuerza a propósito: si están esperándola atrás, la salvan más de la mitad de las veces. Los difíciles, más.
  for (const [nivel, gana] of [['normal', 0.12], ['dificil', 0.06]]) { const c = cuenta(nivel), q = nivel + ' ' + JSON.stringify(c); assert.ok(c.n > 120 && c.salen > c.n * 0.2, q); assert.ok(c.vuelven / c.salen > 0.3 && c.vuelven / c.salen < 0.8, q); assert.ok(c.directos > c.n * gana, q); }
});

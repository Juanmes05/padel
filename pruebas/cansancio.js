// Andar, correr y energía de los jugadores. Ejecutar con: node pruebas/cansancio.js
const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['fisica', 'reglas', 'partido']) require(`../js/${f}.js`);
const { resolverTiro, volar, Partido } = globalThis.Padel;

// Azar repetible, para que un fallo se pueda reproducir.
function semilla(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

test('con Shift se corre y sin él se anda; cansado, se corre menos pero se anda igual', () => {
  // Va de lado a lado del fondo sin que la bola sea cosa suya: velocidad punta y energía que gasta.
  const mueve = (corre, energia = 1) => {
    const p = new Partido({ nivel: 'normal', azar: semilla(2), energias: [energia, 1, 1, 1] }), j = p.yo; p.fase = 'fin'; p.pausa = 99; Object.assign(j, { x: -4, z: 8 });
    let punta = 0; for (let i = 0; i < 80; i++) { p.actualizar(1 / 60, { x: 1, z: 0, corre, golpe: null }); punta = Math.max(punta, Math.hypot(j.vx, j.vz)); if (j.x > 4) break; }
    return { punta, gasta: (energia - j.energia) / (j.x + 4) };
  };
  const anda = mueve(false), corre = mueve(true), cansado = mueve(true, 0.3);
  assert.ok(anda.punta > 2.3 && anda.punta < 3.1, `anda a ${anda.punta} m/s`); assert.ok(corre.punta > anda.punta * 1.8, `corre a ${corre.punta} m/s`);
  assert.ok(cansado.punta < corre.punta * 0.88, `cansado corre a ${cansado.punta} m/s`); assert.ok(Math.abs(mueve(false, 0.3).punta - anda.punta) < 0.01);
  assert.ok(corre.gasta > anda.gasta * 3, `por metro, correr gasta ${(corre.gasta / anda.gasta).toFixed(1)} veces más`);
});

test('a una bola lejana solo se llega corriendo, y el juego lo avisa', () => {
  const intenta = (corre) => {
    const p = new Partido({ nivel: 'normal', azar: () => 0.5 }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 3.6, z: 5 }, { t: 1, margen: 0.3 }), j = p.yo; let aviso = false;
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(j, { x: -1.6, z: 5.5, bloqueado: false }); Object.assign(p.todos[1], { x: -4, z: 9 });
    for (let i = 0; i < 240; i++) {
      const d = Math.hypot((j.plan?.x ?? 9) - j.x, (j.plan?.z ?? 9) - j.z); aviso ||= !!j.plan?.corriendo;
      for (const e of p.actualizar(1 / 60, { x: d > 2 ? 1 : 0, z: 0, corre, golpe: d > 2 ? null : 'plano' })) { if (e.tipo === 'golpe') return { golpea: e.n === 0, aviso }; if (e.tipo === 'punto') return { golpea: false, aviso }; }
    }
  };
  const anda = intenta(false), corre = intenta(true);
  assert.ok(corre.golpea && !corre.aviso, 'corriendo llega y no hace falta avisar'); assert.ok(!anda.golpea && anda.aviso, 'andando no llega y sale el aviso');
});

test('la energía de los cuatro empieza al 100 %, solo baja y dura hasta el final en cualquier formato', () => {
  for (const [formato, n] of [['rapido', 3], ['set', 1], ['partido', 1]]) {
    let suma = 0; // aquí juegan cuatro del ordenador, con puntos más largos: con una persona acaban más frescos
    for (let k = 0; k < n; k++) {
      const p = new Partido({ nivel: 'normal', formato, demo: true, azar: semilla(40 + k) }), antes = [1, 1, 1, 1]; assert.deepEqual(p.todos.map((j) => j.energia), antes);
      for (let i = 0; i < 60 * 9000 && p.fase !== 'partido'; i++) { p.actualizar(1 / 60, {}); p.todos.forEach((j, q) => { assert.ok(j.energia <= antes[q], 'nunca sube'); antes[q] = j.energia; }); }
      assert.equal(p.fase, 'partido'); for (const e of antes) { assert.ok(e > 0.1 && e < 0.85, `${formato}: alguno acaba al ${Math.round(e * 100)} %`); suma += e / (4 * n); }
    }
    assert.ok(suma > 0.15 && suma < 0.7, `${formato}: acaban de media al ${Math.round(suma * 100)} %`);
  }
});

test('cansado se falla más y se pega más flojo', () => {
  const pega = (energia, azar) => {
    const p = new Partido({ nivel: 'normal', azar, energias: [energia, 1, 1, 1] }), v = resolverTiro({ x: 0, y: 1, z: -8 }, { x: 2.4, z: 4.6 }, { t: 1.1, margen: 0.4 });
    p.fase = 'juego'; p.arb.golpe(-1); Object.assign(p.bola, { x: 0, y: 1, z: -8, ...v, ef: 0 }); Object.assign(p.yo, { x: 1.8, z: 7.4, bloqueado: false });
    for (let i = 0; i < 240; i++) for (const e of p.actualizar(1 / 60, { x: 0, z: 0, golpe: 'plano' })) if (e.tipo === 'golpe') return { x: volar(p.bola, p.bola, p.bola.ef).x, v: e.fuerza };
  };
  const mide = (energia) => { const r = semilla(9), l = Array.from({ length: 150 }, () => pega(energia, r)); return { desvio: l.reduce((s, q) => s + Math.abs(q.x), 0) / 150, v: l.reduce((s, q) => s + q.v, 0) / 150 }; };
  const fresco = mide(1), cansado = mide(0.2); assert.ok(cansado.desvio > fresco.desvio * 1.25, `se desvía ${fresco.desvio.toFixed(2)} y ${cansado.desvio.toFixed(2)} m`); assert.ok(cansado.v < fresco.v * 0.95, `${fresco.v} y ${cansado.v} m/s`);
});

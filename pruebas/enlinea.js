// Partidos en línea: una sala de verdad, con los mensajes tardando y perdiéndose como en internet. Ejecutar con: node pruebas/enlinea.js
const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['fisica', 'reglas', 'partido', 'carrera', 'torneo', 'espejo', 'sala']) require(`../js/${f}.js`);
const P = globalThis.Padel;
const { Sala, Espejo } = P;
function semilla(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cerca = (a, b, d, que) => assert.ok(Math.abs(a - b) <= d, `${que}: ${a} y ${b}`);

// Quien juega: va a por la bola que le toca, la prepara con tiempo y apunta a un lado. Al sacar, suelta en la zona verde.
function jugador(r) {
  let lado = 0, n = -1;
  return (p) => {
    const j = p.yo; if (p.golpes !== n) { n = p.golpes; lado = r() * 1.6 - 0.8; }
    if (p.sacador === j && ['saque', 'cargando'].includes(p.fase)) return { x: lado, z: 0, corre: false, golpe: !j.bloqueado && !(p.fase === 'cargando' && p.carga > 0.62) ? 'plano' : null };
    if (!p.vieneAlHumano(j)) return { x: 0, z: 0, corre: false, golpe: null };
    const q = j.plan, dx = q ? (q.x - j.x) * j.id : 0, dz = q ? (q.z - j.z) * j.id : 0, lejos = Math.hypot(dx, dz) > 2.3;
    return lejos ? { x: Math.sign(dx), z: Math.sign(dz), corre: true, golpe: null } : { x: lado, z: -0.3, corre: !!q?.corriendo, golpe: q && q.t - p.t < 1.1 ? 'plano' : null };
  };
}

// Monta una sala con `n` personas de fuera. ida: segundos que tarda cada mensaje; baile: lo que puede variar; pierde: parte de los rápidos que no llega.
function montar({ n = 1, asientos = [], ida = 0.04, baile = 0.02, pierde = 0.03, sem = 1, formato = 'rapido', nivel = 'normal', perfiles = [] }) {
  const r = semilla(sem), t = { ahora: 0 }, cola = [], salas = {}, eventos = {}, avisos = [], reloj = () => t.ahora; let orden = 0;
  const mandar = (de, a, m, rapido) => {
    if (rapido && r() < pierde) return; const s = JSON.stringify(m), llega = t.ahora + ida + baile * r(), clave = de + a;
    const cuando = rapido ? llega : (mandar[clave] = Math.max(mandar[clave] || 0, llega)); cola.push({ en: cuando, o: orden++, a, de, s, rapido });
  };
  const canal = (yo) => ({ enviar: (id, m) => mandar(yo, id, m, false), rapido: (id, s) => mandar(yo, id, JSON.parse(s), true), echar() {}, cerrar() {} });
  const al = (yo) => ({ cambia() {}, empieza(p) { salas[yo].juego = p; }, equipos(x) { avisos.push([yo, x]); }, pausa(q) { avisos.push([yo, 'pausa', q]); }, sigue() { avisos.push([yo, 'sigue']); }, repite() {}, vuelve() { avisos.push([yo, 'vuelve']); }, fuera(m) { avisos.push([yo, 'fuera', m]); } });
  salas.casa = new Sala({ canal: canal('casa'), casa: true, perfil: P.perfil({ nombre: 'Ana', ...perfiles[0] }), al: al('casa'), reloj, formato, nivel }); eventos.casa = [];
  const pasar = (dt) => {
    t.ahora += dt; cola.sort((a, b) => a.en - b.en || a.o - b.o);
    while (cola.length && cola[0].en <= t.ahora) { const m = cola.shift(), s = salas[m.a]; if (s) (m.rapido ? s.rapido(m.de, JSON.parse(m.s)) : s.mensaje(m.de, JSON.parse(m.s))); }
  };
  const llega = (id, i) => { salas[id] = new Sala({ canal: canal(id), casa: false, perfil: P.perfil({ nombre: id, ...perfiles[i] }), al: al(id), reloj }); eventos[id] = []; salas[id].entra('casa'); };
  for (let i = 1; i <= n; i++) { llega('p' + i, i); for (let k = 0; k < 20; k++) pasar(0.02); }
  asientos.forEach((a, i) => { salas[i ? 'p' + i : 'casa'].sentarse(a); for (let k = 0; k < 10; k++) pasar(0.02); });
  const m = { t, salas, eventos, avisos, pasar, llega, fps: 60, cada: null, juegan: {} };
  m.empezar = () => { salas.casa.juego = salas.casa.empezar(); salas.casa.juego.azar = r; for (let k = 0; k < 10; k++) pasar(0.02); for (const id in salas) m.juegan[id] = jugador(semilla(sem + id.length + id.charCodeAt(1))); };
  m.jugar = (s, para = () => false) => {
    for (let q = 0; q < s; q += 1 / m.fps) {
      pasar(1 / m.fps);
      for (const id in salas) {
        const sala = salas[id], p = sala.juego; if (!p) continue; const e = m.juegan[id](p);
        if (id === 'casa') { sala.atender(); const ev = p.actualizar(1 / m.fps, e); sala.difundir(ev); eventos.casa.push(...ev); }
        else { sala.mandar(e); eventos[id].push(...p.actualizar(1 / m.fps, e)); }
      }
      m.cada?.(); if (para()) return true;
    }
    return false;
  };
  return m;
}

test('cada uno se ve abajo, con su pareja al lado y el marcador del derecho', () => {
  const m = montar({ n: 3, asientos: [1], ida: 0.03, baile: 0, pierde: 0 }); const { casa } = m.salas; // quien crea la sala se cambia al revés: el primero pasa al drive
  assert.deepEqual(casa.gente.map((g) => g.asiento), [1, 0, 2, 3]); m.empezar(); m.jugar(1);
  const real = casa.juego; assert.equal(real.yo.puesto, 'reves'); assert.deepEqual(real.todos.map((j) => j.humano), [true, true, true, true]);
  for (const [id, n, s] of [['p1', 1, 1], ['p2', 2, -1], ['p3', 3, -1]]) {
    const p = m.salas[id].juego, suyo = real.todos[n]; assert.ok(p instanceof Espejo); assert.equal(p.yo.id, 1); assert.equal(p.yo.puesto, suyo.puesto);
    cerca(p.yo.x, suyo.x * s, 0.3, id + ' x'); cerca(p.yo.z, suyo.z * s, 0.3, id + ' z'); assert.ok(p.yo.z > 0); assert.ok(p.todos[1].z > 0 && p.todos[2].z < 0 && p.todos[3].z < 0);
    assert.equal(p.sacador.n, p.orden.indexOf(real.sacador.n)); assert.equal(m.salas[id].equipo()[0].nombre, id);
  }
  real.marcador.puntos = [3, 1]; real.marcador.juegos = [2, 0]; real.emitir('listo', { saca: 1 }); casa.difundir(real.actualizar(1 / 240, [])); m.jugar(0.4);
  assert.deepEqual(m.salas.p1.juego.marcador.puntos, [3, 1]); assert.deepEqual(m.salas.p2.juego.marcador.puntos, [1, 3]); assert.deepEqual(m.salas.p3.juego.marcador.juegos, [0, 2]);
});

for (const [que, red] of [['buena', { ida: 0.02, baile: 0.01, pierde: 0.01 }], ['mala', { ida: 0.09, baile: 0.05, pierde: 0.08 }]]) {
  test(`un partido entero con una conexión ${que}: todos ven lo mismo y cada uno puede sacar, pegar y ganar puntos`, () => {
    const m = montar({ n: 3, sem: 4, ...red }); m.empezar(); const saltos = { yo: 0, bola: 0, n: 0 }, antes = {};
    m.cada = () => { for (const id of ['p1', 'p2', 'p3']) { const p = m.salas[id].juego, a = antes[id]; if (a) { saltos.n++; if (Math.hypot(p.yo.x - a.x, p.yo.z - a.z) > 0.3) saltos.yo++; if (Math.hypot(p.bola.x - a.bx, p.bola.y - a.by, p.bola.z - a.bz) > 1.6) saltos.bola++; } antes[id] = { x: p.yo.x, z: p.yo.z, bx: p.bola.x, by: p.bola.y, bz: p.bola.z }; } };
    const real = m.salas.casa.juego; assert.ok(m.jugar(900, () => real.fase === 'partido'), 'el partido no se acaba'); m.jugar(1);
    const de = (id, tipo) => m.eventos[id].filter((e) => e.tipo === tipo);
    for (const [id, n, s] of [['p1', 1, 1], ['p2', 2, -1], ['p3', 3, -1]]) {
      assert.equal(de(id, 'golpe').length, de('casa', 'golpe').length); assert.deepEqual(de(id, 'punto').map((e) => e.gana * s), de('casa', 'punto').map((e) => e.gana)); assert.equal(de(id, 'final')[0].gana * s, real.marcador.ganador);
      const golpes = de(id, 'golpe').filter((e) => e.n === 0), saca = (l) => l.filter((e) => e.clase === 'saque').length; assert.ok(golpes.length > 5, id + ' casi no pega');
      assert.equal(saca(golpes), saca(de('casa', 'golpe').filter((e) => e.n === n))); assert.ok(de('casa', 'falta').length < de('casa', 'punto').length, 'demasiadas faltas');
    }
    assert.ok(saltos.yo / saltos.n < 0.002, `mi jugador da tirones: ${saltos.yo} de ${saltos.n}`); assert.ok(saltos.bola / saltos.n < 0.01, `la bola da tirones: ${saltos.bola} de ${saltos.n}`);
    if (process.env.VER) console.log(que, 'puntos', de('casa', 'punto').length, 'golpes', de('casa', 'golpe').length, 'saltos', JSON.stringify(saltos), 'retraso', m.salas.p2.juego.retraso.toFixed(3));
  });
}

test('en la foto del partido va qué remate prepara cada uno', () => {
  const p = new P.Partido({ nivel: 'normal', azar: semilla(3) }); p.intencion = (j) => [null, 'por3', 'por4', 'vuelve'][j.n]; p.todos[3].tipo = 'corte';
  const e = new Espejo({ orden: [1, 0, 3, 2], s: -1, reloj: () => 0, nivel: 'normal', azar: semilla(3) }); for (let i = 0; i < 3; i++) { p.t = 1 + i / 40; e.recibir(JSON.parse(JSON.stringify(P.fotografiar(p)))); }
  e.actualizar(1 / 60, { x: 0, z: 0 }); assert.deepEqual(e.todos.slice(1).map((j) => e.intencion(j)), [null, 'vuelve', 'por4']);
  assert.equal(e.todos[2].tipo, 'corte', 'también se ve preparar una bandeja o una víbora');
});

test('el saque de quien juega lejos sale con la fuerza con la que lo soltó', () => {
  const m = montar({ n: 1, asientos: [0, 2], ida: 0.12, baile: 0.04, pierde: 0.05 }); m.empezar(); const real = m.salas.casa.juego; real.marcador.saca = -1; real.fase = 'fin'; real.pausa = 0; m.jugar(5, () => real.fase === 'saque'); m.jugar(0.4);
  const p = m.salas.p1.juego; assert.equal(p.sacador, p.yo); let suelta = 0; const a = p.alSoltar; p.alSoltar = (q) => { suelta = q.carga; a(q); };
  m.jugar(4, () => real.fase === 'juego'); assert.ok(suelta > 0.55 && suelta < 0.75, String(suelta)); cerca(real.carga, suelta, 0.002, 'carga');
});

test('soltar el botón en su momento vale igual para quien juega lejos, aunque los mensajes tarden', () => {
  for (const red of [{ ida: 0.02, baile: 0.01, pierde: 0.01 }, { ida: 0.09, baile: 0.05, pierde: 0.08 }]) {
    // Los dos sueltan cuando el aro que ven llega a su sitio. En su pantalla, a quien juega lejos se le cierra antes: lo que tarda en llegar.
    const m = montar({ n: 1, asientos: [0, 2], sem: 6, ...red }); m.empezar();
    for (const id of ['casa', 'p1']) { const f = m.juegan[id]; let suelto = -1; m.juegan[id] = (p) => { const e = f(p), q = p.tiempo(); if (e.golpe && q && p.fase === 'juego') { if (suelto !== p.golpes && q.falta <= 0) suelto = p.golpes; if (suelto === p.golpes || q.falta > 0.5) e.golpe = null; } return e; }; }
    m.jugar(150); const c = { casa: {}, p1: {} }; for (const e of m.eventos.casa) if (e.tipo === 'golpe' && e.toque) { const o = c[e.n === 0 ? 'casa' : 'p1']; o[e.toque] = (o[e.toque] || 0) + 1; }
    for (const id in c) { const n = Object.values(c[id]).reduce((a, b) => a + b, 0), q = JSON.stringify(c); assert.ok(n > 12, q); assert.ok(((c[id].justo || 0) + (c[id].bien || 0)) / n > 0.75, q); assert.ok((c[id].justo || 0) / n > 0.4, q); }
    if (process.env.VER) console.log(JSON.stringify(c), m.salas.p1.juego.adelanto.toFixed(3));
  }
});

test('quien juega lejos con los dedos apunta con el que pega, y la palanca no desvía el golpe ni el saque', () => {
  const m = montar({ n: 1, asientos: [0, 2], ida: 0.06, baile: 0.03, pierde: 0.05, sem: 9 }); m.empezar(); const f = m.juegan.p1, lado = []; let n = 0;
  // Apunta siempre a su izquierda con el dedo que pega, mientras la palanca va a la derecha.
  m.juegan.p1 = (p) => { const e = f(p), q = p.tiempo(); if (e.golpe && q && p.fase === 'juego' && (q.falta <= 0 || q.falta > 0.5)) e.golpe = null; return { ...e, ...(e.golpe && { x: 0.8 }), mira: { x: -1, z: 0 } }; };
  m.cada = () => { const l = m.eventos.casa; for (; n < l.length; n++) if (l[n].tipo === 'golpe' && l[n].n === 2 && ['plano', 'volea'].includes(l[n].clase)) lado.push(m.salas.casa.juego.prediccion().bote?.x ?? 0); };
  m.jugar(150); assert.ok(lado.length > 8, String(lado.length)); assert.ok(lado.filter((x) => x > 1).length >= lado.length * 0.85, lado.map((x) => x.toFixed(1)).join()); // dónde botan; visto desde la otra mitad, su izquierda es x > 0
});

test('si alguien se va sigue el ordenador, y puede volver a su puesto', () => {
  const m = montar({ n: 1, asientos: [0, 2] }); m.empezar(); m.jugar(6); const { casa } = m.salas, real = casa.juego;
  casa.sale('p1'); delete m.salas.p1; assert.equal(real.todos[2].humano, false); assert.match(m.avisos.at(-1)[1], /p1 se ha ido/);
  const n = m.eventos.casa.length; assert.ok(m.jugar(60, () => m.eventos.casa.slice(n).some((e) => e.tipo === 'golpe' && e.n === 2)), 'el ordenador no juega por él');
  m.juegan.p2 = jugador(semilla(3)); m.llega('p2', 1); m.jugar(1); assert.ok(casa.en(1)); assert.equal(real.todos[1].humano, true); m.jugar(3); assert.equal(m.salas.p2.juego.yo.id, 1); cerca(m.salas.p2.juego.yo.x, real.todos[1].x, 0.6, 'x');
});

test('la sala: cuatro como mucho, sin puestos repetidos, y no se cuela cualquier cosa', () => {
  const m = montar({ n: 3 }), { casa } = m.salas; m.llega('p4', 0); for (let i = 0; i < 20; i++) m.pasar(0.02); assert.deepEqual(m.avisos.at(-1), ['p4', 'fuera', 'llena']); assert.equal(casa.gente.length, 4);
  m.salas.p1.sentarse(0); for (let i = 0; i < 20; i++) m.pasar(0.02); assert.equal(casa.en(0).id, 'casa'); assert.equal(new Set(casa.gente.map((g) => g.asiento)).size, 4);
  casa.mensaje('p1', { k: 'perfil', perfil: { nombre: '<img src=x onerror=alert(1)>', camiseta: 'url(x)', potencia: 500, control: 99.5, remate: 'x', defensa: 80 } }); const q = casa.gente.find((g) => g.id === 'p1').perfil; assert.ok(q.nombre.length <= 12 && /^#/.test(q.camiseta)); assert.deepEqual([q.potencia, q.control, q.remate, q.defensa], [60, 60, 60, 80]);
  m.empezar(); for (const d of [null, 5, 'x', [], [1], [NaN], [9e9, NaN, Infinity, 1, 77, 'a', -3], { j: 1 }]) casa.rapido('p1', d); for (const d of [{ k: 'suelta', carga: NaN }, { k: 'suelta', carga: 1e9, x: 'a' }, { k: 'asiento', n: 1.5 }, { k: 'hola' }, {}]) casa.mensaje('p1', d);
  m.jugar(2); const b = casa.juego.bola; assert.ok([b.x, b.y, b.z, ...casa.juego.todos.flatMap((j) => [j.x, j.z])].every(Number.isFinite));
});

test('las parejas van del mismo color, distintas entre sí, y nadie sale igual que otro', () => {
  P.ELENCO ??= [0, 1, 2, 3].map((i) => ({ tipo: 'hombre', gorra: null, cabello: '#000000', pantalon: '#00000' + i, camiseta: i < 2 ? '#f4f5f3' : '#6d2756' }));
  const m = montar({ n: 3 }), r = P.vestirSala(m.salas.casa).map((q) => q.ropa); assert.equal(r[0].camiseta, r[1].camiseta); assert.equal(r[2].camiseta, r[3].camiseta); assert.notEqual(r[0].camiseta, r[2].camiseta); assert.equal(new Set(r.map((q) => q.pantalon)).size, 4);
});

test('pausar, seguir y volver a la sala llega a todos', () => {
  const m = montar({ n: 2 }); m.empezar(); m.jugar(1); const { casa, p1 } = m.salas; p1.pausar(); for (let i = 0; i < 10; i++) m.pasar(0.02); assert.deepEqual(m.avisos.at(-1), ['casa', 'pausa', 'p1']);
  casa.pausar('p1'); for (let i = 0; i < 10; i++) m.pasar(0.02); assert.deepEqual(m.avisos.slice(-2).map((a) => a.slice(1)), [['pausa', 'p1'], ['pausa', 'p1']]);
  casa.al.sigue = () => casa.seguir(); casa.mensaje('p2', { k: 'pausa' }); assert.equal(casa.paro, 'p1'); // ya estaba parado: sigue siendo cosa de quien paró primero
  for (let i = 0; i < 300; i++) m.pasar(0.02); casa.seguir(); casa.al.pausa = (q) => casa.pausar(q); casa.mensaje('p2', { k: 'pausa' }); assert.equal(casa.parado, 'p2'); casa.sale('p2'); assert.equal(casa.parado, null); delete m.salas.p2; m.jugar(1); const p = p1.juego; cerca(p.t, casa.juego.t, 0.3, 'reloj tras la pausa');
  casa.volver(); for (let i = 0; i < 10; i++) m.pasar(0.02); assert.equal(m.avisos.filter((a) => a[1] === 'vuelve').length, 1); assert.equal(p1.partido, null);
});

test('uno contra uno en línea: dos personas, una a cada lado, y nadie más cabe', () => {
  const m = montar({ n: 1, sem: 6 }), { casa, p1 } = m.salas, espera = () => { for (let i = 0; i < 20; i++) m.pasar(0.02); };
  casa.opciones({ solos: true }); espera(); assert.ok(casa.solos && p1.solos); assert.deepEqual(casa.gente.map((g) => g.asiento), [0, 2]);
  p1.sentarse(1); espera(); assert.deepEqual(casa.gente.map((g) => g.asiento), [0, 2], 'el puesto del compañero no existe');
  m.llega('p2', 0); espera(); assert.deepEqual(m.avisos.at(-1), ['p2', 'fuera', 'llena']); delete m.salas.p2;
  m.empezar(); const real = casa.juego; assert.ok(real.solos && p1.juego.solos); assert.deepEqual(real.todos.map((j) => !!j.ausente), [false, true, false, true]); assert.ok(p1.juego.todos[1].ausente && p1.juego.todos[3].ausente);
  assert.ok(m.jugar(900, () => real.fase === 'partido'), 'el partido no se acaba'); m.jugar(1); const de = (id, tipo) => m.eventos[id].filter((e) => e.tipo === tipo);
  assert.equal(de('p1', 'final')[0].gana, -real.marcador.ganador); assert.equal(de('p1', 'golpe').length, de('casa', 'golpe').length); assert.ok(de('p1', 'golpe').every((e) => e.n === 0 || e.n === 2)); assert.ok(de('p1', 'golpe').filter((e) => e.n === 0).length > 10);
});

test('con más de dos personas en la sala no se puede pasar a uno contra uno', () => {
  const m = montar({ n: 2 }), { casa } = m.salas; casa.opciones({ solos: true }); for (let i = 0; i < 20; i++) m.pasar(0.02); assert.ok(!casa.solos); assert.equal(casa.gente.length, 3);
  casa.sale('p2'); delete m.salas.p2; casa.opciones({ solos: true }); assert.ok(casa.solos); casa.opciones({ solos: false }); assert.ok(!casa.solos); assert.equal(new Set(casa.gente.map((g) => g.asiento)).size, 2);
});

test('en línea cada uno juega con lo que ha mejorado, salvo si se pide que todos vayan iguales', () => {
  const todas = (n) => Object.fromEntries(P.CUALIDADES.map((k) => [k, n]));
  for (const iguales of [false, true]) {
    const m = montar({ n: 1, asientos: [0, 2], perfiles: [todas(60), { ...todas(90), potencia: 99 }] }), { casa, p1 } = m.salas; casa.opciones({ iguales }); for (let k = 0; k < 10; k++) m.pasar(0.02);
    assert.equal(p1.iguales, iguales); m.empezar(); const real = casa.juego.todos[2].r, suyo = p1.juego.yo.r, yo = casa.juego.yo.r;
    assert.deepEqual(real, suyo); assert.equal(yo.vel, 1); if (iguales) { assert.ok(real.vel < 1.01 && real.pot > 1); assert.ok(Math.abs(P.mediaDe(P.igualar(p1.perfil)) - 60) <= 1); } else assert.ok(real.vel > 1.1 && real.error < 0.7);
    m.jugar(2); assert.ok(m.eventos.p1.length);
  }
});

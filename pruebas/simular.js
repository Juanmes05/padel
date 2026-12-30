// Juega puntos sin gráficos y muestra estadísticas: node pruebas/simular.js normal bot 150
//   nivel: facil | normal | dificil · modo: ia (IA contra IA) | bot (jugador simulado contra IA)
//   Con SOLOS=1 delante, uno contra uno. Un quinto parámetro (por4, por3 o vuelve) hace que el jugador simulado solo use ese remate.
const assert = require('node:assert/strict');
for (const f of ['fisica', 'reglas', 'partido']) require(`../js/${f}.js`);
const { Marcador, Partido } = globalThis.Padel;

const [nivel = 'normal', modo = 'ia', puntos = 150, seed = 7, solo] = process.argv.slice(2);

// Azar repetible, para que un fallo se pueda reproducir.
function semilla(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Un humano simulado con teclado: reacciona en 0,25 s, corre hacia donde botará la bola y apunta con teclas todo o nada.
// Suelta el botón mirando el aro, con el tino de una persona (YERRO: segundos que se desvía; YERRO=no, no lo suelta nunca). De cada cuatro golpes, uno lo da suave, apretando tarde. Sube a la red cuando su golpe va largo y, si puede rematar, prueba los remates con efecto que se le ofrecen.
function bot(p, r) {
  const e = piensa(p, r), q = e.golpe && p.fase === 'juego' && p.tiempo(); if (!q || process.env.YERRO === 'no') return e;
  if (p.tino !== p.golpes) { p.tino = p.golpes; p.yerro = (r() + r() + r() + r() - 2) * Math.sqrt(3) * (process.env.YERRO ?? 0.045); }
  if (q.falta <= p.yerro) { if (p.yo.tipo) e.golpe = null; } // si no le ha dado tiempo ni a apretar, un toque
  else if (e.dura && q.falta - p.yerro > e.dura) { const { plan } = p.yo, dx = plan.x - p.yo.x, dz = plan.z - p.yo.z, a = (v) => (Math.abs(v) > 0.2 ? Math.sign(v) : 0); return { golpe: null, corre: e.corre, x: a(dx), z: a(dz) }; } // mientras espera para apretar, se coloca
  return e;
}
function piensa(p, r) {
  const j = p.yo, rs = p.parejas[-1], medio = rs.reduce((n, q) => n + q.x, 0), hueco = () => (Math.abs(medio) < 0.8 ? [-1, 0, 1][Math.floor(r() * 3)] : medio > 0 ? -1 : 1), e = { x: 0, z: 0, golpe: null, corre: false };
  if (p.sacador === j && p.fase === 'saque') e.golpe = p.tFase > 0.3 ? 'plano' : null;
  else if (p.sacador === j && p.fase === 'cargando') e.golpe = p.carga < 0.66 ? 'plano' : null;
  else if (p.fase === 'juego') {
    const viene = p.vieneAlHumano() && rs.every((q) => q.desdeGolpe > 0.25), b = viene ? p.prediccion().bote : null;
    if (viene && p.prediccion().salida) return { golpe: 'plano', x: 0, z: p.golpes % 4 < 2 ? 1 : -1 }; // unas por la puerta y otras por encima
    const re = viene ? p.remates() : null, sube = p.base[1] < 5;
    if (re) {
      const t = (solo ? [solo] : ['por4', 'por3', 'vuelve']).find((k) => re[k] || (solo === 'vuelve' && re[k] === false)); // sin apuntar se remata siempre, aunque no se la traiga
      if (Math.hypot(j.plan.x - j.x, j.plan.z - j.z) < 2.4) return { corre: true, golpe: t ? 'remate' : 'plano', x: t === 'por4' || t === 'vuelve' ? 0 : hueco() || 1, z: t === 'por4' ? -1 : t === 'vuelve' ? 1 : 0 };
      return { corre: true, golpe: null, x: Math.sign(j.plan.x - j.x), z: Math.sign(j.plan.z - j.z) };
    }
    const meta = viene && b ? { x: b.x - 0.5, z: Math.min(9, b.z + 2.2) } : { x: p.solos ? 0 : j.px * 2.3, z: sube ? 3.4 : 7.2 };
    const dx = meta.x - j.x, dz = meta.z - j.z, d = Math.hypot(dx, dz);
    e.corre = !!(viene ? j.plan?.corriendo || j.corre || d > 2.5 : d > 2.5); // solo corre cuando andando no llega o está muy descolocado
    const alLado = viene && p.bola.z < j.z && Math.hypot(p.bola.x - j.x, p.bola.z - j.z) < 4 && Math.abs(p.bola.x - j.x) < 1.2; // le pasa cerca: la golpea
    if (viene && (d < 1.4 || alLado)) {
      if (p.eligio !== p.golpes) { p.eligio = p.golpes; p.toca = r() < (process.env.DEJADA ? +process.env.DEJADA : 0) ? 'dejada' : r() < 0.85 ? 'plano' : 'globo'; } // un golpe por bola
      e.golpe = p.toca; e.dura = p.toca === 'globo' ? 0.32 : p.golpes % 4 === 1 ? 0.15 : 0; // dura: cuánto aprieta, si no es desde el principio; con el globo, para que llegue al fondo sin irse
      e.x = hueco(); e.z = [0, 0, -1][Math.floor(p.golpes / 2) % 3];
    }
    else { e.x = Math.abs(dx) > 0.25 ? Math.sign(dx) : 0; e.z = Math.abs(dz) > 0.25 ? Math.sign(dz) : 0; }
  }
  return e;
}

function simular({ nivel, puntos, demo, seed, puesto }) {
  const r = semilla(seed), p = new Partido({ nivel, demo, puesto, solos: !!process.env.SOLOS, formato: 'partido', azar: r });
  const res = { puntos: 0, ganaA: 0, golpes: 0, max: 0, faltas: 0, motivos: {}, clases: {}, efectos: {}, fuera: {}, golpesDe: [0, 0, 0, 0], saques: [0, 0, 0, 0], enRed: 0, conPared: 0, finales: {}, cuerpo: { A: 0, B: 0, propio: 0 }, kmh: {}, tras: { cristal: { toca: 0, vuelve: 0 }, malla: { toca: 0, vuelve: 0 } }, vias: {} };
  let t = 0, pared = false, ultimo = null, perseguidor = 0, clase = '', quien = 0, muro = null, via = null;
  while (res.puntos < puntos) {
    for (const e of p.actualizar(1 / 60, demo ? {} : bot(p, r))) {
      if (e.tipo === 'golpe') { clase = e.clase; quien = e.quien; res.golpesDe[e.n]++; (res.kmh[e.clase] ??= []).push(e.fuerza * 3.6); if (e.clase === 'saque') res.saques[e.n]++; if (Math.abs(e.z) < 5) res.enRed++; }
      if (e.tipo === 'golpe') { res.clases[e.clase] = (res.clases[e.clase] || 0) + 1; if (pared) res.conPared++; pared = false; }
      // De cada remate con efecto: cuántos se intentan, salen y ganan el punto.
      if (e.tipo === 'golpe') { ultimo = e.efecto && ((res.efectos[(e.quien === 1 ? 'A ' : 'B ') + e.efecto] ??= { intentos: 0, salen: 0, ganan: 0 })); if (ultimo) { ultimo.intentos++; ultimo.tipo = e.efecto; ultimo.quien = e.quien; } }
      // De las bolas devueltas desde fuera, por dónde entran (o si dan en la valla) y cuántas acaban ganando el punto.
      if (e.tipo === 'golpe') { if (via && via !== 'choca') res.vias[via].vuelve++; via = null; }
      if (e.tipo === 'entra' || e.exterior) { via = e.exterior ? 'choca' : Math.abs(e.z) < 1.4 && e.y < 2.05 ? 'puerta' : 'encima'; const q = (res.vias[via] ??= { van: 0, vuelve: 0, gana: 0, pierde: 0 }); q.van++; }
      if (e.tipo === 'punto') { if (via) res.vias[via][e.gana === quien ? 'gana' : 'pierde']++; via = null; }
      // Bolas que se van a buscar fuera de la pista y las que se devuelven.
      if (e.tipo === 'persigue') { const q = (res.fuera[e.quien === 1 ? 'A' : 'B'] ??= { sale: 0, golpea: 0, ganan: 0 }); q.sale++; perseguidor = 0; }
      if (e.tipo === 'golpe' && e.fuera) { res.fuera[e.quien === 1 ? 'A' : 'B'].golpea++; perseguidor = e.quien; }
      if (e.tipo === 'punto') { if (perseguidor && e.gana === perseguidor) res.fuera[perseguidor === 1 ? 'A' : 'B'].ganan++; perseguidor = 0; }
      if (e.tipo === 'cristal') pared = true;
      // Bolas buenas que tocan una pared tras el bote, y cuántas se devuelven.
      if ((e.tipo === 'cristal' || e.tipo === 'malla') && !muro && p.fase === 'juego' && p.arb.botes === 1) { muro = e.tipo; res.tras[muro].toca++; }
      if (e.tipo === 'golpe') { if (muro) res.tras[muro].vuelve++; muro = null; } else if (e.tipo === 'punto' || e.tipo === 'falta') muro = null;
      if (e.tipo === 'falta') res.faltas++;
      if (e.tipo === 'punto') {
        res.puntos++; res.ganaA += e.gana === 1; res.golpes += e.golpes; res.max = Math.max(res.max, e.golpes);
        if (ultimo) { ultimo.salen += e.efecto === ultimo.tipo; ultimo.ganan += e.gana === ultimo.quien; }
        ultimo = null;
        if (e.motivo === 'Bola al cuerpo') res.cuerpo[e.gana === 1 ? 'B' : 'A']++; else if (e.motivo === 'Toca a su propia pareja') res.cuerpo.propio++; // a quién le ha dado
        const f = (e.gana === quien ? 'gana ' : 'falla ') + clase; res.finales[f] = (res.finales[f] || 0) + 1;
        res.motivos[e.motivo] = (res.motivos[e.motivo] || 0) + 1;
      }
      if (e.tipo === 'final') { p.marcador = new Marcador('partido'); p.fase = 'fin'; p.tFase = 0; p.pausa = 0; }
    }
    t += 1 / 60;
    for (const v of Object.values(p.bola)) assert.ok(typeof v === 'boolean' || Number.isFinite(v), 'la bola tiene un valor no numérico');
    assert.ok(t < puntos * 90, `el juego se atasca en la fase ${p.fase}`);
  }
  // De cada golpe, la velocidad de salida de los lentos, los normales y los rápidos.
  for (const [k, v] of Object.entries(res.kmh)) { v.sort((a, b) => a - b); res.kmh[k] = [0.1, 0.5, 0.9].map((q) => Math.round(v[Math.floor(v.length * q)])); }
  res.segundosPorPunto = +(t / puntos).toFixed(1); res.golpesPorPunto = +(res.golpes / puntos).toFixed(1); res.ganaA = +(res.ganaA / puntos).toFixed(2);
  return res;
}

console.log(JSON.stringify(simular({ nivel, demo: modo === 'ia', puntos: +puntos, seed: +seed, puesto: process.env.PUESTO || 'drive' })));

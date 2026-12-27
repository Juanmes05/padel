// Comprueba que los peloteos duran lo razonable y que la dificultad se nota: node pruebas/equilibrio.js
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const test = require('node:test');
const assert = require('node:assert/strict');
const NIVELES = ['facil', 'normal', 'dificil'];
const juega = async (nivel, modo) => JSON.parse((await promisify(execFile)(process.execPath, [__dirname + '/simular.js', nivel, modo, '200'])).stdout);

// Las seis simulaciones son independientes: cada una va en su proceso, a la vez.
const todas = Promise.all(['ia', 'bot'].flatMap((m) => NIVELES.map((n) => juega(n, m))));

test('la IA contra sí misma pelotea sin atascarse', async () => {
  (await todas).slice(0, 3).forEach((r, i) => {
    if (process.env.VER) console.log('IA contra IA', NIVELES[i], r);
    // Dos rivales igual de buenos alargan los puntos; en el juego real solo ocurre en la demo del menú.
    assert.ok(r.golpesPorPunto >= 3.5 && r.golpesPorPunto <= 22, `${NIVELES[i]}: ${r.golpesPorPunto} golpes por punto`);
    assert.ok(r.ganaA > 0.38 && r.ganaA < 0.62, `${NIVELES[i]}: un lado gana el ${r.ganaA}`);
  });
});

test('el nivel de dificultad se nota contra un jugador simulado', async () => {
  const g = (await todas).slice(3).map((r, i) => { if (process.env.VER) console.log('Jugador contra IA', NIVELES[i], r); return r.ganaA; });
  (await todas).slice(3).forEach((r, i) => assert.ok(r.golpesPorPunto >= 3.5 && r.golpesPorPunto <= 16, `${NIVELES[i]}: ${r.golpesPorPunto} golpes por punto`));
  // Es un juego de pareja: nadie se queda sin tocar bola.
  for (const r of await todas) r.golpesDe.forEach((n, i) => assert.ok(n > r.golpes * 0.15, `el jugador ${i} solo da ${n} de ${r.golpes} golpes`));
  assert.ok(g[0] > g[1] && g[1] > g[2], `puntos ganados por nivel: ${g}`);
});

test('los remates por 3, por 4 y traídos aparecen, y ni fallan siempre ni salen siempre', async () => {
  const [, r] = (await todas).slice(3), suma = (campo, quien) => Object.entries(r.efectos).filter(([k]) => k.startsWith(quien)).reduce((n, [, e]) => n + e[campo], 0);
  const intentos = suma('intentos', 'A'), salen = suma('salen', 'A') / intentos;
  assert.ok(intentos >= 20, `el jugador solo lo intenta ${intentos} veces en ${r.puntos} puntos`);
  assert.ok(salen > 0.25 && salen < 0.9, `sale el ${salen.toFixed(2)}`);
  assert.ok(suma('intentos', 'B') > 0, 'el rival no los usa nunca');
});

test('a los rivales también les sale el por 3, y se sale a menudo por la puerta a buscar la bola', async () => {
  const [, normal, dificil] = (await todas).slice(3), fuera = (r) => (r.fuera.A?.golpea || 0) + (r.fuera.B?.golpea || 0), p3 = [normal, dificil].map((r) => r.efectos['B por3']);
  const intentos = p3[0].intentos + p3[1].intentos, salen = (p3[0].salen + p3[1].salen + (normal.fuera.A?.sale || 0) + (dificil.fuera.A?.sale || 0)) / intentos; // las que se van a buscar también habían salido
  assert.ok(intentos >= 30 && salen > 0.15 && salen < 0.7, `por 3 de los rivales: sale el ${salen.toFixed(2)} de ${intentos}`);
  for (const [r, n] of [[normal, 4], [dificil, 4]]) assert.ok(fuera(r) >= n && fuera(r) <= r.puntos * 0.3, `solo ${fuera(r)} bolas devueltas desde fuera en ${r.puntos} puntos`);
  assert.ok(normal.efectos['A por3'].ganan / normal.efectos['A por3'].intentos > 0.25, 'el por 3 de la persona sigue mereciendo la pena');
});

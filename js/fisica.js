// Física de la bola. Ejes: x = ancho, y = altura, z = largo (el jugador está en z > 0).
(function (P) {
  const C = {
    MX: 5, MZ: 10,                 // media pista: 10 x 20 m. El ancho cambia con `ensanchar`: la de uno contra uno mide 6 x 20, y lo demás es igual
    DOBLES: 5, SOLOS: 3,
    RED_CENTRO: 0.88, RED_POSTE: 0.92,
    SAQUE: 6.95,                   // línea de saque, medida desde la red
    R: 0.033,
    G: 9.8,                        // la real
    ROCE: 0.018,                   // frenado del aire (1/m)
    EFECTO: 0.2,                   // caída o flotación extra por liftado / cortado
    PUERTA: 1.4, PUERTA_ALTO: 2.05, // hueco a cada lado de la red, en los dos laterales
    BOTE: 0.775,                   // la bola reglamentaria sube a ~1,4 m si cae de 2,54 m
    DT: 1 / 240,
  };

  // Solo hay una pista a la vez. Cada partido pone la suya al empezar y en cada paso.
  const ensanchar = (solos) => { C.MX = solos ? C.SOLOS : C.DOBLES; };

  const alturaRed = (x) => C.RED_CENTRO + (C.RED_POSTE - C.RED_CENTRO) * Math.min(1, Math.abs(x) / C.MX);

  // Pared lateral escalonada: 4 m de alto en los 2 m del fondo, 3 m en el resto.
  const altoLateral = (z) => (C.MZ - Math.abs(z) <= 2 ? 4 : 3);
  const enPuerta = (z, y) => Math.abs(z) < C.PUERTA && y < C.PUERTA_ALTO;
  function paredLateral(z, y) {
    const d = C.MZ - Math.abs(z);
    if (y > altoLateral(z) || enPuerta(z, y)) return null;
    return y <= (d <= 2 ? 3 : d <= 4 ? 2 : 0) ? 'cristal' : 'malla';
  }
  const paredFondo = (y) => (y <= 3 ? 'cristal' : y <= 4 ? 'malla' : null);

  // `e` es lo que devuelve la pared, `f` lo que la bola conserva al rozarla y `raro` cuánto se desvía.
  // El cristal es duro y liso: sale rápida y siempre igual. La malla cede y engancha: la bola se queda muerta y sale torcida.
  const REBOTE = { cristal: { e: 0.76, f: 0.93, raro: 0 }, malla: { e: 0.34, f: 0.5, raro: 0.32 } };

  const GIRO = [0.24, 0.2], FRENO = 0.21; // GIRO: cuánto de la fuerza con la que llega se va hacia el lado y hacia arriba · FRENO: la que pierde al agarrar, que es lo que da tiempo a salir a por ella

  function mover(b, dt) {
    const v = Math.hypot(b.vx, b.vy, b.vz), k = C.ROCE * v;
    b.vx -= k * b.vx * dt;
    b.vy -= (C.G + k * b.vy + (b.ef || 0) * C.EFECTO * Math.hypot(b.vx, b.vz)) * dt;
    b.vz -= k * b.vz * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  }

  // Avanza la bola un paso y añade a `ev` lo que haya tocado. Los planos se cruzan por
  // cambio de lado, así que una bola rápida nunca atraviesa la red ni el cristal.
  function paso(b, dt, ev, azar) {
    const x0 = b.x, y0 = b.y, z0 = b.z;
    mover(b, dt);

    if (b.fuera) entrar(b, x0, z0, ev);
    else if ((z0 > 0) !== (b.z > 0)) {
      const f = z0 / (z0 - b.z), y = y0 + (b.y - y0) * f, x = x0 + (b.x - x0) * f, h = alturaRed(x);
      if (y < h - C.R) {
        const lado = z0 > 0 ? 1 : -1;
        b.z = lado * 0.05; b.vz *= -0.1; b.vx *= 0.3; b.vy *= 0.3;
        ev.push({ tipo: 'red', x, y, z: 0, lado });
      } else if (y < h + C.R) {
        b.vz *= 0.55; b.vx *= 0.7; b.vy = Math.abs(b.vy) * 0.3 + 1.1;
        ev.push({ tipo: 'cinta', x, y, z: 0 });
      }
    }

    if (!b.fuera && Math.abs(b.x) > C.MX - C.R && b.x * b.vx > 0) pared(b, 'x', 'z', paredLateral(b.z, b.y), C.MX, ev, azar);
    if (!b.fuera && Math.abs(b.z) > C.MZ - C.R && b.z * b.vz > 0) pared(b, 'z', 'x', paredFondo(b.y), C.MZ, ev, azar);

    if (b.y < C.R && b.vy < 0) {
      const ef = b.ef || 0, golpe = -b.vy;
      b.y = C.R;
      b.vy = golpe < 0.5 ? 0 : golpe * C.BOTE * (1 + 0.08 * ef) * (1 - 0.004 * golpe);
      // Cuanto más fuerte pega contra el suelo, más agarra: por eso un buen remate sube en vez de correr.
      // Y con mucho efecto cortado, como en una dejada, se queda casi clavada.
      const clava = 0.4 * Math.max(0, -ef - 1.2), roce = golpe < 0.5 ? 0.99 : Math.max(0.5, 0.82 + 0.08 * ef - 0.036 * Math.max(0, golpe - 8) - clava);
      b.vx *= roce; b.vz *= roce; b.ef = ef * 0.4;
      if (golpe >= 0.5) ev.push({ tipo: 'suelo', x: b.x, y: 0, z: b.z, lado: b.z > 0 ? 1 : -1, fuerza: golpe, fuera: !!b.fuera });
    }
  }

  function pared(b, n, t, material, limite, ev, azar) {
    const s = Math.sign(b[n]);
    if (!material) {
      b.fuera = true;
      ev.push({ tipo: 'fuera', alto: n === 'x' ? altoLateral(b.z) : 4, puerta: n === 'x' && enPuerta(b.z, b.y), x: b.x, y: b.y, z: b.z, lado: b.z > 0 ? 1 : -1 });
      return;
    }
    const m = REBOTE[material], vn = 'v' + n, vt = 'v' + t, fuerza = Math.abs(b[vn]);
    b[n] = s * (limite - C.R);
    b[vn] *= -(m.e - 0.012 * Math.min(15, Math.max(0, fuerza - 10))); b[vt] *= m.f; // cuanto más fuerte, menos devuelve
    b.vy *= m.f; b.ef = (b.ef || 0) * 0.5;
    // Efecto de lado (`gl`, hacia +x o -x): en el cristal del fondo agarra, y la bola sale más lenta, hacia ese lado y hacia arriba. Es lo que saca un remate por 3.
    if (b.gl) { if (n === 'z' && material === 'cristal') { const k = Math.min(fuerza, 15); b.vx += b.gl * GIRO[0] * k; b.vy += Math.abs(b.gl) * GIRO[1] * k; b.vz *= 1 - FRENO * Math.abs(b.gl); b.gl = 0; } else b.gl *= 0.5; }
    if (m.raro && azar) {
      const suerte = () => (azar() - 0.5) * m.raro;
      b[vn] *= 1 + 2.5 * suerte(); b[vt] += suerte() * fuerza; b.vy += 0.7 * suerte() * fuerza;
    }
    ev.push({ tipo: material, eje: n, signo: s, x: b.x, y: b.y, z: b.z, lado: b.z > 0 ? 1 : -1, fuerza });
  }

  // Cuerpo de un jugador: un cilindro para piernas y tronco y otro más fino para la cabeza. La pala y los brazos no cuentan.
  const CUERPO = { r: 0.21, cabeza: 0.15, hombros: 1.45, alto: 1.72 };
  // Si la bola choca con `j`, devuelve el choque para poder rebotarla; si no, null.
  function tocaCuerpo(b, j) {
    if (b.y > CUERPO.alto) return null;
    const dx = b.x - j.x, dz = b.z - j.z, d = Math.hypot(dx, dz), r = (b.y > CUERPO.hombros ? CUERPO.cabeza : CUERPO.r) + C.R;
    if (d >= r) return null;
    const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : j.id * -1, vn = (b.vx - j.vx) * nx + (b.vz - j.vz) * nz;
    if (vn >= 0) return null; // ya se está separando
    return { nx, nz, vn, r };
  }
  // El cuerpo casi no devuelve la bola: cae cerca.
  function rebotarCuerpo(b, j, { nx, nz, vn, r }) {
    b.x = j.x + nx * r; b.z = j.z + nz * r;
    b.vx = (b.vx - 1.3 * vn * nx) * 0.6; b.vz = (b.vz - 1.3 * vn * nz) * 0.6; b.vy *= 0.6; b.ef = b.gl = 0;
  }

  // Una bola golpeada desde fuera vuelve por encima de la valla o por el hueco de la puerta; si no, choca.
  function entrar(b, x0, z0, ev) {
    if ((Math.abs(x0) < C.MX && Math.abs(z0) < C.MZ) || Math.abs(b.x) >= C.MX || Math.abs(b.z) >= C.MZ) return;
    const n = Math.abs(x0) >= C.MX ? 'x' : 'z', s = Math.sign(n === 'x' ? x0 : z0), vn = 'v' + n;
    const material = n === 'x' ? paredLateral(b.z, b.y) : paredFondo(b.y), e = { x: b.x, y: b.y, z: b.z, lado: b.z > 0 ? 1 : -1 };
    if (!material) { b.fuera = false; ev.push({ tipo: 'entra', puerta: n === 'x' && enPuerta(b.z, b.y), ...e }); return; }
    ev.push({ tipo: material, eje: n, signo: s, fuerza: Math.abs(b[vn]), exterior: true, ...e });
    b[n] = s * ((n === 'x' ? C.MX : C.MZ) + C.R); b[vn] *= -REBOTE[material].e;
  }

  // Vuelo libre (sin red ni paredes) hasta el primer bote. Si sale de fuera, `lat` es por dónde entra.
  function volar(p, v, ef) {
    const b = { x: p.x, y: p.y, z: p.z, vx: v.vx, vy: v.vy, vz: v.vz, ef }, desdeFuera = Math.abs(p.x) > C.MX;
    let t = 0, yRed = null, xRed = 0, lat = null;
    while (t < 6) {
      const z0 = b.z, y0 = b.y;
      mover(b, C.DT); t += C.DT;
      if (desdeFuera && !lat && Math.abs(b.x) < C.MX) lat = { y: b.y, z: b.z };
      if (yRed === null && (z0 > 0) !== (b.z > 0) && (!desdeFuera || lat)) { yRed = y0 + (b.y - y0) * (z0 / (z0 - b.z)); xRed = b.x; }
      if (b.y <= C.R && b.vy < 0) break;
    }
    return { x: b.x, z: b.z, t, yRed, xRed, lat, desdeFuera };
  }

  // Metros que le sobran a una bola que entra por el lateral: sobre la valla o dentro del hueco de la puerta.
  const libraLateral = ({ z, y }) => (enPuerta(z, y) ? Math.min(C.PUERTA_ALTO - y, C.PUERTA - Math.abs(z), Math.abs(z) - 0.08) : y - altoLateral(z));

  // Velocidad necesaria para que la bola bote en `obj`. Parte de un tiempo de vuelo `t` y lo
  // alarga (golpe más bombeado) hasta superar la red, y la valla si se golpea desde fuera, con `margen` metros.
  // Con `encima`, desde fuera no vale colarla por la puerta. En `lat` devuelve por qué punto del lateral entra.
  function resolverTiro(p, obj, { t, margen, ef = 0, encima = false }) {
    let sol;
    for (let i = 0; i < 40; i++, t *= 1.06) {
      const v = { vx: (obj.x - p.x) / t, vz: (obj.z - p.z) / t, vy: (C.R - p.y) / t + 0.5 * C.G * t };
      let r;
      for (let j = 0; j < 14; j++) {
        r = volar(p, v, ef);
        const ex = obj.x - r.x, ez = obj.z - r.z, et = t - r.t;
        if (Math.hypot(ex, ez) < 0.02 && Math.abs(et) < 0.01) break;
        v.vx += ex / t; v.vz += ez / t; v.vy += et * C.G * 0.5;
      }
      let libra = r.yRed === null ? 9 : r.yRed - alturaRed(r.xRed);
      if (r.desdeFuera) libra = r.lat ? Math.min(libra, encima ? r.lat.y - altoLateral(r.lat.z) : libraLateral(r.lat)) : -9;
      sol = { ...v, t: r.t, libra, lat: r.lat };
      if (libra >= margen) break;
    }
    return sol;
  }

  // Contrapared: la bola sale hacia el cristal de su propio fondo, vuelve por encima de quien la pega y de la red, y bota en `obj`.
  // `t` es lo que se quiere que tarde; se prueban vuelos algo más tensos o más bombeados hasta que quepa. Null si desde ahí no sale.
  function contraPared(p, obj, t0) {
    const id = p.z > 0 ? 1 : -1;
    const vuela = (v) => {
      const b = { x: p.x, y: p.y, z: p.z, ...v, ef: 0 }; let t = 0, muro = null, encima = 9, red = null;
      while (t < 4) {
        const z0 = b.z, y0 = b.y; mover(b, C.DT); t += C.DT;
        if (!muro && b.z * id > C.MZ - C.R) { muro = b.y; pared(b, 'z', 'x', 'cristal', C.MZ, []); }
        else if (muro && (z0 - p.z) * (b.z - p.z) < 0) encima = b.y; // al pasar de vuelta por donde la pegó
        if (muro && red === null && (z0 > 0) !== (b.z > 0)) red = y0 + (b.y - y0) * (z0 / (z0 - b.z)) - alturaRed(b.x);
        if (b.y <= C.R && b.vy < 0) break;
      }
      return { x: b.x, z: b.z, t, muro, encima, red };
    };
    for (const mas of [0, -0.12, 0.12, -0.24, 0.24, -0.36, 0.36, -0.5, -0.64]) {
      const t = t0 + mas, v = { vx: (obj.x - p.x) / t, vy: 0.5 * C.G * t, vz: (id * (C.MZ - Math.abs(p.z) + C.MZ + Math.abs(obj.z))) / t / 0.8 }; let r;
      if (t < 0.85) continue;
      for (let i = 0; i < 24; i++) {
        r = vuela(v); const ex = obj.x - r.x, ez = r.z - obj.z, et = t - r.t; if (Math.hypot(ex, ez) < 0.05 && Math.abs(et) < 0.02) break;
        v.vx += (0.9 * ex) / t; v.vz += ez / t; v.vy += et * C.G * 0.5;
      }
      if (Math.hypot(obj.x - r.x, obj.z - r.z) < 0.15 && r.muro > 0.25 && r.muro < 2.9 && r.encima > 1.95 && r.red > 0.3) return { ...v, t: r.t, muro: r.muro, libra: r.red };
    }
    return null;
  }

  // Qué hace un remate tras botar en el otro campo si nadie lo toca. `fin` es 'por3', 'por4' o 'vuelve'
  // (null si no es ninguno), `margen` los metros que le sobran y `aTiro` los segundos que pasa por
  // debajo de `alcance` metros, es decir, los que tiene el rival para devolverlo.
  function trasElBote(p, v, ef, alcance) {
    const b = { x: p.x, y: p.y, z: p.z, vx: v.vx, vy: v.vy, vz: v.vz, ef, gl: v.gl || 0, fuera: false }, lado = p.z > 0 ? 1 : -1;
    let botes = 0, aTiro = 0, margen = 9;
    for (let t = 0; t < 3.5; t += C.DT) {
      const ev = [], z0 = b.z;
      paso(b, C.DT, ev);
      if (botes && b.z * lado < 0 && b.y < alcance) aTiro += C.DT;
      if (botes && (z0 > 0) !== (b.z > 0)) margen = Math.min(margen, b.y - alturaRed(b.x));
      for (const e of ev) {
        if (e.tipo === 'red' || e.tipo === 'cinta' || e.tipo === 'malla') return { fin: null };
        if (e.tipo === 'fuera') {
          if (!botes || e.puerta) return { fin: null };
          // Cerca de la esquina, un pequeño desvío convierte un por 3 en un por 4 y al revés.
          const esquina = Math.abs(e.z) > C.MZ - 0.1 ? C.MX - Math.abs(e.x) : Math.abs(C.MZ - 2 - Math.abs(e.z));
          return { fin: 'por' + e.alto, margen: Math.min(margen, e.y - e.alto, esquina * 0.4), aTiro };
        }
        if (e.tipo === 'cristal') { if (!botes) return { fin: null }; margen = Math.min(margen, 3 - e.y); }
        if (e.tipo === 'suelo') {
          if (botes) return e.lado === lado ? { fin: 'vuelve', margen, aTiro } : { fin: null };
          if (e.lado === lado) return { fin: null };
          botes = 1;
        }
      }
    }
    return { fin: null };
  }

  Object.assign(P, { C, ensanchar, alturaRed, paredLateral, paredFondo, paso, CUERPO, tocaCuerpo, rebotarCuerpo, volar, resolverTiro, contraPared, trasElBote });
})((globalThis.Padel ??= {}));

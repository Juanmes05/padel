// Teclado, pantalla táctil y mandos. Cada fotograma dice qué pide cada persona: { x, z, corre, golpe }.
(function (P) {
  const DIR_A = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }, DIR_B = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const GOLPE_A = { Space: 'plano', KeyB: 'remate', KeyN: 'dejada', KeyM: 'globo' }, GOLPE_B = { Enter: 'plano', Backslash: 'remate', Semicolon: 'dejada', Quote: 'globo' }; // Backslash es la Ç
  // Jugando solo valen las letras y las flechas. Si sois dos, cada uno tiene su parte del teclado.
  const TECLAS = { 1: [{ dir: { ...DIR_A, ...DIR_B }, golpe: GOLPE_A }], 2: [{ dir: DIR_A, golpe: GOLPE_A, shift: 'ShiftLeft' }, { dir: DIR_B, golpe: GOLPE_B, shift: 'ShiftRight' }] };
  // Botones de un mando corriente, por su número: 0 abajo, 1 derecha, 2 izquierda, 3 arriba.
  const BOTON = { 0: 'plano', 3: 'remate', 2: 'dejada', 1: 'globo' }, CORRE = [4, 5, 6, 7];
  const limitar = (v) => Math.max(-1, Math.min(1, v));

  // jugando(): si las teclas mueven a alguien ahora. alMando(orden): 'pausa', 'aceptar', 'atras', 'arriba', 'abajo', 'izquierda' o 'derecha', fuera del juego.
  P.crearEntrada = function ({ $, jugando, alMando }) {
    const teclas = new Set(), palanca = { x: 0, z: 0, corre: false }, mira = { x: 0, z: 0 }; // mira: hacia dónde se desliza el dedo que pega
    let personas = 1, botones = [], pulso = [null, null], shift = false, usa = ['teclas', 'teclas'], antes = []; // pulso: una pulsación más corta que un fotograma

    addEventListener('keydown', (e) => {
      shift = e.shiftKey; if (e.ctrlKey || e.metaKey || e.altKey || !jugando()) return;
      TECLAS[personas].forEach((t, i) => {
        if (e.code === t.shift) teclas.add(e.code);
        if (!(e.code in t.dir || e.code in t.golpe)) return;
        e.preventDefault(); usa[i] = 'teclas';
        if (!e.repeat && t.golpe[e.code]) { botones.push(e.code); pulso[i] = t.golpe[e.code]; }
        teclas.add(e.code);
      });
    });
    addEventListener('keyup', (e) => { shift = e.shiftKey; if (e.code === 'Space' && jugando()) e.preventDefault(); teclas.delete(e.code); if (!shift) { teclas.delete('ShiftLeft'); teclas.delete('ShiftRight'); } botones = botones.filter((c) => c !== e.code); });
    let dedo = null; // el que lleva la palanca
    const soltarPalanca = () => { dedo = null; palanca.x = palanca.z = 0; palanca.corre = false; $('pomo').style.transform = $('palanca').style.transform = ''; $('palanca').classList.remove('corre', 'cogida'); };
    const soltar = () => { teclas.clear(); botones = []; pulso = [null, null]; shift = false; mira.x = mira.z = 0; $('mira').className = ''; soltarPalanca(); };
    addEventListener('blur', soltar);

    // ---- Táctil: siempre la primera persona --------------------------------------------------
    const tactil = () => { document.body.classList.add('tactil'); usa[0] = 'tactil'; };
    if (matchMedia('(pointer: coarse)').matches) tactil();
    addEventListener('touchstart', tactil, { passive: true });
    {
      // La palanca sale donde se pone el dedo, en cualquier sitio menos junto a los golpes, para que uno fallado por poco no la llame. Al soltarla vuelve a su esquina.
      const zona = $('mover'), palo = $('palanca'), golpes = $('golpes'), JUNTO = 30, ARRASTRE = 84; let casa = null, cx = 0, cy = 0, R = 66;
      const poner = (x, y) => { cx = x; cy = y; palo.style.transform = `translate(${x - casa.x}px, ${y - casa.y}px)`; };
      const mover = (e) => {
        const dx = e.clientX - cx, dy = e.clientY - cy, lejos = Math.hypot(dx, dy); if (lejos > ARRASTRE) poner(e.clientX - (dx / lejos) * ARRASTRE, e.clientY - (dy / lejos) * ARRASTRE); // si el dedo se va lejos, va detrás: así se cambia de sentido enseguida
        let x = (e.clientX - cx) / (R * 0.75), y = (e.clientY - cy) / (R * 0.75);
        const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; }
        palanca.x = d < 0.18 ? 0 : x; palanca.z = d < 0.18 ? 0 : y;
        palanca.corre = d > (palanca.corre ? 1.3 : 1.5); palo.classList.toggle('corre', palanca.corre); // corre solo cuando le hace falta; con el dedo bien fuera de la palanca, siempre
        $('pomo').style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
      };
      zona.addEventListener('pointerdown', (e) => {
        if (dedo !== null && !e.isPrimary) return; // ya la lleva otro dedo
        const g = golpes.getBoundingClientRect(); if (e.clientX > g.left - JUNTO && e.clientY > g.top - JUNTO) return;
        soltarPalanca(); const r = palo.getBoundingClientRect(); R = r.width / 2; casa = { x: r.left + R, y: r.top + R };
        dedo = e.pointerId; zona.setPointerCapture(dedo); palo.classList.add('cogida'); poner(e.clientX, e.clientY); mover(e);
      });
      zona.addEventListener('pointermove', (e) => { if (e.pointerId === dedo) mover(e); });
      for (const t of ['pointerup', 'pointercancel']) zona.addEventListener(t, (e) => { if (e.pointerId === dedo) soltarPalanca(); });
      document.querySelectorAll('#golpes button').forEach((b) => {
        // El mismo dedo que pega apunta: se desliza hacia donde se quiere tirar. Lo último que apuntó vale hasta que pega, aunque ya lo haya levantado.
        const c = 'boton-' + b.dataset.golpe, aro = $('mira'); let x0 = 0, y0 = 0, suyo = null;
        const tope = (d, hueco) => Math.max(20, Math.min(42, d ? hueco - 4 : 42)); // cerca del borde de la pantalla no hay sitio para deslizar tanto
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault(); b.setPointerCapture(e.pointerId); suyo = e.pointerId; botones.push(c); pulso[0] = b.dataset.golpe; x0 = e.clientX; y0 = e.clientY; mira.x = mira.z = 0;
          aro.style.transform = `translate(${x0}px, ${y0}px)`; aro.className = 'sale';
        });
        b.addEventListener('pointermove', (e) => {
          if (e.pointerId !== suyo) return; const dx = e.clientX - x0, dy = e.clientY - y0, d = Math.hypot(dx, dy);
          if (d < 9) { mira.x = mira.z = 0; aro.classList.remove('apunta'); return; }
          const x = dx / tope(dx > 0, innerWidth - x0), z = dy / tope(dy > 0, innerHeight - y0), k = 1 / Math.max(1, Math.hypot(x, z)); mira.x = x * k; mira.z = z * k;
          aro.classList.add('apunta'); aro.style.setProperty('--giro', Math.atan2(dx, -dy) + 'rad');
        });
        for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => { if (e.pointerId !== suyo) return; suyo = null; botones = botones.filter((x) => x !== c); if (!botones.length) aro.className = ''; });
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }

    // ---- Mandos ------------------------------------------------------------------------------
    const mandos = () => { try { return [...(navigator.getGamepads?.() || [])].filter((g) => g?.connected && g.axes.length >= 2 && g.buttons.length >= 4); } catch { return []; } };
    const apretado = (g, i) => !!g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.4);
    // De quién es cada mando: con uno solo y dos personas, de la segunda, que la primera ya tiene el teclado.
    const mandoDe = (i, lista) => (personas === 1 ? lista[0] : lista.length > 1 ? lista[i] : i === 1 ? lista[0] : null);
    function leerMando(g) {
      const muerto = (v) => (Math.abs(v) < 0.22 ? 0 : v), x = muerto(g.axes[0]) + (apretado(g, 15) ? 1 : 0) - (apretado(g, 14) ? 1 : 0), z = muerto(g.axes[1]) + (apretado(g, 13) ? 1 : 0) - (apretado(g, 12) ? 1 : 0);
      const b = Object.keys(BOTON).find((i) => apretado(g, i)); return { x, z, corre: CORRE.some((i) => apretado(g, i)), golpe: b ? BOTON[b] : null };
    }
    // Botones recién apretados para pausar y moverse por los menús. Se llama en cada fotograma.
    function mirarMandos() {
      const ORDEN = { 9: 'pausa', 8: 'camara', 0: 'aceptar', 1: 'atras', 12: 'arriba', 13: 'abajo', 14: 'izquierda', 15: 'derecha' };
      mandos().forEach((g, k) => { const a = (antes[k] ??= {}); for (const i in ORDEN) { const v = apretado(g, i); if (v && !a[i] && (i === '9' || i === '8' || !jugando())) alMando(ORDEN[i]); a[i] = v; } });
    }

    function leer() {
      const lista = mandos();
      return TECLAS[personas].map((t, i) => {
        let { x, z, corre } = i ? { x: 0, z: 0, corre: false } : palanca;
        for (const c of teclas) if (t.dir[c]) { x += t.dir[c][0]; z += t.dir[c][1]; }
        const u = botones.filter((c) => t.golpe[c] || (!i && c.startsWith('boton-'))).at(-1); let golpe = u ? t.golpe[u] || u.slice(6) : pulso[i];
        corre ||= personas === 1 ? shift : teclas.has(t.shift);
        const g = mandoDe(i, lista);
        if (g) { const m = leerMando(g); if (m.x || m.z || m.golpe) usa[i] = 'mando'; x += m.x; z += m.z; corre ||= m.corre; golpe ||= m.golpe; }
        pulso[i] = null; return { x: limitar(x), z: limitar(z), corre, golpe, ...(usa[i] === 'tactil' && { mira: { ...mira } }) };
      });
    }

    // Cómo se llama cada botón para esa persona, según lo que esté usando.
    const NOMBRES = { teclas: [{ plano: 'Espacio', remate: 'B', corre: 'Mantén Shift' }, { plano: 'Enter', remate: 'Ç', corre: 'Mantén Shift derecho' }], mando: { plano: 'A', remate: 'Y', corre: 'Mantén el gatillo' }, tactil: { plano: 'Plano', remate: 'Remate', corre: 'Palanca hacia la bola' } };
    const rotulos = (i) => ({ ...(usa[i] === 'teclas' ? NOMBRES.teclas[i] : NOMBRES[usa[i]]), flechas: usa[i] !== 'teclas' || i === 1, tactil: usa[i] === 'tactil' });

    return { leer, soltar, mirarMandos, rotulos, ponerPersonas(n) { personas = n; if (n === 2 && usa[0] === 'tactil') usa[0] = 'teclas'; if (n === 2) usa[1] = mandos().length ? 'mando' : 'teclas'; soltar(); } };
  };
})((globalThis.Padel ??= {}));

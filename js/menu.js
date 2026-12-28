// El menú: hojas, ajustes, cuadro del torneo y editor de tu jugador. Pinta lo que hay en `datos` y avisa de lo que se elige.
(function (P) {
  const { COLORES, FUERTES, TOTAL, RONDAS, PAREJAS, parejaDe } = P;
  const nodo = (etiqueta, texto, clase) => { const n = document.createElement(etiqueta); if (texto !== undefined) n.textContent = texto; if (clase) n.className = clase; return n; };
  const NIVEL = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' }, DURA = { rapido: 'a 3 juegos', set: 'a 1 set', partido: 'al mejor de 3 sets' };
  const AJUSTE = { sonido: 'Sonido', voz: 'Voz del juez', repeticiones: 'Repeticiones' };
  // Los ajustes con más de dos valores: en el menú se eligen de una lista; en la pausa, cada pulsación pasa al siguiente.
  const VARIOS = { camara: ['Cámara', { normal: 'normal', cerca: 'cerca', alta: 'alta', tele: 'televisión' }], hora: ['Hora', { tarde: 'tarde', noche: 'noche' }] };
  const LA_RONDA = ['los cuartos', 'la semifinal', 'la final'];

  P.TEXTOS = { NIVEL, DURA };

  // datos: { ajustes, yo, torneo, medias, marcas, online }. al: { cambia(que), jugador() }
  P.crearMenu = function ({ $, datos, al }) {
    const { ajustes } = datos, marca = (nombre, valor) => { const i = [...document.querySelectorAll(`input[name="${nombre}"]`)].find((x) => x.value === String(valor)); if (i) i.checked = true; return !!i; };

    // ---- Opciones de partido -------------------------------------------------------------------
    for (const campo of ['modo', 'puesto', 'nivel', 'formato', 'ejercicio', 'hora', 'camara']) {
      if (!marca(campo, ajustes[campo])) ajustes[campo] = document.querySelector(`input[name=${campo}]:checked`).value;
      document.querySelectorAll(`input[name=${campo}]`).forEach((i) => i.addEventListener('change', () => { ajustes[campo] = i.value; al.cambia('ajustes'); pintar(); }));
    }
    function otra(k) { const l = Object.keys(VARIOS[k][1]); ajustes[k] = l[(l.indexOf(ajustes[k]) + 1) % l.length]; marca(k, ajustes[k]); al.cambia('ajustes'); pintarAjustes(); }
    $('ajustes-pausa').append(...Object.keys(VARIOS).map((k) => { const b = nodo('button'); b.dataset.varios = k; b.addEventListener('click', () => otra(k)); return b; }));
    for (const sitio of ['ajustes-menu', 'ajustes-pausa']) $(sitio).append(...Object.keys(AJUSTE).map((k) => { const b = nodo('button'); b.dataset.ajuste = k; return b; }));
    const pintarAjustes = () => { pintarVarios(); pintarSiNo(); }, pintarSiNo = () => document.querySelectorAll('[data-ajuste]').forEach((b) => { const k = b.dataset.ajuste; b.textContent = `${AJUSTE[k]}: ${ajustes[k] ? 'sí' : 'no'}`; b.setAttribute('aria-pressed', !!ajustes[k]); });
    const pintarVarios = () => document.querySelectorAll('[data-varios]').forEach((b) => { const [que, son] = VARIOS[b.dataset.varios]; b.textContent = `${que}: ${son[ajustes[b.dataset.varios]]}`; });
    document.querySelectorAll('[data-ajuste]').forEach((b) => b.addEventListener('click', () => { ajustes[b.dataset.ajuste] = !ajustes[b.dataset.ajuste]; al.cambia('ajustes'); pintarAjustes(); }));

    // ---- Hojas ---------------------------------------------------------------------------------
    const pestanas = [...document.querySelectorAll('#hojas button')], siguiente = (b, d) => { const l = pestanas.filter((p) => !p.hidden); return l[(l.indexOf(b) + d + l.length) % l.length]; };
    function hoja(nombre) {
      ajustes.hoja = nombre; document.body.dataset.hoja = nombre; $('menu').scrollTop = 0;
      for (const b of pestanas) { const si = b.dataset.hoja === nombre; b.setAttribute('aria-selected', si); b.tabIndex = si ? 0 : -1; }
      // El torneo no se juega en contra: si estaba elegido, vuelve a una persona.
      if (nombre === 'torneo' && ajustes.modo === 'contra') { ajustes.modo = 'una'; marca('modo', 'una'); }
      al.cambia('hoja'); pintar();
    }
    pestanas.forEach((b, i) => {
      b.addEventListener('click', () => hoja(b.dataset.hoja));
      b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const o = siguiente(b, d); hoja(o.dataset.hoja); o.focus(); } });
    });

    // ---- Torneo --------------------------------------------------------------------------------
    const llamar = (id) => (id === 'tu' ? (datos.yo.nombre ? `${datos.yo.nombre} y Marta` : 'Vosotros') : parejaDe(id).nombres.join(' y '));
    function pintarTorneo() {
      const t = datos.torneo, vivo = t && !t.fin; $('cuadro').replaceChildren(); $('rival').hidden = !vivo;
      $('torneo-intro').hidden = !!vivo; $('otro-torneo').hidden = !vivo;
      if (t?.fin) $('torneo-intro').textContent = t.fin === 'campeon' ? `¡Campeones! ${ajustes.titulos > 1 ? `Ya van ${ajustes.titulos} torneos.` : 'Primer torneo ganado.'} El próximo se sortea de nuevo.` : `Eliminados en ${LA_RONDA[t.ronda]} contra ${llamar(t.rival)}. Cada torneo se sortea de nuevo.`;
      if (vivo) {
        const q = parejaDe(t.rival), titulo = nodo('h2', q.nombres.join(' y ')), color = nodo('i'); color.style.background = P.ropaPareja(q.id, datos.yo.camiseta)[0].camiseta; titulo.prepend(color);
        const lema = nodo('p'); lema.append(nodo('b', q.lema + '. '), q.como);
        $('rival').replaceChildren(nodo('span', `${RONDAS[t.ronda]} · ${NIVEL[t.nivel]}, ${DURA[t.formato]}`), titulo, lema);
      }
      if (!t) return;
      t.rondas.forEach((r, i) => {
        $('cuadro').append(nodo('h3', RONDAS[i]), ...r.map((p) => {
          const f = nodo('div', undefined, p.a === 'tu' ? 'mio' : ''), lado = (id) => nodo('span', llamar(id), !p.gana ? '' : p.gana === id ? 'gana' : 'pierde');
          f.append(lado(p.a), nodo('span', p.sets ? p.sets.map((s) => s.join('-')).join(' ') : 'contra'), lado(p.b)); return f;
        }));
      });
    }

    // ---- Editor de tu jugador ------------------------------------------------------------------
    const yo = datos.yo, NOMBRE = { potencia: 'Potencia', control: 'Control', velocidad: 'Velocidad', resistencia: 'Resistencia' };
    const COMO = { camiseta: 'Camiseta', pantalon: 'Pantalón', piel: 'Piel', cabello: 'Pelo', pala: 'Pala' };
    const cambiado = () => { al.cambia('jugador'); };
    $('colores').append(...Object.keys(COLORES).map((c) => {
      const f = nodo('fieldset'), g = nodo('div', undefined, 'muestras'); f.append(nodo('legend', COMO[c]), g);
      Object.entries(COLORES[c]).forEach(([nombre, valor], i) => {
        const l = nodo('label'), n = nodo('input'), m = nodo('i'); Object.assign(n, { type: 'radio', name: 'j-' + c, value: valor, id: `${c}-${i}` }); n.setAttribute('aria-label', nombre); l.title = nombre; m.style.background = valor;
        n.addEventListener('change', () => { yo[c] = valor; cambiado(); }); l.append(n, m); g.append(l);
      });
      return f;
    }));
    $('fuertes').append(...FUERTES.map((k) => {
      const f = nodo('div', undefined, 'fuerte-n'), menos = nodo('button', '−'), mas = nodo('button', '+'), u = nodo('u'); for (let i = 0; i < 5; i++) u.append(nodo('i'));
      menos.id = k + '-menos'; mas.id = k + '-mas'; menos.setAttribute('aria-label', `Menos ${NOMBRE[k].toLowerCase()}`); mas.setAttribute('aria-label', `Más ${NOMBRE[k].toLowerCase()}`); u.setAttribute('role', 'img');
      menos.addEventListener('click', () => mover(k, -1)); mas.addEventListener('click', () => mover(k, 1)); f.append(nodo('span', NOMBRE[k]), menos, u, mas); return f;
    }));
    const sobran = () => TOTAL - FUERTES.reduce((n, k) => n + yo[k], 0);
    function mover(k, d) { if (yo[k] + d < 1 || yo[k] + d > 5 || (d > 0 && !sobran())) return; yo[k] += d; pintarEditor(); cambiado(); }
    $('j-nombre').addEventListener('input', () => { yo.nombre = $('j-nombre').value.trim().slice(0, 12); cambiado(); });
    $('j-dorsal').addEventListener('input', () => { const n = $('j-dorsal').value.replace(/\D/g, '').slice(0, 2); $('j-dorsal').value = n; if (n) { yo.dorsal = n; cambiado(); } });
    $('j-dorsal').addEventListener('blur', () => { $('j-dorsal').value = yo.dorsal; });
    for (const [campo, lee] of [['mano', Number], ['tipo', String], ['gorra', (v) => v || null]]) document.querySelectorAll(`input[name=j-${campo}]`).forEach((i) => i.addEventListener('change', () => { yo[campo] = lee(i.value); cambiado(); }));
    $('de-serie').addEventListener('click', () => { Object.assign(yo, P.perfil({ nombre: yo.nombre })); pintarEditor(); cambiado(); });
    function pintarEditor() {
      if (document.activeElement !== $('j-nombre')) $('j-nombre').value = yo.nombre; if (document.activeElement !== $('j-dorsal')) $('j-dorsal').value = yo.dorsal;
      marca('j-mano', yo.mano); marca('j-tipo', yo.tipo); marca('j-gorra', yo.gorra || ''); for (const c in COLORES) marca('j-' + c, yo[c]);
      const s = sobran();
      for (const k of FUERTES) { const f = $(k + '-mas').parentNode, u = f.querySelector('u'); [...u.children].forEach((i, n) => { i.className = n < yo[k] ? 'si' : ''; }); u.setAttribute('aria-label', `${yo[k]} de 5`); $(k + '-menos').disabled = yo[k] <= 1; $(k + '-mas').disabled = yo[k] >= 5 || !s; }
      $('sobran').textContent = s ? `Te ${s === 1 ? 'queda 1 punto' : `quedan ${s} puntos`} por repartir.` : 'Para subir uno, baja antes otro.';
    }

    // ---- Lo demás ------------------------------------------------------------------------------
    const resumen = (g) => { const m = g.marcador, s = (l) => l.join('-'); return `${m.formato === 'partido' && m.sets[0] + m.sets[1] ? s(m.sets) + ' en sets, ' : ''}${s(m.juegos)} en juegos`; };
    function pintar() {
      const h = ajustes.hoja, t = datos.torneo, vivo = t && !t.fin, medias = datos.medias, listo = document.body.classList.contains('lista');
      const enSala = !!datos.online?.dentro; document.querySelectorAll('.previo').forEach((d) => { d.hidden = (h === 'torneo' && !!vivo) || (h === 'online' && !datos.online?.manda); }); $('gente').hidden = h === 'torneo' && !!vivo;
      $('modo-contra').parentNode.hidden = h === 'torneo'; $('modo-contra').closest('.opciones').classList.toggle('dos', h === 'torneo');
      $('lado-leyenda').textContent = ajustes.modo === 'una' ? 'Tu lado' : 'Lado del jugador 1';
      const mando = al.mandos(); $('segundo').hidden = ajustes.modo === 'una';
      $('segundo').textContent = mando > 1 ? 'Dos mandos conectados: uno para cada uno.' : mando ? 'Jugador 1, teclado: WASD, Espacio, B, N y M. Jugador 2, el mando.' : 'Jugador 1: WASD, Shift izquierdo, Espacio, B, N y M. Jugador 2: flechas, Shift derecho, Enter (plano), Ç (remate), Ñ (dejada) y ´ (globo). Si conectáis un mando, será del 2.';
      const p = medias.partido; $('medias').hidden = h !== 'partido' || !p; if (p) { $('medias').querySelector('b').textContent = 'Partido a medias'; $('medias').querySelector('span').textContent = `${resumen(p)}. ${NIVEL[p.cfg.nivel]}`; }
      for (const b of pestanas) b.hidden = enSala && !['online', 'jugador'].includes(b.dataset.hoja); // dentro de una sala no se empieza otra cosa
      const o = h === 'online' ? datos.online?.boton() : { puede: true }; $('jugar').hidden = !o; $('jugar').disabled = !listo || !o?.puede;
      if (listo) $('jugar').textContent = h === 'online' ? o?.texto || '' : h === 'entreno' ? 'Entrenar' : h !== 'torneo' ? (p ? 'Empezar otro partido' : 'Jugar') : !vivo ? 'Empezar el torneo' : medias.torneo ? `Seguir ${LA_RONDA[t.ronda]}: ${resumen(medias.torneo)}` : `Jugar ${LA_RONDA[t.ronda]}`;
      for (const l of document.querySelectorAll('.lista-op label')) { const n = datos.marcas[l.querySelector('input').value]; l.querySelector('small').textContent = n ? `Mejor racha: ${n}` : ''; if (l.querySelector('input').checked) $('ejercicio-como').textContent = l.querySelector('span').textContent; }
      pintarTorneo(); pintarEditor(); pintarAjustes(); datos.online?.pintar();
    }
    $('hojas').querySelector(`[data-hoja="${ajustes.hoja}"]`) || (ajustes.hoja = 'partido');
    hoja(ajustes.hoja);

    // ---- Moverse con un mando --------------------------------------------------------------------
    function navegar(orden, panel) {
      const todos = [...panel.querySelectorAll('button:not([disabled]),input')].filter((n) => n.offsetParent && (n.type !== 'radio' || n.checked) && n.type !== 'text' && !(n.closest('#hojas') && n.tabIndex < 0)), en = document.activeElement, i = todos.indexOf(en);
      if (orden === 'aceptar') { (i < 0 ? panel.querySelector('.fuerte') : en.type === 'radio' ? panel.querySelector('.fuerte') : en).click(); return; }
      if ((orden === 'izquierda' || orden === 'derecha') && i >= 0) {
        const d = orden === 'derecha' ? 1 : -1;
        if (en.type === 'radio') { const g = [...document.querySelectorAll(`input[name="${en.name}"]`)].filter((n) => n.offsetParent), o = g[(g.indexOf(en) + d + g.length) % g.length]; o.focus(); o.click(); return; }
        if (en.closest('#hojas')) { const o = siguiente(en, d); hoja(o.dataset.hoja); o.focus(); return; }
      }
      if (orden === 'atras') return;
      const n = todos[(i < 0 ? 0 : i + (orden === 'arriba' || orden === 'izquierda' ? -1 : 1) + todos.length) % todos.length]; n?.focus(); n?.scrollIntoView({ block: 'nearest' });
    }

    return { hoja, otra, pintar, pintarEditor, navegar, llamar, LA_RONDA };
  };
})((globalThis.Padel ??= {}));

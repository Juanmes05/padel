// El menú: sus vistas, los ajustes, el cuadro del torneo y el editor de tu jugador. Pinta lo que hay en `datos` y avisa de lo que se elige.
(function (P) {
  const { COLORES, CUALIDADES, MIN, MAX, CATEGORIAS, RONDAS, parejaDe } = P;
  const nodo = (etiqueta, texto, clase) => { const n = document.createElement(etiqueta); if (texto !== undefined) n.textContent = texto; if (clase) n.className = clase; return n; };
  const NIVEL = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' }, DURA = { rapido: 'a 3 juegos', set: 'a 1 set', partido: 'al mejor de 3 sets' };
  const AJUSTE = { sonido: 'Sonido', voz: 'Voz del juez', repeticiones: 'Repeticiones' };
  // Los ajustes que se pueden cambiar en la pausa: cada pulsación pasa al siguiente.
  const VARIOS = { camara: ['Cámara', { normal: 'normal', cerca: 'cerca', alta: 'alta', tele: 'televisión' }], hora: ['Hora', { tarde: 'tarde', noche: 'noche' }] };
  const LA_RONDA = ['los cuartos', 'la semifinal', 'la final'];

  P.TEXTOS = { NIVEL, DURA };
  // Qué hace cada calidad: en el ordenador y en el móvil, donde no hay reflejos ni luz en el aire que quitar.
  const CALIDAD = { auto: ['Automática', 'El juego la ajusta solo para ir fluido, según lo que aguante tu equipo.', 'El juego la ajusta solo para ir fluido, según lo que aguante tu móvil.'],
    alta: ['Alta', 'Toda la nitidez y todos los efectos, aunque vaya más lento.', 'Toda la nitidez de tu pantalla. Gasta más batería.'],
    media: ['Media', 'Sin reflejos en el suelo y el cristal ni luz en el aire. Va más fluido.', 'Un poco menos de nitidez, y gasta menos que la alta.'],
    baja: ['Baja', 'Menos nitidez, sombras más sencillas y sin efectos. Para equipos justos.', 'Menos nitidez y sombras más sencillas. Es la que menos batería gasta.'] };

  // Las vistas: los seis botones de la izquierda y las que se abren desde ellos, con su padre.
  const TITULO = { partido: 'Partido', 'partido-nuevo': 'Nuevo partido', torneo: 'Torneo', 'torneo-nuevo': 'Nuevo torneo', 'torneo-curso': 'Tu torneo', entreno: 'Entrenar', online: 'Online', copa: 'Torneos', 'copa-curso': 'Tu torneo', amigos: 'Con amigos', jugador: 'Jugador', opciones: 'Opciones', controles: 'Controles', graficos: 'Gráficos' };
  const PADRE = { 'partido-nuevo': 'partido', 'torneo-nuevo': 'torneo', 'torneo-curso': 'torneo', copa: 'online', 'copa-curso': 'copa', amigos: 'online', controles: 'opciones', graficos: 'opciones' };

  // datos: { ajustes, yo, carrera, torneo, copa, medias, marcas, online }. al: { cambia(que) }
  P.crearMenu = function ({ $, datos, al }) {
    const { ajustes } = datos, marca = (nombre, valor) => { const i = [...document.querySelectorAll(`input[name="${nombre}"]`)].find((x) => x.value === String(valor)); if (i) i.checked = true; return !!i; };

    // ---- Opciones de partido -------------------------------------------------------------------
    $('categorias').append(...CATEGORIAS.map((c, i) => { const l = nodo('label'), n = nodo('input'); Object.assign(n, { type: 'radio', id: 'categoria-' + i, name: 'categoria', value: i, checked: !i }); l.append(n, nodo('b', `${c.nombre} categoría`), nodo('small'), nodo('small')); return l; }));
    for (const campo of ['equipos', 'modo', 'puesto', 'nivel', 'formato', 'ejercicio', 'hora', 'camara', 'calidad', 'reparto', 'categoria']) {
      if (!marca(campo, ajustes[campo])) ajustes[campo] = document.querySelector(`input[name=${campo}]:checked`).value;
      document.querySelectorAll(`input[name=${campo}]`).forEach((i) => i.addEventListener('change', () => { ajustes[campo] = i.value; cuadrar(); al.cambia('ajustes'); pintar(); }));
    }
    // Hay combinaciones que no existen: en el torneo no se juega en contra y, uno contra uno, no se puede ir juntos.
    function cuadrar() {
      const c = P.abiertas(P.mediaDe(datos.yo)) - 1; if (vista === 'copa' && !(ajustes.categoria <= c)) { ajustes.categoria = String(Math.max(0, c)); marca('categoria', ajustes.categoria); } // la suya se ha cerrado: la más alta a la que llega
      const m = vista === 'torneo-nuevo' && ajustes.modo === 'contra' ? 'una' : vista === 'partido-nuevo' && ajustes.equipos === 'solos' && ajustes.modo === 'juntos' ? 'contra' : ajustes.modo;
      if (m !== ajustes.modo) { ajustes.modo = m; marca('modo', m); }
    }
    function otra(k) { const l = Object.keys(VARIOS[k][1]); ajustes[k] = l[(l.indexOf(ajustes[k]) + 1) % l.length]; marca(k, ajustes[k]); al.cambia('ajustes'); pintarAjustes(); }
    $('ajustes-pausa').append(...Object.keys(VARIOS).map((k) => { const b = nodo('button'); b.dataset.varios = k; b.addEventListener('click', () => otra(k)); return b; }));
    $('ajustes-menu').append(...Object.keys(AJUSTE).map((k) => { const b = nodo('button'); b.dataset.ajuste = k; return b; }));
    const pintarAjustes = () => { pintarVarios(); pintarSiNo(); }, pintarSiNo = () => document.querySelectorAll('[data-ajuste]').forEach((b) => { const k = b.dataset.ajuste; b.textContent = `${AJUSTE[k]}: ${ajustes[k] ? 'sí' : 'no'}`; b.setAttribute('aria-pressed', !!ajustes[k]); });
    const pintarVarios = () => document.querySelectorAll('[data-varios]').forEach((b) => { const [que, son] = VARIOS[b.dataset.varios]; b.textContent = `${que}: ${son[ajustes[b.dataset.varios]]}`; });
    document.querySelectorAll('[data-ajuste]').forEach((b) => b.addEventListener('click', () => { ajustes[b.dataset.ajuste] = !ajustes[b.dataset.ajuste]; al.cambia('ajustes'); pintarAjustes(); }));

    // ---- Vistas --------------------------------------------------------------------------------
    // En vertical, en el móvil, no caben los botones y su contenido: `abierto` dice cuál de los dos se ve.
    const pestanas = [...document.querySelectorAll('#hojas button')], alLado = (b, d) => { const l = pestanas.filter((p) => !p.hidden); return l[(l.indexOf(b) + d + l.length) % l.length]; }, laDe = (h) => pestanas.find((b) => b.dataset.hoja === h);
    // Dentro de una sala no hay a dónde volver: Online es la sala.
    const padre = (v) => (v === 'amigos' && datos.online?.dentro ? undefined : PADRE[v]), raiz = (v) => { while (PADRE[v]) v = PADRE[v]; return v; };
    const estrecho = matchMedia('(max-width: 760px)'); let vista = null, abierto = false; // el mismo ancho que en la hoja de estilos
    const abrir = (si) => { abierto = si; document.body.dataset.abierto = si ? 'si' : 'no'; };
    function ir(v, si = true) {
      vista = v === 'online' && datos.online?.dentro ? 'amigos' : TITULO[v] ? v : 'partido'; const h = raiz(vista); ajustes.hoja = h; abrir(si); $('contenido').scrollTop = 0;
      for (const b of pestanas) if (b.dataset.hoja === h) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      for (const n of document.querySelectorAll('#menu [data-en]')) n.classList.toggle('va', n.dataset.en.split(' ').includes(vista));
      $('titulo').textContent = TITULO[vista];
      cuadrar(); al.cambia('hoja'); pintar();
    }
    // Vuelve un paso atrás. Desde uno de los seis botones, a la lista, si no se está viendo ya.
    function atras() { const p = padre(vista); if (p) { ir(p); $('titulo').focus({ preventScroll: true }); } else if (abierto) { abrir(false); laDe(raiz(vista)).focus({ preventScroll: true }); } }
    pestanas.forEach((b) => {
      b.addEventListener('click', () => { ir(b.dataset.hoja); if (estrecho.matches) $('titulo').focus({ preventScroll: true }); });
      b.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); alLado(b, d).focus(); } });
    });
    document.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => { ir(b.dataset.ir); $('titulo').focus({ preventScroll: true }); }));
    $('atras').addEventListener('click', atras);

    // ---- Torneo --------------------------------------------------------------------------------
    const llamar = (id) => (id === 'tu' ? (datos.yo.nombre ? `${datos.yo.nombre} y Marta` : 'Vosotros') : parejaDe(id).nombres.join(' y '));
    const deCopa = () => vista === 'copa' || vista === 'copa-curso', media = (id) => { const m = id === 'tu' ? P.mediaDe(datos.yo) : parejaDe(id).media; return deCopa() ? ` · ${m}` : ''; };
    function pintarTorneo() {
      const t = deCopa() ? datos.copa : datos.torneo, vivo = t && !t.fin, c = t && CATEGORIAS[t.cat], ya = c && datos.carrera.ganados[t.cat]; $('cuadro').replaceChildren(); $('rival').hidden = !vivo; $('torneo-fin').hidden = !t?.fin;
      if (t?.fin) $('torneo-fin').textContent = t.fin === 'campeon' ? c ? `¡Campeones de ${c.nombre}! ${ya > 1 ? `Ya van ${ya}.` : 'Es la primera vez.'}` : `¡Campeones! ${ajustes.titulos > 1 ? `Ya van ${ajustes.titulos} torneos.` : 'Primer torneo ganado.'}` : `En el último, eliminados en ${LA_RONDA[t.ronda]} contra ${llamar(t.rival)}.`;
      if (vivo) {
        const q = parejaDe(t.rival), titulo = nodo('h2', q.nombres.join(' y ')), color = nodo('i'); color.style.background = P.ropaPareja(q.id, datos.yo.camiseta)[0].camiseta; titulo.prepend(color);
        const lema = nodo('p'); lema.append(nodo('b', q.lema + '. '), q.como); if (q.media) titulo.append(` · ${q.media}`);
        $('rival').replaceChildren(nodo('span', `${RONDAS[t.ronda]} · ${c ? `${c.nombre} categoría` : NIVEL[t.nivel]}, ${DURA[t.formato]}`), titulo, lema);
      }
      if (!t) return;
      t.rondas.forEach((r, i) => {
        $('cuadro').append(nodo('h3', RONDAS[i]), ...r.map((p) => {
          const f = nodo('div', undefined, p.a === 'tu' ? 'mio' : ''), lado = (id) => nodo('span', llamar(id) + media(id), !p.gana ? '' : p.gana === id ? 'gana' : 'pierde');
          f.append(lado(p.a), nodo('span', p.sets ? p.sets.map((s) => s.join('-')).join(' ') : 'contra'), lado(p.b)); return f;
        }));
      });
    }

    // ---- Editor de tu jugador ------------------------------------------------------------------
    const yo = datos.yo, NOMBRE = { potencia: 'Potencia', control: 'Control', velocidad: 'Velocidad', resistencia: 'Resistencia', remate: 'Remate', defensa: 'Defensa' };
    const COMO = { camiseta: 'Camiseta', pantalon: 'Pantalón', piel: 'Piel', cabello: 'Pelo', pala: 'Pala' };
    const cambiado = () => { pintarCarnet(); al.cambia('jugador'); };
    $('colores').append(...Object.keys(COLORES).map((c) => {
      const f = nodo('fieldset'), g = nodo('div', undefined, 'muestras'); f.append(nodo('legend', COMO[c]), g);
      Object.entries(COLORES[c]).forEach(([nombre, valor], i) => {
        const l = nodo('label'), n = nodo('input'), m = nodo('i'); Object.assign(n, { type: 'radio', name: 'j-' + c, value: valor, id: `${c}-${i}` }); n.setAttribute('aria-label', nombre); l.title = nombre; m.style.background = valor;
        n.addEventListener('change', () => { yo[c] = valor; cambiado(); }); l.append(n, m); g.append(l);
      });
      return f;
    }));
    // Manteniendo el botón, sigue sumando o restando.
    function pulsar(b, hace) {
      let espera = 0, sigue = 0, van = 0; const para = () => { clearTimeout(espera); clearInterval(sigue); };
      b.addEventListener('pointerdown', () => { para(); van = 0; espera = setTimeout(() => { sigue = setInterval(() => { if (b.disabled) { para(); van = 0; } else { van++; hace(); } }, 80); }, 400); });
      for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, para);
      b.addEventListener('click', (e) => { if (!van || !e.detail) hace(); van = 0; });
    }
    $('fuertes').append(...CUALIDADES.map((k) => {
      const f = nodo('div', undefined, 'fuerte-n'), menos = nodo('button', '−'), mas = nodo('button', '+'), u = nodo('u'), barra = nodo('span', undefined, 'barra'); barra.append(nodo('i')); u.append(nodo('b'), barra);
      menos.id = k + '-menos'; mas.id = k + '-mas'; menos.setAttribute('aria-label', `Menos ${NOMBRE[k].toLowerCase()}`); mas.setAttribute('aria-label', `Más ${NOMBRE[k].toLowerCase()}`); u.setAttribute('role', 'img');
      pulsar(menos, () => mover(k, -1)); pulsar(mas, () => mover(k, 1)); f.append(nodo('span', NOMBRE[k]), menos, u, mas); return f;
    }));
    const sobran = () => P.puntosDe(datos.carrera.exp) - P.gastados(yo), cabe = (k, d) => (d < 0 ? yo[k] > MIN : P.cuesta(yo[k]) <= sobran());
    function mover(k, d) { if (!cabe(k, d)) return; yo[k] += d; pintarEditor(); al.cambia('cualidades'); }
    const puntos = (n) => (n === 1 ? '1 punto' : `${n} puntos`);
    // Tu media, tu nivel y lo que falta para el siguiente: en Online y en Jugador.
    function pintarCarnet() {
      const { exp } = datos.carrera, { nivel, tiene, pide, tope } = P.nivelDe(exp), s = sobran();
      for (const id of ['ver-jugador', 'carnet']) {
        const m = nodo('span', undefined, 'media'), d = nodo('div'), b = nodo('span', undefined, 'barra'), i = nodo('i'); m.append(nodo('b', P.mediaDe(yo)), 'media'); i.style.width = `${(100 * tiene) / pide}%`; b.append(i);
        d.append(nodo('strong', yo.nombre || 'Tu jugador'), b, nodo('small', `Nivel ${nivel}${tope ? ', el último' : ` · ${tiene} de ${pide} de experiencia`}`)); if (s && id === 'ver-jugador') d.append(nodo('small', `Tienes ${puntos(s)} por repartir`, 'hay')); $(id).replaceChildren(m, d);
      }
      const j = laDe('jugador'); if (s) { j.dataset.puntos = s; j.setAttribute('aria-label', `Jugador, ${puntos(s)} por repartir`); } else { delete j.dataset.puntos; j.removeAttribute('aria-label'); }
    }
    $('j-nombre').addEventListener('input', () => { yo.nombre = $('j-nombre').value.trim().slice(0, 12); cambiado(); });
    $('j-dorsal').addEventListener('input', () => { const n = $('j-dorsal').value.replace(/\D/g, '').slice(0, 2); $('j-dorsal').value = n; if (n) { yo.dorsal = n; cambiado(); } });
    $('j-dorsal').addEventListener('blur', () => { $('j-dorsal').value = yo.dorsal; });
    for (const [campo, lee] of [['mano', Number], ['tipo', String], ['gorra', (v) => v || null]]) document.querySelectorAll(`input[name=j-${campo}]`).forEach((i) => i.addEventListener('change', () => { yo[campo] = lee(i.value); cambiado(); }));
    $('de-serie').addEventListener('click', () => { Object.assign(yo, P.perfil({ nombre: yo.nombre }), Object.fromEntries(CUALIDADES.map((k) => [k, yo[k]]))); pintarEditor(); cambiado(); });
    function pintarEditor() {
      if (document.activeElement !== $('j-nombre')) $('j-nombre').value = yo.nombre; if (document.activeElement !== $('j-dorsal')) $('j-dorsal').value = yo.dorsal;
      marca('j-mano', yo.mano); marca('j-tipo', yo.tipo); marca('j-gorra', yo.gorra || ''); for (const c in COLORES) marca('j-' + c, yo[c]);
      const s = sobran();
      for (const k of CUALIDADES) { const f = $(k + '-mas').parentNode, u = f.querySelector('u'); u.querySelector('b').textContent = yo[k]; u.querySelector('i').style.width = `${(100 * (yo[k] - 30)) / (MAX - 30)}%`; u.setAttribute('aria-label', `${yo[k]} de ${MAX}`); $(k + '-menos').disabled = !cabe(k, -1); $(k + '-mas').disabled = !cabe(k, 1); }
      const caro = CUALIDADES.some((k) => P.cuesta(yo[k]) > 1); $('sobran').classList.toggle('hay', s > 0); $('sobran').textContent = (s ? `Te ${s === 1 ? 'queda 1 punto' : `quedan ${s} puntos`} por repartir.` : 'Para subir una, baja antes otra, o gana puntos en Online.') + (caro ? ' A partir de 85 cada punto cuesta 2; desde 90, 3, y desde 95, 4.' : ''); pintarCarnet();
    }

    // ---- Lo demás ------------------------------------------------------------------------------
    const resumen = (g) => { const m = g.marcador, s = (l) => l.join('-'); return `${m.formato === 'partido' && m.sets[0] + m.sets[1] ? s(m.sets) + ' en sets, ' : ''}${s(m.juegos)} en juegos`; };
    function pintar() {
      const t = deCopa() ? datos.copa : datos.torneo, vivo = t && !t.fin, { partido: p } = datos.medias, deT = datos.medias[deCopa() ? 'copa' : 'torneo'], listo = document.body.classList.contains('lista'), en = datos.online, online = vista === 'amigos', solos = ajustes.equipos === 'solos';
      for (const b of pestanas) b.hidden = !!en?.dentro && !['online', 'jugador', 'opciones'].includes(b.dataset.hoja); // dentro de una sala no se empieza otra cosa
      $('atras').classList.toggle('raiz', !padre(vista));
      // Partido y torneo: seguir el que haya a medias o empezar otro.
      const enCurso = (u, m) => `${LA_RONDA[u.ronda].replace(/^./, (l) => l.toUpperCase())} contra ${llamar(u.rival)}${m ? ` · ${resumen(m)}` : ''}`;
      $('continuar').hidden = !p; $('continuar').disabled = !listo; if (p) $('continuar').querySelector('small').textContent = `${resumen(p)} · ${p.cfg.solos ? '1 contra 1' : '2 contra 2'} · ${NIVEL[p.cfg.nivel]}`;
      $('seguir-torneo').hidden = !vivo; if (vivo) $('seguir-torneo').querySelector('small').textContent = enCurso(t, deT);
      const q = datos.copa, sigue = q && !q.fin, m = P.mediaDe(yo), van = P.abiertas(m); $('seguir-copa').parentNode.hidden = !sigue; $('ver-copa').querySelector('small').textContent = sigue ? `${CATEGORIAS[q.cat].nombre} categoría: ${enCurso(q, datos.medias.copa)}` : 'De 5ª a 1ª categoría. Se abren según tu media'; if (sigue) $('seguir-copa').querySelector('small').textContent = `${CATEGORIAS[q.cat].nombre} categoría. ${enCurso(q, datos.medias.copa)}`;
      CATEGORIAS.forEach((c, i) => { const n = $('categoria-' + i), [a, b] = n.parentNode.querySelectorAll('small'), g = datos.carrera.ganados[i]; n.disabled = i >= van; a.textContent = n.disabled ? `Se abre con ${c.abre} de media` : `Rivales de ${c.rivales - 3} a ${c.rivales + 4}`; b.textContent = g ? (g === 1 ? 'Ganado una vez' : `Ganado ${g} veces`) : ''; });
      for (const [seguir, nuevo, hay] of [['continuar', 'nuevo-partido', p], ['seguir-torneo', 'nuevo-torneo', vivo]]) { $(seguir).classList.toggle('fuerte', !!hay); $(nuevo).classList.toggle('fuerte', !hay); }
      const pierde = vista === 'partido-nuevo' ? p && 'Tienes un partido a medias. Si empiezas otro, se pierde.' : (vista === 'torneo-nuevo' || vista === 'copa') && vivo && 'Tienes un torneo en curso. Si empiezas otro, se pierde.'; $('pierde').hidden = !pierde; $('pierde').textContent = pierde || '';
      // Lo que se elige antes de jugar.
      document.querySelectorAll('.previo').forEach((d) => { d.hidden = online && !en?.manda; }); $('equipos-solos').disabled = online && !!en?.muchos;
      const fuera = { juntos: vista === 'partido-nuevo' && solos, contra: vista === 'torneo-nuevo' }; for (const m in fuera) $('modo-' + m).parentNode.hidden = fuera[m]; $('gente').querySelector('.opciones').classList.toggle('dos', fuera.juntos || fuera.contra);
      $('lado').hidden = vista === 'partido-nuevo' && solos; $('lado-leyenda').textContent = ajustes.modo === 'una' || deCopa() ? 'Tu lado' : 'Lado del jugador 1';
      const o = online ? en?.boton() : { puede: true }; $('jugar').hidden = !o; $('jugar').disabled = !listo || !o?.puede;
      const curso = !vivo ? 'Empezar otro torneo' : deT ? `Seguir ${LA_RONDA[t.ronda]}: ${resumen(deT)}` : `Jugar ${LA_RONDA[t.ronda]}`; $('jugar').classList.toggle('fuerte', !(vista === 'copa' && vivo));
      if (listo) $('jugar').textContent = { 'partido-nuevo': 'Jugar', 'torneo-nuevo': 'Empezar el torneo', 'torneo-curso': curso, copa: vivo ? 'Empezar otro torneo' : 'Empezar el torneo', 'copa-curso': curso, entreno: 'Entrenar', amigos: o?.texto }[vista] || '';
      for (const l of document.querySelectorAll('.lista-op label:has([name=ejercicio])')) { const n = datos.marcas[l.querySelector('input').value]; l.querySelector('small').textContent = n ? `Mejor racha: ${n}` : ''; if (l.querySelector('input').checked) $('ejercicio-como').textContent = l.querySelector('span').textContent; }
      const cal = CALIDAD[ajustes.calidad]; $('ver-graficos').querySelector('small').textContent = `Calidad ${cal[0].toLowerCase()}`; $('calidad-como').textContent = cal[matchMedia('(pointer: coarse)').matches ? 2 : 1];
      pintarTorneo(); pintarEditor(); pintarAjustes(); en?.pintar();
    }
    ir(laDe(ajustes.hoja) ? ajustes.hoja : 'partido', false);

    // ---- Moverse con un mando --------------------------------------------------------------------
    function navegar(orden, panel) {
      const todos = [...panel.querySelectorAll('button:not([disabled]),input:not(:disabled)')].filter((n) => n.offsetParent && (n.type !== 'radio' || n.checked) && n.type !== 'text'), en = document.activeElement, i = todos.indexOf(en), enLista = !!en?.closest?.('#hojas'), dentro = (n) => !!n.closest('#contenido'), enLoSuyo = !!en && dentro(en);
      const poner = (n) => { n?.focus(); n?.scrollIntoView({ block: 'nearest' }); };
      if (orden === 'atras') { if (panel.id === 'menu') atras(); return; }
      if (orden === 'aceptar') { (i < 0 || en.type === 'radio' ? todos.find((n) => n.matches('.fuerte')) || todos[0] : en)?.click(); return; }
      if ((orden === 'izquierda' || orden === 'derecha') && (i >= 0 || enLoSuyo)) {
        const d = orden === 'derecha' ? 1 : -1;
        if (en.type === 'radio') { const g = [...document.querySelectorAll(`input[name="${en.name}"]`)].filter((n) => n.offsetParent && !n.disabled), o = g[(g.indexOf(en) + d + g.length) % g.length]; o.focus(); o.click(); return; }
        if (panel.id === 'menu') { if (enLista && d > 0) poner(todos.find(dentro)); else if (!enLista && d < 0 && todos.some((n) => !dentro(n))) poner(laDe(ajustes.hoja)); return; } // de los seis botones a lo suyo, y vuelta
      }
      const l = enLista || enLoSuyo ? todos.filter((n) => dentro(n) === enLoSuyo) : todos, k = l.indexOf(en); // arriba y abajo no saltan de una parte a la otra
      if (k < 0 && enLoSuyo) { poner(l.find((n) => n.id !== 'atras')); return; } // recién abierta la vista: a su primera opción
      poner(l[(k < 0 ? 0 : k + (orden === 'arriba' || orden === 'izquierda' ? -1 : 1) + l.length) % l.length]);
    }

    return { ir, atras, get vista() { return vista; }, get retrato() { return vista === 'jugador' && (abierto || !estrecho.matches); }, otra, pintar, pintarEditor, navegar, llamar, LA_RONDA };
  };
})((globalThis.Padel ??= {}));

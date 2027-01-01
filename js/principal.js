// Une todo: ajustes y partidos guardados, marcador en pantalla, estados, partidos en línea y bucle del juego.
(function (P) {
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
  const { Partido, Marcador, Torneo, ELENCO, FORMATOS, NIVELES } = P;
  const $ = (id) => document.getElementById(id);

  // ---- Lo que se guarda en este navegador ----------------------------------------------------
  const leer = (k, si) => { try { return JSON.parse(localStorage.getItem('padel-' + k)) ?? si; } catch { return si; } };
  const guardar = (k, v) => { try { if (v === null) localStorage.removeItem('padel-' + k); else localStorage.setItem('padel-' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
  const ajustes = { nivel: 'normal', formato: 'rapido', puesto: 'drive', modo: 'una', equipos: 'dobles', reparto: 'propio', categoria: '0', ejercicio: 'remate', hora: 'tarde', camara: 'normal', calidad: 'auto', hoja: 'partido', sonido: true, voz: true, repeticiones: true, torneos: 0, titulos: 0, ...leer('ajustes', {}) };
  // Una partida guardada: { cfg, marcador, energias, datos }. Hay sitio para una suelta, otra del torneo y otra del torneo por categorías (`copa`).
  const vale = (g) => { const m = g?.marcador, dos = (l) => Array.isArray(l) && l.length === 2 && l.every(Number.isInteger); return m && NIVELES[g.cfg?.nivel] && FORMATOS[m.formato] && dos(m.puntos) && dos(m.juegos) && dos(m.sets) && !m.ganador ? g : null; };
  // La carrera: la experiencia y los torneos ganados de cada categoría. Las cualidades van con el jugador, y no pueden sumar más de lo que ha ganado.
  const guardadas = leer('partidas', {}), carrera = P.carrera(leer('carrera', {})), elTorneo = (k) => { const d = leer(k, null), t = d && Torneo.de(d); return t && (k === 'copa') === (t.cat !== undefined) ? t : null; };
  const datos = { ajustes, yo: P.perfil(leer('jugador', {}), P.puntosDe(carrera.exp)), carrera, torneo: elTorneo('torneo'), copa: elTorneo('copa'), medias: { partido: vale(guardadas.partido), torneo: vale(guardadas.torneo), copa: vale(guardadas.copa) }, marcas: leer('entrenos', {}) };
  const deCuadro = (tipo) => tipo === 'torneo' || tipo === 'copa'; // los que tienen un cuadro detrás
  for (const k of ['torneo', 'copa']) if (!datos[k] || datos[k].fin || datos.medias[k]?.cfg.rival !== datos[k].rival) datos.medias[k] = null;

  let estado = 'menu', partido = null, cfg = null, escena = null;
  let llegada = 0, reloj = 0; // cuándo se entró en el estado actual; segundos de juego
  let enlinea = null; // la sala de los partidos en línea
  let repite = 0, ultimaRepeticion = -99, luego = null; // cuándo toca la repetición, cuándo fue la última y qué viene cuando acabe el partido

  const sonido = P.crearSonido(ajustes);
  const entrada = P.crearEntrada({ $, jugando: () => estado === 'juego', alMando });
  const menu = P.crearMenu({ $, datos, al: {
    cambia(que) {
      if (que === 'jugador' || que === 'cualidades') { guardar('jugador', datos.yo); if (que === 'jugador') vestir(); enlinea?.perfil(); return; }
      guardar('ajustes', ajustes); if (que === 'ajustes') { sonido.poner(); escena?.cambiarHora(ajustes.hora); escena?.ponerCamara(ajustes.camara); escena?.ponerCalidad(ajustes.calidad); enlinea?.opciones(); }
    },
  } });
  const pantalla = P.crearPantalla({ $, ajustes, guardar: () => guardar('ajustes', ajustes) });
  addEventListener('gamepaddisconnected', () => { if (estado === 'juego' && cfg.modo !== 'una') pausar(); });

  // ---- En línea --------------------------------------------------------------------------------
  // Quien crea la sala lleva el partido de verdad (`casa`); los demás ven su espejo y le piden las pausas.
  const enRed = () => (estado !== 'menu' && cfg?.tipo === 'online' ? enlinea.sala : null);
  enlinea = datos.online = P.crearEnLinea({ $, datos, al: {
    cambia: () => menu.pintar(),
    nombre(n) { datos.yo.nombre = n; guardar('jugador', datos.yo); menu.pintarEditor(); enlinea.perfil(); },
    invitado(codigo) { if (estado === 'menu' && escena) { menu.ir('amigos'); enlinea.entrar(codigo); } },
    empieza(p) { const s = enlinea.sala; comenzar({ tipo: 'online', nivel: s.nivel, formato: s.formato, puesto: p.yo.puesto, modo: 'una', solos: p.solos }, p); },
    equipos(texto) { if (enRed()) { vestir(); pintarMarcador(); avisar(texto, '', 1800); } },
    pausa(quien) { const s = enRed(); if (!s || estado === 'final' || (s.casa && estado === 'pausa')) return; dejarRepeticion(); parar(quien === s.nombre(s.mio.asiento) ? '' : quien); if (s.casa) s.pausar(quien); },
    sigue() { const s = enRed(); if (!s) return; if (s.casa) { if (!document.hidden) { if (estado === 'pausa') seguir(); else acabarRepeticion(); } } else if (estado === 'pausa' || estado === 'repeticion') { dejarRepeticion(); jugar(); } },
    repite() { if (enRed() && estado === 'juego') repetirJugada(); },
    vuelve() { if (cfg?.tipo === 'online') salir(); },
    fuera() { if (estado !== 'menu' && cfg?.tipo === 'online') salir(); else menu.pintar(); },
  } });

  // ---- Ropa ----------------------------------------------------------------------------------
  // Tu figura puede no ser ninguna de las cuatro de siempre: se hace aparte y, mientras tanto, se ve la más parecida.
  const hechos = new Map(), PARECIDO = { 'hombre-cinta': 0, 'mujer-cinta': 1, 'hombre-gorra': 2, 'hombre-null': 3, 'mujer-gorra': 1, 'mujer-null': 1 };
  function cuerpoDe({ tipo, gorra }) {
    const k = `${tipo}-${gorra}`; if (PARECIDO[k] < 2 && gorra === 'cinta') return PARECIDO[k];
    if (!hechos.has(k)) { hechos.set(k, null); P.cuerpo.fabricar([{ tipo, gorra, pelo: tipo === 'mujer' ? 'coleta' : 'corto', escala: 1.6 }]).then(([c]) => { hechos.set(k, c); vestir(); }); }
    return hechos.get(k) || PARECIDO[k];
  }
  function vestir() {
    if (!escena) return;
    const { yo } = datos, c = estado === 'menu' ? null : cfg, sala = enRed();
    if (sala?.mio) { const r = P.vestirSala(sala); P.ordenDe(sala.mio.asiento).forEach((a, i) => { const { ropa, perfil, mano, bot } = r[a]; escena.vestir(i, { ...ropa, cuerpo: perfil ? cuerpoDe(perfil) : bot }, mano); }); return; }
    const rivales = c?.rival ? P.ropaPareja(c.rival, yo.camiseta) : [2, 3].map((i) => ({ ...ELENCO[i], camiseta: P.distinta(ELENCO[i].camiseta, yo.camiseta, '#e0a32e') }));
    const manos = c?.rival ? P.rasgosPareja(c.rival, c.nivel).map((r) => r.mano) : [1, 1];
    escena.vestir(0, { ...P.ropaDe(yo), cuerpo: cuerpoDe(yo) }, yo.mano); escena.vestir(1, { ...ELENCO[1], camiseta: yo.camiseta, cuerpo: 1 });
    rivales.forEach((r, i) => escena.vestir(2 + i, r, manos[i]));
  }

  // ---- Marcador y avisos ---------------------------------------------------------------------
  // Cómo se llama cada pareja al acabar y cómo la nombra el juez.
  function nombres() {
    const { nombre } = datos.yo, sala = enRed(), { solos } = partido;
    if (sala?.mio && solos) { const [yo, , otro] = sala.equipo(), n = [yo.nombre, otro.perfil ? otro.nombre : 'Rival']; return { pantalla: n, voz: [n[0], otro.perfil ? n[1] : 'el rival'] }; }
    if (sala?.mio) { const e = sala.equipo(), par = (a, b) => `${a.nombre} ${/^h?[ií](?![aeo])/i.test(b.nombre) ? 'e' : 'y'} ${b.nombre}`, hay = e[2].perfil || e[3].perfil; return { pantalla: [par(e[0], e[1]), hay ? par(e[2], e[3]) : 'Rivales'], voz: [par(e[0], e[1]), hay ? par(e[2], e[3]) : 'los rivales'] }; }
    if (cfg.modo === 'contra') return { pantalla: [nombre || 'Jugador 1', 'Jugador 2'], voz: [nombre || 'el jugador uno', 'el jugador dos'] };
    if (solos) return { pantalla: [nombre || 'Tú', 'Rival'], voz: [nombre || 'ti', 'el rival'] };
    const r = cfg.rival && menu.llamar(cfg.rival); return { pantalla: [menu.llamar('tu'), r || 'Rivales'], voz: [nombre ? menu.llamar('tu') : 'vosotros', r || 'los rivales'] };
  }
  // En el marcador, cada pareja con las iniciales de los dos: MES/ELE. A quien lleva el ordenador se le llama igual que en línea.
  function enCorto() {
    const { nombre } = datos.yo, sala = enRed(), { solos } = partido, B = P.BOTS;
    const n = sala?.mio ? sala.equipo().map((e) => P.iniciales(e.nombre)) : [P.iniciales(nombre) || (cfg.modo === 'una' ? 'TÚ' : 'J1'), cfg.modo === 'juntos' ? 'J2' : P.iniciales(B[1]), ...(cfg.rival ? P.parejaDe(cfg.rival).nombres : [B[2], B[3]]).map(P.iniciales)];
    if (cfg.modo === 'contra') n[2] = 'J2';
    return solos ? [n[0], n[2]] : [`${n[0]}/${n[1]}`, `${n[2]}/${n[3]}`];
  }
  function pintarMarcador() {
    const m = partido.marcador, sets = m.f.sets > 1, juegos = m.ganador ? m.historial.at(-1) : m.juegos, n = enCorto();
    for (const [id, i] of [['tu', 0], ['rival', 1]]) {
      const q = i ? -1 : 1, fila = $('fila-' + id);
      fila.classList.toggle('saca', partido.sacador.id === q); fila.children[1].textContent = n[i];
      fila.querySelector('.sets').textContent = sets ? m.sets[i] : '';
      fila.querySelector('.juegos').textContent = juegos[i];
      fila.querySelector('.puntos').textContent = m.ganador ? '' : m.texto(q);
    }
    $('marcador').classList.toggle('con-sets', sets);
    $('extra').textContent = m.desempate ? 'Desempate' : m.oro ? 'Punto de oro' : '';
  }
  const EJERCICIO = { remate: 'Remates', bandeja: 'Bandejas', vibora: 'Víboras', globo: 'Globos', dejada: 'Dejadas', cristal: 'Salida de cristal', contrapared: 'Contrapared', puerta: 'Salir por la puerta' };
  function pintarPractica() { const q = partido.ensayos; $('practica').querySelector('b').textContent = !q.n ? EJERCICIO[partido.entreno] : q.racha > 1 ? `${q.racha} seguidas` : `${q.bien} de ${q.n}`; $('practica').querySelector('span').textContent = q.racha > 1 ? `${q.bien} de ${q.n} bien` : `Mejor racha: ${datos.marcas[partido.entreno] || 0}`; }

  // Cada persona tiene su columna de avisos; la segunda se copia de la primera. Su energía es el aro que la rodea en la pista (escena.js).
  const avisos = (() => { const a = document.querySelector('.indica'), b = a.cloneNode(true); b.dataset.de = 1; b.hidden = true; a.after(b); return [a, b]; })();
  let finAviso = 0;
  function avisar(titulo, detalle, ms = 1700, clase = '') {
    const a = $('aviso'); a.querySelector('strong').textContent = titulo; a.querySelector('span').textContent = detalle || '';
    a.className = 'ver ' + clase; clearTimeout(finAviso); finAviso = setTimeout(() => { a.className = ''; }, ms);
  }

  const EFECTO = { por3: '¡Por 3!', por4: '¡Por 4!', vuelve: '¡Te la has traído!' };
  // Durante un partido no sale ningún cartel: el tanteo lo llevan el marcador y la voz del juez. Los carteles son de los entrenamientos.
  function narrar(e) {
    const sala = enRed();
    if (e.tipo === 'ensayo') {
      const q = partido.ensayos, k = partido.entreno; if (q.mejor > (datos.marcas[k] || 0)) { datos.marcas[k] = q.mejor; guardar('entrenos', datos.marcas); }
      avisar(e.titulo || EFECTO[e.efecto], e.detalle, 1300, e.bien ? 'bien' : ''); pintarPractica(); return;
    }
    if (cfg.tipo !== 'entreno') sonido.decir(P.cantar(e, partido.marcador, nombres().voz), e.tipo === 'punto' ? 900 : 350);
    if (e.tipo === 'punto') {
      pintarMarcador(); guardarPartida();
      // Lo mejor se repite a cámara lenta en cuanto acaba la jugada. Los remates por 3 son más corrientes: solo de vez en cuando.
      const hace = reloj - ultimaRepeticion; if (ajustes.repeticiones && (!sala || sala.casa) && ((hace > 12 && (e.efecto === 'por4' || e.efecto === 'vuelve' || e.puerta || e.golpes >= 18)) || (hace > 45 && e.efecto === 'por3'))) repite = reloj + 1.05;
    } else if (e.tipo === 'listo' && !e.ensayo) pintarMarcador();
    else if (e.tipo === 'final') terminar(e.gana);
  }

  // ---- Partidos --------------------------------------------------------------------------------
  const deFondo = () => new Partido({ nivel: 'normal', formato: 'partido', demo: true });
  // Para el editor: tu jugador quieto en la pista, mirando a la red.
  const posando = () => { const p = deFondo(); p.fase = 'fin'; p.pausa = Infinity; Object.assign(p.yo, { x: 0, z: 5.2, vx: 0, vz: 0 }); Object.assign(p.bola, { x: 0, y: 1.5, z: -4, vx: 0, vy: 0, vz: 0 }); return p; };
  const pose = posando(); partido = deFondo();

  const poner = (nuevo) => { estado = nuevo; llegada = performance.now(); document.body.dataset.estado = nuevo; $('pausar').setAttribute('aria-label', nuevo === 'pausa' ? 'Reanudar' : 'Pausa'); entrada.soltar(); if (nuevo !== 'juego' && nuevo !== 'repeticion') sonido.callar(); };
  // tipo: 'partido', 'torneo' o 'entreno'. `resto`: marcador, energías y datos, si se sigue uno guardado.
  function empezar(c, resto = {}) {
    // Lo que has mejorado cuenta en los torneos por categorías, donde tu pareja va a la par que tú. En lo demás se juega con el mismo estilo y 60 de media.
    const { yo } = datos, rasgos = [...(c.tipo === 'copa' ? [P.rasgosDe(yo), { cal: P.calDe(P.mediaDe(yo)) }] : [P.rasgosDe(P.igualar(yo)), {}]), ...(c.rival ? P.rasgosPareja(c.rival, c.nivel, c.ronda) : [])];
    comenzar(c, new Partido({ nivel: c.nivel, formato: c.formato, puesto: c.puesto, modo: c.modo, solos: !!c.solos, entreno: c.entreno || null, rasgos, marcador: resto.marcador, energias: resto.energias, datos: resto.datos }));
  }
  function comenzar(c, nuevo) {
    cfg = c; partido = nuevo; const n = partido.personas.length, hud = $('hud'); entrada.ponerPersonas(n); hud.className = [n > 1 ? 'dos ' + c.modo : '', c.entreno ? 'entreno' : '', c.tipo === 'online' ? 'online' : ''].join(' ').trim();
    avisos[1].hidden = n < 2; $('practica').hidden = !c.entreno;
    $('aviso').className = ''; repite = 0; luego = null; ultimaRepeticion = -99; escena.dejarRepeticion(); poner('juego'); vestir(); pintarMarcador(); if (c.entreno) pintarPractica();
    guardarPartida(); $('lienzo').focus({ preventScroll: true });
  }
  const deAjustes = (tipo) => ({ tipo, nivel: ajustes.nivel, formato: ajustes.formato, puesto: ajustes.puesto, modo: ajustes.modo });
  const deTorneo = (tipo) => { const t = datos[tipo]; return { tipo, nivel: t.nivel, formato: t.formato, puesto: t.puesto, modo: t.modo, rival: t.rival, ronda: t.ronda }; };
  const seSigue = (tipo) => tipo === 'partido' || deCuadro(tipo); // los que se guardan para otro día
  const seguirGuardado = (g) => empezar({ ...g.cfg, formato: g.marcador.formato }, g);

  // Se guarda tras cada punto, al pausar y al cerrar: se vuelve al último punto jugado.
  const foto = () => ({ cfg, marcador: { ...partido.marcador }, energias: partido.todos.map((j) => j.energia), datos: partido.datos });
  function guardarPartida() {
    if (!cfg || !seSigue(cfg.tipo) || estado === 'menu') return;
    datos.medias[cfg.tipo] = partido.marcador.ganador ? null : structuredClone(foto()); guardar('partidas', datos.medias);
  }
  addEventListener('pagehide', guardarPartida);
  document.addEventListener('visibilitychange', () => { if (document.hidden && (estado === 'juego' || estado === 'repeticion')) { acabarRepeticion(); pausar(); } });

  // `quien`: quién ha parado un partido en línea, si no has sido tú.
  function parar(quien) {
    guardarPartida(); const s = enRed(); $('guardado').textContent = s ? (quien ? `Ha parado ${quien}. ` : '') + 'La pausa es para todos.' : 'El partido queda guardado: puedes seguirlo otro día.'; $('guardado').hidden = cfg.tipo === 'entreno';
    rotularSalida(s); poner('pausa'); $('seguir').focus({ preventScroll: true });
  }
  const rotularSalida = (s) => document.querySelectorAll('.salir').forEach((b) => { b.textContent = !s ? 'Volver al menú' : s.casa ? 'Volver todos a la sala' : 'Salir de la sala'; });
  function pausar() { if (estado !== 'juego') return; parar(); enRed()?.pausar(); }
  const jugar = () => { poner('juego'); $('lienzo').focus({ preventScroll: true }); };
  function seguir() { const s = enRed(); s?.seguir(); if (!s || s.casa) jugar(); else $('guardado').textContent = `Esperando a ${s.nombre(s.gente[0].asiento)}…`; } // desde fuera se pide y se espera a que siga el partido de verdad
  function salir(vista = cfg.tipo === 'online' ? 'amigos' : cfg.tipo) { guardarPartida(); partido = deFondo(); entrada.ponerPersonas(1); escena.dejarRepeticion(); poner('menu'); vestir(); menu.ir(vista); }

  // La experiencia del partido que acaba de terminar. Solo dan los torneos por categorías y, poca, los partidos con amigos.
  function progresar(gano, s, premio) {
    const caja = $('final-exp'); caja.hidden = cfg.tipo !== 'copa' && !s; if (caja.hidden) return;
    const mia = P.mediaDe(datos.yo), otros = s && s.equipo().slice(2).filter((_, i) => !s.solos || !i).map((e) => (s.iguales ? mia : e.perfil ? P.mediaDe(e.perfil) : P.MEDIA[s.nivel]));
    const rival = s ? otros.reduce((a, b) => a + b, 0) / otros.length : P.parejaDe(cfg.rival).media, antes = P.nivelDe(carrera.exp).nivel, n = premio + P.experiencia({ gano, formato: partido.marcador.formato, mia, rival, amigos: !!s });
    carrera.exp += n; guardar('carrera', carrera); const { nivel, tiene, pide, tope } = P.nivelDe(carrera.exp), sobran = P.puntosDe(carrera.exp) - P.gastados(datos.yo);
    caja.querySelector('b').textContent = `+${n} de experiencia`; caja.querySelector('i').style.width = `${(100 * tiene) / pide}%`;
    caja.querySelector('p').textContent = nivel > antes ? `¡Subes al nivel ${nivel}! Tienes ${sobran} puntos para repartir en Jugador.` : tope ? `Nivel ${nivel}, el último.` : `Nivel ${nivel}. Te faltan ${pide - tiene} para el siguiente.`;
  }

  function terminar(gana) {
    const m = partido.marcador, d = partido.datos, gano = gana === 1, n = nombres().pantalla; let titulo = partido.solos ? (gano ? '¡Has ganado!' : 'Gana el rival') : gano ? '¡Habéis ganado!' : 'Ganan los rivales', sigue = 'Jugar la revancha', texto = '';
    if (cfg.modo === 'contra') titulo = `Gana ${n[gano ? 0 : 1]}`;
    let premio = 0;
    if (deCuadro(cfg.tipo)) {
      const t = datos[cfg.tipo], c = P.CATEGORIAS[t.cat], r = t.anotar(gano, m.historial); if (r === 'campeon') { if (c) { carrera.ganados[t.cat]++; premio = c.premio; } else ajustes.titulos++; } guardar(cfg.tipo, t); guardar('ajustes', ajustes);
      titulo = r === 'campeon' ? (c ? `¡Campeones de ${c.nombre}!` : '¡Campeones!') : r === 'sigue' ? `¡A ${menu.LA_RONDA[t.ronda]}!` : `Eliminados en ${menu.LA_RONDA[t.ronda]}`; sigue = r === 'sigue' ? `Jugar ${menu.LA_RONDA[t.ronda]}` : 'Ver el cuadro';
      texto = r === 'sigue' ? `Os toca ${menu.llamar(t.rival)}: ${P.parejaDe(t.rival).lema.toLowerCase()}.` : r === 'campeon' ? 'Tres partidos, tres victorias. El torneo es vuestro.' : `${n[1]} siguen adelante.`;
    }
    const s = enRed(); if (s && !gano && !/^Rival/.test(n[1])) titulo = `${partido.solos ? 'Gana' : 'Ganan'} ${n[1]}`;
    if (s && !s.casa) texto = `Si ${s.nombre(s.gente[0].asiento)} pone la revancha, empieza sola.`;
    guardarPartida(); progresar(gano, s, premio); rotularSalida(s); $('revancha').hidden = !!s && !s.casa;
    $('final-titulo').textContent = titulo; $('revancha').textContent = sigue; $('final-torneo').textContent = texto; $('final-torneo').hidden = !texto;
    $('final-sets').textContent = m.historial.map(([a, b]) => `${a}-${b}`).join('   ');
    const filas = [['Puntos ganados', d.ganados[0], d.ganados[1]], ['Saques directos', d.directos[0], d.directos[1]], ['Remates por 3, por 4 o traídos', d.efectos[0], d.efectos[1]]];
    $('final-datos').replaceChildren(...filas.map(([n, a, b]) => {
      const f = document.createElement('div');
      for (const t of [a, n, b]) { const s = document.createElement('span'); s.textContent = t; f.append(s); }
      return f;
    }));
    const e = partido.personas.map((j) => Math.round(j.energia * 100) + ' %');
    $('final-peloteo').textContent = `Peloteo más largo: ${d.peloteoMax} golpes. ${e.length > 1 ? `Resistencia al acabar: ${e.join(' y ')}` : `Acabas con el ${e[0]} de resistencia`}`;
    luego = { en: reloj + 1.6, hacer() { poner('final'); if (!$('revancha').hidden) $('revancha').focus({ preventScroll: true }); } };
  }

  // ---- Repeticiones ------------------------------------------------------------------------------
  function repetirJugada() { repite = 0; ultimaRepeticion = reloj; if (escena.repetir()) { $('aviso').className = ''; const s = enRed(); if (s?.casa) s.repetir(); poner('repeticion'); } }
  function dejarRepeticion() { if (estado !== 'repeticion') return; escena.dejarRepeticion(); jugar(); if (luego) luego.en = reloj; }
  // En línea se repite a la vez para todos, y se sigue cuando sigue quien lleva el partido.
  function acabarRepeticion() { if (estado !== 'repeticion') return; dejarRepeticion(); const s = enRed(); if (s?.casa) s.seguir(); }
  const saltar = () => { if (performance.now() - llegada > 350) { acabarRepeticion(); const s = enRed(); if (s && !s.casa) s.seguir(); } };
  $('repeticion').addEventListener('click', saltar);

  // ---- Botones y teclas --------------------------------------------------------------------------
  $('jugar').addEventListener('click', () => {
    sonido.abrir(); const v = menu.vista;
    if (v === 'amigos') enlinea.pulsar();
    else if (v === 'entreno') empezar({ ...deAjustes('entreno'), modo: 'una', entreno: ajustes.ejercicio });
    else if (v === 'partido-nuevo') empezar({ ...deAjustes('partido'), solos: ajustes.equipos === 'solos' });
    else if (v === 'torneo-nuevo') { datos.torneo = new Torneo({ ...deAjustes('torneo'), edicion: ++ajustes.torneos }); datos.medias.torneo = null; guardar('torneo', datos.torneo); guardar('partidas', datos.medias); guardar('ajustes', ajustes); menu.ir('torneo-curso'); }
    else if (v === 'copa') { const cat = +ajustes.categoria, { nivel } = P.CATEGORIAS[cat]; datos.copa = new Torneo({ nivel, formato: ajustes.formato, puesto: ajustes.puesto, cat, edicion: 2 }); datos.medias.copa = null; guardar('copa', datos.copa); guardar('partidas', datos.medias); menu.ir('copa-curso'); }
    else { const k = v === 'copa-curso' ? 'copa' : 'torneo'; if (!datos[k] || datos[k].fin) menu.ir(k === 'copa' ? 'copa' : 'torneo-nuevo'); else if (datos.medias[k]) seguirGuardado(datos.medias[k]); else empezar(deTorneo(k)); }
  });
  $('continuar').addEventListener('click', () => { sonido.abrir(); seguirGuardado(datos.medias.partido); });
  $('revancha').addEventListener('click', () => { sonido.abrir(); if (cfg.tipo === 'online') enlinea.pulsar(); else if (!deCuadro(cfg.tipo)) empezar(cfg); else if (datos[cfg.tipo].fin) salir(cfg.tipo + '-curso'); else empezar(deTorneo(cfg.tipo)); });
  $('seguir').addEventListener('click', () => { sonido.abrir(); seguir(); });
  for (const id of ['jugar', 'continuar', 'revancha', 'seguir']) $(id).addEventListener('click', () => { if (estado !== 'menu') pantalla.alJugar(); }); // lo que solo cambia de vista en el menú no es jugar
  let tocado = 0; const alternar = () => { const t = performance.now(); if (t - tocado < 350) return; tocado = t; if (estado === 'pausa') $('seguir').click(); else pausar(); }; // para y sigue; un mismo toque no cuenta dos veces
  $('pausar').addEventListener('click', alternar);
  $('pausar').addEventListener('pointerup', (e) => { if (!e.isPrimary) alternar(); }); // con otro dedo en la palanca, el móvil no lo da por pulsado
  document.querySelectorAll('.salir').forEach((b) => b.addEventListener('click', () => { const s = enRed(); if (s && !s.casa) { enlinea.dejar(); return; } salir(); s?.volver(); }));
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => sonido.abrir(), { once: true }); // quien entra por un enlace no pulsa «Jugar», y sin un gesto suyo el navegador no deja sonar nada
  $('botonera').addEventListener('click', () => { if (estado === 'juego') $('lienzo').focus({ preventScroll: true }); });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Quien aún aporrea el espacio al acabar el partido no debe lanzar la revancha sin ver el resultado.
    if ((e.code === 'Space' || e.code === 'Enter') && estado === 'final' && performance.now() - llegada < 900) e.preventDefault();
    if (estado === 'repeticion') { if (!e.repeat && ['Space', 'Enter', 'Escape', 'KeyP'].includes(e.code)) { e.preventDefault(); saltar(); } return; }
    if (e.code === 'Escape' && !e.repeat && estado === 'menu') { menu.atras(); return; }
    if (e.code === 'KeyC' && !e.repeat && (estado === 'juego' || estado === 'pausa')) { menu.otra('camara'); return; }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (estado === 'juego') pausar(); else if (estado === 'pausa') seguir(); }
  });
  function alMando(orden) {
    if (orden === 'camara') { if (estado === 'juego' || estado === 'pausa') menu.otra('camara'); return; }
    if (estado === 'juego') { if (orden === 'pausa') pausar(); return; }
    if (estado === 'repeticion') { saltar(); return; }
    if (estado === 'pausa' && (orden === 'pausa' || orden === 'atras')) { seguir(); return; }
    if (estado === 'final' && performance.now() - llegada < 900) return;
    menu.navegar(orden === 'pausa' ? 'aceptar' : orden, $(estado === 'menu' ? 'menu' : estado));
  }

  // ---- Bucle ---------------------------------------------------------------------------------------
  const AYUDA = { remate: (r) => `Mantén ${r.remate}: ${r.tactil ? 'sin deslizar te la traes, si estás cerca de la red; deslizando a un lado, por 3, y arriba,' : 'sin apuntar te la traes, si estás cerca de la red; a un lado por 3 y arriba'} por 4`, bandeja: (r) => `Aprieta ${r.plano} tarde y suelta al cerrarse el aro: al fondo y sin fuerza`, vibora: (r) => `Mantén ${r.plano} hasta que se encienda «víbora» y suelta al cerrarse el aro`, globo: () => 'Prepara un globo: cuanto más mantienes, más alto y más hondo. En rojo, se va', dejada: () => 'Prepara una dejada: que bote pegada a la red',
    cristal: (r) => `Déjala pasar y prepara el golpe con ${r.plano}: le pega a la vuelta`, contrapared: (r) => `Corre hacia atrás y mantén ${r.plano} ${r.tactil ? 'deslizando hacia abajo' : 'con abajo pulsado'}`, puerta: (r) => `Mantén ${r.plano}: sales solo a por ella` };
  const pon = (n, texto, dibujo) => { if (n.textContent !== texto) { n.textContent = texto; if (texto && dibujo) n.insertAdjacentHTML('afterbegin', `<svg class="ficha" aria-hidden="true"><use href="#d-${dibujo}"/></svg>`); } n.hidden = !texto; };
  let llevaba = 0; const TOCA = { remate: 'remate', globo: 'globo', dejada: 'dejada' }; // con qué botón se entrena cada cosa; las demás, con Plano
  function indicaciones(j, i) {
    const p = partido, panel = avisos[i], q = (c) => panel.querySelector(c), r = entrada.rotulos(i), sacas = p.sacador === j, saque = sacas && ['saque', 'cargando'].includes(p.fase), viene = p.vieneAlHumano(j), facil = p.nivel !== 'dificil';
    panel.classList.toggle('flechas', r.flechas); q('.fuerza').hidden = !saque; if (r.tactil) { // Remate se enciende con la bola alta, y el aro del dedo que pega se llena con la fuerza
      $('golpes').classList.toggle('alta', !!(viene && j.plan?.alto));
      const lleva = Math.round(50 * (saque ? p.carga : j.tipo ? j.fuerza : 0)) / 50; if (lleva !== llevaba) $('mira').style.setProperty('--carga', (llevaba = lleva));
    }
    if (saque) q('.aguja').style.left = p.carga * 100 + '%';
    if (!p.entreno) { for (const c of ['.pista', '.alta', '.remate', '.vuelta']) q(c).hidden = true; return; } // en un partido no sale nada escrito: solo la barra del saque
    let t = '';
    if (p.fase !== 'juego') t = p.fase === 'fin' ? '' : AYUDA[p.entreno](r);
    else if (viene && facil && p.arb.botes === 0 && p.prediccion().sale) t = '¡Déjala, va fuera!';
    else if (viene && j.plan?.fuera && j.plan.llega) t = `${Math.abs(j.x) > P.C.MX ? '¡Devuélvela!' : '¡Sal por la puerta!'} Mantén ${r.plano}`;
    else if (viene && facil && j.plan?.corriendo && !j.corre) t = `¡Corre! ${r.corre}`;
    pon(q('.pista'), t, r.tactil && (TOCA[p.entreno] || 'plano')); // los botones del móvil no llevan nombre: aquí se dice cuál es
    pon(q('.alta .con'), r.plano); pon(q('.remate .con'), r.remate);
    // Con la bola alta, qué golpe va a salir según lo que mantengas. Qué remates salen desde donde estás: encendidos los posibles, resaltado el que apuntas. Y si hay que devolverla desde fuera, por dónde puede entrar.
    for (const [caja, v, campo] of [[q('.alta'), viene ? p.porAlto(j) : null, 'alta'], [q('.remate'), viene ? p.remates(j) : null, 'efecto'], [q('.vuelta'), p.vueltas(j), 'via']]) {
      caja.hidden = !v; if (v) for (const f of caja.querySelectorAll('span')) { const k = f.dataset[campo]; f.className = !v[k] ? 'no' : v.elegido === k ? 'elegido' : ''; }
    }
  }

  // Cada dos juegos las parejas cambian de lado. El cambio se hace entre punto y punto, cuando ya van a colocarse para sacar.
  let lado = 0;
  function ladoQueToca() {
    const m = partido.marcador; if (estado === 'menu' || partido.entreno) return (lado = 0);
    if (!m.ganador && ['colocar', 'saque'].includes(partido.fase)) lado = m.lado;
    return lado;
  }

  // Un paso del partido, sea de este ordenador o de una sala.
  function avanzar(dt) {
    if (estado === 'menu') return partido.actualizar(dt, []);
    const e = entrada.leer(), s = enRed(); if (e[0].mira) e[0].corre ||= partido.conviene(partido.yo, e[0]); if (!s) return partido.actualizar(dt, e);
    if (!s.casa) { s.mandar(e[0]); return partido.actualizar(dt, e); }
    s.atender(); const ev = partido.actualizar(dt, e); s.difundir(ev); return ev;
  }

  // En pantallas de más de 60 Hz, si el equipo no llega a todos los refrescos, los fotogramas duran unos el doble que otros y se ve a tirones aunque vaya rápido.
  // Entonces se dibuja uno de cada dos (o de cada tres), siempre igual. De vez en cuando prueba a volver a subir. Pero antes de bajar de unas 70 por segundo prueba a ir cediendo lo que dice `CEDE` en la escena; si no se nota, lo devuelve y no insiste.
  // Con una calidad elegida a mano no hay nada que ceder: solo se reparten los fotogramas.
  // La nitidez se guarda más: antes de tocarla se conforma con 60 por segundo. Y si va muy mal, por debajo de 45, cede de dos en dos para no estar así mucho rato.
  function llevarRitmo() {
    const l = []; let previo = 0, dibujado = 0, refresco = 0, cada = 1, n = 0, tarde = 0, sube = 0, espera = 20000, malas = 0, desde = 0, ensayo = null, conforme = false, hora = null, fija = null;
    return (ahora) => {
      const d = ahora - previo; previo = ahora; if (d > 250) { dibujado = desde = ahora; n = tarde = 0; return true; } // venía de estar parado
      if (d > 3) l.push(d); if (l.length >= 90) { refresco = [...l].sort((a, b) => a - b)[9]; l.length = 0; }
      if (!refresco) { dibujado = ahora; return true; }
      const van = Math.round((ahora - dibujado) / refresco); if (van < cada) return false;
      dibujado = ahora; n++; if (van > cada) tarde++;
      if (escena.hora !== hora || escena.fija !== fija) { if (escena.fija !== fija) { fija = escena.fija; cada = 1; sube = 0; espera = 20000; } hora = escena.hora; ensayo = null; conforme = false; n = tarde = malas = 0; desde = ahora; } // con la otra luz cuesta distinto
      if (n >= 60) {
        const mal = tarde > (cada > 1 ? 18 : 6), dura = (ahora - desde) / n; malas = mal ? malas + 1 : 0; desde = ahora;
        if (ensayo) { if (++ensayo.van > 2) { if (!conforme && dura > ensayo.antes * 0.94 && dura < 22) { escena.volver(ensayo.cuantos); conforme = true; } ensayo = null; malas = 0; } }
        else if (mal && (cada + 1) * refresco < (!escena.sobra() || conforme ? 21.5 : escena.toca() === 'nitidez' ? 17.5 : 15)) { if (sube) espera = Math.min(espera * 2, 300000); cada++; sube = ahora + espera; malas = 0; }
        else if (malas > (dura > 22 ? 1 : 2) && escena.sobra() && (!conforme || dura > 22)) { ensayo = { antes: dura, van: 0, cuantos: escena.aliviar(dura > 22 ? 2 : 1) }; malas = 0; }
        else if (cada > 1 && ahora > sube) cada--;
        n = tarde = 0;
      }
      return true;
    };
  }

  async function arrancar(guardado) {
    try {
      const cuerpos = P.pedirCuerpos(), THREE = await import(THREE_URL);
      await Promise.race([document.fonts?.load?.('700 40px "Barlow Condensed"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
      escena = await P.crearEscena(THREE, $('lienzo'), cuerpos, ajustes.hora); escena.ponerCamara(ajustes.camara); escena.ponerCalidad(ajustes.calidad);
    } catch (e) {
      console.error(e);
      $('jugar').textContent = 'No se ha podido cargar';
      $('error').textContent = navigator.onLine === false ? 'Hace falta conexión a internet la primera vez, para descargar Three.js.' : 'El navegador no ha podido iniciar los gráficos 3D. Prueba con la aceleración por hardware activada.';
      $('error').hidden = false;
      return;
    }
    document.body.classList.add('lista'); vestir(); menu.pintar();
    // Si la página se actualiza a medio partido, vuelve a él en pausa. Las versiones anteriores guardaban el nivel y el puesto sueltos.
    const g = vale(guardado?.cfg ? guardado : guardado?.marcador ? { ...guardado, cfg: { tipo: 'partido', modo: 'una', nivel: guardado.nivel, formato: guardado.marcador.formato, puesto: guardado.puesto || 'drive' } } : null);
    if (g && (!deCuadro(g.cfg.tipo) || g.cfg.rival === datos[g.cfg.tipo]?.rival)) { seguirGuardado(g); pausar(); }
    else if (enlinea.delEnlace) { menu.ir('amigos'); enlinea.entrar(enlinea.delEnlace); }
    P.juego = { get partido() { return partido; }, get estado() { return estado; }, get cfg() { return cfg; }, datos, escena, empezar, sonido, enlinea };

    let antes = performance.now();
    const toca = llevarRitmo();
    const cuadro = (ahora) => {
      requestAnimationFrame(cuadro); if (!toca(ahora)) return; const cambia = escena.cambiando; if (cambia && !(enRed() && estado !== 'repeticion')) { antes = ahora; return; } // está anocheciendo: el partido espera, salvo que haya más gente jugando
      const dt = Math.min(0.05, (ahora - antes) / 1000); antes = ahora; entrada.mirarMandos();
      if (estado === 'repeticion') { sonido.ambiente(partido, true); if (!escena.dibujarRepeticion(dt, reloj, (e) => sonido.evento(e, partido, 0.45))) acabarRepeticion(); return; }
      const enMenu = estado === 'menu', activo = estado === 'juego' || enMenu, retrato = enMenu && menu.retrato;
      if (activo) {
        reloj += dt;
        if (!retrato) for (const e of avanzar(dt)) {
          escena.evento(e, enMenu ? null : partido); if (!enMenu) { sonido.evento(e, partido); narrar(e); } else if (e.tipo === 'final') partido = deFondo();
        }
        if (!enMenu) {
          partido.personas.forEach(indicaciones);
          if (repite && reloj >= repite) { repetirJugada(); return; }
          if (!repite && luego && reloj >= luego.en) { const { hacer } = luego; luego = null; hacer(); }
        }
      }
      escena.ponerLado(ladoQueToca()); escena.ponerPista(partido.solos); sonido.ambiente(partido, estado === 'juego');
      if (!cambia) escena.dibujar(retrato ? pose : partido, activo ? dt : 0.0001, reloj, { real: dt, demo: enMenu, ayudas: !enMenu, retrato, hueco: $('menu').offsetWidth / innerWidth });
    };
    requestAnimationFrame(cuadro);
  }

  const hot = window.claude?.hot;
  hot?.snapshot?.(() => (estado === 'menu' || !seSigue(cfg?.tipo) ? {} : foto()));
  if (hot?.ready) hot.ready(arrancar); else arrancar(hot?.data);
})((globalThis.Padel ??= {}));

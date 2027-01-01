// «Partido con amigos», dentro de Online: crear una sala o entrar en ella, el enlace para los amigos, los puestos y lo que se dice cuando algo falla.
(function (P) {
  const WEB = 'https://juanmes05.github.io/padel/'; // la página pública: lo que se manda a los amigos cuando el juego está abierto en otro sitio
  const FALLO = {
    red: 'No se ha podido conectar. Mira tu conexión a internet y prueba otra vez.',
    conexion: 'La sala existe, pero no se ha podido conectar con ella. Algunas redes de trabajo o de la universidad lo impiden: prueba con otra wifi o con los datos del móvil.',
    dormida: 'La sala existe, pero quien la creó no contesta. Que tenga el juego abierto y en pantalla, recargad los dos la página y probad otra vez.',
    codigo: 'No hay ninguna sala abierta con ese código. Pide a quien la creó que mire si la tiene abierta.',
    navegador: 'Este navegador no puede conectarse con otros ordenadores. Prueba con Chrome, Edge, Firefox o Safari.',
    llena: 'La sala está llena.', version: 'Uno de los dos tiene abierta una versión antigua del juego. Recargad la página los dos y probad otra vez.',
    cerrada: 'La sala se ha cerrado: quien la creó ha salido o se ha quedado sin conexión.',
  };
  const DONDE = ['Drive', 'Revés', 'Drive', 'Revés'], LADO = ['Un lado', '', 'El otro lado', '']; // uno contra uno no hay drive ni revés

  // al: lo que hace el juego. { cambia(), empieza(partido), equipos(texto), pausa(quien), sigue(), repite(), vuelve(), fuera(), nombre(texto), invitado(codigo) }
  P.crearEnLinea = function ({ $, datos, al }) {
    const { NIVEL, DURA } = P.TEXTOS, puede = P.puedeEnLinea(), { ajustes, yo } = datos, elegido = () => ({ nivel: ajustes.nivel, formato: ajustes.formato, solos: ajustes.equipos === 'solos', iguales: ajustes.reparto === 'iguales' });
    let red = null, sala = null, codigo = null, conectando = false, aviso = '', copiado = 0;

    const enlace = () => (location.protocol === 'https:' ? location.origin + location.pathname : WEB) + '#sala-' + codigo;
    const ponerHash = (h) => { try { history.replaceState(null, '', h || location.pathname + location.search); } catch { /* abierto como archivo */ } };
    const delEnlace = () => (/sala-/i.test(location.hash) ? P.leerCodigo(location.hash) : null);

    function acabar(texto = '') { if (!sala) return; sala = red = codigo = null; conectando = false; aviso = texto; if (delEnlace()) ponerHash(''); al.fuera(); }
    function abrir(casa, cual) {
      if (sala) return; codigo = cual; conectando = true; aviso = ''; let s = null;
      const vale = (f) => (...a) => { if (sala === s) f(...a); };
      red = P.crearRed({ casa, codigo, al: {
        lista: vale((c) => { codigo = c; conectando = false; al.cambia(); }),
        entra: vale((id) => s.entra(id)), sale: vale((id) => s.sale(id)), mensaje: vale((id, m) => s.mensaje(id, m)), rapido: vale((id, d) => s.rapido(id, d)),
        fallo: vale((m) => { s.cerrada = true; acabar(FALLO[m]); }),
      } });
      sala = s = new P.Sala({ canal: red, casa, perfil: yo, ...elegido(), al: {
        cambia: vale(() => { if (!casa) conectando = false; al.cambia(); }), empieza: vale(al.empieza), equipos: vale(al.equipos), pausa: vale(al.pausa), sigue: vale(al.sigue), repite: vale(al.repite), vuelve: vale(al.vuelve),
        fuera: vale((m) => acabar(FALLO[m])),
      } });
      ponerHash(casa ? '' : '#sala-' + codigo); al.cambia(); // con el código en la dirección, si se recarga la página se vuelve a la sala
    }
    const dejar = () => { if (sala) { sala.cerrar(); acabar(); } };
    const entrar = (texto) => { const c = P.leerCodigo(texto); if (!puede) return; if (c) abrir(false, c); else { aviso = 'El código son cinco letras, como KMRTA.'; al.cambia(); $('o-codigo').focus(); } };

    // ---- Botones -------------------------------------------------------------------------------
    $('no-online').querySelector('a').href = WEB;
    $('o-nombre').addEventListener('input', () => al.nombre($('o-nombre').value.trim().slice(0, 12)));
    $('o-entrar').addEventListener('click', () => entrar($('o-codigo').value));
    $('o-codigo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); entrar($('o-codigo').value); } });
    $('o-salir').addEventListener('click', dejar);
    const puestos = DONDE.map((_, n) => { const b = $('puesto-' + n); b.addEventListener('click', () => sala?.sentarse(n)); return b; });
    // En el móvil se abre su menú de compartir; en el ordenador se copia. Si el navegador no deja, queda a la vista para copiarlo a mano.
    $('copiar').addEventListener('click', async () => {
      const url = enlace();
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Pádel', text: 'Vente a jugar al pádel:', url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); copiado = performance.now(); pintar(); setTimeout(pintar, 2100); } catch { $('o-enlace').hidden = false; $('o-enlace').value = url; $('o-enlace').select(); }
    });
    addEventListener('hashchange', () => { const c = delEnlace(); if (c && !sala) al.invitado(c); });
    addEventListener('pagehide', () => sala?.cerrar());
    // Cerrar la página de quien lleva la sala deja a todos sin partido: el navegador pregunta antes.
    addEventListener('beforeunload', (e) => { if (sala?.casa && sala.gente.length > 1) e.preventDefault(); });

    function pintar() {
      const dentro = !!sala && !conectando, casa = !!sala?.casa;
      $('no-online').hidden = puede; $('online-intro').hidden = !puede || !!sala; $('sin-sala').hidden = !puede || !!sala; $('mi-nombre').hidden = !puede; $('sala').hidden = !dentro; $('o-salir').hidden = !sala; $('o-salir').textContent = conectando ? 'Cancelar' : casa ? 'Cerrar la sala' : 'Salir de la sala';
      $('o-aviso').textContent = aviso; $('o-aviso').hidden = !aviso; $('o-entrar').disabled = !document.body.classList.contains('lista');
      if (document.activeElement !== $('o-nombre')) $('o-nombre').value = yo.nombre;
      if (!dentro) { $('o-enlace').hidden = true; return; }
      $('sala-codigo').textContent = codigo; $('copiar').textContent = performance.now() - copiado < 2000 ? 'Enlace copiado' : 'Copiar enlace';
      const { solos } = sala; $('puestos').classList.toggle('solos', solos);
      puestos.forEach((b, n) => {
        b.hidden = !sala.sitios.includes(n);
        const g = sala.en(n), mio = g?.id === sala.yo; b.querySelector('small').textContent = (solos ? LADO : DONDE)[n] + (g && !sala.iguales ? ` · media ${P.mediaDe(g.perfil)}` : ''); b.querySelector('b').textContent = g ? sala.nombre(n) + (mio ? ' (tú)' : '') : 'Ordenador';
        b.className = mio ? 'mio' : g ? 'lleno' : ''; b.setAttribute('aria-pressed', mio); b.disabled = sala.jugando || (!!g && !mio && !casa);
      });
      const faltan = sala.sitios.length - sala.gente.length;
      $('sala-nota').textContent = casa ? (sala.gente.length < 2 ? 'Pasa el enlace a tus amigos y espera aquí. No cierres esta página: la sala se cierra con ella.' : `Toca un puesto para cambiarte. ${faltan ? 'Los libres los juega el ordenador.' : solos ? 'Ya estáis los dos.' : 'Estáis los cuatro.'}`)
        : sala.jugando ? 'Están acabando un partido. Entras en el siguiente.' : `${solos ? '1 contra 1' : 'Toca un puesto libre para cambiarte. 2 contra 2'}, nivel ${NIVEL[sala.nivel].toLowerCase()}, ${DURA[sala.formato]}${sala.iguales ? ' y todos con la misma media' : ''}.`;
    }
    // Lo que pone el botón grande en esta hoja.
    function boton() {
      if (!puede) return null; if (conectando) return { texto: 'Conectando…', puede: false }; if (!sala) return { texto: 'Crear una sala', puede: true };
      if (sala.casa) return sala.gente.length > 1 ? { texto: 'Empezar el partido', puede: true } : { texto: 'Esperando a tus amigos…', puede: false };
      return { texto: `Empieza ${sala.nombre(sala.gente[0]?.asiento ?? 0)}`, puede: false };
    }

    return {
      get sala() { return sala; }, get codigo() { return codigo; }, get dentro() { return !!sala; }, get manda() { return !!sala?.casa && !conectando; }, get muchos() { return !!sala?.casa && sala.gente.length > 2; }, get delEnlace() { return delEnlace(); },
      pintar, boton, dejar, entrar, enlace,
      pulsar() { if (!sala) abrir(true, P.hacerCodigo()); else if (sala.casa && sala.gente.length > 1) al.empieza(sala.empezar()); },
      opciones() { if (sala?.casa && !sala.jugando) sala.opciones(elegido()); },
      perfil() { sala?.cambiarPerfil(yo); },
    };
  };
})((globalThis.Padel ??= {}));

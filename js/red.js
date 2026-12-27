// Conexión directa entre los ordenadores de una sala (WebRTC). Un servicio gratuito, PeerJS, solo los pone en contacto: el partido no pasa por él.
// Si sus routers no dejan que se conecten, los mensajes dan un rodeo (`paso.js`).
(function (P) {
  const PEERJS = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'];
  const PREFIJO = 'padel-2-contra-2-', LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ', LARGO = 5; // sin I, L ni O, que se confunden al dictarlas
  const LATIDO = 2000, SILENCIO = 9000, ESPERA = 20000, RODEO = 3500; // RODEO: lo que se espera a la conexión directa antes de ir probando la otra
  const RED = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } }; // para que cada uno sepa por dónde le ven desde fuera

  P.hacerCodigo = () => Array.from(crypto.getRandomValues(new Uint32Array(LARGO)), (n) => LETRAS[n % LETRAS.length]).join('');
  P.leerCodigo = (texto) => { const c = String(texto).toUpperCase().replace(/^.*SALA-/, '').replace(/[^A-Z]/g, ''); return c.length === LARGO && [...c].every((l) => LETRAS.includes(l)) ? c : null; };
  P.puedeEnLinea = () => typeof RTCPeerConnection === 'function' && !globalThis.claude; // dentro de claude.ai no dejan conectarse a otros ordenadores

  let carga = null;
  const cargar = () => (carga ??= new Promise((si, no) => { const s = document.createElement('script'); [s.src, s.integrity] = PEERJS; s.crossOrigin = 'anonymous'; s.onload = si; s.onerror = () => { carga = null; no(new Error('red')); }; document.head.append(s); }));

  // casa: si es quien crea la sala. al: { lista(codigo), entra(id), sale(id), mensaje(id, objeto), rapido(id, objeto), fallo(motivo) }.
  // Los mensajes normales llegan siempre y en orden; los rápidos pueden perderse, porque el siguiente ya trae lo mismo más fresco.
  P.crearRed = function ({ casa, codigo, al }) {
    const gente = new Map(), pasos = new Set(); let peer = null, cita = null, rodeo = null, cerrada = false, lista = false, reloj = 0, plazo = 0; // lista: la sala ya tiene su código
    const fallar = (motivo) => { if (!cerrada) { cerrar(); al.fallo(motivo); } };

    // Una persona al otro lado, por conexión directa (c) o por el rodeo (paso). Gana lo primero que se abra; si hay duda, decide quien llega.
    function atender(c) {
      const id = c.peer, donde = casa ? c.metadata?.cita : cita, g = { oido: performance.now(), dicho: 0, dentro: false, paso: null, espera: 0 };
      g.enviar = (m) => { g.dicho = performance.now(); if (g.paso) g.paso.enviar(m); else if (c.open) c.send(m); };
      g.pronto = (texto) => { if (g.paso) g.paso.rapido(texto); else if (g.rapido?.readyState === 'open' && g.rapido.bufferedAmount < 40000) g.rapido.send(texto); };
      const irse = () => { if (gente.get(id) === g) { gente.delete(id); g.dentro = false; al.sale(id); } };
      g.cerrar = () => { const p = g.paso; c.close(); p?.cerrar(); irse(); };
      const entrar = () => { clearTimeout(plazo); clearTimeout(g.espera); g.dentro = true; g.oido = performance.now(); gente.set(id, g); al.entra(id); };
      const oir = (d) => {
        g.oido = performance.now(); if (!d || typeof d !== 'object') return; if (d.k !== '.') { al.mensaje(id, d); return; }
        if (g.oido - g.dicho > LATIDO * 1.2) g.enviar({ k: '.' }); // con el juego detrás de otra ventana el navegador casi para los relojes, pero contestar sí se puede
      };
      const oirPronto = (d) => { g.oido = performance.now(); al.rapido(id, d); };

      function rodear() {
        if (g.probado || g.dentro || cerrada || !P.puedePaso() || !P.esCita(donde)) return false; g.probado = true; clearTimeout(g.espera);
        const cambiar = () => { irse(); g.paso = p; c.close(); entrar(); };
        const p = P.crearPaso({ cita: donde, casa, al: {
          listo: () => { if (casa) { if (!cerrada) cambiar(); return true; } return !g.dentro && !cerrada; }, dentro: () => { if (!casa) cambiar(); },
          mensaje: oir, rapido: oirPronto, cierra: () => { pasos.delete(p); if (g.paso === p) irse(); },
        } });
        pasos.add(p); if (casa) setTimeout(() => { if (g.paso !== p) { pasos.delete(p); p.cerrar(); } }, ESPERA); else rodeo = p; // nadie ha venido por aquí
        return true;
      }
      g.espera = setTimeout(rodear, RODEO);
      c.on('open', () => {
        if (cerrada || g.paso) { c.close(); return; }
        g.rapido = c.peerConnection.createDataChannel('rapido', { negotiated: true, id: 11, ordered: false, maxRetransmits: 0 });
        g.rapido.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch { return; } if (!g.paso) oirPronto(d); };
        entrar();
      });
      c.on('data', (d) => { if (!g.paso) oir(d); });
      c.on('close', () => { if (!g.paso) irse(); });
      c.on('error', () => { if (g.paso) return; if (g.dentro) { irse(); c.close(); } else if (!rodear() && !g.probado && !casa) fallar('conexion'); });
    }

    async function abrir(intentos = 4) {
      try { await cargar(); } catch { fallar('red'); return; }
      if (cerrada) return;
      const p = (peer = casa ? new Peer(PREFIJO + codigo, { ...RED, ...P.senal }) : new Peer({ ...RED, ...P.senal }));
      plazo = setTimeout(() => fallar(casa || !p.open ? 'red' : rodeo?.alcanza ? 'dormida' : 'conexion'), ESPERA); // si se llega al rodeo y nadie contesta, es que la sala está dormida
      p.on('open', () => {
        if (casa) { clearTimeout(plazo); if (!lista) { lista = true; al.lista(codigo); } } else if (!gente.size && !cita) { cita = P.hacerCita(); atender(p.connect(PREFIJO + codigo, { reliable: true, serialization: 'json', metadata: { cita } })); }
      });
      if (casa) p.on('connection', atender);
      // Si se corta con el servicio que nos pone en contacto, el partido sigue; se vuelve a él para que pueda entrar más gente.
      p.on('disconnected', () => { if (casa) setTimeout(() => { if (!cerrada && !p.destroyed && p.disconnected) p.reconnect(); }, 2500); });
      p.on('error', (e) => {
        if (lista || (cita && e.type !== 'peer-unavailable')) return; // se ha cortado un momento: se reintenta solo; y a quien ya ha llamado a la sala le queda el rodeo
        if (casa && e.type === 'unavailable-id' && intentos > 1) { p.destroy(); clearTimeout(plazo); codigo = P.hacerCodigo(); abrir(intentos - 1); }
        else if (e.type === 'peer-unavailable') { if (!casa) fallar('codigo'); }
        else if (e.type === 'browser-incompatible') fallar('navegador');
        else if (!gente.size) fallar('red');
      });
      reloj ||= setInterval(() => { for (const [, g] of gente) { g.enviar({ k: '.' }); if (performance.now() - g.oido > SILENCIO) g.cerrar(); } }, LATIDO);
    }
    function cerrar() { if (cerrada) return; cerrada = true; clearInterval(reloj); clearTimeout(plazo); for (const p of pasos) p.cerrar(); pasos.clear(); try { peer?.destroy(); } catch { /* ya estaba cerrada */ } gente.clear(); }

    abrir();
    return {
      enviar(id, m) { gente.get(id)?.enviar(m); },
      rapido(id, texto) { gente.get(id)?.pronto(texto); },
      echar(id) { const g = gente.get(id); if (g) setTimeout(() => g.cerrar(), 400); }, // deja tiempo a que lea por qué
      cerrar,
    };
  };
})((globalThis.Padel ??= {}));

// Conexión directa entre los ordenadores de una sala (WebRTC). Un servicio gratuito, PeerJS, solo los pone en contacto: el partido no pasa por él.
(function (P) {
  const PEERJS = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'];
  const PREFIJO = 'padel-2-contra-2-', LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ', LARGO = 5; // sin I, L ni O, que se confunden al dictarlas
  const LATIDO = 2000, SILENCIO = 9000, ESPERA = 20000;

  P.hacerCodigo = () => Array.from(crypto.getRandomValues(new Uint32Array(LARGO)), (n) => LETRAS[n % LETRAS.length]).join('');
  P.leerCodigo = (texto) => { const c = String(texto).toUpperCase().replace(/^.*SALA-/, '').replace(/[^A-Z]/g, ''); return c.length === LARGO && [...c].every((l) => LETRAS.includes(l)) ? c : null; };
  P.puedeEnLinea = () => typeof RTCPeerConnection === 'function' && !globalThis.claude; // dentro de claude.ai no dejan conectarse a otros ordenadores

  let carga = null;
  const cargar = () => (carga ??= new Promise((si, no) => { const s = document.createElement('script'); [s.src, s.integrity] = PEERJS; s.crossOrigin = 'anonymous'; s.onload = si; s.onerror = () => { carga = null; no(new Error('red')); }; document.head.append(s); }));

  // casa: si es quien crea la sala. al: { lista(codigo), entra(id), sale(id), mensaje(id, objeto), rapido(id, objeto), fallo(motivo) }.
  // Los mensajes normales llegan siempre y en orden; los rápidos pueden perderse, porque el siguiente ya trae lo mismo más fresco.
  P.crearRed = function ({ casa, codigo, al }) {
    const gente = new Map(); let peer = null, cerrada = false, lista = false, reloj = 0, plazo = 0; // lista: la sala ya tiene su código
    const fallar = (motivo) => { if (!cerrada) { cerrar(); al.fallo(motivo); } };

    function atender(c) {
      const g = { c, rapido: null, oido: performance.now() };
      c.on('open', () => {
        if (cerrada) { c.close(); return; }
        clearTimeout(plazo); gente.set(c.peer, g);
        g.rapido = c.peerConnection.createDataChannel('rapido', { negotiated: true, id: 11, ordered: false, maxRetransmits: 0 });
        g.rapido.onmessage = (m) => { g.oido = performance.now(); let d; try { d = JSON.parse(m.data); } catch { return; } al.rapido(c.peer, d); };
        al.entra(c.peer);
      });
      c.on('data', (d) => { g.oido = performance.now(); if (d && typeof d === 'object' && d.k !== '.') al.mensaje(c.peer, d); });
      const irse = () => { if (gente.get(c.peer) === g) { gente.delete(c.peer); al.sale(c.peer); } };
      c.on('close', irse); c.on('error', () => { if (gente.has(c.peer)) { irse(); c.close(); } else if (!casa) fallar('conexion'); });
    }

    async function abrir(intentos = 4) {
      try { await cargar(); } catch { fallar('red'); return; }
      if (cerrada) return;
      const p = (peer = casa ? new Peer(PREFIJO + codigo, { debug: 0, ...P.senal }) : new Peer({ debug: 0, ...P.senal }));
      plazo = setTimeout(() => fallar(casa ? 'red' : 'conexion'), ESPERA);
      p.on('open', () => {
        if (casa) { clearTimeout(plazo); if (!lista) { lista = true; al.lista(codigo); } } else if (!gente.size) atender(p.connect(PREFIJO + codigo, { reliable: true, serialization: 'json' }));
      });
      if (casa) p.on('connection', atender);
      // Si se corta con el servicio que nos pone en contacto, el partido sigue; se vuelve a él para que pueda entrar más gente.
      p.on('disconnected', () => { if (casa) setTimeout(() => { if (!cerrada && !p.destroyed && p.disconnected) p.reconnect(); }, 2500); });
      p.on('error', (e) => {
        if (lista) return; // se ha cortado un momento: se reintenta solo
        if (casa && e.type === 'unavailable-id' && intentos > 1) { p.destroy(); clearTimeout(plazo); codigo = P.hacerCodigo(); abrir(intentos - 1); }
        else if (e.type === 'peer-unavailable') { if (!casa) fallar('codigo'); }
        else if (e.type === 'browser-incompatible') fallar('navegador');
        else if (!gente.size) fallar('red');
      });
      reloj ||= setInterval(() => { for (const [, g] of gente) { if (g.c.open) g.c.send({ k: '.' }); if (performance.now() - g.oido > SILENCIO) g.c.close(); } }, LATIDO);
    }
    function cerrar() { if (cerrada) return; cerrada = true; clearInterval(reloj); clearTimeout(plazo); try { peer?.destroy(); } catch { /* ya estaba cerrada */ } gente.clear(); }

    abrir();
    return {
      enviar(id, m) { const g = gente.get(id); if (g?.c.open) g.c.send(m); },
      rapido(id, texto) { const g = gente.get(id); if (g?.rapido?.readyState === 'open' && g.rapido.bufferedAmount < 40000) g.rapido.send(texto); },
      echar(id) { const g = gente.get(id); if (g) setTimeout(() => g.c.close(), 400); }, // deja tiempo a que lea por qué
      cerrar,
    };
  };
})((globalThis.Padel ??= {}));

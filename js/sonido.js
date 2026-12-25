// Todo lo que se oye, sin archivos: golpes, botes, la grada y la voz del juez. `ajustes` manda: sonido y voz.
(function (P) {
  P.crearSonido = function (ajustes) {
    let audio = null, salida = null, ruidoBase = null, murmullo = null, espera = 0, voz = null, turno = 0;
    const azar = (a, b) => a + Math.random() * (b - a), oye = () => audio && ajustes.sonido;

    // Los navegadores solo dejan sonar tras una pulsación: se llama desde los botones.
    function abrir() {
      try {
        if (!audio) {
          audio = new (window.AudioContext || window.webkitAudioContext)(); salida = audio.createGain(); salida.connect(audio.destination);
          ruidoBase = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
          const d = ruidoBase.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          // Rumor de fondo de la grada: ruido pasado por dos bandas de voz, que sube y baja con el punto.
          murmullo = audio.createGain(); murmullo.gain.value = 0; murmullo.connect(salida);
          for (const [f, q, k] of [[420, 0.9, 1], [1150, 1.3, 0.45]]) { const s = audio.createBufferSource(), b = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = ruidoBase; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = k; s.connect(b); b.connect(g); g.connect(murmullo); s.start(0, Math.random()); }
        }
        audio.resume?.().catch?.(() => {}); poner();
      } catch { audio = null; }
    }
    const poner = () => { if (audio) salida.gain.setTargetAtTime(ajustes.sonido ? 1 : 0, audio.currentTime, 0.03); if (!ajustes.sonido || !ajustes.voz) callar(); };

    function sonar(fuente, dur, vol, retraso = 0, filtro) {
      const t = audio.currentTime + retraso, g = audio.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let n = fuente;
      if (filtro) { const f = audio.createBiquadFilter(); f.type = filtro[0]; f.frequency.value = filtro[1]; f.Q.value = filtro[2] || 1; n.connect(f); n = f; }
      n.connect(g); g.connect(salida); fuente.start(t); fuente.stop(t + dur + 0.02);
    }
    const ruido = (dur, vol, filtro, retraso) => { const s = audio.createBufferSource(); s.buffer = ruidoBase; s.loop = true; s.loopStart = Math.random(); sonar(s, dur, vol, retraso, filtro); };
    const tono = (f0, f1, dur, vol, tipo = 'sine', retraso = 0) => {
      const o = audio.createOscillator(); o.type = tipo; const t = audio.currentTime + retraso;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); sonar(o, dur, vol, retraso);
    };

    // ---- Grada -------------------------------------------------------------------------------
    const palmas = (n, dur, vol = 1) => { for (let i = 0; i < n; i++) ruido(0.03, vol * azar(0.05, 0.11), ['bandpass', azar(1100, 2000), 1.2], 0.12 + Math.random() * dur); };
    // Exclamación de mucha gente a la vez: voces sueltas, cada una con su altura, por los filtros de una vocal. `sube` > 1 es un «¡oh!» de asombro; < 1, un lamento.
    function exclamar(k, sube, retraso = 0) {
      const t = audio.currentTime + retraso, g = audio.createGain(), dur = 0.55 + 0.5 * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * k + 0.008, t + 0.13); g.gain.setTargetAtTime(0.0001, t + 0.25 + 0.2 * k, dur * 0.3); g.connect(salida);
      const vocal = [[520, 5, 1], [900, 6, 0.55], [2500, 8, 0.08]].map(([f, q, v]) => { const b = audio.createBiquadFilter(), h = audio.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; h.gain.value = v; b.connect(h); h.connect(g); return b; });
      for (let i = 0; i < 9; i++) { const o = audio.createOscillator(), f = azar(115, 330), a = t + azar(0, 0.12); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, a); o.frequency.linearRampToValueAtTime(f * sube * azar(0.97, 1.03), a + dur); for (const b of vocal) o.connect(b); o.start(a); o.stop(t + dur + 0.6); }
    }
    // Se llama en cada fotograma: silencio al sacar y más rumor cuanto más se alarga el punto.
    function ambiente(partido, jugando) {
      if (!audio || performance.now() < espera) return; espera = performance.now() + 180;
      const f = partido.fase, nivel = !jugando ? 0 : partido.entreno ? 0.006 : ['saque', 'cargando', 'bota'].includes(f) ? 0.007 : f === 'juego' ? 0.016 + 0.0045 * Math.min(9, Math.max(0, partido.golpes - 4)) : 0.03;
      murmullo.gain.setTargetAtTime(nivel * azar(0.75, 1.25), audio.currentTime, jugando ? 0.35 : 0.1);
    }

    // ---- Lo que pasa en la pista ----------------------------------------------------------------
    // vol: 1 en directo; menos, en una repetición, donde la grada calla.
    function evento(e, partido, vol = 1) {
      if (!oye()) return;
      const k = Math.min(1, (e.fuerza || 6) / 18), f = Math.max(0, Math.min(1, ((e.fuerza || 8) - 8) / 30)), directo = vol === 1; // f: de un golpe suave a un remate a tope
      if (e.tipo === 'golpe') {
        tono(e.efecto ? 260 : 460 - 150 * f, 130 - 40 * f, 0.07 + 0.06 * f, vol * (0.16 + 0.6 * f), 'triangle'); ruido(0.035 + 0.05 * f, vol * (0.08 + 0.55 * f), ['bandpass', e.clase === 'corte' || e.clase === 'dejada' ? 2600 : 1300 + 900 * f, 0.8]);
        if (directo && !partido.entreno) { if (e.fuera) { exclamar(0.9, 1.25, 0.05); palmas(22, 1.2); } else if (e.efecto) exclamar(0.7, 1.2, 0.08); else if (partido.golpes >= 10 && partido.golpes % 3 === 1) exclamar(Math.min(0.7, 0.25 + (partido.golpes - 10) * 0.05), 1.12, 0.05); }
      }
      else if (e.tipo === 'cuerpo') { if (e.fuerza > 1.5) { tono(150, 55, 0.13, vol * (0.3 + 0.4 * f), 'sine'); ruido(0.07, vol * (0.2 + 0.3 * f), ['lowpass', 520]); if (directo) exclamar(0.4, 0.8, 0.1); } }
      else if (e.tipo === 'suelo') { tono(190, 80, 0.07, vol * (0.12 + 0.25 * k)); ruido(0.03, vol * 0.08, ['lowpass', 900]); }
      else if (e.tipo === 'cristal') { tono(760, 520, 0.14, vol * (0.1 + 0.2 * k), 'triangle'); tono(150, 70, 0.12, vol * (0.2 * k + 0.1)); }
      else if (e.tipo === 'malla') { for (let i = 0; i < 4; i++) ruido(0.06, vol * 0.2, ['bandpass', 3200 + i * 600, 5], i * 0.035); }
      else if (e.tipo === 'red' || e.tipo === 'cinta') { ruido(0.12, vol * 0.22, ['lowpass', 700]); if (directo && e.tipo === 'cinta' && !partido.entreno) exclamar(0.35, 0.9, 0.05); }
      else if (e.tipo === 'punto') { palmas(e.cierre ? 70 : e.efecto || e.puerta ? 48 : 14 + Math.min(30, e.golpes * 2), e.cierre ? 2.2 : 1.2); if (e.cierre || e.efecto || e.puerta || e.golpes >= 12) exclamar(e.cierre ? 1 : 0.75, 1.3, 0.1); }
      else if (e.tipo === 'ensayo') { if (e.bien) { tono(660, 670, 0.09, 0.12, 'triangle'); tono(990, 1000, 0.16, 0.12, 'triangle', 0.09); } else tono(220, 170, 0.18, 0.12, 'triangle'); }
    }

    // ---- Juez --------------------------------------------------------------------------------
    // Usa la voz en español que traiga el equipo. Si no hay ninguna se queda callado: leído por una voz de otro idioma no se entiende.
    const habla = window.speechSynthesis, buscarVoz = () => { const l = habla?.getVoices?.() || [], es = l.filter((v) => /^es\b/i.test(v.lang)); voz = es.find((v) => /^es[-_]ES/i.test(v.lang)) || es[0] || null; };
    try { buscarVoz(); habla?.addEventListener?.('voiceschanged', buscarVoz); } catch { /* sin voz */ }
    function decir(texto, retraso = 600) {
      if (!texto || !voz || !ajustes.sonido || !ajustes.voz) return;
      const mio = ++turno; setTimeout(() => {
        if (mio !== turno || !ajustes.sonido || !ajustes.voz) return;
        try { habla.cancel(); const u = new SpeechSynthesisUtterance(texto); u.voice = voz; u.lang = voz.lang; u.rate = 1.05; u.pitch = 0.95; habla.speak(u); } catch { /* sin voz */ }
      }, retraso);
    }
    function callar() { turno++; try { habla?.cancel(); } catch { /* sin voz */ } }

    return { abrir, poner, evento, ambiente, decir, callar, get hayVoz() { return !!voz; } };
  };
})((globalThis.Padel ??= {}));

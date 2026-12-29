// La pantalla del navegador: ponerla completa y que no se amplíe al tocar.
(function (P) {
  const doc = document, raiz = doc.documentElement;

  // En el iPhone y el iPad, tocar dos veces seguidas amplía la página aunque el estilo diga que no (`touch-action` falla ahí con lo que va fijo en la pantalla).
  // Se evita aquí: donde no hay nada que pulsar, el toque no llega al navegador. La palanca y los golpes no lo necesitan, que van con `pointerdown`.
  const PULSA = 'button,label,a,input', LIBRE = '.panel,#botonera,#amplia,#repeticion'; // LIBRE: donde se pulsa o se desliza como en cualquier página
  function sinZoom() {
    const en = (e, q) => e.target.closest?.(q), no = (e) => { if (e.cancelable) e.preventDefault(); };
    addEventListener('touchstart', (e) => { if (!en(e, LIBRE)) no(e); }, { passive: false });
    addEventListener('touchend', (e) => {
      if (en(e, LIBRE) && en(e, PULSA)) return;
      if (doc.activeElement?.matches('input[type=text]')) doc.activeElement.blur(); // tocar fuera de un texto sigue escondiendo el teclado
      no(e);
    }, { passive: false });
    for (const t of ['gesturestart', 'gesturechange']) addEventListener(t, no, { passive: false }); // pellizcar, en Safari
  }

  // ajustes.completa: si se quiere así. El navegador solo la pone cuando alguien pulsa algo, así que al volver otro día se pone al darle a jugar.
  P.crearPantalla = function ({ $, ajustes, guardar }) {
    sinZoom();
    const pide = raiz.requestFullscreen || raiz.webkitRequestFullscreen, sale = doc.exitFullscreen || doc.webkitExitFullscreen;
    const puede = !!pide && (doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? false), llena = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
    const suelta = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; // abierto desde la pantalla de inicio: ya se ve entero
    const iphone = !puede && !suelta && /iPhone|iPod/.test(navigator.userAgent), botones = [...doc.querySelectorAll('[data-pantalla]')], ayuda = $('amplia-ayuda');

    const poner = async () => { try { await pide.call(raiz, { navigationUI: 'hide' }); } catch { /* no le deja: sigue como estaba */ } };
    const quiere = (v) => { if (ajustes.completa !== v) { ajustes.completa = v; guardar(); } };
    async function cambiar() {
      if (iphone) { ayuda.hidden = !ayuda.hidden; pintar(); return; }
      if (!puede) return;
      if (!llena()) await poner(); else try { await sale.call(doc); } catch { /* ya había salido */ }
    }
    const alJugar = () => { ayuda.hidden = true; if (puede && ajustes.completa && !llena()) poner(); pintar(); };

    function pintar() {
      const si = llena();
      for (const b of botones) {
        const arriba = b.id === 'amplia'; b.hidden = suelta || !(puede || (iphone && arriba));
        b.textContent = arriba ? (si ? 'Salir de pantalla completa' : 'Pantalla completa') : `Pantalla completa: ${si ? 'sí' : 'no'}`;
        if (iphone) b.setAttribute('aria-expanded', !ayuda.hidden); else b.setAttribute('aria-pressed', si);
      }
    }
    // Quien sale con Esc o con el gesto de volver ya no la quiere; si el navegador la quita al cambiar de aplicación, sí.
    for (const t of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(t, () => { if (llena()) quiere(true); else if (!doc.hidden) quiere(false); pintar(); });
    for (const b of botones) b.addEventListener('click', cambiar);
    addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input[type=text]')) cambiar(); });
    pintar(); return { alJugar, cambiar };
  };
})((globalThis.Padel ??= {}));

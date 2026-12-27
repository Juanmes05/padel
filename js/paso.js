// Plan B para jugar en línea. Hay routers y redes de móvil que no dejan que dos ordenadores se conecten directamente: entonces los mensajes dan un rodeo
// por un servicio público y gratuito de mensajería (MQTT). Van cifrados con una clave que solo tienen los dos, así que quien lleva el servicio no puede leerlos.
(function (P) {
  const SERVICIOS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']; // el primero va mejor; el otro, por si está caído
  const SALUDO = 600, PACIENCIA = 3000, HEX = /^[0-9a-f]{32}$/;
  const escribir = new TextEncoder(), leer = new TextDecoder();
  const juntar = (...partes) => { const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of partes) { r.set(p, i); i += p.length; } return r; };
  const conLargo = (b) => juntar([b.length >> 8, b.length & 255], b), cadena = (s) => conLargo(escribir.encode(s));
  const alAzar = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

  // Lo justo de MQTT 3.1.1: conectar, escuchar un tema y publicar en otro. `testamento` es lo que el servicio manda por nosotros si nos vamos sin avisar.
  function conectar({ url, escucha, publica, testamento, al }) {
    const w = new WebSocket(url, 'mqtt'), tema = cadena(publica); w.binaryType = 'arraybuffer'; let resto = new Uint8Array(0), n = 0, pulso = 0;
    const manda = (tipo, ...partes) => { const c = juntar(...partes), l = []; let q = c.length; do { l.push((q % 128) | (q > 127 ? 128 : 0)); q = Math.floor(q / 128); } while (q); if (w.readyState === 1) w.send(juntar([tipo], l, c)); };
    w.onopen = () => { manda(0x10, cadena('MQTT'), [4, 0x06, 0, 30], cadena('padel' + alAzar().slice(0, 16)), tema, conLargo(testamento)); pulso = setInterval(() => manda(0xc0), 20000); };
    w.onclose = () => { clearInterval(pulso); al.cierra(); };
    w.onmessage = (m) => {
      resto = juntar(resto, new Uint8Array(m.data));
      for (;;) {
        let largo = 0, i = 1, k = 1, d; do { if (i >= resto.length) return; d = resto[i++]; largo += (d & 127) * k; k *= 128; } while (d & 128 && i < 5);
        if (resto.length < i + largo) return;
        const cab = resto[0], c = resto.slice(i, i + largo); resto = resto.slice(i + largo);
        if (cab >> 4 === 2) { if (c[1]) w.close(); else manda(0x82, [0, 1], cadena(escucha), [1]); }
        else if (cab >> 4 === 9) al.listo();
        else if (cab >> 4 === 3) { let j = 2 + c[0] * 256 + c[1]; if (cab & 6) { manda(0x40, c.slice(j, j + 2)); j += 2; } al.llega(c.slice(j)); }
      }
    };
    return {
      // seguro: el servicio confirma que lo tiene y lo guarda si va retrasado. Si no, puede perderse.
      publicar(datos, seguro) { if (seguro) { n = (n % 65535) + 1; manda(0x32, tema, [n >> 8, n & 255], datos); } else if (w.bufferedAmount < 40000) manda(0x30, tema, datos); },
      cerrar() { w.close(); },
    };
  }

  P.puedePaso = () => typeof WebSocket === 'function' && !!globalThis.crypto?.subtle;
  P.hacerCita = () => ({ t: alAzar(), k: alAzar() }); // dónde quedan los dos y con qué clave; se la dan por el servicio que los pone en contacto
  P.esCita = (c) => HEX.test(c?.t) && HEX.test(c?.k);

  // casa: quien creó la sala. Quien llega saluda por todos los servicios, la casa contesta y quien llega elige.
  // al: { listo() → ¿lo usamos?, mensaje(objeto), rapido(objeto), cierra() }
  P.crearPaso = function ({ cita, casa, al }) {
    const vias = new Set(), [yo, otro] = casa ? ['a', 'b'] : ['b', 'a'], nace = performance.now(); let clave = null, elegida = null, cerrado = false, alcanza = false, saludo = 0;
    const cifrar = async (texto) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return juntar(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, escribir.encode(texto)))); };
    const descifrar = async (d) => leer.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, clave, d.slice(12)));
    let sale = Promise.resolve(); // de uno en uno, para que salgan en orden
    const mandar = (via, texto, seguro = true) => { sale = sale.then(async () => { const d = await cifrar(texto); if (!cerrado || seguro) via.c.publicar(d, seguro); }).catch(() => {}); };
    const cerrar = () => { if (cerrado) return; cerrado = true; clearInterval(saludo); sale.then(() => { for (const v of vias) v.c.cerrar(); }); };
    const elegir = (via) => { elegida = via; clearInterval(saludo); for (const v of vias) if (v !== via) { vias.delete(v); v.c.cerrar(); } };

    function oir(via, texto) {
      const tipo = texto[0], resto = texto.slice(1);
      if (tipo === 'c') {
        if (casa && resto === 'hola') mandar(via, 'cvale');
        else if (casa && resto === 'voy' && !elegida) { elegir(via); al.listo(); }
        else if (!casa && resto === 'vale' && !elegida && (via.n === 0 || performance.now() - nace > PACIENCIA)) { if (al.listo()) { elegir(via); mandar(via, 'cvoy'); al.dentro(); } else cerrar(); }
        else if (resto === 'fin' && via === elegida) { cerrar(); al.cierra(); }
      } else if (via === elegida) { const d = JSON.parse(resto); if (tipo === 'r') al.rapido(d); else al.mensaje(d); }
    }
    (async () => {
      clave = await crypto.subtle.importKey('raw', Uint8Array.from(cita.k.match(/../g), (h) => parseInt(h, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']);
      const testamento = await cifrar('cfin'); if (cerrado) return;
      (P.servicios || SERVICIOS).forEach((url, n) => {
        const via = { n, lista: false, c: null }; let llega = Promise.resolve();
        via.c = conectar({ url, escucha: `padel2c2/${cita.t}/${yo}`, publica: `padel2c2/${cita.t}/${otro}`, testamento, al: {
          listo() { via.lista = alcanza = true; if (!casa) mandar(via, 'chola'); },
          llega(d) { llega = llega.then(async () => { const t = await descifrar(d); if (!cerrado) oir(via, t); }).catch(() => {}); }, // lo que no se puede descifrar no es nuestro
          cierra() { vias.delete(via); if (via === elegida && !cerrado) { cerrar(); al.cierra(); } },
        } });
        vias.add(via);
      });
      if (!casa) saludo = setInterval(() => { for (const v of vias) if (v.lista) mandar(v, 'chola'); }, SALUDO);
    })().catch(() => {});

    return { enviar(m) { if (elegida) mandar(elegida, 'm' + JSON.stringify(m)); }, rapido(texto) { if (elegida) mandar(elegida, 'r' + texto, false); }, cerrar, get alcanza() { return alcanza; } };
  };
})((globalThis.Padel ??= {}));

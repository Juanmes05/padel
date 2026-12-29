// Servidor local para probar el juego: node servidor.js  →  http://localhost:5178
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const TIPO = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  const ruta = path.join(__dirname, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  const f = ruta.endsWith(path.sep) ? path.join(ruta, 'index.html') : ruta;
  if (!f.startsWith(__dirname + path.sep) || !TIPO[path.extname(f)]) { r.writeHead(404).end(); return; }
  fs.readFile(f, (e, d) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'Content-Type': TIPO[path.extname(f)], 'Cache-Control': 'no-store' }).end(d)));
}).listen(5178, '127.0.0.1', () => console.log('Pádel en http://localhost:5178'));

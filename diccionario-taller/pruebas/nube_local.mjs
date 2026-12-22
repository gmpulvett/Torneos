// Servicio de la nube de pega, en este ordenador, con el MISMO código que irá a Cloudflare. Para las pruebas.
import http from 'http';
import worker from '../nube/worker.js';
const datos = new Map();
const env = { MEMORIA: { get: async (k) => (datos.has(k) ? datos.get(k) : null), put: async (k, v) => { datos.set(k, v); } } };
http.createServer(async (req, res) => {
  if (req.url === '/__borrar') { datos.clear(); res.end('ok'); return; }
  if (req.url === '/__ver') { res.end(JSON.stringify([...datos.entries()])); return; }
  const trozos = []; for await (const c of req) trozos.push(c);
  const r = await worker.fetch(new Request('http://x' + req.url, { method: req.method, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(trozos), headers: req.headers }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8124, '127.0.0.1');

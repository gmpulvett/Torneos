// Servicio de la memoria de Diccionario Pro (Cloudflare Workers, plan gratuito, con un almacén KV llamado MEMORIA).
// Guarda un bloque CIFRADO por cada código. No puede leerlo: la clave nunca sale del teléfono.
//   GET  /m/<id>  → el bloque (404 si no hay)
//   PUT  /m/<id>  → guarda el bloque (como mucho 300 KB)
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400' };
const resp = (cuerpo, estado = 200, tipo = 'application/json') => new Response(cuerpo, { status: estado, headers: { ...CORS, 'content-type': tipo, 'cache-control': 'no-store' } });
export default {
  async fetch(pedido, env) {
    const u = new URL(pedido.url);
    if (pedido.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const m = /^\/m\/([A-Za-z0-9_-]{43})$/.exec(u.pathname);
    if (!m) return resp('{"error":"ruta"}', 404);
    const clave = 'm:' + m[1];
    if (pedido.method === 'GET') { const v = await env.MEMORIA.get(clave); return v == null ? resp('{"error":"vacio"}', 404) : resp(v); }
    if (pedido.method === 'PUT') {
      const t = await pedido.text();
      if (t.length > 300000) return resp('{"error":"grande"}', 413);
      try { const j = JSON.parse(t); if (j.v !== 1 || typeof j.iv !== 'string' || typeof j.datos !== 'string') throw new Error('forma'); } catch (e) { return resp('{"error":"forma"}', 400); }
      await env.MEMORIA.put(clave, t);
      return resp('{"ok":true}');
    }
    return resp('{"error":"metodo"}', 405);
  },
};

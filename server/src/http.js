// Kleine Helfer für Antworten und Fehler
export class HttpErr extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; this.expose = true; }
}

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
});

export function corsHeaders(req, env) {
  const origin = req.headers.get('origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const h = {
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, x-lernapp-key, x-lernapp-client',
    'access-control-max-age': '86400',
    vary: 'origin'
  };
  if (origin && allowed.includes(origin)) h['access-control-allow-origin'] = origin;
  return h;
}

export async function body(req, maxBytes = 400_000) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > maxBytes) throw new HttpErr(413, 'too_big', 'Das ist zu groß.');
  const txt = await req.text();
  if (txt.length > maxBytes) throw new HttpErr(413, 'too_big', 'Das ist zu groß.');
  try { return JSON.parse(txt || '{}'); } catch (e) { throw new HttpErr(400, 'bad_json', 'Ungültige Anfrage.'); }
}

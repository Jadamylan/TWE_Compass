// TWE Compass local server: static files + the AI layer from lib/compass-api.js.
// The hosted version (Vercel) serves public/ statically and runs the same handlers from api/*.js.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { provider, health, handleAI, readJsonBody, clientId, CORS_HEADERS, EFFORT_LEVEL, requiresCode } from './lib/compass-api.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 5173;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'",
};

function send(res, status, body, type = 'application/json', extra = {}) {
  res.writeHead(status, { 'content-type': type, ...SECURITY_HEADERS, ...extra });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      // The extension side panel calls the API cross-origin; workshop codes protect it, not CORS.
      if (req.method === 'OPTIONS') { res.writeHead(204, CORS_HEADERS); return res.end(); }
      if (url.pathname === '/api/health') { const r = await health(); return send(res, r.status, r.body, 'application/json', CORS_HEADERS); }
      if (req.method === 'POST' && (url.pathname === '/api/guide' || url.pathname === '/api/clarify')) {
        const r = await handleAI(url.pathname, await readJsonBody(req), { code: req.headers['x-compass-code'], client: clientId(req) });
        return send(res, r.status, r.body, 'application/json', CORS_HEADERS);
      }
      return send(res, 404, { error: 'Not found' }, 'application/json', CORS_HEADERS);
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '') || 'index.html';
    const file = join(ROOT, rel);
    if (!file.startsWith(ROOT)) return send(res, 403, { error: 'Forbidden' });
    const data = await readFile(file).catch(() => null);
    if (!data) return send(res, 404, 'Not found', 'text/plain');
    return send(res, 200, data, TYPES[extname(file)] ?? 'application/octet-stream');
  } catch (e) {
    console.error(`[error] ${url.pathname}: ${e.message}`);
    return send(res, 502, { error: e.message });
  }
});

server.listen(PORT, async () => {
  await provider.ready();
  const s = provider.status();
  console.log(`TWE Compass → http://localhost:${PORT}`);
  console.log(s.available ? `AI engine: ${provider.name}, effort ${EFFORT_LEVEL}` : `AI engine: offline (${s.reason})`);
  console.log(requiresCode ? 'Workshop codes: required for AI requests' : 'Workshop codes: not required (set COMPASS_ACCESS_CODES to require them)');
});

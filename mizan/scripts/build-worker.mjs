// Bundles web/dist into a single Cloudflare Pages `_worker.js` (direct upload; wrangler's asset
// upload fails behind the sandbox proxy). Usage: node scripts/build-worker.mjs web/dist out/_worker.js
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';
const [dist, out] = process.argv.slice(2);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const files = {};
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else { const rel = '/' + relative(dist, p).split('\\').join('/'); if (rel === '/_headers' || rel === '/_redirects') continue; files[rel] = [TYPES[extname(p)] ?? 'application/octet-stream', readFileSync(p).toString('base64')]; } } };
walk(dist);
const SEC = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const src = `const F = ${JSON.stringify(files)};
const SEC = ${JSON.stringify(SEC)};
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export default { async fetch(req) {
  const u = new URL(req.url); let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  let f = F[p]; if (!f && !p.split('/').pop().includes('.')) { p = '/index.html'; f = F[p]; }
  if (!f) return new Response('Not found', { status: 404, headers: SEC });
  const cache = p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  return new Response(req.method === 'HEAD' ? null : b64(f[1]), { headers: { ...SEC, 'content-type': f[0], 'cache-control': cache } });
} };
`;
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, src);
console.log('files', Object.keys(files).length, 'bytes', src.length);

// A tiny local web server (workers and wasm do not run from file://).
// Usage: node scripts/serve.mjs [port] [folder]      folder defaults to dist/
// It also mimics a static host: clean URLs (/page -> page.html), the site's 404.html, and its _headers file.
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const port = Number(process.argv[2]) || 5173;
const root = resolve(process.argv[3] || join(import.meta.dirname, '..', 'dist'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

// Applies the site's own _headers file (Cloudflare Pages / Netlify format), so a content-security-policy
// or cache rule is tested here exactly as it will be served.
const SPECIAL = new Set('.+?^${}()|[]\\'.split(''));
const escapeRegex = (text) => [...text].map((c) => (SPECIAL.has(c) ? '\\' + c : c)).join('');
function extraHeaders(path) {
  const file = join(root, '_headers');
  if (!existsSync(file)) return {};
  const out = {};
  let match = false;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const text = line.replace(/\r$/, '');
    if (!text.trim() || text.trim().startsWith('#')) continue;
    if (!/^\s/.test(text)) {
      const pattern = text.trim().split('*').map(escapeRegex).join('.*');
      match = new RegExp(`^${pattern}$`).test(path);
    } else if (match) {
      const i = text.indexOf(':');
      out[text.slice(0, i).trim()] = text.slice(i + 1).trim();
    }
  }
  return out;
}

createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  let file = normalize(join(root, p));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file) && existsSync(file + '.html')) file += '.html';
  let status = 200;
  if (!existsSync(file)) {
    const page = join(root, '404.html');
    if (!existsSync(page)) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    file = page; status = 404;
  }
  res.writeHead(status, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', ...extraHeaders(p) });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Serving ${root} at http://localhost:${port}/`));

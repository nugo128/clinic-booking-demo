// Zero-dependency static server for local development (node: built-ins only).
// Usage: node scripts/serve.mjs [--port 5173] [--root .] [--no-open]
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { resolve, join, extname, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const root = resolve(projectRoot, arg('--root', '.'));
const port = Number(arg('--port', process.env.PORT || 5173));
const host = '127.0.0.1';
const shouldOpen = !args.includes('--no-open');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

/** Map a request path to a file inside root, or null if it escapes root or does not exist. */
function resolveFile(urlPath) {
  let pathname;
  try { pathname = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch { return null; }
  if (pathname.includes('\0')) return null;
  const target = resolve(join(root, pathname));
  if (target !== root && !target.startsWith(root + sep)) return null;
  try {
    const st = statSync(target);
    if (st.isDirectory()) {
      const index = join(target, 'index.html');
      return statSync(index).isFile() ? index : null;
    }
    return st.isFile() ? target : null;
  } catch { return null; }
}

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed');
    return;
  }
  const file = resolveFile(req.url || '/');
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).pipe(res);
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try: npm start -- --port 5174` : err.message);
  process.exit(1);
});

server.listen(port, host, () => {
  const url = `http://localhost:${port}/`;
  console.log(`Clinic booking demo running at ${url}  (Ctrl+C to stop)`);
  if (!shouldOpen) return;
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const cmdArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    const child = spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* no browser available: the URL is printed above */ }
});

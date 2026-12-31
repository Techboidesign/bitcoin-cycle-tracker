// Local server: static files plus the live-data endpoints. Only this computer can reach it.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './lib/sources.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'), port = +process.env.PORT || 4321;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const v = await handle(url.pathname, url.searchParams);
      res.writeHead(v ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(v ?? { error: 'unknown endpoint' }));
    }
    const file = path.normalize(path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    const body = await fs.readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch (e) { res.writeHead(e.code === 'ENOENT' ? 404 : 500); res.end('Not available'); }
}).listen(port, '127.0.0.1', () => console.log(`Bitcoin tracker: http://localhost:${port}`));

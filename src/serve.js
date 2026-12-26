// @ts-check
// Node only. Serves the matlens page from this package to this machine, for `matlens open`.
// Nothing is sent anywhere: the page does its arithmetic in the browser.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
// the only parts of the package the page needs
const OPEN_DIRS = ['web', 'src', 'docs'];

/**
 * The file a request path stands for, or null when it is not one the page may have.
 * @param {string} urlPath  the path part of the request URL
 * @param {string} [root]
 * @returns {string | null}
 */
export function resolveFile(urlPath, root = ROOT) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  if (p === '/' || p === '') p = '/index.html';
  const parts = p.split('/').filter(Boolean);
  if (parts.some((s) => s === '..' || s === '.' || s.startsWith('.'))) return null;
  if (parts.length === 1 ? parts[0] !== 'index.html' : !OPEN_DIRS.includes(parts[0])) return null;
  if (!(path.extname(parts[parts.length - 1]).toLowerCase() in TYPES)) return null;
  const file = path.resolve(root, ...parts);
  return file.startsWith(root + path.sep) ? file : null;
}

/**
 * @param {{ port?: number, host?: string, root?: string }} [opts]
 * @returns {Promise<{ port: number, url: string, close: () => Promise<void> }>}
 */
export function startServer(opts = {}) {
  const root = opts.root || ROOT;
  const host = opts.host || '127.0.0.1';
  const server = createServer(async (req, res) => {
    const headers = { 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...headers, allow: 'GET, HEAD' }).end(); return; }
    const file = resolveFile(new URL(req.url || '/', 'http://localhost').pathname, root);
    if (!file) { res.writeHead(404, { ...headers, 'content-type': 'text/plain; charset=utf-8' }).end('Not found'); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { ...headers, 'content-type': TYPES[/** @type {keyof typeof TYPES} */ (path.extname(file).toLowerCase())], 'content-length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, { ...headers, 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    }
  });
  /** @param {number} port @returns {Promise<number>} */
  const listen = (port) => new Promise((resolve, reject) => {
    const onError = (/** @type {any} */ err) => { server.off('listening', onListen); reject(err); };
    const onListen = () => { server.off('error', onError); const a = server.address(); resolve(typeof a === 'object' && a ? a.port : port); };
    server.once('error', onError);
    server.once('listening', onListen);
    server.listen(port, host);
  });
  // the usual port when it is free, so that the address stays the same from one run to the next
  const wanted = opts.port ?? 4174;
  return listen(wanted)
    .catch((err) => { if (opts.port !== undefined || err.code !== 'EADDRINUSE') throw err; return listen(0); })
    .then((port) => ({
      port, url: `http://${host === '127.0.0.1' ? 'localhost' : host}:${port}/`,
      close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r(undefined)); }),
    }));
}

/**
 * Show a page in the user's browser. Resolves to false when no way of doing that worked.
 * @param {string} url
 * @returns {Promise<boolean>}
 */
export function openInBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  return new Promise((resolve) => {
    try {
      const child = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true });
      child.once('error', () => resolve(false));
      child.once('spawn', () => { child.unref(); resolve(true); });
    } catch { resolve(false); }
  });
}

/**
 * What the page reads from the part of its address after "#": the tab, the text and the options.
 * @param {Record<string, string | undefined | null>} state
 */
export function hashFor(state) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v !== undefined && v !== null && v !== '') q.set(k, v);
  const s = q.toString();
  return s ? `#${s}` : '';
}

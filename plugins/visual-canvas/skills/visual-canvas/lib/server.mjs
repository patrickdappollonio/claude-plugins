import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readActivity } from './activity.mjs';
import { readThreads, RequestError, reviewerActions, threadsVersion } from './threads.mjs';
import { describeWorkspace, readWorkspace } from './workspace.mjs';

const web = fileURLToPath(new URL('../web/', import.meta.url));
const csp = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  'frame-src about:',
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function hostPort(host, port) {
  return host.includes(':') ? `${new URL(`http://[${host}]/`).hostname}:${port}` : `${host}:${port}`;
}

function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function matchesSecret(header, secret) {
  return typeof header === 'string' && Buffer.byteLength(header) === secret.length &&
    timingSafeEqual(Buffer.from(header), Buffer.from(secret));
}

async function jsonBody(req) {
  const limit = 3_000_000;
  if (Number(req.headers['content-length']) > limit) throw new RequestError(413, 'Thread request is too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw new RequestError(413, 'Thread request is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'Invalid JSON body.');
  }
}

function serveAsset(path, res) {
  const file = path === '/' ? 'index.html' : path.slice(1);
  const mime = file === 'index.html' ? 'text/html' :
    file === 'app.css' ? 'text/css' : /^[a-zA-Z0-9][a-zA-Z0-9_-]*\.js$/.test(file) ? 'text/javascript' : null;
  if (!mime || path === '/index.html') return false;
  let content;
  try {
    content = readFileSync(resolve(web, file));
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
  res.writeHead(200, {
    'content-type': `${mime}; charset=utf-8`,
    'content-security-policy': csp,
    // CSP does not cover WebRTC. This does by default, and srcdoc frames inherit it.
    'connection-allowlist': '(response-origin)',
  });
  res.end(content);
  return true;
}

function signature(read) {
  try {
    return JSON.stringify(read());
  } catch (error) {
    return error.message;
  }
}

export async function startServer(root, { hosts, port: preferredPort, control }) {
  const token = randomBytes(32).toString('hex');
  const update = reviewerActions(root);
  const servers = [];
  const clients = new Set();
  let lastSources;
  let lastThreads;
  let lastActivity;
  let lastPing = Date.now();
  let clock;
  let port;

  function broadcast(data) {
    for (const client of clients) {
      if (!client.write(data)) client.destroy();
    }
  }

  function scanActivity() {
    const event = `event: activity\ndata: ${JSON.stringify(readActivity(root))}\n\n`;
    if (event !== lastActivity) broadcast(event);
    lastActivity = event;
  }

  function scan() {
    if (!clients.size) return;
    scanActivity();
    const sources = signature(() => describeWorkspace(root));
    if (sources !== lastSources) broadcast('data: {"type":"change"}\n\n');
    lastSources = sources;
    const threads = signature(() => threadsVersion(root));
    if (threads !== lastThreads) broadcast('data: {"type":"comment"}\n\n');
    lastThreads = threads;
    if (Date.now() - lastPing >= 20_000) {
      broadcast(': ping\n\n');
      lastPing = Date.now();
    }
  }

  function subscribe(res) {
    if (clients.size >= 64) return json(res, 503, { error: 'Too many live clients.' });
    if (!clients.size) {
      lastSources = signature(() => describeWorkspace(root));
      lastThreads = signature(() => threadsVersion(root));
    }
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
    scanActivity();
    res.write(': connected\n\n' + lastActivity);
    clients.add(res);
    res.on('close', () => clients.delete(res));
    res.on('error', () => clients.delete(res));
  }

  function close() {
    clearInterval(clock);
    for (const server of servers) {
      server.close();
      server.closeAllConnections();
    }
  }

  async function handle(req, res, host) {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('cross-origin-resource-policy', 'same-origin');
    const authority = req.headers.host?.toLowerCase();
    if (authority !== hostPort(host, port) && !(host === '127.0.0.1' && authority === `localhost:${port}`)) {
      return json(res, 403, { error: 'Host is not served by Visual Canvas.' });
    }
    const path = req.url.split('?', 1)[0];
    const { origin, 'sec-fetch-site': fetchSite } = req.headers;
    if ((origin !== undefined && origin !== `http://${authority}`) ||
        (path.startsWith('/api/') && fetchSite !== undefined && !['same-origin', 'none'].includes(fetchSite))) {
      return json(res, 403, { error: 'Cross-origin requests are not allowed.' });
    }
    if (path === '/api/health' || path === '/api/shutdown') {
      if (host !== '127.0.0.1' || !matchesSecret(req.headers['x-canvas-control'], control)) {
        return json(res, 403, { error: 'Lifecycle authorization required.' });
      }
      if (path === '/api/health' && req.method === 'GET') return json(res, 200, { server: 'visual-canvas' });
      if (path === '/api/shutdown' && req.method === 'POST') {
        res.writeHead(204);
        return res.end(close);
      }
    }
    if (req.method === 'GET') {
      if (path === '/api/workspace') return json(res, 200, { ...readWorkspace(root), token });
      if (path === '/api/threads') return json(res, 200, { threads: readThreads(root) });
      if (path === '/api/events') return subscribe(res);
      if (serveAsset(path, res)) return;
    }
    if (path === '/api/threads' && req.method === 'POST') {
      if (!matchesSecret(req.headers['x-canvas-token'], token)) return json(res, 403, { error: 'Workspace token required.' });
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        throw new RequestError(415, 'Content-Type must be application/json.');
      }
      const body = await jsonBody(req);
      const result = await update(body);
      return json(res, body.action === 'create' ? 201 : 200, result);
    }
    return json(res, 404, { error: 'Resource not found.' });
  }

  try {
    for (const host of hosts) {
      const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, (req, res) => {
        handle(req, res, host).catch(error => {
          if (res.headersSent || res.destroyed) return res.destroy();
          if (error instanceof RequestError) return json(res, error.status, { error: error.message });
          console.error(error);
          return json(res, 500, { error: 'Visual Canvas could not read or update the workspace. See the server log.' });
        });
      });
      servers.push(server);
      await new Promise((ready, fail) => {
        server.once('error', fail);
        server.listen({ host, port: port ?? preferredPort ?? 0, ipv6Only: host.includes(':') }, () => {
          server.off('error', fail);
          ready();
        });
      });
      port ??= server.address().port;
      server.on('error', error => {
        console.error(error);
        close();
      });
    }
  } catch (error) {
    close();
    throw error;
  }
  clock = setInterval(scan, 300);
  clock.unref();
  return { port, close };
}

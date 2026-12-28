import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { closeSync, openSync, unlinkSync } from 'node:fs';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { hostPort, startServer } from './server.mjs';
import { pathInfo, readState, stateDir, withLock, writeState } from './state.mjs';
import { describeWorkspace } from './workspace.mjs';

const localhost = '127.0.0.1';
const worker = fileURLToPath(new URL('../canvas.mjs', import.meta.url));
const stateFile = root => join(stateDir(root), 'server.json');
const baseUrl = port => `http://${localhost}:${port}`;
const ipHost = ip => ip.includes(':') ? new URL(`http://[${ip}]/`).hostname.slice(1, -1) : ip;

export function tailscaleAddress(interfaces, reported) {
  for (const [name, entries] of Object.entries(interfaces)) {
    const named = /^tailscale\d*$/i.test(name);
    for (const { family, internal, address } of entries) {
      if (family !== 'IPv4' || internal || (!named && address !== reported)) continue;
      const [first, second] = address.split('.').map(Number);
      if (first === 100 && second >= 64 && second <= 127) return address;
    }
  }
}

function resolveHosts(target) {
  if (!target) return [localhost];
  const interfaces = networkInterfaces();
  let address;
  if (target === 'tailscale') {
    address = tailscaleAddress(interfaces);
    if (!address) {
      const result = spawnSync('tailscale', ['ip', '-4'], { encoding: 'utf8', timeout: 3000, windowsHide: true });
      if (result.status === 0) address = tailscaleAddress(interfaces, result.stdout.trim());
    }
    if (!address) throw new Error('Could not verify a local Tailscale IPv4 address. Check Tailscale or specify --host=IP on a trusted network.');
  } else if (isIP(target)) {
    address = target;
  } else if (Object.hasOwn(interfaces, target)) {
    const addresses = interfaces[target];
    address = (addresses.find(item => item.family === 'IPv4') ?? addresses.find(item => !item.scopeid))?.address;
    if (!address) throw new Error(`Interface ${target} has no usable address.`);
  } else {
    throw new Error('Choose one IP address, interface name, or tailscale for --host.');
  }
  address = ipHost(address);
  if (['0.0.0.0', '::', '::ffff:0:0'].includes(address)) throw new Error('Wildcard binding is disabled. Choose one address for --host.');
  return address === localhost ? [localhost] : [localhost, address];
}

export function serverState(root) {
  const state = readState(stateFile(root));
  if (state === undefined) return null;
  if (!state || !Number.isInteger(state.port) || state.port < 1 || state.port > 65535 ||
      typeof state.control !== 'string' || !/^[a-f0-9]{64}$/.test(state.control) ||
      !Array.isArray(state.hosts) || state.hosts[0] !== localhost || state.hosts.length > 2 || !state.hosts.every(isIP)) {
    throw new Error('The Visual Canvas server record is invalid.');
  }
  return state.root === root ? state : null;
}

async function controlRequest(state, path, method) {
  return fetch(`${baseUrl(state.port)}/api/${path}`, {
    method,
    headers: { 'x-canvas-control': state.control, connection: 'close' },
    signal: AbortSignal.timeout(1000),
    redirect: 'error',
  });
}

export async function isRunning(state) {
  try {
    const response = await controlRequest(state, 'health', 'GET');
    if (response.ok && response.headers.get('content-type')?.startsWith('application/json')) {
      return (await response.json()).server === 'visual-canvas';
    }
    await response.body?.cancel();
    return false;
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return false;
    throw new Error('Could not verify the Visual Canvas server over loopback. Check whether this environment allows local connections.', { cause: error });
  }
}

async function shutdown(state) {
  const response = await controlRequest(state, 'shutdown', 'POST');
  if (response.status !== 204) {
    await response.body?.cancel();
    throw new Error('The server did not authorize the shutdown request.');
  }
  const deadline = Date.now() + 3000;
  do {
    try {
      if (!await isRunning(state)) return;
    } catch (error) {
      // Closing all connections can interrupt a probe. Check again to confirm the server stopped.
      if (!['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'].includes(error.cause?.cause?.code)) throw error;
    }
    await delay(40);
  } while (Date.now() < deadline);
  throw new Error('The Visual Canvas server did not finish shutting down.');
}

export async function startWorker(root) {
  if (!process.send) throw new Error('Use --serve to start Visual Canvas.');
  const { hosts, port, control } = await new Promise(resolve => process.once('message', resolve));
  let running;
  try {
    try {
      running = await startServer(root, { hosts, port, control });
    } catch (error) {
      if (!port || error.code !== 'EADDRINUSE') throw error;
      running = await startServer(root, { hosts, control });
    }
    if (!process.connected) {
      running.close();
      return;
    }
    process.once('SIGTERM', running.close);
    process.once('SIGINT', running.close);
    writeState(stateFile(root), { root, hosts, control, port: running.port, pid: process.pid });
    process.send({ ready: true });
  } catch (error) {
    running?.close();
    console.error(error);
    if (process.connected) process.send({ error: error.message });
  }
}

async function launch(root, directory, hosts, port) {
  const control = randomBytes(32).toString('hex');
  const logPath = join(directory, `server-${randomUUID()}.log`);
  const log = openSync(logPath, 'wx', 0o600);
  let child;
  try {
    child = spawn(process.execPath, [worker, '--_worker', root], {
      detached: true,
      stdio: ['ignore', log, log, 'ipc'],
      windowsHide: true,
    });
  } finally {
    closeSync(log);
  }
  let timer;
  try {
    await new Promise((ready, fail) => {
      timer = setTimeout(() => fail(new Error('Server startup timed out.')), 5000);
      child.once('error', fail);
      child.once('exit', () => fail(new Error('Server exited during startup.')));
      child.once('message', message => {
        if (message.ready === true) ready();
        else fail(new Error(message.error));
      });
      child.send({ hosts, port, control }, error => { if (error) fail(error); });
    });
  } catch (error) {
    throw new Error(`${error.message} Server log: ${logPath}`);
  } finally {
    clearTimeout(timer);
    if (child.connected) child.disconnect();
    child.unref();
  }
  return serverState(root);
}

export async function serve(root, { restart, target }) {
  const hosts = resolveHosts(target);
  const directory = stateDir(root, true);
  return withLock(directory, 'server', async () => {
    const previous = serverState(root);
    const live = previous && await isRunning(previous);
    if (live && !restart) {
      if (target && previous.hosts.join() !== hosts.join()) throw new Error('The server is using a different host. Add --restart to change it.');
      return formatUrls(previous);
    }
    describeWorkspace(root);
    if (live) await shutdown(previous);
    return formatUrls(await launch(root, directory, hosts, previous?.port));
  });
}

function formatUrls(state, query = '') {
  const urls = [`${baseUrl(state.port)}/${query}`];
  for (const host of state.hosts.slice(1)) urls.push(`Network: http://${hostPort(host, state.port)}/${query} (trusted networks only)`);
  return urls.join('\n');
}

export async function threadLinks(root) {
  try {
    const state = serverState(root);
    if (!state || !await isRunning(state)) return null;
    return id => formatUrls(state, `?thread=${id}`);
  } catch {
    return null;
  }
}

export async function pageLink(root, params) {
  const page = params.get('page');
  if (!describeWorkspace(root).pages.some(item => item.id === page)) {
    throw new Error(`Unknown page "${page}". Run --lint to list page IDs.`);
  }
  const state = serverState(root);
  if (!state || !await isRunning(state)) throw new Error('Start the viewer with --serve DIR before linking.');
  return formatUrls(state, '?' + params);
}

export async function stop(root) {
  const directory = stateDir(root);
  if (!pathInfo(directory)) return 'Visual Canvas is stopped.';
  return withLock(directory, 'server', async () => {
    const state = serverState(root);
    if (!state) return 'Visual Canvas is stopped.';
    if (await isRunning(state)) await shutdown(state);
    unlinkSync(stateFile(root));
    return 'Visual Canvas is stopped.';
  });
}

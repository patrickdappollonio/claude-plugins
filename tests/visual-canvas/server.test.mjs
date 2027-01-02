import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { updateThread } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';

const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
const run = promisify(execFile);
const command = (...args) => run(process.execPath, [cli, ...args], { timeout: 10_000 });
const root = () => mkdtemp(join(tmpdir(), 'visual-canvas-test-'));
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';

async function workspace(t, manifest) {
  const parent = await root();
  const dir = join(parent, 'workspace');
  t.after(async () => {
    const state = await readFile(join(dir, '.visual-canvas', 'server.json')).catch(() => null);
    if (state) await command('--stop', dir);
    await rm(parent, { recursive: true, force: true });
  });
  await mkdir(dir);
  if (manifest) await writeFile(join(dir, 'canvas.json'), JSON.stringify(manifest));
  await writeFile(join(dir, 'overview.html'), '<style>p { color: red }</style><p>Hello</p><script>document.body.dataset.ready = true</script>');
  return { dir, parent };
}

async function serve(dir) {
  const { stdout } = await command('--serve', dir);
  const url = stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url, stdout);
  return url;
}

const get = (url, path, options) => fetch(new URL(path, url), { signal: AbortSignal.timeout(5000), ...options });

function writeThread(url, token, body, { origin = new URL(url).origin, headers = {} } = {}) {
  return get(url, '/api/threads', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-canvas-token': token, ...headers },
    body: JSON.stringify(body),
  });
}

async function events(url) {
  const controller = new AbortController();
  const response = await get(url, '/api/events', { signal: controller.signal });
  assert.equal(response.status, 200);
  const lines = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  return {
    async waitFor(type) {
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        while (true) {
          const end = buffer.indexOf('\n\n');
          if (end < 0) {
            const { value, done } = await lines.read();
            assert.equal(done, false, `Stream ended before emitting ${type}`);
            buffer += value;
          } else {
            const event = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const data = event.split('\n').find(line => line.startsWith('data:'));
            if (!data) continue;
            const payload = JSON.parse(data.slice(5));
            const name = event.split('\n').find(line => line.startsWith('event:'));
            if ((name ? name.slice(6).trim() : payload.type) === type) return payload;
          }
        }
      } finally {
        clearTimeout(timeout);
      }
    },
    close: () => controller.abort(),
  };
}

test('CLI discovers HTML, lints manifests and rejects files outside the workspace', async (t) => {
  const { dir, parent } = await workspace(t);
  const { stdout: dirResult } = await command('--docdir');
  const newDir = dirResult.trim();
  t.after(() => rm(newDir, { recursive: true, force: true }));
  assert.notEqual(newDir, dir);
  const { stdout: help } = await command('--help');
  for (const option of ['--serve', '--stop', '--lint', '--import', '--embed-image', '--comments', '--reply', '--status', '--activity', '--watch-comments']) {
    assert.ok(help.includes(option), option);
  }
  assert.match((await command('--lint', dir)).stdout, /overview/i);
  const file = join(dir, 'canvas.json');
  const page = { id: 'overview', title: 'Overview', type: 'canvas', file: 'overview.html' };
  await writeFile(file, JSON.stringify({ title: 'Review', pages: [page] }));
  assert.match((await command('--lint', dir)).stdout, /1200\s*[×x]\s*800/);
  for (const nested of [{ type: 'board' }, { pages: [page] }, { children: [page] }]) {
    await writeFile(file, JSON.stringify({ title: 'Review', pages: [{ ...page, ...nested }] }));
    await assert.rejects(command('--lint', dir), /top-level pages/i);
  }
  await writeFile(file, JSON.stringify({ title: 'Review', pages: [{ ...page, height: null }] }));
  await assert.rejects(command('--lint', dir), /height.*positive number/i);
  await writeFile(file, JSON.stringify({ title: 'Review', pages: [page, page] }));
  await assert.rejects(command('--lint', dir), /duplicate/i);
  await writeFile(join(parent, 'private.html'), '<p>Private</p>');
  await writeFile(file, JSON.stringify({ title: 'Review', pages: [{ ...page, file: '../private.html' }] }));
  await assert.rejects(command('--lint', dir), /relative|outside/i);
  if (process.platform !== 'win32') {
    await symlink(join(parent, 'private.html'), join(dir, 'link.html'));
    await writeFile(file, JSON.stringify({ title: 'Review', pages: [{ ...page, file: 'link.html' }] }));
    await assert.rejects(command('--lint', dir), /symlink|outside/i);
  }
});

test('server serves workspace JSON, enforces browser boundaries, and reports live changes', async (t) => {
  const { dir } = await workspace(t, {
    title: 'Release review',
    pages: [
      { id: 'overview', title: 'Overview', type: 'document', file: 'overview.html' },
      { id: 'map', title: 'Map', type: 'canvas', file: 'overview.html', width: 640 },
    ],
  });
  const url = await serve(dir);
  const response = await get(url, '/api/workspace');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  const { title, board, pages, token } = await response.json();
  assert.equal(title, 'Release review');
  assert.equal(board, true);
  assert.match(pages[0].html, /<script>/);
  assert.equal(pages[1].width, 640);
  assert.equal(pages[1].height, 800);
  for (const path of ['/overview.html', '/canvas.json', '/.visual-canvas/server.json', '/%2e%2e/CLAUDE.md']) {
    assert.equal((await get(url, path)).status, 404, path);
  }
  for (const origin of ['null', 'https://untrusted.example']) {
    for (const path of ['/api/workspace', '/api/threads', '/api/events']) {
      assert.equal((await get(url, path, { headers: { origin } })).status, 403, path);
    }
    assert.equal((await writeThread(url, token, {}, { origin })).status, 403);
  }
  assert.equal((await get(url, '/api/workspace', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  const badHost = await new Promise((resolve, reject) => {
    request(new URL('/api/workspace', url), { headers: { host: 'untrusted.example' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject).end();
  });
  assert.equal(badHost, 403);
  assert.equal((await writeThread(url, 'invalid', {})).status, 403);
  assert.equal((await writeThread(url, token, {}, { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await get(url, '/api/shutdown', { method: 'POST', headers: { 'x-canvas-token': token } })).status, 403);
  const preview = { kind: 'preview', label: 'Map', childId: 'map', x: 0, y: 1 };
  const post = (anchor, pageId = 'board') => writeThread(url, token, { action: 'create', pageId, anchor, text: 'Review' });
  assert.equal((await post(preview)).status, 201);
  assert.match((await command('--comments', dir)).stdout, /Iframe position unknown.*card percentages/i);
  const previewFrame = { width: 710, height: 1120, x: 710, y: 342 };
  assert.equal((await post({ ...preview, previewFrame })).status, 400);
  assert.equal((await post({ ...preview, childId: 'missing' })).status, 400);
  assert.equal((await post(preview, 'overview')).status, 400);
  const stream = await events(url);
  try {
    await writeFile(join(dir, 'overview.html'), '<p>Revised</p>');
    await stream.waitFor('change');
    assert.match((await (await get(url, '/api/workspace')).json()).pages[0].html, /Revised/);
  } finally {
    stream.close();
  }
});

test('HTTP and offline CLI preserve concurrent replies, anchor geometry, status and a crop', async (t) => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token, pages } = await (await get(url, '/api/workspace')).json();
  const stream = await events(url);
  const anchor = {
    kind: 'image', x: 0.25, y: 0.75, label: 'Legend', pixelX: 25, pixelY: 75, imageWidth: 100, imageHeight: 100, crop: png,
    frames: ['#reader', 'iframe.map'], element: '#legend', elementX: 0.1, elementY: 0.9, documentX: 0.3, documentY: 0.95, surface: 'frame',
  };
  try {
    const invalid = await writeThread(url, token, { action: 'create', pageId: pages[0].id, anchor: { ...anchor, x: 2 }, text: 'bad' });
    assert.equal(invalid.status, 400);
    const create = await writeThread(url, token, { action: 'create', pageId: pages[0].id, anchor, author: 'agent', text: 'Please fix legend' });
    assert.equal(create.status, 201);
    const { thread } = await create.json();
    assert.match(thread.id, /^\d+$/);
    assert.deepEqual(thread.anchor, anchor);
    assert.equal(thread.messages[0].author, 'user');
    await stream.waitFor('comment');
    await Promise.all([
      command('--reply', dir, thread.id, 'Fix in progress'),
      command('--reply', dir, thread.id, 'Checking labels'),
      writeThread(url, token, { action: 'reply', id: thread.id, text: 'Add units too' }).then(res => assert.equal(res.status, 200)),
    ]);
    await stream.waitFor('comment');
    const { threads } = await (await get(url, '/api/threads')).json();
    assert.deepEqual(threads[0].messages.map(m => m.text).sort(), ['Add units too', 'Checking labels', 'Fix in progress', 'Please fix legend']);
    assert.equal(threads[0].messages.filter(m => m.author === 'agent').length, 2);
    await command('--status', dir, thread.id, 'reviewed');
    await stream.waitFor('comment');
    const invalidCrop = await writeThread(url, token, {
      action: 'create', pageId: pages[0].id, anchor: { ...anchor, crop: 'data:image/png;base64,AAAA' }, text: 'No usable crop',
    });
    assert.equal(invalidCrop.status, 400);
    await command('--stop', dir);
    assert.equal((await command('--status', dir, thread.id, 'completed', '--revision', '4')).stderr, '');
    const digest = (await command('--comments', dir, '--all')).stdout;
    for (const value of ['Overview', 'Legend', '25', '75', 'Fix in progress', 'Add units too', 'completed']) {
      assert.match(digest, new RegExp(value, 'i'));
    }
    assert.match(digest, /document x 30.0%, y 95.0%/i);
    assert.match(digest, /element x 10.0%, y 90.0%/i);
    assert.match(digest, /Frames: #reader → iframe.map\s+Element: #legend/);
    assert.doesNotMatch(digest, /base64|iVBOR|\?thread=/);
    const cropPath = digest.match(/Crop: (.+\.png)/)?.[1];
    assert.ok(cropPath, digest);
    assert.deepEqual(await readFile(cropPath), Buffer.from(png.split(',')[1], 'base64'));
    assert.ok((await command('--comments', dir, '--all')).stdout.includes(cropPath));
    assert.doesNotMatch((await command('--comments', dir)).stdout, /Please fix legend/);
    const saved = JSON.parse(await readFile(join(dir, '.visual-canvas', 'threads.json'), 'utf8'));
    assert.deepEqual(saved.threads[0].history.map(h => [h.status, h.author]), [['submitted', 'user'], ['reviewed', 'agent'], ['completed', 'agent']]);
  } finally {
    stream.close();
  }
});

for (const author of ['user', 'agent']) {
  test(`a valid ${author} reply reopens a completed thread exactly once`, async (t) => {
    const { dir } = await workspace(t);
    const url = await serve(dir);
    const { token } = await (await get(url, '/api/workspace')).json();
    const post = body => writeThread(url, token, body);
    const read = async () => (await (await get(url, '/api/threads')).json()).threads[0];
    const { thread: { id } } = await (await post({
      action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text: 'Fix title',
    })).json();
    async function reply(text) {
      if (author === 'agent') {
        await command('--reply', dir, id, text);
        return read();
      }
      const response = await post({ action: 'reply', id, text });
      assert.equal(response.status, 200);
      return (await response.json()).thread;
    }

    const { thread: closed } = await (await post({ action: 'status', id, status: 'completed', revision: 0 })).json();
    assert.equal(closed.status, 'completed');
    if (author === 'user') {
      assert.equal((await post({ action: 'reply', id, text: ' ' })).status, 400);
    } else {
      await assert.rejects(command('--reply', dir, id, ' '), /Comment text/);
    }
    assert.deepEqual(await read(), closed);

    const text = 'Check spelling';
    const reopened = await reply(text);
    const { at } = reopened.messages.at(-1);
    assert.equal(reopened.status, 'submitted');
    assert.deepEqual(reopened.messages, [...closed.messages, { author, text, at }]);
    assert.deepEqual(reopened.history, [...closed.history, { status: 'submitted', author, at }]);
    assert.match((await command('--comments', dir)).stdout, /Check spelling/);

    for (const status of ['submitted', 'reviewed']) {
      if (status === 'reviewed') await command('--status', dir, id, status);
      const before = await read();
      const thread = await reply('Also check spacing');
      assert.equal(thread.status, status);
      assert.deepEqual(thread.history, before.history);
      assert.equal(thread.messages.length, before.messages.length + 1);
    }
  });
}

test('new feedback prevents stale status changes from the viewer and CLI', async t => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  const post = body => writeThread(url, token, body);
  const { thread: { id } } = await (await post({
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text: 'Review',
  })).json();
  const status = { action: 'status', id, status: 'completed' };
  await post({ action: 'reply', id, text: 'Wait for approval' });
  assert.equal((await post({ ...status, revision: 0 })).status, 409);
  assert.equal((await post(status)).status, 409);
  await assert.rejects(command('--status', dir, id, 'completed'), /--revision/);
  await assert.rejects(command('--status', dir, id, 'completed', '--revision', '0'), /Thread changed/);
  await assert.rejects(command('--reply', dir, id, 'Done', '--revision', '0'), /Thread changed/);
  assert.match((await command('--comments', dir)).stdout, /submitted · revision 1/);
  assert.match((await command('--reply', dir, id, 'Done', '--revision', '1')).stdout, /revision 2/);
  let revision = 2;
  for (const handoff of ['responded', 'ready-for-review']) {
    await assert.rejects(command('--status', dir, id, handoff), /--revision/);
    await assert.rejects(command('--status', dir, id, handoff, '--revision', '1'), /Thread changed/);
    assert.equal((await post({ ...status, status: handoff, revision })).status, 400);
    await command('--status', dir, id, handoff, '--revision', String(revision));
    revision++;
    await command('--reply', dir, id, 'Follow-up from the agent', '--revision', String(revision));
    revision++;
    assert.match((await command('--comments', dir)).stdout, new RegExp(handoff + ' · revision ' + revision));
    const { thread } = await (await post({ action: 'reply', id, text: 'A reviewer follow-up' })).json();
    revision++;
    assert.equal(thread.status, 'submitted');
    assert.equal(thread.reviewerRevision, revision);
  }
  await command('--status', dir, id, 'completed', '--revision', String(revision));
  assert.match((await command('--comments', dir, '--all')).stdout, /completed · revision 9/);
});

test('reviewer changes preserve attribution and reject stale message positions', async t => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  const post = body => writeThread(url, token, body);
  const read = async () => (await (await get(url, '/api/threads')).json()).threads[0];
  const { thread: { id } } = await (await post({
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text: 'Review',
  })).json();
  await command('--reply', dir, id, 'Original');
  await command('--status', dir, id, 'completed', '--revision', '1');
  const before = await read();
  const edit = { action: 'edit', id, revision: 2, index: 1, text: ' Updated ', author: 'user' };
  const response = await post(edit);
  assert.equal(response.status, 200);
  const { thread } = await response.json();
  const { editedAt } = thread.messages[1];
  assert.equal(new Date(editedAt).toISOString(), editedAt);
  assert.deepEqual(thread.messages, [before.messages[0], { ...before.messages[1], text: 'Updated', editedAt }]);
  assert.equal(thread.revision, 3);
  assert.deepEqual(thread.history, before.history);
  assert.equal(thread.status, 'completed');
  assert.match((await command('--comments', dir, '--all')).stdout, /agent .*edited by (user|reviewer).*Updated/i);
  for (const action of ['edit', 'deleteMessage', 'deleteThread']) {
    assert.equal((await post({ ...edit, action })).status, 409);
  }
  for (const invalid of [{ index: -1 }, { index: 2 }, { index: '1' }, { text: '  ' }]) {
    assert.equal((await post({ ...edit, revision: 3, ...invalid })).status, 400);
  }
  assert.deepEqual(await read(), thread);
  const stream = await events(url);
  t.after(stream.close);
  const deletion = { action: 'deleteMessage', id, revision: 3, index: 0 };
  const results = await Promise.all([post(deletion), post(deletion)]);
  assert.deepEqual(results.map(res => res.status).sort(), [200, 409]);
  const deleted = await results.find(res => res.ok).json();
  assert.deepEqual(deleted.thread.messages, [thread.messages[1]]);
  await stream.waitFor('comment');
  await command('--reply', dir, id, 'Intervening reply');
  const latest = await read();
  const undo = { action: 'undo', undoToken: deleted.undoToken, thread: before };
  assert.equal((await post({ ...undo, undoToken: 'invalid' })).status, 409);
  const { thread: restored } = await (await post(undo)).json();
  assert.deepEqual(restored.messages, [...thread.messages, latest.messages.at(-1)]);
  assert.deepEqual(restored.history, latest.history);
  assert.equal(restored.status, 'submitted');
  assert.equal(restored.revision, 6);
  assert.equal((await post(undo)).status, 409);
  assert.deepEqual(await read(), restored);

  const first = await (await post({ ...deletion, revision: restored.revision })).json();
  const second = await (await post({ ...deletion, revision: first.thread.revision })).json();
  const restore = ({ undoToken }) => post({ action: 'undo', undoToken });
  assert.equal((await restore(first)).status, 409);
  assert.equal((await restore(second)).status, 200);
  assert.equal((await restore(first)).status, 200);
  assert.deepEqual((await read()).messages, restored.messages);
});

test('deleted thread links survive undo and stay reserved across restarts', async t => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  let { token } = await (await get(url, '/api/workspace')).json();
  const post = async body => (await writeThread(url, token, body)).json();
  const create = text => post({
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text,
  });
  const { thread } = await create('First');
  const deleted = await post({ action: 'deleteMessage', id: thread.id, index: 0, revision: 0 });
  assert.equal(deleted.thread, null);
  assert.match((await command('--comments', dir, '--thread', thread.id)).stdout, /Thread #1 .*deleted/i);
  assert.equal(typeof deleted.undoToken, 'string');
  assert.doesNotMatch(await readFile(join(dir, '.visual-canvas', 'threads.json'), 'utf8'), /First/);
  assert.equal((await create('Second')).thread.id, '2');
  const restored = await post({ action: 'undo', undoToken: deleted.undoToken });
  assert.deepEqual(restored.thread.anchor, thread.anchor);
  assert.deepEqual(restored.thread.messages, thread.messages);
  assert.ok(restored.thread.revision > 0);
  const { threads } = await (await get(url, '/api/threads')).json();
  assert.deepEqual(threads.map(item => item.id), ['1', '2']);
  const { undoToken } = await post({ action: 'deleteThread', id: '2', revision: 0 });
  await command('--serve', dir, '--restart');
  token = (await (await get(url, '/api/workspace')).json()).token;
  assert.equal((await writeThread(url, token, { action: 'undo', undoToken })).status, 409);
  assert.equal((await create('Third')).thread.id, '3');
});

test('invalid anchors cannot enter the shared review', async (t) => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  const html = { kind: 'html', label: 'Heading', x: 0, y: 1 };
  const image = { ...html, kind: 'image', imageWidth: 20, imageHeight: 10, pixelX: 0, pixelY: 9 };
  for (const anchor of [
    ...[null, '#outer', [], [''], [42], ['x'.repeat(513)], Array(9).fill('#outer')].map(frames => ({ ...html, frames })),
    { ...html, kind: 'point', frames: ['#outer'] },
    { ...html, element: {} }, { ...html, quote: [] }, { ...html, documentX: 0, documentY: 2 },
    { ...html, elementX: -1, elementY: 0 }, { ...html, documentX: '0', documentY: 0 },
    { ...image, pixelX: 20 }, { ...image, pixelY: -1 }, { ...image, imageHeight: 9.5 },
    { ...image, imageId: 42 }, { ...image, pixelY: undefined },
  ]) {
    const response = await writeThread(url, token, { action: 'create', pageId: 'overview', anchor, text: 'Invalid' });
    assert.equal(response.status, 400, JSON.stringify(anchor));
  }
  assert.deepEqual(await (await get(url, '/api/threads')).json(), { threads: [] });
  const frames = Array(8).fill('x'.repeat(512));
  const response = await writeThread(url, token, {
    action: 'create', pageId: 'overview', anchor: { ...html, frames, element: '#title' }, text: 'Heading',
  });
  assert.deepEqual((await response.json()).thread.anchor.frames, frames);
});

test('Tailscale requires a named interface or a locally assigned address confirmed by its CLI', async () => {
  const { tailscaleAddress } = await import('../../plugins/visual-canvas/skills/visual-canvas/lib/lifecycle.mjs');
  const interfaces = { mobile: [{ family: 'IPv4', address: '100.64.1.1' }] };
  assert.equal(tailscaleAddress(interfaces), undefined);
  assert.equal(tailscaleAddress(interfaces, '100.64.1.2'), undefined);
  const vpn = [{ family: 'IPv4', address: '100.64.1.2' }];
  assert.equal(tailscaleAddress({ ...interfaces, tailscale0: vpn }), '100.64.1.2');
  assert.equal(tailscaleAddress({ ...interfaces, utun4: vpn }, '100.64.1.2'), '100.64.1.2');
});

test('starts one server for the same workspace, restarts, and stops without a PID signal', async (t) => {
  const { dir } = await workspace(t);
  await assert.rejects(command('--serve', dir, '--host=0.0.0.0'), /wildcard|one address/i);
  const [url, concurrent] = await Promise.all([serve(dir), serve(dir)]);
  assert.equal(concurrent, url);
  const before = await (await get(url, '/api/workspace')).json();
  const shared = await command('--serve', dir, '--restart', '--host=::1');
  assert.match(shared.stdout, /Network:/);
  const record = join(dir, '.visual-canvas', 'server.json');
  const saved = await readFile(record);
  const { token, pages } = await (await get(url, '/api/workspace')).json();
  const { port, control } = JSON.parse(saved);
  const links = id => [`${url}?thread=${id}`, `http://[::1]:${port}/?thread=${id}`];
  for (const text of ['First', 'Second']) {
    const response = await writeThread(url, token, {
      action: 'create', pageId: pages[0].id, anchor: { kind: 'point', x: 0, y: 0, label: text }, text,
    });
    assert.equal(response.status, 201);
  }
  const reply = await command('--reply', dir, '2', 'Done');
  await command('--status', dir, '2', 'completed', '--revision', '1');
  const open = await command('--comments', dir);
  const all = await command('--comments', dir, '--all');
  const selected = (await command('--comments', dir, '--thread', '2,99')).stdout;
  assert.match(selected, /Thread #2 · completed/);
  assert.match(selected, /Done/);
  assert.match(selected, /Thread #99 .*missing/i);
  assert.deepEqual(selected.match(/http:\/\/\S+/g), links(2));
  assert.equal((await command('--comments', dir, '--thread', '1,2')).stdout, all.stdout);
  for (const ids of ['', '0', '01', '1,,2', '2,bad', '-1']) {
    await assert.rejects(command('--comments', dir, '--thread', ids), /--thread/);
  }
  for (const [output, expected] of [[reply, links(2)], [open, links(1)], [all, [...links(1), ...links(2)]]]) {
    assert.deepEqual(output.stdout.match(/http:\/\/\S+/g), expected);
    assert.ok(!output.stdout.includes(token) && !output.stdout.includes(control));
  }
  const restart = await command('--serve', dir, '--restart');
  assert.equal(restart.stdout.trim(), url);
  const newURL = restart.stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(newURL, restart.stdout);
  const after = await (await get(newURL, '/api/workspace')).json();
  assert.notEqual(before.token, after.token);
  assert.deepEqual((await command('--comments', dir)).stdout.match(/http:\/\/\S+/g), [`${newURL}?thread=1`]);
  await command('--stop', dir);
  await assert.rejects(get(newURL, '/api/workspace'));
  await writeFile(record, saved);
  assert.doesNotMatch((await command('--comments', dir)).stdout, /\?thread=/);
  assert.equal((await command('--reply', dir, '1', 'Offline')).stdout.trim(), 'Replied to thread #1.');
  assert.equal((await command('--serve', dir)).stdout.trim(), url);
});

test('stop retries a dropped health check only after shutdown is authorized', async t => {
  const { dir } = await workspace(t);
  const control = 'a'.repeat(64);
  let drop = true;
  let stopping = false;
  let retries = 0;
  const server = createServer((req, res) => {
    assert.equal(req.headers['x-canvas-control'], control);
    if (req.url === '/api/shutdown') {
      stopping = true;
      drop = true;
      return res.writeHead(204).end();
    }
    assert.equal(req.url, '/api/health');
    if (drop) {
      drop = false;
      return req.socket.destroy();
    }
    res.writeHead(200, { 'content-type': 'application/json' }).end('{"server":"visual-canvas"}');
    if (stopping) {
      retries++;
      server.close();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const state = { root: await realpath(dir), port: server.address().port, hosts: ['127.0.0.1'], control };
  await mkdir(join(dir, '.visual-canvas'));
  await writeFile(join(dir, '.visual-canvas', 'server.json'), JSON.stringify(state));
  await assert.rejects(command('--stop', dir), /Could not verify/);
  assert.equal(stopping, false);
  await command('--stop', dir);
  assert.equal(retries, 1);
});

test('a copied workspace cannot stop or reuse the original server', async (t) => {
  const { dir } = await workspace(t);
  const { dir: copy } = await workspace(t);
  const url = await serve(dir);
  await cp(dir, copy, { recursive: true });
  await command('--stop', copy);
  assert.equal((await get(url, '/api/workspace')).status, 200);

  await cp(dir, copy, { recursive: true });
  await writeFile(join(copy, 'overview.html'), '<p>Copy</p>');
  const copyUrl = await serve(copy);
  assert.notEqual(copyUrl, url);
  assert.equal((await (await get(copyUrl, '/api/workspace')).json()).pages[0].html, '<p>Copy</p>');
  await command('--stop', copy);
  assert.equal((await get(url, '/api/workspace')).status, 200);
});

async function withWatcher(dir, check) {
  const abort = new AbortController();
  const watcher = spawn(process.execPath, [cli, '--watch-comments', dir], {
    stdio: ['ignore', 'pipe', 'pipe'],
    signal: abort.signal,
  });
  const ended = new Promise(resolve => watcher.once('close', resolve));
  watcher.on('error', error => { if (error.name !== 'AbortError') throw error; });
  const output = [];
  createInterface({ input: watcher.stdout }).on('line', line => output.push(line));
  const status = [];
  createInterface({ input: watcher.stderr }).on('line', line => status.push(line));
  async function nextStatus() {
    for (let i = 0; i < 100 && !status.length; i++) await delay(50);
    assert.ok(status.length, 'Timed out waiting for listener status on stderr');
    return status.shift();
  }
  try {
    await check(output, nextStatus);
  } finally {
    abort.abort();
    await ended;
  }
}

test('the feedback listener reports local fallback and delivers feedback without a server', async t => {
  const { dir } = await workspace(t);
  await withWatcher(dir, async (output, nextStatus) => {
    const ready = await nextStatus();
    assert.match(ready, /listener ready.*local/i);
    assert.match(ready, /--comments DIR --all/);
    assert.deepEqual(output, []);
    const thread = await updateThread(dir, {
      action: 'create', pageId: 'overview', anchor: { kind: 'point', label: 'Note', x: 0, y: 0 }, text: 'Local feedback',
    }, 'user');
    for (let i = 0; i < 60 && !output.length; i++) await delay(50);
    assert.equal(output.length, 1);
    assert.ok(output[0].includes('#' + thread.id));
    assert.doesNotMatch(output[0], /Local feedback/);
    assert.match(output[0], /--comments DIR --thread 1\b/);
    for (const count of [10, 11]) {
      const ids = [];
      output.length = 0;
      for (let i = 0; i < count; i++) {
        const created = await updateThread(dir, {
          action: 'create', pageId: 'overview', anchor: thread.anchor, text: 'More feedback',
        }, 'user');
        ids.push(created.id);
      }
      for (let i = 0; i < 60 && !output.length; i++) await delay(50);
      assert.ok(output[0].includes(count === 10 ? '--comments DIR --thread ' + ids.join(',') : '--comments DIR --all'));
    }
  });
});

test('a stale server record produces a local readiness signal', async t => {
  const { dir } = await workspace(t);
  await serve(dir);
  const path = join(dir, '.visual-canvas', 'server.json');
  const record = await readFile(path);
  await command('--stop', dir);
  await writeFile(path, record);
  await withWatcher(dir, async (output, nextStatus) => {
    assert.match(await nextStatus(), /listener ready.*interrupted.*local.*--comments DIR --all/i);
    assert.deepEqual(output, []);
  });
  const other = await workspace(t);
  const port = Number(new URL(await serve(other.dir)).port);
  await writeFile(path, JSON.stringify({ ...JSON.parse(record), port }));
  await withWatcher(dir, async (output, nextStatus) => {
    assert.match(await nextStatus(), /listener ready.*local/i);
    await updateThread(dir, {
      action: 'create', pageId: 'overview', anchor: { kind: 'point', label: 'Note', x: 0, y: 0 }, text: 'Local feedback',
    }, 'user');
    for (let i = 0; i < 60 && !output.length; i++) await delay(50);
    assert.match(output[0], /--comments DIR --thread 1\b/);
  });
});

test('the feedback listener skips history and agent activity and catches up after restart', async (t) => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token, pages } = await (await get(url, '/api/workspace')).json();
  const anchor = { kind: 'point', label: 'Note', x: 0.4, y: 0.6 };
  const { thread } = await (await writeThread(url, token, {
    action: 'create', pageId: pages[0].id, anchor, text: 'Existing feedback',
  })).json();
  const env = { ...process.env };
  delete env.CODEX_THREAD_ID;
  await assert.rejects(
    run(process.execPath, [cli, '--watch-comments', dir, '--codex'], { timeout: 3000, env }),
    /CODEX_THREAD_ID/,
  );
  await withWatcher(dir, async (output, nextStatus) => {
    assert.match(await nextStatus(), /listener ready.*server events/i);
    await command('--reply', dir, thread.id, 'Agent update');
    await command('--status', dir, thread.id, 'reviewed');
    await delay(900);
    assert.equal(output.length, 0);
    const reply = await writeThread(url, token, { action: 'reply', id: thread.id, text: 'First new reviewer reply' });
    assert.equal(reply.status, 200);
    for (let i = 0; i < 60 && !output.length; i++) await delay(50);
    assert.match(output[0], /feedback in 1 thread/);
    assert.ok(output[0].includes('#' + thread.id));
    assert.doesNotMatch(output[0], /reviewer reply|Agent update|Existing feedback/);
    const restarted = await command('--serve', dir, '--restart');
    assert.match(await nextStatus(), /interrupted.*local.*--comments DIR --all/i);
    const newURL = restarted.stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    const { token: newToken } = await (await get(newURL, '/api/workspace')).json();
    await writeThread(newURL, newToken, { action: 'reply', id: thread.id, text: 'Feedback during reconnect' });
    for (let i = 0; i < 60 && output.length < 2; i++) await delay(50);
    await delay(700);
    assert.equal(output.length, 2);
    const post = body => writeThread(newURL, newToken, { id: thread.id, ...body });
    const latest = (await (await get(newURL, '/api/threads')).json()).threads[0];
    assert.equal((await post({ action: 'deleteMessage', index: 0, revision: latest.revision })).status, 200);
    assert.equal((await post({ action: 'reply', text: 'Replacement' })).status, 200);
    for (let i = 0; i < 60 && output.length < 3; i++) await delay(50);
    assert.match(await nextStatus(), /listener ready.*server events/i);
    assert.deepEqual(output, [output[0], output[0], output[0]]);
  });
});

test('comment reports remind agents about workspace activity without changing it', async t => {
  const { dir } = await workspace(t);
  const activityFile = join(dir, '.visual-canvas', 'activity.json');
  const reminderHeading = /^Workspace activity reminder$/m;
  const check = output => {
    const sections = output.split(reminderHeading);
    assert.equal(sections.length, 2, output);
    const reminder = sections[1];
    for (const state of ['working', 'done', 'idle']) {
      assert.match(reminder, new RegExp(`--activity DIR ${state}\\b`));
    }
    assert.match(reminder, /milestones?\b/i);
    assert.match(reminder, /reading\b/i);
  };
  const cursor = output => {
    const match = output.match(/^Reviewer feedback cursor: ([a-f0-9]{64})\n/);
    assert.ok(match, output);
    return match[1];
  };
  const emptyFilters = [[], ['--all'], ['--thread', '1']];
  for (const args of emptyFilters) check((await command('--comments', dir, ...args)).stdout);
  const initial = (await command('--wait-comments', dir)).stdout;
  check(initial);
  const before = cursor(initial);
  await assert.rejects(readFile(activityFile), { code: 'ENOENT' });

  for (const text of ['First review', 'Second review']) {
    await updateThread(dir, {
      action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text,
    }, 'user');
  }
  await command('--activity', dir, 'working', '--label', 'Updating the overview');
  const activity = await readFile(activityFile, 'utf8');
  for (const args of [[], ['--all'], ['--thread', '1,2']]) {
    const { stdout } = await command('--comments', dir, ...args);
    check(stdout);
    assert.match(stdout, /First review/);
    assert.match(stdout, /Second review/);
  }
  const snapshot = (await command('--wait-comments', dir, before)).stdout;
  check(snapshot);
  assert.match(snapshot, /Second review/);
  const next = cursor(snapshot);
  assert.notEqual(next, before);
  const quiet = (await command('--wait-comments', dir, next, '--timeout', '1')).stdout;
  assert.equal(quiet, `Reviewer feedback cursor: ${next}\n\nNo new reviewer feedback.\n`);
  assert.equal(await readFile(activityFile, 'utf8'), activity);
});

test('listener reminder follows completed updates and feedback handoffs', async t => {
  const { dir } = await workspace(t);
  await updateThread(dir, {
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text: 'Review',
  }, 'user');
  const check = output => {
    assert.match(output, /if.*review.*(listener|listening)/i);
    assert.match(output, /already running/i);
    assert.match(output, /--watch-comments DIR/);
    assert.match(output, /--wait-comments DIR CURSOR/);
    assert.match(output, /latest cursor/i);
  };
  const done = (await command('--activity', dir, 'done')).stdout;
  assert.match(done, /^Workspace activity is done\./);
  check(done);
  for (const [status, revision] of [['responded', '0'], ['ready-for-review', '1']]) {
    const output = (await command('--status', dir, '1', status, '--revision', revision)).stdout;
    assert.match(output, new RegExp(`^Thread #1 is ${status} \\(revision ${Number(revision) + 1}\\)\\.`));
    check(output);
  }
  for (const state of ['working', 'idle']) {
    assert.equal((await command('--activity', dir, state)).stdout, `Workspace activity is ${state}.\n`);
  }
  assert.equal((await command('--status', dir, '1', 'completed', '--revision', '2')).stdout,
    'Thread #1 is completed (revision 3).\n');
});

test('activity accepts one short working label or a positive batch count', async t => {
  const { dir } = await workspace(t);
  const set = (...args) => command('--activity', dir, ...args);
  const label = '🎨'.repeat(72);
  await set('working', '--label', '  ' + label + '  ');
  const file = join(dir, '.visual-canvas', 'activity.json');
  assert.equal(JSON.parse(await readFile(file)).label, label);
  for (const args of [
    ['done', '--count', '7'], ['idle', '--label', 'test'], ['working', '--unknown', '7'],
    ['working', '--label'], ['working', '--label', 'test', '--count', '2'],
    ...[' ', 'a\nb', 'a\x7fb', 'a\u2028b', label + '!'].map(value => ['working', '--label', value]),
    ...['0', '-2', '1.5', '1e2', '9007199254740992'].map(value => ['working', '--count', value]),
  ]) await assert.rejects(set(...args), /--activity/);
  assert.equal(JSON.parse(await readFile(file)).label, label);
});

test('workspace activity streams snapshots, refreshes a cycle and clears abandoned work', async t => {
  const { dir } = await workspace(t);
  const set = (...args) => command('--activity', dir, ...args);
  await assert.rejects(set('busy'), /Usage: .*--activity/);
  await assert.rejects(set('working', 'private'), /Usage: .*--activity/);
  const url = await serve(dir);
  const stream = await events(url);
  t.after(stream.close);
  const next = () => stream.waitFor('activity');
  const idle = { state: 'idle', id: '', at: 0 };
  assert.deepEqual(await next(), idle);
  await set('working');
  const start = await next();
  assert.equal(start.state, 'working');
  assert.ok(start.id);
  assert.ok(start.at > 0 && start.at <= Date.now());
  await set('working', '--label', 'Updating badges');
  const refreshed = await next();
  assert.equal(refreshed.id, start.id);
  assert.equal(refreshed.label, 'Updating badges');
  assert.ok(refreshed.at > start.at);
  await set('done');
  const done = await next();
  assert.deepEqual(done, { state: 'done', id: start.id, at: done.at });
  const late = await events(url);
  t.after(late.close);
  assert.deepEqual(await late.waitFor('activity'), done);
  await set('working');
  const working = await next();
  assert.notEqual(working.id, start.id);
  const file = join(dir, '.visual-canvas', 'activity.json');
  await writeFile(file, JSON.stringify({ ...working, private: dir, label: { private: dir } }));
  const reconnect = await events(url);
  t.after(reconnect.close);
  assert.deepEqual(await reconnect.waitFor('activity'), working);
  await writeFile(file, JSON.stringify({ ...working, at: Date.now() - 15 * 60_000 }));
  assert.deepEqual(await next(), idle);
  await set('working');
  assert.notEqual((await next()).id, working.id);
  await set('idle');
  assert.deepEqual(await next(), idle);
});

test('activity recovers from invalid state and retains the ID of work completed between scans', async t => {
  const { dir } = await workspace(t);
  const file = join(dir, '.visual-canvas', 'activity.json');
  await command('--activity', dir, 'working');
  const start = JSON.parse(await readFile(file));
  await command('--activity', dir, 'done');
  const url = await serve(dir);
  const stream = await events(url);
  t.after(stream.close);
  const next = () => stream.waitFor('activity');
  const done = await next();
  assert.equal(done.id, start.id);
  assert.equal(done.state, 'done');
  await writeFile(file, JSON.stringify({ ...done, id: dir }));
  assert.deepEqual(await next(), { state: 'idle', id: '', at: 0 });
  await writeFile(file, '{');
  const late = await events(url);
  t.after(late.close);
  assert.equal((await late.waitFor('activity')).state, 'idle');
  await command('--activity', dir, 'working');
  assert.equal((await next()).state, 'working');
});

test('only the agent can acknowledge the revision it read, and new feedback needs a fresh receipt', async t => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  const post = body => writeThread(url, token, body);
  const { thread: { id } } = await (await post({
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text: 'Review',
  })).json();
  const ack = (...args) => command('--status', dir, id, 'acknowledged', ...args);
  assert.equal((await post({ action: 'status', id, status: 'acknowledged', revision: 0 })).status, 400);
  await assert.rejects(ack(), /--revision/);
  assert.match((await ack('--revision', '0')).stdout, /acknowledged.*revision 1/);
  assert.match((await ack('--revision', '1')).stdout, /revision 1/);
  for (let i = 1; i <= 6; i++) {
    const { thread } = await (await post({ action: 'reply', id, text: 'Detail ' + i })).json();
    assert.equal(thread.status, 'submitted');
    assert.equal(thread.messages.length, i + 1);
  }
  await assert.rejects(ack('--revision', '1'), /Thread changed/);
  await ack('--revision', '7');
  await command('--status', dir, id, 'reviewed', '--revision', '8');
  await assert.rejects(ack('--revision', '9'), /submitted/i);
  await command('--status', dir, id, 'completed', '--revision', '9');
  await assert.rejects(ack('--revision', '10'), /submitted/i);
  const read = async () => (await (await get(url, '/api/threads')).json()).threads[0];
  const edit = async (index, text) => {
    const response = await post({ action: 'edit', id, index, text, revision: (await read()).revision });
    assert.equal(response.status, 200);
    return (await response.json()).thread;
  };
  const { thread: withUnread } = await (await post({ action: 'reply', id, text: 'New detail' })).json();
  const unread = await edit(7, 'New detail refined');
  assert.deepEqual(unread.messages.slice(0, 7), withUnread.messages.slice(0, 7));
  assert.equal(unread.messages.length, 8);
  assert.equal(unread.messages[7].text, 'New detail refined');
  await command('--status', dir, id, 'completed', '--revision', String(unread.revision));
  const before = await read();
  const { stdout: waiting } = await command('--wait-comments', dir);
  const cursor = waiting.match(/^Reviewer feedback cursor: ([a-f0-9]{64})$/m)[1];
  const corrected = await edit(0, 'Review the heading');
  assert.equal(corrected.status, 'submitted');
  assert.equal(corrected.reviewerRevision, corrected.revision);
  assert.deepEqual(corrected.messages.slice(0, -1), before.messages);
  assert.equal(corrected.messages.length, 9);
  assert.equal(corrected.messages[8].author, 'user');
  assert.equal(corrected.messages[8].text, 'Review the heading');
  const { stdout: feedback } = await command('--wait-comments', dir, cursor, '--timeout', '1');
  assert.match(feedback, /user \([^\n]+\): Review\n/);
  assert.match(feedback, /user \([^\n]+\): \(edited\) Review the heading/);
  assert.deepEqual(await edit(0, ' Review '), corrected);
  assert.deepEqual(await edit(0, 'Review the heading'), corrected);
  assert.deepEqual(await edit(8, 'Review the heading'), corrected);
});

test('saved acknowledgments protect earlier feedback and leave later replies editable', async t => {
  const { dir } = await workspace(t);
  const state = join(dir, '.visual-canvas');
  await mkdir(state);
  const at = second => `2026-01-01T00:00:0${second}.000Z`;
  const original = { author: 'user', text: 'Original', at: at(0) };
  await writeFile(join(state, 'threads.json'), JSON.stringify({ threads: [{
    id: '1', revision: 4, pageId: 'overview', status: 'reviewed',
    anchor: { kind: 'point', x: 0, y: 0, label: 'Title' },
    messages: [
      original,
      { author: 'user', text: 'Edited after acknowledgment', at: at(0), editedAt: at(2) },
      { author: 'user', text: 'Later reply', at: at(2) },
    ],
    history: [
      { author: 'user', status: 'submitted', at: at(0) },
      { author: 'agent', status: 'acknowledged', at: at(1) },
      { author: 'user', status: 'submitted', at: at(2) },
      { author: 'agent', status: 'reviewed', at: at(3) },
    ],
  }] }));
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  const edit = (index, text, revision) => writeThread(url, token, { action: 'edit', id: '1', index, text, revision });
  const { thread: revised } = await (await edit(1, 'Edited again', 4)).json();
  assert.deepEqual(revised.messages.map(message => message.text), ['Original', 'Edited again', 'Later reply']);
  const { thread: updated } = await (await edit(2, 'Updated later reply', 5)).json();
  assert.deepEqual(updated.messages.map(message => message.text), ['Original', 'Edited again', 'Updated later reply']);
  assert.equal(updated.status, 'reviewed');
  const { thread: corrected } = await (await edit(0, 'Corrected original', 6)).json();
  assert.equal(corrected.status, 'submitted');
  assert.deepEqual(corrected.messages.slice(0, 3), updated.messages);
  assert.deepEqual(corrected.messages[0], original);
  assert.equal(corrected.messages[3].text, 'Corrected original');
});

test('one-shot watcher exits on a batch of six pins without claiming agent receipt', async t => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  // An idle reviewer gives Node time to collect the request before the first pin.
  const collect = 'data:text/javascript,process.stdin.once("end", () => gc()).resume()';
  const result = run(process.execPath, ['--expose-gc', '--import', collect, cli, '--watch-comments', dir, '--once'], { timeout: 6000 });
  const ready = new Promise(resolve => result.child.stderr.once('data', resolve));
  assert.match(String(await Promise.race([ready, result])), /listener ready for server events/);
  result.child.stdin.end();
  const pin = i => writeThread(url, token, {
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: i / 10, y: .5, label: 'Note' }, text: 'Note ' + i,
  });
  for (let i = 1; i <= 6; i++) assert.equal((await pin(i)).status, 201);
  assert.match((await result).stdout, /6 threads.*#1, #2, #3, #4, #5, #6.*--all/);
  const threads = (await (await get(url, '/api/threads')).json()).threads;
  assert.ok(threads.every(thread => thread.status === 'submitted'));
  await Promise.all(threads.map(thread => command('--status', dir, thread.id, 'acknowledged', '--revision', '0')));
  assert.equal((await command('--comments', dir)).stdout.match(/acknowledged · revision 1/g)?.length, 6);
});

test('offline one-shot watcher groups replies and a full read includes feedback during restart', async t => {
  const { dir } = await workspace(t);
  await updateThread(dir, {
    action: 'create', pageId: 'overview', anchor: { kind: 'point', x: 0, y: 0, label: 'Title' }, text: 'Review',
  }, 'user');
  const result = command('--watch-comments', dir, '--once');
  const ready = new Promise(resolve => result.child.stderr.once('data', resolve));
  assert.match(String(await Promise.race([ready, result])), /Watching local thread changes/);
  const reply = i => updateThread(dir, { action: 'reply', id: '1', text: 'Detail ' + i }, 'user');
  for (let i = 1; i <= 6; i++) await reply(i);
  assert.match((await result).stdout, /1 thread .*#1.*--all/);
  await reply(7);
  const { stdout } = await command('--comments', dir, '--all');
  assert.equal(stdout.match(/Detail /g)?.length, 7);
});

test('foreground wait reads feedback during the wait, handoff, and review work', async t => {
  const { dir } = await workspace(t);
  const url = await serve(dir);
  const { token } = await (await get(url, '/api/workspace')).json();
  const wait = (...args) => command('--wait-comments', dir, ...args);
  const cursor = output => {
    const match = output.match(/^Reviewer feedback cursor: ([a-f0-9]{64})$/m);
    assert.ok(match, output);
    return match[1];
  };
  const { stdout: initial } = await wait();
  assert.match(initial, /No comment threads/);

  const first = wait(cursor(initial));
  assert.match(String(await Promise.race([
    new Promise(resolve => first.child.stderr.once('data', resolve)), first,
  ])), /listener ready/);
  const anchor = { kind: 'point', x: 0, y: 0, label: 'Title' };
  const creation = await writeThread(url, token, { action: 'create', pageId: 'overview', anchor, text: 'First request' });
  assert.equal(creation.status, 201);
  const { stdout: received } = await first;
  assert.match(received, /submitted · revision 0/);
  assert.match(received, /Reviewer revision: 0/);
  assert.match(received, /Anchor: point · Title/);
  assert.match(received, /First request/);

  const reply = text => writeThread(url, token, { action: 'reply', id: '1', text });
  assert.equal((await reply('Detail during handoff')).status, 200);
  const { stdout: handoff } = await wait(cursor(received));
  assert.match(handoff, /submitted · revision 1/);
  assert.match(handoff, /Reviewer revision: 1/);
  assert.match(handoff, /Detail during handoff/);
  await command('--status', dir, '1', 'acknowledged', '--revision', '1');
  await command('--reply', dir, '1', 'Agent update', '--revision', '2');

  const { stdout: quiet } = await wait(cursor(handoff), '--timeout', '1');
  assert.match(quiet, /No new reviewer feedback/);
  assert.equal(cursor(quiet), cursor(handoff));
  assert.doesNotMatch(quiet, /Agent update/);

  assert.equal((await reply('Detail during work')).status, 200);
  const { stdout: later } = await wait(cursor(quiet));
  assert.match(later, /submitted · revision 4/);
  assert.match(later, /Reviewer revision: 4/);
  assert.match(later, /Detail during work/);
  assert.notEqual(cursor(later), cursor(quiet));
});

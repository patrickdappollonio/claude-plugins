import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
const run = promisify(execFile);
function command(...args) {
  const result = run(process.execPath, [cli, ...args], { timeout: 10_000 });
  result.child.stdin.end();
  return result;
}

const hotspot = { x: 10.5, y: 20, width: 30, height: 40, to: 'second', label: 'Next screen' };
const canvas = id => ({ id, title: id, type: 'canvas', file: 'page.html', width: 100, height: 60 });
const document = { id: 'doc', title: 'Document', type: 'document', file: 'page.html' };

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'hotspots-'));
  t.after(async () => {
    await command('--stop', dir);
    await rm(dir, { recursive: true });
  });
  await writeFile(join(dir, 'page.html'), '<p>Screen</p>');
  return { dir, manifest: join(dir, 'canvas.json') };
}

test('lint and served workspace support forward links, multiple targets, cycles and revisions', async t => {
  const { dir, manifest } = await fixture(t);
  const data = { title: 'Journey', board: false, pages: [
    { ...canvas('first'), hotspots: [hotspot, { x: 0, y: 0, width: 100, height: 60, to: 'third', label: 'Skip' }] },
    { ...canvas('second'), width: undefined, height: undefined, hotspots: [
      { x: 1199, y: 799, width: 1, height: 1, to: 'first', label: 'Back' },
    ] },
    canvas('third'),
    document,
  ] };
  await writeFile(manifest, JSON.stringify(data));
  assert.match((await command('--lint', dir)).stdout, /Journey/);
  const { stdout } = await command('--serve', dir);
  const url = stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url, stdout);
  const read = async () => {
    const response = await fetch(new URL('/api/workspace', url), { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    return response.json();
  };
  const before = await read();
  await t.test('serves hotspots on their source pages', () => {
    assert.equal(before.board, false);
    assert.deepEqual(before.pages[0].hotspots, data.pages[0].hotspots);
    assert.deepEqual(before.pages[1].hotspots, data.pages[1].hotspots);
    assert.ok(!Object.hasOwn(before.pages[2], 'hotspots'));
    assert.ok(!Object.hasOwn(before.pages[3], 'hotspots'));
  });
  await t.test('updates only the edited source page', async () => {
    data.pages[0].hotspots[0] = { ...hotspot, label: 'Continue' };
    await writeFile(manifest, JSON.stringify(data));
    const after = await read();
    assert.notEqual(after.pages[0].revision, before.pages[0].revision);
    assert.equal(after.pages[0].hotspots[0].label, 'Continue');
    assert.deepEqual(after.pages.slice(1), before.pages.slice(1));
  });
});

test('lint rejects invalid hotspots with page and field context', async t => {
  const { dir, manifest } = await fixture(t);
  const cases = [
    ['array', { hotspots: {} }, /hotspots\b.*array/i],
    ['entry', { hotspots: [hotspot, null] }, /hotspot 2\b.*object/i],
    ['negative x', { hotspots: [{ ...hotspot, x: -1 }] }, /hotspot 1\b.*\bx\b/i],
    ['string y', { hotspots: [{ ...hotspot, y: '1' }] }, /hotspot 1\b.*\by\b/i],
    ['zero width', { hotspots: [{ ...hotspot, width: 0 }] }, /hotspot 1\b.*width/i],
    ['infinite width', { hotspots: [{ ...hotspot, width: 'Infinity' }] }, /hotspot 1\b.*width/i],
    ['negative height', { hotspots: [{ ...hotspot, height: -1 }] }, /hotspot 1\b.*height/i],
    ['exceeds right edge', { hotspots: [{ ...hotspot, x: 80 }] }, /hotspot 1\b.*bounds/i],
    ['exceeds bottom edge', { hotspots: [{ ...hotspot, y: 21 }] }, /hotspot 1\b.*bounds/i],
    ['blank label', { hotspots: [{ ...hotspot, label: '  ' }] }, /hotspot 1\b.*label/i],
    ['missing label', { hotspots: [{ ...hotspot, label: undefined }] }, /hotspot 1\b.*label/i],
    ['missing to', { hotspots: [{ ...hotspot, to: undefined }] }, /hotspot 1\b.*\bto\b/i],
    ['unknown target', { hotspots: [{ ...hotspot, to: 'missing' }] }, /hotspot 1\b.*\bmissing\b.*canvas/i],
    ['self target', { hotspots: [{ ...hotspot, to: 'first' }] }, /hotspot 1\b.*different canvas/i],
    ['document target', { hotspots: [{ ...hotspot, to: 'doc' }] }, /hotspot 1\b.*\bdoc\b.*canvas/i],
    ['document source', { type: 'document', hotspots: [hotspot] }, /hotspots\b.*canvas/i],
  ];
  for (const [name, changes, message] of cases) {
    await t.test(name, async () => {
      const data = { title: 'Journey', pages: [{ ...canvas('first'), ...changes }, canvas('second'), document] };
      await writeFile(manifest, JSON.stringify(data).replace('"Infinity"', '1e999'));
      await assert.rejects(command('--lint', dir), error => {
        assert.match(error.stderr, /\bfirst\b/i);
        assert.match(error.stderr, message);
        return true;
      });
    });
  }
});

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const run = (...args) => promisify(execFile)(process.execPath, [cli, '--embed-image', ...args]);

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-embed-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, 'workspace');
  const file = join(dir, 'Photo #1.png');
  await mkdir(root);
  await writeFile(file, Buffer.from(png, 'base64'));
  return { root, file, page: join(root, 'photo.html') };
}

test('embed a local image in the chosen page, preserving source and ignoring inert lookalikes', async t => {
  const { root, file, page } = await fixture(t);
  const other = join(root, 'other.html');
  await writeFile(other, '<img id="lake">');
  const before = '\uFEFF<!-- <img id="lake"> -->\r\n<script>const html = \'<img id="lake">\'</script>' +
    '<iframe srcdoc=\'<img id="lake">\'></iframe><textarea><img id="lake"></textarea>\n';
  const attributes = ' ID=lake alt="a > b" class="photo" />';
  await writeFile(page, before + '<IMG' + attributes, { mode: 0o640 });
  const mode = (await stat(page)).mode;
  const { stdout } = await run(root, 'photo', 'lake', file);
  assert.match(stdout, /lake.*photo.html/);
  assert.ok(!stdout.includes(png));
  assert.equal(await readFile(page, 'utf8'), before + '<IMG src="data:image/png;base64,' + png + '"' + attributes);
  assert.equal(await readFile(other, 'utf8'), '<img id="lake">');
  assert.equal((await stat(page)).mode, mode);
  await run(root, 'photo', 'lake', file);
  assert.equal((await readFile(page, 'utf8')).split(png).length, 2);
});

test('replace sources by image ID in a fixed canvas and detect local image types by content', async t => {
  const { root, file, page } = await fixture(t);
  await writeFile(join(root, 'canvas.json'), JSON.stringify({
    title: 'Board', pages: [{ id: 'first', type: 'canvas', title: 'First', file: 'photo.html' }],
  }));
  await writeFile(page, '<img src=old.jpg data-src="keep" id="hero"><img id="thumb" src=\'old\'>');
  const gif = 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  await writeFile(file, Buffer.from(gif, 'base64'));
  await Promise.all(['hero', 'thumb'].map(id => run(root, 'first', id, file)));
  const src = 'src="data:image/gif;base64,' + gif + '"';
  assert.equal(await readFile(page, 'utf8'), '<img ' + src + ' data-src="keep" id="hero"><img id="thumb" ' + src + '>');
});

test('reject unknown, ambiguous, responsive and non-image targets without altering the page', async t => {
  const { root, file, page } = await fixture(t);
  for (const source of [
    '<img id="other">', '<img id="a"><img id="a">', '<p id="a"></p><img id="a">',
    '<img id="a" src="x" src="y">', '<img id="a" srcset="x 1x, y 2x">',
    '<picture><source srcset="x"><img id="a"></picture>', '<template><img id="a"></template>',
  ]) {
    await writeFile(page, source);
    await assert.rejects(run(root, 'photo', 'a', file), /Visual Canvas: .*a/);
    assert.equal(await readFile(page, 'utf8'), source);
  }
  await writeFile(page, '<img id="a">');
  await assert.rejects(run(root, 'missing', 'a', file), /Unknown page/);
  await assert.rejects(run(root, 'photo', 'a', 'https://example.org/image.png'), /local/);
  await assert.rejects(run(root, 'photo', 'a', page), /Unsupported image/);
  await assert.rejects(run(root, 'photo', 'a'), /Usage: .*--embed-image/);
  assert.equal(await readFile(page, 'utf8'), '<img id="a">');
});

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { buildExportHtml } from '../../extras/visual-docs/server/lib/export.js';
import { formatThreads } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';
import { importWorkspace } from '../../plugins/visual-canvas/skills/visual-canvas/lib/import.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
const at = '2026-08-01T01:00:00.000Z';
const reviewedAt = '2026-08-01T02:00:00.000Z';
const completedAt = '2026-08-01T03:00:00.000Z';

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'visual-canvas-import-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'source');
  const destination = join(root, 'destination');
  await mkdir(source);
  return { root, source, destination };
}

async function readJson(dir, path) {
  return JSON.parse(await readFile(join(dir, path), 'utf8'));
}

function documentData(html) {
  const embedded = html.match(/<script type="application\/json" id="visual-docs-data">([^<]*)<\/script>/);
  assert.ok(embedded, 'embedded Visual Docs content');
  return JSON.parse(embedded[1]);
}

function questionId(source) {
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) {
    hash = Math.imul(hash ^ source.charCodeAt(i), 16777619) >>> 0;
  }
  return hash.toString(36).padStart(7, '0').slice(-7);
}

test('--docdir provides an import destination even when the temporary directory is a symlink', async (t) => {
  const { root, source, destination } = await fixture(t);
  const alias = join(root, 'tmp');
  await mkdir(destination);
  await symlink(destination, alias, 'dir');
  const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
  const dir = execFileSync(process.execPath, [cli, '--docdir'], {
    env: { ...process.env, TMPDIR: alias, TEMP: alias, TMP: alias }, encoding: 'utf8',
  }).trim();
  await writeFile(join(source, 'notes.md'), '# Notes');
  await importWorkspace(dir, source);
  assert.equal((await readJson(dir, 'canvas.json')).pages.length, 1);
});

test('imported thread state stays private', { skip: process.platform === 'win32' }, async (t) => {
  const { source, destination } = await fixture(t);
  await writeFile(join(source, 'notes.md'), '# Notes');
  await importWorkspace(destination, source);
  const state = join(destination, '.visual-canvas');
  assert.equal((await lstat(state)).mode & 0o777, 0o700);
  assert.equal((await lstat(join(state, 'threads.json'))).mode & 0o777, 0o600);
});

test('copies a Visual Docs workspace with images, anchored comments, history, and answers', async (t) => {
  const { source, destination } = await fixture(t);
  await mkdir(join(source, '.visual-docs'));
  await mkdir(join(source, 'notes'));
  await writeFile(join(source, 'lake.png'), png);
  await writeFile(join(source, 'notes', 'detail.png'), png);

  const question = 'Which route?\n- North\n- South';
  const markdown = [
    '# Field journal',
    '',
    '![Lake][lake]',
    '',
    '[lake]: lake.png',
    '',
    '<img src="detail.png" alt="Detail">',
    '',
    '## Shore',
    '',
    '```question',
    question,
    '```',
    '',
    '```mermaid',
    'flowchart LR; A --> B',
    '```',
  ].join('\n');
  const path = 'notes/board.md';
  const comments = [
    { id: 'question-1', path, text: 'North', createdAt: at, anchor: { kind: 'component', type: 'question', id: questionId(question), hint: 'Which route?' } },
    { id: 'heading-1', path, text: 'Add the currents.', section: 'shore', title: 'Shore', line: 9, createdAt: at, status: 'resolved', history: [{ status: 'acknowledged', at: reviewedAt }, { status: 'resolved', at: completedAt }] },
    { id: 'text-1', path, text: 'Use the other angle.', createdAt: at, status: 'dismissed', anchor: { kind: 'text', quote: 'Shore', prefix: 'Lake' } },
  ];
  const commentBytes = JSON.stringify({ comments });
  await writeFile(join(source, path), markdown);
  await writeFile(join(source, '.visual-docs', 'comments.json'), commentBytes);
  await writeFile(join(source, 'board.md'), '# Cover');
  await mkdir(destination);

  const result = await importWorkspace(destination, source);
  assert.match(result, /2 pages/);
  assert.match(result, /3 threads/);
  assert.match(result, /dismissed/i);
  const manifest = await readJson(destination, 'canvas.json');
  assert.equal(manifest.pages.length, 2);
  assert.equal(new Set(manifest.pages.map(({ id }) => id)).size, 2);
  assert.ok(manifest.pages.every(({ id }) => id !== 'board' && /^[a-z0-9][a-z0-9_-]*$/.test(id)));

  const page = manifest.pages.find(({ title }) => title === 'Field journal');
  assert.equal(page.type, 'document');
  const html = await readFile(join(destination, page.file), 'utf8');
  const data = documentData(html);
  assert.equal(data.markdown, markdown);
  assert.equal(data.files['lake.png'], 'data:image/png;base64,' + png.toString('base64'));
  assert.equal(data.files['detail.png'], data.files['lake.png']);
  assert.equal(data.answers[questionId(question)], 'North');
  assert.match(html, /mermaid\.initialize/);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=/);
  for (const script of html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)) new Script(script[1]);

  const { threads } = await readJson(destination, '.visual-canvas/threads.json');
  assert.deepEqual(threads.map(({ status }) => status), ['submitted', 'completed', 'completed']);
  assert.deepEqual(threads.map(({ pageId }) => pageId), [page.id, page.id, page.id]);
  assert.deepEqual(threads[1].history, [
    { author: 'user', status: 'submitted', at },
    { author: 'agent', status: 'acknowledged', at: reviewedAt },
    { author: 'agent', status: 'completed', at: completedAt },
  ]);
  assert.equal(threads[1].anchor.element, '#shore');
  assert.equal(threads[2].anchor.quote, 'Shore');
  assert.equal(threads[2].anchor.visualDocs.status, 'dismissed');
  assert.equal(await readFile(join(source, '.visual-docs', 'comments.json'), 'utf8'), commentBytes);
  assert.equal(await readFile(join(source, path), 'utf8'), markdown);
});

test('imported reports distinguish repeated text and keep removed answers only in feedback', async t => {
  const { source, destination } = await fixture(t);
  await mkdir(join(source, '.visual-docs'));
  const path = 'review.md';
  await writeFile(join(source, path), '# Review\n\n## Day\n\nFirst shore walk\n\n## Night\n\nLast shore visit');
  const comments = [
    { path, text: 'Change it', section: 'day', title: 'Day', line: 5, anchor: { kind: 'text', quote: 'shore', prefix: 'First ', suffix: ' walk' } },
    { path, text: 'Leave it', section: 'night', title: 'Night', line: 9, status: 'dismissed', anchor: { kind: 'text', quote: 'shore', prefix: 'Last ', suffix: ' visit' } },
    { path, text: 'Removed answer', anchor: { kind: 'component', type: 'question', id: 'gone' } },
  ];
  await writeFile(join(source, '.visual-docs', 'comments.json'), JSON.stringify({ comments }));
  await importWorkspace(destination, source);
  const report = formatThreads(destination, { all: true });
  const [day, night] = report.split('\n\n');
  assert.match(day, /review\.md.*line 5.*Day.*new/);
  assert.match(day, /Context: First shore walk/);
  assert.match(night, /review\.md.*line 9.*Night.*dismissed/);
  assert.match(night, /Context: Last shore visit/);
  assert.doesNotMatch(report, /x 50\.0%, y 5\.0%/);
  assert.match(report, /Removed answer/);
  assert.doesNotMatch(await readFile(join(destination, 'review.html'), 'utf8'), /Removed answer/);
});

test('imports a real Visual Docs export without running its HTML or restoring excluded ordinary comments', async (t) => {
  const { root, source, destination } = await fixture(t);
  await mkdir(join(source, '.visual-docs'));
  await writeFile(join(source, 'lake.png'), png);
  const question = 'Pick a trail.\n- Highland\n- Lowland';
  const markdown = '# Trail café\n\n![Lake](lake.png)\n\n```question\n' + question + '\n```';
  await writeFile(join(source, 'trail.md'), markdown);
  await writeFile(join(source, '.visual-docs', 'comments.json'), JSON.stringify({ comments: [
    { path: 'trail.md', text: 'Highland 🏔 </script>', anchor: { kind: 'component', type: 'question', id: questionId(question) } },
    { path: 'trail.md', text: 'Ordinary private comment.' },
  ] }));
  const generated = (await buildExportHtml(source, 'trail.md')).replace(/<!-- generated by visual-docs .*? -->/, '');
  const exportPath = join(root, 'downloaded.html');
  await writeFile(exportPath, generated.replace('</body>', '<script>throw new Error("SOURCE CODE RAN")</script></body>'));

  const result = await importWorkspace(destination, exportPath);
  const manifest = await readJson(destination, 'canvas.json');
  assert.match(result, /export.*ordinary comments/i);
  assert.equal(manifest.pages[0].title, 'Trail café');
  const html = await readFile(join(destination, manifest.pages[0].file), 'utf8');
  assert.doesNotMatch(html, /SOURCE CODE RAN|Ordinary private comment/);
  assert.deepEqual(documentData(html), {
    markdown,
    files: { 'lake.png': 'data:image/png;base64,' + png.toString('base64') },
    answers: { [questionId(question)]: 'Highland 🏔 </script>' },
  });
  const { threads } = await readJson(destination, '.visual-canvas/threads.json');
  assert.equal(threads.length, 1);
  assert.equal(threads[0].messages[0].text, 'Highland 🏔 </script>');
  assert.equal(threads[0].anchor.visualDocs.anchor.type, 'question');
});

test('copies ordinary HTML verbatim and identifies external dependencies', async (t) => {
  const { root, source, destination } = await fixture(t);
  const ordinary = '<!doctype html><title>Audio &amp; sound</title><script>globalThis.counter = 1</script><button id="play">Play</button>';
  await writeFile(join(source, 'audio.html'), ordinary);
  await mkdir(join(source, 'nested'));
  const needsAssets = '<title>Dependencies</title><script src="https://example.com/app.js"></script><img src="photo.png">';
  await writeFile(join(source, 'nested', 'assets.HTM'), needsAssets);
  await writeFile(join(source, '.hidden.html'), '<title>Hidden</title>');

  const result = await importWorkspace(destination, source);
  assert.match(result, /nested\/assets\.HTM/);
  assert.match(result, /app\.js/);
  assert.match(result, /photo\.png/);
  const { pages } = await readJson(destination, 'canvas.json');
  assert.deepEqual(pages.map(({ title }) => title), ['Audio & sound', 'Dependencies']);
  assert.equal(await readFile(join(destination, pages[0].file), 'utf8'), ordinary);
  assert.equal(await readFile(join(destination, pages[1].file), 'utf8'), needsAssets);
  const single = join(root, 'single');
  await importWorkspace(single, join(source, 'audio.html'));
  const singleManifest = await readJson(single, 'canvas.json');
  assert.equal(singleManifest.pages.length, 1);
  assert.equal(await readFile(join(single, singleManifest.pages[0].file), 'utf8'), ordinary);
});

test('rejects clobbers and symlinks and reports unreadable, out-of-root, and nonimage content', async (t) => {
  const { root, source, destination } = await fixture(t);
  await writeFile(join(root, 'outside.png'), png);
  await symlink(join(root, 'outside.png'), join(source, 'alias.png'));
  await mkdir(join(root, 'outside-dir'));
  await writeFile(join(root, 'outside-dir', 'outside.md'), '# Unrelated');
  await symlink(join(root, 'outside-dir'), join(source, 'alias-dir'));
  await symlink(join(root, 'outside-dir'), join(source, '.visual-docs'));
  const markdown = '# Safety\n\n![A](alias.png) ![B](../outside.png) ![C](fake.png)';
  await writeFile(join(source, 'check.md'), markdown);
  await writeFile(join(source, 'fake.png'), 'Not an image');
  const result = await importWorkspace(destination, source);
  assert.match(result, /alias\.png/);
  assert.match(result, /\.\.\/outside\.png/);
  assert.match(result, /fake\.png/);
  assert.match(result, /alias-dir/);
  assert.match(result, /comments.*symlink/i);
  const { pages } = await readJson(destination, 'canvas.json');
  assert.equal(pages.length, 1);
  assert.deepEqual(documentData(await readFile(join(destination, pages[0].file), 'utf8')).files, {});
  assert.equal(await readFile(join(root, 'outside.png')).then((value) => value.equals(png)), true);

  await assert.rejects(importWorkspace(destination, source), /empty/i);
  await assert.rejects(importWorkspace(join(source, 'nested'), source), /inside.*source/i);
  await assert.rejects(importWorkspace(join(root, 'unused'), join(source, 'alias-dir')), /symlink/i);
  const linkedDestination = join(root, 'linked-destination');
  await mkdir(join(root, 'empty'));
  await symlink(join(root, 'empty'), linkedDestination);
  await assert.rejects(importWorkspace(linkedDestination, source), /symlink/i);
  await assert.rejects(importWorkspace(join(linkedDestination, 'subdirectory'), source), /symlink/i);
  assert.deepEqual(await readdir(join(root, 'empty')), []);
  assert.ok((await lstat(linkedDestination)).isSymbolicLink());
});

test('embeds only HTML imported together and preserves iframe attributes and inert source text', async (t) => {
  const { source, destination, root } = await fixture(t);
  const inert = `<!-- <iframe src="ghost.html"></iframe> --><script>const text = '<iframe src="child.html"></iframe>'</script>`;
  const inline = `<iframe src="fallback.html" srcdoc='<style>a{background:url(photo.png)}</style><p>Inline</p>'></iframe>`;
  const frame = `<iframe title="A > B" src='./child.html' sandbox></iframe>`;
  const child = '<p id="test">A &amp; B</p><iframe src=leaf.htm></iframe>';
  await writeFile(join(source, 'parent.html'), inert + inline + frame);
  await writeFile(join(source, 'child.html'), child);
  await writeFile(join(source, 'leaf.htm'), '<b>Leaf</b>');
  const result = await importWorkspace(destination, source);
  assert.equal(result.split('\n').length, 1, result);
  const embedded = '&lt;p id=&quot;test&quot;&gt;A &amp;amp; B&lt;/p&gt;&lt;iframe srcdoc=&quot;&amp;lt;b&amp;gt;Leaf&amp;lt;/b&amp;gt;&quot;&gt;&lt;/iframe&gt;';
  assert.equal(await readFile(join(destination, 'parent.html'), 'utf8'),
    inert + inline + `<iframe title="A > B" srcdoc="${embedded}" sandbox></iframe>`);
  const single = join(root, 'single');
  const message = await importWorkspace(single, join(source, 'parent.html'));
  assert.match(message, /dependency unavailable.*child\.html/);
  assert.match(message, /self-contained HTML.*srcdoc/);
  assert.equal(await readFile(join(single, 'parent.html'), 'utf8'), inert + inline + frame);
});

test('reports missing, external, excluded and recursive iframe dependencies', async (t) => {
  const { source, destination, root } = await fixture(t);
  await writeFile(join(root, 'outside.html'), 'Outside');
  await symlink(join(root, 'outside.html'), join(source, 'alias.html'));
  const urls = ['../outside.html', 'alias.html', 'https://example.org/frame', 'missing.html', 'parent.html'];
  const html = urls.map(url => `<iframe src="${url}"></iframe>`).join('');
  await writeFile(join(source, 'parent.html'), html);
  const result = await importWorkspace(destination, source);
  for (const url of urls) assert.ok(result.includes('HTML dependency unavailable in parent.html: ' + url), result);
  assert.match(result, /self-contained HTML.*srcdoc/);
  assert.equal(await readFile(join(destination, 'parent.html'), 'utf8'), html);
});

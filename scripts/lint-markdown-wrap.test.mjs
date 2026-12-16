import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(scriptsDir, '..');

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

// The script finds its repository from its own location, so it runs from a
// copy inside a temporary git repository that holds only the file under test.
function lint(markdown, prefix = 'lint-markdown-wrap-', { track = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(scriptsDir, 'lint-markdown-wrap.mjs'), join(root, 'scripts', 'lint-markdown-wrap.mjs'));
  symlinkSync(join(repoRoot, 'node_modules'), join(root, 'node_modules'));
  writeFileSync(join(root, 'a.md'), markdown);
  const git = (...args) => spawnSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q');
  if (track) git('add', 'a.md');
  const result = spawnSync('node', [join(root, 'scripts', 'lint-markdown-wrap.mjs')], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { status: result.status, out: result.stdout + result.stderr };
}

test('a hard-wrapped paragraph fails and the output names the file and line', () => {
  const { status, out } = lint('one\ntwo\n');
  assert.equal(status, 1);
  assert.match(out, /file=a\.md,line=1/);
});

test('a one-line paragraph passes', () => {
  assert.equal(lint('one two\n').status, 0);
});

test('a checkout path with a space or a percent sign is linted like any other', () => {
  const wrapped = lint('one\ntwo\n', 'lint markdown 100%25 ');
  assert.equal(wrapped.status, 1, wrapped.out);
  assert.match(wrapped.out, /file=a\.md,line=1/);
  assert.equal(lint('one two\n', 'lint markdown 100%25 ').status, 0);
});

test('a repository with no Markdown file fails with a message instead of passing', () => {
  const { status, out } = lint('one\ntwo\n', 'lint-markdown-wrap-', { track: false });
  assert.equal(status, 1, out);
  assert.match(out, /no Markdown file/i);
  assert.doesNotMatch(out, /No hard-wrapped prose found/);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

// The script finds its repository from its own location, so it runs from a
// copy inside a temporary repository that holds only an empty bundle.
function check(prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(scriptsDir, 'check-marketplaces.mjs'), join(root, 'scripts', 'check-marketplaces.mjs'));
  const json = (path, value) => {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(value));
  };
  json('.claude-plugin/marketplace.json', { plugins: [{ name: 'all' }] });
  json('.agents/plugins/marketplace.json', { plugins: [] });
  json('plugins/all/.claude-plugin/plugin.json', { dependencies: [] });
  const result = spawnSync('node', [join(root, 'scripts', 'check-marketplaces.mjs')], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { status: result.status, out: result.stdout + result.stderr };
}

test('a consistent repository passes', () => {
  const { status, out } = check('check-marketplaces-');
  assert.equal(status, 0, out);
  assert.match(out, /^ok:/);
});

test('a checkout path with a space or a percent sign is checked like any other', () => {
  const { status, out } = check('check marketplaces 100%25 ');
  assert.equal(status, 0, out);
  assert.match(out, /^ok:/);
});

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
// copy inside a temporary repository that holds the bundle and, unless told
// otherwise, one plugin with both manifests and both marketplace entries.
function check(prefix, { plugin = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(scriptsDir, 'check-marketplaces.mjs'), join(root, 'scripts', 'check-marketplaces.mjs'));
  const json = (path, value) => {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(value));
  };
  const manifest = { name: 'p', version: '1.0.0', description: 'd', author: { name: 'a' }, homepage: 'h', license: 'MIT', keywords: ['k'] };
  json('.claude-plugin/marketplace.json', { plugins: [{ name: 'all' }, ...(plugin ? [{ name: 'p' }] : [])] });
  json('.agents/plugins/marketplace.json', { plugins: plugin ? [{ name: 'p' }] : [] });
  json('plugins/all/.claude-plugin/plugin.json', { dependencies: plugin ? ['p'] : [] });
  if (plugin) {
    json('plugins/p/.claude-plugin/plugin.json', manifest);
    json('plugins/p/.codex-plugin/plugin.json', manifest);
  }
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

test('a marketplace with no plugin besides the bundle fails with a message', () => {
  const { status, out } = check('check-marketplaces-', { plugin: false });
  assert.equal(status, 1, out);
  assert.match(out, /no plugin/);
  assert.doesNotMatch(out, /^ok:/m);
});

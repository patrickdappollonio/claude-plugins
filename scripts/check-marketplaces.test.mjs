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
function check(
  prefix,
  {
    plugin = true,
    claudeDescription = 'd',
    codexDescription = 'd',
    allDescription,
    claudeMarketplaceDescription,
    codexMarketplaceDescription,
    extraFiles = {},
    rawFiles = {},
  } = {},
) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(scriptsDir, 'check-marketplaces.mjs'), join(root, 'scripts', 'check-marketplaces.mjs'));
  const json = (path, value) => {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(value));
  };
  const baseManifest = { name: 'p', version: '1.0.0', author: { name: 'a' }, homepage: 'h', license: 'MIT', keywords: ['k'] };
  const claudeEntry = { name: 'p', ...(claudeMarketplaceDescription !== undefined ? { description: claudeMarketplaceDescription } : {}) };
  const codexEntry = { name: 'p', ...(codexMarketplaceDescription !== undefined ? { description: codexMarketplaceDescription } : {}) };
  json('.claude-plugin/marketplace.json', { plugins: [{ name: 'all' }, ...(plugin ? [claudeEntry] : [])] });
  json('.agents/plugins/marketplace.json', { plugins: plugin ? [codexEntry] : [] });
  json('plugins/all/.claude-plugin/plugin.json', {
    dependencies: plugin ? ['p'] : [],
    ...(allDescription !== undefined ? { description: allDescription } : {}),
  });
  if (plugin) {
    json('plugins/p/.claude-plugin/plugin.json', { ...baseManifest, description: claudeDescription });
    json('plugins/p/.codex-plugin/plugin.json', { ...baseManifest, description: codexDescription });
  }
  for (const [path, value] of Object.entries(extraFiles)) {
    json(path, value);
  }
  for (const [path, content] of Object.entries(rawFiles)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), content);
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

test('a 500-character plugin description passes', () => {
  const desc = 'x'.repeat(500);
  const { status, out } = check('check-marketplaces-', {
    claudeDescription: desc,
    codexDescription: desc,
    claudeMarketplaceDescription: desc,
  });
  assert.equal(status, 0, out);
  assert.match(out, /^ok:/);
});

test('a 501-character plugin description fails in both .claude-plugin and .codex-plugin manifests', () => {
  const desc = 'x'.repeat(501);
  const { status, out } = check('check-marketplaces-', {
    claudeDescription: desc,
    codexDescription: desc,
  });
  assert.equal(status, 1, out);
  assert.match(out, /plugins\/p\/\.claude-plugin\/plugin\.json/);
  assert.match(out, /plugins\/p\/\.codex-plugin\/plugin\.json/);
  assert.match(out, /501/);
  assert.doesNotMatch(out, /^ok:/m);
});

test('a 501-character description in the all bundle fails', () => {
  const { status, out } = check('check-marketplaces-', {
    allDescription: 'x'.repeat(501),
  });
  assert.equal(status, 1, out);
  assert.match(out, /plugins\/all\/\.claude-plugin\/plugin\.json/);
  assert.match(out, /501/);
  assert.doesNotMatch(out, /^ok:/m);
});

test('a 501-character description in an unlisted plugin folder fails', () => {
  const { status, out } = check('check-marketplaces-', {
    extraFiles: {
      'plugins/unlisted/.claude-plugin/plugin.json': { name: 'unlisted', description: 'x'.repeat(501) },
    },
  });
  assert.equal(status, 1, out);
  assert.match(out, /plugins\/unlisted\/\.claude-plugin\/plugin\.json/);
  assert.match(out, /501/);
  assert.doesNotMatch(out, /^ok:/m);
});

test('a 501-character description in an unlisted .codex-plugin manifest fails', () => {
  const { status, out } = check('check-marketplaces-', {
    extraFiles: {
      'plugins/unlisted/.codex-plugin/plugin.json': { name: 'unlisted', description: 'x'.repeat(501) },
    },
  });
  assert.equal(status, 1, out);
  assert.match(out, /plugins\/unlisted\/\.codex-plugin\/plugin\.json/);
  assert.match(out, /501/);
  assert.doesNotMatch(out, /^ok:/m);
});

test('invalid JSON in a listed plugin manifest is reported once', () => {
  const { status, out } = check('check-marketplaces-', {
    rawFiles: {
      'plugins/p/.claude-plugin/plugin.json': '{',
    },
  });
  assert.equal(status, 1, out);
  const matches = out.match(/plugins\/p\/\.claude-plugin\/plugin\.json is not valid JSON/g) ?? [];
  assert.equal(matches.length, 1, out);
  assert.doesNotMatch(out, /^ok:/m);
});

test('a 501-character description in .claude-plugin/marketplace.json fails', () => {
  const { status, out } = check('check-marketplaces-', {
    claudeMarketplaceDescription: 'x'.repeat(501),
  });
  assert.equal(status, 1, out);
  assert.match(out, /\.claude-plugin\/marketplace\.json/);
  assert.match(out, /501/);
  assert.doesNotMatch(out, /^ok:/m);
});

test('a 501-character description in .agents/plugins/marketplace.json fails when present', () => {
  const { status, out } = check('check-marketplaces-', {
    codexMarketplaceDescription: 'x'.repeat(501),
  });
  assert.equal(status, 1, out);
  assert.match(out, /\.agents\/plugins\/marketplace\.json/);
  assert.match(out, /501/);
  assert.doesNotMatch(out, /^ok:/m);
});

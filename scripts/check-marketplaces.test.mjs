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
    claudeVersion = '1.0.0',
    codexVersion = '1.0.0',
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
  const baseManifest = { name: 'p', author: { name: 'a' }, homepage: 'h', license: 'MIT', keywords: ['k'] };
  const claudeEntry = { name: 'p', ...(claudeMarketplaceDescription !== undefined ? { description: claudeMarketplaceDescription } : {}) };
  const codexEntry = { name: 'p', ...(codexMarketplaceDescription !== undefined ? { description: codexMarketplaceDescription } : {}) };
  json('.claude-plugin/marketplace.json', { plugins: [{ name: 'all' }, ...(plugin ? [claudeEntry] : [])] });
  json('.agents/plugins/marketplace.json', { plugins: plugin ? [codexEntry] : [] });
  json('plugins/all/.claude-plugin/plugin.json', {
    dependencies: plugin ? ['p'] : [],
    ...(allDescription !== undefined ? { description: allDescription } : {}),
  });
  if (plugin) {
    json('plugins/p/.claude-plugin/plugin.json', { ...baseManifest, version: claudeVersion, description: claudeDescription });
    json('plugins/p/.codex-plugin/plugin.json', { ...baseManifest, version: codexVersion, description: codexDescription });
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

for (const platform of ['claude', 'codex']) {
  test(`bumping only the ${platform} manifest version fails`, () => {
    const { status, out } = check('check-marketplaces-', { [`${platform}Version`]: '1.0.1' });
    assert.equal(status, 1, out);
    assert.match(out, /plugin "p": version differs between \.claude-plugin\/plugin\.json and \.codex-plugin\/plugin\.json/);
  });
}

test('the all bundle includes every marketplace plugin except the standalone ones', () => {
  const standalone = ['visual-docs', 'deploy-to-cloudflare'];
  const plugins = [{ name: 'p' }, ...standalone.map((name) => ({ name }))];
  const run = (dependencies) => check('check-marketplaces-', {
    extraFiles: {
      '.claude-plugin/marketplace.json': { plugins: [{ name: 'all' }, ...plugins] },
      '.agents/plugins/marketplace.json': { plugins },
      ...Object.fromEntries(standalone.flatMap((name) => [
        [`plugins/${name}/.claude-plugin/plugin.json`, { name }],
        [`plugins/${name}/.codex-plugin/plugin.json`, { name }],
      ])),
      'plugins/all/.claude-plugin/plugin.json': { dependencies },
    },
  });
  const valid = run(['p']);
  assert.equal(valid.status, 0, valid.out);
  for (const name of standalone) {
    const included = run(['p', name]);
    assert.equal(included.status, 1, included.out);
    assert.match(included.out, new RegExp(`must not depend on: ${name}$`, 'm'));
  }
  const missing = run([]);
  assert.equal(missing.status, 1, missing.out);
  assert.match(missing.out, /does not depend on: p$/m);
  const absent = run(undefined);
  assert.equal(absent.status, 1, absent.out);
  assert.match(absent.out, /dependencies/);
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

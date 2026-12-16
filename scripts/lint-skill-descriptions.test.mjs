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

// The script finds its repository from its own location, so each run gets a
// copy of it inside a temporary repository that holds only the skills under test.
function lint(skills, env = {}, prefix = 'lint-skill-lines-') {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(scriptsDir, 'lint-skill-descriptions.mjs'), join(root, 'scripts', 'lint-skill-descriptions.mjs'));
  symlinkSync(join(repoRoot, 'node_modules'), join(root, 'node_modules'));
  for (const [name, content] of Object.entries(skills)) {
    const dir = join(root, 'plugins', 'p', 'skills', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), content);
  }
  const result = spawnSync('node', [join(root, 'scripts', 'lint-skill-descriptions.mjs')], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GITHUB_ACTIONS: '', ...env },
  });
  return { status: result.status, out: result.stdout + result.stderr };
}

const skill = (bodyLines, description = 'Use when testing.') =>
  `---\nname: s\ndescription: ${description}\n---\n${Array.from({ length: bodyLines }, (_, i) => `line ${i}`).join('\n')}\n`;

test('a body of 500 lines fails and the output names the file and the count', () => {
  const { status, out } = lint({ long: skill(500) });
  assert.equal(status, 1);
  assert.match(out, /plugins\/p\/skills\/long\/SKILL\.md/);
  assert.match(out, /500 lines/);
});

test('a body of 499 lines passes', () => {
  const { status } = lint({ short: skill(499) });
  assert.equal(status, 0);
});

test('one long body fails even when another skill is fine', () => {
  const { status, out } = lint({ short: skill(10), long: skill(501) });
  assert.equal(status, 1);
  assert.match(out, /long\/SKILL\.md.*501 lines/);
  assert.doesNotMatch(out, /short\/SKILL\.md/);
});

test('on GitHub Actions the failure is an error annotation', () => {
  const { status, out } = lint({ long: skill(500) }, { GITHUB_ACTIONS: 'true' });
  assert.equal(status, 1);
  assert.match(out, /^::error file=plugins\/p\/skills\/long\/SKILL\.md,/m);
});

test('a long description still only warns', () => {
  const { status, out } = lint({ wordy: skill(10, 'x'.repeat(700)) });
  assert.equal(status, 0);
  assert.match(out, /warning: .*wordy\/SKILL\.md/);
});

test('a checkout path with a space or a percent sign is linted like any other', () => {
  const { status, out } = lint({ long: skill(500) }, {}, 'lint skill 100%25 ');
  assert.equal(status, 1);
  assert.match(out, /long\/SKILL\.md.*500 lines/);
});

test('finding no skill at all fails with a message', () => {
  const { status, out } = lint({});
  assert.equal(status, 1);
  assert.match(out, /no skill/i);
  assert.doesNotMatch(out, /^ok/m);
});

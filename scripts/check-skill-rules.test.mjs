import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

// The script finds its repository from its own location, so each run gets a
// copy of it inside a temporary repository that holds only the files under test.
function repo(files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'check-skill-rules-'));
  roots.push(root);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(join(scriptsDir, 'check-skill-rules.mjs'), join(root, 'scripts', 'check-skill-rules.mjs'));
  write(root, files);
  return root;
}

function write(root, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

function run(root, args = [], env = {}) {
  const result = spawnSync('node', [join(root, 'scripts', 'check-skill-rules.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GITHUB_ACTIONS: '', ...env },
  });
  return { status: result.status, out: result.stdout + result.stderr };
}

const check = (name, files, env) => run(repo(files), [name], env);

function git(root, ...args) {
  const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

// --- subagent-prompts ---

const TASK =
  'Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left.';
const SLICE = TASK.replaceAll('task', 'slice');
const prompt = (end = TASK, marker = 'This is a single task.') => `${marker} Return your result when you are done and end. ${end}`;
const SK = 'plugins/p/skills/s/';

test('subagent-prompts: a prompt with the sentence passes', () => {
  const { status, out } = check('subagent-prompts', { [`${SK}a.md`]: `> ${prompt()}\n` });
  assert.equal(status, 0, out);
});

test('subagent-prompts: a prompt without the sentence fails and names the file and line', () => {
  const { status, out } = check('subagent-prompts', { [`${SK}a.md`]: `intro\n\n> ${prompt('')}\n` });
  assert.equal(status, 1);
  assert.match(out, /plugins\/p\/skills\/s\/a\.md:3/);
});

test('subagent-prompts: an altered sentence fails', () => {
  const { status } = check('subagent-prompts', { [`${SK}a.md`]: `${prompt(TASK.replace('another subagent', 'another agent'))}\n` });
  assert.equal(status, 1);
});

test('subagent-prompts: the slice form passes with "single run" and fails when mixed with the task form', () => {
  assert.equal(check('subagent-prompts', { [`${SK}a.md`]: `${prompt(SLICE, 'This is a single run:')}\n` }).status, 0);
  assert.equal(check('subagent-prompts', { [`${SK}a.md`]: `${prompt(SLICE.replace('whole slice', 'whole task'))}\n` }).status, 1);
});

test('subagent-prompts: two prompts on one line each need the sentence', () => {
  const both = `A: "${prompt()}" B: "${prompt()}"\n`;
  assert.equal(check('subagent-prompts', { [`${SK}a.md`]: both }).status, 0);
  const second = `A: "${prompt()}" B: "${prompt('')}"\n`;
  const { status, out } = check('subagent-prompts', { [`${SK}a.md`]: second });
  assert.equal(status, 1);
  assert.match(out, /a\.md:1/);
});

test('subagent-prompts: the sentence before the marker does not cover the prompt after it', () => {
  const { status } = check('subagent-prompts', { [`${SK}a.md`]: `${TASK} It ends with: "${prompt('')}"\n` });
  assert.equal(status, 1);
});

test('subagent-prompts: a prompt that spans lines in a quote or a code block passes', () => {
  const quote = `> This is a single task. Return your result and end.\n> ${TASK}\n`;
  assert.equal(check('subagent-prompts', { [`${SK}a.md`]: quote }).status, 0);
  const fence = '```\nThis is a single task. Return your result and end.\n\n' + TASK + '\n```\n';
  assert.equal(check('subagent-prompts', { [`${SK}a.md`]: fence }).status, 0);
});

test('subagent-prompts: the sentence in the next paragraph does not cover a prompt', () => {
  const { status } = check('subagent-prompts', { [`${SK}a.md`]: `${prompt('')}\n\n${TASK}\n` });
  assert.equal(status, 1);
});

test('subagent-prompts: a file with no marker needs nothing', () => {
  assert.equal(check('subagent-prompts', { [`${SK}a.md`]: 'No prompt here.\n' }).status, 0);
});

test('subagent-prompts: on GitHub Actions the failure is an error annotation', () => {
  const { out } = check('subagent-prompts', { [`${SK}a.md`]: prompt('') + '\n' }, { GITHUB_ACTIONS: 'true' });
  assert.match(out, /^::error file=plugins\/p\/skills\/s\/a\.md,line=1,/m);
});

// --- spelling ---

const spell = (text, path = 'docs/a.md') => check('spelling', { [path]: text });

test('spelling: British and Canadian spellings fail with file and line', () => {
  const words = [
    'behaviour', 'behavioural', 'colour', 'coloured', 'colours', 'cancelled', 'cancelling', 'labelled', 'labelling',
    'organise', 'organised', 'organisation', 'grey', 'greyed', 'licence', 'licences', 'practise', 'practised',
    'favour', 'favourite', 'honour', 'neighbour', 'centre', 'centred', 'analyse', 'analysed', 'summarise',
    'recognised', 'optimise', 'normalisation', 'modelling', 'travelled', 'defence', 'programme', 'artefact', 'learnt',
  ];
  for (const word of words) {
    const { status, out } = spell(`fine\nThe ${word} here.\n`);
    assert.equal(status, 1, word);
    assert.match(out, /docs\/a\.md:2/, word);
    assert.match(out, new RegExp(word), word);
  }
});

test('spelling: capitalized and upper-case forms fail too', () => {
  assert.equal(spell('Colour\n').status, 1);
  assert.equal(spell('BEHAVIOUR\n').status, 1);
});

test('spelling: US spellings and words US English also accepts pass', () => {
  const ok = 'color behavior canceled canceling cancellation labeled organize gray license licensed practice afterwards ' +
    'otherwise exercise promise analyses centered center realize emphasis emphasize modeling traveled program\n';
  const { status, out } = spell(ok);
  assert.equal(status, 0, out);
});

test('spelling: a name an outside system defines passes', () => {
  assert.equal(spell('run: ${{ !cancelled() }}\nUse `cancelled()` here.\n').status, 0);
  assert.equal(spell('A cancelled run.\n').status, 1);
});

test('spelling: CLAUDE.md may quote the words and nothing else', () => {
  assert.equal(spell('Use "color", never "colour" or "behaviour".\n', 'CLAUDE.md').status, 0);
  assert.equal(spell('A colour here.\n', 'CLAUDE.md').status, 1);
  assert.equal(spell('Use "color", never "colour".\n', 'docs/a.md').status, 1);
});

test('spelling: vendored files and node_modules are not checked', () => {
  const { status } = check('spelling', {
    'extras/x/vendor/README.md': 'colour\n',
    'node_modules/pkg/README.md': 'colour\n',
    'plugins/p/skills/s/server/assets/vendor/NOTICE.md': 'colour\n',
  });
  assert.equal(status, 0);
});

test('spelling: only Markdown is checked', () => {
  assert.equal(check('spelling', { 'a.txt': 'colour\n', 'a.js': 'const colour = 1;\n' }).status, 0);
});

// --- self-contained ---

const SC = 'plugins/p/skills/s/';
const other = { 'plugins/p/skills/other/SKILL.md': 'other\n', 'plugins/p/skills/other/x.md': 'x\n', 'plugins/p/README.md': 'r\n' };
const sc = (text, extra = {}) => check('self-contained', { ...other, [`${SC}SKILL.md`]: text, ...extra });

test('self-contained: a link to a sibling skill fails with file and line', () => {
  const { status, out } = sc('ok\nSee [x](../other/x.md).\n');
  assert.equal(status, 1);
  assert.match(out, /plugins\/p\/skills\/s\/SKILL\.md:2/);
});

test('self-contained: a link outside the skill fails even when the target is missing', () => {
  assert.equal(sc('[x](../../README.md)\n').status, 1);
  assert.equal(sc('[x]: ../gone.md\n').status, 1);
  assert.equal(sc('![img](../../../assets/a.png)\n').status, 1);
});

test('self-contained: a named path outside the skill fails when it exists', () => {
  assert.equal(sc('Read `../other/x.md` first.\n').status, 1);
  assert.equal(sc('Read ../other/SKILL.md first.\n').status, 1);
  assert.equal(sc('Read plugins/p/skills/other/x.md first.\n').status, 1);
});

test('self-contained: a path about the reader machine passes', () => {
  assert.equal(sc('Run `git worktree add ../<repo>-<slice> -b b`.\n').status, 0);
  assert.equal(sc('Put it in ../my-feature or plugins/mine/x.md of their repo.\n').status, 0);
});

test('self-contained: links and paths inside the skill and external links pass', () => {
  const text = '[a](sub/a.md) [b](./b.md#h) [c](sub/../b.md) [d](https://example.com/../x) [e](#top) [f](mailto:a@b.c) `sub/a.md`\n';
  assert.equal(sc(text).status, 0);
});

test('self-contained: a root-relative link fails', () => {
  assert.equal(sc('[x](/etc/passwd)\n').status, 1);
});

test('self-contained: a symlink inside a skill directory fails', () => {
  const root = repo({ ...other, [`${SC}SKILL.md`]: 'ok\n' });
  symlinkSync(join(root, 'plugins/p/skills/other/x.md'), join(root, SC, 'link.md'));
  const { status, out } = run(root, ['self-contained']);
  assert.equal(status, 1);
  assert.match(out, /plugins\/p\/skills\/s\/link\.md/);
});

test('self-contained: a symlink elsewhere is not this check', () => {
  const root = repo({ ...other, [`${SC}SKILL.md`]: 'ok\n' });
  symlinkSync(join(root, 'plugins/p/README.md'), join(root, 'plugins/p/link.md'));
  assert.equal(run(root, ['self-contained']).status, 0);
});

test('self-contained: vendored Markdown is not checked', () => {
  assert.equal(sc('ok\n', { [`${SC}server/vendor/a.md`]: '[x](../../other/x.md)\n' }).status, 0);
});

// --- copies ---

const AR = 'plugins/adversarial-review/skills/';
const trio = (qf, rs = 'same\n') => ({
  [`${AR}adversarial-review/question-format.md`]: qf[0],
  [`${AR}adversarial-review-quick/question-format.md`]: qf[1],
  [`${AR}adversarial-review-fast/question-format.md`]: qf[2],
  [`${AR}adversarial-review/review-snapshot.md`]: rs,
  [`${AR}adversarial-review-fast/review-snapshot.md`]: rs,
});

test('copies: identical files pass and SKILL.md may differ', () => {
  const files = { ...trio(['q\n', 'q\n', 'q\n']), [`${AR}adversarial-review/SKILL.md`]: 'a\n', [`${AR}adversarial-review-fast/SKILL.md`]: 'b\n' };
  const { status, out } = check('copies', files);
  assert.equal(status, 0, out);
});

test('copies: a file that differs in one skill fails and names the files', () => {
  const { status, out } = check('copies', trio(['q\n', 'q\n', 'q changed\n']));
  assert.equal(status, 1);
  assert.match(out, /adversarial-review-fast\/question-format\.md/);
  assert.match(out, /adversarial-review\/question-format\.md/);
});

test('copies: a one-byte difference such as a trailing newline fails', () => {
  assert.equal(check('copies', trio(['q\n', 'q\n', 'q'])).status, 1);
});

test('copies: a file only two skills carry must match in those two', () => {
  const same = { [`${AR}adversarial-review/gate-charters.md`]: 'g\n', [`${AR}adversarial-review-quick/gate-charters.md`]: 'g\n' };
  assert.equal(check('copies', { ...same }).status, 0);
  assert.equal(check('copies', { ...same, [`${AR}adversarial-review-quick/gate-charters.md`]: 'h\n' }).status, 1);
});

test('copies: a file that only one skill carries needs no partner', () => {
  assert.equal(check('copies', { [`${AR}adversarial-review/only.md`]: 'x\n' }).status, 0);
});

// --- versions ---

const manifest = (version) => JSON.stringify({ name: 'p', version }) + '\n';
const PJ = 'plugins/p/.claude-plugin/plugin.json';

// A repository with a `main` branch holding plugin p at 1.0.0 and a `feature` branch checked out.
function versionRepo(extra = {}) {
  const root = repo({
    [PJ]: manifest('1.0.0'),
    'plugins/p/skills/s/SKILL.md': 'one\n',
    'plugins/p/README.md': 'readme\n',
    ...extra,
  });
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  git(root, 'checkout', '-q', '-b', 'feature');
  return root;
}

function commit(root, files) {
  write(root, files);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'change');
}

const versions = (root) => run(root, ['versions', '--base', 'main']);

test('versions: a skill change without a bump fails and names the plugin and its version', () => {
  const root = versionRepo();
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'two\n' });
  const { status, out } = versions(root);
  assert.equal(status, 1);
  assert.match(out, /plugins\/p\/\.claude-plugin\/plugin\.json/);
  assert.match(out, /1\.0\.0/);
  assert.match(out, /plugins\/p\/skills\/s\/SKILL\.md/);
});

test('versions: a skill change with a bump passes, and the compare is numeric', () => {
  const root = versionRepo({ [PJ]: manifest('1.9.0') });
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'two\n', [PJ]: manifest('1.10.0') });
  const { status, out } = versions(root);
  assert.equal(status, 0, out);
});

test('versions: a different but lower version fails', () => {
  const root = versionRepo();
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'two\n', [PJ]: manifest('0.9.9') });
  assert.equal(versions(root).status, 1);
});

test('versions: a string that is not a semver version fails', () => {
  const root = versionRepo();
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'two\n', [PJ]: manifest('next') });
  const { status, out } = versions(root);
  assert.equal(status, 1);
  assert.match(out, /next/);
});

test('versions: hooks, commands, and agents count as shipped', () => {
  for (const path of ['hooks/h.mjs', 'commands/c.md', 'agents/a.md', 'skills/s/new/b.md']) {
    const root = versionRepo();
    commit(root, { [`plugins/p/${path}`]: 'new\n' });
    assert.equal(versions(root).status, 1, path);
  }
});

test('versions: a deleted shipped file counts', () => {
  const root = versionRepo();
  git(root, 'rm', '-q', 'plugins/p/skills/s/SKILL.md');
  git(root, 'commit', '-q', '-m', 'rm');
  assert.equal(versions(root).status, 1);
});

test('versions: a README-only change, or a change outside any plugin, passes', () => {
  const root = versionRepo();
  commit(root, { 'plugins/p/README.md': 'new\n', 'README.md': 'root\n', 'scripts/x.mjs': 'x\n' });
  assert.equal(versions(root).status, 0);
});

test('versions: a new plugin and a removed plugin pass', () => {
  const root = versionRepo();
  commit(root, { 'plugins/n/.claude-plugin/plugin.json': manifest('0.1.0'), 'plugins/n/skills/s/SKILL.md': 'n\n' });
  assert.equal(versions(root).status, 0);
  git(root, 'rm', '-q', '-r', 'plugins/p');
  git(root, 'commit', '-q', '-m', 'remove p');
  assert.equal(versions(root).status, 0);
});

test('versions: the comparison is against the merge base, not the tip of the base branch', () => {
  const root = versionRepo();
  git(root, 'checkout', '-q', 'main');
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'on main\n', [PJ]: manifest('1.1.0') });
  git(root, 'checkout', '-q', 'feature');
  commit(root, { 'plugins/p/skills/s/two.md': 'two\n', [PJ]: manifest('1.0.1') });
  const { status, out } = versions(root);
  assert.equal(status, 0, out);
});

test('versions: changes only on the base branch since the split do not count', () => {
  const root = versionRepo();
  git(root, 'checkout', '-q', 'main');
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'on main\n', [PJ]: manifest('1.1.0') });
  git(root, 'checkout', '-q', 'feature');
  commit(root, { 'plugins/p/README.md': 'feature readme\n' });
  assert.equal(versions(root).status, 0);
});

test('versions: an uncommitted change is checked too', () => {
  const root = versionRepo();
  write(root, { 'plugins/p/skills/s/SKILL.md': 'dirty\n' });
  assert.equal(versions(root).status, 1);
  write(root, { [PJ]: manifest('1.0.1') });
  assert.equal(versions(root).status, 0);
});

test('versions: only the plugin that changed needs the bump', () => {
  const root = versionRepo({ 'plugins/q/.claude-plugin/plugin.json': manifest('2.0.0'), 'plugins/q/skills/s/SKILL.md': 'q\n' });
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'two\n', [PJ]: manifest('1.0.1') });
  assert.equal(versions(root).status, 0);
  commit(root, { 'plugins/q/skills/s/SKILL.md': 'q2\n' });
  const { status, out } = versions(root);
  assert.equal(status, 1);
  assert.match(out, /plugins\/q\//);
  assert.doesNotMatch(out, /plugins\/p\/\.claude-plugin/);
});

test('versions: by default the base is origin/main', () => {
  const remote = mkdtempSync(join(tmpdir(), 'check-skill-rules-remote-'));
  roots.push(remote);
  git(remote, 'init', '-q', '--bare', '-b', 'main');
  const root = versionRepo();
  git(root, 'remote', 'add', 'origin', remote);
  git(root, 'push', '-q', 'origin', 'main');
  git(root, 'fetch', '-q', 'origin');
  commit(root, { 'plugins/p/skills/s/SKILL.md': 'two\n' });
  assert.equal(run(root, ['versions']).status, 1);
  commit(root, { [PJ]: manifest('1.0.1') });
  assert.equal(run(root, ['versions']).status, 0);
});

test('versions: a base that does not exist fails and says how to fetch it', () => {
  const root = versionRepo();
  const { status, out } = run(root, ['versions', '--base', 'origin/nope']);
  assert.equal(status, 1);
  assert.match(out, /origin\/nope/);
  assert.match(out, /git fetch/);
});

// --- running everything ---

test('with no check named, every check runs and a failure in any one fails', () => {
  const root = versionRepo({ 'docs/a.md': 'colour\n' });
  const { status, out } = run(root, ['--base', 'main']);
  assert.equal(status, 1);
  assert.match(out, /docs\/a\.md:1/);
  assert.equal(run(repo({ 'docs/a.md': 'color\n' }), ['spelling']).status, 0);
});

test('an unknown check name is an error', () => {
  assert.equal(run(repo(), ['nope']).status, 2);
});

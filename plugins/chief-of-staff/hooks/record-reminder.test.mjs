import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooksDir = dirname(fileURLToPath(import.meta.url));
const script = join(hooksDir, 'record-reminder.mjs');
const skill = join(hooksDir, '..', 'skills', 'chief-of-staff', 'SKILL.md');
const read = `read every line of ${skill}, then the record, before any other step, answering the user included. What the record says is running is a lead until you check it against live state.`;
const tail = 'an unreleased draft, free to change, no compatibility needed.';

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function git(cwd, ...args) {
  return execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function commit(repo, name) {
  writeFileSync(join(repo, name), `${name}\n`);
  git(repo, 'add', name);
  git(repo, 'commit', '-m', name);
  return git(repo, 'rev-parse', 'HEAD');
}

// A temp root holding a repository on `main` with one commit, plus a scratchpad.
function world() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'cos-hook-test-')));
  roots.push(root);
  const repo = join(root, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.com');
  const base = commit(repo, 'base.txt');
  const scratchpad = join(root, 'scratchpad');
  mkdirSync(scratchpad);
  return { root, repo, base, scratchpad };
}

function writeRecord(dir, lines) {
  writeFileSync(join(dir, 'chief-of-staff-record.md'), `${lines.join('\n')}\n\nnotes\n`);
}

function recordLines(branch, leading, start) {
  return ['After a compaction: read SKILL.md in full, then this record, before anything else.', `Branch: ${branch}`, `Leading branch: ${leading}`, `Starting commit: ${start}`];
}

function run(w, input = {}, env = {}) {
  const res = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ cwd: w.repo, scratchpad_dir: w.scratchpad, ...input }),
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: w.root, TEMP: w.root, TMP: w.root, ...env },
  });
  assert.equal(res.status, 0);
  assert.equal(res.stderr, '');
  return res.stdout;
}

const own = (w) => `This session is in chief-of-staff mode and its record is at ${join(w.scratchpad, 'chief-of-staff-record.md')}. Now ${read}`;

// A feature branch with `n` commits after `main`, record written at the base.
function feature(n, leading = 'main') {
  const w = world();
  git(w.repo, 'checkout', '-b', 'feat');
  for (let i = 0; i < n; i++) commit(w.repo, `f${i}.txt`);
  writeRecord(w.scratchpad, recordLines('feat', leading, w.base));
  return w;
}

test('several commits', () => {
  const w = feature(2);
  assert.equal(run(w), `${own(w)} Branch \`feat\` has 2 commits not on \`main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('one commit, singular', () => {
  const w = feature(1);
  assert.equal(run(w), `${own(w)} Branch \`feat\` has 1 commit not on \`main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('commits plus uncommitted changes (untracked file counts)', () => {
  const w = feature(2);
  writeFileSync(join(w.repo, 'new.txt'), 'x');
  assert.equal(run(w), `${own(w)} Branch \`feat\` has 2 commits not on \`main\`, plus uncommitted changes: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('uncommitted changes only', () => {
  const w = feature(0);
  writeFileSync(join(w.repo, 'base.txt'), 'changed');
  assert.equal(run(w), `${own(w)} Branch \`feat\` has uncommitted changes not on \`main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('leading branch resolved through a remote-tracking ref', () => {
  const w = feature(1, 'origin/main');
  git(w.repo, 'update-ref', 'refs/remotes/origin/main', w.base);
  assert.equal(run(w), `${own(w)} Branch \`feat\` has 1 commit not on \`origin/main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('session on the leading branch: commits since the starting commit', () => {
  const w = world();
  commit(w.repo, 'a.txt');
  commit(w.repo, 'b.txt');
  writeRecord(w.scratchpad, recordLines('main', 'main', w.base));
  const s = w.base.slice(0, 7);
  assert.equal(run(w), `${own(w)} Branch \`main\` has 2 commits since \`${s}\`, where the record's notes start: ${tail}\n`);
  writeFileSync(join(w.repo, 'u.txt'), 'x');
  assert.equal(run(w), `${own(w)} Branch \`main\` has 2 commits since \`${s}\`, where the record's notes start, plus uncommitted changes: ${tail}\n`);
});

test('session on the leading branch: singular and uncommitted only', () => {
  const w = world();
  commit(w.repo, 'a.txt');
  writeRecord(w.scratchpad, recordLines('main', 'main', w.base));
  const s = w.base.slice(0, 7);
  assert.equal(run(w), `${own(w)} Branch \`main\` has 1 commit since \`${s}\`, where the record's notes start: ${tail}\n`);
  const w2 = world();
  writeRecord(w2.scratchpad, recordLines('main', 'main', w2.base));
  writeFileSync(join(w2.repo, 'u.txt'), 'x');
  assert.equal(run(w2), `${own(w2)} Branch \`main\` has uncommitted changes since \`${w2.base.slice(0, 7)}\`, where the record's notes start: ${tail}\n`);
});

test('main whose commits were all pushed to origin/main prints today\'s line, then counts only new work', () => {
  const w = world();
  for (const f of ['a.txt', 'b.txt', 'c.txt']) commit(w.repo, f);
  git(w.repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  writeRecord(w.scratchpad, recordLines('main', 'origin/main', w.base));
  assert.equal(run(w), `${own(w)}\n`);
  writeFileSync(join(w.repo, 'u.txt'), 'x');
  assert.equal(run(w), `${own(w)} Branch \`main\` has uncommitted changes not on \`origin/main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('main ahead of origin/main is compared with origin/main', () => {
  const w = world();
  git(w.repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  commit(w.repo, 'a.txt');
  writeRecord(w.scratchpad, recordLines('main', 'origin/main', w.base));
  assert.equal(run(w), `${own(w)} Branch \`main\` has 1 commit not on \`origin/main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`.\n`);
});

test('a record in the shared directory keeps the closing sentence last', () => {
  const w = feature(1);
  const shared = join(w.root, 'chief-of-staff-repo');
  mkdirSync(shared);
  writeRecord(shared, recordLines('feat', 'main', w.base));
  rmSync(join(w.scratchpad, 'chief-of-staff-record.md'));
  const out = run(w);
  assert.equal(out, `A chief-of-staff record exists at ${join(shared, 'chief-of-staff-record.md')}. If this session is in chief-of-staff mode, ${read} Branch \`feat\` has 1 commit not on \`main\`: ${tail} The record's notes start at \`${w.base.slice(0, 7)}\`. If it is not, ignore this line.\n`);
});

function today(w, branch) {
  if (branch === 'shared') return `A chief-of-staff record exists at ${join(w.root, 'chief-of-staff-repo', 'chief-of-staff-record.md')}. If this session is in chief-of-staff mode, ${read} If it is not, ignore this line.\n`;
  return `${own(w)}\n`;
}

test('shared record with the old one-line shape prints today\'s line', () => {
  const w = feature(1);
  rmSync(join(w.scratchpad, 'chief-of-staff-record.md'));
  const shared = join(w.root, 'chief-of-staff-repo');
  mkdirSync(shared);
  writeRecord(shared, recordLines('feat', 'main', w.base).slice(0, 1));
  assert.equal(run(w), today(w, 'shared'));
});

test('cases that print exactly today\'s line', () => {
  const cases = {
    'old record without lines 2 to 4': (w) => writeRecord(w.scratchpad, recordLines('feat', 'main', w.base).slice(0, 1)),
    'a missing line': (w) => writeRecord(w.scratchpad, recordLines('feat', 'main', w.base).filter((_, i) => i !== 2)),
    'lines out of order': (w) => { const l = recordLines('feat', 'main', w.base); writeRecord(w.scratchpad, [l[0], l[2], l[1], l[3]]); },
    'extra text on a line': (w) => writeRecord(w.scratchpad, recordLines('feat extra', 'main', w.base)),
    'short starting commit': (w) => writeRecord(w.scratchpad, recordLines('feat', 'main', w.base.slice(0, 7))),
    'branch in the record is not the checked out one': (w) => writeRecord(w.scratchpad, recordLines('other', 'main', w.base)),
    'leading branch does not resolve': (w) => writeRecord(w.scratchpad, recordLines('feat', 'nope', w.base)),
    'starting commit does not resolve': (w) => writeRecord(w.scratchpad, recordLines('feat', 'main', 'a'.repeat(40))),
    'leading branch that looks like an option': (w) => writeRecord(w.scratchpad, recordLines('feat', '--output=pwned.txt', w.base)),
    'branch that looks like an option': (w) => writeRecord(w.scratchpad, recordLines('--help', 'main', w.base)),
    'leading branch with a shell expansion': (w) => writeRecord(w.scratchpad, recordLines('feat', '$(touch pwned.txt)', w.base)),
  };
  for (const [name, setup] of Object.entries(cases)) {
    const w = feature(1);
    setup(w);
    assert.equal(run(w), today(w), name);
    assert.equal(existsSync(join(w.repo, 'pwned.txt')), false, name);
    assert.equal(existsSync(join(w.root, 'pwned.txt')), false, name);
  }
});

test('no commits and no uncommitted changes prints today\'s line', () => {
  const w = feature(0);
  assert.equal(run(w), today(w));
  const w2 = world();
  writeRecord(w2.scratchpad, recordLines('main', 'main', w2.base));
  assert.equal(run(w2), today(w2));
});

test('detached HEAD prints today\'s line', () => {
  const w = feature(1);
  git(w.repo, 'checkout', '--detach');
  assert.equal(run(w), today(w));
});

test('a directory that is not a repository prints today\'s line', () => {
  const w = feature(1);
  const plain = join(w.root, 'plain');
  mkdirSync(plain);
  assert.equal(run(w, { cwd: plain }), today(w));
});

test('git missing from PATH prints today\'s line', () => {
  const w = feature(1);
  assert.equal(run(w, {}, { PATH: join(w.root, 'empty'), Path: join(w.root, 'empty') }), today(w));
});

test('no record prints nothing', () => {
  const w = feature(1);
  rmSync(join(w.scratchpad, 'chief-of-staff-record.md'));
  assert.equal(run(w), '');
});

test('output is one line, and the hook changes no file', () => {
  const w = feature(3);
  writeFileSync(join(w.repo, 'new.txt'), 'x');
  const before = [git(w.repo, 'status', '--porcelain'), git(w.repo, 'rev-parse', 'HEAD'), readdirSync(w.repo).join(), readdirSync(w.scratchpad).join()];
  const out = run(w);
  assert.equal(out.trimEnd().split('\n').length, 1);
  assert.ok(!/new\.txt|f0\.txt/.test(out));
  const after = [git(w.repo, 'status', '--porcelain'), git(w.repo, 'rev-parse', 'HEAD'), readdirSync(w.repo).join(), readdirSync(w.scratchpad).join()];
  assert.deepEqual(after, before);
});

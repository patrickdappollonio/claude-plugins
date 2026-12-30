import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { devNull, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const cli = fileURLToPath(new URL('../../extras/visual-docs/server/bin/visual-docs-server.js', import.meta.url));
const run = promisify(execFile);
const command = (cwd, args, env = {}) => run(process.execPath, [cli, ...args], { cwd, env: { ...process.env, VISUAL_DOCS_SESSION_ID: '', ...env }, timeout: 30_000 });
// A global excludes file that ignores the folder would hide what these tests check.
const git = (cwd, ...args) => execFileSync('git', ['-c', `core.excludesFile=${devNull}`, ...args], { cwd, encoding: 'utf8' });

const temp = (dir) => ({ TMPDIR: dir, TEMP: dir, TMP: dir });
const preload = (code) => ({ NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(code)}` });
// A sandbox with its own process namespace gives every run the same low PID.
const samePid = preload("Object.defineProperty(process, 'pid', { value: 1 });");
const blockedSockets = preload(`
  import { Server } from 'node:net';
  Server.prototype.listen = function () {
    process.nextTick(() => this.emit('error', Object.assign(new Error('listen EPERM: operation not permitted'), { code: 'EPERM' })));
    return this;
  };
`);

async function folder(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'visual-docs-docdir-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function repository(t) {
  const dir = await folder(t);
  git(dir, 'init', '--quiet');
  return dir;
}

async function docdir(cwd, args = [], env) {
  const { stdout } = await command(cwd, ['--docdir', ...args], env);
  return stdout.trim();
}

test('--docdir --local creates the folder under the root of the work tree', async (t) => {
  const repo = await repository(t);
  const sub = join(repo, 'src');
  await mkdir(sub);
  const dir = await docdir(sub, ['--local']);
  assert.equal(dirname(dir), join(repo, '.agent-scratch', 'visual-docs'));
  assert.ok((await lstat(dir)).isDirectory());
});

test('--docdir --local keeps the folder out of git', async (t) => {
  const repo = await repository(t);
  await writeFile(join(await docdir(repo, ['--local']), 'plan.md'), '# Plan');
  assert.equal(git(repo, 'status', '--short', '--untracked-files=all'), '');
});

test('--docdir --local refuses a symlinked .agent-scratch', { skip: process.platform === 'win32' }, async (t) => {
  const repo = await repository(t);
  const elsewhere = await folder(t);
  await symlink(elsewhere, join(repo, '.agent-scratch'), 'dir');
  await assert.rejects(docdir(repo, ['--local']), /\.agent-scratch is a symbolic link/);
  assert.deepEqual(await readdir(elsewhere), []);
});

test('--docdir --local refuses a .agent-scratch with files git tracks', async (t) => {
  const repo = await repository(t);
  const scratch = join(repo, '.agent-scratch');
  await mkdir(scratch);
  await writeFile(join(scratch, 'kept.txt'), 'tracked');
  git(repo, 'add', '--force', '.agent-scratch/kept.txt');
  await assert.rejects(docdir(repo, ['--local']), /Git tracks files in \.agent-scratch/);
  assert.deepEqual(await readdir(scratch), ['kept.txt']);
});

test('--docdir creates a new temporary folder when the process ID repeats', async (t) => {
  const repo = await repository(t);
  const env = { ...temp(await folder(t)), ...samePid };
  const first = await docdir(repo, [], env);
  const second = await docdir(repo, [], env);
  assert.equal(dirname(first), join(env.TMPDIR, 'visual-docs'));
  assert.equal(dirname(second), dirname(first));
  assert.notEqual(second, first);
});

test('--docdir --local creates a new folder when the process ID repeats', async (t) => {
  const repo = await repository(t);
  const first = await docdir(repo, ['--local'], samePid);
  assert.notEqual(await docdir(repo, ['--local'], samePid), first);
});

test('--docdir gives the same VISUAL_DOCS_SESSION_ID the same folder', async (t) => {
  const repo = await repository(t);
  const env = { ...temp(await folder(t)), VISUAL_DOCS_SESSION_ID: 'review' };
  const first = await docdir(repo, [], env);
  assert.equal(await docdir(repo, [], env), first);
});

test('--docdir --local gives the same VISUAL_DOCS_SESSION_ID the same folder', async (t) => {
  const repo = await repository(t);
  const env = { VISUAL_DOCS_SESSION_ID: 'review' };
  const first = await docdir(repo, ['--local'], env);
  assert.equal(await docdir(repo, ['--local'], env), first);
});

test('--serve says why the server did not start without a temporary directory', async (t) => {
  const dir = await folder(t);
  const env = { ...temp(join(dir, 'no-temp')), ...blockedSockets };
  try {
    await assert.rejects(command(dir, ['--serve', dir], env), (error) => {
      assert.match(error.stderr, /Failed to start server: listen EPERM/);
      assert.match(error.stderr, /Run this exact command with elevated \(outside-the-sandbox\) execution/);
      return true;
    });
    assert.deepEqual(await readdir(join(dir, '.visual-docs')), []);
  } finally {
    await command(dir, ['--stop', dir]);
  }
});

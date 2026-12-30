import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { devNull, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
const run = promisify(execFile);
const command = (cwd, args, env = {}) => run(process.execPath, [cli, ...args], { cwd, env: { ...process.env, ...env }, timeout: 10_000 });
// A global excludes file that ignores the folder would hide what these tests check.
const git = (cwd, ...args) => execFileSync('git', ['-c', `core.excludesFile=${devNull}`, ...args], { cwd, encoding: 'utf8' });

async function folder(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'visual-canvas-local-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function repository(t) {
  const dir = await folder(t);
  git(dir, 'init', '--quiet');
  return dir;
}

async function localDocdir(cwd, env) {
  const { stdout } = await command(cwd, ['--docdir', '--local'], env);
  return stdout.trim();
}

test('--docdir creates the folder in the system temporary directory', async (t) => {
  const repo = await repository(t);
  const temp = await folder(t);
  const { stdout } = await command(repo, ['--docdir'], { TMPDIR: temp, TEMP: temp, TMP: temp });
  assert.equal(dirname(stdout.trim()), temp);
});

test('--docdir --local creates a new folder under the root of the work tree', async (t) => {
  const repo = await repository(t);
  const sub = join(repo, 'src');
  await mkdir(sub);
  const first = await localDocdir(sub);
  const second = await localDocdir(sub);
  assert.equal(dirname(first), join(repo, '.agent-scratch', 'visual-canvas'));
  assert.equal(dirname(second), dirname(first));
  assert.notEqual(second, first);
  assert.ok((await lstat(first)).isDirectory());
});

test('--docdir --local keeps the folder out of git', async (t) => {
  const repo = await repository(t);
  await writeFile(join(await localDocdir(repo), 'overview.html'), '<p>Hello</p>');
  assert.equal(await readFile(join(repo, '.agent-scratch', '.gitignore'), 'utf8'), '*\n');
  assert.equal(git(repo, 'status', '--short', '--untracked-files=all'), '');
});

test('--docdir --local leaves an existing .gitignore as it is', async (t) => {
  const repo = await repository(t);
  const ignore = join(repo, '.agent-scratch', '.gitignore');
  await mkdir(dirname(ignore));
  await writeFile(ignore, '# mine\n*\n');
  await localDocdir(repo);
  assert.equal(await readFile(ignore, 'utf8'), '# mine\n*\n');
});

test('--docdir --local uses the current directory outside a repository', async (t) => {
  const dir = await folder(t);
  const docdir = await localDocdir(dir, { GIT_CEILING_DIRECTORIES: dirname(dir) });
  assert.equal(dirname(docdir), join(dir, '.agent-scratch', 'visual-canvas'));
});

test('--docdir --local uses the current directory without git', async (t) => {
  const repo = await repository(t);
  const sub = join(repo, 'src');
  await mkdir(sub);
  const docdir = await localDocdir(sub, { PATH: join(repo, 'no-programs') });
  assert.equal(dirname(docdir), join(sub, '.agent-scratch', 'visual-canvas'));
});

test('--docdir --local refuses a symlinked .agent-scratch', { skip: process.platform === 'win32' }, async (t) => {
  const repo = await repository(t);
  const elsewhere = await folder(t);
  await symlink(elsewhere, join(repo, '.agent-scratch'), 'dir');
  await assert.rejects(localDocdir(repo), /\.agent-scratch is a symbolic link/);
  assert.deepEqual(await readdir(elsewhere), []);
});

test('--docdir --local refuses a .agent-scratch with files git tracks', async (t) => {
  const repo = await repository(t);
  const scratch = join(repo, '.agent-scratch');
  await mkdir(scratch);
  await writeFile(join(scratch, 'kept.txt'), 'tracked');
  git(repo, 'add', '--force', '.agent-scratch/kept.txt');
  await assert.rejects(localDocdir(repo), /Git tracks files in \.agent-scratch/);
  assert.deepEqual(await readdir(scratch), ['kept.txt']);
});

test('a local workspace serves, takes feedback, and stops without a temporary directory', async (t) => {
  const repo = await repository(t);
  const missing = join(repo, 'no-temp');
  const env = { TMPDIR: missing, TEMP: missing, TMP: missing };
  const dir = await localDocdir(repo, env);
  await writeFile(join(dir, 'overview.html'), '<p>Hello</p>');
  const { stdout } = await command(repo, ['--serve', dir], env);
  let stopped;
  try {
    const url = stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    assert.ok(url, stdout);
    const get = (path, options) => fetch(new URL(path, url), { signal: AbortSignal.timeout(5000), ...options });
    const { token } = await (await get('/api/workspace')).json();
    const created = await get('/api/threads', {
      method: 'POST',
      headers: { origin: new URL(url).origin, 'content-type': 'application/json', 'x-canvas-token': token },
      body: JSON.stringify({ action: 'create', pageId: 'overview', anchor: { kind: 'point', label: 'Greeting', x: 0.5, y: 0.5 }, text: 'Add a title' }),
    });
    assert.equal(created.status, 201);
    const { thread } = await created.json();
    assert.match((await command(repo, ['--comments', dir], env)).stdout, /Add a title/);
    assert.match((await command(repo, ['--status', dir, thread.id, 'reviewed'], env)).stdout, /reviewed/);
  } finally {
    // The repository's cleanup hook runs first and would delete the record --stop reads.
    stopped = await command(repo, ['--stop', dir], env);
  }
  assert.match(stopped.stdout, /stopped/);
  await assert.rejects(lstat(missing), { code: 'ENOENT' });
});

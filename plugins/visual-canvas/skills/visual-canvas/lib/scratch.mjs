import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathInfo } from './state.mjs';

const scratch = '.agent-scratch';
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });

function workTreeRoot() {
  try {
    return git(process.cwd(), 'rev-parse', '--show-toplevel').replace(/\r?\n$/, '');
  } catch {
    return null;
  }
}

export function localScratch(tool) {
  const repository = workTreeRoot();
  const base = join(repository ?? process.cwd(), scratch);
  // A cloned repository can carry a link or files here that lead writes somewhere else.
  if (pathInfo(base)?.isSymbolicLink()) throw new Error(`${scratch} is a symbolic link, so --local does not use it.`);
  if (repository && git(repository, 'ls-files', '--', scratch)) throw new Error(`Git tracks files in ${scratch}, so --local does not use it.`);
  mkdirSync(base, { recursive: true });
  try {
    writeFileSync(join(base, '.gitignore'), '*\n', { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const dir = join(base, tool);
  mkdirSync(dir, { recursive: true });
  return dir;
}

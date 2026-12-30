#!/usr/bin/env node
// Prints one line into a compacted or resumed session when a chief-of-staff
// record exists for it, and nothing otherwise. Any failure prints nothing, so
// the session falls back to the re-read rule inside the skill.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECORD = 'chief-of-staff-record.md';

// hooks.json gives the whole hook 10 seconds; every git call shares this budget.
const deadline = Date.now() + 7000;

function git(cwd, args, { maxBuffer, env } = {}) {
  const left = Math.min(3000, deadline - Date.now());
  if (left <= 0) throw new Error('out of time');
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: left,
    maxBuffer,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', ...env },
  }).trim();
}

function commitOf(cwd, ref) {
  return git(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
}

// A local branch or a remote-tracking branch; a tag, a commit id, or a revision expression never matches.
function branchTip(cwd, name) {
  for (const prefix of ['refs/heads/', 'refs/remotes/']) {
    try {
      return commitOf(cwd, prefix + name);
    } catch {
      // try the next namespace
    }
  }
  throw new Error('not a branch');
}

// Merging HEAD into the leading branch changes nothing: a squash merge leaves no ancestry to see, so compare trees.
// The merge writes its trees into a throwaway object directory, never into the repository.
function holdsAll(cwd, leadingSha, head) {
  const objects = git(cwd, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']);
  const scratch = mkdtempSync(join(tmpdir(), 'chief-of-staff-objects-'));
  try {
    const merged = git(cwd, ['merge-tree', '--write-tree', leadingSha, head], {
      env: { GIT_OBJECT_DIRECTORY: scratch, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects },
    });
    return merged.split('\n')[0] === git(cwd, ['rev-parse', `${leadingSha}^{tree}`]);
  } catch (error) {
    if (error.status === 1) return false;
    throw error;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// Text for the end of the line, or '' whenever the record's lines 2 to 4 or git do not support it.
function draft(cwd, file) {
  try {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    const name = /^[A-Za-z0-9][A-Za-z0-9._\/-]*$/;
    const branch = /^Branch: (\S+)$/.exec(lines[1])?.[1];
    const leading = /^Leading branch: (\S+)$/.exec(lines[2])?.[1];
    const start = /^Starting commit: ([0-9a-f]{40}|[0-9a-f]{64})$/.exec(lines[3])?.[1];
    if (!name.test(branch) || !name.test(leading) || !start) return '';
    if (git(cwd, ['symbolic-ref', '--short', '--quiet', 'HEAD']) !== branch) return '';

    const head = commitOf(cwd, 'HEAD');
    const leadingSha = branchTip(cwd, leading);
    const startSha = commitOf(cwd, start);
    // A remote-tracking ref such as `origin/main` can hold commits already released, so only the same name counts.
    const onLeading = leading === branch;
    let count;
    if (onLeading) {
      try {
        git(cwd, ['merge-base', '--is-ancestor', startSha, head]);
      } catch {
        return '';
      }
      count = Number(git(cwd, ['rev-list', '--count', '--no-merges', `${startSha}..${head}`]));
    } else {
      count = holdsAll(cwd, leadingSha, head)
        ? 0
        : Number(git(cwd, ['rev-list', '--count', '--no-merges', '--cherry-pick', '--right-only', `${leadingSha}...${head}`]));
    }
    let dirty;
    try {
      dirty = git(cwd, ['status', '--porcelain'], { maxBuffer: 64 }) !== '';
    } catch (error) {
      if (error.code !== 'ENOBUFS') throw error;
      dirty = true;
    }
    if (!Number.isInteger(count) || (count === 0 && !dirty)) return '';

    const short = start.slice(0, 7);
    const commits = `${count} commit${count === 1 ? '' : 's'}`;
    const plus = dirty ? ', plus uncommitted changes' : '';
    const tail = 'an unreleased draft, free to change, no compatibility needed.';
    if (onLeading) {
      return count === 0
        ? ` Branch \`${branch}\` has uncommitted changes since \`${short}\`, where the record's notes start: ${tail}`
        : ` Branch \`${branch}\` has ${commits} since \`${short}\`, where the record's notes start${plus}: ${tail}`;
    }
    return count === 0
      ? ` Branch \`${branch}\` has uncommitted changes not on \`${leading}\`: ${tail} The record's notes start at \`${short}\`.`
      : ` Branch \`${branch}\` has ${commits} not on \`${leading}\`${plus}: ${tail} The record's notes start at \`${short}\`.`;
  } catch {
    return '';
  }
}

function workTreeRoot(cwd) {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
  } catch {
    return cwd;
  }
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  if (input.agent_id) process.exit(0);
  const skill = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'chief-of-staff', 'SKILL.md');
  const read = `read every line of ${skill}, then the record, before any other step, answering the user included. What the record says is running is a lead until you check it against live state.`;

  // Claude Code names the scratchpad in the hook's input; when it does not, try the place it keeps one.
  const scratchpad = input.scratchpad_dir
    || (input.transcript_path && input.session_id
      && join(tmpdir(), `claude-${userInfo().uid}`, basename(dirname(input.transcript_path)), input.session_id, 'scratchpad'));
  const cwd = input.cwd || process.cwd();
  const own = scratchpad && join(scratchpad, RECORD);
  const shared = join(tmpdir(), `chief-of-staff-${basename(workTreeRoot(cwd))}`, RECORD);

  if (own && existsSync(own)) {
    // A scratchpad belongs to one session, so a record in it is this session's.
    console.log(`This session is in chief-of-staff mode and its record is at ${own}. Now ${read}${draft(cwd, own)}`);
  } else if (existsSync(shared)) {
    // This place is shared by every session in the work tree, so the record may be an older session's.
    console.log(`A chief-of-staff record exists at ${shared}. If this session is in chief-of-staff mode, ${read}${draft(cwd, shared)} If it is not, ignore this line.`);
  }
} catch {
  // Stay silent.
}

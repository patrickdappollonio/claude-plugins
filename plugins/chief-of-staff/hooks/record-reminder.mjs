#!/usr/bin/env node
// Prints one line into a compacted or resumed session when a chief-of-staff
// record exists for it, and nothing otherwise. Any failure prints nothing, so
// the session falls back to the re-read rule inside the skill.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECORD = 'chief-of-staff-record.md';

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
  const skill = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'chief-of-staff', 'SKILL.md');
  const read = `read every line of ${skill}, then the record, before any other step, answering the user included. What the record says is running is a lead until you check it against live state.`;

  // Claude Code names the scratchpad in the hook's input; when it does not, try the place it keeps one.
  const scratchpad = input.scratchpad_dir
    || (input.transcript_path && input.session_id
      && join(tmpdir(), `claude-${userInfo().uid}`, basename(dirname(input.transcript_path)), input.session_id, 'scratchpad'));
  const own = scratchpad && join(scratchpad, RECORD);
  const shared = join(tmpdir(), `chief-of-staff-${basename(workTreeRoot(input.cwd || process.cwd()))}`, RECORD);

  if (own && existsSync(own)) {
    // A scratchpad belongs to one session, so a record in it is this session's.
    console.log(`This session is in chief-of-staff mode and its record is at ${own}. Now ${read}`);
  } else if (existsSync(shared)) {
    // This place is shared by every session in the work tree, so the record may be an older session's.
    console.log(`A chief-of-staff record exists at ${shared}. If this session is in chief-of-staff mode, ${read} If it is not, ignore this line.`);
  }
} catch {
  // Stay silent.
}

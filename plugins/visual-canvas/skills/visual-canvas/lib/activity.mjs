import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { readState, stateDir, withLock, writeState } from './state.mjs';

const idle = { state: 'idle', id: '', at: 0 };
const lease = 15 * 60_000;

function workLabel(value) {
  if (typeof value !== 'string' || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) return;
  const text = value.trim();
  if (text && [...text].length <= 72) return text;
}

export function readActivity(root) {
  try {
    const { state, id, at, label } = readState(join(stateDir(root), 'activity.json')) ?? idle;
    const age = Date.now() - at;
    if (state !== 'working' && state !== 'done') return idle;
    if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return idle;
    if (!Number.isSafeInteger(at) || at <= 0 || age < 0 || (state === 'working' && age >= lease)) return idle;
    const activity = { state, id, at };
    if (state === 'working') activity.label = workLabel(label);
    return activity;
  } catch {
    return idle;
  }
}

export async function setActivity(root, state, value) {
  const label = workLabel(value);
  if (value !== undefined && !label) throw new Error('--activity --label requires one line of 1 to 72 characters without controls.');
  const directory = stateDir(root, true);
  await withLock(directory, 'activity', () => {
    const previous = readActivity(root);
    const starting = state === 'working' && previous.state !== 'working';
    const id = starting || !previous.id ? randomUUID() : previous.id;
    writeState(join(directory, 'activity.json'), state === 'idle' ? idle : { state, id, at: Date.now(), label });
  });
}

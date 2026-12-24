import { randomUUID } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export function pathInfo(path, options) {
  try {
    return lstatSync(path, options);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

export function stateDir(root, create = false) {
  const path = join(root, '.visual-canvas');
  if (create) {
    try {
      mkdirSync(path, { mode: 0o700 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  const info = pathInfo(path);
  if (info && !info.isDirectory()) throw new Error('.visual-canvas must be a regular directory.');
  return path;
}

export function readState(path) {
  const info = pathInfo(path);
  if (!info) return undefined;
  if (!info.isFile()) throw new Error('Visual Canvas state must be stored in regular files.');
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function writeAtomic(path, content, mode = 0o600) {
  const temp = `${path}.${randomUUID()}.tmp`;
  const handle = openSync(temp, 'wx', mode);
  try {
    try {
      writeFileSync(handle, content, { flush: true });
    } finally {
      closeSync(handle);
    }
    renameSync(temp, path);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

export function writeState(path, value) {
  writeAtomic(path, JSON.stringify(value, null, 2) + '\n');
}

export async function withLock(directory, name, operation) {
  const lock = join(directory, `${name}.lock`);
  const deadline = Date.now() + 8000;
  for (;;) {
    try {
      mkdirSync(lock, { mode: 0o700 });
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) throw new Error(`Visual Canvas is busy. If a process was interrupted, verify it has stopped before removing ${lock}.`);
      await delay(40);
    }
  }
  try {
    return await operation();
  } finally {
    rmdirSync(lock);
  }
}

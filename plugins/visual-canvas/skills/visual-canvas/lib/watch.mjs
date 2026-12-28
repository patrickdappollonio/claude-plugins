import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { isRunning, serverState, threadLinks } from './lifecycle.mjs';
import { formatThreads, readThreads, threadsVersion } from './threads.mjs';

const fallback = 'Run --comments DIR --all to read feedback once.';
const codexNotice = 'New reviewer feedback is available in Visual Canvas. Run --comments DIR --all for the workspace under review to read it.';

function queueForCodex(threadId) {
  return new Promise((resolve, reject) => {
    const child = spawn('codex', ['queue', '--thread', threadId, '--message', codexNotice, '--resume'], {
      stdio: 'ignore',
      windowsHide: true,
      timeout: 15_000,
    });
    child.once('error', reject);
    child.once('close', code => {
      if (code === 0) resolve();
      else reject(new Error('Codex queue failed.'));
    });
  });
}

function feedbackVersions(threads) {
  return new Map(threads.map(thread => [thread.id, thread.reviewerRevision ?? 0]));
}

export async function waitForComments(root, after, seconds = 30) {
  const deadline = performance.now() + seconds * 1000;
  let version;
  while (true) {
    const current = threadsVersion(root);
    if (current !== version) {
      const threads = readThreads(root);
      const cursor = createHash('sha256').update(JSON.stringify([root, [...feedbackVersions(threads)]])).digest('hex');
      if (cursor !== after) {
        const report = formatThreads(root, { all: true, showReviewerRevision: true }, await threadLinks(root), threads);
        return `Reviewer feedback cursor: ${cursor}\n\n${report}`;
      }
      if (version === undefined) console.error('Visual Canvas listener ready. Waiting for reviewer feedback.');
      version = current;
    }
    const remaining = deadline - performance.now();
    if (remaining <= 0) return `Reviewer feedback cursor: ${after}\n\nNo new reviewer feedback.`;
    await delay(Math.min(1000, remaining));
  }
}

async function listen(port, onReady, onComment, stop) {
  const controller = new AbortController();
  const signal = AbortSignal.any([stop, controller.signal]);
  let timeout = setTimeout(() => controller.abort(), 2000);
  let buffer = '';
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/events`, {
      signal,
      redirect: 'error',
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/event-stream')) return;
    onReady();
    clearTimeout(timeout);
    timeout = setTimeout(() => controller.abort(), 30_000);
    for await (const value of response.body.pipeThrough(new TextDecoderStream(), { signal })) {
      clearTimeout(timeout);
      timeout = setTimeout(() => controller.abort(), 30_000);
      buffer += value;
      let end;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (event === 'data: {"type":"comment"}') onComment();
      }
      if (buffer.length > 64_000) throw new Error('Visual Canvas event exceeds the size limit.');
    }
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

export async function watchComments(root, mode) {
  const codex = mode === '--codex';
  const stop = new AbortController();
  const threadId = process.env.CODEX_THREAD_ID;
  if (codex && !threadId) throw new Error(`Set CODEX_THREAD_ID to use --watch-comments with --codex. ${fallback}`);
  let version = threadsVersion(root);
  let seen = feedbackVersions(readThreads(root));
  let pending;
  let queue = Promise.resolve();

  function batch() {
    if (pending) return;
    pending = setTimeout(() => {
      pending = undefined;
      let latest;
      try {
        latest = feedbackVersions(readThreads(root));
      } catch (error) {
        console.error(`Visual Canvas feedback unavailable. ${error.message} ${fallback}`);
        return;
      }
      const changed = [];
      for (const [id, revision] of latest) {
        if (seen.get(id) !== revision) changed.push(id);
      }
      for (const id of seen.keys()) {
        if (!latest.has(id)) changed.push(id);
      }
      seen = latest;
      const count = changed.length;
      if (!count) return;
      if (!codex) {
        const ids = changed.slice(0, 10).map(id => `#${id}`).join(', ') + (count > 10 ? ', …' : '');
        const filter = count > 10 ? '--all' : `--thread ${changed.join(',')}`;
        const instruction = mode === '--once'
          ? 'Restart the watcher, then run --comments DIR --all to include feedback received during restart.'
          : `Run --comments DIR ${filter} to read it.`;
        console.log(`Visual Canvas has new reviewer feedback in ${count} thread${count === 1 ? '' : 's'} (${ids}). ${instruction}`);
        if (mode === '--once') stop.abort();
        return;
      }
      queue = queue.then(() => queueForCodex(threadId)).catch(() => {
        console.error(`Visual Canvas could not queue the Codex notification. ${fallback}`);
      });
    }, 350);
  }

  let local = false;
  function connected() {
    local = false;
    console.error('Visual Canvas listener ready for server events.');
    batch();
  }

  while (!stop.signal.aborted) {
    let reason = 'Server unavailable.';
    try {
      const state = serverState(root);
      if (state) {
        if (await isRunning(state)) await listen(state.port, connected, batch, stop.signal);
        reason = 'Server events interrupted.';
      }
    } catch (error) {
      reason = `Server events interrupted (${error.cause?.cause?.code ?? error.cause?.code ?? error.name}).`;
    }
    if (stop.signal.aborted) return;
    if (!local) {
      local = true;
      console.error(`Visual Canvas listener ready. ${reason} Watching local thread changes. ${fallback}`);
    }
    for (let i = 0; i < 5; i++) {
      const current = threadsVersion(root);
      if (current !== version) {
        version = current;
        batch();
      }
      await delay(1000, undefined, { signal: stop.signal }).catch(error => {
        if (!stop.signal.aborted) throw error;
      });
      if (stop.signal.aborted) return;
    }
  }
}

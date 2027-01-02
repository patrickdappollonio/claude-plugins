#!/usr/bin/env node
import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setActivity } from './lib/activity.mjs';
import { pageLink, serve, startWorker, stop, threadLinks } from './lib/lifecycle.mjs';
import { localScratch } from './lib/scratch.mjs';
import { formatThreads, guardedStatuses, statuses, updateThread } from './lib/threads.mjs';
import { waitForComments, watchComments } from './lib/watch.mjs';
import { describeWorkspace, workspaceRoot } from './lib/workspace.mjs';
import { linkTarget } from './web/link-target.js';

const usage = `Visual Canvas

  --docdir [--local]                   Create and print a temporary workspace path
                                      --local creates it in the project's .agent-scratch/
  --serve DIR [--restart] [--host=IP|INTERFACE|tailscale]
                                      Start a detached server and print its URL
  --stop DIR                           Stop this workspace's server
  --lint DIR                           Validate a workspace and list its pages
  --link DIR PAGE_ID --element ID      Link to an HTML ID in the running viewer
  --link DIR PAGE_ID --point X Y       Link to fractions from the left and top (0 to 1)
  --embed-image DIR PAGE_ID IMAGE_ID FILE
                                      Set one <img> source by ID from a local file
  --import DIR SOURCE                  Import a source into an empty workspace
  --comments DIR [--all]               Read open threads (include completed with --all)
  --comments DIR --thread ID[,ID...]   Read selected threads, including completed ones
  --reply DIR ID TEXT [--revision N]    Add an agent reply and check N if supplied
  --ask DIR ID PROMPT CHOICE... --revision N
                                      Ask a numbered question in an existing thread
  --decide DIR ID QUESTION_MESSAGE REVIEWER_MESSAGE CHOICE --revision N
                                      Record a choice based on a specific reviewer reply
  --status DIR ID STATUS [--revision N] Set status to ${statuses.join(', ')}
                                      Require N for ${guardedStatuses.join(', ')}
                                      Use N from --comments or the latest guarded command
  --activity DIR working [--label TEXT | --count N]
                                      Show a short label (up to 72 characters) or the number
                                      of items taken on. Expires after 15 minutes.
  --activity DIR done|idle              Finish or clear workspace activity
  --watch-comments DIR [--once | --codex] Listen for new reviewer feedback
                                      --once exits after the first batch
                                      Notices suggest --thread for up to 10 IDs, else --all
                                      --codex queues an --all notice for CODEX_THREAD_ID
  --wait-comments DIR [CURSOR [--timeout SECONDS]]
                                      Read all threads and print a reviewer feedback cursor
                                      With a cursor, wait up to 30 seconds for reviewer changes
  --help                               Show this help

The server binds to loopback by default. --host adds one address.
The server has no login. Use --host only on a trusted network.`;

const listenerReminder = `If the review is still open and you were using a listener, rearm it if needed.
- Already running? Keep it in place.
- Watcher exited? Restart --watch-comments DIR with the same options. Once ready, run --comments DIR --all to catch missed feedback.
- Wait finished? Read its result and run --wait-comments DIR CURSOR with the latest cursor.`;

function lint(root) {
  const { title, pages, board } = describeWorkspace(root);
  const lines = [`${title} · ${pages.length} page${pages.length === 1 ? '' : 's'}${board ? ' · board enabled' : ''}`];
  for (const page of pages) {
    const dimensions = page.width !== null && page.height !== null ? `, ${page.width} × ${page.height}` : '';
    lines.push(`  ${page.title} [${page.id}] (${page.type}${dimensions}) · ${page.file}`);
  }
  return lines.join('\n');
}

function checkArgs(valid, syntax) {
  if (!valid) throw new Error(`Usage: canvas.mjs ${syntax}`);
}

const validRevision = (flag, value) => flag === '--revision' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value));

function serveOptions(args) {
  let restart = false;
  let target;
  for (const flag of args) {
    if (flag === '--restart' && !restart) restart = true;
    else if (flag.startsWith('--host=') && flag.length > '--host='.length && target === undefined) target = flag.slice('--host='.length);
    else throw new Error(`Unexpected serve option: ${flag}`);
  }
  return { restart, target };
}

async function main([command, dir, ...args]) {
  if (!command || command === '--help' || command === '-h') return usage;
  if (command === '--docdir') {
    const local = dir === '--local';
    checkArgs(!args.length && (dir === undefined || local), '--docdir [--local]');
    const parent = local ? localScratch('visual-canvas') : tmpdir();
    return realpathSync(mkdtempSync(join(parent, 'visual-canvas-')));
  }
  checkArgs(Boolean(dir), `${command} DIR (see --help)`);
  if (command === '--import') {
    checkArgs(args.length === 1, '--import DIR SOURCE');
    const { importWorkspace } = await import('./lib/import.mjs');
    return importWorkspace(resolve(dir), resolve(args[0]));
  }
  const root = workspaceRoot(dir);
  switch (command) {
    case '--_worker':
      return startWorker(root);
    case '--serve':
      return serve(root, serveOptions(args));
    case '--stop':
      checkArgs(args.length === 0, '--stop DIR');
      return stop(root);
    case '--lint':
      checkArgs(args.length === 0, '--lint DIR');
      return lint(root);
    case '--link': {
      const [page, flag, value, y] = args;
      const params = new URLSearchParams({ page });
      if (flag === '--element' && args.length === 3) params.set('element', value);
      if (flag === '--point' && args.length === 4) {
        params.set('x', value);
        params.set('y', y);
      }
      checkArgs(linkTarget(params), '--link DIR PAGE_ID (--element ID | --point X Y) with X and Y from 0 to 1');
      return pageLink(root, params);
    }
    case '--embed-image': {
      checkArgs(args.length === 3 && args.every(Boolean), '--embed-image DIR PAGE_ID IMAGE_ID FILE');
      const { embedImage } = await import('./lib/embed-image.mjs');
      return embedImage(root, ...args);
    }
    case '--comments':
      checkArgs(!args.length || (args.length === 1 && args[0] === '--all') ||
        (args.length === 2 && args[0] === '--thread'), '--comments DIR [--all | --thread ID[,ID...]]');
      return formatThreads(root, { all: args[0] === '--all', ids: args[1] }, await threadLinks(root));
    case '--ask': {
      const [id, text, ...options] = args;
      const [flag, number] = options.slice(-2);
      checkArgs(options.length >= 3 && validRevision(flag, number), '--ask DIR ID PROMPT CHOICE... --revision N');
      const choices = options.slice(0, -2);
      const thread = await updateThread(root, { action: 'ask', id, text, choices, revision: Number(number) }, 'agent');
      const links = await threadLinks(root);
      return `Asked a question in thread #${thread.id} (revision ${thread.revision}).` + (links ? `\n${links(thread.id)}` : '');
    }
    case '--decide': {
      const [id, questionMessage, reviewerMessage, choice, flag, number] = args;
      checkArgs(args.length === 6 && validRevision(flag, number), '--decide DIR ID QUESTION_MESSAGE REVIEWER_MESSAGE CHOICE --revision N');
      const thread = await updateThread(root, {
        action: 'decide', id, revision: Number(number), questionMessage: Number(questionMessage),
        reviewerMessage: Number(reviewerMessage), choice: Number(choice),
      }, 'agent');
      return `Recorded choice ${choice} in thread #${thread.id} (revision ${thread.revision}).`;
    }
    case '--reply':
    case '--status': {
      const [id, value, flag, number] = args;
      const reply = command === '--reply';
      const required = !reply && guardedStatuses.includes(value);
      const guarded = args.length === 4 && validRevision(flag, number);
      checkArgs(guarded || (!required && args.length === 2),
        `${command} DIR ID ${reply ? 'TEXT' : 'STATUS'} ${required ? '--revision N' : '[--revision N]'}`);
      const action = reply ? { action: 'reply', text: value } : { action: 'status', status: value };
      const thread = await updateThread(root, { ...action, id, revision: guarded ? Number(number) : undefined }, 'agent');
      const revision = guarded ? ` (revision ${thread.revision ?? 0})` : '';
      if (!reply) {
        const confirmation = `Thread #${thread.id} is ${thread.status}${revision}.`;
        const handoff = thread.status === 'responded' || thread.status === 'ready-for-review';
        return handoff ? `${confirmation}\n\n${listenerReminder}` : confirmation;
      }
      const links = await threadLinks(root);
      return `Replied to thread #${thread.id}${revision}.` + (links ? `\n${links(thread.id)}` : '');
    }
    case '--activity': {
      const [state, flag, value] = args;
      const syntax = '--activity DIR working [--label TEXT | --count N] or --activity DIR done|idle';
      const plain = args.length === 1 && ['working', 'done', 'idle'].includes(state);
      checkArgs(plain || (state === 'working' && args.length === 3 && ['--label', '--count'].includes(flag)), syntax);
      let label;
      if (flag === '--label') label = value;
      if (flag === '--count') {
        checkArgs(/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)), syntax);
        if (value !== '1') label = `Agent is working on ${value} items`;
      }
      await setActivity(root, state, label);
      const confirmation = `Workspace activity is ${state}.`;
      return state === 'done' ? `${confirmation}\n\n${listenerReminder}` : confirmation;
    }
    case '--watch-comments':
      checkArgs(!args.length || (args.length === 1 && ['--once', '--codex'].includes(args[0])), '--watch-comments DIR [--once | --codex]');
      return watchComments(root, args[0]);
    case '--wait-comments': {
      const [cursor, flag, timeout] = args;
      const seconds = Number(timeout);
      const timed = args.length === 3 && flag === '--timeout' && /^[1-9]\d?$/.test(timeout) && seconds <= 50;
      checkArgs(!args.length || (/^[a-f0-9]{64}$/.test(cursor) && (args.length === 1 || timed)),
        '--wait-comments DIR [CURSOR [--timeout SECONDS]] (1–50 seconds)');
      return waitForComments(root, cursor, timed ? seconds : undefined);
    }
    default:
      throw new Error(`Unknown command ${command}. See --help.`);
  }
}

try {
  const output = await main(process.argv.slice(2));
  if (output !== undefined) console.log(output);
} catch (error) {
  console.error(`Visual Canvas: ${error.message}`);
  process.exitCode = 1;
}

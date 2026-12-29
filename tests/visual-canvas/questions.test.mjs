import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { readThreads, reviewerActions } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';

const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
const run = promisify(execFile);

async function discussion(t) {
  const dir = await mkdtemp(join(tmpdir(), 'visual-canvas-questions-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'overview.html'), '<h1>Overview</h1>');
  const reviewer = reviewerActions(dir);
  const { thread } = await reviewer({
    action: 'create', pageId: 'overview', text: 'Can we adjust this?',
    anchor: { kind: 'point', label: 'Overview', x: 0.5, y: 0.5 },
  });
  const id = thread.id;
  const command = (operation, ...args) => run(process.execPath, [cli, operation, dir, ...args], { timeout: 10_000 });
  const current = () => readThreads(dir)[0];
  const guarded = (operation, ...args) => command(operation, id, ...args, '--revision', String(current().revision));
  const post = (action, input = {}) => reviewer({ action, id, revision: current().revision, ...input });
  return { id, command, current, guarded, post };
}

test('numbered questions and clicked answers are revision-guarded reviewer feedback', async t => {
  const { id, command, current, guarded, post } = await discussion(t);
  await guarded('--reply', 'Ordinary list\n1. Alpha\n2. Beta');
  await assert.rejects(command('--ask', id, 'Which option?', 'Alpha'), /--revision/);
  await assert.rejects(command('--ask', id, 'Which option?', 'Alpha', '--revision', '0'), /Thread changed/);
  await assert.rejects(guarded('--ask', 'Which option?', ' '), /choice|comment text/i);
  await guarded('--status', 'completed');
  const choices = Array.from({ length: 14 }, (_, i) => `Option ${i + 1}`);
  assert.match((await guarded('--ask', 'Which option?', ...choices)).stdout, /revision 3/);
  const asked = current();
  const question = asked.messages[2].question;
  assert.deepEqual(question.choices, choices);
  assert.equal(question.decision, undefined);
  assert.equal(asked.messages[1].question, undefined);
  assert.equal(asked.status, 'submitted');
  assert.equal(asked.reviewerRevision, 0);
  const before = (await command('--comments', '--thread', id)).stdout;
  assert.match(before, /14\. Option 14/);
  assert.match(before, /Awaiting reviewer decision/i);
  await guarded('--status', 'acknowledged');

  const pick = { questionId: question.id, choice: 14 };
  await assert.rejects(post('choose', { ...pick, revision: 3 }), { status: 409 });
  await assert.rejects(post('choose', { ...pick, choice: 15 }), { status: 400 });
  const { thread } = await post('choose', pick);
  const decision = { choice: 14, source: 'reviewer', message: 4 };
  assert.deepEqual(thread.messages[2].question.decision, decision);
  assert.deepEqual(current(), thread);
  assert.equal(thread.messages[3].text, 'Option 14');
  assert.equal(thread.messages[3].author, 'user');
  assert.equal(thread.status, 'submitted');
  assert.equal(thread.reviewerRevision, thread.revision);
  await assert.rejects(post('choose', pick), { status: 409 });
  assert.match((await command('--comments')).stdout, /Decision: 14\. Option 14.*reviewer message #4/i);

  const removed = await post('deleteMessage', { index: 3 });
  assert.equal(current().messages[2].question.decision, undefined);
  await post('undo', { undoToken: removed.undoToken });
  assert.deepEqual(current().messages[2].question.decision, decision);
  const removedQuestion = await post('deleteMessage', { index: 2 });
  assert.equal(current().messages[2].question, undefined);
  await post('undo', { undoToken: removedQuestion.undoToken });
  assert.deepEqual(current().messages[2].question.decision, decision);
  await post('edit', { index: 3, text: '2' });
  assert.deepEqual(current().messages[2].question.decision, { ...decision, choice: 2 });
  await post('edit', { index: 3, text: 'I need to think.' });
  assert.equal(current().messages[2].question.decision, undefined);

  await post('edit', { index: 3, text: '14' });
  await guarded('--status', 'acknowledged');
  await guarded('--ask', 'Which label?', 'Alpha', 'Beta');
  const beforeCorrection = current();
  await post('edit', { index: 0, text: '2' });
  assert.equal(current().messages[4].question.decision, undefined);
  assert.deepEqual(current().messages[0], beforeCorrection.messages[0]);
  await post('edit', { index: 3, text: '2' });
  const corrected = current();
  assert.deepEqual(corrected.messages[3], beforeCorrection.messages[3]);
  assert.deepEqual(corrected.messages[2].question.decision, { choice: 2, source: 'reviewer', message: 7 });
  assert.equal(corrected.messages[4].question.decision, undefined);
  await post('edit', { index: 6, text: 'I need to think.' });
  assert.equal(current().messages[2].question.decision, undefined);
  await assert.rejects(guarded('--decide', '3', '4', '2'), /has a correction/i);
  await assert.rejects(guarded('--decide', '5', '7', '2'), /different question/i);
  const removedCorrection = await post('deleteMessage', { index: 6 });
  assert.deepEqual(current().messages[2].question.decision, decision);
  await post('undo', { undoToken: removedCorrection.undoToken });
  assert.equal(current().messages[2].question.decision, undefined);
});

test('a choice returns an explicit agent handoff to Submitted', async t => {
  const { current, guarded, post } = await discussion(t);
  await guarded('--status', 'reviewed');
  await guarded('--ask', 'Which option?', 'Alpha', 'Beta');
  assert.equal(current().status, 'reviewed');
  const questionId = current().messages[1].question.id;
  await guarded('--status', 'responded');
  assert.equal(current().status, 'responded');
  const { thread } = await post('choose', { questionId, choice: 2 });
  assert.equal(thread.status, 'submitted');
  assert.deepEqual(thread.messages[1].question.decision, { choice: 2, source: 'reviewer', message: 3 });
});

test('typed choices need a single pending question and prose decisions cite the original reviewer reply', async t => {
  const { id, command, current, guarded, post } = await discussion(t);
  await guarded('--ask', 'Which color?', 'Red', 'Blue');
  await post('reply', { text: 'Blue' });
  assert.deepEqual(current().messages[1].question.decision, { choice: 2, source: 'reviewer', message: 3 });
  await guarded('--ask', 'Which name?', 'Same', 'Same', '2');
  await post('reply', { text: 'Same' });
  await post('reply', { text: '2' });
  assert.equal(current().messages[3].question.decision, undefined);
  await guarded('--ask', 'Which font?', 'Serif', 'Sans');
  await post('reply', { text: '1' });
  assert.equal(current().messages[3].question.decision, undefined);
  assert.equal(current().messages[6].question.decision, undefined);
  await guarded('--reply', 'Use Serif');
  await post('reply', { text: 'Let’s go with the first font, please.' });
  await assert.rejects(guarded('--decide', '7', '9', '1'), /reviewer reply/i);
  await assert.rejects(guarded('--decide', '7', '3', '1'), /reviewer reply/i);
  await assert.rejects(guarded('--decide', '7', '10', '3'), /choice/i);
  await assert.rejects(command('--decide', id, '7', '10', '1', '--revision', '0'), /Thread changed/);
  const before = current();
  await guarded('--decide', '7', '10', '1');
  const after = current();
  assert.equal(after.reviewerRevision, before.reviewerRevision);
  assert.deepEqual(after.messages[9], before.messages[9]);
  assert.deepEqual(after.messages[6].question.decision, { choice: 1, source: 'agent', message: 10 });
  assert.match((await command('--comments')).stdout, /Decision: 1\. Serif.*agent.*reviewer message #10/i);
  await assert.rejects(guarded('--decide', '4', '10', '1'), /different question/i);
  await post('edit', { index: 9, text: 'Actually, I’m unsure.' });
  assert.equal(current().messages[6].question.decision, undefined);
  await post('edit', { index: 6, text: 'Which font for the body?' });
  await assert.rejects(guarded('--decide', '7', '10', '1'), /reviewer reply/i);
  await post('deleteMessage', { index: 2 });
  await assert.rejects(guarded('--decide', '2', '7', '1'), /sent while the question was open/i);
});

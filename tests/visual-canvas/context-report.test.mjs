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

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'visual-canvas-context-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'checkout.html'), '<header>Shop</header>');
  const review = reviewerActions(dir);
  const pin = anchor => review({
    action: 'create', pageId: 'checkout', text: 'Move this',
    anchor: { kind: 'point', label: 'Header', x: 0.25, y: 0.5, ...anchor },
  });
  const report = async (operation, ...args) =>
    (await run(process.execPath, [cli, operation, dir, ...args], { timeout: 10_000 })).stdout;
  return { dir, review, pin, report };
}

test('new pins reject malformed or oversized context before saving', async t => {
  const { pin, dir } = await workspace(t);
  for (const context of [
    null, [], { headings: [] }, { controls: [] }, { headings: [], controls: [] },
    { headings: ['Cart'], controls: [], extra: 1 },
    { headings: 'Cart', controls: [] }, { headings: [], controls: [42] },
    { headings: [' '], controls: [] }, { headings: [], controls: ['Next\nStep'] },
    { headings: ['Two  spaces'], controls: [] }, { headings: [], controls: [' Pay'] },
    { headings: ['A', 'B', 'C', 'D', 'E'], controls: [] },
    { headings: [], controls: ['🛒'.repeat(40) + '!'] },
  ]) {
    await assert.rejects(pin({ context }), { status: 400, message: /context/i }, JSON.stringify(context));
  }
  assert.deepEqual(readThreads(dir), []);
});

test('comment reports preserve visible labels from pin time after an edit and reload', async t => {
  const { pin, review, dir, report } = await workspace(t);
  const context = {
    headings: ['Payment', 'Billing address', 'Total', '🛒'.repeat(40)],
    controls: ['Card', 'Back', 'Pay now', 'data:image/png;base64,AAAA'],
  };
  const { thread } = await pin({ kind: 'html', element: 'header', context });
  await review({ action: 'edit', id: thread.id, revision: 0, index: 0, text: 'Move this up' });
  assert.deepEqual(readThreads(dir)[0].anchor.context, context);
  for (const args of [['--comments'], ['--comments', '--thread', thread.id], ['--wait-comments']]) {
    const output = await report(...args);
    assert.match(output, /Anchor: html · Header · x 25.0%, y 50.0%/);
    assert.match(output, /Element: header/);
    assert.match(output, /Visible headings at pin time: Payment · Billing address · Total · (🛒){40}/);
    assert.match(output, /Visible controls at pin time: Card · Back · Pay now · \[PNG\]/);
    assert.match(output, /Move this up/);
  }
});

test('point pins report only available labels and leave context-free pins unchanged', async t => {
  const { pin, report } = await workspace(t);
  await pin({ context: { headings: [], controls: ['Continue'] } });
  await pin({ context: { headings: ['Cart'], controls: [] } });
  await pin({});
  const output = await report('--comments');
  assert.deepEqual(output.match(/Visible .* at pin time: .*/g), [
    'Visible controls at pin time: Continue',
    'Visible headings at pin time: Cart',
  ]);
  assert.match(output, /Thread #3[^]*Anchor: point · Header · x 25.0%, y 50.0%\n  Target unverified\. The UI state may have changed\.\n  user /);
});

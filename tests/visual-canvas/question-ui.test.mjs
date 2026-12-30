import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { readThreads, updateThread } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';

const { VISUAL_CANVAS_PLAYWRIGHT, VISUAL_CANVAS_CHROMIUM } = process.env;
const skip = !(VISUAL_CANVAS_PLAYWRIGHT && VISUAL_CANVAS_CHROMIUM) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';
const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-question-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'review.html'), '<h1>Field notes</h1>');
  const anchor = { kind: 'point', label: 'Title', x: .24, y: .25 };
  await updateThread(root, {
    action: 'create', pageId: 'review', anchor, text: '1. Keep the subtitle\n2. Update the heading',
  }, 'user');
  return root;
}

async function openThread(t, root, mobile = false) {
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'questions' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(VISUAL_CANVAS_PLAYWRIGHT))).default;
  const browser = await chromium.launch({ executablePath: VISUAL_CANVAS_CHROMIUM });
  t.after(() => browser.close());
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    ...(mobile && { viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true }),
  });
  page.setDefaultTimeout(5000);
  await page.goto(`http://127.0.0.1:${server.port}/?thread=1`);
  const card = page.locator('#floating');
  return { page, card, options: card.getByRole('list', { name: 'Answer choices' }) };
}

function ask(root, prompt, ...labels) {
  const [{ revision }] = readThreads(root);
  execFileSync(process.execPath, [cli, '--ask', root, '1', prompt, ...labels, '--revision', String(revision)], {
    stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000,
  });
}

test('agent choices can be selected by keyboard and ordinary lists remain plain text', { skip }, async t => {
  const root = await workspace(t);
  const labels = ['<em>Literal text</em>', ...Array.from({ length: 11 }, (_, i) => 'Choice ' + (i + 2))];
  ask(root, 'Which heading should we use?', ...labels);
  const { page, card, options } = await openThread(t, root);

  await options.waitFor();
  assert.equal(await options.evaluate(node => node.tagName), 'OL');
  assert.deepEqual(await options.getByRole('button').allTextContents(), labels);
  const ordinary = card.getByRole('list').filter({ hasText: 'Keep the subtitle' });
  assert.equal(await ordinary.getByRole('listitem').count(), 2);
  assert.equal(await ordinary.getByRole('button').count(), 0);
  assert.equal(await options.locator('em').count(), 0);

  const first = options.getByRole('button').first();
  await first.focus();
  await page.keyboard.press('Tab');
  const second = options.getByRole('button', { name: 'Choice 2', exact: true });
  assert.ok(await second.evaluate(node => node.matches(':focus-visible')));
  await page.keyboard.press('Space');
  const selected = options.locator('[aria-current="true"]');
  await selected.waitFor();
  assert.equal(await selected.textContent(), 'Choice 2');
  assert.equal(readThreads(root)[0].messages.at(-1).text, 'Choice 2');
});

test('tapping a choice preserves a draft and exact label replies also settle questions', { skip }, async t => {
  const root = await workspace(t);
  ask(root, 'Pick a title', 'Field notes', 'Lake walk', 'Trail map');
  const { page, card, options } = await openThread(t, root, true);
  const editor = card.getByRole('textbox', { name: 'Reply to thread 1' });
  const draft = '  Keep this draft\nacross the selection.  ';
  await editor.fill(draft);
  const option = options.getByRole('button', { name: 'Lake walk', exact: true });
  const bounds = await option.boundingBox();
  assert.ok(bounds.height >= 40 && bounds.x + bounds.width <= 320);
  const style = node => node.evaluate(element => {
    const { borderColor, color, textDecorationLine } = getComputedStyle(element);
    return { borderColor, color, textDecorationLine };
  });
  const openStyle = await style(option);

  await page.context().setOffline(true);
  await option.tap();
  await card.getByRole('alert').waitFor();
  assert.equal(await editor.evaluate(node => node.value), draft);
  assert.ok(await option.isEnabled());

  await page.context().setOffline(false);
  await option.tap();
  const selected = options.locator('[aria-current="true"]');
  await selected.waitFor();
  assert.equal(await selected.textContent(), 'Lake walk');
  assert.deepEqual(await style(selected.getByText('Lake walk', { exact: true })), openStyle);
  for (const label of ['Field notes', 'Trail map']) {
    const other = await style(options.getByText(label, { exact: true }));
    assert.equal(other.textDecorationLine, 'line-through');
    assert.notEqual(other.color, openStyle.color);
  }
  assert.equal(await options.getByRole('button').count(), 0);
  assert.equal(readThreads(root)[0].messages.at(-1).text, 'Lake walk');
  await card.getByRole('status').filter({ hasText: 'Selected option 2, Lake walk.' }).waitFor();
  assert.equal(await editor.evaluate(node => node.value), draft);
  assert.ok(await editor.evaluate(node => node.matches(':focus')));

  ask(root, 'Pick a subtitle', 'First', 'Second');
  await options.getByRole('button', { name: 'Second', exact: true }).waitFor();
  await editor.fill('Second');
  await card.getByRole('button', { name: 'Reply', exact: true }).tap();
  await card.getByRole('status').filter({ hasText: 'Selected option 2, Second.' }).waitFor();
  assert.equal(readThreads(root)[0].messages.at(-1).text, 'Second');

  await page.reload();
  await options.last().locator('[aria-current="true"]').waitFor();
  assert.deepEqual(await options.locator('[aria-current="true"]').allTextContents(), ['Lake walk', 'Second']);
  assert.equal(await options.getByRole('button').count(), 0);
});

test('a delayed typed answer stays a draft when another question replaces the original', { skip }, async t => {
  const root = await workspace(t);
  ask(root, 'Pick a title', 'Field notes', 'Lake walk');
  const { page, card, options } = await openThread(t, root);
  await options.waitFor();
  await page.route('**/api/threads', async route => {
    if (route.request().method() === 'POST') {
      await updateThread(root, { action: 'reply', id: '1', text: '1' }, 'user');
      ask(root, 'Pick a subtitle', 'First', 'Second');
    }
    await route.continue();
  });
  const editor = card.getByRole('textbox', { name: 'Reply to thread 1' });
  await editor.fill('2');
  const reply = page.waitForResponse(response => response.url().endsWith('/api/threads') && response.request().method() === 'POST');
  await card.getByRole('button', { name: 'Reply', exact: true }).click();
  assert.equal((await reply).status(), 409);
  await card.getByRole('alert').filter({ hasText: 'Thread changed' }).waitFor();
  await options.getByRole('button', { name: 'Second', exact: true }).waitFor();
  assert.equal(await editor.evaluate(node => node.value), '2');
  assert.equal(readThreads(root)[0].messages.at(-1).text, 'Pick a subtitle');
});

import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { waitForOverlayPaint } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function open(t, type) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-keys-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'canvas.json'), JSON.stringify({
    title: 'Review', board: type === 'board',
    pages: ['one', 'two', 'three'].map(id => ({
      id, type: type === 'canvas' ? 'canvas' : 'document', title: id, file: 'sample.html',
    })),
  }));
  await writeFile(join(root, 'sample.html'), `<!doctype html><style>body{margin:0}section{height:100vh}</style>
    <section id="first">First screen</section><section id="second">Second screen</section>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'keyboard' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1300, height: 640 } });
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port);
  if (type === 'board') await page.locator('[data-preview="two"]').waitFor();
  else await page.frameLocator('iframe').locator('#first').waitFor();
  return page;
}

for (const type of ['board', 'document', 'canvas']) {
  test(`keyboard places a precise ${type} pin and focuses the composer`, { skip }, async t => {
    const page = await open(t, type);
    const keys = page.keyboard;
    const comment = page.locator('#commentBtn');
    const cursor = page.locator('#keyboardCursor');
    await comment.press('Space');
    await cursor.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'canvas');
    assert.match(await page.locator('#keyboardHint').innerText(), /Enter to comment/);
    const start = await cursor.boundingBox();
    await keys.press('ArrowRight');
    await keys.press('Shift+ArrowDown');
    await keys.press('Control+ArrowLeft');
    const moved = await cursor.boundingBox();
    assert.equal(moved.x, start.x + 7);
    assert.equal(moved.y, start.y + 48);
    await page.locator('.placement-outline').waitFor();
    await keys.press('Enter');
    assert.equal(await cursor.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'newText');
    const hintId = await page.locator('#newText').getAttribute('aria-describedby');
    assert.ok(hintId, 'New comment has a shortcut description');
    const hint = page.locator('#' + hintId);
    assert.ok(await hint.isVisible());
    assert.match(await hint.innerText(), /Enter to send\s+Shift\+Enter for a new line/);
    await keys.type('Review');
    await keys.press('ArrowLeft');
    await keys.type('!');
    const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
    if (type === 'document') {
      await keys.press('End');
      await keys.press('Shift+Enter');
      await keys.type('Next');
    }
    await keys.press(type === 'document' ? 'Enter' : 'Control+Enter');
    const { thread } = await (await saved).json();
    assert.equal(thread.messages[0].text, type === 'document' ? 'Revie!w\nNext' : 'Revie!w');
    if (type === 'board') {
      assert.equal(thread.anchor.kind, 'preview');
      assert.equal(thread.anchor.childId, 'two');
    } else {
      assert.equal(thread.anchor.element, '#first');
    }
    const pin = await page.locator('.pin-layer [data-thread="1"]').boundingBox();
    assert.ok(Math.abs(pin.x + pin.width / 2 - moved.x - moved.width / 2) < 1);
    assert.ok(Math.abs(pin.y + pin.height / 2 - moved.y - moved.height / 2) < 1);
  });
}

test('keyboard scrolls to a later target, cancels, and leaves pointer placement available', { skip }, async t => {
  const page = await open(t, 'document');
  const comment = page.locator('#commentBtn');
  const doc = page.frames().find(frame => frame.parentFrame());
  await comment.press('Enter');
  await page.keyboard.press('PageDown');
  await doc.waitForFunction(() => scrollY > innerHeight / 2);
  await page.keyboard.press('Enter');
  await page.locator('#newLocation').filter({ hasText: '#second' }).waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await page.locator('#keyboardCursor').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'commentBtn');
  assert.equal(await comment.getAttribute('aria-pressed'), 'false');
  assert.ok(!await page.locator('#keyboardCursor').isVisible());
  await comment.click();
  assert.ok(!await page.locator('#keyboardHint').isVisible());
  await waitForOverlayPaint(page);
  await page.locator('.frame-overlay').click();
  await page.locator('#newText').waitFor();
});

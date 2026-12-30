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

async function open(t, mobile) {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-drafts-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'first.html'), '<section id="target" style="height:100vh">Original</section>');
  await writeFile(join(dir, 'second.html'), '<p>Another page</p>');
  const server = await startServer(dir, { hosts: ['127.0.0.1'], control: 'drafts' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage(mobile ? { viewport: { width: 375, height: 700 }, hasTouch: true, isMobile: true } : {});
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port + '/?page=first');
  await page.frameLocator('iframe').locator('#target').waitFor();
  return page;
}

for (const mobile of [true, false]) {
  test('new drafts retain text and pin across Comment, close and navigation on ' + (mobile ? 'mobile' : 'desktop'), { skip }, async t => {
    const page = await open(t, mobile);
    const press = node => mobile ? node.tap() : node.click();
    const comment = page.locator('#commentBtn');
    const editor = page.locator('#newText');
    const code = editor.locator('p code');
    const item = editor.locator('ul li');
    const pin = page.locator('.pending-pin');
    const text = '  Keep `this`\n- line  ';
    const unloadBlocked = () => page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));
    await press(comment);
    await waitForOverlayPaint(page);
    await page.locator('.frame-overlay').click({ position: { x: 110, y: 210 } });
    await page.locator('#newLocation').filter({ hasText: '#target' }).waitFor();
    const plain = 'Plain text and an unmatched ` marker';
    await editor.fill(plain);
    assert.equal(await editor.innerText(), plain);
    await editor.fill(text);
    assert.equal(await code.innerText(), 'this');
    assert.equal(await item.innerText(), 'line  ');
    assert.ok(await editor.evaluate(node => node.matches(':focus')));
    const location = await pin.boundingBox();
    await press(comment);
    assert.equal(await editor.evaluate(node => node.value), text);
    assert.deepEqual(await pin.boundingBox(), location);
    await press(page.getByRole('button', { name: 'Close comment', exact: true }));
    await editor.waitFor({ state: 'hidden' });
    assert.ok(await unloadBlocked());
    await press(page.locator(mobile ? '#home' : '#backBtn'));
    await page.locator('.board-view').waitFor();
    await page.waitForFunction(() => !document.activeViewTransition);
    assert.equal(await comment.getAttribute('aria-label'), 'Place a comment');
    await page.goBack();
    await page.locator('.document-view').waitFor();
    await page.waitForFunction(() => !document.activeViewTransition);
    await press(page.getByRole('button', { name: 'Resume comment draft' }));
    assert.equal(await editor.evaluate(node => node.value), text);
    await code.waitFor();
    await item.waitFor();
    assert.deepEqual(await pin.boundingBox(), location);
    await page.keyboard.type('more');
    assert.equal(await editor.evaluate(node => node.value), text + 'more');
    await editor.fill(text);
    await editor.press('Escape');
    await editor.waitFor({ state: 'hidden' });
    await comment.press('Enter');
    assert.equal(await editor.evaluate(node => node.value), text);
    if (mobile) {
      await page.getByRole('button', { name: 'Discard' }).tap();
      await editor.waitFor({ state: 'hidden' });
    } else {
      const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
      await editor.press('Control+Enter');
      const { thread } = await (await saved).json();
      assert.equal(thread.anchor.element, '#target');
      assert.equal(thread.messages[0].text, text.trim());
      const reply = page.getByRole('textbox', { name: 'Reply to thread 1' });
      await reply.waitFor();
      assert.ok(await reply.evaluate(node => node.matches(':focus')));
      await page.keyboard.type('Next thought');
      assert.equal(await reply.evaluate(node => node.value), 'Next thought');
    }
    assert.ok(!await unloadBlocked());
    await press(comment);
    assert.equal(await comment.getAttribute('aria-pressed'), 'true');
  });
}

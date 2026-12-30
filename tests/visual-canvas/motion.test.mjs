import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { waitForOverlayPaint } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('panels and menus fade both ways without blocking input and respect reduced motion', { skip, timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'visual-canvas-motion-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../../plugins/visual-canvas/skills/visual-canvas/examples/demo/', import.meta.url), root, { recursive: true });
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'motion' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);

  async function toggle(trigger, target, opening, skipFade) {
    const result = await page.evaluate(async ({ trigger, target, opening }) => {
      const node = document.querySelector(target);
      await Promise.all(node.getAnimations().map(a => a.finished));
      const control = document.querySelector(trigger);
      control.focus();
      control.click();
      const animations = node.getAnimations();
      const fade = animations.find(a => a.transitionProperty === 'opacity');
      const input = node.querySelector('button');
      if (!opening) input.focus();
      const blocked = opening || !node.contains(document.activeElement);
      const width = document.querySelector('#canvas').clientWidth;
      await Promise.allSettled(animations.map(a => a.finished));
      return { fade: !!fade, blocked, width, visible: node.checkVisibility() };
    }, { trigger, target, opening });
    assert.equal(result.fade, !skipFade, target + (opening ? ' entry' : ' exit'));
    assert.ok(result.blocked, target + ' releases focus immediately');
    assert.equal(result.visible, opening);
    return result.width;
  }

  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto('http://127.0.0.1:' + server.port + '/?page=lake-walk');
    await page.locator('.document-view iframe').waitFor();
    assert.equal(await toggle('#threadsBtn', '#panel', false, reduced), 1200);
    assert.ok(await toggle('#threadsBtn', '#panel', true, reduced) < 1200);
    await toggle('#boardBtn', '#board', true, reduced);
    await toggle('#boardBtn', '#board', false, reduced);
    await page.locator('#commentBtn').click();
    await toggle('.frame-overlay', '#floating', true, reduced);
    await toggle('#cancelNew', '#floating', false, reduced);
    await page.locator('#commentBtn').click();
    await waitForOverlayPaint(page);
    await page.mouse.click(reduced ? 500 : 300, 220);
    await page.locator('#newText').fill('Feedback');
    await page.locator('.send').click();
    await page.locator('.conversation').waitFor();
    await toggle('.thread-menu .more', '.comment-menu', true, reduced);
    await toggle('.thread-menu .more', '.comment-menu', false, reduced);
    await toggle('[aria-label="Close conversation"]', '#floating', false, reduced);
    await toggle('.pin', '#floating', true, reduced);
    const reply = reduced ? 'Another thought' : 'One more thought';
    const reopened = await page.evaluate(async text => {
      const floating = document.querySelector('#floating');
      const closed = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
      floating.querySelector('[aria-label="Close conversation"]').click();
      const exit = floating.getAnimations();
      const settled = Promise.allSettled(exit.map(a => a.finished));
      document.querySelector('.pin').click();
      const editor = floating.querySelector('.reply');
      editor.value = text;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      await closed;
      await settled;
      await Promise.allSettled(floating.getAnimations().map(a => a.finished));
      return {
        fading: exit.some(a => a.transitionProperty === 'opacity'),
        text: floating.querySelector('.reply')?.value,
      };
    }, reply);
    assert.deepEqual(reopened, { fading: !reduced, text: reply });
    await page.locator('.send').click();
    await page.locator('.timeline').getByText(reply).waitFor();
    assert.equal(await page.locator('#floating').evaluate(node => node.getAnimations().length), 0);
    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator('#panel').waitFor({ state: 'hidden' });
    assert.equal(await toggle('#threadsBtn', '#panel', true, reduced), 390);
    // The drawer must disappear immediately when the conversation returns.
    assert.equal(await toggle('#close', '#panel', false, true), 390);
    await page.locator('[aria-label="Close conversation"]').click();
    await page.locator('#floating').waitFor({ state: 'hidden' });
    assert.equal(await toggle('#threadsBtn', '#panel', true, reduced), 390);
    assert.equal(await toggle('#close', '#panel', false, reduced), 390);
  }
});

import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { clickAt, waitForOverlayPaint } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';
const next = { x: 120, y: 90, width: 160, height: 100, to: 'details', label: 'See details' };
const skipAhead = { x: 420, y: 250, width: 160, height: 100, to: 'finish', label: 'Skip to finish' };

async function viewer(t, { board = false, mobile = false, reducedMotion = 'reduce', hotspots = [next, skipAhead] } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'visual-canvas-walkthrough-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const manifest = { title: 'Walkthrough', board, pages: [
    { id: 'intro', title: 'Introduction', type: 'canvas', file: 'intro.html', width: 800, height: 500, hotspots },
    { id: 'details', title: 'Details', type: 'canvas', file: 'details.html' },
    { id: 'finish', title: 'Finish', type: 'canvas', file: 'finish.html' },
    { id: 'notes', title: 'Notes', type: 'document', file: 'notes.html' },
  ] };
  const save = () => writeFile(join(root, 'canvas.json'), JSON.stringify(manifest));
  await save();
  for (const { title, file } of manifest.pages) {
    await writeFile(join(root, file), `<!doctype html><h1>${title}</h1>
      <button style="position:absolute;left:25px;top:125px;width:80px;height:40px"
        onclick="this.textContent='Changed'">Change</button>`);
  }
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'walkthrough' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 700 } : { width: 1200, height: 800 },
    isMobile: mobile, hasTouch: mobile, reducedMotion,
  });
  page.setDefaultTimeout(5000);
  const origin = 'http://127.0.0.1:' + server.port;
  await page.goto(origin);
  const screen = name => page.getByRole('main', { name, exact: true });
  const frame = page.locator('.frame-wrapper iframe');
  const action = () => frame.contentFrame().getByRole('button', { name: 'Change', exact: true });
  if (!board) await action().waitFor();
  const hotspot = label => page.getByRole('button', { name: label, exact: true });
  return { page, manifest, save, origin, screen, frame, action, hotspot };
}

async function targetPoint(frame, x, y) {
  const box = await frame.boundingBox();
  return [box.x + box.width * x / 800, box.y + box.height * y / 500];
}

async function tabToHotspot(page, screen, target) {
  await screen('Introduction').focus();
  for (let tab = 0; tab < 8; tab++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate(button => button.matches(':focus-visible'))) return;
  }
  assert.fail('Tab did not reach the hotspot');
}

test('Tab shows focus even when zoom clips every edge of a hotspot', { skip }, async t => {
  const { page, screen, hotspot } = await viewer(t, {
    hotspots: [{ ...next, x: 0, y: 0, width: 800, height: 500 }],
  });
  const zoom = page.getByRole('textbox', { name: 'Zoom level' });
  await zoom.fill('400%');
  await zoom.press('Enter');
  const details = hotspot('See details');
  const box = await details.boundingBox();
  const view = await screen('Introduction').boundingBox();
  assert.ok(box.x < view.x && box.y < view.y &&
    box.x + box.width > view.x + view.width && box.y + box.height > view.y + view.height);
  const clip = { x: view.x + 10, y: view.y + 10, width: view.width - 20, height: view.height - 100 };
  const before = await page.screenshot({ clip });
  await tabToHotspot(page, screen, details);
  assert.ok(!before.equals(await page.screenshot({ clip })), 'Keyboard focus should be visible on the canvas');
  await page.keyboard.press('Enter');
  await screen('Details').waitFor();
});

test('walkthrough clicks and keyboard actions use animated page navigation and browser history', { skip }, async t => {
  const { page, screen, frame, action, hotspot } = await viewer(t, { reducedMotion: 'no-preference' });
  const details = hotspot('See details');
  await details.hover();
  assert.equal(await details.evaluate(button => getComputedStyle(button).cursor), 'pointer');
  assert.equal(await details.evaluate(button => getComputedStyle(button).backgroundColor), 'rgba(0, 0, 0, 0)');
  await clickAt(page, action());
  await frame.contentFrame().getByRole('button', { name: 'Changed', exact: true }).waitFor();
  const zoom = page.getByRole('textbox', { name: 'Zoom level' });
  await zoom.fill('400%');
  await zoom.press('Enter');
  assert.ok((await targetPoint(frame, 200, 140))[0] < 0);
  await tabToHotspot(page, screen, details);
  assert.equal(await details.evaluate(button => getComputedStyle(button).outlineStyle), 'solid');
  const [centerX, centerY] = await targetPoint(frame, 200, 140);
  const viewport = await screen('Introduction').boundingBox();
  assert.ok(centerX > viewport.x && centerX < viewport.x + viewport.width &&
    centerY > viewport.y && centerY < viewport.y + viewport.height);
  await page.keyboard.press('Space');
  await screen('Details').waitFor();
  await page.waitForFunction(() => document.getAnimations().some(animation =>
    animation.id === 'navigation' && animation.effect.getKeyframes()[0].transform === 'translateX(100%)'));
  assert.equal(new URL(page.url()).searchParams.get('page'), 'details');
  await page.waitForFunction(() => !document.activeViewTransition);
  await page.goBack();
  await screen('Introduction').waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);
  await page.goForward();
  await screen('Details').waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);
  await page.goBack();
  await screen('Introduction').waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.click(...await targetPoint(frame, 500, 300));
  await screen('Finish').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('page'), 'finish');
  assert.ok(await page.evaluate(() => !document.activeViewTransition && !document.getAnimations().some(a => a.id === 'navigation')));
});

test('hotspots follow canvas geometry and leave comment placement and pins accessible', { skip }, async t => {
  const { page, screen, frame, hotspot } = await viewer(t);
  const details = hotspot('See details');
  await details.waitFor();
  async function checkGeometry() {
    for (const [label, x, y, width, height] of [
      ['See details', 120, 90, 160, 100], ['Skip to finish', 420, 250, 160, 100],
    ]) {
      const [left, top] = await targetPoint(frame, x, y);
      const [right, bottom] = await targetPoint(frame, x + width, y + height);
      const box = await hotspot(label).boundingBox();
      assert.ok(Math.abs(box.x - left) < 1 && Math.abs(box.y - top) < 1);
      assert.ok(Math.abs(box.width - (right - left)) < 1 && Math.abs(box.height - (bottom - top)) < 1);
    }
  }
  await checkGeometry();
  const beforeResize = (await frame.boundingBox()).width;
  await page.setViewportSize({ width: 680, height: 650 });
  await page.waitForFunction(width => document.querySelector('.frame-wrapper iframe').getBoundingClientRect().width < width, beforeResize);
  await checkGeometry();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await checkGeometry();
  await screen('Introduction').focus();
  const [x, y] = await targetPoint(frame, 200, 140);
  const beforePan = await frame.boundingBox();
  await page.keyboard.down('Space');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 45, y + 30, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  assert.ok(Math.abs((await frame.boundingBox()).x - beforePan.x - 45) < 1);
  assert.ok(await screen('Introduction').isVisible());
  await checkGeometry();

  const point = await targetPoint(frame, 200, 140);
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await waitForOverlayPaint(page);
  await page.mouse.click(...point);
  await page.locator('#newText').fill('Check this step');
  await page.getByRole('button', { name: 'Add comment' }).click();
  const comment = page.locator('#floating').getByText('Check this step');
  await comment.waitFor();
  await page.getByRole('button', { name: 'Close conversation' }).click();
  await page.mouse.click(...point);
  await comment.waitFor();
  assert.ok(await screen('Introduction').isVisible());
  await page.mouse.click(...await targetPoint(frame, 140, 100));
  await screen('Details').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('page'), 'details');
});

test('touch can tap hotspots in pan mode while pans and pinches stay on the canvas', { skip }, async t => {
  const { page, screen, frame, hotspot } = await viewer(t, { mobile: true });
  await hotspot('See details').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Interact with canvas content' }).getAttribute('aria-pressed'), 'false');
  await page.touchscreen.tap(...await targetPoint(frame, 200, 140));
  await screen('Details').waitFor();
  await page.goBack();
  await screen('Introduction').waitFor();
  await waitForOverlayPaint(page);
  const touch = await page.context().newCDPSession(page);
  const gesture = (type, ...points) => touch.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ id, x, y })),
  });
  const fitted = await frame.boundingBox();
  const [x, y] = await targetPoint(frame, 200, 140);
  await gesture('touchStart', [x, y]);
  await gesture('touchMove', [x + 30, y + 20]);
  await gesture('touchEnd');
  const panned = await frame.boundingBox();
  assert.ok(Math.abs(panned.x - fitted.x - 30) < 1);
  assert.ok(Math.abs(panned.y - fitted.y - 20) < 1);
  assert.ok(await screen('Introduction').isVisible());
  const [px, py] = await targetPoint(frame, 200, 140);
  await gesture('touchStart', [px - 16, py], [px + 16, py]);
  await gesture('touchMove', [px - 24, py], [px + 24, py]);
  await gesture('touchEnd');
  assert.ok((await frame.boundingBox()).width > panned.width * 1.4);
  await waitForOverlayPaint(page);
  assert.ok(await screen('Introduction').isVisible());
  const point = await targetPoint(frame, 200, 140);
  assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('aria-label'), point), 'See details');
});

test('live reload moves, relabels, and retargets hotspots on the open canvas', { skip }, async t => {
  const { page, manifest, save, screen, frame, hotspot } = await viewer(t);
  await hotspot('See details').waitFor();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoomed = await frame.boundingBox();
  await frame.contentFrame().getByRole('button', { name: 'Change', exact: true }).waitFor();
  await clickAt(page, frame.contentFrame().getByRole('button', { name: 'Change', exact: true }));
  manifest.pages[0].hotspots = [{ ...next, x: 320, to: 'finish', label: 'Complete walkthrough' }];
  await save();
  await hotspot('Complete walkthrough').waitFor();
  assert.equal(await hotspot('See details').count(), 0);
  assert.equal(await hotspot('Skip to finish').count(), 0);
  assert.deepEqual(await frame.boundingBox(), zoomed);
  await frame.contentFrame().getByRole('button', { name: 'Changed', exact: true }).waitFor();
  await page.mouse.click(...await targetPoint(frame, 200, 140));
  assert.ok(await screen('Introduction').isVisible());
  await page.mouse.click(...await targetPoint(frame, 400, 140));
  await screen('Finish').waitFor();
});

test('the board and pages without hotspots keep their ordinary controls', { skip }, async t => {
  const { page, screen, frame, origin, hotspot, action } = await viewer(t, { board: true });
  await screen('Walkthrough').waitFor();
  assert.equal(await hotspot('See details').count(), 0);
  const preview = page.locator('[data-preview="intro"]');
  await clickAt(page, preview);
  await screen('Introduction').waitFor();
  await hotspot('See details').waitFor();
  await page.goto(origin + '/?page=details');
  await action().waitFor();
  assert.equal(await hotspot('See details').count(), 0);
  await clickAt(page, action());
  await frame.contentFrame().getByRole('button', { name: 'Changed', exact: true }).waitFor();
  await page.goto(origin + '/?page=notes');
  await action().waitFor();
  assert.equal(await hotspot('See details').count(), 0);
  await clickAt(page, action());
  await frame.contentFrame().getByRole('button', { name: 'Changed', exact: true }).waitFor();
});

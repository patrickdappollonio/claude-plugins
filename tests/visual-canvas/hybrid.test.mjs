import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { canvasInputMode } from '../../plugins/visual-canvas/skills/visual-canvas/web/canvas-view.js';
import { boxOf, clickAt, waitForOverlayPaint } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function viewer(t, touch = false) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-hybrid-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'canvas.json'), JSON.stringify({
    title: 'Review',
    board: false,
    pages: [{ id: 'controls', title: 'Controls', type: 'canvas', width: 800, height: 600, file: 'controls.html' }],
  }));
  await writeFile(join(root, 'controls.html'), `<!doctype html>
    <button style="margin:140px 0 0 90px;width:180px;height:100px" onclick="this.textContent=this.textContent==='Off'?'On':'Off'">Off</button>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'hybrid' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: touch ? 390 : 1280, height: 800 },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  const target = page.frameLocator('iframe').getByRole('button');
  await target.waitFor();
  return { page, target };
}

const toggle = (page, name) => page.getByRole('button', { name, exact: true });
const hint = page => page.locator('.canvas-hint').textContent();

test('a mouse-only reviewer can click a fixed canvas button on open', { skip }, async t => {
  const { page, target } = await viewer(t);
  assert.equal(await toggle(page, 'Interact with canvas content').isVisible(), false);
  assert.equal(await toggle(page, 'Pan canvas').isVisible(), false);
  assert.equal(await hint(page), 'Hold Space and drag');
  await clickAt(page, target);
  await target.filter({ hasText: 'On' }).waitFor();
});

test('a touch-first reviewer starts with pan and pinch and can switch to Interact', { skip }, async t => {
  const { page, target } = await viewer(t, true);
  const interact = toggle(page, 'Interact with canvas content');
  assert.equal(await interact.textContent(), 'Interact');
  assert.equal(await hint(page), 'Touch to pan or pinch');

  const tapTarget = async () => {
    const { x, y, width, height } = await boxOf(target);
    await page.touchscreen.tap(x + width / 2, y + height / 2);
  };
  await waitForOverlayPaint(page);
  await tapTarget();
  assert.equal(await target.textContent(), 'Off');

  const session = await page.context().newCDPSession(page);
  const gesture = (type, ...points) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
  });
  const panCanvas = async () => {
    const initial = await boxOf(target);
    await gesture('touchStart', [150, 360]);
    await gesture('touchMove', [170, 380]);
    await gesture('touchEnd');
    const moved = await boxOf(target);
    assert.ok(Math.abs(moved.x - initial.x - 20) < 1);
    assert.ok(Math.abs(moved.y - initial.y - 20) < 1);
    return moved;
  };

  const moved = await panCanvas();
  await gesture('touchStart', [140, 360], [220, 360]);
  await gesture('touchMove', [120, 360], [240, 360]);
  await gesture('touchEnd');
  assert.ok((await boxOf(target)).width > moved.width);

  await toggle(page, 'Fit').tap();
  await interact.tap();
  const pan = toggle(page, 'Pan canvas');
  assert.equal(await pan.textContent(), 'Pan');
  assert.equal(await hint(page), 'Tap to interact');
  await tapTarget();
  await target.filter({ hasText: 'On' }).waitFor();
  await pan.tap();
  assert.equal(await interact.textContent(), 'Interact');
  assert.equal(await hint(page), 'Touch to pan or pinch');
  await waitForOverlayPaint(page);
  await panCanvas();
  assert.equal(await target.textContent(), 'On');
});

test('mouse-first touch support starts in Interact and lets the reviewer switch to Pan and back', () => {
  const pointers = { coarse: true, fine: true };
  assert.deepEqual(canvasInputMode(pointers), {
    touchNavigation: false,
    hint: 'Hold Space and drag',
  });
  assert.deepEqual(canvasInputMode({ ...pointers, interacting: false }), {
    touchNavigation: true,
    hint: 'Touch to pan or pinch',
  });
  assert.deepEqual(canvasInputMode({ ...pointers, interacting: true }), {
    touchNavigation: false,
    hint: 'Hold Space and drag',
  });
});

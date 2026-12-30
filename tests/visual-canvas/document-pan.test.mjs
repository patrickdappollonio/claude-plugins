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

async function viewer(t) {
  const root = await mkdtemp(join(tmpdir(), 'document-pan-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pages = [{ id: 'notes', title: 'Notes', type: 'document', file: 'notes.html' }];
  await writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Review', pages, board: false }));
  await writeFile(join(root, 'notes.html'), `<!doctype html>
    <input><button onclick="this.textContent+='!'">Save</button>
    <main style="width:2200px;height:2400px" onclick="this.textContent+='!'">Notes</main>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'pan' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  const notes = page.frameLocator('iframe').locator('main');
  await notes.waitFor();
  const frame = page.frames().find(frame => frame.parentFrame());

  // Synchronize with Chrome's hit testing after the overlay changes.
  async function moveTo(target) {
    await target.hover();
    await page.mouse.move(450, 350);
  }

  async function drag(button, dx, dy, x, y) {
    const viewport = await page.locator('iframe').boundingBox();
    const overlay = page.locator('.frame-overlay');
    const surface = await overlay.isVisible() ? overlay : page.locator('iframe');
    if (button === 'left') await page.keyboard.down('Space');
    await moveTo(button === 'left' ? overlay : surface);
    await page.mouse.down({ button });
    const expected = await frame.evaluate(([x, y]) => {
      const root = document.scrollingElement;
      return [
        Math.max(0, Math.min(root.scrollWidth - root.clientWidth, scrollX + Math.round(x))),
        Math.max(0, Math.min(root.scrollHeight - root.clientHeight, scrollY + Math.round(y))),
      ];
    }, [x, y]);
    await page.mouse.move(450 + dx, 350 + dy, { steps: 4 });
    await page.mouse.up({ button });
    if (button === 'left') await page.keyboard.up('Space');
    await moveTo(surface);
    await frame.waitForFunction(([x, y]) =>
      Math.abs(scrollX - x) <= 1 && Math.abs(scrollY - y) <= 1, expected);
    assert.deepEqual(await page.locator('iframe').boundingBox(), viewport);
  }
  return { page, frame, notes, drag };
}

test('document scroll gestures contain horizontal overscroll and preserve browser navigation', { skip }, async t => {
  const { page, frame, notes } = await viewer(t);
  const documentURL = page.url();
  await page.evaluate(() => history.pushState(history.state, '', '#reading'));
  await page.getByRole('button', { name: 'Zoom in' }).click();
  assert.equal(await page.getByLabel('Zoom level').inputValue(), '120%');
  await page.locator('iframe').hover();
  const client = await page.context().newCDPSession(page);
  const scroll = (xDistance, yDistance) => client.send('Input.synthesizeScrollGesture', {
    x: 450, y: 350, xDistance, yDistance, gestureSourceType: 'mouse',
  });
  await scroll(-160, 0);
  await frame.waitForFunction(() => scrollX > 0);
  await scroll(0, -160);
  await frame.waitForFunction(() => scrollY > 0);

  // Give Chromium an ancestor it can scroll if the iframe lets the gesture through.
  await page.evaluate(() => {
    const overflow = document.createElement('div');
    overflow.style.cssText = 'position:absolute; width:200vw; height:200vh; pointer-events:none';
    document.body.append(overflow);
  });
  await frame.evaluate(() => scrollTo(document.documentElement.scrollWidth, document.documentElement.scrollHeight));
  await scroll(-160, 0);
  const hostScroll = () => page.evaluate(() => [scrollX, scrollY]);
  assert.deepEqual(await hostScroll(), [0, 0]);
  await notes.evaluate(node => node.style.width = 'auto');
  await scroll(-160, 0);
  assert.deepEqual(await hostScroll(), [0, 0]);
  await scroll(0, -160);
  await page.waitForFunction(() => scrollY > 0);
  assert.equal(page.url(), documentURL + '#reading');
  await page.goBack();
  assert.equal(page.url(), documentURL);
  await page.goForward();
  assert.equal(page.url(), documentURL + '#reading');
});

for (const button of ['middle', 'left']) {
  const gesture = button === 'middle' ? 'Middle' : 'Space';
  test(gesture + ' drag follows document overflow at any zoom', { skip }, async t => {
    const { page, frame, notes, drag } = await viewer(t);
    for (const [control, level, scale] of [
      [null, '100%', 1],
      ['Zoom out', '83%', 1 / 1.2],
      ['Reset', '100%', 1],
      ['Zoom in', '120%', 1.2],
    ]) {
      if (control) await page.getByRole('button', { name: control, exact: true }).click();
      assert.equal(await page.getByLabel('Zoom level').inputValue(), level);
      await drag(button, -120, -96, 120 / scale, 96 / scale);
      await drag(button, 180, 180, -180 / scale, -180 / scale);
    }

    await notes.evaluate(node => node.style.width = 'auto');
    assert.equal(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await drag(button, -120, -96, 0, 80);
    const beforeWheel = await frame.evaluate(() => scrollY);
    await page.mouse.wheel(0, 120);
    await frame.waitForFunction(before => scrollY > before, beforeWheel);
    await notes.evaluate(node => node.style.height = 'auto');
    await drag(button, -120, -96, 0, 0);

    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await notes.evaluate(node => {
      node.style.whiteSpace = 'nowrap';
      node.textContent = 'Long inline notes '.repeat(30);
    });
    await drag(button, -120, -96, 120, 0);
    await drag(button, 180, 180, -180, -180);
  });
}

test('Space drag from the focused document preserves typing, button activation and normal clicks', { skip }, async t => {
  const { page, frame, notes, drag } = await viewer(t);
  await frame.locator('input').press('Space');
  assert.equal(await frame.locator('input').inputValue(), ' ');
  await frame.locator('button').press('Space');
  assert.equal(await frame.locator('button').textContent(), 'Save!');
  await page.locator('iframe').hover();
  await page.mouse.click(450, 350);
  await notes.filter({ hasText: 'Notes!' }).waitFor();
  assert.equal(await notes.textContent(), 'Notes!');
  assert.ok(await page.locator('iframe').evaluate(node => document.activeElement === node));
  await drag('left', -120, -96, 120, 96);
  await page.mouse.click(450, 350);
  await notes.filter({ hasText: 'Notes!!' }).waitFor();
  assert.equal(await notes.textContent(), 'Notes!!');
  assert.deepEqual(await frame.evaluate(() => [scrollX, scrollY]), [120, 96]);
});

test('host Space and middle drags in comment mode leave the next click free to place a pin', { skip }, async t => {
  const { page, drag } = await viewer(t);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.locator('#commentBtn').click();
  await waitForOverlayPaint(page);
  await page.locator('#canvas').focus();
  await drag('left', -120, -96, 100, 80);
  await drag('middle', -120, -96, 100, 80);
  assert.equal(await page.locator('#newText').isVisible(), false);
  await page.mouse.click(450, 350);
  await page.locator('#newText').waitFor();
  const pin = await page.locator('.pending-pin').boundingBox();
  assert.ok(Math.abs(pin.x + pin.width / 2 - 450) < 2);
  assert.ok(Math.abs(pin.y + pin.height / 2 - 350) < 2);
});

test('Space drag from the host scrolls a zoomed document outside comment mode', { skip }, async t => {
  const { page, drag, notes } = await viewer(t);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.locator('#canvas').focus();
  await drag('left', -120, -96, 100, 80);
  await page.mouse.click(450, 350);
  await notes.filter({ hasText: 'Notes!' }).waitFor();
  assert.equal(await notes.textContent(), 'Notes!');
});

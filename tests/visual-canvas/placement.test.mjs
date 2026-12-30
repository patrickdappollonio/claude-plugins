import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { boxOf, waitForOverlayPaint } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function viewer(t, board = false, mobile = true) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-placement-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'canvas.json'), JSON.stringify({
    title: 'Board', board, pages: [{ id: 'notes', type: 'document', title: 'Notes', file: 'notes.html' }],
  }));
  await writeFile(join(root, 'notes.html'), `<!doctype html><div id="panel" style="margin-top:180px;height:110px;overflow:auto">
    <p id="target" style="margin:0;height:600px">Notes on lighting, composition and color for the opening shot of the short film.</p></div>
    <button id="action" style="position:absolute;top:100px;left:0;width:100%;height:50px"
      onclick="this.textContent='Activated'">Action</button><div style="height:1400px"></div>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'placement' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 750 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1200, height: 750 } });
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  await page.getByRole('button', { name: 'Place a comment' }).click();
  if (!board) await waitForOverlayPaint(page);
  return page;
}

test('a focused draft stays editable when the visual viewport shrinks above its pin', { skip }, async (t) => {
  const page = await viewer(t);
  await page.touchscreen.tap(170, 600);
  const editor = page.locator('#newText');
  await editor.fill('Draft');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.6 });
  await page.waitForFunction(() => visualViewport.height < 500);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  assert.equal(await editor.isVisible(), true);
  await page.keyboard.type(' text');
  assert.equal(await editor.evaluate(node => node.value), 'Draft text');
  const send = page.locator('#newform .send');
  assert.ok(await send.evaluate(el => el.getBoundingClientRect().bottom <= visualViewport.offsetTop + visualViewport.height));
  await send.tap();
  await page.locator('#floating').getByText('Draft text', { exact: true }).waitFor({ state: 'attached' });
});

test('preview pins stay on the same content across the mobile breakpoint', { skip }, async (t) => {
  const page = await viewer(t, true);
  const panel = page.frameLocator('iframe').locator('#panel');
  const width = (await page.locator('iframe').boundingBox()).width;
  const before = await boxOf(panel);
  const tapX = 170;
  const fractionX = (tapX - before.x) / before.width;
  await page.touchscreen.tap(tapX, before.y + before.height / 2);
  await page.locator('#newText').fill('Panel');
  await page.locator('#newform .send').tap();
  const pin = page.locator('.pin-layer [data-thread]');
  await pin.waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 920, height: 800 });
  await page.waitForFunction(width => document.querySelector('iframe').getBoundingClientRect().width !== width,
    width);
  const after = await boxOf(panel);
  const box = await pin.boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - after.x - fractionX * after.width) < 2);
  assert.ok(Math.abs(box.y + box.height / 2 - after.y - after.height / 2) < 2);
});

test('a clipped pin disappears until selecting its thread reveals the marked part of a tall element', { skip }, async (t) => {
  const page = await viewer(t);
  const panel = page.frameLocator('iframe').locator('#panel');
  const bounds = await panel.boundingBox();
  await page.touchscreen.tap(170, bounds.y + 30);
  await page.locator('#newLocation').filter({ hasText: /HTML.*#target\b/ }).waitFor();
  await page.locator('#newText').fill('Nested scroll');
  await page.locator('#newform .send').tap();
  const pin = page.locator('.pin-layer [data-thread]');
  await pin.waitFor();
  await page.keyboard.press('Escape');
  await panel.evaluate(el => { el.scrollTop = 120; });
  await pin.waitFor({ state: 'hidden' });
  await page.locator('#threadsBtn').tap();
  await page.locator('.threadhead').tap();
  await pin.waitFor();
  const box = await pin.boundingBox();
  await page.getByRole('button', { name: 'Thread details' }).tap();
  const details = page.locator('#threadDetails');
  await details.getByText('#target', { exact: true }).waitFor();
  assert.match(await details.innerText(), /opening shot of the short film\./);
  assert.ok(box.y >= bounds.y && box.y + box.height <= bounds.y + bounds.height);
});

for (const mobile of [false, true]) {
  test(`placement scrolls nested content and the page by ${mobile ? 'touch' : 'wheel'} without activating controls`, { skip }, async (t) => {
    const page = await viewer(t, false, mobile);
    const frame = await page.waitForSelector('iframe');
    const doc = await frame.contentFrame();
    const bounds = await page.locator('iframe').boundingBox();
    const x = Math.round(bounds.x + bounds.width / 2);
    const session = await page.context().newCDPSession(page);
    async function scroll(y, dy) {
      if (!mobile) {
        await page.mouse.move(x, y);
        await page.mouse.wheel(0, dy);
        return;
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - dy }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }

    await scroll(bounds.y + 260, 60);
    await doc.waitForFunction(() => document.querySelector('#panel').scrollTop > 0);
    assert.equal(await doc.evaluate(() => scrollY), 0);
    await scroll(bounds.y + 500, 100);
    await doc.waitForFunction(() => scrollY > 0);
    if (!mobile) {
      await page.mouse.down();
      await page.mouse.move(x + 60, bounds.y + 500);
      await page.mouse.up();
    }
    await page.getByRole('button', { name: 'Cancel placing comment' }).waitFor();
    const action = doc.locator('#action');
    const y = bounds.y + 22;
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.locator('#newLocation').filter({ hasText: '#action' }).waitFor();
    assert.equal(await action.innerText(), 'Action');
    await page.locator('#newText').fill('Action feedback');
    await page.locator('#newform .send').click();
    const pin = page.locator('.pin-layer [data-thread]');
    await pin.waitFor();
    const box = await pin.boundingBox();
    assert.ok(Math.abs(box.y + box.height / 2 - y) < 2);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await waitForOverlayPaint(page);
    await scroll(bounds.y + 450, -80);
    await page.waitForFunction(y => Math.abs(document.querySelector('.pin').getBoundingClientRect().top - y) < 2, box.y + 80);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await page.getByRole('button', { name: 'Cancel placing comment' }).click();
    await page.getByRole('button', { name: 'Place a comment' }).click();
  });
}

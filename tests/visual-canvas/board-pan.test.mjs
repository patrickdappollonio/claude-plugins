import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function openBoard(t, height = 550) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-board-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp('plugins/visual-canvas/skills/visual-canvas/examples/demo', root, { recursive: true });
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'board' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  // Exercise native scrollbar gutters, including when a drag first creates overflow.
  const browser = await chromium.launch({ executablePath, ignoreDefaultArgs: ['--hide-scrollbars'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1100, height } });
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  const card = page.locator('.board-card button').first();
  await card.waitFor();
  return page;
}

test('the board scrolls below the toolbar and beside Threads without scrolling the window', { skip }, async t => {
  const page = await openBoard(t);
  const board = page.locator('#canvas');
  const panel = page.locator('#panel');
  await panel.waitFor();
  const sidebar = await panel.boundingBox();
  const toolbar = await page.locator('.top').boundingBox();
  const bounds = await board.boundingBox();
  assert.equal(bounds.y, toolbar.y + toolbar.height);
  assert.equal(bounds.x + bounds.width, sidebar.x);
  assert.equal(bounds.y + bounds.height, page.viewportSize().height);
  await page.mouse.move(160, 300);
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(() => document.querySelector('#canvas').scrollTop > 0);
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight === document.scrollingElement.clientHeight));
  assert.deepEqual(await panel.boundingBox(), sidebar);
  assert.deepEqual(await page.locator('.top').boundingBox(), toolbar);
  await page.locator('#close').click();
  await panel.waitFor({ state: 'hidden' });
  assert.equal((await board.boundingBox()).width, page.viewportSize().width);
});

test('Space-drag scrolls the board without opening cards or placing comments', { skip }, async (t) => {
  const page = await openBoard(t);
  const card = page.locator('.board-card button').first();
  const cursor = () => card.evaluate(el => getComputedStyle(el).cursor);
  const scroll = () => page.locator('#canvas').evaluate(board => board.scrollTop);
  const { keyboard, mouse } = page;

  await mouse.move(150, 340);
  await keyboard.down('Space');
  assert.equal(await cursor(), 'grab');
  await mouse.down();
  assert.equal(await cursor(), 'grabbing');
  await mouse.move(150, 240);
  assert.equal(await scroll(), 100);
  await mouse.up();
  assert.equal(await cursor(), 'grab');
  await keyboard.up('Space');
  assert.equal(await cursor(), 'pointer');

  await mouse.click(150, 240);
  await page.locator('#backBtn').click();
  assert.ok(await card.evaluate(el => el === document.activeElement));
  await keyboard.press('Space');
  await page.locator('#backBtn').click();
  await page.locator('.board-view').waitFor();
  await keyboard.down('Space');
  await mouse.move(150, 340);
  await mouse.down();
  await mouse.move(150, 260);
  await keyboard.up('Space');
  await mouse.move(150, 220);
  await mouse.up();
  assert.equal(await scroll(), 80);
  assert.ok(await card.isVisible());

  await page.locator('#commentBtn').click();
  await keyboard.down('Space');
  await mouse.move(8, 240);
  assert.equal(await cursor(), 'grab');
  await mouse.down();
  await mouse.move(8, 350);
  await mouse.up();
  await keyboard.up('Space');
  assert.equal(await scroll(), 0);
  assert.equal(await page.locator('#newText').isVisible(), false);
  await mouse.click(150, 320);
  await keyboard.type('Two words');
  assert.equal(await page.locator('#newText').evaluate(node => node.value), 'Two words');
  await page.locator('#newform .send').click();
  const pin = page.locator('.pin-layer [data-thread]').first();
  await pin.waitFor();
  await mouse.click(8, 240);
  await page.locator('#floating').waitFor({ state: 'hidden' });
  const box = await pin.boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await mouse.move(x, y);
  await keyboard.down('Space');
  await mouse.down();
  const before = await scroll();
  await mouse.move(x, y - 50);
  await mouse.up();
  await keyboard.up('Space');
  assert.equal(await scroll(), before + 50);
  assert.equal(await page.locator('#floating').isVisible(), false);
});

for (const button of ['left', 'middle']) {
  test(`Field notes follows a full ${button === 'left' ? 'Space-drag' : 'middle-button'} circle at zoom`, { skip }, async (t) => {
    const page = await openBoard(t, button === 'middle' ? 1600 : 550);
    const { keyboard, mouse } = page;
    const card = page.locator('.board-card').first();
    const original = await card.boundingBox();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    const start = await card.boundingBox();
    assert.ok(start.width > original.width);
    await mouse.move(260, 280);
    if (button === 'left') await keyboard.down('Space');
    await mouse.down({ button });
    async function checkOffset(dx, dy) {
      await mouse.move(260 + dx, 280 + dy);
      const { x, y } = await card.boundingBox();
      assert.ok(Math.abs(x - start.x - dx) < 1, `expected x ${start.x + dx}, got ${x}`);
      assert.ok(Math.abs(y - start.y - dy) < 1, `expected y ${start.y + dy}, got ${y}`);
    }
    for (let step = 0; step <= 16; step++) {
      const angle = step * Math.PI / 8;
      await checkOffset(Math.round(140 * Math.cos(angle)), Math.round(140 * Math.sin(angle)));
    }
    await checkOffset(-245, -100);
    await checkOffset(80, 80);
    await mouse.up({ button });
    if (button === 'left') await keyboard.up('Space');
    await page.getByRole('button', { name: 'Reset' }).click();
    assert.deepEqual(await card.boundingBox(), original);
  });
}

test('board targets stay aligned after panning beyond the top left corner', { skip }, async (t) => {
  const page = await openBoard(t);
  const { mouse } = page;
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.locator('#commentBtn').click();
  await mouse.move(190, 250);
  await mouse.down({ button: 'middle' });
  await mouse.move(290, 330);
  await mouse.up({ button: 'middle' });
  await mouse.click(20, 100);
  assert.equal(await page.locator('#newText').isVisible(), false);

  for (const selector of ['.board-card h2 button', '.board-preview', '.board-stage']) {
    const bounds = await page.locator(selector).first().boundingBox();
    const x = Math.round(bounds.x + 18);
    const y = Math.round(bounds.y + 16);
    await mouse.click(x, y);
    const pin = await page.locator('.pending-pin').boundingBox();
    assert.ok(Math.abs(pin.x + pin.width / 2 - x) < 1);
    assert.ok(Math.abs(pin.y + pin.height / 2 - y) < 1);
    await page.keyboard.press('Escape');
    await page.locator('#commentBtn').click();
  }
});

test('a board that fits can pan in both axes and scroll back by wheel', { skip }, async (t) => {
  const page = await openBoard(t, 1600);
  const card = page.locator('.board-card').first();
  const start = await card.boundingBox();
  await page.mouse.move(240, 280);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(140, 180);
  await page.mouse.up({ button: 'middle' });
  const moved = await card.boundingBox();
  assert.equal(moved.x, start.x - 100);
  assert.equal(moved.y, start.y - 100);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => document.querySelector('#canvas').scrollTop === 0);
  assert.equal((await card.boundingBox()).y, start.y);
  await page.getByRole('button', { name: 'Reset' }).click();
  assert.deepEqual(await card.boundingBox(), start);
});

import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { boxOf, clickPlacement, zoomedButtonBox } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function viewer(t, type, mobile = false) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-zoom-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const notes = { id: 'notes', title: 'Notes', type: 'document', file: 'notes.html' };
  if (type === 'canvas') Object.assign(notes, { type, width: 800, height: 600 });
  await writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Review', board: type === 'board', pages: [notes] }));
  await writeFile(join(root, 'notes.html'), `<!doctype html>
    <button style="margin:140px 0 0 90px;width:180px;height:100px" onclick="this.textContent='Done'">Save</button>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'zoom' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: mobile ? 390 : 1280, height: 800 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  await target(page).waitFor();
  if (!mobile && !await page.locator('#panel').isVisible()) await page.locator('#threadsBtn').click();
  return page;
}

const target = page => page.frameLocator('iframe').locator('button');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const viewportCenter = page => page.locator('#canvas').evaluate(node => {
  const { x, y } = node.getBoundingClientRect();
  return { x: x + node.clientWidth / 2, y: y + node.clientHeight / 2 };
});
const level = async page => parseInt(await page.getByLabel('Zoom level').inputValue(), 10);

async function chrome(page) {
  return Promise.all(['.top', '#panel', '#commentBtn', '[aria-label="Zoom in"]'].map(selector =>
    page.locator(selector).boundingBox()));
}

async function checkPin(page) {
  const box = await boxOf(target(page));
  // The resized iframe reports new pin positions on a later animation frame.
  const size = await page.waitForFunction(({ x, y }) => {
    const pin = document.querySelector('.pin-layer [data-thread]')?.getBoundingClientRect();
    if (pin && Math.abs(pin.x + pin.width / 2 - x) < 2 && Math.abs(pin.y + pin.height / 2 - y) < 2) {
      return [pin.width, pin.height].map(Math.round);
    }
  }, { x: box.x + box.width * 0.7, y: box.y + box.height * 0.3 });
  return size.jsonValue();
}

for (const type of ['board', 'document', 'canvas']) {
  test(type + ' accepts typed percentages and keeps the exact scale on cancel or unchanged blur', { skip }, async t => {
    const page = await viewer(t, type);
    const input = page.getByRole('textbox', { name: 'Zoom level' });
    await input.fill('100');
    await input.press('Enter');
    assert.equal(await input.inputValue(), '100%');
    const width = async () => (await boxOf(target(page))).width;
    const initial = await width();
    await input.click();
    await page.keyboard.type('127.5%');
    await page.keyboard.press('Enter');
    const enlarged = await width();
    assert.ok(Math.abs(enlarged / initial - 1.275) < 0.001);
    await input.click();
    await page.keyboard.press('Tab');
    assert.equal(await width(), enlarged);

    await input.fill('250');
    await input.press('Escape');
    assert.equal(await width(), enlarged);
    for (const invalid of ['0', '-10', '42px', '']) {
      await input.fill(invalid);
      await input.press('Enter');
      assert.equal(await width(), enlarged);
    }
    for (const key of ['Tab', 'Enter']) {
      await input.fill('999');
      await input.press(key);
      assert.equal(await input.inputValue(), type === 'canvas' ? '400%' : '300%');
    }
    await input.fill('1');
    await input.press('Enter');
    assert.equal(await level(page), type === 'canvas' ? 5 : 50);
  });

  test(type + ' zoom scales content while the bars, controls and comment pin keep their size', { skip }, async t => {
    const page = await viewer(t, type);
    const initial = await level(page);
    if (type !== 'canvas') assert.equal(initial, 100);
    const before = await boxOf(target(page));
    const bars = await chrome(page);
    assert.ok(bars[1], 'thread panel open');
    const center = await viewportCenter(page);
    await button(page, 'Zoom in').click();
    const enlarged = await boxOf(target(page));
    assert.ok(enlarged.width > before.width && enlarged.height > before.height);
    assert.ok(Math.abs(enlarged.width / before.width - await level(page) / initial) < 0.02);
    assert.deepEqual(await chrome(page), bars);
    if (type !== 'document') {
      const ratio = enlarged.width / before.width;
      assert.ok(Math.abs(enlarged.x - center.x - (before.x - center.x) * ratio) < 2, 'zoom center x');
      assert.ok(Math.abs(enlarged.y - center.y - (before.y - center.y) * ratio) < 2, 'zoom center y');
    }

    await page.locator('#commentBtn').click();
    if (type === 'document') await clickPlacement(page, enlarged, 0.7, 0.3);
    else await page.mouse.click(enlarged.x + enlarged.width * 0.7, enlarged.y + enlarged.height * 0.3);
    await page.locator('#newText').fill('Check Save');
    await page.locator('#newform .send').click();
    await page.locator('.pin-layer [data-thread]').waitFor();
    await page.keyboard.press('Escape');
    const size = await checkPin(page);
    await button(page, 'Zoom out').click();
    assert.ok((await boxOf(target(page))).width < enlarged.width);
    await button(page, 'Zoom out').click();
    await button(page, type === 'canvas' ? 'Fit' : 'Reset').click();
    assert.equal(await level(page), initial);
    assert.ok(Math.abs((await boxOf(target(page))).width - before.width) < 1);
    assert.deepEqual(await checkPin(page), size);
  });
}

test('document zoom centers reflowing and horizontally overflowing content', { skip }, async t => {
  const page = await viewer(t, 'document');
  const save = target(page);
  const child = await (await save.elementHandle()).ownerFrame();
  await save.evaluate(node => {
    document.body.style.cssText = 'margin: 0; min-height: 1800px';
    node.style.cssText = 'display: block; width: min(90%, 700px); margin: 420px auto 0';
  });
  await child.evaluate(() => scrollTo(0, 250));
  const center = await viewportCenter(page);
  const before = await boxOf(save);
  await button(page, 'Zoom in').click();
  await child.waitForFunction(() => scrollY > 250);
  const after = await zoomedButtonBox(page, save);
  assert.ok(Math.abs(after.x + after.width / 2 - center.x) < 2, 'centered responsive content');
  assert.ok(Math.abs(after.y - center.y - (before.y - center.y) * 1.2) < 2, 'document zoom center y');

  await save.evaluate(node => {
    document.body.style.minWidth = '1600px';
    node.style.width = '100px';
  });
  await child.evaluate(() => scrollTo(360, 350));
  const panned = await boxOf(save);
  const input = page.getByRole('textbox', { name: 'Zoom level' });
  await input.fill('150');
  await input.press('Enter');
  await child.waitForFunction(() => scrollX > 360);
  const enlarged = await zoomedButtonBox(page, save);
  assert.ok(Math.abs(enlarged.x - center.x - (panned.x - center.x) * 1.25) < 2, 'document zoom center x');
  assert.ok(Math.abs(enlarged.y - center.y - (panned.y - center.y) * 1.25) < 2, 'panned document zoom center y');

  await child.evaluate(() => scrollTo(document.body.scrollWidth, document.body.scrollHeight));
  await zoomedButtonBox(page, save);
  await button(page, 'Zoom out').click();
  await zoomedButtonBox(page, save);
  const edge = await child.evaluate(() => {
    const root = document.scrollingElement;
    return {
      x: root.scrollWidth - root.clientWidth - scrollX,
      y: root.scrollHeight - root.clientHeight - scrollY,
    };
  });
  assert.ok(Math.abs(edge.x) < 1 && Math.abs(edge.y) < 1, 'zoom out at the bottom right keeps the visible center within scroll limits');
});

test('touch zoom hint clears Interact beside the thread panel', { skip }, async t => {
  const page = await viewer(t, 'canvas', true);
  await page.setViewportSize({ width: 701, height: 670 });
  await page.locator('#panel').waitFor();
  const label = await page.locator('.interact').evaluate(button => {
    const range = document.createRange();
    range.selectNodeContents(button);
    return range.getBoundingClientRect().right;
  });
  const hint = await page.locator('.canvas-hint').boundingBox();
  assert.ok(label < hint.x, `Interact ends at ${label}px and the hint starts at ${hint.x}px`);
});

test('phone reviewers can type a zoom and restore automatic fit', { skip }, async t => {
  const page = await viewer(t, 'canvas', true);
  const input = page.getByRole('textbox', { name: 'Zoom level' });
  assert.equal(await input.getAttribute('inputmode'), 'decimal');
  await input.tap();
  await page.keyboard.type('135');
  await page.keyboard.press('Enter');
  assert.equal(await level(page), 135);
  await button(page, 'Fit').tap();
  await input.tap();
  await input.blur();
  await page.setViewportSize({ width: 440, height: 800 });
  await page.waitForFunction(() => document.querySelector('.canvas-tools input').value === '50%');
});

test('phone reviewers can zoom a board, open a document, zoom and interact, then return', { skip }, async t => {
  const page = await viewer(t, 'board', true);
  const top = await page.locator('.top').boundingBox();
  const preview = await boxOf(target(page));
  await button(page, 'Zoom in').tap();
  assert.ok((await boxOf(target(page))).width > preview.width);
  await button(page, 'Notes').tap();
  await button(page, 'Switch page').waitFor();
  assert.equal(await level(page), 100);
  const document = await boxOf(target(page));
  await button(page, 'Zoom in').tap();
  const save = await zoomedButtonBox(page, target(page));
  assert.ok(save.width > document.width);
  assert.deepEqual(await page.locator('.top').boundingBox(), top);
  await page.touchscreen.tap(save.x + save.width / 2, save.y + save.height / 2);
  await target(page).filter({ hasText: 'Done' }).waitFor();
  assert.equal(await target(page).innerText(), 'Done');
  await page.getByRole('link', { name: 'Visual Canvas' }).tap();
  await button(page, 'Notes').waitFor();
  if (await level(page) !== 100) await button(page, 'Reset').tap();
  assert.equal(await level(page), 100);
  assert.ok(Math.abs((await boxOf(target(page))).width - preview.width) < 1);

  await button(page, 'Move zoom controls to top').tap();
  const center = await viewportCenter(page);
  const card = page.locator('.board-card');
  const before = await card.boundingBox();
  const input = page.getByLabel('Zoom level');
  await input.fill('200');
  await input.press('Enter');
  const after = await card.boundingBox();
  assert.ok(Math.abs(after.y - center.y - (before.y - center.y) * 2) < 2, 'mobile board zoom center y');
});

test('board pins follow a card title through zoom and still accept clicks in the margins', { skip }, async t => {
  const page = await viewer(t, 'board');
  const title = button(page, 'Notes');
  const box = await title.boundingBox();
  await page.locator('#commentBtn').click();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.locator('#newText').fill('Rename this card');
  await page.locator('#newform .send').click();
  const pin = page.locator('.pin-layer [data-thread]');
  await pin.waitFor();
  await page.keyboard.press('Escape');

  for (const action of ['Zoom in', 'Reset', 'Zoom out', 'Zoom out']) {
    await button(page, action).click();
    const heading = await title.boundingBox();
    const marker = await pin.boundingBox();
    assert.ok(Math.abs(marker.x + marker.width / 2 - heading.x - heading.width / 2) < 2, 'title pin x');
    assert.ok(Math.abs(marker.y + marker.height / 2 - heading.y - heading.height / 2) < 2, 'title pin y');
  }

  await page.locator('#commentBtn').click();
  await page.mouse.click(42, 540);
  const draft = await page.locator('.pending-pin').boundingBox();
  assert.ok(Math.abs(draft.x + draft.width / 2 - 42) < 2);
  assert.ok(Math.abs(draft.y + draft.height / 2 - 540) < 2);
});

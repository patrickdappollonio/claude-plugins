import { boxOf, waitForOverlayPaint } from './box.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function viewer(t, type, board = false) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-hover-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pages = [{ id: 'notes', title: 'Notes', type, file: 'page.html', ...(type === 'canvas' && { width: 1600, height: 1000 }) }];
  await writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Sketches', pages, board }));
  await writeFile(join(root, 'page.html'), `<iframe style="border:6px solid silver;width:480px;height:250px"
    srcdoc="<button id='save' style='width:190px;height:62px'><span>Save changes</span></button><div style='height:900px'></div>"></iframe>
    <a href="#"><img width="120" height="90" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="></a>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'hover' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(3000);
  await page.goto('http://127.0.0.1:' + server.port);
  return page;
}

async function moveTo(page, target) {
  const box = await boxOf(target);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

async function hoverPlacement(page, target) {
  await waitForOverlayPaint(page);
  const overlay = page.locator('.frame-overlay');
  const origin = await boxOf(overlay);
  const box = await boxOf(target);
  await overlay.hover({ position: {
    x: box.x + box.width / 2 - origin.x,
    y: box.y + box.height / 2 - origin.y,
  } });
}

for (const type of ['document', 'canvas']) {
  test(type + ' highlights the nested semantic click target and images during placement', { skip }, async t => {
    const page = await viewer(t, type);
    const frame = page.frameLocator('iframe');
    const button = frame.frameLocator('iframe').locator('button');
    const image = frame.locator('img');
    const outline = page.locator('.placement-outline');
    await moveTo(page, button);
    assert.equal(await outline.isVisible(), false);
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await image.evaluate(() => { HTMLCanvasElement.prototype.toDataURL = () => { window.cropped = true; }; });
    await hoverPlacement(page, image);
    await outline.waitFor();
    assert.equal(await image.evaluate(() => !!window.cropped), false);
    assert.ok(Math.abs((await outline.boundingBox()).width - (await boxOf(image)).width) < 2);
    await page.mouse.move(1, 1);
    await outline.waitFor({ state: 'hidden' });
    await hoverPlacement(page, button.locator('span'));
    await outline.waitFor();
    const box = await boxOf(button);
    const preview = await outline.boundingBox();
    for (const key of Object.keys(box)) assert.ok(Math.abs(preview[key] - box[key]) < 2, key);
    if (type === 'document') {
      await page.mouse.wheel(0, 130);
      await outline.waitFor({ state: 'hidden' });
      const nested = await button.elementHandle();
      await (await nested.ownerFrame()).waitForFunction(() => scrollY > 0);
      await button.evaluate(() => scrollTo(0, 0));
      await hoverPlacement(page, button);
      await outline.waitFor();
    }
    await page.mouse.down();
    await page.mouse.up();
    await page.locator('#newLocation').filter({ hasText: '#save' }).waitFor();
    assert.equal(await outline.isVisible(), false);
  });
}

test('board placement highlights the whole preview and clears on cancellation', { skip }, async t => {
  const page = await viewer(t, 'document', true);
  await page.getByRole('button', { name: 'Place a comment' }).click();
  const preview = page.locator('.board-preview');
  await moveTo(page, preview);
  const outline = page.locator('.placement-outline');
  await outline.waitFor();
  assert.ok(Math.abs((await outline.boundingBox()).width - (await boxOf(preview)).width) <= 2);
  await page.keyboard.press('Escape');
  await outline.waitFor({ state: 'hidden' });
});

test('zoomed outline follows a replacement under a stationary pointer in a nested frame', { skip }, async t => {
  const page = await viewer(t, 'document');
  const button = page.frameLocator('iframe').frameLocator('iframe').locator('button');
  const outline = page.locator('.placement-outline');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await hoverPlacement(page, button);
  await outline.waitFor();
  await button.evaluate(node => {
    node.outerHTML = '<button id="replacement" style="width:115px;height:50px">Other</button>';
  });
  const box = await boxOf(button);
  assert.ok(box.width > 115);
  await page.waitForFunction(expected => {
    const rect = document.querySelector('.placement-outline')?.getBoundingClientRect();
    return rect && Object.keys(expected).every(key => Math.abs(rect[key] - expected[key]) < 2);
  }, box);
  await page.mouse.down();
  await page.mouse.up();
  await page.locator('#newLocation').filter({ hasText: '#replacement' }).waitFor();
});

test('a stationary pointer follows a CSS transition without another DOM mutation', { skip }, async t => {
  const page = await viewer(t, 'document');
  const image = page.frameLocator('iframe').locator('img');
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await image.evaluate(node => { node.style.transition = 'transform 100s linear'; });
  await hoverPlacement(page, image);
  await page.locator('.placement-outline').waitFor();
  await image.evaluate(node => { node.style.transform = 'translateX(60px)'; });
  await image.evaluate(async node => {
    const [transition] = node.getAnimations();
    await transition.ready;
    await new Promise(requestAnimationFrame);
    transition.currentTime = 50000;
  });
  const box = await boxOf(image);
  await page.waitForFunction(x => Math.abs(document.querySelector('.placement-outline')?.getBoundingClientRect().x - x) < 2, box.x);
});

test('an ongoing nested animation can leave and return under a stationary pointer', { skip }, async t => {
  const page = await viewer(t, 'document');
  const button = page.frameLocator('iframe').frameLocator('iframe').locator('button');
  const outline = page.locator('.placement-outline');
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await button.evaluate(async node => {
    const style = document.createElement('style');
    style.textContent = '@keyframes slide { 50% { transform: translateX(200px) } } button { animation: slide 100s linear infinite }';
    document.head.append(style);
    await node.getAnimations()[0].ready;
    window.hoverMessages = 0;
    addEventListener('message', event => {
      if (event.data?.type === 'canvas:hover') window.hoverMessages++;
    });
  });
  await hoverPlacement(page, button);
  await outline.waitFor();
  await button.evaluate(node => { node.getAnimations()[0].currentTime = 50000; });
  await outline.waitFor({ state: 'hidden' });
  await button.evaluate(node => { node.getAnimations()[0].currentTime = 100000; });
  await outline.waitFor();
  assert.equal(await button.evaluate(() => window.hoverMessages), 1);
  await button.evaluate(() => scrollTo(0, 10));
  await outline.waitFor({ state: 'hidden' });
});

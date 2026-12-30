import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { formatThreads, updateThread } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';
import { validateHit } from '../../plugins/visual-canvas/skills/visual-canvas/web/frame-policy.js';
import { waitForOverlayPaint } from './box.mjs';

async function yard(t) {
  const root = await mkdtemp(join(tmpdir(), 'yard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'yard.html'), '<img id="map">');
  return root;
}

test('image overviews must be bounded PNGs', async t => {
  const root = await yard(t);
  const target = {
    kind: 'image', element: '#map', label: 'Map', quote: '', elementX: .5, elementY: .5,
    pixelX: 100, pixelY: 100, imageWidth: 200, imageHeight: 200, imageId: 'map',
  };
  for (const overview of ['bad', 'data:image/png;base64,' + 'A'.repeat(589824)]) {
    const point = { x: .5, y: .5 };
    assert.equal(validateHit({ type: 'canvas:hit', point, request: 1, target: { ...target, overview } }), null);
    await assert.rejects(updateThread(root, {
      action: 'create', pageId: 'yard', anchor: { ...point, ...target, overview }, text: 'Recolor',
    }, 'reviewer'), /overview/i);
  }
});

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('mirrored, cropped images report the source pixel and follow it through a change of orientation', { skip }, async t => {
  const root = await yard(t);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">
    <rect width="200" height="100" fill="red"/><rect x="150" y="50" width="50" height="50" fill="blue"/></svg>`).toString('base64');
  await writeFile(join(root, 'yard.html'), `<!doctype html>
    <div style="width:fit-content;scale:1 -1"><img id="map" src="data:image/svg+xml;base64,${svg}"
      style="display:block;transform:scaleX(-1);padding:0 0 8px 12px;object-fit:cover;object-position:right;width:200px;height:200px"></div>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'mirrors' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port);
  const map = page.frameLocator('iframe').locator('#map');
  await map.evaluate(image => image.decode());
  const { x, y } = await map.evaluate(node => node.getBoundingClientRect().toJSON());
  async function place(dx, dy) {
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await waitForOverlayPaint(page);
    await page.locator('.frame-overlay').click({ position: { x: x + dx, y: y + dy } });
    await page.locator('#newText').fill('Check color');
    const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
    await page.locator('#newform .send').click();
    const { thread } = await (await saved).json();
    await page.keyboard.press('Escape');
    return thread.anchor;
  }
  const anchor = await place(21, 49);
  assert.equal(anchor.kind, 'image');
  assert.deepEqual([anchor.pixelX, anchor.pixelY], [189, 79]);
  const color = await page.evaluate(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [...ctx.getImageData(69, 59, 1, 1).data];
  }, anchor.crop);
  assert.deepEqual(color, [0, 0, 255, 255]);

  const overlay = await page.locator('.frame-wrapper').boundingBox();
  const checkPin = (dx, dy) => page.waitForFunction(([left, top]) => {
    const rect = document.querySelector('.pin[data-thread="1"]')?.getBoundingClientRect();
    return rect && Math.abs(rect.x + rect.width / 2 - left) < 1 && Math.abs(rect.y + rect.height / 2 - top) < 1;
  }, [overlay.x + x + dx, overlay.y + y + dy]);
  await checkPin(21, 49);
  await map.evaluate(image => {
    image.style.transform = 'none';
    image.parentElement.style.scale = 'none';
  });
  await checkPin(191, 159);

  await map.evaluate(image => { image.style.transform = 'skewX(20deg)'; });
  const skewed = await place(60, 50);
  assert.equal(skewed.kind, 'html');
  assert.equal(skewed.element, '#map');
  assert.equal(skewed.pixelX, undefined);
});

test('a clipped image retains the original marked detail and full overview after replacement', { skip }, async t => {
  const root = await yard(t);
  const replace = color => {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320">
      <rect width="640" height="320" fill="${color}"/><text x="20" y="60">B6</text></svg>`).toString('base64');
    return writeFile(join(root, 'yard.html'), `<img id="map" style="object-fit:cover;width:200px;height:200px" src="data:image/svg+xml;base64,${svg}">`);
  };
  await replace('blue');
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'overview' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port);
  const map = page.frameLocator('iframe').locator('#map');
  await map.evaluate(image => image.decode());
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await waitForOverlayPaint(page);
  const box = await map.boundingBox();
  await page.mouse.click(box.x + 50, box.y + 100);
  await page.locator('#newText').fill('Recolor');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
  await page.locator('#newform .send').click();
  const { thread } = await (await saved).json();
  assert.equal(thread.anchor.kind, 'image');
  assert.ok(thread.anchor.overview?.length <= 589824);
  const url = new URL('?thread=1', page.url()).href;
  await page.goto('about:blank');
  await replace('red');
  await page.goto(url);
  await map.evaluate(image => image.decode());
  await page.locator('#floating .stale').waitFor();
  const report = formatThreads(root, {});
  assert.match(report, /pin time.*verify the current image/i);
  for (const field of ['Crop', 'Overview']) {
    const file = report.match(new RegExp(field + ': (.+[.]png)'))[1];
    const data = await readFile(file);
    assert.equal('data:image/png;base64,' + data.toString('base64'), thread.anchor[field.toLowerCase()]);
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], field === 'Crop' ? [80, 80] : [320, 160]);
  }
  const colors = await page.evaluate(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const context = document.createElement('canvas').getContext('2d');
    context.drawImage(image, 0, 0);
    return [5, 125].map(x => [...context.getImageData(x, 80, 1, 1).data]);
  }, thread.anchor.overview);
  assert.deepEqual(colors[0], [0, 0, 255, 255]);
  assert.ok(colors[1][0] > 0, 'ring at the scaled source pixel');
});

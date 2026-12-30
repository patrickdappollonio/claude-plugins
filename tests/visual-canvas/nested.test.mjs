import assert from 'node:assert/strict';
import { clickPlacement, waitForOverlayPaint } from './box.mjs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { validateHit } from '../../plugins/visual-canvas/skills/visual-canvas/web/frame-policy.js';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('nested target hints accept only bounded frame paths', () => {
  const hit = frames => validateHit({
    type: 'canvas:hit', request: 3, point: { x: 0, y: 0 },
    target: { kind: 'html', frames, element: '#id', label: 'x', quote: 'x', elementX: 0, elementY: 0 },
  });
  assert.ok(hit(Array(8).fill('#a')));
  for (const value of ['#id', [], [null], [' '], ['x'.repeat(513)], Array(9).fill('#id')]) {
    assert.equal(hit(value), null);
  }
});

function frame(id, html, sandbox) {
  return `<iframe id="${id}" sandbox="${sandbox}" style="display:block;width:520px;height:260px;border:10px solid;padding:4px;transform:scale(.8);transform-origin:top left"
    srcdoc="${html.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"></iframe>`;
}

test('scrolls and marks targets in scaled nested frames with separate sandbox rules', { skip }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'nested-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100"/></svg>').toString('base64');
  const content = `<button id="target" style="display:block;width:180px;height:60px">Save changes</button>
    <img id="art" src="data:image/svg+xml;base64,${svg}" onload="window.ran=true">
    <script>window.ran=true</script><div style="height:900px"></div>`;
  await writeFile(join(root, 'page.html'), `<button id="target">Outer</button>` + frame('shell',
    `<script>window.runs=(window.runs||0)+1</script>` + frame('inner', content, '') +
    frame('other', content, 'allow-scripts'), 'allow-scripts'));
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'nested' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  const shell = page.frameLocator('iframe').frameLocator('#shell');
  const inner = shell.frameLocator('#inner');
  const button = inner.locator('#target');
  const image = inner.locator('#art');
  const startPlacement = page.getByRole('button', { name: 'Place a comment' });
  async function place(element, text, location = /^HTML/) {
    await clickPlacement(page, await element.boundingBox());
    if (location) await page.locator('#newLocation').filter({ hasText: location }).waitFor();
    await page.locator('#newText').fill(text);
    const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
    await page.locator('#newform .send').click();
    const data = await (await saved).json();
    await page.keyboard.press('Escape');
    assert.ok(data.thread, data.error);
    return data.thread.anchor;
  }
  await startPlacement.click();
  const control = await place(button, 'Edit');
  assert.deepEqual(control.frames, ['#shell', '#inner']);
  assert.equal(control.element, '#target');
  assert.equal(control.quote, 'Save changes');
  let shellDoc = await (await shell.locator('body').elementHandle()).ownerFrame();
  let innerDoc = await (await button.elementHandle()).ownerFrame();
  const art = await image.boundingBox();
  const x = art.x + art.width * 0.85;
  const y = art.y + art.height / 2;
  await startPlacement.click();
  await waitForOverlayPaint(page);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 70);
  await innerDoc.waitForFunction(() => scrollY > 0);
  assert.equal(await shellDoc.evaluate(() => scrollY), 0);
  const pin = page.locator('.pin-layer [data-thread="1"]');
  await pin.waitFor({ state: 'hidden' });
  const media = await place(image, 'Recolor', /^Image/);
  assert.deepEqual(media.frames, control.frames);
  assert.equal(media.element, '#art');
  assert.equal(media.kind, 'image');
  assert.ok(Math.abs(media.pixelX - 100) < 3 && Math.abs(media.pixelY - 50) < 3);
  assert.match(media.crop, /^data:image\/png;base64,/);
  assert.equal(await button.evaluate(() => window.ran), undefined);
  assert.equal(await shell.locator('body').evaluate(() => window.runs), 1);
  assert.equal(await shell.frameLocator('#other').locator('body').evaluate(() => window.ran), true);
  assert.equal(await button.evaluate(() => origin), 'null');
  assert.equal(await shell.locator('body').evaluate(() => origin), 'null');
  async function checkPin() {
    await pin.waitFor();
    const rect = await button.boundingBox();
    const box = await pin.boundingBox();
    assert.ok(Math.abs(rect.x + rect.width / 2 - box.x - box.width / 2) < 2);
    assert.ok(Math.abs(rect.y + rect.height / 2 - box.y - box.height / 2) < 2);
  }
  await page.reload();
  await checkPin();
  shellDoc = await (await shell.locator('body').elementHandle()).ownerFrame();
  innerDoc = await (await button.elementHandle()).ownerFrame();
  const session = await page.context().newCDPSession(page);
  await startPlacement.click();
  await waitForOverlayPaint(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 70 }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await innerDoc.waitForFunction(() => scrollY > 0);
  assert.equal(await shellDoc.evaluate(() => scrollY), 0);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 1500);
  await innerDoc.waitForFunction(() => scrollY + innerHeight >= document.scrollingElement.scrollHeight);
  assert.equal(await shellDoc.evaluate(() => scrollY), 0);
  await page.mouse.wheel(0, 40);
  await shellDoc.waitForFunction(() => scrollY > 0);
  await page.keyboard.press('Escape');
  await pin.waitFor({ state: 'hidden' });
  await page.locator('.threadhead').filter({ hasText: 'Edit' }).click();
  await checkPin();
  await page.keyboard.press('Escape');
  await shell.locator('#inner').evaluate(frame => {
    frame.srcdoc = '<button id="replacement">New</button><script>window.ran=true</script>';
  });
  const replacement = inner.locator('#replacement');
  assert.equal(await replacement.evaluate(() => window.ran), undefined);
  await pin.waitFor({ state: 'hidden' });
  await startPlacement.click();
  assert.equal((await place(replacement, 'New point', null)).kind, 'point');
  await startPlacement.click();
  await waitForOverlayPaint(page);
  const before = await shellDoc.evaluate(() => scrollY);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 40);
  await shellDoc.waitForFunction(before => scrollY > before, before);

  const embedded = label => `<iframe ${label} style="display:block" srcdoc="<button id='save'>Save</button>"></iframe>`;
  const first = embedded('title="Billing"');
  const second = embedded('aria-label="Shipping"');
  async function reload(html) {
    await writeFile(join(root, 'page.html'), html);
    await page.reload();
  }
  await reload(first + second);
  const controls = ['iframe[title="Billing"]', 'iframe[aria-label="Shipping"]'].map(selector =>
    page.frameLocator('iframe').frameLocator(selector).locator('#save'));
  const marker = id => page.locator(`.pin-layer [data-thread="${id}"]`);
  await startPlacement.click();
  await place(controls[0], 'Billing');
  await startPlacement.click();
  await place(controls[1], 'Shipping');
  await reload(second + first);
  for (const [i, control] of controls.entries()) {
    await marker(i + 4).waitFor();
    const box = await marker(i + 4).boundingBox();
    const rect = await control.boundingBox();
    assert.ok(Math.abs(rect.y + rect.height / 2 - box.y - box.height / 2) < 2);
  }
  await reload(second + embedded(''));
  await marker(5).waitFor();
  assert.equal(await marker(4).isVisible(), false);
});

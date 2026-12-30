import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { readThreads, reviewerActions } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';
import { boxOf } from './box.mjs';

const cli = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/canvas.mjs', import.meta.url));
const run = promisify(execFile);
const playwright = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwright && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'visual-canvas-links-'));
  const command = async (operation, ...args) =>
    (await run(process.execPath, [cli, operation, root, ...args], { timeout: 10000 })).stdout.trim();
  t.after(async () => {
    await command('--stop');
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Links', pages: [
    { id: 'map', title: 'Map', type: 'canvas', width: 16000, height: 9000, file: 'map.html' },
    { id: 'guide', title: 'Guide', type: 'document', file: 'guide.html' },
    { id: 'rtl', title: 'RTL', type: 'document', file: 'rtl.html' },
  ] }));
  await writeFile(join(root, 'map.html'),
    '<div id="A+B&amp;#1" style="position:absolute;left:14100px;top:7120px;width:200px;height:100px">Depot</div>' +
    '<a id="depot" style="position:absolute;left:15000px;top:7000px;width:0;height:0"></a>');
  await writeFile(join(root, 'rtl.html'),
    '<!doctype html><html dir="rtl"><body style="margin:0"><div style="width:4000px;height:3000px"></div>');
  await writeFile(join(root, 'guide.html'),
    '<body style="margin:0;height:6000px"><h2 id="arrival" style="position:absolute;top:4000px">Arrival</h2>' +
    '<div id="stop">One</div><div id="stop">Two</div><a id="hidden" hidden></a>');
  return { root, command };
}

test('links require a live server, a known page and exactly one valid destination', async t => {
  const { command } = await workspace(t);
  await assert.rejects(command('--link', 'guide', '--element', 'arrival'), /--serve/);
  const url = await command('--serve');
  assert.equal(await command('--link', 'map', '--point', '0', '1'), url + '?page=map&x=0&y=1');
  await assert.rejects(command('--link', 'unknown', '--element', 'arrival'), /Unknown page/);
  for (const args of [[], ['--element', ''], ['--point', '0'], ['--point', '0', '0', '--element', 'arrival'],
    ['--point', 'NaN', '0'], ['--point', '0.3', '1.1'], ['--point', '-1', '.5'], ['--point', '0', '']]) {
    await assert.rejects(command('--link', 'map', ...args), { stderr: /Usage: canvas.mjs --link/ });
  }
});

function centered(box, bounds, x = 0.5, y = 0.5) {
  assert.ok(Math.abs(box.x + box.width * x - bounds.x - bounds.width / 2) < 2, 'horizontal center');
  assert.ok(Math.abs(box.y + box.height * y - bounds.y - bounds.height / 2) < 2, 'vertical center');
}

test('links reveal items and relative positions without threads, including on a huge canvas', { skip }, async t => {
  const { root, command } = await workspace(t);
  const url = await command('--serve');
  const { chromium } = (await import(pathToFileURL(playwright))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const highlight = page.locator('.link-target');
  const frame = page.locator('.frame-wrapper iframe');
  const viewport = page.locator('#canvas');
  const link = await command('--link', 'map', '--element', 'A+B&#1');
  assert.equal(link, url + '?page=map&element=A%2BB%26%231');
  await page.goto(link);
  await highlight.waitFor();
  const depot = await boxOf(frame.contentFrame().getByText('Depot'));
  assert.equal(depot.width, 200);
  centered(depot, await viewport.boundingBox());
  centered(await highlight.boundingBox(), depot);
  await page.locator('#backBtn').click();
  await page.waitForURL(url);
  await page.locator('.board-view [data-preview="map"]').waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);
  await page.goBack();
  await highlight.waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);
  assert.equal(page.url(), link);
  centered(await highlight.boundingBox(), await viewport.boundingBox());
  centered(await frame.boundingBox(), await viewport.boundingBox(), 14200 / 16000, 7170 / 9000);

  await t.test('internal content links open in the viewer and support browser Back', async t => {
    await appendFile(join(root, 'guide.html'),
      `<a href="${url}?page=rtl"><span>Open RTL</span></a>` +
      '<a href="?page=map&amp;element=A%2BB%26%231">Open depot</a>');
    const guide = url + '?page=guide';
    const content = frame.contentFrame();
    const blocked = [];
    const captureBlock = message => {
      if (message.text().includes('frame-src')) blocked.push(message.text());
    };
    page.on('console', captureBlock);
    t.after(() => page.off('console', captureBlock));
    await page.goto(guide);
    await content.getByText('Open RTL', { exact: true }).click();
    await page.waitForURL(url + '?page=rtl').catch(error => {
      for (const message of blocked) t.diagnostic(message);
      throw error;
    });
    await content.locator('html[dir=rtl]').waitFor();
    await page.waitForFunction(() => !document.activeViewTransition);
    await page.goBack();
    assert.equal(page.url(), guide);
    await page.waitForFunction(() => !document.activeViewTransition);

    await content.getByRole('link', { name: 'Open depot' }).click();
    await page.waitForURL(link);
    await highlight.waitFor();
    await page.waitForFunction(() => !document.activeViewTransition);
    centered(await highlight.boundingBox(), await boxOf(content.getByText('Depot')));
    await page.goBack();
    assert.equal(page.url(), guide);
    await content.getByRole('link', { name: 'Open depot' }).waitFor();
    assert.deepEqual(blocked, []);
  });

  await t.test('empty anchors get a centered point', async () => {
    await page.goto(await command('--link', 'map', '--element', 'depot'));
    await highlight.waitFor();
    centered(await frame.boundingBox(), await viewport.boundingBox(), 15000 / 16000, 7000 / 9000);
    centered(await highlight.boundingBox(), await viewport.boundingBox());
  });

  await t.test('RTL document points measure from the left edge', async () => {
    await page.goto(await command('--link', 'rtl', '--point', '.25', '.5'));
    await highlight.waitFor();
    const [x, width] = await frame.contentFrame().locator('body').evaluate(() => [scrollX, innerWidth]);
    assert.equal(x, Math.round(width / 2 - 3000));
    centered(await highlight.boundingBox(), await frame.boundingBox());
  });

  await page.goto(await command('--link', 'map', '--point', '.25', '.8'));
  await highlight.waitFor();
  const map = await frame.boundingBox();
  assert.equal(map.width, 16000);
  centered(map, await viewport.boundingBox(), .25, .8);
  centered(await highlight.boundingBox(), await viewport.boundingBox());

  await page.goto(await command('--link', 'guide', '--point', '0.5', '0.75'));
  await highlight.waitFor();
  const arrival = frame.contentFrame().getByText('Arrival');
  assert.ok(Math.abs(await arrival.evaluate(() => scrollY + innerHeight / 2) - 4500) < 2);
  const section = await command('--link', 'guide', '--element', 'arrival');
  await page.goto(section);
  await highlight.waitFor();
  centered(await highlight.boundingBox(), await boxOf(arrival));
  assert.ok(Math.abs(await arrival.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return rect.y + rect.height / 2 - innerHeight / 2;
  })) < 2);
  assert.deepEqual(readThreads(root), []);

  await reviewerActions(root)({
    action: 'create', pageId: 'guide', text: 'A note', anchor: { kind: 'point', label: 'Guide', x: .1, y: .1 },
  });
  await page.locator('.threadhead[data-thread="1"]').click();
  await page.waitForURL(url + '?page=guide&thread=1');
  await page.goBack();
  await highlight.waitFor();
  assert.equal(page.url(), section);
  await page.goForward();
  await page.locator('.pin.selected[data-thread="1"]').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForURL(section);
  await highlight.waitFor();

  await arrival.evaluate(() => scrollTo(0, 850));
  await page.locator('.threadhead[data-thread="1"]').click();
  await page.locator('.pin.selected[data-thread="1"]').waitFor();
  const position = await arrival.evaluate(() => scrollY);
  assert.equal(position, 850);
  await page.locator('#floating').getByRole('button', { name: 'Resolve', exact: true }).click();
  await page.locator('#floating').waitFor({ state: 'hidden' });
  await page.waitForURL(url => !url.searchParams.has('thread'));
  assert.equal(await arrival.evaluate(() => scrollY), position);
  assert.equal(page.url(), url + '?page=guide');
  await page.goBack();
  await highlight.waitFor();
  assert.equal(page.url(), section);
  centered(await highlight.boundingBox(), await boxOf(arrival));

  for (const query of ['element=h2', 'element=stop', 'element=hidden', 'x=&y=1', 'x=2&y=.5', 'x=.2&y=.5&element=arrival']) {
    await page.goto(url + '?page=guide&' + query);
    await arrival.waitFor();
    await arrival.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await arrival.evaluate(() => scrollY), 0);
    assert.equal(await highlight.count(), 0);
  }
  assert.deepEqual(errors, []);
});

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { updateThread } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';
import { boxOf, clickPlacement, waitForOverlayPaint } from './box.mjs';

const skill = fileURLToPath(new URL('../../plugins/visual-canvas/skills/visual-canvas/', import.meta.url));
const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function demo(t, mobile = false) {
  const root = await mkdtemp(join(tmpdir(), 'visual-canvas-journey-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(join(skill, 'examples/demo'), root, { recursive: true });
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'journey' });
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.port;
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1300, height: 880 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  return { page, origin, root };
}

async function checkDocument(page, title, docked = true) {
  const { width, height } = page.viewportSize();
  const toolbar = page.getByRole('banner');
  await toolbar.getByRole('button', { name: 'Switch page' }).getByText(title, { exact: true }).waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);
  const bar = await toolbar.boundingBox();
  const frame = page.locator('iframe');
  const panelLocator = page.locator('#panel');
  if (!docked) await panelLocator.waitFor({ state: 'hidden' });
  const panel = await panelLocator.boundingBox();
  assert.equal(!!panel, docked);
  const frameWidth = docked ? panel.x : width;
  if (docked) {
    assert.ok(panel.width > 0);
    assert.equal(panel.x + panel.width, width);
    assert.equal(panel.y, bar.height);
    assert.equal(panel.height, height - bar.height);
  }
  assert.deepEqual(await frame.boundingBox(), { x: 0, y: bar.height, width: frameWidth, height: height - bar.height });
  assert.deepEqual(await frame.evaluate((node) => [
    node.clientWidth, node.clientHeight, getComputedStyle(node).borderRadius,
    document.documentElement.scrollWidth, document.documentElement.scrollHeight,
  ]), [frameWidth, height - bar.height, '0px', width, height]);
}

async function checkDetailsHeader(page, id, status) {
  const details = page.locator('#threadDetails');
  await details.getByText('Thread ' + id, { exact: true }).waitFor();
  await details.getByText(status, { exact: true }).waitFor();
}

async function openResolvedThread(page, id) {
  await page.locator('#floating').waitFor({ state: 'hidden' });
  await page.locator('#resolvedTab').click();
  await page.locator(`#threadscroll [data-thread="${id}"]`).click();
}

async function checkPin(page, id, x, y) {
  const pin = page.getByRole('button', { name: 'Open thread ' + id, exact: true });
  await pin.waitFor();
  const box = await pin.boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - x) <= 2, 'pin horizontal position');
  assert.ok(Math.abs(box.y + box.height / 2 - y) <= 2, 'pin vertical position');
}

async function place(page, x, y, location, text) {
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await page.locator('.crosshair-icon').waitFor();
  if (await page.locator('.frame-overlay').isVisible()) await waitForOverlayPaint(page);
  await page.mouse.move(x, y);
  assert.equal(await page.evaluate(([x, y]) =>
    getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]), 'crosshair');
  await page.mouse.click(x, y);
  await page.locator('#newLocation').filter({ hasText: location }).waitFor();
  const editor = page.getByRole('textbox', { name: 'New comment' });
  await editor.fill(text);
  await editor.press('Control+Enter');
}

test('board previews center fixed canvases and keep documents at the top across resizes', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  const file = join(root, 'canvas.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  manifest.pages.push({ id: 'portrait', title: 'Portrait', type: 'canvas', file: 'portrait.html', width: 400, height: 900 });
  await writeFile(join(root, 'portrait.html'), '<h1>Portrait</h1>');
  await writeFile(file, JSON.stringify(manifest));
  await page.goto(origin);
  for (const width of [2488, 390]) {
    await page.setViewportSize({ width, height: 968 });
    await page.locator('[data-preview="studio-settings"] iframe').evaluate(frame => new Promise(resolve => {
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        resolve();
      });
      observer.observe(frame.parentElement);
    }));
    for (const id of ['studio-settings', 'portrait', 'lake-walk']) {
      const preview = page.locator('[data-preview="' + id + '"]');
      await preview.locator('iframe').waitFor();
      const box = await preview.boundingBox();
      const frame = await preview.locator('iframe').boundingBox();
      assert.ok(Math.abs(frame.x + frame.width / 2 - box.x - box.width / 2) < 1, id);
      if (id === 'lake-walk') {
        assert.equal(frame.y, box.y + 1);
        assert.equal(await preview.locator('iframe').evaluate(node => node.clientWidth), Math.min(width, 860));
      } else assert.ok(Math.abs(frame.y + frame.height / 2 - box.y - box.height / 2) < 1, id);
    }
  }
});

test('a phone preview keeps its layout after a pin is resolved and reopened on a wider screen', { skip }, async t => {
  const { page, origin } = await demo(t, true);
  await page.goto(origin);
  const preview = page.locator('[data-preview="lake-walk"] iframe');
  const photoTop = () => preview.contentFrame().locator('#landscape').evaluate(node => node.getBoundingClientRect().top);
  const top = await photoTop();
  const frame = await preview.boundingBox();
  await page.getByRole('button', { name: 'Place a comment' }).tap();
  await page.touchscreen.tap(frame.x + frame.width / 2, frame.y + (top + 15) * frame.width / 390);
  await page.getByRole('textbox', { name: 'New comment' }).fill('Crop here');
  await page.getByRole('button', { name: 'Add comment' }).tap();
  await page.getByRole('button', { name: 'Resolve', exact: true }).tap();
  await page.locator('#floating').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
  await page.setViewportSize({ width: 1300, height: 880 });
  await page.goto(origin + '/?thread=1');
  await page.getByRole('button', { name: 'Reopen', exact: true }).waitFor();
  assert.equal(await preview.evaluate(node => node.clientWidth), 390);
  assert.equal(await photoTop(), top);
  const wider = await preview.boundingBox();
  await checkPin(page, 1, wider.x + wider.width / 2, wider.y + (top + 15) * wider.width / 390);
});

test('board card text highlights, reports and retains its own pin through zoom and reflow', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  await page.goto(origin);
  for (const [id, selector, surface, label, slug] of [
    [1, 'h2 button', 'title', 'A walk by the lake', 'lake-walk'],
    [2, 'p', 'description', 'Finding a field note', 'search-comparison'],
  ]) {
    const target = page.locator('.board-card').filter({ has: page.locator('[data-preview="' + slug + '"]') }).locator(selector);
    const textBox = () => target.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().toJSON();
    });
    const box = await textBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await page.mouse.move(x, y);
    const outline = await page.locator('.placement-outline').boundingBox();
    for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(outline[key] - box[key]) <= 3, key);
    await page.mouse.click(x, y);
    const editor = page.getByRole('textbox', { name: 'New comment' });
    await editor.fill('Change this ' + surface);
    await editor.press('Control+Enter');
    await checkPin(page, id, x, y);
    await page.getByRole('button', { name: 'Thread details' }).click();
    const details = await page.locator('#threadDetails').innerText();
    assert.ok(details.includes('Board ' + surface + ' · ' + label), details);
    const { stdout } = await promisify(execFile)(process.execPath,
      [join(skill, 'canvas.mjs'), '--comments', root, '--thread', String(id)], { timeout: 8000 });
    assert.ok(stdout.includes('board ' + surface + ' · ' + label) && stdout.includes(slug), stdout);
    if (surface === 'description') assert.match(stdout, /Quote: Document/);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.setViewportSize({ width: 1300 - id * 125, height: 880 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const moved = await textBox();
    await checkPin(page, id, moved.x + moved.width / 2, moved.y + moved.height / 2);
  }
});

test('board comments distinguish clipped cards, iframe positions and letterboxing', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const comments = async id => (await promisify(execFile)(process.execPath,
    [join(skill, 'canvas.mjs'), '--comments', root, '--thread', String(id)], { timeout: 8000 })).stdout;
  await page.goto(origin);
  const preview = page.locator('[data-preview="lake-walk"]');
  await preview.locator('iframe').waitFor();
  const frame = await preview.locator('iframe').boundingBox();
  const card = await preview.locator('.pin-layer').boundingBox();
  assert.ok(frame.height > card.height);
  const x = Math.round(frame.x + frame.width * 157 / 860);
  const y = Math.round(frame.y + frame.height * 414 / 1120);
  await place(page, x, y, /Preview.*A walk by the lake/, 'Second row');
  await checkPin(page, 1, x, y);
  const output = await comments(1);
  assert.match(output, /Source: lake-walk\.html/);
  const visible = output.match(/visible card \(clipped preview\) x ([\d.]+)%, y ([\d.]+)%/);
  assert.ok(visible && Math.abs(visible[1] - 18.3) < 0.5 && Math.abs(visible[2] - 40.1) < 0.5, output);
  const hit = output.match(/iframe viewport 860 × 1120 CSS px.*x ([\d.]+), y ([\d.]+)/);
  assert.ok(hit && Math.abs(hit[1] - 157) < 3 && Math.abs(hit[2] - 414) < 3, output);
  await page.keyboard.press('Escape');
  const canvas = page.locator('[data-preview="studio-settings"]');
  const box = await canvas.boundingBox();
  const top = box.y + 15;
  assert.ok(top < (await canvas.locator('iframe').boundingBox()).y);
  await place(page, box.x + 50, top, /Preview.*Studio settings/, 'Extra space');
  await checkPin(page, 2, box.x + 50, top);
  assert.match(await comments(2), /outside the iframe/);
  await page.keyboard.press('Escape');
  const fixed = await canvas.locator('iframe').boundingBox();
  const left = fixed.x + fixed.width / 4;
  const quarter = fixed.y + fixed.height / 4;
  await place(page, left, quarter, /Preview.*Studio settings/, 'Canvas feedback');
  await checkPin(page, 3, left, quarter);
  const inside = await comments(3);
  const point = inside.match(/iframe viewport 900 × 700 CSS px.*x ([\d.]+), y ([\d.]+)/);
  assert.ok(point && Math.abs(point[1] - 225) < 4 && Math.abs(point[2] - 175) < 4, inside);
});

async function textLeft(title) {
  return title.evaluate(title => {
    const range = document.createRange();
    range.selectNodeContents(title);
    return range.getBoundingClientRect().left;
  });
}

test('preview and image pins, live agent review, reopening and source changes', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  const cli = (command, ...args) => promisify(execFile)(process.execPath,
    [join(skill, 'canvas.mjs'), command, root, ...args], { timeout: 8000 });
  const threads = async () => (await (await page.request.get(origin + '/api/threads')).json()).threads;
  await page.goto(origin);
  const titleLeft = await textLeft(page.getByRole('heading', { name: 'Field notes', exact: true }));
  assert.equal(await page.locator('#panel .empty').isVisible(), true);
  const preview = page.locator('[data-preview="lake-walk"]');
  await preview.waitFor();
  assert.equal(await page.locator('.board-preview iframe[sandbox="allow-scripts"]').count(), 4);
  const { x, y } = await preview.boundingBox();
  await place(page, x + 76, y + 94, /Preview.*A walk by the lake/, 'Board preview position');
  await checkPin(page, 1, x + 76, y + 94);
  const [first] = await threads();
  assert.equal(first.pageId, 'board');
  assert.equal(first.anchor.kind, 'preview');
  assert.equal(first.anchor.childId, 'lake-walk');
  assert.match((await cli('--comments')).stdout, /Source: lake-walk\.html/);
  const markers = page.getByRole('button', { name: 'Comment markers on canvas' });
  assert.equal(await markers.getAttribute('aria-pressed'), 'true');
  await markers.click();
  assert.equal(await markers.getAttribute('title'), 'Show comment markers on canvas');
  assert.equal(await page.locator('.pin:visible, #floating:visible').count(), 0);

  await page.mouse.click(x + 76, y + 94);
  const iframe = page.locator('.document-view iframe');
  assert.equal(await iframe.getAttribute('sandbox'), 'allow-scripts');
  assert.equal(await markers.getAttribute('aria-pressed'), 'false');
  await checkDocument(page, 'A walk by the lake');
  assert.equal(titleLeft, await textLeft(page.getByRole('link', { name: 'Field notes' })));
  const photo = iframe.contentFrame().locator('#landscape');
  await photo.evaluate((image) => image.decode());
  assert.equal(await photo.evaluate(() => {
    try { return parent.document.title; } catch (error) { return error.name; }
  }), 'SecurityError');
  const box = await boxOf(photo);
  const px = box.x + box.width * 0.6;
  const py = box.y + box.height * 0.27;
  await place(page, px, py, /Image.*px/, 'Adjust this image');
  assert.equal(await markers.getAttribute('aria-pressed'), 'true');
  await checkPin(page, 2, px, py);
  const image = (await threads()).find((thread) => thread.id === '2').anchor;
  assert.equal(image.element, '#landscape');
  assert.match(image.crop, /^data:image\/png;base64,/);
  assert.ok(Math.abs(image.pixelX - image.imageWidth * 0.6) <= 2);
  assert.ok(Math.abs(image.pixelY - image.imageHeight * 0.27) <= 2);
  const reply = page.getByRole('textbox', { name: 'Reply to thread 2' });
  const card = page.locator('#floating');
  const details = card.getByRole('button', { name: 'Thread details' });
  assert.equal(await details.getAttribute('aria-expanded'), 'false');
  await details.click();
  assert.equal(await details.getAttribute('aria-expanded'), 'true');
  const metadata = page.locator('#' + await details.getAttribute('aria-controls'));
  await checkDetailsHeader(page, 2, 'Submitted');
  assert.match(await metadata.innerText(), /#landscape/);
  assert.equal(await metadata.getByRole('img').getAttribute('src'), image.crop);
  const copy = metadata.getByRole('button', { name: 'Copy link' });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await copy.click();
  await metadata.getByText('Copied').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), origin + '/?thread=2');
  await details.click();
  const lineHeight = (await reply.boundingBox()).height;
  assert.ok(lineHeight <= 36);
  await reply.fill('My reply\nAnother line\nThird line');
  assert.ok((await reply.boundingBox()).height > 2 * lineHeight);
  await reply.fill('My reply');
  assert.equal((await reply.boundingBox()).height, lineHeight);
  const toggle = page.locator('#threadsBtn');
  await toggle.click();
  await checkDocument(page, 'A walk by the lake', false);
  await toggle.click();
  await checkDocument(page, 'A walk by the lake');
  await card.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Open thread 2' }).click();
  assert.equal(await reply.evaluate(node => node.value), 'My reply');
  assert.equal(await page.locator('.thread.selected').count(), 1);
  assert.equal(await page.locator('.threadhead').count(), 2);
  assert.equal(await page.locator('.pin').count(), 1);
  await page.locator('#resolvedTab').click();
  assert.equal(await page.locator('#resolvedTab').getAttribute('aria-pressed'), 'true');
  await page.locator('#openTab').click();
  await page.locator('.threadhead[data-thread="2"]').click();
  await markers.click();
  await cli('--reply', '2', 'Agent live update');
  const selected = page.locator('.threadhead[aria-current="true"]');
  await selected.getByText('1 reply').waitFor();
  assert.equal(await page.locator('.pin:visible, #floating:visible').count(), 0);
  await markers.click();
  await page.locator('#floating').getByText('Agent live update').waitFor();
  assert.equal(await selected.locator('.preview').innerText(), 'Agent: Agent live update');
  assert.equal(await reply.evaluate(node => node.value), 'My reply');
  await reply.press('Meta+Enter');
  await page.locator('#floating').getByText('My reply').waitFor();
  await selected.getByText('2 replies').waitFor();
  assert.equal(await selected.locator('.preview').innerText(), 'You: My reply');
  await cli('--status', '2', 'acknowledged', '--revision', '2');
  await selected.getByText('Acknowledged').waitFor();
  const receipt = card.locator('.event.acknowledged');
  await receipt.getByText('Agent saw your feedback and will start soon').waitFor();
  await cli('--status', '2', 'reviewed', '--revision', '3');
  await selected.getByText('In progress').waitFor();
  const working = card.locator('.event').filter({ hasText: 'Agent started work' });
  assert.ok(await working.locator('svg').isVisible());
  await cli('--status', '2', 'completed', '--revision', '4');
  await card.getByRole('button', { name: 'Reopen' }).waitFor();
  await selected.getByText('Resolved', { exact: true }).waitFor();
  const tint = row => row.evaluate(node => getComputedStyle(node).backgroundColor);
  assert.notEqual(await tint(receipt), await tint(working));
  assert.notEqual(await tint(working), await tint(card.locator('.event').last()));
  await details.click();
  await checkDetailsHeader(page, 2, 'Resolved');
  assert.deepEqual(await card.locator('.message-head b').allTextContents(), ['You', 'Agent', 'You']);
  await card.getByText('Agent resolved this thread').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#panel').isVisible(), true);
  await page.locator('#openTab').click();
  await page.getByRole('button', { name: /Board preview position.*Board/ }).click();
  await checkPin(page, 1, x + 76, y + 94);
  assert.equal(page.url(), origin + '/?thread=1');
  await page.reload();
  await card.getByText('Board preview position').waitFor();
  await checkPin(page, 1, x + 76, y + 94);
  await markers.click();
  await page.getByRole('button', { name: 'Resolved 1' }).click();
  assert.equal(await page.locator('.pin:visible, #floating:visible').count(), 0);
  await page.getByRole('button', { name: /Adjust this image.*A walk by the lake.*Resolved/ }).click();
  await checkDocument(page, 'A walk by the lake');
  await checkPin(page, 2, px, py);
  await page.goBack();
  await card.getByText('Board preview position').waitFor();
  await page.goForward();
  await card.getByText('Agent live update').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForURL(origin + '/?page=lake-walk');
  await page.goto(origin + '/?page=mixing-desk&thread=2');
  await card.getByText('Agent live update').waitFor();
  await checkDocument(page, 'A walk by the lake');
  assert.equal(await page.locator('#resolvedTab').getAttribute('aria-pressed'), 'true');
  await checkPin(page, 2, px, py);
  await page.getByRole('button', { name: 'Reopen' }).click();
  await card.getByRole('button', { name: 'Resolve', exact: true }).waitFor();
  await details.click();
  await checkDetailsHeader(page, 2, 'Submitted');
  await card.getByText('You reopened this thread').waitFor();
  assert.equal(await selected.locator('.status').innerText(), 'Submitted');
  assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
  assert.match((await cli('--comments')).stdout, /My reply/);
  await details.click();
  await card.getByRole('button', { name: 'Resolve', exact: true }).click();
  await openResolvedThread(page, 2);
  await reply.and(card.locator('[aria-placeholder="Reply to reopen…"]')).waitFor();
  await reply.fill('Try a wider crop');
  await reply.press('Control+Enter');
  await selected.getByText('You: Try a wider crop').waitFor();
  assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
  assert.equal(await selected.locator('.status').innerText(), 'Submitted');
  assert.equal(await reply.getAttribute('aria-placeholder'), 'Write a reply…');
  const latest = (await card.locator('.timeline > *').allTextContents()).slice(-3);
  assert.match(latest[0], /You resolved this thread/);
  assert.match(latest[1], /You reopened this thread/);
  assert.match(latest[2], /Try a wider crop/);
  assert.ok(await card.locator('.timeline').evaluate(node =>
    node.scrollHeight - node.scrollTop - node.clientHeight < 2));
  await card.getByRole('button', { name: 'Resolve', exact: true }).click();
  await openResolvedThread(page, 2);
  await reply.and(card.locator('[aria-placeholder="Reply to reopen…"]')).waitFor();
  await cli('--reply', '2', 'One more question');
  await card.getByText('Agent reopened this thread').waitFor();
  assert.equal(await selected.locator('.preview').innerText(), 'Agent: One more question');
  assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'hidden' });

  const file = join(root, 'lake-walk.html');
  assert.equal(page.url(), origin + '/?page=lake-walk');
  await cli('--reply', '2', 'After close');
  await page.locator('.threadhead').getByText('Agent: After close').waitFor();
  assert.equal(await card.isVisible(), false);
  const html = await readFile(file, 'utf8');
  await writeFile(file, html.replace('id="landscape"', 'id="replacement"'));
  await iframe.contentFrame().locator('#replacement').waitFor();
  assert.equal(await page.locator('#panel').isVisible(), true);
  await page.getByText('Target changed', { exact: true }).waitFor();
  assert.equal(await card.isVisible(), false);
});

test('the sidebar shows newest-created threads first in each tab', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const state = join(root, '.visual-canvas');
  const threads = [
    { id: '1', text: 'Recent note', at: '2026-01-02T10:00:00Z', x: 0.4 },
    { id: '2', text: 'Older note', at: '2026-01-01T10:00:00Z', x: 0.2 },
  ].map(({ id, text, at, x }) => ({
    id, pageId: 'board', status: 'submitted',
    anchor: { kind: 'board', x, y: 0.4, label: 'Board' },
    messages: [{ author: 'user', text, at }],
    history: id === '2' ? [] : [{ author: 'user', status: 'submitted', at }],
  }));
  await mkdir(state, { recursive: true });
  const file = join(state, 'threads.json');
  await writeFile(file, JSON.stringify({ threads }));
  await page.goto(origin);
  const rows = page.locator('#threadscroll .threadhead');
  const sidebarOrder = () => rows.locator('.number').allTextContents();
  const row = id => rows.and(page.locator(`[data-thread="${id}"]`));
  const card = page.locator('#floating');
  const timeline = card.locator('.timeline');
  const preview = page.locator('[data-preview="lake-walk"]');
  await preview.waitFor();
  const { x, y } = await preview.boundingBox();
  await place(page, x + 76, y + 94, /Preview.*A walk by the lake/, 'Newest note');
  await timeline.getByText('Newest note', { exact: true }).waitFor();
  assert.deepEqual(await sidebarOrder(), ['#3', '#1', '#2']);
  await checkPin(page, 3, x + 76, y + 94);
  await card.getByRole('button', { name: 'Resolve', exact: true }).click();
  await row(3).waitFor({ state: 'detached' });
  assert.deepEqual(await sidebarOrder(), ['#1', '#2']);
  await page.locator('#resolvedTab').click();
  assert.deepEqual(await sidebarOrder(), ['#3']);

  await page.getByRole('button', { name: 'Open thread 2', exact: true }).click();
  await timeline.getByText('Older note', { exact: true }).waitFor();
  assert.deepEqual(await sidebarOrder(), ['#1', '#2']);
  const reply = page.getByRole('textbox', { name: 'Reply to thread 2' });
  for (const text of ['First reply', 'Second reply']) {
    await reply.fill(text);
    await reply.press('Control+Enter');
    await timeline.getByText(text, { exact: true }).waitFor();
    assert.deepEqual(await sidebarOrder(), ['#1', '#2']);
  }
  assert.deepEqual(await timeline.locator('.comment-text').allTextContents(),
    ['Older note', 'First reply', 'Second reply']);
  assert.equal(await row(2).getAttribute('aria-current'), 'true');

  await card.getByRole('button', { name: 'Resolve', exact: true }).click();
  await row(2).waitFor({ state: 'detached' });
  assert.deepEqual(await sidebarOrder(), ['#1']);
  await page.locator('#resolvedTab').click();
  assert.deepEqual(await sidebarOrder(), ['#3', '#2']);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).threads.map(thread => thread.id), ['1', '2', '3']);
});

test('the sidebar renders Markdown in summaries and reply previews', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const at = '2026-01-01T10:00:00Z';
  const editedAt = '2026-01-01T10:02:00Z';
  const opening = [
    'Use `Idempotency-Key` with <em>literal</em> and `unmatched.',
    '- First `item`',
    '- Next',
    '3. Confirm',
    '4. Retry',
    '```js',
    'return key;',
    'send(key);',
    '```',
  ].join('\n');
  const longCode = 'Idempotency-Key-'.repeat(15);
  const longMessage = '`' + longCode + '` followed by more text';
  const threads = [
    [
      { author: 'user', text: opening, at, editedAt },
      { author: 'user', text: 'Keep `Idempotency-Key`.\n1. Confirm\n2. Retry', at: editedAt, editedAt },
    ],
    [
      { author: 'user', text: longMessage, at },
      { author: 'agent', text: longMessage, at: editedAt },
    ],
  ].map((messages, index) => ({
    id: String(index + 1), pageId: 'board', status: 'submitted', history: [], messages,
    anchor: { kind: 'board', x: 0.2 + index * 0.4, y: 0.4, label: 'Board' },
  }));
  const state = join(root, '.visual-canvas');
  await mkdir(state, { recursive: true });
  await writeFile(join(state, 'threads.json'), JSON.stringify({ threads }));
  await page.goto(origin);

  const row = page.locator('#threadscroll [data-thread="1"]');
  const summary = row.locator('.summary');
  const preview = row.locator('.preview');
  assert.equal(await summary.textContent(),
    'Edited by You · Use Idempotency-Key with <em>literal</em> and `unmatched. • First item • Next 3. Confirm 4. Retry return key; send(key);');
  assert.deepEqual(await summary.locator('code').allTextContents(), ['Idempotency-Key', 'item', 'return key; send(key);']);
  assert.equal(await summary.locator('em').count(), 0);
  assert.equal(await preview.textContent(), 'You (edited by You): Keep Idempotency-Key. 1. Confirm 2. Retry');
  assert.deepEqual(await preview.locator('code').allTextContents(), ['Idempotency-Key']);

  const longRow = page.locator('#threadscroll [data-thread="2"]');
  for (const [selector, prefix, limit, lines] of [['.summary', '', 180, 3], ['.preview', 'Agent: ', 122, 1]]) {
    const snippet = longRow.locator(selector);
    const clipped = longCode.slice(0, limit);
    assert.equal(await snippet.textContent(), prefix + clipped + '…');
    assert.deepEqual(await snippet.locator('code').allTextContents(), [clipped]);
    assert.equal(await snippet.evaluate(text =>
      Math.round(text.clientHeight / parseFloat(getComputedStyle(text).lineHeight))), lines);
  }
  await row.click();
  assert.equal(await row.getAttribute('aria-current'), 'true');
  await page.locator('#floating .message code').getByText('Idempotency-Key', { exact: true }).first().waitFor();
});

async function longThreadList(t, openCount) {
  const { page, origin, root } = await demo(t);
  const threads = Array.from({ length: 22 }, (_, index) => {
    const at = new Date(Date.UTC(2026, 0, index === 1 ? 23 : index + 1)).toISOString();
    return {
      id: String(index + 1), pageId: 'board', status: index < openCount ? 'submitted' : 'completed',
      history: [{ author: 'user', status: 'submitted', at }],
      anchor: { kind: 'board', x: .2 + index * .03, y: .4, label: 'Board' },
      messages: [{ author: 'user', text: 'Note ' + (index + 1), at }],
    };
  });
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads }));
  await page.goto(origin);
  return { page, root, origin };
}

test('remote resolution moves the selected row into view even in a long list', { skip }, async t => {
  const { page, root } = await longThreadList(t, 2);
  const rows = page.locator('#threadscroll .threadhead');
  const row = rows.and(page.locator('[data-thread="2"]'));
  await row.waitFor();
  await page.locator('#threadscroll').evaluate(list => {
    window.sidebarMoves = [];
    const seen = new WeakSet();
    new MutationObserver(() => {
      for (const animation of list.getAnimations({ subtree: true })) {
        const frames = animation.effect.getKeyframes();
        if (!seen.has(animation) && frames.some(frame => frame.translate || frame.transform)) {
          seen.add(animation);
          window.sidebarMoves.push({ id: animation.effect.target.dataset.thread, frames });
        }
      }
    }).observe(list, { childList: true });
  });
  const moves = () => page.evaluate(() => window.sidebarMoves);
  await row.click();
  await page.locator('#resolvedTab').click();
  await rows.first().click();
  await page.locator('#openTab').click();
  await row.click();
  const card = page.locator('#floating');
  const reply = card.getByRole('textbox', { name: 'Reply to thread 2' });
  await reply.fill('One more note');
  await reply.press('Control+Enter');
  await card.getByText('One more note', { exact: true }).waitFor();
  assert.deepEqual(await moves(), []);
  const resolve = card.getByRole('button', { name: 'Resolve', exact: true });
  const reopen = card.getByRole('button', { name: 'Reopen', exact: true });
  await updateThread(root, { action: 'status', id: '2', status: 'completed', revision: 1 }, 'agent');
  await reopen.waitFor();
  assert.equal(await page.locator('#resolvedTab').getAttribute('aria-pressed'), 'true');
  assert.equal(await rows.first().getAttribute('data-thread'), '2');
  const sidebarMoves = await moves();
  assert.equal(sidebarMoves.length, 1, 'the selected row moves into the Resolved tab');
  assert.equal(sidebarMoves[0].id, '2');
  const [{ frames }] = sidebarMoves;
  assert.notEqual(frames[0].translate ?? frames[0].transform, frames.at(-1).translate ?? frames.at(-1).transform);

  await page.locator('#openTab').click();
  const oldest = rows.and(page.locator('[data-thread="1"]'));
  await oldest.click();
  await updateThread(root, { action: 'status', id: '1', status: 'completed', revision: 0 }, 'agent');
  await reopen.waitFor();
  assert.equal(await rows.last().getAttribute('data-thread'), '1');
  assert.equal((await moves()).length, 2);
  const inView = () => oldest.evaluate(async row => {
    await Promise.all(row.getAnimations().map(animation => animation.finished));
    const bounds = row.closest('#threadscroll').getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    return top >= bounds.top && bottom <= bounds.bottom;
  });
  assert.ok(await inView(), 'the resolved row lands inside the sidebar');

  await reopen.click();
  await resolve.waitFor();
  assert.equal((await moves()).length, 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await updateThread(root, { action: 'status', id: '1', status: 'completed', revision: 2 }, 'agent');
  await reopen.waitFor();
  assert.equal(await page.locator('#resolvedTab').getAttribute('aria-pressed'), 'true');
  assert.equal((await moves()).length, 2);
  assert.ok(await inView());
});

test('resolving a thread animates it out of Open and preserves the review position', { skip }, async t => {
  const { page, origin } = await longThreadList(t, 22);
  const list = page.locator('#threadscroll');
  const board = page.locator('#canvas');
  const row = id => list.locator(`[data-thread="${id}"]`);
  const card = page.locator('#floating');
  const open = page.locator('#openTab');
  const resolved = page.locator('#resolvedTab');
  const resolve = card.getByRole('button', { name: 'Resolve', exact: true });
  const reopen = card.getByRole('button', { name: 'Reopen', exact: true });
  await row(12).evaluate(node => node.scrollIntoView({ block: 'center' }));
  await row(12).click();
  await list.evaluate(node => {
    window.resolveExits = new Set();
    const observe = () => {
      for (const animation of document.getAnimations()) {
        const { target } = animation.effect;
        if (target?.id !== 'floating' && !node.contains(target)) continue;
        const frames = animation.effect.getKeyframes();
        if (Number(frames[0]?.opacity) > Number(frames.at(-1)?.opacity)) {
          window.resolveExits.add(target.id === 'floating' ? 'conversation' : 'row');
        }
      }
      requestAnimationFrame(observe);
    };
    requestAnimationFrame(observe);
  });
  const exits = () => page.evaluate(() => [...window.resolveExits].sort());
  const reply = card.getByRole('textbox', { name: 'Reply to thread 12' });
  await reply.fill('One more note');
  await reply.press('Control+Enter');
  await card.getByText('One more note', { exact: true }).waitFor();
  assert.deepEqual(await exits(), []);
  await reply.fill('Unsaved follow-up');
  await board.evaluate(node => { node.scrollTop = 80; });
  const scrollTop = node => node.evaluate(element => element.scrollTop);
  const sidebarTop = await scrollTop(list);
  const boardTop = await scrollTop(board);
  assert.ok(sidebarTop > 0 && boardTop > 0);
  await resolve.press('Enter');
  await page.waitForFunction(() => document.querySelector('#resolvedCount').textContent === '1');
  assert.equal(await open.getAttribute('aria-pressed'), 'true');
  await row(12).waitFor({ state: 'detached' });
  await card.waitFor({ state: 'hidden' });
  await page.waitForURL(origin + '/');
  assert.equal(await scrollTop(list), sidebarTop);
  assert.equal(await scrollTop(board), boardTop);
  assert.deepEqual(await exits(), ['conversation', 'row']);
  assert.equal(await page.getByRole('button', { name: 'Open thread 12', exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement === document.body), false);

  await resolved.click();
  await row(12).click();
  assert.equal(await reply.evaluate(node => node.value), 'Unsaved follow-up');
  await page.evaluate(() => window.resolveExits.clear());
  await reopen.click();
  await resolve.waitFor();
  assert.equal(await open.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await exits(), []);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.resolveExits.clear());
  await resolve.click();
  await row(12).waitFor({ state: 'detached' });
  await card.waitFor({ state: 'hidden' });
  assert.equal(await open.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await exits(), []);
});

test('switching resolved threads on the board animates each new selection', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const threads = ['2', '3'].map(id => ({
    id, pageId: 'board', status: 'completed', history: [],
    anchor: { kind: 'board', x: .2 * Number(id), y: .4, label: 'Board' },
    messages: [{ author: 'user', text: 'Note ' + id, at: '2026-01-01T10:00:00Z' }],
  }));
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads }));
  await page.goto(origin);
  await page.locator('#resolvedTab').click();
  const card = page.locator('#floating');
  const pins = () => page.locator('.pin').evaluateAll(nodes => nodes.map(node => node.dataset.thread));
  await page.locator('.threadhead[data-thread="2"]').waitFor();
  assert.deepEqual(await pins(), []);
  async function select(id, animated) {
    const moving = await page.locator('.threadhead[data-thread="' + id + '"]').evaluate(row => {
      row.click();
      return document.querySelector('#floating').getAnimations().some(animation =>
        animation.effect.getKeyframes().some(frame => frame.translate));
    });
    assert.equal(moving, animated);
    assert.deepEqual(await pins(), [String(id)]);
    await card.getByText('Note ' + id, { exact: true }).waitFor();
    await waitForThreadAnimation(card);
  }
  await select(2, true);
  await select(3, true);
  await select(2, true);
  await select(2, false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await select(3, false);
  await page.keyboard.press('Escape');
  assert.deepEqual(await pins(), []);
  await select(2, false);
  await card.getByRole('button', { name: 'Reopen' }).click();
  await card.getByRole('button', { name: 'Resolve', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#resolvedTab').click();
  assert.deepEqual(await pins(), ['2']);
});

test('board thread jumps expand from the preview after reveal and shrink back on return', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const threads = [{
    id: '1', pageId: 'studio-settings', status: 'submitted', history: [],
    anchor: { kind: 'html', surface: 'frame', element: '#title', x: .5, y: .5,
      elementX: .5, elementY: .5, label: 'Studio settings', quote: 'Studio settings' },
    messages: [{ author: 'user', text: 'Adjust this title', at: '2026-01-01T10:00:00Z' }],
  }];
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads }));
  await watchNavigation(page);
  await page.goto(origin);
  const row = page.locator('.threadhead');
  await row.waitFor();
  assert.equal(await page.evaluate(() => window.moves.length), 0);
  const preview = await page.locator('[data-preview="studio-settings"]').boundingBox();
  const canvas = await page.locator('#canvas').boundingBox();
  const bounds = [preview.y - canvas.y, canvas.width - preview.x - preview.width,
    page.viewportSize().height - preview.y - preview.height, preview.x];
  await row.click();
  const enter = await movement(page, 1);
  assert.equal(enter.revealed, true);
  assert.equal(enter.conversationHidden, true);
  await page.locator('#floating').waitFor();
  await checkSettledConversation(page);
  assert.equal(page.url(), origin + '/?page=studio-settings&thread=1');
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Close conversation');
  for (const [index, inset] of bounds.entries()) {
    assert.ok(Math.abs(enter.clip[0].clipPath.match(/[\d.]+/g)[index] - inset) < 1);
  }
  await row.click();
  assert.equal(await page.evaluate(() => window.moves.length), 1);
  await page.goBack();
  const exit = await movement(page, 2);
  assert.equal(exit.clip.at(-1).clipPath, enter.clip[0].clipPath);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await row.click();
  await page.locator('#backBtn').click();
  await page.locator('.board-view').waitFor();
  assert.equal(await page.evaluate(() => window.moves.length), 2);
});

async function waitForThreadAnimation(card) {
  await card.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
}

async function checkSettledConversation(page) {
  await page.waitForFunction(() => !document.activeViewTransition);
  const card = page.locator('#floating');
  await waitForThreadAnimation(card);
  assert.equal(await page.evaluate(() => window.threadOpenedAfterNavigation), true);
  const settled = await card.boundingBox();
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  assert.deepEqual(await card.boundingBox(), settled);
}

async function watchNavigation(page) {
  await page.addInitScript(() => {
    if (window !== top) return;
    window.moves = [];
    document.addEventListener('transitionstart', event => {
      if (event.target.id === 'floating' && event.propertyName === 'translate' && !event.target.hidden) {
        window.threadOpenedAfterNavigation = !document.activeViewTransition;
      }
    });
    let revealed = false;
    window.addEventListener('message', event => {
      if (event.data?.type === 'canvas:revealed') revealed = true;
    });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = update => {
      const transition = start(update);
      transition.ready.then(async () => {
        await Promise.resolve();
        const frames = target => document.getAnimations().find(animation =>
          animation.id === 'navigation' && (animation.effect.pseudoElement ?? animation.effect.target) === target
        )?.effect.getKeyframes();
        window.moves.push({
          old: frames('::view-transition-old(page)'),
          new: frames(document.querySelector('.page-layer')),
          clip: frames(document.querySelector('#canvas')) ?? frames('::view-transition-image-pair(page)'),
          revealed,
          conversationHidden: document.querySelector('#floating').hidden,
        });
      }, () => {});
      return transition;
    };
  });
}

async function movement(page, count) {
  await page.waitForFunction(n => window.moves.length === n, count, { timeout: 1800 });
  await page.waitForFunction(() => !document.activeViewTransition);
  return page.evaluate(() => window.moves.at(-1));
}

test('navigation scales page content between its full size and the visible preview', { skip }, async t => {
  for (const mobile of [false, true]) {
    const { page, origin } = await demo(t, mobile);
    if (!mobile) await page.setViewportSize({ width: 2504, height: 962 });
    await page.goto(origin);
    for (const id of ['lake-walk', 'studio-settings']) {
      const preview = page.locator('[data-preview="' + id + '"] iframe');
      await preview.scrollIntoViewIfNeeded();
      const thumbnail = await preview.boundingBox();
      const photoTop = frame => frame.contentFrame().locator('#landscape').evaluate(node => node.getBoundingClientRect().top);
      const checkPhoto = id === 'lake-walk';
      const top = checkPhoto && await photoTop(preview);
      const enter = await sample('[data-page="' + id + '"]');
      const frame = page.locator('.frame-wrapper iframe');
      if (checkPhoto) assert.equal(await photoTop(frame), top);
      check(enter, thumbnail, await frame.boundingBox());
      if (id === 'studio-settings') await page.getByRole('button', { name: 'Zoom in' }).click();
      const outgoing = await frame.boundingBox();
      const exit = await sample('#home');
      assert.equal(exit.opacity, '1');
      check(exit, await preview.boundingBox(), outgoing);

      function check({ scale, progress, x, y }, small, large) {
        const width = id === 'lake-walk' ? Math.min(860, large.width) : large.width;
        const center = large.x + large.width / 2;
        const between = (start, end) => start + (end - start) * progress;
        assert.ok(progress > 0 && progress < 1);
        assert.ok(Math.abs(width * scale - between(width, small.width)) < 1, id + ' width');
        assert.ok(Math.abs(center * scale + x - between(center, small.x + small.width / 2)) < 1, id + ' center');
        assert.ok(Math.abs(large.y * scale + y - between(large.y, small.y)) < 1, id + ' top');
      }
    }

    async function sample(selector) {
      const result = await page.evaluate(async selector => {
        const bounds = () => document.querySelector('#canvas').getBoundingClientRect();
        const before = bounds();
        document.querySelector(selector).click();
        await document.activeViewTransition.ready;
        const layer = document.querySelector('.page-layer');
        const moves = document.getAnimations().filter(a => a.id === 'navigation');
        for (const move of moves) {
          move.pause();
          move.currentTime = layer ? 60 : 95;
        }
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const style = layer ? getComputedStyle(layer) : getComputedStyle(document.documentElement, '::view-transition-old(page)');
        const { opacity } = style;
        const { a: scale, e, f } = new DOMMatrix(style.transform);
        const box = layer ? bounds() : before;
        const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
        const x = e + (1 - scale) * (box.left + ox);
        const y = f + (1 - scale) * (box.top + oy);
        const { progress } = moves[0].effect.getComputedTiming();
        for (const move of moves) move.finish();
        return { scale, x, y, opacity, progress: layer ? 1 - progress : progress };
      }, selector);
      await page.waitForFunction(() => !document.activeViewTransition);
      return result;
    }
  }
});

test('outgoing snapshots hold their last frame until the browser removes them', { skip }, async t => {
  const { page, origin } = await demo(t);
  await page.goto(origin);
  await page.locator('.board-view').waitFor();
  async function navigate(selector) {
    const progress = await page.evaluate(async selector => {
      document.querySelector(selector).click();
      await document.activeViewTransition.ready;
      // Keep the snapshots on screen one frame past the end of navigation.
      const hold = document.documentElement.animate({ opacity: [1, 1] }, {
        pseudoElement: '::view-transition-group(header)', duration: 1000,
      });
      hold.pause();
      const moves = document.getAnimations().filter(a => a.id === 'navigation');
      for (const move of moves) move.finish();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const snapshots = moves.filter(a => a.effect.pseudoElement);
      const values = snapshots.map(a => a.effect.getComputedTiming().progress);
      hold.cancel();
      return values;
    }, selector);
    assert.ok(progress.length && progress.every(value => value === 1), selector);
    await page.waitForFunction(() => !document.activeViewTransition);
    assert.equal(await page.evaluate(() => document.getAnimations().some(a => a.id === 'navigation')), false);
  }
  await navigate('[data-page="lake-walk"]');
  await page.locator('#boardBtn').click();
  await navigate('[data-page="studio-settings"]');
  await navigate('#home');
});

async function pauseNavigation(page, id, time) {
  await page.evaluate(async ({ id, time }) => {
    document.querySelector('[data-page="' + id + '"]').click();
    await document.activeViewTransition.ready;
    for (const animation of document.getAnimations()) {
      if (animation.id !== 'navigation') continue;
      animation.pause();
      animation.currentTime = time;
    }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, { id, time });
  assert.ok(await page.evaluate(() => !!document.activeViewTransition));
}

test('the first stationary click reaches only visible iframe content during navigation', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  for (const file of ['lake-walk.html', 'search-comparison.html']) {
    await writeFile(join(root, file), `<button style="position:fixed;inset:0">Ready</button>
      <script>document.querySelector('button').onclick = event => event.target.textContent = String(event.isTrusted)</script>`);
  }
  for (const visible of [true, false]) {
    await page.goto(origin);
    await page.locator('.board-view').waitFor();
    for (const id of ['lake-walk', 'search-comparison']) {
      const covered = id === 'lake-walk' ? [940, 850] : [50, 400];
      await page.mouse.move(...(visible ? [500, 400] : covered));
      await pauseNavigation(page, id, 90);
      // The isolated frame paints independently of the paused parent animation.
      const button = page.frameLocator('.frame-wrapper iframe').locator('button');
      await button.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.mouse.down();
      await page.mouse.up();
      if (visible) await button.filter({ hasText: 'true' }).waitFor();
      assert.equal(await button.innerText(), visible ? 'true' : 'Ready', id);
      await page.evaluate(() => document.getAnimations().filter(a => a.id === 'navigation').forEach(a => a.finish()));
      await page.waitForFunction(() => !document.activeViewTransition);
    }
  }
});

test('page switches slide in workspace order and browser Back reverses direction', { skip }, async t => {
  const { page, origin } = await demo(t);
  await watchNavigation(page);
  await page.goto(origin + '/?page=lake-walk');
  await page.locator('#boardBtn').click();
  await page.locator('[data-page="studio-settings"]').click();
  const forward = await movement(page, 1);
  assert.equal(forward.new[0].transform, 'translateX(100%)');
  assert.equal(forward.old.at(-1).transform, 'translateX(-100%)');
  await page.goBack();
  const backward = await movement(page, 2);
  assert.equal(backward.new[0].transform, 'translateX(-100%)');
  assert.equal(backward.old.at(-1).transform, 'translateX(100%)');
});

test('a scrolled document reaches the top as it shrinks back into its preview', { skip }, async t => {
  for (const mobile of [false, true]) {
    const { page, origin } = await demo(t, mobile);
    await page.goto(origin + '/?page=lake-walk');
    const frame = await page.locator('.frame-wrapper iframe').elementHandle();
    const doc = await frame.contentFrame();
    await doc.locator('#landscape').waitFor();
    await page.evaluate(() => {
      window.addEventListener('message', ({ data }) => {
        if (data?.type === 'canvas:layout' && data.scroll.y > 0) window.scrolled = true;
      });
    });
    const start = await doc.evaluate(() => { scrollTo(0, 500); return scrollY; });
    assert.ok(start > 0);
    await page.waitForFunction(() => window.scrolled);
    await page.evaluate(async () => {
      document.querySelector('#home').click();
      await document.activeViewTransition.ready;
      window.seek = time => {
        for (const move of document.getAnimations().filter(a => a.id === 'navigation')) {
          move.pause();
          move.currentTime = time;
        }
      };
      window.seek(50);
    });
    await doc.waitForFunction(start => scrollY > 0 && scrollY < start, start);
    await page.evaluate(() => window.seek(200));
    await doc.waitForFunction(() => scrollY === 0);
    if (mobile) await page.locator('#canvas').dispatchEvent('wheel');
    else await page.evaluate(() => document.getAnimations().filter(a => a.id === 'navigation').forEach(a => a.finish()));
    await page.waitForFunction(() => !document.activeViewTransition);
    assert.equal(await page.locator('.page-layer.returning').count(), 0);
    assert.ok(await page.locator('[data-preview="lake-walk"]').isVisible());
  }
});

test('returning to a lower row on a phone shrinks into the visible preview', { skip }, async t => {
  const { page, origin } = await demo(t, true);
  await watchNavigation(page);
  await page.goto(origin + '/?page=mixing-desk');
  await page.locator('.document-view').waitFor();
  await page.locator('#home').click();
  const exit = await movement(page, 1);
  const preview = await page.locator('[data-preview="mixing-desk"]').boundingBox();
  assert.ok(preview.y < page.viewportSize().height);
  const top = (await page.locator('.top').boundingBox()).height;
  assert.ok(Math.abs(exit.clip.at(-1).clipPath.match(/[\d.]+/)[0] - (preview.y - top)) < 1);
});

test('a later board choice supersedes a pending capture and unsupported browsers still navigate', { skip }, async t => {
  const { page, origin } = await demo(t);
  await page.goto(origin);
  await page.locator('.board-view').waitFor();
  await page.evaluate(() => {
    document.querySelector('[data-page="studio-settings"]').click();
    document.querySelector('[data-page="lake-walk"]').click();
  });
  await page.locator('.document-view').waitFor();
  await page.waitForFunction(() => !document.activeViewTransition);
  assert.equal(page.url(), origin + '/?page=lake-walk');
  await page.evaluate(() => { document.startViewTransition = undefined; });
  await page.goBack();
  await page.locator('.board-view').waitFor();
  assert.equal(page.url(), origin + '/');
});

test('clicking a moving pin opens its thread during board zoom', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const threads = [{
    id: '1', pageId: 'studio-settings', status: 'submitted', history: [],
    anchor: { kind: 'point', x: 0.3, y: 0.4, label: 'Settings' },
    messages: [{ author: 'user', text: 'Question', at: '2026-01-01T10:00:00Z' }],
  }];
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads }));
  await page.goto(origin);
  await page.locator('.board-view').waitFor();
  await pauseNavigation(page, 'studio-settings', 80);
  await page.getByRole('button', { name: 'Open thread 1' }).click();
  assert.equal(new URL(page.url()).searchParams.get('thread'), '1');
});

test('thread navigation keeps the author visible and returns to the board after closing pins', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  const threads = ['user', 'agent'].map((author, index) => ({
    id: String(index + 1), pageId: 'studio-settings', status: 'submitted', history: [],
    anchor: { kind: 'point', x: 0.3 + index * 0.4, y: 0.4, label: 'Settings' },
    messages: [
      { author, text: 'Question ' + 'x'.repeat(160), at: '2026-01-01T10:00:00Z' },
      { author: index ? 'user' : 'agent', text: 'Detailed reply\n'.repeat(80), at: '2026-01-01T10:01:00Z' },
    ],
  }));
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads }));
  await page.goto(origin + '/?thread=2');
  await page.locator('#floating').getByText('Detailed reply', { exact: false }).waitFor();
  await page.locator('.canvas-view .pin.selected[data-thread="2"]').waitFor();
  const home = page.getByRole('link', { name: 'Visual Canvas' });
  assert.equal(await home.getAttribute('href'), '/');
  assert.ok(await home.locator('img').evaluate(img => img.naturalWidth > 0 && img.src === document.querySelector('link[rel=icon]').href));
  const replyDraft = page.getByRole('textbox', { name: 'Reply to thread 2' });
  await replyDraft.fill('Keep this reply');
  await home.click();
  await page.getByRole('heading', { name: 'Field notes' }).waitFor();
  assert.equal(page.url(), origin + '/');
  await page.goBack();
  assert.equal(await replyDraft.evaluate(node => node.value), 'Keep this reply');
  await page.goto(origin + '/?page=studio-settings&thread=99');
  await page.locator('.canvas-view .pin').first().waitFor();
  assert.equal(await page.locator('#floating').isVisible(), false);
  await page.locator('#backBtn').click();
  await page.getByRole('button', { name: 'Studio settings', exact: true }).click();
  const card = page.locator('#floating');
  const visibleAuthors = () => card.locator('.message-head b').evaluateAll(names =>
    names.filter(name => {
      const { x, y, width, height } = name.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) === name;
    }).map(name => name.textContent));
  for (const { id, messages } of threads) {
    await page.getByRole('button', { name: 'Open thread ' + id }).click();
    assert.equal(new URL(page.url()).searchParams.get('thread'), id);
    const timeline = card.locator('.timeline');
    await checkTimelineBottom(timeline);
    await timeline.evaluate(node => { node.scrollTop = 0; });
    await card.locator('.reply').fill('Draft ' + id);
    await page.goBack();
    await card.waitFor({ state: 'hidden' });
    await page.goForward();
    assert.equal(await page.getByRole('textbox', { name: 'Reply to thread ' + id }).evaluate(node => node.value), 'Draft ' + id);
    await checkTimelineBottom(timeline);
    const controls = card.locator('.thread-controls');
    await waitForThreadAnimation(card);
    const position = await controls.boundingBox();
    const authors = messages.map(message => message.author === 'user' ? 'You' : 'Agent');
    const row = page.locator('.thread.selected .threadhead');
    assert.equal(await row.locator('.message-head b').innerText(), authors[0]);
    assert.equal(await row.locator('time').getAttribute('datetime'), messages[0].at);
    assert.equal(await row.locator('.number').innerText(), '#' + id);
    assert.ok(await row.evaluate(node => node.scrollWidth <= node.clientWidth));
    for (const [selector, lines] of [['.summary', 3], ['.preview', 1]]) {
      const visibleLines = await row.locator(selector).evaluate(text =>
        Math.round(text.clientHeight / parseFloat(getComputedStyle(text).lineHeight)));
      assert.equal(visibleLines, lines);
    }
    await timeline.evaluate(node => { node.scrollTop = 0; });
    assert.deepEqual(await visibleAuthors(), authors);
    await timeline.evaluate(node => { node.scrollTop = node.scrollHeight / 2; });
    assert.deepEqual(await visibleAuthors(), [authors[1]]);
    assert.deepEqual(await controls.boundingBox(), position);
    assert.ok(await card.evaluate(node => node.scrollHeight <= node.clientHeight));
    const reply = await card.locator('.reply-row').boundingBox();
    const panel = await card.boundingBox();
    assert.ok(position.y >= panel.y && reply.y + reply.height <= panel.y + panel.height);
    await card.getByRole('button', { name: 'Close conversation' }).click();
    await page.waitForURL(origin + '/?page=studio-settings');
  }
  await page.locator('.threadhead').first().click();
  await waitForThreadAnimation(card);
  await checkFirstLineVisible(card.locator('.timeline .comment-text').last(), { fade: 24, long: true });
  await page.evaluate(() => {
    document.querySelector('#commentBtn').click();
    document.querySelector('.canvas-view').click();
    document.querySelector('#newText').value = 'Keep this draft';
  });
  await page.waitForURL(origin + '/?page=studio-settings');
  assert.equal(await page.getByRole('textbox', { name: 'New comment' }).evaluate(node => node.value), 'Keep this draft');
  await page.keyboard.press('Escape');
  await page.goBack();
  assert.equal(page.url(), origin + '/');
  await page.locator('.board-view').waitFor();
});

test('immediate submission preserves the image target and ignores canceled drafts', { skip }, async (t) => {
  const { page, origin } = await demo(t);
  await page.goto(origin + '/?page=lake-walk');
  const frame = page.locator('.document-view iframe').contentFrame();
  const photo = frame.locator('#landscape');
  await photo.evaluate((image) => image.decode());
  const box = await photo.boundingBox();
  const submit = async (text, offset, close) => {
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await page.evaluate(({ x, y, text, close }) => {
      document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', {
        bubbles: true, detail: 1, clientX: x, clientY: y,
      }));
      const editor = document.querySelector('#newText');
      editor.value = text;
      for (let i = 0; i < 2; i++) {
        editor.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, key: 'Enter' }));
      }
      if (close) document.querySelector(close).click();
    }, { x: box.x + box.width * offset, y: box.y + box.height / 2, text, close });
  };
  const threads = async () => (await (await page.request.get(origin + '/api/threads')).json()).threads;
  await submit('Fast image', 0.5);
  await page.getByRole('button', { name: 'Thread details' }).click();
  await checkDetailsHeader(page, 1, 'Submitted');
  const [first] = await threads();
  assert.equal(first.anchor.kind, 'image');
  assert.equal(first.anchor.element, '#landscape');
  assert.match(first.anchor.crop, /^data:image\/png;base64,/);
  await page.keyboard.press('Escape');
  const silenceFrame = async () => {
    await page.locator('.document-view iframe').evaluate((iframe) => {
      iframe.srcdoc = '<body>Static page</body>';
    });
    await frame.getByText('Static page').waitFor();
  };
  await silenceFrame();
  await submit('Canceled', 0.3, '#cancelNew');
  await submit('Left page', 0.7, '#backBtn');
  await page.getByRole('heading', { name: 'Field notes' }).waitFor();
  await page.getByRole('button', { name: 'A walk by the lake', exact: true }).click();
  await silenceFrame();
  await submit('Fallback', 0.3);
  await page.getByRole('button', { name: 'Thread details' }).click();
  await checkDetailsHeader(page, 2, 'Submitted');
  await page.keyboard.press('Escape');
  assert.deepEqual((await threads()).map(({ pageId, anchor, messages }) =>
    [pageId, anchor.kind, messages[0].text]), [
    ['lake-walk', 'image', 'Fast image'],
    ['lake-walk', 'point', 'Fallback'],
  ]);
});

test('desktop canvas pans with Space and returns to fit', { skip }, async (t) => {
  const { page, origin } = await demo(t);
  await page.goto(origin + '/?page=studio-settings');
  const design = page.locator('.canvas-design');
  const before = await design.boundingBox();
  await page.locator('#commentBtn').click();
  await waitForOverlayPaint(page);
  await page.mouse.click(440, 250);
  await page.locator('.pending-pin').waitFor();
  const markers = page.getByRole('button', { name: 'Comment markers on canvas' });
  await markers.click();
  assert.equal(await page.locator('.pin:visible, #floating:visible').count(), 0);
  await page.locator('#commentBtn').click();
  await markers.click();
  assert.equal(await page.locator('#commentBtn').getAttribute('aria-pressed'), 'false');
  const panel = await page.locator('#panel').boundingBox();
  assert.ok(before.x + before.width <= panel.x);
  await page.locator('#canvas').focus();
  await page.keyboard.down('Space');
  await page.mouse.move(440, 250);
  await page.mouse.down();
  await page.mouse.move(520, 320, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  const moved = await design.boundingBox();
  assert.ok(Math.abs(moved.x - before.x - 80) <= 1);
  assert.ok(Math.abs(moved.y - before.y - 70) <= 1);
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  assert.deepEqual(await design.boundingBox(), before);
});

test('mobile Threads consumes outside taps over board cards and tracks header pulls', { skip }, async t => {
  const { page, origin } = await demo(t, true);
  await page.goto(origin);
  const toggle = page.locator('#threadsBtn');
  const drawer = page.locator('#panel');
  const card = page.locator('.board-preview').first();
  await card.evaluate(node => node.scrollIntoView({ block: 'start' }));
  const board = page.url();
  await toggle.tap();
  await page.touchscreen.tap(195, 120);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  await drawer.waitFor({ state: 'hidden' });
  assert.equal(page.url(), board);
  assert.ok(await toggle.evaluate(node => node === document.activeElement));

  await toggle.tap();
  await page.locator('#resolvedTab').tap();
  assert.equal(await page.locator('#resolvedTab').getAttribute('aria-pressed'), 'true');
  const { y } = await drawer.boundingBox();
  const session = await page.context().newCDPSession(page);
  const touch = (type, dy) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: dy === undefined ? [] : [{ x: 160, y: y + 10 + dy }],
  });
  const waitForTop = top => page.waitForFunction(expected =>
    Math.abs(document.querySelector('#panel').getBoundingClientRect().top - expected) < 2, top);
  for (const [distance, end] of [[25, 'touchEnd'], [130, 'touchCancel'], [130, 'touchEnd']]) {
    await touch('touchStart', 0);
    await touch('touchMove', distance);
    await waitForTop(y + distance);
    await touch(end);
    if (end === 'touchCancel' || distance === 25) await waitForTop(y);
  }
  await drawer.waitFor({ state: 'hidden' });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.ok(await toggle.evaluate(node => node === document.activeElement));
});

test('mobile Threads switches pages without covering the conversation or losing its history', { skip }, async t => {
  const { page, origin, root } = await demo(t, true);
  const threads = ['lake-walk', 'mixing-desk'].map((pageId, index) => ({
    id: String(index + 1), pageId, status: 'submitted', history: [],
    anchor: { kind: 'point', x: 0.5, y: 0.5, label: pageId },
    messages: [{ author: 'user', text: pageId, at: '2026-01-01T10:00:00Z' }],
  }));
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads }));
  await watchNavigation(page);
  await page.goto(origin + '/?thread=1');
  const reply = page.getByRole('textbox', { name: 'Reply to thread 1' });
  await reply.fill('Keep this draft');
  const firstThread = page.url();
  const toggle = page.locator('#threadsBtn');
  await toggle.tap();
  await page.evaluate(() => {
    window.addEventListener('click', () => {
      window.visibleSheets = [...document.querySelectorAll('#panel, #floating')]
        .filter(sheet => sheet.getClientRects().length).map(sheet => sheet.id);
    }, { once: true });
  });
  await page.locator('#close').tap();
  assert.deepEqual(await page.evaluate(() => window.visibleSheets), ['floating']);
  assert.equal(await reply.evaluate(node => node.value), 'Keep this draft');
  await toggle.tap();
  const frame = page.frameLocator('.document-view iframe').locator('body');
  await frame.evaluate(() => window.addEventListener('click', () => window.tapped = true, true));
  await page.touchscreen.tap(195, 110);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await frame.evaluate(() => !!window.tapped), false);
  assert.equal(page.url(), firstThread);
  await reply.waitFor();
  assert.equal(await reply.evaluate(node => node.value), 'Keep this draft');
  await toggle.tap();
  await page.locator('.threadhead[data-thread="2"]').tap();
  await page.getByRole('textbox', { name: 'Reply to thread 2' }).waitFor();
  assert.equal(await page.evaluate(() => window.moves.at(-1).conversationHidden), true);
  await checkSettledConversation(page);
  await page.goBack();
  assert.equal(page.url(), firstThread);
  assert.equal(await reply.evaluate(node => node.value), 'Keep this draft');
  assert.equal(await page.evaluate(() => window.moves.at(-1).conversationHidden), true);
  await checkSettledConversation(page);
  await page.touchscreen.tap(4, 300);
  await page.locator('#floating').waitFor({ state: 'hidden' });
  assert.equal(new URL(page.url()).searchParams.has('thread'), false);
});

test('mobile reviewer can post by touch, pan and pinch', { skip }, async (t) => {
  const { page: phone, origin, root } = await demo(t, true);
  const title = 'Mixing desk for the live recording of an evening by the lake';
  const path = join(root, 'canvas.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  manifest.pages.find((page) => page.id === 'mixing-desk').title = title;
  await writeFile(path, JSON.stringify(manifest));
  await phone.goto(origin + '/?page=mixing-desk');
  await checkDocument(phone, title, false);
  await phone.getByRole('link', { name: 'Visual Canvas' }).tap();
  await phone.getByRole('heading', { name: 'Field notes' }).waitFor();
  await phone.getByRole('button', { name: title, exact: true }).tap();
  const phoneFrame = phone.locator('.document-view iframe');
  assert.equal(await phoneFrame.contentFrame().locator('body').evaluate(() => {
    try { return localStorage.length; } catch { return 'blocked'; }
  }), 'blocked');
  await phone.getByRole('button', { name: 'Place a comment' }).tap();
  await waitForOverlayPaint(phone);
  const phoneFrameBox = await phoneFrame.boundingBox();
  await phone.touchscreen.tap(phoneFrameBox.x + 145, phoneFrameBox.y + 110);
  const editor = phone.getByRole('textbox', { name: 'New comment' });
  await editor.waitFor();
  const boxPhone = await phone.locator('#floating').boundingBox();
  assert.ok(boxPhone.x >= 0 && boxPhone.x + boxPhone.width <= 390);
  assert.ok(boxPhone.y >= 0 && boxPhone.y + boxPhone.height <= 700);
  await editor.fill('Mobile feedback');
  await phone.getByRole('button', { name: 'Add comment' }).tap();
  const mobileReply = phone.getByRole('textbox', { name: 'Reply to thread 1' });
  await mobileReply.waitFor();
  assert.ok(await mobileReply.evaluate(node => node.matches(':focus')));
  await phone.getByRole('button', { name: 'Thread details' }).tap();
  await checkDetailsHeader(phone, 1, 'Submitted');
  await mobileReply.fill('A longer thought. '.repeat(30));
  await phone.waitForFunction(() => {
    const card = document.querySelector('#floating');
    const rect = card.getBoundingClientRect();
    return rect.bottom <= innerHeight && rect.top >= 48 && rect.left >= 0 && rect.right <= innerWidth &&
      card.scrollWidth === card.clientWidth && card.querySelector('.send').getBoundingClientRect().bottom <= rect.bottom;
  });
  await checkPin(phone, 1, phoneFrameBox.x + 145, phoneFrameBox.y + 110);

  await phone.locator('#threadsBtn').tap();
  await phone.getByRole('button', { name: 'Comment markers on canvas' }).tap();
  await phone.locator('#close').tap();
  assert.equal(await phone.locator('.pin:visible, #floating:visible').count(), 0);
  await phone.locator('#threadsBtn').tap();
  await phone.locator('.threadhead').tap();
  await phone.goto(origin + '/?thread=1');
  await phone.locator('#floating').getByText('Mobile feedback').waitFor();
  await checkDocument(phone, title, false);
  await checkPin(phone, 1, phoneFrameBox.x + 145, phoneFrameBox.y + 110);
  await phone.getByRole('button', { name: 'Thread details' }).tap();
  await phone.context().grantPermissions([], { origin });
  await phone.getByRole('button', { name: 'Copy link' }).tap();
  const link = phone.getByRole('textbox', { name: 'Thread link' });
  assert.equal(await link.inputValue(), origin + '/?thread=1');
  assert.ok(await link.evaluate(node => node.readOnly && node.selectionEnd - node.selectionStart === node.value.length));
  assert.equal(await phone.locator('#panel').isVisible(), false);
  assert.equal(await phone.locator('#floating').isVisible(), true);
  await phone.goto(origin + '/?page=studio-settings');
  const phoneDesign = phone.locator('.canvas-design');
  await phoneDesign.waitFor();
  const touch = await phone.context().newCDPSession(phone);
  const gesture = (type, ...points) => touch.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ id, x, y })),
  });
  const initial = await phoneDesign.boundingBox();
  await gesture('touchStart', [100, 260]);
  await gesture('touchMove', [145, 300]);
  await gesture('touchEnd');
  const moved = await phoneDesign.boundingBox();
  assert.ok(Math.abs(moved.x - initial.x - 45) <= 1);
  assert.ok(Math.abs(moved.y - initial.y - 40) <= 1);
  await gesture('touchStart', [125, 260], [225, 260]);
  await gesture('touchMove', [80, 260], [270, 260]);
  await gesture('touchEnd');
  assert.ok((await phoneDesign.boundingBox()).width > moved.width);
});

test('board previews hide scrollbars while opened documents scroll normally', { skip }, async (t) => {
  const { page, root, origin } = await demo(t);
  await writeFile(join(root, 'lake-walk.html'), '<main style="height: 2000px"></main>');
  await page.goto(origin);
  const scrollbar = (frame) => frame.locator('main').evaluate(() => {
    const root = document.scrollingElement;
    return [root.scrollHeight > root.clientHeight, getComputedStyle(root).scrollbarWidth];
  });
  const preview = page.frameLocator('[data-preview="lake-walk"] iframe');
  assert.deepEqual(await scrollbar(preview), [true, 'none']);

  await page.getByRole('button', { name: 'A walk by the lake', exact: true }).click();
  const opened = page.frameLocator('.frame-wrapper iframe');
  assert.deepEqual(await scrollbar(opened), [true, 'auto']);
  await page.waitForFunction(() => !document.activeViewTransition);
  await opened.locator('main').hover({ position: { x: 40, y: 40 } });
  await page.mouse.wheel(0, 400);
  const frame = await page.locator('.frame-wrapper iframe').elementHandle();
  await (await frame.contentFrame()).waitForFunction(() => scrollY > 0);
});

test('document previews and open pages follow system and wrapper themes in place', { skip }, async (t) => {
  const { page, root, origin } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <style>body { height: 2000px } @media (prefers-color-scheme: dark) { input { margin-left: 70px } }</style>
    <div style="height:600px"></div><input id="note">`);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(origin);
  const preview = (id) => page.frameLocator('[data-preview="' + id + '"] iframe');
  const background = (frame) => frame.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);
  const toggle = page.locator('#theme-toggle');
  const mixing = preview('mixing-desk');
  await page.locator('html[data-theme="dark"]').waitFor();
  const dark = await background(mixing);
  await page.emulateMedia({ colorScheme: null });
  await page.locator('html[data-theme="light"]').waitFor();
  const light = await background(mixing);
  assert.notEqual(light, dark);
  await toggle.click();
  assert.equal(await background(mixing), dark);
  assert.equal(await background(preview('lake-walk')), 'rgb(25, 25, 25)');
  assert.equal(await preview('studio-settings').locator('body').evaluate(() =>
    matchMedia('(prefers-color-scheme: dark)').matches), false);

  await page.getByRole('button', { name: 'Finding a field note', exact: true }).click();
  const input = page.frameLocator('.frame-wrapper iframe').locator('#note');
  await input.fill('Draft');
  await input.evaluate(() => scrollTo(0, 400));
  const ink = () => input.evaluate(() => getComputedStyle(document.body).color);
  const darkInk = await ink();
  await page.waitForFunction(() => !document.activeViewTransition);
  const { x, y } = await input.boundingBox();
  await place(page, x + 10, y + 10, /note/i, 'Check input');
  await checkPin(page, 1, x + 10, y + 10);
  await page.keyboard.press('Escape');
  await toggle.click();
  assert.notEqual(await ink(), darkInk);
  assert.equal(await input.inputValue(), 'Draft');
  assert.equal(await input.evaluate(() => scrollY), 400);
  await page.waitForFunction((left) => document.querySelector('.pin')?.getBoundingClientRect().right < left, x);
  await checkPin(page, 1, x - 70 + 10, y + 10);
});

test('comment context identifies repeated controls without collecting form contents', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <article><h1>Account</h1>
    <section><h2>Personal</h2><button>Save</button></section>
    <section><h2>Team <span hidden>private</span></h2>
      <div><button id="save">Save</button></div>
      <div role="group" aria-label="Billing"><textarea aria-label="Memo" id="memo">private</textarea></div>
    </section>
    <section><h2>Billing<span style="opacity:0">private</span></h2><button id="billing">Edit</button></section>
    <section><h2>Shipping</h2><h3 style="opacity:0">private</h3><button id="shipping">Edit</button></section>
    </article>`);
  await page.goto(origin + '/?page=search-comparison');
  for (const [id, selector, label] of [
    [1, '#save', 'Team › Save'], [2, '#memo', 'Billing › Memo'],
    [3, '#billing', 'Billing › Edit'], [4, '#shipping', 'Shipping › Edit'],
  ]) {
    const { x, y } = await page.frameLocator('iframe').locator(selector).boundingBox();
    await place(page, x + 10, y + 10, selector, 'Review this');
    await checkPin(page, id, x + 10, y + 10);
    await page.getByRole('button', { name: 'Thread details' }).click();
    const details = await page.locator('#threadDetails').innerText();
    assert.ok(details.split('\n').includes(label), details);
    await page.keyboard.press('Escape');
  }
  const { stdout } = await promisify(execFile)(process.execPath, [join(skill, 'canvas.mjs'), '--comments', root]);
  assert.match(stdout, /Source: search-comparison\.html/);
  assert.match(stdout, /Team › Save.*\n  Element: #save\n  Quote: Save/);
  assert.match(stdout, /Billing › Memo/);
  assert.match(stdout, /Billing › Edit.*\n  Element: #billing/);
  assert.match(stdout, /Shipping › Edit.*\n  Element: #shipping/);
  assert.doesNotMatch(stdout, /private/);
});

test('edited headings retain a flagged pin only while the ID is unique', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  const file = join(root, 'search-comparison.html');
  await writeFile(file, '<h1 id="topic">Original title</h1>');
  await page.goto(origin + '/?page=search-comparison');
  const heading = page.frameLocator('iframe').locator('#topic');
  const before = await heading.boundingBox();
  await place(page, before.x + 30, before.y + 15, '#topic', 'Rename this heading');
  await checkPin(page, 1, before.x + 30, before.y + 15);
  await page.keyboard.press('Escape');

  await writeFile(file, '<h1 id="topic" style="margin-top:240px">New title</h1>');
  await heading.filter({ hasText: 'New title' }).waitFor();
  await page.getByText('Target changed', { exact: true }).waitFor();
  const pin = page.locator('.pin');
  assert.equal(await pin.isVisible(), true);
  assert.equal(await pin.getAttribute('title'), 'Target changed');
  assert.equal(await pin.evaluate(node => getComputedStyle(node, '::after').content), '"!"');
  const after = await heading.boundingBox();
  await checkPin(page, 1, after.x + 30, after.y + 15);
  const { threads } = await (await page.request.get(origin + '/api/threads')).json();
  assert.equal(threads[0].anchor.quote, 'Original title');

  await writeFile(file, '<h1 id="topic">Original title</h1><h1 id="topic">New title</h1>');
  await heading.nth(1).waitFor();
  await pin.waitFor({ state: 'hidden' });
  await page.getByText('Target changed', { exact: true }).waitFor();
});

test('new comments format matching backticks while typing and keep Markdown when posted', { skip }, async t => {
  const { page, origin } = await demo(t);
  await page.goto(origin + '/?page=lake-walk');
  const heading = page.frameLocator('iframe').getByRole('heading').first();
  await page.getByRole('button', { name: 'Place a comment' }).click();
  await clickPlacement(page, await boxOf(heading));
  const editor = page.getByRole('textbox', { name: 'New comment' });
  assert.ok(await editor.evaluate(node => node.matches(':focus')));
  await editor.pressSequentially('Keep `x`');
  await editor.press('ArrowLeft');
  await editor.press('Delete');
  assert.equal(await editor.evaluate(node => node.value), 'Keep ');
  await editor.fill('');
  await editor.pressSequentially('Keep ``a`b');
  assert.equal(await editor.locator('code').count(), 0);
  await editor.pressSequentially('``');
  assert.equal(await editor.locator('code').textContent({ timeout: 1000 }), 'a`b');
  assert.equal(await editor.innerText(), 'Keep a`b');
  await editor.pressSequentially('.');
  assert.equal(await editor.evaluate(node => node.value), 'Keep ``a`b``.');
  await editor.press('Backspace');
  await editor.press('Escape');
  await page.getByRole('button', { name: 'Resume comment draft' }).click();
  await page.keyboard.type(' in the title.');
  assert.equal(await editor.evaluate(node => node.value), 'Keep ``a`b`` in the title.');
  await editor.press('Control+z');
  assert.equal(await editor.innerText(), 'Keep a`b in the title');
  await editor.press('Control+Shift+z');
  assert.equal(await editor.innerText(), 'Keep a`b in the title.');
  for (const key of ['ArrowLeft', 'Backspace']) await editor.press(key);
  assert.equal(await editor.innerText(), 'Keep a`b in the titl.');
  await editor.pressSequentially('e');
  await editor.press('End');
  await editor.press('Shift+Enter');
  await editor.pressSequentially('- Keep <strong>literal HTML</strong>');
  await editor.pressSequentially(' ');
  const input = await page.context().newCDPSession(page);
  await input.send('Input.imeSetComposition', { text: 'nihon', selectionStart: 5, selectionEnd: 5 });
  await input.send('Input.insertText', { text: '日本' });
  await input.detach();
  assert.equal(await editor.locator('li').innerText(), 'Keep <strong>literal HTML</strong> 日本');
  assert.equal(await editor.locator('strong').count(), 0);
  await editor.press('Shift+Enter');
  assert.ok(await editor.locator('li').nth(1).isVisible());
  await editor.pressSequentially('Another item');
  await editor.press('Shift+Enter');
  await editor.press('Shift+Enter');
  await editor.pressSequentially('After the list');
  await editor.press('Escape');
  await page.getByRole('button', { name: 'Resume comment draft' }).click();
  assert.equal(await editor.locator('code').textContent(), 'a`b');
  await editor.press('Control+Enter');
  const reply = page.getByRole('textbox', { name: /Reply to thread/ });
  await reply.waitFor();
  assert.ok(await reply.evaluate(node => node.matches(':focus')));
  const { threads } = await (await page.request.get(origin + '/api/threads')).json();
  assert.equal(threads[0].messages[0].text, 'Keep ``a`b`` in the title.\n- Keep <strong>literal HTML</strong> 日本\n- Another item\nAfter the list');
});

test('docking preserves a draft and workspace rows reveal offscreen targets', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <body style="height:3000px;margin:0">
    <button id="note" style="position:absolute;top:2000px;right:50px">Read</button></body>`);
  await page.goto(origin + '/?page=search-comparison');
  const target = page.frameLocator('iframe').locator('#note');
  await target.evaluate(node => node.scrollIntoView({ block: 'center' }));
  const note = await target.boundingBox();
  const { x, y } = note;
  await page.locator('#commentBtn').click();
  await clickPlacement(page, note, 10 / note.width, 10 / note.height);
  await page.locator('#newLocation').filter({ hasText: '#note' }).waitFor();
  const draft = page.locator('#newText');
  await draft.fill('Update the button');
  const markers = page.getByRole('button', { name: 'Comment markers on canvas' });
  await markers.click();
  await page.locator('#markersBtn[aria-pressed="false"]').waitFor();
  await page.locator('#close').click();
  await page.locator('#panel').waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.pin:visible, #floating:visible').count(), 0);
  await page.locator('#threadsBtn').click();
  await page.locator('#panel').evaluate(panel => Promise.all(panel.getAnimations().map(a => a.finished)));
  await markers.click();
  await page.locator('.pending-pin').waitFor();
  assert.equal(await draft.evaluate(node => node.value), 'Update the button');
  const box = await page.locator('#floating').boundingBox();
  assert.ok(box.x + box.width <= (await page.locator('#panel').boundingBox()).x);
  await draft.press('Control+Enter');
  await checkPin(page, 1, x + 10, y + 10);
  await page.keyboard.press('Escape');
  await page.locator('.pin').click();
  assert.equal(await page.locator('#panel').isVisible(), true);
  await page.locator('#backBtn').click();
  assert.equal(page.url(), origin + '/');
  await page.locator('.threadhead').click();
  await page.waitForURL(origin + '/?page=search-comparison&thread=1');
  const checkReveal = async () => {
    await page.locator('#floating').getByText('Update the button').waitFor();
    assert.ok(await page.locator('.timeline').evaluate(node => {
      const message = node.querySelector('.message p').getBoundingClientRect();
      const composer = node.parentElement.querySelector('.reply-row').getBoundingClientRect();
      return node.scrollHeight === node.clientHeight && Math.abs(message.right - composer.right) < 1;
    }), 'short conversations use the full reply width');
    await target.waitFor();
    const frame = page.frames().find(frame => frame.parentFrame() === page.mainFrame());
    await frame.waitForFunction(() => scrollY > 1500);
    await page.waitForFunction(() => !document.activeViewTransition);
    const revealed = await target.boundingBox();
    assert.ok(revealed.y > 48 && revealed.y < 880);
    await checkPin(page, 1, revealed.x + 10, revealed.y + 10);
  };
  await checkReveal();
  await page.goto(origin + '/?thread=1');
  await checkReveal();
  await page.setViewportSize({ width: 750, height: 700 });
  await page.waitForFunction(() => {
    const box = document.querySelector('#floating').getBoundingClientRect();
    return box.width > 0 && box.right <= document.querySelector('#panel').getBoundingClientRect().left;
  });

  const file = join(root, 'canvas.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  manifest.pages = manifest.pages.filter(page => page.id !== 'search-comparison');
  await writeFile(file, JSON.stringify(manifest));
  await page.locator('.board-view').waitFor();
  assert.equal(await page.evaluate(() => !!document.activeViewTransition), false);
  const boardURL = page.url();
  await page.locator('.threadhead').filter({ hasText: 'Page unavailable' }).click();
  await page.locator('#floating').getByText('Update the button').waitFor();
  assert.equal(await page.locator('.pin').count(), 0);
  assert.equal(page.url(), boardURL);
});

async function checkFirstLineVisible(message, { fade, long, grouped = false }) {
  const position = await message.evaluate(node => {
    const range = document.createRange();
    range.selectNodeContents(node.firstElementChild);
    const line = range.getClientRects()[0];
    const timeline = node.closest('.timeline');
    const viewport = timeline.getBoundingClientRect();
    const head = node.closest('.message').querySelector('.message-head');
    const header = head.getBoundingClientRect();
    const topFade = getComputedStyle(timeline, '::before');
    const headerFade = getComputedStyle(head, '::after');
    return {
      topFade: topFade.content !== 'none' ? parseFloat(topFade.height) : 0,
      headerFade: headerFade.content !== 'none' ? parseFloat(headerFade.height) : 0,
      headerTop: header.top - viewport.top,
      headerBottom: header.bottom - viewport.top,
      lineTop: line.top - viewport.top,
      lineBottom: line.bottom - viewport.top,
      height: viewport.height,
    };
  });
  const geometry = JSON.stringify(position);
  assert.equal(position.topFade, fade, geometry);
  assert.equal(position.headerFade, grouped ? fade : 0, geometry);
  const lineGap = position.lineTop - Math.max(position.topFade, position.headerBottom + position.headerFade);
  assert.ok(lineGap >= 2 && position.lineBottom <= position.height, 'first line clears both fades ' + geometry);
  if (grouped) {
    assert.ok(lineGap <= 16, 'first line stays close to the sticky header fade ' + geometry);
  } else {
    const headerGap = position.headerTop - position.topFade;
    assert.ok(headerGap >= 2, 'author clears the timeline fade ' + geometry);
    if (long) assert.ok(headerGap <= 8, 'author stays close to the timeline fade ' + geometry);
  }
}

async function checkTimelineBottom(timeline) {
  assert.ok(await timeline.evaluate(node =>
    node.scrollHeight > node.clientHeight && node.scrollHeight - node.clientHeight - node.scrollTop < 2),
    'the timeline is scrolled to the end of the conversation');
}

test('mobile grouped replies open at the bottom from a link or pin and at the latest message from the sidebar', { skip }, async t => {
  const { page, origin, root } = await demo(t, true);
  const thread = {
    id: '1', pageId: 'lake-walk', status: 'submitted',
    anchor: { kind: 'html', element: '#landscape', x: 0.75, y: 0.5, elementX: 0.75, elementY: 0.5, label: '' },
    messages: Array.from({ length: 5 }, (_, i) => ({
      author: i === 3 ? 'agent' : 'user', text: 'Revision ' + i, at: '2026-01-01T10:0' + i + ':00Z',
    })),
    history: [],
  };
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + '/?thread=1');
  const timeline = page.locator('.timeline');
  const checkOpen = async () => {
    await timeline.getByText('Revision 4').waitFor();
    await page.locator('#floating').evaluate(card => Promise.all(card.getAnimations().map(animation => animation.finished)));
    await checkTimelineBottom(timeline);
  };
  await checkOpen();
  await page.getByRole('button', { name: 'Close conversation' }).tap();
  await page.locator('.pin[data-thread="1"]').tap();
  await checkOpen();

  const openingHeight = await timeline.evaluate(node => node.clientHeight);
  const expand = async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForFunction(height =>
      innerHeight === 700 && document.querySelector('.timeline').clientHeight > height, openingHeight);
  };
  await expand();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForFunction(height => document.querySelector('.timeline').clientHeight === height, openingHeight);
  await checkTimelineBottom(timeline);

  await timeline.evaluate(node => { node.scrollTop = 50; });
  await expand();
  assert.equal(await timeline.evaluate(node => node.scrollTop), 50);
  thread.messages[4].text = 'Updated reply';
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
  await timeline.getByText('Updated reply').waitFor();
  assert.equal(await timeline.evaluate(node => node.scrollTop), 50);

  const openFromSidebar = async firstLine => {
    await page.goto(origin);
    await page.locator('#threadsBtn').tap();
    await page.locator('#threadscroll [data-thread="1"]').tap();
    const message = timeline.locator('.comment-text').filter({ hasText: firstLine });
    await message.waitFor();
    await page.waitForFunction(() => !document.activeViewTransition);
    await page.locator('#floating').evaluate(card => Promise.all(card.getAnimations().map(animation => animation.finished)));
    return message;
  };
  const checkSidebarOpen = async (firstLine, grouped, long = false) => {
    const message = await openFromSidebar(firstLine);
    assert.equal(await message.evaluate(node => !!node.closest('.grouped-comment')), grouped);
    await checkFirstLineVisible(message, { fade: 12, long, grouped });
  };

  await checkSidebarOpen('Updated reply', false);
  thread.history.push({ author: 'agent', status: 'responded', at: '2026-01-01T10:10:00Z' });
  for (const [index, firstLine] of ['Start of the agent response', 'Start of the follow-up'].entries()) {
    thread.messages.push({
      author: 'agent',
      text: firstLine + '\n' + 'More details.\n'.repeat(40),
      at: '2026-01-01T10:0' + (index + 5) + ':00Z',
    });
    await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
    await checkSidebarOpen(firstLine, index > 0, true);
  }

  await timeline.hover();
  await page.mouse.wheel(0, 5000);
  await page.waitForFunction(() => {
    const node = document.querySelector('.timeline');
    return node.scrollHeight - node.clientHeight - node.scrollTop < 2;
  });
  await checkTimelineBottom(timeline);

  thread.messages = [{ ...thread.messages[0], text: 'First message\n' + 'More details.\n'.repeat(40) }];
  thread.history = [];
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
  await openFromSidebar('First message');
  assert.deepEqual(await timeline.evaluate(node => ({
    scrollable: node.scrollHeight > node.clientHeight,
    scrollTop: node.scrollTop,
    topFade: getComputedStyle(node, '::before').content,
  })), { scrollable: true, scrollTop: 0, topFade: 'none' });
  await timeline.evaluate(node => { node.scrollTop = 20; });
  await page.locator('.timeline.fade-top').waitFor();
});

test('mobile deep links show the end of long conversations and let readers scroll back through live updates', { skip }, async t => {
  const { page, origin, root } = await demo(t, true);
  const threads = ['Fixed the spacing.', 'Also fixed.', 'Changes to spacing.\n'.repeat(50)].map((text, index) => ({
    id: String(index + 1), pageId: 'studio-settings', status: 'completed',
    anchor: { kind: 'point', x: 0.5, y: 0.5, label: 'Settings' },
    messages: [
      { author: 'user', text: 'Please check this setting.\n'.repeat(40), at: '2026-01-01T10:00:00Z' },
      { author: 'agent', text, at: '2026-01-01T10:01:00Z' },
    ],
    history: Array.from({ length: index ? 11 : 1 }, (_, i) => ({
      status: i % 2 ? 'submitted' : 'completed', author: 'agent', at: new Date(Date.UTC(2026, 0, 1, 10, i + 2)).toISOString(),
    })),
  }));
  const file = join(root, '.visual-canvas', 'threads.json');
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(file, JSON.stringify({ threads }));
  const timeline = page.locator('.timeline');
  for (const thread of threads) {
    await page.goto(origin + '/?thread=' + thread.id);
    await page.getByRole('button', { name: 'Reopen', exact: true }).waitFor();
    await page.locator('#floating').evaluate(card => Promise.all(card.getAnimations().map(animation => animation.finished)));
    await checkTimelineBottom(timeline);
    assert.ok(await timeline.evaluate(node => {
      const scrollbar = node.offsetWidth - node.clientWidth;
      const edge = node.getBoundingClientRect().right;
      const inset = node.parentElement.getBoundingClientRect().right - edge;
      const composer = node.parentElement.querySelector('.reply-row').getBoundingClientRect();
      return [...node.querySelectorAll('.message p, .event')].every(row => {
        const right = row.getBoundingClientRect().right;
        const gap = edge - scrollbar - right;
        return inset >= 6 && Math.abs(gap - inset) < 1 && Math.abs(composer.right - scrollbar - right) < 1;
      });
    }), 'the scrollbar sits midway between conversation rows and the card edge');
    await timeline.hover();
    await page.mouse.wheel(0, -5000);
    await page.waitForFunction(() => document.querySelector('.timeline').scrollTop === 0);
    thread.messages[1].text = 'Updated reply';
    await writeFile(file, JSON.stringify({ threads }));
    await timeline.getByText('Updated reply').waitFor();
    assert.equal(await timeline.evaluate(node => node.scrollTop), 0);
  }

  const single = { ...threads[0], id: '4', status: 'submitted', messages: threads[0].messages.slice(0, 1), history: [] };
  await writeFile(file, JSON.stringify({ threads: [...threads, single] }));
  await page.goto(origin + '/?thread=4');
  await page.getByRole('textbox', { name: 'Reply to thread 4' }).waitFor();
  await checkTimelineBottom(timeline);
});

test('mobile replies stay visible when a nested target changes and when replying to reopen', { skip }, async t => {
  const { page, origin, root } = await demo(t, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await writeFile(join(root, 'lake-walk.html'), `
    <iframe id="after" style="margin-top:300px" srcdoc="<button id='submit'>Join now</button>"></iframe>`);
  const thread = {
    id: '1', pageId: 'lake-walk', status: 'completed',
    anchor: { kind: 'html', surface: 'frame', frames: ['#after'], element: '#submit',
      x: 0.2, y: 0.4, elementX: 0.5, elementY: 0.5, label: 'Subscribe', quote: 'Subscribe' },
    messages: Array.from({ length: 10 }, (_, i) => ({
      author: i ? 'agent' : 'user', text: 'Revision ' + i, at: '2026-01-01T10:0' + i + ':00Z',
    })),
    history: [{ status: 'completed', author: 'agent', at: '2026-01-01T10:10:00Z' }],
  };
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
  await page.goto(origin + '/?thread=1');
  await page.locator('#floating .stale').waitFor();
  await page.locator('#floating').evaluate(card => Promise.all(card.getAnimations().map(animation => animation.finished)));
  const timeline = page.locator('.timeline');
  await checkTimelineBottom(timeline);
  await timeline.evaluate(node => { node.scrollTop = 0; });
  const details = page.getByRole('button', { name: 'Thread details' });
  await details.tap();
  await page.locator('#threadDetails').waitFor();
  await page.setViewportSize({ width: 390, height: 450 });
  const compact = page.locator('#floating.compact');
  await compact.waitFor();
  await compact.evaluate(node => { node.scrollTop = node.scrollHeight / 2; });
  await page.waitForFunction(() => ['::before', '::after'].every(side =>
    getComputedStyle(document.querySelector('#floating'), side).backgroundImage.includes('linear-gradient')));
  await page.setViewportSize({ width: 390, height: 844 });
  await details.tap();
  assert.equal(await timeline.evaluate(node => node.scrollTop), 0);
  const reply = page.getByRole('textbox', { name: 'Reply to thread 1' });
  assert.equal(await reply.getAttribute('aria-placeholder'), 'Reply to reopen…');
  await reply.fill('Another question');
  await page.getByRole('button', { name: 'Reply', exact: true }).tap();
  await timeline.getByText('Another question').waitFor();
  await checkTimelineBottom(timeline);
});

test('comment context distinguishes rows and skips hidden and editable text', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <style>article, section > div {display:flex; gap:15px; height:64px; align-items:center}</style>
    <h1>Departures</h1>
    <article><div>Dover<small>07:30</small></div><button id="early">Manifest</button></article>
    <article><div><span hidden>private</span>Newton<small>16:20</small></div>
      <textarea>private</textarea><select><option>private</option></select>
      <output>private</output><span contenteditable>private</span><span style="opacity:0">private</span>
      <button id="late">Manifest</button></article>
    <article><div>Bay 02<small>Meadow Linen</small></div><span id="status">Late arrival</span></article>
    <section aria-label="Outbound"><div><b>01</b><span>North Hill</span><button>Save</button></div>
      <div><b>04</b><span>Union</span><button id="route">Save</button></div></section>`);
  await page.goto(origin + '/?page=search-comparison');
  for (const [index, selector] of ['#early', '#late', '#status', '#route'].entries()) {
    const { x, y } = await page.frameLocator('iframe').locator(selector).boundingBox();
    await place(page, x + 8, y + 8, selector, 'Check this');
    await checkPin(page, index + 1, x + 8, y + 8);
    await page.keyboard.press('Escape');
  }
  const { stdout } = await promisify(execFile)(process.execPath, [join(skill, 'canvas.mjs'), '--comments', root]);
  assert.doesNotMatch(stdout, /private/);
  assert.match(stdout, /Dover 07:30 › Manifest/);
  assert.match(stdout, /Newton 16:20 › Manifest.*\n  Element: #late\n  Quote: Manifest/);
  assert.match(stdout, /Bay 02 Meadow Linen › Late arrival/);
  assert.match(stdout, /Outbound › 04 Union › Save/);
});

test('point comments warn that the target is unverified', { skip }, async (t) => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), '<h1>Overview</h1>');
  await page.goto(origin + '/?page=search-comparison');
  await page.frameLocator('iframe').locator('h1').waitFor();
  await place(page, 300, 400, /./, 'Check this area');
  await checkPin(page, 1, 300, 400);
  const { stdout } = await promisify(execFile)(process.execPath, [join(skill, 'canvas.mjs'), '--comments', root]);
  assert.match(stdout, /Anchor: point.*\n.*Target unverified.*UI state may have changed/i);
});

async function checkChangedTarget(page, original, current) {
  const warning = page.locator('.conversation .stale');
  await warning.getByText('Content changed').waitFor();
  assert.match(await warning.innerText(), /Content changed\s+The text here has changed since you commented\. We kept your comment\./);
  const box = await warning.boundingBox();
  assert.ok(box.y + box.height <= (await page.locator('.conversation-head').boundingBox()).y);
  const toggle = page.getByRole('button', { name: 'Thread details' });
  assert.equal(await warning.getAttribute('aria-controls'), 'threadDetails');
  if (await toggle.getAttribute('aria-expanded') === 'false') {
    assert.equal(await warning.getAttribute('aria-expanded'), 'false');
    await warning.press('Enter');
  }
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await warning.getAttribute('aria-expanded'), 'true');
  const details = page.locator('#threadDetails');
  const panel = await details.boundingBox();
  assert.ok(panel.y + panel.height <= (await page.locator('.conversation-head').boundingBox()).y);
  await details.getByRole('definition').last().filter({ hasText: current }).waitFor();
  assert.deepEqual(await details.getByRole('term').allTextContents(), ['Original', 'Current']);
  assert.deepEqual(await details.getByRole('definition').allTextContents(), [original, current]);
}

test('thread details compare changed captions under one shared heading', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'lake-walk.html'), '<h1>A walk by the lake</h1><button style="position:absolute;top:202px" id="note-action">Save draft</button>');
  await page.goto(origin + '/?page=lake-walk');
  const button = page.frameLocator('iframe').locator('#note-action');
  const { x, y } = await button.boundingBox();
  await place(page, x + 8, y + 8, 'Save draft', 'Confirm before saving');
  await checkPin(page, 1, x + 8, y + 8);
  await button.evaluate(node => { node.textContent = 'Publish'; });
  await checkChangedTarget(page, 'Save draft', 'Publish');
  await button.evaluate(node => { node.remove(); });
  const warning = page.locator('.conversation .stale');
  await warning.getByText('Pin location uncertain').waitFor();
  assert.match(await warning.innerText(), /We couldn’t match this pin to the original item on the page\./);
  await page.frameLocator('iframe').locator('body').evaluate(node => {
    node.insertAdjacentHTML('beforeend', '<button style="position:absolute;top:202px" id="note-action">Publish</button>');
  });
  await checkChangedTarget(page, 'Save draft', 'Publish');
  const details = page.locator('#threadDetails');
  assert.equal((await details.innerText()).match(/A walk by the lake/g)?.length, 1);
  // A refresh replaces both captions, so measure them in the same render.
  const captionXs = await details.evaluate(node =>
    Array.from(node.querySelectorAll('.anchor-comparison dd'), caption => caption.getClientRects()[0].x));
  assert.equal(captionXs.length, 2);
  assert.equal(captionXs[0], captionXs[1]);
  const location = await details.getByText('HTML').boundingBox();
  const selector = await details.getByText('#note-action', { exact: true }).boundingBox();
  assert.ok(selector.x > location.x && Math.abs(selector.y - location.y) < 2);
  assert.ok(await details.evaluate(node => node.scrollHeight === node.clientHeight));

  await page.setViewportSize({ width: 320, height: 640 });
  await checkChangedTarget(page, 'Save draft', 'Publish');
  assert.ok(await details.evaluate(node =>
    node.querySelector('.anchor-comparison').getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom));
  const longName = 'Publish'.repeat(16);
  await button.evaluate((node, name) => { node.textContent = name; }, longName);
  await checkChangedTarget(page, 'Save draft', longName);
  assert.ok(await details.evaluate(node => node.scrollWidth === node.clientWidth));
});

test('an older plain label matches a stable button when only heading context was added', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'lake-walk.html'), `
    <h1>Make some space.</h1><button id="mute-rain" aria-label="Mute rain">Mute</button>`);
  const at = '2026-01-01T10:00:00Z';
  const thread = {
    id: '1', pageId: 'lake-walk', status: 'submitted',
    anchor: { kind: 'html', surface: 'frame', element: '#mute-rain',
      x: 0.2, y: 0.4, elementX: 0.5, elementY: 0.5, label: 'Mute rain', quote: 'Mute' },
    messages: [{ author: 'user', text: 'Enlarge this button', at }],
    history: [{ status: 'submitted', author: 'user', at }],
  };
  await mkdir(join(root, '.visual-canvas'), { recursive: true });
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
  await page.goto(origin + '/?thread=1');
  await page.locator('.pin').waitFor();
  await page.locator('.conversation').waitFor();
  assert.equal(await page.locator('.conversation .stale').isVisible(), false);
  assert.equal(await page.locator('.pin').getAttribute('title'), '');
  const button = page.frameLocator('iframe').locator('#mute-rain');
  await button.evaluate(node => { node.textContent = 'Unmute'; });
  await checkChangedTarget(page, 'Mute rain', 'Make some space. › Mute rain');
  await button.evaluate(node => {
    node.textContent = 'Mute';
    node.setAttribute('aria-label', 'Mute tape');
  });
  await checkChangedTarget(page, 'Mute rain', 'Make some space. › Mute tape');

  thread.anchor.element = 'body > button:nth-of-type(1)';
  await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
  await page.reload();
  await checkChangedTarget(page, 'Mute rain', 'Make some space. › Mute rain');
});

test('reordered rows flag a different match even with the same button caption', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <iframe id="dispatch" srcdoc="
      <ul><li>East gate <button>View</button></li><li>Bayview <button>View</button></li></ul>
      <script>
        window.tracks = [];
        addEventListener('message', e => {
          if (e.data.type === 'canvas:track') tracks.push(e.data);
        });
      </script>"></iframe>`);
  await page.goto(origin + '/?page=search-comparison');
  const list = page.frameLocator('iframe').frameLocator('#dispatch').locator('ul');
  const { x, y } = await list.locator('button').last().boundingBox();
  await place(page, x + 10, y + 10, 'View', 'Emphasize this action');
  await checkPin(page, 1, x + 10, y + 10);
  const warning = page.locator('.conversation .stale');
  const reorder = () => list.evaluate(node => node.append(node.firstElementChild));
  await reorder();
  await checkChangedTarget(page, 'Bayview › View', 'East gate › View');
  assert.doesNotMatch(await list.evaluate(() => JSON.stringify(window.tracks)), /Bayview/);
  const toggle = page.getByRole('button', { name: 'Thread details' });
  await toggle.click();
  assert.equal(await warning.getAttribute('aria-expanded'), 'false');
  await warning.focus();
  await list.evaluate(node => { node.hidden = true; });
  await page.locator('.pin').waitFor({ state: 'hidden' });
  await warning.waitFor({ state: 'hidden' });
  assert.ok(await toggle.evaluate(node => document.activeElement === node));
  await reorder();
  await list.evaluate(node => { node.hidden = false; });
  await checkPin(page, 1, x + 10, y + 10);
  assert.equal(await warning.isVisible(), false);
});

for (const nested of [false, true]) {
  test(`reordered rows with edited captions warn without revealing the replacement (${nested ? 'nested' : 'direct'})`, { skip }, async t => {
    const { page, origin, root } = await demo(t);
    const rows = '<ul><li>East gate <button>Open</button></li><li>Bayview <button>View</button></li></ul>';
    await writeFile(join(root, 'search-comparison.html'), nested ? `<iframe srcdoc="${rows}"></iframe>` : rows);
    await page.goto(origin + '/?page=search-comparison');
    const frame = page.frameLocator('iframe');
    const list = (nested ? frame.frameLocator('iframe') : frame).locator('ul');
    const { x, y } = await list.locator('button').last().boundingBox();
    await place(page, x + 10, y + 10, 'View', 'Emphasize this action');
    await checkPin(page, 1, x + 10, y + 10);
    await list.evaluate(node => node.append(node.firstElementChild));
    await checkChangedTarget(page, 'Bayview › View', 'East gate › Open');
    await page.locator('.pin').waitFor({ state: 'hidden' });

    await page.keyboard.press('Escape');
    await list.evaluate(node => { node.style.marginTop = '2000px'; });
    await page.evaluate(() => addEventListener('message', event => {
      if (event.data?.type === 'canvas:revealed') window.revealed = true;
    }));
    await page.locator('.threadhead').click();
    await page.waitForFunction(() => window.revealed);
    assert.equal(await list.evaluate(() => scrollY), 0);
  });
}

test('row comments retain the active account across reloads and account switches', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <style>section div { display:flex; justify-content:space-between; padding:20px }</style>
    <h1>Notifications</h1><button>Personal</button><button>Team</button>
    <section id="settings"><h2>Personal account</h2>
      <div>Delivery updates<button>Disable</button></div>
      <div>Schedule changes<button>Disable</button></div>
    </section>
    <script>
      for (const tab of document.querySelectorAll('body > button')) {
        tab.onclick = () => document.querySelector('h2').textContent = tab.textContent + ' account';
      }
    </script>`);
  await page.goto(origin + '/?page=search-comparison');
  const frame = page.frameLocator('iframe');
  const team = frame.getByRole('button', { name: 'Team' });
  await team.hover();
  await team.click();
  await frame.getByRole('heading', { name: 'Team account' }).waitFor();
  const { x, y } = await boxOf(frame.locator('section button').first());
  await place(page, x + 10, y + 10, 'Disable', 'Require confirmation');
  await checkPin(page, 1, x + 10, y + 10);
  const { stdout } = await promisify(execFile)(process.execPath, [join(skill, 'canvas.mjs'), '--comments', root]);
  assert.match(stdout, /Team account › Delivery updates › Disable/);
  await page.reload();
  const warning = page.locator('.conversation .stale');
  await checkChangedTarget(page, 'Team account › Delivery updates › Disable', 'Personal account › Delivery updates › Disable');
  await team.click();
  await page.locator('#floating').waitFor({ state: 'hidden' });
  await page.locator('.pin').click();
  await page.locator('.conversation').waitFor();
  await warning.waitFor({ state: 'hidden' });
});

test('visible account names identify the active state through aria-labelledby', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  await writeFile(join(root, 'search-comparison.html'), `
    <span id="account">Team</span>
    <section aria-labelledby="account"><button>Disable</button></section>`);
  await page.goto(origin + '/?page=search-comparison');
  const frame = page.frameLocator('iframe');
  const { x, y } = await frame.locator('button').boundingBox();
  await place(page, x + 10, y + 10, 'Disable', 'Require confirmation');
  await checkPin(page, 1, x + 10, y + 10);
  const account = frame.locator('#account');
  for (const name of ['Personal', 'Family']) {
    await account.evaluate((node, name) => { node.textContent = name; }, name);
    await checkChangedTarget(page, 'Team › Disable', name + ' › Disable');
  }
});

test('comments flag changed pages for both preview and document pins', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const report = async () => (await promisify(execFile)(process.execPath,
    [join(skill, 'canvas.mjs'), '--comments', root], { timeout: 8000 })).stdout;
  const source = join(root, 'lake-walk.html');
  await writeFile(source, '<h1 id="topic">Umbrella</h1>');
  await page.goto(origin);
  const preview = await page.locator('[data-preview="lake-walk"]').boundingBox();
  await place(page, preview.x + 50, preview.y + 50, /Preview/, 'Move this up');
  await checkPin(page, 1, preview.x + 50, preview.y + 50);
  await page.goto(origin + '/?page=lake-walk');
  const heading = await page.frameLocator('iframe').locator('#topic').boundingBox();
  await place(page, heading.x + 10, heading.y + 10, '#topic', 'Also make it larger');
  await checkPin(page, 2, heading.x + 10, heading.y + 10);
  await writeFile(join(root, 'studio-settings.html'), '<p>Other changes</p>');
  assert.doesNotMatch(await report(), /Page changed/);
  await writeFile(source, '<h1 id="topic">Airplane</h1>');
  const changed = await report();
  assert.equal(changed.match(/Page changed since capture.*original.*current/g)?.length, 2, changed);
  assert.match(changed, /Umbrella/);
});

// Watch the activity shadows on screen and split the halo from the shadow the pill always has.
async function watchHalo(pill, time = 2600) {
  const { shadows, pop, accent } = await pill.evaluate(async (node, time) => {
    const probe = document.createElement('div');
    document.body.append(probe);
    const compute = (property, value) => {
      probe.style[property] = value;
      return getComputedStyle(probe)[property];
    };
    const pop = compute('boxShadow', 'var(--shadow-pop)');
    // Chrome reports a color in the space it was mixed in, so mix each one in sRGB to compare them.
    const srgb = color => compute('color', `color-mix(in srgb, ${color}, ${color})`);
    const accent = srgb('var(--accent)');
    const seen = new Set();
    const end = performance.now() + time;
    while (performance.now() < end) {
      seen.add(getComputedStyle(node).boxShadow);
      await new Promise(requestAnimationFrame);
    }
    const shadows = [...seen].map(shadow => shadow.replace(/^.*?\)(?= 0px 0px )/, srgb));
    probe.remove();
    return { shadows, pop, accent };
  }, time);
  if (shadows.length === 1 && shadows[0] === pop) return null;
  const channels = color => color.match(/[\d.]+/g).slice(0, 3).map(Number);
  const halos = shadows.map(shadow => {
    const [, color, alpha, blur, spread, rest] =
      shadow.match(/^(color\(srgb .*) \/ (\S+)\) 0px 0px (\S+)px (\S+)px, (.*)$/) || assert.fail(shadow);
    assert.equal(rest, pop);
    channels(color).forEach((channel, i) =>
      assert.ok(Math.abs(channel - channels(accent)[i]) < .01, shadow + ' is not ' + accent));
    return { alpha: Number(alpha), blur: Number(blur), spread: Number(spread) };
  }).sort((a, b) => a.blur - b.blur);
  return { faint: halos[0], bright: halos.at(-1), steps: halos.length };
}

function checkPulse(halo, faint, bright) {
  assert.ok(halo, 'halo is visible');
  assert.ok(halo.steps > 10, 'halo moves smoothly');
  for (const [seen, alpha, blur, spread] of [[halo.faint, faint, 14, 2], [halo.bright, bright, 44, 10]]) {
    assert.ok(Math.abs(seen.alpha - alpha) < .02 && Math.abs(seen.blur - blur) < 1.5 && Math.abs(seen.spread - spread) < .5,
      JSON.stringify(seen) + ` should be near ${alpha}, ${blur}px, ${spread}px`);
  }
}

test('agent activity pulsates a halo around the open pill only while the agent works', { skip }, async t => {
  const { page, origin, root } = await demo(t);
  const set = (...args) => promisify(execFile)(process.execPath,
    [join(skill, 'canvas.mjs'), '--activity', root, ...args]);
  await writeFile(join(root, 'lake-walk.html'), `
    <a href="#" style="position:fixed;inset:0" onclick="this.append(' opened'); return false">Read more</a>`);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(origin + '/?page=lake-walk');
  const pill = page.locator('#activity');
  const light = [.22, .6];
  const dark = [.18, .5];
  await set('working');
  await pill.getByText('Agent is working', { exact: true }).waitFor();
  checkPulse(await watchHalo(pill), ...light);
  assert.equal(await pill.evaluate(node => getComputedStyle(node).animationDuration), '2.5s');

  await set('working', '--label', 'Adjusting highlights');
  await pill.getByText('Adjusting highlights', { exact: true }).waitFor();
  checkPulse(await watchHalo(pill), ...light);
  await set('working', '--count', '7');
  await pill.getByText('Agent is working on 7 items', { exact: true }).waitFor();
  checkPulse(await watchHalo(pill), ...light);

  const box = await pill.boundingBox();
  const middle = [box.x + box.width / 2, box.y + box.height / 2];
  const link = page.frameLocator('iframe').getByRole('link');
  let text = 'Read more';
  for (const [x, y] of [[middle[0], box.y - 6], [middle[0], box.y + box.height + 6],
    [box.x - 6, middle[1]], [box.x + box.width + 6, middle[1]]]) {
    await page.mouse.click(x, y);
    text += ' opened';
    await link.getByText(text, { exact: true }).waitFor();
  }

  await page.getByRole('button', { name: 'Hide agent activity' }).click();
  assert.equal(await watchHalo(pill, 700), null, 'minimized activity has no halo');
  await page.getByRole('button', { name: 'Show agent activity' }).click();
  checkPulse(await watchHalo(pill), ...light);

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.locator('html[data-theme="dark"]').waitFor();
  checkPulse(await watchHalo(pill), ...dark);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [colorScheme, [alpha]] of [['dark', dark], ['light', light]]) {
    await page.emulateMedia({ colorScheme });
    await page.locator(`html[data-theme="${colorScheme}"]`).waitFor();
    const still = await watchHalo(pill, 700);
    assert.equal(still?.steps, 1, 'halo is steady with reduced motion');
    assert.deepEqual(still.faint, { alpha, blur: 14, spread: 2 });
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  checkPulse(await watchHalo(pill), ...light);
  await set('done');
  await pill.getByText('Agent finished', { exact: true }).waitFor();
  assert.equal(await watchHalo(pill, 700), null, 'finished activity has no halo');
});

test('agent activity shows a work label or batch count and stays collapsed on refresh', { skip }, async t => {
  const { page, origin, root } = await demo(t, true);
  const set = (...args) => promisify(execFile)(process.execPath,
    [join(skill, 'canvas.mjs'), '--activity', root, ...args]);
  await page.goto(origin + '/?page=lake-walk');
  const pill = page.locator('#activity');
  await page.evaluate(() => {
    window.toastEntries = [];
    document.addEventListener('animationstart', event => {
      if (event.target.matches('#activity, #placementHint') && event.animationName !== 'halo') window.toastEntries.push(event.target.id);
    });
  });
  await set('working', '--count', '7');
  await pill.getByText('Agent is working on 7 items', { exact: true }).waitFor();
  await page.locator('#commentBtn').tap();
  await page.waitForFunction(() => window.toastEntries.includes('placementHint'));
  assert.deepEqual(await page.evaluate(() => window.toastEntries), ['activity', 'placementHint']);
  await page.locator('#placementHint').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished)));
  const hint = await page.locator('#placementHint').boundingBox();
  assert.ok(hint.y + hint.height <= (await pill.boundingBox()).y);
  await page.locator('#commentBtn').tap();
  await pill.click();
  const label = 'Adjusting <b>highlights</b> ' + 'W'.repeat(44);
  await set('working', '--label', label);
  const text = pill.getByText(label, { exact: true });
  await text.waitFor({ state: 'attached' });
  assert.equal(await pill.getAttribute('aria-expanded'), 'false');
  await pill.click();
  await text.waitFor();
  const box = await pill.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width);
  await set('working', '--count', '1');
  await pill.getByText('Agent is working', { exact: true }).waitFor();
  checkPulse(await watchHalo(pill), .22, .6);
  assert.deepEqual(await page.evaluate(() => window.toastEntries), ['activity', 'placementHint']);
  await set('idle');
  await pill.waitFor({ state: 'hidden' });
  assert.equal(await pill.locator('#activityText').textContent(), '');
});

test('agent activity stays clear of controls, counts only foreground time and ignores repeated snapshots', { skip }, async (t) => {
  const { page, origin } = await demo(t, true);
  await page.setViewportSize({ width: 1300, height: 880 });
  await page.addInitScript(() => {
    window.EventSource = class extends EventTarget {
      constructor() {
        super();
        window.activity = (state, id) => this.dispatchEvent(new MessageEvent('activity', {
          data: JSON.stringify({ state, id, at: Date.now() }),
        }));
      }
    };
  });
  await page.goto(origin + '/?page=lake-walk');
  await page.waitForFunction(() => !!window.activity);
  const emit = (state, id = 'a') => page.evaluate(([state, id]) => window.activity(state, id), [state, id]);
  const working = page.getByText('Agent is working', { exact: true });
  const done = page.getByText('Agent finished', { exact: true });
  const activity = page.locator('#activity');
  // The halo runs for as long as the agent works, so it never finishes and is not a move.
  const settle = () => activity.evaluate(node => Promise.all(
    node.getAnimations().filter(a => a.animationName !== 'halo').map(a => a.finished)));
  const moving = () => activity.evaluate(node => node.getAnimations().some(a => a.animationName !== 'halo'));
  await emit('done', 'previous');
  await emit('done', 'previous');
  assert.ok(!await done.isVisible());
  await emit('done', 'quick');
  assert.ok(await done.isVisible());
  await emit('idle', '');
  await activity.waitFor({ state: 'hidden' });
  assert.ok(!await done.isVisible());
  await emit('working');
  assert.ok(await working.isVisible());
  assert.ok(await moving(), 'activity enters');
  await settle();
  const box = await activity.boundingBox();
  const gap = page.viewportSize().height - box.y - box.height;
  assert.equal(gap, 34);
  assert.equal(await activity.evaluate(node => getComputedStyle(node).borderRadius), '8px');
  assert.equal(await activity.locator('i').first().evaluate(node => getComputedStyle(node).animationDuration), '1s');
  assert.equal(box.x + box.width / 2, (await page.locator('iframe').boundingBox()).width / 2);
  await page.getByRole('button', { name: 'Hide agent activity' }).click();
  await emit('working');
  assert.ok(await moving(), 'activity collapses');
  await settle();
  const compact = await activity.boundingBox();
  assert.equal(compact.x + compact.width, (await page.locator('#canvas').boundingBox()).width - 16);
  assert.ok(!await working.isVisible());
  await page.locator('#commentBtn').click();
  await page.getByRole('button', { name: 'Show agent activity' }).click();
  assert.ok(await moving(), 'activity expands');
  await settle();
  assert.equal(await page.locator('#commentBtn').getAttribute('aria-pressed'), 'true');
  await page.locator('#commentBtn').click();
  assert.ok(await working.isVisible());

  await page.setViewportSize({ width: 320, height: 640 });
  await page.locator('#panel').waitFor({ state: 'hidden' });
  const small = await working.locator('..').boundingBox();
  assert.equal(small.x + small.width / 2, 160);
  assert.ok(small.y + small.height < (await page.locator('.canvas-tools').boundingBox()).y);
  await page.getByRole('button', { name: 'Hide agent activity' }).click();

  await settle();
  const zoom = await page.locator('.canvas-tools').boundingBox();
  const dock = await activity.boundingBox();
  assert.equal(dock.y, zoom.y);
  assert.equal(dock.height, zoom.height);
  assert.equal(dock.x + dock.width, 320 - zoom.x);
  assert.ok(dock.x > zoom.x + zoom.width);
  await page.locator('.move-zoom').click();
  assert.deepEqual(await activity.boundingBox(), dock);
  await page.locator('#threadsBtn').click();
  await page.locator('#panel').waitFor();
  const raised = await activity.boundingBox();
  assert.ok(raised.y + raised.height <= (await page.locator('#panel').boundingBox()).y);
  await page.locator('#threadsBtn').click();
  await page.locator('#panel').waitFor({ state: 'hidden' });

  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(+now + 1000));
  const focus = focused => page.evaluate(value => {
    document.hasFocus = () => value;
    dispatchEvent(new Event(value ? 'focus' : 'blur'));
  }, focused);
  const hide = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await focus(false);
  await emit('done');
  assert.ok(!await page.locator('#activity').isVisible());
  await page.clock.fastForward(10000);
  await focus(true);
  assert.ok(await done.isVisible());
  await page.clock.fastForward(2000);
  await hide(true);
  assert.ok(!await done.isVisible());
  await page.clock.fastForward(10000);
  await hide(false);
  await page.clock.fastForward(1000);
  await focus(false);
  await page.clock.fastForward(10000);
  await focus(true);
  await emit('done');
  await page.clock.fastForward(2999);
  assert.ok(await done.isVisible());
  await page.clock.fastForward(1);
  assert.ok(await moving(), 'success fades on expiry');
  await done.waitFor({ state: 'hidden' });
  await emit('done');
  assert.ok(!await done.isVisible());

  await hide(true);
  await emit('working', 'missed');
  await emit('done', 'replacement');
  assert.ok(!await page.locator('#activity').isVisible());
  await focus(false);
  await hide(false);
  assert.ok(!await done.isVisible());
  await focus(true);
  assert.ok(await done.isVisible());

  await focus(false);
  await emit('done', 'canceled');
  await emit('idle', '');
  await focus(true);
  assert.ok(!await done.isVisible());
  await page.evaluate(() => { delete document.hasFocus; });
  await emit('working', 'frame');
  await emit('done', 'frame');
  await page.mouse.click(100, 220);
  assert.ok(await page.evaluate(() => document.activeElement.matches('iframe') && document.hasFocus()));
  await page.clock.fastForward(5999);
  assert.ok(await done.isVisible());
  await page.clock.fastForward(1);
  await done.waitFor({ state: 'hidden' });

  await emit('working', 'b');
  await emit('done', 'b');
  await emit('working', 'c');
  await page.clock.fastForward(7000);
  assert.ok(await working.isVisible());
  await emit('idle', 'c');
  assert.ok(await moving(), 'activity leaves');
  await emit('working', 'next');
  await settle();
  assert.ok(await working.isVisible());
  await emit('idle', 'next');
  await activity.waitFor({ state: 'hidden' });
  assert.ok(!await working.isVisible() && !await done.isVisible());

  await page.clock.resume();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/?page=studio-settings');
  await page.waitForFunction(() => !!window.activity);
  await page.locator('.canvas-tools').waitFor();
  await emit('working');
  for (const [width, height, sheet] of [[320, 568, false], [701, 670, false], [375, 320, true], [660, 320, true]]) {
    await page.setViewportSize({ width, height });
    if (width === 375) {
      await page.locator('#panel').waitFor({ state: 'hidden' });
      await page.locator('#threadsBtn').click();
    }
    if (width === 701) await page.locator('#panel').waitFor();
    const limit = await page.locator(sheet ? '#panel' : '.canvas-tools').boundingBox();
    for (const expanded of [true, false]) {
      assert.ok(!await moving());
      const hud = await activity.boundingBox();
      assert.ok(hud.y + hud.height <= limit.y, `activity overlaps controls at ${width}px`);
      assert.ok(hud.y >= (await page.locator('.top').boundingBox()).height);
      const canvas = await page.locator('#canvas').boundingBox();
      if (expanded) assert.equal(hud.x + hud.width / 2, canvas.width / 2);
      else assert.equal(hud.x + hud.width, canvas.width - 16);
      await activity.click();
    }
  }
});

test('placement hint follows board and frame targets and stays out of the way', { skip }, async t => {
  const { page, origin } = await demo(t);
  await page.goto(origin);
  const hint = page.locator('#placementHint');
  await page.locator('#commentBtn').click();
  await page.locator('.board-card h2').first().hover();
  assert.ok(await hint.isVisible());
  assert.match(await hint.innerText(), /Click anywhere to comment.*agent will see where you clicked/s);
  const title = await hint.boundingBox();
  await page.locator('#canvas').evaluate(canvas => canvas.focus({ preventScroll: true }));
  const preview = await page.locator('[data-preview="lake-walk"]').boundingBox();
  await page.mouse.move(preview.x + 30, preview.y + 60);
  assert.ok((await hint.boundingBox()).y > title.y);
  await page.keyboard.down('Space');
  assert.ok(!await hint.isVisible());
  await page.keyboard.up('Space');
  await page.locator('.board-card .download').first().hover();
  assert.ok(!await hint.isVisible());
  await page.mouse.move(970, 870);
  const edge = await hint.boundingBox();
  assert.ok(edge.x + edge.width <= 980 && edge.y + edge.height < 870);
  await page.keyboard.press('Escape');
  assert.ok(!await hint.isVisible());

  await page.goto(origin + '/?page=mixing-desk');
  await page.locator('#commentBtn').click();
  await waitForOverlayPaint(page);
  await page.mouse.move(250, 240);
  const box = await hint.boundingBox();
  assert.ok(box.x > 250 && box.x < 290 && box.y > 240 && box.y < 280);
  await page.mouse.click(250, 240);
  assert.ok(!await hint.isVisible());
  await page.locator('#newText').fill('Here');
  await page.locator('#newText').press('Control+Enter');
  await checkPin(page, 1, 250, 240);
  await page.locator('#commentBtn').click();
  await waitForOverlayPaint(page);
  await page.mouse.move(300, 300);
  assert.ok(await hint.isVisible());
  await page.mouse.move(250, 240);
  assert.ok(!await hint.isVisible());
});

test('touch placement hint keeps the first title and toolbar controls clear', { skip }, async t => {
  const { page, origin } = await demo(t, true);
  const hint = page.locator('#placementHint');
  const comment = page.locator('#commentBtn');
  const title = page.locator('.board-card h2 button').first();
  for (const width of [820, 390, 370, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(origin);
    await title.waitFor();
    if (width === 390) await page.locator('.move-zoom').tap();
    const before = await title.boundingBox();
    const barLayout = () => Promise.all(['#boardTitle', '#theme-toggle', '#commentBtn', '#threadsBtn']
      .map(selector => page.locator(selector).boundingBox()));
    const layout = await barLayout();
    assert.ok(layout.every(Boolean));
    await comment.tap();
    assert.deepEqual(await barLayout(), layout);
    assert.deepEqual(await title.boundingBox(), before);
    const cue = await hint.boundingBox();
    assert.ok(cue.y >= before.y + before.height, 'hint clears the first board title');
    assert.equal(await hint.evaluate(node => getComputedStyle(node).pointerEvents), 'none');
    assert.match(await hint.innerText(), /Tap anywhere to comment.*agent sees where you tap/s);
    assert.ok(await comment.locator('.crosshair-icon').isVisible());
    assert.equal(await comment.getAttribute('aria-label'), 'Cancel placing comment');
    assert.ok(await page.locator('#threadsBtn').isVisible());
    const tools = await page.locator('.canvas-tools').boundingBox();
    assert.ok(tools.x >= 0 && tools.x + tools.width <= width);
    if (width === 390) assert.ok(tools.y + tools.height <= before.y);
    const bar = await page.getByRole('banner').boundingBox();
    assert.ok(cue.y + cue.height <= tools.y || cue.y >= tools.y + tools.height);
    const items = await page.locator('.top > :visible').evaluateAll(nodes =>
      nodes.map(node => node.getBoundingClientRect().toJSON()));
    let right = 0;
    for (const item of items.filter(item => item.top < bar.height)) {
      assert.ok(item.left >= right && item.right <= width && item.top >= 0 && item.bottom <= bar.height);
      right = item.right;
    }
    await comment.tap();
    assert.ok(!await hint.isVisible());
  }
  await page.clock.install();
  await comment.tap();
  await page.clock.fastForward(3000);
  assert.ok(await hint.isVisible());
  await page.clock.fastForward(1000);
  assert.ok(!await hint.isVisible());
  assert.equal(await comment.getAttribute('aria-pressed'), 'true');
  const box = await title.boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await page.touchscreen.tap(x, y);
  await page.locator('#newText').fill('Change this title');
  await page.getByRole('button', { name: 'Add comment' }).tap();
  await checkPin(page, 1, x, y);
  assert.ok(!await hint.isVisible());

  await page.goto(origin + '/?page=mixing-desk');
  await comment.tap();
  await waitForOverlayPaint(page);
  assert.ok(await hint.isVisible());
  await page.touchscreen.tap(160, 180);
  await page.locator('#newText').fill('Change this control');
  await page.getByRole('button', { name: 'Add comment' }).tap();
  await checkPin(page, 2, 160, 180);
  assert.ok(!await hint.isVisible());
});

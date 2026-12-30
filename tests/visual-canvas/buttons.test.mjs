import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { waitForOverlayPaint, zoomedButtonBox } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

async function viewer(t, type, html) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-buttons-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'canvas.json'), JSON.stringify({
    title: 'Review', pages: [{ id: 'design', type, title: 'Design', file: 'design.html' }],
  }));
  await writeFile(join(root, 'design.html'), html);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'buttons' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  return { browser, url: 'http://127.0.0.1:' + server.port };
}

test('Zoom controls keep the toolbar accent inside each hit area', { skip }, async t => {
  const { browser, url } = await viewer(t, 'document', '<!doctype html><p>Review</p>');
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(url);
  const tools = page.locator('.canvas-tools');
  const theme = page.locator('#theme-toggle');
  await theme.hover();
  const accent = await theme.evaluate(node => getComputedStyle(node).color);
  const ring = control => control.evaluate(node => {
    const style = getComputedStyle(node);
    return [style.color, style.outlineColor, style.outlineStyle, style.outlineWidth,
      style.outlineOffset, style.backgroundColor];
  });
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 720 });
    const group = await tools.boundingBox();
    for (const control of await tools.locator('button:visible, input').all()) {
      const box = await control.boundingBox();
      await control.hover();
      assert.deepEqual(await ring(control), [accent, accent, 'solid', '1px', '-3px', 'rgba(0, 0, 0, 0)']);
      assert.deepEqual(await control.boundingBox(), box);
      assert.deepEqual(await tools.boundingBox(), group);
    }
  }
  await tools.getByLabel('Zoom out').press('Tab');
  const input = tools.locator('input');
  await input.hover();
  assert.deepEqual(await ring(input), [accent, accent, 'solid', '2px', '-4px', 'rgba(0, 0, 0, 0)']);
});

test('Document zoom leaves fixed actions reachable on desktop and mobile', { skip }, async t => {
  const { browser, url } = await viewer(t, 'document', `<!doctype html>
    <button style="position:fixed;bottom:26px;left:24px;width:60px;height:24px" onclick="this.textContent+='!'">Save</button>`);
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(4000);
  await page.goto(url);
  const save = page.frameLocator('iframe').locator('button');
  await save.click();
  assert.equal(await save.innerText(), 'Save!');
  await page.locator('.top').getByLabel('Zoom in').click();
  const desktop = await zoomedButtonBox(page, save);
  await page.mouse.click(desktop.x + desktop.width / 2, desktop.y + desktop.height / 2);
  assert.equal(await save.innerText(), 'Save!!');

  await page.setViewportSize({ width: 320, height: 640 });
  await page.locator('#threadsBtn[aria-expanded="false"]').waitFor();
  const tools = page.locator('.canvas-tools');
  const initial = await tools.boundingBox();
  for (const button of await tools.locator('button').all()) {
    const { x, width, height } = await button.boundingBox();
    assert.ok(x >= 0 && x + width <= 320 && width >= 40 && height >= 40);
  }
  await page.getByRole('button', { name: 'Move zoom controls to top' }).tap();
  const mobile = await zoomedButtonBox(page, save);
  await page.touchscreen.tap(mobile.x + mobile.width / 2, mobile.y + mobile.height / 2);
  await save.filter({ hasText: 'Save!!!' }).waitFor();
  assert.equal(await save.innerText(), 'Save!!!');
  await page.getByRole('button', { name: 'Move zoom controls to bottom' }).press('Enter');
  assert.deepEqual(await tools.boundingBox(), initial);
});

test('The product name centers on the logo at high pixel density', { skip }, async t => {
  const { browser, url } = await viewer(t, 'document', '<!doctype html><p>Review</p>');
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.goto(url);
  const home = page.locator('.home');
  const offset = await home.evaluate(async (node, png) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)]));
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.canvas.width = bitmap.width;
    ctx.canvas.height = bitmap.height;
    ctx.drawImage(bitmap, 0, 0);
    const center = selector => {
      const { x, width } = node.querySelector(selector).getBoundingClientRect();
      const left = Math.round((x - node.getBoundingClientRect().x) * devicePixelRatio);
      const rows = [];
      for (let y = 0; y < bitmap.height; y++) {
        const pixels = ctx.getImageData(left, y, Math.round(width * devicePixelRatio), 1).data;
        const background = ctx.getImageData(0, y, 1, 1).data;
        if (pixels.some((value, i) => Math.abs(value - background[i % 4]) > 24)) rows.push(y);
      }
      return (rows[0] + rows.at(-1)) / 2;
    };
    return (center('span') - center('img')) / devicePixelRatio;
  }, Array.from(await home.screenshot()));
  assert.ok(Math.abs(offset) <= 0.75, `Product name offset from logo: ${offset}px`);
});

test('Canvas controls match Visual Docs in both themes', { skip }, async (t) => {
  const { browser, url } = await viewer(t, 'canvas', '<!doctype html><h1>Review</h1>');
  const page = await browser.newPage({ colorScheme: 'light' });
  const docs = await browser.newPage();
  page.setDefaultTimeout(4000);
  docs.setDefaultTimeout(4000);
  await docs.setContent(`
    <div class="diff-toolbar"><button>side by side</button><button class="active">unified</button></div>
    <button class="side-icon-btn"><svg class="icon"></svg></button>
    <div class="metarow"><button id="tb-comments-btn"><span class="icon-wrap"><svg class="icon"></svg></span>Comment</button></div>
    <div class="diagram-modal" style="pointer-events:none"><div class="dm-toolbar"><button></button></div></div>
    <div class="drawer-tabs"><button class="active">Open <span class="n">1</span></button></div>
    <div class="comment-entry"><div class="c-edit-actions"><button class="secondary">Cancel</button></div></div>
    <button class="composer-send"><svg class="icon"></svg></button>`);
  await docs.addStyleTag({ path: fileURLToPath(new URL('../../extras/visual-docs/server/assets/app.css', import.meta.url)) });
  await page.goto(url);

  function styles(locator, keys) {
    return locator.evaluate((node, keys) => {
      const style = getComputedStyle(node);
      return Object.fromEntries(keys.map(key => [key, style[key]]));
    }, keys);
  }

  async function compare(canvas, reference, ...extra) {
    const keys = ['backgroundColor', 'color', 'border', 'borderRadius', 'boxShadow', ...extra];
    assert.deepEqual(await styles(page.locator(canvas), keys), await styles(docs.locator(reference), keys), canvas);
  }

  const type = ['fontFamily', 'fontSize', 'fontWeight', 'padding'];
  const comment = page.locator('#commentBtn');
  const threads = page.locator('#threadsBtn');
  const colors = ['backgroundColor', 'borderColor', 'color'];
  async function checkIconButtons(size) {
    const keys = [...colors, 'borderWidth', 'borderRadius'];
    for (const [id, next] of [['#theme-toggle', '#commentBtn'], ['#markersBtn', '#close']]) {
      const button = page.locator(id);
      const idle = await styles(button, keys);
      const box = await button.boundingBox();
      assert.deepEqual([box.width, box.height], [size, size], id);
      const gap = (await page.locator(next).boundingBox()).x - box.x - box.width;
      if (size === 40 && id === '#theme-toggle') assert.equal(gap, 0);
      else assert.ok(gap >= 4);
      if (size === 28 || id === '#theme-toggle') assert.deepEqual(idle, await styles(comment, keys), id);
      await button.hover();
      assert.notDeepEqual(await styles(button, keys), idle, id);
      await page.mouse.move(0, 0);
      await page.locator(next).press('Shift+Tab');
      assert.equal(await button.evaluate(node => node.matches(':focus-visible')), true, id);
      assert.notEqual((await styles(button, ['outlineStyle'])).outlineStyle, 'none', id);
    }
  }
  const boxes = () => Promise.all([comment.boundingBox(), threads.boundingBox()]);
  for (const theme of ['light', 'dark']) {
    await docs.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
    if (theme === 'dark') await page.locator('#theme-toggle').click();
    await page.mouse.move(0, 0);
    await docs.mouse.move(550, 300);
    await page.locator('.canvas-tools').waitFor();
    await compare('body', 'body', 'fontFamily', 'fontSize', 'lineHeight');
    const toggle = docs.locator('.diff-toolbar button:not(.active)');
    const toggleStyle = [...type, 'lineHeight', 'borderRadius', 'backgroundColor', 'color'];
    assert.deepEqual(await styles(comment, toggleStyle), await styles(toggle, toggleStyle));
    await compare('#threadsBtn', '.diff-toolbar .active', ...type);
    await checkIconButtons(28);
    const gaps = await page.evaluate(async png => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)]));
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.canvas.width = bitmap.width;
      ctx.canvas.height = bitmap.height;
      ctx.drawImage(bitmap, 0, 0);
      return [...document.querySelectorAll('.topbtn .mobile-label')].map(label => {
        const { x, width } = label.getBoundingClientRect();
        const { y, height } = label.parentElement.getBoundingClientRect();
        const rows = [];
        for (let row = 2; row < height - 2; row++) {
          const pixels = ctx.getImageData(Math.round(x), Math.round(y) + row, Math.round(width), 1).data;
          if (pixels.some((value, i) => Math.abs(value - pixels[i % 4]) > 24)) rows.push(row);
        }
        return [label.textContent, rows[0], height - 1 - rows.at(-1)];
      });
    }, Array.from(await page.locator('.top').screenshot()));
    for (const [label, top, bottom] of gaps) assert.ok(Math.abs(top - bottom) <= 1, `${label} gaps ${top}/${bottom}`);
    const initial = await boxes();
    const [left, right] = initial;
    assert.equal(left.height, (await docs.locator('.side-icon-btn').boundingBox()).height);
    assert.equal(left.height, right.height);
    assert.ok(right.x - left.x - left.width >= 8);
    const active = await styles(threads, colors);
    const idle = await styles(comment, colors);
    for (const key of colors) assert.notEqual(active[key], idle[key], key);
    for (const button of [comment, threads]) {
      const frame = await styles(button, ['borderWidth', 'borderRadius', ...colors]);
      assert.equal(frame.borderWidth, '1px');
      assert.ok(parseFloat(frame.borderRadius) > 0);
      assert.notEqual(frame.borderColor, frame.backgroundColor);
      assert.notEqual(frame.borderColor, 'rgba(0, 0, 0, 0)');
      assert.notEqual(frame.backgroundColor, 'rgba(0, 0, 0, 0)');
    }
    const panel = await styles(page.locator('#panel'), ['backgroundColor', 'boxShadow']);
    assert.equal(panel.boxShadow, 'none');
    assert.equal((await styles(page.locator('.top'), ['backgroundColor'])).backgroundColor, panel.backgroundColor);
    await comment.click();
    await page.mouse.move(0, 0);
    assert.equal(await comment.getAttribute('aria-pressed'), 'true');
    assert.equal(await threads.getAttribute('aria-expanded'), 'true');
    assert.equal(await comment.locator('.crosshair-icon').isVisible(), true);
    assert.deepEqual(await styles(comment, colors), active);
    assert.deepEqual(await styles(threads, colors), active);
    assert.deepEqual(await boxes(), initial);
    await comment.hover();
    await docs.locator('#tb-comments-btn').hover();
    assert.deepEqual(await styles(comment, ['color']), await styles(docs.locator('#tb-comments-btn'), ['color']));
    await docs.mouse.move(550, 300);
    await comment.click();
    await page.locator('#close').click();
    await page.mouse.move(0, 0);
    assert.equal(await comment.getAttribute('aria-pressed'), 'false');
    assert.equal(await threads.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await styles(comment, colors), idle);
    assert.deepEqual(await styles(threads, colors), idle);
    assert.deepEqual(await boxes(), initial);
    const icon = ['width', 'height'];
    await compare('#theme-toggle svg:visible', '.side-icon-btn svg', ...icon);
    assert.deepEqual(await styles(threads.locator('svg'), icon), await styles(docs.locator('#tb-comments-btn svg'), icon));

    await compare('.canvas-tools', '.dm-toolbar', 'padding', 'gap');
    await compare('[aria-label="Zoom in"]', '.dm-toolbar button', 'height', 'minWidth');
    await comment.hover();
    await docs.locator('.secondary').hover();
    assert.deepEqual(await styles(comment, ['color', 'borderColor']), await styles(docs.locator('.secondary'), ['color', 'borderColor']));
    await docs.mouse.move(550, 300);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await comment.evaluate(node => node.matches(':focus-visible')), true);
    assert.notEqual((await styles(comment, ['outlineStyle'])).outlineStyle, 'none');
    await page.keyboard.press('Space');
    await page.mouse.move(0, 0);
    assert.deepEqual(await styles(comment, colors), active);
    await waitForOverlayPaint(page);
    await page.mouse.click(theme === 'light' ? 450 : 650, 300);
    await page.locator('#newText').fill('Review this caption');
    await compare('#cancelNew', '.secondary', ...type);
    await compare('.send', '.composer-send', 'width', 'height');
    await compare('.send svg', '.composer-send svg', ...icon);
    await page.locator('.send').hover();
    await docs.locator('.composer-send').hover();
    await compare('.send', '.composer-send');
    await page.getByRole('button', { name: 'Add comment' }).click();
    await page.mouse.move(0, 0);
    await docs.mouse.move(550, 300);
    const card = page.locator('#floating');
    await card.getByRole('button', { name: 'Resolve', exact: true }).waitFor();
    assert.ok((await card.boundingBox()).height <= 175);
    for (const label of ['Resolve', 'Thread details', 'Close conversation']) {
      const selector = '#floating button[aria-label="' + label + '"]';
      await compare(selector, '.side-icon-btn', 'width', 'height');
      assert.equal(await page.locator(selector).getAttribute('title'), label);
      await compare(selector + ' svg:visible', '.side-icon-btn svg', ...icon);
    }
    await compare('.send', '.composer-send', 'width', 'height');
    await card.getByRole('button', { name: 'Resolve', exact: true }).hover();
    await docs.locator('.side-icon-btn').hover();
    await compare('#floating [title="Resolve"]', '.side-icon-btn');
    await docs.mouse.move(550, 300);
    await card.getByRole('button', { name: 'Resolve', exact: true }).click();
    await card.waitFor({ state: 'hidden' });
    await threads.click();
    await page.locator('#resolvedTab').click();
    await page.locator('#threadscroll .threadhead').click();
    await page.mouse.move(0, 0);
    const reopen = card.getByRole('button', { name: 'Reopen' });
    await reopen.waitFor();
    await compare('#floating [title="Reopen"]', '.side-icon-btn', 'width', 'height');
    const resolved = card.locator('.event').filter({ hasText: 'You resolved this thread' });
    assert.ok(await resolved.locator('svg').isVisible());
    assert.ok(await resolved.locator('time').innerText());
    const tint = await styles(resolved, ['backgroundColor', 'color']);
    assert.notEqual(tint.backgroundColor, 'rgba(0, 0, 0, 0)');
    await reopen.click();
    await card.getByText('You reopened this thread').waitFor();
    const reopened = card.locator('.event').last();
    assert.ok(await reopened.locator('svg').isVisible());
    assert.notEqual((await styles(reopened, ['backgroundColor'])).backgroundColor, tint.backgroundColor);
    await page.keyboard.press('Escape');
    const pin = await styles(page.locator('.pin').first(), ['color']);
    assert.equal(pin.color, theme === 'dark' ? 'rgb(25, 25, 25)' : 'rgb(255, 255, 255)');
    await page.locator('#openTab').evaluate(tab => Promise.allSettled(tab.getAnimations().map(animation => animation.finished)));
    await compare('#openTab', '.drawer-tabs button', ...type, 'gap');
    await compare('#openCount', '.n', ...type);
  }

  for (const width of [390, 370, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await page.locator('#threadsBtn[aria-expanded="false"]').waitFor();
    assert.equal(await threads.locator('#total').innerText(), '2');
    const group = page.locator('.top-actions');
    const bounds = await group.boundingBox();
    assert.ok(bounds.height >= 34 && bounds.height <= 36 && bounds.x + bounds.width <= width);
    const controls = await group.locator('button:visible').all();
    assert.equal(controls.length, 4);
    let edge = bounds.x + 1;
    for (const control of controls) {
      const box = await control.boundingBox();
      assert.equal(box.x, edge);
      assert.ok(box.width >= 40 && box.height >= 40);
      edge += box.width;
    }
    assert.equal(edge, bounds.x + bounds.width - 1);
  }
  const mobile = await boxes();
  await threads.click();
  await page.mouse.move(0, 0);
  await checkIconButtons(40);
  const selected = await styles(threads, colors);
  assert.notDeepEqual(await styles(comment, colors), selected);
  await comment.click();
  await page.mouse.move(0, 0);
  assert.deepEqual(await styles(comment, colors), selected);
  assert.notDeepEqual(await styles(threads, colors), selected);
  assert.deepEqual(await boxes(), mobile);
  await comment.hover();
  assert.equal((await styles(comment, ['borderTopColor'])).borderTopColor, 'rgba(0, 0, 0, 0)');
  await waitForOverlayPaint(page);
  await page.mouse.click(180, 340);
  for (const selector of ['#theme-toggle', '#commentBtn', '#threadsBtn', '.send', '#cancelNew', '.fit']) {
    const { width, height } = await page.locator(selector).boundingBox();
    assert.ok(width >= 40 && height >= 40, selector);
  }
});

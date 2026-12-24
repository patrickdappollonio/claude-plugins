import { boxOf, clickAt } from './box.mjs';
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

for (const board of [false, true]) {
  test('Canvas pan gestures after focusing a ' + (board ? 'board child' : 'standalone canvas'), { skip }, async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'visual-canvas-pan-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const pages = [{ id: 'drawing', title: 'Drawing', type: 'canvas', file: 'drawing.html' }];
    if (board) pages.push({ id: 'notes', title: 'Notes', type: 'document', file: 'notes.html' });
    await writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Sketches', pages, board }));
    await writeFile(join(root, 'drawing.html'), '<input><button onclick="this.textContent=1">Run</button><div style="height:500px"><a href="#target" onauxclick="this.textContent=1">Drawing</a></div><canvas tabindex="0"></canvas>');
    if (board) await writeFile(join(root, 'notes.html'), '<div style="height:3000px">Notes</div>');
    const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'pan' });
    t.after(() => server.close());
    const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
    const browser = await chromium.launch({ executablePath });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const origin = 'http://127.0.0.1:' + server.port;
    await page.goto(origin);
    if (board) await page.locator('h2 [data-page="drawing"]').click();
    const frame = page.locator('.canvas-view iframe.fixed-canvas');
    const drawing = frame.contentFrame();
    const area = drawing.locator('div');
    await area.waitFor();
    await page.waitForFunction(() => !document.activeViewTransition);
    await clickAt(page, area);
    assert.ok(await frame.evaluate(node => document.activeElement === node));
    const canvas = page.locator('#canvas');
    const grab = () => page.waitForFunction(() =>
      getComputedStyle(document.querySelector('.frame-overlay')).cursor === 'grab');
    async function pan(dx, dy) {
      const before = await frame.boundingBox();
      const x = Math.round(before.x + before.width / 2);
      const y = Math.round(before.y + before.height / 2);
      await page.mouse.move(x, y);
      await page.keyboard.down('Space');
      await grab();
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 4 });
      await page.mouse.up();
      const after = await frame.boundingBox();
      assert.ok(Math.abs(after.x - before.x - dx) <= 1);
      assert.ok(Math.abs(after.y - before.y - dy) <= 1);
      await page.mouse.move(x, y);
      assert.deepEqual(await frame.boundingBox(), after);
      await page.keyboard.up('Space');
    }

    await pan(80, 60);
    if (board) {
      const theme = page.locator('#theme-toggle');
      await theme.focus();
      const original = await theme.getAttribute('aria-pressed');
      await page.keyboard.press('Space');
      const changed = await theme.getAttribute('aria-pressed');
      assert.notEqual(changed, original);
      await pan(-80, -60);
      assert.equal(await theme.getAttribute('aria-pressed'), changed);
      assert.ok(await canvas.evaluate(node => document.activeElement === node));
    } else {
      await clickAt(page, drawing.locator('canvas'));
      await pan(-80, -60);
    }

    const input = drawing.locator('input');
    await clickAt(page, input);
    await page.keyboard.press('Space');
    assert.equal(await input.inputValue(), ' ');

    await clickAt(page, area);
    await page.keyboard.down('Space');
    await grab();
    await canvas.focus();
    await page.keyboard.up('Space');
    await clickAt(page, area);

    await canvas.focus();
    await page.keyboard.down('Space');
    await grab();
    await input.focus();
    await page.keyboard.up('Space');
    await clickAt(page, area);

    const button = drawing.locator('button');
    await button.focus();
    await page.keyboard.press('Space');
    assert.equal(await button.textContent(), '1');
    if (!board) {
      const middle = { button: 'middle' };
      async function drag(x, y, dx, dy) {
        await frame.hover();
        const before = await frame.boundingBox();
        await page.mouse.move(x, y);
        await page.mouse.down(middle);
        // Let Chrome present each transformed frame before delivering another pointer sample.
        for (let step = 1; step <= 6; step++) {
          await page.mouse.move(x + dx * step / 6, y + dy * step / 6);
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        }
        await page.mouse.up(middle);
        await page.mouse.move(x, y);
        await page.waitForFunction(({ x, y }) => {
          const rect = document.querySelector('iframe.fixed-canvas').getBoundingClientRect();
          return Math.abs(rect.x - x) <= 1 && Math.abs(rect.y - y) <= 1;
        }, { x: before.x + dx, y: before.y + dy });
      }

      const link = drawing.locator('a');
      await clickAt(page, link, middle);
      const box = await boxOf(link);
      await drag(Math.round(box.x + 4), Math.round(box.y + 4), 120, 75);
      assert.equal(await link.textContent(), 'Drawing');
      const edge = await frame.boundingBox();
      await drag(Math.round(edge.x - 5), Math.round(edge.y + 100), -120, -75);
      const fitted = await frame.boundingBox();
      await page.getByRole('button', { name: 'Zoom in' }).click({ clickCount: 4 });
      assert.ok((await frame.boundingBox()).width > fitted.width * 2);
      await drag(500, 350, -270, 220);
      await drag(500, 350, 270, -220);

      const before = await frame.boundingBox();
      await page.mouse.down(middle);
      await button.evaluate(node => window.dispatchEvent(new Event('blur')));
      await page.mouse.move(470, 330);
      await page.mouse.up(middle);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      assert.deepEqual(await frame.boundingBox(), before);
    } else {
      await page.goto(origin + '/?page=notes');
      const notes = page.frameLocator('iframe').locator('div');
      await notes.evaluate(node => node.onauxclick = event => {
        node.textContent = event.defaultPrevented ? 'Blocked' : 'Middle click';
      });
      await notes.click({ button: 'middle', position: { x: 50, y: 50 } });
      assert.equal(await notes.textContent(), 'Middle click');
      await notes.click({ position: { x: 50, y: 50 } });
      await page.keyboard.press('Space');
      await page.frames().find(frame => frame.parentFrame()).waitForFunction(() => scrollY > 0);
    }
  });
}

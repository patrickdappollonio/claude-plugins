import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from '../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { updateThread } from '../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';

const demo = new URL('../plugins/visual-canvas/skills/visual-canvas/examples/demo/', import.meta.url);
const image = new URL('../assets/visual-canvas-viewer.png', import.meta.url);
const { VISUAL_CANVAS_PLAYWRIGHT, VISUAL_CANVAS_CHROMIUM } = process.env;
if (!VISUAL_CANVAS_PLAYWRIGHT || !VISUAL_CANVAS_CHROMIUM) {
  throw new Error('Set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM as for the browser tests.');
}

test('Capture the Field notes review for both READMEs', async t => {
  const { chromium } = (await import(pathToFileURL(VISUAL_CANVAS_PLAYWRIGHT))).default;
  const root = await mkdtemp(join(tmpdir(), 'canvas-screenshot-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(demo, root, { recursive: true, filter: path => basename(path) !== '.visual-canvas' });
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'screenshot' });
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: VISUAL_CANVAS_CHROMIUM });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1230, height: 810 }, deviceScaleFactor: 2,
    locale: 'en-US', timezoneId: 'UTC', reducedMotion: 'reduce', colorScheme: 'light',
  });
  page.setDefaultTimeout(8000);
  const now = Date.parse('2025-05-14T10:18:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  await page.clock.setFixedTime(now + 300_000);
  await page.goto(`http://127.0.0.1:${server.port}/?page=lake-walk`);

  async function pin(id, selector, horizontal, vertical, text) {
    const box = await page.frameLocator('iframe').locator(selector).evaluate(node => node.getBoundingClientRect().toJSON());
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await page.locator('.frame-overlay').click({ position: { x: box.x + horizontal * box.width, y: box.y + vertical * box.height } });
    const editor = page.getByRole('textbox', { name: 'New comment' });
    await editor.fill(text);
    await editor.press('Control+Enter');
    await page.locator(`.pin[data-thread="${id}"]`).waitFor();
    await page.keyboard.press('Escape');
    t.mock.timers.tick(60_000);
  }

  await pin(1, '#title', .51, .5, 'Could we name the lake in the headline?');
  await pin(2, '#landscape', .055, .78, 'Keep these trees in the mobile crop.');
  await updateThread(root, { action: 'status', id: '2', status: 'acknowledged', revision: 0 }, 'agent');
  await pin(3, '#landscape', .75, .76, 'Could the sun reflect on the lake?');
  const text = 'I’ll add a golden reflection.';
  await updateThread(root, { action: 'reply', id: '3', text }, 'agent');
  t.mock.timers.tick(60_000);
  await updateThread(root, { action: 'status', id: '3', status: 'reviewed' }, 'agent');
  await page.getByRole('button', { name: 'Open thread 3' }).click();
  await page.mouse.move(0, 0);
  await page.locator('#floating').getByText(text).waitFor();
  await page.locator('#panel').getByText('In progress').first().waitFor();
  await page.screenshot({ path: fileURLToPath(image), animations: 'disabled' });
});

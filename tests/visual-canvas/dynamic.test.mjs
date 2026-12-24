import assert from 'node:assert/strict';
import { clickPlacement } from './box.mjs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('comments follow a changed button inside a dynamically assigned srcdoc', { skip }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'dynamic-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'page.html'), String.raw`
    <iframe id="runs" srcdoc="Loading"></iframe>
    <script>
      window.starts = [];
      addEventListener('message', e => {
        if (e.data === 'started') starts.push(e.source);
      });
      addEventListener('load', () => {
        const shell = document.createElement('iframe');
        shell.id = 'extra';
        const html = '<button onclick="this.textContent=&quot;Track&quot;">Print</button>' +
          '<script>parent.postMessage("started", "*")<\/script>';
        shell.srcdoc = html;
        document.body.append(shell);
        document.querySelector('#runs').srcdoc = html;
      });
    </script>`);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'dynamic' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.port);
  const outer = page.frameLocator('iframe');
  const runs = outer.frameLocator('#runs').locator('button');
  const extra = outer.frameLocator('#extra').locator('button');
  const pin = id => page.locator(`.pin-layer [data-thread="${id}"]`);
  await runs.click();
  for (const [button, selector, quote] of [[runs, '#runs', 'Track'], [extra, '#extra', 'Print']]) {
    await page.getByRole('button', { name: 'Place a comment' }).click();
    await clickPlacement(page, await button.boundingBox());
    await page.locator('#newText').fill('Change action');
    const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
    await page.locator('#newform .send').click();
    const { thread } = await (await saved).json();
    await page.keyboard.press('Escape');
    assert.deepEqual(thread.anchor.frames, [selector]);
    assert.equal(thread.anchor.quote, quote);
    await pin(thread.id).waitFor();
  }
  assert.equal(await outer.locator('body').evaluate(() => window.starts.length), 2);
  await page.reload();
  await pin(2).waitFor();
  await page.locator('.threadhead .stale').waitFor();
  assert.equal(await runs.innerText(), 'Print');
  assert.equal(await pin(1).isVisible(), false);
  await runs.click();
  await pin(1).waitFor();
  assert.equal(await outer.locator('body').evaluate(() => window.starts.length), 2);
});

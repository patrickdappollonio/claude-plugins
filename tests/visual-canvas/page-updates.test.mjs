import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { readThreads, updateThread } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('the page switcher marks unseen sources and conversations until each page is opened', { skip }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'visual-canvas-updates-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = (id, content) => writeFile(join(root, id + '.html'), '<p>' + content + '</p>');
  await source('intro', 'Start here');
  await source('overview', 'Project overview');
  await source('details', 'Details');
  const comment = {
    action: 'create', pageId: 'overview', text: 'Private feedback',
    anchor: { kind: 'point', x: 0.5, y: 0.5, label: 'Overview' },
  };
  await updateThread(root, comment, 'user');
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'updates' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  context.setDefaultTimeout(5000);
  const origin = 'http://127.0.0.1:' + server.port;
  const trigger = page.getByRole('button', { name: 'Switch page' });
  const option = id => page.locator('[data-page="' + id + '"].switch-option');
  const dot = button => button.locator('.update-dot');
  const visit = async id => {
    await trigger.click();
    await option(id).click();
    // The previous page may already have no dot while navigation is pending.
    await page.waitForURL(origin + '/?page=' + id);
    await dot(trigger).waitFor({ state: 'hidden' });
  };
  await page.goto(origin + '/?page=intro');
  await trigger.click();
  await option('overview').getByText('Document · 1 open').waitFor();
  assert.equal(await page.locator('.update-dot:visible').count(), 0);
  await page.keyboard.press('Escape');
  await source('details', 'Private revisions');
  await dot(trigger).waitFor();
  await source('appendix', 'Appendix');
  await trigger.click();
  await dot(option('appendix')).waitFor();
  await dot(option('details')).waitFor();
  assert.equal(await dot(option('overview')).isVisible(), false);
  await page.reload();
  await dot(trigger).waitFor();
  const description = await trigger.evaluate(node => node.ariaDescribedByElements
    .map(item => item.ariaLabel || item.textContent).join(' '));
  assert.match(description, /Intro.*unseen updates/i);
  await trigger.press('Enter');
  await dot(option('details')).waitFor();
  await option('details').press('Enter');
  await dot(trigger).waitFor();
  await trigger.click();
  assert.equal(await dot(option('details')).isVisible(), false);
  const other = await context.newPage();
  await other.goto(origin + '/?page=intro');
  const otherDot = other.locator('#boardBtn .update-dot');
  await otherDot.waitFor();
  await option('appendix').click();
  await otherDot.waitFor({ state: 'hidden' });
  await source('intro', 'Read in the other tab');
  await other.frameLocator('iframe').getByText('Read in the other tab').waitFor();
  await dot(trigger).waitFor({ state: 'hidden' });
  await other.reload();
  await other.locator('#boardBtn').waitFor();
  assert.equal(await otherDot.isVisible(), false);
  await other.close();
  await page.reload();
  await trigger.waitFor();
  assert.equal(await dot(trigger).isVisible(), false);

  await page.setViewportSize({ width: 390, height: 700 });
  await page.emulateMedia({ colorScheme: 'dark' });
  const thread = await updateThread(root, comment, 'user');
  const checkUpdate = async () => {
    await dot(trigger).waitFor();
    await trigger.click();
    await dot(option('overview')).waitFor();
    assert.match(await option('overview').getAttribute('aria-description'), /unseen updates/i);
    await option('overview').click();
    await visit('intro');
  };
  await checkUpdate();
  await updateThread(root, { action: 'reply', id: thread.id, text: 'Agent response' }, 'agent');
  await checkUpdate();
  await updateThread(root, { action: 'status', id: thread.id, status: 'reviewed' }, 'agent');
  await checkUpdate();
  const store = join(root, '.visual-canvas', 'threads.json');
  const threads = readThreads(root);
  threads[1].messages[0].text = 'Edited feedback';
  await writeFile(store, JSON.stringify({ threads }));
  await checkUpdate();
  await writeFile(store, JSON.stringify({ threads: [] }));
  await checkUpdate();
  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  const { token } = await (await page.request.get(origin + '/api/workspace')).json();
  assert.ok(!saved.includes(token));
  assert.doesNotMatch(saved, /Private|Agent response|Edited feedback/);

  await page.evaluate(() => {
    localStorage.clear();
    const padding = 'x'.repeat(4 * 1024 * 1024);
    for (let size = padding.length; size > 0; size >>= 1) {
      try {
        localStorage.setItem(String(size), padding.slice(0, size));
      } catch (error) {
        if (error.name !== 'QuotaExceededError') throw error;
      }
    }
  });
  await page.reload();
  await trigger.waitFor();
  await source('overview', 'Revised overview');
  await checkUpdate();
  assert.equal(await page.evaluate(() => Object.keys(localStorage).every(key => /^\d+$/.test(key))), true);
});

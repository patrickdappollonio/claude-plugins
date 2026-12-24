import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { importWorkspace } from '../../plugins/visual-canvas/skills/visual-canvas/lib/import.mjs';

const demo = new URL('../../plugins/visual-canvas/skills/visual-canvas/examples/demo/', import.meta.url);
const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const chromiumPath = process.env.VISUAL_CANVAS_CHROMIUM;

test('imported fences and demo controls render offline in an opaque iframe', {
  skip: !(playwrightPath && chromiumPath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM',
}, async (t) => {
  const { chromium } = (await import(pathToFileURL(playwrightPath).href)).default;
  const browser = await chromium.launch({ executablePath: chromiumPath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ colorScheme: null, viewport: { width: 950, height: 800 } });
  const remoteRequests = [];
  await page.route(/https?:\/\//, (route) => {
    remoteRequests.push(route.request().url());
    return route.abort();
  });
  // Match the viewer's HTTP origin so Chrome can isolate the sandboxed frame.
  const viewer = 'http://127.0.0.1/';
  await page.route(viewer, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }), { times: 1 });
  await page.goto(viewer);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  async function render(html, width = 900) {
    await page.setContent(`<iframe sandbox="allow-scripts" width="${width}" height="700"></iframe>`);
    await page.locator('iframe').evaluate((frame, source) => { frame.srcdoc = source; }, html);
    return page.frameLocator('iframe');
  }

  const root = await mkdtemp(join(await realpath(tmpdir()), 'visual-canvas-import-browser-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'fences.md');
  const dest = join(root, 'imported');
  const fences = [
    ['js', 'const answer = 42;'],
    ['mermaid', 'flowchart LR\n  A --> B'],
    ['nomnoml', '[A] -> [B]'],
    ['api', 'GET /field-notes\n\nHTTP/1.1 200 OK\n\n{"count": 2}'],
    ['openapi', 'openapi: 3.0.0\ninfo:\n  title: Field notes\n  version: 1\npaths:\n  /notes:\n    get:\n      summary: List notes'],
    ['diff', '--- a/notes.md\n+++ b/notes.md\n@@ -1 +1 @@\n-old\n+new'],
    ['migration', '-- up\nCREATE TABLE notes (id INT);\n-- down\nDROP TABLE notes;'],
    ['filetree', 'A  notes.md  Field notes'],
    ['tldr', 'A **short** summary.'],
    ['decisions', 'Choose a route.'],
    ['question', 'Which route?\n- North\n- South'],
  ];
  const markdown = '# Rich fences\n\n' + fences.map(([language, text]) => '```' + language + '\n' + text + '\n```').join('\n\n');
  await writeFile(join(root, 'café map.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24"><rect width="48" height="24"/></svg>');
  const images = '\n\n![Map](<café map.svg>) ![Detail](café%20map.svg) <img src="café map.svg" alt="Route">';
  await writeFile(source, markdown + images + '\n\n> [!NOTE]\n> Check your route.\n\n<script>throw Error("Markdown script ran");</script>');
  await importWorkspace(dest, source);
  const document = await render(await readFile(join(dest, 'fences.html'), 'utf8'));
  const selectors = [
    '.mermaid-block svg', '.nomnoml-block svg', '.api-block', '.openapi-block .oa-op', '.diff-block .d2h-wrapper',
    '.migration-block .migration-pane', '.filetree-block table', '.tldr-block strong',
    '.decisions-block', '.question-block .q-answered', '.admonition',
  ];
  for (const selector of selectors) {
    await document.locator(selector).first().waitFor({ timeout: 5000 });
  }
  assert.equal(await document.locator('.render-error').count(), 0);
  assert.equal(await document.locator('html').evaluate(() => self.origin), 'null');
  const keyword = document.locator('.hljs-keyword').first();
  const ink = () => keyword.evaluate((node) => getComputedStyle(node).color);
  const diff = document.locator('.diff-block .d2h-wrapper');
  const diffBackground = () => diff.evaluate((node) => getComputedStyle(node).backgroundColor);
  const diagram = document.locator('.mermaid-block svg').first();
  const initialDiagram = await diagram.elementHandle();
  const lightDiff = await diffBackground();
  const light = await ink();
  await page.locator('iframe').evaluate((frame) => { frame.style.colorScheme = 'dark'; });
  await document.locator('html[data-theme="dark"]').waitFor({ timeout: 3000 });
  assert.notEqual(await ink(), light);
  assert.notEqual(await diffBackground(), lightDiff);
  assert.ok(await document.locator('.mig-updown.side-by-side').isVisible());

  await initialDiagram.waitForElementState('hidden', { timeout: 5000 });
  await diagram.click({ timeout: 5000 });
  await document.locator('.dm-in').click({ timeout: 5000 });
  const stage = document.locator('.dm-stage');
  const fill = (locator) => locator.locator('.node rect').first().evaluate(node => getComputedStyle(node).fill);
  const darkFill = await fill(stage);
  const darkDiagram = await diagram.elementHandle();
  await stage.evaluate(node => { node.scrollLeft = 45; });
  await page.locator('iframe').evaluate(frame => { frame.style.colorScheme = 'light'; });
  await darkDiagram.waitForElementState('hidden', { timeout: 5000 });
  assert.notEqual(await fill(diagram), darkFill);
  assert.equal(await fill(stage), await fill(diagram));
  assert.equal(await stage.evaluate(node => node.scrollLeft), 45);
  assert.notEqual(await stage.locator('marker').first().getAttribute('id'), await diagram.locator('marker').first().getAttribute('id'));
  assert.equal(await document.locator('.dm-level').textContent(), '125%');
  await document.locator('.dm-close').click();
  for (const alt of ['Map', 'Detail', 'Route']) {
    const image = document.getByAltText(alt, { exact: true });
    await image.evaluate((element) => element.decode(), undefined, { timeout: 5000 });
    assert.equal(await image.evaluate((element) => element.naturalWidth), 48);
  }

  const lake = await render(await readFile(new URL('lake-walk.html', demo), 'utf8'), 385);
  await lake.locator('#landscape').evaluate((image) => image.decode());
  assert.equal(await lake.locator('#landscape').evaluate((image) => image.naturalWidth), 1000);
  assert.ok(await lake.locator('html').evaluate((html) => html.scrollHeight > innerHeight));

  const comparison = await readFile(new URL('search-comparison.html', demo), 'utf8');
  const columns = () => page.frameLocator('iframe').locator('#comparison')
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
  await (await render(comparison)).locator('#comparison').waitFor();
  assert.equal(await columns(), 2);
  await (await render(comparison, 385)).locator('#comparison').waitFor();
  assert.equal(await columns(), 1);

  const studio = await render(await readFile(new URL('studio-settings.html', demo), 'utf8'));
  await studio.locator('#save-settings').click();
  assert.equal(await studio.locator('#save-status').textContent(), 'Saved for this preview');

  const mixing = await render(await readFile(new URL('mixing-desk.html', demo), 'utf8'), 385);
  const originalWave = await mixing.locator('#wave').getAttribute('d');
  await mixing.locator('#preset-focus').click();
  assert.equal(await mixing.locator('#value-tone').textContent(), '80%');
  assert.notEqual(await mixing.locator('#wave').getAttribute('d'), originalWave);
  await mixing.locator('#mute-tone').click();
  assert.equal(await mixing.locator('#level').textContent(), '18%');
  assert.deepEqual(errors, []);
  assert.deepEqual(remoteRequests, []);
});

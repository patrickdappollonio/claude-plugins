import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('Download saves only the selected page source and reopens offline', { skip }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'canvas-download-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = await mkdtemp(join(tmpdir(), 'canvas-output-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  const pages = [
    { id: 'con', type: 'document', title: '../Résumé * / Notes', file: 'notes.html' },
    { id: 'art', type: 'canvas', title: 'Art', file: 'art.html' },
  ];
  const manifest = (pages) => writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Review', pages }));
  await manifest(pages);
  const notes = '<!doctype html><h1>Notes</h1>';
  const art = `<!doctype html><h1>冬 ❄</h1>
    <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
    <iframe srcdoc="<b>nested</b>"></iframe>
    <script>document.body.dataset.loaded = 'yes'</script>`;
  await writeFile(join(root, 'notes.html'), notes);
  await writeFile(join(root, 'art.html'), art);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'download' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port);
  const top = page.locator('.top');
  async function download(container, title, filename, expected, keyboard = false) {
    const label = 'Download ' + title + ' as HTML';
    const button = container.getByRole('button', { name: label, exact: true });
    await button.waitFor();
    assert.equal(await button.getAttribute('title'), label);
    const { x, width, height } = await button.boundingBox();
    assert.ok(x >= 0 && x + width <= 320 && width >= 40 && height >= 40);
    assert.ok(await top.evaluate(node => node.scrollWidth <= node.clientWidth));
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      keyboard ? button.press('Enter') : button.tap(),
    ]);
    assert.equal(file.suggestedFilename(), filename);
    const path = join(output, file.suggestedFilename());
    await file.saveAs(path);
    assert.equal((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''), expected);
    return path;
  }

  await page.locator('.board-view').waitFor();
  assert.equal(await top.getByRole('button', { name: /Download/ }).count(), 0);
  await page.locator('#commentBtn').tap();
  await download(page.locator('.board-grid'), pages[0].title, 'Résumé Notes.html', notes);
  assert.equal(await page.locator('#commentBtn').getAttribute('aria-pressed'), 'true');
  await page.locator('h2 [data-page=con]').tap();
  await page.locator('#newText').fill('Private feedback');
  await page.getByRole('button', { name: 'Add comment' }).tap();
  await page.locator('.pin:not(.pending-pin)').first().waitFor();
  await page.keyboard.press('Escape');
  await download(page.locator('.board-grid'), 'Art', 'Art.html', art, true);
  await page.getByRole('button', { name: 'Art', exact: true }).tap();
  await download(top, 'Art', 'Art.html', art);
  const title = top.locator('#crumbTitle');
  assert.ok(await title.evaluate(node => node.clientWidth >= node.scrollWidth));
  assert.ok(await top.getByRole('link', { name: 'Visual Canvas' }).isVisible());
  const updated = art.replace('冬', '春');
  await writeFile(join(root, 'art.html'), updated);
  await page.frameLocator('iframe.fixed-canvas').getByText('春 ❄').waitFor();
  const renamed = { ...pages[1], title: 'Methodology & Noise Check' };
  await manifest([pages[0], renamed]);
  const path = await download(top, renamed.title, 'Methodology and Noise Check.html', updated, true);
  await manifest(pages.slice(0, 1));
  await page.getByRole('heading', { name: pages[0].title }).waitFor();
  await download(top, pages[0].title, 'Résumé Notes.html', notes);
  for (const [title, filename] of [
    ['CON.txt', '_CON.txt.html'],
    ['...', 'canvas-con.html'],
    ['冬'.repeat(100), '冬'.repeat(83) + '.html'],
  ]) {
    await manifest([{ ...pages[0], title }]);
    await download(top, title, filename, notes);
  }
  assert.equal(await readFile(join(root, 'art.html'), 'utf8'), updated);

  const offline = await browser.newPage({ offline: true });
  offline.setDefaultTimeout(4000);
  await offline.goto(pathToFileURL(path).href);
  assert.equal(await offline.locator('h1').innerText(), '春 ❄');
  assert.equal(await offline.locator('img').evaluate(image => image.naturalWidth), 1);
  assert.equal(await offline.locator('body').getAttribute('data-loaded'), 'yes');
  assert.equal(await offline.frameLocator('iframe').locator('b').innerText(), 'nested');
});

test('downloads strip current and obsolete answers from existing Visual Docs imports', { skip }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'canvas-download-answers-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { renderMarkdownDocument } = await import('../../plugins/visual-canvas/skills/visual-canvas/lib/import-documents.mjs');
  const question = 'What next?';
  const answers = { '089npfx': 'Private choice', removed: 'Obsolete choice' };
  const markdown = '# Review\n\nA **public** note.\n\n```question\n' + question + '\n```';
  const source = await renderMarkdownDocument({ title: 'Review', files: {}, markdown, answers, languages: new Set(['code']) });
  await writeFile(join(root, 'notes.html'), source);
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'download' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port);
  await page.frameLocator('iframe').getByText('Private choice').waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download Notes/ }).click(),
  ]);
  const file = join(root, '.download.html');
  await download.saveAs(file);
  assert.doesNotMatch(await readFile(file, 'utf8'), /Private choice|Obsolete choice/);
  assert.equal(await readFile(join(root, 'notes.html'), 'utf8'), source);
  const offline = await browser.newPage({ offline: true });
  offline.setDefaultTimeout(5000);
  await offline.goto(pathToFileURL(file).href);
  await offline.getByText('unanswered').waitFor();
  assert.equal(await offline.locator('strong').first().innerText(), 'public');
});

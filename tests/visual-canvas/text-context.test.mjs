import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { validateHit } from '../../plugins/visual-canvas/skills/visual-canvas/web/frame-policy.js';
import { boxOf, clickAt, waitForOverlayPaint } from './box.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';

test('frame hits allow only compact, bounded context even on an empty point', () => {
  const hit = context => validateHit({ type: 'canvas:hit', request: 1, point: { x: 0, y: 0 }, target: null, context });
  const context = { headings: ['Workshops'], controls: ['Back'] };
  assert.ok(hit(context));
  for (const invalid of [null, {}, { headings: [] }, { ...context, text: 'extra' },
    { headings: [], controls: [] }, { ...context, headings: new Array(1) },
    { ...context, controls: Array(5).fill('Back') }, { ...context, headings: ['a'.repeat(81)] },
    { ...context, controls: [' '] }, { ...context, headings: ['x\ny'] }, { ...context, controls: [1] }]) {
    assert.equal(hit(invalid), null);
  }
});

async function viewer(t, pages, board = false) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-context-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  if (pages) {
    const manifest = pages.map(({ html, id, ...page }) => ({ ...page, id, file: id + '.html' }));
    await writeFile(join(root, 'canvas.json'), JSON.stringify({ title: 'Review', board, pages: manifest }));
    for (const { id, html } of pages) await writeFile(join(root, id + '.html'), html);
  } else {
    await cp(new URL('../../plugins/visual-canvas/skills/visual-canvas/examples/walkthrough-single/', import.meta.url),
      root, { recursive: true });
  }
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'context' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:' + server.port);
  const frame = page.frameLocator('.frame-wrapper iframe');
  async function place(target, x = .5, y = .5, beforeSave) {
    await page.getByRole('button', { name: 'Place a comment' }).click();
    if (!board) await waitForOverlayPaint(page);
    const box = await boxOf(target);
    await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
    await page.locator('#newText').fill('Review here');
    if (beforeSave) await beforeSave();
    const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
    await page.locator('#newform .send').click();
    const { thread, error } = await (await saved).json();
    assert.ok(thread, error);
    await page.getByRole('button', { name: 'Close conversation' }).click();
    return thread.anchor;
  }
  return { page, frame, place };
}

test('the same header identifies each visit to a different workshop', { skip }, async t => {
  const { page, frame, place } = await viewer(t);
  const header = frame.locator('header');
  await clickAt(page, frame.getByText('Explore screen printing'));
  const printing = await place(header, .3);
  await clickAt(page, frame.getByRole('button', { name: 'Back to workshops' }));
  await clickAt(page, frame.getByText('Explore bookbinding'));
  const binding = await place(header, .7);
  for (const anchor of [printing, binding]) {
    assert.equal(anchor.kind, 'html');
    assert.ok(await header.evaluate((el, selector) => document.querySelector(selector) === el, anchor.element));
  }
  assert.deepEqual(printing.context, { headings: ['Screen printing', 'Before you arrive'], controls: ['Back to workshops'] });
  assert.deepEqual(binding.context, { headings: ['Bookbinding', 'Before you arrive'], controls: ['Back to workshops'] });
});

test('blank points capture visible labels at placement without hidden text or form entries', { skip }, async t => {
  const { frame, place } = await viewer(t, [{ id: 'review', title: 'Review', type: 'document', html: `
    <h1>Above the fold</h1><div style="height:900px"></div>
    <h2 style="pointer-events:none">Visit <span aria-hidden="true">secret</span> details <input value="secret"><output>secret</output></h2>
    <h3 inert>secret</h3><h3 style="opacity:0">secret</h3><h3 hidden>secret</h3>
    <div style="height:2px;overflow:hidden"><h3>secret</h3></div>
    <h3 contenteditable>secret</h3><button role="textbox">secret</button>
    <div role="button">Confirm <textarea>secret</textarea><span style="visibility:hidden">secret</span></div>
    <button style="display:block;height:24px;line-height:24px;white-space:pre;overflow:hidden;padding:0;border:0">Next
secret</button>
    <button style="position:absolute;left:-900px">secret</button>
    <script>
      window.tracks = [];
      addEventListener('message', e => { if (e.data.type === 'canvas:track') tracks.push(e.data); });
    </script>` }]);
  const heading = frame.locator('h2');
  await heading.evaluate(el => el.scrollIntoView());
  const point = await place(frame.locator('html'), .7, .93, async () => {
    await heading.evaluate(el => { el.textContent = 'Updated'; });
  });
  assert.equal(point.kind, 'point');
  assert.deepEqual(point.context.headings, ['Visit details']);
  assert.deepEqual(point.context.controls.toSorted(), ['Confirm', 'Next']);
  const tracks = await heading.evaluate(() => window.tracks.flatMap(e => e.anchors));
  assert.ok(tracks.some(({ id }) => id === '1'));
  assert.ok(tracks.every(({ anchor }) => !anchor.context));
});

test('inline markup keeps words and punctuation intact and clipped words stay out of labels', { skip }, async t => {
  const { frame, place } = await viewer(t, [{ id: 'review', title: 'Review', type: 'document', html: `
    <h2>Book<strong>binding</strong> <span>studio</span></h2>
    <h2 style="width:4ch;overflow:hidden;white-space:nowrap">Bookbinding</h2>
    <div style="clip-path:inset(50%);pointer-events:none"><h2>Previous screen</h2></div>
    <button>Next<span>…</span></button>` }]);
  const anchor = await place(frame.getByRole('button'));
  assert.deepEqual(anchor.context, { headings: ['Bookbinding studio'], controls: ['Next…'] });
});

test('active labels describe actions without taking values from fields or selected data', { skip }, async t => {
  const { frame, place } = await viewer(t, [{ id: 'review', title: 'Review', type: 'document', html: `
    <button aria-pressed="true">Bold</button>
    <a href="#page" aria-current="page">Home</a>
    <div role="button" aria-expanded="true">Details <span role="combobox">Private</span></div>
    <button role="combobox" aria-expanded="true">Jane Doe</button>
    <table><tr aria-selected="true"><td>Client name</td></tr></table>
    <div aria-current="step">Unrelated</div>
    <h1>Editor</h1>` }]);
  const anchor = await place(frame.locator('h1'));
  assert.deepEqual(anchor.context.controls.toSorted(), ['Bold (pressed)', 'Details (expanded)', 'Home (current)']);
});

test('native disclosures and long tab labels retain their active state within the label limit', { skip }, async t => {
  const { frame, place } = await viewer(t, [{ id: 'review', title: 'Review', type: 'document', html: `
    <details open><summary>Options</summary></details>
    <button role="tab" aria-selected="true">${'A'.repeat(78)}</button>
    <button role="tab" aria-selected="false">Print</button>` }]);
  const anchor = await place(frame.locator('summary'));
  assert.deepEqual(anchor.context.controls, ['Options (expanded)', 'A'.repeat(69) + ' (selected)', 'Print']);
});

test('a zoomed nested image keeps only labels inside the displayed portion of the frame', { skip }, async t => {
  const { page, frame, place } = await viewer(t, [{
    id: 'demo', title: 'Demo', type: 'canvas', width: 960, height: 640,
    html: `<body style="margin:0"><iframe id="child" style="width:960px;height:640px;border:0" srcdoc="
      <h1>Outside the zoomed region</h1>
      <div style='position:absolute;left:420px;top:250px'>
        <h2>Palette</h2>
        <img width='100' height='50' src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%22 height=%2250%22/%3E'>
      </div>"></iframe>`,
  }]);
  const zoom = page.getByRole('textbox', { name: 'Zoom level' });
  await zoom.fill('400%');
  await zoom.press('Enter');
  const anchor = await place(frame.frameLocator('#child').locator('img'));
  assert.equal(anchor.kind, 'image');
  assert.deepEqual(anchor.frames, ['#child']);
  assert.match(anchor.crop, /^data:image\/png;base64,/);
  assert.deepEqual(anchor.context, { headings: ['Palette'], controls: [] });
});

test('a dialog and active controls take priority over surrounding actions and distant headings', { skip }, async t => {
  const { frame, place } = await viewer(t, [{ id: 'panel', title: 'Panel', type: 'document', html: `
    <h2>History</h2><h2>Home</h2><h2>Inbox</h2><h2>Contact</h2><h2>Profile</h2>
    <button>New</button><button>More</button><button>Close</button><button>Save</button>
    <button role="tab" aria-selected="true">Print</button>
    <div role="dialog"><h2>Options</h2><button>Start</button></div>` }]);
  const anchor = await place(frame.getByText('Start'));
  assert.equal(anchor.context?.headings[0], 'Options');
  assert.ok(anchor.context.headings.includes('Profile'));
  assert.ok(!anchor.context.headings.includes('History'));
  assert.ok(anchor.context.controls.includes('Start'));
  assert.ok(anchor.context.controls.includes('Print (selected)'));
  assert.ok(anchor.context.headings.length <= 4 && anchor.context.controls.length <= 4);
});

test('board and preview pins include nearby visible card titles without scanning preview content', { skip }, async t => {
  const { page, place } = await viewer(t, ['Plans', 'Results'].map(title =>
    ({ title, id: title.toLowerCase(), type: 'document', html: '<h1>Preview content</h1>' })), true);
  const preview = await place(page.locator('[data-preview="results"]'));
  const title = await place(page.locator('[data-page="plans"] .board-text'));
  assert.equal(preview.kind, 'preview');
  assert.equal(title.kind, 'board');
  assert.deepEqual(preview.context, { headings: ['Results', 'Plans'], controls: [] });
  assert.deepEqual(title.context, { headings: ['Plans', 'Results'], controls: [] });
});

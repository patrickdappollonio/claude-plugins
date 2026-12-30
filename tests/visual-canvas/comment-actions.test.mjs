import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';
import { boxOf, clickAt, waitForOverlayPaint } from './box.mjs';
import { readThreads, updateThread } from '../../plugins/visual-canvas/skills/visual-canvas/lib/threads.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
const skip = !(playwrightPath && executablePath) && 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

async function openThread(t, { mobile = false, replies = false, fixed = false } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'canvas-actions-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  if (fixed) await writeFile(join(root, 'canvas.json'), JSON.stringify({
    title: 'Drawing', pages: [{ id: 'review', title: 'Review', type: 'canvas', file: 'review.html' }],
  }));
  await writeFile(join(root, 'review.html'), `<!doctype html><h1>Review</h1>
    <button onclick="this.textContent='Saved'">Save</button>
    <iframe style="display:block" srcdoc="<input>"></iframe>`);
  const anchor = { kind: 'point', label: 'Heading', x: 0.25, y: 0.25 };
  await updateThread(root, { action: 'create', pageId: 'review', anchor, text: 'Change the title' }, 'user');
  if (replies) {
    await updateThread(root, { action: 'status', id: '1', status: 'reviewed' }, 'agent');
    await updateThread(root, { action: 'reply', id: '1', text: 'Which title?' }, 'agent');
    await updateThread(root, { action: 'reply', id: '1', text: 'The main heading' }, 'user');
  }
  const server = await startServer(root, { hosts: ['127.0.0.1'], control: 'actions' });
  t.after(() => server.close());
  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage(mobile
    ? { isMobile: true, hasTouch: true, viewport: { width: 390, height: 700 } }
    : {});
  page.setDefaultTimeout(4000);
  const url = 'http://127.0.0.1:' + server.port + '/?thread=1';
  await page.goto(url);
  const card = page.locator('#floating');
  await card.getByText('Change the title').waitFor();
  return {
    root, page, card, url, threads: () => readThreads(root),
    pin: button(page, 'Open thread 1'),
    menu: button(card, 'Thread actions'),
    editor: page.getByRole('textbox', { name: 'Edit comment' }),
    dialog: page.getByRole('dialog').or(page.getByRole('alertdialog')),
  };
}

async function checkShortcutHint(page, editor, action) {
  const hintId = await editor.getAttribute('aria-describedby');
  assert.ok(hintId, 'The composer has a shortcut description');
  const hint = page.locator('#' + hintId);
  assert.ok(await hint.isVisible());
  assert.equal((await hint.innerText()).replace(/\s+/g, ' '), `Enter to ${action} Shift+Enter for a new line`);
  assert.ok(await editor.evaluate(node => {
    const hint = document.getElementById(node.getAttribute('aria-describedby'));
    const box = hint.getBoundingClientRect();
    const container = node.closest('#floating, dialog').getBoundingClientRect();
    return box.top >= node.getBoundingClientRect().bottom &&
      box.bottom <= container.bottom && box.right <= container.right &&
      hint.scrollWidth <= hint.clientWidth;
  }), 'The hint fits below the composer');
}

test('Enter sends replies and saves edits while Shift+Enter inserts a line break', { skip }, async t => {
  const { page, card, editor, dialog, threads } = await openThread(t);
  const reply = card.locator('.reply');
  await checkShortcutHint(page, reply, 'send');
  await reply.fill('Keep `word`');
  await reply.locator('code').dblclick();
  await page.keyboard.press('Backspace');
  assert.equal(await reply.evaluate(node => node.value), 'Keep ');
  await page.keyboard.press('Control+z');
  assert.equal(await reply.evaluate(node => node.value), 'Keep `word`');
  await reply.fill('First');
  await reply.press('Shift+Enter');
  await reply.pressSequentially('Second');
  assert.equal(await reply.evaluate(node => node.value), 'First\nSecond');
  await reply.press('Shift+Enter');
  await reply.pressSequentially('+ First choice');
  await reply.press('Shift+Enter');
  const emptyItem = reply.locator('ul li').nth(1);
  assert.ok(await emptyItem.isVisible(), 'The next bullet is visible before typing');
  assert.equal((await emptyItem.innerText()).trim(), '');
  assert.equal(await emptyItem.evaluate(node => getComputedStyle(node, '::marker').listStyleType), 'disc');
  assert.equal(await reply.evaluate(node => node.value), 'First\nSecond\n+ First choice\n+ ');
  await reply.press('Shift+Enter');
  assert.equal(await reply.locator('ul li').count(), 1);
  assert.ok(await reply.locator(':scope > p').last().isVisible());
  assert.equal(await reply.evaluate(node => node.value), 'First\nSecond\n+ First choice\n');
  assert.equal(threads()[0].messages.length, 1);
  await reply.press('Control+z');
  assert.ok(await emptyItem.isVisible());
  await reply.pressSequentially('Second choice');
  await reply.press('Shift+Enter');
  await reply.press('Shift+Enter');
  await reply.pressSequentially('After the list');
  const replyMarkdown = 'First\nSecond\n+ First choice\n+ Second choice\nAfter the list';
  assert.equal(await reply.evaluate(node => node.value), replyMarkdown);
  const sent = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
  await reply.press('Enter');
  await sent;
  await card.getByText('First Second', { exact: true }).waitFor();
  assert.equal(threads()[0].messages[1].text, replyMarkdown);
  await button(card, 'Comment actions').first().click();
  await button(page, 'Edit comment').click();
  await checkShortcutHint(page, editor, 'save');
  await editor.fill('Edited');
  await editor.press('Shift+Enter');
  await editor.pressSequentially('text');
  assert.equal(await editor.evaluate(node => node.value), 'Edited\ntext');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/threads') && r.request().method() === 'POST');
  await editor.press('Enter');
  await saved;
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(threads()[0].messages[0].text, 'Edited\ntext');
});

test('Resolve shows a conflict when a reply arrives during the request', { skip }, async t => {
  const { page, root, card, threads } = await openThread(t);
  await page.route('**/api/threads', async route => {
    if (route.request().method() === 'POST') {
      await updateThread(root, { action: 'reply', id: '1', text: 'One more change' }, 'user');
    }
    await route.continue();
  });
  await button(card, 'Resolve').click();
  await card.getByText(/Thread changed/).waitFor();
  assert.equal(threads()[0].status, 'submitted');
  await page.unroute('**/api/threads');
  await card.getByText('One more change').waitFor();
  await button(card, 'Resolve').click();
  await card.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
  await page.locator('#resolvedTab').click();
  await page.locator('#threadscroll [data-thread="1"]').click();
  await button(card, 'Reopen').waitFor();
});

async function delayThreadSave(page) {
  const committed = Promise.withResolvers();
  const deliver = Promise.withResolvers();
  await page.route('**/api/threads', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    committed.resolve(response);
    await deliver.promise;
    await route.fulfill({ response });
  });
  return { committed: committed.promise, deliver: deliver.resolve };
}

async function checkDelayedRefresh(page, deliver, id, check) {
  const refresh = Promise.withResolvers();
  await page.route('**/api/threads', route => refresh.resolve(route), { times: 1 });
  deliver();
  const route = await refresh.promise;
  assert.equal(route.request().method(), 'GET');
  await check();
  const response = await route.fetch();
  const json = await response.json();
  const thread = json.threads.find(item => item.id === id);
  const text = 'Follow-up from the agent';
  thread.messages.push({ author: 'agent', text, at: new Date().toISOString() });
  thread.revision++;
  await route.fulfill({ response, json });
  await page.locator('#floating').getByText(text).waitFor();
  await check();
}

test('a live refresh during Resolve leaves the next selection open', { skip, timeout: 15000 }, async t => {
  const { page, root, card } = await openThread(t);
  const { committed, deliver } = await delayThreadSave(page);
  try {
    const resolve = button(card, 'Resolve');
    await resolve.click();
    assert.ok((await committed).ok());
    await updateThread(root, {
      action: 'create', pageId: 'review',
      anchor: { kind: 'point', x: 0.6, y: 0.6, label: 'Footer' },
      text: 'Check the footer',
    }, 'user');
    const next = page.locator('#threadscroll [data-thread="2"]');
    await next.waitFor();
    assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
    assert.equal(await resolve.isDisabled(), true);
    await next.click();
    await card.getByText('Check the footer').waitFor();
    await checkDelayedRefresh(page, deliver, '2', async () => {
      assert.equal(await card.getByText('Check the footer').isVisible(), true);
      assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#resolvedCount').textContent(), '1');
      assert.equal(await page.locator('#threadscroll [data-thread="1"]').count(), 0);
    });
  } finally {
    deliver();
  }
});

test('a late Resolve response preserves a newer reply that reopened the thread', { skip, timeout: 15000 }, async t => {
  const { page, root, card } = await openThread(t);
  const { committed, deliver } = await delayThreadSave(page);
  try {
    const resolve = button(card, 'Resolve');
    await resolve.click();
    assert.ok((await committed).ok());
    await updateThread(root, { action: 'reply', id: '1', text: 'One more change' }, 'agent');
    await card.getByText('One more change').waitFor();
    await checkDelayedRefresh(page, deliver, '1', async () => {
      assert.equal(await card.getByText('One more change').isVisible(), true);
      assert.equal(await resolve.isEnabled(), true);
      assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#resolvedCount').textContent(), '0');
    });
  } finally {
    deliver();
  }
});

test('agent handoffs stay in Open with distinct status labels and history until manually resolved', { skip }, async t => {
  const { page, root, card, threads } = await openThread(t);
  for (const [status, label, event] of [
    ['responded', 'Responded', 'Agent responded'],
    ['ready-for-review', 'Ready for review', 'Agent marked this thread ready for review'],
  ]) {
    await updateThread(root, { action: 'status', id: '1', status, revision: threads()[0].revision }, 'agent');
    await page.locator('#panel .status').filter({ hasText: label }).waitFor();
    await card.locator('.event').getByText(event, { exact: true }).waitFor();
  }
  assert.equal(await page.locator('#openCount').textContent(), '1');
  assert.equal(await page.locator('#resolvedCount').textContent(), '0');
  await card.locator('.event').getByText('Agent responded', { exact: true }).waitFor();
  await button(card, 'Resolve').click();
  await card.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#openTab').getAttribute('aria-pressed'), 'true');
  await page.locator('#resolvedTab').click();
  await page.locator('#threadscroll [data-thread="1"]').click();
  await button(card, 'Reopen').waitFor();
  assert.equal(threads()[0].status, 'completed');
});

test('editing acknowledged feedback displays the original and an Edited reply', { skip }, async t => {
  const { page, root, card, editor } = await openThread(t);
  await updateThread(root, { action: 'status', id: '1', status: 'acknowledged', revision: 0 }, 'agent');
  await card.getByText('Agent saw your feedback and will start soon', { exact: true }).waitFor();
  await button(card, 'Comment actions').click();
  await button(page, 'Edit comment').click();
  await editor.fill('Change the subtitle');
  await button(page, 'Save').click();
  const original = card.locator('.message').filter({ hasText: 'Change the title' });
  const correction = card.locator('.message').filter({ hasText: 'Change the subtitle' });
  await correction.getByText('Edited', { exact: true }).waitFor();
  await original.getByText('Change the title', { exact: true }).waitFor();
  assert.equal(await original.locator('.edited').count(), 0);
  assert.equal(await correction.locator('p').textContent(), 'Change the subtitle');
  await page.reload();
  await correction.getByText('Edited', { exact: true }).waitFor();
});

async function fades(scrollArea) {
  return scrollArea.evaluate(async node => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return ['::before', '::after'].map(side =>
      getComputedStyle(node, side).backgroundImage.includes('linear-gradient'));
  });
}

async function checkScrollFades(area) {
  await area.evaluate(node => { node.scrollTop = 0; });
  assert.deepEqual(await fades(area), [false, true]);
  await area.evaluate(node => { node.scrollTop = (node.scrollHeight - node.clientHeight) / 2; });
  assert.deepEqual(await fades(area), [true, true]);
  await area.evaluate(node => { node.scrollTop = node.scrollHeight; });
  assert.deepEqual(await fades(area), [true, false]);
}

for (const mobile of [false, true]) {
  const mode = mobile ? 'mobile' : 'desktop';
  test(`thread list fades follow scrolling and tab changes on ${mode}`, { skip }, async t => {
    const { root, page } = await openThread(t, { mobile });
    const anchor = { kind: 'point', label: 'Heading', x: 0.25, y: 0.25 };
    for (let i = 0; i < 7; i++) {
      await updateThread(root, { action: 'create', pageId: 'review', anchor, text: 'New note ' + i }, 'user');
    }
    await page.reload();
    const list = page.locator('#threadscroll');
    if (mobile) await button(page, 'Threads').click();
    await list.getByText('New note 6').waitFor();
    await checkScrollFades(list);
    await page.locator('#resolvedTab').click();
    assert.deepEqual(await fades(list), [false, false]);
    await page.locator('#openTab').click();
    assert.deepEqual(await fades(list), [false, true]);
    if (!mobile) {
      await page.setViewportSize({ width: 1280, height: 1400 });
      assert.deepEqual(await fades(list), [false, false]);
    }
  });

  test(`rapid replies share an author header and keep individual actions on ${mode}`, { skip }, async t => {
    const { root, page, card, editor, threads } = await openThread(t, { mobile });
    const [thread] = threads();
    const at = time => '2026-01-01T10:' + time + 'Z';
    thread.messages = [
      { author: 'user', at: at('00:00'), text: 'Change the title' },
      { author: 'user', at: at('10:00'), text: 'Use sentence case.' },
      { author: 'user', at: at('20:00'), text: 'Keep the subtitle.' },
      { author: 'user', at: at('30:01'), text: 'Leave the date, too.' },
      { author: 'agent', at: at('31:00'), text: 'On both pages?' },
      { author: 'user', at: at('32:00'), text: 'Just the first.' },
      { author: 'user', at: at('34:00'), text: 'Thanks!' },
    ];
    thread.status = 'reviewed';
    thread.history = [{ author: 'agent', status: 'reviewed', at: at('33:00') }];
    await writeFile(join(root, '.visual-canvas', 'threads.json'), JSON.stringify({ threads: [thread] }));
    await page.reload();
    await card.getByText('Thanks!').waitFor();
    assert.deepEqual(await card.locator('.message-head b, .event span').allTextContents(),
      ['You', 'You', 'Agent', 'You', 'Agent started work', 'You']);
    const group = card.locator('.message').first();
    assert.deepEqual(await group.locator('p').allTextContents(), thread.messages.slice(0, 3).map(m => m.text));
    assert.equal(await group.locator('.message-head time').getAttribute('datetime'), at('00:00'));
    const messageLeft = await group.locator('p').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().left));
    assert.deepEqual(messageLeft, Array(3).fill((await group.locator('.avatar').boundingBox()).x));
    const actions = button(group, 'Comment actions');
    assert.equal(await actions.count(), 3);
    await actions.nth(1).click();
    const sent = await page.evaluate(at => new Date(at).toLocaleString(), at('10:00'));
    assert.equal(await group.locator('.comment-menu:popover-open').getAttribute('data-sent'), sent);
    await button(page, 'Edit comment').click();
    assert.equal(await editor.evaluate(node => node.value), 'Use sentence case.');
    await editor.fill('Use title case.');
    await button(page, 'Save').click();
    await group.getByText('Use title case.').waitFor();
    await group.getByText('edited by You').waitFor();
    await actions.nth(1).click();
    await button(page, 'Delete comment').click();
    await button(page, 'Undo').waitFor();
    assert.deepEqual(threads()[0].messages, thread.messages.filter((_, index) => index !== 1));
    assert.deepEqual(await card.locator('.message-head b').allTextContents(), ['You', 'You', 'You', 'Agent', 'You', 'You']);
  });

  test(`conversation fades show which directions still have messages on ${mode}`, { skip }, async t => {
    const { root, page, card } = await openThread(t, { mobile });
    const timeline = card.locator('.timeline');
    assert.deepEqual(await fades(timeline), [false, false]);
    await updateThread(root, { action: 'reply', id: '1', text: 'Details below' }, 'agent');
    await updateThread(root, { action: 'reply', id: '1', text: 'Long reply\n'.repeat(60) }, 'agent');
    await timeline.getByText('Long reply').waitFor();
    assert.equal(await timeline.locator('.message-head').count(), 2);
    const first = timeline.locator('.message').first();
    await first.evaluate(row => { row.parentElement.scrollTop = row.offsetHeight - 8; });
    assert.deepEqual(await fades(timeline), [true, true]);
    const aboveFade = head => head.evaluate(node =>
      Number(getComputedStyle(node).zIndex) > Number(getComputedStyle(node.closest('.timeline'), '::before').zIndex));
    assert.equal(await aboveFade(first.locator('.message-head')), false);
    await checkScrollFades(timeline);
    assert.equal(await aboveFade(timeline.locator('.message-head').last()), true);
    assert.deepEqual(await fades(timeline.locator('.message-head').last()), [false, true]);
    await card.locator('.reply').fill('New line\n'.repeat(6));
    assert.deepEqual(await fades(timeline), [true, true]);
  });
}

test('Resolve keeps its icon when a reply refreshes an open thread', { skip }, async t => {
  const { root, card } = await openThread(t);
  const icon = button(card, 'Resolve').locator('svg');
  const original = await icon.elementHandle();
  await updateThread(root, { action: 'reply', id: '1', text: 'Which title?' }, 'agent');
  await card.getByText('Which title?').waitFor();
  assert.equal(await icon.evaluate((node, previous) => node === previous, original), true);
});

test('home closes a standalone thread and preserves its reply when returning', { skip }, async t => {
  const { page, card, url } = await openThread(t);
  const reply = card.locator('.reply');
  await reply.fill('Unsent reply');
  await page.getByRole('link', { name: 'Visual Canvas' }).press('Enter');
  assert.equal(page.url(), new URL('/', url).href);
  await card.waitFor({ state: 'hidden' });
  await page.goBack();
  assert.equal(await reply.evaluate(node => node.value), 'Unsent reply');
});

test('adding a second document creates a board and preserves the original thread link', { skip }, async (t) => {
  const { root, page, card, url, pin } = await openThread(t);
  const home = new URL('/', url).href;
  const heading = page.frameLocator('iframe').getByRole('heading', { name: 'Review', exact: true });
  await page.goto(home);
  await heading.waitFor();
  await pin.waitFor();

  await button(page, 'Place a comment').click();
  await waitForOverlayPaint(page);
  await page.mouse.click(360, 215);
  await card.locator('#newText').fill('Unsent comment');
  await writeFile(join(root, 'details.html'), '<!doctype html><h1>Details</h1>');
  await page.locator('#boardBtn .update-dot').waitFor();
  await heading.waitFor();
  assert.equal(await card.locator('#newText').evaluate(node => node.value), 'Unsent comment');
  // The later full-page navigation would otherwise trigger the unsaved draft warning.
  await card.getByRole('button', { name: 'Discard' }).click();
  await page.locator('#boardBtn').click();
  await page.locator('.switch-option[data-page="details"] .update-dot').waitFor();
  await page.locator('#backBtn').click();
  await page.locator('[data-preview="details"]').waitFor();
  await page.goto(home);
  await page.locator('[data-preview="review"]').waitFor();
  await page.locator('[data-preview="details"]').waitFor();
  await page.goto(url);
  await heading.waitFor();
  await pin.waitFor();
  await card.getByText('Change the title').waitFor();
});

test('mobile compact menu edits or deletes the only comment with confirmation and Undo', { skip }, async (t) => {
  const { page, card, threads, pin, menu, editor, dialog } = await openThread(t, { mobile: true });
  await menu.tap();
  await button(page, 'Delete thread').waitFor();
  await page.keyboard.press('Escape');
  await button(page, 'Delete thread').waitFor({ state: 'hidden' });
  await menu.tap();
  await button(page, 'Edit comment').tap();
  await checkShortcutHint(page, editor, 'save');
  assert.equal(await editor.evaluate(node => node.value), 'Change the title');
  await page.keyboard.type(' here');
  assert.equal(await editor.evaluate(node => node.value), 'Change the title here');
  await editor.fill('Discard this');
  await button(page, 'Cancel').tap();
  await editor.waitFor({ state: 'hidden' });
  assert.equal(threads()[0].messages[0].text, 'Change the title');

  await menu.tap();
  await button(page, 'Edit comment').tap();
  assert.equal(await editor.evaluate(node => node.value), 'Change the title');
  const markdown = [
    'Shorten the title to `Welcome` and keep <em>this literal</em>.',
    '',
    '- Check `draft`',
    '+ Check mobile',
    '',
    '3. Update the copy',
    '4. Preview the page',
    '',
    '```html',
    '<h1>Welcome</h1>',
    '  - Keep this code',
    '```',
    '',
    'An unmatched ` backtick stays. [Reference](/example)',
  ].join('\n');
  await editor.fill('');
  await editor.pressSequentially('Shorten the title to `Welcome`');
  assert.equal(await editor.locator('p code').textContent({ timeout: 1000 }), 'Welcome');
  await editor.pressSequentially(' and keep <em>this literal</em>.');
  await editor.evaluate(node => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '\n\n- Check `draft`\n+ Check mobile');
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }));
  });
  await editor.press('Shift+Enter');
  await editor.press('Shift+Enter');
  await editor.press('Shift+Enter');
  await editor.pressSequentially('3. Update the copy');
  await editor.press('Shift+Enter');
  assert.ok(await editor.locator('ol li').nth(1).isVisible());
  assert.match(await editor.evaluate(node => node.value), /\n4\. $/);
  await editor.pressSequentially('Preview the page');
  await editor.press('Shift+Enter');
  await editor.press('Shift+Enter');
  for (const line of markdown.split('\n').slice(8)) {
    await editor.press('Shift+Enter');
    await editor.pressSequentially(line);
  }
  await checkShortcutHint(page, editor, 'save');
  const formatted = [
    'Shorten the title to Welcome and keep <em>this literal</em>.',
    'Check draft', 'Check mobile', 'Update the copy', 'Preview the page',
    '<h1>Welcome</h1>', '  - Keep this code',
    'An unmatched ` backtick stays. [Reference](/example)',
  ];
  const visibleLines = async () => (await editor.innerText()).split('\n').filter(line => line.trim());
  assert.deepEqual(await visibleLines(), formatted);
  assert.deepEqual(await editor.locator('ul li code').allTextContents(), ['draft']);
  assert.equal(await editor.locator('ol').getAttribute('start'), '3');
  assert.equal(await editor.locator('pre code').textContent(), '<h1>Welcome</h1>\n  - Keep this code');
  assert.ok(await editor.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight &&
      node.scrollHeight > node.clientHeight && node.scrollWidth <= node.clientWidth;
  }), 'The composer scrolls within the mobile dialog');
  await button(page, 'Save').tap();
  await card.getByText('Shorten the title').waitFor();
  await page.reload();
  const message = card.locator('.timeline .message');
  await message.getByText('Shorten the title').waitFor();
  assert.equal(await message.locator('p code').first().textContent(), 'Welcome');
  assert.equal(await message.locator('p').first().textContent(), 'Shorten the title to Welcome and keep <em>this literal</em>.');
  assert.deepEqual(await message.locator('ul li').allTextContents(), ['Check draft', 'Check mobile']);
  assert.equal(await message.locator('ul li code').textContent(), 'draft');
  assert.equal(await message.locator('ol').getAttribute('start'), '3');
  assert.deepEqual(await message.locator('ol li').allTextContents(), ['Update the copy', 'Preview the page']);
  assert.equal(await message.locator('pre code').textContent(), '<h1>Welcome</h1>\n  - Keep this code');
  assert.equal(await message.locator('p').last().textContent(), 'An unmatched ` backtick stays. [Reference](/example)');
  assert.equal(await message.locator('em, h1, a').count(), 0);
  const [edited] = threads();
  assert.equal(edited.messages[0].text, markdown);
  await menu.tap();
  await button(page, 'Edit comment').tap();
  assert.deepEqual(await visibleLines(), formatted);
  assert.equal(await editor.locator('p code').first().textContent(), 'Welcome');
  await editor.press('Control+Home');
  for (const _ of 'Shorten the title to Wel') await editor.press('ArrowRight');
  await editor.press('Delete');
  assert.equal(await editor.locator('p code').first().textContent(), 'Welome');
  await editor.pressSequentially('c');
  assert.equal(await editor.evaluate(node => node.value), markdown);
  await button(page, 'Cancel').tap();
  await editor.waitFor({ state: 'hidden' });
  await menu.tap();
  await button(page, 'Delete comment').tap();
  await button(dialog, 'Delete thread').waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.deepEqual(threads(), [edited]);

  await menu.tap();
  await button(page, 'Delete comment').tap();
  await button(dialog, 'Delete thread').tap();
  await pin.waitFor({ state: 'hidden' });
  await button(page, 'Undo').waitFor();
  assert.deepEqual(threads(), []);
  await button(page, 'Undo').tap();
  await pin.waitFor();
  assert.deepEqual(threads()[0].messages, edited.messages);
});

test('editing an agent reply preserves authorship and Undo restores replies and whole threads', { skip }, async (t) => {
  const { page, card, url, threads, pin, menu, editor, dialog } = await openThread(t, { replies: true });
  const comments = button(card, 'Comment actions');
  assert.equal(await comments.count(), 3);
  await comments.nth(1).click();
  await button(page, 'Edit comment').click();
  assert.equal(await editor.evaluate(node => node.value), 'Which title?');
  await editor.fill('Which heading?');
  await button(page, 'Save').click();
  await card.getByText('Which heading?').waitFor();
  await page.reload();
  const reply = card.locator('.message').filter({ hasText: 'Which heading?' });
  await reply.getByText(/edited by you/i).waitFor();
  assert.match(await reply.innerText(), /Agent/);
  const [edited] = threads();
  assert.equal(edited.messages[1].author, 'agent');
  assert.ok(edited.messages[1].editedAt);

  await comments.nth(1).click();
  await button(page, 'Delete comment').click();
  await button(page, 'Undo').waitFor();
  await reply.waitFor({ state: 'hidden' });
  assert.deepEqual(threads()[0].messages, [edited.messages[0], edited.messages[2]]);
  await button(page, 'Undo').click();
  await reply.waitFor();
  assert.deepEqual(threads()[0].messages, edited.messages);

  await menu.click();
  await button(page, 'Delete thread').click();
  await button(dialog, 'Cancel').click();
  await dialog.waitFor({ state: 'hidden' });
  const [before] = threads();
  const row = page.locator('#panel').getByText('Change the title', { exact: true });
  await row.waitFor();
  await menu.click();
  await button(page, 'Delete thread').click();
  await button(dialog, 'Delete thread').click();
  await row.waitFor({ state: 'hidden' });
  await pin.waitFor({ state: 'hidden' });
  assert.deepEqual(threads(), []);
  await button(page, 'Undo').click();
  await row.waitFor();
  await pin.waitFor();
  assert.deepEqual(threads(), [{
    ...before,
    revision: before.revision + 2,
    reviewerRevision: before.revision + 2,
  }]);
  await page.goto(url);
  await reply.waitFor();
  await card.getByText('The main heading').waitFor();
  await card.getByText('Agent started work').waitFor();

  await comments.last().click();
  await button(page, 'Delete comment').click();
  const sidebar = page.locator('#panel .threadhead');
  await sidebar.locator('.preview').filter({ hasText: 'Which heading?' }).waitFor();
  assert.match(await sidebar.locator('.preview').innerText(), /Agent.*edited by you/i);
  await comments.first().click();
  await button(page, 'Delete comment').click();
  await sidebar.locator('.summary').filter({ hasText: 'Which heading?' }).waitFor();
  assert.match(await sidebar.innerText(), /Agent[\s\S]*edited by you/i);
});

for (const fixed of [false, true]) {
  test('outside clicks preserve drafts and native actions on a ' + (fixed ? 'canvas' : 'document'), { skip }, async t => {
    const { page, card, pin, root, threads } = await openThread(t, { fixed });
    const frame = page.frameLocator('iframe');
    const reply = card.locator('.reply');
    const draft = '  first\nline  ';
    await reply.fill(draft);
    const heading = await boxOf(frame.getByRole('heading'));
    await page.mouse.move(heading.x + 4, heading.y + 10);
    await page.mouse.down();
    await page.mouse.move(heading.x + 70, heading.y + 10);
    await page.mouse.up();
    await button(card, 'Thread details').click();
    await clickAt(page, frame.getByRole('button'));
    await frame.getByText('Saved').waitFor();
    await card.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.has('thread'), false);
    assert.equal(threads()[0].messages.length, 1);
    await pin.click();
    assert.ok(await button(card, 'Close conversation').evaluate(node => node.matches(':focus')));
    assert.equal(await reply.evaluate(node => node.value), draft);
    await reply.locator('p').first().click({ position: { x: 1, y: 10 } });
    await page.keyboard.type('Start');
    assert.equal(await reply.evaluate(node => node.value), 'Start' + draft);
    await reply.fill(draft);
    const field = frame.frameLocator('iframe').locator('input');
    await clickAt(page, field);
    await card.waitFor({ state: 'hidden' });
    await page.keyboard.type('test');
    assert.equal(await field.inputValue(), 'test');

    const anchor = { kind: 'point', label: 'Other', x: 0.8, y: 0.8 };
    await updateThread(root, { action: 'create', pageId: 'review', anchor, text: 'Other' }, 'user');
    await button(page, 'Open thread 2').click();
    assert.equal(await reply.evaluate(node => node.value), '');
    await reply.fill('Second');
    await page.locator('.threadhead[data-thread="1"]').click();
    assert.equal(await reply.evaluate(node => node.value), draft);
    await button(card, 'Reply').click();
    await card.locator('.timeline').getByText('first line').waitFor();
    assert.ok(await reply.evaluate(node => node.matches(':focus')));
    await button(page, 'Open thread 2').click();
    assert.equal(await reply.evaluate(node => node.value), 'Second');
    await pin.click();
    assert.equal(await reply.evaluate(node => node.value), '');
  });
}

test('a tap outside dismisses the conversation without discarding an unposted comment', { skip }, async t => {
  const { page, card, pin } = await openThread(t, { mobile: true });
  await checkShortcutHint(page, card.locator('.reply'), 'send');
  await card.locator('.reply').fill('Keep this');
  await page.frameLocator('iframe').getByRole('heading').tap();
  await card.waitFor({ state: 'hidden' });
  await pin.tap();
  assert.equal(await card.locator('.reply').evaluate(node => node.value), 'Keep this');
  await button(page, 'Place a comment').tap();
  await waitForOverlayPaint(page);
  await page.touchscreen.tap(150, 250);
  await checkShortcutHint(page, card.locator('#newText'), 'send');
  await card.locator('#newText').fill('New');
  await page.touchscreen.tap(30, 100);
  assert.equal(await card.locator('#newText').evaluate(node => node.value), 'New');
});

test('a pending reply only clears the original draft when it succeeds', { skip }, async t => {
  const { page, pin, card } = await openThread(t);
  const reply = card.locator('.reply');
  for (const next of ['', 'More `to add`']) {
    const pending = Promise.withResolvers();
    await page.route('**/api/threads', async route => {
      if (route.request().method() === 'POST') await pending.promise;
      await route.continue();
    });
    const text = next ? 'Another `reply`' : 'First `reply`';
    await reply.pressSequentially(text.slice(0, -1));
    assert.equal(await reply.innerText(), text.slice(0, -1));
    await reply.pressSequentially('`');
    assert.equal(await reply.locator('code').textContent({ timeout: 1000 }), 'reply');
    assert.equal(await reply.innerText(), text.replaceAll('`', ''));
    const request = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/threads'));
    await button(card, 'Reply').click();
    await request;
    await page.locator('#theme-toggle').click();
    await card.waitFor({ state: 'hidden' });
    await pin.click();
    assert.equal(await reply.innerText(), text.replaceAll('`', ''));
    assert.equal(await reply.locator('code').textContent(), 'reply');
    if (next) await reply.fill(next);
    pending.resolve();
    await card.locator('.timeline').getByText(text.replaceAll('`', ''), { exact: true }).waitFor();
    assert.equal(await reply.evaluate(node => node.value), next);
    if (next) {
      assert.equal(await reply.innerText(), 'More to add');
      assert.equal(await reply.locator('code').textContent(), 'to add');
    }
    await reply.fill('Plain text');
    assert.equal(await reply.innerText(), 'Plain text');
    await reply.clear();
    await page.unroute('**/api/threads');
  }
});

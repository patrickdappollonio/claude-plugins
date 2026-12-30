import { actionMenu, positionCommentMenu } from './comment-actions.js';
import { commentEditor } from './comment-editor.js';
import { commentSnippet, commentText } from './comment-text.js';
import { byId, button, element, icon, shortcutHint } from './dom.js';

const statuses = {
  submitted: { label: 'Submitted', action: 'submitted this thread', path: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18' },
  acknowledged: { label: 'Acknowledged', action: 'saw your feedback and will start soon', path: 'M2 12l5 5L18 6M11 15l2 2 9-9' },
  reviewed: { label: 'In progress', action: 'started work', path: 'M12 3a9 9 0 1 1-9 9M4 8l.5-1M7 4.5 8 4M12 7v5l3 2' },
  responded: { label: 'Responded', action: 'responded', path: 'M4 4h16v12H9l-5 4V4M8 8h8M8 12h5' },
  'ready-for-review': { label: 'Ready for review', action: 'marked this thread ready for review', path: 'M2 12s3-6 10-6 10 6 10 6-3 6-10 6-10-6-10-6ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z' },
  completed: { label: 'Resolved', action: 'resolved this thread', path: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 12l3 3 5-6' },
};
const reopened = { action: 'reopened this thread', path: 'M3 4v6h6M3 10a9 9 0 1 1 2 8' };

function statusLabel(status) {
  const { label, path } = statuses[status];
  const node = element('span', 'status ' + status, label);
  node.prepend(icon(path));
  return node;
}

function coordinates(anchor) {
  return (anchor.x * 100).toFixed(1) + '%, ' + (anchor.y * 100).toFixed(1) + '%';
}

function clip(text, limit) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > limit ? flat.slice(0, limit).trimEnd() + '…' : flat;
}

export function describeAnchor(anchor) {
  const label = anchor.label || anchor.element || '';
  if (anchor.kind === 'image') {
    return ['Image', label, anchor.pixelX + ', ' + anchor.pixelY + ' px', coordinates(anchor)].filter(Boolean).join(' · ');
  }
  if (anchor.kind === 'html') {
    const selector = anchor.element?.startsWith('#') ? anchor.element : '';
    return ['HTML', selector, clip(anchor.quote || label, 60)].filter(Boolean).join(' · ');
  }
  if (anchor.kind === 'board' && ['title', 'description'].includes(anchor.surface)) {
    return 'Board ' + anchor.surface + ' · ' + label + ' · ' + coordinates(anchor);
  }
  if (anchor.kind === 'preview') return 'Preview · ' + label + ' · ' + coordinates(anchor);
  if (anchor.kind === 'import') return ['Imported', clip(anchor.quote || label, 70)].filter(Boolean).join(' · ');
  return (label || 'Canvas') + ' · ' + coordinates(anchor);
}

function chronological(thread) {
  const history = thread.history.map((event, index) => ({
    ...event,
    kind: 'status',
    reopened: thread.history[index - 1]?.status === 'completed' && event.status === 'submitted',
  }));
  // A follow-up awaiting acknowledgment is already visible as a message.
  const events = history.filter((event, i) => event.status !== 'submitted' ||
    (i === 0 ? event.at !== thread.messages[0]?.at :
      !['acknowledged', 'responded', 'ready-for-review'].includes(history[i - 1].status)));
  const entries = thread.messages.map((message, index) => ({ ...message, index, kind: 'message' }));
  entries.splice(1, 0, ...events);
  return entries
    .sort((a, b) => a.at.localeCompare(b.at));
}

function timestamp(value) {
  const time = element('time');
  time.dateTime = value;
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) {
    time.title = date.toLocaleString();
    time.textContent = date.toDateString() === new Date().toDateString()
      ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
      : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return time;
}

function authorName(item) {
  return item.author === 'agent' ? 'Agent' : 'You';
}

function messageHeader(item) {
  const avatar = element('span', 'avatar ' + item.author);
  avatar.append(icon(item.author === 'agent'
    ? 'M12 7V3H9M7 7h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3ZM2 12v3M22 12v3M9 12v3M15 12v3'
    : 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0'));
  avatar.setAttribute('aria-hidden', 'true');
  const header = element('span', 'message-head');
  header.append(avatar, element('b', '', authorName(item)), timestamp(item.at));
  return header;
}

function groupEntries(entries) {
  const groups = [];
  for (const item of entries) {
    const previous = groups.at(-1)?.at(-1);
    if (item.kind === 'message' && previous?.kind === 'message' && item.author === previous.author &&
        Date.parse(item.at) - Date.parse(previous.at) <= 10 * 60 * 1000) {
      groups.at(-1).push(item);
    } else {
      groups.push([item]);
    }
  }
  return groups;
}

function questionOptions(question, choose) {
  const list = element('ol', 'question-options');
  list.setAttribute('aria-label', 'Answer choices');
  const selected = question.decision?.choice;
  for (const [index, label] of question.choices.entries()) {
    const item = element('li');
    const choice = index + 1;
    if (selected === undefined) {
      const option = button('question-option', label);
      option.addEventListener('click', () => choose(question.id, choice, option));
      item.append(option);
    } else {
      if (selected === choice) item.setAttribute('aria-current', 'true');
      else item.className = 'dismissed-option';
      item.append(element('span', 'question-option', label));
    }
    list.append(item);
  }
  return list;
}

function timelineEntry(group, compact, thread, { mutate, choose }) {
  const [item] = group;
  if (item.kind === 'status') {
    const node = element('div', 'event ' + item.status);
    const { action, path } = item.reopened ? reopened : statuses[item.status];
    node.append(icon(path), element('span', '', authorName(item) + ' ' + action), timestamp(item.at));
    return node;
  }
  const row = element('div', 'message');
  if (!compact) {
    const header = messageHeader(item);
    if (group.length === 1) header.append(actionMenu(thread, item.index, false, mutate));
    row.append(header);
  }
  for (const message of group) {
    let body = row;
    if (group.length > 1) {
      body = element('div', 'grouped-comment');
      body.title = new Date(message.at).toLocaleString();
      body.append(actionMenu(thread, message.index, false, mutate, body.title));
      row.append(body);
    }
    body.append(commentText(message.text));
    if (message.question) {
      body.append(questionOptions(message.question, (id, choice, option) => choose(thread, id, choice, option)));
    }
    if (message.correction || message.editedAt) {
      const edited = element('small', 'edited', message.correction ? 'Edited' : 'edited by You');
      edited.title = new Date(message.editedAt ?? message.at).toLocaleString();
      body.append(edited);
    }
  }
  return row;
}

function setIcon(control, label, path) {
  control.title = label;
  control.setAttribute('aria-label', label);
  control.replaceChildren(icon(path));
}

function copyLink(id) {
  const copy = button('topbtn', 'Copy link');
  copy.setAttribute('aria-live', 'polite');
  copy.addEventListener('click', async () => {
    const url = new URL('/', window.location.origin);
    url.searchParams.set('thread', id);
    try {
      await navigator.clipboard.writeText(url.href);
      copy.textContent = 'Copied';
      copy.addEventListener('blur', () => { copy.textContent = 'Copy link'; }, { once: true });
    } catch {
      const link = element('input');
      link.readOnly = true;
      link.value = url.href;
      link.setAttribute('aria-label', 'Thread link');
      copy.replaceWith(link);
      link.select();
    }
  });
  return copy;
}

function compareLabels(details, label, currentLabel) {
  const original = label.split(' › ');
  const current = currentLabel.split(' › ');
  let shared = 0;
  while (shared < Math.min(original.length, current.length) - 1 && original[shared] === current[shared]) shared++;
  if (shared) details.append(element('div', 'anchor-context', original.slice(0, shared).join(' › ')));
  const comparison = element('dl', 'anchor-comparison');
  comparison.append(
    element('dt', '', 'Original'), element('dd', '', original.slice(shared).join(' › ')),
    element('dt', '', 'Current'), element('dd', '', current.slice(shared).join(' › ')),
  );
  details.append(comparison);
}

function showExcerpt(details, { kind, element: selector, label, quote }, currentLabel) {
  details.replaceChildren();
  let excerpt = quote || (kind === 'html' || kind === 'import' ? label : '');
  if (currentLabel) {
    compareLabels(details, label, currentLabel);
    if (!quote || label === quote || label.endsWith(' › ' + quote)) return;
  } else if (kind === 'html' && label && quote && !quote.startsWith(label)) {
    if (label.endsWith(' › ' + quote)) excerpt = label;
    else details.append(element('div', '', label));
  }
  if (excerpt && excerpt !== selector) details.append(element('div', '', excerpt));
}

function anchorDetails({ anchor, id, status }, excerpt) {
  const details = element('div', 'thread-details');
  details.id = 'threadDetails';
  details.hidden = true;
  const { kind, element: selector, crop } = anchor;
  const location = kind === 'html' ? 'HTML' : kind === 'import' ? 'Imported' : describeAnchor(anchor);
  const header = element('div', 'details-head');
  header.append(element('strong', '', 'Thread ' + id), statusLabel(status), copyLink(id));
  const metadata = element('div', 'anchor-meta');
  metadata.append(element('span', '', location));
  if (anchor.frames?.length) metadata.append(element('code', '', anchor.frames.join(' → ')));
  if (selector) metadata.append(element('code', '', selector));
  details.append(header, excerpt, metadata);
  if (typeof crop === 'string' && crop.length <= 65536 && /^data:image\/png;base64,[a-z0-9+/]+={0,2}$/i.test(crop)) {
    const image = element('img', 'anchor-crop');
    image.alt = 'Marked image location at the time of the comment';
    image.src = crop;
    details.append(image);
  }
  return details;
}

// Keep observers on the two persistent panels as conversations come and go.
function watchScrollFades(panel) {
  let timeline, heads;
  function update() {
    for (const area of timeline ? [panel, timeline] : [panel]) {
      const overflow = area.scrollHeight - area.clientHeight;
      area.classList.toggle('fade-top', overflow > 0 && area.scrollTop > 0);
      area.classList.toggle('fade-bottom', overflow > 0 && overflow - area.scrollTop > 0.5);
    }
    if (!timeline) return;

    // Once the next message pushes an author offscreen, let the top fade cover it.
    const top = timeline.getBoundingClientRect().top;
    let stuck = null;
    for (const head of heads) {
      const offset = head.getBoundingClientRect().top - top;
      if (offset < -0.5) continue;
      if (offset <= 0.5 && head.parentElement.getBoundingClientRect().top < top) stuck = head;
      break;
    }
    const previous = timeline.querySelector('.stuck');
    if (previous !== stuck) {
      previous?.classList.remove('stuck');
      stuck?.classList.add('stuck');
    }
  }
  const sizes = new ResizeObserver(update);
  function observeContent() {
    sizes.disconnect();
    sizes.observe(panel);
    timeline = panel.querySelector('.timeline');
    heads = timeline?.querySelectorAll('.message-head');
    if (timeline) {
      sizes.observe(timeline);
      sizes.observe(timeline.parentElement);
    }
    update();
  }
  new MutationObserver(observeContent).observe(panel, { childList: true, subtree: true });
  panel.addEventListener('scroll', update, true);
  observeContent();
}

export class ThreadUI {
  constructor(actions) {
    this.actions = actions;
    this.drawer = byId('panel');
    this.list = byId('threadscroll');
    this.floating = byId('floating');
    this.floating.addEventListener('scroll', positionCommentMenu, true);
    watchScrollFades(this.list);
    watchScrollFades(this.floating);
    this.replyDrafts = new Map();
    this.listKey = '';
    this.thread = null;
    this.editor = null;
  }

  showDrawer(open) {
    this.drawer.hidden = !open;
    this.drawer.inert = !open;
    const toggle = byId('threadsBtn');
    toggle.classList.toggle('active', open);
    toggle.setAttribute('aria-expanded', String(open));
  }

  updateList({ threads, tab, selected, workspace, isStale }) {
    const open = threads.filter((thread) => thread.status !== 'completed');
    const resolved = threads.filter((thread) => thread.status === 'completed');
    byId('openCount').textContent = open.length;
    byId('resolvedCount').textContent = resolved.length;
    byId('total').textContent = open.length || '';
    byId('panelLocation').textContent = workspace.title;
    const titles = new Map(workspace.pages.map(page => [page.id, page.title]));
    if (workspace.board) titles.set('board', 'Board');
    const shown = tab === 'open' ? open : resolved;
    const key = JSON.stringify([tab, selected, [...titles], shown.map((thread) => [thread, isStale(thread.id)])]);
    if (key === this.listKey) return;
    this.listKey = key;
    const openTab = byId('openTab');
    const resolving = tab === 'resolved' && openTab.ariaPressed === 'true' && !this.drawer.hidden &&
      shown.some(thread => thread.id === selected);
    const previousRow = resolving ? this.list.querySelector('.threadhead[aria-current]') : null;
    const previousTop = previousRow?.dataset.thread === selected ? previousRow.getBoundingClientRect().top : null;
    openTab.ariaPressed = String(tab === 'open');
    byId('resolvedTab').ariaPressed = String(tab === 'resolved');
    const previousFocus = this.list.contains(document.activeElement) ? document.activeElement.dataset.thread : null;
    const createdAt = thread => {
      const message = Date.parse(thread.messages[0]?.at);
      const status = Date.parse(thread.history[0]?.at);
      if (Number.isNaN(message)) return status || 0;
      return Number.isNaN(status) ? message : Math.min(message, status);
    };
    shown.sort((a, b) => createdAt(b) - createdAt(a) || Number(b.id) - Number(a.id));
    const rows = shown.map((thread) =>
      this.threadRow(thread, thread.id === selected, isStale(thread.id), titles.get(thread.pageId)));
    if (!rows.length) rows.push(element('div', 'empty', 'No threads here yet.'));
    if (tab === 'open') {
      [...this.list.children].forEach((row, index) => {
        if (row.inert && !open.some(thread => thread.id === row.firstElementChild.dataset.thread)) {
          rows.splice(index, 0, row);
        }
      });
    }
    this.list.replaceChildren(...rows);
    if (previousFocus) {
      const focused = [...this.list.querySelectorAll('button')].find((item) => item.dataset.thread === previousFocus);
      focused?.focus({ preventScroll: true });
    }
    if (previousTop !== null) {
      const row = this.list.querySelector('.threadhead[aria-current]');
      const bounds = this.list.getBoundingClientRect();
      const target = row.getBoundingClientRect();
      if (target.top < bounds.top || target.bottom > bounds.bottom) {
        this.list.scrollTop += target.top - bounds.top - (bounds.height - target.height) / 2;
      }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const offsetY = previousTop - row.getBoundingClientRect().top;
      row.animate({ opacity: [.55, 1], translate: [`-24px ${offsetY}px`, 'none'] },
        { duration: 240, easing: 'cubic-bezier(.2,.7,.25,1)' });
    }
  }

  async dismissResolvedRow(id) {
    if (this.drawer.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const entry = this.list.querySelector('.threadhead[aria-current]');
    if (entry?.dataset.thread !== id) return;
    const row = entry.parentElement;
    row.inert = true;
    entry.removeAttribute('aria-current');
    row.style.overflow = 'clip';
    const animation = row.animate({
      opacity: [1, 0],
      height: [row.offsetHeight + 'px', '0px'],
      marginTop: [getComputedStyle(row).marginTop, '0px'],
    }, { duration: 180, easing: 'ease-in-out', fill: 'forwards' });
    await Promise.allSettled([animation.finished]);
    row.remove();
  }

  threadRow(thread, selected, stale, pageTitle) {
    const row = element('section', selected ? 'thread selected' : 'thread');
    const entry = button('threadhead');
    entry.dataset.thread = thread.id;
    entry.addEventListener('click', () => this.actions.select(thread.id));
    if (selected) entry.setAttribute('aria-current', 'true');

    const first = thread.messages[0];
    const body = element('span', 'thread-body');
    const summaryPrefix = first?.editedAt && !first.correction ? 'Edited by You · ' : '';
    body.append(commentSnippet(first?.text || 'Thread ' + thread.id, 'summary', summaryPrefix, 180));
    const header = first && messageHeader(first);
    const replies = thread.messages.length - 1;
    if (replies > 0) {
      header.append(element('span', 'reply-count', replies === 1 ? '1 reply' : replies + ' replies'));
      const latest = thread.messages.at(-1);
      const edit = latest.correction ? ' (Edited)' : latest.editedAt ? ' (edited by You)' : '';
      const author = authorName(latest) + edit;
      body.append(commentSnippet(latest.text, 'preview', author + ': ', 122));
    }

    const footer = element('span', 'thread-meta');
    footer.append(element('span', 'number', '#' + thread.id),
      element('span', 'thread-page', pageTitle || thread.pageId),
      statusLabel(thread.status));
    body.append(footer);
    if (!pageTitle) body.append(element('span', 'stale', 'Page unavailable'));
    else if (stale) body.append(element('span', 'stale', 'Target changed'));
    if (header) entry.append(header);
    entry.append(body);
    row.append(entry);
    return row;
  }

  closeControl(label) {
    this.closeButton = button('iconbtn');
    setIcon(this.closeButton, label, 'M18 6 6 18M6 6l12 12');
    this.closeButton.addEventListener('click', this.actions.close);
    return this.closeButton;
  }

  composer({ anchor, text }) {
    this.thread = null;
    const content = byId('composerTemplate').content.cloneNode(true);
    const form = content.querySelector('form');
    const editor = commentEditor({ id: 'newText', label: 'New comment', value: text, placeholder: 'Leave a comment…' });
    const discard = form.querySelector('#cancelNew');
    discard.addEventListener('click', this.actions.discard);
    discard.textContent = text ? 'Discard' : 'Cancel';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.actions.create(editor.value.trim(), form);
    });
    const head = element('div', 'float-head');
    head.append(element('strong', '', 'New comment'), this.closeControl('Close comment'));
    form.querySelector('.actions').before(editor, shortcutHint(editor, 'newCommentShortcuts', 'send'));
    this.floating.replaceChildren(head, content);
    this.editor = editor;
    this.editor.addEventListener('input', event => {
      const value = event.target.value;
      discard.textContent = value ? 'Discard' : 'Cancel';
      this.actions.editDraft(value);
    });
    this.updateDraft(anchor);
    this.floating.hidden = false;
    this.floating.inert = false;
    this.floating.style.visibility = '';
    this.editor.focus({ preventScroll: true });
  }

  updateDraft(anchor) {
    const location = byId('newLocation');
    if (location) location.textContent = describeAnchor(anchor);
  }

  conversation(thread, stale, currentLabel) {
    const previous = this.thread;
    if (previous?.id !== thread.id) this.mountConversation(thread);
    else if (previous.status !== thread.status) this.details.querySelector('.status').replaceWith(statusLabel(thread.status));
    this.thread = thread;
    const completed = thread.status === 'completed';
    const action = completed ? 'Reopen' : 'Resolve';
    if (this.statusControl.title !== action) {
      setIcon(this.statusControl, action, completed ? reopened.path : statuses.completed.path);
    }
    this.editor.placeholder = completed ? 'Reply to reopen…' : 'Write a reply…';
    if (!stale && document.activeElement === this.targetStatus) this.detailsToggle.focus();
    if (this.targetStatus.hidden && stale) this.targetStatus.after(this.details);
    if (!this.targetStatus.hidden && !stale) this.timeline.before(this.details);
    this.targetStatus.hidden = !stale;
    this.targetHeading.textContent = currentLabel ? 'Content changed' : 'Pin location uncertain';
    this.targetReason.textContent = currentLabel
      ? 'The text here has changed since you commented. We kept your comment.'
      : 'We couldn’t match this pin to the original item on the page.';
    showExcerpt(this.excerpt, thread.anchor, currentLabel);
    const key = JSON.stringify([thread.revision, thread.history, thread.messages]);
    if (key !== this.timelineKey) {
      this.stopFollowingReplies();
      const nearBottom = this.timeline.scrollHeight - this.timeline.scrollTop - this.timeline.clientHeight < 28;
      const entries = chronological(thread);
      const compact = entries.length === 1 && entries[0].kind === 'message';
      this.title.replaceChildren(compact
        ? messageHeader(entries[0])
        : element('strong', '', 'Thread ' + thread.id));
      this.menuSlot.replaceChildren(actionMenu(thread, compact ? 0 : undefined, true, this.actions.mutate));
      this.timeline.replaceChildren(...groupEntries(entries).map(group => timelineEntry(group, compact, thread, this.actions)));
      if (previous?.id === thread.id) this.announceDecisions(previous, thread);
      if (nearBottom && this.timelineKey) this.timeline.scrollTop = this.timeline.scrollHeight;
      this.timelineKey = key;
    }
    this.floating.hidden = false;
    this.floating.inert = false;
  }

  announceDecisions(previous, thread) {
    const previousChoices = new Map(previous.messages
      .filter(message => message.question?.decision)
      .map(({ question }) => [question.id, question.decision.choice]));
    const announcements = [];
    for (const { question } of thread.messages) {
      const choice = question?.decision?.choice;
      if (choice !== undefined && choice !== previousChoices.get(question.id)) {
        announcements.push(`Selected option ${choice}, ${question.choices[choice - 1]}.`);
      }
    }
    this.questionStatus.textContent = announcements.join(' ');
  }

  scrollToLatestMessage() {
    const messages = this.timeline.querySelectorAll('.comment-text');
    const latest = messages[messages.length - 1];
    if (!latest) return this.scrollToBottom();

    this.stopFollowingReplies();
    const message = latest.closest('.message');
    const fadeHeight = Number.parseFloat(getComputedStyle(this.timeline).getPropertyValue('--fade'));
    const clearance = fadeHeight + 4;
    const viewportTop = this.timeline.getBoundingClientRect().top;
    const messageTop = this.timeline.scrollTop + message.getBoundingClientRect().top - viewportTop;
    let target = messageTop - clearance;
    if (latest.closest('.grouped-comment')) {
      const headerHeight = message.querySelector('.message-head').getBoundingClientRect().height;
      const textTop = this.timeline.scrollTop + latest.getBoundingClientRect().top - viewportTop;
      const maxScroll = this.timeline.scrollHeight - this.timeline.clientHeight;
      const stickyTarget = Math.min(textTop - headerHeight - clearance, maxScroll);
      if (Math.floor(stickyTarget) > messageTop) target = stickyTarget;
    }
    this.timeline.scrollTop = target;
  }

  scrollToBottom() {
    this.replyLayout?.disconnect();
    this.replyLayout = new ResizeObserver(() => this.restoreTimeline(this.timeline.scrollTop));
    this.replyOffset = this.timeline.scrollTop;
    this.restoreTimeline(this.replyOffset);
    this.replyLayout.observe(this.timeline);
  }

  stopFollowingReplies() {
    this.replyLayout?.disconnect();
    this.replyLayout = null;
  }

  restoreTimeline(top) {
    if (this.replyLayout && top === this.replyOffset) {
      this.timeline.scrollTop = this.timeline.scrollHeight;
      this.replyOffset = this.timeline.scrollTop;
    } else {
      this.stopFollowingReplies();
      this.timeline.scrollTop = top;
    }
  }

  clearReply(id, sent) {
    if (this.replyDrafts.get(id) === sent) this.replyDrafts.delete(id);
    if (this.thread?.id === id && this.editor.value === sent) {
      this.editor.value = '';
    }
  }

  mountConversation(thread) {
    // Switching pins reuses the visible popup, so its CSS entrance won't run again.
    if (this.thread && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      this.switchAnimation?.cancel();
      this.switchAnimation = this.floating.animate(
        { opacity: [0, 1], translate: ['0 7px', 'none'] },
        { duration: 160, easing: 'cubic-bezier(.2,.7,.25,1)' },
      );
    }
    this.timelineKey = '';
    const form = element('form', 'conversation');
    const head = element('div', 'conversation-head');
    this.title = element('div');
    const controls = element('div', 'thread-controls');
    head.append(this.title, controls);
    this.statusControl = button('iconbtn status-action');
    this.statusControl.addEventListener('click', () => this.actions.status(this.thread, form));
    this.excerpt = element('div');
    this.details = anchorDetails(thread, this.excerpt);
    this.detailsToggle = button('iconbtn');
    setIcon(this.detailsToggle, 'Thread details', 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 8h.01');
    this.targetStatus = button('stale');
    this.targetStatus.hidden = true;
    this.targetHeading = element('strong');
    this.targetReason = element('span');
    const notice = element('span');
    notice.append(this.targetHeading, this.targetReason);
    this.targetStatus.append(icon('M12 3 1.5 21h21ZM12 10v4m0 3h.01'), notice, icon('M6 9l6 6 6-6'));
    const toggles = [this.detailsToggle, this.targetStatus];
    const toggleDetails = () => {
      this.details.hidden = !this.details.hidden;
      for (const control of toggles) control.setAttribute('aria-expanded', String(!this.details.hidden));
    };
    for (const control of toggles) {
      control.setAttribute('aria-controls', this.details.id);
      control.setAttribute('aria-expanded', 'false');
      control.addEventListener('click', toggleDetails);
    }
    this.menuSlot = element('span', 'thread-menu');
    controls.append(this.statusControl, this.detailsToggle, this.menuSlot, this.closeControl('Close conversation'));
    this.timeline = element('div', 'timeline');
    this.timeline.setAttribute('aria-label', 'Conversation');

    const row = element('div', 'reply-row');
    this.editor = commentEditor({ className: 'reply', label: 'Reply to thread ' + thread.id,
      value: this.replyDrafts.get(thread.id) });
    this.editor.addEventListener('input', event => {
      if (event.target.value) this.replyDrafts.set(thread.id, event.target.value);
      else this.replyDrafts.delete(thread.id);
    });
    const submit = byId('composerTemplate').content.querySelector('.send').cloneNode(true);
    submit.setAttribute('aria-label', 'Reply');
    row.append(this.editor, shortcutHint(this.editor, 'replyShortcuts', 'send'), submit);
    const error = element('p', 'form-error');
    error.hidden = true;
    error.setAttribute('role', 'alert');
    this.questionStatus = element('div', 'question-announcement');
    this.questionStatus.setAttribute('role', 'status');
    form.append(this.targetStatus, head, this.details, this.timeline, row, error, this.questionStatus);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.actions.reply(this.thread, this.editor.value, form);
    });
    this.floating.replaceChildren(form);
  }

  async closeFloat() {
    this.switchAnimation?.cancel();
    this.stopFollowingReplies();
    this.floating.hidden = true;
    this.floating.inert = true;
    this.thread = null;
    this.editor = null;
    await Promise.allSettled(this.floating.getAnimations().map(animation => animation.finished));
    if (this.floating.hidden) this.floating.replaceChildren();
  }

  position(pin, viewport) {
    if (this.floating.hidden) return;
    const visual = window.visualViewport;
    const left = visual?.offsetLeft ?? 0;
    const top = Math.max(visual?.offsetTop ?? 0, 52);
    const bounds = viewport.getBoundingClientRect();
    const width = Math.min(visual?.width ?? innerWidth, bounds.right - left);
    const bottom = (visual?.offsetTop ?? 0) + (visual?.height ?? innerHeight);
    const pad = 8;
    const gap = 8;
    const w = Math.min(320, width - 2 * pad);
    this.floating.style.width = Math.max(0, w) + 'px';
    const scrollTop = this.floating.scrollTop;
    // Measuring the full card can temporarily expand the timeline and clamp its scroll position.
    const timelineTop = this.timeline?.scrollTop;
    const fit = (available) => {
      this.floating.style.maxHeight = Math.max(60, Math.min(490, available)) + 'px';
      this.floating.classList.toggle('compact', available < 430);
    };
    fit(bottom - top - 2 * pad);
    const height = this.floating.offsetHeight;
    const rect = pin?.getBoundingClientRect();
    const editing = this.editor?.form.contains(document.activeElement);
    const outside = !rect || rect.right < bounds.left || rect.left > bounds.right ||
      rect.bottom < bounds.top || rect.top > bounds.bottom;
    if (outside || (editing && (rect.bottom < top || rect.top > bottom))) {
      this.floating.style.visibility = '';
      this.floating.style.left = left + width - w - pad + 'px';
      this.floating.style.top = top + pad + 'px';
      if (editing) this.floating.scrollTop = this.floating.scrollHeight;
      positionCommentMenu();
      return;
    }
    this.floating.style.visibility = rect.bottom >= top && rect.top <= bottom ? '' : 'hidden';
    if (this.floating.style.visibility) return;
    const right = left + width - pad;
    const clampX = (x) => Math.max(left + pad, Math.min(right - w, x));
    const clampY = (y) => Math.max(top + pad, Math.min(bottom - pad - height, y));
    let x = clampX(rect.left);
    let y;
    if (width >= 600 && (rect.right + gap + w <= right || rect.left - gap - w >= left + pad)) {
      x = rect.right + gap + w <= right ? rect.right + gap : rect.left - gap - w;
      y = clampY(rect.top);
    } else {
      const below = bottom - pad - rect.bottom - gap;
      const above = rect.top - gap - top - pad;
      if (below >= height || below >= above) {
        fit(below);
        y = Math.min(rect.bottom + gap, bottom - 60 - pad);
      } else {
        fit(above);
        y = Math.max(top + pad, rect.top - gap - this.floating.offsetHeight);
      }
    }
    if (this.timeline) this.restoreTimeline(timelineTop);
    this.floating.scrollTop = scrollTop;
    this.floating.style.left = x + 'px';
    this.floating.style.top = y + 'px';
    positionCommentMenu();
  }
}

export function formError(form, message) {
  const node = form.querySelector('.form-error');
  node.hidden = !message;
  node.textContent = message ?? '';
}

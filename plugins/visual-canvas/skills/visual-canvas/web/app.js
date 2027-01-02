import { offerUndo } from './comment-actions.js';
import { byId, button, downloadButton, element, setDownload } from './dom.js';
import { bundledBridge, onPointerClick, viewerLink } from './frame-policy.js';
import { keyboardPlacement } from './keyboard-placement.js';
import { linkTarget } from './link-target.js';
import { unseenPages, onPageSeen } from './page-updates.js';
import { Surface } from './surfaces.js';
import { formError, ThreadUI } from './threads.js';

const main = byId('canvas');
byId('logo').src = document.querySelector('link[rel=icon]').href;
const download = downloadButton();
byId('theme-toggle').before(download);
const commentButton = byId('commentBtn');
const markersButton = byId('markersBtn');
const switchMenu = byId('board');
const switchButton = byId('boardBtn');
const pageSearch = byId('pageSearch');
const pageOptions = byId('pageOptions');
const updateDot = element('span', 'update-dot');
updateDot.id = 'switchUpdates';
updateDot.title = 'Other pages have unseen updates';
updateDot.setAttribute('role', 'img');
updateDot.setAttribute('aria-label', updateDot.title);
switchButton.append(updateDot);
const mobile = matchMedia('(max-width: 700px)');
const theme = matchMedia('(prefers-color-scheme: dark)');
let themeOverride;
let workspace;
let bridge;
let route;
let threads = [];
let threadsLoaded = false;
let tab = 'open';
let selected = null;
let pendingResolution = null;
let selectionOptions = {};
let returningToPage = false;
let draft = null;
const drafts = new Map();
let placing = false;
let threadRequest = 0;
let workspaceRequest = 0;
const peerErrors = new Set();

const surface = new Surface(main, {
  onNavigate: navigate,
  onFrameClick: dismissConversation,
  onFrameLink: openFrameLink,
  onPin: (id) => selectThread(id),
  onPosition: positionFloat,
  onLayout: renderThreads,
  onReveal: id => {
    if (selected === id) finishLoading?.();
  },
});

const threadUI = new ThreadUI({
  mutate,
  select: (id) => selectThread(id, { reveal: true, fromSidebar: true }),
  close: closeFloat,
  editDraft: value => {
    draft.text = value;
    if (value) drafts.set(route, draft);
    else drafts.delete(route);
    updateDraftState();
  },
  discard: () => {
    drafts.delete(route);
    closeFloat();
  },
  create: async (text, form) => {
    if (!text || !draft || draft.sending) return;
    const pending = draft;
    const sent = pending.text;
    await pending.ready;
    if (draft !== pending || form !== threadUI.editor?.form || pending.sending) return;
    pending.sending = true;
    try {
      await mutate({ action: 'create', pageId: route, anchor: pending.anchor, text }, form, thread => {
        // A response may arrive after navigation or after the reviewer typed more.
        if (pending.text !== sent) return;
        if (drafts.get(thread.pageId) === pending) drafts.delete(thread.pageId);
        updateDraftState();
        if (draft === pending) selectThread(thread.id, { focusReply: true });
      });
    } finally {
      pending.sending = false;
    }
  },
  reply: ({ id, revision = 0 }, sent, form) => {
    const text = sent.trim();
    if (!text) return;
    mutate({ action: 'reply', id, revision, text }, form, () => {
      threadUI.clearReply(id, sent);
      if (threadUI.editor?.form !== form) return;
      threadUI.editor.focus({ preventScroll: true });
      if (mobile.matches) threadUI.scrollToBottom();
    });
  },
  choose: async (thread, questionId, choice, option) => {
    const form = option.form;
    const restoreFocus = option === document.activeElement;
    await mutate({ action: 'choose', id: thread.id, revision: thread.revision, questionId, choice }, form, () => {
      if (threadUI.editor?.form !== form) return;
      threadUI.editor.focus({ preventScroll: true });
      if (mobile.matches) threadUI.scrollToBottom();
    });
    if (restoreFocus && option.isConnected && document.activeElement === document.body) {
      option.focus({ preventScroll: true });
    }
  },
  status: (thread, form) => {
    const status = thread.status === 'completed' ? 'submitted' : 'completed';
    mutate({ action: 'status', id: thread.id, status, revision: thread.revision ?? 0 }, form);
  },
});

function setTheme() {
  const dark = themeOverride ?? theme.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  byId('theme-toggle').setAttribute('aria-pressed', String(dark));
  byId('theme-toggle').setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
}

function activePage() {
  return workspace?.pages.find((page) => page.id === route);
}

function hasPage(id) {
  return id === 'board' ? workspace.board : workspace.pages.some(page => page.id === id);
}

function readRoute() {
  const pageId = new URL(location.href).searchParams.get('page');
  return hasPage(pageId) ? pageId : homeRoute();
}

function homeRoute() {
  if (workspace.board || !workspace.pages.length) return 'board';
  return workspace.pages[0].id;
}

function writeLocation(push) {
  if (returningToPage) return;
  const url = new URL(location.href);
  const fromLink = Boolean(linkTarget(url.searchParams));
  for (const key of ['element', 'x', 'y']) url.searchParams.delete(key);
  const fromPage = selected && !url.searchParams.has('thread') && readRoute() === route;
  if (route === 'board') url.searchParams.delete('page');
  else url.searchParams.set('page', route);
  if (selected) url.searchParams.set('thread', selected);
  else url.searchParams.delete('thread');
  if (url.href === location.href) return;
  if (push) history.pushState(fromPage ? { returnPage: route, fromLink } : null, '', url);
  else history.replaceState(null, '', url);
}

function openFrameLink(href) {
  const url = viewerLink(href);
  if (!url) return;
  const params = url.searchParams;
  if (params.has('page') && !hasPage(params.get('page'))) return;
  if (params.has('thread') && !threads.some(thread => thread.id === params.get('thread'))) return;
  if (url.href !== location.href) history.pushState(null, '', url);
  restoreLocation();
}

function restoreLocation() {
  if (!workspace) return;
  const params = new URL(location.href).searchParams;
  const id = params.get('thread');
  if (id && !threadsLoaded) return;
  const thread = threads.find(item => item.id === id);
  const page = thread && hasPage(thread.pageId) ? thread.pageId : readRoute();
  const restore = () => {
    if (thread) return selectThread(id, { reveal: true, push: false });
    if (selected) closeFloat(false, { updateLocation: false });
    if (id) return writeLocation(false);
    if (route === params.get('page')) surface.revealLink(linkTarget(params));
  };
  if (route !== page) navigate(page, false, restore);
  else restore();
}

let transition;
let finishLoading;
let returningDocument;

function navigate(id, push = true, after) {
  if (id === route) {
    toggleSwitcher(false);
    return;
  }
  showPage(id, push, after);
}

function previewGeometry(id) {
  const card = surface.cards.get(id);
  if (!card) return;
  const { preview, frame } = card;
  // Transition capture can precede the first ResizeObserver callback.
  card.size();
  const { left, right, top, bottom } = preview.getBoundingClientRect();
  const bounds = main.getBoundingClientRect();
  const y = document.querySelector('.top').getBoundingClientRect().bottom;
  if (bottom <= y || top >= innerHeight || left >= bounds.right || right <= bounds.left) return;
  const edges = [top - y, bounds.right - right, innerHeight - bottom, left - bounds.left];
  return { clip: edges.map(edge => Math.max(0, edge)), frame: frame.getBoundingClientRect(), width: card.width };
}

function pageGeometry() {
  return { bounds: main.getBoundingClientRect(), frame: surface.frame.getBoundingClientRect(), fixed: !!surface.canvas };
}

// A frozen snapshot can't scroll. Keep the iframe connected while the board
// replaces its parent, so the browser can paint a live view-transition-new.
function keepScrolledDocument({ bounds, fixed }) {
  const { pageLayer, frame, scroll } = surface;
  if (fixed || (!scroll.x && !scroll.y) || !document.body.moveBefore) return;
  document.body.moveBefore(pageLayer, null);
  pageLayer.inert = true;
  pageLayer.classList.add('document-view', 'returning');
  Object.assign(pageLayer.style, {
    left: bounds.left + 'px', top: bounds.top + 'px',
    width: bounds.width + 'px', height: bounds.height + 'px',
  });
  return { pageLayer, frame, scroll };
}

function scrollToPreview(animation, { pageLayer, frame, scroll }) {
  function step() {
    if (!pageLayer.isConnected) return;
    const { progress } = animation.effect.getComputedTiming();
    if (progress === null) return;
    // Let the iframe paint its first line before the thumbnail takes over.
    const remaining = Math.max(0, 1 - progress / .9);
    frame.contentWindow?.postMessage({
      type: 'canvas:restore', x: scroll.x * remaining, y: scroll.y * remaining,
    }, '*');
    if (remaining) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function previewTransform(preview, { bounds, frame, fixed }) {
  if (!preview) return 'scale(.94)';
  // Documents reflow around a centered reading column. Fixed designs retain
  // their coordinates even when letterboxed in the card or panned on the page.
  const width = fixed ? frame.width : Math.min(frame.width, preview.width);
  const scale = preview.frame.width / width;
  const cx = bounds.left + bounds.width / 2;
  const cy = bounds.top + bounds.height / 2;
  const dx = preview.frame.left + preview.frame.width / 2 - cx - (frame.left + frame.width / 2 - cx) * scale;
  const dy = preview.frame.top - cy - (frame.top - cy) * scale;
  return `translate(${dx}px, ${dy}px) scale(${scale})`;
}

function waitForDestination(previous) {
  const frame = surface.frame ?? surface.cards.get(previous)?.frame;
  if (!frame || (surface.frame && surface.frameLoaded)) return;
  return new Promise(resolve => {
    // Keep the outgoing snapshot only briefly if an embedded page stalls.
    const timeout = setTimeout(done, 350);
    function done() {
      clearTimeout(timeout);
      finishLoading = null;
      resolve();
    }
    finishLoading = done;
    frame.addEventListener('load', () => {
      if (finishLoading !== done) return;
      const pin = surface.pins.get(selected);
      if (!surface.frame || !pin || !surface.usesFrame(pin.anchor)) done();
    }, { once: true });
  });
}

function animatePage(from, to, outgoing) {
  const duration = from === 'board' ? 320 : to === 'board' ? 260 : 300;
  const move = (target, frames) => {
    const snapshot = typeof target === 'string';
    return (snapshot ? document.documentElement : target).animate(frames, {
      id: 'navigation', duration, easing: 'cubic-bezier(.22,.72,.22,1)',
      // The browser can paint the outgoing snapshot once more before teardown.
      fill: snapshot ? 'forwards' : 'none',
      pseudoElement: snapshot ? '::view-transition-' + target : null,
    });
  };
  if (from === 'board' || to === 'board') {
    const card = from === 'board' ? outgoing : previewGeometry(from);
    const page = to === 'board' ? outgoing : pageGeometry();
    const { width, height } = page.bounds;
    const clip = card?.clip;
    const zoom = previewTransform(card, page);
    const preview = clip ? 'inset(' + clip.map(edge => edge + 'px').join(' ') + ' round 7px)' : 'inset(10% round 7px)';
    const full = 'inset(0 round 0px)';
    if (to === 'board') {
      move('image-pair(page)', { clipPath: [full, preview] });
      const shrink = move(returningDocument ? 'new(page)' : 'old(page)', { transform: ['none', zoom] });
      if (returningDocument) scrollToPreview(shrink, returningDocument);
      return;
    }
    // The board snapshot and the live iframe share the viewport below the header.
    const edges = clip ?? [height * .1, width * .1, height * .1, width * .1];
    const hole = ([top, right, bottom, left]) => {
      const x = width - right;
      const y = height - bottom;
      return `polygon(evenodd, 0 0,100% 0,100% 100%,0 100%,0 0,
        ${left}px ${top}px,${x}px ${top}px,${x}px ${y}px,${left}px ${y}px,${left}px ${top}px)`;
    };
    move('old(board)', { clipPath: [hole(edges), hole([0, 0, 0, 0])] });
    move(main, { clipPath: [preview, full] });
    move(surface.pageLayer, { transform: [zoom, 'none'] });
    return;
  }
  const index = id => workspace.pages.findIndex(page => page.id === id);
  const direction = index(to) > index(from) ? 100 : -100;
  move('old(page)', { transform: ['translateX(0%)', 'translateX(' + -direction + '%)'] });
  move(surface.pageLayer, { transform: ['translateX(' + direction + '%)', 'translateX(0%)'] });
}

function finishTransition(interrupted = false) {
  // Filled snapshot effects can survive on the root and replay on the next navigation.
  for (const animation of document.getAnimations()) {
    if (animation.id === 'navigation') animation.cancel();
  }
  if (interrupted) {
    transition.skipTransition();
    finishLoading?.();
  }
  delete main.dataset.entering;
  returningDocument?.pageLayer.remove();
  returningDocument = null;
  transition = null;
  if (selected && !threadUI.thread) {
    renderThreads();
    finishThreadSelection(true);
  } else positionFloat();
}

function cancelTransition(event) {
  if (!transition) return;
  // Finishing the zoom moves the pin away before pointerup.
  if (event?.type === 'pointerdown' && event.target.matches('button.pin')) {
    event.target.setPointerCapture(event.pointerId);
  }
  finishTransition(true);
}

for (const type of ['pointerdown', 'wheel', 'keydown']) {
  main.addEventListener(type, cancelTransition, { capture: true, passive: true });
}

function showPage(id, push, after) {
  const interrupted = !!transition;
  cancelTransition();
  const previous = route;
  const update = () => {
    renderPage(id, push);
    after?.();
  };
  if (interrupted || !previous || previous === id || !hasPage(previous) || !document.startViewTransition ||
      !('pseudoElement' in KeyframeEffect.prototype) || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();

  const outgoing = previous === 'board' ? previewGeometry(id) : id === 'board' ? pageGeometry() : null;
  const current = document.startViewTransition(() => {
    if (transition !== current) return;
    if (id === 'board') returningDocument = keepScrolledDocument(outgoing);
    update();
    if (id !== 'board') main.dataset.entering = '';
    if (id === 'board' && !selected && !previewGeometry(previous)) {
      surface.cards.get(previous)?.preview.scrollIntoView({ block: 'center' });
    }
    return waitForDestination(previous);
  });
  transition = current;
  current.ready.then(() => {
    if (transition !== current) return;
    positionFloat();
    animatePage(previous, id, outgoing);
  }, () => {});
  current.finished.then(() => {
    if (transition === current) finishTransition();
  });
}

function renderPage(id, push) {
  const previous = route;
  route = id;
  selected = null;
  if (push) writeLocation(true);
  draft = null;
  threadUI.closeFloat();
  if (mobile.matches) threadUI.showDrawer(false);
  setPlacing(false);
  toggleSwitcher(false);
  main.scrollTo(0, 0);
  renderScene();
  if (previous && id === 'board') surface.cards.get(previous)?.link.focus({ preventScroll: true });
  if (previous && id !== 'board') main.focus({ preventScroll: true });
}

function toggleSwitcher(open) {
  switchMenu.hidden = !open;
  switchMenu.inert = !open;
  switchButton.setAttribute('aria-expanded', String(open));
  if (open) {
    pageSearch.value = '';
    filterPages();
    pageSearch.focus();
    pageOptions.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
}

function searchText(value) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function filterPages() {
  const query = searchText(pageSearch.value);
  for (const option of pageOptions.children) {
    option.hidden = !searchText(option.querySelector('b').textContent).includes(query);
  }
  byId('noPages').hidden = !!pageOptions.querySelector('button:not([hidden])');
}

function renderNavigation(page) {
  const board = route === 'board';
  const canSwitch = !board && (workspace.board || workspace.pages.length > 1);
  const canReturn = !board && workspace.board;
  byId('boardTitle').hidden = canSwitch;
  byId('boardTitle').textContent = board ? workspace.title : page?.title || workspace.title;
  byId('backBtn').hidden = !canReturn;
  byId('backBtn').textContent = workspace.title;
  byId('crumbSlash').hidden = !canReturn;
  switchButton.hidden = !canSwitch;
  if (!canSwitch) toggleSwitcher(false);
  setDownload(download, page);
  main.setAttribute('aria-label', page?.title ?? workspace.title);
  byId('crumbTitle').textContent = page?.title ?? '';
  commentButton.disabled = false;
  byId('threadsBtn').disabled = false;
  document.title = page?.title ?? workspace.title;
}

function renderSwitcher() {
  const unseen = threadsLoaded ? unseenPages(workspace, threads, route) : new Set();
  if (switchButton.hidden) return;
  updateDot.hidden = !unseen.size;
  switchButton.setAttribute('aria-describedby', unseen.size ? 'crumbTitle switchUpdates' : 'crumbTitle');
  const currentButtons = new Map([...pageOptions.children].map((entry) => [entry.dataset.page, entry]));
  const options = workspace.pages.map((page) => {
    let option = currentButtons.get(page.id);
    if (!option) {
      option = button('switch-option');
      option.dataset.page = page.id;
      option.addEventListener('click', () => navigate(page.id));
      option.append(element('b'), element('small'), element('span', 'update-dot'));
    }
    const open = threads.filter((thread) => thread.pageId === page.id && thread.status !== 'completed').length;
    option.querySelector('b').textContent = page.title;
    const type = page.type === 'canvas' ? 'Canvas' : 'Document';
    option.querySelector('small').textContent = open ? type + ' · ' + open + ' open' : type;
    option.querySelector('.update-dot').hidden = !unseen.has(page.id);
    if (unseen.has(page.id)) option.setAttribute('aria-description', 'Unseen updates');
    else option.removeAttribute('aria-description');
    if (page.id === route) option.setAttribute('aria-current', 'page');
    else option.removeAttribute('aria-current');
    return option;
  });
  if (options.length !== pageOptions.children.length || options.some((entry, i) => entry !== pageOptions.children[i])) {
    pageOptions.replaceChildren(...options);
  }
  if (!switchMenu.hidden) filterPages();
}

function renderScene() {
  const page = activePage();
  if (route === 'board') surface.board(workspace.pages);
  else if (page) surface.page(page, bridge);
  renderNavigation(page);
  renderThreads();
}

function currentResolution() {
  if (pendingResolution?.id === selected && pendingResolution.form === threadUI.editor?.form && tab === 'open') {
    return pendingResolution;
  }
}

function renderThreads() {
  if (!workspace || !route) return;
  const current = threads.find((item) => item.id === selected);
  const resolution = currentResolution();
  // Live updates can report the new status before the reviewer receives the POST response.
  const awaitingResponse = resolution && current?.status === 'completed' &&
    current.revision === resolution.revision + 1 && current.history.at(-1)?.author === 'user';
  const thread = awaitingResponse ? threadUI.thread : current;
  const shown = awaitingResponse ? threads.with(threads.indexOf(current), thread) : threads;
  if (thread) {
    if (threadUI.thread?.id !== selected || threadUI.thread.status !== thread.status) {
      tab = thread.status === 'completed' ? 'resolved' : 'open';
    }
    // Reveal the pin in the incoming page, but keep the popup out of the transition snapshot.
    if (!transition) {
      const marker = surface.markers.get(thread.id);
      threadUI.conversation(thread, !hasPage(thread.pageId) || marker?.stale, marker?.changedLabel);
    }
  }
  threadUI.updateList({
    threads: shown,
    tab,
    selected,
    workspace,
    isStale: (id) => surface.stale(id),
  });
  if (route === 'board') surface.counts(shown);
  renderSwitcher();
  // Browsing resolved feedback should only reveal the pin for the selected thread.
  const pins = shown.filter(item => item.pageId === route &&
    (item.status !== 'completed' || item.id === selected));
  surface.setPins(pins, draft?.anchor, selected);
}

function positionFloat() {
  if (markersButton.ariaPressed === 'false') return;
  const id = selected ?? (draft ? 'draft' : null);
  if (id === null) return;
  // The pin moves with the incoming page, but the conversation stays in viewport coordinates.
  if (transition && surface.pageLayer?.getAnimations().some(animation => animation.id === 'navigation')) return;
  threadUI.position(surface.marker(id), main);
}

function setMarkersVisible(visible) {
  markersButton.ariaPressed = String(visible);
  markersButton.title = visible ? 'Hide comment markers on canvas' : 'Show comment markers on canvas';
  if (visible) positionFloat();
  else setPlacing(false);
}

const keyboard = keyboardPlacement(main, surface, placeComment);
const placementHint = byId('placementHint');
const fixedHint = matchMedia('(max-width: 700px), (pointer: coarse)');
const placementControls = '.pin,.canvas-tools,.download';

let hintTimer;

function resetHint() {
  placementHint.hidden = !hintTimer || !fixedHint.matches || !document.hasFocus();
}

main.addEventListener('pointermove', event => {
  if (!placing || fixedHint.matches) return;
  const { clientX, clientY, target, buttons } = event;
  placementHint.hidden = buttons !== 0 || !!target.closest(placementControls) ||
    main.matches('.dragging,.space') || !document.hasFocus();
  if (placementHint.hidden) return;

  const bounds = main.getBoundingClientRect();
  const { width, height } = placementHint.getBoundingClientRect();
  const x = clientX + 16 + width > bounds.right - 8 ? clientX - width - 16 : clientX + 16;
  const y = clientY + 16 + height > innerHeight - 8 ? clientY - height - 16 : clientY + 16;
  placementHint.style.setProperty('--x', Math.max(bounds.left + 8, x) + 'px');
  placementHint.style.setProperty('--y', Math.max(8, y) + 'px');
});
for (const type of ['pointerleave', 'pointerdown', 'pointercancel', 'scroll']) main.addEventListener(type, resetHint);
fixedHint.addEventListener('change', resetHint);
window.addEventListener('resize', resetHint);
window.addEventListener('scroll', resetHint, { passive: true });
window.addEventListener('blur', () => { placementHint.hidden = true; });
window.addEventListener('focus', resetHint);

function setPlacing(on) {
  keyboard.stop();
  placing = on;
  clearTimeout(hintTimer);
  hintTimer = on && setTimeout(() => {
    hintTimer = null;
    if (fixedHint.matches) placementHint.hidden = true;
  }, 3500);
  resetHint();
  if (!on) surface.clearOutline();
  document.body.classList.toggle('placing', on);
  commentButton.setAttribute('aria-pressed', String(on));
  updateDraftState();
}

function warnBeforeUnload(event) {
  event.preventDefault();
  event.returnValue = true;
}

function updateDraftState() {
  if (drafts.size) window.addEventListener('beforeunload', warnBeforeUnload);
  else window.removeEventListener('beforeunload', warnBeforeUnload);
  const resume = drafts.has(route);
  const label = placing ? 'Cancel placing comment' : resume ? 'Resume comment draft' : 'Place a comment';
  commentButton.classList.toggle('has-draft', resume);
  commentButton.setAttribute('aria-label', label);
  commentButton.title = placing ? 'Cancel placing comment (Esc)' : label;
  commentButton.querySelector('.mobile-label').textContent = placing ? 'Cancel' : resume ? 'Draft' : 'Comment';
}

function closeFloat(focus = true, { updateLocation = true, preservePosition = false } = {}) {
  const pin = selected ? surface.marker(selected) : null;
  draft = null;
  if (selected) {
    selected = null;
    const restorePage = history.state?.returnPage === route && !(preservePosition && history.state.fromLink);
    if (updateLocation && restorePage && !returningToPage) {
      returningToPage = true;
      history.back();
    } else if (updateLocation) writeLocation(false);
  }
  threadUI.closeFloat();
  updateDraftState();
  renderThreads();
  if (focus !== false) (pin ?? commentButton).focus({ preventScroll: true });
}

function selectThread(id, options = {}) {
  const { reveal = false, push = true } = options;
  const thread = threads.find((item) => item.id === id);
  if (!thread) return;
  if (thread.pageId !== route && hasPage(thread.pageId)) {
    return navigate(thread.pageId, false, () => selectThread(id, options));
  }
  draft = null;
  surface.clearLink();
  const opening = threadUI.thread?.id !== id;
  selected = id;
  selectionOptions = options;
  tab = thread.status === 'completed' ? 'resolved' : 'open';
  writeLocation(push);
  if (reveal) setMarkersVisible(true);
  setPlacing(false);
  toggleSwitcher(false);
  if (mobile.matches) threadUI.showDrawer(false);
  renderThreads();
  if (reveal && surface.frame && !surface.frameLoaded) {
    surface.frame.addEventListener('load', () => {
      if (selected === id) surface.reveal(id);
    }, { once: true });
  } else if (reveal) surface.reveal(id);
  if (!transition) finishThreadSelection(opening);
}

function finishThreadSelection(opening) {
  positionFloat();
  const { focusReply, fromSidebar } = selectionOptions;
  selectionOptions = {};
  if (fromSidebar) threadUI.scrollToLatestMessage();
  else if (opening) threadUI.scrollToBottom();
  const focusTarget = focusReply ? threadUI.editor : threadUI.closeButton;
  focusTarget.focus({ preventScroll: true });
}

function capturePlacement(event) {
  if (surface.boardPan?.suppressClick(event, placing) || surface.canvas?.suppressClick(event)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (!placing || event.target.closest(placementControls)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.detail && event.target.matches('.frame-overlay') && surface.gestures?.dragged()) return;
  let { clientX, clientY } = event;
  if (event.detail === 0) {
    const target = event.target.closest('.board-card')?.querySelector('.board-preview') ?? event.target;
    const rect = target.getBoundingClientRect();
    clientX = rect.left + rect.width / 2;
    clientY = rect.top + rect.height / 2;
  }
  placeComment(clientX, clientY);
}

function placeComment(clientX, clientY) {
  const pending = { text: '' };
  draft = pending;
  pending.ready = new Promise(resolve => {
    let timeout;
    pending.anchor = surface.anchorAt(clientX, clientY, precise => {
      clearTimeout(timeout);
      pending.anchor = precise;
      resolve();
      if (draft !== pending) return;
      threadUI.updateDraft(precise);
      renderThreads();
    });
    if (pending.anchor.surface === 'frame') timeout = setTimeout(resolve, 1000);
    else resolve();
  });
  setPlacing(false);
  threadUI.composer(draft);
  renderThreads();
}

async function json(url, options) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Request failed');
  return payload;
}

function updateIssue(key, active) {
  if (active) peerErrors.add(key);
  else peerErrors.delete(key);
  const banner = byId('notice');
  banner.hidden = !peerErrors.size;
  banner.textContent = [...peerErrors].join(' · ');
}

async function refreshWorkspace() {
  const request = ++workspaceRequest;
  try {
    const result = await json('/api/workspace');
    if (request !== workspaceRequest) return;
    workspace = result;
    if (!hasPage(route)) restoreLocation();
    else {
      if (readRoute() !== route) writeLocation(false);
      renderScene();
    }
    updateIssue('Unable to refresh the workspace', false);
  } catch (error) {
    if (!workspace) {
      main.replaceChildren(element('p', 'loading', 'Could not load the workspace. ' + error.message));
      return;
    }
    updateIssue('Unable to refresh the workspace', true);
  }
}

async function refreshThreads() {
  const request = ++threadRequest;
  try {
    const result = await json('/api/threads');
    if (request !== threadRequest) return;
    threads = result.threads;
    const first = !threadsLoaded;
    threadsLoaded = true;
    if (first && new URL(location.href).searchParams.get('thread')) restoreLocation();
    else if (selected && !threads.some((thread) => thread.id === selected)) closeFloat(false);
    else renderThreads();
    updateIssue('Unable to refresh threads', false);
  } catch {
    if (request === threadRequest) updateIssue('Unable to refresh threads', true);
  }
}

async function mutate(body, form, afterSave) {
  if (form.dataset.saving) return;
  const resolution = body.action === 'status' && body.status === 'completed'
    ? { id: body.id, revision: body.revision, form, hadFocus: form.contains(document.activeElement) }
    : null;
  if (resolution) pendingResolution = resolution;
  form.dataset.saving = 'true';
  const controls = [...form.querySelectorAll('.send,.status-action,.more,.confirm,button.question-option')];
  for (const control of controls) control.disabled = true;
  formError(form, '');
  try {
    const { thread, undoToken } = await json('/api/threads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Canvas-Token': workspace.token },
      body: JSON.stringify(body),
    });
    threadRequest++;
    const existing = threads.findIndex((item) => item.id === (thread?.id ?? body.id));
    const latest = threads[existing];
    const superseded = resolution && (!latest || (latest.revision ?? 0) > thread?.revision);
    const dismiss = resolution && currentResolution() === resolution && !superseded && thread?.status === 'completed';
    if (resolution && pendingResolution === resolution) pendingResolution = null;
    if (thread && !superseded) {
      threads = existing === -1 ? [...threads, thread] : threads.with(existing, thread);
    } else if (!thread) {
      threads = threads.filter(item => item.id !== body.id);
    }
    if (dismiss) {
      const focus = form.contains(document.activeElement) || (resolution.hadFocus && document.activeElement === document.body);
      threadUI.dismissResolvedRow(thread.id);
      closeFloat(false, { preservePosition: true });
      if (focus) byId(threadUI.drawer.hidden ? 'threadsBtn' : 'openTab').focus({ preventScroll: true });
    } else if (!thread && selected === body.id) closeFloat(false);
    else renderThreads();
    if (undoToken) offerUndo(body.action, undoToken, mutate);
    if (form.isConnected || body.action === 'reply' || body.action === 'create') afterSave?.(thread);
    void refreshThreads();
  } catch (error) {
    if (resolution && pendingResolution === resolution) {
      pendingResolution = null;
      renderThreads();
    }
    formError(form, error.message);
  } finally {
    for (const control of controls) control.disabled = false;
    delete form.dataset.saving;
  }
}

function watchActivity(events) {
  const pill = byId('activity');
  let previous;
  let remaining = 0;
  let started;
  let timer;

  const text = byId('activityText');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Capture the live box so a new event or tap can interrupt a move without jumping.
  function frame() {
    const { x, y, width, height } = pill.getBoundingClientRect();
    return { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px',
      translate: 'none', opacity: getComputedStyle(pill).opacity };
  }

  // A canceled CSS animation never restarts on its own, so the halo keeps running.
  function cancelMoves() {
    for (const animation of pill.getAnimations()) {
      if (animation.animationName !== 'halo') animation.cancel();
    }
  }

  function hide(immediate = false) {
    if (pill.hidden) return;
    const finish = () => {
      pill.hidden = true;
      text.textContent = '';
    };
    const from = frame();
    cancelMoves();
    if (reduced.matches || immediate) return finish();
    pill.disabled = true;
    const exit = pill.animate([from, { ...from, opacity: 0 }], { duration: 160, fill: 'forwards' });
    exit.onfinish = () => {
      if (exit.playState === 'finished') finish();
      exit.cancel();
    };
  }

  function show(message, done = false, open = true) {
    const from = pill.hidden ? null : frame();
    cancelMoves();
    pill.disabled = false;
    pill.hidden = false;
    pill.classList.toggle('done', done);
    if (text.textContent !== message) text.textContent = message;
    pill.setAttribute('aria-expanded', open);
    pill.title = open ? 'Hide agent activity' : 'Show agent activity';
    pill.setAttribute('aria-label', pill.title);
    if (reduced.matches) return;
    const timing = { duration: 220, easing: 'ease-out' };
    if (!from) {
      // The fixed touch hint and activity toast share a CSS entrance.
      if (!fixedHint.matches) pill.animate([{ opacity: 0, transform: 'translateY(5px)' }, {}], timing);
      return;
    }
    const to = frame();
    const frames = [from];
    if (from.top !== to.top) {
      // Pass above the zoom bar before expanding, and shrink before dropping beside it.
      frames.push(open ? { ...from, top: to.top } : { ...to, top: from.top });
    }
    pill.animate([...frames, to], timing);
  }

  const expanded = () => pill.getAttribute('aria-expanded') === 'true';
  pill.onclick = () => show(text.textContent, pill.classList.contains('done'), !expanded());

  function countVisibleTime() {
    const foreground = !document.hidden && document.hasFocus();
    if (!foreground && pill.disabled) hide(true);
    if (remaining <= 0) return;
    clearTimeout(timer);
    if (started !== undefined) remaining -= performance.now() - started;
    started = undefined;
    // Only fade out on normal expiry. Losing focus hides the pill immediately.
    if (!foreground || remaining <= 0) return hide(!foreground);
    if (!pill.classList.contains('done') || pill.hidden || pill.disabled) show('Agent finished', true);
    started = performance.now();
    timer = setTimeout(countVisibleTime, remaining);
  }
  document.addEventListener('visibilitychange', countVisibleTime);
  window.addEventListener('focus', countVisibleTime);
  window.addEventListener('blur', countVisibleTime);

  events.addEventListener('activity', event => {
    const { state, id, label } = JSON.parse(event.data);
    const message = label || 'Agent is working';
    if (previous?.state === state && previous.id === id) {
      if (state === 'working' && text.textContent !== message) show(message, false, expanded());
      return;
    }
    // Only the first snapshot is history. A whole task can finish between scans.
    const initial = !previous;
    previous = { state, id };
    const done = state === 'done';
    if (initial && done) return;

    clearTimeout(timer);
    started = undefined;
    remaining = 0;
    if (state === 'idle') return hide();
    if (state === 'working') return show(message);
    if (done) {
      remaining = 6000;
      countVisibleTime();
    }
  });
}

function watchChanges() {
  const events = new EventSource('/api/events');
  watchActivity(events);
  events.addEventListener('open', () => {
    updateIssue('Live updates disconnected', false);
    void refreshWorkspace();
    void refreshThreads();
  });
  events.addEventListener('message', (event) => {
    let type;
    try {
      type = JSON.parse(event.data).type;
    } catch {
      return;
    }
    if (type === 'change') void refreshWorkspace();
    if (type === 'comment') void refreshThreads();
  });
  events.addEventListener('error', () => updateIssue('Live updates disconnected', true));
}

byId('theme-toggle').addEventListener('click', () => {
  themeOverride = document.documentElement.dataset.theme !== 'dark';
  setTheme();
});
theme.addEventListener('change', setTheme);
setTheme();
function goHome(event) {
  if (!workspace || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.href !== event.currentTarget.href) history.pushState(null, '', event.currentTarget.href);
  if (route === homeRoute()) {
    surface.boardPan?.reset();
    surface.post({ type: 'canvas:restore', x: 0, y: 0 });
  }
  showPage(homeRoute(), false);
}

byId('home').addEventListener('click', goHome);
byId('backBtn').addEventListener('click', goHome);
switchButton.addEventListener('click', () => toggleSwitcher(switchMenu.hidden));
pageSearch.addEventListener('input', () => {
  filterPages();
  switchMenu.scrollTop = 0;
});
pageSearch.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing && pageSearch.value.trim()) {
    pageOptions.querySelector('button:not([hidden])')?.click();
  }
});

function toggleThreads(open) {
  if (open && mobile.matches) setPlacing(false);
  threadUI.showDrawer(open);
  positionFloat();
}

threadUI.showDrawer(!mobile.matches);
mobile.addEventListener('change', () => toggleThreads(!mobile.matches));
byId('threadsBtn').addEventListener('click', () => {
  const open = threadUI.drawer.hidden;
  toggleThreads(open);
  if (open) byId('close').focus({ preventScroll: true });
});

function dismissDrawer() {
  toggleThreads(false);
  byId('threadsBtn').focus({ preventScroll: true });
}

byId('close').addEventListener('click', dismissDrawer);
byId('drawerBackdrop').addEventListener('click', dismissDrawer);

const drawer = threadUI.drawer;
const drawerHead = drawer.querySelector('.panelhead');
let pull;
drawerHead.addEventListener('pointerdown', event => {
  if (!mobile.matches || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
  drawerHead.setPointerCapture(event.pointerId);
  pull = { id: event.pointerId, y: event.clientY };
});
drawerHead.addEventListener('pointermove', event => {
  if (pull?.id !== event.pointerId) return;
  const distance = Math.max(0, event.clientY - pull.y);
  drawer.style.setProperty('--pull', distance + 'px');
  drawer.classList.add('pulling');
});

function finishPull(event) {
  if (pull?.id !== event.pointerId) return;
  const distance = event.clientY - pull.y;
  pull = null;
  drawer.classList.remove('pulling');
  drawer.style.removeProperty('--pull');
  if (event.type === 'pointerup' && mobile.matches && distance >= Math.min(80, drawer.offsetHeight / 4)) dismissDrawer();
}

drawerHead.addEventListener('pointerup', finishPull);
drawerHead.addEventListener('pointercancel', finishPull);
drawerHead.addEventListener('lostpointercapture', finishPull);

markersButton.addEventListener('click', () => setMarkersVisible(markersButton.ariaPressed !== 'true'));
byId('openTab').addEventListener('click', () => {
  tab = 'open';
  renderThreads();
});
byId('resolvedTab').addEventListener('click', () => {
  tab = 'resolved';
  renderThreads();
});
commentButton.addEventListener('click', event => {
  if (placing) {
    setPlacing(false);
    return;
  }
  setMarkersVisible(true);
  toggleSwitcher(false);
  if (mobile.matches) threadUI.showDrawer(false);
  const saved = drafts.get(route);
  if (saved && draft === saved) {
    surface.reveal('draft');
    threadUI.editor.focus({ preventScroll: true });
    return;
  }
  closeFloat(false);
  if (saved) {
    draft = saved;
    threadUI.composer(draft);
    renderThreads();
    surface.reveal('draft');
    return;
  }
  setPlacing(true);
  if (event.detail === 0) keyboard.start();
});
main.addEventListener('click', capturePlacement, true);

function dismissConversation() {
  if (selected && markersButton.ariaPressed === 'true' && !document.querySelector('.comment-dialog[open]')) closeFloat(false);
}

onPointerClick(event => {
  if (mobile.matches && event.target.closest('#threadsBtn, #panel, #drawerBackdrop')) return;
  if (!event.target.closest('#home, #backBtn, [data-page], #activity, #floating, .comment-dialog, .undo, [data-thread], #markersBtn')) dismissConversation();
});

document.addEventListener('click', (event) => {
  if (!switchMenu.hidden && !event.target.closest('#board,#boardBtn')) toggleSwitcher(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || document.querySelector('.comment-dialog[open], .comment-menu:popover-open')) return;
  if (!switchMenu.hidden) {
    toggleSwitcher(false);
    switchButton.focus({ preventScroll: true });
  } else if (placing) {
    setPlacing(false);
    commentButton.focus({ preventScroll: true });
  } else if (mobile.matches && !threadUI.drawer.hidden) {
    dismissDrawer();
  } else if (markersButton.ariaPressed === 'true' && !threadUI.floating.hidden) {
    closeFloat();
  }
});
window.addEventListener('popstate', () => {
  if (!returningToPage) return restoreLocation();
  returningToPage = false;
  if (selected || readRoute() !== route) writeLocation(true);
  else restoreLocation();
});
onPageSeen(id => {
  if (workspace && route && id !== route) renderSwitcher();
});
new ResizeObserver(positionFloat).observe(threadUI.floating);
window.addEventListener('resize', positionFloat);
window.addEventListener('scroll', positionFloat, { passive: true });
window.visualViewport?.addEventListener('resize', positionFloat);
window.visualViewport?.addEventListener('scroll', positionFloat);

try {
  const response = await fetch('/frame-bridge.js');
  if (!response.ok) throw new Error('Could not load the HTML bridge.');
  bridge = bundledBridge(await response.text());
  await Promise.all([refreshWorkspace(), refreshThreads()]);
  if (workspace && !route) navigate(readRoute(), false);
  watchChanges();
} catch (error) {
  main.replaceChildren(element('p', 'loading', error.message));
}

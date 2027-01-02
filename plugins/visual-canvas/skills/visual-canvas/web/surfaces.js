import { boardPan } from './board-pan.js';
import { fixedCanvas, localZoom } from './canvas-view.js';
import { button, downloadButton, element, setDownload } from './dom.js';
import { fractionsAt, pointInRect } from './geometry.js';
import { contextLabel, frameClip, point as validPoint, sandboxDocument, validateHit, validateLayout, validOutline } from './frame-policy.js';

function isolatedFrame(page, bridge) {
  const frame = element('iframe', isCanvas(page) ? 'fixed-canvas' : '');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.title = page.title;
  frame.srcdoc = sandboxDocument(page.html, bridge, page.type);
  return frame;
}

function isCanvas(page) {
  return page.type === 'canvas';
}

function modeLabel(page) {
  return isCanvas(page) ? 'Canvas' : 'Document';
}

function previewCard(page, onNavigate, main) {
  const card = element('article', 'board-card');
  const heading = element('h2');
  const link = button();
  const title = element('span', 'board-text');
  link.append(title);
  link.dataset.page = page.id;
  link.addEventListener('click', () => onNavigate(page.id));
  const counts = element('p');
  const description = element('span', 'board-text');
  counts.append(description);
  counts.id = 'preview-' + page.id;
  link.setAttribute('aria-describedby', counts.id);
  heading.append(link);
  const download = downloadButton();
  const preview = element('div', 'board-preview');
  preview.dataset.preview = page.id;
  const pins = element('div', 'pin-layer');
  card.append(heading, download, counts, preview);
  const data = { card, link, title, description, preview, pins };
  const size = () => {
    const width = preview.clientWidth;
    const height = preview.clientHeight;
    const fixed = isCanvas(data.page);
    data.width = fixed ? data.page.width : data.pinnedWidth ?? Math.min(860, main.offsetWidth);
    data.frame.style.width = data.width + 'px';
    if (!width || !height) return;
    const scale = fixed ? Math.min(width / data.width, height / data.height) : width / data.width;
    const x = (width - scale * data.width) / 2;
    const y = fixed ? (height - scale * data.height) / 2 : 0;
    data.frame.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  };
  data.size = size;
  const observer = new ResizeObserver(size);
  observer.observe(preview);
  observer.observe(main);
  data.dispose = () => observer.disconnect();
  data.update = (next) => {
    const changed = !data.page || next.html !== data.page.html || next.type !== data.page.type ||
      next.width !== data.page.width || next.height !== data.page.height;
    data.page = next;
    if (title.textContent !== next.title) title.textContent = next.title;
    setDownload(download, next);
    if (changed) {
      data.height = isCanvas(next) ? next.height : 1120;
      data.frame = isolatedFrame(next);
      data.frame.inert = true;
      data.frame.setAttribute('aria-hidden', 'true');
      data.frame.tabIndex = -1;
      data.frame.style.height = data.height + 'px';
      preview.replaceChildren(data.frame, pins);
    }
    data.frame.title = next.title;
    size();
  };
  data.update(page);
  return data;
}

function previewPosition(frame, x, y) {
  const bounds = frame.getBoundingClientRect();
  const width = frame.clientWidth;
  const height = frame.clientHeight;
  if (!width || !height || !bounds.width || !bounds.height) return undefined;
  if (x < bounds.left || y < bounds.top || x >= bounds.right || y >= bounds.bottom) return null;
  return {
    width, height,
    x: (x - bounds.left) * width / bounds.width,
    y: (y - bounds.top) * height / bounds.height,
  };
}

function frameAnchor(anchor) {
  const {
    kind, x, y, frames, element, quote, elementX, elementY, documentX, documentY,
    imageWidth, imageHeight, imageId, pixelX, pixelY,
  } = anchor;
  return {
    kind, x, y, frames, element, quote, elementX, elementY, documentX, documentY,
    imageWidth, imageHeight, imageId, pixelX, pixelY,
  };
}

function documentGestures(viewport, shield, post) {
  const controller = new AbortController();
  const { signal } = controller;
  let pageOnRelease = false;
  let panning = false;
  let start;
  let last;
  let dragged = false;

  function zoom() {
    return Number(shield.parentElement.style.getPropertyValue('--zoom'));
  }

  function setSpace(held, direction = 0) {
    viewport.classList.toggle('space', held);
    if (!held && direction && pageOnRelease) post({ type: 'canvas:page', direction });
    pageOnRelease = held;
    if (!held && panning && start.button === 0) stop();
  }

  function stop() {
    start = last = null;
    panning = false;
    viewport.classList.remove('dragging');
  }

  function cancel() {
    stop();
    setSpace(false);
  }

  document.addEventListener('keydown', event => {
    if (event.code !== 'Space' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.isComposing || event.target.closest('input,textarea,select,[contenteditable]')) return;
    const button = event.target.closest('button,[role="button"]');
    if (!button) event.preventDefault();
    if (!event.repeat) {
      setSpace(true);
      pageOnRelease = !button;
    }
  }, { signal });
  document.addEventListener('keyup', event => {
    if (event.code === 'Space') setSpace(false, event.shiftKey ? -1 : 1);
  }, { signal });
  window.addEventListener('blur', cancel, { signal });

  function scroll(origin, dx, dy) {
    const { left, top } = shield.getBoundingClientRect();
    const scale = zoom();
    post({
      type: 'canvas:scroll', x: (origin.clientX - left) / scale, y: (origin.clientY - top) / scale,
      dx: dx / scale, dy: dy / scale,
    });
  }

  shield.addEventListener('wheel', (event) => {
    if (event.ctrlKey) return;
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? shield.getBoundingClientRect().height :
      event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    scroll(event, event.deltaX * unit, event.deltaY * unit);
  }, { passive: false });

  shield.addEventListener('touchmove', (event) => {
    if (dragged && event.touches.length === 1) event.preventDefault();
  }, { passive: false });
  shield.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || (event.button !== 0 && event.button !== 1)) return;
    panning = event.pointerType === 'mouse' && (event.button === 1 || viewport.classList.contains('space'));
    if (panning) {
      event.preventDefault();
      pageOnRelease = false;
      if (document.activeElement.matches('button,[role="button"]')) viewport.focus({ preventScroll: true });
      viewport.classList.add('dragging');
    }
    start = last = event;
    dragged = panning;
    shield.setPointerCapture(event.pointerId);
  });
  shield.addEventListener('pointermove', (event) => {
    if (start?.pointerId !== event.pointerId) return;
    if (panning && !(event.buttons & (start.button === 1 ? 4 : 1))) return stop();
    if (!dragged && Math.hypot(start.clientX - event.clientX, start.clientY - event.clientY) < 6) return;
    dragged = true;
    if (panning) {
      // Round positions before subtracting so slow drags accumulate at high zoom.
      const scale = zoom();
      const delta = (a, b) => (Math.round(a / scale) - Math.round(b / scale)) * scale;
      scroll(start, delta(last.clientX, event.clientX), delta(last.clientY, event.clientY));
    } else if (event.pointerType !== 'mouse') {
      scroll(start, last.clientX - event.clientX, last.clientY - event.clientY);
    }
    last = event;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    shield.addEventListener(type, event => {
      if (start?.pointerId === event.pointerId) stop();
    });
  }
  return {
    setSpace, cancel,
    dragged: () => dragged,
    dispose: () => controller.abort(),
  };
}

export class Surface {
  constructor(main, { onNavigate, onPin, onFrameClick, onFrameLink, onPosition, onLayout, onReveal }) {
    this.main = main;
    this.onNavigate = onNavigate;
    this.onPin = onPin;
    this.onFrameClick = onFrameClick;
    this.onFrameLink = onFrameLink;
    this.onPosition = onPosition;
    this.onLayout = onLayout;
    this.onReveal = onReveal;
    this.cards = new Map();
    this.pins = new Map();
    this.markers = new Map();
    this.scroll = { x: 0, y: 0 };
    this.request = 0;
    this.revision = 0;
    this.activeAnchors = [];
    this.trackKey = '';
    this.scene = '';
    this.rootPins = element('div', 'pin-layer');
    this.outline = element('span', 'placement-outline');
    this.outline.setAttribute('aria-hidden', 'true');
    main.addEventListener('pointermove', event => this.previewTarget(event));
    for (const type of ['pointerdown', 'pointerleave', 'pointercancel', 'wheel', 'scroll']) {
      main.addEventListener(type, () => this.clearOutline(), { passive: true });
    }
    window.addEventListener('blur', () => this.clearOutline());
    window.addEventListener('resize', () => this.clearOutline());
    window.addEventListener('scroll', () => this.clearOutline(), { passive: true });
    window.addEventListener('message', (event) => this.receive(event));
  }

  clearOutline() {
    if (!this.hover && !this.outline.parentNode) return;
    if (this.hover) this.post({ type: 'canvas:stop-hover' });
    this.hover = null;
    this.outline.remove();
    this.outline.style.inset = '';
  }

  previewTarget({ target, clientX, clientY, buttons, pointerType }) {
    if (!document.body.classList.contains('placing') || buttons || pointerType === 'touch' ||
        this.main.matches('.dragging,.space')) return this.clearOutline();
    if (this.scene === 'board-view') {
      const hit = !target.closest('.pin,.download') && this.boardTarget(clientX, clientY);
      if (!hit) return this.clearOutline();
      if (this.outline.parentNode !== hit.node) hit.node.append(this.outline);
      return;
    }
    if (!target.matches('.frame-overlay')) return this.clearOutline();
    const point = fractionsAt(clientX, clientY, this.frame.getBoundingClientRect());
    if (!point) return this.clearOutline();
    if (!pointInRect(clientX, clientY, this.outline.getBoundingClientRect())) this.outline.remove();
    this.hover = ++this.request;
    this.post({ type: 'canvas:hover', request: this.hover, ...point });
  }

  reset(scene) {
    this.clearOutline();
    this.clearLink();
    this.canvas?.dispose();
    this.gestures?.dispose();
    this.gestures = null;
    this.boardPan?.dispose();
    this.boardSize?.disconnect();
    this.boardSize = null;
    this.boardPan = null;
    this.canvas = null;
    for (const card of this.cards.values()) card.dispose();
    this.cards.clear();
    this.pins.clear();
    this.markers.clear();
    this.trackKey = '';
    this.activeAnchors = [];
    this.hit = null;
    this.frame = null;
    this.hotspotLayer = null;
    this.scroll = { x: 0, y: 0 };
    this.main.className = scene;
    this.main.replaceChildren();
    this.rootPins.replaceChildren();
    this.scene = scene;
  }

  board(pages) {
    if (this.scene !== 'board-view') {
      this.reset('board-view');
      this.grid = element('section', 'board-grid');
      this.grid.setAttribute('aria-label', 'Workspace pages');
      const content = element('div', 'board-content');
      const stage = element('div', 'board-stage');
      content.append(this.grid);
      stage.append(content, this.rootPins);
      const space = element('div', 'board-space');
      space.append(stage);
      this.main.append(space);
      this.boardPan = boardPan(this.main, space, this.grid, this.onPosition);
      const size = () => {
        // At initial zoom the grid is still empty. Let layout size it for the return snapshot.
        if (!this.grid.childElementCount) return;
        stage.style.height = content.getBoundingClientRect().height + 'px';
        this.positionPins();
      };
      this.boardSize = new ResizeObserver(size);
      this.boardSize.observe(content);
      localZoom(this.main, space, {
        onPosition: size,
        onZoom: this.boardPan.zoom,
        onReset: this.boardPan.reset,
      });
    }
    const present = new Set(pages.map((page) => page.id));
    for (const [id, card] of this.cards) {
      if (present.has(id)) continue;
      card.dispose();
      card.card.remove();
      this.cards.delete(id);
    }
    if (!pages.length) {
      this.grid.replaceChildren(element('p', 'empty', 'No pages in this workspace.'));
      return;
    }
    this.grid.querySelector(':scope > .empty')?.remove();
    for (const [index, page] of pages.entries()) {
      let card = this.cards.get(page.id);
      if (!card) {
        card = previewCard(page, this.onNavigate, this.main);
        this.cards.set(page.id, card);
      }
      card.update(page);
      const atIndex = this.grid.children[index] ?? null;
      if (atIndex !== card.card) this.grid.insertBefore(card.card, atIndex);
    }
  }

  counts(threads) {
    const open = threads.filter((thread) => thread.status !== 'completed');
    for (const [id, card] of this.cards) {
      // Preview pins store positions, so reflow would move their targets even for resolved threads.
      const first = threads.find(({ pageId, anchor }) =>
        pageId === 'board' && anchor.childId === id && anchor.previewFrame);
      const pinnedWidth = first?.anchor.previewFrame.width;
      if (card.pinnedWidth !== pinnedWidth) {
        card.pinnedWidth = pinnedWidth;
        card.size();
      }
      const pageCount = open.filter((thread) => thread.pageId === id).length;
      const previewCount = open.filter((thread) => thread.pageId === 'board' && thread.anchor.childId === id).length;
      const metadata = [modeLabel(card.page)];
      if (pageCount) metadata.push(pageCount + ' open on page');
      if (previewCount) metadata.push(previewCount + ' open on preview');
      const text = metadata.join(' · ');
      if (card.description.textContent !== text) card.description.textContent = text;
    }
  }

  showHotspots(hotspots = []) {
    this.hotspotLayer?.remove();
    this.hotspotLayer = null;
    if (!hotspots.length) return;

    const layer = element('div', 'canvas-hotspots');
    for (const { x, y, width, height, to, label } of hotspots) {
      const target = button('canvas-hotspot', '', label);
      Object.assign(target.style, {
        left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px',
      });
      target.dataset.page = to;
      target.addEventListener('click', () => this.onNavigate(to));
      target.addEventListener('focus', () => {
        if (target.matches(':focus-visible')) this.canvas.reveal(target);
      });
      layer.append(target);
    }
    this.framePins.before(layer);
    this.hotspotLayer = layer;
  }

  page(page, bridge) {
    const scene = isCanvas(page) ? 'canvas-view' : 'document-view';
    const samePage = this.scene === scene && this.current?.id === page.id;
    const previous = this.current;
    const sizeChanged = isCanvas(page) && (previous?.width !== page.width || previous?.height !== page.height);
    const scroll = samePage ? this.scroll : { x: 0, y: 0 };
    if (!samePage || sizeChanged) {
      this.reset(scene);
      this.frameShell = element('div', 'frame-wrapper');
      this.framePins = element('div', 'pin-layer');
      const shield = element('div', 'frame-overlay');
      shield.setAttribute('aria-hidden', 'true');
      this.frameShell.append(shield, this.framePins);
      this.pageLayer = element('div', 'page-layer');
      this.pageLayer.append(this.frameShell, this.rootPins);
      this.main.append(this.pageLayer);
      if (isCanvas(page)) {
        this.frameShell.classList.add('canvas-design');
        this.frameShell.style.width = page.width + 'px';
        this.frameShell.style.height = page.height + 'px';
        this.canvas = fixedCanvas(this.main, this.frameShell, page, this.onPosition);
      } else {
        this.gestures = documentGestures(this.main, shield, message => this.post(message));
        localZoom(this.main, this.frameShell, {
          onPosition: this.onPosition,
          onZoom: draw => this.zoomDocument(draw),
        });
      }
    }
    this.current = page;
    if (this.canvas && (!samePage || sizeChanged || JSON.stringify(previous.hotspots) !== JSON.stringify(page.hotspots))) {
      this.showHotspots(page.hotspots);
    }
    if (!this.frame || !samePage || previous.html !== page.html) {
      this.clearOutline();
      this.clearLink();
      this.markers.clear();
      this.trackKey = '';
      const frame = isolatedFrame(page, bridge);
      this.canvas?.setSpace(false);
      this.gestures?.cancel();
      this.frame?.remove();
      this.frame = frame;
      this.frameLoaded = false;
      frame.addEventListener('load', () => {
        if (this.frame !== frame) return;
        this.clearOutline();
        this.frameLoaded = true;
        this.post({ type: 'canvas:restore', ...scroll });
        this.post({ type: 'canvas:track', revision: this.revision, anchors: this.activeAnchors });
      });
      this.frameShell.prepend(frame);
    } else {
      this.frame.title = page.title;
    }
  }

  zoomDocument(draw) {
    this.clearLink();
    const { clientWidth, clientHeight } = this.frame;
    const { x, y } = this.scroll;
    draw();
    this.post({
      type: 'canvas:zoom', x, y,
      dx: (clientWidth - this.frame.clientWidth) / 2,
      dy: (clientHeight - this.frame.clientHeight) / 2,
    });
  }

  post(message) {
    this.frame?.contentWindow?.postMessage(message, '*');
  }

  receive(event) {
    if (!this.frame || event.source !== this.frame.contentWindow || event.origin !== 'null') return;
    if (event.data?.type === 'canvas:linked' && this.linkRequest && event.data.request === this.linkRequest) {
      this.linkRequest = null;
      const { box, point } = event.data;
      if (validOutline(box)) this.highlightLink((box.left + box.right) / 2, (box.top + box.bottom) / 2, box);
      else if (validPoint(point)) this.highlightLink(point.x, point.y);
      return;
    }
    if (this.canvas && event.data?.type === 'canvas:pan') return this.canvas.pan(event.data);
    if (document.activeElement === this.frame) {
      if (event.data?.type === 'canvas:click') return this.onFrameClick();
      if (event.data?.type === 'canvas:navigate' && navigator.userActivation.isActive) return this.onFrameLink(event.data.href);
      const controls = this.canvas ?? this.gestures;
      if (event.data === 'canvas:space-down' && document.hasFocus()) controls.setSpace(true);
      if (event.data === 'canvas:space-up') controls.setSpace(false, 1);
      if (event.data === 'canvas:space-back') this.gestures?.setSpace(false, -1);
      if (event.data === 'canvas:cancel') this.gestures?.cancel();
    }
    if (event.data?.type === 'canvas:outline' && this.hover && event.data.request === this.hover) {
      if (event.data.stopped) return this.clearOutline();
      if (event.data.box === null) return this.outline.remove();
      if (!validOutline(event.data.box)) return this.clearOutline();
      const { left, top, right, bottom } = event.data.box;
      this.outline.style.inset = [top, 1 - right, 1 - bottom, left].map(n => n * 100 + '%').join(' ');
      if (!this.outline.isConnected) this.frameShell.querySelector('.frame-overlay').append(this.outline);
      return;
    }
    if (event.data?.type === 'canvas:hit' && this.hit) {
      const answer = validateHit(event.data);
      if (!answer || answer.request !== this.hit.request) return;
      const { resolve, base } = this.hit;
      this.hit = null;
      resolve({ ...base, ...answer.target, context: answer.context, documentX: answer.point.x, documentY: answer.point.y });
      return;
    }
    if (event.data?.type === 'canvas:revealed' && event.data.revision === this.revision) {
      return this.onReveal(event.data.id);
    }
    if (event.data?.type !== 'canvas:layout') return;
    const layout = validateLayout(event.data);
    if (!layout || layout.revision !== this.revision ||
        layout.markers.length !== this.activeAnchors.length ||
        !layout.markers.every((marker, index) => marker.id === this.activeAnchors[index].id)) return;
    if (this.highlight && (this.scroll.x !== layout.scroll.x || this.scroll.y !== layout.scroll.y)) this.clearLink();
    this.scroll = layout.scroll;
    // Compare in the viewer so saved context never goes back into the sandbox.
    let staleChanged = false;
    this.markers = new Map(layout.markers.map(({ id, label, plainName, point, stale }) => {
      const anchor = this.pins.get(id)?.anchor;
      // Older pins saved just the name. The frame supplies it only for an exact ID and unchanged quote.
      const sameName = anchor?.label === plainName && !plainName?.includes(' › ');
      const changedLabel = anchor?.kind === 'html' && anchor.label && label !== anchor.label && !sameName ? label : undefined;
      stale ||= !!changedLabel;
      const previous = this.markers.get(id);
      if (!!previous?.stale !== stale || previous?.changedLabel !== changedLabel) staleChanged = true;
      return [id, { point, stale, changedLabel }];
    }));
    this.positionPins();
    if (staleChanged) this.onLayout();
  }

  // The stretched navigation button receives clicks over the entire card.
  boardTarget(x, y) {
    for (const card of this.cards.values()) {
      if (!pointInRect(x, y, card.card.getBoundingClientRect())) continue;
      for (const surface of ['preview', 'title', 'description']) {
        const node = card[surface];
        const bounds = node.getBoundingClientRect();
        if (pointInRect(x, y, bounds)) return { card, surface, node, bounds };
      }
    }
  }

  boardContext(x, y, selected) {
    const view = this.main.getBoundingClientRect();
    const titles = [];
    for (const card of this.cards.values()) {
      const rect = card.title.getBoundingClientRect();
      if (rect.right <= view.left || rect.left >= view.right || rect.bottom <= view.top || rect.top >= view.bottom) continue;
      const distance = card === selected ? 0 : Math.hypot(x - rect.left, y - rect.top);
      titles.push({ distance, title: contextLabel(card.page.title) });
    }
    titles.sort((a, b) => a.distance - b.distance);
    const headings = [...new Set(titles.map(item => item.title).filter(Boolean))].slice(0, 4);
    if (headings.length) return { headings, controls: [] };
  }

  anchorAt(x, y, onDetail) {
    if (this.scene === 'board-view') {
      const hit = this.boardTarget(x, y);
      const context = this.boardContext(x, y, hit?.card);
      if (hit && hit.surface !== 'preview') {
        const { card, surface, node, bounds } = hit;
        return {
          kind: 'board', context, surface, element: card.page.id, label: card.page.title, ...fractionsAt(x, y, bounds),
          quote: surface === 'description' ? node.textContent : undefined,
        };
      }
      const card = hit?.card;
      const bounds = card?.pins.getBoundingClientRect();
      if (bounds?.width && bounds.height) {
        return {
          kind: 'preview', context, childId: card.page.id, label: card.page.title, ...fractionsAt(x, y, bounds),
          pageRevision: card.page.revision, previewFrame: previewPosition(card.frame, x, y),
        };
      }
      return { kind: 'board', context, label: 'Board', ...fractionsAt(x, y, this.rootPins.getBoundingClientRect()) };
    }
    if (this.frame) {
      const bounds = this.frame.getBoundingClientRect();
      if (pointInRect(x, y, bounds)) {
        const base = { kind: 'point', label: this.current.title, surface: 'frame', pageRevision: this.current.revision, ...fractionsAt(x, y, bounds) };
        const request = ++this.request;
        this.hit = { request, resolve: onDetail, base };
        const clip = frameClip(bounds, this.main.getBoundingClientRect());
        this.post({ type: 'canvas:locate', request, x: base.x, y: base.y, clip });
        return base;
      }
    }
    const label = modeLabel(this.current) + ' background';
    return { kind: 'point', label, pageRevision: this.current.revision, ...fractionsAt(x, y, this.rootPins.getBoundingClientRect()) };
  }

  usesFrame(anchor) {
    return this.frame && (anchor.surface === 'frame' || ['html', 'image', 'import'].includes(anchor.kind));
  }

  setPins(threads, draft, selected) {
    const desired = threads.map((thread) => ({ id: thread.id, anchor: thread.anchor }));
    if (draft) desired.push({ id: 'draft', anchor: draft });
    const ids = new Set(desired.map(({ id }) => id));
    for (const [id, pin] of this.pins) {
      if (ids.has(id)) continue;
      pin.node.remove();
      this.pins.delete(id);
    }
    for (const { id, anchor } of desired) {
      if (!this.pins.has(id)) {
        const node = id === 'draft'
          ? element('span', 'pin pending-pin', '+')
          : button('pin', id, 'Open thread ' + id);
        if (id === 'draft') {
          node.setAttribute('role', 'img');
          node.setAttribute('aria-label', 'New comment location');
        } else {
          node.dataset.thread = id;
          node.addEventListener('click', () => this.onPin(id));
        }
        this.pins.set(id, { node });
      }
      const pin = this.pins.get(id);
      pin.anchor = anchor;
      pin.node.classList.toggle('selected', id === selected);
      const layer = anchor.kind === 'preview'
        ? this.cards.get(anchor.childId)?.pins
        : this.usesFrame(anchor) ? this.framePins : this.rootPins;
      if (layer && pin.node.parentNode !== layer) layer.append(pin.node);
      if (!layer) pin.node.remove();
    }
    const active = desired.filter(({ anchor }) => this.usesFrame(anchor)).slice(0, 5000)
      .map(({ id, anchor }) => ({ id, anchor: frameAnchor(anchor) }));
    const trackKey = JSON.stringify(active);
    if (this.frame && trackKey !== this.trackKey) {
      this.trackKey = trackKey;
      this.activeAnchors = active;
      const trackedIds = new Set(active.map(({ id }) => id));
      for (const id of this.markers.keys()) {
        if (!trackedIds.has(id)) this.markers.delete(id);
      }
      this.post({ type: 'canvas:track', revision: ++this.revision, anchors: active });
    }
    this.positionPins();
  }

  positionPins() {
    for (const [id, pin] of this.pins) {
      const marker = this.usesFrame(pin.anchor) ? this.markers.get(id) : null;
      const point = marker ? marker.point : pin.anchor.frames?.length ? null : pin.anchor;
      pin.node.hidden = !point;
      if (!point) continue;
      pin.node.classList.toggle('target-changed', !!marker?.stale);
      pin.node.title = marker?.stale ? 'Target changed' : '';
      if (point.kind === 'board' && ['title', 'description'].includes(point.surface)) {
        const target = this.cards.get(point.element)?.[point.surface].getBoundingClientRect();
        if (!target) {
          pin.node.hidden = true;
          continue;
        }
        const stage = this.rootPins.getBoundingClientRect();
        pin.node.style.left = target.left - stage.left + point.x * target.width + 'px';
        pin.node.style.top = target.top - stage.top + point.y * target.height + 'px';
        continue;
      }
      pin.node.style.left = point.x * 100 + '%';
      pin.node.style.top = point.y * 100 + '%';
    }
    this.onPosition();
  }

  marker(id) {
    const pin = this.pins.get(id)?.node;
    return pin?.isConnected && !pin.hidden ? pin : null;
  }

  stale(id) {
    return !!this.markers.get(id)?.stale;
  }

  clearLink() {
    this.linkRequest = null;
    this.highlight?.remove();
    this.highlight = null;
  }

  revealLink(target) {
    this.clearLink();
    if (!this.frame || !target) return;
    if (this.canvas && !target.element) return this.highlightLink(target.x, target.y);
    const request = this.linkRequest = ++this.request;
    const reveal = () => {
      if (this.linkRequest === request) this.post({ type: 'canvas:link', request, target });
    };
    if (this.frameLoaded) reveal();
    else this.frame.addEventListener('load', reveal, { once: true });
  }

  highlightLink(x, y, box) {
    this.canvas?.center(x, y, box);
    const marker = this.highlight = element('span', 'link-target');
    marker.setAttribute('aria-hidden', 'true');
    marker.style.left = x * 100 + '%';
    marker.style.top = y * 100 + '%';
    if (box) {
      marker.style.width = (box.right - box.left) * 100 + '%';
      marker.style.height = (box.bottom - box.top) * 100 + '%';
    } else marker.classList.add('point');
    this.frameShell.append(marker);
    marker.addEventListener('animationend', () => {
      if (this.highlight === marker) this.clearLink();
    }, { once: true });
  }

  reveal(id) {
    const pin = this.pins.get(id);
    if (pin && this.usesFrame(pin.anchor)) this.post({ type: 'canvas:reveal', id });
    const node = this.marker(id);
    if (!node) return;
    if (this.canvas) this.canvas.reveal(node);
    else node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

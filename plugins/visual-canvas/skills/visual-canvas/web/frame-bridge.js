function interceptSrcdoc(script) {
  const depth = Number(script.dataset.depth || 0);
  const levels = 8 - depth;
  let remaining = Number(script.dataset.budget);
  const prototype = HTMLIFrameElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'srcdoc');
  if (!descriptor?.configurable || !descriptor.set || !remaining || levels <= 0 || script.nonce) return;
  const source = script.textContent;
  Object.defineProperty(prototype, 'srcdoc', {
    ...descriptor,
    set(html) {
      if (remaining && typeof html === 'string' && !this.hasAttribute('csp') &&
          (!this.hasAttribute('sandbox') || this.sandbox.contains('allow-scripts')) && !html.includes(source)) {
        const share = Math.min(levels - 1, remaining - 1);
        remaining -= share + 1;
        html = `<!doctype html><script data-depth="${depth + 1}" data-budget="${share}">${source}</script>` + html;
      }
      descriptor.set.call(this, html);
    },
  });
}

interceptSrcdoc(document.currentScript);

const send = parent.postMessage.bind(parent);
const fixed = document.currentScript.hasAttribute('data-fixed-canvas');
if (!document.currentScript.hasAttribute('data-depth')) {
  let pan;
  let unscaled;
  let space = false;
  let button;
  let dragged = false;
  addEventListener('pointerdown', event => {
    if (!event.isTrusted || event.pointerType !== 'mouse') return;
    button = undefined;
    // A quick press can reach this frame before the host displays its Space overlay.
    if (event.button !== 1 && !(space && event.button === 0)) return;
    button = event.button;
    if (space) send('canvas:cancel', '*');
    event.preventDefault();
    event.stopImmediatePropagation();
    dragged = false;
    unscaled = undefined;
    const capture = fixed ? document.documentElement : event.target;
    capture.setPointerCapture(event.pointerId);
    pan = event;
  }, true);
  function movePan(event) {
    if (event.pointerId !== pan?.pointerId) return;
    if (event.type !== 'pointerup' && !(event.buttons & (button === 1 ? 4 : 1))) return endPan(event);
    if (fixed) {
      const dx = event.screenX - pan.screenX;
      const dy = event.screenY - pan.screenY;
      const localX = event.clientX - pan.clientX;
      const localY = event.clientY - pan.clientY;
      // Chrome can report screen coordinates as the moving frame origin plus unscaled local coordinates.
      // Compare the first movement before the frame itself has moved.
      if (!dx && !dy && !localX && !localY) return;
      unscaled ??= dx === localX && dy === localY;
      send({ type: 'canvas:pan', dx, dy, localX: unscaled ? localX : 0, localY: unscaled ? localY : 0 }, '*');
    } else {
      if (!dragged && Math.hypot(event.screenX - pan.screenX, event.screenY - pan.screenY) < 4) return;
      dragged = true;
      const dx = Math.round(pan.clientX) - Math.round(event.clientX);
      const dy = Math.round(pan.clientY) - Math.round(event.clientY);
      scrollAncestors(pan.target, dx, dy);
    }
    pan = event;
  }
  addEventListener('pointermove', movePan, true);
  function endPan(event) {
    if (fixed && event.type === 'pointerup') movePan(event);
    if (event.pointerId === pan?.pointerId) pan = null;
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(type, endPan, true);
  function suppressClick(event) {
    if (event.button !== button || !event.detail || (button === 1 && !fixed && !dragged)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  addEventListener('auxclick', suppressClick, true);
  addEventListener('click', suppressClick, true);

  addEventListener('keydown', (event) => {
    if (!event.isTrusted || event.code !== 'Space' || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.target.isContentEditable ||
        !event.target.matches(fixed ? 'body,html,canvas' : 'body,html,canvas,a[href]')) return;
    event.preventDefault();
    if (!event.repeat) {
      space = !fixed;
      send('canvas:space-down', '*');
    }
  });
  addEventListener('keyup', (event) => {
    if (event.code !== 'Space') return;
    space = false;
    if (button === 0) pan = null;
    send(event.shiftKey && !fixed ? 'canvas:space-back' : 'canvas:space-up', '*');
  });
  addEventListener('blur', () => {
    space = false;
    pan = null;
    send(fixed ? 'canvas:space-up' : 'canvas:cancel', '*');
  });
}

function clickedLink(event) {
  if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]:not([download])');
  if (!link) return;
  const target = link.getAttribute('target');
  if (!target || target.toLowerCase() === '_self') return viewerLink(link.getAttribute('href'));
}

onPointerClick(event => {
  if (!clickedLink(event)) send({ type: 'canvas:click' }, '*');
}, true);

addEventListener('click', event => {
  if (event.defaultPrevented) return;
  const url = clickedLink(event);
  if (!url) return;
  event.preventDefault();
  send({ type: 'canvas:navigate', href: url.href }, '*');
});

const imageVersions = new WeakMap();
const semanticSelector = [
  '[data-canvas-anchor]', 'a[href]', 'button', 'input', 'select', 'textarea', 'label',
  '[role="button"]', '[role="tab"]', '[role="slider"]', 'summary',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'dt', 'dd', 'td', 'th', 'figcaption', 'blockquote',
].join(',');

let tracked = { revision: 0, anchors: [] };
let previousLayout = '';
let scheduled = false;

function compactText(value, max = 240) {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

const fields = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

function elementQuote(element) {
  if (element.closest(fields)) return '';
  if (element.querySelector(fields) || (!element.matches(semanticSelector) && element.childElementCount)) {
    return compactText([...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.data).join(' '));
  }
  return compactText(element.innerText ?? element.textContent);
}

function accessibleLabel(node) {
  const ids = node.getAttribute('aria-labelledby')?.trim().split(/\s+/) ?? [];
  const labels = ids.map(id => node.ownerDocument.getElementById(id)).filter(node => node?.getClientRects().length);
  return compactText(labels.map(elementQuote).join(' ')) || compactText(node.getAttribute('aria-label'));
}

function containingRow(node) {
  const parent = node.parentElement;
  if (!parent) return null;
  const row = parent.closest('article, tr, li, [role="row"], [role="listitem"], [role="article"]');
  if (!row && parent.matches('div') && /^(inline-)?(flex|grid)$/.test(getComputedStyle(parent).display) &&
      (parent.previousElementSibling?.matches('div') || parent.nextElementSibling?.matches('div'))) {
    return parent;
  }
  return row;
}

function contextText(container, before) {
  if (container.closest(fields)) return '';
  const texts = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let context = '';
  for (let text = texts.nextNode(); text && context.length < 60; text = texts.nextNode()) {
    if (before && !(text.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
    const element = text.parentElement;
    if (!text.data.trim() || element.closest(fields + ', button, output, [role="button"], [hidden], [aria-hidden="true"], script, style')) continue;
    if (!element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue;
    context = compactText(context + ' ' + text.data, 60);
  }
  return context;
}

function groupLabel(child) {
  const group = accessibleLabel(child.parentElement);
  if (group) return group;
  const heading = 'h1,h2,h3,h4,h5,h6,[role="heading"],legend';
  for (let previous = child.previousElementSibling; previous; previous = previous.previousElementSibling) {
    const title = previous.matches('header') ? previous.querySelector(heading) : previous;
    if (title?.matches(heading)) {
      const text = contextText(title);
      if (text) return text;
    }
  }
  return '';
}

function surroundingLabel(node) {
  const row = containingRow(node);
  for (let child = node; child.parentElement; child = child.parentElement) {
    const group = groupLabel(child);
    if (group) return group;
    if (child.parentElement === row) {
      const label = contextText(row, node);
      if (!label) continue;
      if (!row.parentElement?.matches('section, fieldset, [role="group"], [role="region"]')) return label;
      const section = groupLabel(row);
      if (!section || label.startsWith(section)) return label;
      // Keep room for the row within the 60-character context limit.
      return compactText(section, Math.max(28, 57 - label.length)) + ' › ' + label;
    }
  }
  return '';
}

function targetLabels(node, quote) {
  const name = accessibleLabel(node) || compactText(node.getAttribute('alt')) || quote || node.id || node.localName;
  const context = surroundingLabel(node);
  if (!context || name.startsWith(context)) return { label: compactText(name, 160) };
  return { label: compactText(compactText(context, 60) + ' › ' + name, 160), plainName: compactText(name, 160) };
}

function selectorFor(element) {
  const segments = [];
  for (let node = element; node; node = node.parentElement) {
    const tag = CSS.escape(node.localName);
    let unique = null;
    if (node.id) {
      const id = '#' + CSS.escape(node.id);
      if (document.querySelectorAll(id).length === 1) unique = id;
    }
    if (!unique && node.hasAttribute('data-canvas-anchor')) {
      const attribute = '[data-canvas-anchor="' + CSS.escape(node.getAttribute('data-canvas-anchor')) + '"]';
      if (document.querySelectorAll(attribute).length === 1) unique = attribute;
    }
    if (!unique && node.localName === 'iframe') {
      for (const name of ['title', 'aria-label']) {
        const value = node.getAttribute(name);
        if (!value?.trim()) continue;
        const selector = 'iframe[' + name + '="' + CSS.escape(value) + '"]';
        if (document.querySelectorAll(selector).length === 1) {
          unique = selector;
          break;
        }
      }
    }
    if (unique) {
      segments.unshift(unique);
      break;
    }
    let index = 1;
    for (let previous = node.previousElementSibling; previous; previous = previous.previousElementSibling) {
      if (previous.localName === node.localName) index++;
    }
    segments.unshift(tag + ':nth-of-type(' + index + ')');
  }
  return segments.join(' > ');
}

function imageVersion(element) {
  const source = element.currentSrc || element.src;
  const cached = imageVersions.get(element);
  if (cached?.source === source) return cached.id;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index++) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 16777619);
  }
  const id = source.length + '-' + (hash >>> 0).toString(16);
  imageVersions.set(element, { source, id });
  return id;
}

// Client rectangles preserve scale but lose its direction. A second reflection
// on an ancestor cancels the first. Skew and rotation need more than a rectangle.
function orientation(element) {
  let flipX = false;
  let flipY = false;
  for (let node = element; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if ((style.rotate && style.rotate !== 'none') || style.perspective !== 'none' ||
        (style.offsetPath && style.offsetPath !== 'none')) return null;
    if (style.transform !== 'none') {
      const matrix = new DOMMatrixReadOnly(style.transform);
      if (!matrix.is2D || matrix.b || matrix.c) return null;
      if (matrix.a < 0) flipX = !flipX;
      if (matrix.d < 0) flipY = !flipY;
    }
    if (style.scale && style.scale !== 'none') {
      const [x, y = x] = style.scale.split(' ').map(Number);
      if (x < 0) flipX = !flipX;
      if (y < 0) flipY = !flipY;
    }
  }
  return { flipX, flipY };
}

function contentBox(element) {
  const bounds = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const px = (name) => Number.parseFloat(style[name]) || 0;
  const left = px('borderLeftWidth') + px('paddingLeft');
  const right = px('borderRightWidth') + px('paddingRight');
  const top = px('borderTopWidth') + px('paddingTop');
  const bottom = px('borderBottomWidth') + px('paddingBottom');
  const borderBox = style.boxSizing === 'border-box';
  const width = px('width') - (borderBox ? left + right : 0);
  const height = px('height') - (borderBox ? top + bottom : 0);
  if (width <= 0 || height <= 0 || !bounds.width || !bounds.height) return null;
  const sx = bounds.width / (width + left + right);
  const sy = bounds.height / (height + top + bottom);
  const axes = orientation(element);
  if (!axes) return null;
  const box = {
    ...axes,
    left: bounds.left + (axes.flipX ? right : left) * sx,
    top: bounds.top + (axes.flipY ? bottom : top) * sy,
    width: width * sx, height: height * sy,
  };
  return { box, style, width, height, sx, sy };
}

function imageGeometry(image) {
  if (!image.naturalWidth || !image.naturalHeight) return null;
  const geometry = contentBox(image);
  if (!geometry) return null;
  const { box, style, width, height, sx, sy } = geometry;
  const natural = { width: image.naturalWidth, height: image.naturalHeight };
  const painted = imagePlacement(natural, { left: 0, top: 0, width, height }, style.objectFit, style.objectPosition);
  return {
    natural,
    box,
    painted: {
      left: box.left + (box.flipX ? width - painted.left - painted.width : painted.left) * sx,
      top: box.top + (box.flipY ? height - painted.top - painted.height : painted.top) * sy,
      width: painted.width * sx,
      height: painted.height * sy,
    },
  };
}

// Reflection is its own inverse. Use the same mapping for the captured source
// pixel and for the displayed marker when the image changes orientation.
function reflectPixel({ pixelX, pixelY }, { box, natural }) {
  return {
    pixelX: box.flipX ? natural.width - 1 - pixelX : pixelX,
    pixelY: box.flipY ? natural.height - 1 - pixelY : pixelY,
  };
}

function framePoint({ x, y }, box) {
  return { x: box.flipX ? 1 - x : x, y: box.flipY ? 1 - y : y };
}

function markedCrop(image, pixelX, pixelY, overview = false) {
  if (!/^data:image\//i.test(image.currentSrc || image.src)) return undefined;
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  if (overview && longest <= 80) return undefined;
  const size = overview ? longest : 80;
  const scale = overview ? Math.min(1, 320 / longest) : 1;
  const width = Math.min(size, image.naturalWidth);
  const height = Math.min(size, image.naturalHeight);
  const x = Math.max(0, Math.min(image.naturalWidth - width, pixelX - Math.floor(width / 2)));
  const y = Math.max(0, Math.min(image.naturalHeight - height, pixelY - Math.floor(height / 2)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  try {
    context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
    context.beginPath();
    context.arc((pixelX - x + 0.5) * canvas.width / width, (pixelY - y + 0.5) * canvas.height / height, 5, 0, 2 * Math.PI);
    context.lineWidth = 4;
    context.strokeStyle = '#fff';
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = '#5645d4';
    context.stroke();
    const crop = canvas.toDataURL('image/png');
    return crop.length <= (overview ? 589824 : 65536) ? crop : undefined;
  } catch {
    return undefined;
  }
}

function viewport() {
  return { left: 0, top: 0, width: innerWidth, height: innerHeight };
}

function documentBounds() {
  const root = document.scrollingElement ?? document.documentElement;
  return { left: -scrollX, top: -scrollY, width: root.scrollWidth, height: root.scrollHeight };
}

function targetAt(picked, x, y, preview) {
  if (!picked || picked === document.documentElement || picked === document.body) return null;
  const image = picked.localName === 'img' ? picked : null;
  const node = image ?? picked.closest(semanticSelector) ?? picked;
  const element = selectorFor(node);
  const rect = node.getBoundingClientRect();
  const relative = fractionsAt(x, y, rect);
  if (!relative || element.length > 512) return null;
  if (preview) return rect;
  const quote = elementQuote(node);
  const { label } = targetLabels(node, quote);
  const target = { kind: 'html', element, quote, label, elementX: relative.x, elementY: relative.y };
  const geometry = image && imageGeometry(image);
  if (!geometry) return target;
  const displayed = intrinsicPoint(x, y, geometry.box, geometry.painted, geometry.natural);
  if (!displayed) return target;
  const pixel = reflectPixel(displayed, geometry);
  return {
    ...target, kind: 'image', ...pixel,
    imageWidth: geometry.natural.width, imageHeight: geometry.natural.height, imageId: imageVersion(image),
    crop: markedCrop(image, pixel.pixelX, pixel.pixelY),
    overview: markedCrop(image, pixel.pixelX, pixel.pixelY, true),
  };
}

function targetElement(anchor) {
  let element;
  if (anchor.element) {
    try {
      const selector = anchor.element;
      if (anchor.kind === 'html') {
        const matches = document.querySelectorAll(selector);
        return matches.length === 1 ? matches[0] : null;
      }
      element = document.getElementById(selector) ?? document.querySelector(selector);
    } catch {
      element = null;
    }
  }
  const quote = compactText(anchor.quote);
  if (element && (!quote || elementQuote(element).includes(quote) || (element.textContent ?? '').replace(/\s+/g, ' ').includes(quote))) {
    return element;
  }
  if (!quote || anchor.kind !== 'import') return null;
  const matches = [...document.querySelectorAll(semanticSelector)].filter((node) => {
    return compactText(node.textContent, 3000).includes(quote);
  });
  return matches.length === 1 ? matches[0] : null;
}

function measure(anchor, node) {
  if (node) {
    if (anchor.kind === 'image') {
      const geometry = node.localName === 'img' && imageGeometry(node);
      if (!geometry) return { stale: false, location: null };
      if (geometry.natural.width !== anchor.imageWidth || geometry.natural.height !== anchor.imageHeight ||
          (anchor.imageId && imageVersion(node) !== anchor.imageId)) return { stale: true, location: null };
      const { painted, natural, box } = geometry;
      const { pixelX, pixelY } = reflectPixel(anchor, geometry);
      const x = painted.left + painted.width * (pixelX + 0.5) / natural.width;
      const y = painted.top + painted.height * (pixelY + 0.5) / natural.height;
      return { stale: false, location: pointInRect(x, y, box) ? { x, y } : null };
    }
    const rect = node.getBoundingClientRect();
    const quote = anchor.kind === 'html' ? elementQuote(node) : undefined;
    const stale = anchor.kind === 'html' && anchor.quote !== undefined && quote !== anchor.quote;
    if (!rect.width || !rect.height) return { stale, location: null };
    const { label, plainName } = anchor.kind === 'html' && node.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })
      ? targetLabels(node, quote) : {};
    // A positional match can explain the conflict, but only an exact ID survives a caption edit.
    const exactId = node.id && anchor.element === '#' + CSS.escape(node.id);
    if (stale && !exactId) {
      return { stale, label, location: null };
    }
    return {
      stale,
      label,
      plainName: exactId && anchor.quote && !stale ? plainName : undefined,
      location: {
        x: rect.left + rect.width * (anchor.elementX ?? (anchor.kind === 'import' ? anchor.x : 0.5)),
        y: rect.top + rect.height * (anchor.elementY ?? (anchor.kind === 'import' ? anchor.y : 0.5)),
      },
    };
  }
  if (anchor.element || anchor.quote) return { stale: true, location: null };
  const bounds = anchor.documentX === undefined ? viewport() : documentBounds();
  return {
    stale: false,
    location: {
      x: bounds.left + bounds.width * (anchor.documentX ?? anchor.x),
      y: bounds.top + bounds.height * (anchor.documentY ?? anchor.y),
    },
  };
}

function clippedOffset(point, start, length, overflow) {
  if (overflow === 'visible' || (point >= start && point < start + length)) return 0;
  return point - start - length / 2;
}

function locationFor({ id, anchor }, reveal = false) {
  const nested = anchor.frames?.length;
  const node = nested ? childFrame(anchor) : targetElement(anchor);
  function position() {
    if (!nested) return measure(anchor, node);
    const marker = node && children.get(node.contentWindow)?.markers.get(id);
    const box = node && contentBox(node)?.box;
    const point = marker?.point && box && framePoint(marker.point, box);
    return {
      stale: marker?.stale ?? true,
      plainName: marker?.plainName,
      label: box && node.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ? marker?.label : undefined,
      location: point
        ? { x: box.left + point.x * box.width, y: box.top + point.y * box.height }
        : null,
    };
  }
  let result = position();
  if (reveal && node && !(result.stale && !result.location)) {
    node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    result = position();
  }
  if (!result.location || !node) return result;
  for (let parent = node.parentElement; parent && parent !== document.scrollingElement; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const { location } = result;
    const rect = parent.getBoundingClientRect();
    const sx = rect.width / parent.offsetWidth || 1;
    const sy = rect.height / parent.offsetHeight || 1;
    const left = clippedOffset((location.x - rect.left) / sx, parent.clientLeft, parent.clientWidth, style.overflowX);
    const top = clippedOffset((location.y - rect.top) / sy, parent.clientTop, parent.clientHeight, style.overflowY);
    if (!left && !top) continue;
    if (!reveal) return { ...result, location: null };
    parent.scrollBy({ left, top, behavior: 'instant' });
    result = position();
    if (!result.location) break;
  }
  return result;
}

function markersFor(anchors) {
  const windowBounds = viewport();
  return anchors.map(item => {
    const { stale, label, plainName, location } = locationFor(item);
    const point = location && pointInRect(location.x, location.y, windowBounds)
      ? fractionsAt(location.x, location.y, windowBounds)
      : null;
    return { id: item.id, point, stale, label, plainName };
  });
}

function sendLayout() {
  scheduled = false;
  const layout = {
    type: 'canvas:layout',
    revision: tracked.revision,
    scroll: { x: Math.max(0, scrollX), y: Math.max(0, scrollY) },
    markers: markersFor(tracked.anchors),
  };
  const serialized = JSON.stringify(layout);
  if (serialized === previousLayout) return;
  previousLayout = serialized;
  send(layout, '*');
}

function scheduleLayout() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(sendLayout);
}

const sizeObserver = new ResizeObserver(scheduleLayout);

const children = new Map();
let pendingHit;

function childFrame(anchor) {
  try {
    const frames = document.querySelectorAll(anchor.frames[0]);
    if (frames.length === 1 && frames[0].matches('iframe[srcdoc]')) return frames[0];
  } catch {
    return null;
  }
}

function track(message) {
  tracked = message;
  previousLayout = '';
  children.clear();
  sizeObserver.disconnect();
  sizeObserver.observe(document.documentElement);
  if (document.body) sizeObserver.observe(document.body);
  for (const { id, anchor } of tracked.anchors) {
    if (!anchor.frames?.length) {
      const element = targetElement(anchor);
      if (element) sizeObserver.observe(element);
      continue;
    }
    const frame = childFrame(anchor);
    if (!frame?.contentWindow) continue;
    sizeObserver.observe(frame);
    const child = frame.contentWindow;
    if (!children.has(child)) children.set(child, { anchors: [], markers: new Map() });
    children.get(child).anchors.push({ id, anchor: { ...anchor, frames: anchor.frames.slice(1) } });
  }
  for (const [child, { anchors }] of children) {
    child.postMessage({ type: 'canvas:track', revision: tracked.revision, anchors }, '*');
  }
  scheduleLayout();
}

function scrollAncestors(start, dx, dy) {
  for (let node = start; node && node !== document.scrollingElement; node = node.parentElement) {
    const style = getComputedStyle(node);
    const left = dx && /^(auto|scroll)$/.test(style.overflowX) ? dx : 0;
    const top = dy && /^(auto|scroll)$/.test(style.overflowY) ? dy : 0;
    if (!left && !top) continue;
    const beforeX = node.scrollLeft;
    const beforeY = node.scrollTop;
    node.scrollBy({ left, top, behavior: 'instant' });
    if (node.scrollLeft !== beforeX || node.scrollTop !== beforeY) return true;
  }
  const beforeX = scrollX;
  const beforeY = scrollY;
  scrollBy({ left: dx, top: dy, behavior: 'instant' });
  return scrollX !== beforeX || scrollY !== beforeY;
}

const pendingScrolls = new Map();
let scrollId = 0;

function scrollAt({ x, y, dx, dy, request, depth = 0 }) {
  const picked = document.elementFromPoint(x, y);
  function finish(moved) {
    const handled = moved || scrollAncestors(picked, dx, dy);
    if (request !== undefined) send({ type: 'canvas:scrolled', request, handled }, '*');
  }
  const geometry = picked?.matches('iframe[srcdoc]') && contentBox(picked);
  if (!geometry || !picked.contentWindow || !pointInRect(x, y, geometry.box)) return finish(false);
  const { box, width, height } = geometry;
  const point = framePoint(fractionsAt(x, y, box), box);
  const child = picked.contentWindow;
  const id = ++scrollId;
  const timer = setTimeout(() => {
    pendingScrolls.delete(id);
    finish(false);
  }, 500 - depth * 50);
  pendingScrolls.set(id, { child, timer, finish });
  child.postMessage({
    type: 'canvas:scroll', request: id, depth: depth + 1,
    x: point.x * width, y: point.y * height, dx, dy,
  }, '*');
}

let hover;
let hoverFrame;

// CSS transforms can change the hit target without a resize or DOM mutation.
function followHover() {
  locate(hover.message);
  hoverFrame = requestAnimationFrame(followHover);
}

function outlineBox(rect) {
  return rect && {
    left: clampUnit(rect.left / innerWidth), top: clampUnit(rect.top / innerHeight),
    right: clampUnit(rect.right / innerWidth), bottom: clampUnit(rect.bottom / innerHeight),
  };
}

function sendOutline(rect) {
  const box = outlineBox(rect);
  const key = JSON.stringify(box);
  if (hover.outline === key) return;
  hover.outline = key;
  send({ type: 'canvas:outline', request: hover.message.request, box }, '*');
}

function stopHover() {
  hover?.child?.postMessage({ type: 'canvas:stop-hover' }, '*');
  cancelAnimationFrame(hoverFrame);
  hover = null;
}

function clearOutline() {
  if (!hover) return;
  send({ type: 'canvas:outline', request: hover.message.request, box: null, stopped: true }, '*');
  stopHover();
}

addEventListener('scroll', clearOutline, true);
addEventListener('resize', clearOutline);

function clippedView(node, view) {
  const clip = { ...view };
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (node.nodeType === Node.TEXT_NODE && (style.clipPath !== 'none' || style.clip !== 'auto')) return;
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const rect = parent.getBoundingClientRect();
    if (style.overflowX !== 'visible') {
      clip.left = Math.max(clip.left, rect.left);
      clip.right = Math.min(clip.right, rect.right);
    }
    if (style.overflowY !== 'visible') {
      clip.top = Math.max(clip.top, rect.top);
      clip.bottom = Math.min(clip.bottom, rect.bottom);
    }
  }
  return clip;
}

function wordIsVisible(rect, clip, parent, interactive) {
  if (!rect.width || !rect.height) return false;
  if (rect.left < clip.left || rect.right > clip.right || rect.top < clip.top || rect.bottom > clip.bottom) return false;
  if (!interactive) return true;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return parent.contains(hit);
}

function visibleLabel(node, view) {
  const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const values = fields + ', output, [role="combobox"], [role="listbox"], [role="searchbox"], [role="spinbutton"]';
  let label = '';
  let space = false;
  let previous;
  for (let text = texts.nextNode(); text && label.length < 80; text = texts.nextNode()) {
    const parent = text.parentElement;
    if (parent.closest(values + ', [inert], [hidden], [aria-hidden="true"], script, style')) continue;
    if (!parent.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue;
    const clip = clippedView(text, view);
    if (!clip) continue;
    const interactive = getComputedStyle(parent).pointerEvents !== 'none';
    for (const match of text.data.matchAll(/\s+|\S+/g)) {
      if (!match[0].trim()) {
        space = true;
        continue;
      }
      range.setStart(text, match.index);
      range.setEnd(text, match.index + match[0].length);
      const rect = range.getBoundingClientRect();
      if (!wordIsVisible(rect, clip, parent, interactive)) continue;
      if (previous && (space || rect.top >= previous.bottom || rect.bottom <= previous.top)) label += ' ';
      label += match[0];
      previous = rect;
      space = false;
      if (label.length >= 80) break;
    }
  }
  return contextLabel(label);
}

function activeState(node) {
  if (node.ariaSelected === 'true') return 'selected';
  if (node.ariaPressed === 'true') return 'pressed';
  if (node.ariaExpanded === 'true' || node.matches('details[open] > summary')) return 'expanded';
  if (node.ariaCurrent && node.ariaCurrent !== 'false') return 'current';
}

function visibleContext(x, y, view) {
  function labels(selector, controls = false) {
    const candidates = [];
    for (const node of document.querySelectorAll(selector)) {
      const rect = node.getBoundingClientRect();
      if (rect.right <= view.left || rect.left >= view.right || rect.bottom <= view.top || rect.top >= view.bottom) continue;
      const dialog = node.closest('dialog, [role="dialog"], [role="alertdialog"]');
      const state = controls && activeState(node);
      const priority = (dialog ? 2 : 0) + (state ? 1 : 0);
      const distance = Math.hypot(Math.max(0, rect.left - x, x - rect.right), Math.max(0, rect.top - y, y - rect.bottom));
      candidates.push({ node, priority, distance, state });
    }
    candidates.sort((a, b) => b.priority - a.priority || a.distance - b.distance);
    const result = new Set();
    for (const { node, state } of candidates) {
      const label = visibleLabel(node, view);
      if (!label) continue;
      const suffix = state ? ' (' + state + ')' : '';
      result.add(label.slice(0, 80 - suffix.length).trimEnd() + suffix);
      if (result.size === 4) break;
    }
    return [...result];
  }
  const headings = labels('h1,h2,h3,h4,h5,h6,[role="heading"],legend');
  const controls = labels('button, a[href], summary, [role="button"], [role="tab"], [role="link"]', true);
  if (headings.length || controls.length) return { headings, controls };
}

function locate(message) {
  const x = Math.min(innerWidth - 0.001, Math.max(0, message.x * innerWidth));
  const y = Math.min(innerHeight - 0.001, Math.max(0, message.y * innerHeight));
  const picked = document.elementFromPoint(x, y);
  const request = message.request;
  const box = picked?.matches('iframe[srcdoc]') && contentBox(picked)?.box;
  const selector = box && selectorFor(picked);
  const nested = box && selector.length <= 512 && pointInRect(x, y, box);
  if (message.type === 'canvas:hover') {
    const child = nested ? picked.contentWindow : null;
    if (hover?.child && hover.child !== child) hover.child.postMessage({ type: 'canvas:stop-hover' }, '*');
    if (!hover) hoverFrame = requestAnimationFrame(followHover);
    if (hover?.message !== message || hover.child !== child) hover = { message, child };
    if (!child) return sendOutline(targetAt(picked, x, y, true));
    if (hover.box && box.left === hover.box.left && box.top === hover.box.top &&
        box.width === hover.box.width && box.height === hover.box.height &&
        box.flipX === hover.box.flipX && box.flipY === hover.box.flipY) return;
    hover.box = box;
    child.postMessage({ type: 'canvas:hover', request, ...framePoint(fractionsAt(x, y, box), box) }, '*');
    return;
  }
  const point = fractionsAt(x, y, documentBounds());
  const { clip } = message;
  const view = {
    left: clip.left * innerWidth, right: clip.right * innerWidth,
    top: clip.top * innerHeight, bottom: clip.bottom * innerHeight,
  };
  const context = visibleContext(x, y, view);
  const reply = (target, childContext) => send({ type: 'canvas:hit', request, point, target, context: childContext ?? context }, '*');
  clearTimeout(pendingHit?.timer);
  pendingHit = null;
  if (nested) {
    const child = picked.contentWindow;
    const timer = setTimeout(() => {
      pendingHit = null;
      reply(null);
    }, 750);
    pendingHit = { child, request, selector, reply, timer };
    child.postMessage({
      type: 'canvas:locate', request, ...framePoint(fractionsAt(x, y, box), box),
      clip: frameClip(box, clippedView(picked, view)),
    }, '*');
  } else {
    reply(targetAt(picked, x, y));
  }
}

function revealLink({ request, target }) {
  let box;
  let point;
  if (target.element) {
    const node = targetElement({ kind: 'html', element: '#' + CSS.escape(target.element) });
    if (node?.getClientRects().length) {
      const block = node.getBoundingClientRect().height > innerHeight ? 'start' : 'center';
      node.scrollIntoView({ block, inline: 'center', behavior: 'instant' });
      const rect = node.getBoundingClientRect();
      if (rect.width && rect.height) box = outlineBox(rect);
      else point = fractionsAt(rect.left + rect.width / 2, rect.top + rect.height / 2, viewport());
    }
  } else {
    const { width, height } = documentBounds();
    const root = document.scrollingElement ?? document.documentElement;
    const left = getComputedStyle(document.documentElement).direction === 'rtl' ? root.clientWidth - width : 0;
    const x = left + width * target.x;
    const y = height * target.y;
    scrollTo({ left: x - innerWidth / 2, top: y - innerHeight / 2, behavior: 'instant' });
    point = fractionsAt(x - scrollX, y - scrollY, viewport());
  }
  sendLayout();
  send({ type: 'canvas:linked', request, box, point }, '*');
}

function reveal(item) {
  const { location } = locationFor(item, true);
  if (location) {
    scrollBy({ left: location.x - innerWidth / 2, top: location.y - innerHeight / 2, behavior: 'instant' });
  }
  sendLayout();
  send({ type: 'canvas:revealed', revision: tracked.revision, id: item.id }, '*');
}

function receiveChild({ source, origin, data }) {
  if (origin !== 'null') return;
  if (data.type === 'canvas:click' && document.activeElement?.contentWindow === source) {
    return send({ type: 'canvas:click' }, '*');
  }
  if (data.type === 'canvas:navigate' && document.activeElement?.contentWindow === source) {
    return send({ type: 'canvas:navigate', href: data.href }, '*');
  }
  if (data.type === 'canvas:outline' && hover && hover.child === source && hover.message.request === data.request) {
    if (data.stopped) return clearOutline();
    if (data.box === null) return sendOutline(null);
    if (!validOutline(data.box)) return clearOutline();
    const { left, top, width, height, flipX, flipY } = hover.box;
    sendOutline({
      left: left + width * (flipX ? 1 - data.box.right : data.box.left),
      right: left + width * (flipX ? 1 - data.box.left : data.box.right),
      top: top + height * (flipY ? 1 - data.box.bottom : data.box.top),
      bottom: top + height * (flipY ? 1 - data.box.top : data.box.bottom),
    });
    return;
  }
  if (data.type === 'canvas:scrolled') {
    const pending = pendingScrolls.get(data.request);
    if (!pending || pending.child !== source || typeof data.handled !== 'boolean') return;
    pendingScrolls.delete(data.request);
    clearTimeout(pending.timer);
    pending.finish(data.handled);
    return;
  }
  if (data.type === 'canvas:hit' && pendingHit && source === pendingHit.child) {
    const answer = validateHit(data);
    if (!answer || answer.request !== pendingHit.request) return;
    const { timer, selector, reply } = pendingHit;
    clearTimeout(timer);
    pendingHit = null;
    const target = answer.target;
    reply(target && { ...target, frames: [selector, ...(target.frames ?? [])] }, answer.context);
    return;
  }
  const child = children.get(source);
  if (!child || data.revision !== tracked.revision) return;
  if (data.type === 'canvas:layout') {
    const layout = validateLayout(data);
    if (!layout || layout.markers.length !== child.anchors.length ||
        !layout.markers.every((marker, index) => marker.id === child.anchors[index].id)) return;
    child.markers = new Map(layout.markers.map(marker => [marker.id, marker]));
    scheduleLayout();
  }
  if (data.type === 'canvas:revealed' && child.revealing && child.revealing === data.id) {
    child.revealing = null;
    reveal(tracked.anchors.find(item => item.id === data.id));
  }
}

addEventListener('message', (event) => {
  if (!event.data || typeof event.data !== 'object') return;
  if (event.source !== parent) return receiveChild(event);
  const message = event.data;
  if (message.type === 'canvas:page') scrollBy(0, message.direction * innerHeight * 0.875);
  if (message.type === 'canvas:stop-hover') stopHover();
  if (message.type === 'canvas:scroll') scrollAt(message);
  if (message.type === 'canvas:zoom') {
    const root = document.scrollingElement;
    const atRightEdge = root.scrollWidth - root.clientWidth - scrollX < 1;
    const atBottomEdge = root.scrollHeight - root.clientHeight - scrollY < 1;
    const left = atRightEdge ? Math.max(scrollX, message.x) : scrollX;
    const top = atBottomEdge ? Math.max(scrollY, message.y) : scrollY;
    scrollTo({ left: left + message.dx, top: top + message.dy, behavior: 'instant' });
    scheduleLayout();
  }
  if (message.type === 'canvas:locate' || message.type === 'canvas:hover') locate(message);
  if (message.type === 'canvas:track') track(message);
  if (message.type === 'canvas:link') revealLink(message);
  if (message.type === 'canvas:restore') {
    scrollTo({ left: message.x, top: message.y, behavior: 'instant' });
    scheduleLayout();
  }
  if (message.type === 'canvas:reveal') {
    const target = tracked.anchors.find((item) => item.id === message.id);
    if (!target) return;
    const child = target.anchor.frames?.length && childFrame(target.anchor)?.contentWindow;
    if (children.has(child)) {
      children.get(child).revealing = target.id;
      child.postMessage(message, '*');
    } else reveal(target);
  }
});

addEventListener('scroll', scheduleLayout, { capture: true, passive: true });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', scheduleLayout);
addEventListener('resize', scheduleLayout, { passive: true });
document.addEventListener('load', ({ target }) => {
  if (target.localName === 'iframe' && hover?.child && hover.child === target.contentWindow) locate({ ...hover.message });
  if (target.localName === 'iframe' && tracked.anchors.some(item => item.anchor.frames?.length)) track(tracked);
  else scheduleLayout();
}, true);
document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(scheduleLayout).observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, characterData: true,
  });
  scheduleLayout();
});

import { clampUnit, fractionsAt, imagePlacement, intrinsicPoint, pointInRect, positionOffsets } from './geometry.js';

const FRAME_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  'media-src data: blob:',
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

const FRAME_LIMIT = 256;

function instrumentFrames(html, bridge, budget, depth = 0, inheritedNonce = '') {
  if (depth >= 8 || !/<iframe[\s/]/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const frames = doc.querySelectorAll('iframe[srcdoc]');
  if (!frames.length) return html;
  for (const frame of frames) {
    if (!budget.remaining) break;
    let nonce = inheritedNonce;
    if (frame.hasAttribute('sandbox') && ![...frame.sandbox].some(token => token.toLowerCase() === 'allow-scripts')) {
      if (!('csp' in frame) || frame.hasAttribute('csp')) continue;
      nonce ||= btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
      frame.csp = `script-src 'nonce-${nonce}'`;
      frame.sandbox.add('allow-scripts');
    }
    const policy = nonce ? `<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'">` : '';
    budget.remaining--;
    const child = instrumentFrames(frame.srcdoc, bridge, budget, depth + 1, nonce);
    frame.srcdoc = '<!doctype html>' + policy + `<script nonce="${nonce}" data-depth="${depth + 1}" data-budget="${budget.key}">` + bridge + '</script>' + child;
  }
  return doc.documentElement.outerHTML;
}

export function sandboxDocument(html, bridge = '', type) {
  const leadingDoctype = html.match(/^\s*<!doctype html\s*>/i);
  const doctype = leadingDoctype ? leadingDoctype[0].trim() : '<!doctype html>';
  let content = leadingDoctype ? html.slice(leadingDoctype[0].length) : html;
  const scheme = type === 'document' ? '<meta name="color-scheme" content="light dark">' : '';
  const scrollPolicy = type === 'document' && bridge
    ? '<style>:where(html, body) { overscroll-behavior-x: contain }</style>'
    : '';
  const fixed = type === 'canvas' ? ' data-fixed-canvas' : '';
  const escaped = bridge.replace(/<\/script/gi, '<\\/script');
  const budget = { remaining: FRAME_LIMIT, key: crypto.getRandomValues(new Uint32Array(4)).join('-') };
  if (bridge) content = instrumentFrames(content, escaped, budget);
  const count = FRAME_LIMIT - budget.remaining;
  const share = Math.floor(budget.remaining / (count + 1));
  if (count) content = content.replaceAll(budget.key, String(share));
  const bootstrap = bridge
    ? `<script${fixed} data-budget="${budget.remaining - count * share}">` + escaped + '</script>'
    : '<style>* { scrollbar-width: none !important } ::-webkit-scrollbar { display: none !important }</style>';
  return doctype + '\n<meta http-equiv="Content-Security-Policy" content="' + FRAME_CSP + '">' +
    '<meta charset="utf-8"><meta name="referrer" content="no-referrer">' + scheme + scrollPolicy + bootstrap + '\n' + content;
}

// A browser can dispatch click even after a drag, including a drag back to its start.
export function onPointerClick(handle, capture = false) {
  let start;
  addEventListener('pointerdown', event => {
    start = event.isPrimary && event.button === 0 ? event : null;
  }, true);
  addEventListener('pointermove', event => {
    if (start && Math.hypot(event.screenX - start.screenX, event.screenY - start.screenY) >= 4) start = null;
  }, true);
  addEventListener('pointercancel', () => { start = null; }, true);
  addEventListener('click', event => {
    if (start && event.isTrusted && event.detail) handle(event);
    start = null;
  }, capture);
}

export function viewerLink(href) {
  if (typeof href !== 'string' || !href.trim() || href.trimStart().startsWith('#')) return;
  const base = new URL(document.baseURI);
  const url = URL.parse(href, base);
  if (!url || url.origin !== base.origin || url.pathname !== base.pathname || url.username || url.password) return;
  if (url.searchParams.has('page') || url.searchParams.has('thread')) return url;
}

export function bundledBridge(source) {
  const shared = [onPointerClick, viewerLink, clampUnit, fractionsAt, imagePlacement, intrinsicPoint, pointInRect, positionOffsets,
    record, keysAre, numberIn, integerIn, point, text, validTarget, validateHit, validateLayout, validOutline,
    frameClip, contextLabel, validContext];
  return ['(() => {', ...shared.map((fn) => fn.toString()), source, '})();'].join('\n');
}

export function frameClip(box, view) {
  const start = fractionsAt(view.left, view.top, box);
  const end = fractionsAt(view.right, view.bottom, box);
  return {
    left: box.flipX ? 1 - end.x : start.x, right: box.flipX ? 1 - start.x : end.x,
    top: box.flipY ? 1 - end.y : start.y, bottom: box.flipY ? 1 - start.y : end.y,
  };
}

export function contextLabel(value) {
  return value.replace(/\s+/g, ' ').trim().slice(0, 80).trimEnd();
}

function validContext(context) {
  const labels = values => Array.isArray(values) && values.length <= 4 &&
    Array.from(values).every(value => text(value, 80) && value && value === contextLabel(value));
  return keysAre(context, ['headings', 'controls']) && labels(context.headings) && labels(context.controls) &&
    context.headings.length + context.controls.length > 0;
}

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function keysAre(value, allowed) {
  return record(value) && Object.keys(value).every((key) => allowed.includes(key));
}

function numberIn(value, max) {
  return typeof value === 'number' && value >= 0 && value <= max;
}

function integerIn(value, max) {
  return Number.isInteger(value) && numberIn(value, max);
}

export function point(value) {
  return keysAre(value, ['x', 'y']) && numberIn(value.x, 1) && numberIn(value.y, 1);
}

function text(value, length) {
  return typeof value === 'string' && value.length <= length;
}

function validTarget(target) {
  const base = ['frames', 'kind', 'element', 'quote', 'label', 'elementX', 'elementY'];
  const image = ['imageWidth', 'imageHeight', 'pixelX', 'pixelY', 'imageId', 'crop', 'overview'];
  const isImage = target?.kind === 'image';
  if (!keysAre(target, isImage ? [...base, ...image] : base)) return false;
  if (!(isImage || target.kind === 'html') || !text(target.element, 512) || !target.element ||
      !text(target.label, 160) || !text(target.quote, 240) ||
      !numberIn(target.elementX, 1) || !numberIn(target.elementY, 1)) return false;
  const frames = target.frames;
  if (frames !== undefined && (!Array.isArray(frames) || !frames.length || frames.length > 8 ||
      !Array.from(frames).every(selector => text(selector, 512) && selector.trim()))) return false;
  if (!isImage) return true;
  return integerIn(target.imageWidth, 65535) && integerIn(target.imageHeight, 65535) &&
    integerIn(target.pixelX, target.imageWidth - 1) && integerIn(target.pixelY, target.imageHeight - 1) &&
    text(target.imageId, 160) && !!target.imageId &&
    (target.crop === undefined || (text(target.crop, 65536) && /^data:image\/png;base64,[a-z0-9+/]+={0,2}$/i.test(target.crop))) &&
    (target.overview === undefined || (text(target.overview, 589824) && /^data:image\/png;base64,[a-z0-9+/]+={0,2}$/i.test(target.overview)));
}

export function validateHit(data) {
  if (!keysAre(data, ['type', 'request', 'point', 'target', 'context']) || data.type !== 'canvas:hit' ||
      (data.context !== undefined && !validContext(data.context)) ||
      !integerIn(data.request, Number.MAX_SAFE_INTEGER) || !point(data.point)) return null;
  return data.target === null || validTarget(data.target) ? data : null;
}

export function validateLayout(data) {
  if (!keysAre(data, ['type', 'revision', 'scroll', 'markers']) || data.type !== 'canvas:layout' ||
      !integerIn(data.revision, Number.MAX_SAFE_INTEGER) ||
      !keysAre(data.scroll, ['x', 'y']) ||
      !numberIn(data.scroll.x, 1e8) || !numberIn(data.scroll.y, 1e8) ||
      !Array.isArray(data.markers) || data.markers.length > 5000) return null;
  const ids = new Set();
  for (const marker of data.markers) {
    if (!keysAre(marker, ['id', 'point', 'stale', 'label', 'plainName']) ||
        (marker.plainName !== undefined && !text(marker.plainName, 160)) ||
        (marker.label !== undefined && !text(marker.label, 160)) ||
        !text(marker.id, 32) || !/^(?:\d+|draft)$/.test(marker.id) || ids.has(marker.id) ||
        !(marker.point === null || point(marker.point)) || typeof marker.stale !== 'boolean') return null;
    ids.add(marker.id);
  }
  return data;
}

export function validOutline(box) {
  return keysAre(box, ['left', 'top', 'right', 'bottom']) &&
    numberIn(box.left, 1) && numberIn(box.top, 1) && numberIn(box.right, 1) && numberIn(box.bottom, 1) &&
    box.left < box.right && box.top < box.bottom;
}

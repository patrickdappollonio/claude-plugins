import { fitView, zoomView } from './geometry.js';
import { button, element, icon } from './dom.js';

function pointerCenter(points) {
  const [first, second] = points;
  if (!second) return { ...first, distance: 0 };
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    distance: Math.hypot(first.x - second.x, first.y - second.y),
  };
}

function zoomControls(viewport, zoom, label, reset) {
  const controls = element('div', 'canvas-tools');
  controls.setAttribute('aria-label', 'Canvas controls');
  const zoomOut = button('', '', 'Zoom out');
  zoomOut.append(icon('M5 12h14'));
  const level = element('input');
  level.inputMode = 'decimal';
  level.enterKeyHint = 'done';
  level.setAttribute('aria-label', 'Zoom level');
  const zoomIn = button('', '', 'Zoom in');
  zoomIn.append(icon('M5 12h14M12 5v14'));
  const fit = button('fit', label);
  controls.append(zoomOut, level, zoomIn, fit);

  controls.addEventListener('click', (event) => {
    if (event.detail > 0 && event.target.closest('button')) viewport.focus({ preventScroll: true });
  });
  let scale;
  let original;
  function showScale(next) {
    scale = next;
    if (original === undefined) level.value = Math.round(scale * 100) + '%';
  }

  level.addEventListener('focus', () => {
    original = level.value;
    level.select();
  });
  level.addEventListener('keydown', event => {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') level.value = original;
    level.blur();
  });
  level.addEventListener('blur', () => {
    const value = level.value.trim();
    const changed = value !== original;
    original = undefined;
    const match = /^(\d+(?:\.\d*)?|\.\d+)\s*%?$/.exec(value);
    const percent = Number(match?.[1]);
    if (changed && Number.isFinite(percent) && percent > 0) zoom(percent / 100);
    else showScale(scale);
  });
  zoomOut.addEventListener('click', () => zoom(scale / 1.2));
  zoomIn.addEventListener('click', () => zoom(scale * 1.2));
  fit.addEventListener('click', reset);
  return { controls, showScale };
}

export function localZoom(viewport, content, { onPosition, onZoom, onReset }) {
  let scale;
  const { controls, showScale } = zoomControls(viewport, zoom, 'Reset', () => {
    if (!onReset) return zoom(1);
    onReset();
    draw(1);
  });
  const move = button('move-zoom', '');
  move.append(icon('M5 4h14M12 20V8m-5 5 5-5 5 5'));
  function labelMove(atTop) {
    move.title = atTop ? 'Move zoom controls to bottom' : 'Move zoom controls to top';
    move.setAttribute('aria-label', move.title);
  }
  labelMove(false);
  move.addEventListener('click', () => labelMove(controls.classList.toggle('at-top')));
  controls.append(move);
  document.querySelector('.top .spacer').after(controls);

  // The header outlives the document or board that owns these controls.
  const observer = new MutationObserver(() => {
    if (viewport.contains(content)) return;
    controls.remove();
    observer.disconnect();
  });
  observer.observe(viewport, { childList: true });

  function zoom(requested) {
    const next = Math.max(0.5, Math.min(3, requested));
    if (next !== scale) onZoom(() => draw(next), next / scale);
    else showScale(scale);
  }

  function draw(next) {
    scale = next;
    content.style.setProperty('--zoom', scale);
    showScale(scale);
    onPosition();
  }

  draw(1);
}

export function canvasInputMode({ coarse, fine, interacting = fine }) {
  const touchNavigation = coarse && !interacting;
  let hint = 'Hold Space and drag';
  if (touchNavigation) hint = 'Touch to pan or pinch';
  else if (coarse && !fine) hint = 'Tap to interact';
  return { touchNavigation, hint };
}

export function fixedCanvas(viewport, surface, page, onPosition) {
  const controller = new AbortController();
  const { signal } = controller;
  const pointers = new Map();
  const coarse = matchMedia('(any-pointer: coarse)');
  const fine = matchMedia('(pointer: fine)');
  let interacting;
  let view;
  let gesture;
  let space = false;
  let panButton;
  let suppress = false;
  let fitted = true;

  const { controls, showScale } = zoomControls(viewport, zoom, 'Fit', fitCanvas);
  const interact = button('interact');
  const hint = element('span', 'canvas-hint');
  controls.append(interact, hint);
  viewport.append(controls);

  function draw() {
    surface.style.transform = 'translate(' + view.x + 'px, ' + view.y + 'px) scale(' + view.scale + ')';
    surface.style.setProperty('--zoom', view.scale);
    showScale(view.scale);
    onPosition();
  }

  function fitCanvas() {
    fitted = true;
    view = fitView(viewport.clientWidth, viewport.clientHeight, page.width, page.height);
    draw();
  }

  function zoom(scale) {
    fitted = false;
    const minScale = Math.min(0.05, fitView(viewport.clientWidth, viewport.clientHeight, page.width, page.height).scale);
    view = zoomView(view, scale, viewport.clientWidth / 2, viewport.clientHeight / 2, minScale);
    draw();
  }

  function showTouchControls() {
    const hasCoarsePointer = coarse.matches;
    const mode = canvasInputMode({ coarse: hasCoarsePointer, fine: fine.matches, interacting });
    const interactPressed = hasCoarsePointer && !mode.touchNavigation;
    interact.hidden = !hasCoarsePointer;
    interact.setAttribute('aria-pressed', String(interactPressed));
    interact.textContent = interactPressed ? 'Pan' : 'Interact';
    interact.setAttribute('aria-label', interactPressed ? 'Pan canvas' : 'Interact with canvas content');
    viewport.classList.toggle('touch-navigation', mode.touchNavigation);
    hint.textContent = mode.hint;
  }

  interact.addEventListener('click', () => {
    interacting = interact.getAttribute('aria-pressed') !== 'true';
    showTouchControls();
  }, { signal });
  coarse.addEventListener('change', showTouchControls, { signal });
  fine.addEventListener('change', showTouchControls, { signal });

  function setSpace(held) {
    space = held;
    viewport.classList.toggle('space', held);
  }

  function resetGesture() {
    setSpace(false);
    pointers.clear();
    gesture = null;
    viewport.classList.remove('dragging');
  }

  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input,textarea,select,[contenteditable]')) return;
    if (!event.target.closest('button,[role="button"]')) event.preventDefault();
    setSpace(true);
  }, { signal });
  document.addEventListener('keyup', (event) => {
    if (event.code === 'Space') setSpace(false);
  }, { signal });
  window.addEventListener('blur', resetGesture, { signal });

  function startGesture() {
    if (!pointers.size) {
      gesture = null;
      viewport.classList.remove('dragging');
      return;
    }
    const bounds = viewport.getBoundingClientRect();
    gesture = { ...pointerCenter([...pointers.values()]), view: { ...view }, left: bounds.left, top: bounds.top };
  }

  viewport.addEventListener('pointerdown', (event) => {
    if (!pointers.size) suppress = false;
    if (event.target.closest('.canvas-tools')) return;
    const mousePan = event.pointerType === 'mouse' && (event.button === 1 || (event.button === 0 && space));
    if (!mousePan && event.pointerType !== 'touch') return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (mousePan) {
      panButton = event.button === 1 ? 4 : 1;
      if (document.activeElement.matches('button,[role="button"]')) viewport.focus({ preventScroll: true });
      viewport.setPointerCapture(event.pointerId);
      event.preventDefault();
    }
    if (mousePan || pointers.size > 1) suppress = true;
    startGesture();
  }, { signal });

  viewport.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    if (event.pointerType === 'mouse' && !(event.buttons & panButton)) return endGesture(event);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const center = pointerCenter([...pointers.values()]);
    const dx = center.x - gesture.x;
    const dy = center.y - gesture.y;
    if (!suppress && Math.hypot(dx, dy) < 4) return;
    viewport.classList.add('dragging');
    suppress = true;
    fitted = false;
    const scale = gesture.distance ? gesture.view.scale * center.distance / gesture.distance : gesture.view.scale;
    const minScale = Math.min(0.05, fitView(viewport.clientWidth, viewport.clientHeight, page.width, page.height).scale);
    view = zoomView(gesture.view, scale, gesture.x - gesture.left, gesture.y - gesture.top, minScale);
    view.x += dx;
    view.y += dy;
    draw();
    event.preventDefault();
  }, { signal });

  function endGesture(event) {
    if (pointers.delete(event.pointerId)) startGesture();
  }

  viewport.addEventListener('pointerup', endGesture, { signal });
  viewport.addEventListener('pointercancel', endGesture, { signal });
  viewport.addEventListener('lostpointercapture', endGesture, { signal });
  viewport.addEventListener('touchmove', (event) => {
    if (suppress && pointers.size && event.cancelable) event.preventDefault();
  }, { passive: false, signal });

  const observer = new ResizeObserver(() => {
    if (fitted) fitCanvas();
    else onPosition();
  });
  observer.observe(viewport);
  showTouchControls();
  fitCanvas();

  return {
    setSpace,
    pan({ dx, dy, localX, localY }) {
      if (![dx, dy, localX, localY].every(Number.isFinite)) return;
      dx += localX * (view.scale - 1);
      dy += localY * (view.scale - 1);
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dx) > screen.width || Math.abs(dy) > screen.height) return;
      fitted = false;
      view.x += dx;
      view.y += dy;
      draw();
    },
    suppressClick(event) {
      if (!suppress || event.detail === 0 || event.target.closest('.canvas-tools')) return false;
      suppress = false;
      return true;
    },
    center(x, y, box) {
      fitted = false;
      const { clientWidth, clientHeight } = viewport;
      const scale = box ? fitView(clientWidth, clientHeight,
        (box.right - box.left) * page.width, (box.bottom - box.top) * page.height).scale : 1;
      view = {
        x: clientWidth / 2 - x * page.width * scale,
        y: clientHeight / 2 - y * page.height * scale,
        scale,
      };
      draw();
    },
    reveal(marker) {
      const bounds = viewport.getBoundingClientRect();
      const pin = marker.getBoundingClientRect();
      const x = pin.left + pin.width / 2;
      const y = pin.top + pin.height / 2;
      if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) return;
      fitted = false;
      view.x += bounds.left + bounds.width / 2 - x;
      view.y += bounds.top + bounds.height / 2 - y;
      draw();
    },
    dispose() {
      observer.disconnect();
      controller.abort();
      viewport.classList.remove('space', 'dragging', 'touch-navigation');
      controls.remove();
    },
  };
}

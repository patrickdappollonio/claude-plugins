export function boardPan(board, space, grid, onPosition) {
  const controller = new AbortController();
  const { signal } = controller;
  let drag;
  let suppress = false;

  function stop() {
    board.classList.remove('space', 'dragging');
    drag = null;
  }

  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input,textarea,select,[contenteditable]')) return;
    if (!event.target.closest('button,[role="button"]')) event.preventDefault();
    board.classList.add('space');
  }, { signal });
  document.addEventListener('keyup', (event) => {
    if (event.code !== 'Space') return;
    if (drag?.middle) board.classList.remove('space');
    else stop();
  }, { signal });
  window.addEventListener('blur', stop, { signal });

  function scrollArea() {
    return {
      maxX: board.scrollWidth - board.clientWidth,
      maxY: board.scrollHeight - board.clientHeight,
      left: parseFloat(space.style.paddingLeft) || 0,
      top: parseFloat(space.style.paddingTop) || 0,
      right: parseFloat(space.style.paddingRight) || 0,
      bottom: parseFloat(space.style.paddingBottom) || 0,
    };
  }

  function scrollTo(x, y, area) {
    space.style.paddingLeft = area.left + Math.max(0, -x) + 'px';
    space.style.paddingTop = area.top + Math.max(0, -y) + 'px';
    space.style.paddingRight = area.right + Math.max(0, x - area.maxX) + 'px';
    space.style.paddingBottom = area.bottom + Math.max(0, y - area.maxY) + 'px';
    board.scrollTo(x, y);
    onPosition();
  }

  board.addEventListener('scroll', onPosition, { signal });
  board.addEventListener('pointerdown', (event) => {
    suppress = false;
    if (event.target.closest('.canvas-tools')) return;
    const middle = event.button === 1;
    const spaceDrag = event.button === 0 && board.classList.contains('space');
    if (event.pointerType !== 'mouse' || !(middle || spaceDrag)) return;
    event.preventDefault();
    board.focus({ preventScroll: true });
    board.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId, middle,
      x: board.scrollLeft + event.clientX, y: board.scrollTop + event.clientY,
      ...scrollArea(),
    };
    suppress = true;
    board.classList.add('dragging');
  }, { signal });
  board.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const x = drag.x - event.clientX;
    const y = drag.y - event.clientY;
    // Measure from pointerdown so reversing direction also retracts the extra space.
    scrollTo(x, y, drag);
  }, { signal });
  board.addEventListener('pointercancel', (event) => {
    if (drag?.id === event.pointerId) stop();
  }, { signal });
  board.addEventListener('lostpointercapture', (event) => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    board.classList.remove('dragging');
  }, { signal });

  return {
    zoom(draw, ratio) {
      const bounds = board.getBoundingClientRect();
      const centerX = bounds.left + board.clientWidth / 2;
      const centerY = bounds.top + board.clientHeight / 2;
      const before = grid.getBoundingClientRect();
      draw();
      const after = grid.getBoundingClientRect();
      const dx = after.left + (centerX - before.left) * ratio - centerX;
      const dy = after.top + (centerY - before.top) * ratio - centerY;
      scrollTo(board.scrollLeft + dx, board.scrollTop + dy, scrollArea());
    },
    reset() {
      space.style.padding = '';
      board.scrollTo(0, 0);
    },
    suppressClick(event, placing) {
      if (event.detail === 0) return false;
      if (!suppress) return placing && (event.target === space || event.target === board);
      suppress = false;
      return true;
    },
    dispose() {
      controller.abort();
      stop();
    },
  };
}

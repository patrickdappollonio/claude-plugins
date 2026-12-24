export function boardPan(board, space, onPosition) {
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
      maxX: board.scrollWidth - board.clientWidth,
      maxY: board.scrollHeight - board.clientHeight,
      left: parseFloat(space.style.paddingLeft) || 0,
      top: parseFloat(space.style.paddingTop) || 0,
      right: parseFloat(space.style.paddingRight) || 0,
      bottom: parseFloat(space.style.paddingBottom) || 0,
    };
    suppress = true;
    board.classList.add('dragging');
  }, { signal });
  board.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const x = drag.x - event.clientX;
    const y = drag.y - event.clientY;
    // Measure from pointerdown so reversing direction also retracts the extra space.
    space.style.paddingLeft = drag.left + Math.max(0, -x) + 'px';
    space.style.paddingTop = drag.top + Math.max(0, -y) + 'px';
    space.style.paddingRight = drag.right + Math.max(0, x - drag.maxX) + 'px';
    space.style.paddingBottom = drag.bottom + Math.max(0, y - drag.maxY) + 'px';
    board.scrollTo(x, y);
    onPosition();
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

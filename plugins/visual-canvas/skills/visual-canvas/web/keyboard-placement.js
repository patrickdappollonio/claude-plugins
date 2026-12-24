const directions = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

export function keyboardPlacement(main, surface, place) {
  const cursor = document.getElementById('keyboardCursor');
  const help = document.getElementById('keyboardHint');
  let x, y;

  function stop() {
    if (help.hidden) return;
    cursor.setAttribute('hidden', '');
    help.hidden = true;
    main.removeAttribute('aria-describedby');
    surface.clearOutline();
  }

  function scroll(dx, dy) {
    if (surface.canvas) {
      surface.canvas.pan({ dx: -dx, dy: -dy, localX: 0, localY: 0 });
    } else if (surface.frame) {
      // Use the same frame-local coordinates and nested scroll handling as the wheel.
      const rect = surface.frame.getBoundingClientRect();
      const scale = rect.width / surface.frame.offsetWidth;
      surface.post({
        type: 'canvas:scroll', x: (x - rect.left) / scale, y: (y - rect.top) / scale,
        dx: dx / scale, dy: dy / scale,
      });
    } else {
      main.scrollBy(dx, dy);
    }
  }

  function draw() {
    if (help.hidden) return;
    const { left, top } = main.getBoundingClientRect();
    x = Math.max(0, Math.min(x, main.clientWidth - 1));
    y = Math.max(0, Math.min(y, main.clientHeight - 1));
    cursor.style.left = left + x + 'px';
    cursor.style.top = top + y + 'px';
    help.classList.toggle('below', y < main.clientHeight / 3);
    help.querySelector('output').textContent = `X ${x}, Y ${y}`;
    const target = document.elementFromPoint(left + x, top + y);
    if (target) surface.previewTarget({ target, clientX: left + x, clientY: top + y });
  }

  function start() {
    x = Math.floor(main.clientWidth / 2);
    y = Math.floor(main.clientHeight / 2);
    cursor.removeAttribute('hidden');
    help.hidden = false;
    main.setAttribute('aria-describedby', help.id);
    main.focus({ preventScroll: true });
    draw();
  }

  main.addEventListener('keydown', event => {
    if (help.hidden || event.target !== main || event.isComposing || event.altKey || event.metaKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        const { left, top } = main.getBoundingClientRect();
        place(left + x, top + y);
      }
      return;
    }
    if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      const amount = event.key === 'PageDown' ? .8 : -.8;
      scroll(event.shiftKey ? amount * main.clientWidth : 0, event.shiftKey ? 0 : amount * main.clientHeight);
    } else if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      const [dx, dy] = directions[event.key];
      const step = event.ctrlKey ? 1 : event.shiftKey ? 48 : 8;
      const nextX = x + dx * step;
      const nextY = y + dy * step;
      x = Math.max(0, Math.min(nextX, main.clientWidth - 1));
      y = Math.max(0, Math.min(nextY, main.clientHeight - 1));
      if (nextX !== x || nextY !== y) scroll(nextX - x, nextY - y);
    } else return;
    draw();
  });
  main.addEventListener('scroll', draw, { passive: true });
  main.addEventListener('blur', stop);
  main.addEventListener('pointerdown', stop);
  main.addEventListener('pointermove', event => {
    if (event.movementX || event.movementY) stop();
  }, true);
  window.addEventListener('resize', draw);
  return { start, stop };
}

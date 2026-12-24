export function clampUnit(value) {
  return Math.max(0, Math.min(1, value));
}

export function fractionsAt(x, y, rect) {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { x: clampUnit((x - rect.left) / rect.width), y: clampUnit((y - rect.top) / rect.height) };
}

export function fitView(viewWidth, viewHeight, surfaceWidth, surfaceHeight) {
  const scale = Math.min(1, Math.max(1, viewWidth - 40) / surfaceWidth, Math.max(1, viewHeight - 40) / surfaceHeight);
  return {
    x: (viewWidth - surfaceWidth * scale) / 2,
    y: (viewHeight - surfaceHeight * scale) / 2,
    scale,
  };
}

export function zoomView(view, requestedScale, x, y, minScale = 0.05) {
  const scale = Math.max(minScale, Math.min(4, requestedScale));
  const ratio = scale / view.scale;
  return { x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio, scale };
}

export function positionOffsets(position, freeWidth, freeHeight) {
  const tokens = position.toLowerCase().match(/calc\([^)]*\)|\S+/g) ?? [];
  const horizontal = new Set(['left', 'right']);
  const vertical = new Set(['top', 'bottom']);
  const keyword = (token) => horizontal.has(token) || vertical.has(token) || token === 'center';
  const length = (token, free) => {
    const parts = token.match(/[+-]?\s*(?:\d+(?:\.\d*)?|\.\d+)(?:%|px)/g);
    if (!parts) return 0;
    return parts.reduce((offset, term) => {
      const value = Number.parseFloat(term.replace(/\s/g, ''));
      return offset + (term.endsWith('%') ? value * free / 100 : value);
    }, 0);
  };
  const axes = [undefined, undefined];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (horizontal.has(token) || vertical.has(token)) {
      const axis = horizontal.has(token) ? 0 : 1;
      const offset = tokens.length > 2 && tokens[i + 1] && !keyword(tokens[i + 1]) ? tokens[++i] : null;
      axes[axis] = { token, offset };
      continue;
    }
    let axis = axes[0] ? 1 : 0;
    if (tokens[i + 1] && horizontal.has(tokens[i + 1])) axis = 1;
    axes[axis] = { token };
  }
  return [freeWidth, freeHeight].map((free, axis) => {
    const { token, offset } = axes[axis] ?? { token: 'center' };
    if (token === 'center') return free / 2;
    const delta = offset ? length(offset, free) : 0;
    if (token === 'right' || token === 'bottom') return free - delta;
    if (token === 'left' || token === 'top') return delta;
    return length(token, free);
  });
}

export function imagePlacement(natural, box, fit, position) {
  const widthRatio = box.width / natural.width;
  const heightRatio = box.height / natural.height;
  const contain = Math.min(widthRatio, heightRatio);
  const cover = Math.max(widthRatio, heightRatio);
  const scales = { contain, cover, none: 1, 'scale-down': Math.min(contain, 1) };
  const scale = scales[fit];
  const width = scale === undefined ? box.width : natural.width * scale;
  const height = scale === undefined ? box.height : natural.height * scale;
  const [x, y] = positionOffsets(position, box.width - width, box.height - height);
  return { left: box.left + x, top: box.top + y, width, height };
}

export function pointInRect(x, y, rect) {
  return x >= rect.left && y >= rect.top && x <= rect.left + rect.width && y <= rect.top + rect.height;
}

export function intrinsicPoint(x, y, box, painted, natural) {
  if (!pointInRect(x, y, box) || !pointInRect(x, y, painted)) return null;
  const relative = fractionsAt(x, y, painted);
  if (!relative) return null;
  return {
    pixelX: Math.min(natural.width - 1, Math.floor(relative.x * natural.width)),
    pixelY: Math.min(natural.height - 1, Math.floor(relative.y * natural.height)),
  };
}

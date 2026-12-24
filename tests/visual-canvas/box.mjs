// Playwright can omit ancestor transforms when Chrome isolates a frame in another process.
export async function boxOf(target) {
  const handle = await target.elementHandle();
  let frame = await handle.ownerFrame();
  let { x, y, width, height } = await handle.evaluate(node => node.getBoundingClientRect().toJSON());
  while (frame.parentFrame()) {
    const owner = await frame.frameElement();
    const { left, top, sx, sy } = await owner.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const sx = rect.width / node.offsetWidth;
      const sy = rect.height / node.offsetHeight;
      return { left: rect.x + node.clientLeft * sx, top: rect.y + node.clientTop * sy, sx, sy };
    });
    x = left + x * sx;
    y = top + y * sy;
    width *= sx;
    height *= sy;
    frame = frame.parentFrame();
  }
  return { x, y, width, height };
}

export async function clickAt(page, target, options) {
  const box = await boxOf(target);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, options);
}

export async function zoomedButtonBox(page, target) {
  // A fixed button can move again when the child adopts the new viewport.
  const owner = page.locator('.frame-wrapper iframe');
  const size = await owner.evaluate(node => [node.clientWidth, node.clientHeight]);
  const frame = await (await target.elementHandle()).ownerFrame();
  await frame.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, size);
  await frame.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return boxOf(target);
}

// Placement clicks go to the viewer overlay. Wait for it to accept pointer
// input instead of sending coordinates into a frame still switching modes.
export async function clickPlacement(page, box, x = 0.5, y = 0.5) {
  const overlay = page.locator('.frame-overlay');
  const origin = await overlay.boundingBox();
  await overlay.click({ position: {
    x: box.x + box.width * x - origin.x,
    y: box.y + box.height * y - origin.y,
  } });
}

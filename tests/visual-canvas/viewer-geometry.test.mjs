import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fitView, zoomView, fractionsAt, imagePlacement, intrinsicPoint,
} from '../../plugins/visual-canvas/skills/visual-canvas/web/geometry.js';
import {
  sandboxDocument, validateHit, validateLayout,
} from '../../plugins/visual-canvas/skills/visual-canvas/web/frame-policy.js';

test('fractions persist when a preview changes width and height', () => {
  assert.deepEqual(fractionsAt(180, 100, { left: 30, top: 60, width: 200, height: 100 }), { x: 0.75, y: 0.4 });
  assert.equal(fractionsAt(44, 90, { left: 0, top: 0, width: 0, height: 120 }), null);
});

test('fit centers and magnification preserves the point under the pointer', () => {
  const view = fitView(840, 640, 1600, 900);
  assert.deepEqual(view, { x: 20, y: 95, scale: 0.5 });
  assert.deepEqual(zoomView(view, 1, 420, 320), { x: -380, y: -130, scale: 1 });
  assert.ok(fitView(200, 200, 10000, 10000).scale < 0.02);
});

test('image placement covers crops, letterboxes, stretching and edge offsets', () => {
  const natural = { width: 1000, height: 500 };
  const box = { left: 10, top: 20, width: 300, height: 300 };
  let painted = imagePlacement(natural, box, 'cover', 'right center');
  assert.deepEqual(painted, { left: -290, top: 20, width: 600, height: 300 });
  assert.deepEqual(intrinsicPoint(10, 170, box, painted, natural), { pixelX: 500, pixelY: 250 });
  painted = imagePlacement(natural, box, 'contain', 'center bottom');
  assert.equal(intrinsicPoint(130, 45, box, painted, natural), null);
  assert.deepEqual(intrinsicPoint(160, 245, box, painted, natural), { pixelX: 500, pixelY: 250 });
  painted = imagePlacement(natural, box, 'fill', '50% 50%');
  assert.deepEqual(intrinsicPoint(310, 320, box, painted, natural), { pixelX: 999, pixelY: 499 });
  assert.equal(imagePlacement(natural, box, 'none', 'right 12px bottom 6px').left, -702);
  assert.equal(imagePlacement(natural, box, 'none', 'calc(100% - 12px) calc(100% - 6px)').top, -186);
});

test('sandbox restrictions precede every byte of author HTML', () => {
  const body = '<!DOCTYPE html><html><head><script>document.x=1</script></head></html>';
  const srcdoc = sandboxDocument(body, 'window.bridge = true;');
  assert.match(srcdoc, /^<!DOCTYPE html>/i);
  assert.match(srcdoc, /default-src 'none'/);
  assert.match(srcdoc, /script-src 'unsafe-inline'/);
  assert.match(srcdoc, /img-src data: blob:/);
  assert.match(srcdoc, /form-action 'none'/);
  assert.ok(srcdoc.indexOf('Content-Security-Policy') < srcdoc.indexOf('window.bridge'));
  assert.ok(srcdoc.indexOf('window.bridge') < srcdoc.indexOf('document.x=1'));
});

test('frame messages carry bounded hints and no commands or markup actions', () => {
  const point = { x: 0.3, y: 0.7 };
  const hit = {
    type: 'canvas:hit', request: 4, point,
    target: { kind: 'html', element: '#title', quote: 'Page title', label: 'Page title', elementX: 0.2, elementY: 0.8 },
  };
  assert.deepEqual(validateHit(hit), hit);
  assert.equal(validateHit({ ...hit, action: 'submit' }), null);
  assert.equal(validateHit({ ...hit, point: { x: Infinity, y: 0 } }), null);
  assert.equal(validateHit({ ...hit, target: { ...hit.target, quote: 'a'.repeat(241) } }), null);
  const image = {
    ...hit.target, kind: 'image', imageWidth: 1000, imageHeight: 500,
    pixelX: 999, pixelY: 0, imageId: 'abc', crop: 'data:image/png;base64,AAAA',
  };
  assert.ok(validateHit({ ...hit, target: image }));
  assert.equal(validateHit({ ...hit, target: { ...image, pixelX: 1000 } }), null);
  assert.equal(validateHit({ ...hit, target: { ...image, crop: 'javascript:void(0)' } }), null);

  const layout = {
    type: 'canvas:layout', revision: 2, scroll: { x: 30, y: 200 },
    markers: [{ id: '7', point, stale: false }, { id: '8', point: null, stale: true }],
  };
  assert.deepEqual(validateLayout(layout), layout);
  assert.equal(validateLayout({ ...layout, markers: [{ ...layout.markers[0], plainName: 'x'.repeat(161) }] }), null);
  assert.equal(validateLayout({ ...layout, markers: [layout.markers[0], layout.markers[0]] }), null);
  assert.equal(validateLayout({ ...layout, scroll: { x: 0, y: -20 } }), null);
  assert.equal(validateLayout({ ...layout, markers: [{ id: '7', point, stale: 0 }] }), null);
});

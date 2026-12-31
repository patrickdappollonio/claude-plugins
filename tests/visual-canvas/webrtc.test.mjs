import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startServer } from '../../plugins/visual-canvas/skills/visual-canvas/lib/server.mjs';

const playwrightPath = process.env.VISUAL_CANVAS_PLAYWRIGHT;
const executablePath = process.env.VISUAL_CANVAS_CHROMIUM;
// Chrome does not offer loopback as a WebRTC route, so the listener needs another local address.
const address = Object.values(networkInterfaces()).flat().find(item => item.family === 'IPv4' && !item.internal)?.address;
const skip = !(playwrightPath && executablePath) ? 'set VISUAL_CANVAS_PLAYWRIGHT and VISUAL_CANVAS_CHROMIUM'
  : !address && 'needs a non-loopback IPv4 address';

// The remote ICE username travels in clear text in each connection check.
function leak(port, secret) {
  return `<script>(async () => {
    const pc = window.pc = new RTCPeerConnection();
    pc.createDataChannel('x');
    await pc.setLocalDescription();
    const fingerprint = pc.localDescription.sdp.match(/a=fingerprint:.*/)[0].trim();
    await pc.setRemoteDescription({ type: 'answer', sdp: ['v=0', 'o=- 1 1 IN IP4 0.0.0.0', 's=-', 't=0 0', 'a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', 'a=ice-ufrag:${secret}',
      'a=ice-pwd:aaaaaaaaaaaaaaaaaaaaaaaa', fingerprint, 'a=setup:active', 'a=mid:0', 'a=sctp-port:5000',
      'a=candidate:1 1 udp 2130706431 ${address} ${port} typ host', ''].join('\\r\\n') });
    document.body.dataset.attempted = 'yes';
  })()</script>`;
}

test('a page cannot send data out over WebRTC', { skip, timeout: 30_000 }, async t => {
  const listener = createSocket('udp4');
  t.after(() => listener.close());
  let received = '';
  listener.on('message', packet => { received += packet.toString('latin1'); });
  listener.bind(0, address);
  await once(listener, 'listening');
  const { port } = listener.address();

  const root = await mkdtemp(join(tmpdir(), 'webrtc-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'page.html'), '<body>' + leak(port, 'fromViewer'));
  const viewer = await startServer(root, { hosts: ['127.0.0.1'], control: 'webrtc' });
  t.after(() => viewer.close());
  const open = createServer((req, res) => res.setHeader('content-type', 'text/html').end('<body>' + leak(port, 'fromControl')));
  t.after(() => { open.close(); open.closeAllConnections(); });
  open.listen(0, '127.0.0.1');
  await once(open, 'listening');

  const { chromium } = (await import(pathToFileURL(playwrightPath))).default;
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + viewer.port);
  await page.frameLocator('iframe').locator('body[data-attempted]').waitFor({ state: 'attached' });

  // The same attack without the header must arrive, or silence from the viewer proves nothing.
  const control = await browser.newPage();
  await control.goto('http://127.0.0.1:' + open.address().port);
  while (!received.includes('fromControl')) await once(listener, 'message', { signal: t.signal });
  await page.waitForTimeout(1000);
  assert.ok(!received.includes('fromViewer'), 'the viewer page reached the listener');
});

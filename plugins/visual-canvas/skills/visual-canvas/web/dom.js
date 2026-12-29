export const byId = (id) => document.getElementById(id);

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(className, text, label) {
  const node = element('button', className, text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  return node;
}

export function shortcutHint(editor, id, action) {
  const hint = element('div', 'shortcut-hint');
  hint.id = id;
  editor.setAttribute('aria-describedby', id);
  const enter = element('span');
  enter.append(element('kbd', '', 'Enter'), ' to ' + action);
  const newline = element('span');
  newline.append(element('kbd', '', 'Shift+Enter'), ' for a new line');
  hint.append(enter, ' ', newline);
  return hint;
}

export function icon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(svg.namespaceURI, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

export function downloadButton() {
  const node = button('squarebtn download');
  node.hidden = true;
  node.append(icon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3'));
  return node;
}

// Previous imports embedded even obsolete answers. Strip the complete answer
// map from the generated reader payload, leaving the live page unchanged.
function downloadSource(html) {
  if (!html.includes('visual-docs-data')) return html;
  return html.replace(/(<script\b[^>]*\sid\s*=\s*["']visual-docs-data["'][^>]*>)([^<]*)(<\/script\s*>)/gi,
    (block, start, json, end) => {
      let payload;
      try { payload = JSON.parse(json); } catch { return block; }
      if (typeof payload?.markdown !== 'string' || !payload.files || !payload.answers) return block;
      payload.answers = {};
      const safe = JSON.stringify(payload).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
      return start + safe + end;
    });
}

const MAX_DOWNLOAD_STEM_BYTES = 249;
const WINDOWS_DEVICE_NAME = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$|clock\$) *(?:\.|$)/i;

function downloadName({ title, id }) {
  const safe = title
    .replaceAll('&', ' and ')
    .replace(/[\p{Bidi_Control}\p{Surrogate}]/gu, '')
    .replace(/[\p{Cc}<>:"/\\|?*]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .replace(/^[. ]+/u, '');
  const encoder = new TextEncoder();
  let stem = '';
  let bytes = 0;
  for (const char of safe) {
    bytes += encoder.encode(char).length;
    if (bytes > MAX_DOWNLOAD_STEM_BYTES) break;
    stem += char;
  }
  stem = stem.replace(/[. ]+$/u, '');
  if (WINDOWS_DEVICE_NAME.test(stem)) stem = '_' + stem;
  return (stem || 'canvas-' + id.slice(0, 160)) + '.html';
}

export function setDownload(node, page) {
  node.hidden = !page;
  node.onclick = null;
  if (!page) return;
  node.title = 'Download ' + page.title + ' as HTML';
  node.setAttribute('aria-label', node.title);
  node.onclick = () => {
    const source = downloadSource(page.html);
    const html = source.startsWith('\uFEFF') ? source : '\uFEFF' + source;
    const link = element('a');
    link.download = downloadName(page);
    link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    link.click();
    URL.revokeObjectURL(link.href);
  };
}

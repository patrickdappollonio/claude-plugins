import { element } from './dom.js';

function appendInline(parent, line) {
  const ticks = [...line.matchAll(/`+/g)];
  let offset = 0;
  for (let i = 0; i < ticks.length; i++) {
    const [marker] = ticks[i];
    const start = ticks[i].index;
    let end = i + 1;
    while (end < ticks.length && ticks[end][0] !== marker) end++;
    if (end === ticks.length) continue;
    const close = ticks[end].index;
    parent.append(line.slice(offset, start), element('code', '', line.slice(start + marker.length, close)));
    offset = close + marker.length;
    i = end;
  }
  parent.append(line.slice(offset));
}

export function commentText(text) {
  const content = element('div', 'comment-text');
  const lines = text.split(/\r\n?|\n/);
  const paragraph = [];
  let list;

  function flushParagraph() {
    while (paragraph.length && !paragraph.at(-1).trim()) paragraph.pop();
    if (!paragraph.length) return;
    const block = element('p');
    for (const [index, line] of paragraph.entries()) {
      if (index) block.append('\n');
      appendInline(block, line);
    }
    content.append(block);
    paragraph.length = 0;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence && (fence[1][0] === '~' || !fence[2].includes('`'))) {
      const marker = fence[1];
      const closing = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}[ \\t]*$');
      let end = i + 1;
      while (end < lines.length && !closing.test(lines[end])) end++;
      if (end < lines.length) {
        flushParagraph();
        list = null;
        const block = element('pre');
        block.append(element('code', '', lines.slice(i + 1, end).join('\n')));
        content.append(block);
        i = end;
        continue;
      }
    }

    const bullet = /^ {0,3}(?:[-+*]|(\d{1,9})[.)])[ \t]+(.+)$/.exec(line);
    if (!bullet) {
      list = null;
      if (line.trim() || paragraph.length) paragraph.push(line);
      continue;
    }

    flushParagraph();
    const [, number, label] = bullet;
    const ordered = number !== undefined;
    const tag = ordered ? 'ol' : 'ul';
    if (list?.localName !== tag) {
      list = element(tag);
      if (ordered) list.start = Number(number);
      content.append(list);
    }
    const item = element('li');
    appendInline(item, label);
    list.append(item);
  }
  flushParagraph();
  return content;
}

export function commentPreview(editor) {
  const node = element('section', 'comment-preview');
  node.setAttribute('aria-label', 'Markdown preview');
  const label = element('span', 'comment-preview-label', 'Preview');

  function refresh() {
    const content = commentText(editor.value.trim());
    node.hidden = !content.querySelector('code, ul, ol');
    if (node.hidden) node.replaceChildren();
    else node.replaceChildren(label, content);
  }

  editor.addEventListener('input', refresh);
  refresh();
  return { node, refresh };
}

import { element } from './dom.js';

const MAX_ORDERED_MARKER = 999_999_999;

function hiddenText(text) {
  const span = element('span', '', text);
  span.hidden = true;
  return span;
}

function appendInline(parent, line, editable) {
  const ticks = [...line.matchAll(/`+/g)];
  let offset = 0;
  for (let i = 0; i < ticks.length; i++) {
    const [marker] = ticks[i];
    const start = ticks[i].index;
    let end = i + 1;
    while (end < ticks.length && ticks[end][0] !== marker) end++;
    if (end === ticks.length) continue;
    const close = ticks[end].index;
    parent.append(line.slice(offset, start));
    if (editable) parent.append(hiddenText(marker));
    parent.append(element('code', '', line.slice(start + marker.length, close)));
    if (editable) parent.append(hiddenText(marker));
    offset = close + marker.length;
    i = end;
  }
  parent.append(line.slice(offset));
}

function fenceClosing(line) {
  const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (!fence || (fence[1][0] === '`' && fence[2].includes('`'))) return null;
  const marker = fence[1];
  return new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}[ \\t]*$');
}

function listItem(line, editable) {
  const match = /^( {0,3})([-+*]|(\d{1,9})[.)])(?=[ \t])/.exec(line);
  if (!match) return null;
  const [prefix, indent, marker, number] = match;
  const body = (editable ? /^[ \t]+(.*)$/ : /^[ \t]+(.+)$/).exec(line.slice(prefix.length));
  if (!body) return null;
  const label = body[1];
  return { indent, marker, number, label, prefix: line.slice(0, line.length - label.length) };
}

export function listBreak(text, start, end) {
  const lineStart = text.slice(0, start).lastIndexOf('\n') + 1;
  const newline = text.indexOf('\n', start);
  const lineEnd = newline < 0 ? text.length : newline;
  if (end > lineEnd) return null;
  const item = listItem(text.slice(lineStart, lineEnd), true);
  if (!item || start < lineStart + item.prefix.length) return null;

  let closing;
  for (const line of text.slice(0, lineStart).split('\n')) {
    if (!closing) closing = fenceClosing(line);
    else if (closing.test(line)) closing = null;
  }
  if (closing) return null;

  const { indent, marker, number, label } = item;
  if (!label.trim()) return { start: lineStart, end: lineEnd, text: '' };
  const next = number === undefined ? marker : `${Math.min(Number(number) + 1, MAX_ORDERED_MARKER)}${marker.at(-1)}`;
  return { start, end, text: `\n${indent}${next} ` };
}

export function commentText(text, editable = false) {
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

  function appendLine(parent, line, index) {
    appendInline(parent, line, true);
    if (!line) parent.append(element('br'));
    if (index < lines.length - 1) parent.append(hiddenText('\n'));
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const closing = fenceClosing(line);
    if (closing) {
      let end = i + 1;
      while (end < lines.length && !closing.test(lines[end])) end++;
      if (end < lines.length) {
        flushParagraph();
        list = null;
        const block = element('pre');
        const body = lines.slice(i + 1, end).join('\n');
        const code = element('code', '', body);
        if (editable) {
          block.append(hiddenText(line + '\n'));
          if (!body || body.endsWith('\n')) code.append(element('br'));
        }
        block.append(code);
        if (editable) {
          const before = end > i + 1 ? '\n' : '';
          const after = end < lines.length - 1 ? '\n' : '';
          block.append(hiddenText(before + lines[end] + after));
        }
        content.append(block);
        i = end;
        continue;
      }
    }

    const bullet = listItem(line, editable);
    if (!bullet) {
      list = null;
      if (editable) {
        const block = element('p');
        appendLine(block, line, i);
        content.append(block);
      } else if (line.trim() || paragraph.length) paragraph.push(line);
      continue;
    }

    flushParagraph();
    const { number, label, prefix } = bullet;
    const ordered = number !== undefined;
    const tag = ordered ? 'ol' : 'ul';
    if (list?.localName !== tag) {
      list = element(tag);
      if (ordered) list.start = Number(number);
      content.append(list);
    }
    const item = element('li');
    if (editable) {
      item.append(hiddenText(prefix));
      appendLine(item, label, i);
    } else appendInline(item, label);
    list.append(item);
  }
  flushParagraph();
  return content;
}

export function commentSnippet(text, className, prefix, limit) {
  const snippet = element('span', className, prefix);
  const inline = document.createDocumentFragment();
  for (const block of commentText(text).children) {
    if (!block.matches('ul, ol')) {
      inline.append(' ', ...block.childNodes);
      continue;
    }
    const ordered = block.localName === 'ol';
    for (const [index, item] of [...block.children].entries()) {
      const marker = ordered ? `${block.start + index}.` : '•';
      inline.append(' ' + marker + ' ', ...item.childNodes);
    }
  }

  let remaining = limit;
  let endsWithSpace = false;
  for (const node of inline.childNodes) {
    const text = node.textContent;
    const flat = text.replace(/\s+/g, ' ').trim();
    if (flat) {
      const gap = remaining < limit && (endsWithSpace || /^\s/.test(text)) ? ' ' : '';
      const characters = [...flat];
      const available = remaining - gap.length;
      const visible = characters.slice(0, Math.max(0, available)).join('').trimEnd();
      if (visible) snippet.append(gap, node.localName === 'code' ? element('code', '', visible) : visible);
      if (characters.length > available) {
        snippet.append('…');
        break;
      }
      remaining -= characters.length + gap.length;
    }
    if (text) endsWithSpace = /\s$/.test(text);
  }
  return snippet;
}

import { commentText, listBreak } from './comment-text.js';

class CommentEditor extends HTMLElement {
  #text = '';
  #caret;
  #composition;
  #undo = [];
  #redo = [];

  constructor() {
    super();
    this.addEventListener('focus', () => this.#select(this.#text.length), { once: true });
    this.addEventListener('beforeinput', event => this.#beforeInput(event));
    this.addEventListener('keydown', event => this.#keyDown(event));
    this.addEventListener('compositionstart', () => {
      this.#composition = this.#selection();
    });
    this.addEventListener('compositionend', event => {
      const [start, end] = this.#composition;
      this.#composition = null;
      if (event.data) this.#replace(start, end, event.data);
      else this.#render(start, end);
    });
    this.addEventListener('copy', event => this.#copy(event));
    this.addEventListener('cut', event => this.#copy(event, true));
    this.addEventListener('paste', event => {
      event.preventDefault();
      this.#replace(...this.#selection(), event.clipboardData.getData('text/plain'));
    });
  }

  get value() { return this.#text; }
  set value(text) {
    this.#text = text.replace(/\r\n?/g, '\n');
    this.#undo.length = 0;
    this.#redo.length = 0;
    this.#render(this.#text.length);
  }

  get form() { return this.closest('form'); }
  set placeholder(text) { this.setAttribute('aria-placeholder', text); }

  #sourceOffset(node, offset) {
    const range = document.createRange();
    range.selectNodeContents(this);
    range.setEnd(node, offset);
    return range.cloneContents().textContent.length;
  }

  #selection() {
    const selection = getSelection();
    if (!selection.rangeCount || !this.contains(selection.anchorNode) || !this.contains(selection.focusNode)) {
      return [this.#text.length, this.#text.length];
    }
    const range = selection.getRangeAt(0);
    if (range.collapsed && this.#caret?.node === range.startContainer && this.#caret.offset === range.startOffset) {
      return [this.#caret.source, this.#caret.source];
    }
    return [this.#sourceOffset(range.startContainer, range.startOffset), this.#sourceOffset(range.endContainer, range.endOffset)];
  }

  #point(source) {
    const walker = document.createTreeWalker(this, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let offset = source;
    let point = [this, 0];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeName === 'BR' && offset === 0) return [node.parentNode, [...node.parentNode.childNodes].indexOf(node)];
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const hidden = node.parentElement.hidden;
      if (hidden) {
        const parent = node.parentElement;
        const index = [...parent.parentNode.childNodes].indexOf(parent);
        if (offset === 0) return [parent.parentNode, index];
        point = [parent.parentNode, index + 1];
        if (offset < node.length) return point;
      } else {
        if (offset < node.length) return [node, offset];
        point = [node, node.length];
      }
      offset -= node.length;
    }
    return point;
  }

  #render(start, end) {
    const scrollTop = this.scrollTop;
    this.replaceChildren(...commentText(this.#text, true).childNodes);
    this.toggleAttribute('data-empty', !this.#text);
    if (document.activeElement === this) this.#select(start, end, scrollTop);
  }

  #select(start, end = start, scrollTop = this.scrollTop) {
    const selection = getSelection();
    const [node, offset] = this.#point(start);
    selection.setBaseAndExtent(node, offset, ...this.#point(end));
    this.#caret = { node: selection.anchorNode, offset: selection.anchorOffset, source: start };
    this.scrollTop = scrollTop;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const bounds = this.getBoundingClientRect();
    if (rect.height && rect.bottom > bounds.bottom) this.scrollTop += rect.bottom - bounds.bottom;
    if (rect.height && rect.top < bounds.top) this.scrollTop -= bounds.top - rect.top;
  }

  #deletionRange(start, end) {
    const walker = document.createTreeWalker(this, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (offset < end && walker.nextNode()) {
      const node = walker.currentNode;
      const code = node.parentElement;
      if (offset >= start && offset + node.length <= end && code.matches('p > code, li > code')) {
        start = Math.min(start, offset - code.previousSibling.textContent.length);
        end = Math.max(end, offset + node.length + code.nextSibling.textContent.length);
      }
      offset += node.length;
    }
    return [start, end];
  }

  #replace(start, end, text, selection = { start, end }) {
    const insert = text.replace(/\r\n?/g, '\n');
    const [from, to] = insert ? [start, end] : this.#deletionRange(start, end);
    const value = this.#text.slice(0, from) + insert + this.#text.slice(to);
    if (value !== this.#text) {
      this.#undo.push({ text: this.#text, ...selection });
      if (this.#undo.length > 100) this.#undo.shift();
      this.#redo.length = 0;
    }
    this.#text = value;
    this.#render(from + insert.length);
    this.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }

  #history(redo) {
    const from = redo ? this.#redo : this.#undo;
    const to = redo ? this.#undo : this.#redo;
    const entry = from.pop();
    if (!entry) return;
    const [start, end] = this.#selection();
    to.push({ text: this.#text, start, end });
    this.#text = entry.text;
    this.#render(entry.start, entry.end);
    this.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }

  #beforeInput(event) {
    if (!event.cancelable || event.isComposing || this.#composition) return;
    event.preventDefault();
    const type = event.inputType;
    if (type === 'historyUndo' || type === 'historyRedo') {
      this.#history(type === 'historyRedo');
      return;
    }
    let [start, end] = this.#selection();
    const [target] = event.getTargetRanges();
    if (target && ((type.startsWith('delete') && start === end) || type === 'insertReplacementText')) {
      start = this.#sourceOffset(target.startContainer, target.startOffset);
      end = this.#sourceOffset(target.endContainer, target.endOffset);
    }
    if (!target && start === end && /Backward$|Forward$/.test(type)) {
      const direction = type.endsWith('Backward') ? 'backward' : 'forward';
      let unit = 'character';
      if (type.includes('Word')) unit = 'word';
      else if (type.includes('Line')) unit = 'lineboundary';
      getSelection().modify('extend', direction, unit);
      [start, end] = this.#selection();
    }
    if (type.startsWith('delete')) this.#replace(start, end, '');
    else if (type === 'insertParagraph' || type === 'insertLineBreak') {
      const edit = listBreak(this.#text, start, end) ?? { start, end, text: '\n' };
      this.#replace(edit.start, edit.end, edit.text, { start, end });
    } else if (type.startsWith('insert')) {
      const text = event.data ?? event.dataTransfer?.getData('text/plain');
      if (text != null) this.#replace(start, end, text);
    }
  }

  #keyDown(event) {
    if (event.isComposing || this.#composition) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat && this.#text.trim()) this.form.requestSubmit();
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'a') {
      event.preventDefault();
      getSelection().selectAllChildren(this);
    }
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      this.#history(key === 'y' || event.shiftKey);
    }
  }

  #copy(event, cut) {
    const [start, end] = this.#selection();
    if (start === end) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', this.#text.slice(start, end));
    if (cut) this.#replace(start, end, '');
  }
}

customElements.define('comment-editor', CommentEditor);

export function commentEditor({ label, value = '', placeholder = '', className = '', id = '' }) {
  const editor = document.createElement('comment-editor');
  editor.className = 'comment-text';
  if (className) editor.classList.add(className);
  if (id) editor.id = id;
  editor.setAttribute('contenteditable', 'plaintext-only');
  editor.setAttribute('role', 'textbox');
  editor.setAttribute('aria-multiline', 'true');
  editor.setAttribute('aria-label', label);
  editor.setAttribute('aria-required', 'true');
  if (placeholder) editor.placeholder = placeholder;
  editor.value = value;
  return editor;
}

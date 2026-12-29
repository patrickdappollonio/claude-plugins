import { commentPreview } from './comment-text.js';
import { button, element, icon, shortcutHint } from './dom.js';

function showDialog(title, label, text, save) {
  const dialog = element('dialog', 'comment-dialog');
  dialog.setAttribute('aria-label', title);
  const form = element('form');
  const cancel = button('cancel', 'Cancel');
  cancel.addEventListener('click', () => dialog.close());
  const submit = element('button', 'confirm', label);
  const actions = element('div', 'dialog-actions');
  actions.append(cancel, submit);
  form.append(element('h2', '', title));
  const error = element('p', 'form-error');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  let editor;
  if (text !== undefined) {
    editor = element('textarea');
    editor.setAttribute('aria-label', title);
    editor.rows = 4;
    editor.value = text;
    editor.required = true;
    editor.addEventListener('input', () => { submit.disabled = !editor.value.trim(); });
    editor.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        if (!event.repeat) form.requestSubmit();
      }
    });
    form.append(editor, shortcutHint(editor, 'editCommentShortcuts', 'save'), commentPreview(editor).node);
  } else {
    submit.classList.add('danger');
    form.append(element('p', '', 'This removes the pin and every comment in the thread.'));
  }
  form.append(error, actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (editor && !editor.value.trim()) return;
    save(form, () => dialog.close(), editor?.value.trim());
  });
  dialog.append(form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

export function positionCommentMenu() {
  const menu = document.querySelector('.comment-menu:popover-open');
  if (!menu) return;
  const trigger = menu.previousElementSibling;
  const rect = trigger.getBoundingClientRect();
  const bounds = trigger.closest('.timeline, .float-thread').getBoundingClientRect();
  if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) {
    menu.hidePopover();
    return;
  }
  const view = window.visualViewport;
  const left = view.offsetLeft + 6;
  const right = left + view.width - 12;
  const top = view.offsetTop + 6;
  const bottom = top + view.height - 12;
  const below = bottom - rect.bottom - 2;
  const above = rect.top - top - 2;
  const flip = below < menu.scrollHeight + 2 && above > below;
  menu.style.maxHeight = Math.max(0, flip ? above : below) + 'px';
  menu.style.left = Math.max(left, Math.min(right, rect.right) - menu.offsetWidth) + 'px';
  menu.style.top = (flip ? rect.top - 2 - menu.offsetHeight : rect.bottom + 2) + 'px';
}

export function actionMenu(thread, index, header, mutate, sent) {
  const label = header ? 'Thread actions' : 'Comment actions';
  const trigger = button('iconbtn more', '', label);
  trigger.title = label;
  trigger.append(icon('M5 12h.01M12 12h.01M19 12h.01'));
  const menu = element('div', 'comment-menu');
  if (sent) {
    trigger.setAttribute('aria-description', sent);
    menu.dataset.sent = sent;
  }
  menu.popover = 'auto';
  trigger.popoverTargetElement = menu;
  trigger.addEventListener('click', event => {
    event.preventDefault();
    if (!menu.togglePopover()) return;
    positionCommentMenu();
    menu.firstChild.focus({ preventScroll: true });
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Tab') menu.hidePopover();
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = event.key === 'ArrowDown' ? event.target.nextSibling : event.target.previousSibling;
    (next ?? (event.key === 'ArrowDown' ? menu.firstChild : menu.lastChild)).focus();
  });
  function option(name, path, run) {
    const control = button(name.startsWith('Delete') ? 'danger' : '', name);
    control.prepend(icon(path));
    control.addEventListener('click', () => {
      menu.hidePopover();
      trigger.focus({ preventScroll: true });
      run();
    });
    menu.append(control);
  }
  const target = { id: thread.id, revision: thread.revision ?? 0 };
  const trash = 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7';
  function confirmDelete() {
    showDialog('Delete thread ' + thread.id + '?', 'Delete thread', undefined,
      (form, close) => mutate({ action: 'deleteThread', ...target }, form, close));
  }
  if (index !== undefined) {
    option('Edit comment', 'M15 5l4 4M4 16 17 3a2.8 2.8 0 0 1 4 4L8 20l-5 1z', () => {
      showDialog('Edit comment', 'Save', thread.messages[index].text,
        (form, close, text) => mutate({ action: 'edit', ...target, index, text }, form, close));
    });
    option('Delete comment', trash, thread.messages.length === 1 ? confirmDelete :
      () => mutate({ action: 'deleteMessage', ...target, index }, trigger.form));
  }
  if (header) option('Delete thread', trash, confirmDelete);
  const fragment = document.createDocumentFragment();
  fragment.append(trigger, menu);
  return fragment;
}

export function offerUndo(action, undoToken, mutate) {
  const toast = element('div', 'notice undo');
  toast.setAttribute('role', 'status');
  const undo = button('confirm', 'Undo');
  undo.addEventListener('click', () => mutate({ action: 'undo', undoToken }, toast, () => toast.remove()));
  const error = element('span', 'form-error');
  toast.append(action === 'deleteThread' ? 'Thread deleted' : 'Comment deleted', undo, error);
  document.body.append(toast);
  if (document.activeElement === document.body) undo.focus({ preventScroll: true });
  setTimeout(() => toast.remove(), 10000);
}

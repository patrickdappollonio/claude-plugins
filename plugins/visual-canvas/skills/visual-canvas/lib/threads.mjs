import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathInfo, readState, stateDir, withLock, writeAtomic, writeState } from './state.mjs';
import { describeWorkspace, isRecord } from './workspace.mjs';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const handoffStatuses = ['responded', 'ready-for-review'];
const resubmittableStatuses = ['acknowledged', ...handoffStatuses];
export const guardedStatuses = [...resubmittableStatuses, 'completed'];
export const statuses = ['submitted', 'acknowledged', 'reviewed', ...handoffStatuses, 'completed'];
const anchorKinds = new Set(['html', 'image', 'preview', 'board', 'point', 'import']);
const threadId = /^[1-9]\d*$/;
const maxTextLength = 20_000;
const cropPrefix = 'data:image/png;base64,';
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngCrop(value, overview = false) {
  if (typeof value !== 'string' || !value.startsWith(cropPrefix) || value.length > (overview ? 589824 : 2_000_000)) return null;
  const encoded = value.slice(cropPrefix.length);
  const data = Buffer.from(encoded, 'base64');
  if (data.toString('base64') !== encoded || !data.subarray(0, 8).equals(pngSignature)) return null;
  let idat = false;
  for (let offset = 8; offset + 12 <= data.length;) {
    const length = data.readUInt32BE(offset);
    const crcOffset = offset + 8 + length;
    if (crcOffset + 4 > data.length || data.readUInt32BE(crcOffset) !== crc32(data.subarray(offset + 4, crcOffset))) return null;
    const type = data.toString('ascii', offset + 4, offset + 8);
    if (offset === 8) {
      if (type !== 'IHDR' || length !== 13) return null;
      const width = data.readUInt32BE(offset + 8);
      const height = data.readUInt32BE(offset + 12);
      if (!width || !height || (overview && Math.max(width, height) > 320)) return null;
    }
    if (type === 'IDAT' && length > 0) idat = true;
    if (type === 'IEND') return idat && length === 0 && crcOffset + 4 === data.length ? data : null;
    offset = crcOffset + 4;
  }
  return null;
}

const fraction = value => Number.isFinite(value) && value >= 0 && value <= 1;
const validPixel = (value, size) => Number.isInteger(size) && size > 0 && size <= 65535 &&
  Number.isInteger(value) && value >= 0 && value < size;

function validPreviewFrame(frame) {
  return isRecord(frame) && Number.isSafeInteger(frame.width) && Number.isSafeInteger(frame.height) &&
    Number.isFinite(frame.x) && frame.x >= 0 && frame.x < frame.width &&
    Number.isFinite(frame.y) && frame.y >= 0 && frame.y < frame.height;
}

function validLabels(labels) {
  return Array.isArray(labels) && labels.length <= 4 && labels.every(label =>
    typeof label === 'string' && label.length > 0 && label.length <= 80 && label === label.trim().replace(/\s+/g, ' '));
}

function validContext(context) {
  if (!isRecord(context) || Object.keys(context).length !== 2) return false;
  const { headings, controls } = context;
  return validLabels(headings) && validLabels(controls) && headings.length + controls.length > 0;
}

function checkAnchor(anchor, pageId, pages) {
  if (!isRecord(anchor) || !anchorKinds.has(anchor.kind) || typeof anchor.label !== 'string' ||
      ![anchor.x, anchor.y].every(fraction)) {
    throw new RequestError(400, 'Anchor requires a kind, a label, and x and y fractions from 0 to 1.');
  }
  for (const field of ['element', 'quote', 'imageId', 'surface', 'childId', 'pageRevision']) {
    if (anchor[field] !== undefined && typeof anchor[field] !== 'string') {
      throw new RequestError(400, `Anchor ${field} must be a string.`);
    }
  }
  if (anchor.context !== undefined && !validContext(anchor.context)) {
    throw new RequestError(400, 'Anchor context requires headings and controls arrays with at least one label in total, up to 4 per array. Use compact single-line labels of 1 to 80 characters.');
  }
  const { frames } = anchor;
  if (frames !== undefined && (!['html', 'image'].includes(anchor.kind) ||
      !Array.isArray(frames) || frames.length < 1 || frames.length > 8 ||
      frames.some(selector => typeof selector !== 'string' || !selector.trim() || selector.length > 512))) {
    throw new RequestError(400, 'Only HTML and image anchors accept frames. Supply 1 to 8 selectors of 1 to 512 characters each.');
  }
  for (const space of ['element', 'document']) {
    const pair = [anchor[space + 'X'], anchor[space + 'Y']];
    if (pair.some(value => value !== undefined) && !pair.every(fraction)) {
      throw new RequestError(400, `Anchor ${space} coordinates must be a pair of fractions from 0 to 1.`);
    }
  }
  const { pixelX, pixelY, imageWidth, imageHeight } = anchor;
  if (anchor.kind === 'image' || [pixelX, pixelY, imageWidth, imageHeight].some(value => value !== undefined)) {
    if (!validPixel(pixelX, imageWidth) || !validPixel(pixelY, imageHeight)) {
      throw new RequestError(400, 'Image anchors require integer pixel coordinates within the image dimensions.');
    }
  }
  if (anchor.kind === 'preview' || anchor.childId !== undefined || anchor.previewFrame !== undefined) {
    if (anchor.kind !== 'preview' || pageId !== 'board' || !pages.some(page => page.id === anchor.childId)) {
      throw new RequestError(400, 'A preview must reference a page on the board.');
    }
    if (anchor.previewFrame != null && !validPreviewFrame(anchor.previewFrame)) {
      throw new RequestError(400, 'Preview coordinates must lie within the iframe viewport.');
    }
  }
  if (anchor.overview !== undefined && (anchor.kind !== 'image' || !pngCrop(anchor.overview, true))) {
    throw new RequestError(400, 'Image overview must be a PNG data URL up to 589824 characters and 320 × 320 pixels.');
  }
  if (anchor.crop !== undefined && !pngCrop(anchor.crop)) throw new RequestError(400, 'Crop must be a valid PNG data URL.');
  return anchor;
}

const validText = text => typeof text === 'string' && Boolean(text.trim()) && text.length <= maxTextLength;

function commentText(text) {
  if (!validText(text)) {
    throw new RequestError(400, `Comment text must have 1 to ${maxTextLength} characters.`);
  }
  return text.trim();
}

function message(text, author, at) {
  return { author, text: commentText(text), at, ...(author === 'user' && { acknowledged: false }) };
}

const authors = new Set(['user', 'agent']);
const validEntry = entry => isRecord(entry) && authors.has(entry.author) && typeof entry.at === 'string';
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
const validChoices = choices => Array.isArray(choices) && choices.length > 0 && choices.every(validText);

function validMessage(entry) {
  if (!validEntry(entry) || typeof entry.text !== 'string') return false;
  const { question, response } = entry;
  if (question !== undefined && (entry.author !== 'agent' || !isRecord(question) ||
      typeof question.id !== 'string' || !validChoices(question.choices))) return false;
  if (response === undefined) return true;
  if (entry.author !== 'user' || !isRecord(response)) return false;
  const { questionId, pendingQuestionIds, choice, byAgent } = response;
  if (questionId === undefined) {
    return Array.isArray(pendingQuestionIds) && pendingQuestionIds.every(id => typeof id === 'string') &&
      choice === undefined && byAgent === undefined;
  }
  return typeof questionId === 'string' && (choice === undefined || positiveInteger(choice)) &&
    (byAgent === undefined || (byAgent === true && choice !== undefined));
}

function readStore(root) {
  const data = readState(join(stateDir(root), 'threads.json'));
  if (data === undefined) return { threads: [], lastId: '0' };
  const ids = new Set();
  if ((data?.lastId !== undefined && (typeof data.lastId !== 'string' || !/^\d+$/.test(data.lastId))) ||
      !Array.isArray(data?.threads) || !data.threads.every(thread => {
    if (!isRecord(thread) || typeof thread.id !== 'string' || !threadId.test(thread.id) || ids.has(thread.id) ||
        !Number.isSafeInteger(thread.revision ?? 0) || (thread.revision ?? 0) < 0 ||
        typeof thread.pageId !== 'string' || !isRecord(thread.anchor) || !statuses.includes(thread.status) ||
        !Array.isArray(thread.messages) || !thread.messages.every(validMessage) ||
        !Array.isArray(thread.history) || !thread.history.every(entry => validEntry(entry) && statuses.includes(entry.status))) return false;
    ids.add(thread.id);
    return true;
  })) {
    throw new Error('The Visual Canvas thread store contains invalid data.');
  }
  for (const thread of data.threads) {
    const receipt = thread.history.findLast(entry => entry.status === 'acknowledged');
    for (const entry of thread.messages) {
      if (entry.author === 'user') entry.acknowledged ??= Boolean(receipt && (entry.editedAt ?? entry.at) <= receipt.at);
    }
  }
  const lastId = data.threads.reduce((max, item) => BigInt(item.id) > max ? BigInt(item.id) : max, BigInt(data.lastId ?? 0));
  return { threads: data.threads, lastId: String(lastId) };
}

export function readThreads(root) {
  return readStore(root).threads.map(threadView);
}

export function threadsVersion(root) {
  const info = pathInfo(join(stateDir(root), 'threads.json'), { bigint: true });
  return info ? `${info.ino}:${info.size}:${info.mtimeNs}` : '';
}

function setStatus(thread, status, author, at) {
  thread.status = status;
  thread.history.push({ status, at, author });
}

function matchedChoice(text, choices) {
  const number = /^[1-9]\d*$/.test(text) ? Number(text) : 0;
  let match;
  for (const [index, label] of choices.entries()) {
    const choice = index + 1;
    if (choice !== number && label !== text) continue;
    if (match !== undefined) return;
    match = choice;
  }
  return match;
}

function questionsById(thread) {
  const questions = new Map();
  const corrections = new Map();
  for (const entry of thread.messages) {
    if (entry.corrects) corrections.set(entry.corrects, entry);
  }
  for (const [index, entry] of thread.messages.entries()) {
    if (entry.question) questions.set(entry.question.id, { ...entry.question });
    const correction = corrections.get(entry.corrects ?? entry.editId);
    if (correction && correction !== entry) continue;
    const { response } = entry;
    const question = questions.get(response?.questionId);
    if (!question) continue;
    const choice = response.choice ?? matchedChoice(entry.text, question.choices);
    if (choice && choice <= question.choices.length) {
      question.decision = { choice, source: response.byAgent ? 'agent' : 'reviewer', message: index + 1 };
    }
  }
  return questions;
}

function threadView(thread) {
  const questions = questionsById(thread);
  const messages = thread.messages.map(({ question, response, acknowledged, editId, corrects, ...entry }) => {
    if (corrects) entry.correction = true;
    if (!question) return entry;
    const { id, choices, decision } = questions.get(question.id);
    return { ...entry, question: { id, choices, ...(decision && { decision }) } };
  });
  return { ...thread, messages };
}

function addMessage(thread, input, author, at) {
  const { action, text } = input;
  let entry;
  if (action === 'ask') {
    if (!validChoices(input.choices)) throw new RequestError(400, `Supply at least one choice of 1 to ${maxTextLength} characters.`);
    entry = message(text, author, at);
    entry.question = { id: randomUUID(), choices: input.choices.map(choice => choice.trim()) };
  } else if (action === 'choose') {
    const question = questionsById(thread).get(input.questionId);
    if (!question) throw new RequestError(404, 'Question not found.');
    if (question.decision) throw new RequestError(409, 'This question already has a decision.');
    const { choice } = input;
    if (!positiveInteger(choice) || choice > question.choices.length) throw new RequestError(400, 'Invalid choice number.');
    entry = message(question.choices[choice - 1], author, at);
    entry.response = { questionId: question.id, choice };
  } else {
    entry = message(text, author, at);
    if (author === 'user') {
      const pending = [...questionsById(thread).values()].filter(question => !question.decision);
      if (pending.length === 1) {
        const question = pending[0];
        entry.response = { questionId: question.id };
        const choice = matchedChoice(entry.text, question.choices);
        if (choice !== undefined) entry.response.choice = choice;
      } else if (pending.length > 1) {
        entry.response = { pendingQuestionIds: pending.map(question => question.id) };
      }
    }
  }
  thread.messages.push(entry);
  if (thread.status === 'completed' || (author === 'user' && resubmittableStatuses.includes(thread.status))) {
    setStatus(thread, 'submitted', author, at);
  }
}

function decide(thread, { questionMessage, reviewerMessage, choice }) {
  const question = thread.messages[questionMessage - 1]?.question;
  if (!positiveInteger(questionMessage) || !question) throw new RequestError(400, 'Specify the message number of an agent question.');
  const reply = thread.messages[reviewerMessage - 1];
  const response = reply?.response;
  if (!positiveInteger(reviewerMessage) || reviewerMessage <= questionMessage || !response) {
    throw new RequestError(400, 'Specify a reviewer reply sent while the question was open.');
  }
  if (response.questionId && response.questionId !== question.id) {
    throw new RequestError(409, 'This reviewer reply belongs to a different question.');
  }
  if (!response.questionId && !response.pendingQuestionIds?.includes(question.id)) {
    throw new RequestError(400, 'Specify a reviewer reply sent while the question was open.');
  }
  const correction = latestCorrection(thread, reply);
  if (correction && correction !== reply) {
    throw new RequestError(409, 'This reviewer reply has a correction. Specify the latest reply.');
  }
  if (!positiveInteger(choice) || choice > question.choices.length) throw new RequestError(400, 'Invalid choice number.');
  if (questionsById(thread).get(question.id).decision) throw new RequestError(409, 'This question already has a decision.');
  reply.response = { questionId: question.id, choice, byAgent: true };
}

function restore(threads, deletion) {
  if (!deletion || Date.now() >= deletion.expires) throw new RequestError(409, 'Undo is no longer available.');
  const current = threads.find(item => item.id === deletion.id);
  if (deletion.thread) {
    if (current) throw new RequestError(409, 'Thread already exists.');
    const next = threads.findIndex(item => BigInt(item.id) > BigInt(deletion.id));
    const restored = { ...deletion.thread };
    threads.splice(next < 0 ? threads.length : next, 0, restored);
    return restored;
  }
  if (!current || current.lastRemoval !== deletion.revision) {
    throw new RequestError(409, 'Another deletion changed this thread.');
  }
  current.messages.splice(deletion.index, 0, deletion.entry);
  current.lastRemoval = deletion.previousRemoval;
  return current;
}

function latestCorrection(thread, entry) {
  const editId = entry.corrects ?? entry.editId;
  if (editId) return thread.messages.findLast(message => message.corrects === editId);
}

function unresolvedResponse({ questionId, pendingQuestionIds }) {
  return questionId === undefined ? { pendingQuestionIds } : { questionId };
}

function editMessage(thread, entry, input, at) {
  const text = commentText(input);
  if (entry.author === 'user' && text === entry.text) return false;
  if (entry.acknowledged) {
    if (text === latestCorrection(thread, entry)?.text) return false;
    const corrects = entry.corrects ?? (entry.editId ??= randomUUID());
    const correction = { ...message(text, 'user', at), corrects };
    if (entry.response) correction.response = unresolvedResponse(entry.response);
    thread.messages.push(correction);
    if (thread.status !== 'submitted') setStatus(thread, 'submitted', 'user', at);
  } else {
    if (text !== entry.text) {
      if (entry.question) entry.question.id = randomUUID();
      if (entry.response) entry.response = unresolvedResponse(entry.response);
    }
    entry.text = text;
    entry.editedAt = at;
    if (resubmittableStatuses.includes(thread.status)) setStatus(thread, 'submitted', 'user', at);
  }
  return true;
}

function removeMessage(threads, thread, { action, index, revision }) {
  if (action === 'deleteThread' || thread.messages.length === 1) {
    threads.splice(threads.indexOf(thread), 1);
    return { id: thread.id, thread };
  }
  const [entry] = thread.messages.splice(index, 1);
  const previousRemoval = thread.lastRemoval;
  thread.lastRemoval = revision + 1;
  return { id: thread.id, index, entry, revision: thread.lastRemoval, previousRemoval };
}

async function mutate(root, input, author, undos) {
  if (!isRecord(input)) throw new RequestError(400, 'Send a JSON object.');
  const { action, pageId, id, anchor, text, status } = input;
  const addsMessage = ['reply', 'ask', 'choose'].includes(action);
  if (!['create', 'reply', 'status'].includes(action) &&
      !(author === 'agent' && ['ask', 'decide'].includes(action)) &&
      !(author === 'user' && action === 'choose') &&
      !(undos && ['edit', 'deleteMessage', 'deleteThread', 'undo'].includes(action))) {
    throw new RequestError(400, 'Unknown thread action.');
  }
  const directory = stateDir(root, true);
  return withLock(directory, 'threads', () => {
    const store = readStore(root);
    const { threads } = store;
    const at = new Date().toISOString();
    let thread;
    let deletion;
    if (action === 'create') {
      const workspace = describeWorkspace(root);
      if (!workspace.pages.some(page => page.id === pageId) && !(workspace.board && pageId === 'board')) {
        throw new RequestError(400, 'Unknown page ID.');
      }
      store.lastId = String(BigInt(store.lastId) + 1n);
      thread = {
        id: store.lastId,
        revision: 0,
        pageId,
        anchor: checkAnchor(anchor, pageId, workspace.pages),
        status: 'submitted',
        messages: [message(text, author, at)],
        history: [{ status: 'submitted', at, author }],
      };
      threads.push(thread);
    } else if (action === 'undo') {
      thread = restore(threads, undos.get(input.undoToken));
    } else {
      thread = threads.find(item => item.id === id);
      if (!thread) throw new RequestError(404, 'Thread not found.');
      const requiresRevision = action === 'status'
        ? author === 'user' || guardedStatuses.includes(status)
        : action !== 'reply';
      if ((requiresRevision || input.revision !== undefined) && input.revision !== (thread.revision ?? 0)) {
        throw new RequestError(409, 'Thread changed. Check the latest comments and try again.');
      }
      if (addsMessage) {
        addMessage(thread, input, author, at);
      } else if (action === 'decide') {
        decide(thread, input);
      } else if (action === 'status') {
        if (!statuses.includes(status)) throw new RequestError(400, `Status must be ${statuses.join(', ')}.`);
        if (author !== 'agent' && resubmittableStatuses.includes(status)) {
          throw new RequestError(400, 'Only the agent can set this status.');
        }
        if (thread.status === status) return { thread: threadView(thread) };
        if (status === 'acknowledged' && thread.status !== 'submitted') {
          throw new RequestError(409, 'Only submitted feedback can be acknowledged.');
        }
        if (status === 'acknowledged') {
          for (const entry of thread.messages) {
            if (entry.author === 'user') entry.acknowledged = true;
          }
        }
        setStatus(thread, status, author, at);
      } else {
        const { index } = input;
        if (action !== 'deleteThread' && (!Number.isInteger(index) || index < 0 || index >= thread.messages.length)) {
          throw new RequestError(400, 'Invalid comment index.');
        }
        if (action === 'edit') {
          if (!editMessage(thread, thread.messages[index], text, at)) return { thread: threadView(thread) };
        } else {
          deletion = removeMessage(threads, thread, input);
        }
      }
    }
    if (action !== 'create') thread.revision = (thread.revision ?? 0) + 1;
    if (author === 'user') thread.reviewerRevision = thread.revision;
    writeState(join(directory, 'threads.json'), store);
    if (action === 'undo') undos.delete(input.undoToken);
    if (!deletion) return { thread: threadView(thread) };
    const undoToken = randomUUID();
    const lifetime = 15_000;
    undos.set(undoToken, { ...deletion, expires: Date.now() + lifetime });
    setTimeout(() => undos.delete(undoToken), lifetime).unref();
    return { thread: deletion.thread ? null : threadView(thread), undoToken };
  });
}

export async function updateThread(root, input, author) {
  return (await mutate(root, input, author)).thread;
}

export function reviewerActions(root) {
  const undos = new Map();
  return input => mutate(root, input, 'user', undos);
}

const printable = text => String(text ?? '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/gi, '[PNG]');
const percentage = value => `${(100 * value).toFixed(1)}%`;

function describeImport(lines, original) {
  if (!isRecord(original)) return;
  const fields = [original.path, original.line && `line ${original.line}`, original.title,
    original.section !== original.title && original.section, original.status];
  lines.push('  Visual Docs: ' + fields.filter(Boolean).map(value => printable(value).replace(/\s+/g, ' ')).join(' · '));
  const target = original.anchor;
  if (target?.kind === 'text' && (target.prefix || target.suffix)) {
    const context = [target.prefix, target.quote, target.suffix].map(printable).join('');
    lines.push('  Context: ' + context.replaceAll('\n', '\n    '));
  }
}

const activityReminder = [
  'Workspace activity reminder',
  'Coordinating agent: update the floating status bar when work starts and at milestones (before 15 minutes pass).',
  'Use --activity DIR working --label "What you are doing now", then --activity DIR done after verification and replies.',
  'Use --activity DIR idle if blocked, waiting, canceled, or unsuccessful. Reading alone is idle time.',
].join('\n');

export function formatThreads(root, { all, ids, showReviewerRevision }, links, threads = readThreads(root)) {
  if (ids !== undefined) {
    const requested = [...new Set(ids.split(','))];
    if (!requested.every(id => threadId.test(id))) {
      throw new Error('--thread requires comma-separated positive integer IDs, such as 1,2.');
    }
    const byId = new Map(threads.map(thread => [thread.id, thread]));
    threads = requested.map(id => byId.get(id) ?? { id });
  } else if (!all) {
    threads = threads.filter(thread => thread.status !== 'completed');
  }
  if (!threads.length) {
    const emptyReport = all ? 'No comment threads.' : 'No open comment threads.';
    return `${emptyReport}\n\n${activityReminder}`;
  }
  const pages = new Map([['board', { title: 'Board' }]]);
  try {
    for (const page of describeWorkspace(root).pages) pages.set(page.id, page);
  } catch {
    // Threads remain readable while the workspace is being edited.
  }
  const reports = threads.map(thread => {
    const { anchor } = thread;
    if (!anchor) return `Thread #${thread.id} · missing or deleted`;
    const page = pages.get(thread.pageId)?.title ?? thread.pageId;
    const lines = [`Thread #${thread.id} · ${thread.status} · revision ${thread.revision ?? 0}`];
    if (showReviewerRevision) lines.push(`  Reviewer revision: ${thread.reviewerRevision ?? 0}`);
    lines.push(`  Page: ${printable(page)} (${printable(thread.pageId)})`);
    const source = pages.get(anchor.kind === 'preview' ? anchor.childId : thread.pageId);
    if (source?.file) lines.push(`  Source: ${printable(source.file)}`);
    if (source?.revision && anchor.pageRevision && source.revision !== anchor.pageRevision) {
      lines.push('  Page changed since capture. Compare the original pin with the current page before editing.');
    }
    if (links) lines.push(`  URL: ${links(thread.id).replaceAll('\n', '\n  ')}`);
    const boardText = anchor.kind === 'board' && ['title', 'description'].includes(anchor.surface);
    const location = [boardText ? 'board ' + anchor.surface : anchor.kind, anchor.label].filter(Boolean).map(printable);
    if (anchor.kind === 'import') describeImport(lines, anchor.visualDocs);
    const surface = anchor.kind === 'preview' ? 'visible card (clipped preview) ' : '';
    for (const [space, x, y] of [
      [surface, anchor.x, anchor.y], ['document ', anchor.documentX, anchor.documentY], ['element ', anchor.elementX, anchor.elementY],
    ]) {
      if (anchor.kind !== 'import' && fraction(x) && fraction(y)) location.push(`${space}x ${percentage(x)}, y ${percentage(y)}`);
    }
    if (Number.isFinite(anchor.pixelX) && Number.isFinite(anchor.pixelY)) {
      const size = Number.isFinite(anchor.imageWidth) && Number.isFinite(anchor.imageHeight) ? ` of ${anchor.imageWidth} × ${anchor.imageHeight}` : '';
      location.push(`pixel ${anchor.pixelX}, ${anchor.pixelY}${size}`);
    }
    if (location.length) lines.push(`  Anchor: ${location.join(' · ')}`);
    if (anchor.kind === 'point') lines.push('  Target unverified. The UI state may have changed.');
    if (Array.isArray(anchor.frames)) lines.push(`  Frames: ${anchor.frames.map(printable).join(' → ')}`);
    if (anchor.element) lines.push(`  ${boardText ? 'Card page' : 'Element'}: ${printable(anchor.element)}`);
    if (anchor.childId) lines.push(`  Preview page: ${printable(anchor.childId)}`);
    if (anchor.kind === 'preview') {
      const frame = anchor.previewFrame;
      if (frame === null) {
        lines.push('  Pin is outside the iframe in the preview margin.');
      } else if (validPreviewFrame(frame)) {
        const { width, height, x, y } = frame;
        lines.push(`  Render the source at the original iframe viewport ${width} × ${height} CSS px. Inspect x ${x.toFixed(1)}, y ${y.toFixed(1)} from its top left (position only).`);
      } else {
        lines.push('  Iframe position unknown. The card percentages may include margins or clipping. Check the board pin before identifying a target.');
      }
    }
    if (anchor.quote) lines.push(`  Quote: ${printable(anchor.quote)}`);
    if (validContext(anchor.context)) {
      for (const field of ['headings', 'controls']) {
        const labels = anchor.context[field];
        if (labels.length) lines.push(`  Visible ${field} at pin time: ${labels.map(printable).join(' · ')}`);
      }
    }
    if (anchor.kind === 'image') {
      lines.push('  Image details reflect pin time. Verify the current image before editing. If it changed, confirm the intended target.');
    }
    for (const field of ['crop', 'overview']) {
      const png = pngCrop(anchor[field], field === 'overview');
      if (!png) continue;
      const digest = createHash('sha256').update(png).digest('hex');
      const path = join(stateDir(root, true), `${field}-${thread.id}-${digest}.png`);
      writeAtomic(path, png);
      lines.push(`  ${field === 'crop' ? 'Crop' : 'Overview'}: ${path}`);
    }
    const hasQuestions = thread.messages.some(entry => entry.question);
    for (const [index, entry] of thread.messages.entries()) {
      const edit = entry.editedAt && !entry.correction ? `, edited by reviewer ${printable(entry.editedAt)}` : '';
      const number = hasQuestions ? `Message #${index + 1} · ` : '';
      const prefix = entry.correction ? '(edited) ' : '';
      lines.push(`  ${number}${entry.author} (${printable(entry.at)}${edit}): ${prefix}${printable(entry.text).replaceAll('\n', '\n    ')}`);
      if (entry.question) {
        const { choices, decision } = entry.question;
        const label = choice => printable(choices[choice - 1]).replaceAll('\n', '\n      ');
        for (let choice = 1; choice <= choices.length; choice++) lines.push(`    ${choice}. ${label(choice)}`);
        if (decision) {
          const source = decision.source === 'agent' ? 'recorded by agent from' : 'from';
          lines.push(`    Decision: ${decision.choice}. ${label(decision.choice)} (${source} reviewer message #${decision.message})`);
        } else {
          lines.push('    Awaiting reviewer decision.');
        }
      }
    }
    return lines.join('\n');
  });
  return [...reports, activityReminder].join('\n\n');
}

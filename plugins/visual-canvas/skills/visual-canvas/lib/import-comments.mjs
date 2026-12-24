import { join, posix } from 'node:path';
import { readFileFrom } from './import-files.mjs';

const states = new Map([
  ['new', 'submitted'],
  ['acknowledged', 'acknowledged'],
  ['resolved', 'completed'],
  ['dismissed', 'completed'],
]);

function timestamp(value, fallback) {
  const date = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? new Date(date).toISOString() : fallback;
}

function visualDocsState(comment) {
  return states.has(comment.status) ? comment.status : comment.resolved ? 'resolved' : 'new';
}

function questionId(comment) {
  const anchor = comment.anchor;
  if (anchor?.kind === 'component' && anchor.type === 'question' && typeof anchor.id === 'string') return anchor.id;
}

function matchesPath(comment, sourcePath) {
  return typeof comment.path === 'string' && posix.normalize(comment.path) === sourcePath;
}

export async function readWorkspaceComments(root, warn) {
  try {
    const data = JSON.parse(await readFileFrom(root, join(root, '.visual-docs', 'comments.json')));
    if (!Array.isArray(data?.comments)) throw new Error('expected a comments array');
    const comments = data.comments.filter((entry) => entry && typeof entry.text === 'string' && entry.text.trim());
    if (comments.length !== data.comments.length) warn('Skipped Visual Docs comments with missing text.');
    return comments;
  } catch (error) {
    if (error.code !== 'ENOENT') warn(`Skipped Visual Docs comments: ${error.message}`);
    return [];
  }
}

export function commentsForPage(comments, path) {
  return comments.filter((comment) => matchesPath(comment, path));
}

export function questionAnswers(comments) {
  const answers = Object.create(null);
  for (const comment of comments) {
    const id = questionId(comment);
    if (id && visualDocsState(comment) !== 'dismissed') answers[id] = comment.text;
  }
  return answers;
}

export function exportAnswerComments(path, answers) {
  return Object.entries(answers)
    .filter(([, text]) => text.trim())
    .map(([id, text]) => ({ path, text, anchor: { kind: 'component', type: 'question', id } }));
}

function commentAnchor(comment, sourcePath) {
  const { anchor, section, title, line, id, editedAt } = comment;
  let label = typeof title === 'string' && title || typeof section === 'string' && section || 'Document';
  let element;
  if (anchor?.kind === 'component') {
    label = [anchor.label || anchor.type, anchor.hint].filter((value) => typeof value === 'string' && value).join(' · ') || label;
    if (typeof anchor.id === 'string' && /^[a-z0-9_-]+$/i.test(anchor.id)) element = `[data-block-id="${anchor.id}"]`;
  } else if (anchor?.kind === 'text') {
    if (typeof anchor.quote === 'string') label = anchor.quote.replace(/\s+/g, ' ').trim() || label;
  } else {
    const headingName = typeof section === 'string' && section || typeof title === 'string' && title || '';
    const heading = headingName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (heading) element = /^\d/.test(heading) ? `[id="${heading}"]` : `#${heading}`;
  }
  return {
    kind: 'import',
    x: .5,
    y: .05,
    label: label.slice(0, 160),
    ...(element ? { element } : {}),
    ...(anchor?.kind === 'text' && typeof anchor.quote === 'string' ? { quote: anchor.quote } : {}),
    visualDocs: {
      path: sourcePath,
      id,
      anchor,
      section,
      title,
      line,
      editedAt,
      status: visualDocsState(comment),
      history: comment.history,
    },
  };
}

export function importThreads(pageId, sourcePath, comments, offset, importedAt) {
  return comments.map((comment, index) => {
    const status = states.get(visualDocsState(comment));
    const at = timestamp(comment.createdAt, importedAt);
    const history = [{ author: 'user', status: 'submitted', at }];
    if (Array.isArray(comment.history)) {
      for (const entry of comment.history) {
        if (!states.has(entry?.status)) continue;
        const mapped = states.get(entry.status);
        history.push({ author: entry.status === 'new' ? 'user' : 'agent', status: mapped, at: timestamp(entry.at, at) });
      }
    }
    if (history.at(-1).status !== status) history.push({ author: 'agent', status, at });
    return {
      id: String(offset + index + 1),
      pageId,
      anchor: commentAnchor(comment, sourcePath),
      status,
      messages: [{ author: 'user', text: comment.text, at }],
      history,
    };
  });
}

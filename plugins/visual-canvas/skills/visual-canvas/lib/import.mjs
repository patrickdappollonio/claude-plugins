import { lstat, realpath } from 'node:fs/promises';
import { basename, dirname, extname, relative, resolve, sep } from 'node:path';
import { checkDestination, discoverFiles, extension, htmlExtensions, isInside, markdownExtensions, readFileFrom, writeWorkspace } from './import-files.mjs';
import { commentsForPage, exportAnswerComments, importThreads, questionAnswers, readWorkspaceComments } from './import-comments.mjs';
import { collectImages, embedHtmlFrames, inspectMarkdown, ordinaryHtmlTitle, parseVisualDocsExport, renderMarkdownDocument } from './import-documents.mjs';

function newPageId(sourcePath, used) {
  const stem = basename(sourcePath, extname(sourcePath)).normalize('NFKD').toLowerCase();
  const slug = stem.replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'page';
  let id = slug;
  for (let n = 2; used.has(id); n++) id = `${slug}-${n}`;
  used.add(id);
  return id;
}

async function preparePage(root, file, comments, warn) {
  const path = relative(root, file).split(sep).join('/');
  const bytes = await readFileFrom(root, file);
  const input = bytes.toString('utf8');
  const exported = htmlExtensions.has(extension(file)) ? parseVisualDocsExport(input) : undefined;
  if (!exported && !markdownExtensions.has(extension(file))) {
    return { path, title: ordinaryHtmlTitle(input, path), html: bytes, comments: [], ordinary: true };
  }
  const markdown = exported?.markdown ?? input;
  const sourcePath = exported?.path ?? path;
  const { refs, links, languages, questions, title } = await inspectMarkdown(markdown, sourcePath);
  for (const link of links) warn(`Markdown link needs a separate file in ${path}: ${link}`);
  const files = await collectImages({ root, file, refs, embedded: exported?.files, warn });
  const answers = exported?.answers ?? questionAnswers(comments);
  // Removed questions keep their feedback in threads only.
  const visible = Object.fromEntries(Object.entries(answers).filter(([id]) => questions.has(id)));
  const html = await renderMarkdownDocument({ title, markdown, files, answers: visible, languages });
  if (exported) {
    warn(`Visual Docs export ${path} contains question answers only. Ordinary comments are available from the original workspace.`);
    comments = exportAnswerComments(sourcePath, answers);
  }
  return { path: sourcePath, title, html, comments };
}

export async function importWorkspace(dir, source) {
  const destination = resolve(dir);
  const sourcePath = resolve(source);
  const stat = await lstat(sourcePath);
  if (stat.isSymbolicLink()) throw new Error(`Import source is a symlink: ${sourcePath}`);
  if (!stat.isDirectory() && !stat.isFile()) throw new Error(`Import source must be a regular file or directory: ${sourcePath}`);
  const absolute = await realpath(sourcePath);
  const root = stat.isDirectory() ? absolute : dirname(absolute);
  if (stat.isDirectory() && isInside(root, destination)) throw new Error('Import destination cannot be inside the source directory.');
  await checkDestination(destination);

  const warnings = new Set();
  const warn = (message) => warnings.add(message);
  const files = stat.isDirectory() ? await discoverFiles(root, warn) : [absolute];
  if (!files.length || !files.every((file) => markdownExtensions.has(extension(file)) || htmlExtensions.has(extension(file)))) {
    throw new Error('Import source must contain Markdown or HTML files.' + (warnings.size ? '\n' + [...warnings].join('\n') : ''));
  }
  const comments = files.some((file) => markdownExtensions.has(extension(file))) ? await readWorkspaceComments(root, warn) : [];
  const unmatched = new Set(comments);
  const used = new Set(['board']);
  const importedAt = new Date().toISOString();
  const pages = [];
  const htmlPages = new Map();
  const threads = [];
  for (const file of files) {
    const pageComments = markdownExtensions.has(extension(file))
      ? commentsForPage(comments, relative(root, file).split(sep).join('/'))
      : [];
    for (const comment of pageComments) unmatched.delete(comment);
    const page = await preparePage(root, file, pageComments, warn);
    const id = newPageId(relative(root, file), used);
    const output = { id, title: page.title, type: 'document', file: `${id}.html`, html: page.html };
    pages.push(output);
    if (page.ordinary) htmlPages.set(page.path, output);
    if (page.comments.some(({ status }) => status === 'dismissed')) {
      warn('Dismissed Visual Docs comments appear as completed threads with their original status attached.');
    }
    threads.push(...importThreads(id, page.path, page.comments, threads.length, importedAt));
  }
  embedHtmlFrames(htmlPages, warn);
  if (unmatched.size) warn(`Skipped ${unmatched.size} Visual Docs comments whose document was not imported.`);

  const title = pages.length === 1 ? pages[0].title : basename(absolute) || 'Imported workspace';
  const manifest = { title, pages: pages.map(({ html, ...page }) => page) };
  await writeWorkspace(destination, pages, manifest, threads);
  return [
    `Imported ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} and ${threads.length} ${threads.length === 1 ? 'thread' : 'threads'} into ${destination}.`,
    ...warnings,
  ].join('\n');
}

import { isUtf8 } from 'node:buffer';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { htmlTags } from './import-documents.mjs';
import { imageMime, readFileFrom } from './import-files.mjs';
import { stateDir, withLock, writeAtomic } from './state.mjs';
import { describeWorkspace } from './workspace.mjs';

function imageTarget(html, id) {
  let target;
  for (const node of htmlTags(html)) {
    if (node.attrs.get('id') !== id) continue;
    if (target || node.duplicate) throw new Error(`Ambiguous image "${id}". Use a unique ID and one src attribute.`);
    target = node;
  }
  if (target?.tag !== 'img' || target.template) throw new Error(`Expected an <img> with ID "${id}" outside a template.`);
  if (target.picture || target.attrs.has('srcset')) {
    throw new Error(`Image "${id}" needs a standalone <img> without picture or srcset.`);
  }
  return target;
}

export async function embedImage(root, pageId, id, file) {
  if (/^(?:[a-z][a-z0-9+.-]+:|[/\\]{2})/i.test(file)) throw new Error('Choose a local image file.');
  const path = resolve(file);
  const directory = realpathSync(dirname(path));
  const bytes = await readFileFrom(directory, join(directory, basename(path)));
  const mime = imageMime(bytes);
  if (!mime) throw new Error('Unsupported image. Use PNG, JPEG, GIF, WebP, AVIF, SVG, BMP or ICO.');

  // Concurrent embeds on the same page must each see the previous edit.
  return withLock(stateDir(root, true), 'embed-image', () => {
    const page = describeWorkspace(root).pages.find(item => item.id === pageId);
    if (!page) throw new Error(`Unknown page "${pageId}". Run --lint to list page IDs.`);
    const destination = join(root, page.file);
    const original = readFileSync(destination);
    if (!isUtf8(original)) throw new Error(`Expected UTF-8 HTML in ${page.file}.`);
    const html = original.toString();
    const { source, afterName } = imageTarget(html, id);
    const src = `src="data:${mime};base64,${bytes.toString('base64')}"`;
    const updated = source
      ? html.slice(0, source.start) + src + html.slice(source.end)
      : html.slice(0, afterName) + ' ' + src + html.slice(afterName);
    if (updated !== html) writeAtomic(destination, updated, lstatSync(destination).mode & 0o777);
    return `Embedded ${mime} in image "${id}" on ${page.file}.`;
  });
}

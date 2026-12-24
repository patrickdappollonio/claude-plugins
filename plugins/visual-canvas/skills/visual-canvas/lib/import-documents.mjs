import { readFile } from 'node:fs/promises';
import { basename, posix } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import { readImage } from './import-files.mjs';

const vendorDir = new URL('../vendor/', import.meta.url);
const assets = new Map();
const rasterOrVector = /^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml|x-icon|bmp)(?:[;,])/i;
const commonAssets = ['marked.min.js', 'purify.min.js', 'visual-docs.css'];
const fencedAssets = [
  { languages: ['code'], files: ['highlight.min.js', 'hljs-github.min.css', 'hljs-github-dark.min.css'] },
  { languages: ['mermaid'], files: ['mermaid.min.js.gz'] },
  { languages: ['diff', 'patch'], files: ['diff2html.min.css', 'diff2html.min.js'] },
  { languages: ['openapi', 'swagger'], files: ['js-yaml.min.js'] },
  { languages: ['nomnoml'], files: ['graphre.js', 'nomnoml.js'] },
];

const namedEntities = new Map([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['nbsp', ' '],
  ['quot', '"'],
]);

function decodeEntities(value) {
  return value.replace(/&(#(?:[0-9]+|x[\da-f]+)|[a-z]+);/gi, (entity, body) => {
    if (!body.startsWith('#')) return namedEntities.get(body.toLowerCase()) ?? entity;
    const hex = body[1].toLowerCase() === 'x';
    const point = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]);
}

function asset(name) {
  if (!assets.has(name)) {
    const contents = readFile(new URL(name, vendorDir)).then((buffer) => {
      return (name.endsWith('.gz') ? gunzipSync(buffer) : buffer).toString('utf8');
    });
    assets.set(name, contents);
  }
  return assets.get(name);
}

async function getMarkdownParser() {
  const context = {};
  runInNewContext(await asset('marked.min.js'), context, { filename: 'marked.min.js' });
  return context.marked;
}

let markdownParser;

// Match the bundled Visual Docs reader's blockHash for question fences.
function questionBlockId(source) {
  let hash = 2166136261;
  for (let index = 0; index < source.length; index++) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 16777619) >>> 0;
  }
  return hash.toString(36).padStart(7, '0');
}

export async function inspectMarkdown(markdown, sourcePath) {
  markdownParser ??= getMarkdownParser();
  const marked = await markdownParser;
  const refs = new Set();
  const links = new Set();
  const languages = new Set();
  const questions = new Set();
  const tokens = marked.lexer(markdown);
  const inspect = (token) => {
    if (token.type === 'image') refs.add(token.href);
    if (token.type === 'link' && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(token.href) && token.href) links.add(token.href);
    if (token.type === 'html') {
      for (const { tag, attrs } of htmlTags(token.text)) {
        if (tag === 'img' && attrs.has('src')) refs.add(attrs.get('src'));
        if (tag === 'img' && attrs.has('srcset')) refs.add(attrs.get('srcset'));
      }
    }
    if (token.type === 'code') {
      const language = (token.lang || 'code').trim().toLowerCase().split(/\s/, 1)[0];
      languages.add('code');
      languages.add(language);
      if (language === 'question' || language === 'ask') questions.add(questionBlockId(token.text));
      if (/^(tldr|tl;dr|summary|decisions|attention)$/.test(language)) {
        marked.walkTokens(marked.lexer(token.text), inspect);
      }
    }
  };
  marked.walkTokens(tokens, inspect);
  const heading = tokens.find((token) => token.type === 'heading' && token.depth === 1);
  const title = decodeEntities(heading?.text ?? '').trim() || basename(sourcePath) || 'Document';
  return { refs, links, languages, questions, title };
}

export function* htmlTags(html) {
  const tags = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;
  let match;
  let picture = 0;
  let template = 0;
  while ((match = tags.exec(html))) {
    if (!match[2]) continue;
    const closing = match[1] === '/';
    const tag = match[2].toLowerCase();
    if (tag === 'picture') picture = Math.max(0, picture + (closing ? -1 : 1));
    if (tag === 'template') template = Math.max(0, template + (closing ? -1 : 1));
    if (closing) continue;
    const afterName = match.index + 1 + tag.length;
    let duplicate = false;
    let source, inline;
    const attrs = new Map();
    for (const attr of match[3].matchAll(/([^\s=/<>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const name = attr[1].toLowerCase();
      if (attrs.has(name)) {
        if (name === 'id' || name === 'src') duplicate = true;
        continue;
      }
      if ((tag === 'iframe' || tag === 'img') && (name === 'src' || name === 'srcdoc')) {
        const start = afterName + attr.index;
        const range = { start, end: start + attr[0].length };
        if (name === 'src') source = range;
        else inline = range;
      }
      attrs.set(name, decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? ''));
    }
    yield { tag, attrs, source, inline, afterName, duplicate, picture, template };
    if (tag === 'plaintext') break;
    if (/^(script|style|title|textarea|iframe|xmp|noembed|noframes|noscript)$/.test(tag)) {
      const close = new RegExp(`</${tag}[\\s/>]`, 'gi');
      close.lastIndex = tags.lastIndex;
      if (!close.exec(html)) break;
      tags.lastIndex = close.lastIndex;
    }
  }
}

function isDataOrFragment(value) {
  return /^(?:data:|#)/i.test(value);
}

export function ordinaryHtmlTitle(html, sourcePath) {
  const title = html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title\s*>/i)?.[1];
  return decodeEntities(title ?? '').replace(/\s+/g, ' ').trim() || basename(sourcePath);
}

function inspectHtml(html) {
  const frames = [];
  let cssSource = '';
  let cursor = 0;
  let hasBase = false;
  const dependencies = new Set();
  const add = (value) => {
    if (value && !isDataOrFragment(value.trim())) dependencies.add(value.trim());
  };

  for (const { tag, attrs, source, inline } of htmlTags(html)) {
    if (tag === 'base' && attrs.has('href')) hasBase = true;
    if (tag === 'iframe') {
      const src = attrs.get('src')?.trim();
      if (inline) {
        cssSource += html.slice(cursor, inline.start);
        cursor = inline.end;
      } else if (src) frames.push({ ...source, src });
      continue;
    }
    for (const name of ['src', 'poster']) add(attrs.get(name));
    if (tag === 'link' || tag === 'image' || tag === 'use') {
      add(attrs.get('href'));
      add(attrs.get('xlink:href'));
    }
    if (tag === 'object') add(attrs.get('data'));
    const srcset = attrs.get('srcset');
    if (srcset && !/^data:/i.test(srcset.trim())) add(srcset);
  }
  cssSource += html.slice(cursor);
  for (const css of cssSource.matchAll(/(?:\burl\(\s*(["']?)([^"')]+)\1\s*\)|@import\s*(["'])([^"']+)\3)/gi)) {
    add(css[2] ?? css[4]);
  }
  return { dependencies, frames, hasBase };
}

export function embedHtmlFrames(pages, warn) {
  const active = new Set();
  const depths = new Map();
  const maxDepth = 8;
  let remaining = 16 * 1024 * 1024;

  function frameContent(path, src) {
    if (/^\/|[:?#\\]/.test(src) || active.size > maxDepth) return;
    const target = posix.join(posix.dirname(path), src);
    const child = pages.get(target);
    if (!child || active.has(target)) return;
    const depth = embed(target) + 1;
    if (depth > maxDepth || child.html.length > remaining) return;
    const escaped = escapeHtml(child.html.toString('utf8')).replaceAll('"', '&quot;');
    const attribute = `srcdoc="${escaped}"`;
    const bytes = Buffer.byteLength(attribute);
    if (bytes > remaining) return;
    remaining -= bytes;
    return { attribute, depth };
  }

  function embed(path) {
    if (depths.has(path)) return depths.get(path);
    active.add(path);
    const page = pages.get(path);
    const html = page.html.toString('utf8');
    const { dependencies, frames, hasBase } = inspectHtml(html);
    let output = '';
    let cursor = 0;
    let depth = 0;
    for (const { start, end, src } of frames) {
      const content = !hasBase && frameContent(path, src);
      if (content) {
        output += html.slice(cursor, start) + content.attribute;
        cursor = end;
        depth = Math.max(depth, content.depth);
        continue;
      }
      dependencies.add(src);
      warn(`To pin content inside an unavailable iframe in ${path}, embed self-contained HTML in its srcdoc attribute.`);
    }
    if (cursor) page.html = Buffer.from(output + html.slice(cursor));
    for (const dependency of dependencies) warn(`HTML dependency unavailable in ${path}: ${dependency}`);
    active.delete(path);
    depths.set(path, depth);
    return depth;
  }

  for (const path of pages.keys()) embed(path);
}

function validRecord(input, predicate) {
  return input && typeof input === 'object' && !Array.isArray(input) && Object.values(input).every(predicate);
}

export function parseVisualDocsExport(html) {
  const marker = /^<!-- generated by visual-docs v[^>\r\n]+ -->\r?$/m;
  // The exporter escapes angle brackets in its inline JSON assignment.
  const payload = html.match(/<script>\s*window\.__VD_EXPORT__\s*=\s*(\{[^<]*\})\s*;?\s*<\/script\s*>/)?.[1];
  if (!payload) {
    if (marker.test(html)) throw new Error('The Visual Docs export has no readable embedded document.');
    return;
  }
  const { path, markdown, files = {}, answers = {} } = JSON.parse(payload);
  if (typeof path !== 'string' || !path || typeof markdown !== 'string'
    || !validRecord(files, (value) => typeof value === 'string' && rasterOrVector.test(value))
    || !validRecord(answers, (value) => typeof value === 'string')) {
    throw new Error('The Visual Docs export contains invalid document data.');
  }
  const decoded = Buffer.from(markdown, 'base64');
  if (decoded.toString('base64') !== markdown) throw new Error('The Visual Docs export contains invalid base64 Markdown.');
  return { path, markdown: new TextDecoder('utf-8', { fatal: true }).decode(decoded), files, answers };
}

export async function collectImages({ root, file, refs, embedded, warn }) {
  const collected = Object.assign(Object.create(null), embedded);
  for (const href of refs) {
    if (isDataOrFragment(href)) continue;
    const uri = embedded
      ? (Object.hasOwn(embedded, href) ? embedded[href] : undefined)
      : await readImage(root, file, href);
    if (!uri) {
      warn(`Image unavailable in ${basename(file)}: ${href}`);
      continue;
    }
    collected[href] = uri;
    const markedHref = encodeURI(href.toWellFormed()).replace(/%25/g, '%');
    collected[markedHref] = uri;
  }
  return collected;
}

const unsafeControl = /([\\]*)([\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd])/g;

function scriptTag(source) {
  const safe = source.replace(unsafeControl, (_, slashes, character) => {
    const prefix = slashes.length % 2 ? slashes.slice(1) : slashes;
    return prefix + '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0');
  });
  if (/<\/script/i.test(safe)) throw new Error('The bundled renderer contains an HTML script terminator.');
  return '<script>\n' + safe + '\n</script>';
}

function styleTag(name, source) {
  const theme = name.match(/^hljs-github(-dark)?\.min\.css$/);
  const id = theme ? ` id="hljs-${theme[1] ? 'dark' : 'light'}"` : '';
  return `<style${id}>\n${source}\n</style>`;
}

export async function renderMarkdownDocument({ title, markdown, files, answers, languages }) {
  const used = fencedAssets
    .filter((entry) => entry.languages.some((language) => languages.has(language)))
    .flatMap((entry) => entry.files);
  const names = [...commonAssets, ...used];
  const embedded = await Promise.all(names.map(async (name) => {
    const source = await asset(name);
    return name.endsWith('.css') ? styleTag(name, source) : scriptTag(source);
  }));
  const reader = scriptTag(await asset('visual-docs-reader.mjs'));
  const data = JSON.stringify({ markdown, files, answers }).replace(/[<>]/g, (value) => value === '<' ? '\\u003c' : '\\u003e');
  const licenses = await asset('LICENSES.txt');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; form-action 'none'; base-uri 'none'">
<title>${escapeHtml(title)}</title>
<!--
${licenses}
-->
${embedded.join('\n')}
</head>
<body>
<main id="main">
  <header id="doc-header"><div class="pagehead"><h1 id="tb-doc-title">${escapeHtml(title)}</h1></div></header>
  <article id="content" class="markdown-body"></article>
</main>
<script type="application/json" id="visual-docs-data">${data}</script>
${reader}
</body>
</html>
`;
}

import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { pathInfo } from './state.mjs';

const manifestName = 'canvas.json';
const pageId = /^[a-z0-9][a-z0-9_-]*$/;
const kinds = new Set(['document', 'canvas']);

export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function workspaceRoot(path) {
  const root = realpathSync(path);
  if (!statSync(root).isDirectory()) throw new Error('The workspace path must be a directory.');
  return root;
}

function label(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} must be a nonempty string.`);
  return value.trim();
}

function dimension(value, fallback, name) {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return value;
}

function htmlFile(root, file) {
  if (typeof file !== 'string' || !/\.html?$/i.test(file) || file.includes('\\') || file.includes(':') ||
      file.split('/').some(part => !part || part.startsWith('.') || /[\u0000-\u001f]/.test(part))) {
    throw new Error('Page file must be a visible relative .html or .htm path.');
  }
  let path = root;
  for (const part of file.split('/')) {
    path = join(path, part);
    const info = pathInfo(path);
    if (!info) throw new Error(`Page file is missing: ${file}`);
    if (info.isSymbolicLink()) throw new Error(`Page file contains a symlink: ${file}`);
  }
  const info = lstatSync(path, { bigint: true });
  if (!info.isFile()) throw new Error(`Page file must be a regular file: ${file}`);
  return `${info.ino}:${info.size}:${info.mtimeNs}`;
}

function discoveredPages(root) {
  return readdirSync(root, { withFileTypes: true })
    .filter(item => item.isFile() && !item.name.startsWith('.') && /\.html?$/i.test(item.name))
    .map(item => item.name)
    .sort()
    .map(file => {
      const stem = basename(file, extname(file));
      const id = pageId.test(stem) && stem !== 'board' && !stem.startsWith('page_') && extname(file) === '.html'
        ? stem
        : `page_${Buffer.from(file).toString('hex')}`;
      const title = stem.replace(/[-_]+/g, ' ').trim().replace(/^./, char => char.toUpperCase()) || file;
      return { id, title, type: 'document', file };
    });
}

function manifest(root) {
  const path = join(root, manifestName);
  const info = pathInfo(path);
  if (!info) return { title: basename(root) || 'Visual Canvas', pages: discoveredPages(root) };
  if (!info.isFile()) throw new Error('canvas.json must be a regular file.');
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('canvas.json contains invalid JSON.');
    throw error;
  }
}

function describeHotspots(hotspots, page, pageTypes) {
  if (page.type !== 'canvas') throw new Error(`Page ${page.id} can define hotspots only on a canvas.`);
  if (!Array.isArray(hotspots)) throw new Error(`Page ${page.id} hotspots must be an array.`);
  return hotspots.map((hotspot, index) => {
    const name = `Page ${page.id} hotspot ${index + 1}`;
    if (!isRecord(hotspot)) throw new Error(`${name} must be an object.`);
    const { x, y, width, height, to } = hotspot;
    if (!Number.isFinite(x) || x < 0) throw new Error(`${name} x must be a finite nonnegative number.`);
    if (!Number.isFinite(y) || y < 0) throw new Error(`${name} y must be a finite nonnegative number.`);
    if (!Number.isFinite(width) || width <= 0) throw new Error(`${name} width must be a finite positive number.`);
    if (!Number.isFinite(height) || height <= 0) throw new Error(`${name} height must be a finite positive number.`);
    if (x + width > page.width || y + height > page.height) {
      throw new Error(`${name} must fit within the canvas bounds (${page.width} × ${page.height}).`);
    }
    if (typeof to !== 'string' || to === page.id) {
      throw new Error(`${name} to must be the ID of a different canvas page in this workspace.`);
    }
    if (pageTypes.get(to) !== 'canvas') {
      throw new Error(`${name} to ${JSON.stringify(to)} must refer to a canvas page in this workspace.`);
    }
    return { x, y, width, height, to, label: label(hotspot.label, `${name} label`) };
  });
}

export function describeWorkspace(root) {
  const input = manifest(root);
  if (!isRecord(input) || !Array.isArray(input.pages) || !input.pages.length) {
    throw new Error('Add canvas.json with a nonempty pages array or put HTML files in the workspace.');
  }
  if (input.board !== undefined && typeof input.board !== 'boolean') {
    throw new Error('The workspace board option must be true or false.');
  }
  const title = label(input.title, 'Workspace title');
  const pageTypes = new Map();
  const descriptors = input.pages.map((page, index) => {
    if (!isRecord(page)) throw new Error(`Page ${index + 1} must be an object.`);
    const { id, type, file } = page;
    if (typeof id !== 'string' || !pageId.test(id) || id === 'board') {
      throw new Error(`Page ${index + 1} must have a lowercase slug ID other than board.`);
    }
    if (pageTypes.has(id)) throw new Error(`Duplicate page ID: ${id}`);
    if (type === 'board' || page.pages !== undefined || page.children !== undefined) {
      throw new Error(`Page ${id} cannot contain another board or child pages. Put each document or canvas in the top-level pages array.`);
    }
    if (!kinds.has(type)) throw new Error(`Page ${id} type must be document or canvas.`);
    pageTypes.set(id, type);
    const version = htmlFile(root, file);
    const defaultWidth = type === 'canvas' ? 1200 : null;
    const defaultHeight = type === 'canvas' ? 800 : null;
    const descriptor = {
      id,
      title: label(page.title, `Title of page ${id}`),
      type,
      width: dimension(page.width, defaultWidth, `Width of page ${id}`),
      height: dimension(page.height, defaultHeight, `Height of page ${id}`),
      file,
    };
    return { descriptor, version, hotspots: page.hotspots };
  });
  const pages = descriptors.map(({ descriptor, version, hotspots }) => {
    if (hotspots !== undefined) descriptor.hotspots = describeHotspots(hotspots, descriptor, pageTypes);
    return { ...descriptor, revision: fingerprint(JSON.stringify([descriptor, version])) };
  });
  return { title, board: input.board ?? pages.length > 1, pages };
}

function fingerprint(value) {
  return createHash('sha256').update(value).digest('base64url');
}

export function readWorkspace(root) {
  const { title, board, pages } = describeWorkspace(root);
  return {
    title, board, workspaceId: fingerprint(root),
    pages: pages.map(page => ({
      ...page,
      html: readFileSync(join(root, ...page.file.split('/')), 'utf8'),
    })),
  };
}

import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rmdir, unlink } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const markdownExtensions = new Set(['.md', '.markdown']);
export const htmlExtensions = new Set(['.html', '.htm']);
const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.ico', '.bmp']);
const noFollow = constants.O_NOFOLLOW ?? 0;

export function extension(path) {
  return extname(path).toLowerCase();
}

export function isInside(root, path) {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

async function statIfExists(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function checkPath(path, boundary) {
  if (path !== boundary) {
    const parent = await checkPath(dirname(path), boundary);
    if (!parent) return;
  }
  const stat = await statIfExists(path);
  if (stat?.isSymbolicLink()) throw new Error(`Cannot import through a symlink: ${path}`);
  return stat;
}

export async function readFileFrom(root, path) {
  if (!isInside(root, path)) throw new Error(`Path is outside the source: ${path}`);
  const stat = await checkPath(path, root);
  if (!stat?.isFile()) {
    throw Object.assign(new Error(`Expected a regular source file: ${path}`), { code: stat ? 'ENOTFILE' : 'ENOENT' });
  }
  const handle = await open(path, constants.O_RDONLY | noFollow | (constants.O_NONBLOCK ?? 0));
  try {
    if (!(await handle.stat()).isFile() || !isInside(root, await realpath(path))) {
      throw new Error(`Path is no longer a regular file inside the source: ${path}`);
    }
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

function isHidden(name) {
  return name.startsWith('.') || name === 'node_modules';
}

export async function discoverFiles(root, warn, path = root) {
  const files = [];
  const entries = await readdir(path, { withFileTypes: true });
  entries.sort((first, second) => first.name < second.name ? -1 : Number(first.name > second.name));
  for (const entry of entries) {
    if (isHidden(entry.name)) continue;
    const full = join(path, entry.name);
    if (entry.isSymbolicLink()) {
      warn(`Skipped symlink ${relative(root, full)}.`);
    } else if (entry.isDirectory()) {
      files.push(...await discoverFiles(root, warn, full));
    } else if (entry.isFile() && (markdownExtensions.has(extension(full)) || htmlExtensions.has(extension(full)))) {
      files.push(full);
    }
  }
  return files;
}

export function imageMime(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(buffer.toString('latin1', 0, 6))) return 'image/gif';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.toString('latin1', 4, 8) === 'ftyp' && /^(avif|avis)$/.test(buffer.toString('latin1', 8, 12))) return 'image/avif';
  if (buffer.length >= 14 && buffer.toString('latin1', 0, 2) === 'BM' && buffer.readUInt32LE(6) === 0) return 'image/bmp';
  if (buffer.subarray(0, 4).equals(Buffer.from('00000100', 'hex'))) return 'image/x-icon';
  if (/^\s*(<\?xml\b[^>]*\?>\s*)?(<!DOCTYPE\b[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(buffer.toString('utf8', 0, 1024))) return 'image/svg+xml';
}

export async function readImage(root, docPath, href) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return;
  let name;
  try {
    name = decodeURIComponent(href.split(/[?#]/, 1)[0]).replace(/^\/files\//, '');
  } catch {
    return;
  }
  if (name.includes('\\') || name.includes('\0') || !imageExtensions.has(extension(name)) || isAbsolute(name)) return;
  const dirs = new Set([root, dirname(docPath)]);
  for (const dir of dirs) {
    const path = resolve(dir, name);
    if (!isInside(root, path) || relative(root, path).split(sep).some(isHidden)) continue;
    try {
      const buf = await readFileFrom(root, path);
      const mime = imageMime(buf);
      if (mime) return `data:${mime};base64,${buf.toString('base64')}`;
    } catch (error) {
      if (error.code !== 'ENOENT') return;
    }
  }
}

export async function checkDestination(dir) {
  const stat = await checkPath(dir, resolve(dir, sep));
  if (stat && (!stat.isDirectory() || (await readdir(dir)).length)) {
    throw new Error(`Import destination must be an empty directory: ${dir}`);
  }
}

export async function writeWorkspace(dir, pages, manifest, threads) {
  await checkDestination(dir);
  await mkdir(dir, { recursive: true });
  const state = join(dir, '.visual-canvas');
  await mkdir(state, { mode: 0o700 });
  const created = [];
  const write = async (path, value, mode) => {
    const handle = await open(path, 'wx', mode);
    created.push(path);
    try {
      await handle.writeFile(value);
    } finally {
      await handle.close();
    }
  };

  try {
    for (const page of pages) await write(join(dir, page.file), page.html);
    await write(join(state, 'threads.json'), JSON.stringify({ threads }, null, 2) + '\n', 0o600);
    await write(join(dir, 'canvas.json'), JSON.stringify(manifest, null, 2) + '\n');
  } catch (error) {
    await Promise.allSettled(created.map((path) => unlink(path)));
    await rmdir(state).catch(() => {});
    throw error;
  }
}

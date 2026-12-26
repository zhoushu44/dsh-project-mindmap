import { isUtf8 } from 'node:buffer';
import { constants, lstat, open, opendir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { parseNote } from './notes.mjs';

const MAX_FILES = 3000;
const MAX_ENTRIES = 30_000;
export const MAX_BYTES = 1024 * 1024;
const SEARCH_BYTES = 32 * MAX_BYTES;
const SAFE_OPEN = (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
const noteName = /\.(?:md|markdown|txt)$/i;
const skipped = new Set(['node_modules', '__pycache__', '$recycle.bin', 'system volume information']);
const device = /^(?:con(?:in\$|out\$)?|prn|aux|nul|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i;
const control = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;

// 文件身份在读取/保存之间被替换或不再是普通文件，由上层按版本冲突处理。
const conflictError = message => Object.assign(new Error(message), { code: 'CONFLICT' });

// 扫描与直接读取使用同一组名称规则，路径只允许以 / 分隔。
function allowed(name) {
  return name && !name.startsWith('.') && !skipped.has(name.toLowerCase())
    && !/[\\/:*?"<>|\x00-\x1f]|[. ]$/.test(name) && !device.test(name);
}

function ioError(error) {
  if (!error.code || error.code === 'CONFLICT') return error;
  if (error.code === 'ENOENT') return new Error('知识库目录或笔记不存在');
  if (['EACCES', 'EPERM'].includes(error.code)) return new Error('没有读取知识库目录或笔记的权限');
  return new Error('无法读取知识库目录或笔记');
}

export async function checkDirectory(dir) {
  const info = await lstat(dir);
  const actual = info.isDirectory() && !info.isSymbolicLink() && await realpath(dir);
  if (!actual || path.relative(dir, actual)) {
    throw new Error('知识库只支持普通目录，不允许符号链接或目录联接');
  }
  return actual;
}

export function localDirectory(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || /^[\\/]{2}|\0/.test(root)
    || (process.platform === 'win32' && !/^[a-z]:[\\/][^:]*$/i.test(root))) {
    throw new Error('知识库必须是本地绝对目录');
  }
  const dir = path.resolve(root);
  if (dir === path.parse(dir).root) throw new Error('不能使用磁盘根目录作为知识库');
  return dir;
}

async function libraryRoot(root) {
  const dir = localDirectory(root);
  await checkDirectory(dir).catch(error => { throw ioError(error); });
  return dir;
}

// 硬链接无法确认其他名字是否位于库内，按非普通笔记处理。
export const ordinaryFile = info => info.isFile() && info.nlink === 1n;

async function listFiles(base) {
  const files = [];
  const dirs = [''];
  let entries = 0;
  let truncated = false;
  // 流式广度优先，先列顶层笔记；即使全是非笔记文件也有遍历上限。
  walk: for (const dir of dirs) {
    const current = path.join(base, dir);
    try {
      if (dir) await checkDirectory(current);
      for await (const item of await opendir(current)) {
        if (++entries > MAX_ENTRIES) {
          truncated = true;
          break walk;
        }
        if (!allowed(item.name) || item.isSymbolicLink()) continue;
        const relative = dir ? `${dir}/${item.name}` : item.name;
        if (item.isDirectory()) {
          dirs.push(relative);
        } else if (item.isFile() && noteName.test(item.name)) {
          const info = await lstat(path.join(current, item.name), { bigint: true }).catch(() => null);
          if (!info) truncated = true;
          if (!info || !ordinaryFile(info)) continue;
          if (files.length === MAX_FILES) {
            truncated = true;
            break walk;
          }
          files.push(relative);
        }
      }
    } catch (error) {
      if (!dir) throw ioError(error);
      truncated = true;
    }
  }
  return { files: files.sort(), truncated };
}

export async function scan(root) {
  return listFiles(await libraryRoot(root));
}

// 读取前核对已打开的文件身份和真实路径；不使用可能随文件增长而超限的 readFile。
async function readCheckedHandle(file, target, before, budget) {
  const info = await file.stat({ bigint: true });
  const actual = await realpath(target);
  if (!ordinaryFile(info) || info.dev !== before.dev || info.ino !== before.ino
    || path.relative(target, actual)) throw conflictError('笔记路径已变化或包含链接');
  const size = Number(info.size);
  if (size > MAX_BYTES) throw new Error('单篇笔记不能超过 1 MiB');
  if (budget) {
    if (size > budget.remaining) throw new Error('超出本次搜索读取上限');
    budget.remaining -= size;
  }
  const data = Buffer.alloc(size);
  for (let offset = 0; offset < size;) {
    const { bytesRead } = await file.read(data, offset, size - offset, offset);
    if (!bytesRead) throw conflictError('读取时笔记已变化，请重试');
    offset += bytesRead;
  }
  const after = await file.stat({ bigint: true });
  if (after.size !== info.size || after.mtimeNs !== info.mtimeNs || !ordinaryFile(after)) {
    throw conflictError('读取时笔记已变化，请重试');
  }
  return { data, info, target: actual };
}

// 只接受内部已校验的绝对目标。保存时临时件和备份也用同一个有界读取器核对。
export async function readCheckedFile(target, { budget, writable = false } = {}) {
  const before = await lstat(target, { bigint: true });
  if (!ordinaryFile(before)) throw conflictError('只能读取普通笔记文件，不支持目录或链接');
  if (before.size > MAX_BYTES) throw new Error('单篇笔记不能超过 1 MiB');
  // 可改名不等于可写。既检查只读位，也用不创建、不截断的打开方式核实实际权限。
  if (writable && !(before.mode & 0o222n)) throw new Error('笔记为只读，无法保存');
  const file = await open(target, (writable ? constants.O_RDWR : constants.O_RDONLY) | SAFE_OPEN);
  try {
    return await readCheckedHandle(file, target, before, budget);
  } finally {
    await file.close();
  }
}

async function readBytes(base, relative, options) {
  const parts = typeof relative === 'string' ? relative.split('/') : [];
  if (!parts.length || !parts.every(allowed) || !noteName.test(parts.at(-1))) {
    throw new Error('请使用库内非隐藏的相对 .md、.markdown 或 .txt 路径，以 / 分隔');
  }
  let dir = base;
  for (const part of parts.slice(0, -1)) {
    dir = path.join(dir, part);
    const info = await lstat(dir);
    if (!info.isDirectory() || info.isSymbolicLink()) throw conflictError('不允许通过链接或非目录读取笔记');
  }
  return readCheckedFile(path.join(base, relative), options);
}

// 只校验库内相对路径并解析目标，不碰磁盘内容；供新建笔记用。
export async function resolveNewPath(root, relative) {
  const base = await checkDirectory(localDirectory(root)).catch(error => { throw ioError(error); });
  const parts = typeof relative === 'string' ? relative.split('/') : [];
  if (!parts.length || !parts.every(allowed) || !noteName.test(parts.at(-1))) {
    throw new Error('请使用库内非隐藏的相对 .md、.markdown 或 .txt 路径，以 / 分隔');
  }
  let dir = base;
  for (const part of parts.slice(0, -1)) {
    dir = path.join(dir, part);
    const info = await lstat(dir).catch(() => null);
    if (!info) throw new Error('目标文件夹不存在，请先在已有目录里新建笔记');
    if (!info.isDirectory() || info.isSymbolicLink()) throw conflictError('不允许通过链接或非目录写入笔记');
  }
  return { base, dir, target: path.join(base, relative) };
}

export async function readNoteBytes(root, relative, writable = false) {
  const base = await checkDirectory(localDirectory(root));
  return { base, ...await readBytes(base, relative, { writable }) };
}

async function readParsed(base, relative, budget) {
  const { data } = await readBytes(base, relative, { budget });
  if (!isUtf8(data)) throw new Error('笔记不是 UTF-8 文本，无法读取');
  const raw = data.toString('utf8');
  if (control.test(raw)) throw new Error('笔记包含控制字符，不是可读的 UTF-8 文本');
  return parseNote(raw);
}

export async function readNote(root, relative) {
  const base = await libraryRoot(root);
  try {
    return { path: relative, ...await readParsed(base, relative) };
  } catch (error) {
    throw ioError(error);
  }
}

function excerpt(text, index) {
  const start = Math.max(0, index - 48);
  const end = start + 180;
  return (start ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ').trim()
    + (end < text.length ? '…' : '');
}

export async function search(root, query, limit = 12) {
  if (typeof query !== 'string') throw new Error('搜索关键词必须是文字');
  if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('搜索条数必须是非负整数');
  const needle = query.trim().toLowerCase();
  if (!needle) return { hits: [], truncated: false };
  const base = await libraryRoot(root);
  const listing = await listFiles(base);
  let truncated = listing.truncated;
  const budget = { remaining: SEARCH_BYTES };
  const hits = [];
  // 先为文件名命中的笔记分配读取预算，再查其余笔记的一级标题和正文。
  const candidates = listing.files.map(relative => {
    const title = path.posix.parse(relative).name;
    const name = title.toLowerCase();
    const rank = name === needle ? 0 : name.startsWith(needle) ? 1 : name.includes(needle) ? 2 : 3;
    return { relative, title, rank };
  }).sort((a, b) => a.rank - b.rank);
  for (const { relative, title, rank } of candidates) {
    if (!budget.remaining) {
      truncated = true;
      break;
    }
    try {
      const { text, isMap } = await readParsed(base, relative, budget);
      const lower = text.toLowerCase();
      const index = lower.indexOf(needle);
      if (index < 0 && rank === 3) continue;
      const heading = !isMap && /^ {0,3}#[ \t]+(.+)$/m.exec(lower)?.[1].includes(needle);
      const snippet = index < 0 ? excerpt(`${title} ${text.slice(0, 180)}`, 0) : excerpt(text, index);
      hits.push({ path: relative, snippet, rank: rank === 3 && !heading ? 4 : rank });
    } catch {
      // 超限、离线或扫描后被替换的单篇笔记不影响其他结果。
      truncated = true;
    }
  }
  hits.sort((a, b) => a.rank - b.rank);
  return {
    hits: hits.slice(0, limit).map(({ path, snippet }) => ({ path, snippet })),
    truncated: truncated || hits.length > limit,
  };
}

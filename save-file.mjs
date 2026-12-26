import { isUtf8 } from 'node:buffer';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { mkdir, open, readdir } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  checkDirectory, localDirectory, MAX_BYTES, ordinaryFile, readCheckedFile, readNoteBytes, resolveNewPath,
} from './library.mjs';

const locks = new Map();
const KEEP = 20;
const backupName = /^(dsh-v1-\d{13}-[a-f0-9]{12})-([a-f0-9]{32})-([a-f0-9]{16})\.bak$/;
const binary = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const digest = (prefix, data = '') => createHash('sha256').update(prefix).update('\0').update(data).digest('hex');
const key = target => process.platform === 'win32' ? target.toLowerCase() : target;

function conflict(cause, message = '笔记已变化，请重新打开后再保存') {
  return Object.assign(new Error(message, { cause }), { code: 'CONFLICT' });
}

// 原本已校验通过，提交时却不是普通笔记（或路径消失）即视为冲突。保留实际 I/O 错误。
function changedOrIO(error) {
  return !error.code || ['ENOENT', 'ENOTDIR', 'EISDIR', 'ELOOP', 'ESTALE'].includes(error.code)
    ? conflict(error) : error;
}

function cancelled(signal) {
  if (signal?.aborted) {
    throw Object.assign(new Error('已取消保存笔记'), { name: 'AbortError', code: 'ABORT_ERR' });
  }
}

function failure(error, action) {
  if (error?.code === 'CONFLICT') return conflict(error, error.message || undefined);
  const reason = {
    ENOENT: '目录或文件不存在', ENOTDIR: '目录无效', EEXIST: '文件已存在',
    EACCES: '权限不足', EPERM: '没有权限或文件正在使用', EROFS: '文件系统只读',
    EBUSY: '文件正在使用', ENOSPC: '磁盘空间不足',
  }[error?.code];
  if (!reason && error instanceof Error && /\p{Script=Han}/u.test(error.message) && !error.syscall) return error;
  return new Error(reason ? `${action}：${reason}` : action, { cause: error });
}

function validateText(raw) {
  if (typeof raw !== 'string' || !raw.isWellFormed()) throw new Error('笔记内容必须是有效的 UTF-8 文本');
  if (Buffer.byteLength(raw) > MAX_BYTES) throw new Error('单篇笔记不能超过 1 MiB');
  if (binary.test(raw)) throw new Error('不支持编辑二进制笔记');
}

function sameFile(a, b) {
  return ordinaryFile(b) && a.dev === b.dev && a.ino === b.ino && a.birthtimeNs === b.birthtimeNs;
}

// 操作前最后一次核对绝对路径、文件身份和版本；到 rename/unlink 之间不再让出事件循环。
function checkCurrent({ target, info }) {
  if (!path.isAbsolute(target) || path.relative(target, fs.realpathSync.native(target))) throw conflict();
  const current = fs.lstatSync(target, { bigint: true });
  if (!sameFile(info, current) || info.size !== current.size || info.mtimeNs !== current.mtimeNs
      || info.ctimeNs !== current.ctimeNs || info.mode !== current.mode) throw conflict();
}

async function snapshot(root, relative, expected) {
  const source = await readNoteBytes(root, relative, expected !== undefined);
  checkCurrent(source);
  const { base, target, info, data } = source;
  const revision = digest(JSON.stringify([base, target, info.dev, info.ino, info.birthtimeNs,
    info.mtimeNs, info.ctimeNs, info.mode].map(String)), data);
  if (expected !== undefined && revision !== expected) throw conflict();
  if (!isUtf8(data)) throw new Error('笔记不是有效的 UTF-8 文本，不能编辑');
  // Buffer.toString 不剥离 BOM，不改写 CRLF，也不解析笔记结构。
  const raw = data.toString('utf8');
  validateText(raw);
  return { ...source, raw, revision };
}

export async function readSource(root, relative) {
  try {
    const { raw, revision } = await snapshot(root, relative);
    return { raw, revision };
  } catch (error) {
    throw failure(error, '无法读取笔记原文');
  }
}

function within(base, target) {
  const relative = path.relative(base, target);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

// 逐级核对后再创建下一层；不能让 recursive mkdir 穿过目录联接创建库外目录。
async function backupGroup(backupDir, { base, target }) {
  const dir = localDirectory(backupDir);
  if (within(base, dir) || within(dir, base)) throw new Error('备份目录必须与知识库分开');
  const group = path.join(dir, `note-${digest(key(target)).slice(0, 32)}`);
  const missing = [];
  let parent = group;
  while (true) {
    try {
      await checkDirectory(parent);
      break;
    } catch (error) {
      if (error.code !== 'ENOENT' || parent === path.dirname(parent)) throw error;
      missing.push(parent);
      parent = path.dirname(parent);
    }
  }
  for (const next of missing.reverse()) {
    await mkdir(next, { mode: 0o700 }).catch(e => { if (e.code !== 'EEXIST') throw e; });
    await checkDirectory(next);
  }
  return group;
}

function removeOwned(record) {
  checkCurrent(record);
  fs.unlinkSync(record.target);
}

// 文件名先核对分组，避免无关文件占用保留名额；只对待清理的文件复读核对原始字节。
const stamp = (group, id, checksum) => digest(`${key(group)}\0${id}`, checksum).slice(0, 16);

async function prune(backup) {
  const group = path.dirname(backup.target);
  await checkDirectory(group);
  const names = (await readdir(group)).filter(name => {
    const match = backupName.exec(name);
    return match && name !== path.basename(backup.target) && match[3] === stamp(group, match[1], match[2]);
  }).sort().reverse();
  for (const name of names.slice(KEEP - 1)) {
    try {
      const [, id, checksum] = backupName.exec(name);
      const target = path.join(group, name);
      const file = await readCheckedFile(target);
      if (path.relative(target, file.target) || checksum !== digest(id, file.data).slice(0, 32)) continue;
      removeOwned(file);
    } catch {
      // 旧备份被移动、被占用或变成链接时不删，不影响已提交的保存。
    }
  }
}

async function createExclusive(dir, name, data, mode = 0o600) {
  const target = path.join(dir, name);
  await checkDirectory(dir);
  const file = await open(target, 'wx', 0o600);
  let info;
  try {
    try {
      info = await file.stat({ bigint: true });
      checkCurrent({ target, info });
      await file.writeFile(data);
      if (process.platform !== 'win32' && mode !== 0o600) await file.chmod(mode);
      await file.sync();
    } finally {
      await file.close();
    }
    const record = await readCheckedFile(target);
    if (!sameFile(info, record.info) || !data.equals(record.data)) throw new Error('保存文件写入核对失败');
    return record;
  } catch (error) {
    try {
      const current = await readCheckedFile(target);
      if (info && sameFile(info, current.info) && current.data.equals(data.subarray(0, current.data.length))) {
        removeOwned(current);
      }
    } catch { /* 不删除无法确认身份的文件 */ }
    throw error;
  }
}

async function makeBackup(dir, source) {
  try {
    const group = await backupGroup(dir, source);
    const id = `dsh-v1-${Date.now()}-${randomBytes(6).toString('hex')}`;
    const checksum = digest(id, source.data).slice(0, 32);
    const name = `${id}-${checksum}-${stamp(group, id, checksum)}.bak`;
    return await createExclusive(group, name, source.data);
  } catch (error) {
    throw new Error(`备份失败，未替换笔记：${failure(error, '无法创建备份').message}`, { cause: error });
  }
}

async function recheck(record) {
  checkCurrent(record);
  const current = await readCheckedFile(record.target);
  if (!sameFile(record.info, current.info) || !record.data.equals(current.data)) throw conflict();
}

async function commit(options, source, stage, backup) {
  const { root, path: relative, guard, signal } = options;
  for (let attempt = 0; ; attempt++) {
    cancelled(signal);
    if (guard) await guard();
    cancelled(signal);
    try {
      await recheck(backup);
      await recheck(stage);
      const latest = await snapshot(root, relative, source.revision);
      if (latest.target !== source.target || path.dirname(stage.target) !== path.dirname(latest.target)) throw conflict();
      checkCurrent(backup);
      checkCurrent(stage);
      checkCurrent(latest);
      cancelled(signal);
      fs.renameSync(stage.target, latest.target);
      return;
    } catch (error) {
      if (process.platform === 'win32' && attempt < 4 && ['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) {
        await delay(25 * 2 ** attempt);
        continue; // Windows 占用时不能只重试 rename，guard、备份、临时件、原件和取消都要重验。
      }
      throw changedOrIO(error);
    }
  }
}

async function saveLocked(options) {
  const { root, path: relative, revision, backupDir, transform, signal } = options;
  cancelled(signal);
  const source = await snapshot(root, relative, revision);
  cancelled(signal);
  const raw = transform(source.raw);
  if (raw instanceof Promise) {
    raw.catch(() => {});
    throw new Error('笔记修改函数必须同步返回完整原文');
  }
  validateText(raw);
  cancelled(signal);
  if (raw === source.raw) return { raw, revision, backup: null };

  const backup = await makeBackup(backupDir, source);
  let stage;
  let committed = false;
  try {
    cancelled(signal);
    const dir = path.dirname(source.target);
    stage = await createExclusive(dir, `.dsh-${randomBytes(16).toString('hex')}.tmp`,
      Buffer.from(raw, 'utf8'), Number(source.info.mode & 0o777n));
    await commit(options, source, stage, backup);
    committed = true;
    // 替换后若出现无效 UTF-8、超限文件或链接，同样是刚提交的版本已变化，不可重写回滚。
    const saved = await snapshot(root, relative).catch(error => { throw changedOrIO(error); });
    if (saved.target !== source.target || !sameFile(stage.info, saved.info) || saved.raw !== raw) throw conflict();
    return { raw: saved.raw, revision: saved.revision, backup: backup.target };
  } finally {
    if (committed) {
      await prune(backup).catch(() => {});
    } else {
      for (const record of [stage, backup]) {
        if (!record) continue;
        try { removeOwned(record); } catch { /* 身份或版本已变化，宁可留下也不误删 */ }
      }
    }
  }
}

export async function saveSource(options) {
  try {
    const { root, path: relative, revision, backupDir, transform, guard, signal } = options ?? {};
    cancelled(signal);
    if (typeof revision !== 'string' || !revision) throw conflict();
    if (typeof relative !== 'string') throw new Error('请提供库内笔记相对路径');
    if (typeof transform !== 'function' || guard != null && typeof guard !== 'function') {
      throw new Error('笔记修改函数或保存检查无效');
    }
    // 锁按绝对目标而不是库名分组，嵌套知识库指向同一文件时也必须排队。
    const target = key(path.join(localDirectory(root), relative));
    const prior = locks.get(target) ?? Promise.resolve();
    const job = prior.then(() => saveLocked({ root, path: relative, revision, backupDir, transform, guard, signal }));
    const tail = job.catch(() => {});
    locks.set(target, tail);
    try {
      return await job;
    } finally {
      if (locks.get(target) === tail) locks.delete(target);
    }
  } catch (error) {
    if (error?.code === 'ENOENT') throw conflict(error);
    throw failure(error, '无法保存笔记');
  }
}

/**
 * 新建一篇笔记。只在库内、目标不存在时创建，不覆盖已有文件，也不留临时件。
 * @param options { root, path, content, signal }
 * @returns { path, revision, backup: null }
 */
export async function createNote(options) {
  const { root, path: relative, content, signal } = options ?? {};
  try {
    cancelled(signal);
    if (typeof relative !== 'string') throw new Error('请提供库内笔记相对路径');
    validateText(content);
    const { dir, target } = await resolveNewPath(root, relative);
    cancelled(signal);
    const record = await createExclusive(dir, path.basename(target), Buffer.from(content, 'utf8'));
    cancelled(signal);
    const saved = await snapshot(root, relative);
    if (!sameFile(record.info, saved.info) || saved.raw !== content) throw conflict();
    return { path: relative, revision: saved.revision, backup: null };
  } catch (error) {
    if (error?.code === 'EEXIST') throw new Error('同名笔记已存在，请换一个文件名');
    throw failure(error, '无法新建笔记');
  }
}

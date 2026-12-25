import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, realpath, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const windows = process.platform === 'win32';
const pathKey = value => windows ? value.toLowerCase() : value;
const pending = new Map();

function absolute(value) {
  // Windows 的 \folder 没有盘符，不能作为稳定的工作区标识。
  return typeof value === 'string' && !/[\x00-\x1f]/.test(value) && path.isAbsolute(value)
    && (!windows || path.parse(value).root.length > 1);
}

function localRoot(value) {
  if (!absolute(value) || /^[\\/]{2}/.test(value) || (windows && !/^[a-z]:[\\/]/i.test(value))) {
    throw new Error('知识库必须是本地绝对目录，不支持网络或设备路径');
  }
  const root = path.resolve(value);
  if (root === path.parse(root).root) throw new Error('不能将磁盘根目录绑定为知识库');
  return root;
}

function binding(value) {
  const root = localRoot(value?.root);
  const main = value.main;
  if (main !== '' && (typeof main !== 'string' || /[\\:\x00-\x1f]/.test(main)
    || main.split('/').some(part => !part || /[. ]$/.test(part))
    || !['.md', '.txt', '.markdown'].includes(path.posix.extname(main).toLowerCase()))) {
    throw new Error('主文件须为用 / 分隔的相对 .md、.txt 或 .markdown 路径，或留空自动选择');
  }
  return { root, main };
}

// 只有插件专用目录下、由本模块生成的单层文件名能进入写入、替换和删除路径。
function configPath(dir, name) {
  const file = path.resolve(dir, name);
  if (path.dirname(file) !== dir || path.basename(file) !== name) throw new Error('绑定文件路径越界');
  return file;
}

// Windows 上其他进程读写同一配置时，文件可能短暂被占用；不先删旧文件。
async function withRetry(operation) {
  for (let delay = 8; ; delay *= 2) {
    try {
      return await operation();
    } catch (error) {
      if (!windows || delay > 128 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      await wait(delay);
    }
  }
}

async function save(dir, file, data) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temp = configPath(dir, `${randomUUID()}.tmp`);
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(`${JSON.stringify(data)}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await withRetry(() => rename(temp, file));
  } catch (error) {
    await withRetry(() => unlink(temp)).catch(() => {});
    throw error;
  }
}

export function createStore(dir) {
  if (typeof dir !== 'string' || !dir) throw new TypeError('需指定插件配置目录');
  const folder = path.resolve(dir);

  // 同进程的多个实例按工作区排队，不阻塞其他项目。跨进程靠同目录原子替换。
  async function run(cwd, operation) {
    if (!absolute(cwd)) throw new Error('工作区必须是绝对路径');
    const id = createHash('sha256').update(pathKey(path.resolve(cwd))).digest('hex');
    const file = configPath(folder, `${id}.json`);
    const key = pathKey(file);
    const next = () => operation(file);
    const job = (pending.get(key) ?? Promise.resolve()).then(next, next);
    pending.set(key, job);
    try {
      return await job;
    } finally {
      if (pending.get(key) === job) pending.delete(key);
    }
  }

  return {
    async get(cwd) {
      return run(cwd, async file => {
        let raw;
        try {
          raw = await withRetry(() => readFile(file, 'utf8'));
        } catch (error) {
          if (error.code === 'ENOENT') return null;
          throw error;
        }
        // 只读配置；即使知识库暂时离线，仍可查看或解除绑定。
        try {
          return binding(JSON.parse(raw));
        } catch (error) {
          throw new Error('知识库绑定配置损坏，请重新绑定或解绑', { cause: error });
        }
      });
    },

    async set(cwd, value) {
      const data = binding(value);
      return run(cwd, async file => {
        const info = await lstat(data.root);
        if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('知识库须为普通目录，不能是文件或链接');
        // 落库的是规范化后的真实路径，避免 8.3 短名、目录联接或大小写别名留在绑定里。
        const stored = { root: localRoot(await realpath(data.root)), main: data.main };
        await save(folder, file, stored);
        return stored;
      });
    },

    async remove(cwd) {
      return run(cwd, async file => {
        try {
          await withRetry(() => unlink(file));
          return true;
        } catch (error) {
          if (error.code === 'ENOENT') return false;
          throw error;
        }
      });
    },
  };
}

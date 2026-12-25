import { posix, win32 } from 'node:path';

const extension = /\.(?:md|markdown|txt)$/i;
const unsafe = /[\\:*?"<>|\x00-\x1f]|^\/|\/$|\/\//;
const relative = /(?:^|\/)\.{1,2}(?:\/|$)/;

// undefined 是没有候选，null 是同一优先级有多个候选，不能继续降级猜测。
function makeIndex() {
  const exact = new Map(), folded = new Map();
  function put(map, key, file) {
    if (!map.has(key)) map.set(key, file);
    else if (map.get(key) !== file) map.set(key, null);
  }
  return {
    add(key, file) {
      put(exact, key, file);
      put(folded, key.toLowerCase(), file);
    },
    get(key) {
      return exact.has(key) ? exact.get(key) : folded.get(key.toLowerCase());
    },
  };
}

function target(reference) {
  if (typeof reference !== 'string' || /[\x00-\x1f]/.test(reference)) return '';
  let ref = reference.trim();
  if (ref.startsWith('[[') || ref.startsWith('![[')) {
    if (!ref.endsWith(']]')) return '';
    ref = ref.slice(ref.startsWith('!') ? 3 : 2, -2);
    if (ref.includes('[[') || ref.includes(']]')) return '';
  }
  // 表格中的别名可写为 \|；只处理字面文件名，不解析 URL 或解码百分号。
  return ref.split(/#|\\?\|/, 1)[0].trim();
}

/** 为一篇笔记创建一次解析器，供全部节点复用。只返回扫描清单中的原始路径。 */
export function linkResolver(files, from = '') {
  if (typeof from !== 'string' || unsafe.test(from) || relative.test(from)) return () => null;
  const dir = from.slice(0, from.lastIndexOf('/') + 1);
  const paths = makeIndex(), names = makeIndex();
  function add(key, file) {
    paths.add(key, file);
    names.add(posix.basename(key), file);
  }
  for (const file of files) {
    if (unsafe.test(file) || relative.test(file) || !extension.test(file)) continue;
    add(file, file);
    const stem = file.replace(extension, '');
    // 形如「资料.txt.md」的笔记不能盖过显式的「资料.txt」。
    if (!extension.test(stem)) add(stem, file);
  }

  return reference => {
    const ref = target(reference);
    if (!ref || unsafe.test(ref) || /(?:^|\/)\.{1,2}$/.test(ref)) return null;
    if (relative.test(ref)) {
      // 用相对路径规范化，保留越过库根的 ../，不允许退回短名查找。
      const path = posix.normalize(dir + ref);
      return path.startsWith('../') ? null : paths.get(path) ?? null;
    }
    if (dir) {
      const local = paths.get(dir + ref);
      if (local !== undefined) return local;
    }
    const root = paths.get(ref);
    if (root !== undefined) return root;
    return ref.includes('/') ? null : names.get(ref) ?? null;
  };
}

/** 只在库根找约定的主文件；否则沿用 scan 的顺序。 */
export function suggestMain(root, files) {
  const top = makeIndex();
  for (const file of files) {
    if (!file.includes('/')) top.add(file, file);
  }
  return top.get(`${win32.basename(root)}.md`) ?? top.get('README.md')
    ?? top.get('index.md') ?? files[0] ?? '';
}

// 浏览器本地草稿，只用于恢复尚未保存的修改；与磁盘版本绑定，不写入知识库目录。
function draftKey(cwd, path) {
  return `dsh-mindmap:draft:v1:${cwd}\u0000${path}`;
}

function loadDraft(cwd, path) {
  try {
    const raw = globalThis.localStorage?.getItem(draftKey(cwd, path));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value.revision !== 'string' || !validDraft(value.value)) return null;
    return value;
  } catch { return null; }
}

// 本地存储可能被写坏或来自旧版本，恢复前先确认结构可用，避免面板白屏。
function validDraft(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.kind === 'map') {
    return !!value.tree && typeof value.tree === 'object' && typeof value.tree.id === 'string'
      && Array.isArray(value.tree.children);
  }
  return value.kind === 'text' && typeof value.text === 'string';
}

function saveDraft(cwd, path, revision, value) {
  try {
    if (!globalThis.localStorage) return;
    globalThis.localStorage.setItem(draftKey(cwd, path), JSON.stringify({ revision, value }));
  } catch { /* 本地存储不可用时仅保留内存草稿 */ }
}

function clearDraft(cwd, path) {
  try { globalThis.localStorage?.removeItem(draftKey(cwd, path)); } catch { /* 忽略清理失败 */ }
}

// 与后端标题规则一致，供常驻节点编辑框即时校验。
function validNodeTitle(value, node) {
  return typeof value === 'string' && value.length <= 256 && !!value.trim() && value.isWellFormed() &&
    !/[\x00-\x1f\x7f\u2028\u2029]|\[\[|\]\]|^\s*(?:`{3}|~{3})/.test(value) &&
    !(node?.link && /[\[\]]/.test(value));
}

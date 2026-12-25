// 在 panel.js 的 factory 中使用。只按编号定位，不按标题或链接猜测。
function findNode(tree, id) {
  if (typeof id !== 'string' || !id) return null;
  const seen = new Set();
  function visit(node) {
    if (!node || seen.has(node)) return null;
    if (node.id === id) return node;
    seen.add(node);
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        const hit = visit(child);
        if (hit) return hit;
      }
    }
    return null;
  }
  return visit(tree);
}

function changeNode(tree, id, action, value) {
  const uuid = /^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[\da-f]{32})$/i;
  const uuid4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
  const ids = new Set();
  let target;

  function checkId(key, fresh = false) {
    if (typeof key !== 'string' || !(fresh ? uuid4 : uuid).test(key)) {
      throw new Error(fresh ? '新节点编号必须是 UUID v4。' : '节点编号无效。');
    }
    if (ids.has(key.toLowerCase())) throw new Error('节点编号重复。');
  }

  // 与写回时的限制一致，避免把显示文字误写成双链或 Markdown 围栏。
  function checkTitle(text, link) {
    if (typeof text !== 'string' || text.length > 256 || !text.trim()) {
      throw new Error('节点标题须为 1 到 256 个字符，不能全是空白。');
    }
    if (!text.isWellFormed() || /[\x00-\x1f\x7f\u2028\u2029]/.test(text)) {
      throw new Error('节点标题不能包含换行、控制字符或无效字符。');
    }
    if (link && /[\[\]]/.test(text)) throw new Error('关联节点标题不能包含 [ 或 ]。');
    if (/\[\[|\]\]/.test(text)) throw new Error('节点标题不能包含 [[ 或 ]]。');
    if (/^\s*(?:`{3}|~{3})/.test(text)) throw new Error('节点标题不能以 ``` 或 ~~~ 开头。');
  }

  // 找到目标后仍要检查整棵树，包括其他分支里的重复编号。根计为第 1 层。
  function visit(node, parent, index, depth) {
    if (depth > 32) throw new Error('导图最多支持 32 层。');
    if (ids.size >= 1000) throw new Error('导图最多支持 1000 个节点。');
    if (!node || !Array.isArray(node.children) || (node.locked !== undefined && node.locked !== true)
        || (node.link !== undefined && typeof node.link !== 'string')) throw new Error('导图节点格式无效。');
    checkId(node.id);
    ids.add(node.id.toLowerCase());
    checkTitle(node.title, node.link);
    const entry = { node, parent, index, depth };
    if (node.id === id) target = entry;
    for (let i = 0; i < node.children.length; i++) visit(node.children[i], entry, i, depth + 1);
  }

  // 只替换变更节点和它到根的路径。移动节点时连同子树复用原对象。
  function replace(entry, patch, activeId = id) {
    let next = { ...entry.node, ...patch };
    while (entry.parent) {
      const { parent, index } = entry;
      next = { ...parent.node, children: parent.node.children.with(index, next) };
      entry = parent;
    }
    return { tree: next, activeId };
  }

  checkId(id);
  visit(tree, null, 0, 1);
  if (!target) throw new Error('未找到该节点。');
  const { node, parent, index } = target;

  if (action === 'rename') {
    if (node.locked) throw new Error('节点标题已锁定，不能改名。');
    checkTitle(value, node.link);
    return value === node.title ? { tree, activeId: id } : replace(target, { title: value });
  }
  if (action === 'child' || action === 'sibling') {
    const owner = action === 'child' ? target : parent;
    if (!owner) throw new Error('根节点不能添加同级节点。');
    if (owner.depth >= 32) throw new Error('导图最多支持 32 层。');
    if (ids.size >= 1000) throw new Error('导图最多支持 1000 个节点。');
    checkId(value, true);
    const list = owner.node.children;
    const at = action === 'child' ? list.length : index + 1;
    const children = list.toSpliced(at, 0, { id: value, title: '新主题', children: [] });
    return replace(owner, { children }, value);
  }
  if (action === 'delete') {
    if (!parent) throw new Error('不能删除根节点。');
    const hasLock = n => n.locked || n.children.some(hasLock);
    if (hasLock(node)) throw new Error('不能删除锁定节点或包含锁定节点的分支。');
    return replace(parent, { children: parent.node.children.toSpliced(index, 1) }, parent.node.id);
  }
  if (action === 'up' || action === 'down') {
    const to = index + (action === 'up' ? -1 : 1);
    if (!parent || to < 0 || to >= parent.node.children.length) return { tree, activeId: id };
    const children = parent.node.children.slice();
    [children[index], children[to]] = [children[to], node];
    return replace(parent, { children });
  }
  throw new Error('不支持的节点操作。');
}

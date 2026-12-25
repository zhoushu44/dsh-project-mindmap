import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// 与面板一样在严格模式的 factory 内拼接源码，不注入模块系统、浏览器 API 或 UUID 生成器。
const source = readFileSync(new URL('./node-ops.js', import.meta.url), 'utf8');
const { changeNode, findNode } = vm.runInNewContext(`(function factory() {
  'use strict';
  const id = 'panel';
  ${source}
  return { changeNode, findNode };
})()`, {}, { filename: 'node-ops.js' });

const uid = n => `abcd1234-1234-4abc-8abc-${String(n).padStart(12, '0')}`;
const node = (n, children = [], extra = {}) => Object.freeze({
  id: uid(n), title: '同名', children: Object.freeze(children), ...extra,
});
const leaf = node(3);
const branch = node(2, [leaf], { link: '目录/目标.md' });
const other = node(4);
const root = node(1, [branch, other]);

test('按编号查找根和重名分支下的原对象，空树、过期选择和非编号不匹配', () => {
  assert.equal(findNode(root, root.id), root);
  assert.equal(findNode(root, leaf.id), leaf);
  assert.equal(findNode(root, other.id), other);
  for (const id of [undefined, '', uid(99), '同名', branch.link]) assert.equal(findNode(root, id), null);
  assert.equal(findNode(null, leaf.id), null);
});

test('改名保留首尾空格、链接、子树和未编辑的分支；同名提交不产生脏树', () => {
  const { tree, activeId } = changeNode(root, branch.id, 'rename', '  新名称 ');
  assert.equal(activeId, branch.id);
  assert.notEqual(tree, root);
  assert.notEqual(tree.children, root.children);
  assert.notEqual(tree.children[0], branch);
  assert.equal(tree.children[0].title, '  新名称 ');
  assert.equal(tree.children[0].link, branch.link);
  assert.equal(tree.children[0].children, branch.children);
  assert.equal(tree.children[1], other);
  assert.equal(branch.title, '同名');
  assert.equal(changeNode(root, root.id, 'rename', root.title).tree, root);
  assert.equal(changeNode(root, root.id, 'rename', '根').tree.children, root.children);
});

test('子节点追加末尾，同级紧跟所选节点，新增后选中新主题并可继续编辑', () => {
  const child = changeNode(root, branch.id, 'child', uid(5));
  assert.equal(child.activeId, uid(5));
  assert.equal(child.tree.children[1], other);
  assert.equal(child.tree.children[0].link, branch.link);
  assert.equal(child.tree.children[0].children[0], leaf);
  const added = child.tree.children[0].children[1];
  assert.deepEqual(structuredClone(added), { id: uid(5), title: '新主题', children: [] });
  const sibling = changeNode(child.tree, leaf.id, 'sibling', uid(6));
  assert.equal(sibling.activeId, uid(6));
  const list = sibling.tree.children[0].children;
  assert.equal(list[0], leaf);
  assert.equal(list[2], added);
  assert.equal(list.length, 3);
  assert.deepEqual(structuredClone(list[1]), { id: uid(6), title: '新主题', children: [] });
  const renamed = changeNode(sibling.tree, sibling.activeId, 'rename', '甲');
  assert.equal(findNode(renamed.tree, uid(6)).title, '甲');
  assert.equal(findNode(renamed.tree, uid(5)), added);
});

test('删除整棵分支并选中直接父节点，不删除其他重名节点', () => {
  const single = changeNode(root, leaf.id, 'delete');
  assert.equal(single.activeId, branch.id);
  assert.equal(single.tree.children[0].children.length, 0);
  assert.equal(single.tree.children[0].link, branch.link);
  const { tree, activeId } = changeNode(root, branch.id, 'delete');
  assert.equal(activeId, root.id);
  assert.equal(findNode(tree, leaf.id), null);
  assert.equal(findNode(tree, branch.id), null);
  assert.equal(tree.children.length, 1);
  assert.equal(tree.children[0], other);
  assert.equal(findNode(root, leaf.id), leaf);
});

test('只交换同父相邻项，移动时复用整棵分支；边界操作不触发保存', () => {
  const inner = node(5, [branch, other, node(6)]);
  const tree = node(1, [inner, node(7)]);
  const down = changeNode(tree, branch.id, 'down');
  assert.equal(down.activeId, branch.id);
  assert.equal(down.tree.children[0].children[0], other);
  assert.equal(down.tree.children[0].children[1], branch);
  assert.equal(down.tree.children[0].children[2], inner.children[2]);
  assert.equal(down.tree.children[1], tree.children[1]);
  const up = changeNode(down.tree, branch.id, 'up');
  assert.equal(up.activeId, branch.id);
  assert.equal(up.tree.children[0].children[0], branch);
  assert.equal(up.tree.children[0].children[1], other);
  for (const [id, action] of [[uid(1), 'up'], [uid(1), 'down'], [branch.id, 'up'], [uid(6), 'down']]) {
    const result = changeNode(tree, id, action);
    assert.equal(result.tree, tree);
    assert.equal(result.activeId, id);
  }
});

test('拒绝删除根、给根添加同级或未知操作，根允许添加子节点', () => {
  assert.throws(() => changeNode(root, root.id, 'delete'), /根节点/);
  assert.throws(() => changeNode(root, root.id, 'sibling', uid(5)), /根节点/);
  assert.throws(() => changeNode(root, root.id, 'other'), /不支持/);
  assert.equal(changeNode(root, root.id, 'child', uid(5)).tree.children[2].id, uid(5));
});

test('锁定节点不能改名或随祖先删除，允许调序、增子项和编辑未锁子项', () => {
  const locked = node(7, [leaf], { locked: true });
  const tree = node(1, [node(2, [locked, other])]);
  assert.throws(() => changeNode(tree, locked.id, 'rename', '改'), /锁定/);
  for (const id of [locked.id, uid(2)]) assert.throws(() => changeNode(tree, id, 'delete'), /锁定/);
  assert.equal(changeNode(tree, locked.id, 'down').tree.children[0].children[1], locked);
  const added = changeNode(tree, locked.id, 'child', uid(8));
  assert.equal(findNode(added.tree, locked.id).locked, true);
  assert.equal(findNode(added.tree, locked.id).children[1].id, uid(8));
  assert.equal(changeNode(tree, leaf.id, 'delete').activeId, locked.id);
});

test('先校验全树及目标编号，再接受调用者提供的唯一 UUID v4，不改旧编号', () => {
  const old = uid(8).replace('-4abc-', '-1abc-');
  assert.equal(changeNode(node(8, [], { id: old }), old, 'rename', '旧节点').tree.id, old);
  assert.throws(() => changeNode(root, uid(99), 'up'), /未找到/);
  assert.throws(() => changeNode(root, null, 'up'), /编号/);
  for (const bad of [undefined, 123, 'abc', old, uid(8).replace('-8abc-', '-1abc-')]) {
    assert.throws(() => changeNode(root, root.id, 'child', bad), /UUID v4/);
  }
  for (const bad of [leaf.id, leaf.id.toUpperCase()]) {
    assert.throws(() => changeNode(root, other.id, 'sibling', bad), /重复/);
    assert.throws(() => changeNode(node(1, [branch, node(4, [], { id: bad })]), uid(1), 'rename', '改'), /重复/);
  }
  assert.throws(() => changeNode(node(1, [node(2, [], { id: '非法' })]), uid(1), 'up'), /编号/);
  assert.throws(() => changeNode(node(1, [null]), uid(1), 'up'), /格式/);
});

test('标题限 1 至 256 个 UTF-16 码元，拒绝多行、异常字符及破坏笔记格式的内容', () => {
  for (const text of ['字', '😀'.repeat(128), '[单括号]']) {
    assert.equal(changeNode(root, root.id, 'rename', text).tree.title, text);
  }
  for (const bad of [null, 1, '', ' 　', '字'.repeat(257), '😀'.repeat(129), '\ud800', 'a\r', '\nb',
    'A\r\nB', '1\u20282', '1\u20292', '\x00A', 'A\tB', '[[链接]]', 'A]]', '  ```md', '~~~']) {
    assert.throws(() => changeNode(root, root.id, 'rename', bad), /标题/);
  }
  assert.throws(() => changeNode(root, branch.id, 'rename', '[单括号]'), /关联节点/);
  assert.throws(() => changeNode(node(1, [node(2, [], { title: '两\n行' })]), uid(1), 'rename', '改'), /标题/);
});

test('根是第 1 层，第 32 层能新增同级，不能新增子级；拒绝已超深的树', () => {
  function chain(n) {
    let tree = node(n);
    while (--n) tree = node(n, [tree]);
    return tree;
  }
  const { tree } = changeNode(chain(31), uid(31), 'child', uid(32));
  assert.equal(changeNode(tree, uid(32), 'sibling', uid(33)).activeId, uid(33));
  assert.throws(() => changeNode(tree, uid(32), 'child', uid(33)), /32 层/);
  assert.throws(() => changeNode(chain(33), uid(1), 'up'), /32 层/);
});

test('1000 个节点包含根，满额可改名和删除但不可新增；拒绝已超量的树', () => {
  const wide = n => node(1, Array.from({ length: n - 1 }, (_, i) => node(i + 2)));
  const { tree } = changeNode(wide(999), uid(1), 'child', uid(1000));
  assert.equal(changeNode(tree, uid(1000), 'rename', '末项').tree.children.at(-1).title, '末项');
  for (const action of ['sibling', 'child']) {
    assert.throws(() => changeNode(tree, uid(2), action, uid(1001)), /1000/);
  }
  assert.equal(changeNode(tree, uid(1000), 'delete').tree.children.length, 998);
  assert.throws(() => changeNode(wide(1001), uid(1), 'up'), /1000/);
});

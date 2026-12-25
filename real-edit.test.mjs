import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { createKnowledge } from './knowledge.mjs';
import { linkResolver } from './links.mjs';
import { parseNote } from './notes.mjs';
import { createStore } from './store.mjs';
import { decodeMap } from './tree.mjs';

const main = '拼多多软件.md', operation = '运营.md', product = '文章/商品查询.md';
const nodes = root => [root, ...(root.children ?? []).flatMap(nodes)];

function inside(dir, file) {
  const rel = relative(dir, file);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`);
}

// 样本目录仅在这里读，既不绑定也不交给编辑服务。副本和备份均随用例清理。
async function fixture(t, sample, marker) {
  const source = await realpath(sample);
  const workspace = await realpath(import.meta.dirname);
  assert.ok((await lstat(source)).isDirectory() && !inside(source, workspace), '工作区不得位于样本目录内');
  const originals = new Map();
  async function readOriginal(name) {
    const file = join(source, name);
    const stat = await lstat(file);
    assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= 1024 * 1024 && await realpath(file) === file);
    return readFile(file);
  }
  for (const name of [main, operation]) originals.set(name, await readOriginal(name));
  // 笔记会被整理到子目录，按候选路径找一篇真正可读的文本笔记。
  for (const name of [product, '商品查询.md', '文章/多多视频.md']) {
    if (originals.has(name)) continue;
    try {
      const bytes = await readOriginal(name);
      if (!parseNote(bytes.toString('utf8')).isMap) { originals.set(name, bytes); break; }
    } catch { /* 依次尝试下一个候选 */ }
  }

  const tmp = await mkdtemp(join(workspace, '.real-edit-'));
  const before = await lstat(tmp, { bigint: true });
  t.after(async () => {
    try {
      for (const [name, original] of originals) {
        const now = await readOriginal(name);
        if (now.equals(original)) continue;
        // 用户可能正在编辑原库，不能把外部变化当成测试写回，更不能回滚用户文件。
        const doc = decodeMap(parseNote(now.toString()).metadata);
        assert.ok(!now.includes(marker) && !JSON.stringify(doc ?? {}).includes(marker), '原库出现了副本测试标记');
        t.diagnostic(`${name} 在测试期间有外部变化，未发现本次测试标记。`);
      }
    } finally {
      const now = await lstat(tmp, { bigint: true });
      assert.ok(isAbsolute(tmp) && now.isDirectory() && !now.isSymbolicLink());
      assert.equal(dirname(tmp), workspace);
      assert.match(basename(tmp), /^\.real-edit-[A-Za-z0-9]{6}$/);
      assert.equal(await realpath(tmp), tmp);
      assert.deepEqual([now.dev, now.ino], [before.dev, before.ino]);
      await rm(tmp, { recursive: true, maxRetries: 3 });
    }
  });

  const cwd = join(tmp, '项目'), root = join(tmp, '副本'), backupDir = join(tmp, '备份');
  await mkdir(cwd);
  await mkdir(root);
  for (const [name, bytes] of originals) {
    const target = join(root, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx', mode: 0o600 });
  }
  const api = createKnowledge(createStore(join(tmp, '配置')), { backupDir });
  const panel = (method, params) => api.panel(cwd, method, params);
  await panel('bind', { root, main });
  return { root, backupDir, originals, panel };
}

// 只抵消本轮有意修改的字段，再对比完整文档（含主题、视图、富文本、UID、层级）。
// 用布尔断言，避免失败时把个人笔记或压缩数据打印到日志。
function verifyMap(original, saved, renamed, added) {
  const yaml = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(original)?.[0];
  assert.ok(yaml && saved.startsWith(yaml), '原 YAML 或换行被改写');
  const before = decodeMap(parseNote(original).metadata);
  const after = decodeMap(parseNote(saved).metadata);
  assert.ok(before && after, '原图和保存后的图都必须能解码');
  const root = after.root ?? after;
  const body = saved.split(/^ {0,3}#[ \t]+textdata[ \t]*$/im)[1] ?? '';
  const blockIds = [...body.matchAll(/\^([\da-f-]{36})[ \t]*$/gim)].map(m => m[1]);
  assert.ok(isDeepStrictEqual(blockIds, nodes(root).map(n => n.data.uid)), '正文块 ID 和 metadata UID 不一致');
  if (added) assert.ok(root.children.pop()?.data.uid === added, '新增节点的 UID 或位置不正确');
  if (renamed) {
    const find = doc => nodes(doc.root ?? doc).find(n => n.data.uid === renamed)?.data;
    const old = find(before), changed = find(after);
    assert.ok(old && changed && old.text !== changed.text, '改名节点未更新或 UID 丢失');
    changed.text = old.text;
  }
  assert.ok(isDeepStrictEqual(after, before), '未编辑的 metadata 发生变化');
}

if (process.env.DSH_MINDMAP_SAMPLE) test('实库隔离副本：导图改名、增删、重开、备份与文本冲突', async t => {
  const marker = randomUUID();
  const { root, backupDir, originals, panel } = await fixture(t, process.env.DSH_MINDMAP_SAMPLE, marker);
  const edit = path => panel('edit', { path });
  async function save(note) {
    const { path, revision, kind, tree, text } = note;
    const bytes = await readFile(join(root, path));
    const result = await panel('save', { path, revision, kind, ...(kind === 'map' ? { tree } : { text }) });
    assert.ok(result.revision && result.revision !== revision);
    assert.ok(isAbsolute(result.backup) && inside(backupDir, await realpath(result.backup)));
    assert.ok((await readFile(result.backup)).equals(bytes), '备份不能还原保存前的文件');
    const fresh = await edit(path);
    assert.equal(fresh.path, path);
    assert.equal(fresh.revision, result.revision);
    assert.equal(fresh.kind, kind);
    assert.ok(kind === 'map' ? isDeepStrictEqual(fresh.tree, tree) : fresh.text === text, '重开内容与保存内容不符');
    return fresh;
  }

  for (const path of [main, operation]) {
    const note = await edit(path);
    assert.equal(note.path, path);
    assert.equal(note.kind, 'map');
    // 编辑树保留原始 href；阅读树则解析为副本里的相对文件名。
    const resolve = linkResolver([...originals.keys()], path);
    const linked = path === main && nodes(note.tree).slice(1).find(n => !n.locked && [product, operation].includes(resolve(n.link)));
    if (path === main) assert.ok(linked, '主干中应有指向已复制笔记的子节点');
    if (linked) linked.title = `改名 & "链接" 🧭 ${marker}`;
    const id = randomUUID();
    note.tree.children.push({ id, title: `新增 <中文> & '" 🌿 ${marker}`, children: [] });
    const reopened = await save(note);
    const check = async added => verifyMap(originals.get(path).toString(), await readFile(join(root, path), 'utf8'), linked?.id, added);
    await check(id);
    assert.equal(reopened.tree.children.pop().id, id);
    await save(reopened);
    await check();
    if (linked) {
      const view = await panel('read', { path });
      assert.ok(nodes(view.tree).some(n => n.title === linked.title && n.link === resolve(linked.link)), '改名后原链接应仍可跳转');
    }
  }

  // 如果样本后来改成了第三张导图，只在隔离目录另建普通文本。
  const path = originals.has(product) ? product : '冲突.txt';
  const file = join(root, path);
  if (path !== product) await writeFile(file, '文本副本', { flag: 'wx' });
  const text = await edit(path);
  assert.equal(text.path, path);
  assert.equal(text.kind, 'text');
  const stale = await save({ ...text, text: `${text.text}\n本地修改 ${marker}` });
  const external = `${stale.text}\n外部修改 ${marker}`;
  await writeFile(file, external);
  await assert.rejects(panel('save', { path, revision: stale.revision, kind: 'text', text: `过期写入 ${marker}` }), { code: 'CONFLICT' });
  assert.ok(await readFile(file, 'utf8') === external, '冲突时不能覆盖外部修改');
});

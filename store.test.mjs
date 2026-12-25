import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, parse, sep } from 'node:path';
import { test } from 'node:test';
import { createStore } from './store.mjs';

async function fixture(t) {
  const parent = await realpath(import.meta.dirname);
  const prefix = '.store-test-';
  const tmp = await mkdtemp(join(parent, prefix));
  const { ino } = await stat(tmp, { bigint: true });
  async function verifyTemp() {
    const target = await realpath(tmp);
    assert.ok(isAbsolute(target) && basename(target).startsWith(prefix));
    assert.equal(dirname(target), parent);
    assert.equal(target, tmp);
    assert.equal((await stat(target, { bigint: true })).ino, ino);
    return target;
  }
  t.after(async () => rm(await verifyTemp(), { recursive: true }));

  const dir = join(tmp, 'config');
  const cwd = join(tmp, 'Project');
  const root = join(tmp, '知识库');
  for (const path of [dir, cwd, root]) await mkdir(path);
  return { dir, cwd, root, store: createStore(dir), verifyTemp };
}

// 即使有操作失败，也要等全部任务结束后再清理目录。
async function settle(jobs) {
  return (await Promise.allSettled(jobs)).map(result => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
}

async function onlyConfig(dir) {
  const files = await readdir(dir, { withFileTypes: true });
  assert.equal(files.length, 1);
  assert.ok(files[0].isFile() && !files[0].name.endsWith('.tmp'));
  const file = join(dir, files[0].name);
  assert.equal(await realpath(file), file);
  return file;
}

test('重开后按完整项目路径隔离；重复解绑不改笔记', async t => {
  const { dir, cwd, root, store } = await fixture(t);
  const other = join(cwd, 'Project');
  await mkdir(other);
  const entry = { root, main: '索引.MD' };
  const note = join(root, entry.main);
  const text = '# 测试笔记\r\n正文\r\n';
  await writeFile(note, text, { flag: 'wx' });

  assert.equal(await store.get(cwd), null);
  assert.deepEqual(await store.set(cwd, entry), entry);
  assert.equal(await store.get(other), null);
  await store.set(other, { root, main: '' });
  const reopened = createStore(dir);
  const alias = process.platform === 'win32' ? cwd.toUpperCase() + sep : cwd;
  assert.deepEqual(await reopened.get(alias), entry);
  assert.equal(await reopened.remove(alias), true);
  assert.equal(await reopened.remove(cwd), false);
  const final = createStore(dir);
  assert.equal(await final.get(cwd), null);
  assert.deepEqual(await final.get(other), { root, main: '' });
  assert.deepEqual(await readdir(root), [entry.main]);
  assert.equal(await readFile(note, 'utf8'), text);
});

test('知识库暂时离线，重开后仍能读到并解除绑定', async t => {
  const { dir, cwd, root, store, verifyTemp } = await fixture(t);
  const entry = { root, main: '' };
  await store.set(cwd, entry);
  const tmp = await verifyTemp();
  assert.equal(await realpath(root), join(tmp, '知识库'));
  await rename(root, join(tmp, 'offline'));
  const reopened = createStore(dir);
  assert.deepEqual(await reopened.get(cwd), entry);
  assert.equal(await reopened.remove(cwd), true);
  assert.equal(await reopened.get(cwd), null);
});

test('root 本身不能是目录符号链接或 Windows 联接点', async t => {
  const { cwd, root, store } = await fixture(t);
  const link = join(cwd, 'link');
  await symlink(root, link, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(store.set(cwd, { root: link, main: '' }));
  assert.equal(await store.get(cwd), null);
});

test('拒绝相对 cwd 和无效 root，不覆盖已有绑定', async t => {
  const { cwd, root, store } = await fixture(t);
  const entry = { root, main: 'index.md' };
  const file = join(root, 'not-a-directory');
  await writeFile(file, '', { flag: 'wx' });
  await store.set(cwd, entry);
  await assert.rejects(store.get('Project'));
  await assert.rejects(store.set('Project', entry));
  await assert.rejects(store.remove('Project'));
  const invalid = [
    null, '知识库', parse(root).root, join(root, 'missing'), file, `${root}\0`,
    `${root}${sep}bad\nname${sep}..`, '\\\\?\\' + root, '\\\\.\\' + root,
    String.raw`\\?\UNC\127.0.0.1\share`, String.raw`\\127.0.0.1\share`, '//127.0.0.1/share',
  ];
  for (const path of invalid) {
    await assert.rejects(store.set(cwd, { root: path, main: '' }), `root: ${JSON.stringify(path)}`);
  }
  assert.deepEqual(await store.get(cwd), entry);
});

test('main 只校验相对路径和扩展名，不要求文件存在', async t => {
  const { cwd, root, store } = await fixture(t);
  for (const main of ['docs/首页.TxT', '目录/Index.MarkDown', 'a.Md', '']) {
    await store.set(cwd, { root, main });
    assert.deepEqual(await store.get(cwd), { root, main });
  }
  const invalid = [
    '/a.md', 'C:/a.md', '../a.md', 'docs\\a.md', 'docs//a.md', 'docs/./a.md', 'docs/../a.md',
    'dir./a.md', 'dir /a.md', 'a.md/', 'a.md.exe', 'a.mdx', '.md', 'a', 'a:b.md', 'a\0b.md',
    'a\tb.md', undefined, null, false, 0, ['a.md'], {},
  ];
  for (const main of invalid) {
    await assert.rejects(store.set(cwd, { root, main }), `main: ${JSON.stringify(main)}`);
  }
  assert.deepEqual(await store.get(cwd), { root, main: '' });
  assert.deepEqual(await readdir(root), []);
});

test('同一工作区跨实例按调用顺序读写，排队写入失败后仍能继续', async t => {
  const { dir, cwd, root, store } = await fixture(t);
  const other = createStore(dir);
  const a = { root, main: 'a.md' };
  const b = { root, main: 'b.md' };
  const results = await settle([
    store.set(cwd, a), other.get(cwd + sep),
    assert.rejects(other.set(cwd, { root: join(root, 'missing'), main: '' })),
    store.get(cwd), other.remove(cwd), store.get(cwd), store.set(cwd, b), other.get(cwd),
  ]);
  assert.deepEqual(results, [a, a, undefined, a, true, null, b, b]);
});

test('拒绝损坏的 JSON 或非法绑定，重新绑定能恢复', async t => {
  const { dir, cwd, root, store } = await fixture(t);
  const entry = { root, main: 'index.md' };
  await store.set(cwd, entry);
  const file = await onlyConfig(dir);
  for (const raw of ['{', JSON.stringify({ root, main: '../a.md' })]) {
    await writeFile(file, raw);
    await assert.rejects(createStore(dir).get(cwd));
    await store.set(cwd, entry);
    assert.deepEqual(await createStore(dir).get(cwd), entry);
  }
});

test('用同名目录阻止原子替换，失败后不遗留临时文件', async t => {
  const { dir, cwd, root, store } = await fixture(t);
  const entry = { root, main: '' };
  await store.set(cwd, entry);
  const file = await onlyConfig(dir);
  assert.equal(await store.remove(cwd), true);
  await mkdir(file);
  await assert.rejects(store.set(cwd, entry));
  assert.deepEqual(await readdir(dir), [basename(file)]);
  assert.ok((await stat(file)).isDirectory());
});

test('独立模块并行替换不丢其他项目，读到的 root 和 main 始终属于同一版本', async t => {
  const { dir, cwd, root, store } = await fixture(t);
  // 不同 ESM 缓存键，两个写入者和读取者不共享模块内的排队状态。
  const peer = (await import('./store.mjs?writer')).createStore(dir);
  const reader = (await import('./store.mjs?reader')).createStore(dir);
  const secondRoot = join(root, '子库');
  await mkdir(secondRoot);
  const projects = Array.from({ length: 4 }, (_, i) => join(cwd, `p${i}`));
  for (const path of projects) await mkdir(path);
  let previous = await store.set(cwd, { root, main: 'initial.md' });
  for (const [i, path] of projects.entries()) {
    const a = { root, main: `a${i}.md` };
    const b = { root: secondRoot, main: `b${i}.txt` };
    const [, , during] = await settle([
      store.set(cwd, a), peer.set(cwd, b), reader.get(cwd), store.set(path, { root, main: `${i}.md` }),
    ]);
    assert.ok(during);
    assert.deepEqual(during, [previous, a, b].find(v => v.main === during.main));
    previous = await reader.get(cwd);
    assert.deepEqual(previous, previous?.root === root ? a : b);
  }
  assert.equal((await readdir(dir)).length, projects.length + 1);
  const reopened = createStore(dir);
  for (const [i, path] of projects.entries()) {
    assert.deepEqual(await reopened.get(path), { root, main: `${i}.md` });
  }
});

test('绑定落库的是规范化真实路径，经目录连接别名设置也读回真实路径', async t => {
  const { dir, cwd, root, store, verifyTemp } = await fixture(t);
  const tmp = await verifyTemp();
  const alias = join(tmp, '别名');
  await symlink(tmp, alias, process.platform === 'win32' ? 'junction' : 'dir');
  try {
    const viaAlias = join(alias, basename(root));
    assert.notEqual(viaAlias, root);
    const stored = await store.set(cwd, { root: viaAlias, main: '' });
    assert.deepEqual(stored, { root, main: '' });
    assert.deepEqual(await store.get(cwd), { root, main: '' });
    assert.deepEqual(await createStore(dir).get(cwd), { root, main: '' });
  } finally {
    await rm(alias, { force: true });
  }
});

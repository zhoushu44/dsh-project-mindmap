import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  chmod, link, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, symlink, unlink, writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { MAX_BYTES, readNote, scan, search } from './library.mjs';
import { readSource, saveSource } from './save-file.mjs';

const relative = '资料/测试.md';
const original = '\uFEFF# 标题\r\n\r\n正文\n尾行  ';
const conflict = { code: 'CONFLICT' };

// 测试只在此模块所在工作区的新建目录内操作，不使用 OS 临时目录、真实库或插件数据。
async function fixture(t, data = original) {
  const workspace = await realpath(import.meta.dirname);
  const dir = await mkdtemp(path.join(workspace, '.save-file-test-'));
  const root = path.join(dir, '库');
  const backupDir = path.join(dir, '数据', '备份');
  const target = path.join(root, relative);
  t.after(async () => {
    assert.equal(path.dirname(dir), workspace);
    assert.match(path.basename(dir), /^\.save-file-test-[A-Za-z0-9]{6}$/);
    assert.equal(await realpath(dir), dir);
    await rm(dir, { recursive: true, force: true });
  });
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data, { flag: 'wx' });
  return {
    dir, root, backupDir, target,
    read: () => readSource(root, relative),
    save: (revision, options = {}) => saveSource({ root, path: relative, revision, backupDir,
      transform: raw => `${raw}！`, ...options }),
  };
}

async function assertUnchanged({ target, backupDir }) {
  assert.equal(await readFile(target, 'utf8'), original);
  assert.deepEqual(await readdir(path.dirname(target)), [path.basename(target)]);
  const backups = await readdir(backupDir, { recursive: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  assert.equal(backups.some(name => name.endsWith('.bak')), false);
}

test('保留 BOM、混合换行和空格；返回完整新版本及原始字节备份，不改变扫描和读取', async t => {
  const f = await fixture(t);
  const old = await f.read();
  assert.equal(old.raw, original);
  assert.deepEqual(await f.read(), old);
  assert.equal(typeof old.revision, 'string');
  const result = await f.save(old.revision, {
    transform(raw) {
      assert.equal(raw, original);
      return raw.replace('正文', '新正文');
    },
    async guard() {
      assert.equal(await readFile(f.target, 'utf8'), original);
      const [group] = await readdir(f.backupDir);
      const [name] = await readdir(path.join(f.backupDir, group));
      assert.equal(await readFile(path.join(f.backupDir, group, name), 'utf8'), original);
    },
  });
  assert.ok(path.isAbsolute(result.backup));
  assert.equal(path.dirname(path.dirname(result.backup)), f.backupDir);
  assert.deepEqual(await readFile(result.backup), Buffer.from(original));
  assert.equal(result.raw, original.replace('正文', '新正文'));
  assert.notEqual(result.revision, old.revision);
  assert.deepEqual(await f.read(), { raw: result.raw, revision: result.revision });
  assert.deepEqual(await scan(f.root), { files: [relative], truncated: false });
  assert.match((await readNote(f.root, relative)).text, /新正文/);
  assert.equal((await search(f.root, '新正文')).hits[0].path, relative);
  assert.deepEqual(await readdir(path.dirname(f.target)), [path.basename(f.target)]);
});

test('未修改和变换失败不落盘，不为异步变换或无效输出生成备份', async t => {
  const f = await fixture(t);
  const old = await f.read();
  assert.deepEqual(await f.save(old.revision, { transform: raw => raw }), { ...old, backup: null });
  await assert.rejects(f.save(old.revision, { transform: async () => '异步' }), /同步/);
  await assert.rejects(f.save(old.revision, { transform: () => null }), /文本/);
  await assert.rejects(f.save(old.revision, { transform: () => '\ud800' }), /UTF-8/);
  await assert.rejects(f.save(old.revision, { transform: () => '含\0二进制' }), /二进制/);
  await assert.rejects(f.save(old.revision, { transform: () => '中'.repeat(350_000) }), /1 MiB/);
  await assert.rejects(f.save(old.revision, { transform() { throw new Error('节点无效'); } }), /节点无效/);
  await assert.rejects(lstat(f.backupDir), { code: 'ENOENT' });
  await assertUnchanged(f);
});

test('严格校验 UTF-8 和二进制，1 MiB 按字节限制，支持空文件及大小写扩展名', async t => {
  const f = await fixture(t, Buffer.from([0x61, 0xc3, 0x28]));
  await assert.rejects(f.read(), /UTF-8/);
  await writeFile(f.target, Buffer.from([0x41, 0, 0x42]));
  await assert.rejects(f.read(), /二进制/);
  await writeFile(f.target, 'x'.repeat(MAX_BYTES + 1));
  await assert.rejects(f.read(), /1 MiB/);
  await writeFile(f.target, 'x'.repeat(MAX_BYTES));
  assert.equal((await f.read()).raw.length, MAX_BYTES);
  for (const name of ['空.MARKDOWN', '空.TxT']) {
    await writeFile(path.join(f.root, name), '', { flag: 'wx' });
    const old = await readSource(f.root, name);
    assert.equal(old.raw, '');
    assert.equal((await f.save(old.revision, { path: name })).raw, '！');
  }
});

test('拒绝盘根、非法路径、隐藏目录、设备名、超范围和缺失文件，不创建新笔记', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  for (const name of ['../越界.md', '资料\\测试.md', '.隐藏/测试.md', 'node_modules/测试.md', '文档.pdf',
    'CON.txt', 'a:stream.md', '资料//测试.md', '/绝对.md', f.target, '资料/新建.md']) {
    await assert.rejects(readSource(f.root, name));
    await assert.rejects(f.save(revision, { path: name }));
  }
  await assert.rejects(readSource(path.parse(f.root).root, relative), /根目录/);
  await assert.rejects(f.save(revision, { root: path.parse(f.root).root }), /根目录/);
  await assertUnchanged(f);
});

test('拒绝目录联接、目录软链接或硬链接，以及经过联接的备份目录', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const alias = path.join(f.dir, '联接');
  await symlink(f.root, alias, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(readSource(alias, relative), /联接|链接/);
  await assert.rejects(f.save(revision, { root: alias }), /联接|链接/);
  await assert.rejects(f.save(revision, { backupDir: path.join(alias, '不能创建') }), /备份/);
  await assert.rejects(lstat(path.join(f.root, '不能创建')), { code: 'ENOENT' });
  await link(f.target, path.join(f.dir, '硬链接.md'));
  await assert.rejects(f.read(), /链接/);
  await assert.rejects(f.save(revision), /链接/);
  await assertUnchanged(f);
});

test('拒绝文件软链接，不读写其指向的笔记', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const alias = '文件链接.md';
  try {
    await symlink(f.target, path.join(f.root, alias), 'file');
  } catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') return t.skip('Windows 未授予创建符号链接权限');
    throw error;
  }
  await assert.rejects(readSource(f.root, alias), /链接/);
  await assert.rejects(f.save(revision, { path: alias }), /链接/);
  await assertUnchanged(f);
});

test('只读笔记可以查看，但不得利用目录改名权限替换', async t => {
  const f = await fixture(t);
  await chmod(f.target, 0o444);
  try {
    const { raw, revision } = await f.read();
    assert.equal(raw, original);
    await assert.rejects(f.save(revision), /只读|权限/);
    await assertUnchanged(f);
  } finally {
    await chmod(f.target, 0o600);
  }
});

test('revision 绑定规范库和目标；拒绝跨库、跨文件、空版本及过期版本', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const other = '同文.md';
  await writeFile(path.join(f.root, other), original, { flag: 'wx' });
  assert.notEqual(revision, (await readSource(f.root, other)).revision);
  await assert.rejects(f.save(revision, { path: other }), conflict);
  await assert.rejects(f.save(revision, { root: path.dirname(f.target), path: path.basename(f.target) }), conflict);
  await assert.rejects(f.save(undefined), conflict);
  await assert.rejects(f.save(''), conflict);
  await f.save(revision);
  await assert.rejects(f.save(revision), conflict);
  assert.equal(await readFile(f.target, 'utf8'), original + '！');
});

test('进程内同一目标排队，旧版不能覆盖新版，其他目标可同时保存', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const other = '另一个.md';
  await writeFile(path.join(f.root, other), '另一个', { flag: 'wx' });
  const old = await readSource(f.root, other);
  const gate = Promise.withResolvers();
  const ready = Promise.withResolvers();
  const first = f.save(revision, { guard: async () => { ready.resolve(); await gate.promise; } });
  await ready.promise;
  let calls = 0;
  const waiting = assert.rejects(f.save(revision, { transform() { calls++; return '旧版'; } }), conflict);
  try {
    assert.equal((await f.save(old.revision, { path: other })).raw, '另一个！');
    assert.equal(calls, 0);
  } finally {
    gate.resolve();
  }
  await Promise.all([first, waiting]);
  assert.equal(calls, 0);
  assert.equal((await f.read()).raw, original + '！');
});

test('备份目录冲突、位于库内或创建失败时停止，不写入原件', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const occupied = path.join(f.dir, '备份位置是文件');
  await writeFile(occupied, '保留', { flag: 'wx' });
  for (const backupDir of [undefined, '相对路径', path.join(f.root, '备份'), occupied]) {
    await assert.rejects(f.save(revision, { backupDir }), /备份/);
  }
  assert.equal(await readFile(occupied, 'utf8'), '保留');
  await assertUnchanged(f);
});

test('备份或临时件 fsync 失败都须在替换前停止，清理自有文件', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const handle = await open(f.target, 'r');
  const proto = Object.getPrototypeOf(handle);
  await handle.close();
  const sync = proto.sync;
  for (const failAt of [1, 2]) {
    let calls = 0;
    const injected = t.mock.method(proto, 'sync', async function () {
      if (++calls === failAt) throw Object.assign(new Error('模拟磁盘空间不足'), { code: 'ENOSPC' });
      return sync.call(this);
    });
    try {
      await assert.rejects(f.save(revision), failAt === 1 ? /备份失败.*磁盘空间不足/ : /磁盘空间不足/);
      assert.equal(calls, failAt);
      await assertUnchanged(f);
    } finally {
      injected.mock.restore();
    }
  }
});

test('guard 失败、调用前取消和提交前取消都不能落盘，失败后释放锁', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  await assert.rejects(f.save(revision, { signal: AbortSignal.abort() }), /取消/);
  const controller = new AbortController();
  await assert.rejects(f.save(revision, { signal: controller.signal, guard: async () => controller.abort() }), /取消/);
  await assert.rejects(f.save(revision, { guard() { throw new Error('已切换知识库'); } }), /切换知识库/);
  await assertUnchanged(f);
  assert.equal((await f.save(revision)).raw, original + '！');
});

test('guard 期间原文被外部改写或删除时报告冲突，不恢复已删除的笔记', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  await assert.rejects(f.save(revision, { guard: () => writeFile(f.target, original.replace('正文', '外改')) }), conflict);
  assert.equal((await f.read()).raw, original.replace('正文', '外改'));
  const updated = await f.read();
  await assert.rejects(f.save(updated.revision, { guard: async () => {
    assert.equal(await realpath(f.target), path.join(f.root, relative));
    await unlink(f.target);
  } }), conflict);
  await assert.rejects(lstat(f.target), { code: 'ENOENT' });
  assert.deepEqual(await readdir(path.dirname(f.target)), []);
});

test('外部以相同内容重建原件时也要拒绝旧版提交', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  await assert.rejects(f.save(revision, { guard: async () => {
    assert.equal(await realpath(f.target), path.join(f.root, relative));
    await unlink(f.target);
    await writeFile(f.target, original, { flag: 'wx' });
  } }), conflict);
  assert.notEqual((await f.read()).revision, revision);
  await assertUnchanged(f);
});

test('提交前核对临时件和备份；不删已被其他程序改动的文件', async t => {
  for (const kind of ['.bak', '.tmp']) {
    const f = await fixture(t);
    const { revision } = await f.read();
    let changed;
    await assert.rejects(f.save(revision, { guard: async () => {
      const dir = kind === '.bak' ? f.backupDir : path.dirname(f.target);
      const file = (await readdir(dir, { recursive: true })).find(name => name.endsWith(kind));
      changed = path.join(dir, file);
      await writeFile(changed, '其他内容');
    } }), conflict);
    assert.equal(await readFile(f.target, 'utf8'), original);
    assert.equal(await readFile(changed, 'utf8'), '其他内容');
  }
});

test('Windows 占用后重新执行 guard 并核对原文，不盲目重试改名', { skip: process.platform !== 'win32' }, async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  let attempts = 0;
  let checks = 0;
  t.mock.method(fs, 'renameSync', () => {
    attempts++;
    throw Object.assign(new Error('模拟占用'), { code: 'EBUSY' });
  });
  await assert.rejects(f.save(revision, { guard: async () => {
    if (++checks === 2) await writeFile(f.target, '外部新版本');
  } }), conflict);
  assert.equal(attempts, 1);
  assert.equal(checks, 2);
  assert.equal((await f.read()).raw, '外部新版本');
  assert.deepEqual(await readdir(path.dirname(f.target)), [path.basename(f.target)]);
});

test('Windows 短暂占用解除后可重试；只提交一次，不重复备份', { skip: process.platform !== 'win32' }, async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const rename = fs.renameSync;
  let calls = 0;
  let checks = 0;
  t.mock.method(fs, 'renameSync', (from, to) => {
    assert.equal(fs.realpathSync.native(to), f.target);
    assert.equal(path.dirname(fs.realpathSync.native(from)), path.dirname(f.target));
    if (++calls === 1) throw Object.assign(new Error('模拟占用'), { code: 'EPERM' });
    rename(from, to);
  });
  const saved = await f.save(revision, { guard: () => { checks++; } });
  assert.equal(saved.raw, original + '！');
  assert.equal(calls, 2);
  assert.equal(checks, 2);
  assert.deepEqual(await readdir(path.dirname(saved.backup)), [path.basename(saved.backup)]);
});

test('不可重试的替换失败必须保留原文并清理自有临时件', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const rename = t.mock.method(fs, 'renameSync', () => {
    throw Object.assign(new Error('I/O error'), { code: 'EIO' });
  });
  await assert.rejects(f.save(revision), /无法保存笔记/);
  assert.equal(rename.mock.callCount(), 1);
  await assertUnchanged(f);
});

test('原子替换后复读发现外部改写，报告冲突并保留已提交版本的备份', async t => {
  const f = await fixture(t);
  const { revision } = await f.read();
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    assert.equal(fs.realpathSync.native(to), f.target);
    assert.equal(path.dirname(fs.realpathSync.native(from)), path.dirname(f.target));
    rename(from, to);
    fs.writeFileSync(f.target, '替换后的外部内容');
  });
  await assert.rejects(f.save(revision), conflict);
  assert.equal((await f.read()).raw, '替换后的外部内容');
  const [group] = await readdir(f.backupDir);
  const [name] = await readdir(path.join(f.backupDir, group));
  assert.equal(await readFile(path.join(f.backupDir, group, name), 'utf8'), original);
});

test('备份按源文件分组，滚动保留最近 20 份，不删除非模块文件', async t => {
  const f = await fixture(t, '0');
  let source = await f.read();
  const saved = [];
  for (let i = 1; i <= 22; i++) {
    source = await f.save(source.revision, { transform: () => String(i) });
    saved.push(source.backup);
    if (i === 1) {
      await writeFile(path.join(path.dirname(source.backup), '保留.bak'), '保留', { flag: 'wx' });
      const spoof = `dsh-v1-9999999999999-${'0'.repeat(12)}-${'0'.repeat(32)}-${'0'.repeat(16)}.bak`;
      await writeFile(path.join(path.dirname(source.backup), spoof), '不是本模块备份', { flag: 'wx' });
    }
  }
  const group = path.dirname(source.backup);
  const names = await readdir(group);
  assert.equal(names.length, 22);
  assert.ok(names.includes('保留.bak'));
  assert.deepEqual(names.filter(name => saved.includes(path.join(group, name))).sort(), saved.slice(-20).map(p => path.basename(p)).sort());
  const other = '另一篇.txt';
  await writeFile(path.join(f.root, other), '另一篇', { flag: 'wx' });
  const savedOther = await f.save((await readSource(f.root, other)).revision, { path: other });
  assert.notEqual(path.dirname(savedOther.backup), group);
  assert.equal(await readFile(savedOther.backup, 'utf8'), '另一篇');
});

test('编辑后目标变成目录、硬链接或符号链接时，保存报告版本冲突', async t => {
  const replaced = await fixture(t);
  const { revision } = await replaced.read();
  await unlink(replaced.target);
  await mkdir(replaced.target);
  await assert.rejects(replaced.save(revision), { code: 'CONFLICT', message: /普通|目录|链接/ });
  assert.ok((await lstat(replaced.target)).isDirectory());

  const hard = await fixture(t);
  const hardOld = await hard.read();
  await link(hard.target, path.join(hard.dir, '另外的名字.md'));
  await assert.rejects(hard.save(hardOld.revision), { code: 'CONFLICT', message: /普通|链接/ });
  assert.equal(await readFile(hard.target, 'utf8'), original);

  const soft = await fixture(t);
  const softOld = await soft.read();
  const decoy = path.join(soft.dir, '外部.md');
  await writeFile(decoy, original, { flag: 'wx' });
  await unlink(soft.target);
  try {
    await symlink(decoy, soft.target, 'file');
  } catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') return;
    throw error;
  }
  await assert.rejects(soft.save(softOld.revision), { code: 'CONFLICT', message: /普通|链接/ });
});

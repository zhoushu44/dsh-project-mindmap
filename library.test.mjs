import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import test from 'node:test';
import { readNote, scan, search } from './library.mjs';
import { parseNote } from './notes.mjs';

const MiB = 1024 * 1024;
const empty = { hits: [], truncated: false };

async function fixture(t, files = {}) {
  const tmp = await fs.mkdtemp(join(import.meta.dirname, '.library-test-'));
  t.after(async () => {
    assert.ok(isAbsolute(tmp));
    assert.equal(dirname(tmp), import.meta.dirname);
    assert.match(basename(tmp), /^\.library-test-[a-zA-Z0-9]{6}$/);
    const stat = await fs.lstat(tmp);
    assert.ok(stat.isDirectory() && !stat.isSymbolicLink());
    assert.equal(await fs.realpath(tmp), join(await fs.realpath(import.meta.dirname), basename(tmp)));
    await fs.rm(tmp, { recursive: true, maxRetries: 3 });
  });
  for (const [name, text] of Object.entries(files)) {
    const path = join(tmp, name);
    await fs.mkdir(dirname(path), { recursive: true });
    await fs.writeFile(path, text);
  }
  return tmp;
}

test('scan 递归返回正斜杠相对路径，忽略隐藏路径、依赖和其他扩展名', async t => {
  const root = await fixture(t, {
    'A.Md': '', '指南/一.MarkDown': '', '指南/子目录/二.TXT': '',
    '.hidden.md': '', '指南/.cache/a.md': '', '指南/node_modules/pkg/a.md': '',
    'other.json': '', 'backup.md.bak': '',
  });
  const { files, truncated } = await scan(root);
  assert.deepEqual(files.sort(), ['A.Md', '指南/一.MarkDown', '指南/子目录/二.TXT']);
  assert.equal(truncated, false);
});

test('scan 恰好 3000 份不截断，多一份才截断', async t => {
  const root = await fixture(t);
  const nested = join(root, 'nested');
  await fs.mkdir(nested);
  for (let i = 0; i < 3000; i++) await fs.writeFile(join(nested, `${i}.md`), '');
  const full = await scan(root);
  assert.equal(full.files.length, 3000);
  assert.equal(full.truncated, false);
  await fs.writeFile(join(root, 'extra.md'), '');
  const capped = await scan(root);
  assert.equal(capped.files.length, 3000);
  assert.equal(capped.truncated, true);
});

test('readNote 透传 parseNote 的正文、链接和导图元数据，search 不暴露元数据', async t => {
  const metadata = 'N4IgLghg5gziBcBtAXQF8g==';
  const raw = ['# metadata', '```metadata', metadata, '```', '# linkdata',
    '- [[参考]]_[参考]', '# textdata', '节点'].join('\n');
  const path = '目录/导图.md';
  const root = await fixture(t, { [path]: raw });
  const note = await readNote(root, path);
  assert.deepEqual(note, { path, ...parseNote(raw) });
  assert.equal(note.isMap, true);
  assert.ok(note.links.length > 0);
  assert.equal(note.metadata, metadata);
  assert.deepEqual(await search(root, metadata), empty);
  const { hits } = await search(root, '节点');
  assert.deepEqual(hits.map(hit => hit.path), [path]);
  assert.ok(!hits[0].snippet.includes(metadata));
});

test('readNote 拒绝越界、绝对路径、反斜杠、隐藏路径、依赖、非笔记、目录和 ADS', async t => {
  const tmp = await fixture(t, {
    'outside.md': '', 'vault/sub/note.md': '', 'vault/.hidden.txt': '',
    'vault/.cache/a.md': '', 'vault/node_modules/a.md': '', 'vault/code.js': '',
  });
  const root = join(tmp, 'vault');
  await fs.mkdir(join(root, 'dir.md'));
  for (const path of ['../outside.md', join(root, 'sub/note.md'), 'sub\\note.md',
    '.hidden.txt', '.cache/a.md', 'node_modules/a.md', 'code.js', 'dir.md', 'sub/note.md:stream.txt']) {
    await assert.rejects(readNote(root, path), { message: /\p{Script=Han}/u }, path);
  }
});

test('scan、readNote 不跟随目录 junction 或目录软链接，即使目标在库内', async t => {
  const root = await fixture(t, { 'real/a.md': '正文' });
  await fs.symlink(join(root, 'real'), join(root, 'alias'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.deepEqual((await scan(root)).files, ['real/a.md']);
  await assert.rejects(readNote(root, 'alias/a.md'), { message: /\p{Script=Han}/u });
});

test('scan、readNote 不跟随文件软链接', async t => {
  const root = await fixture(t, { 'real.md': '正文' });
  try {
    await fs.symlink(join(root, 'real.md'), join(root, 'alias.md'), 'file');
  } catch (err) {
    if (process.platform === 'win32' && err.code === 'EPERM') return t.skip('当前 Windows 用户无软链接权限');
    throw err;
  }
  assert.deepEqual((await scan(root)).files, ['real.md']);
  await assert.rejects(readNote(root, 'alias.md'), { message: /\p{Script=Han}/u });
});

test('scan 排除同一文件的所有硬链接，readNote 拒绝两个文件名', async t => {
  const root = await fixture(t, { 'real.md': '正文', 'single.txt': '普通文件' });
  await fs.link(join(root, 'real.md'), join(root, 'alias.md'));
  assert.deepEqual((await scan(root)).files, ['single.txt']);
  for (const path of ['real.md', 'alias.md']) {
    await assert.rejects(readNote(root, path), { message: /\p{Script=Han}/u }, path);
  }
});

test('根目录不能是目录联接、普通文件、不存在的路径或非字符串，错误用中文说明', async t => {
  const tmp = await fixture(t, { 'real/a.md': '正文' });
  const alias = join(tmp, 'alias');
  await fs.symlink(join(tmp, 'real'), alias, process.platform === 'win32' ? 'junction' : 'dir');
  const zh = { message: /\p{Script=Han}/u };
  for (const root of [alias, join(tmp, 'real/a.md'), join(tmp, 'missing'), null, 42]) {
    await assert.rejects(scan(root), zh);
    await assert.rejects(readNote(root, 'a.md'), zh);
    await assert.rejects(search(root, '正文'), zh);
  }
});

test('readNote 按 UTF-8 字节计上限，允许 1 MiB，超一字节拒绝', async t => {
  const text = '图'.repeat((MiB - 1) / 3) + 'x';
  const root = await fixture(t, { 'ok.txt': text, 'over.txt': text + 'x' });
  assert.equal(Buffer.byteLength((await readNote(root, 'ok.txt')).text), MiB);
  await assert.rejects(readNote(root, 'over.txt'), /1 MiB/);
});

test('search 空查询无结果，忽略大小写，文件名优先且不匹配扩展名，limit 后才截断', async t => {
  const root = await fixture(t, { 'a.md': '正文 NEEDLE', 'z-NeEdLe.MD': '标题匹配' });
  assert.deepEqual(await search(root, ''), empty);
  assert.deepEqual(await search(root, 'md'), empty);
  const all = await search(root, 'needle', 2);
  assert.deepEqual(all.hits.map(hit => hit.path), ['z-NeEdLe.MD', 'a.md']);
  assert.match(all.hits[1].snippet, /needle/i);
  assert.equal(all.truncated, false);
  const first = await search(root, 'nEEdLe', 1);
  assert.deepEqual(first.hits.map(hit => hit.path), ['z-NeEdLe.MD']);
  assert.equal(first.truncated, true);
});

test('search 一级标题优先于正文，摘要围绕首次命中，跳过超大文件并标记截断', async t => {
  const padding = 'x'.repeat(1024);
  const oversized = Buffer.alloc(MiB + 1, 'x');
  oversized.write('命中词');
  const root = await fixture(t, {
    'a.md': `开头${padding}首次命中词附近${padding}再次命中词结尾`,
    'z.md': '# 命中词标题\n内容',
    'over.txt': oversized,
  });
  const { hits, truncated } = await search(root, '命中词');
  assert.deepEqual(hits.map(hit => hit.path), ['z.md', 'a.md']);
  assert.match(hits[1].snippet, /首次命中词附近/);
  assert.doesNotMatch(hits[1].snippet, /开头|再次|结尾/);
  assert.equal(truncated, true);
});

test('search 默认只返回 12 条命中', async t => {
  const root = await fixture(t);
  for (let i = 0; i < 13; i++) await fs.writeFile(join(root, `${i}.txt`), '关键词');
  const result = await search(root, '关键词');
  assert.equal(result.hits.length, 12);
  assert.equal(result.truncated, true);
});

test('search 实时读取修改和新增的笔记', async t => {
  const root = await fixture(t, { 'a.md': '旧词' });
  assert.equal((await search(root, '旧词')).hits.length, 1);
  await fs.writeFile(join(root, 'a.md'), '新词');
  await fs.writeFile(join(root, 'b.txt'), '新词');
  assert.deepEqual(await search(root, '旧词'), empty);
  assert.deepEqual((await search(root, '新词')).hits.map(hit => hit.path).sort(), ['a.md', 'b.txt']);
});

test('search 在 32 MiB 总读取预算处截断', async t => {
  const root = await fixture(t);
  const data = Buffer.alloc(MiB, 'x');
  data.write('budget-key');
  for (let i = 0; i < 33; i++) await fs.writeFile(join(root, `${i}.txt`), data);
  const result = await search(root, 'budget-key', 50);
  assert.equal(result.hits.length, 32);
  assert.equal(result.truncated, true);
});

test('readNote 拒绝非 UTF-8 和含 NUL/控制字符的笔记，search 不把乱码当命中', async t => {
  const root = await fixture(t);
  await fs.writeFile(join(root, '坏字节.md'), Buffer.from([0x61, 0xc3, 0x28]));
  await fs.writeFile(join(root, '空字节.md'), Buffer.from([0x41, 0x00, 0x42]));
  await fs.writeFile(join(root, '转义.md'), Buffer.from([0x41, 0x1b, 0x42]));
  for (const name of ['坏字节.md', '空字节.md', '转义.md']) {
    await assert.rejects(readNote(root, name), { message: /UTF-8/ }, name);
  }
  const result = await search(root, 'A');
  assert.deepEqual(result.hits, []);
  assert.equal(result.truncated, true);
});

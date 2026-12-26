import assert from 'node:assert/strict';
import { lstat, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import test from 'node:test';
import { createSkill, skillDocument } from './skills.mjs';

async function fixture(t) {
  const tmp = await realpath(await mkdtemp(join(import.meta.dirname, '.skills-test-')));
  t.after(async () => {
    const info = await lstat(tmp);
    assert.ok(isAbsolute(tmp) && info.isDirectory() && !info.isSymbolicLink());
    assert.equal(dirname(tmp), import.meta.dirname);
    assert.match(basename(tmp), /^\.skills-test-[A-Za-z0-9]{6}$/);
    await rm(tmp, { recursive: true, force: true });
  });
  return join(tmp, '技能');
}

test('skillDocument 生成标准 frontmatter，正文前后空白去掉', () => {
  assert.equal(skillDocument({ name: 'pdd-query', description: '查商品', content: '\n# 步骤\n1. 查\n' }),
    ['---', 'name: pdd-query', 'description: 查商品', '---', '', '# 步骤\n1. 查', ''].join('\n'));
});

test('skillDocument 拒绝非法技能名、空正文、自带 frontmatter 和多行描述', () => {
  const bad = [
    { name: 'PDD', description: 'x', content: 'y' },
    { name: 'a/b', description: 'x', content: 'y' },
    { name: '', description: 'x', content: 'y' },
    { name: 'ok', description: 'x', content: '   ' },
    { name: 'ok', description: 'a\nb', content: 'y' },
    { name: 'ok', description: '', content: 'y' },
    { name: 'ok', description: 'x', content: '---\nname: x\n---\nbody' },
    { name: 'ok', description: 'x'.repeat(201), content: 'y' },
    { name: 'ok', description: 'x', content: '字'.repeat(70_000) },
  ];
  for (const args of bad) assert.throws(() => skillDocument(args), /技能/, JSON.stringify(args).slice(0, 60));
});

test('createSkill 只在目录不存在时创建，重名不覆盖已有内容', async t => {
  const root = await fixture(t);
  const first = await createSkill({ root, name: 'pdd-query', description: '查商品', content: '# 一' });
  assert.equal(first.name, 'pdd-query');
  assert.ok(first.bytes > 0);
  const file = join(root, 'pdd-query', 'SKILL.md');
  const text = await readFile(file, 'utf8');
  assert.match(text, /^---\nname: pdd-query\ndescription: 查商品\n---\n/);
  await assert.rejects(createSkill({ root, name: 'pdd-query', description: '别的', content: '# 二' }), /同名技能/);
  assert.equal(await readFile(file, 'utf8'), text, '重名失败不能改动已有技能');
});

test('createSkill 在根目录不存在时自动创建，并拒绝已取消的写入', async t => {
  const root = await fixture(t);
  const created = await createSkill({ root, name: 'a-b', description: 'x', content: 'y' });
  assert.ok(created.path.startsWith(root));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    createSkill({ root, name: 'c-d', description: 'x', content: 'y', signal: controller.signal }),
    error => error.name === 'AbortError' || error.code === 'ABORT_ERR');
});

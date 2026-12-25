import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import test from 'node:test';
import { createKnowledge } from './knowledge.mjs';
import { createStore } from './store.mjs';

const main = '资料.md';

async function fixture(t, files = {}) {
  const parent = await realpath(import.meta.dirname);
  const tmp = await mkdtemp(join(parent, '.knowledge-test-'));
  const before = await lstat(tmp, { bigint: true });
  t.after(async () => {
    const now = await lstat(tmp, { bigint: true });
    assert.ok(isAbsolute(tmp) && now.isDirectory() && !now.isSymbolicLink());
    assert.equal(dirname(tmp), parent);
    assert.match(basename(tmp), /^\.knowledge-test-[A-Za-z0-9]{6}$/);
    assert.equal(await realpath(tmp), tmp);
    assert.deepEqual([now.dev, now.ino], [before.dev, before.ino]);
    await rm(tmp, { recursive: true, maxRetries: 3 });
  });

  const cwd = join(tmp, '项目');
  const root = join(tmp, '资料');
  await mkdir(cwd);
  await mkdir(root);
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  }
  const backupDir = join(tmp, '备份');
  const api = createKnowledge(createStore(join(tmp, '配置')), { backupDir });
  return {
    root,
    backupDir,
    cwd,
    api,
    panel: (method, params = {}, signal) => api.panel(cwd, method, params, signal),
    tool: async args => JSON.parse(await api.tool(cwd, args)),
    context: () => api.context(cwd),
  };
}

test('预览列出相对路径、提名同名主干，确认绑定前不写入项目', async t => {
  const { root, panel, context } = await fixture(t, {
    'A.txt': '说明', [main]: '红杉总览', '子目录/步骤.markdown': '步骤', '插图.svg': '<svg/>',
  });
  const before = await panel('state');
  assert.equal(before.bound, false);
  const preview = await panel('inspect', { root });
  assert.equal(preview.root, root);
  assert.equal(preview.main, main);
  assert.deepEqual(preview.files, ['A.txt', '子目录/步骤.markdown', main]);
  assert.deepEqual(await panel('state'), before);
  assert.equal(await context(), '');
  assert.equal((await panel('bind', { root, main: '' })).main, main);
  assert.match(await context(), /红杉总览/);
});

test('空文件夹可预览，没有可选主干时不创建绑定', async t => {
  const { root, panel, context } = await fixture(t);
  const preview = await panel('inspect', { root });
  assert.deepEqual(preview.files, []);
  assert.equal(preview.main, '');
  await assert.rejects(panel('bind', { root, main: preview.main }), /文件夹/);
  assert.equal((await panel('state')).bound, false);
  assert.equal(await context(), '');
});

test('新库主干不在清单中或超出读取上限时，不覆盖原绑定', async t => {
  const { root, panel, tool } = await fixture(t, { [main]: '原库内容' });
  await panel('bind', { root, main });
  const before = await panel('state');
  const other = join(dirname(root), '另一个库');
  await mkdir(other);
  await writeFile(join(other, '超大.md'), Buffer.alloc(1024 * 1024 + 1));
  assert.deepEqual((await panel('inspect', { root: other })).files, ['超大.md']);
  await assert.rejects(panel('bind', { root: other, main }), /文件列表/);
  assert.deepEqual(await panel('state'), before);
  await assert.rejects(panel('bind', { root: other, main: '超大.md' }), /1 MiB/);
  assert.deepEqual(await panel('state'), before);
  assert.equal((await tool({ action: 'main' })).text, '原库内容');
});

test('主干丢失后 state 仍返回原绑定、错误和候选文件，重选后恢复', async t => {
  const next = '备选/新主干.txt';
  const { root, panel, context } = await fixture(t, { [main]: '旧内容', [next]: '重选后的内容' });
  await panel('bind', { root, main });
  const file = join(root, main);
  assert.equal(dirname(file), root);
  assert.equal(await realpath(file), file);
  await unlink(file);
  const state = await panel('state');
  assert.equal(state.bound, true);
  assert.equal(state.root, root);
  assert.equal(state.main, main);
  assert.match(state.error, /重新选择/);
  assert.deepEqual(state.files, [next]);
  await panel('bind', { root: state.root, main: state.files[0] });
  const restored = await panel('state');
  assert.equal(restored.error, '');
  assert.equal(restored.main, next);
  assert.match(await context(), /重选后的内容/);
});

test('长笔记按 8000 字符连续翻页，上下文只给前 2200 字符并标注截断', async t => {
  const text = '<标题>'.padEnd(2200, '甲') + '摘要之外'.padEnd(5800, '乙') + '第二页'.padEnd(8000, '丙') + '末页';
  const { root, panel, tool, context } = await fixture(t, { [main]: text });
  await panel('bind', { root, main });
  const first = await tool({ action: 'main' });
  assert.equal(first.nextOffset, 8000);
  const second = await tool({ action: 'read', path: main, offset: first.nextOffset });
  assert.equal(second.nextOffset, 16000);
  const last = await tool({ action: 'main', offset: second.nextOffset });
  assert.equal(last.nextOffset, null);
  assert.deepEqual([first.text.length, second.text.length, last.text.length], [8000, 8000, 2]);
  assert.equal(first.text + second.text + last.text, text);
  await assert.rejects(tool({ action: 'main', offset: -1 }), /offset/);
  const prompt = await context();
  assert.doesNotMatch(prompt, /<标题>|摘要之外|第二页|末页/);
  assert.deepEqual(JSON.parse(prompt.slice(prompt.indexOf('\n') + 1)), {
    main, excerpt: text.slice(0, 2200), truncated: true,
  });
});

test('导图从压缩数据还原层级，面板、工具和上下文不返回原始元数据或预览', async t => {
  // tree.test.mjs 的合成 LZString 样本：总览 → 分支 → 主题，另有别名指向目标。
  const metadata = 'N4IgTg9hAuIFygCYENrPqaBTAHrOIAPAA4B8g3AaATkYQPRkgC+ANCAMYAWAlgDaJhYA7eAG0kqdAhDY88ImUIBnaJAEBzUoDAlQPSmtJSvW16zNl178hcUSBRoMU3PjmlA3HKAMjMOlGLDjz6CRALoMQUxitpLSjiSkhMgABOz8AGYAvAA6IIB3boDgFhmkgNRKgLAqtMgxdJ7GPmb+lkFBDEA=';
  const map = [
    '# metadata', '```metadata', metadata, '```',
    '# svgdata', '```svgdata', '<svg>预览专用字串</svg>', '```',
    '# linkdata', '- [[目标]]_[目标]', '# textdata', '总览', '分支', '主题', '别名',
  ].join('\n');
  const { root, panel, tool, context } = await fixture(t, { [main]: map, '目标.md': '目标内容' });
  await panel('bind', { root, main });
  const note = await panel('read', { path: main });
  assert.equal(note.isMap, true);
  assert.equal(note.tree.children[0].children[0].title, '主题');
  assert.equal(note.tree.children[1].link, '目标.md');
  const responses = [note, await tool({ action: 'main' }), await tool({ action: 'read', path: main }),
    await context(), await panel('search', { query: '总览' }), await tool({ action: 'search', query: '总览' })];
  for (const response of responses) {
    const serialized = JSON.stringify(response);
    assert.match(serialized, /总览/);
    assert.ok(!serialized.includes(metadata));
    assert.doesNotMatch(serialized, /metadata|svgdata|预览专用字串|<svg|<strong|<a href/i);
  }
});

test('双链别名保留可见标题，目标去重为库内真实路径，沿节点可来回读取', async t => {
  const target = '教程/步骤.markdown';
  const { root, panel } = await fixture(t, {
    [main]: '# 入口\n- [[教程/步骤#章节|下一步]]\n- [[步骤]]',
    [target]: '# 章节\n- [[../资料|返回]]',
  });
  await panel('bind', { root, main });
  const note = await panel('read', { path: main });
  assert.deepEqual(note.links, [target]);
  const step = note.tree.children[0];
  assert.equal(step.title, '下一步');
  assert.equal(step.link, target);
  const linked = await panel('read', { path: step.link });
  assert.equal(linked.tree.title, '章节');
  const back = linked.tree.children[0];
  assert.equal(back.link, main);
  assert.equal((await panel('read', { path: back.link })).text, note.text);
});

test('裸名重名、越界、缺失和自链接不跳转；显式路径仍可指向同名笔记', async t => {
  const { root, panel } = await fixture(t, {
    [main]: '# 入口\n- [[流程]]\n- [[../步骤]]\n- [[缺失]]\n- [[资料]]\n- [[乙/流程|指定流程]]',
    '甲/流程.md': '甲', '乙/流程.md': '乙', '步骤.md': '不能回退到库内短名',
  });
  await panel('bind', { root, main });
  const note = await panel('read', { path: main });
  assert.deepEqual(note.links, ['乙/流程.md']);
  assert.deepEqual(note.tree.children.map(node => [node.title, node.link]), [
    ['流程', undefined], ['步骤', undefined], ['缺失', undefined], ['资料', undefined], ['指定流程', '乙/流程.md'],
  ]);
});

test('文本保存保持原换行与 BOM；未改动时逐字节返回原文且不落盘', async t => {
  const original = '\uFEFF# 标题\r\n\r\n正文  ';
  const { root, panel, backupDir } = await fixture(t, { [main]: original });
  await panel('bind', { root, main });
  const opened = await panel('edit', { path: main });
  assert.equal(opened.kind, 'text');
  assert.equal(opened.text, '# 标题\n\n正文  ');
  const same = await panel('save', { path: main, revision: opened.revision, kind: 'text', text: opened.text });
  assert.equal(same.revision, opened.revision);
  assert.equal(same.backup, null);
  assert.equal(await readFile(join(root, main), 'utf8'), original);
  const changed = await panel('save', { path: main, revision: opened.revision, kind: 'text',
    text: opened.text.replace('正文', '新正文') });
  assert.equal(changed.backup.startsWith(backupDir), true);
  assert.equal(await readFile(join(root, main), 'utf8'), '\uFEFF# 标题\r\n\r\n新正文  ');
  assert.equal(await readFile(changed.backup, 'utf8'), original);
});

test('混用换行或单独 CR 的笔记不改动可原样保存，改动时拒绝并提示先统一换行', async t => {
  for (const original of ['第一行\n第二行\r\n第三行', '第一行\r第二行']) {
    const { root, panel } = await fixture(t, { [main]: original });
    await panel('bind', { root, main });
    const opened = await panel('edit', { path: main });
    const same = await panel('save', { path: main, revision: opened.revision, kind: 'text', text: opened.text });
    assert.equal(same.backup, null);
    assert.equal(await readFile(join(root, main), 'utf8'), original);
    await assert.rejects(
      panel('save', { path: main, revision: opened.revision, kind: 'text', text: `${opened.text}\n新增` }),
      { message: /换行/ });
    assert.equal(await readFile(join(root, main), 'utf8'), original);
  }
});

test('提交完成后请求再取消也返回新版本，不留下客户端看不懂的旧 revision', async t => {
  const { root, panel } = await fixture(t, { [main]: '原文' });
  await panel('bind', { root, main });
  const opened = await panel('edit', { path: main });
  const controller = new AbortController();
  const rename = fs.renameSync;
  const injected = t.mock.method(fs, 'renameSync', (from, to) => {
    rename(from, to);
    controller.abort();
  });
  try {
    const saved = await panel('save',
      { path: main, revision: opened.revision, kind: 'text', text: '已写入' }, controller.signal);
    assert.equal(controller.signal.aborted, true);
    assert.notEqual(saved.revision, opened.revision);
    assert.equal(await readFile(join(root, main), 'utf8'), '已写入');
    assert.equal((await panel('edit', { path: main })).revision, saved.revision);
  } finally {
    injected.mock.restore();
  }
});

test('AI 工具 links 返回超长双链目标的完整库内路径，不截断到 180 字符', async t => {
  const dirs = Array.from({ length: 5 }, (_, i) => `层${i + 1}${'长'.repeat(40)}`);
  const longTarget = `${dirs.join('/')}/目标笔记.md`;
  assert.ok(longTarget.length > 180, `路径过短：${longTarget.length}`);
  assert.ok(longTarget.length >= 200 && longTarget.length <= 230, `路径长度 ${longTarget.length}`);
  const { root, panel, tool } = await fixture(t, {
    [main]: `入口：[[${longTarget}]]\n`,
    [longTarget]: '目标正文',
  });
  await panel('bind', { root, main });
  const mainResult = await tool({ action: 'main' });
  assert.deepEqual(mainResult.links, [longTarget]);
  assert.equal(mainResult.links[0].length, longTarget.length);
  assert.notEqual(mainResult.links[0].length, 180);
  assert.ok(mainResult.text.includes(`[[${longTarget}]]`));
  const readResult = await tool({ action: 'read', path: main });
  assert.deepEqual(readResult.links, [longTarget]);
  assert.equal(readResult.links[0].length, longTarget.length);
});

test('导图主干超过 8000 字符时按行截断，不留半截双链且 excerpt 内双链都是库内文件', async t => {
  const nodes = Array.from({ length: 40 }, (_, i) => {
    const name = `条目${i + 1}`;
    return { name, target: `章/${name}.md`, line: `节点${i + 1}${'长'.repeat(238)} [[章/${name}.md|${name}]]` };
  });
  const map = [
    '# metadata', '```metadata', '1', '```',
    '# linkdata', ...nodes.map(node => `- [[${node.target}]]_[${node.name}]`),
    '# textdata', ...nodes.map(node => node.line),
  ].join('\n');
  const files = { [main]: map };
  for (const node of nodes) files[node.target] = '目标正文';
  const { root, panel, context } = await fixture(t, files);
  await panel('bind', { root, main });
  const prompt = await context();
  const value = JSON.parse(prompt.slice(prompt.indexOf('\n') + 1));
  assert.equal(value.main, main);
  assert.equal(value.truncated, true);
  assert.ok(value.excerpt.length <= 8000, `excerpt 超出 8000：${value.excerpt.length}`);
  assert.doesNotMatch(value.excerpt, /\[\[[^\[\]]*$/);
  assert.doesNotMatch(value.excerpt, /→\s*$/);
  const linked = [...value.excerpt.matchAll(/→ \[\[([^\[\]]+)\]\]/g)].map(match => match[1]);
  assert.ok(linked.length > 0, '截断后应仍保留完整双链行');
  for (const path of linked) assert.ok(Object.hasOwn(files, path), `excerpt 中出现库外目标：${path}`);
});

test('提交前 guard 抛错（模拟解绑或换库）时不写盘、不留备份临时件，之后仍可保存', async t => {
  const original = '原始内容\n';
  const { root, backupDir, cwd, api, panel } = await fixture(t, { [main]: original });
  await panel('bind', { root, main });
  const opened = await panel('edit', { path: main });
  assert.equal(opened.kind, 'text');
  const guard = () => {
    const error = new Error('知识库绑定已变化，保存已取消。');
    error.code = 'CHANGED';
    throw error;
  };
  await assert.rejects(
    api.panel(cwd, 'save', { path: main, revision: opened.revision, kind: 'text', text: '新内容' },
      undefined, guard),
    error => error instanceof Error && error.code === 'CHANGED' && /知识库绑定已变化/.test(error.message));
  assert.equal(await readFile(join(root, main), 'utf8'), original);
  assert.deepEqual(await readdir(root), [main]);
  const leftovers = await readdir(backupDir, { recursive: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  assert.deepEqual(leftovers.filter(name => name.includes('.bak') || name.includes('.dsh-')), []);
  const saved = await panel('save', { path: main, revision: opened.revision, kind: 'text', text: '新内容' });
  assert.equal(await readFile(join(root, main), 'utf8'), '新内容');
  assert.notEqual(saved.revision, opened.revision);
});

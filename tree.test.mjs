import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTree } from './tree.mjs';

// 前序收集，根计为第 1 层；每种输入都必须满足同一节点契约。
function checkedNodes(text, options = {}) {
  const root = buildTree({ path: '示例.md', text, links: [], isMap: false, ...options });
  const nodes = [];
  function visit(node, depth) {
    assert.ok(depth <= 32, '树深超过 32 层');
    assert.ok(nodes.length < 1000, '节点超过 1000 个');
    assert.equal(typeof node.title, 'string');
    assert.ok(node.title.length <= 256, '标题超过 256 个字符');
    assert.ok(Array.isArray(node.children));
    if ('link' in node) assert.equal(typeof node.link, 'string');
    const keys = 'link' in node ? ['children', 'link', 'title'] : ['children', 'title'];
    assert.deepEqual(Object.keys(node).sort(), keys);
    nodes.push(node);
    for (const child of node.children) visit(child, depth + 1);
  }
  visit(root, 1);
  return nodes;
}

test('Markdown 标题和缩进决定父子关系，别名不改变链接目标', () => {
  const text = '# 示例\n## 流程\n### 制作\n- 准备\n  - [[目标|别名]]\n- 验收';
  const nodes = checkedNodes(text, { links: ['目标'] });
  const flow = nodes.find(n => n.title === '流程');
  const step = flow?.children.find(n => n.title === '制作');
  assert.ok(step, '制作应是流程的子标题');
  assert.deepEqual(step.children.map(n => n.title), ['准备', '验收']);
  assert.equal(step.children[0].children[0]?.link, '目标');
});

test('多篇内部引用各保留可解析的候选目标，包括父目录路径和转义别名', () => {
  const [root] = checkedNodes('# 入口\n参考 [[../上级.md#概述|上级]] 和 ![[子/指南\\|入门]]');
  assert.deepEqual(root.children[0].children, [
    { title: '上级', link: '../上级.md', children: [] },
    { title: '入门', link: '子/指南', children: [] },
  ]);
  const [, single] = checkedNodes('- [[../foo.md]]');
  assert.equal(single.link, '../foo.md');
});

test('跳过前置属性与围栏，多篇一级标题保留在文件名根下', () => {
  const lines = ['---', 'desc: |', '  ---', '  # 属性', '---', '# 甲', '- ```txt',
    '  ```js', '  # 代码', '  ```', '# 乙', '1. `[[示例]]` 和 [[指南]]'];
  const [root] = checkedNodes(lines.join('\n'), { path: '目录/总览.MarkDown' });
  assert.equal(root.title, '总览');
  assert.deepEqual(root.children.map(n => n.title), ['甲', '乙']);
  assert.equal(root.children[1].children[0].link, '指南');
});

test('导图优先使用 metadata 的层级，去除标签并识别标题匹配和超链接', () => {
  // LZString.compressToBase64(JSON.stringify({root}))；每个节点为 {data:{text:'<p>…</p>'}, children}。
  // 原树：总览 → [<strong>分支</strong> → 主题, <a href="目标">别名</a>]。
  const metadata = 'N4IgTg9hAuIFygCYENrPqaBTAHrOIAPAA4B8g3AaATkYQPRkgC+ANCAMYAWAlgDaJhYA7eAG0kqdAhDY88ImUIBnaJAEBzUoDAlQPSmtJSvW16zNl178hcUSBRoMU3PjmlA3HKAMjMOlGLDjz6CRALoMQUxitpLSjiSkhMgABOz8AGYAvAA6IIB3boDgFhmkgNRKgLAqtMgxdJ7GPmb+lkFBDEA=';
  const [root] = checkedNodes('过时的纯文本', { isMap: true, metadata, links: ['目标', '主题'] });
  assert.deepEqual(root, {
    title: '总览',
    children: [
      { title: '分支', children: [{ title: '主题', link: '主题', children: [] }] },
      { title: '别名', link: '目标', children: [] },
    ],
  });
});

test('非法 metadata 回退到纯文本，跳过 textdata 标记并去掉块 ID', () => {
  const text = '# textdata\n主题\n分项 ^12345678-1234-4234-8234-123456789abc\n备注';
  for (const metadata of [undefined, '!invalid!', 'N4IgTg9h', 'BYUwNmD2Q===', 'A'.repeat(524_292)]) {
    const [root] = checkedNodes(text, { isMap: true, metadata, links: ['目录/分项.md'] });
    assert.equal(root.title, '主题');
    assert.deepEqual(root.children.map(n => n.title), ['分项', '备注']);
    assert.equal(root.children[0].link, '目录/分项.md');
  }
});

test('不猜测重复标题去向，不输出外部协议和原始 HTML 属性', () => {
  const text = '# textdata\n中心\n同名\n<p><a href="javascript:alert(1)">外部 &amp; 文本</a></p>';
  const [root] = checkedNodes(text, { isMap: true, links: ['甲/同名', '乙/同名'] });
  assert.deepEqual(root.children, [
    { title: '同名', children: [] },
    { title: '外部 & 文本', children: [] },
  ]);
});

test('超长标题、深层嵌套和超量列表仍返回有界的树', () => {
  const deep = Array.from({ length: 40 }, (_, i) => `${'  '.repeat(i)}- 层${i}`);
  const wide = Array.from({ length: 1100 }, (_, i) => `- 条目${i}`);
  const nodes = checkedNodes([`# ${'长'.repeat(300)}`, ...deep, ...wide].join('\n'));
  assert.ok(nodes.length > 1, '应保留部分内容，不能只返回空根');
});

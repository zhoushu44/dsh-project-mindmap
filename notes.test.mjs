import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNote } from './notes.mjs';

const rootId = '^12345678-90ab-4cde-8123-456789abcdef';
const childId = '^fedcba98-7654-4321-abcd-0123456789ab';
const encodedMetadata = 'N4IgLghg5gziBcBtAXQF8g==';

// 按 SimpleMindMap 导出格式构造，不依赖本地笔记库。
const mapHeader = [
  '---',
  'path: 示例/导图.md',
  'tags:',
  '  - simplemindmap',
  '---',
  '> 请勿修改除YAML外的任何信息',
  '# metadata',
  '```metadata',
  encodedMetadata,
  '```',
  '# svgdata',
  '```svgData',
  '<svg><text>[[预览并非链接]]</text></svg>',
  '```',
  '# linkdata',
];

test('null、undefined 和空串返回空普通笔记', () => {
  for (const raw of [null, undefined, '']) {
    assert.deepEqual(parseNote(raw), { text: '', links: [], isMap: false }, String(raw));
  }
});

test('普通 Markdown 保留首尾空行、行序、缩进、硬换行和块标识', () => {
  const text = `\n# 笔记\n\n第二项  \n  - 第一项 ${rootId}\n\n\n正文\n`;
  assert.deepEqual(parseNote(text), { text, links: [], isMap: false });
});

test('去掉开头 BOM 并将 CRLF 归一为 LF，不合并空行', () => {
  const raw = '\uFEFF---\r\ntags: [示例]\r\n---\n\r\n正文\r\n';
  assert.deepEqual(parseNote(raw), {
    text: '---\ntags: [示例]\n---\n\n正文\n',
    links: [],
    isMap: false,
  });
});

test('普通笔记仅在链接目标中去掉别名和锚点并去重，原文不变', () => {
  const text = '见 [[目录/入门#步骤|教程]] 和 [[目录/入门]]。\n[[常见问题|帮助]]、[[常见问题#^abc]]';
  const note = parseNote(text);
  assert.equal(note.isMap, false);
  assert.equal(note.text, text);
  assert.deepEqual(note.links.toSorted(), ['目录/入门', '常见问题'].toSorted());
});

test('只有 # metadata 标题的普通 Markdown 不误判为导图', () => {
  const text = '# metadata\n\n作者：示例\n';
  assert.deepEqual(parseNote(text), { text, links: [], isMap: false });
});

test('普通 Markdown 中的 metadata 代码块保留原文，不返回 metadata 字段', () => {
  const text = ['# 示例', '```metadata', encodedMetadata, '```', '正文'].join('\n');
  assert.deepEqual(parseNote(text), { text, links: [], isMap: false });
});

test('独立的 # textdata 标题不构成导图，标题前后的普通正文均保留', () => {
  const text = '前言\n\n# textdata\n\n普通正文\n';
  assert.deepEqual(parseNote(text), { text, links: [], isMap: false });
});

test('仅有 linkdata 和 textdata 两节，无 YAML 或 UUID 也能识别为导图', () => {
  const raw = '# linkdata\n- [[指南]]_[指南]\n# textdata\n中心节点';
  const note = parseNote(raw);
  assert.equal(note.isMap, true);
  assert.deepEqual(note.text.split('\n').filter(Boolean), ['# textdata', '中心节点']);
  assert.deepEqual(note.links, ['指南']);
  assert.equal(Object.hasOwn(note, 'metadata'), false);
});

test('导图的 metadata 代码块为空或仅含空白时不返回 metadata 字段', () => {
  for (const blank of ['', '  \t']) {
    const header = mapHeader.map(line => line === encodedMetadata ? blank : line);
    const note = parseNote([...header, '# textdata', `中心节点 ${rootId}`].join('\n'));
    assert.equal(note.isMap, true);
    assert.equal(Object.hasOwn(note, 'metadata'), false);
  }
});

test('导图正文仅保留 textdata 标题与节点，metadata 单独返回原始编码', () => {
  const raw = '\uFEFF' + [
    ...mapHeader,
    '- [[入口]]_[入口]',
    '# textdata',
    `中心节点 ${rootId}`,
    '',
    `子节点：2^3 ${childId}`,
  ].join('\r\n');
  const note = parseNote(raw);
  assert.equal(note.isMap, true);
  assert.deepEqual(note.text.split('\n').filter(Boolean), ['# textdata', '中心节点', '子节点：2^3']);
  assert.deepEqual(note.links, ['入口']);
  assert.equal(note.metadata, encodedMetadata);
});

test('导图合并 linkdata 和节点中的目标，跨区去重且不收录 SVG 中的伪链接', () => {
  const raw = [
    ...mapHeader,
    '- [[索引#目录|总览]]_[总览]',
    '- [[手册#说明]]_[手册]',
    '# textdata',
    `参考 [[手册|指南]] 和 [[案例#演示|示范]] ${rootId}`,
    `再看 [[案例]] ${childId}`,
  ].join('\n');
  const note = parseNote(raw);
  assert.equal(note.isMap, true);
  assert.deepEqual(note.links.toSorted(), ['索引', '手册', '案例'].toSorted());
});

test('导图的 linkdata 为空时仍提取节点中的链接', () => {
  const raw = [...mapHeader, '# textdata', `参阅 [[操作指南#安装]] ${rootId}`].join('\n');
  const note = parseNote(raw);
  assert.equal(note.isMap, true);
  assert.deepEqual(note.links, ['操作指南']);
});

test('导图缺少 textdata 时正文为空，保留原始 metadata 和清洗后的链接', () => {
  const raw = [...mapHeader, '- [[指南#安装|开始]]_[开始]', '- [[指南]]_[指南]'].join('\n');
  assert.deepEqual(parseNote(raw), {
    text: '',
    links: ['指南'],
    isMap: true,
    metadata: encodedMetadata,
  });
});

test('仅靠 YAML 中行内或列表标签也能识别缺少 metadata 和 textdata 的导图', () => {
  for (const tags of ['tags: [SimpleMindMap]', 'tags:\n  - 主题\n  - simplemindmap']) {
    const raw = `---\n${tags}\n---\n# linkdata\n- [[目标]]`;
    assert.deepEqual(parseNote(raw), { text: '', links: ['目标'], isMap: true });
  }
});

test('普通笔记忽略空目标和本地锚点，嵌入与普通链接清洗后按首次出现顺序去重', () => {
  const text = '[[]] [[   ]] [[#标题]] [[  资料  ]] ![[文件#标题|别名]]\n[[资料|引用]] [[入口]] [[文件]]';
  assert.deepEqual(parseNote(text), { text, links: ['资料', '文件', '入口'], isMap: false });
});

test('独立 textdata 加行末 UUID 即可判图，只去掉末尾标识并保留缩进、空行和幂次', () => {
  const raw = `# textdata\n根节点 ${rootId}\n\n  子节点 2^3 ${childId}`;
  assert.deepEqual(parseNote(raw), {
    text: '# textdata\n根节点\n\n  子节点 2^3',
    links: [],
    isMap: true,
  });
});

test('只有 linkdata 和导图专用链接签名时仍判图，正文为空', () => {
  const raw = '# linkdata\n- [[目标]]_[目标]';
  assert.deepEqual(parseNote(raw), { text: '', links: ['目标'], isMap: true });
});

test('textdata 后的 svg 区段不进入正文，预览链接也不收录', () => {
  const raw = '# linkdata\n- [[目标]]_[目标]\n# textdata\n正文\n# svg\n<svg>[[预览]]</svg>';
  assert.deepEqual(parseNote(raw), { text: '# textdata\n正文', links: ['目标'], isMap: true });
});

test('普通 Markdown 在代码块内示范导图小节时不截断正文', () => {
  const text = '---\ntitle: simplemindmap\n---\n介绍\n```md\n# linkdata\n# textdata\n```\n结语';
  assert.deepEqual(parseNote(text), { text, links: [], isMap: false });
});

test('只有 metadata 代码块、没有 UID 行和 simplemindmap 标签的导图仍判图', () => {
  for (const metadata of ['1', '任意字符串']) {
    const raw = ['# metadata', '```metadata', metadata, '```', '# textdata', '根节点'].join('\n');
    assert.deepEqual(parseNote(raw), { text: '# textdata\n根节点', links: [], isMap: true, metadata }, metadata);
  }
});

test('只有 # metadata 与 # textdata 两个空标题的普通笔记不误判为导图', () => {
  for (const body of ['普通正文', '含 [[入口]] 的双链']) {
    const text = ['# metadata', '# textdata', body].join('\n');
    const note = parseNote(text);
    assert.equal(note.isMap, false, body);
    assert.equal(note.text, text);
    assert.equal(Object.hasOwn(note, 'metadata'), false);
    assert.deepEqual(note.links, body.includes('[[入口]]') ? ['入口'] : []);
  }
});

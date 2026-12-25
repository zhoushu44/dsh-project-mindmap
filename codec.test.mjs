import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTree, decodeMap, encodeMap } from './tree.mjs';

const node = text => ({ data: { text } });

test('旧版裸节点匹配固定 LZ-String 向量，包括全部四种 Base64 填充长度', () => {
  const vectors = [
    ['', 'N4IgJghgLhIFyigUwB5XiEBfLQ=='],
    ['x', 'N4IgJghgLhIFyigUwB5XiFIC+2g='],
    ['xx', 'N4IgJghgLhIFyigUwB5XiFKQF8dA'],
    ['xxxx', 'N4IgJghgLhIFyigUwB5XiFWUgL66A==='],
  ];
  for (const [text, metadata] of vectors) {
    assert.equal(encodeMap(node(text)), metadata);
    assert.deepEqual(decodeMap(` \t${metadata}\r\n`), node(text));
    assert.deepEqual(buildTree({ isMap: true, metadata, text: '旧正文' }), {
      title: text || '无标题', children: [],
    });
  }
});

test('完整文档保留主题、视图、未知字段和 UTF-16 码元，展示树不泄露这些字段', () => {
  const doc = {
    layout: 'logicalStructure',
    root: {
      data: { text: '<p>主图 🧭</p>', uid: 'a', richText: true, expand: false },
      children: [{ data: { text: '分支', hyperlink: '子目录/笔记', uid: 'b' }, children: [] }],
    },
    theme: { template: 'custom', config: { fontFamily: '宋体', opacity: 0.5 } },
    view: { translate: [-0.5, 7], scale: 1.2 },
    extra: { ['__proto__']: '保留', constructor: null, raw: '\0ÿĀ\ud800X\udfff🧩中文',
      escaped: '\\"[,{,'.repeat(20_000) },
  };
  const copy = structuredClone(doc);
  const metadata = encodeMap(doc);
  assert.deepEqual(doc, copy);
  const decoded = decodeMap(metadata);
  assert.deepEqual(decoded, copy);
  assert.equal(encodeMap(decoded), metadata);
  assert.deepEqual(buildTree({ isMap: true, metadata }), {
    title: '主图 🧭', children: [{ title: '分支', link: '子目录/笔记', children: [] }],
  });
});

test('非法、截断、超长、尾部位不全为零、缺节点和过深的 metadata 全部降级', () => {
  const valid = 'N4IgJghgLhIFyigUwB5XiFKQF8dA';
  // {data:{text:'正常'}, extra: ...} 在 extra 中嵌套 128 层数组。
  const tooDeep = 'N4IgJghgLhIFyigUwB5XiQxtaA49EBfAGhFSgCdY4Btam2u+hxp5l1t9jxgBgF0/+BgocJGix4iZKnSReIA=';
  const bad = [undefined, null, 1, {}, '', 'bad!', 'BYUwNmD2Q===', 'N4XyA===', tooDeep,
    valid.slice(0, -4), valid + 'AAAA', valid.slice(0, -1) + 'B', valid.padStart(524_289)];
  for (const metadata of bad) {
    assert.equal(decodeMap(metadata), undefined);
    assert.deepEqual(buildTree({ isMap: true, metadata, text: '# textdata\n备用' }), {
      title: '备用', children: [],
    });
  }
});

test('非法根或 JSON 序列化有损时，中文报错而非静默丢字段', () => {
  const cyclic = node('循环');
  cyclic.child = cyclic;
  const bad = [cyclic, null, undefined, {}, { root: node(7) }];
  for (const extra of [1n, undefined, Infinity, NaN, -0, () => {}, new Array(1)]) {
    bad.push({ root: node('中心'), extra });
  }
  for (const doc of bad) assert.throws(() => encodeMap(doc), /导图/);
});

test('JSON 长度、容器深度和项数含隐藏字段，精确上限可回读，超出即拒绝', () => {
  const doc = { root: node('中心'), extra: '' };
  doc.extra = '图'.repeat(1_048_576 - JSON.stringify(doc).length);
  assert.deepEqual(decodeMap(encodeMap(doc)), doc);
  doc.extra += '图';
  assert.throws(() => encodeMap(doc), /导图/);

  doc.extra = 0;
  for (let i = 0; i < 127; i++) doc.extra = [doc.extra];
  assert.deepEqual(decodeMap(encodeMap(doc)), doc);
  doc.extra = [doc.extra];
  assert.throws(() => encodeMap(doc), /嵌套/);

  doc.extra = Array(65_532).fill(0);
  assert.deepEqual(decodeMap(encodeMap(doc)), doc);
  doc.extra.push(0);
  assert.throws(() => encodeMap(doc), /导图/);
});

test('高熵数据在 JSON 长度上限之前就会触发压缩字典上限', () => {
  const text = Array.from({ length: 34_000 }, (_, i) => String.fromCharCode(0x1000 + i)).join('');
  assert.throws(() => encodeMap({ root: node(text) }), /字典过大/);
});

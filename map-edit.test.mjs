import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { editableTree, writeMap } from './map-edit.mjs';
import { parseNote } from './notes.mjs';
import { buildTree, decodeMap, encodeMap } from './tree.mjs';

const id = n => `abcde123-abcd-4abc-bcde-${String(n).padStart(12, '0')}`;
const node = (n, text, children = []) => ({ data: { text: `<p>${text}</p>`, uid: id(n), richText: true }, children });
const fresh = (n, title = '新增') => ({ id: id(n), title, children: [] });
const decoded = raw => decodeMap(parseNote(raw).metadata);
const doc = {
  layout: 'logicalStructure',
  root: node(1, ' 总览', [
    node(2, '<a href="商品查询">商品查询</a>', [node(3, '同名')]),
    node(4, '同名'),
    node(5, "<a href='资料/A&amp;B'>查看</a>"),
  ]),
  theme: { template: '自定义', config: { background: '#ddd' } },
  view: { scale: 1.1, offset: [2, -9] },
  future: { ['__proto__']: '不丢未知字段', constructor: null },
};
doc.root.data.freeNodeTrees = [];
doc.root.children[0].data.style = { color: '#fff', weight: 700 };
doc.root.children[0].expand = false;
doc.root.children[0].children[0].unknown = ['同名不同节点'];
const yaml = '\uFEFF---\npath: 资料/导图.md\ntags: [simplemindmap]\n# 备注\n---\n> 勿改 YAML 以外的内容';
const metadata = encodeMap(doc);
const sample = [yaml, '# metadata', '```metadata', ` ${metadata}  `, '```', '# svgdata', '```svgData', '', '```',
  '# linkdata', ' - [[商品查询]]_[商品查询]  ', '- [[资料/A&B]]_[查看]',
  '# textdata', ` 总览 ^${id(1)}`, '', `商品查询 ^${id(2)}`, '', `同名 ^${id(3)}\t`, '', `同名 ^${id(4)}`, '', `查看 ^${id(5)}`,
].join('\n');
const withDoc = changed => sample.replace(metadata, encodeMap(changed));
const minimal = (root, lines) => ['# metadata', '```metadata', encodeMap({ root }), '```',
  '# linkdata', '# textdata', ...lines].join('\n');

test('编辑树仅含 UID、纯显示文字、子节点和原始内部链接；无操作逐字节往返', () => {
  const tree = editableTree(sample);
  assert.deepEqual(tree, {
    id: id(1), title: ' 总览', children: [
      { id: id(2), title: '商品查询', link: '商品查询', children: [fresh(3, '同名')] },
      fresh(4, '同名'), { ...fresh(5, '查看'), link: '资料/A&B' },
    ],
  });
  for (const suffix of ['', '\n', '\n\n', '\n\n## 附录\n不要修改\n']) {
    for (const eol of ['\n', '\r\n']) {
      const raw = (sample + suffix).replaceAll('\n', eol);
      assert.deepEqual(editableTree(raw), tree);
      assert.equal(writeMap(raw, tree), raw);
    }
  }
});

test('改名仅改变对应 UID 的文字，保留 href、样式、未知字段、BOM、混合换行和其他章节', () => {
  const raw = sample.replaceAll('\n', '\r\n') + '\n\n# 其他节\n```md\n# linkdata\n```\n\n';
  const tree = editableTree(raw);
  const title = `  别名 & "' 🧭 `;
  tree.children[0].title = title;
  tree.children[0].link = '目录/已解析路径.md';
  tree.children[0].children[0].title = ' 仅改一处';
  const copy = structuredClone(tree);
  const saved = writeMap(raw, tree);
  assert.deepEqual(tree, copy);
  const expected = structuredClone(doc);
  expected.root.children[0].data.text = '<p><a href="商品查询">  别名 &amp; &quot;&#39; 🧭 </a></p>';
  expected.root.children[0].children[0].data.text = '<p> 仅改一处</p>';
  assert.deepEqual(decoded(saved), expected);
  assert.equal(saved, raw.replace(metadata, encodeMap(expected))
    .replace(`商品查询 ^${id(2)}`, `${title} ^${id(2)}`)
    .replace(`同名 ^${id(3)}`, ` 仅改一处 ^${id(3)}`));
  assert.equal(editableTree(saved).children[0].link, '商品查询');
  assert.equal(writeMap(saved, editableTree(raw)), raw);
});

test('同级调序同步前序文字、链接列表及整棵子树，链接目标属性原样保留', () => {
  const tree = editableTree(sample);
  tree.children.reverse();
  tree.children[0].title = '新显示名';
  const saved = writeMap(sample, tree);
  assert.deepEqual(editableTree(saved), tree);
  assert.deepEqual(decoded(saved).root.children[2], doc.root.children[0]);
  assert.equal(decoded(saved).root.children[0].data.text, "<p><a href='资料/A&amp;B'>新显示名</a></p>");
  assert.ok(saved.includes('# linkdata\n - [[商品查询]]_[商品查询]  \n- [[资料/A&B]]_[查看]\n# textdata'));
  assert.deepEqual([...saved.matchAll(/\^([\da-f-]{36})/g)].map(m => m[1]), [1, 5, 4, 2, 3].map(id));
  assert.ok(!saved.endsWith('\n'));
});

test('新增节点使用富文本安全转义，客户端 link 或 HTML 字符串不会改变节点链接', () => {
  const raw = sample.replaceAll('\n', '\r\n');
  const tree = editableTree(raw);
  delete tree.children[0].link;
  tree.children[1].link = '伪造';
  tree.children.push({ ...fresh(6, `<a href="伪造">& '🧭'</a>`), link: '伪造', children: [fresh(7, ' <中文> ')] });
  const saved = writeMap(raw, tree);
  const freshNode = decoded(saved).root.children.at(-1);
  assert.deepEqual(freshNode.data, {
    uid: id(6), expand: true, richText: true, isActive: false,
    text: '<p>&lt;a href=&quot;伪造&quot;&gt;&amp; &#39;🧭&#39;&lt;/a&gt;</p>',
  });
  assert.equal(freshNode.children[0].data.text, '<p> &lt;中文&gt; </p>');
  assert.equal(editableTree(saved).children.at(-1).title, tree.children.at(-1).title);
  assert.deepEqual(editableTree(saved).children.map(n => n.link), ['商品查询', undefined, '资料/A&B', undefined]);
  assert.deepEqual(parseNote(saved).links, ['商品查询', '资料/A&B']);
  assert.doesNotMatch(saved, /(?<!\r)\n/);
  assert.equal(writeMap(saved, editableTree(raw)), raw);
});

test('删除分支同步移除整棵子树的 UID 和链接，空 linkdata 与末尾换行保留', () => {
  const raw = sample + '\n\n';
  const tree = editableTree(raw);
  tree.children = [tree.children[1]];
  const saved = writeMap(raw, tree);
  assert.deepEqual(editableTree(saved), tree);
  assert.deepEqual(decoded(saved).root.children, [doc.root.children[1]]);
  assert.deepEqual(parseNote(saved).links, []);
  assert.ok(saved.endsWith(`# linkdata\n# textdata\n 总览 ^${id(1)}\n\n同名 ^${id(4)}\n\n`));
});

test('多格式富文本锁定；不能绕过锁定改名、直接删除或连同祖先删除', () => {
  const complex = structuredClone(doc);
  complex.root.children[0].children[0].data.text = '<p><strong>同</strong><span style="color:#00f">名</span></p>';
  const raw = withDoc(complex);
  const tree = editableTree(raw);
  const locked = tree.children[0].children[0];
  assert.deepEqual(locked, { ...fresh(3, '同名'), locked: true });
  tree.children[1].title = '另一个同名';
  delete locked.locked;
  const saved = writeMap(raw, tree);
  assert.deepEqual(decoded(saved).root.children[0], complex.root.children[0]);
  locked.title = '覆盖格式';
  assert.throws(() => writeMap(raw, tree), /锁定/);
  tree.children[0].children = [];
  assert.throws(() => writeMap(raw, tree), /锁定/);
  tree.children.shift();
  assert.throws(() => writeMap(raw, tree), /锁定/);
});

test('客户端不能换根、移层、写未知字段或用重复、无效及非 v4 的新 UID', () => {
  const edits = [
    t => { t.id = id(9); }, t => { t.children = null; }, t => { t.children[0].data = { style: '覆盖' }; },
    t => { t.children[1].id = id(4).toUpperCase(); }, t => { delete t.children[0].id; },
    t => { t.children.push(t.children[0].children.pop()); }, t => { t.children.push(t); },
    t => { t.children.push({ ...fresh(8), id: id(3).toUpperCase() }); },
    t => { t.children.push({ ...fresh(8), id: id(8).replace('4abc', '1abc') }); },
    t => { t.children.push({ ...fresh(8), id: id(8).replace('bcde-', 'fcde-') }); },
  ];
  for (const edit of edits) {
    const tree = editableTree(sample);
    edit(tree);
    assert.throws(() => writeMap(sample, tree), /无法编辑导图/);
  }
});

test('标题限 256 个 UTF-16 码元，不允许换行、控制符、围栏和双链注入', () => {
  const tree = editableTree(sample);
  for (const bad of [null, 1, '', '　 ', '🧭'.repeat(129), 'A\u0000', '\ud800', 'a\nb', 'a\rb', 'a\tb',
    'A\u2029B', '[[伪造]]', 'a]]', '   ```', '~~~', '[目标]']) {
    tree.children[0].title = bad;
    assert.throws(() => writeMap(sample, tree), /标题/);
  }
  tree.children[0].title = '🧭'.repeat(128);
  assert.deepEqual(editableTree(writeMap(sample, tree)), tree);
});

test('拒绝无效、截断、重复节、带 SVG、侧栏数据缺漏或不匹配的原图，禁止写回降级树', () => {
  const bad = [null, '', '# 文本', sample.replace(metadata, '!损坏!'), sample.replace(metadata, metadata.slice(0, -4)),
    sample.replace(metadata, metadata + '\n额外内容'), sample.replace('# metadata', '# metadata\n# metadata'),
    sample.replace('```svgData\n\n', '```svgData\n<svg/>\n'), sample.replace('```svgData', '```未知'),
    sample.replace('# linkdata', '# 其他'), sample.replace('- [[商品查询]]', '- [[不符]]'),
    sample.replace('_[查看]', ''), sample.replace(' 总览 ^', ' 总览X ^'), sample.replace(id(3), id(4)),
    sample.slice(0, -4), sample + '\n未知备注', sample + '\n# textdata', sample + '\n# 其他\n' + '字'.repeat(350_000)];
  const tree = editableTree(sample);
  for (const [index, raw] of bad.entries()) {
    assert.throws(() => editableTree(raw), /无法编辑导图/, `第 ${index + 1} 个坏样本`);
    assert.throws(() => writeMap(raw, tree), /无法编辑导图/, `第 ${index + 1} 个坏样本`);
  }
  const ambiguous = sample.replace('# 备注', '# metadata');
  if (parseNote(ambiguous).metadata !== metadata) assert.throws(() => writeMap(ambiguous, tree), /读取的 metadata 不一致/);
  assert.throws(() => writeMap(sample, buildTree(parseNote(sample))), /根节点/);
});

test('原图中缺失或重复 UID、缺子树、未知 HTML、自由节点、裸根一律只读', () => {
  const faults = [
    root => { delete root.children[0].data.uid; }, root => { root.children[0].data.uid = root.data.uid.toUpperCase(); },
    root => { delete root.children[1].children; }, root => { root.data.freeNodeTrees = [node(99, '未显示')]; },
    root => { root.data.text = '<p><iframe> 总览</iframe></p>'; }, root => { root.data.text = '<p><strong> 总览</em></p>'; },
    root => { root.data.text = `<p>${'长'.repeat(257)}</p>`; },
  ];
  const tree = editableTree(sample);
  for (const change of faults) {
    const edited = structuredClone(doc);
    change(edited.root);
    assert.throws(() => writeMap(withDoc(edited), tree), /无法编辑导图/);
  }
  assert.throws(() => writeMap(withDoc(doc.root), tree), /根节点/);
});

test('外部超链接只读保留：该节点锁定，仍可编辑其他节点并原样写回', () => {
  const edited = structuredClone(doc);
  edited.root.children[0].data.text = '<p><a href="https://example.com/x">商品查询</a></p>';
  edited.root.children[0].data.hyperlink = 'https://example.com/x';
  const raw = withDoc(edited)
    .replace('- [[商品查询]]_[商品查询]', '- [[https://example.com/x]]_[https://example.com/x]');
  const tree = editableTree(raw);
  assert.equal(tree.children[0].locked, true);
  assert.equal(tree.children[0].link, undefined);
  assert.equal(tree.children[0].title, '商品查询');
  assert.equal(writeMap(raw, tree), raw);
  tree.children[0].title = '想改名';
  assert.throws(() => writeMap(raw, tree), /锁定/);
  const other = editableTree(raw);
  other.children[1].title = '另一个可改';
  assert.deepEqual(editableTree(writeMap(raw, other)), other);
});

test('多段标题与多行正文块可读：多段节点锁定，其他节点改名不破坏它的行', () => {
  const multi = {
    root: node(1, '中心</p><p>主题', [node(2, '子节点')]),
  };
  const raw = minimal(multi.root, ['中心', `主题 ^${id(1)}`, '', `子节点 ^${id(2)}`]);
  const tree = editableTree(raw);
  assert.equal(tree.title, '中心\n主题');
  assert.equal(tree.locked, true);
  assert.equal(tree.children[0].title, '子节点');
  tree.children[0].title = '改过的子节点';
  const saved = writeMap(raw, tree);
  assert.ok(saved.includes('中心\n主题 ^' + id(1)));
  assert.deepEqual(editableTree(saved), tree);
  const locked = editableTree(saved);
  locked.title = '整段换掉';
  assert.throws(() => writeMap(saved, locked), /锁定/);
});

test('旧式 32 位十六进制编号的导图也能编辑，新增节点仍用 UUID v4', () => {
  const hex = n => String(n).padStart(32, '0');
  const uidNode = (n, text, children = []) => ({ data: { text: `<p>${text}</p>`, uid: hex(n), richText: true }, children });
  const doc2 = { root: uidNode(1, '根', [uidNode(2, '子')]) };
  const raw = minimal(doc2.root, [`根 ^${hex(1)}`, '', `子 ^${hex(2)}`]);
  const tree = editableTree(raw);
  assert.equal(tree.children[0].id, hex(2));
  tree.children[0].title = '改过的子';
  assert.deepEqual(editableTree(writeMap(raw, tree)), tree);
  tree.children.push({ id: randomUUID(), title: '新增', children: [] });
  assert.deepEqual(editableTree(writeMap(raw, tree)), tree);
  tree.children.push({ id: hex(9), title: '非法新编号', children: [] });
  assert.throws(() => writeMap(raw, tree), /UUID v4/);
});

test('历史标题含双链或制表符时只锁定该节点，不整图拒编', () => {
  const legacy = {
    root: node(1, ' 根', [node(2, '[[旧双链]]'), { data: { text: '<p>\t制表符</p>', uid: id(3), richText: true }, children: [] }]),
  };
  const raw = minimal(legacy.root, [` 根 ^${id(1)}`, '', `[[旧双链]] ^${id(2)}`, '', `\t制表符 ^${id(3)}`]);
  const tree = editableTree(raw);
  assert.equal(tree.children[0].title, '[[旧双链]]');
  assert.equal(tree.children[0].locked, true);
  assert.equal(tree.children[1].title, '\t制表符');
  tree.children[0].title = '改双链';
  assert.throws(() => writeMap(raw, tree), /锁定/);
  const ok = editableTree(raw);
  ok.title = '根改名';
  assert.deepEqual(editableTree(writeMap(raw, ok)), ok);
});

test('linkdata 按插件语义：别名等于目标、同一目标共用一行、图片行保留、删除后才剪掉', () => {
  const linked = {
    root: node(1, '总览', [
      node(2, '<a href="目标">目标</a>'),
      node(3, '<a href="目标">另一个名字</a>'),
      node(4, '<a href="资料/A&amp;B">外部</a>'),
    ]),
  };
  const lines = [`总览 ^${id(1)}`, '', `目标 ^${id(2)}`, '', `另一个名字 ^${id(3)}`, '', `外部 ^${id(4)}`];
  const raw = minimal(linked.root, lines).replace('# linkdata',
    '# linkdata\n- [[目标]]_[目标]\n- [[资料/A&B]]_[资料/A&B]\n- ![[图.png]]_[图.png]');
  const tree = editableTree(raw);
  assert.equal(tree.children[0].link, '目标');
  assert.equal(tree.children[1].link, '目标');
  assert.equal(tree.children[2].link, '资料/A&B');
  tree.children[1].title = '另一个新名字';
  const saved = writeMap(raw, tree);
  assert.ok(saved.includes('- [[目标]]_[目标]'), '改名不应改写 linkdata 别名');
  assert.ok(saved.includes('- ![[图.png]]_[图.png]'), '图片行必须保留');
  assert.deepEqual(editableTree(saved), tree);
  const drop = editableTree(saved);
  drop.children.splice(0, 2);
  const pruned = writeMap(saved, drop);
  assert.ok(!pruned.includes('[[目标]]_[目标]'));
  assert.ok(pruned.includes('- ![[图.png]]_[图.png]'));
  assert.deepEqual(editableTree(pruned), drop);
});

test('插件的 SVG 嵌入写法与非空 SVG 预览只读保留，不影响其他节点保存', () => {
  const embedded = sample.replace('# svgdata\n```svgData\n\n```',
    '# svgdata\n![[.smm-embed-image-files/首图.svg]]\n> updateAt: 2026-01-01');
  const tree = editableTree(embedded);
  tree.children[1].title = '改了';
  const saved = writeMap(embedded, tree);
  assert.ok(saved.includes('![[.smm-embed-image-files/首图.svg]]'));
  assert.deepEqual(editableTree(saved), tree);
  const bloated = sample.replace('```svgData\n\n', '```svgData\n<svg/>\n');
  assert.throws(() => editableTree(bloated), /无法编辑导图/);
});

test('原图和提交树都限制 1000 节点及 32 层，绝不截断尾部或深层分支后保存', () => {
  function make(size, deep) {
    const root = node(1, '节点');
    const lines = [`节点 ^${id(1)}`];
    let cursor = root;
    for (let i = 2; i <= size; i++) {
      const next = node(i, '节点');
      cursor.children.push(next);
      lines.push(`节点 ^${id(i)}`);
      if (deep) cursor = next;
    }
    return minimal(root, lines);
  }
  for (const [limit, deep] of [[32, true], [1000, false]]) {
    const raw = make(limit, deep), tooMany = make(limit + 1, deep);
    const tree = editableTree(raw);
    assert.throws(() => writeMap(tooMany, tree), /超/);
    let last = tree;
    while (last.children.length) last = last.children.at(-1);
    last.title = '末项仍在';
    assert.deepEqual(editableTree(writeMap(raw, tree)), tree);
    last.children.push(fresh(limit + 1));
    assert.throws(() => writeMap(raw, tree), /超/);
  }
});

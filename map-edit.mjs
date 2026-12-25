import { isDeepStrictEqual } from 'node:util';
import { parseNote } from './notes.mjs';
import { decodeMap, encodeMap } from './tree.mjs';

const UID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const UUID4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const fields = new Set(['id', 'title', 'children', 'link', 'locked']);
const escape = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

function check(ok, reason) {
  if (!ok) throw new Error(`无法编辑导图：${reason}`);
}

function unescape(text) {
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_, key) => {
    if (key[0] !== '#') return entities[key.toLowerCase()];
    const code = Number('0' + key.slice(1));
    check(code <= 0x10ffff, '标题字符实体无效');
    return String.fromCodePoint(code);
  });
}

function checkTitle(title, link) {
  check(typeof title === 'string' && title.length <= 256 && title.trim() && title.isWellFormed(),
    '标题须为 1–256 个字符，不能全为空白');
  check(!/[\x00-\x1f\x7f\u2028\u2029]|\[\[|\]\]|^\s*(?:`{3}|~{3})/.test(title),
    '标题不能含控制字符、换行、双链或代码围栏');
  check(!link || !/[\[\]]/.test(title), '链接标题不能含半角方括号');
}

// 只改一段纯文字或一整段单链接；含格式的标题仅提取文字用于校对，绝不重新生成 HTML。
function label(data) {
  check(typeof data.text === 'string' && data.text.length <= 8192 && data.richText !== false,
    '原节点标题缺失、超限或不是受支持的富文本');
  const para = /^(<p(?:\s+[^<>]*)?>)(.*)<\/p>$/.exec(data.text);
  check(para, '不支持的标题格式');
  let [, open, body] = para;
  let locked = open !== '<p>', link = data.hyperlink || undefined;
  const anchor = /^(<a\s+href\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')\s*>)(.*)<\/a>$/.exec(body);
  if (anchor) {
    const href = unescape(anchor[2] ?? anchor[3]);
    check(href && (!link || href === link), '链接目标缺失或冲突');
    link = href;
    open += anchor[1];
    body = anchor[4];
  }
  if (link) {
    check(typeof link === 'string' && link.length <= 1024 && link.trim() === link
      && !/[\x00-\x1f\x7f\u2028\u2029\[\]<>:\\|]|^\//.test(link), '不是可识别的内部链接');
  }
  if (body.includes('<')) {
    locked = true;
    const stack = [];
    body = body.replace(/<(\/?)(span|strong|b|em|i|s|u|sub|sup|mark|strike|code)(?:\s+[^<>]*)?>/g,
      (_, closing, tag) => {
        if (closing) check(stack.pop() === tag, '富文本标签不配对');
        else stack.push(tag);
        return '';
      });
    check(!stack.length && !body.includes('<'), '不支持的富文本格式');
  }
  const title = unescape(body);
  checkTitle(title, link);
  return { title, link, locked, open, close: anchor ? '</a></p>' : '</p>' };
}

// 保留原始字符串上的区间，不归一化 BOM、换行符、YAML、空白或其他节。
function sections(raw) {
  check(typeof raw === 'string' && Buffer.byteLength(raw) <= 1_048_576 && raw.isWellFormed(),
    '笔记无效或超过 1 MiB');
  let offset = raw.startsWith('\uFEFF') ? 1 : 0;
  const lines = raw.slice(offset).split(/\r?\n/, 20_001);
  check(lines.length <= 20_000 && !/\r(?!\n)/.test(raw), '笔记行数超限或换行格式不支持');
  const yamlEnd = lines[0].trimEnd() === '---' ? lines.findIndex((s, i) => i && s.trimEnd() === '---') : 0;
  check(yamlEnd >= 0, 'YAML 未闭合');
  const blocks = new Map();
  let rows, fence;
  for (const [i, text] of lines.entries()) {
    const start = offset, end = start + text.length;
    offset = end + (raw[end] === '\r' ? 2 : 1);
    if ((yamlEnd && i <= yamlEnd) || !text.trim()) continue;
    if (fence) {
      if (text.trim() === fence) fence = undefined;
    } else if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(text) && !/ \^[\da-f-]{36}[ \t]*$/i.test(text)) {
      const heading = /^ {0,3}#[ \t]+(metadata|svg(?:data)?|linkdata|textdata)[ \t]*$/i.exec(text);
      rows = undefined;
      if (heading) {
        const key = heading[1].toLowerCase().replace(/^svg$/, 'svgdata');
        check(!blocks.has(key), `重复的 # ${key} 节`);
        rows = [];
        blocks.set(key, rows);
      }
      continue;
    } else {
      const marker = /^ {0,3}(`{3,}|~{3,})[ \t]*([\w-]*)/.exec(text);
      if (marker) {
        fence = marker[1];
        const kind = marker[2].toLowerCase().replace(/^svg$/, 'svgdata');
        if (kind === 'metadata' || kind === 'svgdata') {
          check(rows && rows === blocks.get(kind), `位置不明的 ${kind} 代码块`);
        }
      }
    }
    rows?.push({ start, end, text });
  }
  check(!fence, '代码围栏未闭合');
  for (const key of ['metadata', 'linkdata', 'textdata']) check(blocks.has(key), `缺少 # ${key} 节`);
  const svg = blocks.get('svgdata') ?? [];
  check(!svg.length || svg.length === 2 && /^(`{3,}|~{3,})[ \t]*(?:svg(?:data)?)?$/i
    .exec(svg[0].text.trim())?.[1] === svg[1].text.trim(), 'SVG 预览非空或格式不明，无法同步更新');
  const meta = blocks.get('metadata');
  check(meta.length === 3 && /^(`{3,}|~{3,})[ \t]*(?:metadata)?$/i.exec(meta[0].text.trim())?.[1]
    === meta[2].text.trim(), 'metadata 必须是单行编码的完整代码块');
  return { meta: meta[1], texts: blocks.get('textdata'), links: blocks.get('linkdata') };
}

function nodeKey(id, children, depth, seen) {
  check(depth <= 32 && seen.size < 1000, '超过 32 层或 1000 个节点，不能保存截断的导图');
  check(Array.isArray(children) && children.length < 1000, '子节点数组缺失、无效或超限');
  check(typeof id === 'string' && UID.test(id), '节点 UID 缺失或格式无效');
  const key = id.toLowerCase();
  check(!seen.has(key), '节点 UID 重复');
  return key;
}

function readMap(raw, expected) {
  const { meta, texts, links } = sections(raw);
  const metadata = meta.text.trim();
  check(parseNote(raw).metadata === metadata, '展示与编辑读取的 metadata 不一致');
  const doc = decodeMap(metadata);
  check(doc?.root, 'metadata 损坏、截断、超限或缺少根节点');
  // 原图也须能无损重编码，避免 JSON 重复键、数值精度丢失等被悄悄带入下一版。
  if (expected) check(isDeepStrictEqual(doc, expected), '保存后回读的导图不一致');
  else check(encodeMap(doc) === metadata, 'metadata 非标准或无法无损往返');
  const records = new Map();
  let linkIndex = 0;
  function visit(source, parent, depth) {
    const id = source?.data?.uid;
    const key = nodeKey(id, source?.children, depth, records);
    const free = source.data.freeNodeTrees;
    check(free === undefined || Array.isArray(free) && !free.length, '不支持含自由节点的导图');
    const record = { id, source, parent, ...label(source.data) };
    const { title, link, locked } = record;
    const text = texts[records.size]?.text;
    // 正文行可带层级缩进，个别标题自身带首尾空白；两种差异都要容忍，未改动的行原样保留。
    const row = (text ?? '').replace(/[ \t]+$/, '');
    const exact = row === `${title} ^${id}`;
    check(exact || row.replace(/^[ \t]+/, '') === `${title.trim()} ^${id}`,
      'textdata 标题、UID 或顺序与原图不符');
    record.textLead = exact ? '' : /^[ \t]*/.exec(row)[0];
    record.textLine = text;
    record.textTail = /[ \t]*$/.exec(text ?? '')[0];
    record.depth = depth;
    records.set(key, record);
    const node = { id, title, children: [] };
    if (locked) node.locked = true;
    if (link) {
      const line = links[linkIndex++]?.text;
      const match = /^([ \t]*-[ \t]+)\[\[([^\[\]]+)\]\]_\[([^\[\]]+)\]([ \t]*)$/.exec(line);
      check(match && match[2] === link && match[3] === title, 'linkdata 目标、标题或顺序与原图不符');
      record.linkPrefix = `${match[1]}[[${link}]]_[`;
      record.linkSuffix = `]${match[4]}`;
      node.link = link;
    }
    for (const child of source.children) node.children.push(visit(child, id, depth + 1));
    return node;
  }
  const tree = visit(doc.root, undefined, 1);
  check(texts.length === records.size && links.length === linkIndex, 'textdata 或 linkdata 有多余内容');
  return { doc, tree, records, meta, metadata, texts, links };
}

/** 只返回完整、可校验的树。不把展示层降级、裁剪过的节点用作编辑底稿。 */
export function editableTree(raw) {
  return readMap(raw).tree;
}

// 沿用原行之间的空白；新增行优先复用本节换行习惯。空链接节不产生占位符。
function replaceRows(raw, rows, lines) {
  if (!rows.length) return;
  let { start } = rows[0];
  const { end } = rows.at(-1);
  const gap = i => raw.slice(rows[i - 1].end, rows[i].start);
  const eol = raw[start - 2] === '\r' ? '\r\n' : '\n';
  // 不把原图中任意长的空白重复到每个新增节点。
  const separator = rows.length > 1 && /^(?:\r?\n){1,2}$/.test(gap(1)) ? gap(1) : eol + eol;
  let text = '';
  for (const [i, line] of lines.entries()) {
    if (i) text += i < rows.length ? gap(i) : separator;
    text += line;
  }
  if (!lines.length) start -= eol.length;
  return { start, end, text };
}

/** 客户端只能提交结构和显示名。已解析为库内路径的 link 和 locked 都不是写入依据。 */
export function writeMap(raw, tree) {
  const { doc, records, meta, metadata, texts, links } = readMap(raw);
  // 某些导出按层级缩进正文；保持同一风格，新增节点按目标层级计算缩进。
  // 缩进与层级无关的文件沿用父节点缩进，不改动已有行的空白。
  const indentStep = [2, 3, 4].find(step => [...records.values()]
    .every(record => record.textLead.length === step * (record.depth - 1))) ?? null;
  check(tree?.id === doc.root.data.uid, '不能更换根节点');
  const seen = new Set(), nextTexts = [], nextLinks = [];
  function apply(node, parent, depth, parentLead = '') {
    const { id, title, children } = node ?? {};
    const key = nodeKey(id, children, depth, seen);
    seen.add(key);
    check(Object.keys(node).every(k => fields.has(k)), '提交的节点含不允许的字段');
    const old = records.get(key);
    check(old ? old.id === id : UUID4.test(id), '新增节点须用 UUID v4，原 UID 不可修改');
    check(!old || old.parent === parent, '仅支持同级节点调整顺序');
    checkTitle(title, old?.link);
    check(!old?.locked || title === old.title, '不能改名已锁定的富文本节点');
    const source = old?.source ?? { data: { text: '', uid: id, expand: true, richText: true, isActive: false }, children: [] };
    if (title !== old?.title) {
      const safe = title.replace(/[&<>"']/g, c => escape[c]);
      source.data.text = old ? old.open + safe + old.close : `<p>${safe}</p>`;
    }
    const lead = old ? old.textLead : indentStep === null ? parentLead : ' '.repeat(indentStep * (depth - 1));
    // 标题没变时直接复用原始正文行，连首尾空白一起保留。
    nextTexts.push(old && title === old.title ? old.textLine
      : `${lead}${title} ^${id}${old?.textTail ?? ''}`);
    if (old?.link) nextLinks.push(old.linkPrefix + title + old.linkSuffix);
    const next = [];
    for (const child of children) next.push(apply(child, id, depth + 1, lead));
    source.children = next;
    return source;
  }
  doc.root = apply(tree, undefined, 1);
  for (const [key, old] of records) check(!old.locked || seen.has(key), '不能删除已锁定的富文本节点或其上级');
  const encoded = encodeMap(doc);
  if (encoded === metadata) return raw;
  const edits = [
    { ...meta, text: meta.text.replace(metadata, encoded) },
    replaceRows(raw, texts, nextTexts),
    replaceRows(raw, links, nextLinks),
  ].filter(Boolean).sort((a, b) => b.start - a.start);
  let result = raw;
  for (const { start, end, text } of edits) result = result.slice(0, start) + text + result.slice(end);
  readMap(result, doc);
  return result;
}

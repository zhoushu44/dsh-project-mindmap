import { isDeepStrictEqual } from 'node:util';
import { parseNote } from './notes.mjs';
import { decodeMap, encodeMap } from './tree.mjs';

const UUID = '[\\da-f]{8}-(?:[\\da-f]{4}-){3}[\\da-f]{12}';
const UID = new RegExp(`^(?:${UUID}|[\\da-f]{32})$`, 'i');
const UUID4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const NODE_END = new RegExp(`\\s\\^(${UUID}|[\\da-f]{32})[ \\t]*$`, 'i');
const fields = new Set(['id', 'title', 'children', 'link', 'locked']);
const escape = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const internal = /^(?!\/)(?!.*[\x00-\x1f\x7f\u2028\u2029\[\]<>:\\|]).{1,1024}$/;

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

// 只在用户真的要改标题时执行；原文件里的历史标题（含双链、换行、空格）仍可打开，只是锁定。
function checkTitle(title, link) {
  check(typeof title === 'string' && title.length <= 256 && title.trim() && title.isWellFormed(),
    '标题须为 1–256 个字符，不能全为空白');
  check(!/[\x00-\x1f\x7f\u2028\u2029]|\[\[|\]\]|^\s*(?:`{3}|~{3})/.test(title),
    '标题不能含控制字符、换行、双链或代码围栏');
  check(!link || !/[\[\]]/.test(title), '链接标题不能含半角方括号');
}

function titleable(title, link) {
  return typeof title === 'string' && title.length <= 256 && !!title.trim() && title.isWellFormed()
    && !/[\x00-\x1f\x7f\u2028\u2029]|\[\[|\]\]|^\s*(?:`{3}|~{3})/.test(title)
    && !(link && /[\[\]]/.test(title));
}

// 拆出连续的 <p>…</p>：多段标题按插件约定用换行连接，且只读。
function paragraphs(html) {
  const parts = [];
  const re = /<p(?:\s+[^<>]*)?>([\s\S]*?)<\/p>/g;
  let last = 0, found;
  while ((found = re.exec(html))) {
    if (found.index !== last) return null;
    parts.push({ open: /^<p(?:\s+[^<>]*)?>/.exec(found[0])[0], body: found[1] });
    last = re.lastIndex;
  }
  return last === html.length && parts.length ? parts : null;
}

// 绝不重新生成带格式的 HTML；在这里只提取纯显示文字用于校对。
function label(data) {
  check(typeof data.text === 'string' && data.text.length <= 8192 && data.richText !== false,
    '原节点标题缺失、超限或不是受支持的富文本');
  const parts = paragraphs(data.text);
  check(parts, '不支持的标题格式');
  let locked = parts.length > 1 || parts[0].open !== '<p>';
  let link = data.hyperlink || undefined;
  let open = parts[0].open, close = '</p>';
  if (parts.length === 1) {
    let body = parts[0].body;
    const anchor = /^(<a\s+href\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')\s*>)(.*)<\/a>$/.exec(body);
    if (anchor) {
      const href = unescape(anchor[2] ?? anchor[3]);
      check(href && (!link || href === link), '链接目标缺失或冲突');
      link = href;
      open += anchor[1];
      body = anchor[4];
      parts[0].body = body;
      close = '</a></p>';
    } else if (body.includes('<a ')) {
      // 段落里嵌着链接（如「详情页<a href=…>链接文字</a>」）：保留文字与目标，整段只读。
      locked = true;
      const found = /<a\s+href\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')\s*>([\s\S]*?)<\/a>/g;
      let match, href;
      while ((match = found.exec(body))) {
        const target = unescape(match[1] ?? match[2]);
        check(target && (!href || href === target), '链接目标缺失或冲突');
        href = target;
      }
      check(href && (!link || link === href), '链接目标缺失或冲突');
      link = href;
      parts[0].body = body.replace(/<\/?a(?:\s+[^<>]*)?>/g, '');
    }
  }
  const titles = [];
  for (const part of parts) {
    let body = part.body;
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
    titles.push(unescape(body));
  }
  const title = titles.join('\n');
  // 外链（http/https/mailto 等）不参与双链同步，节点保持只读，避免误改。
  if (link && (/^[a-z][a-z0-9+.-]*:/i.test(link) || link.startsWith('#'))) {
    link = undefined;
    locked = true;
  } else if (link) {
    check(internal.test(link) && link.trim() === link, '不是可识别的内部链接');
  }
  if (!titleable(title, link)) locked = true;
  return { title, link, locked, open, close };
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
  const headingEnds = new Map();
  let rows, fence;
  for (const [i, text] of lines.entries()) {
    const start = offset, end = start + text.length;
    offset = end + (raw[end] === '\r' ? 2 : 1);
    if ((yamlEnd && i <= yamlEnd) || !text.trim()) continue;
    if (fence) {
      if (text.trim() === fence) fence = undefined;
    } else if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(text)
      && !new RegExp(` \\^(${UUID}|[\\da-f]{32})[ \\t]*$`, 'i').test(text)) {
      const heading = /^ {0,3}#[ \t]+(metadata|svg(?:data)?|linkdata|textdata)[ \t]*$/i.exec(text);
      rows = undefined;
      if (heading) {
        const key = heading[1].toLowerCase().replace(/^svg$/, 'svgdata');
        check(!blocks.has(key), `重复的 # ${key} 节`);
        rows = [];
        blocks.set(key, rows);
        headingEnds.set(key, end);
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
  // SVG 预览只读原样保留：接受空代码块、插件的 ![[…svg]] 嵌入写法，或单行压缩串。
  const svg = blocks.get('svgdata') ?? [];
  if (svg.length) {
    const fenceOpen = /^(`{3,}|~{3,})[ \t]*(svg(?:data)?)?$/i.exec(svg[0].text.trim());
    if (fenceOpen) {
      check(svg.length === 2 && svg[1].text.trim() === fenceOpen[1],
        'SVG 预览非空或格式不明，无法同步更新');
    } else {
      check(svg.length === 1 || /^!\[\[[^\[\]]+\]\]/.test(svg[0].text.trim()), 'SVG 预览格式无法识别');
    }
  }
  const meta = blocks.get('metadata');
  check(meta.length === 3 && /^(`{3,}|~{3,})[ \t]*(?:metadata)?$/i.exec(meta[0].text.trim())?.[1]
    === meta[2].text.trim(), 'metadata 必须是单行编码的完整代码块');
  return {
    meta: meta[1], texts: blocks.get('textdata'), links: blocks.get('linkdata'),
    textHeadingEnd: headingEnds.get('textdata') ?? -1,
    linkHeadingEnd: headingEnds.get('linkdata') ?? -1,
  };
}

function nodeKey(id, children, depth, seen) {
  check(depth <= 32 && seen.size < 1000, '超过 32 层或 1000 个节点，不能保存截断的导图');
  check(Array.isArray(children) && children.length < 1000, '子节点数组缺失、无效或超限');
  check(typeof id === 'string' && UID.test(id), '节点 UID 缺失或格式无效');
  const key = id.toLowerCase();
  check(!seen.has(key), '节点 UID 重复');
  return key;
}

// 插件导出时，每个节点在 textdata 里以一行或多行出现，只在最后一行带 ` ^UID`。
function groupTexts(rows) {
  const groups = [];
  let start = 0;
  for (const [i, row] of rows.entries()) {
    if (!NODE_END.test(row.text)) continue;
    groups.push(rows.slice(start, i + 1));
    start = i + 1;
  }
  check(start === rows.length, 'textdata 存在没有编号的悬空行');
  return groups;
}

const flat = text => text.split('\n')
  .map(line => line.replace(/^[ \t]+/, '').replace(/[ \t]+$/, '')).join('\n');

const linkRow = /^([ \t]*-[ \t]+)\[\[([^\[\]]+)\]\]_\[([^\[\]]+)\]([ \t]*)$/;
const imageRow = /^([ \t]*-[ \t]+)!\[\[[^\[\]]+\]\]_\[[^\[\]]+\][ \t]*$/;
const externalRef = ref => /^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('#');

function readMap(raw, expected) {
  const { meta, texts, links, textHeadingEnd, linkHeadingEnd } = sections(raw);
  const metadata = meta.text.trim();
  check(parseNote(raw).metadata === metadata, '展示与编辑读取的 metadata 不一致');
  const doc = decodeMap(metadata);
  check(doc?.root, 'metadata 损坏、截断、超限或缺少根节点');
  // 原图也须能无损重编码，避免 JSON 重复键、数值精度丢失等被悄悄带入下一版。
  if (expected) check(isDeepStrictEqual(doc, expected), '保存后回读的导图不一致');
  else check(encodeMap(doc) === metadata, 'metadata 非标准或无法无损往返');
  const groups = groupTexts(texts);
  // 有些旧导图没有写正文索引；此时整棵树仍可编辑，保存时按节点重建正文块。
  const hasTextIndex = groups.length > 0;
  const linkTargets = new Map();
  for (const [i, row] of links.entries()) {
    if (imageRow.test(row.text)) continue;
    const match = linkRow.exec(row.text);
    check(match, 'linkdata 行格式无法识别');
    if (externalRef(match[2])) continue;
    if (!linkTargets.has(match[2])) linkTargets.set(match[2], i);
  }
  const records = new Map();
  const usedLinks = new Set();
  function visit(source, parent, depth) {
    const id = source?.data?.uid;
    const key = nodeKey(id, source?.children, depth, records);
    const free = source.data.freeNodeTrees;
    check(free === undefined || Array.isArray(free) && !free.length, '不支持含自由节点的导图');
    const generalization = source.data.generalization;
    check(generalization === undefined
      || (Array.isArray(generalization) ? !generalization.length : !Object.keys(generalization).length),
    '含概要节点，暂不能编辑');
    const record = { id, source, parent, ...label(source.data) };
    const { title, link } = record;
    const rows = groups[records.size];
    if (hasTextIndex) check(rows, 'textdata 行数少于节点数');
    const text = rows ? rows.map(row => row.text).join('\n') : null;
    const row = rows && rows.length === 1 ? text.replace(/[ \t]+$/, '') : null;
    const exact = row === `${title} ^${id}`;
    if (hasTextIndex) {
      check(exact || flat(text) === flat(`${title} ^${id}`), 'textdata 标题、UID 或顺序与原图不符');
    }
    record.textLead = !hasTextIndex ? '' : exact ? '' : /^[ \t]*/.exec(text)[0];
    record.textTail = rows ? /[ \t]*$/.exec(rows.at(-1).text)[0] : '';
    record.textLine = text;
    record.rows = rows;
    record.depth = depth;
    records.set(key, record);
    const node = { id, title, children: [] };
    if (record.locked) node.locked = true;
    if (link) {
      check(linkTargets.has(link), 'linkdata 缺少对应链接或顺序与原图不符');
      usedLinks.add(link);
      node.link = link;
    }
    for (const child of source.children) node.children.push(visit(child, id, depth + 1));
    return node;
  }
  const tree = visit(doc.root, undefined, 1);
  if (hasTextIndex) check(groups.length === records.size, 'textdata 有多余的节点');
  for (const [target] of linkTargets) check(usedLinks.has(target), 'linkdata 有多余的链接');
  return { doc, tree, records, meta, metadata, texts, links, groups, textHeadingEnd, linkHeadingEnd };
}

/** 只返回完整、可校验的树。不把展示层降级、裁剪过的节点用作编辑底稿。 */
export function editableTree(raw) {
  return readMap(raw).tree;
}

function eolOf(raw) {
  return raw.includes('\r\n') ? '\r\n' : '\n';
}

// 按节点重排/重写 textdata：未改动的节点整段复用原始字节（含多行与空白）。
function replaceGroups(raw, groups, lines) {
  if (!groups.length) return;
  const start = groups[0][0].start, end = groups.at(-1).at(-1).end;
  const eol = eolOf(raw);
  const gap = i => raw.slice(groups[i - 1].at(-1).end, groups[i][0].start);
  const separator = groups.length > 1 && /^(?:\r?\n){1,2}$/.test(gap(1)) ? gap(1) : eol + eol;
  let text = '';
  for (const [i, line] of lines.entries()) {
    if (i) text += i < groups.length ? gap(i) : separator;
    text += line;
  }
  return { start, end, text };
}

// 只保留仍在使用的链接行；外部链接与图片行原样保留；新增的链接行追加到末尾。
function rewriteLinks(raw, rows, used, added, headingEnd) {
  const kept = [];
  for (const row of rows) {
    if (imageRow.test(row.text)) { kept.push(row); continue; }
    const match = linkRow.exec(row.text);
    if (!match) continue;
    if (externalRef(match[2]) || used.has(match[2])) kept.push(row);
  }
  if (!added.length && kept.length === rows.length) return null;
  const eol = eolOf(raw);
  const extra = added.map(text => `- [[${text}]]_[${text}]`);
  if (!rows.length) {
    check(headingEnd >= 0, '缺少 # linkdata 节');
    return { start: headingEnd, end: headingEnd, text: extra.map(line => eol + line).join('') };
  }
  const start = rows[0].start, end = rows.at(-1).end;
  if (!kept.length && !extra.length) return { start: start - eol.length, end, text: '' };
  if (!kept.length) return { start, end, text: extra.join(eol) };
  let text = kept[0].text;
  for (let i = 1; i < kept.length; i++) {
    const prev = rows.indexOf(kept[i - 1]), cur = rows.indexOf(kept[i]);
    text += (cur === prev + 1 ? raw.slice(rows[prev].end, rows[cur].start) : eol) + kept[i].text;
  }
  for (const line of extra) text += eol + line;
  return { start, end, text };
}

/**
 * 客户端只能提交结构和显示名。已解析为库内路径的 link 和 locked 都不是写入依据。
 * `allowNewLinks` 仅供宿主内部写入路径使用（AI 新建指向笔记的节点），默认关闭，
 * 保证普通面板保存时客户端伪造的 link 不会写进文件。
 */
export function writeMap(raw, tree, { allowNewLinks = false } = {}) {
  const { doc, records, meta, metadata, links, groups, textHeadingEnd, linkHeadingEnd } = readMap(raw);
  // 某些导出按层级缩进正文；保持同一风格，新增节点按目标层级计算缩进。
  const indentStep = [2, 3, 4].find(step => [...records.values()]
    .every(record => record.textLead.length === step * (record.depth - 1))) ?? null;
  check(tree?.id === doc.root.data.uid, '不能更换根节点');
  const seen = new Set(), nextTexts = [], used = new Set(), addedLinks = [];
  const eol = eolOf(raw);
  function apply(node, parent, depth, parentLead = '') {
    const { id, title, link, children } = node ?? {};
    const key = nodeKey(id, children, depth, seen);
    seen.add(key);
    check(Object.keys(node).every(k => fields.has(k)), '提交的节点含不允许的字段');
    const old = records.get(key);
    check(old ? old.id === id : UUID4.test(id), '新增节点须用 UUID v4，原 UID 不可修改');
    check(!old || old.parent === parent, '仅支持同级节点调整顺序');
    const changed = title !== old?.title;
    if (changed) checkTitle(title, old?.link);
    if (!old && allowNewLinks && link !== undefined) {
      check(typeof link === 'string' && internal.test(link) && link.trim() === link,
        '新增节点的链接不是可识别的库内路径');
      check(!/[\[\]]/.test(title), '关联节点标题不能含半角方括号');
    }
    check(!old?.locked || !changed, '不能改名已锁定或含格式的节点');
    const source = old?.source ?? {
      data: { text: '', uid: id, expand: true, richText: true, isActive: false }, children: [],
    };
    if (!old && allowNewLinks && link !== undefined) {
      const safe = title.replace(/[&<>"']/g, c => escape[c]);
      source.data.text = `<p><a href="${link.replace(/[&<>"']/g, c => escape[c])}">${safe}</a></p>`;
      if (!addedLinks.includes(link)) addedLinks.push(link);
    } else if (changed) {
      const safe = title.replace(/[&<>"']/g, c => escape[c]);
      source.data.text = old ? old.open + safe + old.close : `<p>${safe}</p>`;
    }
    const lead = old ? old.textLead : indentStep === null ? parentLead : ' '.repeat(indentStep * (depth - 1));
    nextTexts.push(old?.rows && !changed ? raw.slice(old.rows[0].start, old.rows.at(-1).end)
      : `${lead}${title.replaceAll('\n', eol)} ^${id}${old?.textTail ?? ''}`);
    if (old?.link) used.add(old.link);
    const next = [];
    for (const child of children) next.push(apply(child, id, depth + 1, lead));
    source.children = next;
    return source;
  }
  doc.root = apply(tree, undefined, 1);
  for (const [key, old] of records) check(!old.locked || seen.has(key), '不能删除已锁定或含格式的节点或其上级');
  const encoded = encodeMap(doc);
  if (encoded === metadata) return raw;
  const textEdit = groups.length
    ? replaceGroups(raw, groups, nextTexts)
    : (check(textHeadingEnd >= 0, '缺少 # textdata 节'),
      { start: textHeadingEnd, end: textHeadingEnd, text: eol + nextTexts.join(eol + eol) });
  const edits = [
    { ...meta, text: meta.text.replace(metadata, encoded) },
    textEdit,
    rewriteLinks(raw, links, used, addedLinks, linkHeadingEnd),
  ].filter(Boolean).sort((a, b) => b.start - a.start);
  let result = raw;
  for (const { start, end, text } of edits) result = result.slice(0, start) + text + result.slice(end);
  readMap(result, doc);
  return result;
}

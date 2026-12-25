import { isDeepStrictEqual } from 'node:util';

const MAX_TEXT = 1_048_576;
const MAX_METADATA = 524_288;
const MAX_DICTIONARY = 65_536;
const MAX_JSON_ITEMS = 65_536;
const MAX_JSON_DEPTH = 128;
const MAX_DEPTH = 32;
const MAX_NODES = 1000;
const MAX_TITLE = 256;
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// LZ-String 的 Base64 字符从高位读起，但每个码字先写低位，不能直接当作字节解码。
function unpack(input) {
  if (typeof input !== 'string' || input.length > MAX_METADATA) return;
  const source = input.trim();
  if (source.length % 4 || !/^[A-Za-z0-9+/]+={0,3}$/.test(source)) return;
  const end = source.replace(/=+$/, '').length * 6;
  let position = 0;
  function bits(n) {
    if (position + n > end) throw new RangeError('metadata 码字不完整');
    let value = 0;
    for (let i = 0; i < n; i++, position++) {
      const sextet = BASE64.indexOf(source[Math.floor(position / 6)]);
      value |= ((sextet >> (5 - position % 6)) & 1) << i;
    }
    return value;
  }

  // 0、1 表示新增 8/16 位字面量，2 表示结束。字典满了就放弃该图，不再扩容。
  const dictionary = [null, null, null];
  const chunks = [];
  let width = 2, length = 0, previous = '';
  function add(word) {
    if (dictionary.length >= MAX_DICTIONARY) throw new RangeError('metadata 字典过大');
    dictionary.push(word);
    if (dictionary.length === 2 ** width) width++;
  }

  while (position < end) {
    let code = bits(width);
    if (code === 2) {
      // 标准编码会补 1 至 6 个零位。
      if (position === end || end - position > 6 || bits(end - position)) return;
      return chunks.join('');
    }
    if (code < 2) {
      const literal = String.fromCharCode(bits(code ? 16 : 8));
      code = dictionary.length;
      add(literal);
    }
    const word = code === dictionary.length && previous ? previous + previous[0] : dictionary[code];
    if (!word || length + word.length > MAX_TEXT) return;
    length += word.length;
    chunks.push(word);
    if (previous) add(previous + word[0]);
    previous = word;
  }
}

// 以 (前缀编号, UTF-16 码元) 为键，避免反复拼接和查找越来越长的字符串。
function pack(json) {
  const dictionary = new Map();
  function add(key) {
    const code = dictionary.size + 3;
    if (code >= MAX_DICTIONARY) throw new RangeError('导图压缩字典过大');
    dictionary.set(key, code);
    return code;
  }

  let output = '', sextet = 0, used = 0;
  function bits(value, count) {
    for (let i = 0; i < count; i++) {
      sextet = (sextet << 1) | ((value >>> i) & 1);
      if (++used === 6) {
        if (output.length >= MAX_METADATA) throw new RangeError('导图压缩结果过长');
        output += BASE64[sextet];
        sextet = used = 0;
      }
    }
  }

  // 非空 JSON 的首个码元一定作为字面量写出。
  let width = 2, literal = json.charCodeAt(0), prefix = add(literal);
  function emit() {
    if (literal === undefined) bits(prefix, width);
    else {
      bits(literal < 256 ? 0 : 1, width);
      bits(literal, literal < 256 ? 8 : 16);
      literal = undefined;
    }
    // 此时两端字典大小才相同；下一码字的字面量和组合词必须在扩位之后登记。
    if (dictionary.size + 3 >= 2 ** width) width++;
  }

  for (let i = 1; i < json.length; i++) {
    const unit = json.charCodeAt(i);
    const pair = prefix * 65_536 + unit;
    const match = dictionary.get(pair);
    if (match !== undefined) {
      prefix = match;
      continue;
    }
    emit();
    prefix = dictionary.get(unit);
    if (prefix === undefined) {
      literal = unit;
      prefix = add(unit);
    }
    add(pair);
  }
  emit();
  bits(2, width);
  bits(0, 6 - used);
  return output.padEnd(Math.ceil(output.length / 4) * 4, '=');
}

// 在 JSON.parse 分配对象前也限制嵌套和容器规模，包括不会显示的主题、视图等字段。
function withinLimits(json) {
  if (!json || json.length > MAX_TEXT) return false;
  let quoted = false, depth = 0, items = 0;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (quoted && c === '\\') i++;
    else if (c === '"') quoted = !quoted;
    else if (!quoted) {
      if (c === '[' || c === '{') { depth++; items++; }
      if (c === ']' || c === '}') depth--;
      if (c === ',') items++;
      if (depth > MAX_JSON_DEPTH || items > MAX_JSON_ITEMS) return false;
    }
  }
  return true;
}

function mapRoot(doc) {
  const root = doc?.root ?? doc;
  if (typeof root?.data?.text === 'string') return root;
}

/** 完整保留导图文档；旧版直接以节点为文档，不补 root 包装。 */
export function decodeMap(metadata) {
  try {
    const json = unpack(metadata);
    if (!withinLimits(json)) return;
    const doc = JSON.parse(json);
    if (mapRoot(doc)) return doc;
  } catch {
    // 截断、超限和非法 JSON 都走 textdata，不让一份坏笔记影响其他笔记。
  }
}

/** 输出 LZ-String compressToBase64(JSON.stringify(doc))；不能无损回读时拒绝写入。 */
export function encodeMap(doc) {
  let json;
  try {
    // 先限制序列化工作量，防止稀疏数组或重复引用在生成完整 JSON 前耗尽内存。
    let units = 0, values = 0;
    json = JSON.stringify(doc, function (key, value) {
      if (!Array.isArray(this)) units += key.length;
      if (typeof value === 'string') units += value.length;
      if (units > MAX_TEXT || ++values > MAX_JSON_ITEMS + 1) throw new RangeError();
      return value;
    });
  } catch {
    throw new Error('无法序列化导图：内容过大或不是有效的 JSON 数据');
  }
  if (!withinLimits(json)) throw new RangeError('导图元数据过长、嵌套过深或字段过多');
  const metadata = pack(json);
  const decoded = decodeMap(metadata);
  try {
    if (decoded && isDeepStrictEqual(decoded, doc)) return metadata;
  } catch {
    // 比较过程中无法再次读取的属性同样不能安全保存。
  }
  throw new Error('导图编码后回读校验失败');
}

const basename = path => path.split(/[\\/]/).at(-1).replace(/\.(?:md|markdown|txt)$/i, '');

function target(raw) {
  if (typeof raw !== 'string' || raw.length > 1024) return;
  const path = raw.split(/#|\\?\|/, 1)[0].trim();
  // ../ 可能是库内相对引用；这里只提供候选目标，由 linkResolver 结合来源笔记判定。
  if (!path || /[\\:\x00-\x1f<>]|^\//.test(path)) return;
  return path;
}

function titleIndex(links) {
  if (!Array.isArray(links) || links.length > MAX_NODES) return;
  const index = new Map();
  for (const raw of links) {
    const path = target(raw);
    if (!path) continue;
    const name = basename(path);
    // 同名不同路径时只接受显式链接，不猜测去向。
    index.set(name, index.has(name) && index.get(name) !== path ? null : path);
  }
  return index;
}

const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
function unescapeText(text) {
  return text.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (all, key) => {
    if (key[0] !== '#') return entities[key.toLowerCase()];
    const n = Number('0' + key.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : all;
  });
}

function title(text) {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= MAX_TITLE ? line : line.slice(0, MAX_TITLE - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
}

// 只取可见文字和内部笔记名，不创建 DOM、不执行 HTML，也不输出原始属性。
function nodeOf(raw, { index, hyperlink, refs } = {}) {
  let link = target(hyperlink);
  let text = raw.slice(0, 8192).replace(/<[a-z/!?][^<>]*>/gi, tag => {
    if (!link && /^<a\s/i.test(tag)) {
      const attr = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag);
      if (attr) link = target(unescapeText(attr[1] ?? attr[2] ?? attr[3]));
    }
    return /^<(?:br|\/(?:p|div|li|h[1-6]))\b/i.test(tag) ? ' ' : '';
  });
  text = unescapeText(text).replace(/`[^`]*`|!?\[\[([^\[\]\r\n]+)\]\]/g, (token, ref) => {
    if (!ref) return token;
    const path = target(ref);
    const name = ref.split(/\\?\|/)[1]?.trim() || (path ? basename(path) : ref);
    if (path) refs?.set(path, title(name));
    if (path && (!link || refs?.size === 1)) link = path;
    return name;
  });
  const label = title(text) || '无标题';
  link ??= index?.get(label);
  const node = { title: label, children: [] };
  if (link) node.link = link;
  return node;
}

function fromMap(root, index) {
  let count = 0;
  function visit(source, depth) {
    const node = nodeOf(source.data.text, { index, hyperlink: source.data.hyperlink });
    count++;
    if (depth < MAX_DEPTH && Array.isArray(source.children)) {
      for (const child of source.children) {
        if (count >= MAX_NODES) break;
        if (typeof child?.data?.text === 'string') node.children.push(visit(child, depth + 1));
      }
    }
    return node;
  }
  return visit(root, 1);
}

function fromTextData(lines, index, fallback) {
  let root;
  for (const line of lines) {
    const text = line.trim().replace(/\^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i, '').trim();
    if (!text || /^#\s+textdata$/i.test(text)) continue;
    if (!root) root = nodeOf(text, { index });
    else root.children.push(nodeOf(text, { index }));
    if (root.children.length >= MAX_NODES - 1) break;
  }
  return root ?? fallback;
}

function fromMarkdown(lines, root) {
  const headings = [{ level: 0, depth: 1, node: root }];
  const lists = [];
  let count = 1, firstH1 = false, fence;
  function append(parent, text) {
    const refs = new Map();
    const node = nodeOf(text, { refs });
    parent.node.children.push(node);
    count++;
    // 一个节点只能跳转到一个目标；同一行引用多篇笔记时，分别提供子节点。
    if (refs.size > 1 && parent.depth + 1 < MAX_DEPTH && count < MAX_NODES) {
      delete node.link;
      for (const [link, title] of refs) {
        if (count >= MAX_NODES) break;
        node.children.push({ title, link, children: [] });
        count++;
      }
    }
    return node;
  }

  const yamlEnd = lines[0]?.trimEnd() === '---' ? lines.findIndex((s, i) => i && s.trimEnd() === '---') : -1;
  for (let i = yamlEnd + 1; i < lines.length && count < MAX_NODES; i++) {
    const line = lines[i].slice(0, 8192);
    const text = line.trim();
    if (fence) {
      if (text.startsWith(fence) && /^(?:`+|~+)$/.test(text)) fence = undefined;
      continue;
    }
    const marker = /^(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})/.exec(text)?.[1];
    if (marker) { fence = marker; continue; }
    if (!text || /^(?:-{3,}|\*{3,}|_{3,})$/.test(text)) continue;

    const heading = /^(#{1,6})\s+(.+)$/.exec(text);
    if (heading) {
      const level = heading[1].length;
      if (count === 1 && level === 1) firstH1 = true;
      while (headings.at(-1).level >= level) headings.pop();
      const parent = headings.at(-1);
      const node = append(parent, heading[2].replace(/\s#+$/, ''));
      headings.push({ level, depth: parent.depth + 1, node });
      lists.length = 0;
    } else {
      const indent = /^\s*/.exec(line)[0].replace(/\t/g, '    ').length;
      while (lists.length && lists.at(-1).indent >= indent) lists.pop();
      const parent = lists.at(-1) ?? headings.at(-1);
      if (parent.depth >= MAX_DEPTH) continue;
      const item = /^(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/.exec(text);
      const node = append(parent, item?.[1] ?? text);
      if (item) lists.push({ indent, depth: parent.depth + 1, node });
    }
  }
  return firstH1 && root.children.length === 1 ? root.children[0] : root;
}

/** 从已解析的笔记构建有界的纯数据树；根节点与子节点的结构相同。 */
export function buildTree(note) {
  const index = note.isMap ? titleIndex(note.links ?? []) : undefined;
  const root = note.isMap && mapRoot(decodeMap(note.metadata));
  if (root) return fromMap(root, index);
  const fallback = { title: title(basename(note.path ?? '')) || '未命名', children: [] };
  const lines = (note.text ?? '').slice(0, MAX_TEXT).split(/\r?\n/, 20_000);
  return note.isMap ? fromTextData(lines, index, fallback) : fromMarkdown(lines, fallback);
}

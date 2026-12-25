const mapHeading = /^ {0,3}#[ \t]+(metadata|svg(?:data)?|linkdata|textdata)[ \t]*$/i;
const nodeId = /\^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[\da-f]{32})[ \t]*$/i;
const mapLink = /^\s*-\s*\[\[[^\[\]]+\]\]_\[/;

function collectLinks(text, links) {
  for (const [, ref] of text.matchAll(/\[\[([^\[\]\n]+)\]\]/g)) {
    // Obsidian 表格里的别名分隔符可能写成 \|。
    const target = ref.split(/#|\\?\|/, 1)[0].trim();
    if (target) links.add(target);
  }
}

function hasMapTag(lines) {
  if (lines[0].trim() !== '---') return false;
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  let inTags = false;
  for (let i = 1; i < end; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    if (!line.startsWith('-')) inTags = /^tags?:/i.test(line);
    if (inTags && /(?:^|[\s:,\["'])simplemindmap(?:$|[\s,\]"'])/i.test(line)) return true;
  }
  return false;
}

function parseMap(source) {
  const lines = source.split('\n');
  const sections = new Set();
  const links = new Set();
  const body = [];
  let section, fence, metadata;
  let hasMapNode = false;

  for (const line of lines) {
    // 围栏里的标题和 [[链接]] 不是导图内容，尤其是 SVG 预览里的文字。
    if (fence) {
      if (line.trim() === fence.marker) fence = null;
      else if (fence.kind === 'metadata' && !metadata) metadata = line.trim();
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})[ \t]*([\w-]*)/.exec(line);
    if (open) {
      const kind = open[2].toLowerCase() || section;
      if (kind === 'metadata' || kind === 'svgdata') sections.add(kind);
      fence = { marker: open[1], kind };
      continue;
    }

    const heading = mapHeading.exec(line);
    if (heading) {
      section = heading[1].toLowerCase();
      sections.add(section);
    }
    if (section === 'metadata' && !heading && !metadata) metadata = line.trim();
    if (section === 'linkdata') {
      if (mapLink.test(line)) hasMapNode = true;
      collectLinks(line, links);
    } else if (section === 'textdata') {
      const id = nodeId.exec(line);
      if (id) hasMapNode = true;
      collectLinks(line, links);
      body.push(id ? line.slice(0, id.index).trimEnd() : line);
    }
  }

  // 必须看到导图节点行（`^UID` 的正文行或 `- [[链接]]_[…]`）、simplemindmap 标签，
  // 或真正的 metadata 代码块；普通笔记里恰好写了 `# metadata`、`# textdata` 两个标题不算导图。
  if (!hasMapNode && !hasMapTag(lines) && !metadata) return null;
  const note = { text: body.join('\n'), links: [...links], isMap: true };
  if (metadata) note.metadata = metadata;
  return note;
}

export function parseNote(raw) {
  const text = String(raw ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (/simplemindmap|textdata|linkdata|svgdata/i.test(text)) {
    const map = parseMap(text);
    if (map) return map;
  }
  const links = new Set();
  collectLinks(text, links);
  return { text, links: [...links], isMap: false };
}

import { mkdir, open, lstat, realpath } from 'node:fs/promises';
import path from 'node:path';

// 技能名必须是 DSH 认可的小写 kebab 形式，否则目录会被扫描器丢弃。
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_CONTENT = 64 * 1024;

function oneLine(value, label) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 200 || /[\r\n]/.test(text)) throw new Error(`${label}必须是单行 1–200 字的说明`);
  return text;
}

/** 生成带 frontmatter 的 SKILL.md 文本。 */
export function skillDocument({ name, description, content }) {
  if (typeof name !== 'string' || !NAME.test(name) || name.length > 64) {
    throw new Error('技能名只能用小写字母、数字和连字符，且不超过 64 个字符');
  }
  const summary = oneLine(description, '技能描述');
  const body = typeof content === 'string' ? content : '';
  if (!body.trim()) throw new Error('技能正文不能为空');
  if (body.length > MAX_CONTENT) throw new Error('技能正文不能超过 64 KiB');
  if (!body.isWellFormed()) throw new Error('技能正文必须是有效的文本');
  // 正文里不能自带 frontmatter，否则会与生成的头部冲突。
  if (/^---\r?\n/.test(body)) throw new Error('技能正文不要自带 frontmatter，请用 description 参数提供描述');
  return ['---', `name: ${name}`, `description: ${summary}`, '---', '', body.trim(), ''].join('\n');
}

/**
 * 在技能根目录下新建一个技能。只在目录不存在时创建，不覆盖已有技能。
 * 路径逐级校验，不允许通过链接写到根目录之外。
 */
export async function createSkill({ root, name, description, content, signal }) {
  signal?.throwIfAborted();
  const document = skillDocument({ name, description, content });
  const base = path.resolve(root);
  const info = await lstat(base).catch(() => null);
  if (info && (!info.isDirectory() || info.isSymbolicLink())) {
    throw new Error('技能目录不是普通目录，不能写入');
  }
  if (info && path.relative(base, await realpath(base))) {
    throw new Error('技能目录包含链接，不能写入');
  }
  await mkdir(base, { recursive: true });
  const dir = path.join(base, name);
  const existing = await lstat(dir).catch(() => null);
  if (existing) throw new Error('已经有同名技能了，请换一个技能名');
  await mkdir(dir);
  const file = path.join(dir, 'SKILL.md');
  const handle = await open(file, 'wx', 0o600);
  try {
    await handle.writeFile(document);
    await handle.sync();
  } finally {
    await handle.close();
  }
  signal?.throwIfAborted();
  return { name, path: file, bytes: Buffer.byteLength(document, 'utf8') };
}

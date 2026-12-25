import assert from 'node:assert/strict';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import test from 'node:test';
import { apply } from './index.mjs';

const main = '中文资料.md';
const path = '步骤.md';
const initial = '# 红杉初版\n- [[步骤|操作手册]]\n';
const updated = '# 红杉修订版\n- [[步骤|操作手册]]\n';
const owner = { principal: { kind: 'owner' } };
const guest = { principal: { kind: 'guest' } };

async function fixture(t) {
  const parent = await realpath(import.meta.dirname);
  const tmp = await mkdtemp(join(parent, '.host-test-'));
  const before = await lstat(tmp, { bigint: true });
  t.after(async () => {
    const now = await lstat(tmp, { bigint: true });
    assert.ok(isAbsolute(tmp) && now.isDirectory() && !now.isSymbolicLink());
    assert.equal(dirname(tmp), parent);
    assert.match(basename(tmp), /^\.host-test-[A-Za-z0-9]{6}$/);
    assert.equal(await realpath(tmp), tmp);
    assert.deepEqual([now.dev, now.ino], [before.dev, before.ino]);
    await rm(tmp, { recursive: true, maxRetries: 3 });
  });

  const storeDir = join(tmp, '配置');
  const backupDir = join(tmp, '备份');
  const cwd = join(tmp, '甲', '项目');
  const otherCwd = join(tmp, '乙', '项目');
  const root = join(tmp, '甲', '中文资料');
  const otherRoot = join(tmp, '乙', '中文资料');
  for (const dir of [storeDir, cwd, otherCwd, root, otherRoot]) await mkdir(dir, { recursive: true });
  await writeFile(join(root, 'A.md'), '不能把第一项当作同名主文件');
  await writeFile(join(root, main), initial);
  await writeFile(join(root, path), '# 步骤\n甲库专用关键词\n[[中文资料]]');
  await writeFile(join(tmp, '甲', '外部.md'), '越界内容不应可见');
  await writeFile(join(otherRoot, main), '# 蓝桉专属\n');

  // header 只表示初始位置。模拟已移动的会话与同工作区的新子会话。
  const sessions = new Map();
  const directory = new Map();
  function makeAgent(id, current, header = {}) {
    const session = { id, header: { id, cwd: current, ...header } };
    sessions.set(id, session);
    directory.set(session, current);
    return { id, session };
  }
  const a = makeAgent('a', cwd);
  const child = makeAgent('child', cwd, { origin: 'subagent', parentSession: a.id });
  const b = makeAgent('b', otherCwd, { cwd });
  const remote = makeAgent('remote', cwd);
  const signal = new AbortController().signal;
  let tool, entry, preStep, handler;
  const ctx = {
    sessions,
    get: name => name === 'sessionController' ? {
      async projections({ sessionId }) {
        const values = { workingDirectory: cwd, workingDirectoryHost: null };
        if (sessionId === 'cold') return { kind: 'sequenced', values };
        if (sessionId === 'old') return { kind: 'migration-required', values };
        if (sessionId === 'away') return { kind: 'sequenced', values: { ...values, workingDirectoryHost: { id: 'remote' } } };
        return null;
      },
    } : undefined,
    workingDirectory: {
      get: session => directory.get(session),
      host: session => session === remote.session ? { id: 'remote', cwd } : undefined,
    },
    tools: { register(definition) {
      assert.equal(tool, undefined, '只注册一个只读模型工具');
      tool = definition;
      return () => {};
    } },
    systemPrompt: { context(definition) {
      assert.equal(entry, undefined, '只注册一项动态上下文');
      entry = definition;
      return () => {};
    } },
    on(event, listener, options) {
      assert.equal(event, 'agent/pre-step');
      assert.equal(options?.global, true);
      preStep = listener;
      return () => {};
    },
    inject(names, setup) {
      assert.deepEqual([...names].sort(), ['connection', 'webServer']);
      return setup({ ...ctx, webServer: {}, connection: { rpc: { handle(route, fn) {
        assert.equal(route, '/project-mindmap');
        handler = fn;
        return () => {};
      } } } });
    },
  };
  await apply(ctx, { storeDir, backupDir });
  assert.equal(tool?.name, 'project_kb');
  assert.equal(entry?.name, 'project-mindmap:main');
  assert.equal(entry.order, 220);
  assert.equal(entry.interpolate, false);
  assert.equal(typeof preStep, 'function');
  assert.equal(typeof handler, 'function');

  async function rpc(agent, method, input = {}, peer = owner) {
    return handler(method, { sessionId: agent.id, ...input }, signal, peer);
  }
  async function ok(...args) {
    const result = await rpc(...args);
    assert.equal(result.ok, true, JSON.stringify(result.error));
    return result.value;
  }
  async function denied(...args) {
    const result = await rpc(...args);
    assert.equal(result.ok, false, `${args[1]} 应拒绝请求`);
    assert.ok(result.error.code && result.error.message);
    assert.deepEqual(result.error.details, {});
    assert.ok(!Object.hasOwn(result, 'value'));
    return result;
  }
  async function invoke(agent, action, args = {}) {
    const text = await tool.execute({ action, ...args }, { agent, signal });
    assert.equal(typeof text, 'string');
    assert.deepEqual(tool.output.render({ action, ...args }, text), [{ type: 'text', text }]);
    return text;
  }
  async function context(agent) {
    let calls = 0;
    const result = await preStep({ agent, signal }, async () => {
      calls++;
      return { kind: 'enter', messages: [] };
    });
    assert.equal(calls, 1);
    assert.deepEqual(result, { kind: 'enter', messages: [] }, '不能另行插入系统指令或用户消息');
    const text = entry.text({ agent });
    assert.equal(typeof text, 'string', '提交前的上下文刷新必须同步返回字符串');
    return text;
  }
  return { a, child, b, remote, directory, otherCwd, root, otherRoot, backupDir, context, invoke, ok, denied, rpc };
}

test('仅 owner 可操作；预览提名同名主文件，但不创建绑定或注入内容', async t => {
  const { a, root, ok, denied, context } = await fixture(t);
  assert.equal(await context(a), '');
  await denied(a, 'state', {}, {});
  await denied(a, 'inspect', { root }, guest);
  await denied(a, 'bind', { root, main }, guest);
  await denied({ id: 'not-open' }, 'bind', { root, main });
  await denied({ id: 'away' }, 'inspect', { root });
  await denied({ id: 'old' }, 'inspect', { root });
  await denied(a, 'bind', { root, main, cwd: root });
  const before = await ok(a, 'state');
  assert.deepEqual(await ok({id:'cold'}, 'state'), before);
  assert.equal((await ok(a, 'inspect', { root })).main, main);
  assert.deepEqual(await ok(a, 'state'), before);
  await denied(a, 'read', { path });
  assert.equal(await context(a), '');
});

test('仅 owner 可按目录预览单篇笔记和链接；preview 不绑定、不换主干、不开放给 AI', async t => {
  const { a, root, otherRoot, ok, denied, context, invoke } = await fixture(t);
  const unbound = await ok(a, 'state');
  await denied(a, 'preview', { root, path }, guest);
  await denied(a, 'preview', { root, path: '../外部.md' });
  await denied(a, 'preview', { root, path: join(root, path) });
  const note = await ok(a, 'preview', { root, path });
  assert.equal(note.path, path);
  assert.equal(note.text, '# 步骤\n甲库专用关键词\n[[中文资料]]');
  assert.match(JSON.stringify(note.links), /中文资料/);
  assert.deepEqual(await ok(a, 'state'), unbound);
  assert.equal(await context(a), '');
  await denied(a, 'read', { path });
  await assert.rejects(invoke(a, 'read', { path }), /绑定|知识库|未配置/);

  await ok(a, 'bind', { root, main });
  const bound = await ok(a, 'state');
  const other = { root: otherRoot, path: main };
  assert.equal((await ok(a, 'preview', other)).text, '# 蓝桉专属\n');
  assert.deepEqual(await ok(a, 'state'), bound);
  assert.equal((await ok(a, 'read', { path: main })).text, initial);
  for (const text of [await context(a), await invoke(a, 'main')]) {
    assert.match(text, /红杉初版/);
    assert.doesNotMatch(text, /蓝桉专属/);
  }
  await assert.rejects(invoke(a, 'preview'), /只读/);
  await assert.rejects(invoke(a, 'preview', other));
});

test('绑定立即生效：双链、目录树、检索、只读工具与热更新', async t => {
  const { a, child, root, ok, denied, context, invoke } = await fixture(t);
  await ok(a, 'bind', { root, main });
  await denied(a, 'read', { path }, guest);
  await denied(a, 'search', { query: '甲库' }, guest);
  await denied(a, 'unbind', {}, guest);
  await denied(a, 'read', { path: '../外部.md' });
  const note = await ok(child, 'read', { path: main });
  assert.equal(note.path, main);
  assert.equal(note.text, initial);
  assert.ok(Array.isArray(note.tree.children));
  assert.match(JSON.stringify(note.links), /步骤/);
  assert.match(JSON.stringify(await ok(child, 'search', { query: '甲库专用关键词' })), /步骤\.md/);
  assert.match(await context(child), /红杉初版/);
  assert.match(await invoke(child, 'main'), /红杉初版/);
  assert.match(await invoke(a, 'list'), /步骤\.md/);
  assert.match(await invoke(a, 'search', { query: '甲库专用关键词' }), /步骤\.md/);
  await assert.rejects(invoke(a, 'read', { path, offset: -1 }), /offset/);
  await assert.rejects(invoke(a, 'read', { path, root }), /仅接受/);
  await assert.rejects(invoke(a, 'bind'), /只读/);
  assert.match(await invoke(child, 'read', { path, offset: 1 }), /甲库专用关键词/);
  await writeFile(join(root, main), updated);
  const fresh = await context(child);
  assert.match(fresh, /红杉修订版/);
  assert.doesNotMatch(fresh, /红杉初版/);
  assert.match(await invoke(child, 'main'), /红杉修订版/);
});

test('owner 编辑已绑定的文本笔记：保存返回新版本和原文备份，面板与只读工具立即可见', async t => {
  const { a, root, backupDir, ok, denied, invoke } = await fixture(t);
  await ok(a, 'bind', { root, main });
  const original = await readFile(join(root, path), 'utf8');
  const note = await ok(a, 'edit', { path });
  assert.equal(note.path, path);
  assert.equal(note.kind, 'text');
  assert.equal(note.text, original);
  assert.ok(typeof note.revision === 'string' && note.revision.length > 0);

  const change = { path, revision: note.revision, kind: 'text', text: '新内容' };
  const saved = await ok(a, 'save', change);
  assert.ok(typeof saved.revision === 'string' && saved.revision.length > 0);
  assert.notEqual(saved.revision, note.revision);
  assert.ok(isAbsolute(saved.backup) && resolve(saved.backup).startsWith(backupDir + sep));
  assert.equal(await readFile(saved.backup, 'utf8'), original);
  assert.equal(await readFile(join(root, path), 'utf8'), change.text);
  assert.equal((await ok(a, 'read', { path })).text, change.text);
  assert.equal(JSON.parse(await invoke(a, 'read', { path })).text, change.text);

  await denied(a, 'save', { ...change, text: '过期请求' });
  await ok(a, 'save', { ...change, revision: saved.revision, text: '再次保存' });
  assert.equal((await ok(a, 'read', { path })).text, '再次保存');
  assert.equal(await readFile(saved.backup, 'utf8'), original);
});

test('编辑和保存仅限本机已绑定项目的 owner，拒绝指定根目录、绝对路径和 AI 工具写入', async t => {
  const { a, b, remote, root, ok, denied, invoke } = await fixture(t);
  await ok(a, 'bind', { root, main });
  const { revision, text } = await ok(a, 'edit', { path });
  const change = { path, revision, kind: 'text', text: '不应写入' };
  for (const [method, input] of [['edit', { path }], ['save', change]]) {
    await denied(b, method, input); // 乙项目未绑定
    await denied(a, method, input, guest);
    await denied(remote, method, input);
    await denied(a, method, { ...input, root });
    await denied(a, method, { ...input, path: join(root, path) });
    await assert.rejects(invoke(a, method, { path }), /只读/);
  }
  await assert.rejects(invoke(a, 'save', change));
  await denied(a, 'save', { ...change, revision: '错误版本' });
  await denied(a, 'save', { path, kind: 'text', text: change.text });
  assert.equal(await readFile(join(root, path), 'utf8'), text);
});

test('即使原文相同，版本也不能跨文件、跨库使用，解绑后旧保存请求失效', async t => {
  const { a, child, root, otherRoot, ok, denied } = await fixture(t);
  await writeFile(join(root, path), initial);
  await writeFile(join(otherRoot, main), initial);
  await ok(a, 'bind', { root, main });
  const { revision } = await ok(a, 'edit', { path: main });
  const change = { path: main, revision, kind: 'text', text: '不应写入' };
  await denied(a, 'save', { ...change, path });
  await ok(child, 'bind', { root: otherRoot, main });
  await denied(a, 'save', change);
  const current = await ok(a, 'edit', { path: main });
  await ok(child, 'unbind');
  await denied(a, 'edit', { path: main });
  await denied(a, 'save', { ...change, revision: current.revision });
  for (const file of [join(root, main), join(root, path), join(otherRoot, main)]) {
    assert.equal(await readFile(file, 'utf8'), initial);
  }
});

test('编辑后文件被外部改写，保存返回 mindmap/conflict 且不覆盖外部内容', async t => {
  const { a, root, ok, denied } = await fixture(t);
  await ok(a, 'bind', { root, main });
  const { revision } = await ok(a, 'edit', { path: main });
  const external = initial.replace('红杉', '白桦'); // 长度不变
  await writeFile(join(root, main), external);
  const result = await denied(a, 'save', { path: main, revision, kind: 'text', text: '新内容' });
  assert.equal(result.error.code, 'mindmap/conflict');
  assert.equal(await readFile(join(root, main), 'utf8'), external);
});

test('按会话实际 cwd 隔离同名项目；同会话切目录后不读旧库', async t => {
  const { a, child, b, root, otherRoot, directory, otherCwd, ok, denied, context, invoke } = await fixture(t);
  await ok(a, 'bind', { root, main });
  assert.equal(await context(b), '');
  await denied(b, 'read', { path: main });
  await ok(b, 'bind', { root: otherRoot, main });
  for (const [agent, own, foreign] of [[child, /红杉初版/, /蓝桉专属/], [b, /蓝桉专属/, /红杉初版/]]) {
    for (const text of [await context(agent), await invoke(agent, 'main')]) {
      assert.match(text, own);
      assert.doesNotMatch(text, foreign);
    }
  }
  assert.match(await context(a), /红杉初版/);
  directory.set(a.session, otherCwd);
  assert.match(await context(a), /蓝桉专属/);
  assert.match((await ok(a, 'read', { path: main })).text, /蓝桉专属/);
  assert.match(await invoke(a, 'main'), /蓝桉专属/);
  assert.match(await invoke(child, 'main'), /红杉初版/);
});

test('远程会话不回落本机；解绑后立即停止上下文和读取，原笔记不变', async t => {
  const { a, child, remote, root, ok, denied, context, invoke } = await fixture(t);
  await ok(a, 'bind', { root, main });
  assert.equal(await context(remote), '');
  await denied(remote, 'read', { path });
  await denied(remote, 'unbind');
  await assert.rejects(invoke(remote, 'main'), /远程|远端|本地|本机|host/i);
  assert.match(await context(a), /红杉初版/);
  await ok(child, 'unbind');
  assert.equal(await context(a), '');
  await denied(a, 'read', { path: main });
  await denied(child, 'search', { query: '甲库专用关键词' });
  await assert.rejects(invoke(a, 'read', { path }), /绑定|知识库|未配置/);
  assert.equal(await readFile(join(root, main), 'utf8'), initial);
});

test('另一会话解绑时，尚未返回的面板读取不得再交付旧库内容', async t => {
  const { a, child, root, ok, rpc } = await fixture(t);
  await ok(a, 'bind', { root, main });
  const started = Promise.withResolvers();
  const released = Promise.withResolvers();
  const original = fs.open;
  // 固定让旧请求在打开这一篇合成笔记时等待，不依赖机器速度。
  try {
    fs.open = async (file, ...rest) => {
      if (file === join(root, main)) { started.resolve(); await released.promise; }
      return original(file, ...rest);
    };
    syncBuiltinESMExports();
    const pending = rpc(a, 'read', { path: main });
    await Promise.race([started.promise, pending.then(() => assert.fail('读取没有进入预期的等待点'))]);
    await ok(child, 'unbind');
    released.resolve();
    const result = await pending;
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'mindmap/changed');
    assert.ok(!Object.hasOwn(result, 'value'));
  } finally {
    released.resolve();
    fs.open = original;
    syncBuiltinESMExports();
  }
});

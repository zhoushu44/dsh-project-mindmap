import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import vm from 'node:vm';
import { createKnowledge } from './knowledge.mjs';

// Test the artifact loaded by DSH, not an alternate entry point into panel.js.
const client = new vm.Script(readFileSync(new URL('./client.js', import.meta.url), 'utf8'), { filename: 'client.js' });
const id = 'dsh-project-mindmap', slot = 'sidebar.right.pane.tab';
const sessionId = 'test-session', cwd = 'C:\\项目\\当前', root = 'D:\\资料\\笔记';
const ROOT_ID = '11111111-1111-4111-8111-111111111111', CHILD_ID = '22222222-2222-4222-8222-222222222222';

// Only the panel needs state. Keep hook slots across renders and flush effects after commit.
// Each component keeps its own hook frame, so a nested component (NodeBar) can be mounted alone.
function renderer(t) {
  const frames = [];
  let active = null;
  function frameOf(fn) {
    let frame = frames.find(item => item.fn === fn);
    if (!frame) frames.push(frame = { fn, hooks: [], index: 0, effects: [] });
    return frame;
  }
  const next = () => active.hooks[active.index++] ??= {};
  function changed(hook, deps) {
    const prev = hook.deps;
    hook.deps = deps;
    return !prev || !deps || deps.length !== prev.length || deps.some((v, i) => !Object.is(v, prev[i]));
  }
  const React = {
    Fragment: Symbol.for('react.fragment'),
    createElement(type, attrs, ...children) {
      const props = { ...attrs };
      if (children.length) props.children = children.length === 1 ? children[0] : children;
      return { type, props };
    },
    useState(initial) {
      const h = next();
      if (!h.set) {
        h.value = typeof initial === 'function' ? initial() : initial;
        h.set = update => { h.value = typeof update === 'function' ? update(h.value) : update; };
      }
      return [h.value, h.set];
    },
    useRef: value => next().ref ??= { current: value },
    useCallback(fn, deps) {
      const h = next();
      if (changed(h, deps)) h.fn = fn;
      return h.fn;
    },
    useEffect(fn, deps) {
      const h = next();
      if (changed(h, deps)) active.effects.push(() => { h.cleanup?.(); h.cleanup = fn(); });
    },
  };
  t.after(() => { for (const frame of frames) for (const hook of frame.hooks) hook.cleanup?.(); });
  function renderComponent(fn, props) {
    const frame = frameOf(fn);
    frame.index = 0;
    const previous = active;
    active = frame;
    let node;
    try { node = fn(props); } finally { active = previous; }
    for (const effect of frame.effects.splice(0)) effect();
    return node;
  }
  function render(Body, props) {
    let node = renderComponent(Body, props);
    while (typeof node?.type === 'function') node = renderComponent(node.type, node.props);
    return node;
  }
  return { React, render, renderComponent };
}

function load(t, answer) {
  const { React, render, renderComponent } = renderer(t);
  const modules = [], tabs = [], panes = [], calls = [], injections = [], effects = [];
  // Deterministic timers: the autosave debounce only fires when a test flushes it.
  const timers = new Map();
  let timerId = 0;
  const setTimeout = (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; };
  const clearTimeout = handle => { timers.delete(handle); };
  async function flushTimers() {
    const due = [...timers.values()];
    timers.clear();
    for (const item of due) await item.fn();
    for (let i = 0; i < 4; i++) await setImmediate();
  }
  client.runInNewContext({ window: { __ModuleLoader__: { load: mod => modules.push(mod) } }, AbortController, console, setTimeout, clearTimeout });
  assert.equal(modules.length, 1);
  assert.equal(modules[0].id, id);
  const plugin = modules[0].factory(name => {
    assert.equal(name, 'react');
    return React;
  });
  assert.deepEqual([...plugin.inject], ['slots', 'sidebarRightTabs', 'connection']);
  assert.equal(typeof plugin.apply, 'function');
  const ctx = {
    effect(setup) { effects.push(setup); },
    sidebarRightTabs: { register(tab) { tabs.push(tab); return () => {}; } },
    slots: {
      inject(name, setup) { injections.push({ name, setup }); },
      register(spec, Body) { panes.push({ spec, Body }); return () => {}; },
    },
    connection: { rpc: { async call(route, method, payload, signal) {
      // structuredClone 把 vm 里的对象换成本 realm 的副本，断言才好比较。
      calls.push({ route, method, payload: structuredClone(payload), signal });
      if (answer) {
        const value = await answer(method, payload);
        // A test may answer with an RPC error envelope to drive the conflict path.
        return value && value.ok === false ? value : { ok: true, value };
      }
      if (method === 'state') return { ok: true, value: { cwd, bound: false, root: '', main: '', files: [], truncated: false } };
      if (method === 'inspect') return { ok: true, value: { root, files: ['A.md', '笔记.md'], main: '笔记.md', truncated: false } };
      throw new Error(`意外的 RPC: ${method}`);
    } } },
  };
  plugin.apply(ctx);
  assert.equal(effects.length, 1);
  assert.deepEqual(injections.map(item => item.name), [slot]);
  assert.equal(tabs.length, 0, '必须通过 ctx.effect 注册右栏入口');
  assert.equal(panes.length, 0, '必须等待 ctx.slots.inject 提供插槽');
  t.after(effects[0]());
  t.after(injections[0].setup());
  assert.equal(tabs.length, 1);
  assert.equal(panes.length, 1);
  assert.equal(calls.length, 0, '注册时不读取任何会话');
  const { spec, Body } = panes[0];
  const tab = { visible: true, actions: { bindCommands: () => () => {} } };
  const props = {
    sessionId,
    useTabInfo: () => ({ tab }),
    useProjection: key => ({ workingDirectory: cwd, workingDirectoryHost: null })[key],
    useSession: select => select({ cwd: 'C:\\项目\\初始' }),
    renderFactorySlot: (name, options, { fallback }) => {
      assert.equal(name, 'directory.browser');
      props.picker = options;
      return fallback;
    },
  };
  return { tab: tabs[0], spec, Body, props, calls, render: () => render(Body, props), renderComponent, flushTimers };
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'string') return node;
  return node?.props ? text(node.props.children) : '';
}

function findAll(tree, match) {
  const found = [];
  (function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (match(node)) found.push(node);
    visit(node.props.children);
  })(tree);
  return found;
}

function findBy(tree, match, label) {
  const found = findAll(tree, match);
  assert.equal(found.length, 1, `找不到唯一元素：${label}`);
  return found[0];
}

function control(tree, type, label) {
  const matches = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (node.type === type && (!label || (node.props['aria-label'] ?? text(node)) === label)) matches.push(node);
    visit(node.props.children);
  }
  visit(tree);
  assert.equal(matches.length, 1, `找不到唯一控件：${label || type}`);
  assert.ok(!matches[0].props.disabled, `控件不可用：${label || type}`);
  return matches[0].props;
}

// Helpers for the editing flows.
const bound = (files, maps = [], main = files[0]) =>
  ({ cwd, bound: true, root, files, maps, main, truncated: false, error: '' });
const mapTree = title => ({ id: ROOT_ID, title, children: [{ id: CHILD_ID, title: '分支一', children: [] }] });
const roleNodes = (tree, role) => findAll(tree, node => node.props.role === role);
const nodeBars = tree => findAll(tree, node => typeof node.type === 'function' && node.type.name === 'NodeBar');
const nodeBarOf = tree => findBy(tree, node => typeof node.type === 'function' && node.type.name === 'NodeBar', 'NodeBar');
const editCanvasOf = tree => findBy(tree, node => node.props.tree && node.props.onRename, '编辑中的导图画布');
const canvasOf = tree => findBy(tree, node => node.props.tree && node.props.onSelect, '导图画布');
function statusText(tree) {
  return text(findBy(tree, node => node.type === 'span' && node.props.role === 'status', '保存状态'));
}
// 通过 NodeBar 的标题输入框触发改名，和画布双击走同一套校验。
function renameViaNodeBar(ui, title) {
  const bar = nodeBarOf(ui.render());
  const field = control(ui.renderComponent(bar.type, bar.props), 'input', '节点标题');
  const before = field.value;
  field.onChange({ target: { value: title } });
  return before;
}
const tick = async (n = 3) => { for (let i = 0; i < n; i++) await setImmediate(); };

test('客户端注册右栏「思维导图」：开始页紧跟时间线，面板以 tab.id 为键', t => {
  const { tab, spec, Body } = load(t);
  assert.equal(tab.id, id);
  assert.equal(tab.kind, 'project-mindmap');
  assert.equal(tab.priority, 'extension');
  assert.equal(tab.title(), '思维导图');
  const [guide] = tab.guide;
  assert.equal(guide.id, tab.kind);
  assert.equal(guide.order, 51);
  assert.equal(guide.title(), '思维导图');
  const icon = guide.icon({ size: 24, className: 'guide-icon' });
  assert.equal(icon.type, 'svg');
  assert.equal(icon.props.width, 24);
  assert.equal(icon.props.className, 'guide-icon');
  assert.equal(spec.name, slot);
  assert.equal(spec.key, tab.id);
  assert.equal(typeof Body, 'function');
});

test('首次挂载按会话及当前工作目录读取 state，选择文件夹只触发预览', async t => {
  const ui = load(t);
  ui.render();
  await setImmediate();
  const tree = ui.render();
  assert.equal(ui.calls.length, 1);
  const [call] = ui.calls;
  assert.equal(call.route, '/project-mindmap');
  assert.equal(call.method, 'state');
  assert.deepEqual(call.payload, { sessionId, cwd });
  assert.equal(call.signal.aborted, false);
  assert.equal(ui.props.picker.open, false);
  control(tree, 'button', '选择文件夹').onClick();
  ui.render();
  assert.equal(ui.props.picker.open, true);
  assert.equal(ui.props.picker.busy, false);
  ui.props.picker.onPicked(root);
  await setImmediate();
  assert.equal(control(ui.render(), 'select', '选择主干笔记').value, '笔记.md');
  assert.equal(ui.props.picker.open, false);
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'inspect']);
  assert.deepEqual(ui.calls[1].payload, { sessionId, cwd, root });
});

test('没有目录选择器时，仍可手填文件夹路径并读取候选主干', async t => {
  const ui = load(t);
  ui.props.renderFactorySlot = undefined;
  ui.render();
  await setImmediate();
  control(ui.render(), 'input', '文件夹路径').onChange({ target: { value: ` "${root}" ` } });
  const tree = ui.render();
  assert.equal(control(tree, 'button', '读取').type, 'submit');
  control(tree, 'form').onSubmit({ preventDefault() {} });
  await setImmediate();
  assert.equal(control(ui.render(), 'select', '选择主干笔记').value, '笔记.md');
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'inspect']);
  assert.deepEqual(ui.calls[1].payload, { sessionId, cwd, root });
});

test('远程投影不向本机请求知识库', t => {
  const ui = load(t);
  ui.props.useProjection = key => key === 'workingDirectoryHost' ? { id: 'remote' } : cwd;
  assert.match(text(ui.render()), /本机项目/);
  assert.equal(ui.calls.length, 0);
});

test('绑定、点击导图链接看正文、返回对应节点、设为主干并解绑', async t => {
  const files = ['笔记.md', '子页.md'];
  let state = { bound: false, files: [], cwd, root: '', main: '' };
  const ui = load(t, (method, input) => {
    if (method === 'state') return state;
    if (method === 'inspect') return { root, files, main: files[0] };
    if (method === 'bind') return state = { cwd, bound: true, root, files, main: input.main };
    if (method === 'unbind') return state = { bound: false, files: [], cwd, root: '', main: '' };
    if (method === 'read' || method === 'preview') return { path: input.path, isMap: input.path === files[0], text: '子页正文',
      links: [], tree: { title: '中心', children: [{ title: '子页', link: files[1], children: [] }] } };
    throw new Error('未知操作');
  });
  const click = async label => {
    control(ui.render(), 'button', label).onClick();
    await setImmediate();
  };
  function canvas(node) {
    if (Array.isArray(node)) return node.map(canvas).find(Boolean);
    if (node?.props?.tree) return node.props;
    if (node?.props) return canvas(node.props.children);
  }
  ui.render(); await setImmediate();
  ui.props.picker.onPicked(root); await setImmediate();
  await click('先预览');
  const first = canvas(ui.render());
  first.onSelect(first.tree.children[0]); await setImmediate();
  assert.equal(control(ui.render(), 'pre').children, '子页正文');
  await click('回主干');
  await click('选为主干');
  assert.equal(state.bound, false);
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'inspect', 'preview', 'preview', 'preview']);
  await click('绑定到当前项目');
  assert.equal(state.main, files[0]);
  const map = canvas(ui.render());
  map.onSelect(map.tree.children[0]); await setImmediate();
  assert.equal(control(ui.render(), 'pre').children, '子页正文');
  await click('返回上一笔记');
  assert.equal(canvas(ui.render()).active, files[1]);
  control(ui.render(), 'select', '切换笔记').onChange({ target: { value: files[1] } });
  await setImmediate(); await click('设为主干');
  assert.equal(state.main, files[0], '确认前不更换');
  await click('绑定到当前项目');
  assert.equal(state.main, files[1]);
  await click('管理'); await click('解绑');
  assert.equal(state.bound, true);
  await click('确认解绑');
  assert.equal(state.bound, false);
  assert.ok(control(ui.render(), 'button', '选择文件夹'));
});

test('进入编辑后用节点标题框改名：自动保存显示已保存，完成编辑回到只读', async t => {
  const tree = mapTree('中心主题');
  let saves = 0;
  const ui = load(t, (method, input) => {
    if (method === 'state') return bound(['a.md'], ['a.md']);
    if (method === 'read') return { path: input.path, isMap: true, text: '中心主题\n  分支一', links: [], tree };
    if (method === 'edit') return { path: input.path, revision: 'rev-1', kind: 'map', tree };
    if (method === 'save') return (saves++, { path: input.path, revision: 'rev-2', backup: '备份说明' });
    throw new Error(`未知操作：${method}`);
  });
  ui.render(); await setImmediate();
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read']);
  assert.equal(roleNodes(ui.render(), 'status').length, 0, '只读时不显示保存状态');

  control(ui.render(), 'button', '编辑').onClick();
  await tick();
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read', 'edit']);
  assert.deepEqual(ui.calls[2].payload, { sessionId, cwd, path: 'a.md' });
  assert.equal(editCanvasOf(ui.render()).props.tree.title, '中心主题');

  assert.equal(renameViaNodeBar(ui, '中心主题改'), '中心主题');
  // 防抖期内还没落盘，但状态已经变成未保存。
  assert.equal(saves, 0);
  assert.equal(statusText(ui.render()), '未保存');

  await ui.flushTimers();
  assert.equal(saves, 1);
  const save = ui.calls.find(c => c.method === 'save');
  assert.deepEqual(save.payload, {
    sessionId, cwd, path: 'a.md', revision: 'rev-1', kind: 'map', tree: mapTree('中心主题改'),
  });
  assert.equal(statusText(ui.render()), '已保存');
  assert.equal(editCanvasOf(ui.render()).props.tree.title, '中心主题改');

  control(ui.render(), 'button', '完成编辑').onClick();
  await tick();
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read', 'edit', 'save', 'read']);
  assert.equal(ui.calls[4].payload.path, 'a.md');
  const page = ui.render();
  assert.ok(control(page, 'button', '编辑'), '完成后回到只读，可重新进入编辑');
  assert.equal(roleNodes(page, 'status').length, 0, '只读状态不显示保存状态');
  assert.equal(roleNodes(page, 'alert').length, 0);
});

test('保存返回 mindmap/conflict：显示冲突提示、不覆盖原文、草稿保留', async t => {
  const tree = mapTree('中心主题');
  let saves = 0;
  const ui = load(t, (method, input) => {
    if (method === 'state') return bound(['a.md'], ['a.md']);
    if (method === 'read') return { path: input.path, isMap: true, text: '中心主题\n  分支一', links: [], tree };
    if (method === 'edit') return { path: input.path, revision: 'rev-1', kind: 'map', tree };
    if (method === 'save') { saves++; return { ok: false, error: { code: 'mindmap/conflict', message: '文件已在别处被修改。' } }; }
    throw new Error(`未知操作：${method}`);
  });
  ui.render(); await setImmediate();
  control(ui.render(), 'button', '编辑').onClick();
  await tick();
  renameViaNodeBar(ui, '中心主题改');
  await ui.flushTimers();

  assert.equal(saves, 1);
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read', 'edit', 'save'], '冲突后不重读磁盘顶替草稿');
  const page = ui.render();
  assert.equal(statusText(page), '版本冲突');
  const alert = findBy(page, node => node.props.role === 'alert', '冲突提示');
  assert.match(text(alert), /文件已在别处被修改。/);
  assert.match(text(alert), /草稿仍保留在当前面板。/);
  assert.equal(editCanvasOf(page).props.tree.title, '中心主题改', '草稿仍在编辑态里');
  assert.equal(nodeBarOf(page).props.node.title, '中心主题改');

  // 重新载入才会丢弃草稿，并回到磁盘版本。
  control(page, 'button', '重新载入').onClick();
  await tick();
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read', 'edit', 'save', 'edit']);
  const fresh = ui.render();
  assert.equal(editCanvasOf(fresh).props.tree.title, '中心主题');
  assert.equal(statusText(fresh), '已保存');
  assert.equal(roleNodes(fresh, 'alert').length, 0);
});

test('多导图标签：点击另一张先保存当前草稿再读取新笔记', async t => {
  const trees = { 'a.md': mapTree('甲图'), 'b.md': mapTree('乙图') };
  const ui = load(t, (method, input) => {
    if (method === 'state') return bound(['a.md', 'b.md'], ['a.md', 'b.md']);
    if (method === 'read') return { path: input.path, isMap: true, text: '正文', links: [], tree: trees[input.path] };
    if (method === 'edit') return { path: input.path, revision: 'rev-a', kind: 'map', tree: trees[input.path] };
    if (method === 'save') return { path: input.path, revision: 'rev-a2', backup: null };
    throw new Error(`未知操作：${method}`);
  });
  ui.render(); await setImmediate();
  const firstTabs = roleNodes(ui.render(), 'tab');
  assert.deepEqual(firstTabs.map(text), ['a', 'b']);
  assert.deepEqual(firstTabs.map(tab => tab.props['aria-selected']), ['true', 'false']);
  assert.equal(firstTabs[0].type, 'button');

  control(ui.render(), 'button', '编辑').onClick();
  await tick();
  renameViaNodeBar(ui, '甲图改');
  assert.equal(statusText(ui.render()), '未保存');

  roleNodes(ui.render(), 'tab')[1].props.onClick();
  await tick();

  const methods = ui.calls.map(c => c.method);
  assert.deepEqual(methods, ['state', 'read', 'edit', 'save', 'read']);
  assert.equal(ui.calls[3].payload.path, 'a.md', '先保存当前标签');
  assert.equal(ui.calls[3].payload.tree.title, '甲图改');
  assert.equal(ui.calls[4].payload.path, 'b.md', '再读取新标签');
  assert.ok(methods.indexOf('save') < methods.lastIndexOf('read'), '保存完成后才切换');
  const page = ui.render();
  assert.equal(control(page, 'select', '切换笔记').value, 'b.md');
  assert.deepEqual(roleNodes(page, 'tab').map(tab => tab.props['aria-selected']), ['false', 'true']);
  assert.equal(canvasOf(page).props.tree.title, '乙图');
  assert.ok(control(page, 'button', '编辑'));
});

test('文本笔记编辑：正文 textarea 修改后按 kind=text 保存', async t => {
  const ui = load(t, (method, input) => {
    if (method === 'state') return bound(['t.md'], [], 't.md');
    if (method === 'read') return { path: input.path, isMap: false, text: '旧正文', links: [], tree: { title: 't', children: [] } };
    if (method === 'edit') return { path: input.path, revision: 'rev-t', kind: 'text', text: '旧正文' };
    if (method === 'save') return { path: input.path, revision: 'rev-t2', backup: null };
    throw new Error(`未知操作：${method}`);
  });
  ui.render(); await setImmediate();
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read']);
  control(ui.render(), 'button', '编辑').onClick();
  await tick();
  const page = ui.render();
  assert.deepEqual(ui.calls.map(c => c.method), ['state', 'read', 'edit']);
  assert.equal(nodeBars(page).length, 0, '文本笔记不显示节点编辑条');
  const area = control(page, 'textarea', '编辑笔记正文');
  assert.equal(area.value, '旧正文');
  area.onChange({ target: { value: '旧正文\n新一行' } });
  await ui.flushTimers();
  const save = ui.calls.find(c => c.method === 'save');
  assert.deepEqual(save.payload, {
    sessionId, cwd, path: 't.md', revision: 'rev-t', kind: 'text', text: '旧正文\n新一行',
  });
  assert.equal('tree' in save.payload, false, '文本笔记不提交导图结构');
  assert.equal(statusText(ui.render()), '已保存');
});

// Optional, deliberately read-only acceptance check on a user-selected library with linked notes.
if (process.env.DSH_MINDMAP_SAMPLE) test('实库：构建产物选择主干 → 打开引用 → 返回，整个过程都未保存绑定', async t => {
  const folder = process.env.DSH_MINDMAP_SAMPLE;
  const kb = createKnowledge({ get: async () => null });
  let pending;
  const ui = load(t, (method, input) => {
    assert.ok(['state', 'inspect', 'preview'].includes(method));
    return pending = kb.panel(process.cwd(), method, input);
  });
  async function next() {
    await pending;
    await setImmediate();
    return ui.render();
  }
  function canvas(node) {
    if (Array.isArray(node)) return node.map(canvas).find(Boolean);
    if (node?.props?.tree) return node.props;
    if (node?.props) return canvas(node.props.children);
  }
  const flatten = node => [node, ...node.children.flatMap(flatten)];
  ui.render(); await next();
  ui.props.picker.onPicked(folder);
  const selection = await next();
  const main = control(selection, 'select', '选择主干笔记').value;
  control(selection, 'button', '先预览').onClick();
  const first = canvas(await next());
  const links = flatten(first.tree).filter(node => node.link);
  assert.ok(links.length);
  for (const node of links) {
    canvas(ui.render()).onSelect(node);
    const doc = await next();
    assert.equal(control(doc, 'select', '切换预览笔记').value, node.link);
    assert.ok(canvas(doc) || typeof control(doc, 'pre').children === 'string');
    control(doc, 'button', '回主干').onClick();
    const returned = await next();
    assert.equal(control(returned, 'select', '切换预览笔记').value, main);
    assert.equal(canvas(returned).tree.title, first.tree.title);
  }
  t.diagnostic(`已验证 ${links.length} 个节点往返，主图共 ${flatten(first.tree).length} 个节点。`);
});

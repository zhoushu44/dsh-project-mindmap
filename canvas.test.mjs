import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// Run the client script as-is, with no document, browser APIs or Node globals.
const source = readFileSync(new URL('./canvas.js', import.meta.url), 'utf8');
const script = new vm.Script(`${source}\n;makeMindCanvas`, { filename: 'canvas.js' });

function load(t) {
  const context = vm.createContext({});
  const prototypes = vm.runInContext('[Object.prototype, Array.prototype]', context);
  const snapshot = () => prototypes.map(Object.getOwnPropertyDescriptors);
  const before = snapshot();
  const factory = script.runInContext(context);
  assert.equal(typeof factory, 'function');
  t.after(() => {
    assert.deepEqual(Reflect.ownKeys(context).filter(k => k !== 'makeMindCanvas'), []);
    assert.deepEqual(snapshot(), before, 'canvas.js modified a built-in prototype');
  });
  return factory;
}

// A single function component: preserve hook slots; flush effects after rendering.
function mount(factory, tree, active, viewport) {
  const hooks = [], selected = [];
  const props = { tree, active, onSelect: node => selected.push(node) };
  let index, dirty, root, layout, passive;
  const slot = () => hooks[index++] ??= {};
  function changed(h, deps) {
    const prev = h.deps;
    h.deps = deps;
    return !prev || !deps || prev.length !== deps.length || deps.some((d, i) => !Object.is(d, prev[i]));
  }
  function useMemo(fn, deps) {
    const h = slot();
    if (changed(h, deps)) h.value = fn();
    return h.value;
  }
  function effect(queue, fn, deps) {
    const h = slot();
    if (changed(h, deps)) queue.push(() => { h.cleanup?.(); h.cleanup = fn(); });
  }
  const Canvas = factory({
    Fragment: Symbol.for('react.fragment'),
    createElement(type, attrs, ...children) {
      assert.ok(type, 'element type is missing');
      const props = { ...attrs };
      if (children.length) props.children = children.length === 1 ? children[0] : children;
      return { type, props };
    },
    useRef: value => slot().ref ??= { current: value },
    useState(initial) {
      const h = slot();
      if (!h.set) {
        h.value = typeof initial === 'function' ? initial() : initial;
        h.set = update => {
          const next = typeof update === 'function' ? update(h.value) : update;
          if (!Object.is(next, h.value)) { h.value = next; dirty = true; }
        };
      }
      return [h.value, h.set];
    },
    useMemo, useCallback: (fn, deps) => useMemo(() => fn, deps),
    useLayoutEffect: (fn, deps) => effect(layout, fn, deps),
    useEffect: (fn, deps) => effect(passive, fn, deps),
  });
  function render(patch) {
    Object.assign(props, patch);
    let passes = 0;
    do {
      assert.ok(++passes <= 25, 'render loop');
      index = 0; dirty = false; layout = []; passive = [];
      root = Canvas({ ...props });
      if (viewport) stage(root).props.ref.current = viewport;
      for (const run of [...layout, ...passive]) run();
    } while (dirty);
    assert.equal(root.type, 'div');
    return root;
  }
  render();
  return {
    selected, render, get root() { return dirty ? render() : root; },
    unmount() { for (const h of hooks) h.cleanup?.(); },
  };
}

function find(root, tag, cls) {
  const out = [];
  function walk(el) {
    if (Array.isArray(el)) return el.forEach(walk);
    if (!el?.props) return;
    if (el.type === tag && (!cls || el.props.className?.split(/\s+/).includes(cls))) out.push(el);
    walk(el.props.children);
  }
  walk(root);
  return out;
}

function one(elements, name) {
  assert.equal(elements.length, 1, `expected exactly one ${name}`);
  return elements[0];
}
const plane = root => one(find(root, 'div', 'dkb-mc-plane'), 'plane');
const stage = root => one(find(root, 'div', 'dkb-mc-stage'), 'stage');
const boxes = root => find(plane(root), 'div', 'dkb-mc-node');
const label = box => one(find(box, 'button', 'dkb-mc-label'), 'label');
const toggle = box => one(find(box, 'button', 'dkb-mc-toggle'), 'toggle');
const boxFor = (root, node) => one(boxes(root).filter(b => label(b).props.title === node.title), node.title);
const tool = (root, name) => one(find(root, 'button').filter(b => b.props['aria-label'] === name), name);
const expanded = button => String(button.props['aria-expanded']);
const click = button => button.props.onClick({ preventDefault() {}, stopPropagation() {} });

function view(root) {
  const transform = plane(root).props.style.transform;
  const match = /^translate\(\s*([^,]+)px,\s*([^)]+)px\s*\)\s+scale\(([^)]+)\)$/.exec(transform);
  assert.ok(match, `unexpected transform: ${transform}`);
  const [x, y, k] = match.slice(1).map(Number);
  assert.ok([x, y, k].every(Number.isFinite) && k > 0, transform);
  return { x, y, k };
}

function layout(root, expected, checkFit = false) {
  const { x, y, k } = view(root);
  const nodes = boxes(root);
  assert.equal(nodes.length, expected.length);
  assert.deepEqual(nodes.map(b => label(b).props.title).sort(), expected.map(n => n.title).sort());
  const rects = [];
  for (const box of nodes) {
    const { left, top, width, height } = box.props.style;
    assert.ok([left, top, width, height].every(Number.isFinite) && width > 0 && height > 0);
    const right = left + width, bottom = top + height;
    if (checkFit) {
      assert.ok(x + k * left >= -1 && x + k * right <= 551 && y + k * top >= -1 && y + k * bottom <= 541,
        `${label(box).props.title} outside the 550×540 viewport`);
    }
    for (const r of rects) {
      if (left < r.right && right > r.left && top < r.bottom && bottom > r.top) {
        assert.fail(`overlap in ${nodes.length} nodes: ${r.title} / ${label(box).props.title}`);
      }
    }
    rects.push({ left, top, right, bottom, title: label(box).props.title });
  }
}

function treeOf(size, fanout = 3, long = false) {
  const nodes = Array.from({ length: size }, (_, i) => ({
    title: `节点${i}` + (long && i % 3 === 1 ? '非常长的标题📚Mixed-ABC'.repeat(16) : ''),
    link: `docs/${i}.md`, children: [],
  }));
  for (let i = 1; i < size; i++) nodes[Math.floor((i - 1) / fanout)].children.push(nodes[i]);
  for (const node of nodes) { Object.freeze(node.children); Object.freeze(node); }
  return nodes;
}

test('2–200 nodes: full titles and finite, non-overlapping rectangles after expanding large trees', t => {
  const factory = load(t);
  for (let n = 2; n <= 200; n++) {
    const fanout = n === 18 ? 1 : n % 25 === 0 ? 5 : n;
    const nodes = treeOf(n, fanout, true);
    const ui = mount(factory, nodes[0]);
    for (let steps = 0; steps < n; steps++) {
      const closed = find(ui.root, 'button', 'dkb-mc-toggle').find(b => expanded(b) === 'false');
      if (!closed) break;
      if (steps === 0) {
        const visible = new Set(boxes(ui.root).map(b => label(b).props.title));
        assert.ok(visible.has(nodes[0].title));
        layout(ui.root, nodes.filter(node => visible.has(node.title)));
      }
      click(closed);
    }
    layout(ui.root, nodes);
  }
});

test('10 short nodes: labels select original objects, linked nodes show SVG, active follows props', t => {
  const nodes = treeOf(10);
  const ui = mount(load(t), nodes[0], nodes[4].link);
  layout(ui.root, nodes);
  for (const [i, node] of nodes.entries()) {
    const box = boxFor(ui.root, node), button = label(box);
    assert.ok(find(button, 'svg').length > 0, node.title);
    assert.equal(button.props['aria-current'] === 'true', i === 4);
    assert.equal(find(box, 'button', 'dkb-mc-toggle').length, node.children.length ? 1 : 0);
    click(button);
    assert.equal(ui.selected.length, i + 1);
    assert.equal(ui.selected[i], node);
  }
  ui.render({ active: nodes[8].link });
  assert.notEqual(label(boxFor(ui.root, nodes[4])).props['aria-current'], 'true');
  assert.equal(label(boxFor(ui.root, nodes[8])).props['aria-current'], 'true');
  layout(ui.root, nodes);
});

test('duplicate titles: a link selects and reveals only its own branch', t => {
  const a = { title: '同名文档', link: 'a.md' }, b = { title: '同名文档', link: 'b.md' };
  const left = { title: '甲', children: [a] }, right = { title: '乙', children: [b] };
  const root = { title: '目录', children: [left, right] };
  const ui = mount(load(t), root);
  assert.equal(find(label(boxFor(ui.root, root)), 'svg').length, 0);
  click(tool(ui.root, '收起分支'));
  layout(ui.root, [root, left, right]);
  ui.render({ active: b.link });
  assert.equal(expanded(toggle(boxFor(ui.root, left))), 'false');
  assert.equal(expanded(toggle(boxFor(ui.root, right))), 'true');
  assert.equal(label(boxFor(ui.root, b)).props['aria-current'], 'true');
  click(tool(ui.root, '展开全部'));
  layout(ui.root, [root, left, right, a, b]);
  const current = boxes(ui.root).map(label).filter(b => b.props['aria-current'] === 'true');
  click(one(current, 'current document'));
  assert.equal(ui.selected.length, 1);
  assert.equal(ui.selected[0], b);
});

test('a branch and the root fold independently of selection and other canvas instances', t => {
  const factory = load(t), nodes = treeOf(10);
  const [root, branch] = nodes;
  const ui = mount(factory, root), other = mount(factory, root);
  for (const node of [branch, root]) {
    const control = () => toggle(boxFor(ui.root, node));
    assert.equal(expanded(control()), 'true');
    click(control());
    assert.equal(expanded(control()), 'false');
    layout(ui.root, node === root ? [root] : nodes.filter(n => !branch.children.includes(n)));
    layout(other.render(), nodes);
    click(control());
    assert.equal(expanded(control()), 'true');
    layout(ui.root, nodes);
  }
  assert.deepEqual(ui.selected, []);
});

test('toolbar zooms and restores the fitted 550×540 view', t => {
  const nodes = treeOf(10), ui = mount(load(t), nodes[0]);
  const press = name => click(tool(ui.root, name));
  press('适应画布');
  const fit = view(ui.root);
  layout(ui.root, nodes, true);
  press('放大');
  const larger = view(ui.root);
  assert.ok(larger.k > fit.k);
  press('缩小');
  assert.ok(view(ui.root).k < larger.k);
  press('缩小');
  assert.ok(view(ui.root).k < fit.k);
  press('适应画布');
  assert.deepEqual(view(ui.root), fit);
  assert.deepEqual(ui.selected, []);
});

test('stage pans only during a background drag, and supports keyboard navigation', t => {
  const ui = mount(load(t), treeOf(10)[0]);
  const background = {
    closest: () => null, focus() {}, setPointerCapture() {}, releasePointerCapture() {},
  };
  function fire(handler, fields) {
    stage(ui.root).props[handler]({ currentTarget: background, target: background,
      preventDefault() {}, stopPropagation() {}, ...fields });
  }
  const pointer = (type, clientX, clientY, target = background) => fire(`onPointer${type}`, {
    clientX, clientY, pointerId: 7, button: 0, buttons: type === 'Up' ? 0 : 1, target,
  });
  const initial = view(ui.root);
  pointer('Down', 100, 100);
  pointer('Move', 136, 82);
  pointer('Up', 136, 82);
  const panned = view(ui.root);
  assert.ok(Math.abs(panned.x - initial.x - 36) < 0.01);
  assert.ok(Math.abs(panned.y - initial.y + 18) < 0.01);
  assert.equal(panned.k, initial.k);
  pointer('Move', 245, 152);
  pointer('Down', 100, 100, { closest: selector => selector.includes('button') ? {} : null });
  pointer('Move', 160, 120);
  pointer('Up', 160, 120);
  assert.deepEqual(view(ui.root), panned);
  const key = key => fire('onKeyDown', { key });
  key('+');
  const zoomed = view(ui.root);
  assert.ok(zoomed.k > panned.k);
  key('-');
  const reduced = view(ui.root);
  assert.ok(reduced.k < zoomed.k);
  key('ArrowRight');
  assert.notEqual(view(ui.root).x, reduced.x);
  key('ArrowDown');
  assert.notEqual(view(ui.root).y, reduced.y);
  key('1');
  assert.equal(view(ui.root).k, 1);
  key('0');
  const fit = view(ui.root);
  key('+');
  click(tool(ui.root, '适应画布'));
  assert.deepEqual(view(ui.root), fit);
  key('ArrowLeft');
  key('Home');
  assert.deepEqual(view(ui.root), initial);
  assert.deepEqual(ui.selected, []);
});

test('wheel zoom stays under the pointer and removes its stage listener on unmount', t => {
  let wheel, prevented = false;
  const viewport = {
    getBoundingClientRect: () => ({ left: 30, top: 45, width: 550, height: 540 }),
    addEventListener(type, fn, options) {
      assert.equal(type, 'wheel');
      assert.equal(options.passive, false);
      assert.equal(wheel, undefined);
      wheel = fn;
    },
    removeEventListener(type, fn) {
      assert.equal(type, 'wheel');
      assert.equal(fn, wheel);
      wheel = undefined;
    },
  };
  const ui = mount(load(t), treeOf(10)[0], undefined, viewport);
  const before = view(ui.root);
  wheel({ deltaY: -100, deltaMode: 0, clientX: 200, clientY: 300, preventDefault() { prevented = true; } });
  assert.ok(prevented);
  const after = view(ui.root);
  assert.ok(after.k > before.k);
  for (const [axis, anchor] of [['x', 170], ['y', 255]]) {
    assert.ok(Math.abs((anchor - before[axis]) / before.k - (anchor - after[axis]) / after.k) < 0.01);
  }
  ui.unmount();
  assert.equal(wheel, undefined);
});

test('ResizeObserver: keep the root visible and fit a deep tree at 320 and 1100 px', t => {
  let resize, observed;
  class ResizeObserver {
    constructor(callback) { resize = callback; }
    observe(el) { observed = el; }
    disconnect() { observed = null; }
  }
  const viewport = { clientWidth: 320, clientHeight: 540, ownerDocument: { defaultView: { ResizeObserver } } };
  const nodes = treeOf(18, 1, true), ui = mount(load(t), nodes[0], undefined, viewport);
  function visible(box) {
    const { x, y, k } = view(ui.root);
    const { left, top, width, height } = box.props.style;
    assert.ok(x + k * left >= 0 && x + k * (left + width) <= viewport.clientWidth);
    assert.ok(y + k * top >= 0 && y + k * (top + height) <= viewport.clientHeight);
  }
  assert.equal(observed, viewport);
  visible(boxFor(ui.root, nodes[0]));
  click(tool(ui.root, '展开全部'));
  let previousFit = 0;
  for (const width of [320, 1100]) {
    viewport.clientWidth = width;
    resize([{ target: viewport }]);
    visible(boxFor(ui.root, nodes[0]));
    click(tool(ui.root, '适应画布'));
    assert.equal(boxes(ui.root).length, nodes.length);
    boxes(ui.root).forEach(visible);
    assert.ok(view(ui.root).k > previousFit);
    previousFit = view(ui.root).k;
  }
  assert.equal(observed, viewport);
  ui.unmount();
  assert.equal(observed, null);
});

const node = (i, title, children = []) => ({
  id: `addba115-8168-4959-bc22-${String(i).padStart(12, '0')}`, title, children,
});
const byId = (root, n) => one(boxes(root).filter(b => b.props.key === n.id), n.id);
const editor = root => one(find(root, 'input'), 'inline editor').props;
const change = (ui, value) => editor(ui.root).onChange({ target: { value } });
function press(element, key, fields = {}) {
  const event = { key, prevented: false, stopped: false, ...fields,
    preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
  (element.props ?? element).onKeyDown(event);
  return event;
}

test('activeId wins over duplicate names and links, reveals only its own ancestors, also in read-only mode', t => {
  const first = node(4, '重名'), second = node(5, '重名');
  first.link = '相同.md'; second.link = first.link;
  const a = node(2, '甲', [first]), b = node(3, '乙', [second]);
  const ui = mount(load(t), node(1, '根', [a, b]), first.link);
  const current = () => one(boxes(ui.root).map(label).filter(el => el.props['aria-current'] === 'true'), 'selection');
  assert.equal(current(), label(byId(ui.root, first)));
  click(tool(ui.root, '收起分支'));
  ui.render({ activeId: second.id, onAction: () => assert.fail('read-only action') });
  assert.equal(expanded(toggle(byId(ui.root, a))), 'false');
  assert.equal(expanded(toggle(byId(ui.root, b))), 'true');
  assert.equal(current(), label(byId(ui.root, second)));
  click(tool(ui.root, '展开全部'));
  assert.equal(current(), label(byId(ui.root, second)));
  click(current());
  assert.equal(ui.selected[0], second);
  assert.equal(current().props.onDoubleClick, undefined);
  for (const key of ['Tab', 'Enter', 'Delete', 'F2']) assert.ok(!press(byId(ui.root, second), key).prevented);
  assert.equal(find(ui.root, 'input').length, 0);
  ui.render({ activeId: undefined, active: first.title });
  assert.equal(current(), label(byId(ui.root, first)));
});

test('inline autosave: stable UUID, controlled text and viewport across per-keystroke tree replacements', t => {
  const a = node(2, '同名'), b = node(3, '同名', [node(4, '子项')]);
  let tree = node(1, '根', [a, b]);
  const restored = [], calls = [];
  const ui = mount(load(t), tree, null, { querySelector: selector => ({ focus() { restored.push(selector); } }) });
  const onRename = (current, title) => {
    assert.equal(current, tree.children.at(-1));
    calls.push(title);
    tree = { ...tree, children: tree.children.with(-1, { ...current, title }) };
  };
  ui.render({ onRename, activeId: b.id });
  click(tool(ui.root, '放大'));
  const before = view(ui.root);
  const button = label(byId(ui.root, b));
  click(button);
  button.props.onClick({ detail: 2 });
  button.props.onDoubleClick();
  assert.deepEqual(ui.selected, [b]);
  assert.equal(editor(ui.root).value, b.title);
  assert.equal(editor(ui.root).autoFocus, true);
  assert.equal(editor(ui.root).maxLength, 256);
  assert.equal(editor(ui.root)['aria-current'], 'true');
  assert.equal(find(byId(ui.root, b), 'button', 'dkb-mc-label').length, 0);
  assert.ok(find(ui.root, 'button').every(el => !find(el, 'input').length));
  assert.equal(expanded(toggle(byId(ui.root, b))), 'true');
  const titles = ['新', '新主', '新主题', '  新主题与很长很长的一段文字📚  '];
  for (const [i, value] of titles.entries()) {
    change(ui, value);
    assert.deepEqual(calls, titles.slice(0, i + 1), 'rename must publish before blur');
    assert.equal(editor(ui.root).value, value);
    ui.render({ tree, onRename: (...args) => onRename(...args) });
    assert.equal(editor(ui.root).value, value);
    assert.equal(editor(ui.root), editor(byId(ui.root, b)));
    assert.deepEqual(view(ui.root), before);
    assert.deepEqual(restored, []);
  }
  const end = editor(ui.root);
  const event = press(end, 'Enter');
  assert.ok(event.prevented && event.stopped);
  end.onBlur({ target: { value: 'stale' } });
  assert.equal(label(byId(ui.root, b)).props.title, titles.at(-1));
  assert.deepEqual(calls, titles);
  assert.deepEqual(restored, [`[data-mc-id="${b.id}"]`]);
  assert.equal(a.title, '同名');
  assert.equal(b.title, '同名');
});

test('F2 editor: IME composition does not save pinyin, intercept confirmation or trigger map actions', t => {
  const calls = [], root = node(1, '根');
  let wheel;
  const ui = mount(load(t), root, null, {
    addEventListener(type, listener) { wheel = listener; }, removeEventListener() { wheel = null; },
  });
  ui.render({ onRename: (target, title) => calls.push([target, title]), onAction: () => assert.fail('action in editor') });
  assert.ok(press(byId(ui.root, root), 'F2').prevented);
  const before = view(ui.root);
  editor(ui.root).onCompositionStart();
  change(ui, 'zhong');
  assert.equal(editor(ui.root).value, 'zhong');
  assert.equal(press(editor(ui.root), 'Enter').prevented, false);
  assert.equal(press(editor(ui.root), 'Escape').prevented, false);
  assert.deepEqual(calls, []);
  editor(ui.root).onCompositionEnd({ target: { value: '中' } });
  change(ui, '中');
  assert.deepEqual(calls, [[root, '中']]);
  for (const fields of [{ isComposing: true }, { nativeEvent: { isComposing: true } }, { keyCode: 229 }]) {
    assert.equal(press(editor(ui.root), 'Enter', fields).prevented, false);
  }
  for (const key of ['ArrowLeft', 'Home', '1', '+', 'Delete', 'Tab', 'F2']) {
    const event = press(editor(ui.root), key);
    assert.ok(event.stopped && !event.prevented, key);
    press(byId(ui.root, root), key);
    press(stage(ui.root), key);
  }
  const stageProps = stage(ui.root).props;
  stageProps.onPointerDown({ button: 0, pointerId: 1, clientX: 1, clientY: 2,
    currentTarget: {}, preventDefault() { assert.fail('drag while editing'); } });
  stageProps.onPointerMove({ pointerId: 1, clientX: 20, clientY: 40 });
  wheel({ deltaY: -100, preventDefault() { assert.fail('zoom while editing'); } });
  assert.deepEqual(view(ui.root), before);
  editor(ui.root).onBlur({ target: { value: '中文' } });
  assert.deepEqual(calls, [[root, '中'], [root, '中文']]);
  assert.equal(find(ui.root, 'input').length, 0);
  ui.unmount();
});

test('reject invalid drafts, roll back live updates on Escape or empty blur, never submit twice', t => {
  const linked = { ...node(1, '原名'), link: '原名.md' }, calls = [];
  const ui = mount(load(t), linked);
  ui.render({ onRename: (target, title) => calls.push(title) });
  label(byId(ui.root, linked)).props.onDoubleClick();
  for (const text of ['', '  ', '测'.repeat(257), 'a\n', '\x00', 'a\u2028', '\uD800', '[[a]]', '[', 'a]', '  ```', '~~~']) {
    change(ui, text);
    assert.equal(editor(ui.root).value, text);
    assert.equal(editor(ui.root)['aria-invalid'], true);
  }
  assert.deepEqual(calls, []);
  change(ui, '改名');
  ui.render({ tree: { ...linked, title: '改名' } });
  assert.equal(editor(ui.root)['aria-invalid'], false);
  const input = editor(ui.root);
  assert.ok(press(input, 'Escape').prevented);
  input.onBlur({ target: { value: '改名' } });
  assert.deepEqual(calls, ['改名', '原名']);
  ui.render({ tree: linked });
  press(byId(ui.root, linked), 'F2');
  change(ui, '原');
  change(ui, ' ');
  editor(ui.root).onBlur();
  assert.deepEqual(calls, ['改名', '原名', '原', '原名']);
  assert.equal(find(ui.root, 'input').length, 0);
});

test('only node label shortcuts request actions, locked labels remain selectable but cannot be renamed', t => {
  const child = node(2, '子节点'), locked = { ...node(3, '已锁定'), locked: true };
  const root = node(1, '根', [child, locked]), actions = [];
  const ui = mount(load(t), root);
  ui.render({ onRename: () => assert.fail('rename locked'), onAction: (target, action) => actions.push([target, action]) });
  click(label(byId(ui.root, locked)));
  assert.equal(ui.selected[0], locked);
  assert.equal(label(byId(ui.root, locked)).props.onDoubleClick, undefined);
  press(byId(ui.root, locked), 'F2');
  assert.equal(find(ui.root, 'input').length, 0);
  for (const key of ['Tab', 'Enter', 'Delete']) {
    const event = press(byId(ui.root, child), key);
    assert.ok(event.prevented && event.stopped);
    press(byId(ui.root, child), key, { repeat: true });
    for (const field of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey', 'isComposing']) {
      assert.equal(press(byId(ui.root, child), key, { [field]: true }).prevented, false);
    }
    const target = { closest: selector => selector.includes('toggle') };
    assert.equal(press(byId(ui.root, root), key, { target }).prevented, false);
  }
  press(byId(ui.root, locked), 'Tab');
  assert.deepEqual(actions, [[child, 'child'], [child, 'sibling'], [child, 'delete'], [locked, 'child']]);
  assert.deepEqual(root.children, [child, locked]);
  assert.equal(boxes(ui.root).length, 3);
  ui.render({ onAction: undefined });
  assert.ok(!press(byId(ui.root, child), 'Tab').prevented);
});

test('insertion before an edited node keeps the draft, zoom and independent folds by UUID', t => {
  const a = node(2, '甲', [node(4, '甲一')]), b = node(3, '乙', [node(5, '乙一')]);
  const tree = node(1, '根', [a, b]);
  const ui = mount(load(t), tree);
  ui.render({ onRename() {}, activeId: b.id });
  click(toggle(byId(ui.root, a)));
  click(tool(ui.root, '放大'));
  press(byId(ui.root, b), 'F2');
  change(ui, '临时草稿');
  const before = view(ui.root);
  const inserted = node(6, '新主题');
  ui.render({ tree: { ...tree, children: [inserted, a, b] } });
  assert.deepEqual(view(ui.root), before);
  assert.equal(editor(byId(ui.root, b)).value, '临时草稿');
  assert.equal(expanded(toggle(byId(ui.root, a))), 'false');
  assert.equal(expanded(toggle(byId(ui.root, b))), 'true');
  editor(ui.root).onBlur();
  const newChild = node(7, '新子级');
  ui.render({ tree: { ...tree, children: [inserted, { ...a, children: [...a.children, newChild] }, b] }, activeId: newChild.id });
  assert.equal(view(ui.root).k, before.k);
  assert.equal(label(byId(ui.root, newChild)).props['aria-current'], 'true');
  assert.equal(expanded(toggle(byId(ui.root, a))), 'true');
  press(byId(ui.root, b), 'F2');
  ui.render({ tree: node(10, '另一张图') });
  assert.equal(find(ui.root, 'input').length, 0);
  assert.equal(boxes(ui.root).length, 1);
});

test('a growing title stays within a narrow viewport without changing zoom', t => {
  const child = node(2, '短'), tree = node(1, '根', [child]);
  const viewport = { clientWidth: 320, clientHeight: 400 };
  const ui = mount(load(t), tree, null, viewport);
  ui.render({ activeId: child.id, onRename() {} });
  click(tool(ui.root, '放大'));
  press(byId(ui.root, child), 'F2');
  const before = view(ui.root);
  const title = '这是我在窄侧栏里新增的较长标题';
  change(ui, title);
  ui.render({ tree: { ...tree, children: [{ ...child, title }] } });
  const { x, k } = view(ui.root), { left, width } = byId(ui.root, child).props.style;
  assert.equal(k, before.k);
  assert.ok(x + left * k >= 0 && x + (left + width) * k <= viewport.clientWidth, 'editor clipped');
  assert.equal(editor(ui.root).value, title);
});

test('removing a folded branch leaves the bulk control in sync with the remaining tree', t => {
  const a = node(2, '甲', [node(4, '甲一')]), b = node(3, '乙', [node(5, '乙一')]);
  const tree = node(1, '根', [a, b]);
  const ui = mount(load(t), tree);
  ui.render({ onRename() {}, activeId: b.id });
  click(toggle(byId(ui.root, a)));
  ui.render({ tree: { ...tree, children: [b] } });
  click(tool(ui.root, '收起分支'));
  assert.equal(expanded(toggle(byId(ui.root, b))), 'false');
});

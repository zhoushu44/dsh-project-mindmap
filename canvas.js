// 嵌入客户端时仅注入 React。链接的解析与打开由 onSelect 负责。
function makeMindCanvas(React) {
  const h = React.createElement;
  const colors = ['#5386ef', '#21ad99', '#9974e6', '#ec9244', '#de648c', '#239ec9'];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const css = `
.dkb-mc {
  --mc-bg:var(--dsw-alias-bg-base,#fff);
  --mc-text:var(--dsw-alias-label-primary,#192133);
  --mc-line:color-mix(in srgb,var(--mc-text) 13%,var(--mc-bg));
  position:relative;isolation:isolate;overflow:clip;width:100%;height:100%;min-width:0;min-height:0;
  background:var(--mc-bg);color:var(--mc-text);font:inherit;user-select:none;
}
.dkb-mc * {box-sizing:border-box}
.dkb-mc .dkb-mc-stage {
  position:absolute;inset:0;overflow:clip;touch-action:none;overscroll-behavior:contain;
  background-image:radial-gradient(circle,color-mix(in srgb,var(--mc-text) 13%,transparent) .8px,transparent 1px);
  cursor:grab;outline-offset:-3px;
}
.dkb-mc .dkb-mc-stage:focus-visible,.dkb-mc button:focus-visible {outline:2px solid #7089fc}
.dkb-mc .dkb-mc-plane {position:absolute;left:0;top:0;transform-origin:0 0}
.dkb-mc .dkb-mc-edges {position:absolute;inset:0;pointer-events:none;overflow:visible;fill:none;stroke-linecap:round}
.dkb-mc .dkb-mc-node {position:absolute;display:flex;align-items:center}
.dkb-mc button {
  appearance:none;display:inline-flex;justify-content:center;align-items:center;gap:5px;border:0;
  margin:0;padding:0;min-width:0;min-height:0;background:none;font:inherit;color:inherit;cursor:pointer;
  text-align:center;letter-spacing:normal;outline-offset:2px;white-space:nowrap;
}
.dkb-mc button svg {display:block;flex:none;pointer-events:none}
.dkb-mc .dkb-mc-label {
  width:100%;height:100%;padding:0 11px;font-size:14px;line-height:20px;font-weight:500;white-space:normal;
  border-radius:9px;background:var(--mc-bg);border:1px solid color-mix(in srgb,var(--mc-ink) 26%,var(--mc-bg));
  box-shadow:0 2px 5px #182b4a08;transition:box-shadow .14s,border-color .14s;
}
.dkb-mc .dkb-mc-title {
  display:-webkit-box;-webkit-box-orient:vertical;min-width:0;
  overflow:hidden;overflow-wrap:anywhere;word-break:break-all;
}
.dkb-mc input.dkb-mc-editor {
  appearance:none;min-width:0;margin:0;padding:0 6px;font-family:inherit;text-align:center;
  color:var(--mc-text);cursor:text;user-select:text;outline:2px solid var(--mc-ink);
}
.dkb-mc input.dkb-mc-editor[aria-invalid=true] {outline-color:#db4859}
.dkb-mc .dkb-mc-label svg {color:color-mix(in srgb,var(--mc-ink) 82%,var(--mc-text))}
.dkb-mc .dkb-mc-branch .dkb-mc-label {
  border-radius:11px;font-weight:600;background:color-mix(in srgb,var(--mc-ink) 12%,var(--mc-bg));
  border-color:color-mix(in srgb,var(--mc-ink) 40%,var(--mc-bg));
}
.dkb-mc .dkb-mc-root .dkb-mc-label {
  color:white;background:linear-gradient(125deg,#516cee,#6554d8);border-color:#fff2;
  border-radius:14px;font-size:16px;line-height:23px;font-weight:650;box-shadow:0 5px 14px #4e5ad938;
}
.dkb-mc .dkb-mc-root .dkb-mc-label svg {color:inherit}
.dkb-mc .dkb-mc-node .dkb-mc-label:is(:hover,[aria-current=true]) {
  border-color:var(--mc-ink);box-shadow:0 0 0 3px color-mix(in srgb,var(--mc-ink) 18%,transparent);
}
.dkb-mc .dkb-mc-label[aria-current=true] {outline:2px solid var(--mc-ink)}
.dkb-mc .dkb-mc-node:focus-within {z-index:1}
.dkb-mc .dkb-mc-toggle {
  position:absolute;right:-16px;top:50%;transform:translateY(-50%);width:21px;height:21px;
  color:color-mix(in srgb,var(--mc-ink) 72%,var(--mc-text));background:var(--mc-bg);border-radius:50%;
  border:1px solid color-mix(in srgb,var(--mc-ink) 56%,var(--mc-bg));box-shadow:0 1px 3px #182b4a12;
}
.dkb-mc .dkb-mc-toggle::after {content:'';position:absolute;inset:-3px}
.dkb-mc .dkb-mc-left .dkb-mc-toggle {right:auto;left:-16px}
.dkb-mc .dkb-mc-toggle[aria-expanded=false] {background:color-mix(in srgb,var(--mc-ink) 17%,var(--mc-bg))}
.dkb-mc .dkb-mc-toggle:hover {background:var(--mc-ink);color:white}
.dkb-mc .dkb-mc-tools {
  position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;align-items:center;
  width:max-content;max-width:calc(100% - 12px);
  padding:4px;gap:1px;border:1px solid var(--mc-line);border-radius:12px;background:var(--mc-bg);
  box-shadow:0 3px 14px #172a4a12,0 1px 3px #172a4a08;
}
.dkb-mc .dkb-mc-tools button {
  height:30px;min-width:30px;padding:0 6px;font:inherit;font-size:12px;line-height:1;font-weight:500;border-radius:7px;
}
.dkb-mc .dkb-mc-tools .dkb-mc-percent {min-width:48px;font-variant-numeric:tabular-nums}
.dkb-mc .dkb-mc-tools button:hover:not(:disabled) {background:color-mix(in srgb,var(--mc-text) 7%,var(--mc-bg))}
.dkb-mc .dkb-mc-tools button:disabled {opacity:.4;cursor:default}
.dkb-mc .dkb-mc-sep {height:16px;width:1px;margin:0 4px;background:var(--mc-line)}
`;

  function icon(path, size = 16) {
    return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': true, focusable: false }, h('path', { d: path }));
  }
  const plus = 'M5 12h14M12 5v14';
  const minus = 'M5 12h14';
  const linkIcon = 'M9 15l6-6m-4-3 2-2a5 5 0 0 1 7 7l-2 2m-5 5-2 2a5 5 0 0 1-7-7l2-2';

  // 可编辑导图按 UUID 跟踪节点；旧的只读树没有编号，仍用先序位置区分重名节点。
  function describe(tree, editable) {
    const items = [];
    function visit(node, parent, depth, ink) {
      const item = { id: node.id || items.length, node, parent, depth, ink, title: String(node.title || '未命名') };
      items.push(item);
      const children = Array.isArray(node.children) ? node.children.filter(Boolean) : [];
      item.children = children.map((child, i) =>
        visit(child, item, depth + 1, depth ? ink : colors[i % colors.length]));
      return item;
    }
    const root = visit(tree || { title: '暂无导图' }, null, 0, '#6278ef');
    const branches = items.filter(item => item.children.length);
    const key = editable && tree.id ? `edit:${tree.id}` :
      JSON.stringify(items.map(item => [item.id, item.title, item.node.link, item.children.length]));
    return { root, items, branches, key };
  }

  // 中英文混排的宽度预估不依赖 DOM；长标题限制两行，完整文本保留在 title 中。
  function dimensions(item, compact) {
    const level = Math.min(item.depth, 2);
    const max = (compact ? [134, 124, 124] : [186, 168, 178])[level];
    const min = (compact ? [88, 70, 60] : [108, 86, 70])[level];
    let width = 28 + (item.node.link ? 19 : 0);
    for (const ch of item.title) {
      const units = /[\x00-\x7f]/.test(ch) ? (/[MWmw@%]/.test(ch) ? .95 : .62) : 1;
      width += units * (level ? 14 : 16);
      if (width > max) break;
    }
    return { w: clamp(Math.ceil(width), min, max), lines: width > max ? 2 : 1,
      h: [50, 41, 35][level] + (width > max ? (level ? 20 : 23) : 0) };
  }

  // 先自底向上算分支占高，再自顶向下排布；兄弟子树各自占用不相交的垂直区间。
  function arrange(model, size, folded, left) {
    const compact = size.w < 460;
    const rows = [];
    const byId = new Map();
    function span(children, gap) {
      return children.reduce((height, child, i) => height + child.span + (i ? gap : 0), 0);
    }
    function measure(item) {
      const row = { ...dimensions(item, compact), item, open: !folded.has(item.id) };
      rows.push(row);
      byId.set(item.id, row);
      row.children = row.open ? item.children.map(measure) : [];
      row.gap = item.depth ? 12 : 18;
      row.span = Math.max(row.h, span(row.children, row.gap));
      return row;
    }
    const root = measure(model.root);
    // null 表示试排双向图；手动折叠时复用初始分边，避免分支左右跳动。
    if (!left) {
      left = new Set();
      let balance = 0;
      for (const child of root.children) {
        if (balance > 0) left.add(child.item.id);
        balance += (balance > 0 ? -1 : 1) * (child.span + root.gap);
      }
    }
    function place(parent, children, side) {
      const gap = parent.item.depth ? (compact ? 34 : 44) : (compact ? 40 : 54);
      let y = parent.y + (parent.h - span(children, parent.gap)) / 2;
      for (const row of children) {
        row.side = side;
        row.x = side === 1 ? parent.x + parent.w + gap : parent.x - gap - row.w;
        row.y = y + (row.span - row.h) / 2;
        place(row, row.children, side);
        y += row.span + parent.gap;
      }
    }
    Object.assign(root, { x: 0, y: 0, side: 1 });
    for (const side of [1, -1]) {
      place(root, root.children.filter(row => left.has(row.item.id) === (side < 0)), side);
    }
    const minX = Math.min(...rows.map(r => r.x - (r.side < 0 && !r.open ? 17 : 0)));
    const minY = Math.min(...rows.map(r => r.y));
    for (const row of rows) { row.x -= minX; row.y -= minY; }
    const w = Math.max(...rows.map(r => r.x + r.w + (r.side > 0 && !r.open ? 17 : 0)));
    const height = Math.max(...rows.map(r => r.y + r.h));
    const fit = Math.min(Math.max(size.w - 36, 1) / w, Math.max(size.h - 84, 1) / height);
    return { rows, byId, folded, left, w, h: height, fit };
  }

  function initial(model, size) {
    // 窄栏优先单向；大图按层收起，不把几百个节点一起缩成不可读的小字。
    for (const limit of [Infinity, 3, 2, 1]) {
      if (limit !== Infinity && !model.branches.some(item => item.depth === limit)) continue;
      const folded = new Set(model.branches.filter(item => item.depth >= limit).map(item => item.id));
      let map = arrange(model, size, folded, new Set());
      if (model.root.children.length >= 3) {
        const both = arrange(model, size, folded, null);
        if (both.w * .82 <= size.w - 32 && both.fit >= Math.min(1, map.fit * .98)) map = both;
      }
      if (map.fit >= .8 || limit === 1 || !model.branches.some(item => item.depth > 0)) return map;
    }
  }

  function center(map, size, fit) {
    const k = fit ? Math.min(1.5, map.fit) : clamp(map.fit, .82, 1.16);
    const view = { k, x: (size.w - map.w * k) / 2, y: (size.h - 52 - map.h * k) / 2 };
    // 深链全部展开后保留根节点作为阅读起点，而非落在数十层之外。
    return view.x < 0 ? reveal(view, map.rows[0], size) : view;
  }

  function reveal(view, row, size, withChildren) {
    let x1 = row.x - 20, x2 = row.x + row.w + 20;
    if (withChildren && row.children.length) {
      const min = Math.min(x1, ...row.children.map(r => r.x - 18));
      const max = Math.max(x2, ...row.children.map(r => r.x + r.w + 18));
      if ((max - min) * view.k <= size.w - 12) { x1 = min; x2 = max; }
    }
    function shift(offset, start, end, length) {
      const a = length - 6 - end * view.k, b = 6 - start * view.k;
      return a < b ? (a + b) / 2 : clamp(offset, b, a);
    }
    return { k: view.k, x: shift(view.x, x1, x2, size.w),
      y: shift(view.y, row.y - 10, row.y + row.h + 10, size.h - 54) };
  }

  function edges(parent) {
    const paths = [];
    for (const side of [1, -1]) {
      const children = parent.children.filter(child => child.side === side);
      if (!children.length) continue;
      const first = children[0];
      const a = side > 0 ? parent.x + parent.w - 1 : parent.x + 1;
      const b = side > 0 ? first.x + 1 : first.x + first.w - 1;
      const mid = (a + b) / 2, y = parent.y + parent.h / 2;
      // 同侧分支过多时改用共用主干和圆角分叉，不在根部堆叠数十条曲线。
      const bundle = children.length > 8;
      let top = y, bottom = y;
      for (const row of children) {
        const end = row.y + row.h / 2;
        let d = `M${a} ${y} C${mid} ${y} ${mid} ${end} ${b} ${end}`;
        if (bundle) {
          const turn = end - clamp(end - y, -9, 9);
          top = Math.min(top, turn);
          bottom = Math.max(bottom, turn);
          d = `M${mid} ${turn} Q${mid} ${end} ${mid + 9 * side} ${end} H${b}`;
        }
        paths.push(h('path', { key: row.item.id, d, stroke: row.item.ink,
          strokeWidth: parent.item.depth ? 1.8 : 2.6, opacity: parent.item.depth ? .65 : .88 }));
      }
      if (bundle) paths.unshift(h('path', { key: `stem-${parent.item.id}-${side}`,
        d: `M${a} ${y} H${mid} M${mid} ${top} V${bottom}`, stroke: parent.item.ink, strokeWidth: 2, opacity: .55 }));
    }
    return paths;
  }

  // 与节点写回的标题约束一致。空白草稿只留在输入框里，不改动已保存的树。
  function validTitle(value, node) {
    return value.length <= 256 && !!value.trim() && value.isWellFormed() &&
      !/[\x00-\x1f\x7f\u2028\u2029]|\[\[|\]\]|^\s*(?:`{3}|~{3})/.test(value) &&
      !(node.link && /[\[\]]/.test(value));
  }
  function composing(event) {
    return event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229 || event.nativeEvent?.keyCode === 229;
  }

  function MindCanvas({ tree, onSelect, active, activeId, onRename, onAction }) {
    const stage = React.useRef(null);
    const drag = React.useRef(null);
    const session = React.useRef(null);
    const restoreFocus = React.useRef(null);
    const [edit, setEdit] = React.useState(null);
    const [dragging, setDragging] = React.useState(false);
    const [size, setSize] = React.useState({ w: 550, h: 540 });
    const [manual, setManual] = React.useState(null);
    const [position, setPosition] = React.useState(null);
    const [focusId, setFocusId] = React.useState(null);
    const editable = !!tree && typeof onRename === 'function';
    const model = React.useMemo(() => describe(tree, editable), [tree, editable]);
    // 同一导图的编辑不重做自动分边、折叠和初始缩放，但每次都用最新节点排版。
    const preset = React.useMemo(() => {
      const { folded, left } = initial(model, size);
      return { folded, left };
    }, [model.key, size]);
    const stored = manual && manual.key === model.key ? manual.folded : preset.folded;
    // 删除分支（或其最后一个子项）后，旧的折叠记录不应影响剩余节点和工具栏。
    const folded = React.useMemo(() => stored.size ?
      new Set(model.branches.map(item => item.id).filter(id => stored.has(id))) : stored, [stored, model]);
    const map = React.useMemo(() => arrange(model, size, folded, preset.left), [model, size, preset, folded]);
    const selected = activeId ? model.items.find(item => item.node.id === activeId) :
      active && (model.items.find(item => item.node.link === active) ||
      model.items.find(item => item.title === active));
    const tabId = map.byId.has(focusId) ? focusId : model.root.id;
    const home = React.useMemo(() => center(map, size), [model.key, size, stored]);
    const current = pos => pos && pos.key === model.key && pos.size === size ? pos : home;
    const view = current(position);
    const minZoom = Math.min(.24, map.fit);
    const maxZoom = 3;

    React.useLayoutEffect(() => {
      const el = stage.current;
      if (!el) return;
      const win = el.ownerDocument?.defaultView;
      function measure() {
        const w = el.clientWidth, height = el.clientHeight;
        if (w && height) setSize(old => old.w === w && old.h === height ? old : { w, h: height });
      }
      measure();
      if (win?.ResizeObserver) {
        const observer = new win.ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
      }
      win?.addEventListener('resize', measure);
      return () => win?.removeEventListener('resize', measure);
    }, []);

    function move(change, target = map) {
      setPosition(previous => {
        const next = change(current(previous));
        return { key: model.key, size, k: next.k,
          x: clamp(next.x, 24 - target.w * next.k, size.w - 24),
          y: clamp(next.y, 20 - target.h * next.k, size.h - 72) };
      });
    }
    function zoom(factor, anchor, x = size.w / 2, y = (size.h - 52) / 2) {
      move(old => {
        const k = clamp(factor ? old.k * factor : 1, minZoom, maxZoom);
        const next = { k, x: x - (x - old.x) * k / old.k, y: y - (y - old.y) * k / old.k };
        return anchor ? reveal(next, anchor, size) : next;
      });
    }
    const fit = () => move(() => center(map, size, true));

    // 原生非被动监听只绑定到本画布，避免滚轮同时滚动宿主页面。
    React.useLayoutEffect(() => {
      const el = stage.current;
      if (!el?.addEventListener) return;
      function wheel(event) {
        if (session.current || !event.deltaY) return;
        event.preventDefault();
        const rect = el.getBoundingClientRect();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.h : 1;
        zoom(Math.exp(clamp(-event.deltaY * unit * .002, -.5, .5)), null,
          event.clientX - rect.left, event.clientY - rect.top);
      }
      el.addEventListener('wheel', wheel, { passive: false });
      return () => el.removeEventListener('wheel', wheel);
    }, [map, size]);

    function toggle(row) {
      const next = new Set(folded);
      if (!next.delete(row.item.id)) next.add(row.item.id);
      const target = arrange(model, size, next, preset.left);
      const anchor = target.byId.get(row.item.id);
      setManual({ key: model.key, folded: next });
      // 保持被操作的节点停在原位；展开时尽可能将其直接子节点带入视野。
      move(old => reveal({ k: old.k, x: old.x + (row.x - anchor.x) * old.k,
        y: old.y + (row.y - anchor.y) * old.k }, anchor, size, true), target);
    }

    // 正在编辑的节点优先。标题增长时只在必要时平移，绝不重新缩放整张导图。
    const tracked = (edit?.key === model.key && map.byId.get(edit.id)?.item) || selected;
    React.useLayoutEffect(() => {
      if (!tracked) return;
      let target = map;
      if (!map.byId.has(tracked.id)) {
        const next = new Set(folded);
        for (let p = tracked.parent; p; p = p.parent) next.delete(p.id);
        target = arrange(model, size, next, preset.left);
        setManual({ key: model.key, folded: next });
      }
      const next = reveal(view, target.byId.get(tracked.id), size);
      if (target !== map || next.x !== view.x || next.y !== view.y) move(() => next, target);
    }, [model.key, tracked?.id, editable && tracked?.title, size]);

    function pointerDown(event) {
      if (edit || event.button !== 0 || event.isPrimary === false || event.target?.closest?.('button,input')) return;
      event.preventDefault();
      event.currentTarget.focus?.({ preventScroll: true });
      event.currentTarget.setPointerCapture?.(event.pointerId);
      drag.current = { id: event.pointerId, dx: event.clientX - view.x, dy: event.clientY - view.y };
      setDragging(true);
    }
    function pointerMove(event) {
      const start = drag.current;
      if (!start || start.id !== event.pointerId) return;
      const x = event.clientX - start.dx, y = event.clientY - start.dy;
      move(old => ({ x, y, k: old.k }));
    }
    function pointerUp(event) {
      if (drag.current && drag.current.id === event.pointerId) {
        drag.current = null;
        setDragging(false);
      }
    }

    function shortcuts(event) {
      if (edit || composing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      const { key } = event;
      const anchor = event.target === event.currentTarget ? null : map.byId.get(tabId);
      if (key === '+' || key === '=') zoom(1.2, anchor);
      else if (key === '-') zoom(1 / 1.2, anchor);
      else if (key === '0') fit();
      else if (key === '1') zoom(0, anchor);
      else if (key === 'Home') move(() => center(map, size));
      else if (key === 'End') focus(map.rows.at(-1));
      else if (key.startsWith('Arrow')) {
        const dx = key === 'ArrowLeft' ? 48 : key === 'ArrowRight' ? -48 : 0;
        const dy = key === 'ArrowUp' ? 48 : key === 'ArrowDown' ? -48 : 0;
        move(old => ({ k: old.k, x: old.x + dx, y: old.y + dy }));
      } else return;
      event.preventDefault();
      event.stopPropagation();
    }
    function focus(row) {
      if (row) stage.current?.querySelector?.(`[data-mc-id="${row.item.id}"]`)?.focus({ preventScroll: true });
    }

    // 输入框只在进入编辑时挂载一次；保存回传的新树不会覆盖草稿或重新选中文字。
    function begin(item) {
      if (!editable || item.node.locked || session.current) return;
      drag.current = null;
      setDragging(false);
      session.current = { id: item.id, original: item.title, sent: item.title, composing: false };
      setEdit({ key: model.key, id: item.id, value: item.title });
    }
    React.useLayoutEffect(() => {
      if (edit) {
        const row = map.byId.get(edit.id);
        if (!editable || edit.key !== model.key || !row || row.item.node.locked) {
          session.current = null;
          setEdit(null);
        }
      } else if (restoreFocus.current != null) {
        const id = restoreFocus.current;
        restoreFocus.current = null;
        focus(map.byId.get(id));
      }
    }, [editable, model.key, map, edit]);

    function editor(item) {
      const live = () => session.current?.id === item.id ? session.current : null;
      const valueOf = event => event?.target?.value ?? event?.currentTarget?.value ?? edit.value;
      function publish(draft, value) {
        if (value === draft.sent || !validTitle(value, item.node)) return;
        draft.sent = value;
        onRename(item.node, value);
      }
      function change(event, end = false) {
        const draft = live();
        if (!draft) return;
        if (end) draft.composing = false;
        const value = valueOf(event);
        setEdit({ ...edit, value });
        if (!draft.composing && (end || !composing(event))) publish(draft, value);
      }
      function finish(event, keyboard = false) {
        const draft = live();
        if (!draft) return;
        session.current = null; // 回车或取消引起的 blur 不应再次提交。
        if (keyboard) restoreFocus.current = item.id;
        setEdit(null);
        const value = draft.composing ? draft.sent : valueOf(event);
        // 中间值已经实时上报，取消或清空后退出时需要显式恢复原名。
        publish(draft, event?.key === 'Escape' || !validTitle(value, item.node) ? draft.original : value);
      }
      const invalid = !validTitle(edit.value, item.node);
      return h('input', { className: 'dkb-mc-label dkb-mc-editor', type: 'text', autoFocus: true,
        'aria-label': '编辑节点标题', 'aria-current': selected === item ? 'true' : undefined,
        'aria-invalid': invalid, title: invalid ? '请输入有效的非空标题，不能包含双链或代码围栏。' : '回车确认，Esc 取消',
        value: edit.value, maxLength: 256, onFocus: event => event.currentTarget.select(),
        onPointerDown: event => event.stopPropagation(),
        onCompositionStart: () => { const draft = live(); if (draft) draft.composing = true; },
        onCompositionEnd: event => change(event, true), onChange: change, onBlur: finish,
        onKeyDown: event => {
          event.stopPropagation();
          if (live()?.composing || composing(event) || (event.key !== 'Enter' && event.key !== 'Escape')) return;
          event.preventDefault();
          finish(event, true);
        } });
    }

    function nodeKeys(event, row, index) {
      if (edit || composing(event) || event.ctrlKey || event.altKey || event.metaKey) return;
      const { key } = event;
      const labelKey = editable && !event.shiftKey && !event.target?.closest?.('.dkb-mc-toggle,input');
      const action = key === 'Tab' ? 'child' : key === 'Enter' ? 'sibling' : key === 'Delete' ? 'delete' : null;
      if (labelKey && key === 'F2') {
        if (!event.repeat && !row.item.node.locked) {
          if (selected !== row.item) onSelect?.(row.item.node);
          begin(row.item);
        }
      } else if (labelKey && onAction && action) {
        if (!event.repeat) onAction(row.item.node, action);
      } else if (key === 'ArrowUp') focus(map.rows[index - 1]);
      else if (key === 'ArrowDown') focus(map.rows[index + 1]);
      else if (key === 'ArrowLeft') {
        if (row.children.length) toggle(row);
        else if (row.item.parent) focus(map.byId.get(row.item.parent.id));
      } else if (key === 'ArrowRight') {
        if (!row.open) toggle(row);
        else focus(row.children[0]);
      } else if (key === 'Home') focus(map.rows[0]);
      else if (key === 'End') focus(map.rows.at(-1));
      else return;
      event.preventDefault();
      event.stopPropagation();
    }

    // 拖动和缩放仅更新平面变换，不重建节点和连线。
    const contents = React.useMemo(() => {
      const curves = h('svg', { key: 'edges', className: 'dkb-mc-edges', width: map.w, height: map.h,
        'aria-hidden': true }, map.rows.flatMap(edges));
      const cards = map.rows.map((row, index) => {
        const { item } = row;
        const tabIndex = tabId === item.id ? 0 : -1;
        const name = item.title + (item.node.link ? '，有关联文档' : '');
        const action = `${row.open ? '收起' : '展开'}「${item.title}」的 ${item.children.length} 个子节点`;
        const variant = !item.depth ? ' dkb-mc-root' : item.depth === 1 ? ' dkb-mc-branch' : '';
        return h('div', { key: item.id, className: 'dkb-mc-node' + variant + (row.side < 0 ? ' dkb-mc-left' : ''),
          style: { left: row.x, top: row.y, width: row.w, height: row.h, '--mc-ink': item.ink },
          onKeyDown: event => nodeKeys(event, row, index),
          onFocus: event => {
            setFocusId(item.id);
            if (event.target.matches?.(':focus-visible')) move(old => reveal(old, row, size));
          } },
        editable && !item.node.locked && edit?.id === item.id && edit.key === model.key ? editor(item) :
        h('button', { className: 'dkb-mc-label', type: 'button', tabIndex, 'data-mc-id': item.id,
          title: item.title, 'aria-label': name, 'aria-current': selected === item ? 'true' : undefined,
          disabled: !tree, onClick: event => { if (!editable || event?.detail !== 2) onSelect?.(item.node); },
          onDoubleClick: editable && !item.node.locked ? () => begin(item) : undefined },
        h('span', { className: 'dkb-mc-title', style: { WebkitLineClamp: row.lines } }, item.title),
        item.node.link ? icon(linkIcon, 14) : null),
        item.children.length ? h('button', { className: 'dkb-mc-toggle', type: 'button', tabIndex,
          title: action, 'aria-label': action, 'aria-expanded': row.open, onClick: () => toggle(row) },
        icon(row.open ? minus : plus, 14)) : null);
      });
      return [curves, ...cards];
    }, [map, size, tree, selected, tabId, onSelect, edit, onRename, onAction]);

    function tool(label, hint, click, body, disabled, className) {
      return h('button', { type: 'button', title: hint, 'aria-label': label, onClick: click, disabled, className }, body);
    }
    const action = folded.size ? '展开全部' : '收起分支';
    const bulk = () => {
      const next = new Set(folded.size ? [] : model.branches.filter(item => item.depth).map(item => item.id));
      setManual({ key: model.key, folded: next });
      setPosition(null);
    };
    const dots = clamp(18 * view.k, 12, 28);
    return h('div', { className: 'dkb-mc' }, h('style', null, css),
      h('div', { className: 'dkb-mc-stage', ref: stage, tabIndex: 0, role: 'group',
        'aria-label': '思维导图。拖动或方向键平移，滚轮缩放。聚焦节点后用上下键切换，左右键收起或展开，' +
          (editable ? '空格选择，双击或 F2 改名。' + (onAction ? 'Tab 新建子节点，回车新建同级节点，Delete 请求删除。' : '') : '回车选择。'),
        style: { cursor: dragging ? 'grabbing' : 'grab', backgroundSize: `${dots}px ${dots}px`,
          backgroundPosition: `${view.x}px ${view.y}px` }, onPointerDown: pointerDown, onPointerMove: pointerMove,
        onPointerUp: pointerUp, onPointerCancel: pointerUp, onLostPointerCapture: pointerUp, onKeyDown: shortcuts },
      h('div', { className: 'dkb-mc-plane', style: { width: map.w, height: map.h,
        transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` } }, contents)),
      h('div', { className: 'dkb-mc-tools', role: 'group', 'aria-label': '画布工具' },
        tool('缩小', '缩小 (−)', () => zoom(1 / 1.2), icon(minus), view.k <= minZoom),
        tool('恢复原始大小', '恢复 100% (1)', () => zoom(0), `${Math.round(view.k * 100)}%`, false, 'dkb-mc-percent'),
        tool('放大', '放大 (+)', () => zoom(1.2), icon(plus), view.k >= maxZoom),
        h('span', { className: 'dkb-mc-sep', 'aria-hidden': true }),
        tool('适应画布', '适应画布 (0)', fit,
          h(React.Fragment, null, icon('M8 4H4v4m12-4h4v4m0 8v4h-4M4 16v4h4M9 9h6v6H9z'), '适应')),
        model.branches.length > 1 ? tool(action, `${action} · 已显示 ${map.rows.length}/${model.items.length} 个节点`, bulk,
          h(React.Fragment, null, icon(folded.size ? 'M6 9l6-6 6 6M6 15l6 6 6-6' : 'M6 3l6 6 6-6M6 21l6-6 6 6', 14), action)) : null));
  }
  return MindCanvas;
}

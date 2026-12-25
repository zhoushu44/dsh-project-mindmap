window.__ModuleLoader__.load({
  id: 'dsh-project-mindmap',
  factory(require) {
    'use strict';
    const React = require('react');
    const { createElement: h, useState, useEffect, useRef, useCallback } = React;
    const id = 'dsh-project-mindmap';
    const kind = 'project-mindmap';
    const title = () => '思维导图';
    const last = path => path?.split(/[\\/]/).filter(Boolean).at(-1) || path;
    const stem = file => last(file)?.replace(/\.(?:md|markdown|txt)$/i, '');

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

    // One queue per open note. Each immutable draft replaces the entire previous one.
function createAutosave({ revision, save, onState, delay = 800 }) {
  let status = 'idle', error, backup;
  let draft = null, timer = null, flushing = null, disposed = false;

  function getState() {
    const state = { status, dirty: status !== 'idle' && status !== 'saved', revision };
    if (error) state.error = error;
    if (backup !== undefined) state.backup = backup;
    return state;
  }

  function report(next, message) {
    status = next;
    error = message;
    // An observer failure must not turn a committed write into a retry.
    try { onState?.(getState()); }
    catch (e) { console.error('自动保存状态回调失败', e); }
  }

  function cancelTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function change(value) {
    if (disposed) return;
    draft = value;
    if (status === 'conflict' || flushing) return;
    cancelTimer();
    timer = setTimeout(() => {
      timer = null;
      if (status !== 'saving') void drain();
    }, delay);
    if (status !== 'saving') report('pending');
  }

  function settle(ok) {
    flushing?.resolve(ok);
    flushing = null;
  }

  async function drain() {
    // Only a normal edit can restart the debounce timer. A flush skips it until clean.
    while (draft && timer === null) {
      const value = draft;
      draft = null;
      report('saving');
      if (disposed) return;
      try {
        const result = await save(value, revision);
        if (disposed) return;
        if (result?.revision == null) throw new Error('保存未返回文件版本。');
        revision = result.revision;
        backup = result.backup ?? null;
      } catch (e) {
        if (disposed) return;
        cancelTimer();
        draft ??= value; // Never replace a newer edit with the failed request.
        settle(false);
        if (e?.code === 'CONFLICT') report('conflict', e.message || '文件版本冲突，请重新读取。');
        else report('error', e?.message || '保存失败，请重试。');
        return;
      }
    }
    settle(true);
    report(draft ? 'pending' : 'saved');
  }

  function flush() {
    if (disposed || status === 'conflict') return Promise.resolve(false);
    if (flushing) return flushing.promise;
    if (!draft && status !== 'saving') return Promise.resolve(true);
    cancelTimer();
    const task = Promise.withResolvers();
    flushing = task;
    if (status !== 'saving') void drain();
    return task.promise;
  }

  function dispose() {
    disposed = true;
    cancelTimer();
    draft = null;
    settle(false);
  }

  return { change, flush, retry: flush, dispose, getState };
}

    // 在 panel.js 的 factory 中使用。只按编号定位，不按标题或链接猜测。
function findNode(tree, id) {
  if (typeof id !== 'string' || !id) return null;
  const seen = new Set();
  function visit(node) {
    if (!node || seen.has(node)) return null;
    if (node.id === id) return node;
    seen.add(node);
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        const hit = visit(child);
        if (hit) return hit;
      }
    }
    return null;
  }
  return visit(tree);
}

function changeNode(tree, id, action, value) {
  const uuid = /^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[\da-f]{32})$/i;
  const uuid4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
  const ids = new Set();
  let target;

  function checkId(key, fresh = false) {
    if (typeof key !== 'string' || !(fresh ? uuid4 : uuid).test(key)) {
      throw new Error(fresh ? '新节点编号必须是 UUID v4。' : '节点编号无效。');
    }
    if (ids.has(key.toLowerCase())) throw new Error('节点编号重复。');
  }

  // 与写回时的限制一致，避免把显示文字误写成双链或 Markdown 围栏。
  function checkTitle(text, link) {
    if (typeof text !== 'string' || text.length > 256 || !text.trim()) {
      throw new Error('节点标题须为 1 到 256 个字符，不能全是空白。');
    }
    if (!text.isWellFormed() || /[\x00-\x1f\x7f\u2028\u2029]/.test(text)) {
      throw new Error('节点标题不能包含换行、控制字符或无效字符。');
    }
    if (link && /[\[\]]/.test(text)) throw new Error('关联节点标题不能包含 [ 或 ]。');
    if (/\[\[|\]\]/.test(text)) throw new Error('节点标题不能包含 [[ 或 ]]。');
    if (/^\s*(?:`{3}|~{3})/.test(text)) throw new Error('节点标题不能以 ``` 或 ~~~ 开头。');
  }

  // 找到目标后仍要检查整棵树，包括其他分支里的重复编号。根计为第 1 层。
  function visit(node, parent, index, depth) {
    if (depth > 32) throw new Error('导图最多支持 32 层。');
    if (ids.size >= 1000) throw new Error('导图最多支持 1000 个节点。');
    if (!node || !Array.isArray(node.children) || (node.locked !== undefined && node.locked !== true)
        || (node.link !== undefined && typeof node.link !== 'string')) throw new Error('导图节点格式无效。');
    checkId(node.id);
    ids.add(node.id.toLowerCase());
    checkTitle(node.title, node.link);
    const entry = { node, parent, index, depth };
    if (node.id === id) target = entry;
    for (let i = 0; i < node.children.length; i++) visit(node.children[i], entry, i, depth + 1);
  }

  // 只替换变更节点和它到根的路径。移动节点时连同子树复用原对象。
  function replace(entry, patch, activeId = id) {
    let next = { ...entry.node, ...patch };
    while (entry.parent) {
      const { parent, index } = entry;
      next = { ...parent.node, children: parent.node.children.with(index, next) };
      entry = parent;
    }
    return { tree: next, activeId };
  }

  checkId(id);
  visit(tree, null, 0, 1);
  if (!target) throw new Error('未找到该节点。');
  const { node, parent, index } = target;

  if (action === 'rename') {
    if (node.locked) throw new Error('节点标题已锁定，不能改名。');
    checkTitle(value, node.link);
    return value === node.title ? { tree, activeId: id } : replace(target, { title: value });
  }
  if (action === 'child' || action === 'sibling') {
    const owner = action === 'child' ? target : parent;
    if (!owner) throw new Error('根节点不能添加同级节点。');
    if (owner.depth >= 32) throw new Error('导图最多支持 32 层。');
    if (ids.size >= 1000) throw new Error('导图最多支持 1000 个节点。');
    checkId(value, true);
    const list = owner.node.children;
    const at = action === 'child' ? list.length : index + 1;
    const children = list.toSpliced(at, 0, { id: value, title: '新主题', children: [] });
    return replace(owner, { children }, value);
  }
  if (action === 'delete') {
    if (!parent) throw new Error('不能删除根节点。');
    const hasLock = n => n.locked || n.children.some(hasLock);
    if (hasLock(node)) throw new Error('不能删除锁定节点或包含锁定节点的分支。');
    return replace(parent, { children: parent.node.children.toSpliced(index, 1) }, parent.node.id);
  }
  if (action === 'up' || action === 'down') {
    const to = index + (action === 'up' ? -1 : 1);
    if (!parent || to < 0 || to >= parent.node.children.length) return { tree, activeId: id };
    const children = parent.node.children.slice();
    [children[index], children[to]] = [children[to], node];
    return replace(parent, { children });
  }
  throw new Error('不支持的节点操作。');
}

    // 浏览器本地草稿，只用于恢复尚未保存的修改；与磁盘版本绑定，不写入知识库目录。
function draftKey(cwd, path) {
  return `dsh-mindmap:draft:v1:${cwd}\u0000${path}`;
}

function loadDraft(cwd, path) {
  try {
    const raw = globalThis.localStorage?.getItem(draftKey(cwd, path));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value.revision !== 'string' || !validDraft(value.value)) return null;
    return value;
  } catch { return null; }
}

// 本地存储可能被写坏或来自旧版本，恢复前先确认结构可用，避免面板白屏。
function validDraft(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.kind === 'map') {
    return !!value.tree && typeof value.tree === 'object' && typeof value.tree.id === 'string'
      && Array.isArray(value.tree.children);
  }
  return value.kind === 'text' && typeof value.text === 'string';
}

function saveDraft(cwd, path, revision, value) {
  try {
    if (!globalThis.localStorage) return;
    globalThis.localStorage.setItem(draftKey(cwd, path), JSON.stringify({ revision, value }));
  } catch { /* 本地存储不可用时仅保留内存草稿 */ }
}

function clearDraft(cwd, path) {
  try { globalThis.localStorage?.removeItem(draftKey(cwd, path)); } catch { /* 忽略清理失败 */ }
}

// 与后端标题规则一致，供常驻节点编辑框即时校验。
function validNodeTitle(value, node) {
  return typeof value === 'string' && value.length <= 256 && !!value.trim() && value.isWellFormed() &&
    !/[\x00-\x1f\x7f\u2028\u2029]|\[\[|\]\]|^\s*(?:`{3}|~{3})/.test(value) &&
    !(node?.link && /[\[\]]/.test(value));
}

    const MindCanvas = makeMindCanvas(React);

    function Icon({ size = 20, className } = {}) {
      return h('svg', { className, width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: '#6779da', strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M8 12h7M8 12c5 0 2-7 7-7M8 12c5 0 2 7 7 7' }),
        h('rect', { x: 2, y: 9, width: 6, height: 6, rx: 2, fill: '#6277d9' }),
        [3, 10, 17].map((y, i) => h('rect', { key: y, x: 15, y, width: 7, height: 4, rx: 1.8, stroke: ['#4398e4', '#8568dc', '#1ca593'][i] })));
    }
    function glyph(d) {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d }));
    }
    const folder = 'M3 7V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zm0 2h18';
    const refresh = 'M20 10a8 8 0 1 0-1.2 6M20 4v6h-6';
    const magnify = 'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 5 6';
    const back = 'M11 5l-7 7 7 7M5 12h15';
    const close = 'M6 6l12 12M6 18 18 6';
    const css = `
.pmm {--paper:var(--dsw-alias-bg-base,#fff);--ink:var(--dsw-alias-label-primary,#1d2639);--sub:var(--dsw-alias-label-secondary,#637187);--line:var(--dsw-alias-border-l1,#dce0e9);--fill:color-mix(in srgb,var(--ink) 5%,var(--paper));--accent:light-dark(#4c59bb,#aebaff);--tint:color-mix(in srgb,var(--accent) 10%,var(--paper));--alert:light-dark(#b44236,#fe9e94);font:inherit;font-size:13px;color:var(--ink);background:var(--paper);position:relative;isolation:isolate;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;min-width:0;overflow:hidden;container-type:inline-size;line-height:1.55}
.pmm,.pmm *{box-sizing:border-box}.pmm :is(input,select,button){font:inherit;color:inherit;min-width:0}.pmm :is(button,input,select):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.pmm .pmm-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex-shrink:0;min-height:30px;white-space:nowrap;border:1px solid transparent;border-radius:8px;background:transparent;font-size:12px;padding:5px 9px;color:var(--sub);cursor:pointer;margin:0;line-height:1.4}
.pmm .pmm-btn svg{flex:none}.pmm .pmm-btn:hover:not(:disabled){background:var(--fill);color:var(--ink)}.pmm .pmm-btn:disabled{opacity:.48;cursor:default}.pmm .pmm-btn.outline{border-color:var(--line);color:var(--ink)}.pmm .pmm-btn.icon{width:30px;height:30px;padding:0}.pmm .pmm-btn.tint{color:var(--accent);background:var(--tint)}
.pmm .pmm-btn.primary{font-size:13px;font-weight:550;min-height:36px;background:#5363ce;color:white;padding:7px 16px;border-radius:10px}.pmm .pmm-btn.primary:hover:not(:disabled){background:#4555bb;color:white}.pmm .pmm-btn.red{color:var(--alert)}
.pmm .pmm-head,.pmm .pmm-switch,.pmm .pmm-row,.pmm .pmm-foot{display:flex;align-items:center;gap:6px;min-width:0}.pmm .pmm-head{padding:10px 12px 7px}.pmm .pmm-head b{font-size:14px;font-weight:600;min-width:0}.pmm .pmm-flex{flex:1;min-width:0}.pmm .pmm-clip{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pmm .pmm-sub{color:var(--sub);font-size:12px;overflow-wrap:anywhere}.pmm .pmm-chip{font-size:11px;background:var(--tint);color:var(--accent);border-radius:6px;padding:2px 6px;white-space:nowrap}
.pmm .pmm-switch{padding:0 12px 10px;border-bottom:1px solid var(--line)}.pmm .pmm-seg{display:flex;background:var(--fill);border:1px solid var(--line);border-radius:9px;padding:2px}.pmm .pmm-seg button{min-height:24px;padding:3px 10px;border-radius:6px}.pmm .pmm-seg button[aria-pressed=true]{background:var(--paper);color:var(--ink);box-shadow:0 1px 4px #14285218}
.pmm .pmm-field{background:var(--paper);min-height:33px;border:1px solid var(--line);border-radius:9px;line-height:1.5;padding:6px 9px;width:100%;font-size:13px}.pmm select.pmm-field{cursor:pointer;text-overflow:ellipsis}.pmm .pmm-setup{flex:1;min-height:0;display:flex;flex-direction:column;overflow:auto;padding:20px 22px;align-items:center}.pmm .pmm-inner{margin:auto;width:100%;max-width:400px}.pmm .pmm-inner h2{margin:0 0 7px;letter-spacing:.2px;font-size:19px;font-weight:640;line-height:1.45}.pmm .pmm-inner p{margin:5px 0 13px;overflow-wrap:anywhere}.pmm .pmm-label{display:block;font-size:12px;font-weight:550;margin:18px 0 7px;color:var(--ink)}
.pmm .pmm-hero{height:104px;margin-bottom:14px;background:radial-gradient(circle,color-mix(in srgb,var(--accent) 12%,transparent) 1px,transparent 1px) center/15px 15px;display:grid;place-items:center;mask-image:linear-gradient(to right,transparent,#000 22%,#000 78%,transparent)}.pmm .pmm-hero svg{width:200px;height:98px}.pmm .pmm-mid{text-align:center}.pmm .pmm-mid .pmm-sub{max-width:340px;margin:0 auto 19px;line-height:1.75}.pmm .pmm-callout{margin-top:15px;font-size:12px;color:var(--sub);line-height:1.7;background:var(--fill);border-radius:10px;padding:10px 12px}.pmm .pmm-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:17px}.pmm .pmm-actions .primary{flex:1;min-width:114px}
.pmm .pmm-board{position:relative;flex:1;min-height:0;min-width:0;overflow:hidden}.pmm .pmm-reading{height:100%;overflow:auto;user-select:text;padding:16px 19px;overflow-wrap:anywhere}.pmm .pmm-note{white-space:pre-wrap;color:var(--ink);font:inherit;font-size:14px;line-height:1.82;overflow-wrap:anywhere;word-break:break-word;margin:0 0 20px}.pmm .pmm-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.pmm .pmm-links .pmm-btn{max-width:100%;white-space:normal;overflow-wrap:anywhere}
.pmm .pmm-foot{min-height:38px;font-size:12px;color:var(--sub);padding:5px 64px 5px 12px;border-top:1px solid var(--line)}.pmm .pmm-foot .pmm-btn{min-height:26px;padding:3px 7px}.pmm .pmm-error{font-size:12px;color:var(--alert);padding:8px 12px;overflow-wrap:anywhere;background:color-mix(in srgb,var(--alert) 7%,var(--paper))}.pmm .pmm-hint{color:var(--sub);line-height:1.7;text-align:center;padding:20px 12px}.pmm .pmm-search{padding:10px 12px 12px;display:flex;flex-direction:column;height:100%;gap:11px}.pmm .pmm-results{overflow:auto;flex:1}.pmm .pmm-results button{display:block;width:100%;text-align:left;border:0;border-radius:9px;background:none;padding:10px;cursor:pointer;white-space:normal;overflow-wrap:anywhere;margin-bottom:2px}.pmm .pmm-results button:hover{background:var(--fill)}.pmm .pmm-results b{display:block;color:var(--accent);font-weight:550;margin-bottom:4px}.pmm .pmm-results span{display:block;font-size:12px;color:var(--sub);line-height:1.6}.pmm .pmm-progress{position:absolute;left:0;top:0;width:100%;height:2px;z-index:2;accent-color:#6378ed;border:0}
@container (max-width:390px){.pmm .pmm-head,.pmm .pmm-switch{padding-left:8px;padding-right:8px;gap:4px}.pmm .pmm-setup{padding:14px}.pmm .pmm-head .pmm-chip{display:none}.pmm .pmm-seg button{padding:3px 7px}.pmm .pmm-foot{padding-left:8px;flex-wrap:wrap;flex-shrink:0}.pmm .pmm-reading{padding:12px}.pmm .pmm-switch .pmm-btn{padding-left:6px;padding-right:6px}}
.pmm .pmm-tabs{display:flex;gap:4px;flex-wrap:wrap;padding:0 12px 8px;border-bottom:1px solid var(--line)}.pmm .pmm-tab{appearance:none;border:1px solid var(--line);border-radius:8px;padding:4px 10px;background:transparent;font:inherit;font-size:12px;color:var(--sub);cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pmm .pmm-tab[aria-selected=true]{background:var(--tint);color:var(--accent);border-color:var(--accent);font-weight:600}
.pmm .pmm-editor{width:100%;height:100%;border:0;resize:none;padding:16px 18px;font:inherit;font-size:14px;line-height:1.8;color:var(--ink);background:var(--paper);outline:none;overflow-wrap:anywhere;display:block}
.pmm .pmm-nodebar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--line);background:var(--fill)}.pmm .pmm-nodebar input{flex:1;min-width:120px;max-height:32px}.pmm .pmm-nodebar .pmm-sub{flex-basis:100%;padding-right:64px}
.pmm .pmm-status{font-size:12px;color:var(--sub);white-space:nowrap}.pmm .pmm-status.conflict,.pmm .pmm-status.error{color:var(--alert)}
`;

    function Hero() {
      return h('div', { className: 'pmm-hero', 'aria-hidden': true },
        h('svg', { viewBox: '0 0 200 98', fill: 'none' },
          [[1, 23, '#30ac94'], [1, 75, '#e09452'], [-1, 18, '#5089e9'], [-1, 69, '#9c77da']].map(([dir, y, ink], i) =>
            h('g', { key: i, transform: `translate(100 0) scale(${dir} 1)` },
              h('path', { d: `M19 48C46 48 35 ${y} 55 ${y}`, stroke: ink, strokeWidth: 2 }),
              h('rect', { x: 54, y: y - 8, width: 35, height: 16, rx: 6, fill: 'var(--paper)', stroke: ink }),
              h('path', { d: `M63 ${y}h17`, stroke: ink, strokeWidth: 2.5, strokeLinecap: 'round', opacity: .65 }))),
          h('rect', { x: 73, y: 33, width: 54, height: 30, rx: 10, fill: '#6172da' }),
          h('path', { d: 'M87 48h26', strokeWidth: 4, stroke: '#fff', strokeLinecap: 'round', opacity: .9 })));
    }

    function button(text, click, style = '', attrs = {}) {
      return h('button', { type: 'button', className: `pmm-btn ${style}`, onClick: click, ...attrs }, text);
    }
    const iconBtn = (label, path, click, disabled) => button(glyph(path), click, 'icon', { title: label, 'aria-label': label, disabled });
    function selectFile(label, files, value, change, main, disabled) {
      return h('select', { className: 'pmm-field pmm-flex', 'aria-label': label, title: value, value,
        disabled, onChange: e => change(e.target.value) }, files.map(file =>
        h('option', { key: file, value: file }, `${main === file ? '主干 · ' : ''}${file}`)));
    }

    // 选中节点的常驻编辑框；canvas 里的双击改名与这里共用同一套校验。
    function NodeBar({ node, rootId, busy, confirmId, onRename, onAction }) {
      const [value, setValue] = React.useState(node.title);
      const [invalid, setInvalid] = React.useState(false);
      const field = React.useRef(null);
      const previousId = React.useRef(node.id);
      React.useEffect(() => {
        // 新建节点后直接进入命名状态，键盘用户可立即输入；只在换节点时执行。
        const fresh = previousId.current !== node.id;
        previousId.current = node.id;
        if (fresh && node.title === '新主题' && field.current) { field.current.focus(); field.current.select(); }
      }, [node.id]);
      // 画布双击改名后要同步常驻输入框，否则两处会互相覆盖。
      React.useEffect(() => { setValue(node.title); setInvalid(false); }, [node.id, node.title]);
      const locked = !!node.locked;
      const commit = next => {
        setValue(next);
        if (!validNodeTitle(next, node)) return setInvalid(true);
        setInvalid(false);
        onRename(node, next);
      };
      return h('div', { className: 'pmm-nodebar' },
        h('span', { className: 'pmm-sub' }, locked
          ? '该节点含格式、多段文字或历史标题，不能改名或删除，但可以加子级、同级或调整位置。'
          : '编辑选中节点'),
        h('input', { className: 'pmm-field', 'aria-label': '节点标题', value, maxLength: 256, disabled: locked, ref: field,
          'aria-invalid': invalid ? 'true' : undefined, onChange: e => commit(e.target.value),
          onBlur: () => { if (invalid) { setValue(node.title); setInvalid(false); } } }),
        button('新增子节点', () => onAction(node, 'child'), 'outline', { disabled: busy }),
        button('新增同级', () => onAction(node, 'sibling'), 'outline', { disabled: busy || node.id === rootId }),
        button('上移', () => onAction(node, 'up'), 'outline', { disabled: busy || node.id === rootId }),
        button('下移', () => onAction(node, 'down'), 'outline', { disabled: busy || node.id === rootId }),
        button(confirmId === node.id ? '确认删除' : '删除节点', () => onAction(node, 'delete'), 'red',
          { disabled: busy || locked || node.id === rootId }),
        invalid && h('span', { className: 'pmm-sub' }, '标题不能为空、超长或包含双链、换行与代码围栏'));
    }

    function Panel({ cwd, sessionId, connection, renderFactorySlot, tab }) {
      const [library, setLibrary] = useState(null);
      const [note, setNote] = useState(null);
      const [mode, setMode] = useState('map');
      const [busy, setBusy] = useState(true);
      const [error, setError] = useState('');
      const [edit, setEdit] = useState(false);
      const [picking, setPicking] = useState(false);
      const [input, setInput] = useState('');
      const [draft, setDraft] = useState(null);
      const [preview, setPreview] = useState(null);
      const [confirm, setConfirm] = useState(false);
      const [query, setQuery] = useState('');
      const [results, setResults] = useState(null);
      const [selected, setSelected] = useState('');
      const [editor, setEditor] = useState(null);
      const [activeId, setActiveId] = useState('');
      const [editState, setEditState] = useState(null);
      const [deleteId, setDeleteId] = useState('');
      const history = useRef([]);
      const pending = useRef(null);
      const current = useRef(null);
      const queue = useRef(null);
      const editorRef = useRef(null);
      const mounted = useRef(true);
      const draftTimer = useRef(null);
      editorRef.current = editor;

      const rpc = useCallback(async (method, params, signal) => {
        const result = await connection.rpc.call('/project-mindmap', method, { sessionId, cwd, ...params }, signal);
        if (!result?.ok) {
          const error = new Error(result?.error?.message || '操作失败，请重试。');
          error.code = result?.error?.code === 'mindmap/conflict' ? 'CONFLICT' : result?.error?.code;
          throw error;
        }
        return result.value;
      }, [connection, sessionId, cwd]);

      // 每个笔记一份自动保存队列：保存成功清掉本地草稿，冲突/失败时保留草稿与提示。
      const makeQueue = useCallback((file, revision) => createAutosave({
        revision,
        save: (value, rev) => rpc('save', { path: file, revision: rev, kind: value.kind,
          ...(value.kind === 'map' ? { tree: value.tree } : { text: value.text }) }),
        onState: state => {
          if (!mounted.current) return;
          setEditState(state);
          if (state.status === 'saved' && !state.dirty) clearDraft(cwd, file);
        },
      }), [rpc, cwd]);

      const cancelDraftTimer = () => {
        if (draftTimer.current !== null) { clearTimeout(draftTimer.current); draftTimer.current = null; }
      };

      // 卸载（切会话/切项目/关面板）时先把草稿写完再释放队列，草稿留在本地存储，下次可恢复。
      useEffect(() => () => {
        mounted.current = false;
        cancelDraftTimer();
        const q = queue.current;
        queue.current = null;
        if (q) void q.flush().then(() => q.dispose(), () => q.dispose());
      }, []);

      // 每个面板只有最后一个读取请求可以落地。切换工作区由父组件的 key 彻底分离。
      const run = useCallback(async work => {
        pending.current?.abort();
        const task = new AbortController();
        pending.current = task;
        const signal = task.signal;
        setBusy(true);
        setError('');
        async function request(method, params = {}) {
          const value = await rpc(method, params, signal);
          signal.throwIfAborted();
          return value;
        }
        try { await work(request); }
        catch (e) { if (!signal.aborted) setError(e?.message || '暂时无法读取，请重新打开。'); }
        finally { if (pending.current === task) { pending.current = null; setBusy(false); } }
      }, [rpc]);

      const sync = useCallback((method = 'state', params = {}) => run(async request => {
        const opening = queue.current;
        if (opening) {
          const clean = await opening.flush();
          if (!clean || opening.getState().dirty) {
            setEditState(opening.getState());
            setError('当前笔记还有未保存的修改或版本冲突，请先处理后再刷新。');
            return;
          }
        }
        const state = await request(method, params);
        const previous = current.current;
        const keep = method === 'state' && previous?.root === state.root && previous?.main === state.main
          && state.files.includes(previous.path);
        setLibrary(state);
        setPicking(false); setConfirm(false); setEdit(false); setDraft(null); setPreview(null);
        setInput(state.root || ''); setResults(null); setQuery(''); setSelected('');
        if (!keep) {
          history.current = []; setNote(null); setMode('map'); current.current = null;
          queue.current?.dispose(); queue.current = null;
          clearDraft(cwd, previous?.path ?? '');
          setEditor(null); setActiveId(''); setEditState(null); setDeleteId('');
        }
        if (state.error) setError(state.error);
        if (!state.bound || !state.files.length) return;
        const path = keep ? previous.path : state.files.includes(state.main) ? state.main : state.files[0];
        const data = await request('read', { path });
        current.current = { root: state.root, main: state.main, path };
        setNote(data);
      }), [run]);

      useEffect(() => {
        void sync();
        return () => { pending.current?.abort(); pending.current = null; };
      }, [sync]);
      useEffect(() => tab?.actions?.bindCommands?.({ refresh: () => {
        if (!editorRef.current && !edit && !busy && !preview) void sync();
      } }), [tab?.actions, edit, busy, preview, sync]);

      const openNote = (path, display = 'auto', pop = false, focus = '') => (async () => {
        if (editorRef.current && !(await leaveEdit())) return;
        await run(async request => {
          const data = await request('read', { path });
          const previous = pop ? history.current.pop() : null;
          if (!pop && note && note.path !== path) {
            history.current.push({ path: note.path, mode: mode === 'search' ? 'map' : mode, selected: focus || selected });
            if (history.current.length > 32) history.current.shift();
          }
          current.current = { root: library.root, main: library.main, path };
          setNote(data); setSelected(previous?.selected || '');
          setMode(display === 'auto' ? (data.isMap ? 'map' : 'text') : display);
        });
      })();
      const inspect = path => {
        path = path.trim().replace(/^"(.*)"$/, '$1');
        setInput(path); setDraft(null); setPicking(false); setConfirm(false);
        void run(async request => {
          const info = await request('inspect', { root: path });
          if (!info.files.length) throw new Error('这里没有可用的笔记，请换一个文件夹。');
          setInput(info.root); setDraft(info);
        });
      };
      const configure = () => {
        setInput(library.root); setError(''); setConfirm(false); setEdit(true);
        setDraft(library.files.length ? { ...library, main: library.files.includes(library.main) ? library.main : library.files[0] } : null);
      };
      const doSearch = () => run(async request => {
        setResults(await request('search', { query: query.trim() }));
      });
      const showPreview = (path, linked = false) => run(async request => {
        const data = await request('preview', { root: draft.root, path });
        setPreview({ data, view: linked && !data.isMap ? 'text' : 'map', active: '' });
      });
      // 编辑与自动保存：草稿按项目与笔记路径暂存，保存仍走带版本校验的磁盘写入。
      const applyValue = value => {
        setEditor(current => current ? { ...current, value } : current);
        const q = queue.current;
        if (!q) return;
        q.change(value);
        // 大导图每次击键都序列化整棵树太重，400ms 防抖后再写本地草稿。
        cancelDraftTimer();
        draftTimer.current = setTimeout(() => {
          draftTimer.current = null;
          const cur = editorRef.current;
          if (cur && queue.current === q) saveDraft(cwd, cur.path, q.getState().revision, value);
        }, 400);
      };
      const beginEdit = (file = note?.path) => {
        if (!file) return;
        setError(''); setDeleteId('');
        void run(async request => {
          const data = await request('edit', { path: file });
          queue.current?.dispose();
          cancelDraftTimer();
          const q = makeQueue(file, data.revision);
          queue.current = q;
          let value = data.kind === 'map' ? { kind: 'map', tree: data.tree } : { kind: 'text', text: data.text };
          let notice = '';
          const saved = loadDraft(cwd, file);
          if (saved && saved.value.kind === data.kind) {
            if (saved.revision === data.revision) value = saved.value;
            else notice = '发现上次未保存的草稿，但它基于更早的文件版本；已载入当前磁盘版本，未覆盖原文。';
          }
          setEditor({ path: file, revision: data.revision, kind: data.kind, value });
          setActiveId(data.kind === 'map' ? data.tree.id : '');
          setEditState(q.getState());
          if (saved && saved.value.kind === data.kind && saved.revision === data.revision) q.change(value);
          if (notice) setError(notice);
        });
      };
      const newId = () => {
        if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
        const bytes = new Uint8Array(16);
        globalThis.crypto?.getRandomValues?.(bytes);
        if (!bytes.some(Boolean)) throw new Error('当前环境无法生成新节点编号。');
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      };
      const onRename = (node, title) => {
        const cur = editorRef.current;
        if (!cur || cur.value.kind !== 'map') return;
        let result;
        try { result = changeNode(cur.value.tree, node.id, 'rename', title); }
        catch (error) { setError(error.message); return; }
        if (result.tree !== cur.value.tree) applyValue({ kind: 'map', tree: result.tree });
      };
      const onAction = (node, action) => {
        const cur = editorRef.current;
        if (!cur || cur.value.kind !== 'map') return;
        if (action === 'delete') {
          // 第一次按键只请求确认，并让常驻工具条显示出来，避免键盘删除没有反馈。
          if (deleteId !== node.id) { setDeleteId(node.id); setActiveId(node.id); return; }
          setDeleteId('');
        }
        let result;
        try {
          const fresh = action === 'child' || action === 'sibling' ? newId() : undefined;
          result = changeNode(cur.value.tree, node.id, action, fresh);
        } catch (error) { setError(error.message); return; }
        setError('');
        if (result.tree !== cur.value.tree) applyValue({ kind: 'map', tree: result.tree });
        setActiveId(result.activeId);
      };
      const leaveEdit = async () => {
        const q = queue.current; const cur = editorRef.current;
        if (!q || !cur) return true;
        await q.flush();
        const state = q.getState();
        setEditState(state);
        if (state.status === 'conflict' || state.dirty) return false;
        q.dispose(); queue.current = null;
        cancelDraftTimer();
        clearDraft(cwd, cur.path);
        setEditor(null); setEditState(null); setActiveId(''); setDeleteId('');
        return true;
      };
      const finishEdit = async () => {
        const cur = editorRef.current; if (!cur) return;
        if (await leaveEdit()) void openNote(cur.path, cur.kind === 'map' ? 'map' : 'text');
      };
      const reloadEditor = () => {
        const cur = editorRef.current; if (!cur) return;
        queue.current?.dispose(); queue.current = null;
        cancelDraftTimer();
        clearDraft(cwd, cur.path);
        setEditor(null); setEditState(null); setActiveId(''); setDeleteId('');
        beginEdit(cur.path);
      };
      // 冲突后的明确选择：先取磁盘最新版本号，再用当前草稿覆盖保存（按钮上写明会覆盖外部改动）。
      const resolveConflict = () => {
        const cur = editorRef.current; if (!cur) return;
        void run(async request => {
          const fresh = await request('edit', { path: cur.path });
          if (fresh.kind !== cur.kind) throw new Error('磁盘上的笔记类型已变化，请重新载入后再编辑。');
          const saved = await request('save', { path: cur.path, revision: fresh.revision, kind: cur.kind,
            ...(cur.kind === 'map' ? { tree: cur.value.tree } : { text: cur.value.text }) });
          queue.current?.dispose();
          cancelDraftTimer();
          queue.current = makeQueue(cur.path, saved.revision);
          setEditor({ ...cur, revision: saved.revision });
          setEditState(queue.current.getState());
          clearDraft(cwd, cur.path);
          setError('');
        });
      };
      const retrySave = async () => {
        const q = queue.current; if (!q) return;
        await q.retry();
        if (mounted.current) setEditState(q.getState());
      };
      const selectNode = id => { setActiveId(id); setDeleteId(''); };
      const isSetup = edit || !library?.bound;
      const picker = isSetup && renderFactorySlot ? renderFactorySlot('directory.browser', {
        open: picking, busy, onPicked: inspect, onCancel: () => setPicking(false),
        onError: message => { setPicking(false); setError(message); },
      }, { fallback: picking ? h('div', { className: 'pmm-hint' }, '请选择下方路径输入框，粘贴目录。',
        button('关闭', () => setPicking(false))) : null }) : null;

      function setup() {
        return h('section', { className: 'pmm-setup' }, h('div', { className: 'pmm-inner' },
          !draft && h(Hero),
          h('div', { className: 'pmm-mid' }, h('h2', null, library?.bound ? '管理项目知识库' : '从笔记打开思维导图'),
            h('p', { className: 'pmm-sub', title: cwd }, `当前项目：${last(cwd)} · 改动前自动备份，AI 只读`),
            button(h(React.Fragment, null, glyph(folder), draft ? '更换文件夹' : '选择文件夹'),
              () => { setError(''); setPicking(true); }, draft ? 'outline' : 'primary', { disabled: busy || picking || !renderFactorySlot })),
          h('label', { className: 'pmm-label' }, '知识库文件夹'),
          h('form', { className: 'pmm-row', onSubmit: e => { e.preventDefault(); if (!busy && input.trim()) inspect(input); } },
            h('input', { className: 'pmm-field pmm-flex', 'aria-label': '文件夹路径', placeholder: '或粘贴本机文件夹的完整路径',
              value: input, disabled: busy, onChange: e => { setInput(e.target.value); setDraft(null); setConfirm(false); } }),
            button('读取', undefined, 'outline', { type: 'submit', disabled: busy || !input.trim() })),
          draft && h(React.Fragment, null,
            h('label', { className: 'pmm-label' }, `主干笔记 · ${draft.files.length} 篇${draft.truncated ? '（部分列表）' : ''}`),
            selectFile('选择主干笔记', draft.files, draft.main, main => setDraft({ ...draft, main }), '', busy)),
          h('div', { className: 'pmm-callout' }, draft ? '确认后，同一项目的对话会把主干节选作为参考发给模型，也可按需查询其他笔记。请勿选择含敏感资料的目录。' : '支持 Obsidian 思维导图、Markdown 和 TXT。先读取目录，再选一篇作为主干。'),
          h('div', { className: 'pmm-actions' },
            library?.bound && button('取消', () => { setEdit(false); setConfirm(false); setPicking(false); setError(library.error || ''); }, 'outline', { disabled: busy }),
            draft && button('先预览', () => showPreview(draft.main), 'outline', { disabled: busy || !draft.main }),
            draft && button('绑定到当前项目', () => sync('bind', { root: draft.root, main: draft.main }), 'primary', { disabled: busy || !draft.main }),
            library?.bound && button(confirm ? '确认解绑' : '解绑', () => confirm ? sync('unbind') : setConfirm(true), 'red', { disabled: busy })),
          confirm && h('p', { className: 'pmm-sub' }, '只解除项目关联，不删除源文件，也不清除已有会话记录。'),
          !library && error && button('重试连接', () => sync(), 'outline')));
      }

      function searchPage() {
        return h('section', { className: 'pmm-search' },
          h('form', { className: 'pmm-row', onSubmit: e => { e.preventDefault(); if (!busy && query.trim()) void doSearch(); } },
            h('input', { className: 'pmm-field pmm-flex', autoFocus: true, placeholder: '搜索标题或笔记正文', 'aria-label': '搜索知识库', maxLength: 160,
              value: query, disabled: busy, onChange: e => { setQuery(e.target.value); setResults(null); }, onKeyDown: e => { if (e.key === 'Escape') setMode('map'); } }),
            button('搜索', undefined, 'tint', { type: 'submit', disabled: busy || !query.trim() })),
          h('div', { className: 'pmm-results' },
            results?.truncated && h('p', { className: 'pmm-sub' }, '仅显示部分结果，请缩小搜索范围。'),
            results && !results.hits.length && h('p', { className: 'pmm-hint' }, '没有找到匹配的笔记。'),
            (results?.hits ?? library.files.map(path => ({ path }))).map(hit =>
              h('button', { key: hit.path, type: 'button', onClick: () => openNote(hit.path) },
                h('b', null, hit.path), hit.snippet && h('span', null, hit.snippet)))));
      }

      function board() {
        if (editor) {
          if (editor.value.kind === 'text') {
            return h('textarea', { className: 'pmm-editor', 'aria-label': '编辑笔记正文', value: editor.value.text,
              spellCheck: false, onChange: e => applyValue({ kind: 'text', text: e.target.value }) });
          }
          return h(MindCanvas, { tree: editor.value.tree, activeId: activeId || editor.value.tree.id, key: note.path,
            onSelect: node => selectNode(node.id), onRename, onAction });
        }
        const data = preview?.data ?? note;
        const view = preview?.view ?? mode;
        const active = preview?.active ?? selected;
        const follow = file => preview ? showPreview(file, true) : openNote(file, 'auto', false, file);
        if (view === 'search') return searchPage();
        if (!data) return h('div', { className: 'pmm-hint' }, busy ? '正在读取笔记…' : '请选择其他笔记，或检查知识库目录。');
        if (view === 'text') return h('article', { className: 'pmm-reading', key: data.path },
          h('pre', { className: 'pmm-note' }, data.text || '这篇笔记暂无内容。'),
          !!data.links.length && h(React.Fragment, null, h('div', { className: 'pmm-sub' }, '关联笔记'),
            h('div', { className: 'pmm-links' }, data.links.map(file =>
              button(stem(file), () => follow(file), 'tint', { key: file, title: file })))));
        return h(MindCanvas, { tree: data.tree, active, key: data.path, onSelect: node => {
          if (node.link) return void follow(node.link);
          const value = node.title === active ? '' : node.title;
          if (preview) setPreview({ ...preview, active: value });
          else setSelected(value);
        } });
      }

      function previewPage() {
        const file = preview.data.path;
        return h(React.Fragment, null,
          h('header', { className: 'pmm-head' },
            button(h(React.Fragment, null, glyph(back), '返回选择'), () => { setPreview(null); setError(''); }, 'outline', { disabled: busy }),
            h('b', { className: 'pmm-clip pmm-flex', title: draft.root }, last(draft.root)),
            h('span', { className: 'pmm-chip' }, '只读预览'),
            iconBtn('刷新预览', refresh, () => showPreview(file), busy)),
          h('div', { className: 'pmm-switch' },
            selectFile('切换预览笔记', draft.files, file, path => showPreview(path), draft.main, busy),
            h('div', { className: 'pmm-seg' }, ['map', 'text'].map((view, i) =>
              button(['导图', '正文'][i], () => setPreview({ ...preview, view }), '', { key: view, 'aria-pressed': preview.view === view })))),
          h('div', { className: 'pmm-board' }, board()),
          h('footer', { className: 'pmm-foot' },
            h('span', { className: 'pmm-flex pmm-clip' }, '仅预览，不更改项目绑定'),
            file !== draft.main && button('回主干', () => showPreview(draft.main), 'tint', { disabled: busy }),
            button('选为主干', () => { setDraft({ ...draft, main: file }); setPreview(null); setConfirm(false); setError(''); }, 'outline', { disabled: busy })));
      }

      function workspace() {
        const prior = history.current.at(-1);
        const editing = !!editor;
        const searchMode = mode === 'search';
        const maps = library.maps ?? [];
        const statusText = editState ? ({ pending: '未保存', saving: '保存中…', saved: '已保存', error: '保存失败', conflict: '版本冲突', idle: '已保存' }[editState.status] || '') : '';
        const selectedNode = editing && editor.value.kind === 'map' ? findNode(editor.value.tree, activeId || editor.value.tree.id) : null;
        return h(React.Fragment, null,
          h('header', { className: 'pmm-head' },
            prior && !editing ? iconBtn('返回上一笔记', back, () => openNote(prior.path, prior.mode, true), busy) : h(Icon),
            h('b', { className: 'pmm-clip pmm-flex', title: library.root }, last(library.root)),
            editing
              ? h('span', { className: 'pmm-status ' + (editState?.status ?? ''), role: 'status' }, statusText)
              : h('span', { className: 'pmm-chip' }, `${library.files.length}${library.truncated ? '+' : ''} 篇`),
            iconBtn(searchMode ? '退出搜索' : '搜索知识库', searchMode ? close : magnify, () => { if (!editing) setMode(searchMode ? 'map' : 'search'); }, busy || editing),
            iconBtn('从磁盘刷新', refresh, () => sync(), busy || editing),
            editing
              ? button('完成编辑', () => void finishEdit(), 'outline', { disabled: busy })
              : (note && !searchMode ? button('编辑', () => beginEdit(note.path), 'outline', { disabled: busy }) : null),
            button('管理', configure, 'outline', { disabled: busy || editing, title: '更换文件夹、设置主干或解绑' })),
          maps.length > 1 && h('div', { className: 'pmm-tabs', role: 'tablist', 'aria-label': '思维导图标签' },
            maps.map(file => h('button', { key: file, type: 'button', role: 'tab', className: 'pmm-tab', title: file,
              'aria-selected': note?.path === file ? 'true' : 'false',
              onClick: () => { if (editing && note?.path === file) void finishEdit(); else void openNote(file, 'map'); } }, stem(file)))),
          editing && editState && (editState.status === 'conflict' || editState.status === 'error') &&
            h('div', { className: 'pmm-error', role: 'alert' },
              h('span', null, `${editState.error || '保存失败'} 草稿仍保留在当前面板。`),
              editState.status === 'error' &&
                button('重试保存', () => void retrySave(), 'outline', { disabled: busy }),
              editState.status === 'conflict' &&
                button('用草稿重新保存（覆盖外部改动）', resolveConflict, 'outline',
                  { disabled: busy, title: '会用当前面板里的草稿覆盖磁盘上的外部修改' }),
              button('重新载入', reloadEditor, 'outline', { disabled: busy })),
          !!library.files.length && h('div', { className: 'pmm-switch' },
            selectFile('切换笔记', library.files, note?.path ?? library.main, file => openNote(file, 'auto'), library.main, busy || editing),
            h('div', { className: 'pmm-seg' }, ['map', 'text'].map((view, i) =>
              button(['导图', '正文'][i], () => { if (!editing) setMode(view); }, '', { key: view, 'aria-pressed': mode === view, disabled: !note || editing })))),
          h('div', { className: 'pmm-board' }, board()),
          editing && editor.value.kind === 'map' && selectedNode && h(NodeBar, { node: selectedNode, rootId: editor.value.tree.id,
            busy, confirmId: deleteId, onRename, onAction }),
          h('footer', { className: 'pmm-foot' },
            h('span', { className: 'pmm-flex pmm-clip', title: editing ? note?.path : (selected || library.main) },
              editing ? (editor.value.kind === 'map' ? `编辑导图：${stem(note?.path ?? '')}` : `编辑正文：${stem(note?.path ?? '')}`)
                : (selected && mode === 'map' ? selected : `主干：${stem(library.main) || '未选择'}`)),
            note && !editing && note.path !== library.main && h(React.Fragment, null,
              button('回主干', () => openNote(library.main, 'map'), 'tint', { disabled: busy || !library.files.includes(library.main) }),
              button('设为主干', () => { configure(); setDraft({ ...library, main: note.path }); }, 'outline', { disabled: busy })),
            note && !editing && note.path === library.main && h('span', { className: 'pmm-clip', title: cwd }, `项目：${last(cwd)}`)));
      }
      return h('div', { className: 'pmm', 'aria-busy': busy }, h('style', null, css),
        busy && h('progress', { className: 'pmm-progress', 'aria-label': '正在读取知识库' }),
        error && h('div', { className: 'pmm-error', role: 'alert' }, error),
        picker, !library && busy ? h('div', { className: 'pmm-hint' }, '正在打开项目…') : preview ? previewPage() : isSetup ? setup() : workspace());
    }

    return {
      inject: ['slots', 'sidebarRightTabs', 'connection'],
      apply(ctx) {
        const connection = ctx.connection;
        function Body(props) {
          const projected = props.useProjection('workingDirectory');
          const original = props.useSession(session => session.cwd);
          const host = props.useProjection('workingDirectoryHost');
          const { tab } = props.useTabInfo();
          const cwd = projected || original;
          if (!props.sessionId || !cwd || host) return h('div', { style: { padding: 22 } }, '请先打开一个本机项目会话。');
          return h(Panel, { key: JSON.stringify([props.sessionId, cwd]), sessionId: props.sessionId, cwd, tab, connection,
            renderFactorySlot: props.renderFactorySlot });
        }
        ctx.effect(() => ctx.sidebarRightTabs.register({ id, kind, priority: 'extension', title,
          guide: [{ id: kind, order: 51, title, description: () => '打开文件夹，查看项目知识库和关联笔记', icon: Icon }],
        }), 'project-mindmap: guide');
        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: id }, Body));
      },
    };
  },
});

// Generated by build.mjs from panel.js and its inserts. Do not edit.

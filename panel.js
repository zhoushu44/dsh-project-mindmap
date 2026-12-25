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

    /* INSERT_MIND_CANVAS */
    /* INSERT_AUTOSAVE */
    /* INSERT_NODE_OPS */
    /* INSERT_EDITOR */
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

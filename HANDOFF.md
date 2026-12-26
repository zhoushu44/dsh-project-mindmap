# DSH 项目知识库 · 思维导图交接

**目标**：DSH 右栏「开始 → 思维导图」把本机笔记文件夹挂成项目知识库。绑定后：人可以在面板里**编辑导图节点和笔记正文并自动保存**；同一文件夹多张导图时顶部**标签切换**；AI **只读**，每轮对话自动拿到主干（文本给前 2200 字摘要，导图给完整结构含双链），细节用 `project_kb` 自己查。

**当前环境**：Windows；DSH Desktop `0.4.0-alpha.1`；插件 `dsh-project-mindmap` `1.2.0`，以 profile 依赖 `link:E:/360MoveData/Users/Administrator/Desktop/dsh知识库` + `bundles` 列表注册（本机 `~/.dsh/profiles/desktop/package.json` 可见）。请保留原目录，不要重复安装。目录名含中文和空格路径时注意加引号。

## 已完成

- 编辑与自动保存功能代码已落地：`autosave.js`（0.8 秒防抖 + 串行保存队列 + 冲突保留草稿）、`editor.js`（localStorage 草稿，按 `cwd\0path` 分键、绑文件版本）、`node-ops.js`（节点改名/增子/加同级/删除/上移下移）、`map-edit.mjs`（导图无损结构化写回）、`save-file.mjs`（版本校验 + 备份 + 保留 20 份 + 原子替换）。`knowledge.mjs` 新增 `edit`/`save` 两个面板方法；`panel.js`/`canvas.js` 加了编辑 UI、节点工具条、顶部导图标签、冲突提示与「重新载入」。
- `client.js` 已重新生成（含 `createAutosave`、草稿键、`changeNode`），与当前 `panel.js` + 4 个插入源一致。
- 文档本轮重写：[README.md](<E:/360MoveData/Users/Administrator/Desktop/dsh知识库/README.md>) 覆盖 这是什么 / 怎么用 / AI 怎么读 / 安全与备份 / 已知限制 / 格式与边界 / 安装开发结构；[HANDOFF.md](<E:/360MoveData/Users/Administrator/Desktop/dsh知识库/HANDOFF.md>) 即本文件。旧版文档里「插件只读原文件」的说法已全部改掉，改为「人可编辑、AI 只读」。
- 逻辑复查后修复了一批真实问题（见下「逻辑复查与修复」）。

**实测结果（父级统一执行）**：

- 读了 `README.md`、`HANDOFF.md`、`package.json`、`index.mjs`、`knowledge.mjs`、`panel.js`、`locale/zh.json`、`locale/en.json`、`cordis.patch.yml`、`library.mjs`、`store.mjs`、`map-edit.mjs`、`save-file.mjs`、`autosave.js`、`editor.js`、`node-ops.js`、`build.mjs`，并核对 `canvas.js` 键盘绑定与 `client.js` 内联结果。
- 关键数字都有代码出处：`PREVIEW = 2200`、`MAP_PREVIEW = 8000`、`PAGE = 8000`、`delay = 800`、`KEEP = 20`、`MAX_FILES = 3000`、`MAX_ENTRIES = 30000`、`MAX_BYTES = 1 MiB`、`SEARCH_BYTES = 32 MiB`、`list` 每页 80、模型 `search` 默认 12 条、`links` 最多 30 条、节点 1000 / 32 层、标题 256 字符。
- DSH Node v24.22.3 `node build.mjs` 退出 0，`node --check client.js` 退出 0。
- 全量测试 `DSH_MINDMAP_SAMPLE=真实库 node --test --test-isolation=none *.test.mjs`：**tests 177 / pass 177 / fail 0**，退出 0（含 `map-edit` 17/17、`panel` 9/9、`knowledge` 14、`notes` 21、`save-file` 21+、`real-edit` 1/1）。
- `node build.mjs --pack` 退出 0，产出 `dsh-project-mindmap-1.2.0.tgz`，包内 16 个文件全是白名单（无测试、无真实笔记）。
- `plugin_manager` `set_plugin` → `application: applied`，插件 `enabled`、`fiberPhase: active`。
- AI 读取实测（临时 store 只读绑定真实库）：注入主干 991 字符整张导图结构、`main.links` 为解析后的库内路径（如 `文章/总览.md`），顺链接 `read` 成功读到 1634 字正文；`state.maps` 返回 3 张导图。
- **NOT RUN**：桌面端编辑 UI 现场截图验收（用户当前正在该窗口里做别的会话，未去点它）；本轮新增的界面修复（详见下）没补专门的 vm 用例，靠原有 panel 9 条 + 代码复核。

## 逻辑复查与修复

## AI 写入与技能学习（1.2.0）

- 新增 `project_kb_write` 工具：`create` 新建笔记（只创建不覆盖）、`append` 追加到文本笔记、`link` 在主干导图加指向笔记的节点（linkdata 同步、新增 link 仅内部路径开启）。
- 新增 `project_kb_learn` 工具：把做法写成 `~/.dsh/skills/<kebab>/SKILL.md`（标准 frontmatter，重名不覆盖）；DSH 监听技能目录，写完下一轮生效。
- 两个工具都通过 `ctx.userQuestions.ask({ intent: { kind: 'approval' } })` 弹官方确认卡；拒绝、空答案、子智能体调用都直接失败不写。`inject` 因此多了 `userQuestions`。
- 新模块 `skills.mjs`（已进 `files`）；`save-file.mjs` 新增 `createNote`，`library.mjs` 新增 `resolveNewPath`，`map-edit.mjs` 的 `writeMap` 增加 `{ allowNewLinks }` 选项（默认关闭，面板保存仍拒绝客户端伪造 link）。
- 测试：`skills.test.mjs` 4 条 + `host.test.mjs` 新增 2 条（写入需同意、技能需同意）；全量 183/183 通过。

五路只读复查（导图写回 / 保存备份 / 权限与 AI 读取 / 前端交互 / 打包配置）发现的问题，已修：

- **导图兼容（高）**：真实 `运营.md` 的根节点是多段文字（`<p>a</p><p>b</p>`）→ 支持多段标题与多行正文块（标题用换行连接，节点锁定），不再整图拒编；`linkdata` 按插件真实语义校验并**改名/调序不再改写 linkdata**，只在该链接目标彻底不用时剪掉那一行；同一目标多节点共用一行；图片行、外链行保留；读入时把带 `[[`、制表符、超长、外链、多段的历史节点标 `locked` 而不是整图报错；接受旧式 32 位十六进制 UID（`node-ops.js` 同步）；支持没有 `# textdata` 行的旧导图（保存时重建）；`# svgdata` 接受插件 `![[…svg]]` 嵌入写法；段落内嵌链接（`文字<a>链接</a>`）可读；`generalization` 非空给明确提示。真实库 8 张导图实测 7 张可编辑（`视频.md` 因含自由节点仍只读）。
- **文本保存（中）**：`encodeText` 不再把混合换行/单独 CR 整篇归一；正文未改时逐字节返回；混用换行明文拒绝。
- **保存后取消（中）**：`knowledge.mjs` 在原子替换成功后不再因 `AbortSignal` 报取消，客户端不会拿到过期版本号。
- **文件身份变化（中）**：目标被换成目录/链接/硬链时报 `CONFLICT`，面板显示版本冲突而不是普通保存失败。
- **权限与 AI 读取（中-高/中）**：保存提交前加版本守卫，别的会话在保存途中解绑/换库会取消写盘（不再出现「盘上已改、面板却说失败」）；`project_kb` 的 `links` 不再截断到 180 字符（长路径直接可用）；导图摘要在行边界截断并去掉残缺双链（文本摘要语义不变）；没有节点编号行但带 `# metadata` 代码块的旧导图也会被判为导图，不再把 metadata/SVG 原文当普通笔记送进模型；工具输出与上下文统一转义 `<`/`>`；扫描超限会在上下文里标记 `scanTruncated`。
- **易读性（低）**：`readNote` 拒绝非 UTF-8/含 NUL 的笔记，不再把乱码送进 AI 上下文；`store.set` 存规范化真实路径；8.3 短路径问题见下方未修项。
- **前端（高+中）**：编辑态下宿主刷新命令不再丢草稿（守卫看 `editorRef` 且 `sync` 先 `flush`）；卸载/切项目时先 flush 再释放队列；保存成功清本地草稿；草稿写入 400ms 防抖；冲突时给「用草稿重新保存（覆盖外部改动）」、失败时给「重试保存」；`NodeBar` 对锁定节点放开加子级/加同级、与画布改名双向同步；键盘删除先选中节点；切换笔记下拉用 `auto`（文本笔记直接看正文）；`loadDraft` 校验结构防白屏；管理页副标题改为「改动前自动备份，AI 只读」。
- **文案与清单（中）**：`locale/zh-CN.json` 改名 `locale/zh.json`（DSH 语言 id 是 `zh`，原名在中文界面查不到）；`package.json.files` 同步。

未修/已知：
- 含自由节点（`freeNodeTrees` 非空）的导图仍只读（例如 `提示词/视频提示词/视频.md`）。
- 8.3 短路径目录会被 `checkDirectory` 误判为链接（本机一般路径不触发）；跨平台大小写不敏感文件系统（macOS）未统一。
- 系统时钟回拨时，备份按名字时间戳排序可能把刚生成的备份当最旧删掉；备份/配置只 fsync 文件不 fsync 父目录；崩溃可能留 `.dsh-*.tmp`；删/改名笔记后旧备份分组不再清理。
- 时间/上下文所限，panel 交互的 6 条修复没有补 vm 回归用例。
- 未修（已记录，可后续处理）：`state()` 每次刷新都会全库读笔记找导图（大库会变慢）；live 会话工作目录投影为空时会回落到 DSH 进程默认目录（冷会话路径则拒绝）；上下文读取失败被静默吞掉，没有日志；配对通过的远程客户端也属于 owner，插件未限制客户端来源（已在 README 说明语义）。

## 未完成

1. **桌面端编辑 UI 未现场目视验收**：三张旧截图（[开始入口](<E:/360MoveData/Users/Administrator/Desktop/dsh知识库/DSH-开始入口.png>)、[思维导图](<E:/360MoveData/Users/Administrator/Desktop/dsh知识库/DSH-思维导图.png>)、[技能分支](<E:/360MoveData/Users/Administrator/Desktop/dsh知识库/DSH-技能分支.png>)）仍是 1.0.0 只读阶段。编辑链路（双击改名 → 保存 → 备份出现 → 冲突提示 → 草稿恢复 → 标签切图）目前由 `panel.test` 9 条 + `real-edit` 1 条覆盖，桌面端点击验收 NOT RUN（当时用户正在该窗口的其他会话里工作，未去操作窗口）。
2. **后端插件模块是否在运行中的宿主里已换新未证实**：`set_plugin` 返回 `applied` 且 fiber 为 active，但 Node ESM 模块缓存可能让 `index.mjs`/`knowledge.mjs` 仍是旧代码。若刷新窗口后面板没有「编辑」按钮或标签，退出并重开一次 DSH 即可加载新后端。
3. **Windows ACL 行为未现场验证**：文档按代码如实写了「新文件继承目录 ACL、不保留原文件专属 ACL/ADS/扩展属性」，但没有在真机带自定义 ACL/ADS 的笔记上实测。

## 下一步

1. 刷新窗口（Ctrl+R）或退出重开 DSH，在目标项目真实会话里走一遍编辑，步骤见 README「怎么用」。
2. 重拍编辑态截图替换旧图（顶部标签、节点工具条、保存状态、冲突提示）。
3. 给 panel 的刷新保护、冲突重新保存、NodeBar 同步补 vm 回归用例。
4. 若以后要支持含自由节点的导图、或 8.3 短路径，再单独处理。

## 踩过的坑

- **浏览器要求配对**，拿不到凭据，现场一律走桌面端；不要假设浏览器能直接连。
- **目录是本地 link**，安装器不接受空字符串包源；更新后要用 `set_plugin` 对实际 entryId 重新应用再复验。只改 `cordis.patch.yml` 注释不触发热重载；bundle 的 `bundles` 列表变更要重启 DSH。
- **分支展开按钮** 是 Windows `ExpandCollapsePattern`，不是 `InvokePattern`；自动化时别按 Invoke 找。
- **「选为主干」不保存绑定**：它只更新候选，必须再点「绑定到当前项目」。面板 header 的「编辑」是进入编辑模式，不是保存。
- **保存冲突不是异常路径**：`CONFLICT` 会保留草稿并把状态挂成 `conflict`，此时 `leaveEdit()` 返回 false，切换笔记/标签/搜索都会被挡住。改这块逻辑时别把 `dirty` 判断删掉，否则会丢改动。
- **导图写回是「按元数据校验后局部重写」**：`writeMap` 会先整图校验（UID、层级、textdata/linkdata 对应关系、无损往返），任何一项不满足就抛错、整次保存失败。不要为了「能存」去绕过校验或降级写出。
- **备份目录不能和知识库重叠**（`backupGroup` 会检查）；备份清理只删能重新核对字节且身份一致的 `.bak`，被占用或变成链接时留下不删，不影响已提交的保存。
- **测试要带 `--test-isolation=none`**，否则进程隔离下用例行为不同；`panel.test.mjs` 可用 `$env:DSH_MINDMAP_SAMPLE` 指向含双链的样例目录，该用例只允许 `state`/`inspect`/`preview`，不读写实际绑定。
- **实机验收时用户正在操作同一窗口**：之前截图后为页脚补了 64px 避开诊断悬浮按钮，也没重拍；后续不要抢用户窗口。
- Node 必须 ≥ 24.15.0，系统 Node 可能太旧，用 DSH 自带运行时（见下方命令）。

## 开发命令

在源码根目录用 PowerShell 跑。前端改 `panel.js` 和 `canvas.js`（以及被内联的 `autosave.js`、`editor.js`、`node-ops.js`），**不要直接改 `client.js`**。打包需要系统 `tar`。

```powershell
$node = "$env:USERPROFILE\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node build.mjs
& $node --test --test-isolation=none '*.test.mjs'
& $node build.mjs --pack
```

可选：`$env:DSH_MINDMAP_SAMPLE` 设为含双链笔记的目录绝对路径后再跑 `& $node --test --test-isolation=none panel.test.mjs`。

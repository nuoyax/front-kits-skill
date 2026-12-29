# 低代码平台使用与部署

独立工程：`lowcode-studio/`。零第三方依赖，仅需 Node.js >= 18；默认监听 `127.0.0.1:4310`，避免暴露到公网。

## 启动 / 停止

```bash
# Bash (Git Bash / macOS / Linux)
bash scripts/lowcode.sh start          # 后台启动，写入 .runtime/server.pid
bash scripts/lowcode.sh status         # 健康检查与 PID
bash scripts/lowcode.sh restart        # 重启
bash scripts/lowcode.sh stop           # 停止并清理 PID
bash scripts/lowcode.sh start 4320     # 指定端口

# Windows cmd
scripts\lowcode.bat start|stop|restart|status [port]

# 直接调用工程 CLI
node lowcode-studio/cli.js start --port 4310

# 前台运行（排查日志）
node lowcode-studio/server.js
```

服务日志位于 `lowcode-studio/.runtime/server.log`，元数据位于 `server.json`，PID 位于 `server.pid`。

## 界面设计（扁平化 · 图标优先）

参考 Webflow 左侧图标轨、Figma UI3 可折叠面板与阿里 LowCodeEngine PanelDock 模式：

- **纯图标 Dock**：最左侧 48px 图标竖条互斥切换「组件库 / 结构树 / 布局模板 / MCP」四个面板，点击当前图标收起整栏；所有工具按钮均为 28px 线性 SVG 图标，悬停或键盘聚焦 320ms 后弹出 Tooltip（显示名称，组件额外显示 `<tag>` 与中文名），无常驻冗余文字。
- **多语言 / 多平台组件库**：`public/platforms.js` 是平台注册表（HTML/CSS、Vue 3、React JSX、React TSX、Svelte、Tailwind CSS 已可用，React Native / Android Compose / iOS SwiftUI / 微信小程序 已预置组件库、状态为即将支持）。顶部「菜单 → 新建项目…」弹窗选择语言后创建空白项目，组件面板与导出目标随之切换；Vue / React 等框架平台 = 框架组件组 + 完整 HTML 元素库。扩展新平台只需在 `PLATFORMS` 里追加一条并给出 `palette`。
- **图标化组件库**：117 个 HTML 元素全部用对应的线框 SVG 图标呈现（默认 4 列纯图标网格，可一键切「列表视图」显示标签名），按 7 个类别赋予柔和分类底色（蓝/紫/绿/橙/青/粉/灰），无阴影纯扁平；按 7 个类别分组，点击分组标题整行可折叠/展开，也可用工具栏按钮展开/收起全部分组；顶部搜索框按标签或中文名实时过滤。拖拽过程中面板保持展开，不打断操作。
- **展开收起**：左侧栏、右侧属性栏均可独立收起为边缘把手；顶栏外侧两个面板图标同步控制；侧栏边缘可拖拽调节宽度；右侧属性面板内「属性 / 样式 / 画布」为纯图标页签，各分区标题可折叠（accordion）。全部折叠/宽度/视图状态持久化到 `localStorage`（`fk.ui.v1`）。
- **状态反馈**：服务连接状态为小绿点 + Tooltip，保存状态为 `✓/● + 元素数`，选中元素的 `<tag>` 与嵌套深度显示在画布栏。

## 元素边界与选中识别（嵌套场景）

编辑器用四套颜色明确区分「元素边界 / 悬停 / 父级 / 选中」，全部为纯线框、无阴影：

| 状态 | 视觉 | 说明 |
| --- | --- | --- |
| 普通元素 | 1px 灰色虚线框（每个元素默认常驻） | 让每个 HTML 元素在画布上都能找到边界，不再依赖背景色猜测位置 |
| 悬停元素 | 1px 蓝色虚线框 | 仅高亮指针下**最深**的那一个元素，不会连带父级，适合嵌套结构 |
| 父级容器 | 1px 琥珀色虚线框 + 左上角 `<tag>` 小标 | 选中嵌套元素时，用叠加层在画布最上层绘制它的祖先链（父/祖父…），即使被内容完全覆盖也清晰可见 |
| 当前选中 | 2px 蓝色实线框 + 八向缩放手柄 | 选中后边框颜色由灰/蓝虚线切换为蓝色实线；选中框作为独立叠加层绘制在所有元素之上 |

**嵌套时如何确认选中了谁**

- **面包屑选中条**：选中元素上方浮条左侧显示 `… / 父标签 / 当前标签`（最多显示最近 2 级祖先，超出用 `…` 省略），当前元素用蓝色图标 + 加粗标签标出；点击任意琥珀色祖先标签即可直接选回该父容器，再逐级向上。
- **画布栏徽标**：顶部工具栏显示 `icon <tag> · L深度`，随时提示当前元素及嵌套层级。
- **结构树与属性面板**：结构树高亮当前行并带 `L深度`、`n/N` 徽标；样式页签「层级与嵌套」列出父级标签与深度。
- 点选画布元素时始终选中最内层（最深）元素；被内容完全盖住的容器可通过面包屑祖先标签、结构树或样式面板「提升一级」操作访问。

## 交互说明

- **长按拖拽**：组件库项支持长按（触屏 220ms / 鼠标 170ms，鼠标移动超过 8px 即刻进入拖拽），带图标的浮动幽灵跟随指针；松开时按吸附结果落位。短按单击则在画布中部快速插入。
- **周边布局感知的弹性吸附**：拖拽新组件或移动已有组件时，算法从当前局部布局推导位置：
  1. 收集画布边缘/中线/安全边距、同级组件左/中/右与顶/中/下对齐锚点；
  2. 从周边相邻组件的现有间距中位数推导推荐 `gap`（12–40px，默认 20px），在投影重叠时生成「间距锚点」，使新组件自动贴合邻近行列并沿用相同间距；
  3. 强对齐阈值（默认 8px）优先于弱感知阈值（28px），参考线显示对齐对象或 `20px 间距` 标签；未命中锚点但与周边明显重叠时，沿最小穿透方向自动避让；仍未命中则按网格取整；
  4. **拖拽过程中实时对齐**：指针移动时组件本身就直接吸附到命中的锚点坐标（不是松手后才归位），选中框与参考线同步跟随，参考线标注对齐对象或 `32px 间距`；松开仅提交当前位置，不再产生额外位移。
  5. 拖拽新组件时，落位预览框同样在拖动中实时吸附到锚点位置，松手后组件出现在预览框所在处。
- **已有组件拖拽与跨容器**：画布元素光标为 `move`，同容器拖动按抓取点相对偏移保持零跳变；跨容器（含拖入/拖出容器、拖到画布顶层）自动换算相对父容器坐标，排除节点自身及子孙参与命中判断，避免容器拖动时抓到内部子元素。
- **层级与嵌套**（层叠顺序 + 父子结构两层）：
  - **选中浮条**：选中元素上方即出现「父级面包屑 + 纯图标层级条」——左侧 `… / 父标签 / 当前标签`（点击琥珀色父级标签可切换选中该容器），随后是「置底 / 下移一层 / 上移一层 / 置顶」图标按钮，右侧徽标显示 `n/N 层 · L深度`；浮条位置自动收拢在画布内（元素贴近顶边时翻到元素下方），置底/置顶在边界处自动禁用。
  - **样式页签「层级与嵌套」分区**：同样四个图标按钮 + 「层叠位置」数字（1=最底，可直接改序号）+ 手动 `z-index` + 父级/深度信息 + 「提升一级」「移入相邻容器」。
  - **结构树（Dock「结构」，快捷键 `Z`）**：按**顶层在上**的层级顺序展示（与 Figma 图层面板一致），每行显示折叠箭头、元素图标、`<tag>`、文本、`L深度` 徽标与 `n/N` 层叠徽标；容器可逐级折叠/展开，工具条可一键展开/收起全部；行悬停出现置顶/置底/提升一级快捷图标。
  - **结构树拖拽调整层级**：按住行拖动，拖到某行上 30% = 插到其前（更上层），下 30% = 插到其后（更下层），中间 50% = 放入该容器内部；拖到树底部的「移到顶层末尾」虚线区 = 提升为顶层节点。移动/嵌套时自动把坐标换算到新父级的相对坐标系（保持视觉位置，超出边界时收拢到容器内），禁止拖入自身或子孙。
  - **快捷键**：`]` 上移一层、`[` 下移一层、`Shift+]` 置顶、`Shift+[` 置底。
  - **层叠模型**：同级数组顺序即 DOM 顺序即层叠顺序（后 = 更靠上），画布渲染、点选命中（`containerAtPoint`）与导出（HTML/Vue/React/Svelte/Tailwind 及 `generate.py`）统一按同一规则排序：手填 `z-index` 优先，否则按尺寸顺序；用层级按钮重排时若同级存在显式 `z-index` 会自动同步为连续值，保证数据、画面、导出三处一致。
  - **撤销/重做**：层级调整、拖拽嵌套、提升一级等操作均进入撤销栈（`Ctrl+Z` / `Ctrl+Y`），可完整回退数据与坐标。
- **背景色与颜色板**：无内联背景的组件在编辑画布上有极淡蓝色底纹便于辨识边界（仅编辑态，不写入导出代码）；样式面板中「背景色 / 文字色 / 边框色」均为系统色板（`input[type=color]`）+ 十六进制文本框 + 清除按钮，三者实时双向同步。
- **属性编辑**：右侧「属性 / 样式 / 画布」三个图标页签，分区可折叠；结构树位于左侧 Dock 的「结构」面板。可改 HTML 标签、文本、原始 HTML、HTML 属性（含自定义键/值）、i18n 键名、X/Y/W/H、颜色、字号、边框、圆角、内边距、自定义 CSS；支持八向缩放手柄、双击改文本、图标化层级操作（置顶/置底/上移/下移）、提升/移入容器、复制、删除。
- **快捷键**：`A` 组件库、`Z` 结构树、`T` 布局模板、`M` MCP 实时绘制、`Esc` 收起左栏、`Ctrl+B` 左栏显隐、`Ctrl+Shift+B` 右栏显隐、`Ctrl+\` 全部收起/恢复；`[` / `]` 下移 / 上移一层、`Shift+[` / `Shift+]` 置底 / 置顶；`Ctrl+Z` 撤销、`Ctrl+Y`/`Ctrl+Shift+Z` 重做、`Ctrl+D` 复制、`Delete` 删除、方向键微调 1px（`Shift` 10px）、`Ctrl+S` 保存到服务端。
- **导出**：「导出 JSON」下载 `project.json`；「导出代码」按所选语言下载单文件；「生成命令」复制 `generate.py` 调用命令；服务端 `POST /api/export` 直接产出完整多语言 Vite 工程。

## MCP 实时绘制（LLM 调用 MCP → 画布逐个画出元素）

低代码平台同时提供 MCP 服务：LLM 通过 MCP 工具逐个绘制元素，编辑器画布实时呈现。

- **接入方式**：stdio `node lowcode-studio/mcp.js --port 4310`（`mcp.js` 会自动拉起未运行的低代码服务）；或 Streamable HTTP `POST http://127.0.0.1:4310/mcp`。左侧 Dock 第 4 个面板（快捷键 `M`）一键复制两种配置并提供「演示实时绘制」按钮。
- **15 个工具**：`canvas_reset` / `canvas_add_node` / `canvas_add_nodes` / `canvas_update_node` / `canvas_layout` / `canvas_remove_node` / `canvas_select` / `canvas_get_state` / `canvas_commit` / `canvas_list_templates` / `canvas_load_template` / `canvas_list_projects` / `canvas_load_project` / `canvas_set_i18n` / `canvas_export`。
- **实时体验**：`canvas_add_node` 省略 `x/y` 时由布局引擎流式排布（`layout.js`），并入画布时播放擦除落笔 + 蓝色描边墨迹与 `<tag>` 标签、自动滚动到可见区；`canvas_layout` 的 column/row/grid 重排与 `canvas_update_node` 的几何变更用 FLIP 补间动画；`canvas_select` 高亮脉冲。
- **撤销语义**：`canvas_reset` 记录绘制前快照，`canvas_commit` 将整次绘制合并为一步撤销（`Ctrl+Z` 一次回到生成前），之后可继续手工编辑、保存、导出多语言工程。
- 详见 `references/mcp.md`。

## HTTP API

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/health` | 健康检查，返回 `ok/port/pid/uptime/live/sse` |
| `GET /api/templates` | 返回 `{catalog, templates}`，优先读取 `../assets/templates/`，否则读取离线 `public/templates.json` |
| `GET /api/projects` | 列出已保存项目名 |
| `GET /api/projects/:name` | 读取项目 Schema |
| `PUT /api/projects/:name` | 保存项目 Schema 到 `data/projects/<name>.json` |
| `DELETE /api/projects/:name` | 删除项目 |
| `POST /api/export` | 请求体 `{document?, lang?, locales?, title?, output?}`，调用 `scripts/generate.py` 生成工程目录；省略 `document` 导出当前实时画布，传 `locales` 生成多语言 |
| `GET /api/canvas/stream` | SSE 实时画布事件流（供编辑器逐元素绘制） |
| `GET /api/canvas/state` / `POST /api/canvas/{reset,add-node,add-nodes,update-node,remove-node,layout,select,commit,i18n,load-template,demo}` | 实时画布会话 API（MCP 工具的底层） |
| `GET /api/canvas/mcp-config` | 返回 stdio 命令、HTTP 端点与工具清单 |
| `POST /mcp` | MCP over HTTP（JSON-RPC 2.0） |

## 独立部署

将 `lowcode-studio/` 单独复制到任意目录即可运行：模板自动回退到内置的 `public/templates.json`；若需要服务端完整工程导出，把上层 `scripts/generate.py` 一并带上，或仅使用浏览器端「导出 JSON / 导出代码」功能。

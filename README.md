# Front Kits

前端页面模板快速生成 + 独立低代码可视化搭建平台 + MCP 实时绘制（LLM 逐个元素画到画布）。

一套统一的 JSON 页面 Schema（`project.json`）打通三条路径：**模板 CLI 生成**、**低代码拖拽搭建**、**LLM 通过 MCP 实时绘制**，并可导出为 HTML / Vue 3 / React JSX / React TSX / Svelte / Tailwind 多语言前端工程。零第三方依赖，只需要 Python 3 与 Node.js >= 18。

## 功能特性

- **7 套布局模板**：企业官网 `landing`、后台管理 `admin`、数据看板 `dashboard`、博客 `blog`、作品集 `portfolio`、登录页 `login`、文档页 `docs`，均内置中英文 i18n 词典。
- **多语言目标输出**：`--lang html|vue|react|tsx|svelte|tailwind`，`--locales zh-CN,en-US` 生成 `locales/*.json` 词典与语言切换条；框架目标输出可直接 `npm run dev` 的最小 Vite 工程。
- **低代码平台 `lowcode-studio/`**：独立工程、零依赖 Node HTTP 服务，`start / stop / restart / status` 随时启停（默认 `127.0.0.1:4310`）。
  - 扁平化、图标优先 UI：左侧纯图标 Dock 互斥切换「组件 / 结构 / 模板 / MCP」面板，属性分组可折叠，支持拖拽分隔条调宽与状态记忆。
  - 117 个 HTML 元素组件：结构、标题文本、表单、媒体、列表表格、链接与元信息，可搜索、可折叠。
  - **长按拖住 → 拖到画板 → 松开贴入**：触屏 220ms / 鼠标 170ms 长按，拖拽时显示浮层与落位预览框。
  - **拖拽过程中实时吸附对齐**：锚点参考线 + 同级边缘/中心 + 间距中位数推理 + 重叠避让，元素边拖边吸，松开只提交位置。
  - **层级与嵌套**：置顶/上移/下移/置底、z-index、父子嵌套、结构树拖拽重排与拖入容器；统一层叠顺序作用于画布、命中与全部导出目标。
  - **元素边界与选中识别**：常驻 1px 虚线框、悬停蓝色虚线、选中 2px 蓝实线、祖先链琥珀虚线 + `<tag>` 标签，选中浮条带面包屑与 `n/N · L深度` 徽标。
  - **属性与样式编辑**：标签、文本、HTML、attrs、自定义属性、i18n 键、坐标宽高、颜色板、常用样式与自定义 CSS；八向缩放手柄、撤销/重做、键盘微调。
  - **项目存取与导出**：服务端保存项目、下载 `project.json`、导出单文件代码，`/api/export` 直接调用生成器输出多语言工程。
- **MCP 实时绘制**：低代码平台自带 MCP 服务（stdio 与 HTTP 双通道，11 个 `canvas_*` 工具）。LLM 每调用一次 `canvas_add_node`，已打开的编辑器画布立刻以「擦除落笔 + 蓝色描边墨迹 + `<tag>` 标签」把元素逐个画出来；`canvas_layout` / `canvas_update_node` 以 FLIP 补间实时重排；`canvas_commit` 把整次绘制合并为一步撤销，之后可继续人工编辑。

## 目录结构

```text
.
├── SKILL.md                     # Skill 入口说明（决策流、命令、能力总览）
├── README.md
├── assets/templates/            # 7 套页面模板 + catalog.json 索引（含 i18n 词典）
├── references/
│   ├── templates.md             # 模板字段与新增模板方法
│   ├── export-targets.md        # 各导出目标的工程结构与差异
│   ├── lowcode.md               # 低代码平台使用、交互与 HTTP API
│   └── mcp.md                   # MCP 工具、SSE 事件、实时画布 API
├── scripts/
│   ├── generate.py              # CLI 生成器（--template / --from-json / --lang / --locales）
│   ├── lowcode.sh / lowcode.bat # 低代码服务启停脚本（start|stop|restart|status）
│   └── sync_skill.py            # 同步到用户级 skill 目录并生成离线模板副本
└── lowcode-studio/              # 独立低代码平台工程（零依赖 Node）
    ├── server.js                # HTTP 服务 + 实时画布会话 + SSE + /mcp 端点
    ├── layout.js                # 流式自动排布、祖先撑高、column/row/grid 布局
    ├── mcp-core.js              # MCP 工具定义与 JSON-RPC 2.0 处理（stdio/HTTP 共用）
    ├── mcp.js                   # MCP stdio 入口（服务未启动时自动后台拉起）
    ├── cli.js                   # 后台启停 CLI
    └── public/                  # 编辑器前端（原生 JS，无构建）
        ├── index.html / styles.css
        ├── editor.js / exporter.js / elements.js / icons.js
        └── templates.json       # 离线模板副本
```

## 快速开始

环境：Python 3.9+、Node.js 18+（仅低代码服务与 MCP 需要）。

### 1. 用模板生成前端工程

```bash
# 查看全部模板与可导出语言
python scripts/generate.py --list

# 用默认模板生成 HTML（含中英文词典）
python scripts/generate.py --template landing --lang html --locales zh-CN,en-US -o ./output/landing-html

# 生成 Vue 3 / React TSX / Svelte / Tailwind 工程
python scripts/generate.py --template admin --lang vue -o ./output/admin-vue
python scripts/generate.py --template login --lang tsx -o ./output/login-tsx

# 从低代码导出的 project.json 生成任意语言工程
python scripts/generate.py --from-json ./my-page.project.json --lang react -o ./output/my-react
```

HTML 产物双击即可打开；框架产物进入输出目录执行 `npm install && npm run dev`。

### 2. 启动低代码平台

```bash
bash scripts/lowcode.sh start      # 后台启动，默认 http://127.0.0.1:4310
bash scripts/lowcode.sh status     # 查看状态
bash scripts/lowcode.sh restart
bash scripts/lowcode.sh stop
# Windows cmd: scripts\lowcode.bat start|stop|restart|status [port]
# 直接使用工程 CLI: node lowcode-studio/cli.js start --port 4310
# 前台运行调试: node lowcode-studio/server.js
```

打开 `http://127.0.0.1:4310`：左侧选模板或从组件库长按拖入元素，拖拽过程中自动吸附对齐，右侧编辑属性与样式，顶栏保存 / 导出 JSON / 导出代码。

常用快捷键：`A` 组件库、`Z` 结构树、`T` 模板、`M` MCP 面板、`Esc` 收起左栏、`Ctrl+B` / `Ctrl+Shift+B` 左右栏显隐、`[` / `]` 下移 / 上移一层、`Shift+[` / `Shift+]` 置底 / 置顶、`Ctrl+Z` / `Ctrl+Y` 撤销重做、`Ctrl+D` 复制、`Delete` 删除、方向键微调 1px（`Shift` 10px）、`Ctrl+S` 保存。

### 3. 接入 LLM：通过 MCP 实时绘制

服务启动后，MCP 有两种接入方式：

**stdio（Claude Desktop / Cursor / WorkBuddy 等 MCP 客户端）**

```json
{
  "mcpServers": {
    "front-kits-lowcode": {
      "command": "node",
      "args": ["<项目目录>/lowcode-studio/mcp.js", "--port", "4310"],
      "env": { "FK_PORT": "4310" }
    }
  }
}
```

`mcp.js` 会自动探测服务，未启动时在后台拉起，因此只需配置这一条。

**HTTP（Streamable HTTP 客户端或脚本）**

```bash
curl -s http://127.0.0.1:4310/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"canvas_reset","arguments":{"name":"Demo"}}}'
```

**11 个 MCP 工具**

| 工具 | 作用 |
| --- | --- |
| `canvas_reset` | 清空画布，开始一次新的实时绘制会话 |
| `canvas_add_node` | 添加并立即画出元素（省略 `x/y` 自动流式排布） |
| `canvas_add_nodes` | 批量逐个绘制（按 `stagger` 毫秒间隔依次落笔） |
| `canvas_update_node` | 修改文字/样式/属性/坐标/尺寸，画布补间过渡 |
| `canvas_layout` | 对容器子元素重新布局（`column` / `row` / `grid`）并实时补间 |
| `canvas_remove_node` | 删除元素及其子元素 |
| `canvas_select` | 选中并高亮元素（脉冲光圈 + 滚动定位） |
| `canvas_get_state` | 读取当前实时画布 Schema |
| `canvas_commit` | 结束会话，把整次绘制收拢为一步撤销 |
| `canvas_list_templates` | 列出默认布局模板 |
| `canvas_load_template` | 以默认模板为底稿载入画布 |

推荐给 LLM 的提示词：

```text
用 front-kits-lowcode 的 MCP 工具在画布上实时绘制一个 SaaS 落地页：
1. canvas_reset 开新画布；
2. 按视觉顺序从上到下逐个调用 canvas_add_node（省略 x/y 自动流式排布），每个元素给 tag / text / w / style；
3. 需要并排的按钮或卡片：先画父容器 div，再用 parentId 画子元素，然后 canvas_layout(mode=row/grid) 实时排成一行；
4. 最后 canvas_commit。
```

无需 LLM 也可以体验：打开编辑器左侧 Dock 第 4 个插头图标（或按 `M`），点击「演示实时绘制」，平台会调用 `/api/canvas/demo` 依次画出导航、标题、段落、按钮组、特性卡片与页脚，并演示 `layout row` 实时重排、选中高亮与提交撤销。

## 导出目标

| `--lang` | 产物 | 说明 |
| --- | --- | --- |
| `html` | 单文件页面 + `locales/*.json` | 原生 HTML/CSS/JS，表单与交互脚本内联，双击可开 |
| `vue` | Vue 3 + Vite 工程 | `<script setup>` 单文件组件 |
| `react` | React 18 + Vite 工程（JSX） | 函数组件 |
| `tsx` | React 18 + Vite 工程（TSX） | TypeScript 类型化组件 |
| `svelte` | Svelte + Vite 工程 | 单文件组件 |
| `tailwind` | HTML + Tailwind CSS 工程 | 原子类输出 |

所有目标统一遵循 `zIndex` 稳定排序的层叠顺序，并附带 `project.json` 以便回灌低代码平台继续编辑。

## 页面 Schema

```json
{
  "schemaVersion": 1,
  "key": "custom",
  "name": "未命名页面",
  "canvas": { "width": 1200, "height": 900, "background": "#ffffff" },
  "i18n": { "zh-CN": {}, "en-US": {} },
  "nodes": [
    {
      "id": "n_xxx", "tag": "h1", "label": "主标题", "text": "标题文案",
      "x": 32, "y": 40, "w": 760, "h": null,
      "style": { "fontSize": "44px", "color": "#0f172a" },
      "attrs": {}, "i18nKey": "hero.title", "children": []
    }
  ]
}
```

同级 `nodes` 数组顺序即 DOM 顺序与层叠顺序；`x/y/w/h` 为相对父容器的坐标尺寸；`i18nKey` 关联 `i18n` 词典。

## 开发与验证

```bash
# 语法检查
python -m py_compile scripts/generate.py
node --check lowcode-studio/server.js && node --check lowcode-studio/layout.js \
  && node --check lowcode-studio/mcp-core.js && node --check lowcode-studio/mcp.js \
  && node --check lowcode-studio/public/editor.js

# 同步到用户级 skill 安装目录（~/.workbuddy/skills/front-kits）并更新离线模板副本
python scripts/sync_skill.py
```

更详细的说明见 `SKILL.md` 与 `references/` 下的文档：`templates.md`、`export-targets.md`、`lowcode.md`、`mcp.md`。

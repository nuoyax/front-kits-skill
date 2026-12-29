---
name: front-kits
description: 根据多套常见网页布局模板快速生成前端页面，或通过独立低代码可视化平台拖拽搭建页面并导出多语言前端代码。适用于用户提到「前端模板生成」「网页布局模板」「低代码搭建」「拖拽 HTML 元素」「锚点线自动对齐」「启动/停止低代码服务」「生成 Vue/React/TSX/Svelte/Tailwind 页面」「多语言前端」「MCP」「LLM 实时绘制/实时布局」「AI 生成页面并逐个元素画到画布」「Stitch 式生成 UI」「AI 做海报/主视觉/菜单/App 界面/数据看板/品牌规范」等场景。本 skill 自带独立低代码平台工程 lowcode-studio/（零依赖 Node 服务，内置 MCP 服务与 AI 艺术指导引擎）与统一页面 Schema，支持模板生成与可视化编辑闭环。每次触发先询问项目模式（已有项目 / 新建项目）再继续。
agent_created: true
---

# Front Kits - 前端模板生成与低代码搭建

## Overview

Front Kits 提供两条互补路径生成前端页面：

1. **模板快速生成**：从 7 套常见布局模板中一键生成可直接运行的前端工程，支持 HTML / Vue 3 / React JSX / React TSX / Svelte / Tailwind CSS，并可输出多语言 i18n 词典。
2. **低代码自定义搭建**：启动独立低代码服务，在可视化画板中长按拖拽全部 HTML 元素、智能锚点线自动对齐、编辑元素属性与 CSS、保存项目并导出代码。

两条路径共用同一份 JSON 页面 Schema（`project.json`），低代码导出的项目可直接交给命令行生成器输出任意语言前端工程。

## Project Mode Gate（每次触发必做）

**每次触发本 skill，第一件事必须询问用户：「已有项目还是新建项目？」**，得到明确答复后再进入下面的决策流，不要替用户假设。

- **新建项目** → 先让用户选择目标语言 / 平台（低代码平台的新建项目对话框里选择：HTML/CSS、Vue 3、React JSX、React TSX、Svelte、Tailwind CSS；Android / React Native / iOS / 微信小程序已预置专属组件库、导出后续接入），组件面板会切换为该平台专属组件库（框架平台同时保留完整 HTML 元素）；然后用模板生成新目录 / `canvas_reset` 开新画布 / 从零搭建，不读取、不覆盖任何已有产物。
- **已有项目** → 先确认当前状态：低代码平台用 `canvas_get_state` 或 `canvas_list_projects` + `canvas_load_project`，命令行侧读取已有 `project.json` 或输出目录；再在现有内容上 `canvas_update_node` / `canvas_add_node` / `canvas_layout` 或重新生成。**不要调用 `canvas_reset`**，避免抹掉已有成果。

这条规则已在当前会话生效，并作为本 skill 的常驻约束写入 `SKILL.md`，安装后对新会话同样有效。

## Decision Flow

- 用户描述明确的内容类型且匹配现有布局（官网、后台、看板、博客、作品集、登录页、文档页）→ 优先用 `scripts/generate.py --template <key>` 快速生成，再按需改文案/配色。
- 用户要求自由搭建、拖拽元素、对齐吸附、可视化调属性 → 启动 `lowcode-studio` 服务，打开画板；完成后导出 `project.json`，再调用生成器输出目标语言。
- 用户要求同时具备两者 → 先载入最接近的默认模板作为起点，在低代码画板里微调，再导出多语言工程。
- 用户要求「启动/停止/重启/查看服务」→ 使用 `scripts/lowcode.sh`（Git Bash / macOS / Linux）、`scripts/lowcode.bat`（Windows）或 `node lowcode-studio/cli.js <start|stop|restart|status>`。
- 用户要求「配合 LLM / AI 实时生成页面 / 逐个元素画出来 / 实时布局」→ 启动低代码服务后，让 LLM 通过平台自带的 MCP 服务（stdio `node lowcode-studio/mcp.js`，或 HTTP `POST http://127.0.0.1:4310/mcp`）调用 `canvas_*` 工具：`canvas_reset` → 逐个 `canvas_add_node` → `canvas_layout` / `canvas_update_node` → `canvas_commit`，画布会实时把每个元素画出来；详见 `references/mcp.md`。
- 用户要求「AI 生成 UI / 做一张海报 / 官网 / App 界面 / 数据看板 / 菜单 / 品牌规范」→ 用 MCP `ui_generate({prompt, kind?})` 或 AI 面板：先做艺术指导（作品形态 `poster/landing/app/dashboard/menu/editorial/brand`、25 套色板、6 种字体气质、4 种装饰母题、构图变体），再由 LLM（或离线引擎）流式输出 NDJSON 区块并逐元素画到画布；`ui_refine({instruction})` 可换色板/换肤/增删区块。详见 `references/stitch.md`。

## Quick Commands

所有命令均在工作区根目录（skill 包根目录）执行；安装到 `~/.workbuddy/skills/front-kits/` 后亦可在该目录执行。

```bash
# 列出全部模板与语言
python scripts/generate.py --list

# 用默认模板生成 HTML（含中英文词典）
python scripts/generate.py --template landing --lang html --locales zh-CN,en-US -o ./output/landing-html

# 生成 Vue 3 / React TSX / Svelte / Tailwind 工程
python scripts/generate.py --template admin --lang vue -o ./output/admin-vue
python scripts/generate.py --template login --lang tsx -o ./output/login-tsx

# 从低代码项目 JSON 生成任意语言工程
python scripts/generate.py --from-json ./my-page.project.json --lang react -o ./output/my-react

# 启动 / 停止 / 重启 / 查看低代码服务（默认 127.0.0.1:4310）
bash scripts/lowcode.sh start
bash scripts/lowcode.sh status
bash scripts/lowcode.sh restart
bash scripts/lowcode.sh stop
# Windows cmd: scripts\lowcode.bat start|stop|restart|status
# 指定端口: bash scripts/lowcode.sh start 4320

# 将本工作区改动同步到用户级 skill 安装目录
python scripts/sync_skill.py
```

## Templates

| key | 名称 | 画布 | 典型场景 |
| --- | --- | --- | --- |
| `landing` | 企业官网着陆页 | 1200×960 | 产品官网、活动推广页 |
| `admin` | 后台管理框架 | 1440×900 | 中后台、运营系统 |
| `dashboard` | 数据看板 | 1440×900 | 指标监控、运营大屏 |
| `blog` | 博客 / 文章页 | 1200×1100 | 文章、评论、侧栏目录 |
| `portfolio` | 作品集卡片网格 | 1200×1080 | 个人展示、案例集 |
| `login` | 登录 / 注册页 | 1200×720 | 账号认证表单 |
| `docs` | 文档 / 帮助中心 | 1280×900 | 技术文档、搜索与目录 |

模板定义位于 `assets/templates/*.json`，`catalog.json` 为索引。修改或新增模板时，只需新增 JSON 并在 `catalog.json` 中登记，再运行 `python scripts/sync_skill.py` 同步离线副本 `lowcode-studio/public/templates.json`。

## Export Targets

`--lang` 支持 `html`、`vue`、`react`、`tsx`、`svelte`、`tailwind`；`--locales zh-CN,en-US` 生成 `locales/*.json` 词典与语言切换条。框架目标输出完整 Vite 最小工程（package.json / vite.config.js / index.html / src/*），并附带 `project.json` 以便回灌低代码平台继续编辑。

## Low-Code Studio

独立工程位于 `lowcode-studio/`，零外部依赖（仅 Node.js >= 18）：

- **扁平化图标优先界面**：顶栏与工具栏全部图标化，117 个 HTML 元素以线框图标呈现（悬停显示标签名与中文名），支持图标/列表视图切换；左侧纯图标 Dock 互斥切换「组件 / 结构 / 模板」面板，左右面板与属性分组均可独立展开收起，状态自动记忆，支持拖拽分隔栏调宽。
- 组件库覆盖全部 HTML 元素（结构、标题文本、表单、媒体、列表表格、链接与元信息），按标签搜索，分组可折叠。
- **长按拖住 → 松开贴到画板**：触屏长按 220ms / 鼠标长按 170ms（鼠标移动超阈值可直接拖），拖拽时显示浮层与落位预览框。
- **拖拽过程中实时对齐**：综合画布锚点、同级组件边缘/中心与相邻间距中位数推导推荐 gap；指针移动时组件本身即吸附到锚点、参考线实时显示对齐对象或 `32px 间距`，支持强弱阈值与自动避让重叠，松开仅提交当前位置、不发生位移；已有组件可自由拖动并跨容器换算相对坐标。
- **元素边界与选中识别**：每个元素默认带 1px 灰色虚线框；悬停为蓝色虚线（仅最深元素）、选中为 2px 蓝色实线、嵌套父级为琥珀色虚线并带 `<tag>` 标签。选中浮条左侧显示 `… / 父标签 / 当前标签` 面包屑，点击父级标签可切换到该容器，右侧为置顶/上移/下移/置底图标与 `n/N · L深度` 徽标；画布栏同步显示 `<tag> · L深度`。详情见 `references/lowcode.md`「元素边界与选中识别」。
- **层级与嵌套**：选中元素浮条提供置顶/上移/下移/置底图标按钮与 `n/N 层 · L深度` 徽标；「结构」面板按顶层在上的顺序展示完整层级（含折叠、深度与层叠徽标），可拖拽重排、拖入容器、拖到树底提升为顶层；样式页签提供层级分区（层叠位置序号、z-index、提升一级/移入相邻容器）；快捷键 `[`/`]`、`Shift+[`/`Shift+]`。画布渲染、点选命中与全部导出目标统一遵循同一层叠顺序。
- **属性编辑**：标签、文本、原始 HTML、HTML 属性、自定义属性、i18n 键名、坐标宽高、颜色板、常用样式与自定义 CSS；支持双击改文本、八向缩放手柄、撤销/重做、键盘微调、结构树、画布尺寸与背景设置。
- **存取与导出**：服务端保存项目到 `lowcode-studio/data/projects/`，浏览器可直接下载 `project.json` 或单文件代码；`/api/export` 可调用生成器输出完整多语言工程。
- **MCP 实时绘制（LLM 调用 MCP → 逐个元素画出）**：平台自带 MCP 服务（18 个工具：`canvas_reset / canvas_add_node / canvas_add_nodes / canvas_update_node / canvas_layout / canvas_remove_node / canvas_select / canvas_get_state / canvas_commit / canvas_list_templates / canvas_load_template / canvas_list_projects / canvas_load_project / canvas_set_i18n / canvas_export / ui_generate / ui_refine / ui_stop`），stdio 入口 `lowcode-studio/mcp.js`（自动拉起服务），同时暴露 HTTP `POST /mcp`。LLM 每调用一次 `canvas_add_node`，编辑器经 SSE 立即用「擦除落笔 + 蓝色描边墨迹」把元素画到画布并自动滚动；省略 `x/y` 由布局引擎流式排布，`canvas_layout`（column/row/grid）与 `canvas_update_node` 用 FLIP 补间实时重排；`canvas_commit` 把整次绘制合并为一步撤销。左侧「MCP」面板（快捷键 `M`）可复制配置、查看工具清单，并有「演示实时绘制」按钮无需 LLM 即可预览完整效果。
- **Stitch 式 AI 艺术指导（AI 面板，快捷键 `I`）**：不是套模板，而是像设计师一样先定作品形态与基调再构图——`ui_generate` 支持 7 种形态（海报 `poster` / 官网 `landing` / App `app` / 数据面板 `dashboard` / 菜单 `menu` / 专栏 `editorial` / 品牌规范 `brand`），25 套色板（极简/科技/深色/温暖/奢华/活泼/清新/企业/复古/riso/霓虹/黑白/纸感/落日/午夜/钴蓝/森系/抹茶/香芋/玫瑰/海盐/冰川等）、6 种字体气质、4 种装饰母题、23 种区块与多种构图变体（巨字海报、跑马灯、便当格、瀑布流画廊、图文分栏、菜单价目、步骤、KPI、手机/仪表盘/图表/代码 HTML 样机、品牌色卡、引言）；LLM 流式输出 NDJSON 区块，平台即时编译并逐元素画到画布，`ui_refine` 可换色板/换肤/增删区块。未配置 LLM 时由离线艺术指导引擎按 brief 语义选色板与构图（同 brief 可复现、不同 brief 有变化）。详见 `references/stitch.md`。

详见 `references/lowcode.md`、`references/mcp.md`、`references/templates.md`、`references/export-targets.md`。

## Closed-Loop Workflow

1. 启动低代码服务并打开 `http://127.0.0.1:4310`，选择默认模板或拖入 HTML 元素，利用锚点线对齐并编辑属性。
2. 点击「保存」写入服务端，或点击「导出 JSON」得到 `project.json`。
3. 运行 `python scripts/generate.py --from-json <project.json> --lang <目标语言> --locales zh-CN,en-US -o <输出目录>`。
4. 将输出目录交给用户直接运行（HTML 双击打开；框架工程执行 `npm install && npm run dev`）。

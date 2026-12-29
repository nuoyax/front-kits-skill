# MCP 实时绘制（LLM → MCP → 逐个元素画出）

低代码平台自带 MCP 服务，按 Google Stitch 的思路支持两条「边生成边画」路径（详见 `references/stitch.md`）：

1. **Stitch 式艺术指导生成**：`ui_generate({prompt, kind?})` 一句话，平台先做艺术指导（作品形态、25 套色板、字体气质、装饰母题、构图变体），再让 LLM（或离线引擎）流式输出 NDJSON 区块，**每个区块一到就立即编译并逐个元素画到画布**；`ui_refine({instruction})` 在原地换色板 / 换肤 / 重绘 / 增删区块；`ui_stop` 随时停止。产物可以是海报、官网、App 界面、数据面板、菜单、专栏或品牌规范，而不只是落地页。
2. **逐元素手绘**：LLM 像人一样逐个调用 `canvas_add_node` 把元素画到画布上——每调一次，正在打开的编辑器画布立刻出现描边动画 + 擦除式落笔；`canvas_layout` / `canvas_update_node` 则以补间动画实时重排。

```
LLM  ⇄  MCP 客户端
          │ stdio: node lowcode-studio/mcp.js     │ 或 HTTP: POST http://127.0.0.1:4310/mcp
          ▼
    mcp-core.js（18 个工具，JSON-RPC 2.0）
          │ /api/canvas/*                        │ /api/ai/*（ui_generate / ui_refine / ui_stop）
          ▼                                       ▼
    server.js（live 画布会话 + 布局引擎 layout.js）  ui-gen.js ──► llm.js（OpenAI 兼容流式）
          │                                       │        └──► ui-planner.js（离线设计引擎）
          │                                       ▼
          │                            design-compiler.js（NDJSON 设计 DSL → 带坐标节点树）
          ▼ SSE /api/canvas/stream
    浏览器编辑器（editor.js：逐个元素绘制动画、FLIP 补间、自动滚动、撤销合并、AI 时间线面板）
```

## 两种接入方式

服务运行中（`bash scripts/lowcode.sh start`，默认 4310）：

**1. stdio（Claude Desktop / Cursor / WorkBuddy 等通用）**

```json
{
  "mcpServers": {
    "front-kits-lowcode": {
      "command": "node",
      "args": ["<skill 目录>/lowcode-studio/mcp.js", "--port", "4310"],
      "env": { "FK_PORT": "4310" }
    }
  }
}
```

`mcp.js` 启动时会探测 `/api/health`，若低代码服务没在运行会自动后台拉起（日志写在 `lowcode-studio/.runtime/mcp-server.log`），因此客户端只需配置这一条即可。

**2. HTTP（支持 Streamable HTTP 的客户端 / 自己写脚本）**

- 端点：`POST http://127.0.0.1:4310/mcp`，请求体为 JSON-RPC 2.0（单条或批量），响应为 JSON。
- `GET /mcp` 返回 405 使用提示。
- `GET /api/canvas/mcp-config` 可拿到当前 stdio 命令、HTTP 地址与工具清单（编辑器左侧「MCP」面板就是读这个接口）。

## MCP 工具

| 工具 | 作用 | 关键参数 |
| --- | --- | --- |
| `canvas_reset` | 清空画布开始一次新的绘制会话 | `name? width? height? background? stagger?` |
| `canvas_add_node` | 添加并**立即画出**一个元素，返回 `id` 与最终坐标 | `tag`（必填）`text? html? x? y? w? h? style? attrs? parentId? label? i18nKey?` |
| `canvas_add_nodes` | 批量逐个绘制（服务端按 `stagger` 毫秒间隔依次落笔） | `nodes[] parentId? gap? stagger?` |
| `canvas_update_node` | 改文字/样式/属性/坐标/尺寸，画布平滑补间 | `id` + 任意节点字段 |
| `canvas_layout` | 对容器子元素重新自动布局并补间 | `parentId? mode(column/row/grid) gap? padding? columns? align?` |
| `canvas_remove_node` | 删除元素及子元素 | `id` |
| `canvas_select` | 选中并高亮元素（脉冲光圈 + 滚动定位） | `id` |
| `canvas_get_state` | 读取当前实时画布 Page Schema（相对父级坐标） | — |
| `canvas_commit` | 结束会话，把整次绘制收拢为**一步撤销** | `label?` |
| `canvas_list_templates` | 列出默认布局模板 | — |
| `canvas_load_template` | 以默认模板为底稿载入实时画布 | `key` |
| `canvas_list_projects` | 列出服务端已保存的项目名（已有项目路径第一步） | — |
| `canvas_load_project` | 载入已保存项目到实时画布继续编辑，**不清空**已有成果 | `name` |
| `ui_generate` | **Stitch 式艺术指导生成**：prompt → 判断形态/选色板/定构图 → 流式区块 → 逐个元素实时画出，阻塞至完成 | `prompt`（必填）`kind?`（`poster`/`landing`/`app`/`dashboard`/`menu`/`editorial`/`brand`，省略自动判断）`name? platform? width? style? theme? engine? stagger? sectionDelay?` |
| `ui_refine` | **迭代修改**当前 AI 生成页：换肤 / 原地重绘区块 / 增删区块并补间 | `instruction`（必填）`engine? stagger?` |
| `ui_stop` | 停止进行中的生成或微调（已画部分保留并合并为一步撤销） | — |
| `canvas_set_i18n` | 写入某语言的翻译词典（合并进 `doc.i18n[locale]`） | `locale` `entries{key:text}` |
| `canvas_export` | 导出可运行前端工程；传 `locales` 即生成多语言站点 | `lang? locales? title? output?` |

`style` 使用 camelCase（如 `{fontSize:"32px",color:"#0f172a"}`）；`img` 未给 `src` 时自动填充占位图；各标签有内置默认尺寸与基础样式（标题字号、按钮主色、容器卡片样式等）。

## 多语言生成

多语言由三层配合完成：**节点 `i18nKey` + `doc.i18n` 词典 + 导出时传 `locales`**。

1. 给需要翻译的文本节点加 `i18nKey`（如 `canvas_add_node {tag:"h1", text:"购买", i18nKey:"hero.buy"}`）。
2. 调 `canvas_set_i18n` 写入各语言词条：`{locale:"zh-CN", entries:{"hero.buy":"购买"}}`、`{locale:"en-US", entries:{"hero.buy":"Buy"}}`，字典顺序即语言顺序（第一个是默认语言）。
3. `canvas_export {lang:"html", locales:["zh-CN","en-US"]}` 或 `POST /api/export` 带 `locales` 参数，生成：
   - `locales/zh-CN.json`、`locales/en-US.json` 词典文件；
   - 文本节点上的 `data-i18n="key"` 标记；
   - 页面右下角语言切换条 + `script.js` 里的 `window.FK_I18N.applyLocale()` 运行时（点击按钮 `fetch` 对应词典并替换文本、更新 `<html lang>`）。
4. 命令行等价写法：`python scripts/generate.py --from-json project.json --lang html --locales zh-CN,en-US -o ./output`。

注意：`html` 节点里的原始 HTML 不会走 `data-i18n`（替换 `textContent` 会丢失结构），要翻译的文案请用 `text` 节点；页面 `<title>` 取项目标题 `doc.name`，也可用 `--title` / `canvas_export.title` 覆盖。

## 边生成边绘制（绘制节奏）

`canvas_reset` 传 `stagger: 200~400`（毫秒）即开启节奏模式：服务端在每次 `canvas_add_node` 落笔前等待该间隔，SSE `add` 事件按节奏推送，编辑器逐个执行「擦除落笔 + 蓝色描边墨迹」动画，肉眼可见元素一个接一个被画出来。`canvas_add_nodes` 未指定 `stagger` 时沿用该节奏；`canvas_load_template` / `canvas_load_project` 会把节奏归零。`/api/canvas/state` 返回 `stagger` 便于确认。

## 项目模式（每次触发先确认）

| 模式 | MCP 调用顺序 |
| --- | --- |
| 新建项目 | `canvas_reset` → 逐个 `canvas_add_node` → `canvas_layout` → `canvas_commit` |
| 已有项目 | `canvas_list_projects` → `canvas_load_project` → `canvas_get_state` → `canvas_update_node` / `canvas_add_node` → `canvas_commit`，**不要调用 `canvas_reset`** |

## 推荐调用顺序（写给 LLM 的提示词）

```text
用 front-kits-lowcode 的 MCP 工具在画布上实时绘制一个 SaaS 落地页：
1. canvas_reset 开新画布；
2. 按视觉顺序从上到下逐个调用 canvas_add_node（省略 x/y 让它自动流式排布），
   每个元素给 tag / text / w / style；
3. 需要并排的按钮或卡片：先画一个父容器 div，再用 parentId 画子元素，
   然后调用 canvas_layout(mode=row/grid) 让它们实时排成一行；
4. 需要多语言：给文本节点加 i18nKey，用 canvas_set_i18n 写入 zh-CN / en-US 词条；
5. 最后 canvas_commit，再 canvas_export（带 locales）导出工程。
```

工具返回的文本里带有 `id, x, y, w, h`，后续 `update / layout / select` 直接引用该 `id`。

## 自动布局规则（`layout.js`）

- **流式自动排布**：`x/y` 省略时放入父容器（无父级即画布）内：左边距 32（容器内 16）、宽度按标签默认并夹到容器可用宽度、`y = 上一个兄弟底部 + 16`；父容器高度不足时沿祖先链自动撑高（`fitAncestors`）。
- **显式坐标**：给出 `x/y` 时按给定值落位（相对父容器），仍参与父容器撑高。
- **`canvas_layout`**：
  - `column`：纵向堆叠，`align=left|center|right` 控制水平对齐；
  - `row`：横向排列，`align=center|right` 做垂直对齐，父容器高度自动收拢为行高；
  - `grid`：按 `columns`（默认 3）等分容器内宽，卡片自动等宽；
  - 结果立即通过 SSE `layout` 事件推送，编辑器用 FLIP 补间把元素从旧位置滑到新位置。

## 浏览器实时通道（SSE `/api/canvas/stream`）

| 事件 | 数据 | 编辑器行为 |
| --- | --- | --- |
| `hello` | `{active, seq, doc}` | 连接建立；若正在绘制中（如中途打开页面）直接对齐当前画布 |
| `reset` | `{doc}` | 替换画布并保留绘制前快照作为撤销基点；显示「AI 实时绘制中」徽标 |
| `add` | `{node, parentId}` | 插入节点 → 擦除式落笔 + 蓝色描边墨迹（`<tag>` 标签）+ 依次自动滚动到可见区 |
| `update` | `{node}` | 替换节点字段 → FLIP 补间到新位置/新尺寸 |
| `layout` | `{parentId, mode, changes, parent}` | 子元素坐标与父容器尺寸变化 → 批量 FLIP 补间 |
| `remove` | `{id}` | 删除节点 |
| `select` | `{id}` | 选中高亮 + 脉冲光圈 + 滚动定位 |
| `commit` | `{label, elements}` | 结束会话：把「绘制前的文档」压入撤销栈，`Ctrl+Z` 一次整体回退 |
| `canvas` | `{canvas}` | 画布尺寸/背景变化（AI 生成时随区块增长高度、随主题切换背景） |
| `rename` | `{name}` | 页面标题更新（LLM `meta.name`），同步顶栏输入框与 `document.title` |
| `reorder` | `{ids}` | 顶层节点顺序重排（原地替换/插入区块后对齐 DOM 与导出顺序） |
| `ai` | `{type:"start"\|"phase"\|"theme"\|"section"\|"op"\|"done"\|"stopped"\|"error", ...}` | 驱动左侧 AI 面板的流式时间线（引擎、设计规范、区块进度、结果/错误） |
| `notice` | `{message, error?}` | 弹出提示 |

**撤销语义**：`reset` 时记录绘制前文档；之后所有流式事件都直接改 `state.doc` 而不产生中间撤销项；`commit` 时压入一个撤销步骤（label 默认「AI 实时绘制」），编辑器恢复手工编辑，下一次手动操作的撤销回到 AI 结果。若客户端未调用 `commit`，空闲 25 秒后自动收拢。

## 实时画布 HTTP API

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/canvas/stream` | SSE 事件流（`hello` + 上表事件，15s 心跳） |
| `GET /api/canvas/state` | `{active, seq, clients, doc}` 当前实时画布 |
| `GET /api/canvas/history` | 最近 20 次提交记录 + 快照时间（页面刷新 / 服务重启后可追溯） |
| `POST /api/canvas/reset` | `{name?, width?, height?, background?, stagger?}` |
| `POST /api/canvas/add-node` | 节点字段 + 可选 `parentId`；开启 stagger 后按间隔落笔 |
| `POST /api/canvas/add-nodes` | `{nodes[], parentId?, gap?, stagger?}` |
| `POST /api/canvas/update-node` | `{id, patch:{...}}` |
| `POST /api/canvas/remove-node` | `{id}` |
| `POST /api/canvas/layout` | `{parentId?, mode, gap?, padding?, columns?, align?}` |
| `POST /api/canvas/select` | `{id}` |
| `POST /api/canvas/commit` | `{label?}` |
| `POST /api/canvas/i18n` | `{locale, entries}`：合并写入某语言词典 |
| `POST /api/canvas/load-template` | `{key}` |
| `POST /api/canvas/load-project` | `{name}`：载入已保存项目到实时画布 |
| `POST /api/export` | `{document?, lang?, locales?, title?, output?}`：省略 `document` 时导出当前实时画布；`locales` 支持数组或逗号串 |
| `GET /api/ai/status` | `{busy, kind, phase, engine, model, llm, theme, outline}` AI 生成任务状态与当前区块大纲 |
| `POST /api/ai/generate` | `{prompt, kind?, width?, platform?, style?, theme?, engine?, stagger?, sectionDelay?, await?}`；`await:true` 时等画完返回摘要 |
| `POST /api/ai/refine` | `{instruction, engine?, stagger?, await?}` 迭代修改当前 AI 生成页 |
| `POST /api/ai/stop` | 停止进行中的生成/微调 |
| `GET/POST /api/ai/config` | 读取 / 保存 LLM 配置（OpenAI 兼容 `baseUrl/apiKey/model`，`{clear:true}` 清除） |
| `POST /api/canvas/demo` | 启动内置脚本演示（不发任何 LLM 请求即可看到逐元素绘制 + 实时布局效果） |
| `GET /api/canvas/mcp-config` | 返回 stdio 命令 / HTTP 端点 / 工具清单 |
| `POST /mcp` | MCP JSON-RPC 2.0（HTTP 方式） |

## 编辑器内的 MCP 面板

左侧 Dock 第 4 个插头图标（快捷键 `M`）打开：

- 实时通道连接状态；
- HTTP MCP 端点（一键复制）；
- stdio 客户端 JSON 配置（一键复制，当前机器绝对路径）；
- **演示实时绘制**按钮：调用 `/api/canvas/demo`，依次画出导航、标题、段落、按钮组、特性卡片行与页脚，并演示 `layout row` 实时重排、选中高亮与提交撤销；
- 18 个工具清单（悬停查看完整说明）。

绘制期间画布栏显示「AI 实时绘制中 · N 个元素」徽标，Dock 的 MCP 图标带脉动点；完成后提示「AI 实时绘制完成（Ctrl+Z 可整体撤销）」，随后可继续拖拽、改属性、保存与导出。

## 脚本化调用示例

```bash
# HTTP MCP：直接发 JSON-RPC
curl -s http://127.0.0.1:4310/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"canvas_reset","arguments":{"name":"Demo"}}}'

# stdio：任意 MCP 客户端配置 node lowcode-studio/mcp.js --port 4310
```

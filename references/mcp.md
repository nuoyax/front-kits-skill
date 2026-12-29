# MCP 实时绘制（LLM → MCP → 逐个元素画出）

低代码平台自带 MCP 服务：LLM 不需要一次性吐出整页 JSON，而是像人一样**逐个调用工具把元素画到画布上**——每调用一次 `canvas_add_node`，正在打开的编辑器画布立刻出现描边动画 + 擦除式落笔，"画"出这个元素；`canvas_layout` / `canvas_update_node` 则以补间动画实时重排。

```
LLM  ⇄  MCP 客户端
          │ stdio: node lowcode-studio/mcp.js     │ 或 HTTP: POST http://127.0.0.1:4310/mcp
          ▼
    mcp-core.js（11 个工具，JSON-RPC 2.0）
          ▼ HTTP /api/canvas/*
    server.js（live 画布会话 + 布局引擎 layout.js）
          ▼ SSE /api/canvas/stream
    浏览器编辑器（editor.js：逐个元素绘制动画、FLIP 补间、自动滚动、撤销合并）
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
| `canvas_reset` | 清空画布开始一次新的绘制会话 | `name? width? height? background?` |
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

`style` 使用 camelCase（如 `{fontSize:"32px",color:"#0f172a"}`）；`img` 未给 `src` 时自动填充占位图；各标签有内置默认尺寸与基础样式（标题字号、按钮主色、容器卡片样式等）。

## 推荐调用顺序（写给 LLM 的提示词）

```text
用 front-kits-lowcode 的 MCP 工具在画布上实时绘制一个 SaaS 落地页：
1. canvas_reset 开新画布；
2. 按视觉顺序从上到下逐个调用 canvas_add_node（省略 x/y 让它自动流式排布），
   每个元素给 tag / text / w / style；
3. 需要并排的按钮或卡片：先画一个父容器 div，再用 parentId 画子元素，
   然后调用 canvas_layout(mode=row/grid) 让它们实时排成一行；
4. 最后 canvas_commit。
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
| `notice` | `{message, error?}` | 弹出提示 |

**撤销语义**：`reset` 时记录绘制前文档；之后所有流式事件都直接改 `state.doc` 而不产生中间撤销项；`commit` 时压入一个撤销步骤（label 默认「AI 实时绘制」），编辑器恢复手工编辑，下一次手动操作的撤销回到 AI 结果。若客户端未调用 `commit`，空闲 25 秒后自动收拢。

## 实时画布 HTTP API

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/canvas/stream` | SSE 事件流（`hello` + 上表事件，15s 心跳） |
| `GET /api/canvas/state` | `{active, seq, clients, doc}` 当前实时画布 |
| `POST /api/canvas/reset` | `{name?, width?, height?, background?}` |
| `POST /api/canvas/add-node` | 节点字段 + 可选 `parentId` |
| `POST /api/canvas/add-nodes` | `{nodes[], parentId?, gap?, stagger?}` |
| `POST /api/canvas/update-node` | `{id, patch:{...}}` |
| `POST /api/canvas/remove-node` | `{id}` |
| `POST /api/canvas/layout` | `{parentId?, mode, gap?, padding?, columns?, align?}` |
| `POST /api/canvas/select` | `{id}` |
| `POST /api/canvas/commit` | `{label?}` |
| `POST /api/canvas/load-template` | `{key}` |
| `POST /api/canvas/demo` | 启动内置脚本演示（不发任何 LLM 请求即可看到逐元素绘制 + 实时布局效果） |
| `GET /api/canvas/mcp-config` | 返回 stdio 命令 / HTTP 端点 / 工具清单 |
| `POST /mcp` | MCP JSON-RPC 2.0（HTTP 方式） |

## 编辑器内的 MCP 面板

左侧 Dock 第 4 个插头图标（快捷键 `M`）打开：

- 实时通道连接状态；
- HTTP MCP 端点（一键复制）；
- stdio 客户端 JSON 配置（一键复制，当前机器绝对路径）；
- **演示实时绘制**按钮：调用 `/api/canvas/demo`，依次画出导航、标题、段落、按钮组、特性卡片行与页脚，并演示 `layout row` 实时重排、选中高亮与提交撤销；
- 11 个工具清单（悬停查看完整说明）。

绘制期间画布栏显示「AI 实时绘制中 · N 个元素」徽标，Dock 的 MCP 图标带脉动点；完成后提示「AI 实时绘制完成（Ctrl+Z 可整体撤销）」，随后可继续拖拽、改属性、保存与导出。

## 脚本化调用示例

```bash
# HTTP MCP：直接发 JSON-RPC
curl -s http://127.0.0.1:4310/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"canvas_reset","arguments":{"name":"Demo"}}}'

# stdio：任意 MCP 客户端配置 node lowcode-studio/mcp.js --port 4310
```

# Stitch 式 AI 艺术指导：LLM 通过 MCP 生成界面，边生成边画

> 参考 Google Stitch 的核心原理：**一句话 → 艺术指导（作品形态 / 色板 / 字体气质 / 装饰母题 / 构图变体）→ 结构化的界面描述流 → 实时渲染 → 迭代 / 换肤 → 导出代码**。
> 与「套一个官网模板」不同，这里把 UI 当作品来「画」：同样一句 brief，会按语义选色板与构图，产物可以是**海报、官网、App 界面、数据面板、菜单、专栏、品牌规范**——不是只会生成落地页。
> 低代码平台的差别在于：界面不是一次性吐出整页 HTML，而是**流式输出的 NDJSON 区块设计**，每完成一行就立即编译成带坐标的节点树，逐个元素「画」到实时画布上。

## 1. 管线总览

```
用户 prompt（AI 面板 / MCP ui_generate）
   │
   ├─ 引擎选择：auto → 已配置 LLM 用 LLM，否则用内置离线设计引擎（ui-planner.js）
   │
   ▼
llm.js  OpenAI 兼容 /chat/completions（stream:true）        ui-planner.js  离线确定性文案包
   │  token 流                                             （主题/行业识别 + 文案模板）
   ▼  OpStream：按行切分 + 容错解析，产出 op 队列
op = {"op":"meta", theme...} | {"op":"section", type...} | {"op":"done"}
   │  每来一行立即消费（不是等模型写完）
   ▼
design-compiler.js   section spec → 带 role 的节点树（绝对坐标、估算行高、防溢出截断）
   │
   ▼ host.reset → 逐区块 applySection
     ├─ host.setCanvas({height})       画布随内容向下生长（SSE canvas）
     ├─ host.addNode(节点...)          同一区块内以 stagger 毫秒逐个落笔（SSE add → 编辑器擦除/描边动画）
     └─ SSE ai: phase / theme / section 事件 → 左侧 AI 面板时间线实时滚动
   ▼
host.commit → 整页合并为一步撤销（Ctrl+Z 一键回退）
```

关键代码位置（均在 `lowcode-studio/`）：

| 文件 | 职责 |
| --- | --- |
| `llm.js` | OpenAI 兼容流式客户端；配置解析（`.runtime/llm.json` > 环境变量）；`status()` 脱敏输出；45s 空闲超时、错误友好化 |
| `ui-planner.js` | 离线艺术指导引擎：`detectKind()` 判断作品形态、`pickPaletteKey()` 按语义选色板（FNV-1a 种子伪随机挑选构图变体，同一 brief 结果稳定）、7 种形态的区块配方（海报/菜单/App/面板/专栏/规范/官网）、按形态生成文案包、离线微调（换色板/改色/深浅色/圆角/增删区块） |
| `design-kit.js` | 艺术指导库：色彩工具、**25 套色板** `THEME_PRESETS`（minimal…glacier）、6 种字体气质 `FONTS`（sans/geo/serif/edit/heavy/mono）、4 种装饰母题 `DECO_VALUES`（none/shapes/rings/grid）、`normalizeTheme()`、`toneColors()` 与全量语义角色样式表 `S(role, theme, opts)` |
| `design-compiler.js` | 把 section spec 编译成绝对定位节点树：23 种区块 builder（含 `poster / marquee / bento / gallery / editorial / menu / steps / kpi / mock / swatches / quote` 及 `hero/features/cta/footer` 的多种构图变体）、文本测量与防溢出、内置浏览器/手机/仪表盘/图表/代码 HTML 样机 `mockHtml()`、装饰图形 `decoNodes()`（带 `data-deco` 不撑高容器） |
| `ui-gen.js` | 编排：`generate / refine / stop / status`；NDJSON 解析与 `OpStream`；逐节点插入与节奏；区块重排（reflow）；角色换肤；生成提示词里内置艺术指导方法（先定形态与色板，再排构图） |
| `server.js` | `/api/ai/*` 路由；`live.ai` 状态；`canvas / rename / reorder` SSE 事件；`uiGen.attach(host)` |
| `mcp-core.js` | MCP 工具 `ui_generate / ui_refine / ui_stop`（共 18 个工具）；`ui_generate` 支持 `kind` 指定作品形态 |
| `public/editor.js` `index.html` `styles.css` | 左侧 AI 面板（Dock 星标图标 / 快捷键 `I`）：「作品形态」chips（自动判断 / 海报 / 官网 / App / 面板 / 菜单 / 专栏 / 规范）、「气质倾向」chips、设备宽度、生成/停止、流式时间线（显示形态与色板名）、微调输入、模型设置 |
| `layout.js` | 布局引擎；`fitAncestors()` 跳过 `data-deco` 装饰节点，避免出血圆/网格线把 section 撑高导致后续区块堆叠错位 |

## 2. 引擎与 LLM 配置

- 解析顺序：`lowcode-studio/.runtime/llm.json`（AI 面板「模型设置」写入）→ 环境变量 `FK_LLM_BASE_URL / FK_LLM_API_KEY / FK_LLM_MODEL` → `OPENAI_API_KEY`(+`OPENAI_BASE_URL`/`OPENAI_MODEL`) → `DEEPSEEK_API_KEY`。
- 任何 OpenAI 兼容接口均可：OpenAI、DeepSeek、通义、Kimi、SiliconFlow、Ollama（`http://127.0.0.1:11434/v1`）等。Base URL 只填域名时会自动补 `/v1`（常见厂商域名）或补 `/chat/completions` 路径。
- 未配置 LLM：`engine=auto` 自动落到内置离线引擎（`model: stitch-local`），同样走完整的「主题 → 逐区块 → 逐元素」绘制流程，可离线演示与测试。
- 能力查询：`GET /api/ai/status` 返回 `{busy, kind, phase, engine, model, llm:{configured, baseUrl, model, keyHint, source}, theme, outline}`；健康检查 `GET /api/health` 带 `ai` 摘要。
- 模型兼容处理：部分推理模型不接受 `temperature`，遇到 400 且报错含 temperature 时自动去掉该参数重试一次；SSE 与普通 JSON 响应都支持。

## 3. 艺术指导系统（作品形态 × 色板 × 字体 × 装饰 × 构图）

生成前先做艺术指导，而不是直接堆区块。离线引擎与 LLM 提示词遵循同一套方法：**① 判断作品形态 → ② 选色板与字体气质 → ③ 决定装饰母题与构图变体 → ④ 再按该形态的区块配方排布**。

### 3.1 作品形态 `kind`

`detectKind(prompt)` 按关键词判断，也可由 `ui_generate({kind})` / AI 面板「作品形态」chips 强制指定：

| kind | 名称 | 识别信号（示例） | 区块配方（离线引擎） |
| --- | --- | --- | --- |
| `poster` | 海报 / 主视觉 | 海报、poster、开业、音乐节、展览、banner、大标题 | `poster`（巨字标题 + 徽标贴纸 + 信息条 + 出血装饰）→ `marquee` 跑马灯 → `features:numbered` 或 `bento` → `gallery` → `quote` → `cta:banner` → `footer:minimal` |
| `landing` | 官网 / 落地页 | 官网、landing、产品、平台、SaaS、首页 | `nav` → `hero`（随机构图 center/split/poster/left）→ `logos` → `bento` / `features:numbered` → `gallery` → `showcase` → `stats` → `pricing` → `testimonials` → `faq` → `contact` → `cta:banner` → `footer` |
| `app` | App 界面 | app、小程序、移动端、手机、iOS、Android | `nav` → `hero:center/left` → `mock:phone`（手机样机）→ `bento` → `steps` → `kpi` / `testimonials` → `cta:banner` → `footer:minimal` |
| `dashboard` | 数据面板 | 看板、dashboard、后台、数据大屏、指标、监控 | `nav` → `hero:left` → `kpi` 指标卡 → `mock:dashboard` / `mock:chart` → `features:outline` → `steps` → `cta:banner` → `footer:minimal` |
| `menu` | 菜单 / 价目表 | 菜单、价目、酒水、咖啡单、menu | `poster` → `menu`（分组 + 名称/虚线/价格）→ `marquee` → `quote` → `gallery` → `cta:banner` → `footer:minimal` |
| `editorial` | 专栏 / 杂志 | 杂志、专栏、文章、博客、editorial、报道 | `nav` → `hero:left` → `editorial`（图文交错分栏）→ `quote` → `gallery` → `faq` → `footer:minimal` |
| `brand` | 品牌规范 | 规范、brand、VI、logo、视觉系统、配色、字体规范 | `poster` → `swatches`（色板色卡 + Aa 字样 + 圆角/装饰规范）→ `features:numbered` → `marquee` → `footer:minimal` |

### 3.2 色板（25 套）与字体气质

- `THEME_PRESETS` 共 25 套：`minimal / tech / dark / warm / luxe / playful / fresh / corporate / riso / retro / noir / mono / paper / ember / matcha / ocean / sunset / midnight / neon / clay / lavender / cobalt / forest / rosewater / glacier`，每套含 10 色 + 圆角 + `mood`，并有中文名（如「Sunset 落日」「Paper 纸感」「Neon 霓虹」）。
- 选色板优先级：显式 `theme/style` → `STYLE_HINTS`（关键词到候选色板，如 深色/科技/霓虹/复古/奢华/温暖/森系/抹茶/玫瑰/海边/纸感/极简/企业）→ `KIND_PALETTES`（形态默认）→ `TOPIC_PALETTES`（行业默认）。同一候选集内按 prompt 哈希播种的 `rngFrom` 选择，**同 brief 可复现、不同 brief 有差异**。
- 字体气质 `fontSet`：`sans`（现代无衬线）/ `geo`（几何科技）/ `serif`（编辑衬线，headingFont 用宋体/Playfair 类）/ `edit`（字体杂志感）/ `heavy`（压缩黑体，海报大字）/ `mono`（等宽，代码/数据）。全部走系统字体栈，离线不依赖网络字体。
- 装饰母题 `deco`：`none` / `shapes`（大色块圆 + 空心圆 + 旋转方块）/ `rings`（同心圆）/ `grid`（细网格线）。装饰节点带 `attrs["data-deco"]="1"`，由 `layout.js` 忽略其溢出，不撑高容器。

### 3.3 区块与构图变体（23 种）

| type | 关键字段 | 编译器渲染 |
| --- | --- | --- |
| `nav` | `brand, links[2-5], cta, variant?` | 品牌 + 链接 + 按钮；移动端只留品牌 + 按钮（H=68） |
| `hero` | `variant?("split"|"poster"|"left"|"center"), eyebrow, title, subtitle, primary, secondary, stats?, badge?, meta?` | 首屏；`poster` 走巨字海报构图，`split` 左文右样机，其余居中/左对齐；含出血装饰 |
| `poster` | `kicker, edition, title, subtitle, badge, meta[{label,value}], primary, secondary, bg?` | 街头海报：顶行 kicker/edition、旋转贴纸徽标、112/92/76/62 自适应巨字标题（`display`）、色条、副标题、按钮、信息条、装饰图形 |
| `marquee` | `items[]` 或 `text` | 跑马灯：超大单行 `display nowrap lh`，重复拼词至约 1.9 倍画宽 |
| `features` | `variant?("bento"|"numbered"|"outline"|"cards"), eyebrow, title, subtitle, items[3-6]{icon,title,desc}` | 卡片网格 / 编号编辑列表 / 描边卡片 / 便当格 |
| `bento` | `title, items[3-5]{icon,title,desc,tag?}` | 桌面 4 列×2 行主次混排（主卡主色、反色卡、浅色卡、宽卡），移动端顺序堆叠 |
| `gallery` | `title, subtitle?, items[4-8]{title,tag?}` | 瀑布流（错落列高），色块瓷砖 `tile` 取主题渐变 |
| `editorial` | `title, items[2-4]{no, title, text}` | 图文左右交替分栏（色块里放大序号），移动端上下堆叠 |
| `menu` | `title, groups[{name, items[{name, desc?, price}]}]` | 菜单分组 + 虚线分隔 + 名称/描述/右对齐价格 |
| `steps` | `title, items[2-4]{title, desc}` | 步骤点 + 连线，桌面横向、移动纵向 |
| `kpi` | `title?, items[3-4]{value, label, delta?}` | 指标卡：大数字、标签、涨跌幅（`+/-` 自动配色） |
| `mock` | `variant("browser"|"dashboard"|"phone"|"chart"|"code"), title?` | 内联 HTML 样机（浏览器框 / 仪表盘 / 手机 / 折线图 / 代码窗），全部用主题色，移动端缩窄 |
| `swatches` | `title, colors[{name,hex,role}], font?, notes?` | 品牌规范色卡：5 个色块 + hex + 分隔线 + Aa 字样（headingFont）+ 字体说明 + 圆角/风格/装饰规范行 |
| `quote` | `text, author?, role?` | 大引号 + 引言 + 署名 |
| `logos` | `title, items[4-6]` | 说明文字 + 均分品牌名一行 |
| `showcase` | `title, subtitle?, bullets?[2-3], variant?` | 要点 + 浏览器窗口产品预览 |
| `stats` | `items[2-4]{value,label}` | 反色数据带；移动端 2×2 |
| `pricing` | `title?, subtitle?, plans[2-3]{...}` | 方案卡片，推荐档反色 |
| `testimonials` | `title, items[2-3]{quote,name,role}` | 头像首字母 + 引文卡片 |
| `faq` | `title?, items[3-5]{q,a}` | 居中单列问答卡片 |
| `cta` | `variant?("banner"), title, subtitle?, primary, secondary?` | 默认主色通栏；`banner` 为大圆角卡片 + 反白按钮 |
| `contact` | `title, subtitle?, fields[2-4], cta?` | 表单：输入框 / 多行文本 + 提交 |
| `footer` | `variant?("minimal"), brand, tagline, links[3-5], copyright?` | 默认反色页脚；`minimal` 浅色极简页脚 |

未知 `type` 会降级为 `features`（有 `items`）或 `showcase`。所有字符串都会清洗换行并按上限截断，避免文字溢出。

## 4. 设计 DSL（LLM / 离线引擎输出的 NDJSON）

**首行 meta**（艺术指导 + 设计规范）：

```json
{"op":"meta","name":"同名咖啡 · 开业海报","kind":"poster","theme":{"name":"Paper 纸感","style":"retro","fontSet":"heavy","font":"'Arial Black','PingFang SC',sans-serif","headingFont":"'Songti SC','SimSun',serif","deco":"shapes","primary":"#c2410c","accent":"#1d4ed8","bg":"#f5efe3","surface":"#fffaf0","text":"#1c1917","muted":"#78716c","border":"#e7dcc8","inverseBg":"#1c1917","inverseText":"#faf7f0","inverseMuted":"#a8a29e","radius":6}}
```

`theme.name / style / fontSet / headingFont / deco` 均可省略，`normalizeTheme()` 会按现有值补全并把缺省色板回落为 `minimal`。随后**每行一个 section**，最后 `{"op":"done"}`。

**解析容错**（`ui-gen.js#parseOps` / `OpStream`）：
- 忽略 markdown 代码围栏行与任何非 JSON 行（模型自言自语不会中断绘制）；
- 自动去掉对象/数组尾逗号；兼容 `[{...},{...}]`、`{"ops":[...]}`、`{"sections":[...]}` 包装；
- 行被拆在多个 token chunk 里没关系——`OpStream` 只在收到换行后才解析，流结束时冲刷残余缓冲。

**主题与角色样式**：所有视觉都通过 `S(role, theme, opts)` 计算，角色覆盖 `panel / h1 / h2 / display / kicker / rule / pill / sticker / toneCard / toneKicker / toneTitle / toneText / toneIcon / tile / tileArt / kpiCard / kpiValue / menuRow / menuPrice / stepDot / stepLine / quoteBig / swatch / btn / input / …`。`toneCard / toneTitle` 等用 `tone` 取色（`primary / inverse / surface / soft / accent / outline`），换肤时无需重绘节点，只重算样式。

**节奏**：`stagger` 控制同一区块内节点的落笔间隔（默认约 45–52ms），`sectionDelay` 控制区块间停顿（默认 140–170ms）。`stagger:0` 为瞬时完成。生成总耗时 ≈ `节点数 × stagger + 区块数 × sectionDelay + 模型流式输出时间`；LLM 通常比绘制快，所以画布节奏由绘制端主导，不会「等模型写完才动笔」。

## 5. 迭代修改（`ui_refine`）

只有 `ui_generate` 生成的页面有可迭代结构（`live.ai = {seq, theme, sections[], roles{}}`）：

- `sections[]`：`{sid, type, label, title, nodeId, top, height, spec}`，`sid` 形如 `s1..sN`，**重绘某个区块时沿用原 sid**，所以同一次修改里的后续指令仍能引用它。
- `roles{}`：`nodeId → {role, opts, sid}`。每个节点的视觉样式都由 `S(role, theme, opts)` 纯函数算出，因此换肤不需要重新生成。

补丁协议（LLM 或离线引擎输出 NDJSON，最后 `{"op":"done"}`）：

| op | 字段 | 行为 |
| --- | --- | --- |
| `set_theme` | `theme{...}` | 合并成新主题 → 按 `roles` 重新计算每个节点样式并逐个 `update`（换肤动画）→ 更新画布背景 |
| `replace_section` | `id, section{type,...}` | 移除旧根节点 → 同位置 `top` 编译新树并逐个落笔（沿用 sid）→ 后续区块向下/向上补间重排 |
| `add_section` | `after?, section{...}` | 在 `after`（省略=末尾）之后插入新区块，后续区块下移 |
| `remove_section` | `id` | 移除该区块，后续区块上移，画布回收高度 |

`reflowSections()` 负责重排：按顺序累计 `top`，对位置变化的根节点发 `update`（FLIP 补间），最后发送 `reorder` 让节点数组顺序与视觉顺序一致（保证导出代码顺序正确），并把画布高度调整为内容总高。

离线引擎（无 LLM）支持：**换色板**（极简/科技/深色/温暖/奢华/活泼/清新/企业/复古/riso/霓虹/黑白/纸感/森系/抹茶/香芋/玫瑰/海边/落日/午夜/陶土/薰衣草/钴蓝/冰川）、**改主色**（橙/红/蓝/绿/紫/粉/青/金/黑/棕）、`暗色/深色`、`浅色`（切换时保留 `headingFont` 等艺术指导字段）、`更圆/直角`、`添加/删掉 xxx 区块`（支持 gallery / menu / steps / quote / kpi / bento / swatches / poster / marquee / editorial / mock 等全部新类型），复杂改写会提示配置 LLM。

## 6. SSE 事件（AI 生成相关）

| 事件 | 数据 | 说明 |
| --- | --- | --- |
| `ai` | `{type:"start", kind:"generate"\|"refine", engine:"llm"\|"local", model, prompt?, instruction?, width?, platform?, platformLabel?, artKind?}` | 任务开始；编辑器自动打开 AI 面板并清空时间线（`artKind` 为作品形态标签） |
| `ai` | `{type:"phase", phase, text}` | 进度文字：思考 / 正在绘制某个区块 / 换肤 / 新增移除 |
| `ai` | `{type:"theme", theme}` | 设计规范确定（面板显示色板名 `theme.name`、配色圆点、字体与装饰母题） |
| `ai` | `{type:"section", sid, index, stype, label, title, nodes, top, height}` | 一个区块绘制完成 |
| `ai` | `{type:"op", op, text}` | 某条 refine 补丁已应用 |
| `ai` | `{type:"done", kind, engine, model, sections?, nodes?, applied?, ms, name?}` | 完成 |
| `ai` | `{type:"stopped", sections, nodes, ms}` | 被 `ui_stop` / 停止按钮中止；已画部分保留且已提交 |
| `ai` | `{type:"error", message}` | 失败（部分内容也会提交为「中断」撤销点） |
| `canvas` | `{canvas}` | 画布宽高/背景变化 |
| `rename` | `{name}` | LLM 生成的页面名回写标题栏与 `document.title` |
| `reorder` | `{ids}` | 顶层节点顺序重排 |

编辑器侧：`aiOnEvent()` 渲染时间线（开始 → 设计规范 → 每个区块 → 完成/停止/错误）、控制「生成中/停止」按钮与 Dock 脉动点；页面刷新后 `aiRefreshStatus()` 会从 `/api/ai/status` 恢复忙碌状态与引擎标签。

## 7. 失败与边界

- 同一时刻只允许一个 AI 任务（`409`：`已有 AI 任务进行中…`）。
- 模型没有输出任何可解析 section → `502` 错误并提示换模型/重试（错误消息进时间线与 toast）。
- 模型流中断、超时（45s 无新内容）→ `error` 事件；已绘制区块提交为「AI 生成（中断）」，画布不会卡在「实时绘制中」。
- 生成中的任何错误都不会损坏画布历史：`live.active` 被 `commit` 收尾，`Ctrl+Z` 可回到生成前。
- `ui_refine` 要求画布当前是 AI 生成的页面（`live.ai.sections` 非空）；载入模板 / 载入项目 / `canvas_reset` 会清空 `live.ai`。
- 生成结果与平台组件库：`platform` 参数决定 `doc.platform`（组件面板与导出语言随之切换）；Web 6 种语言可直接 `canvas_export`；RN / Android / iOS / 小程序仍为 planned（可生成、可编辑，导出接入中）。
- `html` 原始节点（如 showcase 的产品预览面板）不参与多语言替换，与现有 i18n 规则一致。

## 8. 扩展指引

- **新增作品形态**：在 `ui-planner.js` 的 `KINDS / KIND_LABELS`、`detectKind()`、`KIND_PALETTES` 与 `planX()` 配方中登记；AI 面板 `index.html#ai-kinds` 加 chip；`mcp-core.js` 的 `ui_generate.kind` 枚举同步；`design-compiler.js` 组合已有 builder 即可。
- **新增区块类型**：在 `design-compiler.js` 写 `buildX(sec, g)`（返回 `{nodes, H, rootOpts, rootRole}`），在 `BUILDERS` 与 `SECTION_LABELS` 注册；装饰性溢出节点加 `attrs:{"data-deco":"1"}`；在 `ui-gen.js#buildGenerateMessages` 的字段清单里加一行；在 `ui-planner.js#localRefine` 的 `TYPE_WORDS` 登记中文名以便增删区块。
- **新增色板 / 字体 / 装饰**：在 `design-kit.js` 的 `THEME_PRESETS` 加 `pal(name, style, fontSet, deco, [...10色], radius, mood)`；字体在 `FONTS / FONT_LABELS`，装饰在 `DECO_VALUES`；语义关键词在 `ui-planner.js` 的 `STYLE_HINTS / PALETTE_WORDS` 登记。
- **接入其他模型协议**：只需在 `llm.js#streamChat` 里适配流式增量到 `onDelta`；上层 `OpStream` 与编译链路不变。
- **新增 refine 补丁**：在 `ui-gen.js#applyRefineOp` 增加一个 `op` 分支，并在 `buildRefineMessages` 的「可用补丁」里登记，保持 NDJSON 单行 JSON 的约定。

## 9. 快速验证（无需 LLM）

```bash
# 1) 启动服务
node lowcode-studio/cli.js restart --port 4310

# 2) 离线引擎整页生成（await 模式返回摘要；去掉 await 则立即返回、过程看 SSE/画布）
#    未传 kind 时自动判断作品形态
curl -s -X POST http://127.0.0.1:4310/api/ai/generate -H "Content-Type: application/json" \
  -d '{"prompt":"为独立咖啡店做一张复古开业海报","width":1200,"await":true}'

#    指定形态：科技感数据看板 / 深色 App 首页
curl -s -X POST http://127.0.0.1:4310/api/ai/generate -H "Content-Type: application/json" \
  -d '{"prompt":"团队协作工具，科技感","kind":"dashboard","width":1200,"await":true}'

# 3) 离线微调（换主色 / 增删区块）
curl -s -X POST http://127.0.0.1:4310/api/ai/refine -H "Content-Type: application/json" \
  -d '{"instruction":"把主色改成橙色","await":true}'

# 4) 配置 LLM（OpenAI 兼容）后自动切换为 llm 引擎
curl -s -X POST http://127.0.0.1:4310/api/ai/config -H "Content-Type: application/json" \
  -d '{"baseUrl":"https://api.deepseek.com/v1","apiKey":"sk-...","model":"deepseek-chat"}'

# 5) MCP：一句话生成（阻塞至画完；kind 可选 poster/landing/app/dashboard/menu/editorial/brand）
curl -s -X POST http://127.0.0.1:4310/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ui_generate","arguments":{"prompt":"精品手冲咖啡店官网，温暖治愈"}}}'

# 6) MCP：画一张音乐节海报
curl -s -X POST http://127.0.0.1:4310/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"ui_generate","arguments":{"prompt":"夏日音乐节海报，霓虹赛博","kind":"poster","width":1200}}}'
```

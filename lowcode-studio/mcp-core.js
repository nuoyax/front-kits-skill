/* Front Kits Low-Code Studio - MCP tool layer (shared by stdio bridge & HTTP /mcp endpoint) */
"use strict";

const SERVER_INFO = { name: "front-kits-lowcode", version: "1.0.0" };
const DEFAULT_PROTOCOL = "2024-11-05";

const NODE_SCHEMA = {
  type: "object",
  properties: {
    tag: { type: "string", description: "HTML 标签，如 h1/h2/p/span/button/a/input/img/div/section/article/header/footer/nav/ul/li/table/form 等" },
    text: { type: "string", description: "文本内容" },
    html: { type: "string", description: "内部 HTML（复杂结构时可用，设置后忽略 text）" },
    label: { type: "string", description: "中文名称，仅用于结构树显示" },
    x: { type: "number", description: "相对父级（或画布）的左上角 X；省略时由布局引擎自动流式排布" },
    y: { type: "number", description: "相对父级（或画布）的左上角 Y；省略时自动排布到上一个元素下方" },
    w: { type: "number", description: "宽度 px；省略时按标签默认宽度" },
    h: { type: "number", description: "高度 px；省略时按标签默认高度" },
    style: { type: "object", description: "内联 CSS，camelCase，如 {fontSize:'32px',color:'#0f172a',background:'#2563eb'}" },
    attrs: { type: "object", description: "HTML 属性，如 {href:'#',src:'...',placeholder:'请输入'}" },
    i18nKey: { type: "string", description: "多语言词条 key（可选，配合 canvas_set_i18n 的 entries；导出时生成 data-i18n 属性）" }
  },
  required: ["tag"]
};

const TOOLS = [
  {
    name: "canvas_reset",
    description: "重置实时画布并开始一次新的绘制会话。生成页面前先调用。画布上每个元素会被逐个实时画出。",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "页面名称" },
        width: { type: "number", description: "画布宽度，默认 1200" },
        height: { type: "number", description: "画布高度，默认 900" },
        background: { type: "string", description: "画布背景色，默认 #ffffff" },
        platform: { type: "string", description: "目标语言/平台：html（默认）| vue | react | tsx | svelte | tailwind；决定低代码编辑器组件面板展示哪套组件库" },
        stagger: { type: "number", description: "逐元素绘制间隔毫秒（0-2000）；设 200~400 开启「边生成边绘制」节奏，之后每次 canvas_add_node 会按间隔落笔" }
      }
    }
  },
  {
    name: "canvas_add_node",
    description: "向实时画布添加并立即绘制一个 HTML 元素（带描边动画，用户能看见它被“画”出来）。推荐按从上到下的视觉顺序逐个调用；省略 x/y 时布局引擎自动流式排布到上一个元素下方。需要嵌套时先画父容器，再传 parentId 画子元素。返回节点 id 供后续 update/layout 引用。",
    inputSchema: Object.assign({}, NODE_SCHEMA, {
      properties: Object.assign({}, NODE_SCHEMA.properties, {
        parentId: { type: "string", description: "父容器节点 id（省略则放在画布顶层）" }
      })
    })
  },
  {
    name: "canvas_add_nodes",
    description: "一次添加并逐个绘制多个元素（服务端按顺序间隔绘制，同样有逐元素动画）。适合批量补充列表项、卡片组；坐标省略时自动流式排布。",
    inputSchema: {
      type: "object",
      properties: {
        nodes: { type: "array", items: NODE_SCHEMA, description: "节点数组" },
        parentId: { type: "string", description: "统一父容器 id" },
        gap: { type: "number", description: "垂直间距 px，默认 16" },
        stagger: { type: "number", description: "每个元素之间的绘制间隔毫秒，默认 110" }
      },
      required: ["nodes"]
    }
  },
  {
    name: "canvas_update_node",
    description: "修改已绘制元素的文本/HTML/样式/属性/位置/尺寸。画布会平滑补间到新状态（实时布局动画）。",
    inputSchema: {
      type: "object",
      properties: Object.assign({
        id: { type: "string", description: "节点 id（canvas_add_node 返回值）" }
      }, NODE_SCHEMA.properties),
      required: ["id"]
    }
  },
  {
    name: "canvas_layout",
    description: "对某个容器（或画布顶层 parentId 留空）内的子元素重新自动布局，并实时补间到新位置。mode=column 纵向堆叠 / row 横向排列 / grid 网格；可设置 gap、padding、columns、align。",
    inputSchema: {
      type: "object",
      properties: {
        parentId: { type: "string", description: "容器节点 id；省略表示画布顶层" },
        mode: { type: "string", enum: ["column", "row", "grid"], description: "布局模式" },
        gap: { type: "number", description: "子元素间距 px，默认 16" },
        padding: { type: "number", description: "内边距 px" },
        columns: { type: "number", description: "grid 模式列数，默认 3" },
        align: { type: "string", enum: ["left", "center", "right"], description: "对齐方式" }
      }
    }
  },
  {
    name: "canvas_remove_node",
    description: "从画布移除一个元素（及其子元素）。",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "节点 id" } },
      required: ["id"]
    }
  },
  {
    name: "canvas_select",
    description: "选中并高亮一个元素（蓝色选框 + 定位滚动），适合边生成边向用户指出正在讲哪个元素。",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "节点 id" } },
      required: ["id"]
    }
  },
  {
    name: "canvas_get_state",
    description: "读取当前实时画布的完整 Page Schema（画布尺寸 + 节点树，坐标为相对父级），用于确认已绘制内容或排查问题。",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "canvas_set_i18n",
    description: "为当前项目写入某个语言的翻译词典（合并进 doc.i18n[locale]）。配合节点的 i18nKey 使用：给需要翻译的节点设置 i18nKey，再调用本工具写入 zh-CN / en-US 等词条，最后 canvas_export 并传 locales 即可生成多语言站点（locales/*.json + data-i18n + 语言切换条）。",
    inputSchema: {
      type: "object",
      properties: {
        locale: { type: "string", description: "语言代码，例如 zh-CN、en-US、ja-JP" },
        entries: { type: "object", additionalProperties: { type: "string" }, description: "词条字典，如 {\"hero.title\":\"...\",\"hero.buy\":\"购买\"}" }
      },
      required: ["locale", "entries"]
    }
  },
  {
    name: "canvas_export",
    description: "把当前实时画布导出为可运行的前端工程（html/vue/react/tsx/svelte/tailwind）。传 locales 开启多语言生成：输出 locales/*.json 词典、节点 data-i18n 标记与页面语言切换条。",
    inputSchema: {
      type: "object",
      properties: {
        lang: { type: "string", enum: ["html", "vue", "react", "tsx", "svelte", "tailwind"], description: "目标语言，默认 html" },
        locales: { type: "array", items: { type: "string" }, description: "开启多语言的语言列表，如 [\"zh-CN\",\"en-US\"]；省略则单语言" },
        title: { type: "string", description: "可选，覆盖页面标题（默认取项目标题 doc.name）" },
        output: { type: "string", description: "可选，输出目录绝对路径；默认 lowcode-studio/exports/<lang>" }
      }
    }
  },
  {
    name: "canvas_commit",
    description: "结束本次实时绘制：把整次绘制收拢为一个撤销步骤（编辑器 Ctrl+Z 可整体撤销），并提示用户已完成，可继续手工编辑。",
    inputSchema: {
      type: "object",
      properties: { label: { type: "string", description: "撤销步骤名称，默认“AI 实时绘制”" } }
    }
  },
  {
    name: "canvas_list_templates",
    description: "列出可用的默认布局模板（落地页、后台、仪表盘等）。",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "canvas_load_template",
    description: "把某个默认布局模板载入实时画布作为底稿（替代 canvas_reset），随后可继续用 update/add/layout 改造。",
    inputSchema: {
      type: "object",
      properties: { key: { type: "string", description: "模板 key（见 canvas_list_templates）" } },
      required: ["key"]
    }
  },
  {
    name: "canvas_list_projects",
    description: "列出服务端已保存的项目名（已有项目路径的第一步）。返回项目名数组，可交给 canvas_load_project 载入。",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "canvas_load_project",
    description: "把服务端已保存的项目载入实时画布，用于在已有项目上继续编辑（替代 canvas_reset，不会清空用户成果）。载入后可继续用 canvas_get_state / canvas_update_node / canvas_add_node / canvas_layout。",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "项目名（见 canvas_list_projects）" } },
      required: ["name"]
    }
  },
  {
    name: "ui_generate",
    description: "【Stitch 式 AI 艺术指导生成 · 边生成边画】给一句话 brief，平台像 Google Stitch 那样先做艺术指导——判断作品形态（海报 / 落地页 / App 界面 / 数据面板 / 菜单 / 专栏排版 / 品牌规范）、挑选色板与字体气质（25 套设计师色板 × 6 种字体气质 × 装饰母题）、决定构图变体（bento 便当格 / 海报式首屏 / 画廊 / 图文分栏 / 跑马灯字条 / 样机插画…），再由 LLM 流式输出 NDJSON 设计稿，每个区块一到就立即编译并逐个元素画到实时画布上。内容不套模板：海报就是海报构图，App 就带手机样机，面板就带 KPI 与图表样机。优先使用已配置的 LLM（环境变量 FK_LLM_BASE_URL / FK_LLM_API_KEY / FK_LLM_MODEL，或在编辑器 AI 面板的模型设置里填写 OpenAI 兼容接口）；未配置时自动使用内置离线艺术指导引擎（同样流式绘制，可离线演示）。本工具会阻塞直到绘制完成并返回区块清单；整页合并为一步撤销。之后可用 ui_refine 迭代、canvas_export 导出代码。",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "设计 brief，例如：为独立咖啡店做一张复古开业海报；AI 笔记 App 的首页界面，深色；精品手冲咖啡店官网，温暖治愈" },
        kind: { type: "string", enum: ["auto", "landing", "poster", "app", "dashboard", "menu", "editorial", "brand"], description: "作品形态（默认 auto 由平台按 brief 判断）：landing 落地页 | poster 海报 | app 移动端界面 | dashboard 数据后台 | menu 菜单价目 | editorial 专栏排版 | brand 品牌规范" },
        name: { type: "string", description: "作品/项目标题（可选，默认取设计生成的名称）" },
        platform: { type: "string", description: "目标语言/平台：html（默认，沿用当前平台）| vue | react | tsx | svelte | tailwind | rn | android | ios | miniprogram" },
        width: { type: "number", description: "画布宽度 px：桌面 1200（默认）、平板 820、手机 390" },
        style: { type: "string", description: "气质倾向：minimal | tech | dark | warm | luxe | playful | fresh | corporate | retro | neon | editorial" },
        theme: { type: "string", description: "指定色板（25 套之一）：minimal/tech/dark/warm/luxe/playful/fresh/corporate/riso/retro/noir/mono/paper/ember/matcha/ocean/sunset/midnight/neon/clay/lavender/cobalt/forest/rosewater/glacier" },
        engine: { type: "string", enum: ["auto", "llm", "local"], description: "auto=有 LLM 配置就用 LLM 否则用内置引擎；llm=强制 LLM；local=强制内置离线引擎" },
        stagger: { type: "number", description: "每个元素落笔间隔毫秒（0-500），默认约 45；0=瞬间画完" },
        sectionDelay: { type: "number", description: "区块之间的停顿毫秒（0-3000），默认约 150" }
      },
      required: ["prompt"]
    }
  },
  {
    name: "ui_refine",
    description: "【Stitch 式迭代修改】对当前由 ui_generate 生成的页面说一句修改意见（如「把主色改成橙色」「首屏文案更活泼一点」「加一个常见问题区块」「去掉价格区块」），平台流式输出补丁并实时更新画布：set_theme 会给全部元素换肤，replace_section / add_section / remove_section 会原地重绘或增删区块并补间移动其余区块。AI 生成的页面才有可迭代的结构。",
    inputSchema: {
      type: "object",
      properties: {
        instruction: { type: "string", description: "修改意见" },
        engine: { type: "string", enum: ["auto", "llm", "local"], description: "auto=有 LLM 配置就用 LLM，否则内置引擎（只支持改色/深浅色/圆角/增删区块）" },
        stagger: { type: "number", description: "每个元素落笔间隔毫秒，默认 30" }
      },
      required: ["instruction"]
    }
  },
  {
    name: "ui_stop",
    description: "停止当前进行中的 ui_generate / ui_refine 任务；已画出的部分会保留并合并为一步撤销。",
    inputSchema: { type: "object", properties: {} }
  }
];

async function request(base, method, path, body) {
  let resp;
  try {
    resp = await fetch(base + path, {
      method: method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (err) {
    throw new Error("无法连接低代码服务 " + base + "（" + (err.cause && err.cause.code || err.message) + "）");
  }
  const text = await resp.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
  if (!resp.ok) throw new Error(data.error || ("HTTP " + resp.status));
  return data;
}

function geo(n) {
  return "id=" + n.id + ", x=" + n.x + ", y=" + n.y + ", w=" + n.w + ", h=" + (n.h == null ? "auto" : n.h);
}

async function callTool(name, args, base) {
  const a = args || {};
  switch (name) {
    case "canvas_reset": {
      const d = await request(base, "POST", "/api/canvas/reset", {
        name: a.name, width: a.width, height: a.height, background: a.background, platform: a.platform, stagger: a.stagger
      });
      return {
        data: d,
        text: "已重置画布「" + d.doc.name + "」" + d.doc.canvas.width + "×" + d.doc.canvas.height +
          "（平台：" + (d.doc.platform || "html") + "）" +
          (a.stagger ? "，逐元素绘制间隔 " + a.stagger + "ms（边生成边绘制）" : "") +
          "。现在请按视觉顺序逐个调用 canvas_add_node 绘制元素（省略 x/y 自动流式排布）。"
      };
    }
    case "canvas_add_node": {
      const d = await request(base, "POST", "/api/canvas/add-node", a);
      return {
        data: d,
        text: "已绘制 <" + d.node.tag + "> (" + geo(d.node) + ")" + (a.parentId ? "，父容器 " + a.parentId : "") +
          "。画布已实时更新。"
      };
    }
    case "canvas_add_nodes": {
      const d = await request(base, "POST", "/api/canvas/add-nodes", a);
      return {
        data: d,
        text: "已逐个绘制 " + d.nodes.length + " 个元素：\n" +
          d.nodes.map((n) => "- <" + n.tag + "> " + geo(n)).join("\n")
      };
    }
    case "canvas_update_node": {
      const patch = Object.assign({}, a);
      delete patch.id;
      const d = await request(base, "POST", "/api/canvas/update-node", { id: a.id, patch: patch });
      return { data: d, text: "已更新 <" + d.node.tag + "> (" + geo(d.node) + ")，画布已实时补间。" };
    }
    case "canvas_layout": {
      const d = await request(base, "POST", "/api/canvas/layout", a);
      return {
        data: d,
        text: "已按 " + d.mode + " 布局 " + d.changes.length + " 个元素" + (a.parentId ? "（容器 " + a.parentId + "）" : "（画布顶层）") + "，画布已实时补间。"
      };
    }
    case "canvas_remove_node": {
      const d = await request(base, "POST", "/api/canvas/remove-node", { id: a.id });
      return { data: d, text: "已移除节点 " + a.id + "。" };
    }
    case "canvas_select": {
      const d = await request(base, "POST", "/api/canvas/select", { id: a.id });
      return { data: d, text: "已选中并高亮节点 " + a.id + "。" };
    }
    case "canvas_get_state": {
      const d = await request(base, "GET", "/api/canvas/state");
      return {
        data: d,
        text: JSON.stringify({ active: d.active, canvas: d.doc.canvas, nodes: d.doc.nodes })
      };
    }
    case "canvas_commit": {
      const d = await request(base, "POST", "/api/canvas/commit", { label: a.label });
      return { data: d, text: "绘制完成：共 " + d.elements + " 个元素，已合并为一个撤销步骤（编辑器 Ctrl+Z 可整体撤销，之后可继续手工编辑）。" };
    }
    case "canvas_set_i18n": {
      const d = await request(base, "POST", "/api/canvas/i18n", { locale: a.locale, entries: a.entries });
      return { data: d, text: "已写入 " + d.locale + " 词典 " + d.count + " 条（该语言共 " + d.total + " 条；项目语言：" + d.locales.join("、") + "）。" };
    }
    case "canvas_export": {
      const d = await request(base, "POST", "/api/export", { lang: a.lang || "html", locales: a.locales, title: a.title, output: a.output });
      return {
        data: d,
        text: "已导出 " + d.lang + "（标题「" + d.title + "」" + (d.locales.length ? "，多语言：" + d.locales.join("、") : "，单语言") + "）到 " + d.output +
          "\n文件：\n" + d.files.map((f) => "- " + f).join("\n")
      };
    }
    case "canvas_list_templates": {
      const d = await request(base, "GET", "/api/templates");
      return {
        data: { templates: d.catalog || [] },
        text: (d.catalog || []).map((t) => "- " + t.key + "：" + t.name + "（" + (t.description || t.desc || "布局模板") + "）").join("\n")
      };
    }
    case "canvas_load_template": {
      const d = await request(base, "POST", "/api/canvas/load-template", { key: a.key });
      return { data: d, text: "已载入模板「" + d.doc.name + "」到实时画布（" + d.elementCount + " 个元素），可继续用 canvas_update_node / canvas_add_node 改造。" };
    }
    case "canvas_list_projects": {
      const d = await request(base, "GET", "/api/projects");
      const list = Array.isArray(d) ? d : (d.projects || []);
      return { data: { projects: list }, text: list.length ? "已保存的项目（" + list.length + "）：\n" + list.map((p) => "- " + p).join("\n") : "服务端暂无已保存项目；如需从零开始请用 canvas_reset。" };
    }
    case "canvas_load_project": {
      const d = await request(base, "POST", "/api/canvas/load-project", { name: a.name });
      return { data: d, text: "已载入已有项目「" + d.name + "」到实时画布（" + d.elementCount + " 个元素），未清空任何已有成果。可继续用 canvas_get_state / canvas_update_node / canvas_add_node / canvas_layout。" };
    }
    case "ui_generate": {
      const d = await request(base, "POST", "/api/ai/generate", {
        prompt: a.prompt, kind: a.kind, name: a.name, platform: a.platform, width: a.width, style: a.style, theme: a.theme,
        engine: a.engine, stagger: a.stagger, sectionDelay: a.sectionDelay, await: true
      });
      const secs = (d.sections || []).map((s, i) => (i + 1) + ". " + s.sid + " " + s.label + (s.title ? "「" + s.title + "」" : "")).join("\n");
      return {
        data: d,
        text: (d.stopped ? "生成已停止（保留已画出的部分）" : "已生成并实时绘制「" + d.name + "」") +
          "：引擎 " + d.engine + (d.engine === "llm" ? "（" + d.model + "）" : "（内置离线引擎）") +
          (d.kind ? "，形态 " + d.kind : "") + (d.palette ? " · 色板「" + d.palette + "」" : "") +
          "，画布 " + d.width + "px，共 " + d.nodes + " 个元素 / " + (d.sections || []).length + " 个区块，用时 " + (d.ms / 1000).toFixed(1) + "s。\n区块：\n" + secs +
          "\n画布已合并为一步撤销；可继续用 ui_refine 迭代，或用 canvas_export 导出代码。"
      };
    }
    case "ui_refine": {
      const d = await request(base, "POST", "/api/ai/refine", { instruction: a.instruction, engine: a.engine, stagger: a.stagger, await: true });
      return {
        data: d,
        text: (d.stopped ? "微调已停止" : "已应用微调") + "：引擎 " + d.engine + (d.engine === "llm" ? "（" + d.model + "）" : "（内置离线引擎）") +
          "，应用 " + (d.applied || 0) + " 条修改，用时 " + ((d.ms || 0) / 1000).toFixed(1) + "s。当前区块：\n" +
          (d.sections || []).map((s, i) => (i + 1) + ". " + s.sid + " " + s.label + (s.title ? "「" + s.title + "」" : "")).join("\n")
      };
    }
    case "ui_stop": {
      const d = await request(base, "POST", "/api/ai/stop", {});
      return { data: d, text: d.message || (d.ok ? "已请求停止" : "当前没有进行中的任务") };
    }
    default:
      throw new Error("未知工具: " + name);
  }
}

async function handleRpc(msg, base, opts) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    if (msg && msg.id !== undefined) return { jsonrpc: "2.0", id: msg.id, error: { code: -32600, message: "Invalid Request" } };
    return null;
  }
  const isNotification = msg.id === undefined || msg.id === null;
  const reply = (result) => (isNotification ? null : { jsonrpc: "2.0", id: msg.id, result: result });
  const fail = (code, message) => (isNotification ? null : { jsonrpc: "2.0", id: msg.id, error: { code: code, message: message } });
  try {
    switch (msg.method) {
      case "initialize": {
        const pv = (msg.params && msg.params.protocolVersion) || DEFAULT_PROTOCOL;
        return reply({
          protocolVersion: pv,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: "Front Kits 实时画布 MCP（Stitch 式生成 UI）。每次触发先确认项目模式（已有项目 / 新建项目）。两条路径：①整页生成——直接调用 ui_generate({prompt, kind?, platform?, width?, style?, theme?})：平台先做艺术指导（作品形态 + 色板 + 字体气质 + 构图），再流式输出区块并逐个元素实时画到画布（边生成边画，阻塞至完成）；之后用 ui_refine({instruction}) 做迭代修改（换肤/原地重绘/增删区块）、ui_stop 停止、canvas_export 导出代码。②逐元素手绘——已有项目用 canvas_list_projects + canvas_load_project（切勿 canvas_reset）；新建项目 canvas_reset（带 stagger 开启节奏）→ 按视觉顺序 canvas_add_node（省略 x/y 自动流式布局）→ canvas_layout / canvas_update_node 实时补间 → canvas_commit → canvas_export。存疑优先用 ui_generate，让平台内置管线负责设计质量与实时绘制。多语言：节点设 i18nKey + canvas_set_i18n 写词条 + canvas_export 带 locales。每个工具调用都会立即在低代码画布上实时呈现。"
        });
      }
      case "notifications/initialized":
      case "notifications/cancelled":
      case "notifications/roots/list_changed":
        return null;
      case "ping":
        return reply({});
      case "tools/list":
        return reply({ tools: TOOLS });
      case "resources/list":
        return reply({ resources: [] });
      case "prompts/list":
        return reply({ prompts: [] });
      case "tools/call": {
        const name = msg.params && msg.params.name;
        const args = (msg.params && msg.params.arguments) || {};
        if (!TOOLS.some((t) => t.name === name)) return fail(-32602, "未知工具: " + name);
        if (opts && typeof opts.ensure === "function") await opts.ensure();
        try {
          const out = await callTool(name, args, base);
          return reply({
            content: [{ type: "text", text: out.text }],
            structuredContent: out.data || {},
            isError: !!out.isError
          });
        } catch (err) {
          return reply({
            content: [{ type: "text", text: "工具执行失败：" + (err && err.message ? err.message : String(err)) + "。请确认低代码服务正在运行（scripts/lowcode.sh start）。" }],
            isError: true
          });
        }
      }
      default:
        return fail(-32601, "Method not found: " + msg.method);
    }
  } catch (err) {
    return fail(-32603, err && err.message ? err.message : "Internal error");
  }
}

module.exports = { TOOLS, SERVER_INFO, callTool, handleRpc, DEFAULT_PROTOCOL };

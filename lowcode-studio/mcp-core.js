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
    i18nKey: { type: "string", description: "多语言词条 key（可选）" }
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
        background: { type: "string", description: "画布背景色，默认 #ffffff" }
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
        name: a.name, width: a.width, height: a.height, background: a.background
      });
      return {
        data: d,
        text: "已重置画布「" + d.doc.name + "」" + d.doc.canvas.width + "×" + d.doc.canvas.height +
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
          instructions: "Front Kits 实时画布 MCP。生成页面时：canvas_reset → 按视觉顺序逐个 canvas_add_node（省略 x/y 自动流式布局）→ 可按需 canvas_layout / canvas_update_node 做实时布局 → canvas_commit。每个工具调用都会立即在低代码画布上实时绘制出来。"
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

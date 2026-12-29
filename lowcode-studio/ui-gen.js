/* Front Kits Low-Code Studio - Stitch-style generative UI orchestrator
 *
 *   prompt ──► LLM (OpenAI-compatible, streaming)  ──► NDJSON design ops
 *                                                     │
 *             offline planner (no API key needed) ────┤
 *                                                     ▼
 *             design-compiler ──► positioned node tree ──► live canvas (SSE) ──► drawn element by element
 *
 * The canvas is painted while the model is still writing: every line the LLM finishes is compiled
 * and inserted immediately, and every node inside it is drawn with a short stagger.
 */
"use strict";

const DC = require("./design-compiler");
const LLM = require("./llm");
const Planner = require("./ui-planner");

const PLATFORMS = {
  html: "HTML / CSS", vue: "Vue 3", react: "React JSX", tsx: "React + TSX", svelte: "Svelte", tailwind: "Tailwind CSS",
  rn: "React Native", android: "Android · Compose", ios: "iOS · SwiftUI", miniprogram: "微信小程序"
};

const RUNTIME_DIR = require("path").join(__dirname, ".runtime");

const state = {
  busy: false, kind: "", phase: "", stopRequested: false, controller: null,
  startedAt: 0, engine: "", model: "", lastError: ""
};

let host = null;
function attach(h) { host = h; }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function clampNum(v, lo, hi, fb) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
}
function emit(ev) { try { host.broadcast("ai", Object.assign({ at: Date.now() }, ev)); } catch (e) { /* best effort */ } }

/* ---------------- NDJSON parsing ---------------- */

function parseOps(line) {
  let s = String(line || "").trim();
  if (!s) return [];
  if (s.startsWith("```")) {
    // tolerate a fence sharing the line with JSON (```json {"op":...})
    s = s.replace(/^```(json)?/i, "").trim();
  }
  if (s.endsWith("```")) s = s.slice(0, -3).trim();
  if (!s || (s[0] !== "{" && s[0] !== "[")) return [];
  if (/,\s*[}\]]/.test(s)) s = s.replace(/,\s*([}\]])/g, "$1");
  let j;
  try { j = JSON.parse(s); } catch (e) { return []; }
  const out = [];
  const add = (x) => { if (x && typeof x === "object" && typeof x.op === "string") out.push(x); };
  if (Array.isArray(j)) j.forEach(add);
  else if (typeof j.op === "string") add(j);
  else if (Array.isArray(j.ops)) j.ops.forEach(add);
  else if (Array.isArray(j.sections)) {
    if (j.theme || j.name) out.push({ op: "meta", theme: j.theme, name: j.name });
    j.sections.forEach((sec) => out.push(Object.assign({ op: "section" }, sec)));
  }
  return out;
}

class OpStream {
  constructor() { this.items = []; this.ended = false; this.error = null; this.waiters = []; this.buf = ""; this.raw = ""; this.bad = 0; }
  pushChunk(text) {
    if (!text) return;
    if (this.raw.length < 6000) this.raw += text;
    this.buf += text;
    let idx;
    while ((idx = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, idx);
      this.buf = this.buf.slice(idx + 1);
      this._line(line);
    }
    this._wake();
  }
  _line(line) {
    if (!String(line).trim()) return;
    const ops = parseOps(line);
    if (!ops.length) { this.bad += 1; return; }
    for (const op of ops) this.items.push(op);
  }
  end() { if (this.buf.trim()) this._line(this.buf); this.buf = ""; this.ended = true; this._wake(); }
  fail(e) { this.error = e || new Error("模型流中断"); this.ended = true; this._wake(); }
  _wake() { const ws = this.waiters; this.waiters = []; ws.forEach((fn) => { try { fn(); } catch (e) { /* noop */ } }); }
  async *[Symbol.asyncIterator]() {
    while (true) {
      while (this.items.length) yield this.items.shift();
      if (this.error) { const e = this.error; this.error = null; throw e; }
      if (this.ended) return;
      await new Promise((res) => this.waiters.push(res));
    }
  }
}

/* ---------------- prompts ---------------- */

function buildGenerateMessages(prompt, c) {
  const sys = [
    "你是 ZBQ_AI 的「艺术指导 + 界面设计师」，工作方式参考 Google Stitch：不是套模板做网页，而是像画家、设计师一样，先根据需求确定作品形态与艺术方向，再逐块把画面画到画布上（画布会边接收边逐元素落笔）。",
    "",
    "【第一步 · 作品形态 kind】按需求判断，不要所有需求都做成落地页：",
    "- poster 海报/宣传图/封面/活动主视觉：少而强的构图——巨大标题、贴纸徽标、信息条、大字跑马灯；不要导航/价格表/FAQ。",
    "- app 移动端 App 界面：nav + hero + mock(phone) + bento + steps + kpi或testimonials + cta + footer。",
    "- dashboard 数据后台：nav + hero(variant=left) + kpi + mock(dashboard|chart) + features(outline) + cta(banner) + footer。",
    "- menu 菜单/价目表：poster 封面 + menu 价目 + 可选 marquee/quote/gallery + cta + footer。",
    "- editorial 专栏/杂志排版：nav + hero(left) + editorial 图文分栏 + quote + gallery + footer。",
    "- brand 品牌规范：poster 封面 + swatches 规范板 + features(numbered) 原则 + marquee + footer。",
    "- landing 官网/落地页：nav + hero + 按行业取舍 5-9 块（logos / bento 或 features / showcase / gallery / stats / pricing / testimonials / faq / contact / cta / footer），不要每次都端出全部。",
    "",
    "【第二步 · 艺术方向 meta.theme】必须给出一套完整、克制、有辨识度的设计系统，根据主题大胆选色，不要都用蓝紫渐变：",
    "{\"primary\":\"#hex\",\"accent\":\"#hex\",\"bg\":\"#hex\",\"surface\":\"#hex\",\"text\":\"#hex\",\"muted\":\"#hex\",\"border\":\"#hex\",\"inverseBg\":\"#hex\",\"inverseText\":\"#hex\",\"inverseMuted\":\"#hex\",\"radius\":16,\"style\":\"minimal|tech|dark|warm|luxe|playful|fresh|corporate|riso|retro|editorial|mono\",\"name\":\"色板名\",\"font\":\"正文字体栈\",\"headingFont\":\"标题字体栈（可与正文不同）\",\"deco\":\"none|shapes|rings|grid\"}",
    "- 字体只用系统字体栈：衬线 Georgia, 'Songti SC', SimSun, serif ／重磅 'Arial Black', 'Microsoft YaHei', Impact, sans-serif ／等宽 Consolas, 'Courier New', monospace ／无衬线 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif。禁止外链字体或 @import。",
    "- 深色需求：bg/surface 用深色、text 用浅色、inverseBg 用浅色；radius 与气质匹配（复古/社论 0-6，活泼 18-26，科技 8-16）。",
    "- deco 是画面的装饰母题：shapes=大圆角色块与几何贴片，rings=同心圆线，grid=细网格线，none=纯净留白。",
    "",
    "【输出协议】只输出 NDJSON：每行一个合法单行 JSON 对象；不要 markdown 代码块、不要解释文字、不要空行、不要尾逗号。",
    "第 1 行必须是 meta；随后每个区块一行（严格按画面自上而下顺序）；最后一行 {\"op\":\"done\"}。",
    "meta：{\"op\":\"meta\",\"name\":\"作品名称\",\"kind\":\"poster|app|dashboard|menu|editorial|brand|landing\",\"theme\":{...}}",
    "区块：{\"op\":\"section\",\"type\":\"<类型>\",\"variant\":\"<可选变体>\",\"bg\":\"<可选背景>\",...字段}，可用类型：",
    "- nav: brand, links[2-5], cta",
    "- hero: variant \"center|left|split|poster\", eyebrow?, title, subtitle, primary, secondary?, align?(\"center\"|\"left\"), stats?[{value,label}](3个，split/center 时显示), mock?(\"browser|dashboard|chart|phone\"), bg?(\"gradient|plain|alt|soft|inverse|primary\")",
    "- poster: kicker?, edition?, title(短而有力，中文≤14字), subtitle, badge(贴纸短语≤6字), primary, secondary?, meta[{label,value}]×2-4, bg?(\"primary|gradient|contrast|inverse|alt|plain\")",
    "- marquee: items[3-5]（短词，会组成大字字条）, bg?(\"primary|inverse\")",
    "- bento: eyebrow?, title, subtitle?, items[3-4]{icon(单个emoji),title,desc}（第 1 张是主视觉大卡）",
    "- features: variant \"cards|outline|numbered|bento\", eyebrow?, title, subtitle?, columns?(2-4), items[3-6]{icon?(单个emoji),title,desc}",
    "- gallery: eyebrow?, title?, items[3-6]{title,tag?,icon?(单个符号或emoji)}（自动配色板渐变卡片，瀑布流画廊）",
    "- editorial: eyebrow?, title?, items[2-3]{tag,title,text}（大色块数字 + 图文左右分栏）",
    "- menu: eyebrow?, title?, subtitle?, groups[{name,items[{name,desc?,price}]}]",
    "- steps: title?, items[3-4]{title,desc}",
    "- kpi: title?, items[2-4]{value,label,delta?（如 \"+12.4%\"）}",
    "- mock: variant \"browser|dashboard|phone|chart|code\", title?（主题色内联绘制的界面样机）",
    "- swatches: eyebrow?, title?（色板 + 字体样张，设计规范板）",
    "- quote: quote, name, role?, bg?(\"alt|inverse|primary|plain\")",
    "- logos: title, items[4-6]",
    "- showcase: title, subtitle?, bullets?[2-3]",
    "- stats: items[2-4]{value,label}",
    "- pricing: title?, subtitle?, plans[2-3]{name,price,period,desc?,features[3-5],cta,featured?}",
    "- testimonials: title, items[2-3]{quote,name,role}",
    "- faq: title?, items[3-5]{q,a}",
    "- cta: variant \"\"| \"banner\", eyebrow?, title, subtitle?, primary, secondary?",
    "- contact: title, subtitle?, fields[2-4], cta?",
    "- footer: variant \"\"(深色)| \"minimal\"(浅色), brand, tagline, links[3-5], copyright?",
    "",
    "【设计原则】",
    "1. 构图先于堆砌：每屏有强对比的主角（巨大标题 / 大数字 / 色块 / 贴纸徽标），区块之间用 bg（plain/alt/soft/inverse/primary/gradient）交替制造节奏；装饰母题由主题 deco 自动生效，不要重复描述。",
    "2. 文案语言与用户输入一致；写具体、可信、有画面感的真实文案，禁止 Lorem ipsum、占位词、重复句式；除 icon 字段外不要在文案中堆 emoji。",
    "3. 控制长度防溢出：hero/poster 标题中文≤14字（英文≤40字符）；区块 title 中文≤16字；subtitle≤40个中文字；卡片 title≤10个中文字、desc≤32个中文字；poster.meta value≤16个中文字；pricing features 每条≤14个中文字。",
    "4. 数量克制：海报类 4-6 块；App/后台 6-8 块；落地页按需 5-9 块，不要每次都是同一套顺序。数字要具体（99.9%、¥128、12k+）。",
    "5. 示例仅示意格式，不要照抄内容：",
    "{\"op\":\"meta\",\"name\":\"夜航 · 爵士现场海报\",\"kind\":\"poster\",\"theme\":{\"primary\":\"#c94f1e\",\"accent\":\"#1f6f68\",\"bg\":\"#f3e5c3\",\"surface\":\"#e9d7ae\",\"text\":\"#231a12\",\"muted\":\"#6f5a44\",\"border\":\"#d8c194\",\"inverseBg\":\"#10403b\",\"inverseText\":\"#f6ecd2\",\"inverseMuted\":\"#9dbfb6\",\"radius\":4,\"style\":\"retro\",\"name\":\"复古招贴\",\"font\":\"'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif\",\"headingFont\":\"'Arial Black','Microsoft YaHei',Impact,sans-serif\",\"deco\":\"shapes\"}}",
    "{\"op\":\"section\",\"type\":\"poster\",\"kicker\":\"夜航爵士 · 冬季现场\",\"edition\":\"2026 · VOL.03\",\"title\":\"夜航爵士夜\",\"subtitle\":\"三位乐手，一整晚的即兴与摇摆。\",\"badge\":\"早鸟开票\",\"primary\":\"立即购票\",\"secondary\":\"查看阵容\",\"meta\":[{\"label\":\"时间\",\"value\":\"6月18日 19:30\"},{\"label\":\"地点\",\"value\":\"Blue Note 现场\"},{\"label\":\"票价\",\"value\":\"¥128 起\"}],\"bg\":\"primary\"}",
    "{\"op\":\"section\",\"type\":\"marquee\",\"items\":[\"爵士\",\"即兴\",\"摇摆夜\",\"限定现场\"],\"bg\":\"inverse\"}",
    "{\"op\":\"section\",\"type\":\"features\",\"variant\":\"numbered\",\"title\":\"今晚有什么\",\"items\":[{\"title\":\"三重奏\",\"desc\":\"钢琴、贝斯与鼓的经典编制。\"},{\"title\":\"开放即兴\",\"desc\":\"第二场欢迎乐手上台 jam。\"}]}",
    "{\"op\":\"section\",\"type\":\"cta\",\"variant\":\"banner\",\"title\":\"席位有限\",\"subtitle\":\"早鸟票售完即止。\",\"primary\":\"立即购票\"}",
    "{\"op\":\"done\"}"
  ].join("\n");
  const user = [
    "目标平台：" + c.platformLabel + "（画布宽度 " + c.W + "px，" + (c.W < 640 ? "移动端单列布局" : "桌面端多列布局") + "）",
    "文案语言：" + (c.lang === "zh" ? "中文" : "English"),
    c.kind && c.kind !== "auto" ? "作品形态指定：" + c.kind + "（请按该形态设计）" : "作品形态：由你判断（poster/app/dashboard/menu/editorial/brand/landing 之一）",
    c.style ? "风格倾向：" + c.style : "",
    c.theme ? "色彩倾向：" + c.theme : "",
    "作品名称：" + (c.name || "自动"),
    "",
    "用户需求：" + prompt,
    "",
    "现在直接从 meta 行开始输出 NDJSON（不要任何其他文字）。"
  ].filter(Boolean).join("\n");
  return [{ role: "system", content: sys }, { role: "user", content: user }];
}

function buildRefineMessages(ai, instruction, c) {
  const sys = [
    "你是 ZBQ_AI 的界面迭代引擎。画布上已经有你生成的界面，用户给出了修改意见。",
    "只输出 NDJSON 补丁指令：每行一个 JSON 对象，不要 markdown、不要解释；最后一行输出 {\"op\":\"done\"}。",
    "",
    "可用补丁：",
    "{\"op\":\"set_theme\",\"theme\":{...}}  // 传完整的新主题（可改配色/字体 headingFont/圆角/装饰 deco），画布会自动为全部元素换肤",
    "{\"op\":\"replace_section\",\"id\":\"s3\",\"section\":{...}}  // 原地替换某个区块（section 必须是带 type 的完整区块定义）",
    "{\"op\":\"add_section\",\"after\":\"s2\",\"section\":{...}}  // 在某个区块之后插入新区块；after 省略则加到末尾",
    "{\"op\":\"remove_section\",\"id\":\"s5\"}",
    "",
    "区块字段与生成时一致，可用类型：nav/hero/poster/marquee/bento/features/gallery/editorial/menu/steps/kpi/mock/swatches/quote/logos/showcase/stats/pricing/testimonials/faq/cta/contact/footer；hero 与 features 支持 variant（hero: center|left|split|poster；features: cards|outline|numbered|bento），poster/editorial/menu/bento/gallery/kpi/mock/steps/swatches/quote 是完整独立的区块类型。",
    "",
    "规则：",
    "1. 只改用户要求的部分，其余保持原样；文案语言与现有界面一致。",
    "2. 要改区块内的文案/条目/价格时，用 replace_section 输出该区块的完整新定义（参考下方当前定义，保留未要求修改的字段）。",
    "3. 长度限制：标题≤14中文字，卡片 title≤10中文字、desc≤32中文字；短标题、大字优先。",
    "4. 不要输出 meta；主题颜色必须用 #hex，theme 若是新风格请给全 10 个颜色 + radius + font + headingFont。",
    "5. 用户说“换个风格/更活泼/更高级/复古一点”这类要求时，可同时输出 set_theme + 必要的 replace_section（例如把 hero 的 variant 换成 poster 或 split，把 features 换成 bento）。"
  ].join("\n");
  const outline = ai.sections.map((s, i) => (i + 1) + ". " + s.sid + " [" + s.type + (s.spec && s.spec.variant ? ":" + s.spec.variant : "") + "] " + JSON.stringify(s.spec)).join("\n");
  const user = "当前主题：" + JSON.stringify(ai.theme || {}) + "\n画布宽度：" + c.W + "px\n\n当前区块定义（每行一个区块）：\n" + outline +
    "\n\n修改意见：" + instruction + "\n\n现在直接输出补丁 NDJSON。";
  return [{ role: "system", content: sys }, { role: "user", content: user }];
}

/* ---------------- node tree insertion ---------------- */

function toInput(tpl, parentId, y) {
  return {
    tag: tpl.tag, label: tpl.label, text: tpl.text, html: tpl.html, attrs: tpl.attrs, style: tpl.style,
    x: tpl.x, y: y == null ? tpl.y : y, w: tpl.w, h: tpl.h, parentId: parentId || undefined
  };
}

async function insertTree(tpl, parentId, ctx, yOverride) {
  if (ctx.isStopped()) return null;
  const { node } = host.addNode(toInput(tpl, parentId, yOverride));
  const ai = host.aiState();
  if (tpl.role) ai.roles[node.id] = { role: tpl.role, opts: tpl.opts || {}, sid: ctx.sid || "" };
  ctx.nodes += 1;
  await ctx.pace();
  for (const ch of tpl.children || []) {
    if (ctx.isStopped()) break;
    await insertTree(ch, node.id, ctx, null);
  }
  return node;
}

function ensureCanvas(h) {
  const doc = host.getDoc();
  const want = Math.max(600, Math.round(h));
  if (Math.abs(want - doc.canvas.height) > 1) host.setCanvas({ height: want });
}

function applyTheme(theme, ctx) {
  ctx.theme = theme;
  const ai = host.aiState();
  ai.theme = theme;
  host.setCanvas({ background: theme.bg });
  emit({ type: "theme", theme: theme });
}

async function applySection(op, ctx, extra) {
  const ex = extra || {};
  const src = (op.section && typeof op.section === "object") ? op.section : op;
  const sec = Object.assign({}, src);
  delete sec.op;
  if (!sec.type) sec.type = (op.type || (op.section && op.section.type) || "features");
  const tpl = DC.compileSection(sec, { width: ctx.W, theme: ctx.theme });
  const ai = host.aiState();
  const top = ex.atTop != null ? ex.atTop : ctx.top;
  // replaced sections keep their sid so later ops (and the next refine round) can still reference them
  const sid = ex.sid || ("s" + ((ai.seq || 0) + 1));
  if (!ex.sid) ai.seq = (ai.seq || 0) + 1;
  ctx.sid = sid;
  ensureCanvas(top + tpl.height);
  emit({ type: "phase", phase: "draw", text: "正在绘制「" + tpl.label + "」" + (tpl.title ? "：" + tpl.title : "") });
  const before = ctx.nodes;
  const root = await insertTree(tpl.root, null, ctx, top);
  if (!root) { if (!ex.sid) ai.seq -= 1; return null; }
  const rec = { sid: sid, type: tpl.type, label: tpl.label, title: tpl.title, nodeId: root.id, top: top, height: tpl.height, spec: sec };
  if (ex.index != null && ex.index >= 0 && ex.index <= ai.sections.length) ai.sections.splice(ex.index, 0, rec);
  else ai.sections.push(rec);
  if (ex.atTop == null) ctx.top = top + tpl.height;
  emit({ type: "section", sid: sid, index: ai.sections.indexOf(rec) + 1, stype: tpl.type, label: tpl.label, title: tpl.title, nodes: ctx.nodes - before, top: top, height: tpl.height });
  return rec;
}

// Re-stack section roots after in-place edits (replace / add / remove) and resize the canvas.
async function reflowSections(ctx, fromIdx) {
  const ai = host.aiState();
  let y = 0;
  for (let i = 0; i < ai.sections.length; i++) {
    const s = ai.sections[i];
    if (i >= (fromIdx || 0) && s.top !== y) {
      s.top = y;
      host.updateNode(s.nodeId, { y: y });
      await sleep(12);
    }
    y += s.height;
  }
  ensureCanvas(Math.max(600, y));
  // keep DOM / export order in sync with the visual order (new sections are appended to the node list)
  if (host.reorder) {
    const order = ai.sections.map((s) => s.nodeId);
    const cur = host.getDoc().nodes.map((n) => n.id);
    if (order.join(",") !== cur.join(",")) host.reorder(order);
  }
}

/* ---------------- generate ---------------- */

function deriveName(prompt) {
  const s = String(prompt || "").replace(/\s+/g, " ").trim();
  return (s.length > 14 ? s.slice(0, 14) + "…" : s) || "AI 生成页面";
}

function langOf(text) {
  return (String(text).match(/[\u4e00-\u9fff]/g) || []).length >= 2 ? "zh" : "en";
}

async function generate(opts) {
  const o = opts || {};
  if (state.busy) {
    const e = new Error("已有 AI 任务进行中（" + (state.kind === "refine" ? "微调" : "生成") + "），请稍候或先停止");
    e.status = 409; throw e;
  }
  let prompt = String(o.prompt || "").trim();
  if (!prompt) { const e = new Error("请填写 prompt：描述你想生成的界面"); e.status = 400; throw e; }
  if (prompt.length > 2000) prompt = prompt.slice(0, 2000);
  const platform = String(o.platform || "html").toLowerCase();
  const platformLabel = PLATFORMS[platform] || platform;
  const W = Math.round(clampNum(o.width, 320, 1600, 1200));
  const engineReq = String(o.engine || "auto").toLowerCase();
  const llmSt = LLM.status();
  if (engineReq === "llm" && !llmSt.configured) {
    const e = new Error("尚未配置 LLM：请在 AI 面板的模型设置里填写 OpenAI 兼容接口，或改用 engine=local 走内置引擎");
    e.status = 400; throw e;
  }
  const useLlm = engineReq !== "local" && llmSt.configured;
  const kindReq = String(o.kind || "auto").toLowerCase();
  const kindOpt = (kindReq && kindReq !== "auto" && Planner.KINDS.includes(kindReq)) ? kindReq : undefined;
  const lang = langOf(prompt);
  const plan = useLlm ? null : Planner.localPlan(prompt, { style: o.style, theme: o.theme, name: o.name, lang: lang, kind: kindOpt, width: W });
  const explicitName = o.name ? String(o.name).trim().slice(0, 40) : "";
  const name = explicitName || (plan ? plan.name : deriveName(prompt));
  const kindName = plan ? plan.kind : (kindOpt || "landing");
  const stagger = Math.round(clampNum(o.stagger, 0, 500, useLlm ? 42 : 52));
  const sectionDelay = Math.round(clampNum(o.sectionDelay, 0, 3000, useLlm ? 140 : 170));
  const initialTheme = (o.theme && (DC.THEME_PRESETS[o.theme] || o.theme)) || (o.style && DC.THEME_PRESETS[o.style]) || null;

  state.busy = true; state.kind = "generate"; state.phase = "think"; state.stopRequested = false;
  state.startedAt = Date.now(); state.engine = useLlm ? "llm" : "local";
  state.model = useLlm ? llmSt.model : "stitch-local"; state.lastError = "";
  const controller = new AbortController();
  state.controller = controller;

  host.reset({ name: name, width: W, height: 900, background: "#ffffff", platform: platform, stagger: 0 });
  const ctx = {
    W: W, platform: platform, lang: lang, theme: DC.normalizeTheme(initialTheme || DC.THEME_PRESETS.minimal),
    top: 0, nodes: 0, sid: "", stagger: stagger, sectionDelay: sectionDelay,
    isStopped: () => state.stopRequested,
    pace: async () => { if (!state.stopRequested && stagger > 0) await sleep(stagger); }
  };
  const aiSt = host.aiState(); aiSt.kind = kindName;
  emit({ type: "start", kind: "generate", engine: state.engine, model: state.model, prompt: prompt, name: name, width: W, platform: platform, platformLabel: platformLabel, lang: lang, artKind: kindName });
  emit({ type: "phase", phase: "think", text: useLlm ? "正在让 " + state.model + " 以艺术指导视角确定作品形态与视觉方向…" : "正在解读需求：判断作品形态、色彩气质与构图方式…" });

  const started = Date.now();
  let commitLabel = "AI 生成 · " + name;
  try {
    if (useLlm) {
      const messages = buildGenerateMessages(prompt, { W: W, platformLabel: platformLabel, lang: lang, style: o.style, theme: o.theme, name: explicitName, kind: kindOpt || "auto" });
      const stream = new OpStream();
      const done = LLM.streamChat({ messages: messages, temperature: 0.8, signal: controller.signal, onDelta: (t) => stream.pushChunk(t) })
        .then((r) => { stream.end(); return r; })
        .catch((e) => { stream.fail(e); });
      let sawTheme = false;
      for await (const op of stream) {
        if (state.stopRequested) break;
        const t = String(op.op || "").toLowerCase();
        if (t === "meta") {
          if (!sawTheme) {
            applyTheme(DC.normalizeTheme(Object.assign({}, ctx.theme, op.theme || {})), ctx);
            sawTheme = true;
          }
          if (op.name && !explicitName) {
            const nm = String(op.name).trim().slice(0, 40);
            if (nm) { host.rename(nm); commitLabel = "AI 生成 · " + nm; }
          }
          if (op.theme && op.theme.kind) host.aiState().kind = String(op.theme.kind);
          else if (op.kind) host.aiState().kind = String(op.kind);
          continue;
        }
        if (t === "section") {
          if (!sawTheme) { applyTheme(ctx.theme, ctx); sawTheme = true; }
          await applySection(op, ctx);
          if (state.stopRequested) break;
          if (sectionDelay) await sleep(sectionDelay);
          continue;
        }
        if (t === "done") break;
      }
      await done;
      if (!state.stopRequested && !host.aiState().sections.length) {
        const e = new Error("模型没有返回可解析的界面区块（未收到任何 section）。请换一个模型或重试。");
        e.status = 502; throw e;
      }
    } else {
      for (const op of plan.ops) {
        if (state.stopRequested) break;
        const t = String(op.op || "").toLowerCase();
        if (t === "meta") {
          await sleep(240);
          if (state.stopRequested) break;
          applyTheme(DC.normalizeTheme(Object.assign({}, ctx.theme, op.theme || {})), ctx);
          continue;
        }
        if (t === "section") {
          await applySection(op, ctx);
          if (state.stopRequested) break;
          if (sectionDelay) await sleep(sectionDelay);
          continue;
        }
        if (t === "done") break;
      }
      if (!state.stopRequested && !host.aiState().sections.length) {
        const e = new Error("内置引擎未能生成任何区块"); e.status = 500; throw e;
      }
    }
    const ms = Date.now() - started;
    const ai = host.aiState();
    const doc = host.getDoc();
    host.commit(commitLabel);
    state.phase = "done";
    const summary = {
      ok: true, stopped: !!state.stopRequested, engine: state.engine, model: state.model,
      name: doc.name, prompt: prompt, kind: (plan && plan.kind) || ai.kind || kindName, palette: (ai.theme && ai.theme.name) || "", width: W, platform: platform, platformLabel: platformLabel,
      nodes: ctx.nodes, sections: ai.sections.map((s) => ({ sid: s.sid, type: s.type, label: s.label, title: s.title })),
      ms: ms, theme: ai.theme, canvas: doc.canvas
    };
    if (state.stopRequested) emit({ type: "stopped", sections: ai.sections.length, nodes: ctx.nodes, ms: ms });
    else emit({ type: "done", kind: "generate", engine: state.engine, model: state.model, sections: ai.sections.length, nodes: ctx.nodes, ms: ms, name: doc.name });
    return summary;
  } catch (err) {
    const stopped = state.stopRequested || (err && err.code === "ABORTED");
    const ms = Date.now() - started;
    const ai = host.aiState();
    if (stopped) {
      if (ai.sections.length) host.commit("AI 生成（已停止）");
      emit({ type: "stopped", sections: ai.sections.length, nodes: ctx.nodes, ms: ms });
      return { ok: true, stopped: true, engine: state.engine, model: state.model, name: host.getDoc().name, nodes: ctx.nodes, sections: ai.sections.map((s) => ({ sid: s.sid, type: s.type, label: s.label, title: s.title })), ms: ms, canvas: host.getDoc().canvas };
    }
    state.lastError = err && err.message ? err.message : String(err);
    if (ai.sections.length) { try { host.commit("AI 生成（中断）"); } catch (e) { /* noop */ } }
    emit({ type: "error", message: state.lastError });
    throw err;
  } finally {
    state.busy = false; state.phase = ""; state.controller = null; state.kind = "";
  }
}

/* ---------------- refine ---------------- */

async function applyRefineOp(op, ctx) {
  const ai = host.aiState();
  const t = String(op.op || "").toLowerCase();

  if (t === "set_theme") {
    const next = DC.normalizeTheme(Object.assign({}, ai.theme || {}, op.theme || {}));
    ai.theme = next; ctx.theme = next;
    host.setCanvas({ background: next.bg });
    emit({ type: "phase", phase: "draw", text: "应用新设计规范（主色 " + next.primary + "，圆角 " + next.radius + "px）…" });
    const roles = ai.roles || {};
    let changed = 0;
    for (const id of Object.keys(roles)) {
      if (ctx.isStopped()) break;
      const node = host.getNode(id);
      if (!node) { delete roles[id]; continue; }
      const r = roles[id];
      host.updateNode(id, { style: DC.S(r.role, next, r.opts || {}) });
      changed += 1;
      if (changed % 6 === 0) await sleep(14);
    }
    ctx.nodes += changed;
    ctx.applied += 1;
    emit({ type: "op", op: "set_theme", text: "主题更新：" + changed + " 个元素换肤" });
    return;
  }

  if (t === "replace_section") {
    const id = String(op.id || op.sid || op.target || "");
    const idx = ai.sections.findIndex((s) => s.sid === id);
    const src = (op.section && typeof op.section === "object") ? op.section : null;
    if (idx < 0 || !src) { emit({ type: "phase", text: "未找到区块 " + id + " 或缺少 section 定义，已忽略该指令" }); return; }
    const old = ai.sections[idx];
    const sec = Object.assign({}, src);
    if (!sec.type) sec.type = old.type;
    emit({ type: "op", op: "replace_section", text: "重绘区块 " + id + "（" + (DC.SECTION_LABELS[sec.type] || sec.type) + "）" });
    host.removeNode(old.nodeId);
    for (const k of Object.keys(ai.roles)) if (ai.roles[k].sid === old.sid) delete ai.roles[k];
    ai.sections.splice(idx, 1);
    if (old.sid === ctx.sid) ctx.sid = "";
    await applySection({ op: "section", section: sec }, ctx, { atTop: old.top, index: idx, sid: old.sid });
    await reflowSections(ctx, idx + 1);
    ctx.applied += 1;
    return;
  }

  if (t === "add_section") {
    const src = (op.section && typeof op.section === "object") ? op.section : null;
    if (!src) return;
    const after = op.after || op.afterId || op.id || "";
    const idx = after ? ai.sections.findIndex((s) => s.sid === after) : -1;
    const insertAt = idx >= 0 ? idx + 1 : ai.sections.length;
    const prev = insertAt > 0 ? ai.sections[insertAt - 1] : null;
    const top = prev ? prev.top + prev.height : 0;
    const sec = Object.assign({}, src);
    if (!sec.type) sec.type = "features";
    emit({ type: "op", op: "add_section", text: "新增区块" + (after ? "（在 " + after + " 之后）" : "（末尾）") + "：" + (DC.SECTION_LABELS[sec.type] || sec.type) });
    await applySection({ op: "section", section: sec }, ctx, { atTop: top, index: insertAt });
    await reflowSections(ctx, insertAt + 1);
    ctx.applied += 1;
    return;
  }

  if (t === "remove_section") {
    const id = String(op.id || op.sid || op.target || "");
    const idx = ai.sections.findIndex((s) => s.sid === id);
    if (idx < 0) { emit({ type: "phase", text: "未找到要移除的区块 " + id }); return; }
    const rec = ai.sections[idx];
    emit({ type: "op", op: "remove_section", text: "移除区块 " + id + "（" + (rec.label || rec.type) + "）" });
    host.removeNode(rec.nodeId);
    for (const k of Object.keys(ai.roles)) if (ai.roles[k].sid === rec.sid) delete ai.roles[k];
    ai.sections.splice(idx, 1);
    await reflowSections(ctx, idx);
    ctx.applied += 1;
    return;
  }
  // unknown ops are ignored so a chatty model never breaks the canvas
}

async function refine(opts) {
  const o = opts || {};
  if (state.busy) {
    const e = new Error("已有 AI 任务进行中（" + (state.kind === "refine" ? "微调" : "生成") + "），请稍候或先停止");
    e.status = 409; throw e;
  }
  const instruction = String(o.instruction || o.prompt || "").trim();
  if (!instruction) { const e = new Error("请填写微调指令，例如：把主色改成橙色"); e.status = 400; throw e; }
  const ai0 = host.aiState();
  if (!ai0.sections || !ai0.sections.length) {
    const e = new Error("当前画布还没有 AI 生成的页面：请先用 ui_generate 生成，再基于它做微调");
    e.status = 400; throw e;
  }
  const engineReq = String(o.engine || "auto").toLowerCase();
  const llmSt = LLM.status();
  if (engineReq === "llm" && !llmSt.configured) { const e = new Error("尚未配置 LLM，无法做智能微调"); e.status = 400; throw e; }
  const useLlm = engineReq !== "local" && llmSt.configured;

  state.busy = true; state.kind = "refine"; state.phase = "think"; state.stopRequested = false;
  state.startedAt = Date.now(); state.engine = useLlm ? "llm" : "local";
  state.model = useLlm ? llmSt.model : "stitch-local"; state.lastError = "";
  const controller = new AbortController();
  state.controller = controller;

  const ctx = {
    W: host.getDoc().canvas.width, platform: host.getDoc().platform || "html", lang: langOf(instruction),
    theme: ai0.theme || DC.normalizeTheme({}), top: 0, nodes: 0, sid: "",
    stagger: Math.round(clampNum(o.stagger, 0, 500, 30)), sectionDelay: 120,
    applied: 0, isStopped: () => state.stopRequested,
    pace: async () => { if (!state.stopRequested && ctx.stagger > 0) await sleep(ctx.stagger); }
  };
  emit({ type: "start", kind: "refine", engine: state.engine, model: state.model, instruction: instruction });
  emit({ type: "phase", phase: "think", text: useLlm ? "正在让 " + state.model + " 理解修改意见…" : "内置引擎正在解析修改意见…" });

  const started = Date.now();
  try {
    if (useLlm) {
      const messages = buildRefineMessages(ai0, instruction, { W: ctx.W, lang: ctx.lang });
      const stream = new OpStream();
      const done = LLM.streamChat({ messages: messages, temperature: 0.55, signal: controller.signal, onDelta: (t) => stream.pushChunk(t) })
        .then((r) => { stream.end(); return r; })
        .catch((e) => { stream.fail(e); });
      for await (const op of stream) {
        if (state.stopRequested) break;
        const t = String(op.op || "").toLowerCase();
        if (t === "done") break;
        if (t === "meta") continue;
        await applyRefineOp(op, ctx);
        if (state.stopRequested) break;
        if (ctx.sectionDelay) await sleep(ctx.sectionDelay);
      }
      await done;
    } else {
      const ops = Planner.localRefine(instruction, ai0, { lang: ctx.lang });
      if (!ops.length) {
        const e = new Error("内置引擎只支持简单微调（改主色、深色/浅色、圆角、增删区块）。在 AI 面板配置 LLM 后即可理解任意修改。");
        e.status = 400; throw e;
      }
      for (const op of ops) {
        if (state.stopRequested) break;
        await sleep(180);
        await applyRefineOp(op, ctx);
        if (state.stopRequested) break;
        await sleep(ctx.sectionDelay);
      }
    }
    const ms = Date.now() - started;
    if (!ctx.applied && !state.stopRequested) {
      const e = new Error("模型没有返回可执行的修改指令，请换一种说法或重试"); e.status = 502; throw e;
    }
    host.commit("AI 微调 · " + (host.getDoc().name || ""));
    const ai = host.aiState();
    if (state.stopRequested) emit({ type: "stopped", sections: ai.sections.length, nodes: ctx.nodes, ms: ms });
    else emit({ type: "done", kind: "refine", engine: state.engine, model: state.model, applied: ctx.applied, ms: ms });
    return {
      ok: true, stopped: !!state.stopRequested, engine: state.engine, model: state.model, applied: ctx.applied, ms: ms,
      sections: ai.sections.map((s) => ({ sid: s.sid, type: s.type, label: s.label, title: s.title })),
      nodes: ctx.nodes, canvas: host.getDoc().canvas
    };
  } catch (err) {
    const stopped = state.stopRequested || (err && err.code === "ABORTED");
    if (stopped) {
      const ai = host.aiState();
      if (ctx.applied) host.commit("AI 微调（已停止）");
      emit({ type: "stopped", sections: ai.sections.length, nodes: ctx.nodes, ms: Date.now() - started });
      return { ok: true, stopped: true, engine: state.engine, model: state.model, applied: ctx.applied, nodes: ctx.nodes, ms: Date.now() - started };
    }
    state.lastError = err && err.message ? err.message : String(err);
    emit({ type: "error", message: state.lastError });
    throw err;
  } finally {
    state.busy = false; state.phase = ""; state.controller = null; state.kind = "";
  }
}

function stop() {
  if (!state.busy) return { ok: false, message: "当前没有进行中的 AI 任务" };
  state.stopRequested = true;
  try { if (state.controller) state.controller.abort(); } catch (e) { /* noop */ }
  return { ok: true, message: "已请求停止，正在收尾…" };
}

function status() {
  const ai = host ? host.aiState() : { sections: [] };
  return {
    busy: state.busy, kind: state.kind, phase: state.phase, engine: state.engine, model: state.model,
    startedAt: state.startedAt, lastError: state.lastError, llm: LLM.status(),
    theme: ai.theme || null,
    outline: (ai.sections || []).map((s) => ({ sid: s.sid, type: s.type, label: s.label, title: s.title, top: s.top, height: s.height }))
  };
}

module.exports = { attach, generate, refine, stop, status, parseOps, PLATFORMS, RUNTIME_DIR };

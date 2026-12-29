/* Front Kits Low-Code Studio - Design DSL compiler (Stitch-style generative UI)
 *
 * LLM (or the offline art director) streams a compact NDJSON "design spec":
 *   {"op":"meta","name":"...","kind":"poster","theme":{...}}
 *   {"op":"section","type":"poster","variant":..., ...fields}
 *   {"op":"done"}
 * This module turns each section spec into a positioned node tree on the live canvas.
 * Every node carries a design *role* (+ tone) so the theme can be re-skinned in place (refine).
 */
"use strict";

const K = require("./design-kit");
const { DEFAULT_THEME, THEME_PRESETS, normalizeTheme, S, mix, rgba, luminance, isColor } = K;

/* ---------------- small utils ---------------- */

const SECTION_LABELS = {
  nav: "导航栏", hero: "首屏", logos: "品牌墙", features: "特性区块", showcase: "产品展示",
  stats: "数据指标", pricing: "价格方案", testimonials: "用户评价", faq: "常见问题", cta: "行动号召",
  contact: "联系表单", footer: "页脚",
  poster: "海报", marquee: "字条跑马灯", bento: "便当格", gallery: "作品画廊", editorial: "图文专栏",
  menu: "价目菜单", steps: "步骤流程", kpi: "数据卡片", mock: "界面样机", swatches: "设计规范板", quote: "大字引言"
};

function str(v, max) {
  const s = v == null ? "" : String(v).replace(/\s+/g, " ").trim();
  return max && s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function textWidth(text, fs) {
  let w = 0;
  for (const ch of String(text || "")) {
    w += /[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? fs : ch === " " ? fs * 0.28 : fs * 0.56;
  }
  return Math.ceil(w);
}

function bool(v) { return v === true || v === "true" || v === 1; }

// estimated wrapped line count for a text box
function linesOf(text, fs, availW, max) {
  const n = Math.max(1, Math.ceil(textWidth(text, fs) / Math.max(60, availW)));
  return Math.min(max || 3, n);
}

function mk(g, tag, label, role, opts, p) {
  p = p || {};
  const o = opts || {};
  const style = S(role, g.t, o);
  return {
    tag: tag,
    label: label,
    role: role,
    opts: o,
    text: p.text == null ? "" : String(p.text),
    html: p.html || "",
    attrs: p.attrs || {},
    style: style,
    x: Math.round(p.x || 0),
    y: Math.round(p.y || 0),
    w: Math.max(4, Math.round(p.w || 4)),
    h: p.h == null ? null : Math.max(1, Math.round(p.h)),
    children: p.children || []
  };
}

// which text tone sits on a given section background
function bgTone(bg) {
  if (bg === "primary" || bg === "contrast") return "primary";
  if (bg === "inverse") return "inverse";
  if (bg === "accent") return "accent";
  return "fg";
}

function heroBtnRoles(tone) {
  if (tone === "primary" || tone === "accent") return { primary: "btnOnPrimary", ghost: "btnOnPrimaryGhost" };
  if (tone === "inverse") return { primary: "btnPrimary", ghost: "btnGhostInverse" };
  return { primary: "btnPrimary", ghost: "btnGhost" };
}

function normalizeList(v, max) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, max || 8);
}

/* ---------------- decorative shapes (art direction) ---------------- */

function decoNodes(g, H, o) {
  o = o || {};
  const { W, t, mobile, MX, CW } = g;
  const kind = o.deco || t.deco;
  const out = [];
  if (!kind || kind === "none" || o.off) return out;
  const onColor = o.tone === "primary" || o.tone === "accent" || o.tone === "inverse";
  const add = (x, y, w, h, style) => {
    const n = mk(g, "div", "装饰图形", "shape", {}, { x: x, y: y, w: w, h: h, attrs: { "data-deco": "1" } });
    n.style = Object.assign({ position: "absolute" }, n.style, style);
    out.push(n);
  };
  const fill = onColor ? "rgba(255,255,255,.13)" : rgba(t.primary, 0.11);
  const stroke = onColor ? "rgba(255,255,255,.34)" : rgba(t.primary, 0.26);
  const accentFill = onColor ? "rgba(255,255,255,.28)" : t.accent;
  if (kind === "shapes") {
    add(W - (mobile ? 150 : 260), mobile ? -70 : -130, mobile ? 270 : 470, mobile ? 270 : 470, { background: fill, borderRadius: "50%" });
    add(-(mobile ? 56 : 96), H - (mobile ? 130 : 200), mobile ? 190 : 340, mobile ? 190 : 340, { border: "2px solid " + stroke, borderRadius: "50%" });
    if (!mobile) add(Math.round(W * 0.58), Math.round(H * 0.2), 54, 54, { background: accentFill, transform: "rotate(18deg)", borderRadius: "14px" });
  } else if (kind === "rings") {
    add(W - (mobile ? 170 : 320), mobile ? 44 : -90, mobile ? 270 : 430, mobile ? 270 : 430, { border: "2px solid " + stroke, borderRadius: "50%" });
    add(W - (mobile ? 110 : 220), mobile ? 104 : -30, mobile ? 150 : 250, mobile ? 150 : 250, { border: "2px solid " + (onColor ? "rgba(255,255,255,.2)" : rgba(t.accent, 0.4)), borderRadius: "50%" });
    if (!mobile) add(MX, Math.round(H - 128), 66, 66, { background: accentFill, borderRadius: "50%" });
  } else if (kind === "grid") {
    const line = onColor ? "rgba(255,255,255,.16)" : rgba(t.text, 0.07);
    for (let i = 1; i <= 3; i++) add(MX + Math.round(CW * (i / 4)), 0, 1, H, { background: line, borderRadius: "0" });
    add(0, Math.round(H * 0.44), W, 1, { background: line, borderRadius: "0" });
  }
  return out;
}

/* ---------------- mock UI illustrations (theme-aware inline HTML) ---------------- */

function browserMock(t) {
  const soft = mix(t.primary, t.bg, 0.86);
  const line = mix(t.primary, t.bg, 0.68);
  const bars = [38, 62, 48, 78, 56, 92, 70, 84, 64, 96];
  let side = "";
  for (let i = 0; i < 5; i++) side += "<div style='height:8px;border-radius:4px;margin-bottom:11px;background:" + (i === 0 ? t.primary : line) + ";width:" + (i === 0 ? 72 : 52 + ((i * 13) % 34)) + "%'></div>";
  let cards = "";
  for (let i = 0; i < 3; i++) cards += "<div style='flex:1;height:44px;border-radius:9px;background:" + soft + ";border:1px solid " + line + "'></div>";
  let cols = "";
  bars.forEach((h, i) => { cols += "<div style='flex:1;height:" + h + "%;border-radius:5px 5px 2px 2px;background:" + (i % 3 === 1 ? t.primary : mix(t.primary, t.bg, 0.45)) + ";opacity:" + (i % 3 === 1 ? 1 : 0.82) + "'></div>"; });
  return "<div style='position:absolute;inset:0;padding:14px 18px;box-sizing:border-box'>" +
    "<div style='position:absolute;left:18px;right:18px;top:34px;bottom:16px;border-radius:14px;background:" + t.bg + ";box-shadow:0 22px 46px rgba(0,0,0,.2);border:1px solid " + rgba(t.text, 0.08) + ";overflow:hidden'>" +
    "<div style='height:30px;display:flex;align-items:center;gap:6px;padding:0 12px;border-bottom:1px solid " + t.border + ";background:" + t.surface + "'>" +
    "<i style='width:8px;height:8px;border-radius:50%;background:#fb7185;display:block'></i><i style='width:8px;height:8px;border-radius:50%;background:#fbbf24;display:block'></i><i style='width:8px;height:8px;border-radius:50%;background:#34d399;display:block'></i>" +
    "<span style='margin-left:8px;padding:2px 12px;border-radius:999px;background:" + t.bg + ";font-size:10px;color:" + t.muted + ";line-height:16px'>app.zbq.ai/workspace</span></div>" +
    "<div style='position:absolute;left:0;right:0;top:30px;bottom:0;display:flex'>" +
    "<div style='width:23%;padding:14px;box-sizing:border-box;background:" + soft + "'>" + side + "</div>" +
    "<div style='flex:1;padding:14px;box-sizing:border-box'><div style='display:flex;gap:10px'>" + cards + "</div>" +
    "<div style='display:flex;align-items:flex-end;gap:8px;height:calc(100% - 62px);margin-top:12px;padding:0 4px'>" + cols + "</div></div>" +
    "</div></div>" +
    "<div style='position:absolute;left:8px;top:16px;padding:2px 10px;border-radius:999px;background:" + t.bg + ";box-shadow:0 6px 16px rgba(0,0,0,.14);font-size:10px;color:" + t.text + ";font-weight:600'>● Live preview</div>" +
    "</div>";
}

function dashMock(t) {
  const soft = mix(t.primary, t.bg, 0.88);
  const line = mix(t.primary, t.bg, 0.7);
  const pts = [[0, 78], [40, 64], [80, 70], [120, 46], [160, 54], [200, 30], [240, 36], [280, 16]];
  const poly = pts.map((p) => p[0] + "," + p[1]).join(" ");
  const area = "0,100 " + poly + " 280,100";
  let nav = "";
  for (let i = 0; i < 6; i++) nav += "<div style='display:flex;align-items:center;gap:7px;margin-bottom:12px'><i style='display:block;width:12px;height:12px;border-radius:4px;background:" + (i === 0 ? t.primary : line) + "'></i><span style='height:6px;border-radius:3px;background:" + (i === 0 ? t.primary : line) + ";width:" + (i === 0 ? 58 : 44) + "%;display:block'></span></div>";
  let kpis = "";
  ["$48.2k", "12,480", "4.9%"].forEach((v, i) => {
    kpis += "<div style='flex:1;padding:12px 12px 10px;border-radius:11px;background:" + (i === 1 ? t.primary : soft) + ";border:1px solid " + (i === 1 ? t.primary : line) + "'>" +
      "<div style='font-size:9px;letter-spacing:1px;text-transform:uppercase;color:" + (i === 1 ? rgba(t.onPrimary, 0.8) : t.muted) + "'>" + ["REVENUE", "ACTIVE USERS", "CONVERSION"][i] + "</div>" +
      "<div style='font-size:19px;font-weight:800;margin-top:4px;color:" + (i === 1 ? t.onPrimary : t.text) + ";font-family:" + (t.headingFont || t.font) + "'>" + v + "</div></div>";
  });
  let rows = "";
  for (let i = 0; i < 3; i++) rows += "<div style='display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid " + t.border + "'><i style='display:block;width:18px;height:18px;border-radius:6px;background:" + soft + "'></i><span style='height:6px;border-radius:3px;background:" + line + ";width:" + (40 + i * 9) + "%'></span><span style='margin-left:auto;height:6px;border-radius:3px;background:" + t.primary + ";width:28px;opacity:.75'></span></div>";
  return "<div style='position:absolute;inset:0;padding:16px 20px;box-sizing:border-box'>" +
    "<div style='position:absolute;left:20px;right:20px;top:16px;bottom:16px;border-radius:14px;background:" + t.bg + ";box-shadow:0 22px 46px rgba(0,0,0,.2);border:1px solid " + rgba(t.text, 0.08) + ";display:flex;overflow:hidden'>" +
    "<div style='width:21%;padding:14px 12px;box-sizing:border-box;background:" + t.surface + ";border-right:1px solid " + t.border + "'>" +
    "<div style='display:flex;align-items:center;gap:6px;margin-bottom:16px'><i style='display:block;width:18px;height:18px;border-radius:6px;background:" + t.primary + "'></i><b style='font-size:11px;color:" + t.text + "'>Zbqboard</b></div>" + nav + "</div>" +
    "<div style='flex:1;padding:14px 16px;box-sizing:border-box;min-width:0'>" +
    "<div style='display:flex;align-items:center;gap:8px'><b style='font-size:13px;color:" + t.text + "'>Overview</b><span style='margin-left:auto;font-size:9px;color:" + t.muted + ";border:1px solid " + t.border + ";border-radius:999px;padding:2px 8px'>Last 30 days</span><i style='display:block;width:20px;height:20px;border-radius:50%;background:" + soft + ";border:1px solid " + line + "'></i></div>" +
    "<div style='display:flex;gap:10px;margin-top:12px'>" + kpis + "</div>" +
    "<div style='display:flex;gap:12px;margin-top:12px;height:calc(100% - 118px)'>" +
    "<div style='flex:1.6;border:1px solid " + t.border + ";border-radius:11px;padding:10px 12px;box-sizing:border-box;min-width:0'><div style='font-size:9px;color:" + t.muted + ";letter-spacing:1px'>GROWTH</div>" +
    "<svg viewBox='0 0 280 100' preserveAspectRatio='none' style='width:100%;height:calc(100% - 16px);display:block'><polygon points='" + area + "' fill='" + rgba(t.primary, 0.14) + "'/><polyline points='" + poly + "' fill='none' stroke='" + t.primary + "' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/></svg></div>" +
    "<div style='flex:1;border:1px solid " + t.border + ";border-radius:11px;padding:10px 12px;box-sizing:border-box;min-width:0'><div style='font-size:9px;color:" + t.muted + ";letter-spacing:1px;margin-bottom:4px'>RECENT</div>" + rows + "</div>" +
    "</div></div></div></div>";
}

function phoneMock(t) {
  const soft = mix(t.primary, t.bg, 0.88);
  return "<div style='position:absolute;left:50%;top:16px;bottom:16px;width:248px;margin-left:-124px;'><div style='position:absolute;inset:0;border-radius:40px;background:#0f1420;padding:9px;box-sizing:border-box;box-shadow:0 26px 50px rgba(0,0,0,.32)'>" +
    "<div style='position:relative;width:100%;height:100%;border-radius:32px;overflow:hidden;background:" + t.bg + "'>" +
    "<div style='height:38%;background:linear-gradient(150deg," + t.primary + " 0%," + mix(t.primary, t.accent, 0.75) + " 100%);padding:14px 16px;box-sizing:border-box;position:relative'>" +
    "<div style='display:flex;justify-content:space-between;font-size:9px;font-weight:700;color:" + t.onPrimary + ";opacity:.9'><span>9:41</span><span>●●● ▮</span></div>" +
    "<div style='margin-top:22px;font-size:10px;letter-spacing:1.4px;text-transform:uppercase;color:" + rgba(t.onPrimary, 0.82) + "'>" + (t.name || "App") + "</div>" +
    "<div style='margin-top:6px;font-family:" + (t.headingFont || t.font) + ";font-size:23px;line-height:1.15;font-weight:800;color:" + t.onPrimary + "'>发现你的<br>每日精选</div>" +
    "<div style='position:absolute;right:16px;bottom:16px;padding:6px 12px;border-radius:999px;background:" + t.onPrimary + ";color:" + t.primary + ";font-size:10px;font-weight:700'>开始 →</div></div>" +
    "<div style='padding:14px 14px 0;box-sizing:border-box'>" +
    "<div style='height:32px;border-radius:999px;background:" + t.surface + ";border:1px solid " + t.border + ";display:flex;align-items:center;padding:0 12px;font-size:10px;color:" + t.muted + "'>搜索…</div>" +
    "<div style='display:flex;gap:8px;margin-top:12px'>" +
    "<div style='flex:1;height:62px;border-radius:12px;background:" + soft + ";border:1px solid " + t.border + ";padding:8px;box-sizing:border-box'><i style='display:block;width:18px;height:18px;border-radius:6px;background:" + t.primary + "'></i><div style='margin-top:6px;height:6px;width:60%;border-radius:3px;background:" + t.border + "'></div></div>" +
    "<div style='flex:1;height:62px;border-radius:12px;background:" + t.inverseBg + ";padding:8px;box-sizing:border-box'><i style='display:block;width:18px;height:18px;border-radius:6px;background:" + t.accent + "'></i><div style='margin-top:6px;height:6px;width:60%;border-radius:3px;background:" + rgba(t.inverseText, 0.3) + "'></div></div></div>" +
    "<div style='margin-top:12px;border-radius:12px;overflow:hidden;height:74px;background:linear-gradient(130deg," + mix(t.accent, t.bg, 0.25) + "," + t.accent + ")'></div>" +
    "<div style='margin-top:10px;display:flex;gap:8px;align-items:center'><i style='display:block;width:26px;height:26px;border-radius:50%;background:" + soft + "'></i><div style='flex:1'><div style='height:7px;width:52%;border-radius:4px;background:" + lineOf(t) + ";margin-bottom:5px'></div><div style='height:6px;width:78%;border-radius:4px;background:" + t.border + "'></div></div>" +
    "</div>" +
    "<div style='position:absolute;left:0;right:0;bottom:0;height:50px;border-top:1px solid " + t.border + ";background:" + t.bg + ";display:flex;align-items:center;justify-content:space-around'>" +
    [0, 1, 2, 3].map((i) => "<i style='display:block;width:" + (i === 0 ? 22 : 16) + "px;height:" + (i === 0 ? 22 : 16) + "px;border-radius:" + (i === 0 ? "8px" : "50%") + ";background:" + (i === 0 ? t.primary : t.border) + "'></i>").join("") +
    "</div></div></div></div></div>";
}
function lineOf(t) { return mix(t.text, t.bg, 0.72); }

function chartMock(t) {
  const pts = [[0, 70], [50, 56], [100, 62], [150, 38], [200, 44], [250, 22], [300, 30], [350, 10]];
  const poly = pts.map((p) => p[0] + "," + p[1]).join(" ");
  const area = "0,90 " + poly + " 350,90";
  return "<div style='position:absolute;inset:0;padding:20px 24px;box-sizing:border-box'>" +
    "<div style='position:absolute;left:24px;right:24px;top:18px;bottom:18px;border-radius:16px;background:" + t.bg + ";border:1px solid " + rgba(t.text, 0.08) + ";box-shadow:0 20px 44px rgba(0,0,0,.16);padding:16px 18px;box-sizing:border-box'>" +
    "<div style='display:flex;align-items:baseline;gap:10px'><span style='font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:" + t.muted + "'>MONTHLY GROWTH</span><span style='margin-left:auto;font-size:11px;color:" + t.primary + ";font-weight:700'>▲ 24.8%</span></div>" +
    "<div style='font-family:" + (t.headingFont || t.font) + ";font-size:32px;font-weight:800;color:" + t.text + ";margin-top:4px'>+128,940</div>" +
    "<svg viewBox='0 0 350 90' preserveAspectRatio='none' style='width:100%;height:calc(100% - 92px);display:block;margin-top:6px'><polygon points='" + area + "' fill='" + rgba(t.primary, 0.16) + "'/><polyline points='" + poly + "' fill='none' stroke='" + t.primary + "' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/>" +
    pts.map((p) => "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='5' fill='" + t.bg + "' stroke='" + t.primary + "' stroke-width='3'/>").join("") + "</svg>" +
    "<div style='display:flex;gap:16px;margin-top:8px'>" + ["Organic", "Referral", "Social"].map((s, i) => "<span style='display:flex;align-items:center;gap:6px;font-size:10px;color:" + t.muted + "'><i style='display:block;width:9px;height:9px;border-radius:3px;background:" + [t.primary, t.accent, mix(t.primary, t.bg, 0.5)][i] + "'></i>" + s + "</span>").join("") + "</div>" +
    "</div></div>";
}

function codeMock(t) {
  const dark = t.inverseBg;
  const fg = t.inverseText;
  const lines = [
    ["import", " { Canvas } ", "from", " 'front-kits'"],
    ["", "", "", ""],
    ["const", " doc = ", "", "canvas.create({"],
    ["", "", "", "  theme: { primary: '" + t.primary + "', radius: " + t.radius + " },"],
    ["", "", "", "  name: '" + (t.name || "My Project") + "',"],
    ["", "", "", "  platform: 'react'"],
    ["", "", "", "})"],
    ["", "", "", ""],
    ["export default", " function ", "App() {"],
    ["", "", "", "  return <Canvas doc={doc} />"],
    ["", "", "", "}"]
  ];
  const rows = lines.map((l, i) => "<div style='display:flex;gap:14px;white-space:pre;line-height:1.75'><span style='width:18px;text-align:right;opacity:.35'>" + (i + 1) + "</span><span style='color:" + t.accent + "'>" + l[0] + "</span><span style='color:" + fg + "'>" + l[1] + "</span><span style='color:" + t.primary + "'>" + l[2] + "</span><span style='opacity:.75;color:" + fg + "'>" + l[3] + "</span></div>").join("");
  return "<div style='position:absolute;inset:0;padding:16px 20px;box-sizing:border-box'>" +
    "<div style='position:absolute;inset:16px 20px;border-radius:14px;background:" + dark + ";box-shadow:0 22px 46px rgba(0,0,0,.26);padding:12px 16px;box-sizing:border-box;font-family:\"Cascadia Code\",Consolas,\"Courier New\",monospace;font-size:11.5px;overflow:hidden'>" +
    "<div style='display:flex;gap:6px;margin-bottom:10px'><i style='width:8px;height:8px;border-radius:50%;background:#fb7185;display:block'></i><i style='width:8px;height:8px;border-radius:50%;background:#fbbf24;display:block'></i><i style='width:8px;height:8px;border-radius:50%;background:#34d399;display:block'></i></div>" +
    rows + "</div></div>";
}

function mockHtml(kind, t) {
  const k = String(kind || "browser").toLowerCase();
  if (k === "phone" || k === "mobile") return phoneMock(t);
  if (k === "dashboard" || k === "analytics") return dashMock(t);
  if (k === "chart") return chartMock(t);
  if (k === "code") return codeMock(t);
  return browserMock(t);
}

/* ---------------- shared block pieces ---------------- */

// shared "eyebrow + title + subtitle" head block; returns positioned nodes and the next free y
function headBlock(g, sec, startY, opt) {
  opt = opt || {};
  const { MX, CW, mobile, t } = g;
  const nodes = [];
  let y = startY;
  const align = (opt.align || (sec && sec.align)) === "left" ? "left" : "center";
  const tone = opt.tone || "fg";
  const base = { align: align, inverse: tone === "inverse", onPrimary: tone === "primary" };
  if (sec.eyebrow) {
    nodes.push(mk(g, "span", "眉标", "kicker", { tone: tone, align: align }, { x: MX, y: y, w: CW, h: 20, text: str(sec.eyebrow, 44) }));
    y += 30;
  }
  if (sec.title) {
    const fs = opt.fs || (mobile ? 26 : 34);
    const title = str(sec.title, 90);
    const w = opt.full ? CW : Math.min(CW, mobile ? CW : (align === "center" ? 820 : CW * 0.8));
    const lines = linesOf(title, fs, w - 10, 2);
    const h = Math.ceil(fs * 1.24 * lines) + 6;
    const x = align === "center" ? MX + Math.round((CW - w) / 2) : MX;
    nodes.push(mk(g, "h2", "区块标题", "toneH", Object.assign({ fs: fs, tone: tone, align: align }, base), { x: x, y: y, w: w, h: h, text: title }));
    y += h + 8;
  }
  if (sec.subtitle) {
    const fs = mobile ? 14 : 16;
    const w = Math.min(CW, mobile ? CW : 680);
    const sub = str(sec.subtitle, 160);
    const h = Math.ceil(fs * 1.65 * linesOf(sub, fs, w - 16, 2)) + 4;
    const x = MX + Math.round((CW - w) / 2);
    nodes.push(mk(g, "p", "区块说明", "toneLead", Object.assign({ fs: fs, tone: tone, align: align }, base), { x: x, y: y, w: w, h: h, text: sub }));
    y += h + 8;
  }
  return { nodes: nodes, nextY: y };
}

/* ---------------- section builders ---------------- */

function buildNav(sec, g) {
  const { W, MX, CW, mobile, t } = g;
  const H = mobile ? 68 : 72;
  const cy = Math.round(H / 2);
  const nodes = [];
  const brand = str(sec.brand || "Brand", 20);
  const ctaText = str(sec.cta || "", 14);
  const ctaW = ctaText ? Math.max(84, textWidth(ctaText, 14) + 36) : 0;
  const ctaH = mobile ? 36 : 40;
  const brandW = Math.min(mobile ? CW - ctaW - 12 : 240, textWidth(brand, 20) + 24);
  nodes.push(mk(g, "div", "品牌", "brand", {}, { x: MX, y: Math.round((H - 30) / 2), w: brandW, h: 30, text: brand }));
  if (ctaText) {
    nodes.push(mk(g, "button", "导航按钮", "btnPrimary", { h: ctaH, fs: 14 }, {
      x: W - MX - ctaW, y: Math.round((H - ctaH) / 2), w: ctaW, h: ctaH, text: ctaText, attrs: { type: "button" }
    }));
  }
  const links = normalizeList(sec.links, 5).map((l) => str(l, 12)).filter(Boolean);
  if (links.length && !mobile) {
    const fs = 14;
    const widths = links.map((l) => textWidth(l, fs) + 14);
    const gap = 26;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (links.length - 1);
    let x = W - MX - ctaW - (ctaText ? 28 : 0) - total;
    while (links.length && x < MX + brandW + 24) {
      links.pop(); widths.pop();
      const t2 = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, links.length - 1);
      x = W - MX - ctaW - (ctaText ? 28 : 0) - t2;
    }
    links.forEach((l, i) => {
      nodes.push(mk(g, "a", "导航链接", "navLink", {}, { x: x, y: Math.round(cy - 12), w: widths[i], h: 24, text: l, attrs: { href: "#" } }));
      x += widths[i] + gap;
    });
  }
  return { nodes: nodes, H: H, rootOpts: { bg: "plain" }, rootRole: "nav" };
}

/* ----- hero ----- */

function buildHeroSimple(sec, g) {
  const { W, MX, CW, mobile } = g;
  const align = (sec.variant === "left" || sec.align === "left") ? "left" : "center";
  const bg = sec.bg || "gradient";
  const tone = bgTone(bg);
  const padTop = mobile ? 52 : 88, padBot = mobile ? 46 : 88;
  const nodes = [];
  let y = padTop;
  if (sec.eyebrow) {
    nodes.push(mk(g, "span", "眉标", "kicker", { tone: tone, align: align }, { x: MX, y: y, w: CW, h: 20, text: str(sec.eyebrow, 44) }));
    y += 30;
  }
  const fs = mobile ? 36 : 58;
  const tw = align === "left" && !mobile ? Math.min(CW, 660) : CW;
  const title = str(sec.title || "让灵感即刻成页", 84);
  const th = Math.ceil(fs * 1.14 * linesOf(title, fs, tw - 8, mobile ? 3 : 2)) + 8;
  nodes.push(mk(g, "h1", "主标题", "display", { fs: fs, tone: tone, lh: 1.1, align: align }, { x: MX, y: y, w: tw, h: th, text: title }));
  y += th + 6;
  if (sec.subtitle) {
    const sfs = mobile ? 15 : 18;
    const sw = align === "left" && !mobile ? Math.min(CW, 560) : Math.min(CW, mobile ? CW : 680);
    const sx = align === "left" ? MX : MX + Math.round((CW - sw) / 2);
    const sub = str(sec.subtitle, 170);
    const sh = Math.ceil(sfs * 1.65 * linesOf(sub, sfs, sw - 16, 3)) + 4;
    nodes.push(mk(g, "p", "副标题", "toneLead", { fs: sfs, tone: tone, align: align }, { x: sx, y: y, w: sw, h: sh, text: sub }));
    y += sh + 20;
  }
  const bh = mobile ? 46 : 52;
  const br = heroBtnRoles(tone);
  const btns = [];
  if (sec.primary) btns.push({ text: str(sec.primary, 16), kind: br.primary });
  if (sec.secondary) btns.push({ text: str(sec.secondary, 16), kind: br.ghost });
  const bw = btns.map((b) => Math.max(116, textWidth(b.text, 15) + 56));
  const gap = mobile ? 10 : 14;
  const total = bw.reduce((a, b) => a + b, 0) + gap * Math.max(0, btns.length - 1);
  if (btns.length && mobile && total > CW) {
    btns.forEach((b, i) => {
      nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 15 }, { x: MX, y: y + i * (bh + 10), w: CW, h: bh, text: b.text, attrs: { type: "button" } }));
    });
    y += btns.length * bh + (btns.length - 1) * 10;
  } else if (btns.length) {
    let bx = align === "center" ? Math.round((W - total) / 2) : MX;
    btns.forEach((b, i) => {
      nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 15 }, { x: bx, y: y, w: bw[i], h: bh, text: b.text, attrs: { type: "button" } }));
      bx += bw[i] + gap;
    });
    y += bh;
  }
  // optional inline stat strip inside the hero
  const hs = normalizeList(sec.stats, 3).filter((s) => s && (s.value || s.label));
  if (hs.length) {
    y += mobile ? 28 : 36;
    const sw2 = align === "center" ? Math.min(CW, 600) : tw;
    const x0 = align === "center" ? MX + Math.round((CW - sw2) / 2) : MX;
    const slot = Math.floor(sw2 / hs.length);
    hs.forEach((s, i) => {
      nodes.push(mk(g, "strong", "数据", "display", { fs: mobile ? 26 : 34, tone: tone, ls: "-0.02em" }, { x: x0 + i * slot, y: y, w: slot, h: mobile ? 32 : 42, text: str(s.value, 10) }));
      nodes.push(mk(g, "span", "数据说明", "toneText", { fs: 12.5, tone: tone }, { x: x0 + i * slot, y: y + (mobile ? 34 : 44), w: slot, h: 20, text: str(s.label || "", 16) }));
    });
    y += mobile ? 56 : 68;
  }
  const H = y + padBot;
  nodes.unshift.apply(nodes, decoNodes(g, H, { tone: tone }));
  return { nodes: nodes, H: H, rootOpts: { bg: bg }, rootRole: "section" };
}

function buildHeroSplit(sec, g) {
  const { W, MX, CW, mobile, t } = g;
  const bg = sec.bg || "plain";
  const tone = bgTone(bg);
  const bp = sec.pad != null ? Number(sec.pad) : (mobile ? 44 : 76);
  const padTop = bp + (mobile ? 0 : 10), padBot = bp;
  const nodes = [];
  const br = heroBtnRoles(tone);
  let textBottom = padTop;
  if (mobile) {
    let y = padTop;
    if (sec.eyebrow) { nodes.push(mk(g, "span", "眉标", "kicker", { tone: tone }, { x: MX, y: y, w: CW, h: 20, text: str(sec.eyebrow, 40) })); y += 28; }
    const fs = 34; const title = str(sec.title || "", 70);
    const th = Math.ceil(fs * 1.12 * linesOf(title, fs, CW - 8, 3)) + 6;
    nodes.push(mk(g, "h1", "主标题", "display", { fs: fs, tone: tone, lh: 1.1 }, { x: MX, y: y, w: CW, h: th, text: title })); y += th + 8;
    if (sec.subtitle) {
      const sh = Math.ceil(15 * 1.65 * linesOf(sec.subtitle, 15, CW - 12, 3)) + 4;
      nodes.push(mk(g, "p", "副标题", "toneLead", { fs: 15, tone: tone }, { x: MX, y: y, w: CW, h: sh, text: str(sec.subtitle, 140) })); y += sh + 16;
    }
    if (sec.primary) { nodes.push(mk(g, "button", "主按钮", br.primary, { h: 46, fs: 15 }, { x: MX, y: y, w: CW, h: 46, text: str(sec.primary, 16), attrs: { type: "button" } })); y += 56; }
    if (sec.secondary) { nodes.push(mk(g, "button", "次按钮", br.ghost, { h: 44, fs: 14 }, { x: MX, y: y, w: CW, h: 44, text: str(sec.secondary, 16), attrs: { type: "button" } })); y += 54; }
    y += 8;
    const vh = 250;
    nodes.push(mk(g, "div", "视觉样机", "visual", {}, { x: MX, y: y, w: CW, h: vh, html: mockHtml(sec.mock || "browser", t) }));
    y += vh;
    textBottom = y;
    return { nodes: nodes, H: y + padBot, rootOpts: { bg: bg }, rootRole: "section" };
  }
  const leftW = Math.round(CW * 0.52);
  const gap = 40;
  const rx = MX + leftW + gap, rw = CW - leftW - gap;
  let y = padTop;
  if (sec.eyebrow) { nodes.push(mk(g, "span", "眉标", "kicker", { tone: tone }, { x: MX, y: y, w: leftW, h: 20, text: str(sec.eyebrow, 44) })); y += 30; }
  const fs = 54; const title = str(sec.title || "", 72);
  const th = Math.ceil(fs * 1.1 * linesOf(title, fs, leftW - 8, 3)) + 8;
  nodes.push(mk(g, "h1", "主标题", "display", { fs: fs, tone: tone, lh: 1.08 }, { x: MX, y: y, w: leftW, h: th, text: title })); y += th + 6;
  if (sec.subtitle) {
    const sh = Math.ceil(17 * 1.65 * linesOf(sec.subtitle, 17, leftW - 16, 3)) + 4;
    nodes.push(mk(g, "p", "副标题", "toneLead", { fs: 17, tone: tone }, { x: MX, y: y, w: leftW - 10, h: sh, text: str(sec.subtitle, 150) })); y += sh + 24;
  }
  const btns = [];
  if (sec.primary) btns.push({ text: str(sec.primary, 16), kind: br.primary });
  if (sec.secondary) btns.push({ text: str(sec.secondary, 16), kind: br.ghost });
  const bw = btns.map((b) => Math.max(122, textWidth(b.text, 15) + 54));
  let bx = MX;
  btns.forEach((b, i) => { nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: 50, fs: 15 }, { x: bx, y: y, w: bw[i], h: 50, text: b.text, attrs: { type: "button" } })); bx += bw[i] + 12; });
  if (btns.length) y += 50 + 28;
  // mini proof row
  const hs = normalizeList(sec.stats, 3).filter((s) => s && s.value);
  if (hs.length) {
    const slot = Math.floor(leftW / hs.length);
    hs.forEach((s, i) => {
      nodes.push(mk(g, "strong", "数据", "display", { fs: 28, tone: tone, ls: "-0.02em" }, { x: MX + i * slot, y: y, w: slot, h: 34, text: str(s.value, 9) }));
      nodes.push(mk(g, "span", "数据说明", "toneText", { fs: 12, tone: tone }, { x: MX + i * slot, y: y + 36, w: slot - 8, h: 20, text: str(s.label || "", 16) }));
    });
    y += 66;
  }
  const vh = Math.max(340, y - padTop + 12);
  nodes.push(mk(g, "div", "视觉样机", "visual", {}, { x: rx, y: padTop - 6, w: rw, h: vh, html: mockHtml(sec.mock || "browser", t) }));
  textBottom = Math.max(y, padTop - 6 + vh);
  const H = textBottom + padBot;
  nodes.unshift.apply(nodes, decoNodes(g, H, { tone: tone }));
  return { nodes: nodes, H: H, rootOpts: { bg: bg }, rootRole: "section" };
}

function buildHero(sec, g) {
  const v = String(sec.variant || (sec.align === "left" ? "left" : "center")).toLowerCase();
  if (v === "poster") return buildPoster(Object.assign({}, sec, { kicker: sec.kicker || sec.eyebrow, bg: sec.bg || "gradient" }), g);
  if (v === "split") return buildHeroSplit(sec, g);
  return buildHeroSimple(sec, g);
}

/* ----- poster: the art-directed hero poster ----- */

function buildPoster(sec, g) {
  const { W, MX, CW, mobile, t } = g;
  const bg = sec.bg || "gradient";
  const tone = bgTone(bg);
  const pad = mobile ? 26 : 54;
  const nodes = [];
  const kickerText = str(sec.kicker || sec.eyebrow || "", 44);
  const edition = str(sec.edition || (g.zh ? "2026 · 特别企划" : "2026 · SPECIAL EDITION"), 34);
  let y = pad + 4;
  // top line
  if (kickerText) nodes.push(mk(g, "span", "眉标", "kicker", { tone: tone, fs: mobile ? 11 : 12.5, ls: 2.4 }, { x: MX, y: y, w: CW - (mobile ? 0 : 220), h: 20, text: kickerText }));
  if (!mobile) nodes.push(mk(g, "span", "期号", "kicker", { tone: tone, fs: 11, ls: 1.8, align: "right" }, { x: W - MX - 220, y: y, w: 220, h: 20, text: edition }));
  y += mobile ? 24 : 30;
  // badge sticker
  const badgeText = str(sec.badge || "", 12);
  if (badgeText && mobile) {
    const bw = Math.max(88, textWidth(badgeText, 12) + 28);
    nodes.push(mk(g, "span", "贴纸徽标", "sticker", { tone: "accent", fs: 12, h: 40, rot: -6 }, { x: W - MX - bw, y: y - 4, w: bw, h: 40, text: badgeText }));
    y += 44;
  }
  // display title
  const title = str(sec.title || (g.zh ? "让灵感发生" : "MAKE IT HAPPEN"), 46);
  const len = title.length;
  const fs = mobile ? (len <= 5 ? 58 : len <= 9 ? 46 : 38) : (len <= 6 ? 112 : len <= 10 ? 92 : len <= 16 ? 76 : 62);
  const tw = mobile ? CW : CW - 150;
  const lines = linesOf(title, fs, tw - 6, 4);
  const th = Math.ceil(fs * 1.04 * lines) + 12;
  y += mobile ? 2 : 12;
  nodes.push(mk(g, "h1", "主标题", "display", { fs: fs, tone: tone, lh: 1.02, ls: "-0.035em" }, { x: MX, y: y, w: tw, h: th, text: title }));
  if (badgeText && !mobile) {
    const bw = Math.max(128, textWidth(badgeText, 15) + 48);
    nodes.push(mk(g, "span", "贴纸徽标", "sticker", { tone: "accent", fs: 15, h: 56, rot: -8 }, { x: W - MX - bw + 12, y: y + 8, w: bw, h: 56, text: badgeText }));
  }
  y += th + 6;
  // accent marker
  nodes.push(mk(g, "div", "装饰色条", "shape", { square: true, radius: 3, tone: "accent", op: 1 }, { x: MX, y: y, w: mobile ? 72 : 112, h: mobile ? 7 : 10 }));
  y += mobile ? 22 : 30;
  if (sec.subtitle) {
    const sfs = mobile ? 15 : 19;
    const sw = mobile ? CW : Math.min(CW - 140, 560);
    const sh = Math.ceil(sfs * 1.62 * linesOf(sec.subtitle, sfs, sw - 10, 3)) + 4;
    nodes.push(mk(g, "p", "副标题", "toneLead", { fs: sfs, tone: tone }, { x: MX, y: y, w: sw, h: sh, text: str(sec.subtitle, 140) }));
    y += sh + (mobile ? 18 : 26);
  }
  const br = heroBtnRoles(tone);
  const btns = [];
  if (sec.primary) btns.push({ text: str(sec.primary, 14), kind: br.primary });
  if (sec.secondary) btns.push({ text: str(sec.secondary, 14), kind: br.ghost });
  const bh = mobile ? 44 : 50;
  const bw = btns.map((b) => Math.max(112, textWidth(b.text, 14) + 50));
  if (btns.length && mobile && bw.reduce((a, b) => a + b, 0) + 10 * (btns.length - 1) > CW) {
    btns.forEach((b, i) => nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 14 }, { x: MX, y: y + i * (bh + 10), w: CW, h: bh, text: b.text, attrs: { type: "button" } })));
    y += btns.length * bh + (btns.length - 1) * 10;
    y -= 10;
  } else if (btns.length) {
    let bx = MX;
    btns.forEach((b, i) => { nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 14 }, { x: bx, y: y, w: bw[i], h: bh, text: b.text, attrs: { type: "button" } })); bx += bw[i] + 12; });
    y += bh;
  }
  // meta strip
  const meta = normalizeList(sec.meta, 4).filter((m) => m && (m.label || m.value));
  if (meta.length) {
    y += mobile ? 24 : 38;
    nodes.push(mk(g, "hr", "分割线", "rule", { tone: tone }, { x: MX, y: y, w: CW, h: 1 }));
    y += mobile ? 14 : 18;
    const cols = mobile ? 2 : meta.length;
    const gap = mobile ? 14 : 24;
    const colW = Math.floor((CW - gap * (cols - 1)) / cols);
    meta.forEach((m, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const mx = MX + c * (colW + gap), my = y + r * (mobile ? 58 : 64);
      nodes.push(mk(g, "span", "信息标签", "kicker", { tone: tone, fs: 10.5, ls: 1.6 }, { x: mx, y: my, w: colW, h: 18, text: str(m.label || "", 12) }));
      nodes.push(mk(g, "strong", "信息内容", "toneTitle", { tone: tone, fs: mobile ? 14.5 : 17 }, { x: mx, y: my + 20, w: colW, h: 26, text: str(m.value || "", 24) }));
    });
    y += Math.ceil(meta.length / cols) * (mobile ? 58 : 64) - (mobile ? 4 : 6);
  }
  const H = Math.max(mobile ? 470 : 560, y + pad);
  nodes.unshift.apply(nodes, decoNodes(g, H, { tone: tone }));
  return { nodes: nodes, H: H, rootOpts: { bg: bg }, rootRole: "section" };
}

/* ----- marquee strip ----- */

function buildMarquee(sec, g) {
  const { W, MX, CW, mobile, t } = g;
  const bg = sec.bg || "primary";
  const tone = bgTone(bg);
  let words = normalizeList(sec.items, 6).map((s) => str(s, 12)).filter(Boolean);
  if (!words.length) words = [str(sec.title || (g.zh ? "设计 · 灵感 · 创造" : "DESIGN · CRAFT · PLAY"), 24)];
  const sep = "  ✦  ";
  const fs = mobile ? 34 : 60;
  let line = "";
  const unit = words.join(sep);
  let guard = 0;
  while (line.length < 140 && guard < 30) {
    const next = line ? line + sep + unit : unit;
    if (textWidth(next, fs) > CW * 1.9 && line) break;
    line = next; guard++;
  }
  const H = mobile ? 70 : 100;
  const th = H - 16;
  const mx = Math.max(0, MX - 24);
  const nodes = [mk(g, "div", "跑马灯文字", "display", { fs: fs, tone: tone, lh: (th / fs).toFixed(2), ls: "-0.02em", nowrap: true, align: "center" }, { x: mx, y: 0, w: W - mx * 2, h: th, text: line })];
  return { nodes: nodes, H: H, rootOpts: { bg: bg }, rootRole: "section" };
}

/* ----- bento (asymmetric feature grid) ----- */

function buildBento(sec, g) {
  const { MX, CW, mobile, t } = g;
  const raw = normalizeList(sec.items, 4);
  const items = (raw.length ? raw : [
    { icon: "✦", title: g.zh ? "模块化设计" : "Modular design", desc: g.zh ? "自由组合区块，快速搭建完整界面。" : "Compose blocks to ship complete screens fast." },
    { icon: "⚡", title: g.zh ? "即时预览" : "Live preview", desc: g.zh ? "每一笔都实时可见。" : "Every stroke appears live." },
    { icon: "🌍", title: g.zh ? "多语言" : "Multi-language", desc: g.zh ? "一键导出多语言站点。" : "Export localized sites in one click." }
  ]).map((it) => (typeof it === "string" ? { icon: "✦", title: str(it, 24), desc: "" } : {
    icon: str(it.icon || "✦", 3) || "✦", title: str(it.title || "", 26), desc: str(it.desc || it.text || "", 64), tag: str(it.tag || "", 12), value: str(it.value || "", 10)
  }));
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const top0 = head.nextY + (sec.title || sec.subtitle ? (mobile ? 16 : 26) : 0);
  const nodes = head.nodes.slice();
  const specs = [];
  if (mobile) {
    const defs = [
      { tone: "primary", h: 196, kind: "big" }, { tone: "inverse", h: 136, kind: "sm" }, { tone: "surface", h: 136, kind: "sm" }, { tone: "soft", h: 116, kind: "wide" }
    ];
    let y = top0;
    items.forEach((it, i) => {
      const d = defs[i] || defs[defs.length - 1];
      specs.push({ it: it, x: MX, y: y, w: CW, h: d.h, tone: d.tone, kind: d.kind, idx: i });
      y += d.h + 14;
    });
    specs.forEach((sp) => nodes.push(bentoCard(g, sp)));
    return { nodes: nodes, H: (specs.length ? specs[specs.length - 1].y + specs[specs.length - 1].h : top0) + 44, rootOpts: { bg: "alt" }, rootRole: "section" };
  }
  const gap = 18;
  const colW = Math.round((CW - gap * 3) / 4);
  const rowH = 172;
  const bigW = colW * 2 + gap, bigH = rowH * 2 + gap;
  const defs = [
    { x: MX, y: top0, w: bigW, h: bigH, tone: "primary", kind: "big" },
    { x: MX + bigW + gap, y: top0, w: colW, h: rowH, tone: "inverse", kind: "sm" },
    { x: MX + bigW + gap, y: top0 + rowH + gap, w: colW, h: rowH, tone: "surface", kind: "sm" },
    { x: MX, y: top0 + bigH + gap, w: CW, h: 112, tone: "soft", kind: "wide" }
  ];
  let bottom = top0 + bigH;
  items.forEach((it, i) => {
    const d = defs[i]; if (!d) return;
    specs.push(Object.assign({ it: it, idx: i }, d));
    bottom = Math.max(bottom, d.y + d.h);
  });
  specs.forEach((sp) => nodes.push(bentoCard(g, sp)));
  // optional trailing stat line when wide card is absent
  const H = bottom + (mobile ? 44 : 76);
  return { nodes: nodes, H: H, rootOpts: { bg: "alt" }, rootRole: "section" };
}

function bentoCard(g, sp) {
  const { t, mobile } = g;
  const it = sp.it, tone = sp.tone;
  const pad = sp.kind === "big" ? (mobile ? 22 : 28) : sp.kind === "wide" ? 22 : 20;
  const kids = [];
  const idx = ("0" + (sp.idx + 1));
  if (sp.kind === "big") {
    kids.push(mk(g, "span", "序号", "num", { fs: mobile ? 56 : 72, tone: tone }, { x: pad, y: pad, w: 120, h: mobile ? 60 : 78, text: idx }));
    if (it.icon) kids.push(mk(g, "span", "图标", "toneIcon", { tone: tone, fs: 30 }, { x: sp.w - pad - 44, y: pad, w: 44, h: 44, text: it.icon }));
    kids.push(mk(g, "h3", "卡片标题", "toneTitle", { tone: tone, fs: mobile ? 23 : 30 }, { x: pad, y: pad + (mobile ? 66 : 88), w: sp.w - pad * 2, h: mobile ? 32 : 42, text: it.title }));
    if (it.desc) kids.push(mk(g, "p", "卡片描述", "toneText", { tone: tone, fs: mobile ? 13 : 15 }, { x: pad, y: pad + (mobile ? 104 : 136), w: sp.w - pad * 2, h: mobile ? 44 : 54, text: it.desc }));
    const tag = it.tag || (g.zh ? "了解更多 →" : "Learn more →");
    const tw = textWidth(tag, 12) + 28;
    kids.push(mk(g, "span", "标签", "pill", { solid: "accent", fs: 12, h: 28 }, { x: pad, y: sp.h - pad - 28, w: Math.min(tw, sp.w - pad * 2), h: 28, text: tag }));
  } else if (sp.kind === "wide") {
    if (it.icon) kids.push(mk(g, "span", "图标", "toneIcon", { tone: tone, fs: 30 }, { x: sp.w - 62, y: Math.round((sp.h - 44) / 2), w: 44, h: 44, text: it.icon }));
    kids.push(mk(g, "h3", "卡片标题", "toneTitle", { tone: tone, fs: mobile ? 18 : 22 }, { x: pad, y: 20, w: sp.w - pad * 2 - 60, h: 30, text: it.title }));
    if (it.desc) kids.push(mk(g, "p", "卡片描述", "toneText", { tone: tone, fs: 13.5 }, { x: pad, y: 52, w: sp.w - pad * 2 - (mobile ? 0 : 60), h: 40, text: it.desc }));
  } else {
    if (it.icon) kids.push(mk(g, "span", "图标", "toneIcon", { tone: tone, fs: 22 }, { x: pad, y: pad, w: 36, h: 34, text: it.icon }));
    kids.push(mk(g, "h3", "卡片标题", "toneTitle", { tone: tone, fs: mobile ? 17 : 17 }, { x: pad, y: pad + 42, w: sp.w - pad * 2, h: 26, text: it.title }));
    if (it.desc) kids.push(mk(g, "p", "卡片描述", "toneText", { tone: tone, fs: 12.5 }, { x: pad, y: pad + 72, w: sp.w - pad * 2, h: 46, text: it.desc }));
  }
  return mk(g, "article", "便当卡片", "toneCard", { tone: tone }, { x: sp.x, y: sp.y, w: sp.w, h: sp.h, children: kids });
}

/* ----- logos / features / showcase / stats ----- */

function buildLogos(sec, g) {
  const { MX, CW, mobile } = g;
  const items = normalizeList(sec.items, 6).map((s) => str(s, 16)).filter(Boolean);
  const list = items.length ? items : ["Lumina", "Northwind", "Acme", "Vertex", "Nimbus"];
  const nodes = [];
  const caption = str(sec.title || (g.zh ? "受到 2,000+ 成长型团队信赖" : "Trusted by 2,000+ growing teams"), 60);
  nodes.push(mk(g, "p", "说明", "toneLead", { fs: 13, align: "center" }, { x: MX, y: 42, w: CW, h: 22, text: caption }));
  const n = mobile ? Math.min(3, list.length) : list.length;
  const slotW = Math.floor(CW / n);
  for (let i = 0; i < n; i++) nodes.push(mk(g, "div", "品牌", "logoText", {}, { x: MX + i * slotW, y: 84, w: slotW, h: 30, text: list[i] }));
  return { nodes: nodes, H: 150, rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildFeatures(sec, g) {
  const v = String(sec.variant || "").toLowerCase();
  if (v === "bento") return buildBento(sec, g);
  if (v === "numbered" || v === "editorial") return buildFeaturesNumbered(sec, g);
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 8);
  const items = (raw.length ? raw : [{ icon: "✦", title: g.zh ? "模块化设计" : "Modular design", desc: g.zh ? "按需组合区块，快速搭建页面。" : "Compose sections to ship pages fast." }])
    .map((it) => (typeof it === "string" ? { icon: "✦", title: str(it, 20), desc: "" } : { icon: str(it.icon || "✦", 3) || "✦", title: str(it.title || "", 26), desc: str(it.desc || it.text || "", 70) }));
  const wanted = Math.round(Number(sec.columns) || (items.length >= 4 && !mobile ? 4 : 3));
  const cols = Math.max(1, Math.min(mobile ? 1 : 4, wanted, items.length));
  const gap = mobile ? 14 : 22;
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const top0 = head.nextY + (sec.title || sec.subtitle ? (mobile ? 16 : 22) : 0);
  const nodes = head.nodes.slice();
  if (v === "outline") {
    // editorial icon-led grid without heavy cards
    const cardW = Math.floor((CW - gap * (cols - 1)) / cols);
    const cardH = 176;
    items.forEach((it, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const x = MX + c * (cardW + gap), y = top0 + r * (cardH + gap);
      const kids = [
        mk(g, "div", "图标", "cardIcon", { fs: 20, box: 44, fs2: 20, silhouette: true }, { x: 0, y: 0, w: 44, h: 44, text: it.icon }),
        mk(g, "h3", "卡片标题", "toneTitle", { fs: 18 }, { x: 0, y: 62, w: cardW, h: 28, text: it.title }),
        mk(g, "p", "卡片描述", "toneText", { fs: 13.5 }, { x: 0, y: 98, w: cardW - 10, h: 56, text: it.desc })
      ];
      const k = kids[0]; k.style.background = "transparent"; k.style.textAlign = "left";
      nodes.push(mk(g, "article", "特性", "toneCard", { tone: "outline", extraRadius: -4 }, { x: x, y: y, w: cardW, h: cardH, children: kids }));
    });
    const rows = Math.ceil(items.length / cols);
    return { nodes: nodes, H: top0 + rows * cardH + (rows - 1) * gap + (mobile ? 44 : 76), rootOpts: { bg: "plain" }, rootRole: "section" };
  }
  const cardW = Math.floor((CW - gap * (cols - 1)) / cols);
  const cardH = 186;
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = MX + c * (cardW + gap);
    const y = top0 + r * (cardH + gap);
    const kids = [
      mk(g, "div", "图标", "cardIcon", { fs: 20, box: 46 }, { x: 22, y: 22, w: 46, h: 46, text: it.icon }),
      mk(g, "h3", "卡片标题", "cardTitle", {}, { x: 22, y: 82, w: cardW - 44, h: 26, text: it.title }),
      mk(g, "p", "卡片描述", "body", { fs: 13 }, { x: 22, y: 114, w: cardW - 44, h: 52, text: it.desc })
    ];
    nodes.push(mk(g, "article", "特性卡片", "card", { alt: false }, { x: x, y: y, w: cardW, h: cardH, children: kids }));
  });
  const rows = Math.ceil(items.length / cols);
  return { nodes: nodes, H: top0 + rows * cardH + (rows - 1) * gap + (mobile ? 44 : 76), rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildFeaturesNumbered(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 6);
  const items = (raw.length ? raw : [{ title: g.zh ? "洞察" : "Insight", desc: "" }]).map((it) => (typeof it === "string" ? { title: str(it, 24), desc: "" } : { title: str(it.title || "", 30), desc: str(it.desc || it.text || "", 90) }));
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const nodes = head.nodes.slice();
  let y = head.nextY + (sec.title || sec.subtitle ? (mobile ? 18 : 26) : 4);
  items.forEach((it, i) => {
    if (i > 0) { nodes.push(mk(g, "hr", "分隔线", "rule", {}, { x: MX, y: y, w: CW, h: 1 })); y += 1; }
    const rowTop = y + (mobile ? 16 : 20);
    if (mobile) {
      nodes.push(mk(g, "span", "序号", "num", { fs: 30, accent: true }, { x: MX, y: rowTop, w: 54, h: 34, text: "0" + (i + 1) }));
      nodes.push(mk(g, "h3", "标题", "toneTitle", { fs: 19 }, { x: MX + 56, y: rowTop + 2, w: CW - 56, h: 28, text: it.title }));
      const dh = Math.ceil(13.5 * 1.65 * linesOf(it.desc || " ", 13.5, CW - 56, 3)) + 2;
      if (it.desc) nodes.push(mk(g, "p", "描述", "toneText", { fs: 13.5 }, { x: MX + 56, y: rowTop + 32, w: CW - 56, h: dh, text: it.desc }));
      y = rowTop + 32 + (it.desc ? dh : 0) + 14;
    } else {
      nodes.push(mk(g, "span", "序号", "num", { fs: 44, accent: i === 0 }, { x: MX, y: rowTop - 2, w: 84, h: 50, text: "0" + (i + 1) }));
      nodes.push(mk(g, "h3", "标题", "toneTitle", { fs: 23 }, { x: MX + 96, y: rowTop, w: Math.round(CW * 0.36), h: 34, text: it.title }));
      if (it.desc) nodes.push(mk(g, "p", "描述", "toneText", { fs: 14 }, { x: MX + 96 + Math.round(CW * 0.38), y: rowTop + 3, w: CW - 96 - Math.round(CW * 0.38), h: Math.ceil(14 * 1.65 * linesOf(it.desc, 14, CW - 96 - Math.round(CW * 0.38), 3)) + 2, text: it.desc }));
      y = rowTop + 52;
    }
  });
  return { nodes: nodes, H: y + (mobile ? 44 : 76), rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildShowcase(sec, g) {
  const { MX, CW, mobile, t } = g;
  const padTop = mobile ? 44 : 76, padBot = mobile ? 44 : 80;
  const head = headBlock(g, sec, padTop, {});
  const nodes = head.nodes.slice();
  let y = head.nextY + 14;
  const bullets = normalizeList(sec.bullets, 3).map((b) => str(b, 22)).filter(Boolean);
  if (bullets.length && !mobile) {
    const slot = Math.floor(CW / bullets.length);
    bullets.forEach((b, i) => nodes.push(mk(g, "div", "要点", "checkItem", {}, { x: MX + i * slot, y: y, w: slot - 12, h: 24, text: "✓  " + b })));
    y += 36;
  }
  const panelH = mobile ? 230 : Math.max(330, Math.min(440, Math.round(CW * 0.42)));
  nodes.push(mk(g, "div", "产品预览", "visual", {}, { x: MX, y: y, w: CW, h: panelH, html: mockHtml(sec.variant || "browser", t) }));
  y += panelH;
  return { nodes: nodes, H: y + padBot, rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildStats(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 4);
  const items = (raw.length ? raw : [
    { value: "99.9%", label: g.zh ? "服务可用性" : "Uptime" },
    { value: "12k+", label: g.zh ? "团队正在使用" : "Teams onboard" },
    { value: "4.9", label: g.zh ? "用户评分" : "Avg. rating" },
    { value: "3.2x", label: g.zh ? "交付效率提升" : "Faster delivery" }
  ]).map((it) => ({ value: str(it.value || "—", 12), label: str(it.label || "", 24) }));
  const nodes = [];
  const cols = mobile ? 2 : items.length;
  const rows = Math.ceil(items.length / cols);
  const gap = mobile ? 12 : 24;
  const slotW = Math.floor((CW - gap * (cols - 1)) / cols);
  const itemH = 96;
  const top = 46;
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = MX + c * (slotW + gap), y = top + r * (itemH + gap);
    const kids = [
      mk(g, "strong", "数值", "statValue", { fs: mobile ? 30 : 40, inverse: true, align: "center" }, { x: 0, y: 0, w: slotW, h: 50, text: it.value }),
      mk(g, "span", "说明", "statLabel", { inverse: true, align: "center" }, { x: 0, y: 54, w: slotW, h: 22, text: it.label })
    ];
    nodes.push(mk(g, "div", "指标", "statItem", {}, { x: x, y: y, w: slotW, h: itemH, children: kids }));
  });
  const H = top + rows * itemH + (rows - 1) * gap + 44;
  return { nodes: nodes, H: H, rootOpts: { bg: "inverse" }, rootRole: "section", inverse: true };
}

/* ----- gallery / editorial / menu / steps / kpi / mock / swatches / quote ----- */

function buildGallery(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 9);
  const items = (raw.length ? raw : []).map((it, i) => (typeof it === "string" ? { title: str(it, 22), tag: "", icon: "" } : { title: str(it.title || it.name || "", 24), tag: str(it.tag || it.desc || "", 26), icon: str(it.icon || "", 2) }));
  const list = items.length ? items : [
    { title: g.zh ? "品牌识别" : "Identity", tag: g.zh ? "视觉系统" : "Visual system", icon: "◆" },
    { title: g.zh ? "官网设计" : "Website", tag: g.zh ? "响应式" : "Responsive", icon: "●" },
    { title: g.zh ? "产品界面" : "Product UI", tag: g.zh ? "高保真" : "Hi-fi", icon: "▲" }
  ];
  let y = mobile ? 44 : 76;
  const nodes = [];
  if (sec.title || sec.subtitle || sec.eyebrow) {
    const head = headBlock(g, sec, y, {});
    nodes.push.apply(nodes, head.nodes);
    y = head.nextY + (mobile ? 14 : 22);
  } else if (sec.caption) {
    nodes.push(mk(g, "span", "说明", "kicker", {}, { x: MX, y: y, w: CW, h: 20, text: str(sec.caption, 48) }));
    y += 28;
  }
  const cols = mobile ? 2 : Math.min(3, Math.max(2, list.length >= 3 ? 3 : list.length));
  const gap = mobile ? 12 : 18;
  const colW = Math.floor((CW - gap * (cols - 1)) / cols);
  const hPat = mobile ? [172, 128, 148, 128, 168, 136] : [280, 208, 250, 208, 292, 232, 248, 204];
  const colY = new Array(cols).fill(0);
  const glyphs = ["✦", "◎", "▲", "◈", "◆", "●", "✳", "◐", "△"];
  list.forEach((it, i) => {
    const c = i % cols;
    const h = hPat[i % hPat.length];
    const x = MX + c * (colW + gap);
    const ty = y + colY[c];
    colY[c] += h + gap;
    const kids = [
      mk(g, "span", "图形", "tileArt", { fs: mobile ? 30 : 44 }, { x: 16, y: 14, w: colW - 32, h: mobile ? 42 : 56, text: it.icon || glyphs[i % glyphs.length] }),
      mk(g, "strong", "标题", "tileTitle", { fs: mobile ? 14.5 : 17 }, { x: 16, y: h - (it.tag ? 58 : 36), w: colW - 32, h: 24, text: it.title })
    ];
    if (it.tag) kids.push(mk(g, "span", "说明", "tileTag", {}, { x: 16, y: h - 30, w: colW - 32, h: 18, text: it.tag }));
    nodes.push(mk(g, "div", "作品卡片", "tile", { i: i }, { x: x, y: ty, w: colW, h: h, children: kids }));
  });
  const maxY = Math.max.apply(null, colY);
  return { nodes: nodes, H: y + maxY - gap + (mobile ? 44 : 76), rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildEditorial(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 4);
  const items = (raw.length ? raw : []).map((it) => ({ tag: str(it.tag || it.eyebrow || "", 20), title: str(it.title || "", 40), text: str(it.text || it.desc || it.subtitle || "", 120) }));
  const list = items.length ? items : [{ tag: g.zh ? "观点" : "Essay", title: g.zh ? "慢下来，看清真正重要的东西" : "Slow down to see what matters", text: g.zh ? "好的设计不是堆砌，而是克制地做对每一个选择。" : "Good design is not about adding more — it is about making the right choices with restraint." }];
  const nodes = [];
  let y = mobile ? 44 : 76;
  const tones = ["primary", "inverse", "accent"];
  if (sec.title || sec.subtitle || sec.eyebrow) {
    const head = headBlock(g, sec, y, { align: sec.align || "left" });
    nodes.push.apply(nodes, head.nodes);
    y = head.nextY + (mobile ? 16 : 26);
  }
  if (mobile) {
    list.forEach((it, i) => {
      const tone = tones[i % tones.length];
      const tw = CW;
      const th = Math.ceil(18 * 1.3 * linesOf(it.title, 18, tw - 4, 2)) + 6;
      const bh = Math.ceil(13.5 * 1.65 * linesOf(it.text || " ", 13.5, tw - 4, 4)) + 2;
      const panelH = 96;
      nodes.push(mk(g, "div", "图板", "toneCard", { tone: tone }, { x: MX, y: y, w: CW, h: panelH, children: [
        mk(g, "span", "序号", "num", { fs: 40, tone: tone }, { x: 16, y: 12, w: 70, h: 44, text: "0" + (i + 1) }),
        mk(g, "span", "标签", "toneKicker", { tone: tone }, { x: 16, y: panelH - 28, w: CW - 32, h: 16, text: it.tag || "ESSAY" })
      ] }));
      y += panelH + 14;
      nodes.push(mk(g, "h3", "标题", "toneTitle", { fs: 19 }, { x: MX, y: y, w: tw, h: th, text: it.title })); y += th + 6;
      if (it.text) { nodes.push(mk(g, "p", "正文", "toneText", { fs: 13.5 }, { x: MX, y: y, w: tw, h: bh, text: it.text })); y += bh; }
      y += 22;
    });
    return { nodes: nodes, H: y + 22, rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
  }
  const rowH = 244;
  const gap = 44;
  const panelW = Math.round(CW * 0.44), textW = CW - panelW - gap;
  list.forEach((it, i) => {
    const tone = tones[i % tones.length];
    const rev = i % 2 === 1;
    const px = rev ? MX + textW + gap : MX;
    const tx = rev ? MX : MX + panelW + gap;
    nodes.push(mk(g, "div", "图板", "toneCard", { tone: tone }, { x: px, y: y, w: panelW, h: rowH, children: [
      mk(g, "span", "序号", "num", { fs: 104, tone: tone }, { x: 24, y: 20, w: panelW - 48, h: 116, text: "0" + (i + 1) }),
      mk(g, "span", "标签", "toneKicker", { tone: tone, fs: 12 }, { x: 26, y: rowH - 44, w: panelW - 52, h: 18, text: it.tag || "ESSAY" })
    ] }));
    let ty = y + 4;
    if (it.tag) ty += 0;
    const th = Math.ceil(28 * 1.24 * linesOf(it.title, 28, textW - 4, 2)) + 6;
    nodes.push(mk(g, "h3", "标题", "toneTitle", { fs: 28 }, { x: tx, y: ty + 26, w: textW, h: th, text: it.title }));
    const bh = Math.ceil(14.5 * 1.7 * linesOf(it.text || " ", 14.5, textW - 4, 4)) + 2;
    if (it.text) nodes.push(mk(g, "p", "正文", "toneText", { fs: 14.5 }, { x: tx, y: ty + 36 + th, w: textW - 6, h: bh, text: it.text }));
    y += rowH + gap;
  });
  return { nodes: nodes, H: y - gap + 76, rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildMenu(sec, g) {
  const { MX, CW, mobile } = g;
  const padTop = mobile ? 40 : 68;
  let y = padTop;
  const nodes = [];
  if (sec.title || sec.subtitle || sec.eyebrow) {
    const head = headBlock(g, sec, y, {});
    nodes.push.apply(nodes, head.nodes);
    y = head.nextY + (mobile ? 12 : 20);
  }
  const cw = Math.min(CW, mobile ? CW : 820);
  const x0 = MX + Math.round((CW - cw) / 2);
  let groups = normalizeList(sec.groups, 4).map((gr) => ({ name: str(gr.name || gr.title || "", 24), items: normalizeList(gr.items, 8) }));
  if (!groups.length && Array.isArray(sec.items)) groups = [{ name: str(sec.groupName || (g.zh ? "精选" : "SELECTION"), 24), items: sec.items }];
  if (!groups.length) groups = [{ name: g.zh ? "精选" : "SELECTION", items: [] }];
  groups.forEach((gr) => {
    if (gr.name) {
      nodes.push(mk(g, "span", "分组标题", "menuGroup", {}, { x: x0, y: y, w: cw, h: 20, text: gr.name }));
      nodes.push(mk(g, "hr", "分隔线", "rule", {}, { x: x0, y: y + 26, w: cw, h: 1 }));
      y += 38;
    }
    gr.items.forEach((it) => {
      const nm = str(typeof it === "string" ? it : (it.name || it.title || ""), 30);
      const desc = str(it.desc || it.description || "", 44);
      const price = str(it.price || "", 10);
      const rowH = desc ? 60 : 44;
      const kids = [
        mk(g, "strong", "品名", "menuName", {}, { x: 0, y: desc ? 8 : 8, w: cw - (price ? 110 : 0), h: 26, text: nm }),
        mk(g, "span", "价格", "menuPrice", {}, { x: cw - 104, y: 8, w: 104, h: 26, text: price })
      ];
      if (desc) kids.push(mk(g, "p", "说明", "menuDesc", {}, { x: 0, y: 34, w: cw - 110, h: 20, text: desc }));
      nodes.push(mk(g, "div", "菜单行", "menuRow", {}, { x: x0, y: y, w: cw, h: rowH, children: kids }));
      y += rowH;
    });
    y += mobile ? 14 : 20;
  });
  return { nodes: nodes, H: y - 8 + (mobile ? 40 : 68), rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildSteps(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 4);
  const items = (raw.length ? raw : []).map((it) => (typeof it === "string" ? { title: str(it, 24), desc: "" } : { title: str(it.title || "", 26), desc: str(it.desc || it.text || "", 70) }));
  const list = items.length ? items : [{ title: g.zh ? "描述需求" : "Describe it", desc: g.zh ? "用一句话说清你想做什么。" : "Say what you need in one line." }, { title: g.zh ? "AI 绘制" : "AI draws", desc: g.zh ? "画布边生成边落笔。" : "The canvas paints itself live." }, { title: g.zh ? "继续打磨" : "Refine", desc: g.zh ? "微调后导出真实代码。" : "Tweak, then export real code." }];
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const nodes = head.nodes.slice();
  const top0 = head.nextY + (sec.title || sec.subtitle ? (mobile ? 18 : 28) : 6);
  if (mobile) {
    let y = top0;
    list.forEach((it, i) => {
      if (i < list.length - 1) nodes.push(mk(g, "div", "连接线", "stepLine", {}, { x: MX + 19, y: y + 42, w: 2, h: 62 }));
      nodes.push(mk(g, "span", "步骤序号", "stepDot", { box: 40 }, { x: MX, y: y, w: 40, h: 40, text: String(i + 1) }));
      nodes.push(mk(g, "h3", "步骤标题", "toneTitle", { fs: 18 }, { x: MX + 56, y: y - 1, w: CW - 56, h: 28, text: it.title }));
      if (it.desc) nodes.push(mk(g, "p", "步骤说明", "toneText", { fs: 13.5 }, { x: MX + 56, y: y + 30, w: CW - 56, h: Math.ceil(13.5 * 1.65 * linesOf(it.desc, 13.5, CW - 56, 2)) + 2, text: it.desc }));
      y += 104;
    });
    return { nodes: nodes, H: y - 10 + 44, rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
  }
  const n = list.length;
  const gap = 24;
  const w = Math.floor((CW - gap * (n - 1)) / n);
  nodes.push(mk(g, "div", "连接线", "stepLine", {}, { x: MX + 30, y: top0 + 19, w: CW - 60, h: 2 }));
  list.forEach((it, i) => {
    const x = MX + i * (w + gap);
    nodes.push(mk(g, "span", "步骤序号", "stepDot", { box: 40 }, { x: x, y: top0, w: 40, h: 40, text: String(i + 1) }));
    nodes.push(mk(g, "h3", "步骤标题", "toneTitle", { fs: 18 }, { x: x, y: top0 + 56, w: w, h: 28, text: it.title }));
    if (it.desc) nodes.push(mk(g, "p", "步骤说明", "toneText", { fs: 13.5 }, { x: x, y: top0 + 86, w: w - 12, h: Math.ceil(13.5 * 1.65 * linesOf(it.desc, 13.5, w - 16, 3)) + 2, text: it.desc }));
  });
  const maxDesc = Math.max.apply(null, list.map((it) => Math.ceil(13.5 * 1.65 * linesOf(it.desc || " ", 13.5, w - 16, 3)) + 2));
  return { nodes: nodes, H: top0 + 86 + maxDesc + 76, rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildKpi(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 8);
  const items = (raw.length ? raw : [{ value: "99.9%", label: "Uptime" }, { value: "12k+", label: "Users" }, { value: "4.9", label: "Rating" }, { value: "3.2x", label: "Faster" }]).map((it) => ({ value: str(it.value || "—", 12), label: str(it.label || "", 24), delta: str(it.delta || "", 10) }));
  const head = headBlock(g, sec, mobile ? 44 : 72, {});
  const nodes = head.nodes.slice();
  const top0 = head.nextY + (sec.title || sec.subtitle ? 18 : 4);
  const n = items.length;
  const cols = mobile ? 2 : Math.min(n, 4);
  const gap = mobile ? 12 : 18;
  const w = Math.floor((CW - gap * (cols - 1)) / cols);
  const h = mobile ? 112 : 128;
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = MX + c * (w + gap), y = top0 + r * (h + gap);
    const kids = [
      mk(g, "strong", "数值", "kpiValue", { fs: mobile ? 25 : 34 }, { x: 18, y: 20, w: w - 36, h: 40, text: it.value }),
      mk(g, "span", "说明", "kpiLabel", {}, { x: 18, y: mobile ? 62 : 68, w: w - 36, h: 20, text: it.label })
    ];
    if (it.delta) kids.push(mk(g, "span", "变化", "kpiDelta", { up: it.delta.trim().charAt(0) !== "-" && it.delta.trim().charAt(0) !== "▼" }, { x: 18, y: mobile ? 84 : 92, w: w - 36, h: 18, text: it.delta }));
    nodes.push(mk(g, "div", "指标卡", "kpiCard", {}, { x: x, y: y, w: w, h: h, children: kids }));
  });
  const rows = Math.ceil(n / cols);
  return { nodes: nodes, H: top0 + rows * h + (rows - 1) * gap + (mobile ? 44 : 72), rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildMock(sec, g) {
  const { MX, CW, mobile, t } = g;
  const variant = String(sec.variant || "browser").toLowerCase();
  const head = (sec.title || sec.subtitle || sec.eyebrow) ? headBlock(g, sec, mobile ? 44 : 72, {}) : { nodes: [], nextY: mobile ? 36 : 60 };
  const nodes = head.nodes.slice();
  const y = head.nextY + 10;
  const heights = { dashboard: [470, 300], browser: [420, 240], phone: [580, 500], chart: [350, 250], code: [330, 230] };
  const size = heights[variant] || heights.browser;
  const h = mobile ? size[1] : size[0];
  let w = CW;
  if (!mobile && variant !== "phone" && variant !== "dashboard") w = Math.min(CW, 880);
  if (!mobile && variant === "phone") w = Math.min(CW, 460);
  const x = MX + Math.round((CW - w) / 2);
  nodes.push(mk(g, "div", "界面样机", "visual", {}, { x: x, y: y, w: w, h: h, html: mockHtml(variant, t) }));
  return { nodes: nodes, H: y + h + (mobile ? 44 : 72), rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildSwatches(sec, g) {
  const { MX, CW, mobile, t } = g;
  const head = (sec.title || sec.subtitle || sec.eyebrow) ? headBlock(g, sec, mobile ? 44 : 72, { align: sec.align || "left" }) : { nodes: [], nextY: mobile ? 40 : 64 };
  const nodes = head.nodes.slice();
  let y = head.nextY + 12;
  const cols = mobile ? 5 : 5;
  const gap = mobile ? 8 : 16;
  const w = Math.floor((CW - gap * (cols - 1)) / cols);
  const h = mobile ? 62 : 92;
  const sw = [
    { c: t.primary, n: "primary", hex: t.primary },
    { c: t.accent, n: "accent", hex: t.accent },
    { c: t.bg, n: "bg", hex: t.bg },
    { c: t.text, n: "ink", hex: t.text },
    { c: t.inverseBg, n: "inverse", hex: t.inverseBg }
  ];
  sw.forEach((s, i) => {
    const x = MX + i * (w + gap);
    nodes.push(mk(g, "div", "色板", "swatch", { color: s.c }, { x: x, y: y, w: w, h: h }));
    if (!mobile) {
      nodes.push(mk(g, "span", "色值", "swatchText", {}, { x: x, y: y + h + 6, w: w, h: 16, text: s.n }));
      nodes.push(mk(g, "span", "色值", "swatchText", {}, { x: x, y: y + h + 22, w: w, h: 16, text: s.hex.toUpperCase() }));
    }
  });
  if (mobile) {
    nodes.push(mk(g, "span", "色值", "swatchText", {}, { x: MX, y: y + h + 8, w: CW, h: 16, text: sw.map((s) => s.hex.toUpperCase()).join("  ") }));
  }
  y += h + (mobile ? 34 : 50);
  nodes.push(mk(g, "hr", "分割线", "rule", {}, { x: MX, y: y, w: CW, h: 1 }));
  y += mobile ? 16 : 22;
  // typography specimen
  nodes.push(mk(g, "span", "字样", "display", { fs: mobile ? 58 : 86, lh: 1, tone: "fg" }, { x: MX, y: y, w: mobile ? 130 : 190, h: mobile ? 64 : 92, text: "Aa" }));
  const tx = MX + (mobile ? 0 : 210);
  const ty = mobile ? y + (mobile ? 72 : 0) : y + 2;
  const tw = mobile ? CW : CW - 210;
  const fontLabel = (K.FONT_LABELS && t.fontSet && K.FONT_LABELS[t.fontSet]) || t.style || "custom";
  nodes.push(mk(g, "h3", "字样", "toneTitle", { fs: mobile ? 20 : 26 }, { x: tx, y: ty, w: tw, h: mobile ? 30 : 36, text: g.zh ? ("字体气质 · " + fontLabel) : ("Type voice · " + fontLabel) }));
  nodes.push(mk(g, "p", "字样", "toneText", { fs: mobile ? 12.5 : 13.5 }, { x: tx, y: ty + (mobile ? 34 : 42), w: tw - 10, h: 42, text: g.zh ? "好的排版让信息自己说话：标题有态度，正文有余地，留白也是内容。" : "Good typography lets content speak: headings with attitude, body with room, whitespace as content." }));
  nodes.push(mk(g, "span", "规范", "swatchText", {}, { x: tx, y: ty + (mobile ? 82 : 92), w: tw, h: 16, text: "radius " + t.radius + "px  ·  " + String(t.style || "custom") + (t.deco && t.deco !== "none" ? "  ·  deco " + t.deco : "") }));
  y = ty + (mobile ? 108 : 122);
  return { nodes: nodes, H: y + (mobile ? 40 : 68), rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildQuote(sec, g) {
  const { MX, CW, mobile } = g;
  const bg = sec.bg || "alt";
  const tone = bgTone(bg);
  const text = str(sec.quote || sec.text || sec.title || (g.zh ? "设计不是把东西堆在一起，而是决定什么该留下。" : "Design is not about adding things — it is deciding what stays."), 160);
  const name = str(sec.name || sec.author || "", 18);
  const role = str(sec.role || sec.title || "", 30);
  let y = mobile ? 44 : 76;
  const nodes = [];
  nodes.push(mk(g, "span", "引号", "quoteMark", { fs: mobile ? 92 : 132, tone: tone }, { x: MX - 6, y: y - (mobile ? 10 : 18), w: mobile ? 100 : 140, h: mobile ? 88 : 120, text: "“" }));
  y += mobile ? 74 : 104;
  const fs = mobile ? 21 : 32;
  const qh = Math.ceil(fs * 1.48 * linesOf(text, fs, CW - 12, mobile ? 5 : 3)) + 6;
  nodes.push(mk(g, "blockquote", "引言", "quoteBig", { fs: fs, tone: tone }, { x: MX, y: y, w: Math.min(CW, mobile ? CW : 960), h: qh, text: text }));
  y += qh + (mobile ? 18 : 26);
  if (name) {
    nodes.push(mk(g, "strong", "署名", "toneTitle", { fs: 15, tone: tone }, { x: MX, y: y, w: 140, h: 24, text: name }));
    if (role) nodes.push(mk(g, "span", "身份", "toneText", { fs: 13, tone: tone }, { x: MX + 148, y: y + 2, w: CW - 148, h: 22, text: role }));
    y += 26;
  }
  return { nodes: nodes, H: y + (mobile ? 44 : 72), rootOpts: { bg: bg }, rootRole: "section" };
}

/* ----- pricing / testimonials / faq / cta / contact / footer ----- */

function buildPricing(sec, g) {
  const { W, MX, CW, mobile } = g;
  let plans = normalizeList(sec.plans, 4);
  if (!plans.length) {
    plans = g.zh
      ? [{ name: "入门版", price: "¥0", period: "/月", desc: "个人与小项目", features: ["3 个项目", "基础组件库", "社区支持"], cta: "免费开始" },
        { name: "专业版", price: "¥99", period: "/月", desc: "成长型团队", features: ["无限项目", "高级组件库", "多语言导出", "优先支持"], cta: "开始试用", featured: true },
        { name: "企业版", price: "定制", period: "", desc: "安全与合规", features: ["私有化部署", "SSO 单点登录", "专属客户成功"], cta: "联系销售" }]
      : [{ name: "Starter", price: "$0", period: "/mo", desc: "For personal projects", features: ["3 projects", "Core components", "Community support"], cta: "Start free" },
        { name: "Pro", price: "$29", period: "/mo", desc: "For growing teams", features: ["Unlimited projects", "Advanced library", "Multi-language export", "Priority support"], cta: "Start trial", featured: true },
        { name: "Enterprise", price: "Custom", period: "", desc: "Security & compliance", features: ["Private deployment", "SSO & audit log", "Dedicated manager"], cta: "Contact sales" }];
  }
  plans = plans.map((p) => ({
    name: str(p.name || "方案", 16), price: str(p.price || "—", 12), period: str(p.period || "", 8),
    desc: str(p.desc || "", 30), features: normalizeList(p.features, 6).map((f) => str(f, 22)).filter(Boolean),
    cta: str(p.cta || (g.zh ? "立即开始" : "Get started"), 14), featured: bool(p.featured)
  }));
  if (plans.length > 1 && !plans.some((p) => p.featured)) plans[Math.min(1, plans.length - 1)].featured = true;
  const padTop = mobile ? 44 : 76, padBot = mobile ? 44 : 76;
  const head = headBlock(g, sec, padTop, {});
  const cols = mobile ? 1 : Math.min(3, plans.length);
  const gap = mobile ? 16 : 24;
  const cardW = Math.floor((CW - gap * (cols - 1)) / cols);
  const featN = Math.max(2, Math.min(6, Math.max.apply(null, plans.map((p) => p.features.length))));
  const cardH = 172 + featN * 30 + 66;
  const top0 = head.nextY + (sec.title || sec.subtitle ? 20 : 4);
  const nodes = head.nodes.slice();
  plans.forEach((p, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = MX + c * (cardW + gap), y = top0 + r * (cardH + gap);
    const inv = p.featured;
    const opts = { inverse: inv };
    const kids = [];
    kids.push(mk(g, "span", "方案名", "priceName", opts, { x: 28, y: 30, w: cardW - 56, h: 22, text: p.name }));
    if (inv) {
      const bt = g.zh ? "推荐" : "POPULAR";
      const bw = textWidth(bt, 11) + 26;
      kids.push(mk(g, "span", "推荐徽标", "badge", { h: 24 }, { x: cardW - 28 - bw, y: 28, w: bw, h: 24, text: bt }));
    }
    kids.push(mk(g, "strong", "价格", "priceValue", Object.assign({ fs: mobile ? 36 : 42 }, opts), { x: 28, y: 62, w: cardW - 56, h: 52, text: p.price }));
    if (p.period) kids.push(mk(g, "span", "周期", "pricePeriod", opts, { x: 28, y: 116, w: cardW - 56, h: 20, text: p.period }));
    let fy = 150;
    p.features.forEach((f) => { kids.push(mk(g, "div", "权益", "priceFeature", opts, { x: 28, y: fy, w: cardW - 56, h: 28, text: "✓  " + f })); fy += 30; });
    kids.push(mk(g, "button", "方案按钮", inv ? "btnPrimary" : "btnGhost", { h: 46, fs: 14 }, { x: 28, y: cardH - 68, w: cardW - 56, h: 46, text: p.cta, attrs: { type: "button" } }));
    nodes.push(mk(g, "article", "价格卡片", "card", { inverse: inv }, { x: x, y: y, w: cardW, h: cardH, children: kids }));
  });
  const rows = Math.ceil(plans.length / cols);
  return { nodes: nodes, H: top0 + rows * cardH + (rows - 1) * gap + padBot, rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildTestimonials(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 4);
  const items = (raw.length ? raw : [
    { quote: g.zh ? "从想法到可交付的页面只用了十分钟，团队第一次觉得设计与开发没有时差。" : "From idea to a shippable page in ten minutes — design and engineering finally speak the same language.", name: "林夏", role: g.zh ? "产品负责人 · 云图" : "Head of Product, Northwind" },
    { quote: g.zh ? "画布上每一笔都看得见，评审时再也不用猜 AI 到底改了什么。" : "You can watch every element being drawn. No more guessing what the AI changed during reviews.", name: "Marcus Lee", role: g.zh ? "设计总监 · Vertex" : "Design Director, Vertex" },
    { quote: g.zh ? "多语言导出直接可用，海外站点上线时间缩短了一半。" : "Multi-language export worked out of the box — our global launch shipped twice as fast.", name: "周予", role: g.zh ? "增长负责人 · Nimbus" : "Growth Lead, Nimbus" }
  ]).map((it) => ({ quote: str(it.quote || "", 120), name: str(it.name || "用户", 16), role: str(it.role || "", 24) }));
  const cols = mobile ? 1 : Math.min(3, items.length);
  const gap = mobile ? 14 : 20;
  const cardW = Math.floor((CW - gap * (cols - 1)) / cols);
  const cardH = 212;
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const top0 = head.nextY + (sec.title ? 18 : 2);
  const nodes = head.nodes.slice();
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = MX + c * (cardW + gap), y = top0 + r * (cardH + gap);
    const kids = [
      mk(g, "div", "头像", "avatar", { box: 40 }, { x: 22, y: 22, w: 40, h: 40, text: (it.name || "U").slice(0, 1).toUpperCase() }),
      mk(g, "strong", "姓名", "personName", {}, { x: 72, y: 22, w: cardW - 94, h: 22, text: it.name }),
      mk(g, "span", "头衔", "personRole", {}, { x: 72, y: 44, w: cardW - 94, h: 18, text: it.role }),
      mk(g, "p", "评价", "quote", { fs: mobile ? 14 : 15 }, { x: 22, y: 82, w: cardW - 44, h: 112, text: it.quote })
    ];
    nodes.push(mk(g, "article", "评价卡片", "card", {}, { x: x, y: y, w: cardW, h: cardH, children: kids }));
  });
  const rows = Math.ceil(items.length / cols);
  return { nodes: nodes, H: top0 + rows * cardH + (rows - 1) * gap + (mobile ? 44 : 76), rootOpts: { bg: sec.bg || "plain" }, rootRole: "section" };
}

function buildFaq(sec, g) {
  const { MX, CW, mobile } = g;
  const raw = normalizeList(sec.items, 6);
  const items = (raw.length ? raw : [
    { q: g.zh ? "可以导出成代码吗？" : "Can I export real code?", a: g.zh ? "可以，支持 HTML、Vue、React、Svelte、Tailwind 与多语言词典。" : "Yes — HTML, Vue, React, Svelte, Tailwind and i18n dictionaries." },
    { q: g.zh ? "生成后还能继续编辑吗？" : "Can I edit after generating?", a: g.zh ? "能，落笔结束后每个元素都可以拖拽、改样式、改文案，Ctrl+Z 可整体撤销。" : "Absolutely. Every element stays editable, and Ctrl+Z undoes the whole draw." },
    { q: g.zh ? "支持多语言吗？" : "Does it support multiple languages?", a: g.zh ? "支持，给文本节点加 i18nKey 并写入词典即可生成多语言站点。" : "Yes. Tag text nodes with i18n keys and export localized sites." }
  ]).map((it) => ({ q: str(it.q || "", 44), a: str(it.a || "", 110) }));
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const cw = Math.min(CW, mobile ? CW : 780);
  const x0 = MX + Math.round((CW - cw) / 2);
  const itemH = 106;
  const gap = 12;
  const top0 = head.nextY + (sec.title ? 16 : 0);
  const nodes = head.nodes.slice();
  items.forEach((it, i) => {
    const y = top0 + i * (itemH + gap);
    const kids = [
      mk(g, "strong", "问题", "faqQ", {}, { x: 22, y: 20, w: cw - 44, h: 24, text: it.q }),
      mk(g, "p", "回答", "body", { fs: 14 }, { x: 22, y: 52, w: cw - 44, h: 44, text: it.a })
    ];
    nodes.push(mk(g, "div", "问答", "faqItem", {}, { x: x0, y: y, w: cw, h: itemH, children: kids }));
  });
  return { nodes: nodes, H: top0 + items.length * itemH + Math.max(0, items.length - 1) * gap + (mobile ? 44 : 76), rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildCta(sec, g) {
  const { W, MX, CW, mobile, t } = g;
  const title = sec.title || (g.zh ? "准备好开始了吗？" : "Ready to get started?");
  const bh = mobile ? 46 : 50;
  if (sec.variant === "banner" && !mobile) {
    const cardH = 300;
    const kids = [];
    if (sec.eyebrow) kids.push(mk(g, "span", "眉标", "kicker", { tone: "primary", align: "center", fs: 11.5 }, { x: 30, y: 38, w: CW - 60, h: 18, text: str(sec.eyebrow, 40) }));
    const ty = sec.eyebrow ? 64 : 50;
    const fs = 36;
    const th = Math.ceil(fs * 1.2 * linesOf(title, fs, CW - 120, 2)) + 6;
    kids.push(mk(g, "h2", "标题", "toneH", { tone: "primary", fs: fs, align: "center" }, { x: 30, y: ty, w: CW - 60, h: th, text: str(title, 60) }));
    let y = ty + th + 4;
    if (sec.subtitle) {
      const sh = Math.ceil(16 * 1.6 * linesOf(sec.subtitle, 16, CW - 140, 2)) + 4;
      kids.push(mk(g, "p", "说明", "toneLead", { tone: "primary", fs: 16, align: "center" }, { x: 50, y: y, w: CW - 100, h: sh, text: str(sec.subtitle, 90) }));
      y += sh + 18;
    }
    const btns = [];
    if (sec.primary) btns.push({ text: str(sec.primary, 16), kind: "btnOnPrimary" });
    if (sec.secondary) btns.push({ text: str(sec.secondary, 16), kind: "btnOnPrimaryGhost" });
    const bw = btns.map((b) => Math.max(126, textWidth(b.text, 15) + 56));
    const total = bw.reduce((a, b) => a + b, 0) + 14 * Math.max(0, btns.length - 1);
    let bx = Math.round((CW - total) / 2);
    btns.forEach((b, i) => { kids.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 15 }, { x: bx, y: y + 8, w: bw[i], h: bh, text: b.text, attrs: { type: "button" } })); bx += bw[i] + 14; });
    const nodes = [mk(g, "section", "行动卡片", "toneCard", { tone: "primary", extraRadius: 10 }, { x: MX, y: 40, w: CW, h: cardH, children: kids })];
    return { nodes: nodes, H: cardH + 80, rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
  }
  const padTop = mobile ? 50 : 72, padBot = mobile ? 46 : 72;
  const head = headBlock(g, { eyebrow: sec.eyebrow, title: title, subtitle: sec.subtitle }, padTop, { tone: "primary", fs: mobile ? 26 : 36 });
  const nodes = head.nodes.slice();
  let y = head.nextY + 16;
  const btns = [];
  if (sec.primary) btns.push({ text: str(sec.primary, 16), kind: "btnOnPrimary" });
  if (sec.secondary) btns.push({ text: str(sec.secondary, 16), kind: "btnOnPrimaryGhost" });
  const bw = btns.map((b) => Math.max(120, textWidth(b.text, 15) + 56));
  const gap = 14;
  const total = bw.reduce((a, b) => a + b, 0) + gap * Math.max(0, btns.length - 1);
  if (btns.length && mobile && total > CW) {
    btns.forEach((b, i) => nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 15 }, { x: MX, y: y + i * (bh + 10), w: CW, h: bh, text: b.text, attrs: { type: "button" } })));
    y += btns.length * bh + (btns.length - 1) * 10;
  } else if (btns.length) {
    let bx = Math.round((W - total) / 2);
    btns.forEach((b, i) => { nodes.push(mk(g, "button", i === 0 ? "主按钮" : "次按钮", b.kind, { h: bh, fs: 15 }, { x: bx, y: y, w: bw[i], h: bh, text: b.text, attrs: { type: "button" } })); bx += bw[i] + gap; });
    y += bh;
  }
  const H = Math.max(y + padBot, mobile ? 260 : 280);
  nodes.unshift.apply(nodes, decoNodes(g, H, { tone: bgTone(sec.bg || "primary") }));
  return { nodes: nodes, H: H, rootOpts: { bg: sec.bg || "primary" }, rootRole: "section" };
}

function buildContact(sec, g) {
  const { MX, CW, mobile } = g;
  const head = headBlock(g, sec, mobile ? 44 : 76, {});
  const cw = Math.min(CW, mobile ? CW : 540);
  const x0 = MX + Math.round((CW - cw) / 2);
  let y = head.nextY + 12;
  const nodes = head.nodes.slice();
  const fields = normalizeList(sec.fields, 4).map((s) => str(s, 20)).filter(Boolean);
  const list = fields.length ? fields : (g.zh ? ["你的名字", "工作邮箱", "想聊些什么？"] : ["Your name", "Work email", "What can we help with?"]);
  list.forEach((f, i) => {
    const isArea = i === list.length - 1 && list.length >= 3;
    const h = isArea ? 96 : 46;
    const tag = isArea ? "textarea" : "input";
    const attrs = isArea ? { placeholder: f } : { placeholder: f, type: /邮箱|email|邮件|mail/i.test(f) ? "email" : "text" };
    nodes.push(mk(g, tag, isArea ? "多行输入" : "输入框", "input", {}, { x: x0, y: y, w: cw, h: h, attrs: attrs }));
    y += h + 12;
  });
  const bh = 48;
  nodes.push(mk(g, "button", "提交按钮", "btnPrimary", { h: bh, fs: 15 }, { x: x0, y: y + 4, w: cw, h: bh, text: str(sec.cta || (g.zh ? "提交" : "Submit"), 16), attrs: { type: "button" } }));
  y += bh + 4;
  return { nodes: nodes, H: y + (mobile ? 44 : 76), rootOpts: { bg: sec.bg || "alt" }, rootRole: "section" };
}

function buildFooter(sec, g) {
  const { W, MX, CW, mobile } = g;
  const bg = sec.bg || (sec.variant === "minimal" ? "plain" : "inverse");
  const tone = bgTone(bg);
  const plain = tone === "fg";
  const brand = str(sec.brand || "Brand", 20);
  const tagline = str(sec.tagline || (g.zh ? "用一句话描述你的产品，让访客一眼记住它。" : "Describe your product in one line so visitors remember it."), 90);
  const links = normalizeList(sec.links, 5).map((l) => str(l, 12)).filter(Boolean);
  const nodes = [];
  nodes.push(mk(g, "strong", "品牌", "footerBrand", { plain: plain }, { x: MX, y: 42, w: Math.min(CW, 280), h: 30, text: brand }));
  nodes.push(mk(g, "p", "标语", "footerText", { plain: plain }, { x: MX, y: 80, w: Math.min(CW, mobile ? CW : 420), h: 46, text: tagline }));
  let hrY = 148;
  if (links.length) {
    if (mobile) {
      let lx = MX;
      links.slice(0, 4).forEach((l) => {
        const lw = textWidth(l, 13) + 10;
        if (lx + lw > W - MX) return;
        nodes.push(mk(g, "a", "页脚链接", "footerLink", { plain: plain }, { x: lx, y: 140, w: lw, h: 22, text: l, attrs: { href: "#" } }));
        lx += lw + 18;
      });
      hrY = 184;
    } else {
      const widths = links.map((l) => textWidth(l, 13) + 12);
      const gap = 24;
      const total = widths.reduce((a, b) => a + b, 0) + gap * (links.length - 1);
      let lx = W - MX - total;
      links.forEach((l, i) => {
        nodes.push(mk(g, "a", "页脚链接", "footerLink", { plain: plain }, { x: lx, y: 48, w: widths[i], h: 22, text: l, attrs: { href: "#" } }));
        lx += widths[i] + gap;
      });
    }
  }
  nodes.push(mk(g, "hr", "分割线", "footerHr", { plain: plain }, { x: MX, y: hrY, w: CW, h: 1 }));
  const copy = str(sec.copyright || ("© 2026 " + brand + (g.zh ? ". 保留所有权利." : ". All rights reserved.")), 70);
  nodes.push(mk(g, "small", "版权", "footerCopy", { plain: plain }, { x: MX, y: hrY + 18, w: CW, h: 20, text: copy }));
  return { nodes: nodes, H: hrY + 18 + 20 + (mobile ? 30 : 36), rootOpts: { bg: bg }, rootRole: "section" };
}

const BUILDERS = {
  nav: buildNav, hero: buildHero, logos: buildLogos, features: buildFeatures, showcase: buildShowcase,
  stats: buildStats, pricing: buildPricing, testimonials: buildTestimonials, faq: buildFaq,
  cta: buildCta, contact: buildContact, footer: buildFooter,
  poster: buildPoster, marquee: buildMarquee, bento: buildBento, gallery: buildGallery, editorial: buildEditorial,
  menu: buildMenu, steps: buildSteps, kpi: buildKpi, mock: buildMock, swatches: buildSwatches, quote: buildQuote
};

/**
 * Compile one section spec to a positioned node tree.
 * ctx: { width, theme, top? } → { type, label, title, height, root }
 */
function compileSection(sec, ctx) {
  const src = (sec && typeof sec === "object") ? sec : {};
  const c = ctx || {};
  const W = Math.max(320, Math.round(Number(c.width) || 1200));
  const t = c.theme && c.theme.onPrimary ? c.theme : normalizeTheme(c.theme);
  const zh = /[\u4e00-\u9fff]/.test(JSON.stringify(src));
  const g = {
    W: W, t: t, zh: zh, mobile: W < 640,
    MX: W < 640 ? 20 : Math.round(Math.max(40, Math.min(96, W * 0.06))),
    HF: t.headingFont || t.font
  };
  g.CW = W - g.MX * 2;
  let type = String(src.type || "").toLowerCase().trim();
  if (!BUILDERS[type]) type = (Array.isArray(src.items) && src.items.length) ? "features" : "showcase";
  const built = BUILDERS[type](src, g);
  const root = mk(g, "section", SECTION_LABELS[type] || "区块", built.rootRole || "section", built.rootOpts || { bg: "plain" }, {
    x: 0, y: 0, w: W, h: built.H
  });
  root.children = built.nodes;
  return {
    type: type,
    label: SECTION_LABELS[type] || "区块",
    title: str(src.title || src.brand || src.kicker || "", 28),
    height: Math.max(40, Math.round(built.H)),
    root: root
  };
}

/* Lightweight human summary of a section spec (for timelines / MCP results) */
function summarize(sec) {
  const s = sec || {};
  const type = String(s.type || "section").toLowerCase();
  const title = s.title || s.brand || s.eyebrow || s.kicker || "";
  return { type: type, label: SECTION_LABELS[type] || "区块", title: str(title, 30) };
}

module.exports = {
  DEFAULT_THEME, THEME_PRESETS, SECTION_LABELS, FONTS: K.FONTS, FONT_LABELS: K.FONT_LABELS,
  normalizeTheme, compileSection, summarize,
  mix, rgba, luminance, isColor, textWidth, S, toneColors: K.toneColors
};

/* Front Kits Low-Code Studio - Design kit (theme tokens, palettes, typography, role → style)
 *
 * Art direction lives here: 25 curated palettes × 6 typographic voices × decoration motifs.
 * Every visual role (heading, tile, sticker, bento card, gallery tile…) is resolved from
 * theme tokens so the whole canvas can be re-skinned in place during AI refinement.
 */
"use strict";

/* ---------------- color helpers ---------------- */

function hexToRgb(hex) {
  let h = String(hex || "").trim().replace(/^#/, "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return [15, 23, 42];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(r, g, b) {
  const f = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + f(r) + f(g) + f(b);
}
function isColor(v) {
  return typeof v === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v.trim());
}
// mix(a, b, t): t=0 → a, t=1 → b
function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function rgba(hex, a) {
  const c = hexToRgb(hex);
  return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (a == null ? 1 : a) + ")";
}
function luminance(hex) {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function readableOn(hex) {
  return luminance(hex) > 0.6 ? "#111827" : "#ffffff";
}

/* ---------------- typographic voices (system stacks only) ---------------- */

const FONTS = {
  sans: { body: "Inter, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif", heading: "Inter, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif" },
  geo: { body: "'Trebuchet MS', 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif", heading: "'Trebuchet MS', 'Segoe UI', 'Microsoft YaHei', sans-serif" },
  serif: { body: "Georgia, 'Songti SC', 'STSong', SimSun, 'Noto Serif SC', serif", heading: "Georgia, 'Songti SC', 'STSong', SimSun, 'Noto Serif SC', serif" },
  edit: { body: "'Segoe UI', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif", heading: "Georgia, 'Songti SC', 'STSong', SimSun, 'Noto Serif SC', serif" },
  heavy: { body: "'Segoe UI', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif", heading: "'Arial Black', 'Microsoft YaHei', 'PingFang SC', Impact, sans-serif" },
  mono: { body: "'Cascadia Code', Consolas, 'Courier New', 'Microsoft YaHei', monospace", heading: "'Cascadia Code', Consolas, 'Courier New', 'Microsoft YaHei', monospace" }
};
const FONT_LABELS = { sans: "现代无衬线", geo: "几何人文", serif: "衬线书卷", edit: "杂志衬线", heavy: "重磅标题", mono: "等宽机械" };

/* ---------------- palette library ---------------- */

function pal(name, style, fontSet, deco, c, radius, mood) {
  const f = FONTS[fontSet] || FONTS.sans;
  return {
    name: name, style: style, font: f.body, headingFont: f.heading, fontSet: fontSet, deco: deco, radius: radius, mood: mood || "",
    primary: c[0], accent: c[1], bg: c[2], surface: c[3], text: c[4], muted: c[5], border: c[6],
    inverseBg: c[7], inverseText: c[8], inverseMuted: c[9]
  };
}

const THEME_PRESETS = {
  minimal: pal("极简靛蓝", "minimal", "sans", "none", ["#4f46e5", "#f59e0b", "#ffffff", "#f8fafc", "#0f172a", "#64748b", "#e5e7eb", "#0f172a", "#f8fafc", "#94a3b8"], 16, "clean tech product"),
  tech: pal("科技星云", "tech", "sans", "grid", ["#7c5cff", "#22d3ee", "#ffffff", "#f5f4ff", "#111827", "#6b7280", "#e6e4f5", "#0b1020", "#f5f7ff", "#9aa4c7"], 14, "ai saas future"),
  dark: pal("暗夜靛青", "dark", "sans", "shapes", ["#6366f1", "#22d3ee", "#0b1020", "#111a33", "#f1f5f9", "#94a3b8", "#1e2a4a", "#f8fafc", "#0f172a", "#475569"], 16, "night dark premium"),
  warm: pal("暖屿拿铁", "warm", "edit", "none", ["#c2410c", "#f59e0b", "#fffbf5", "#fdf1e3", "#3b2416", "#8a6a55", "#f0dcc8", "#3b2416", "#fff7ed", "#d6bfae"], 20, "cozy cafe warm handmade"),
  luxe: pal("黑金奢华", "luxe", "serif", "rings", ["#b8935a", "#e7c98f", "#0d0d10", "#15151a", "#f5f1e8", "#a29c8f", "#2a2a31", "#f5f1e8", "#141416", "#5c574d"], 6, "luxury gold premium elegant"),
  playful: pal("多巴胺甜心", "playful", "heavy", "shapes", ["#ec4899", "#8b5cf6", "#fff9fc", "#fdf0f7", "#2b1430", "#7c5c86", "#f6d9ea", "#3b0f3f", "#fff5fb", "#d7a9d9"], 24, "fun cute party youth"),
  fresh: pal("清风薄荷", "fresh", "sans", "none", ["#0d9488", "#84cc16", "#ffffff", "#f0fdfa", "#0f2a26", "#5b7c78", "#d5efe9", "#0f2a26", "#f0fdfa", "#9ec4be"], 18, "fresh nature health"),
  corporate: pal("企业钴蓝", "corporate", "sans", "none", ["#1d4ed8", "#0ea5e9", "#ffffff", "#f4f7fb", "#0f172a", "#5b6b82", "#dfe6ef", "#0f2138", "#f1f5f9", "#9db0c8"], 10, "business finance consulting"),
  riso: pal("Riso 孔版荧光", "riso", "heavy", "shapes", ["#ff3d81", "#2f5cff", "#fbf5e9", "#f3ead6", "#15161c", "#6a6675", "#e3d6bf", "#15161c", "#fbf5e9", "#a5a09a"], 2, "retro print poster bold festival"),
  retro: pal("复古招贴", "retro", "heavy", "shapes", ["#c94f1e", "#1f6f68", "#f3e5c3", "#e9d7ae", "#231a12", "#6f5a44", "#d8c194", "#10403b", "#f6ecd2", "#9dbfb6"], 4, "70s vintage poster warm retro"),
  noir: pal("Noir 黑白", "mono", "heavy", "grid", ["#111111", "#e11d48", "#ffffff", "#f4f4f5", "#09090b", "#71717a", "#e4e4e7", "#09090b", "#fafafa", "#a1a1aa"], 0, "black white brutalist editorial"),
  mono: pal("Mono 极简墨", "minimal", "sans", "grid", ["#18181b", "#18181b", "#ffffff", "#f6f6f6", "#0a0a0a", "#78787f", "#e6e6e8", "#0a0a0a", "#fafafa", "#a6a6ad"], 0, "minimal swiss monochrome"),
  paper: pal("Paper 纸感", "editorial", "edit", "none", ["#1f2937", "#d97706", "#faf7f0", "#f1ece0", "#1a1815", "#6f6a60", "#e2dbcb", "#1a1815", "#faf7f0", "#a8a294"], 2, "editorial magazine paper"),
  ember: pal("Ember 炉火", "warm", "edit", "none", ["#9a3412", "#f59e0b", "#fdf6ec", "#f7e8d4", "#2c1810", "#7c5a44", "#ead6bd", "#2c1810", "#fdf6ec", "#c7a98f"], 24, "warm coffee bakery fire"),
  matcha: pal("Matcha 抹茶", "fresh", "sans", "none", ["#3f6212", "#a3e635", "#f7f8ef", "#eaeedb", "#1c2413", "#667055", "#d9dfc4", "#1c2413", "#f7f8ef", "#a7b195"], 18, "green natural organic tea"),
  ocean: pal("Ocean 海岸", "fresh", "sans", "shapes", ["#0369a1", "#f97316", "#f5faff", "#e3f1fc", "#0b2237", "#547089", "#cfe2f3", "#07253d", "#eff8ff", "#9fbfd8"], 14, "sea summer travel blue"),
  sunset: pal("Sunset 落日", "playful", "heavy", "shapes", ["#db2777", "#f97316", "#1a0b1e", "#2a1230", "#fff1f5", "#c9a2b8", "#43204a", "#fff1f5", "#2a0d22", "#8a6478"], 20, "sunset night party music"),
  midnight: pal("Midnight 午夜", "dark", "sans", "grid", ["#818cf8", "#f0abfc", "#080b1a", "#101631", "#eef2ff", "#8f9bc4", "#1e2748", "#eef2ff", "#0b1020", "#586088"], 12, "dark night tech ai"),
  neon: pal("Neon 霓虹", "tech", "mono", "rings", ["#00e5ff", "#ff2e97", "#05060a", "#0e1220", "#f2f7ff", "#8b96b5", "#1b2440", "#f2f7ff", "#05060a", "#4d5878"], 10, "cyber neon futuristic glow game"),
  clay: pal("Clay 陶土", "warm", "geo", "none", ["#b45309", "#0f766e", "#fbf4ee", "#f4e6da", "#33221a", "#806557", "#e7d2c1", "#33221a", "#fbf4ee", "#c9ad9a"], 6, "handcraft clay earthy studio"),
  lavender: pal("Lavender 香芋", "playful", "geo", "shapes", ["#7c3aed", "#f472b6", "#f8f5ff", "#efe9fd", "#221a3a", "#6c6490", "#e0d8f5", "#221a3a", "#f8f5ff", "#a79fc9"], 22, "soft purple dreamy beauty"),
  cobalt: pal("Cobalt 钴蓝", "corporate", "heavy", "grid", ["#1d4ed8", "#facc15", "#ffffff", "#eef2ff", "#0f172a", "#5a6478", "#dbe1f0", "#0f1b3d", "#f5f8ff", "#8fa3cc"], 8, "bold blue sport event"),
  forest: pal("Forest 森野", "fresh", "serif", "none", ["#166534", "#ca8a04", "#f5f7f0", "#e6ecdc", "#16210f", "#5c6a50", "#d3ddc5", "#14200f", "#f5f7f0", "#9fae8f"], 12, "forest outdoor nature retreat"),
  rosewater: pal("Rosewater 玫瑰水", "playful", "edit", "shapes", ["#be123c", "#fb7185", "#fff5f5", "#ffe4e6", "#3b0a1a", "#9a5a68", "#fecdd3", "#3b0a1a", "#fff5f5", "#d9a3ae"], 26, "romance rose beauty wedding"),
  glacier: pal("Glacier 冰川", "tech", "sans", "rings", ["#0891b2", "#67e8f9", "#f0fdfe", "#dff7fb", "#083344", "#4e7684", "#c5e9f0", "#083344", "#ecfeff", "#93c5d1"], 14, "ice cool clean medical")
};

const DEFAULT_THEME = Object.assign({}, THEME_PRESETS.minimal);

const DECO_VALUES = ["none", "shapes", "rings", "grid"];

function normalizeTheme(raw) {
  const t = Object.assign({}, DEFAULT_THEME);
  const src = raw && typeof raw === "object" ? raw : {};
  ["primary", "accent", "bg", "surface", "text", "muted", "border", "inverseBg", "inverseText", "inverseMuted"].forEach((k) => {
    if (isColor(src[k])) t[k] = String(src[k]).trim().toLowerCase();
  });
  const r = Number(src.radius);
  if (Number.isFinite(r)) t.radius = Math.max(0, Math.min(36, Math.round(r)));
  if (typeof src.style === "string" && src.style.trim()) t.style = src.style.trim().slice(0, 24);
  if (typeof src.name === "string" && src.name.trim()) t.name = src.name.trim().slice(0, 24);
  if (typeof src.font === "string" && src.font.trim()) t.font = src.font.trim().replace(/[;{}<>]/g, "").slice(0, 160);
  if (typeof src.headingFont === "string" && src.headingFont.trim()) t.headingFont = src.headingFont.trim().replace(/[;{}<>]/g, "").slice(0, 160);
  else t.headingFont = t.font;
  if (typeof src.fontSet === "string" && FONTS[src.fontSet]) { t.fontSet = src.fontSet; t.font = FONTS[src.fontSet].body; t.headingFont = FONTS[src.fontSet].heading; }
  if (DECO_VALUES.includes(src.deco)) t.deco = src.deco;
  else if (!DECO_VALUES.includes(t.deco)) t.deco = "none";
  // derived tokens
  t.onPrimary = luminance(t.primary) > 0.62 ? "#111827" : "#ffffff";
  t.onAccent = readableOn(t.accent);
  t.soft = mix(t.primary, t.bg, 0.88);
  t.dark = luminance(t.bg) < 0.4;
  if (!isColor(src.inverseBg)) t.inverseBg = luminance(t.bg) > 0.5 ? "#0b1220" : "#f8fafc";
  t.inverseBorder = mix(t.inverseBg, t.inverseText, 0.16);
  return t;
}

/* ---------------- tone palette ---------------- */

function toneColors(t, tone) {
  if (tone === "primary") return { main: t.onPrimary, soft: rgba(t.onPrimary, 0.82), line: rgba(t.onPrimary, 0.26), bg: t.primary };
  if (tone === "accent") return { main: t.onAccent || readableOn(t.accent), soft: rgba(t.onAccent || "#ffffff", 0.84), line: rgba(t.onAccent || "#ffffff", 0.3), bg: t.accent };
  if (tone === "inverse") return { main: t.inverseText, soft: t.inverseMuted, line: t.inverseBorder, bg: t.inverseBg };
  if (tone === "surface") return { main: t.text, soft: t.muted, line: t.border, bg: t.surface };
  if (tone === "soft") return { main: t.text, soft: t.muted, line: mix(t.primary, t.bg, 0.8), bg: t.soft };
  return { main: t.text, soft: t.muted, line: t.border, bg: t.bg };
}

/* ---------------- role → style ---------------- */

function btnStyle(t, kind, o) {
  o = o || {};
  const h = o.h || 46;
  const base = {
    borderRadius: Math.round(t.radius * 0.6) + "px",
    fontSize: (o.fs || 15) + "px",
    fontWeight: "600",
    cursor: "pointer",
    textAlign: "center",
    whiteSpace: "nowrap",
    border: "none",
    lineHeight: h + "px",
    padding: "0 10px",
    fontFamily: t.font
  };
  if (kind === "primary") return Object.assign(base, { background: t.primary, color: t.onPrimary, boxShadow: "0 8px 20px " + rgba(t.primary, 0.26) });
  if (kind === "ghost") return Object.assign(base, { background: "transparent", color: t.text, border: "1px solid " + t.border });
  if (kind === "ghostInverse") return Object.assign(base, { background: "transparent", color: t.inverseText, border: "1px solid " + t.inverseBorder });
  if (kind === "onPrimary") return Object.assign(base, { background: t.onPrimary, color: t.primary, boxShadow: "0 8px 20px rgba(0,0,0,.18)" });
  if (kind === "onPrimaryGhost") return Object.assign(base, { background: "transparent", color: t.onPrimary, border: "1px solid " + rgba(t.onPrimary, 0.55) });
  return base;
}

function textAlignOf(o) { return (o && o.align) || "left"; }

function S(role, t, o) {
  o = o || {};
  const R = Math.round(t.radius);
  const HF = t.headingFont || t.font;
  const inv = !!o.inverse;
  const onP = !!o.onPrimary;
  switch (role) {
    case "section": {
      const bgs = {
        plain: t.bg,
        alt: t.surface,
        soft: t.soft,
        inverse: t.inverseBg,
        primary: t.primary,
        accent: t.accent,
        gradient: "linear-gradient(150deg, " + mix(t.primary, t.bg, 0.84) + " 0%, " + t.bg + " 48%, " + mix(t.accent, t.bg, 0.86) + " 100%)",
        contrast: "linear-gradient(140deg, " + t.primary + " 0%, " + mix(t.primary, t.accent, 0.65) + " 100%)"
      };
      const fg = o.bg === "inverse" ? t.inverseText : o.bg === "primary" ? t.onPrimary : o.bg === "contrast" ? t.onPrimary : t.text;
      return { background: bgs[o.bg] || t.bg, color: fg, padding: "0", overflow: "hidden", fontFamily: t.font };
    }
    case "nav":
      return { background: inv ? t.inverseBg : t.bg, borderBottom: "1px solid " + (inv ? t.inverseBorder : t.border), padding: "0", fontFamily: t.font, overflow: "hidden" };
    case "brand":
      return { fontSize: (o.size || 20) + "px", fontWeight: "800", color: t.text, letterSpacing: t.fontSet === "serif" || t.fontSet === "edit" ? "0" : "-0.02em", lineHeight: "30px", whiteSpace: "nowrap", overflow: "hidden", fontFamily: HF };
    case "navLink":
      return { fontSize: "14px", fontWeight: "500", color: t.muted, lineHeight: "24px", whiteSpace: "nowrap", textAlign: "center", overflow: "hidden" };
    case "btnPrimary": return btnStyle(t, "primary", o);
    case "btnGhost": return btnStyle(t, "ghost", o);
    case "btnGhostInverse": return btnStyle(t, "ghostInverse", o);
    case "btnOnPrimary": return btnStyle(t, "onPrimary", o);
    case "btnOnPrimaryGhost": return btnStyle(t, "onPrimaryGhost", o);
    case "eyebrow":
      return { fontSize: "12px", fontWeight: "700", letterSpacing: "1.8px", textTransform: "uppercase", color: onP ? rgba(t.onPrimary, 0.86) : t.primary, lineHeight: "20px", textAlign: textAlignOf(o), overflow: "hidden", whiteSpace: "nowrap" };
    case "kicker": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 12) + "px", fontWeight: "700", letterSpacing: (o.ls || 2.2) + "px", textTransform: "uppercase", color: c.soft === t.muted ? t.primary : c.main, lineHeight: "18px", whiteSpace: "nowrap", overflow: "hidden", textAlign: textAlignOf(o) };
    }
    case "h1":
      return { fontSize: (o.fs || 56) + "px", fontWeight: o.w || 800, lineHeight: 1.12, letterSpacing: "-0.02em", color: t.text, margin: "0", textAlign: textAlignOf(o), overflow: "hidden", fontFamily: HF };
    case "h2":
      return { fontSize: (o.fs || 34) + "px", fontWeight: o.w || 800, lineHeight: 1.22, letterSpacing: "-0.015em", color: onP ? t.onPrimary : inv ? t.inverseText : t.text, margin: "0", textAlign: textAlignOf(o), overflow: "hidden", fontFamily: HF };
    case "display": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 96) + "px", fontWeight: o.w || 900, lineHeight: o.lh || 1.0, letterSpacing: o.ls || "-0.035em", color: c.main, margin: "0", fontFamily: HF, overflow: "hidden", whiteSpace: o.nowrap ? "nowrap" : "normal", textAlign: textAlignOf(o) };
    }
    case "lead":
      return { fontSize: (o.fs || 17) + "px", lineHeight: 1.65, color: onP ? rgba(t.onPrimary, 0.86) : inv ? t.inverseMuted : t.muted, margin: "0", textAlign: textAlignOf(o), overflow: "hidden" };
    case "body":
      return { fontSize: (o.fs || 14) + "px", lineHeight: 1.65, color: inv ? t.inverseMuted : t.muted, margin: "0", textAlign: textAlignOf(o), overflow: "hidden" };
    case "card":
      return { background: inv ? t.inverseBg : o.alt ? t.surface : t.bg, border: "1px solid " + (inv ? t.inverseBorder : t.border), borderRadius: R + "px", boxShadow: inv ? "0 18px 40px rgba(0,0,0,.18)" : "0 2px 8px " + rgba(t.text, 0.04), overflow: "hidden" };
    case "cardIcon":
      return { background: t.soft, borderRadius: Math.round(t.radius * 0.72) + "px", fontSize: (o.fs || 20) + "px", lineHeight: (o.box || 46) + "px", textAlign: "center", color: t.primary, fontWeight: "700", overflow: "hidden" };
    case "cardTitle":
      return { fontSize: (o.fs || 17) + "px", fontWeight: "700", color: inv ? t.inverseText : t.text, lineHeight: 1.4, margin: "0", overflow: "hidden", fontFamily: HF };
    case "statItem":
      return { background: "transparent", padding: "0" };
    case "statValue":
      return { fontSize: (o.fs || 40) + "px", fontWeight: "800", letterSpacing: "-0.02em", color: inv ? t.inverseText : t.primary, lineHeight: 1.15, margin: "0", textAlign: textAlignOf(o), overflow: "hidden", fontFamily: HF };
    case "statLabel":
      return { fontSize: "14px", color: inv ? t.inverseMuted : t.muted, lineHeight: 1.5, textAlign: textAlignOf(o), overflow: "hidden" };
    case "visual":
      return { background: "linear-gradient(160deg, " + mix(t.primary, t.bg, 0.8) + " 0%, " + mix(t.accent, t.bg, 0.84) + " 100%)", borderRadius: (R + 8) + "px", border: "1px solid " + rgba(t.primary, 0.14), overflow: "hidden", boxShadow: "0 26px 60px " + rgba(t.primary, 0.18) };
    case "priceName":
      return { fontSize: "15px", fontWeight: "700", color: inv ? t.inverseMuted : t.muted, letterSpacing: "0.4px", lineHeight: 1.4, overflow: "hidden" };
    case "priceValue":
      return { fontSize: (o.fs || 42) + "px", fontWeight: "800", letterSpacing: "-0.03em", color: inv ? t.inverseText : t.text, lineHeight: 1.15, margin: "0", overflow: "hidden", fontFamily: HF };
    case "pricePeriod":
      return { fontSize: "13px", color: inv ? t.inverseMuted : t.muted, lineHeight: 1.4, overflow: "hidden" };
    case "priceFeature":
      return { fontSize: "14px", color: inv ? t.inverseText : t.text, lineHeight: "28px", overflow: "hidden", whiteSpace: "nowrap" };
    case "badge":
      return { background: t.primary, color: t.onPrimary, fontSize: "11px", fontWeight: "700", borderRadius: "999px", textAlign: "center", lineHeight: (o.h || 24) + "px", overflow: "hidden", whiteSpace: "nowrap" };
    case "quote":
      return { fontSize: (o.fs || 15) + "px", lineHeight: 1.7, color: t.text, margin: "0", overflow: "hidden" };
    case "avatar":
      return { background: t.soft, color: t.primary, borderRadius: "999px", textAlign: "center", fontWeight: "700", fontSize: "15px", lineHeight: (o.box || 40) + "px", overflow: "hidden", fontFamily: HF };
    case "personName":
      return { fontSize: "14px", fontWeight: "700", color: t.text, lineHeight: "22px", overflow: "hidden", whiteSpace: "nowrap" };
    case "personRole":
      return { fontSize: "12px", color: t.muted, lineHeight: "18px", overflow: "hidden", whiteSpace: "nowrap" };
    case "faqItem":
      return { background: t.bg, border: "1px solid " + t.border, borderRadius: R + "px", overflow: "hidden" };
    case "faqQ":
      return { fontSize: "16px", fontWeight: "700", color: t.text, lineHeight: 1.4, overflow: "hidden", whiteSpace: "nowrap", fontFamily: HF };
    case "input":
      return { background: t.bg, border: "1px solid " + t.border, borderRadius: Math.round(t.radius * 0.6) + "px", fontSize: "14px", color: t.text, padding: "0 14px", boxSizing: "border-box", fontFamily: "inherit" };
    case "checkItem":
      return { fontSize: "14px", color: inv ? t.inverseMuted : t.muted, lineHeight: "24px", overflow: "hidden", whiteSpace: "nowrap" };
    case "footerBrand":
      return { fontSize: "20px", fontWeight: "800", color: o.plain ? t.text : t.inverseText, letterSpacing: "-0.02em", lineHeight: "30px", overflow: "hidden", fontFamily: HF };
    case "footerText":
      return { fontSize: "14px", color: o.plain ? t.muted : t.inverseMuted, lineHeight: 1.65, margin: "0", overflow: "hidden" };
    case "footerLink":
      return { fontSize: "13px", color: o.plain ? t.muted : t.inverseMuted, lineHeight: "22px", whiteSpace: "nowrap", textAlign: "center", overflow: "hidden" };
    case "footerHr":
      return { background: o.plain ? t.border : t.inverseBorder, border: "none", padding: "0" };
    case "footerCopy":
      return { fontSize: "12px", color: o.plain ? t.muted : t.inverseMuted, lineHeight: "20px", overflow: "hidden", whiteSpace: "nowrap" };
    case "logoText":
      return { fontSize: "18px", fontWeight: "700", color: mix(t.text, t.bg, 0.5), textAlign: "center", lineHeight: "30px", whiteSpace: "nowrap", overflow: "hidden" };

    /* ---------- art-direction roles ---------- */
    case "rule":
      return { background: o.tone ? toneColors(t, o.tone).line : t.border, border: "none", padding: "0" };
    case "pill": {
      const solid = o.solid;
      const c = toneColors(t, o.tone || "fg");
      if (solid === "primary") return { background: t.primary, color: t.onPrimary, borderRadius: "999px", fontSize: (o.fs || 12) + "px", fontWeight: "700", lineHeight: (o.h || 26) + "px", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", letterSpacing: "0.4px" };
      if (solid === "accent") return { background: t.accent, color: t.onAccent, borderRadius: "999px", fontSize: (o.fs || 12) + "px", fontWeight: "700", lineHeight: (o.h || 26) + "px", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", letterSpacing: "0.4px" };
      if (solid === "inverse") return { background: t.inverseBg, color: t.inverseText, borderRadius: "999px", fontSize: (o.fs || 12) + "px", fontWeight: "700", lineHeight: (o.h || 26) + "px", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden" };
      return { background: "transparent", color: c.main, border: "1px solid " + c.line, borderRadius: "999px", fontSize: (o.fs || 12) + "px", fontWeight: "600", lineHeight: ((o.h || 26) - 2) + "px", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden" };
    }
    case "shape": {
      const c = o.tone === "accent" ? t.accent : o.tone === "inverse" ? t.inverseBg : t.primary;
      const base = { borderRadius: o.square ? (o.radius != null ? o.radius + "px" : Math.round(t.radius * 0.5) + "px") : "50%", opacity: o.op == null ? 0.14 : o.op, transform: o.rot ? "rotate(" + o.rot + "deg)" : "none" };
      if (o.ring) return Object.assign(base, { background: "transparent", border: (o.bw || 2) + "px solid " + c, opacity: o.op == null ? 0.34 : o.op });
      return Object.assign(base, { background: c });
    }
    case "sticker": {
      const bg = o.tone === "accent" ? t.accent : o.tone === "primary" ? t.primary : t.inverseBg;
      const fg = o.tone === "accent" ? t.onAccent : o.tone === "primary" ? t.onPrimary : t.inverseText;
      return { background: bg, color: fg, borderRadius: "999px", fontFamily: HF, fontSize: (o.fs || 14) + "px", fontWeight: "800", lineHeight: (o.h || 56) + "px", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", boxShadow: "0 12px 26px rgba(0,0,0,.18)", transform: o.rot ? "rotate(" + o.rot + "deg)" : "none", letterSpacing: "0.5px" };
    }
    case "num": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 40) + "px", fontWeight: "800", color: o.accent ? t.accent : (o.tone && o.tone !== "fg" ? c.main : mix(t.primary, t.bg, 0.25)), lineHeight: 1, fontFamily: HF, letterSpacing: "-0.03em", overflow: "hidden", whiteSpace: "nowrap" };
    }
    case "toneH": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 32) + "px", fontWeight: o.w || 800, lineHeight: o.lh || 1.2, letterSpacing: "-0.015em", color: c.main, margin: "0", fontFamily: HF, textAlign: textAlignOf(o), overflow: "hidden" };
    }
    case "toneLead": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 17) + "px", lineHeight: 1.65, color: c.soft, margin: "0", fontFamily: t.font, textAlign: textAlignOf(o), overflow: "hidden" };
    }
    case "toneBody": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 14) + "px", lineHeight: 1.65, color: c.soft, margin: "0", fontFamily: t.font, textAlign: textAlignOf(o), overflow: "hidden" };
    }
    case "toneCard": {
      const tc = toneColors(t, o.tone || "surface");
      const bd = o.tone === "primary" ? rgba(t.onPrimary, 0.12) : o.tone === "inverse" ? t.inverseBorder : o.tone === "accent" ? rgba(t.onAccent, 0.14) : o.tone === "outline" ? t.border : t.border;
      return {
        background: o.tone === "outline" ? "transparent" : tc.bg,
        border: "1px solid " + bd,
        borderRadius: (R + (o.extraRadius || 0)) + "px",
        overflow: "hidden"
      };
    }
    case "toneKicker":
      return { fontSize: (o.fs || 11) + "px", fontWeight: "700", letterSpacing: "2px", textTransform: "uppercase", color: toneColors(t, o.tone || "fg").soft, lineHeight: "18px", whiteSpace: "nowrap", overflow: "hidden" };
    case "toneTitle": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 20) + "px", fontWeight: "800", color: c.main, lineHeight: 1.28, margin: "0", fontFamily: HF, overflow: "hidden", letterSpacing: "-0.01em" };
    }
    case "toneText": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 13.5) + "px", lineHeight: 1.65, color: c.soft, margin: "0", overflow: "hidden" };
    }
    case "toneIcon": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 24) + "px", lineHeight: (o.box || 40) + "px", color: c.main, fontWeight: "700", overflow: "hidden", whiteSpace: "nowrap" };
    }
    case "tile": {
      const grads = [
        "linear-gradient(140deg, " + t.primary + " 0%, " + mix(t.primary, t.accent, 0.6) + " 100%)",
        "linear-gradient(140deg, " + t.accent + " 0%, " + mix(t.accent, t.primary, 0.55) + " 100%)",
        "linear-gradient(155deg, " + mix(t.primary, "#000000", 0.28) + " 0%, " + t.primary + " 100%)",
        "linear-gradient(140deg, " + mix(t.accent, "#000000", 0.22) + " 0%, " + mix(t.primary, "#000000", 0.18) + " 100%)",
        "linear-gradient(155deg, " + t.inverseBg + " 0%, " + mix(t.primary, t.inverseBg, 0.35) + " 100%)",
        "linear-gradient(140deg, " + mix(t.accent, t.bg, 0.3) + " 0%, " + mix(t.primary, "#000000", 0.12) + " 100%)"
      ];
      const i = Math.abs(Number(o.i) || 0) % grads.length;
      return { background: grads[i], borderRadius: Math.round(t.radius * 1.2 + 4) + "px", overflow: "hidden", boxShadow: "0 14px 30px " + rgba(mix(t.primary, "#000000", 0.3), 0.22) };
    }
    case "tileArt":
      return { fontSize: (o.fs || 46) + "px", lineHeight: 1, color: "rgba(255,255,255,.9)", fontWeight: "800", fontFamily: HF, overflow: "hidden", whiteSpace: "nowrap", opacity: 0.9 };
    case "tileTitle":
      return { fontSize: (o.fs || 17) + "px", lineHeight: 1.3, color: "#ffffff", fontWeight: "800", margin: "0", fontFamily: HF, overflow: "hidden" };
    case "tileTag":
      return { fontSize: "11.5px", lineHeight: 1.5, color: "rgba(255,255,255,.84)", fontWeight: "600", letterSpacing: "0.3px", overflow: "hidden", whiteSpace: "nowrap" };
    case "kpiCard":
      return { background: o.plain ? t.bg : t.surface, border: "1px solid " + t.border, borderRadius: R + "px", overflow: "hidden" };
    case "kpiValue":
      return { fontSize: (o.fs || 34) + "px", fontWeight: "800", letterSpacing: "-0.03em", lineHeight: 1.1, color: t.text, fontFamily: HF, overflow: "hidden", whiteSpace: "nowrap" };
    case "kpiLabel":
      return { fontSize: "13px", color: t.muted, lineHeight: "20px", overflow: "hidden", whiteSpace: "nowrap" };
    case "kpiDelta":
      return { fontSize: "12px", fontWeight: "700", color: o.up ? "#16a34a" : "#dc2626", lineHeight: "20px", whiteSpace: "nowrap", overflow: "hidden" };
    case "menuGroup":
      return { fontSize: (o.fs || 13) + "px", fontWeight: "700", letterSpacing: "2.4px", textTransform: "uppercase", color: t.primary, lineHeight: "20px", whiteSpace: "nowrap", overflow: "hidden" };
    case "menuRow":
      return { background: "transparent", borderBottom: "1px dashed " + t.border, overflow: "hidden" };
    case "menuName":
      return { fontSize: (o.fs || 17) + "px", fontWeight: "700", color: t.text, lineHeight: "26px", overflow: "hidden", whiteSpace: "nowrap", fontFamily: HF };
    case "menuDesc":
      return { fontSize: "13px", color: t.muted, lineHeight: "20px", overflow: "hidden", whiteSpace: "nowrap" };
    case "menuPrice":
      return { fontSize: (o.fs || 18) + "px", fontWeight: "800", color: t.text, lineHeight: "26px", textAlign: "right", overflow: "hidden", whiteSpace: "nowrap", fontFamily: HF };
    case "stepLine":
      return { background: o.tone === "primary" ? rgba(t.primary, 0.35) : t.border, border: "none", padding: "0" };
    case "stepDot":
      return { background: t.primary, color: t.onPrimary, borderRadius: "999px", textAlign: "center", fontSize: "14px", fontWeight: "800", lineHeight: (o.box || 40) + "px", fontFamily: HF, overflow: "hidden" };
    case "quoteMark":
      return { fontSize: (o.fs || 120) + "px", lineHeight: 0.8, color: o.tone === "inverse" ? t.accent : t.accent, fontWeight: "900", fontFamily: "Georgia, 'Times New Roman', serif", overflow: "hidden" };
    case "quoteBig": {
      const c = toneColors(t, o.tone || "fg");
      return { fontSize: (o.fs || 30) + "px", lineHeight: 1.45, fontWeight: "700", color: c.main, margin: "0", fontFamily: HF, overflow: "hidden", letterSpacing: "-0.01em" };
    }
    case "swatch":
      return { background: o.color || t.primary, borderRadius: Math.round(t.radius * 0.8 + 2) + "px", border: "1px solid " + rgba(t.text, 0.08), overflow: "hidden" };
    case "swatchText":
      return { fontSize: "11px", lineHeight: 1.5, color: t.muted, fontFamily: "'Cascadia Code', Consolas, 'Courier New', monospace", overflow: "hidden", whiteSpace: "nowrap" };
    case "marker":
      return { background: t.accent, borderRadius: "2px", overflow: "hidden" };
    default:
      return {};
  }
}

module.exports = {
  DEFAULT_THEME, THEME_PRESETS, FONTS, FONT_LABELS, DECO_VALUES,
  normalizeTheme, toneColors, S, mix, rgba, luminance, hexToRgb, rgbToHex, isColor, readableOn
};

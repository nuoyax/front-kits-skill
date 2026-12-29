/* Front Kits Low-Code Studio - live canvas layout engine (shared by HTTP server & MCP) */
"use strict";

const CONTAINER_TAGS = new Set(["div", "section", "article", "header", "footer", "nav", "aside",
  "main", "details", "summary", "dialog", "figure", "figcaption", "hgroup", "address", "form",
  "fieldset", "ul", "ol", "li", "dl", "table", "thead", "tbody", "tfoot", "tr", "td", "th",
  "blockquote", "pre", "picture", "label", "span", "a", "button", "strong", "em", "b", "i",
  "small", "mark", "code", "custom-element"]);

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr"]);

// Sensible default box sizes per tag (mirrors public/elements.js)
const TAG_SIZES = {
  div: [400, 160], section: [900, 280], article: [360, 180], header: [1136, 64], footer: [1136, 72],
  nav: [1136, 56], aside: [280, 320], main: [1136, 520], details: [360, 72], summary: [320, 32],
  dialog: [420, 220], figure: [300, 240], figcaption: [280, 32], form: [420, 280], fieldset: [380, 180],
  h1: [720, 64], h2: [560, 48], h3: [440, 36], h4: [400, 30], h5: [360, 28], h6: [320, 26],
  p: [560, 32], span: [160, 28], strong: [160, 28], em: [160, 28], blockquote: [480, 72],
  pre: [480, 100], code: [200, 28], kbd: [90, 28], hr: [600, 4], br: [24, 20],
  a: [120, 28], button: [132, 44], input: [280, 42], textarea: [360, 110], select: [220, 42],
  label: [120, 26], option: [120, 28], progress: [200, 16], meter: [200, 16], output: [120, 28],
  ul: [360, 120], ol: [360, 120], li: [360, 32], dl: [360, 80], dt: [200, 28], dd: [300, 30],
  table: [560, 200], thead: [560, 40], tbody: [560, 140], tr: [560, 40], th: [120, 40], td: [120, 40],
  img: [320, 200], picture: [320, 200], video: [480, 270], audio: [320, 54], iframe: [480, 280],
  canvas: [320, 180], svg: [160, 160], figure_img: [300, 200], embed: [320, 200], object: [320, 200],
  map: [320, 200]
};

// Default visual styles so LLM-drawn elements look right without extra prompting
const TAG_STYLES = {
  h1: { fontSize: "36px", fontWeight: "800", color: "#0f172a", margin: "0" },
  h2: { fontSize: "26px", fontWeight: "700", color: "#0f172a", margin: "0" },
  h3: { fontSize: "20px", fontWeight: "700", color: "#0f172a", margin: "0" },
  h4: { fontSize: "17px", fontWeight: "700", color: "#0f172a", margin: "0" },
  h5: { fontSize: "15px", fontWeight: "700", color: "#0f172a", margin: "0" },
  h6: { fontSize: "13px", fontWeight: "700", color: "#0f172a", margin: "0" },
  p: { fontSize: "15px", color: "#334155", lineHeight: "1.7", margin: "0" },
  span: { fontSize: "14px", color: "#334155" },
  strong: { fontSize: "14px", color: "#0f172a" },
  em: { fontSize: "14px", color: "#334155" },
  small: { fontSize: "12px", color: "#64748b" },
  blockquote: { fontSize: "15px", color: "#334155", borderLeft: "3px solid #cbd5e1", paddingLeft: "12px", margin: "0" },
  pre: { background: "#0f172a", color: "#e2e8f0", borderRadius: "8px", padding: "14px", fontSize: "13px", margin: "0", overflow: "auto" },
  code: { fontSize: "13px", color: "#0f172a" },
  a: { fontSize: "14px", color: "#2563eb", textDecoration: "none" },
  button: { background: "#2563eb", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "14px", cursor: "pointer", fontWeight: "600" },
  input: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "0 12px", fontSize: "14px", background: "#ffffff" },
  textarea: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 12px", fontSize: "14px", background: "#ffffff" },
  select: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "0 10px", fontSize: "14px", background: "#ffffff" },
  label: { fontSize: "13px", color: "#334155", lineHeight: "26px" },
  img: { objectFit: "cover", borderRadius: "8px" },
  video: { background: "#0f172a", borderRadius: "8px" },
  hr: { border: "none", borderTop: "1px solid #cbd5e1" },
  header: { background: "#0f172a", color: "#ffffff", borderRadius: "8px", padding: "0 24px" },
  footer: { background: "#0f172a", color: "#94a3b8", borderRadius: "8px", textAlign: "center" },
  nav: { background: "#f8fafc", borderRadius: "8px", padding: "0 16px" },
  article: { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" },
  section: { background: "#f8fafc", borderRadius: "10px", padding: "16px" },
  aside: { background: "#f8fafc", borderRadius: "10px", padding: "14px" },
  form: { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" }
};

const PLACEHOLDER_IMG = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200'><rect width='320' height='200' fill='#e2e8f0'/><text x='160' y='105' text-anchor='middle' fill='#64748b' font-size='16' font-family='sans-serif'>图片占位</text></svg>");

function num(v, fb) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function hOf(n) {
  return n.h == null ? 40 : Number(n.h) || 40;
}

function tagSize(tag) {
  const s = TAG_SIZES[tag] || [320, 48];
  return { w: s[0], h: s[1] };
}

function cleanTag(tag) {
  const t = String(tag || "div").toLowerCase().replace(/[^a-z0-9-]/g, "");
  return /^[a-z]/.test(t) ? t : "div";
}

function cleanStyle(style) {
  const out = {};
  Object.entries(style || {}).forEach(([k, v]) => {
    if (v == null || v === "") return;
    const key = String(k).replace(/-([a-z])/g, (m, c) => c.toUpperCase());
    out[key] = String(v);
  });
  return out;
}

// Build a normalized Page Schema node from loose LLM input
function createNode(input) {
  const src = input || {};
  const tag = cleanTag(src.tag);
  const size = tagSize(tag);
  const style = Object.assign({}, TAG_STYLES[tag] || {}, cleanStyle(src.style));
  const attrs = Object.assign({}, src.attrs || {});
  if (tag === "img" && !attrs.src) attrs.src = PLACEHOLDER_IMG;
  if (tag === "input" && !attrs.type) attrs.type = "text";
  if (tag === "button" && !attrs.type) attrs.type = "button";
  return {
    id: src.id || "",
    tag: tag,
    label: src.label || tag,
    text: src.text == null ? "" : String(src.text),
    html: src.html == null ? "" : String(src.html),
    i18nKey: src.i18nKey || "",
    attrs: attrs,
    style: style,
    x: src.x == null ? null : Math.round(num(src.x, 0)),
    y: src.y == null ? null : Math.round(num(src.y, 0)),
    w: src.w == null ? size.w : Math.max(8, Math.round(num(src.w, size.w))),
    h: src.h === null || src.h === "auto" ? null : (src.h == null ? size.h : Math.max(2, Math.round(num(src.h, size.h)))),
    children: []
  };
}

function walk(list, fn) {
  (list || []).forEach((n) => { fn(n); walk(n.children, fn); });
}

function findNode(list, id) {
  for (let i = 0; i < (list || []).length; i++) {
    const n = list[i];
    if (n.id === id) return { node: n, siblings: list, index: i, parent: null };
    const hit = findNode(n.children || [], id);
    if (hit) {
      if (!hit.parent) hit.parent = n;
      return hit;
    }
  }
  return null;
}

function siblingsOf(doc, parentId) {
  if (!parentId) return { list: doc.nodes, parent: null };
  const hit = findNode(doc.nodes, parentId);
  if (!hit) return null;
  hit.node.children = hit.node.children || [];
  return { list: hit.node.children, parent: hit.node };
}

// root -> ... -> parentId chain (containers only)
function ancestorChain(doc, parentId) {
  const chain = [];
  (function walkChain(list, acc) {
    for (const n of list || []) {
      if (n.id === parentId) { chain.push.apply(chain, acc.concat([n])); return true; }
      if (n.children && n.children.length) {
        if (walkChain(n.children, acc.concat([n]))) return true;
      }
    }
    return false;
  })(doc.nodes, []);
  return chain;
}

// Grow every container in the ancestor chain so children never overflow it
function fitAncestors(doc, parentId) {
  const chain = ancestorChain(doc, parentId);
  for (let i = chain.length - 1; i >= 0; i--) {
    const c = chain[i];
    let bottom = 0;
    (c.children || []).forEach((ch) => {
      // purely decorative shapes (bleeding circles, grid lines…) are clipped by the section and never resize it
      if (ch.attrs && ch.attrs["data-deco"]) return;
      bottom = Math.max(bottom, ch.y + hOf(ch));
    });
    if (!bottom) continue;
    const need = bottom + 16;
    if (c.h == null || need > c.h) c.h = Math.round(need);
  }
}

// Flow placement: stack below the last sibling, align to container padding.
// Explicit x/y (or w/h) are respected; only missing values are inferred.
function autoPlace(doc, parentId, node) {
  const sib = siblingsOf(doc, parentId);
  if (!sib) throw new Error("未找到父容器: " + parentId);
  const { list, parent } = sib;
  const pad = parent ? 16 : 32;
  const gap = 16;
  const boxW = parent ? parent.w : doc.canvas.width;
  const innerW = Math.max(80, boxW - pad * 2);
  if (!node.w) node.w = Math.min(tagSize(node.tag).w, innerW);
  if (node.w > innerW) node.w = innerW;
  if (node.x == null) node.x = pad;
  if (node.y == null) {
    let bottom = pad;
    list.forEach((s) => { bottom = Math.max(bottom, s.y + hOf(s) + gap); });
    node.y = bottom;
  }
  node.x = Math.round(node.x);
  node.y = Math.round(node.y);
  list.push(node);
  fitAncestors(doc, parentId);
  return node;
}

function insertNode(doc, parentId, node) {
  const sib = siblingsOf(doc, parentId);
  if (!sib) throw new Error("未找到父容器: " + parentId);
  sib.list.push(node);
  fitAncestors(doc, parentId);
  return node;
}

function removeNode(doc, id) {
  const hit = findNode(doc.nodes, id);
  if (!hit) return null;
  const removed = hit.siblings.splice(hit.index, 1)[0];
  if (hit.parent) fitAncestors(doc, hit.parent.id);
  return removed;
}

// Re-flow children of a container (or the canvas root when parentId is empty).
// mode: column | row | grid ; returns changed nodes (with final relative geometry)
function layoutChildren(doc, parentId, opts) {
  const sib = siblingsOf(doc, parentId);
  if (!sib) throw new Error("未找到父容器: " + parentId);
  const { list, parent } = sib;
  if (!list.length) return [];
  const o = opts || {};
  const mode = ["column", "row", "grid"].includes(o.mode) ? o.mode : "column";
  const gap = Math.max(0, num(o.gap, 16));
  const pad = Math.max(0, num(o.padding, parent ? 16 : 32));
  const boxW = parent ? parent.w : doc.canvas.width;
  const innerW = Math.max(40, boxW - pad * 2);
  const align = o.align || "left";
  let totalH = 0;

  if (mode === "row") {
    const maxH = Math.max.apply(null, list.map(hOf));
    let x = pad;
    list.forEach((n) => {
      n.x = Math.round(x);
      n.y = Math.round(pad + (align === "center" ? (maxH - hOf(n)) / 2 : align === "right" ? maxH - hOf(n) : 0));
      x += n.w + gap;
    });
    totalH = pad * 2 + maxH;
  } else if (mode === "grid") {
    const cols = Math.max(1, Math.min(list.length, Math.round(num(o.columns, 3))));
    const cellW = Math.floor((innerW - gap * (cols - 1)) / cols);
    let rowY = pad, rowH = 0;
    list.forEach((n, i) => {
      const col = i % cols;
      if (col === 0 && i > 0) { rowY += rowH + gap; rowH = 0; }
      n.w = Math.max(24, cellW);
      n.x = Math.round(pad + col * (cellW + gap));
      n.y = Math.round(rowY);
      rowH = Math.max(rowH, hOf(n));
    });
    totalH = rowY + rowH + pad;
  } else {
    let y = pad;
    list.forEach((n) => {
      if (n.w > innerW) n.w = innerW;
      n.x = Math.round(align === "center" ? pad + (innerW - n.w) / 2 : align === "right" ? pad + innerW - n.w : pad);
      n.y = Math.round(y);
      y += hOf(n) + gap;
    });
    totalH = y - gap + pad;
  }

  if (parent && o.fit !== false) {
    parent.h = Math.round(Math.max(totalH, 40));
    if (mode === "row" && o.fitWidth) {
      const last = list[list.length - 1];
      parent.w = Math.round(Math.min(doc.canvas.width - 64, Math.max(innerW + pad * 2, last.x + last.w + pad)));
    }
  }
  return list;
}

// Convert a node's relative coordinates to absolute canvas coordinates
function absPos(doc, id) {
  let out = null;
  (function walkAbs(list, ox, oy) {
    for (const n of list || []) {
      if (n.id === id) { out = { x: ox + n.x, y: oy + n.y, w: n.w, h: hOf(n) }; return true; }
      if (n.children && n.children.length && walkAbs(n.children, ox + n.x, oy + n.y)) return true;
    }
    return false;
  })(doc.nodes, 0, 0);
  return out;
}

module.exports = {
  CONTAINER_TAGS, VOID_TAGS, TAG_SIZES, PLACEHOLDER_IMG,
  createNode, cleanStyle, tagSize, hOf, findNode, siblingsOf, ancestorChain, fitAncestors,
  autoPlace, insertNode, removeNode, layoutChildren, absPos
};

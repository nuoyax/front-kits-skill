/* Front Kits Low-Code Studio - zero-dependency Node HTTP server
 * Serves the visual editor, the live canvas API (SSE) and exposes the MCP endpoint.
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const L = require("./layout");
const mcp = require("./mcp-core");
const LLM = require("./llm");
const uiGen = require("./ui-gen");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const PROJECTS_DIR = path.join(ROOT, "data", "projects");
const RUNTIME_DIR = path.join(ROOT, ".runtime");
const SKILL_ASSETS = path.resolve(ROOT, "..", "assets", "templates");
const GENERATOR = path.resolve(ROOT, "..", "scripts", "generate.py");

const argPort = process.argv.indexOf("--port");
const PORT = Number((argPort >= 0 && process.argv[argPort + 1]) || process.env.PORT || 4310);
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BODY = 5 * 1024 * 1024;

fs.mkdirSync(PROJECTS_DIR, { recursive: true });
fs.mkdirSync(RUNTIME_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function send(res, code, body, type) {
  const data = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, { "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(data);
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error("请求体过大")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { throw httpError(400, "请求体不是合法 JSON"); }
}

function safeName(name) {
  const decoded = decodeURIComponent(name || "");
  if (!decoded || /[\\/:*?"<>|]/.test(decoded) || decoded.includes("..")) return null;
  return decoded.replace(/\.json$/i, "");
}

function relFiles(dir, prefix) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = (prefix || "") + ent.name;
    if (ent.isDirectory()) out.push(...relFiles(path.join(dir, ent.name), rel + "/"));
    else out.push(rel);
  }
  return out.sort();
}

function findPython() {
  if (process.env.PYTHON && fs.existsSync(process.env.PYTHON)) return process.env.PYTHON;
  const home = process.env.USERPROFILE || process.env.HOME || "";
  const versionsDir = path.join(home, ".workbuddy", "binaries", "python", "versions");
  if (fs.existsSync(versionsDir)) {
    const dirs = fs.readdirSync(versionsDir).sort().reverse();
    for (const d of dirs) {
      const exe = path.join(versionsDir, d, process.platform === "win32" ? "python.exe" : path.join("bin", "python3"));
      if (fs.existsSync(exe)) return exe;
    }
  }
  return process.platform === "win32" ? "py" : "python3";
}

/* Keep one Python worker warm so exports stay fast and reliable (falls back to a one-off spawn). */
const EXPORT_WORKER = path.resolve(ROOT, "..", "scripts", "export_worker.py");
let exportWorker = null;

function pythonEnv() {
  const pyTmp = path.join(RUNTIME_DIR, "tmp");
  fs.mkdirSync(pyTmp, { recursive: true });
  return Object.assign({}, process.env, {
    PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8", TEMP: pyTmp, TMP: pyTmp, TMPDIR: pyTmp
  });
}

function startExportWorker() {
  if (exportWorker && !exportWorker.killed && exportWorker.exitCode === null) return exportWorker;
  if (!fs.existsSync(EXPORT_WORKER)) return null;
  try {
    const w = spawn(findPython(), [EXPORT_WORKER], {
      cwd: path.resolve(ROOT, ".."),
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: pythonEnv()
    });
    w._buf = "";
    w._pending = [];
    w.stdout.on("data", (chunk) => {
      w._buf += chunk.toString();
      let idx;
      while ((idx = w._buf.indexOf("\n")) >= 0) {
        const line = w._buf.slice(0, idx).trim();
        w._buf = w._buf.slice(idx + 1);
        const job = w._pending.shift();
        if (!line || !job) continue;
        try { job.resolve(JSON.parse(line)); } catch (e) { job.reject(e); }
      }
    });
    w.stderr.on("data", () => {});
    w.on("error", () => { if (exportWorker === w) exportWorker = null; });
    w.on("close", () => {
      if (exportWorker === w) exportWorker = null;
      while (w._pending.length) w._pending.shift().reject(new Error("导出进程已退出"));
    });
    exportWorker = w;
  } catch (e) {
    exportWorker = null;
  }
  return exportWorker;
}

function runExportWorker(genArgs) {
  return new Promise((resolve, reject) => {
    const w = startExportWorker();
    if (!w || !w.stdin || w.killed) return reject(new Error("worker unavailable"));
    w._pending.push({ resolve: resolve, reject: reject });
    try {
      w.stdin.write(JSON.stringify({ args: genArgs.slice(1) }) + "\n");
    } catch (e) {
      w._pending.pop();
      reject(e);
    }
  });
}

function spawnExport(genArgs) {
  return new Promise((resolve, reject) => {
    const py = spawn(findPython(), genArgs, {
      cwd: path.resolve(ROOT, ".."),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: pythonEnv()
    });
    let out = "", err = "";
    py.stdout.on("data", (d) => { out += d.toString(); });
    py.stderr.on("data", (d) => { err += d.toString(); });
    py.on("error", (e) => reject(new Error("无法启动 Python: " + e.message)));
    py.on("close", (code, signal) => {
      if (code === 0) return resolve({ code: 0, stdout: out, stderr: err });
      console.error("[export] python failed code=" + code + " signal=" + signal + " args=" + JSON.stringify(genArgs) +
        " stderr=" + JSON.stringify(err.slice(0, 1200)) + " stdout=" + JSON.stringify(out.slice(0, 600)));
      resolve({ code: code, stdout: out, stderr: err });
    });
  });
}

function loadTemplates() {
  let catalogPath = path.join(SKILL_ASSETS, "catalog.json");
  let dir = SKILL_ASSETS;
  if (!fs.existsSync(catalogPath)) {
    // standalone fallback: bundled templates.json
    const bundle = path.join(PUBLIC_DIR, "templates.json");
    if (!fs.existsSync(bundle)) return { catalog: [], templates: {} };
    const data = JSON.parse(fs.readFileSync(bundle, "utf-8"));
    return { catalog: data.catalog || [], templates: data.templates || {} };
  }
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf-8")).templates || [];
  const templates = {};
  catalog.forEach((t) => {
    const file = path.join(dir, t.file);
    if (fs.existsSync(file)) templates[t.key] = JSON.parse(fs.readFileSync(file, "utf-8"));
  });
  return { catalog, templates };
}

/* ================= live canvas session (LLM via MCP draws here in real time) ================= */

const live = {
  active: false,
  seq: 0,
  idSeq: 0,
  stagger: 0,
  // Stitch-style generation state: design tokens, compiled sections (for refine) and node→role map (for re-theme)
  ai: { seq: 0, theme: null, sections: [], roles: {} },
  doc: {
    schemaVersion: 1, key: "ai-live", name: "AI 实时画布",
    canvas: { width: 1200, height: 900, background: "#ffffff" }, i18n: {}, nodes: []
  }
};

function emptyAi() { return { seq: 0, theme: null, sections: [], roles: {} }; }
const sseClients = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LIVE_SNAPSHOT = path.join(RUNTIME_DIR, "live-canvas.json");
const HISTORY_FILE = path.join(ROOT, "data", "history.json");

function maxNodeSeq(nodes) {
  let max = 0;
  (nodes || []).forEach((n) => {
    const m = /^n(\d+)$/.exec(String(n.id || ""));
    if (m) max = Math.max(max, Number(m[1]));
    max = Math.max(max, maxNodeSeq(n.children));
  });
  return max;
}

function persistLive() {
  try {
    fs.writeFileSync(LIVE_SNAPSHOT, JSON.stringify({
      doc: live.doc, active: live.active, savedAt: new Date().toISOString()
    }), "utf-8");
  } catch (e) { /* best effort */ }
}

function readHistory() {
  try {
    const data = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf-8"));
    return Array.isArray(data) ? data : [];
  } catch (e) { return []; }
}

function appendHistory(entry) {
  const list = readHistory();
  list.unshift(Object.assign({ at: new Date().toISOString() }, entry));
  try { fs.writeFileSync(HISTORY_FILE, JSON.stringify(list.slice(0, 20), null, 2), "utf-8"); } catch (e) { /* best effort */ }
}

try {
  if (fs.existsSync(LIVE_SNAPSHOT)) {
    const snap = JSON.parse(fs.readFileSync(LIVE_SNAPSHOT, "utf-8"));
    if (snap.doc && Array.isArray(snap.doc.nodes) && snap.doc.nodes.length) {
      live.doc = snap.doc;
      live.active = false;
      live.idSeq = maxNodeSeq(snap.doc.nodes);
    }
  }
} catch (e) { /* ignore a corrupt snapshot */ }

function countNodes(nodes) {
  let c = 0;
  (nodes || []).forEach((n) => { c += 1 + countNodes(n.children); });
  return c;
}

function broadcast(event, data) {
  live.seq += 1;
  const payload = "event: " + event + "\ndata: " + JSON.stringify(Object.assign({ seq: live.seq }, data || {})) + "\n\n";
  for (const res of sseClients) {
    try { res.write(payload); } catch (e) { sseClients.delete(res); }
  }
  persistLive();
}

function liveReset(opts) {
  const o = opts || {};
  live.doc = {
    schemaVersion: 1, key: "ai-live",
    name: o.name ? String(o.name) : "AI 实时画布",
    platform: o.platform ? String(o.platform).toLowerCase() : "html",
    canvas: {
      width: Math.max(320, Math.min(4000, Math.round(Number(o.width) || 1200))),
      height: Math.max(240, Math.min(6000, Math.round(Number(o.height) || 900))),
      background: o.background || "#ffffff"
    },
    i18n: {},
    nodes: []
  };
  live.idSeq = 0;
  live.active = true;
  live.stagger = Math.max(0, Math.min(2000, Math.round(Number(o.stagger) || 0)));
  live.ai = emptyAi();
  broadcast("reset", { doc: live.doc, stagger: live.stagger });
  return live.doc;
}

function nextId() {
  live.idSeq += 1;
  return "n" + live.idSeq;
}

function liveAddNode(input) {
  const src = Object.assign({}, input || {});
  delete src.parentId;
  const node = L.createNode(src);
  node.id = nextId();
  const parentId = (input && input.parentId) || null;
  if (node.x == null || node.y == null) L.autoPlace(live.doc, parentId, node);
  else L.insertNode(live.doc, parentId, node);
  live.active = true;
  broadcast("add", { node: node, parentId: parentId });
  return { node: node, parentId: parentId };
}

async function liveAddNodes(body) {
  const list = Array.isArray(body.nodes) ? body.nodes : [];
  if (!list.length) throw httpError(400, "nodes 不能为空");
  const stagger = Math.max(0, Math.min(2000, body.stagger == null ? (live.stagger || 110) : Number(body.stagger) || 0));
  const added = [];
  for (let i = 0; i < list.length; i++) {
    const input = Object.assign({}, list[i]);
    if (body.parentId && !input.parentId) input.parentId = body.parentId;
    added.push(liveAddNode(input).node);
    if (i < list.length - 1 && stagger) await sleep(stagger);
  }
  return { nodes: added };
}

function applyNodePatch(node, patch) {
  const p = patch || {};
  if (p.tag !== undefined) node.tag = L.createNode({ tag: p.tag }).tag;
  if (p.label !== undefined) node.label = String(p.label);
  if (p.text !== undefined) node.text = String(p.text == null ? "" : p.text);
  if (p.html !== undefined) node.html = String(p.html == null ? "" : p.html);
  if (p.i18nKey !== undefined) node.i18nKey = String(p.i18nKey);
  if (p.x !== undefined && Number.isFinite(Number(p.x))) node.x = Math.round(Number(p.x));
  if (p.y !== undefined && Number.isFinite(Number(p.y))) node.y = Math.round(Number(p.y));
  if (p.w !== undefined && Number.isFinite(Number(p.w))) node.w = Math.max(8, Math.round(Number(p.w)));
  if (p.h !== undefined) {
    if (p.h === null || p.h === "auto") node.h = null;
    else if (Number.isFinite(Number(p.h))) node.h = Math.max(2, Math.round(Number(p.h)));
  }
  if (p.style && typeof p.style === "object") {
    node.style = Object.assign({}, node.style || {}, L.cleanStyle(p.style));
  }
  if (p.attrs && typeof p.attrs === "object") {
    node.attrs = Object.assign({}, node.attrs || {}, p.attrs);
  }
  return node;
}

function liveUpdateNode(body) {
  const hit = L.findNode(live.doc.nodes, body.id);
  if (!hit) throw httpError(404, "未找到节点: " + body.id);
  applyNodePatch(hit.node, body.patch);
  L.fitAncestors(live.doc, hit.parent ? hit.parent.id : null);
  live.active = true;
  broadcast("update", { node: hit.node });
  return { node: hit.node };
}

function liveRemoveNode(body) {
  const removed = L.removeNode(live.doc, body.id);
  if (!removed) throw httpError(404, "未找到节点: " + body.id);
  broadcast("remove", { id: body.id });
  return { ok: true, id: body.id };
}

function liveLayout(body) {
  const o = body || {};
  const parentId = o.parentId || null;
  if (parentId && !L.findNode(live.doc.nodes, parentId)) throw httpError(404, "未找到父容器: " + parentId);
  const mode = ["column", "row", "grid"].includes(o.mode) ? o.mode : "column";
  const changed = L.layoutChildren(live.doc, parentId, {
    mode: mode, gap: o.gap, padding: o.padding, columns: o.columns, align: o.align, fitWidth: o.fitWidth
  });
  const changes = changed.map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h }));
  let parent = null;
  if (parentId) {
    const p = L.findNode(live.doc.nodes, parentId).node;
    parent = { id: p.id, w: p.w, h: p.h };
  }
  const payload = { parentId: parentId, mode: mode, changes: changes, parent: parent };
  broadcast("layout", payload);
  return { ok: true, parentId: parentId, mode: mode, changes: changes, parent: parent };
}

function liveSelect(body) {
  const hit = L.findNode(live.doc.nodes, body.id);
  if (!hit) throw httpError(404, "未找到节点: " + body.id);
  broadcast("select", { id: body.id });
  return { ok: true, id: body.id };
}

function liveCommit(body) {
  const label = (body && body.label) || "AI 实时绘制";
  live.active = false;
  const elements = countNodes(live.doc.nodes);
  appendHistory({ label: label, elements: elements, name: live.doc.name, canvas: live.doc.canvas });
  broadcast("commit", { label: label, elements: elements });
  return { ok: true, label: label, elements: elements };
}

function liveSetI18n(body) {
  const b = body || {};
  const locale = String(b.locale || "").trim();
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(locale)) throw httpError(400, "无效的 locale，例如 zh-CN / en-US");
  const entries = (b.entries && typeof b.entries === "object" && !Array.isArray(b.entries)) ? b.entries : {};
  live.doc.i18n = live.doc.i18n || {};
  const merged = Object.assign({}, live.doc.i18n[locale] || {});
  Object.keys(entries).forEach((k) => { merged[String(k)] = String(entries[k] == null ? "" : entries[k]); });
  live.doc.i18n[locale] = merged;
  broadcast("i18n", { locale: locale, entries: entries });
  return { ok: true, locale: locale, count: Object.keys(entries).length, total: Object.keys(merged).length, locales: Object.keys(live.doc.i18n) };
}

function reidNodes(nodes) {
  (nodes || []).forEach((n) => {
    n.id = "t" + Math.random().toString(36).slice(2, 8);
    if (n.children) reidNodes(n.children);
  });
}

function liveLoadTemplate(body) {
  const key = String((body && body.key) || "");
  const { templates } = loadTemplates();
  const tpl = templates[key];
  if (!tpl) throw httpError(404, "未找到模板: " + key + "（可用 canvas_list_templates 查看）");
  const doc = JSON.parse(JSON.stringify(tpl));
  reidNodes(doc.nodes);
  doc.canvas = Object.assign({ width: 1200, height: 900, background: "#ffffff" }, doc.canvas || {});
  live.doc = doc;
  live.idSeq = 0;
  live.active = true;
  live.stagger = 0;
  live.ai = emptyAi();
  broadcast("reset", { doc: live.doc });
  return { ok: true, doc: live.doc, elementCount: countNodes(doc.nodes) };
}

function liveLoadProject(body) {
  const name = safeName(String((body && body.name) || ""));
  if (!name) throw httpError(400, "无效的项目名（可用 canvas_list_projects 查看）");
  const file = path.join(PROJECTS_DIR, name + ".json");
  if (!fs.existsSync(file)) throw httpError(404, "项目不存在: " + name);
  const raw = JSON.parse(fs.readFileSync(file, "utf-8"));
  const doc = JSON.parse(JSON.stringify(raw.document || raw.doc || raw));
  if (!Array.isArray(doc.nodes)) throw httpError(400, "项目文件缺少 nodes 数组");
  reidNodes(doc.nodes);
  doc.canvas = Object.assign({ width: 1200, height: 900, background: "#ffffff" }, doc.canvas || {});
  doc.i18n = doc.i18n || {};
  live.doc = doc;
  live.idSeq = 0;
  live.active = true;
  live.stagger = 0;
  live.ai = emptyAi();
  broadcast("reset", { doc: live.doc });
  return { ok: true, name: name, doc: live.doc, elementCount: countNodes(doc.nodes) };
}

/* ---- helpers used by the Stitch-style generator (ui-gen.js) ---- */

function liveSetCanvas(patch) {
  const p = patch || {};
  const c = live.doc.canvas;
  if (p.width !== undefined && Number.isFinite(Number(p.width))) c.width = Math.max(320, Math.min(4000, Math.round(Number(p.width))));
  if (p.height !== undefined && Number.isFinite(Number(p.height))) c.height = Math.max(240, Math.min(20000, Math.round(Number(p.height))));
  if (typeof p.background === "string" && p.background) c.background = p.background;
  broadcast("canvas", { canvas: c });
  return c;
}

function liveRename(name) {
  const nm = String(name || "").trim().slice(0, 60);
  if (!nm) return live.doc.name;
  live.doc.name = nm;
  broadcast("rename", { name: nm });
  return nm;
}

// Re-order top-level nodes (DOM / export order) after in-place section edits
function liveReorder(ids) {
  const want = Array.isArray(ids) ? ids : [];
  const map = new Map();
  live.doc.nodes.forEach((n) => map.set(n.id, n));
  const next = [];
  want.forEach((id) => { if (map.has(id)) { next.push(map.get(id)); map.delete(id); } });
  live.doc.nodes.forEach((n) => { if (map.has(n.id)) { next.push(n); map.delete(n.id); } });
  live.doc.nodes = next;
  broadcast("reorder", { ids: next.map((n) => n.id) });
  return next.map((n) => n.id);
}

uiGen.attach({
  broadcast: broadcast,
  reset: (opts) => liveReset(opts),
  aiState: () => live.ai,
  addNode: (input) => liveAddNode(input),
  updateNode: (id, patch) => liveUpdateNode({ id: id, patch: patch }),
  removeNode: (id) => liveRemoveNode({ id: id }),
  commit: (label) => liveCommit({ label: label }),
  setCanvas: (patch) => liveSetCanvas(patch),
  rename: (name) => liveRename(name),
  reorder: (ids) => liveReorder(ids),
  getDoc: () => live.doc,
  getNode: (id) => {
    const hit = L.findNode(live.doc.nodes, id);
    return hit ? hit.node : null;
  }
});

/* scripted demo: proves the whole pipeline (SSE -> per-element draw fx -> undo) without an LLM */
let demoBusy = false;
async function runDemo() {
  if (demoBusy) return;
  demoBusy = true;
  try {
    liveReset({ name: "AI 实时绘制演示" });
    await sleep(320);
    liveAddNode({
      tag: "header", label: "顶部栏", text: "Front Kits", x: 32, y: 32, w: 1136, h: 60,
      style: { background: "#0f172a", color: "#ffffff", borderRadius: "10px", padding: "0 24px", fontSize: "18px", fontWeight: "700", display: "flex", alignItems: "center" }
    });
    await sleep(180);
    liveAddNode({
      tag: "h1", label: "主标题", text: "把想法说出来，画布逐笔成真", w: 760,
      style: { fontSize: "44px", lineHeight: "1.25" }
    });
    await sleep(180);
    liveAddNode({
      tag: "p", label: "副标题", w: 640, h: 30,
      text: "LLM 通过 MCP 工具逐个调用画布，每个元素落笔的瞬间都看得见。",
      style: { fontSize: "16px", color: "#475569" }
    });
    await sleep(180);
    const hero = liveAddNode({
      tag: "div", label: "按钮组", w: 320, h: 56,
      style: { background: "transparent", padding: "0" }
    }).node;
    await sleep(160);
    const b1 = liveAddNode({
      tag: "button", label: "主按钮", text: "开始体验", parentId: hero.id, w: 132, h: 44
    }).node;
    liveAddNode({
      tag: "button", label: "次按钮", text: "查看文档", parentId: hero.id, w: 132, h: 44,
      style: { background: "#ffffff", color: "#0f172a", border: "1px solid #cbd5e1" }
    });
    await sleep(200);
    liveLayout({ parentId: hero.id, mode: "row", gap: 12, padding: 0 });
    await sleep(260);
    const feat = liveAddNode({
      tag: "div", label: "特性卡片组", w: 1136, h: 170,
      style: { background: "transparent", padding: "0" }
    }).node;
    await sleep(180);
    const cards = [
      ["⚡", "实时绘制", "MCP 每次调用即刻画到画布"],
      ["🧲", "实时布局", "流式排布 + 布局模式自动补间"],
      ["🧩", "继续编辑", "落笔结束即合并为一步撤销"]
    ];
    for (const c of cards) {
      liveAddNode({
        tag: "article", label: "特性卡片", parentId: feat.id, w: 360, h: 150,
        html: '<b style="font-size:16px;display:block;margin-bottom:8px">' + c[0] + " " + c[1] +
          '</b><span style="color:#64748b;font-size:13px;line-height:1.7">' + c[2] + "</span>"
      });
      await sleep(170);
    }
    liveLayout({ parentId: feat.id, mode: "row", gap: 20, padding: 0 });
    await sleep(300);
    liveAddNode({
      tag: "footer", label: "页脚", text: "© 2026 Front Kits · MCP Live Canvas", w: 1136, h: 48,
      style: { lineHeight: "48px", fontSize: "13px" }
    });
    await sleep(260);
    liveSelect({ id: b1.id });
    await sleep(420);
    liveCommit({ label: "AI 实时绘制演示" });
  } catch (err) {
    broadcast("notice", { message: "演示中断：" + (err.message || err), error: true });
  } finally {
    demoBusy = false;
  }
}

/* ================= HTTP routing ================= */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + (req.headers.host || "127.0.0.1"));
  const pathname = decodeURIComponent(url.pathname);
  try {
    if (pathname === "/api/health") {
      return send(res, 200, {
        ok: true, port: PORT, pid: process.pid, uptime: Math.round(process.uptime()), live: live.active, stagger: live.stagger, sse: sseClients.size,
        ai: { busy: uiGen.status().busy, engine: uiGen.status().engine, llm: LLM.status().configured },
        python: findPython(), lastCommit: readHistory()[0] || null
      });
    }
    if (pathname === "/api/templates" && req.method === "GET") {
      return send(res, 200, loadTemplates());
    }
    if (pathname === "/api/projects" && req.method === "GET") {
      const files = fs.readdirSync(PROJECTS_DIR).filter((f) => f.endsWith(".json")).sort();
      return send(res, 200, files.map((f) => f.replace(/\.json$/i, "")));
    }
    if (pathname.startsWith("/api/projects/")) {
      const name = safeName(pathname.slice("/api/projects/".length));
      if (!name) return send(res, 400, { error: "无效的项目名" });
      const file = path.join(PROJECTS_DIR, name + ".json");
      if (req.method === "GET") {
        if (!fs.existsSync(file)) return send(res, 404, { error: "项目不存在" });
        return send(res, 200, JSON.parse(fs.readFileSync(file, "utf-8")));
      }
      if (req.method === "PUT") {
        const raw = await readBody(req);
        const doc = JSON.parse(raw);
        fs.writeFileSync(file, JSON.stringify(doc, null, 2), "utf-8");
        return send(res, 200, { ok: true, name: name });
      }
      if (req.method === "DELETE") {
        if (fs.existsSync(file)) fs.unlinkSync(file);
        return send(res, 200, { ok: true, name: name });
      }
    }
    if (pathname === "/api/export" && req.method === "POST") {
      const body = JSON.parse(await readBody(req));
      const lang = String(body.lang || "html").replace(/[^a-z]/gi, "") || "html";
      const rawLocales = Array.isArray(body.locales) ? body.locales : String(body.locales || "").split(",");
      const locales = rawLocales.map((s) => String(s || "").trim()).filter((s) => /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(s));
      const output = path.resolve(String(body.output || path.join(ROOT, "exports", lang)));
      if (!output.startsWith(ROOT) && !output.startsWith(path.resolve(ROOT, ".."))) {
        return send(res, 400, { error: "输出路径不合法" });
      }
      const doc = (body.document && typeof body.document === "object") ? body.document : live.doc;
      const tmp = path.join(RUNTIME_DIR, "export-input.json");
      fs.writeFileSync(tmp, JSON.stringify(doc), "utf-8");
      if (!fs.existsSync(GENERATOR)) return send(res, 400, { error: "未找到代码生成器 generate.py" });
      const genArgs = [GENERATOR, "--from-json", tmp, "--lang", lang, "-o", output];
      if (locales.length) genArgs.push("--locales", locales.join(","));
      if (body.title) genArgs.push("--title", String(body.title));
      let result;
      try {
        result = await runExportWorker(genArgs);
      } catch (e) {
        result = null;
      }
      if (!result) result = await spawnExport(genArgs);
      if (result.code !== 0) {
        console.error("[export] generator failed code=" + result.code + " stderr=" + JSON.stringify((result.stderr || "").slice(0, 800)));
        return send(res, 500, { error: (result.stderr || result.stdout || ("生成失败 (exit " + result.code + ")")).trim() });
      }
      return send(res, 200, { ok: true, output: output, lang: lang, locales: locales, title: String(body.title || doc.name || ""), files: relFiles(output) });
    }

    /* ---------- live canvas API (consumed by MCP tools & the SSE stream) ---------- */
    if (pathname === "/api/canvas/state" && req.method === "GET") {
      return send(res, 200, { ok: true, active: live.active, seq: live.seq, clients: sseClients.size, stagger: live.stagger, doc: live.doc });
    }
    if (pathname === "/api/canvas/history" && req.method === "GET") {
      return send(res, 200, { ok: true, history: readHistory(), snapshot: fs.existsSync(LIVE_SNAPSHOT) ? JSON.parse(fs.readFileSync(LIVE_SNAPSHOT, "utf-8")).savedAt : null });
    }
    if (pathname === "/api/canvas/mcp-config" && req.method === "GET") {
      const origin = "http://" + HOST + ":" + PORT;
      return send(res, 200, {
        ok: true,
        stdio: {
          command: "node",
          args: [path.join(ROOT, "mcp.js"), "--port", String(PORT)],
          env: { FK_PORT: String(PORT) }
        },
        http: { url: origin + "/mcp" },
        sse: origin + "/api/canvas/stream",
        live: live.active,
        tools: mcp.TOOLS.map((t) => ({ name: t.name, description: t.description }))
      });
    }
    if (pathname === "/api/canvas/stream" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no"
      });
      res.write("retry: 1500\n\n");
      sseClients.add(res);
      res.write("event: hello\ndata: " + JSON.stringify({ seq: live.seq, active: live.active, doc: live.doc, clients: sseClients.size }) + "\n\n");
      const hb = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) { clearInterval(hb); } }, 15000);
      req.on("close", () => { clearInterval(hb); sseClients.delete(res); });
      res.on("error", () => { clearInterval(hb); sseClients.delete(res); });
      return;
    }
    if (pathname === "/api/canvas/reset" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, { ok: true, doc: liveReset(body) });
    }
    if (pathname === "/api/canvas/add-node" && req.method === "POST") {
      const body = await readJson(req);
      if (!body.tag) return send(res, 400, { error: "缺少 tag" });
      if (live.stagger) await sleep(live.stagger);
      return send(res, 200, Object.assign({ ok: true }, liveAddNode(body)));
    }
    if (pathname === "/api/canvas/add-nodes" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, Object.assign({ ok: true }, await liveAddNodes(body)));
    }
    if (pathname === "/api/canvas/update-node" && req.method === "POST") {
      const body = await readJson(req);
      if (!body.id) return send(res, 400, { error: "缺少 id" });
      return send(res, 200, Object.assign({ ok: true }, liveUpdateNode(body)));
    }
    if (pathname === "/api/canvas/remove-node" && req.method === "POST") {
      const body = await readJson(req);
      if (!body.id) return send(res, 400, { error: "缺少 id" });
      return send(res, 200, liveRemoveNode(body));
    }
    if (pathname === "/api/canvas/layout" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, liveLayout(body));
    }
    if (pathname === "/api/canvas/select" && req.method === "POST") {
      const body = await readJson(req);
      if (!body.id) return send(res, 400, { error: "缺少 id" });
      return send(res, 200, liveSelect(body));
    }
    if (pathname === "/api/canvas/commit" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, liveCommit(body));
    }
    if (pathname === "/api/canvas/i18n" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, liveSetI18n(body));
    }
    if (pathname === "/api/canvas/load-template" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, liveLoadTemplate(body));
    }
    if (pathname === "/api/canvas/load-project" && req.method === "POST") {
      const body = await readJson(req);
      return send(res, 200, liveLoadProject(body));
    }
    if (pathname === "/api/canvas/demo" && req.method === "POST") {
      if (demoBusy) return send(res, 200, { ok: true, busy: true });
      runDemo();
      return send(res, 200, { ok: true, started: true });
    }

    /* ---------- Stitch-style AI generation: prompt -> streamed design ops -> live canvas ---------- */
    if (pathname === "/api/ai/status" && req.method === "GET") {
      return send(res, 200, Object.assign({ ok: true }, uiGen.status()));
    }
    if (pathname === "/api/ai/config" && req.method === "GET") {
      return send(res, 200, { ok: true, llm: LLM.status() });
    }
    if (pathname === "/api/ai/config" && req.method === "POST") {
      const body = await readJson(req);
      const llm = LLM.save({
        baseUrl: body.baseUrl, apiKey: body.apiKey, model: body.model,
        clear: body.clear === true, clearKey: body.clearKey === true
      });
      return send(res, 200, { ok: true, llm: llm });
    }
    if (pathname === "/api/ai/generate" && req.method === "POST") {
      const body = await readJson(req);
      if (body.await) {
        const out = await uiGen.generate(body);
        return send(res, 200, out);
      }
      if (uiGen.status().busy) return send(res, 409, { error: "已有 AI 任务进行中，请稍候或先停止" });
      if (!String(body.prompt || "").trim()) return send(res, 400, { error: "请填写 prompt：描述你想生成的界面" });
      const engine = (LLM.status().configured && String(body.engine || "").toLowerCase() !== "local") ? "llm" : "local";
      uiGen.generate(body).catch((e) => console.error("[ai] generate failed: " + (e && e.message)));
      return send(res, 200, { ok: true, started: true, engine: engine });
    }
    if (pathname === "/api/ai/refine" && req.method === "POST") {
      const body = await readJson(req);
      if (body.await) {
        const out = await uiGen.refine(body);
        return send(res, 200, out);
      }
      if (uiGen.status().busy) return send(res, 409, { error: "已有 AI 任务进行中，请稍候或先停止" });
      if (!String(body.instruction || body.prompt || "").trim()) return send(res, 400, { error: "请填写微调指令" });
      uiGen.refine(body).catch((e) => console.error("[ai] refine failed: " + (e && e.message)));
      return send(res, 200, { ok: true, started: true });
    }
    if (pathname === "/api/ai/stop" && req.method === "POST") {
      return send(res, 200, uiGen.stop());
    }

    /* ---------- MCP over HTTP (JSON-RPC 2.0, per-request response) ---------- */
    if (pathname === "/mcp") {
      if (req.method === "GET") {
        return send(res, 405, { error: "请使用 POST /mcp 发送 JSON-RPC 2.0 请求；或使用 stdio 方式：node lowcode-studio/mcp.js" });
      }
      if (req.method === "POST") {
        const body = await readJson(req);
        const base = "http://127.0.0.1:" + PORT;
        const list = Array.isArray(body) ? body : [body];
        const out = [];
        for (const m of list) {
          const r = await mcp.handleRpc(m, base);
          if (r) out.push(r);
        }
        if (!out.length) { res.writeHead(202, { "Cache-Control": "no-store" }); return res.end(); }
        return send(res, 200, Array.isArray(body) ? out : out[0]);
      }
    }

    // static files
    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const file = path.resolve(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, { error: "禁止访问" });
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || "application/octet-stream");
    }
    return send(res, 404, { error: "未找到资源" });
  } catch (err) {
    return send(res, err.status || 500, { error: err.message || "服务器错误" });
  }
});

server.listen(PORT, HOST, () => {
  fs.writeFileSync(path.join(RUNTIME_DIR, "server.json"),
    JSON.stringify({ pid: process.pid, port: PORT, host: HOST, startedAt: new Date().toISOString(), mcpHttp: "http://" + HOST + ":" + PORT + "/mcp", mcpStdio: path.join(ROOT, "mcp.js") }, null, 2),
    "utf-8");
  console.log("[Front Kits Low-Code] http://" + HOST + ":" + PORT + "  ·  MCP: POST /mcp  |  stdio: node lowcode-studio/mcp.js");
  startExportWorker();
});

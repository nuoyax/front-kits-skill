/* Front Kits Low-Code Studio - LLM provider (OpenAI-compatible, streaming)
 *
 * Config resolution: lowcode-studio/.runtime/llm.json  >  environment variables.
 * Any OpenAI-compatible endpoint works: OpenAI, DeepSeek, Moonshot, Qwen, Ollama, vLLM, ...
 */
"use strict";

const fs = require("fs");
const path = require("path");

const RUNTIME_DIR = path.join(__dirname, ".runtime");
const CONFIG_FILE = path.join(RUNTIME_DIR, "llm.json");

function readFileCfg() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
    return (raw && typeof raw === "object") ? raw : {};
  } catch (e) { return {}; }
}

function cleanBase(u) {
  let s = String(u || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  if (/\/chat\/completions$/i.test(s)) s = s.replace(/\/chat\/completions$/i, "");
  return s;
}

function normalizeBase(u) {
  let s = cleanBase(u);
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  // bare "api.openai.com" style hosts: append /v1 when no path is given
  try {
    const url = new URL(s);
    if ((url.pathname === "/" || url.pathname === "") && /(^|\.)(openai\.com|deepseek\.com|moonshot\.cn|siliconflow\.cn|dashscope\.aliyuncs\.com)$/i.test(url.hostname)) {
      s = s + "/v1";
    }
  } catch (e) { /* keep as-is, fetch will complain */ }
  return s;
}

function resolve() {
  const file = readFileCfg();
  const env = process.env;
  let baseUrl = "", apiKey = "", model = "", source = "none";

  if (file.baseUrl || file.apiKey || file.model) {
    baseUrl = normalizeBase(file.baseUrl || "");
    apiKey = String(file.apiKey || "");
    model = String(file.model || "");
    source = "config";
  }
  if (!apiKey && !baseUrl) {
    if (env.FK_LLM_API_KEY || env.FK_LLM_BASE_URL || env.FK_LLM_MODEL) {
      baseUrl = normalizeBase(env.FK_LLM_BASE_URL || env.OPENAI_BASE_URL || "");
      apiKey = String(env.FK_LLM_API_KEY || env.OPENAI_API_KEY || "");
      model = String(env.FK_LLM_MODEL || env.OPENAI_MODEL || "");
      source = "env";
    } else if (env.OPENAI_API_KEY) {
      baseUrl = normalizeBase(env.OPENAI_BASE_URL || "https://api.openai.com/v1");
      apiKey = String(env.OPENAI_API_KEY);
      model = String(env.OPENAI_MODEL || "gpt-4o-mini");
      source = "env";
    } else if (env.DEEPSEEK_API_KEY) {
      baseUrl = "https://api.deepseek.com/v1";
      apiKey = String(env.DEEPSEEK_API_KEY);
      model = String(env.DEEPSEEK_MODEL || "deepseek-chat");
      source = "env";
    }
  }
  if (!baseUrl && apiKey) baseUrl = "https://api.openai.com/v1";
  if (!model && apiKey) model = "gpt-4o-mini";
  return {
    configured: !!(baseUrl && apiKey && model),
    baseUrl: baseUrl,
    apiKey: apiKey,
    model: model,
    source: source
  };
}

function maskKey(k) {
  const s = String(k || "");
  if (!s) return "";
  if (s.length <= 8) return "••••";
  return s.slice(0, 3) + "…" + s.slice(-4);
}

function status() {
  const c = resolve();
  return {
    configured: c.configured,
    source: c.source,
    baseUrl: c.baseUrl,
    model: c.model,
    keyHint: maskKey(c.apiKey)
  };
}

function save(patch) {
  const p = patch || {};
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  if (p.clear === true) {
    try { fs.unlinkSync(CONFIG_FILE); } catch (e) { /* already gone */ }
    return status();
  }
  const cur = readFileCfg();
  const next = {
    baseUrl: p.baseUrl !== undefined ? normalizeBase(p.baseUrl) : (cur.baseUrl || ""),
    apiKey: p.apiKey ? String(p.apiKey).trim() : (cur.apiKey || ""),
    model: p.model !== undefined ? String(p.model).trim() : (cur.model || "")
  };
  if (p.clearKey === true) next.apiKey = "";
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), "utf-8");
  return status();
}

function friendlyError(e) {
  const code = (e && (e.code || (e.cause && e.cause.code))) || "";
  const msg = (e && e.message) || String(e);
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "无法解析模型服务域名（" + msg + "）";
  if (code === "ECONNREFUSED") return "模型服务拒绝连接（" + msg + "）";
  if (code === "ETIMEDOUT" || /aborted|timeout/i.test(msg)) return "模型服务响应超时";
  return msg;
}

/**
 * Streaming chat completion. Calls onDelta(textChunk) as tokens arrive.
 * Returns { content, model }.
 */
async function streamChat(opts) {
  const o = opts || {};
  const cfg = resolve();
  if (!cfg.configured) {
    const err = new Error("尚未配置 LLM（在 AI 面板的模型设置里填写 Base URL / API Key / 模型，或设置环境变量 FK_LLM_API_KEY）");
    err.code = "NO_LLM";
    throw err;
  }
  const ctrl = new AbortController();
  let timedOut = false;
  let idle = null;
  const bump = (ms) => {
    clearTimeout(idle);
    idle = setTimeout(() => { timedOut = true; ctrl.abort(); }, ms || 45000);
  };
  const onAbort = () => ctrl.abort();
  if (o.signal) {
    if (o.signal.aborted) ctrl.abort();
    else o.signal.addEventListener("abort", onAbort, { once: true });
  }
  bump(30000);

  const baseBody = { model: cfg.model, messages: o.messages || [], stream: true };
  if (o.temperature !== undefined && o.temperature !== null) baseBody.temperature = o.temperature;

  let content = "";
  try {
    let resp = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const body = Object.assign({}, baseBody);
      if (attempt === 1) delete body.temperature;
      try {
        resp = await fetch(cfg.baseUrl + "/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cfg.apiKey },
          body: JSON.stringify(body),
          signal: ctrl.signal
        });
      } catch (e) {
        throw new Error(friendlyError(e));
      }
      if (resp.ok) break;
      const txt = await resp.text().catch(() => "");
      if (attempt === 0 && resp.status === 400 && /temperature/i.test(txt)) continue;
      let msg = txt.slice(0, 400);
      try { const j = JSON.parse(txt); msg = (j.error && (j.error.message || j.error)) || msg; } catch (e) { /* raw text */ }
      const err = new Error("模型服务返回 " + resp.status + "：" + String(msg).slice(0, 300));
      err.status = resp.status;
      throw err;
    }
    bump();
    const ct = String(resp.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("application/json") && !ct.includes("event-stream")) {
      const j = await resp.json().catch(() => null);
      const msg = j && j.choices && j.choices[0] && j.choices[0].message;
      content = (msg && (msg.content || msg.reasoning_content)) || "";
      if (o.onDelta && content) o.onDelta(content);
      return { content: content, model: (j && j.model) || cfg.model };
    }
    const reader = resp.body.getReader();
    const dec = new TextDecoder("utf-8");
    let buf = "";
    let finished = false;
    while (!finished) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bump();
      buf += dec.decode(chunk.value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line || line.startsWith(":") || !line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") { finished = true; break; }
        let j = null;
        try { j = JSON.parse(payload); } catch (e) { continue; }
        const ch = j.choices && j.choices[0];
        if (!ch) continue;
        const delta = ch.delta || ch.message || {};
        const piece = delta.content || "";
        if (piece) {
          content += piece;
          if (o.onDelta) o.onDelta(piece);
        }
      }
    }
    try { reader.cancel(); } catch (e) { /* ignore */ }
    return { content: content, model: cfg.model };
  } catch (e) {
    if (timedOut) throw new Error("模型服务响应超时（超过 45 秒没有新内容），请检查网络或更换模型");
    if (e && e.name === "AbortError") { const err = new Error("生成已停止"); err.code = "ABORTED"; throw err; }
    throw e;
  } finally {
    clearTimeout(idle);
    if (o.signal) o.signal.removeEventListener("abort", onAbort);
  }
}

module.exports = { resolve, status, save, streamChat, normalizeBase, CONFIG_FILE };

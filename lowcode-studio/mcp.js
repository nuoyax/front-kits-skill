#!/usr/bin/env node
/* Front Kits Low-Code Studio - MCP stdio bridge
 * Speaks MCP (JSON-RPC 2.0, newline-delimited) on stdin/stdout and forwards tool calls
 * to the running low-code HTTP service (auto-starts it if needed).
 */
"use strict";

const path = require("path");
const fs = require("fs");
const http = require("http");
const readline = require("readline");
const { spawn } = require("child_process");
const core = require("./mcp-core");

const portIdx = process.argv.indexOf("--port");
const PORT = Number((portIdx >= 0 && process.argv[portIdx + 1]) || process.env.FK_PORT || process.env.LOWCODE_PORT || 4310);
const HOST = process.env.FK_HOST || "127.0.0.1";
const BASE = "http://" + HOST + ":" + PORT;
const RUNTIME_DIR = path.join(__dirname, ".runtime");

function log() {
  if (process.env.FK_MCP_DEBUG) process.stderr.write("[fk-mcp] " + Array.from(arguments).join(" ") + "\n");
}

function ping() {
  return new Promise((resolve) => {
    const req = http.get(BASE + "/api/health", (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.setTimeout(600, () => { req.destroy(); resolve(false); });
    req.on("error", () => resolve(false));
  });
}

let starting = null;
function ensureServer() {
  return ping().then((ok) => {
    if (ok) return true;
    if (!starting) {
      starting = (async () => {
        try {
          fs.mkdirSync(RUNTIME_DIR, { recursive: true });
          const out = fs.openSync(path.join(RUNTIME_DIR, "mcp-server.log"), "a");
          const child = spawn(process.execPath, [path.join(__dirname, "server.js"), "--port", String(PORT)], {
            cwd: __dirname,
            detached: true,
            stdio: ["ignore", out, out],
            windowsHide: true,
            env: Object.assign({}, process.env, { PORT: String(PORT) })
          });
          child.unref();
          log("auto-started low-code server pid", child.pid, "on port", PORT);
        } catch (e) {
          log("auto-start failed", e.message);
        }
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 150));
          if (await ping()) return true;
        }
        return false;
      })();
      starting.then(() => { starting = null; });
    }
    return starting;
  });
}

function send(obj) {
  if (!obj) return;
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function handleLine(line) {
  const text = String(line || "").trim();
  if (!text) return;
  let msg;
  try { msg = JSON.parse(text); } catch (e) {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  if (Array.isArray(msg)) {
    Promise.all(msg.map((m) => handleRpcSafe(m))).then((list) => {
      const out = list.filter(Boolean);
      if (out.length) process.stdout.write(JSON.stringify(out) + "\n");
    });
    return;
  }
  handleRpcSafe(msg).then(send);
}

function handleRpcSafe(msg) {
  return core.handleRpc(msg, BASE, { ensure: ensureServer }).catch((err) => ({
    jsonrpc: "2.0", id: msg && msg.id !== undefined ? msg.id : null,
    error: { code: -32603, message: err && err.message ? err.message : "Internal error" }
  }));
}

// Wait a moment for the HTTP service on startup so the very first tool call is instant
ensureServer().catch(() => {});

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", handleLine);
rl.on("close", () => { process.exit(0); });
process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
process.stdin.on("error", () => process.exit(0));
process.stdout.on("error", () => process.exit(0));

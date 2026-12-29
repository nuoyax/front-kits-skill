#!/usr/bin/env node
/* Front Kits Low-Code Studio - start / stop / restart / status */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn, execSync } = require("child_process");

const ROOT = __dirname;
const RUNTIME = path.join(ROOT, ".runtime");
const PID_FILE = path.join(RUNTIME, "server.pid");
const META_FILE = path.join(RUNTIME, "server.json");
const SERVER = path.join(ROOT, "server.js");
fs.mkdirSync(RUNTIME, { recursive: true });

const args = process.argv.slice(2);
const command = (args.find((a) => !a.startsWith("--")) || "status").toLowerCase();
const pi = args.indexOf("--port");
const PORT = Number((pi >= 0 && args[pi + 1]) || process.env.PORT || 4310);
const HOST = process.env.HOST || "127.0.0.1";
const URL = "http://" + HOST + ":" + PORT;

function url() { return "http://" + HOST + ":" + PORT; }

function readPid() {
  try {
    const p = Number(fs.readFileSync(PID_FILE, "utf-8").trim());
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch (e) { return null; }
}

function isAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return false; }
}

function health(timeoutMs) {
  return new Promise((resolve) => {
    const req = http.get(url() + "/api/health", { timeout: timeoutMs || 800 }, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } catch (e) { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
  });
}

async function waitHealth(ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const h = await health(400);
    if (h && h.ok) return h;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

async function start() {
  const pid = readPid();
  if (isAlive(pid)) {
    const h = await health();
    if (h && h.ok) { console.log("[Front Kits] 低代码服务已在运行: " + url()); return; }
  }
  const logFd = fs.openSync(path.join(RUNTIME, "server.log"), "a");
  const child = spawn(process.execPath, [SERVER, "--port", String(PORT)], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", logFd, logFd],
    env: Object.assign({}, process.env, { PORT: String(PORT), HOST: HOST })
  });
  child.unref();
  fs.writeFileSync(PID_FILE, String(child.pid), "utf-8");
  const h = await waitHealth(6000);
  if (h && h.ok) {
    console.log("[Front Kits] 低代码服务已启动: " + url());
    console.log("[Front Kits] PID=" + h.pid + "  停止命令: node cli.js stop");
  } else {
    console.error("[Front Kits] 启动超时，请检查端口 " + PORT + " 是否被占用，或运行 node server.js 前台查看日志");
    process.exitCode = 1;
  }
}

function stop() {
  const pid = readPid();
  let killed = false;
  if (pid && isAlive(pid)) {
    try {
      if (process.platform === "win32") {
        execSync("taskkill /PID " + pid + " /T /F", { stdio: "ignore" });
      } else {
        try { process.kill(-pid, "SIGTERM"); } catch (e) { process.kill(pid, "SIGTERM"); }
      }
      killed = true;
    } catch (e) {
      try { process.kill(pid, "SIGTERM"); killed = true; } catch (e2) {}
    }
  }
  try { fs.unlinkSync(PID_FILE); } catch (e) {}
  try { fs.unlinkSync(META_FILE); } catch (e) {}
  console.log(killed ? "[Front Kits] 低代码服务已停止 (PID " + pid + ")" : "[Front Kits] 服务未在运行");
}

async function status() {
  const h = await health();
  const pid = readPid();
  if (h && h.ok) {
    console.log("[Front Kits] 运行中 · " + url() + " · PID=" + h.pid + " · 已运行 " + h.uptime + "s");
  } else if (pid && isAlive(pid)) {
    console.log("[Front Kits] 进程存在但健康检查失败 · PID=" + pid);
  } else {
    console.log("[Front Kits] 已停止");
  }
}

(async () => {
  if (command === "start") await start();
  else if (command === "stop") stop();
  else if (command === "restart") { stop(); await start(); }
  else if (command === "status") await status();
  else { console.log("用法: node cli.js <start|stop|restart|status> [--port 4310]"); process.exitCode = 1; }
})();

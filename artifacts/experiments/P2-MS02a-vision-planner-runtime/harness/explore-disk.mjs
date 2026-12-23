#!/usr/bin/env node
/**
 * EXPLORATORY, after the registered run. Does the model server write a received frame to disk?
 * Runs it in an empty folder, sends one PNG and one WebP, and lists what is left there: once with ffmpeg
 * reachable on PATH, once without.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { cases, html } from "./cases.mjs";
const MODELS = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../models/phase2");
const browser = await chromium.launch({ channel: "chrome", headless: true }); const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
await page.setContent(html(cases()[0], true)); const png = (await page.screenshot({ type: "png" })).toString("base64");
const webp = await page.evaluate(async (p) => { const i = new Image(); i.src = `data:image/png;base64,${p}`; await i.decode(); const k = new OffscreenCanvas(1024, 640); k.getContext("2d").drawImage(i, 0, 0); const b = new Uint8Array(await (await k.convertToBlob({ type: "image/webp", quality: 0.62 })).arrayBuffer()); return btoa(Array.from(b, (x) => String.fromCharCode(x)).join("")); }, png);
await browser.close();
for (const reachable of [true, false]) {
  const cwd = mkdtempSync(join(tmpdir(), "p2ms02a-")); const KEY = randomBytes(32).toString("base64url"); const PORT = reachable ? 8978 : 8979;
  const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH");
  const env = { ...process.env, LLAMA_API_KEY: KEY, [pathKey]: reachable ? process.env[pathKey] : process.env[pathKey].split(delimiter).filter((d) => !/ffmpeg/i.test(d)).join(delimiter) };
  const server = spawn(join(MODELS, "llama.cpp-b10956-cuda/bin/llama-server.exe"), ["-m", join(MODELS, "qwen3-vl-4b/Qwen3VL-4B-Instruct-Q4_K_M.gguf"), "--mmproj", join(MODELS, "qwen3-vl-4b/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf"), "--host", "127.0.0.1", "--port", String(PORT), "-ngl", "99", "-c", "4096", "-np", "1", "--no-slots", "--no-webui"], { cwd, env, stdio: "ignore", windowsHide: true });
  const gone = new Promise((r) => server.on("exit", r));
  try {
    for (let i = 0; !(await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false)); i += 1) { if (i > 120) throw new Error("not started"); await new Promise((r) => setTimeout(r, 500)); }
    for (const [type, data] of [["png", png], ["webp", webp]]) {
      const before = readdirSync(cwd).length;
      const r = await fetch(`http://127.0.0.1:${PORT}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` }, body: JSON.stringify({ messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: `data:image/${type};base64,${data}` } }, { type: "text", text: "Reply ok." }] }], max_tokens: 4 }) });
      await r.text(); console.log(`ffmpeg ${reachable ? "on PATH    " : "not on PATH"}  ${type.padEnd(4)}  HTTP ${r.status}  files left on disk: ${readdirSync(cwd).length - before}`);
    }
  } finally { server.kill(); await gone; rmSync(cwd, { recursive: true, force: true }); }
}

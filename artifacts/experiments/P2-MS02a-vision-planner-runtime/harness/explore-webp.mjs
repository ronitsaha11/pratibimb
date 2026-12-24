#!/usr/bin/env node
/**
 * EXPLORATORY, after the registered run. Is a WebP frame really decoded, at the product's own quality?
 * A reply of "ok" would not show it, so the same twenty colour screens are sent as WebP q62, once as they
 * are and once as a blank frame of the same size. Also: does a repeated request give the same answer?
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { cases, html } from "./cases.mjs";
const MODELS = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../models/phase2");
const KEY = randomBytes(32).toString("base64url"); const BASE = "http://127.0.0.1:8978";
const server = spawn(join(MODELS, "llama.cpp-b10956-cuda/bin/llama-server.exe"), ["-m", join(MODELS, "qwen3-vl-4b/Qwen3VL-4B-Instruct-Q4_K_M.gguf"), "--mmproj", join(MODELS, "qwen3-vl-4b/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf"), "--host", "127.0.0.1", "--port", "8978", "-ngl", "99", "-c", "8192", "-np", "1", "--no-slots", "--no-webui", "--jinja"], { env: { ...process.env, LLAMA_API_KEY: KEY }, stdio: "ignore", windowsHide: true });
try {
  for (let i = 0; !(await fetch(`${BASE}/health`).then((r) => r.ok, () => false)); i += 1) { if (i > 120) throw new Error("not started"); await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.launch({ channel: "chrome", headless: true }); const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  const webp = async (markup) => { await page.setContent(markup); const png = (await page.screenshot({ type: "png" })).toString("base64"); return page.evaluate(async (p) => { const i = new Image(); i.src = `data:image/png;base64,${p}`; await i.decode(); const k = new OffscreenCanvas(1024, 640); k.getContext("2d").drawImage(i, 0, 0); const b = new Uint8Array(await (await k.convertToBlob({ type: "image/webp", quality: 0.62 })).arrayBuffer()); return btoa(Array.from(b, (x) => String.fromCharCode(x)).join("")); }, png); };
  const ask = async (c, image) => { const targets = c.targets.map(({ id, label, bbox }) => ({ id, label, bbox })); const r = await fetch(`${BASE}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` }, body: JSON.stringify({ messages: [{ role: "system", content: 'Choose the one target that serves the goal: {"op":"click","target":"<id>"}. Each target\'s id is drawn beside it in the image.' }, { role: "user", content: [{ type: "image_url", image_url: { url: `data:image/webp;base64,${image}` } }, { type: "text", text: JSON.stringify({ goal: c.goal, targets }) }] }], temperature: 0, max_tokens: 40, response_format: { type: "json_schema", json_schema: { name: "plan", strict: true, schema: { type: "object", properties: { op: { const: "click" }, target: { enum: targets.map((t) => t.id) } }, required: ["op", "target"], additionalProperties: false } } } }) }); return JSON.parse((await r.json()).choices[0].message.content).target; };
  const colour = cases().filter((c) => c.set === "colour"); const blank = await webp('<body style="margin:0;background:#000">');
  let real = 0; let empty = 0; let same = 0; const sizes = [];
  for (const c of colour) { const w = await webp(html(c, true)); sizes.push(Math.round((w.length * 3) / 4)); const a = await ask(c, w); real += a === c.answer ? 1 : 0; empty += (await ask(c, blank)) === c.answer ? 1 : 0; same += (await ask(c, w)) === a ? 1 : 0; }
  await browser.close();
  console.log(`WebP q62, ids drawn: ${real}/20 correct. Blank WebP of the same size: ${empty}/20. Same answer when repeated: ${same}/20. Frame size ${Math.min(...sizes)}-${Math.max(...sizes)} B.`);
} finally { server.kill(); }

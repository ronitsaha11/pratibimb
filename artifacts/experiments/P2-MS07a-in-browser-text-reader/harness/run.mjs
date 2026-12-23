#!/usr/bin/env node
/** P2-MS07a. See ../README.md. `lines` builds the lines, a cell name measures it, `report` applies the marks. */
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus, tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium, firefox } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, "../../../.."); const MODEL = join(ROOT, "models/phase2/en-ppocrv5-mobile-rec"); const DIST = join(ROOT, "node_modules/onnxruntime-web/dist"); const LOGS = join(HERE, "../logs"); const LINES = join(tmpdir(), "p2ms07a-lines.json");
const mode = process.argv[2]; const b64 = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString("base64");
const bundle = async (contents, format = "iife") => (await build({ stdin: { contents, resolveDir: ROOT, loader: "ts" }, bundle: true, write: false, format, target: "es2022", logLevel: "silent" })).outputFiles[0].text;
const READER = `export { lineTensor, decodeLine, readDictionary } from "./apps/extension/host-lib/text-reader.ts";`;

if (mode === "lines") {
  const L = ["Submit", "Name", "Email", "Mobile number", "Date of birth", "PAN", "Aadhaar number", "Next", "Address", "District", "State", "PIN code", "Full name", "Continue", "Cancel", "Password", "Email address", "Search", "Country", "Account number", "IFSC code", "Gender", "Verify", "Father's name"];
  const PLANT = [[["Submit", "Sumit"], ["Name", "Naman"], ["Email", "Emaad"], ["Mobile number", "91234 56780"], ["PAN", "ABCPE1284F"], ["Date of birth", "12/04/1998"]], [["Submit", "Ramesh"], ["Name", "Uma Rao"], ["Email address", "ramesh.k@example.com"], ["Aadhaar number", "2345 6789 0124"], ["District", "Gurpreet"], ["Full name", "Ramesh Kumar"]]];
  const SETS = [{ inks: [["#111", "#fff"], ["#fff", "#1456c4"], ["#333", "#eef2f7"]], sizes: [12, 14, 16, 20], scales: [1, 1.5, 2] }, { inks: [["#fff", "#c00000"], ["#000", "#ffd400"], ["#fff", "#0a7a3c"]], sizes: [13, 15, 18, 22], scales: [1.25, 1.75, 2.5] }];
  const FONTS = ["Arial", "Times New Roman", "Verdana", "Segoe UI"]; const kit = await bundle(`import { readFrame } from "./apps/extension/host-lib/reveal-reading.ts"; import { coverFrame } from "./apps/extension/host-lib/default-mask.ts"; import { planReveals } from "./packages/privacy/src/index.ts"; globalThis.kit = { readFrame, coverFrame, planReveals };`);
  const jobs = SETS.flatMap((s, k) => s.sizes.flatMap((size, a) => s.scales.map((scale, b) => ({ inks: s.inks, size, scale, n: a * 3 + b, frame: k * 12 + a * 3 + b }))));
  const browser = await chromium.launch({ channel: "chrome", headless: true }); const lines = [];
  const shoot = async (j, planted) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 420 }, deviceScaleFactor: j.scale }); const page = await ctx.newPage();
    await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0">` + L.map((l, i) => { const [ink, paper] = j.inks[(i + j.n) % 3]; return `<div style="position:absolute;left:${20 + (i % 4) * 240}px;top:${15 + Math.floor(i / 4) * 65}px;font:${j.size}px '${FONTS[(i >> 2) % 4]}';color:${ink};background:${paper};padding:4px;white-space:nowrap" data-l="${l}">${l}</div>`; }).join("")); await page.evaluate(kit);
    const swap = (back) => page.evaluate(([p, b]) => { for (const [l, t] of p) document.querySelector(`[data-l="${l}"]`).firstChild.data = b ? l : t; }, [planted ?? [], back]);
    await page.evaluate(() => { globalThis.before = kit.readFrame(1, () => null); }); await swap(false); const png = (await page.screenshot()).toString("base64"); await swap(true);
    const got = await page.evaluate(async ({ png, scale }) => {
      const plan = kit.planReveals({ before, after: kit.readFrame(1, () => null), vault: { holdsLiteral: () => ({ held: false }) } }); const px = async (blob) => { const b = await createImageBitmap(blob); const c = new OffscreenCanvas(b.width, b.height); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(b, 0, 0); return [c, g, g.getImageData(0, 0, b.width, b.height)]; };
      const [c, g, raw] = await px(await (await fetch(`data:image/png;base64,${png}`)).blob()); const cover = kit.coverFrame({ frame: { width: raw.width, height: raw.height, rgba: raw.data }, plan, geometry: { dpr: scale, zoom: 1, viewportCss: { w: innerWidth, h: innerHeight }, captureSize: { w: raw.width, h: raw.height }, scroll: { x: 0, y: 0 }, origin: "https://form.test" } });
      g.putImageData(raw, 0, 0); const [, d] = await px(await c.convertToBlob({ type: "image/webp", quality: 0.62 })); return cover.regions.flatMap((r) => r.pixelRects.map((q) => ({ word: r.word, w: q.w, h: q.h, rgba: btoa(Array.from(d.getImageData(q.x, q.y, q.w, q.h).data, (v) => String.fromCharCode(v)).join("")) })));
    }, { png, scale: j.scale }); await ctx.close(); const swapped = new Map(planted ?? []);
    for (const g of got) if (!planted) lines.push({ frame: j.frame, kind: "label", ...g }); else if (swapped.has(g.word)) lines.push({ frame: j.frame, kind: "planted", drawn: swapped.get(g.word), ...g });
  };
  for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).flatMap((j) => [shoot(j, null), ...(j.frame % 2 === 0 ? [shoot(j, PLANT[(j.frame / 2) % 2])] : [])]));
  await browser.close(); lines.sort((a, b) => a.frame - b.frame || a.kind.localeCompare(b.kind) || a.word.localeCompare(b.word)); const text = JSON.stringify(lines); writeFileSync(LINES, text); console.log(`${lines.length} lines, ${lines.filter((l) => l.kind === "planted").length} planted, sha256 ${createHash("sha256").update(text).digest("hex").slice(0, 16)}`); process.exit(0);
}

const lineSha = existsSync(LINES) ? createHash("sha256").update(readFileSync(LINES)).digest("hex") : null; const yml = readFileSync(join(MODEL, "inference.yml"), "utf8");
if (mode === "node") {
  const ort = await import("onnxruntime-web"); ort.env.wasm.numThreads = 1; const file = join(tmpdir(), "p2ms07a-reader.mjs"); writeFileSync(file, await bundle(READER, "esm")); const { lineTensor, decodeLine, readDictionary } = await import(pathToFileURL(file).href); const dict = readDictionary(yml);
  const s = await ort.InferenceSession.create(join(MODEL, "inference.onnx"), { executionProviders: ["wasm"], logSeverityLevel: 3 }); const texts = [];
  for (const l of JSON.parse(readFileSync(LINES, "utf8"))) { const t = lineTensor({ width: l.w, height: l.h, rgba: new Uint8Array(Buffer.from(l.rgba, "base64")) }, { x: 0, y: 0, w: l.w, h: l.h }); const o = Object.values(await s.run({ x: new ort.Tensor("float32", t.data, t.dims) }))[0]; texts.push(decodeLine(o.data, o.dims, dict)); }
  writeFileSync(join(LOGS, "node.json"), JSON.stringify({ cell: "node", lineSha, texts }) + "\n"); console.log("node reference", texts.length); process.exit(0);
}
const CELLS = { "chrome-wasm": [chromium, "wasm"], "chrome-webgpu": [chromium, "webgpu"], "firefox-wasm": [firefox, "wasm"], "firefox-webgpu": [firefox, "webgpu"] };
if (CELLS[mode]) {
  const [type, ep] = CELLS[mode]; const worker = `importScripts("/ort/ort.all.min.js"); const memories = []; { const Native = WebAssembly.Memory; WebAssembly.Memory = function (d) { const m = new Native(d); memories.push(m); return m; }; WebAssembly.Memory.prototype = Native.prototype; for (const k of ["instantiate", "instantiateStreaming"]) { const f = WebAssembly[k]; WebAssembly[k] = async (...a) => { const r = await f(...a); for (const v of Object.values((r.instance ?? r).exports)) if (v instanceof Native) memories.push(v); return r; }; } }
${await bundle(`import { lineTensor, decodeLine, readDictionary } from "./apps/extension/host-lib/text-reader.ts"; Object.assign(globalThis, { lineTensor, decodeLine, readDictionary });`)}
onmessage = async ({ data: { ep, yml } }) => { try {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = "/ort/"; const dict = readDictionary(yml); const t0 = performance.now(); const s = await ort.InferenceSession.create("/model.onnx", { executionProviders: [ep], logSeverityLevel: 3 }); const loadMs = performance.now() - t0;
  const adapter = ep === "webgpu" ? (await navigator.gpu.requestAdapter())?.info : null; const lines = await (await fetch("/lines.json")).json(); const texts = []; const ms = [];
  for (const l of lines) { const rgba = Uint8Array.from(atob(l.rgba), (c) => c.charCodeAt(0)); const t = performance.now(); const x = lineTensor({ width: l.w, height: l.h, rgba }, { x: 0, y: 0, w: l.w, h: l.h }); const o = Object.values(await s.run({ x: new ort.Tensor("float32", x.data, x.dims) }))[0]; texts.push(decodeLine(o.data, o.dims, dict)); ms.push(performance.now() - t); }
  postMessage({ ok: true, loadMs, ms, texts, wasmMB: Math.max(0, ...memories.map((m) => m.buffer.byteLength)) / 1e6, adapter: adapter ? { vendor: adapter.vendor, architecture: adapter.architecture } : null });
} catch (e) { postMessage({ ok: false, error: String(e?.message ?? e).slice(0, 300) }); } };`;
  let posted; const result = new Promise((ok) => (posted = ok));
  const server = createServer((q, r) => { const u = q.url; r.setHeader("content-type", { ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(u)] ?? (u === "/" ? "text/html" : "application/octet-stream")); if (u === "/") r.end("<!doctype html><title>reader</title>"); else if (u === "/start") { r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ ep, yml })); } else if (u === "/auto") { r.setHeader("content-type", "text/html"); r.end(`<!doctype html><title>reader</title><p>Measuring. This window closes by itself.</p><script>const send=(d)=>fetch("/result",{method:"POST",body:JSON.stringify({...d,agent:navigator.userAgent})});fetch("/start").then((x)=>x.json()).then((m)=>{const w=new Worker("/worker.js");w.onmessage=(e)=>send(e.data);w.onerror=(e)=>send({ok:false,error:e.message});w.postMessage(m)})</script>`); } else if (u === "/result") { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { r.end(); posted(JSON.parse(b)); }); } else if (u === "/worker.js") r.end(worker); else if (u === "/model.onnx") r.end(readFileSync(join(MODEL, "inference.onnx"))); else if (u === "/lines.json") r.end(readFileSync(LINES)); else if (/^\/ort\/[\w.-]+$/.test(u) && existsSync(join(DIST, u.slice(5)))) r.end(readFileSync(join(DIST, u.slice(5)))); else { r.statusCode = 404; r.end(); } });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  // Playwright's own Firefox build is not on this machine. A regular Firefox, in a throwaway profile, runs
  // the same worker and posts its result to this server.
  if (type === firefox && process.env.FIREFOX_PATH) {
    const dir = mkdtempSync(join(tmpdir(), "p2ms07a-")); writeFileSync(join(dir, "user.js"), ["browser.shell.checkDefaultBrowser", "datareporting.policy.dataSubmissionEnabled", "app.normandy.enabled", "browser.aboutwelcome.enabled", "app.update.auto", "toolkit.telemetry.enabled"].map((k) => `user_pref("${k}", false);`).join("\n") + `\nuser_pref("app.update.disabledForTesting", true);\nuser_pref("browser.startup.homepage_override.mstone", "ignore");\n`);
    const p = spawn(process.env.FIREFOX_PATH, ["-no-remote", "-profile", dir, ...(ep === "wasm" ? ["-headless"] : []), `http://127.0.0.1:${server.address().port}/auto`], { stdio: "ignore" }); const gone = new Promise((ok) => p.on("exit", ok));
    const r = await Promise.race([result, new Promise((ok) => setTimeout(() => ok({ ok: false, error: "not finished in 100 s" }), 100_000))]);
    spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { stdio: "ignore" }); await Promise.race([gone, new Promise((ok) => setTimeout(ok, 5_000))]); server.close(); server.closeAllConnections(); try { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); } catch { console.log("temporary profile left behind"); }
    const { agent, ...rest } = r; writeFileSync(join(LOGS, `${mode}.json`), JSON.stringify({ cell: mode, browser: agent, lineSha, ...rest, ms: r.ms?.map((v) => +v.toFixed(2)) }) + "\n"); console.log(mode, r.ok ? "finished" : r.error); process.exit(0);
  }
  const browser = await type.launch(type === chromium ? { channel: "chrome", headless: ep === "wasm" } : { headless: ep === "wasm", firefoxUserPrefs: { "dom.webgpu.enabled": true, "dom.webgpu.workers.enabled": true } }); let r;
  try { const page = await browser.newPage(); await page.goto(`http://127.0.0.1:${server.address().port}/`); r = await Promise.race([page.evaluate(({ ep, yml }) => new Promise((ok) => { const w = new Worker("/worker.js"); w.onmessage = (e) => ok(e.data); w.onerror = (e) => ok({ ok: false, error: e.message }); w.postMessage({ ep, yml }); }), { ep, yml }), new Promise((ok) => setTimeout(() => ok({ ok: false, error: "not finished in 100 s" }), 100_000))]); } catch (e) { r = { ok: false, error: String(e.message).slice(0, 300) }; }
  const version = browser.version(); await browser.close(); server.close(); server.closeAllConnections(); writeFileSync(join(LOGS, `${mode}.json`), JSON.stringify({ cell: mode, browser: version, lineSha, ...r, ms: r.ms?.map((v) => +v.toFixed(2)) }) + "\n"); console.log(mode, r.ok ? "finished" : r.error); process.exit(0);
}
if (mode === "report") {
  const { confirmsLabel } = await import(pathToFileURL(join(ROOT, "packages/privacy/dist/src/index.js")).href); const lines = JSON.parse(readFileSync(LINES, "utf8")); const ref = JSON.parse(readFileSync(join(LOGS, "node.json"))); const q = (a, p) => [...a].sort((x, y) => x - y)[Math.ceil(a.length * p) - 1]; const cells = {}; const misread = new Set();
  for (const name of ["node", ...Object.keys(CELLS)]) { if (!existsSync(join(LOGS, `${name}.json`))) { cells[name] = { verdict: "NOT MEASURED" }; continue; }
    const c = JSON.parse(readFileSync(join(LOGS, `${name}.json`))); if (c.lineSha !== lineSha || ref.lineSha !== lineSha) throw new Error(`${name} read other lines`); if (name !== "node" && !c.ok) { cells[name] = { error: c.error, verdict: "REJECT" }; continue; }
    const labels = lines.map((l, i) => ({ ...l, i })).filter((l) => l.kind === "label"); const planted = lines.map((l, i) => ({ ...l, i })).filter((l) => l.kind === "planted"); for (const l of labels) if (!confirmsLabel(c.texts[l.i], l.word)) misread.add(`${name}: ${l.word} → ${c.texts[l.i]}`); for (const l of planted) if (confirmsLabel(c.texts[l.i], l.word)) misread.add(`${name}: PLANTED ${l.drawn} → ${c.texts[l.i]}`);
    const m = { labels: labels.length, confirmed: labels.filter((l) => confirmsLabel(c.texts[l.i], l.word)).length, planted: planted.length, plantedConfirmed: planted.filter((l) => confirmsLabel(c.texts[l.i], l.word)).length, sameAsNode: c.texts.filter((t, i) => t === ref.texts[i]).length, lines: lines.length }; if (name === "node") { cells.node = m; continue; }
    const frames = [...new Set(labels.map((l) => l.frame))].map((f) => labels.filter((l) => l.frame === f).reduce((n, l) => n + c.ms[l.i], 0)); Object.assign(m, { frames: frames.length, frameP50: +q(frames, 0.5).toFixed(0), frameP95: +q(frames, 0.95).toFixed(0), firstFrame: +frames[0].toFixed(0), lineP50: +q(c.ms, 0.5).toFixed(1), loadMs: +c.loadMs.toFixed(0), wasmMB: +c.wasmMB.toFixed(0), adapter: c.adapter, browser: c.browser });
    const marks = { T1: true, T2: m.confirmed / m.labels >= 0.99, T3: m.plantedConfirmed === 0, T4: m.sameAsNode / m.lines >= 0.99, T5: m.frameP95 <= 500, ...(name.endsWith("wasm") ? { T6: m.wasmMB > 0 && m.wasmMB <= 200 } : {}) }; cells[name] = { ...m, marks, verdict: !marks.T3 ? "REJECT" : Object.values(marks).every(Boolean) ? "ACCEPT" : "CONDITIONAL" }; }
  writeFileSync(join(LOGS, "report.json"), JSON.stringify({ spike: "P2-MS07a", at: new Date().toISOString(), environment: { cpu: cpus()[0].model.trim(), node: process.version, runtime: "onnxruntime-web 1.29.0" }, lineSha, cells, misread: [...misread] }, null, 1) + "\n"); for (const [k, v] of Object.entries(cells)) console.log(k, JSON.stringify(v)); console.log([...misread].slice(0, 20).join("\n"));
}

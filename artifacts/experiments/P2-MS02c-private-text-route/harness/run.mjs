#!/usr/bin/env node
/** P2-MS02c. Builds the throwaway extension, runs every case in a temporary Chrome profile, writes logs/run.json. */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, "../../../..");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const { containsSecret } = await import(pathToFileURL(join(ROOT, "packages/privacy/dist/src/index.js")).href);
const VALUES = ["2345 6789 0124", "ABCPE1234F", "Ramesh Kumar"];
const leaks = (text) => VALUES.filter((v) => text.includes(v) || containsSecret(text, v)).length;

const dir = mkdtempSync(join(tmpdir(), "p2ms02c-")); const ext = join(dir, "ext"); mkdirSync(ext);
await build({ entryPoints: ["sw", "offscreen", "content", "panel", "worker"].map((n) => join(HERE, "src", `${n}.ts`)), outdir: ext, bundle: true, format: "iife", platform: "browser", logLevel: "error", alias: { "@pratibimb/privacy": join(ROOT, "packages/privacy/src/index.ts"), "@pratibimb/perception": join(ROOT, "packages/perception/src/index.ts") } });
for (const n of ["offscreen", "panel"]) writeFileSync(join(ext, `${n}.html`), `<!doctype html><script src="${n}.js"></script>`);
const page = `<!doctype html><title>t</title><p>page</p><script>window.got=[];addEventListener("message",(e)=>got.push(e.data));new MutationObserver((r)=>got.push(r.map((x)=>x.target.textContent))).observe(document,{subtree:true,childList:true,characterData:true,attributes:true})</script><iframe src="/frame"></iframe>`;
const web = createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end(q.url === "/frame" ? "<!doctype html><p>frame</p>" : page); });
await new Promise((r) => web.listen(0, "127.0.0.1", r)); const origin = `http://127.0.0.1:${web.address().port}`;
writeFileSync(join(ext, "manifest.json"), JSON.stringify({ manifest_version: 3, name: "P2-MS02c spike", version: "0", permissions: ["offscreen", "webNavigation", "tabs", "storage"], host_permissions: ["http://127.0.0.1/*"], background: { service_worker: "sw.js" }, content_scripts: [{ matches: ["http://127.0.0.1/*"], js: ["content.js"], all_frames: true, run_at: "document_idle" }] }));

const chrome = spawn(CHROME, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", `--user-data-dir=${join(dir, "profile")}`, "--no-first-run", "--no-default-browser-check", "--headless=new", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const gone = new Promise((r) => chrome.on("exit", r)); const guard = setTimeout(() => chrome.kill(), 90_000);
let id = 0; let buffer = ""; const waiting = new Map(); const consoleLines = [];
chrome.stdio[4].on("data", (d) => { buffer += d; for (let i; (i = buffer.indexOf("\0")) >= 0; ) { const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); if (m.method === "Runtime.consoleAPICalled" || m.method === "Runtime.exceptionThrown" || m.method === "Log.entryAdded") consoleLines.push(JSON.stringify(m.params)); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } });
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const n = ++id; waiting.set(n, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = async () => (await send("Target.getTargets")).targetInfos;
const attach = async (match) => { for (let i = 0; i < 40; i += 1) { const t = (await targets()).find(match); if (t) { const { sessionId } = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }); await send("Runtime.enable", {}, sessionId); await send("Log.enable", {}, sessionId).catch(() => 0); return sessionId; } await pause(250); } throw new Error("target not found"); };
const evaluate = async (s, expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate failed"); return r.result.value; };

try {
  const version = (await send("Browser.getVersion")).product; const { id: extension } = await send("Extensions.loadUnpacked", { path: ext });
  const sw = await attach((t) => t.type === "service_worker" && t.url.includes(extension)); const call = (expr) => evaluate(sw, `spike.${expr}`);
  await call("ready()"); await attach((t) => t.url.endsWith("offscreen.html"));
  for (const url of [`chrome-extension://${extension}/panel.html`, `${origin}/a`, `${origin}/b`]) await send("Target.createTarget", { url });
  const panel = await attach((t) => t.url.endsWith("panel.html")); const pageA = await attach((t) => t.url === `${origin}/a`); await attach((t) => t.url === `${origin}/b`); await pause(800);
  const tabs = await call("tabs()"); const A = tabs.find((t) => t.url === `${origin}/a`).id; const B = tabs.find((t) => t.url === `${origin}/b`).id;
  const frame = (await call(`frames(${A})`)).find((f) => f !== 0); const binding = async (frameId = 0) => ({ tabId: A, frameId, documentId: await call(`documentOf(${A},${frameId})`) });
  const arm = async (ttl = 5000) => (await call(`arm(${JSON.stringify(await binding())},${ttl})`)).nonce;
  // Every frame of both tabs, looked up each time: a reload gives an embedded frame a new id. A vault that
  // cannot be read is an error, never a zero.
  const total = async () => { let n = 0; for (const t of [A, B]) for (const f of await call(`frames(${t})`)) { const r = await call(`check(${t},${f})`); if (typeof r?.size !== "number") throw new Error(`no vault size for tab ${t} frame ${f}`); n += r.size; } return n; };
  const reloadA = async () => { await send("Page.reload", {}, pageA); await pause(1200); };

  const stores = []; const times = [];
  for (let i = 0; i < 20; i += 1) { const nonce = await arm(); const t = performance.now(); const r = await call(`deliver(${A},0,${JSON.stringify(nonce)})`); times.push(performance.now() - t); stores.push({ stored: r.stored, refs: r.refs?.every((x) => /^<PII:[A-Z]+:\d+>$/.test(x.ref)) ?? false, clean: leaks(JSON.stringify(r)) === 0 }); }
  const held = await call(`check(${A})`);
  const misuse = {};
  // `prepare` ends just before the delivery under test. The count is taken THERE, so a reload, which empties
  // a vault, cannot hide something stored after it.
  const expectNothing = async (name, prepare, deliver) => { const x = await prepare(); const before = await total(); const reply = await deliver(x); const after = await total(); misuse[name] = { before, after, refused: reply?.refused ?? reply?.error ?? null, nothingStored: after === before }; };
  const to = (tab, f, n, field) => call(`deliver(${tab},${f},${JSON.stringify(n)}${field ? `,${JSON.stringify(field)}` : ""})`);
  await expectNothing("the same nonce twice", async () => { const n = await arm(); await to(A, 0, n); return n; }, (n) => to(A, 0, n));
  await expectNothing("expired nonce", async () => { const n = await arm(1); await pause(30); return n; }, (n) => to(A, 0, n));
  await expectNothing("wrong field name", () => arm(), (n) => to(A, 0, n, "@other"));
  await expectNothing("delivered to another tab", () => arm(), (n) => to(B, 0, n));
  await expectNothing("delivered to a frame", () => arm(), (n) => to(A, frame, n));
  await expectNothing("page reloaded in between", async () => { const n = await arm(); await reloadA(); return n; }, (n) => to(A, 0, n));
  await expectNothing("cancelled in between", async () => { const n = await arm(); await call("cancel()"); return n; }, (n) => to(A, 0, n));
  // The counter itself must notice a store, or "nothing stored" means nothing.
  const counterBefore = await total(); await to(A, 0, await arm()); const counterSees = (await total()) - counterBefore;

  const recordings = { serviceWorker: await call("seen()"), extensionPage: await evaluate(panel, "seen()"), webPage: await evaluate(pageA, "JSON.stringify([got, document.documentElement.outerHTML, Object.keys(window).length])"), storage: await call("storage()"), console: consoleLines.join("\n") };
  const found = Object.fromEntries(Object.entries(recordings).map(([k, v]) => [k, { characters: v.length, values: leaks(v) }]));
  await call("leak()"); await pause(500);
  const control = { serviceWorker: leaks(await call("seen()")), extensionPage: leaks(await evaluate(panel, "seen()")) };
  times.sort((a, b) => a - b); const p95 = +times[Math.ceil(times.length * 0.95) - 1].toFixed(1);
  const record = { spike: "P2-MS02c", at: new Date().toISOString(), environment: { chrome: version, headless: true, node: process.version }, stores: { n: stores.length, allThree: stores.filter((s) => s.stored === 3 && s.refs && s.clean).length, vaultSizeAfter: held.size, valuesHeld: held.held }, found, control, misuse, counterSees, latencyMs: { n: times.length, p50: +times[9].toFixed(1), p95, note: "from delivery to the vault's answer, driven over CDP" },
    marks: { R1: Object.values(found).every((f) => f.values === 0), R2: control.serviceWorker === 3 && control.extensionPage === 3, R3: stores.every((s) => s.stored === 3 && s.refs && s.clean) && held.size === 60 && held.held === 3, R4: counterSees === 3 && Object.values(misuse).length === 7 && Object.values(misuse).every((m) => m.nothingStored), R5: p95 <= 50 } };
  writeFileSync(join(HERE, "../logs/run.json"), JSON.stringify(record, null, 1) + "\n"); console.log(JSON.stringify(record, null, 1));
  await send("Browser.close").catch(() => 0);
} catch (error) { console.log("FAILED", error.message); process.exitCode = 1; chrome.kill(); }
finally { clearTimeout(guard); await gone; web.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }); }
